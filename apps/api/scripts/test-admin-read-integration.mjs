import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { createConnection } from "node:net";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";

import { createApiApp } from "../dist/src/app.js";
import { createAccessTokenVerifier } from "../dist/src/auth.js";
import {
  createSupabaseAdminSessionResolver,
  parseVerifiedSession,
} from "../dist/src/admin-session.js";
import { createAdminProofService } from "../dist/src/admin-proof.js";
import { createAdminReadCursorService } from "../dist/src/admin-read-cursor.js";
import { createLocalAdminRead } from "../dist/src/admin-local-read.js";
import { createAdminPostgresReadServices } from "../dist/src/admin-postgres-read.js";
import {
  createParticipantReferrals,
  createParticipantRewards,
} from "../dist/src/participant.js";
import { DuplicateDenied } from "../dist/src/admin-duplicates.js";
import { ReferralReviewDenied } from "../dist/src/admin-referral-review.js";
import { AdmissionVerificationDenied } from "../dist/src/admin-admissions-verification.js";
import { RewardDenied } from "../dist/src/admin-reward-decisions.js";

const suffix = randomUUID().slice(0, 8);
const network = `frankedu-read-test-${suffix}`;
const database = `${network}-db`;
const auth = `${network}-auth`;
const rest = `${network}-rest`;
const password = randomBytes(32).toString("hex");
const settingsPassword = randomBytes(32).toString("hex");
const duplicatePassword = randomBytes(32).toString("hex");
const referralReviewPassword = randomBytes(32).toString("hex");
const admissionVerificationPassword = randomBytes(32).toString("hex");
const rewardPassword = randomBytes(32).toString("hex");
const jwtSecret = randomBytes(32).toString("hex");
const proofSecret = randomBytes(32).toString("hex");
const apiEnv = { ADMIN_SESSION_PROOF_SECRET: proofSecret };
const userId = "00000000-0000-4000-8000-000000000903";
const participantId = "00000000-0000-4000-8000-000000000901";
const images = {
  db: "public.ecr.aws/supabase/postgres:17.11.0.003",
  auth: "public.ecr.aws/supabase/gotrue:v2.197.0",
  rest: "public.ecr.aws/supabase/postgrest:v14.18",
};
const containers = [];
let networkCreated = false;
let pool;
let localRead;
let proxy;
let api;

function docker(args, input) {
  try {
    return execFileSync("docker", args, {
      encoding: "utf8",
      input,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const stderr = typeof error.stderr === "string" ? error.stderr : "";
    const detail = stderr
      .replaceAll(password, "[redacted]")
      .replaceAll(settingsPassword, "[redacted]")
      .replaceAll(duplicatePassword, "[redacted]")
      .replaceAll(referralReviewPassword, "[redacted]")
      .replaceAll(admissionVerificationPassword, "[redacted]")
      .replaceAll(rewardPassword, "[redacted]")
      .replaceAll(jwtSecret, "[redacted]")
      .trim();
    throw new Error(
      `Isolated Docker ${args[0]} failed: ${detail || "no diagnostic output"}`,
    );
  }
}

function sql(query, user = "postgres") {
  docker(
    [
      "exec",
      "-i",
      database,
      "psql",
      "-U",
      user,
      "-d",
      "postgres",
      "-X",
      "-q",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    query,
  );
}

function start(name, image, port, environment, extra = []) {
  docker([
    "run",
    "--detach",
    "--network",
    network,
    "--name",
    name,
    "-p",
    `127.0.0.1::${port}`,
    ...extra,
    ...Object.entries(environment).flatMap(([key, value]) => [
      "-e",
      `${key}=${value}`,
    ]),
    image,
  ]);
  containers.push(name);
}

async function waitFor(check, label) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await check()) return;
    await sleep(250);
  }
  throw new Error(`${label} did not become ready.`);
}

function port(name, containerPort) {
  const value = docker(["port", name, `${containerPort}/tcp`]);
  const match = /^127\.0\.0\.1:(\d+)$/.exec(value);
  if (!match) throw new Error("Test container is not loopback-bound.");
  return Number(match[1]);
}

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Invalid test server address.");
  return `http://127.0.0.1:${address.port}`;
}

function signedToken(sub, session, expiresIn = 3600) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    aud: "authenticated",
    role: "authenticated",
    sub,
    session_id: session,
    iat: now,
    exp: now + expiresIn,
    iss: "supabase",
    app_metadata: { role: "admin" },
  });
  const data = `${header}.${payload}`;
  return `${data}.${createHmac("sha256", jwtSecret).update(data).digest("base64url")}`;
}

async function close(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

try {
  docker(["network", "create", network]);
  networkCreated = true;
  start(database, images.db, 5432, { POSTGRES_PASSWORD: password }, [
    "--network-alias",
    "db",
  ]);
  await waitFor(() => {
    try {
      docker([
        "exec",
        database,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres",
      ]);
      return true;
    } catch {
      return false;
    }
  }, "PostgreSQL");
  const databasePort = port(database, 5432);
  await waitFor(
    () =>
      new Promise((resolve) => {
        const socket = createConnection({
          host: "127.0.0.1",
          port: databasePort,
        });
        socket.once("connect", () => {
          socket.destroy();
          resolve(true);
        });
        socket.once("error", () => resolve(false));
      }),
    "PostgreSQL TCP",
  );
  sql(
    `alter role supabase_auth_admin password '${password}'; alter role authenticator password '${password}';`,
    "supabase_admin",
  );
  start(auth, images.auth, 9999, {
    API_EXTERNAL_URL: "http://localhost",
    GOTRUE_API_HOST: "0.0.0.0",
    GOTRUE_API_PORT: "9999",
    GOTRUE_DB_DRIVER: "postgres",
    GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:${password}@db:5432/postgres`,
    GOTRUE_SITE_URL: "http://localhost",
    GOTRUE_JWT_SECRET: jwtSecret,
    GOTRUE_JWT_AUD: "authenticated",
    GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
    GOTRUE_DISABLE_SIGNUP: "true",
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
  });
  const authPort = port(auth, 9999);
  await waitFor(async () => {
    try {
      return (await fetch(`http://127.0.0.1:${authPort}/health`)).ok;
    } catch {
      return false;
    }
  }, "GoTrue");
  for (const file of [
    "202610270001_referral_foundation.sql",
    "202610310001_referral_audit_foundation.sql",
    "202610310002_audit_reviewer_immutability.sql",
    "202611020001_referral_participant_bootstrap.sql",
    "202611030001_referral_submission.sql",
    "202611140001_referral_submission_rate_limit.sql",
    "202611210001_referral_session_status.sql",
    "202611220001_referral_first_admin_bootstrap.sql",
    "202611220002_referral_admin_read_foundation.sql",
    "202611220003_referral_admin_read_adapter.sql",
    "202611230001_referral_admin_payment_totals.sql",
  ]) {
    sql(
      readFileSync(
        new URL(`../supabase/migrations/${file}`, import.meta.url),
        "utf8",
      ),
    );
  }
  const settingsMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611230002_referral_programme_settings.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const settingsRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611230002_referral_programme_settings.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(settingsMigration);
  sql(settingsRollback);
  sql(settingsMigration);
  const duplicateMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611230003_referral_duplicate_operations.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const duplicateRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611230003_referral_duplicate_operations.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(duplicateMigration);
  const referralReviewMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611240001_referral_review_workflow.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const referralReviewRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611240001_referral_review_workflow.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(referralReviewMigration);
  sql(referralReviewRollback);
  sql(referralReviewMigration);
  sql(
    `alter role referral_admin_review_api login password '${referralReviewPassword}';`,
  );
  sql(`do $$ begin
    if pg_has_role('authenticated','referral_admin_review_api','MEMBER')
      or pg_has_role('anon','referral_admin_review_api','MEMBER')
      or has_table_privilege('referral_admin_review_api','public.referrals','SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege('referral_admin_review_api','public.referral_review_history','SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege('authenticated','public.referral_admin_review_transition(uuid,text,text,bigint,text)','EXECUTE')
      or has_function_privilege('referral_admin_read','public.referral_admin_review_transition(uuid,text,text,bigint,text)','EXECUTE')
      or not has_function_privilege('referral_admin_review_api','public.referral_admin_review_transition(uuid,text,text,bigint,text)','EXECUTE')
      or not has_column_privilege('referral_admin_read','public.referrals','review_status','SELECT')
    then raise exception 'Unexpected referral review privilege.'; end if;
  end $$;`);
  const manualVerificationMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611250001_referral_manual_verification.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const manualVerificationRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611250001_referral_manual_verification.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(manualVerificationMigration);
  sql(manualVerificationRollback);
  sql(manualVerificationMigration);
  const rewardOrderMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611260001_referral_reward_decisions.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const rewardOrderRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611260001_referral_reward_decisions.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const rewardReadOrderMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611270001_referral_reward_read_status.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const rewardReadOrderRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611270001_referral_reward_read_status.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(rewardOrderMigration);
  assert.throws(
    () => sql(manualVerificationRollback),
    /dependent reward decision migration/,
  );
  sql(rewardReadOrderMigration);
  assert.throws(
    () => sql(rewardOrderRollback),
    /dependent reward read migration/,
  );
  sql(readFileSync(new URL("../supabase/seed.sql", import.meta.url), "utf8"));
  for (const file of [
    "referral_foundation.test.sql",
    "referral_audit.test.sql",
    "referral_participant_bootstrap.test.sql",
    "referral_submission.test.sql",
    "referral_admin_read_foundation.test.sql",
  ]) {
    const output = docker(
      [
        "exec",
        "-i",
        database,
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-X",
        "-q",
        "-t",
        "-A",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      readFileSync(
        new URL(`../supabase/tests/${file}`, import.meta.url),
        "utf8",
      ),
    );
    const plan = /^1\.\.(\d+)$/m.exec(output);
    const passed = output.match(/^ok \d+ /gm)?.length ?? 0;
    if (!plan || passed !== Number(plan[1]) || /^not ok /m.test(output))
      throw new Error(`Isolated pgTAP assertions failed: ${file}\n${output}`);
  }
  sql(rewardReadOrderRollback);
  sql(rewardOrderRollback);
  sql(
    `alter role referral_admin_verification_api login password '${admissionVerificationPassword}';`,
  );
  sql(`do $$ begin
    if pg_has_role('authenticated','referral_admin_verification_api','MEMBER')
      or pg_has_role('anon','referral_admin_verification_api','MEMBER')
      or has_table_privilege('referral_admin_verification_api','public.referrals','SELECT,INSERT,UPDATE,DELETE')
      or has_table_privilege('referral_admin_verification_api','public.referral_manual_verification_history','SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege('authenticated','public.referral_admin_manual_verification_confirm(uuid,text)','EXECUTE')
      or has_function_privilege('referral_admin_read','public.referral_admin_manual_verification_confirm(uuid,text)','EXECUTE')
      or not has_function_privilege('referral_admin_verification_api','public.referral_admin_manual_verification_confirm(uuid,text)','EXECUTE')
      or not has_function_privilege('referral_admin_verification_api','public.referral_admin_manual_verification_history(uuid)','EXECUTE')
    then raise exception 'Unexpected manual verification privilege.'; end if;
  end $$;`);
  sql(duplicateRollback);
  sql(`alter role referral_admin_read_api login password '${password}';`);
  sql(
    `alter role referral_admin_settings_api login password '${settingsPassword}';`,
  );
  sql(`do $$ begin
    if pg_has_role('authenticated','referral_admin_settings_api','MEMBER')
      or pg_has_role('anon','referral_admin_settings_api','MEMBER')
      or has_function_privilege('authenticated','public.referral_admin_update_setting(text,numeric,text,bigint,text)','EXECUTE')
      or has_function_privilege('referral_admin_read','public.referral_admin_update_setting(text,numeric,text,bigint,text)','EXECUTE')
      or has_table_privilege('referral_admin_settings_api','public.referral_programme_settings','SELECT,INSERT,UPDATE,DELETE')
    then raise exception 'Unexpected settings privilege.'; end if;
  end $$;`);
  sql(
    readFileSync(
      new URL("../tests/fixtures/admin-read-integration.sql", import.meta.url),
      "utf8",
    ),
  );
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referral_duplicate_review_flags (id, referral_id, candidate_referral_id, flag_source, flagged_at)
    overriding system value values (9007199254740995,
      '00000000-0000-4000-8000-000000000931','00000000-0000-4000-8000-000000000932',
      'administrator','2025-01-01');
    update public.referral_duplicate_review_flags set review_status='confirmed_duplicate', reviewed_by='${userId}', reviewed_at=now()
      where id=9007199254740995;`);
  sql(duplicateMigration);
  sql(
    `alter role referral_admin_duplicate_api login password '${duplicatePassword}';`,
  );
  sql(`do $$ begin
    if pg_has_role('authenticated','referral_admin_duplicate_api','MEMBER')
      or has_table_privilege('referral_admin_duplicate_api','public.referral_duplicate_review_flags','SELECT,INSERT,UPDATE,DELETE')
      or has_function_privilege('authenticated','public.referral_admin_duplicate_decide(bigint,text,text,text,bigint,boolean)','EXECUTE')
      or has_function_privilege('referral_admin_read','public.referral_admin_duplicate_decide(bigint,text,text,text,bigint,boolean)','EXECUTE')
    then raise exception 'Unexpected duplicate review privilege.'; end if;
  end $$;`);
  assert.throws(
    () =>
      sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referral_duplicate_review_flags (referral_id,candidate_referral_id,flag_source,review_status,reviewed_by,reviewed_at)
    values ('00000000-0000-4000-8000-000000000931','00000000-0000-4000-8000-000000000932',
      'administrator','confirmed_duplicate','${userId}',now());`),
    /Duplicate flags must start pending/,
  );
  sql(`update auth.users
    set encrypted_password = extensions.crypt('${password}', extensions.gen_salt('bf'))
    where id in ('${userId}', '${participantId}', '00000000-0000-4000-8000-000000000902',
      '00000000-0000-4000-8000-000000000904');`);
  start(rest, images.rest, 3000, {
    PGRST_DB_URI: `postgres://authenticator:${password}@db:5432/postgres`,
    PGRST_DB_SCHEMAS: "public",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: jwtSecret,
  });
  const restPort = port(rest, 3000);
  await waitFor(async () => {
    try {
      return (await fetch(`http://127.0.0.1:${restPort}/`)).ok;
    } catch {
      return false;
    }
  }, "PostgREST");
  proxy = createServer((incoming, outgoing) => {
    const path = incoming.url ?? "";
    const authPath = path.startsWith("/auth/v1/");
    const restPath = path.startsWith("/rest/v1/");
    if (!authPath && !restPath) {
      outgoing.writeHead(404).end();
      return;
    }
    const upstream = request(
      {
        host: "127.0.0.1",
        port: authPath ? authPort : restPort,
        method: incoming.method,
        path: path.slice(authPath ? "/auth/v1".length : "/rest/v1".length),
        headers: incoming.headers,
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(outgoing);
      },
    );
    upstream.on("error", () => outgoing.writeHead(502).end());
    incoming.pipe(upstream);
  });
  const supabaseUrl = await listen(proxy);
  async function signIn(email) {
    const response = await fetch(
      `${supabaseUrl}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      },
    );
    if (!response.ok)
      throw new Error(`Isolated Auth sign-in failed: ${response.status}`);
    const session = await response.json();
    if (typeof session.access_token !== "string")
      throw new Error("Isolated Auth did not issue an access token.");
    return session.access_token;
  }
  const token = await signIn("fixture-admin@example.test");
  const secondAdminToken = await signIn("fixture-admin-two@example.test");
  const participantToken = await signIn("fixture-one@example.test");
  const secondParticipantToken = await signIn("fixture-two@example.test");
  const verifyAccessToken = createAccessTokenVerifier(
    supabaseUrl,
    "local-test-key",
  );
  assert.equal(await verifyAccessToken(token), userId);
  assert.equal(
    await verifyAccessToken(secondAdminToken),
    "00000000-0000-4000-8000-000000000904",
  );
  assert.equal(await verifyAccessToken(participantToken), participantId);
  const binding = parseVerifiedSession(token, userId);
  const participantBinding = parseVerifiedSession(
    participantToken,
    participantId,
  );
  const secondParticipantBinding = parseVerifiedSession(
    secondParticipantToken,
    "00000000-0000-4000-8000-000000000902",
  );
  assert.ok(secondParticipantBinding);
  assert.ok(binding);
  const secondAdminBinding = parseVerifiedSession(
    secondAdminToken,
    "00000000-0000-4000-8000-000000000904",
  );
  assert.ok(participantBinding);
  assert.ok(secondAdminBinding);
  const { sessionId } = binding;
  const participantSession = participantBinding.sessionId;
  const expiredToken = signedToken(userId, sessionId, -1);
  const tokenParts = token.split(".");
  const invalidToken = `${tokenParts[0]}.${tokenParts[1]}.${tokenParts[2][0] === "A" ? "B" : "A"}${tokenParts[2].slice(1)}`;
  const providerCheck = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!providerCheck.ok) {
    const body = await providerCheck.json();
    throw new Error(
      `Isolated Auth rejected fixture token: ${providerCheck.status} ${body.error_code ?? body.code ?? "unknown"}`,
    );
  }
  assert.equal(await verifyAccessToken(invalidToken), null);
  const participantRead = await fetch(
    `${supabaseUrl}/rest/v1/referrals?select=id`,
    {
      headers: { authorization: `Bearer ${participantToken}` },
    },
  );
  assert.equal(participantRead.status, 200);
  assert.deepEqual(await participantRead.json(), [
    { id: "00000000-0000-4000-8000-000000000931" },
  ]);
  const forgedParticipantToken = signedToken(participantId, participantSession);
  const forgedParticipantRead = await fetch(
    `${supabaseUrl}/rest/v1/referrals?select=id`,
    { headers: { authorization: `Bearer ${forgedParticipantToken}` } },
  );
  assert.equal(forgedParticipantRead.status, 200);
  assert.deepEqual(await forgedParticipantRead.json(), [
    { id: "00000000-0000-4000-8000-000000000931" },
  ]);
  assert.equal(
    (await fetch(`${supabaseUrl}/rest/v1/referrals?select=id`)).status,
    401,
  );
  for (const table of [
    "referral_duplicate_review_flags",
    "referral_review_history",
    "referral_audit_events",
    "referral_programme_settings",
  ]) {
    const response = await fetch(`${supabaseUrl}/rest/v1/${table}?select=id`, {
      headers: { authorization: `Bearer ${participantToken}` },
    });
    assert.equal(response.status, 403);
  }
  const participantReviewWrite = await fetch(
    `${supabaseUrl}/rest/v1/referrals?id=eq.00000000-0000-4000-8000-000000000933`,
    {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${participantToken}`,
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({ review_status: "approved", review_revision: 1 }),
    },
  );
  assert.equal(participantReviewWrite.status, 403);
  const participantHistoryWrite = await fetch(
    `${supabaseUrl}/rest/v1/referral_review_history`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${participantToken}`,
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        referral_id: "00000000-0000-4000-8000-000000000933",
        previous_status: "pending",
        new_status: "approved",
        rationale: "forbidden",
        changed_by: participantId,
      }),
    },
  );
  assert.equal(participantHistoryWrite.status, 403);

  pool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_read_api",
    password,
    ssl: false,
    max: 2,
  });
  let now = Date.now();
  const cursorService = createAdminReadCursorService(apiEnv, () => now);
  const proofService = createAdminProofService(apiEnv);
  const proof = proofService.issue({ userId, sessionId });
  const participantProof = proofService.issue({
    userId: participantId,
    sessionId: participantSession,
  });
  const secondAdminProof = proofService.issue({
    userId: "00000000-0000-4000-8000-000000000904",
    sessionId: secondAdminBinding.sessionId,
  });
  localRead = createLocalAdminRead(
    { nodeEnv: "development", supabaseUrl: new URL(supabaseUrl) },
    {
      ...apiEnv,
      ADMIN_READ_LOCAL_ENABLED: "true",
      ADMIN_READ_DB_PORT: String(databasePort),
      ADMIN_READ_DB_PASSWORD: password,
      ADMIN_SETTINGS_LOCAL_ENABLED: "true",
      ADMIN_SETTINGS_DB_PASSWORD: settingsPassword,
      ADMIN_DUPLICATES_LOCAL_ENABLED: "true",
      ADMIN_DUPLICATES_DB_PASSWORD: duplicatePassword,
      ADMIN_REFERRAL_REVIEW_LOCAL_ENABLED: "true",
      ADMIN_REFERRAL_REVIEW_DB_PASSWORD: referralReviewPassword,
      ADMIN_ADMISSIONS_LOCAL_ENABLED: "true",
      ADMIN_ADMISSIONS_DB_PASSWORD: admissionVerificationPassword,
      ADMIN_REWARDS_LOCAL_ENABLED: "true",
      ADMIN_REWARDS_DB_PASSWORD: rewardPassword,
    },
  );
  assert.ok(localRead);
  const services = localRead.services;
  let rewardRead = createAdminPostgresReadServices(pool).rewards;
  let beforeNextRead;
  let beforeNextPolicy;
  const referrals = services.referrals;
  const studentRewardPolicy = services.studentRewardPolicy;
  const referralReview = localRead.referralReview;
  api = createServer(
    createApiApp({
      allowedOrigins: new Set(),
      checkDatabase: async () => true,
      verifyAccessToken,
      resolveAdminSession: createSupabaseAdminSessionResolver(
        supabaseUrl,
        "local-test-key",
        verifyAccessToken,
        apiEnv,
        true,
        true,
        true,
        true,
        true,
      ),
      adminReadServices: {
        ...services,
        rewards: (...args) => rewardRead(...args),
        referrals: async (...args) => {
          if (beforeNextRead) {
            const action = beforeNextRead;
            beforeNextRead = undefined;
            await action();
          }
          return referrals(...args);
        },
        studentRewardPolicy: async (...args) => {
          if (beforeNextPolicy) {
            const action = beforeNextPolicy;
            beforeNextPolicy = undefined;
            await action();
          }
          return studentRewardPolicy(...args);
        },
      },
      adminReadCursors: cursorService,
      adminSettingsUpdate: localRead.settings,
      adminDuplicateOperations: localRead.duplicates,
      adminReferralReviewOperations: referralReview,
      adminAdmissionVerificationOperations: localRead.admissionVerification,
      adminRewardOperations: localRead.rewards,
      getParticipantRewards: createParticipantRewards(
        supabaseUrl,
        "local-test-key",
        true,
      ),
      authSessionRateLimit: { limit: 500, windowMs: 60_000 },
    }),
  );
  const apiUrl = await listen(api);
  const headers = {
    authorization: `Bearer ${proof}`,
    "x-admin-user-token": token,
  };
  const participantHeaders = {
    authorization: `Bearer ${participantProof}`,
    "x-admin-user-token": participantToken,
  };
  const secondAdminHeaders = {
    authorization: `Bearer ${secondAdminProof}`,
    "x-admin-user-token": secondAdminToken,
  };
  const get = (path, requestHeaders = headers) =>
    fetch(`${apiUrl}/admin/v1/${path}`, { headers: requestHeaders });
  const sessionResponse = await fetch(`${apiUrl}/admin/session`, { headers });
  assert.equal(sessionResponse.status, 200);
  assert.deepEqual(await sessionResponse.json(), {
    status: "authorized",
    capabilities: [
      "dashboard.overview.read",
      "referrals.list.read",
      "duplicates.queue.read",
      "rewards.qualification.read",
      "audit.history.read",
      "settings.student_reward.read",
      "settings.partner_commission.read",
      "settings.student_reward.manage",
      "settings.partner_commission.manage",
      "duplicates.review.record",
      "referrals.review.record",
      "admissions.verification.record",
      "rewards.qualification.decide",
    ],
  });
  for (const [path, expected] of [
    [
      "settings/student-reward",
      {
        kind: "student_reward",
        amount: "170.00",
        currency: "EUR",
        revision: "1",
      },
    ],
    [
      "settings/partner-commission",
      {
        kind: "partner_commission",
        amount: null,
        currency: null,
        revision: "1",
      },
    ],
  ]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
    assert.equal((await get(path, {})).status, 401);
    assert.equal(
      (
        await get(path, {
          authorization: `Bearer ${participantProof}`,
          "x-admin-user-token": participantToken,
        })
      ).status,
      403,
    );
    assert.notEqual(
      (await fetch(`${apiUrl}/admin/v1/${path}`, { method: "POST", headers }))
        .status,
      200,
    );
  }
  const put = (path, body, requestHeaders = headers) =>
    fetch(`${apiUrl}/admin/v1/settings/${path}`, {
      method: "PUT",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const studentUpdate = {
    amount: "175.25",
    currency: "EUR",
    revision: "1",
    approvalReference: "test-approval",
  };
  assert.equal((await put("student-reward", studentUpdate, {})).status, 401);
  assert.equal(
    (
      await put("student-reward", studentUpdate, {
        authorization: `Bearer ${participantProof}`,
        "x-admin-user-token": participantToken,
      })
    ).status,
    403,
  );
  for (const amount of ["0.00", "-1.00", "1.001", "10000.00", "NaN"])
    assert.equal(
      (await put("student-reward", { ...studentUpdate, amount })).status,
      400,
    );
  assert.equal(
    (await put("student-reward", { ...studentUpdate, amount: "170.00" }))
      .status,
    400,
  );
  assert.equal(
    (await put("student-reward", { ...studentUpdate, currency: "GBP" })).status,
    400,
  );
  assert.equal(
    (await put("student-reward", { ...studentUpdate, approvalReference: "" }))
      .status,
    400,
  );
  assert.equal((await get("referrals", {})).status, 401);
  assert.equal((await get("overview", {})).status, 401);
  assert.equal(
    (
      await get("overview", {
        authorization: `Bearer ${participantProof}`,
        "x-admin-user-token": participantToken,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${supabaseUrl}/rest/v1/rpc/referral_admin_payment_totals`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${participantToken}`,
          "content-type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(`${supabaseUrl}/rest/v1/rpc/referral_admin_payment_totals`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
  const initialOverview = await get("overview");
  assert.equal(initialOverview.status, 200);
  assert.deepEqual(await initialOverview.json(), { paidTotals: [] });
  assert.throws(
    () =>
      sql(`select set_config('request.jwt.claim.sub','${userId}',false);
      insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id, now(), '${userId}' from public.referral_reward_qualifications
      where referral_id='00000000-0000-4000-8000-000000000931';`),
    /Only an authorized qualified reward can be paid/,
  );
  assert.equal(
    (
      await get("referrals", {
        authorization: `Bearer ${participantProof}`,
        "x-admin-user-token": participantToken,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await get("referrals", {
        authorization: `Bearer ${proof}`,
        "x-admin-user-token": participantToken,
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await get("referrals", {
        authorization: `Bearer ${participantProof}`,
        "x-admin-user-token": forgedParticipantToken,
      })
    ).status,
    403,
  );
  assert.equal(
    (await get("referrals", { ...headers, "x-admin-user-token": invalidToken }))
      .status,
    403,
  );
  assert.equal(
    (await get("referrals", { ...headers, "x-admin-user-token": expiredToken }))
      .status,
    403,
  );
  const dbClient = await pool.connect();
  try {
    for (const role of ["authenticated", "anon", "service_role", "postgres"]) {
      await assert.rejects(dbClient.query(`set role ${role}`), {
        code: "42501",
      });
    }
    await dbClient.query("begin read only");
    await dbClient.query("set local role referral_admin_read");
    await assert.rejects(
      dbClient.query("select amount from public.referral_reward_payments"),
    );
    await dbClient.query("rollback");
    await dbClient.query("begin read write");
    await dbClient.query("set local role referral_admin_read");
    await assert.rejects(
      dbClient.query(
        "update public.referrals set admission_status = 'enrolled'",
      ),
      { code: "42501" },
    );
    await dbClient.query("rollback");
    await dbClient.query("begin read only");
    await dbClient.query("set local role referral_admin_read");
    await dbClient.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [userId, JSON.stringify({ sub: userId, session_id: sessionId })],
    );
    assert.equal(
      (
        await dbClient.query(
          "select count(id)::int as count from public.referrals",
        )
      ).rows[0].count,
      3,
    );
    await dbClient.query("commit");
    const reset = await dbClient.query(
      `select current_user::text as role,
        nullif(current_setting('request.jwt.claim.sub', true), '') as actor,
        nullif(current_setting('request.jwt.claims', true), '') as claims`,
    );
    assert.deepEqual(reset.rows[0], {
      role: "referral_admin_read_api",
      actor: null,
      claims: null,
    });
  } finally {
    dbClient.release();
  }
  const settingsPool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_settings_api",
    password: settingsPassword,
    ssl: false,
    max: 1,
  });
  try {
    const client = await settingsPool.connect();
    try {
      for (const role of [
        "authenticated",
        "anon",
        "service_role",
        "postgres",
        "referral_admin_read",
      ]) {
        await assert.rejects(client.query(`set role ${role}`), {
          code: "42501",
        });
      }
      await assert.rejects(
        client.query("update public.referral_programme_settings set amount=12"),
        { code: "42501" },
      );
      await assert.rejects(
        client.query("select * from public.referral_programme_settings"),
        { code: "42501" },
      );
      await assert.rejects(
        client.query(
          "insert into public.referral_audit_events (event_type,entity_type,entity_id) values ('x','participant','x')",
        ),
        { code: "42501" },
      );
      await assert.rejects(
        client.query("delete from public.referral_audit_events"),
        { code: "42501" },
      );
      await assert.rejects(
        client.query(
          "select public.referral_admin_update_setting('student_reward', 1, 'EUR', 1, 'test')",
        ),
        { code: "42501" },
      );
      await client.query("begin");
      await client.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
        [
          participantId,
          JSON.stringify({
            sub: participantId,
            session_id: participantSession,
            app_metadata: { role: "admin" },
          }),
        ],
      );
      await assert.rejects(
        client.query(
          "select public.referral_admin_update_setting('student_reward', 1, 'EUR', 1, 'test')",
        ),
        { code: "42501" },
      );
      await client.query("rollback");
    } finally {
      client.release();
    }
  } finally {
    await settingsPool.end();
  }

  const first = await get("referrals?limit=1");
  assert.equal(first.status, 200);
  const firstPage = await first.json();
  assert.equal(firstPage.items[0].id, "00000000-0000-4000-8000-000000000933");
  assert.equal(firstPage.items[0].createdAt, "2026-01-01T00:00:00.123456Z");
  assert.equal(firstPage.items[0].reviewStatus, "pending");
  assert.equal(firstPage.items[0].reviewRevision, "0");
  const second = await get(`referrals?limit=1&cursor=${firstPage.nextCursor}`);
  assert.equal(second.status, 200);
  const secondPage = await second.json();
  assert.equal(secondPage.items[0].id, "00000000-0000-4000-8000-000000000931");
  const third = await get(`referrals?limit=1&cursor=${secondPage.nextCursor}`);
  assert.equal(third.status, 200);
  assert.equal(
    (await third.json()).items[0].createdAt,
    "2026-01-01T00:00:00.123455Z",
  );
  const duplicate = await get("duplicates?limit=1");
  assert.equal(duplicate.status, 200);
  const duplicatePage = await duplicate.json();
  assert.equal(duplicatePage.items[0].id, "9007199254740994");
  const nextDuplicate = await get(
    `duplicates?limit=1&cursor=${duplicatePage.nextCursor}`,
  );
  assert.equal(nextDuplicate.status, 200);
  const secondDuplicatePage = await nextDuplicate.json();
  assert.equal(secondDuplicatePage.items[0].id, "9007199254740993");
  assert.equal(
    secondDuplicatePage.items[0].earlierSubmissionAt,
    "2026-01-01T00:00:00.123455Z",
  );
  assert.equal(
    secondDuplicatePage.items[0].earlierSubmissionReference,
    secondDuplicatePage.items[0].matchedReferralReference,
  );
  const duplicateTie = await get("duplicates?limit=10");
  assert.equal(duplicateTie.status, 200);
  const tiedSubmissions = (await duplicateTie.json()).items;
  const tiedPair = tiedSubmissions.find(
    (item) => item.id === "9007199254740994",
  );
  assert.equal(tiedPair.earlierSubmissionAt, "2026-01-01T00:00:00.123456Z");
  assert.equal(
    tiedPair.earlierSubmissionReference,
    tiedPair.referralReference,
    "equal timestamps use the stable UUID tiebreaker",
  );
  assert.equal((await get("rewards")).status, 200);
  const empty = await get("duplicates?status=not_duplicate");
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).items, []);
  const auditFirst = await get("audit?limit=1&entityType=referral");
  assert.equal(auditFirst.status, 200);
  const firstAuditPage = await auditFirst.json();
  assert.equal(firstAuditPage.items[0].id, "9007199254740995");
  assert.equal(
    firstAuditPage.items[0].occurredAt,
    "2099-01-01T00:00:00.123456Z",
  );
  const auditNext = await get(
    `audit?limit=1&entityType=referral&cursor=${firstAuditPage.nextCursor}`,
  );
  assert.equal(auditNext.status, 200);
  assert.equal((await auditNext.json()).items[0].id, "9007199254740994");
  const audit = await get("audit");
  assert.equal(audit.status, 200);
  const auditPage = await audit.json();
  const bootstrap = auditPage.items.find(
    (item) => item.eventType === "administrator.first_bootstrap_authorized",
  );
  assert.deepEqual(bootstrap.attribution, {
    databaseApprover: "fixture_approver",
    databaseOperator: "fixture_operator",
    approvalReference: "fixture-approval",
  });
  assert.equal(JSON.stringify(auditPage).includes("operator_oid"), false);
  const tampered = `${firstPage.nextCursor.slice(0, -1)}${firstPage.nextCursor.endsWith("A") ? "B" : "A"}`;
  assert.equal((await get(`referrals?limit=1&cursor=${tampered}`)).status, 400);
  now += 15 * 60 * 1000;
  assert.equal(
    (await get(`referrals?limit=1&cursor=${firstPage.nextCursor}`)).status,
    400,
  );
  now -= 15 * 60 * 1000;

  const manualVerificationPath =
    "referrals/00000000-0000-4000-8000-000000000933/admission-verification";
  const postManualVerification = (
    body,
    requestHeaders = headers,
    path = manualVerificationPath,
  ) =>
    fetch(`${apiUrl}/admin/v1/${path}`, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await get(manualVerificationPath, {})).status, 401);
  assert.equal(
    (await get(manualVerificationPath, participantHeaders)).status,
    403,
  );
  assert.equal(
    (await postManualVerification({ type: "admission" }, participantHeaders))
      .status,
    403,
  );
  assert.equal(
    (
      await postManualVerification({
        type: "admission",
        admissionStatus: "enrolled",
      })
    ).status,
    400,
  );
  let manualHistory = await (await get(manualVerificationPath)).json();
  assert.deepEqual(manualHistory.admission, {
    status: "unconfirmed",
    confirmedBy: null,
    confirmedAt: null,
  });
  assert.deepEqual(manualHistory.successfulRegistration, {
    status: "unconfirmed",
    confirmedBy: null,
    confirmedAt: null,
  });
  const concurrentAdmission = await Promise.all([
    postManualVerification({ type: "admission" }),
    postManualVerification({ type: "admission" }),
  ]);
  assert.deepEqual(
    concurrentAdmission.map((response) => response.status).sort(),
    [204, 409],
  );
  manualHistory = await (await get(manualVerificationPath)).json();
  assert.equal(manualHistory.admission.status, "confirmed");
  assert.equal(manualHistory.admission.confirmedBy, userId);
  assert.match(manualHistory.admission.confirmedAt, /\.\d{6}Z$/);
  assert.deepEqual(manualHistory.successfulRegistration, {
    status: "unconfirmed",
    confirmedBy: null,
    confirmedAt: null,
  });
  assert.equal(manualHistory.items.length, 1);
  assert.equal(manualHistory.items[0].actorId, userId);
  assert.equal(manualHistory.items[0].type, "admission");
  assert.equal(
    (await postManualVerification({ type: "admission" })).status,
    409,
  );
  const concurrentRegistration = await Promise.all([
    postManualVerification({ type: "successful_registration" }),
    postManualVerification({ type: "successful_registration" }),
  ]);
  assert.deepEqual(
    concurrentRegistration.map((response) => response.status).sort(),
    [204, 409],
  );
  manualHistory = await (await get(manualVerificationPath)).json();
  assert.equal(manualHistory.admission.status, "confirmed");
  assert.equal(manualHistory.successfulRegistration.status, "confirmed");
  assert.equal(manualHistory.items.length, 2);
  assert.deepEqual(
    manualHistory.items.map((item) => item.type),
    ["admission", "successful_registration"],
  );
  assert.ok(
    BigInt(manualHistory.items[1].id) > BigInt(manualHistory.items[0].id),
  );
  const distinctManualVerificationPath =
    "referrals/00000000-0000-4000-8000-000000000932/admission-verification";
  const concurrentDistinctConfirmations = await Promise.all([
    postManualVerification(
      { type: "admission" },
      headers,
      distinctManualVerificationPath,
    ),
    postManualVerification(
      { type: "successful_registration" },
      headers,
      distinctManualVerificationPath,
    ),
  ]);
  assert.deepEqual(
    concurrentDistinctConfirmations.map((response) => response.status).sort(),
    [204, 204],
  );
  const distinctHistory = await (
    await get(distinctManualVerificationPath)
  ).json();
  assert.equal(distinctHistory.admission.status, "confirmed");
  assert.equal(distinctHistory.successfulRegistration.status, "confirmed");
  const participantVerificationRead = await fetch(
    `${supabaseUrl}/rest/v1/referrals?id=eq.00000000-0000-4000-8000-000000000933&select=admission_confirmation_status,registration_confirmation_status`,
    { headers: { authorization: `Bearer ${secondParticipantToken}` } },
  );
  assert.equal(participantVerificationRead.status, 200);
  assert.deepEqual(await participantVerificationRead.json(), [
    {
      admission_confirmation_status: "confirmed",
      registration_confirmation_status: "confirmed",
    },
  ]);
  assert.equal(
    (
      await fetch(
        `${supabaseUrl}/rest/v1/referral_manual_verification_history?select=id`,
        { headers: { authorization: `Bearer ${secondParticipantToken}` } },
      )
    ).status,
    403,
  );
  const participantVerificationWrite = await fetch(
    `${supabaseUrl}/rest/v1/referrals?id=eq.00000000-0000-4000-8000-000000000933`,
    {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${secondParticipantToken}`,
        "content-type": "application/json",
        prefer: "return=minimal",
      },
      body: JSON.stringify({
        admission_confirmation_status: "confirmed",
        registration_confirmation_status: "confirmed",
      }),
    },
  );
  assert.equal(participantVerificationWrite.status, 403);
  sql(`do $$ begin
    if (select admission_status::text from public.referrals
        where id='00000000-0000-4000-8000-000000000933') <> 'submitted'
      or (select review_status::text from public.referrals
        where id='00000000-0000-4000-8000-000000000933') <> 'pending'
      or exists (select 1 from public.referral_reward_qualifications
        where referral_id='00000000-0000-4000-8000-000000000933')
      or (select count(*) from public.referral_manual_verification_history
        where referral_id='00000000-0000-4000-8000-000000000933') <> 2
      or (select count(*) from public.referral_audit_events
        where actor_user_id='${userId}' and entity_id='00000000-0000-4000-8000-000000000933'
          and event_type in ('referral.admission_confirmed','referral.registration_confirmed')) <> 2
    then raise exception 'Manual verification was not atomic, distinct, and audited.'; end if;
  end $$;`);
  assert.throws(
    () =>
      sql(`update public.referral_manual_verification_history
        set confirmed_at=now()
        where referral_id='00000000-0000-4000-8000-000000000933';`),
    /append-only/i,
  );
  assert.throws(
    () =>
      sql(`delete from public.referral_manual_verification_history
        where referral_id='00000000-0000-4000-8000-000000000933';`),
    /append-only/i,
  );
  assert.throws(
    () => sql("truncate public.referral_manual_verification_history;"),
    /append-only/i,
  );
  assert.throws(() => sql(manualVerificationRollback), /Rollback refused/);
  assert.equal(
    (await get(manualVerificationPath, secondAdminHeaders)).status,
    200,
  );
  sql(
    `delete from auth.sessions where id='${secondAdminBinding.sessionId}' and user_id='00000000-0000-4000-8000-000000000904';`,
  );
  assert.equal(
    (await get(manualVerificationPath, secondAdminHeaders)).status,
    403,
    "revoked administrator sessions cannot read confirmation history",
  );

  const referralReviewPath =
    "referrals/00000000-0000-4000-8000-000000000933/review";
  const postReferralReview = (
    body,
    requestHeaders = headers,
    path = referralReviewPath,
  ) =>
    fetch(`${apiUrl}/admin/v1/${path}`, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const startReferralReview = {
    expectedStatus: "pending",
    nextStatus: "under_review",
    revision: "0",
    rationale: "Begin review of this referral submission",
  };
  assert.equal((await get(referralReviewPath, {})).status, 401);
  assert.equal((await get(referralReviewPath, participantHeaders)).status, 403);
  assert.equal(
    (
      await postReferralReview({
        ...startReferralReview,
        nextStatus: "approved",
      })
    ).status,
    400,
    "Pending must not transition directly to a final decision.",
  );
  assert.equal(
    (await postReferralReview({ ...startReferralReview, rationale: " " }))
      .status,
    400,
  );
  assert.equal((await postReferralReview(startReferralReview)).status, 204);
  let referralReviewHistory = await (await get(referralReviewPath)).json();
  assert.equal(referralReviewHistory.status, "under_review");
  assert.equal(referralReviewHistory.revision, "1");
  assert.equal(referralReviewHistory.items.length, 1);
  assert.equal(referralReviewHistory.items[0].actorId, userId);
  assert.equal(
    referralReviewHistory.items[0].rationale,
    "Begin review of this referral submission",
  );
  const staleStart = await postReferralReview(startReferralReview);
  assert.equal(staleStart.status, 409);
  const finalReviewInput = (nextStatus) => ({
    expectedStatus: "under_review",
    nextStatus,
    revision: referralReviewHistory.revision,
    rationale: `Record the ${nextStatus} referral-review decision`,
  });
  const competingReview = await Promise.all([
    postReferralReview(finalReviewInput("approved")),
    postReferralReview(finalReviewInput("rejected")),
  ]);
  assert.deepEqual(
    competingReview.map((response) => response.status).sort(),
    [204, 409],
  );
  referralReviewHistory = await (await get(referralReviewPath)).json();
  assert.ok(["approved", "rejected"].includes(referralReviewHistory.status));
  assert.equal(referralReviewHistory.revision, "2");
  assert.equal(referralReviewHistory.items.length, 2);
  assert.equal(referralReviewHistory.items[1].previousStatus, "under_review");
  const updatedReviewRow = await get("referrals?status=submitted");
  assert.equal(updatedReviewRow.status, 200);
  assert.ok(
    (await updatedReviewRow.json()).items.some(
      (row) =>
        row.id === "00000000-0000-4000-8000-000000000933" &&
        row.reviewStatus === referralReviewHistory.status &&
        row.reviewRevision === "2",
    ),
  );
  const reviewAudit = await get("audit?entityType=referral");
  assert.equal(reviewAudit.status, 200);
  assert.ok(
    (await reviewAudit.json()).items.some(
      (row) =>
        row.eventType === "referral.review_transition" &&
        row.entityId === "00000000-0000-4000-8000-000000000933",
    ),
  );
  sql(`do $$ begin
    if (select admission_status::text from public.referrals
        where id='00000000-0000-4000-8000-000000000933') <> 'submitted'
      or exists (select 1 from public.referral_reward_qualifications
        where referral_id='00000000-0000-4000-8000-000000000933')
      or (select count(*) from public.referral_review_history
        where referral_id='00000000-0000-4000-8000-000000000933') <> 2
      or (select count(*) from public.referral_audit_events
        where event_type='referral.review_transition'
          and entity_id='00000000-0000-4000-8000-000000000933'
          and actor_user_id='${userId}') <> 2
    then raise exception 'Referral review changed unrelated lifecycle or lost audit history.'; end if;
  end $$;`);
  assert.throws(
    () =>
      sql(`update public.referral_review_history
        set rationale='rewritten' where referral_id='00000000-0000-4000-8000-000000000933';`),
    /append-only/i,
  );
  assert.throws(
    () =>
      sql(`delete from public.referral_review_history
        where referral_id='00000000-0000-4000-8000-000000000933';`),
    /append-only/i,
  );
  assert.throws(
    () => sql("truncate public.referral_review_history;"),
    /append-only/i,
  );
  assert.throws(() => sql(referralReviewRollback), /Rollback refused/);

  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referrals
      (id,referrer_id,attributed_referral_code,referred_student_name,referred_student_email,created_at)
    select '00000000-0000-4000-8000-000000000935',user_id,referral_code,
      'Admin Owned Fixture','admin-owned-fixture@example.test','2026-01-01 00:00:00.123454+00'
    from public.referral_participants where user_id='${userId}';`);
  const adminOwnedReviewPath =
    "referrals/00000000-0000-4000-8000-000000000935/review";
  assert.equal((await get(adminOwnedReviewPath)).status, 403);
  assert.equal(
    (
      await postReferralReview(
        {
          ...startReferralReview,
          rationale: "Administrator cannot review own referral",
        },
        headers,
        adminOwnedReviewPath,
      )
    ).status,
    403,
  );
  const adminOwnedManualPath =
    "referrals/00000000-0000-4000-8000-000000000935/admission-verification";
  assert.equal((await get(adminOwnedManualPath)).status, 403);
  assert.equal(
    (
      await postManualVerification(
        { type: "admission" },
        headers,
        adminOwnedManualPath,
      )
    ).status,
    403,
  );

  sql(`select set_config('request.jwt.claim.sub','${participantId}',false);
    insert into public.referrals (id,referrer_id,attributed_referral_code,referred_student_name,referred_student_email,created_at)
    select '00000000-0000-4000-8000-000000000934',user_id,referral_code,'Backdated Fixture','backdated@example.test','2026-01-01 00:00:00.123455+00'
    from public.referral_participants where user_id='${participantId}';`);
  const changed = await get(
    `referrals?limit=1&cursor=${secondPage.nextCursor}`,
  );
  assert.equal(changed.status, 200);
  assert.equal(
    (await changed.json()).items[0].id,
    "00000000-0000-4000-8000-000000000934",
  );

  const filtered = await get("referrals?limit=1&status=submitted");
  assert.equal(filtered.status, 200);
  const filteredPage = await filtered.json();
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    update public.referrals set admission_status='contacted'
    where id='00000000-0000-4000-8000-000000000931';`);
  const afterUpdate = await get(
    `referrals?limit=1&status=submitted&cursor=${filteredPage.nextCursor}`,
  );
  assert.equal(afterUpdate.status, 200);
  assert.equal(
    (await afterUpdate.json()).items[0].id,
    "00000000-0000-4000-8000-000000000934",
  );
  assert.throws(
    () =>
      sql(
        "update public.referrals set created_at='2025-01-01' where id='00000000-0000-4000-8000-000000000931';",
      ),
    /Pagination keys are immutable/,
  );
  for (const statement of [
    "update public.referral_duplicate_review_flags set flagged_at='2025-01-01' where id=9007199254740993",
    "update public.referral_reward_qualifications set created_at='2025-01-01'",
    "update public.referral_audit_events set occurred_at='2025-01-01'",
  ]) {
    assert.throws(() => sql(statement), /Pagination keys are immutable/);
  }
  const rewardFirst = await get("rewards?limit=1");
  assert.equal(rewardFirst.status, 200);
  const rewardPage = await rewardFirst.json();
  sql(
    "delete from public.referral_reward_qualifications where referral_id='00000000-0000-4000-8000-000000000932';",
  );
  const rewardAfterDelete = await get(
    `rewards?limit=1&cursor=${rewardPage.nextCursor}`,
  );
  assert.equal(rewardAfterDelete.status, 200);
  assert.deepEqual((await rewardAfterDelete.json()).items, []);

  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    update public.referrals set admission_status='enrolled'
      where id in ('00000000-0000-4000-8000-000000000931','00000000-0000-4000-8000-000000000932');
    update public.referral_reward_qualifications
      set decision='qualified', reviewed_by='${userId}', reviewed_at=now()
      where referral_id='00000000-0000-4000-8000-000000000931';
    insert into public.referral_reward_qualifications (referral_id, decision, reviewed_by, reviewed_at)
      values ('00000000-0000-4000-8000-000000000932','qualified','${userId}',now());`);
  assert.deepEqual(await (await get("overview")).json(), { paidTotals: [] });
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id, now(), '${userId}' from public.referral_reward_qualifications
      where referral_id='00000000-0000-4000-8000-000000000931';`);
  assert.deepEqual(await (await get("overview")).json(), {
    paidTotals: [{ currency: "EUR", amount: "170.00" }],
  });
  assert.throws(
    () =>
      sql(`select set_config('request.jwt.claim.sub','${userId}',false);
      insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id, now(), '${userId}' from public.referral_reward_qualifications
      where referral_id='00000000-0000-4000-8000-000000000931';`),
    /duplicate key/,
  );
  assert.throws(
    () =>
      sql(`select set_config('request.jwt.claim.sub','${userId}',false);
      update public.referral_reward_payments set amount=171`),
    /Payment records are append-only/,
  );
  assert.throws(
    () =>
      sql(`select set_config('request.jwt.claim.sub','${userId}',false);
      update public.referral_reward_qualifications set reward_amount=171
      where referral_id='00000000-0000-4000-8000-000000000931'`),
    /Reward qualification history cannot be rewritten/,
  );
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id, now(), '${userId}' from public.referral_reward_qualifications
      where referral_id='00000000-0000-4000-8000-000000000932';`);
  assert.deepEqual(await (await get("overview")).json(), {
    paidTotals: [{ currency: "EUR", amount: "340.00" }],
  });
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    update public.referrals set admission_status='enrolled'
      where id in ('00000000-0000-4000-8000-000000000933','00000000-0000-4000-8000-000000000934');
    insert into public.referral_reward_qualifications (referral_id, decision, reviewed_by, reviewed_at)
      values ('00000000-0000-4000-8000-000000000934','qualified','${userId}',now());`);
  const changedStudent = await put("student-reward", studentUpdate);
  assert.equal(changedStudent.status, 200);
  assert.deepEqual(await changedStudent.json(), {
    kind: "student_reward",
    amount: "175.25",
    currency: "EUR",
    revision: "2",
  });
  assert.equal((await put("student-reward", studentUpdate)).status, 409);
  const concurrent = await Promise.all([
    put("partner-commission", {
      amount: "1.23",
      currency: "EUR",
      revision: "1",
      approvalReference: "test-a",
    }),
    put("partner-commission", {
      amount: "2.34",
      currency: "GBP",
      revision: "1",
      approvalReference: "test-b",
    }),
  ]);
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
  const configuredPartner = await (
    await get("settings/partner-commission")
  ).json();
  assert.equal(configuredPartner.revision, "2");
  sql(`select set_config('request.jwt.claim.sub','${userId}',false);
    insert into public.referral_reward_qualifications (referral_id, decision, reviewed_by, reviewed_at)
      values ('00000000-0000-4000-8000-000000000933','qualified','${userId}',now());
    insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id, now(), '${userId}' from public.referral_reward_qualifications
      where referral_id in ('00000000-0000-4000-8000-000000000933','00000000-0000-4000-8000-000000000934');
    do $$ begin
      if (select reward_amount from public.referral_reward_qualifications where referral_id='00000000-0000-4000-8000-000000000934') <> 170
        or (select reward_amount from public.referral_reward_qualifications where referral_id='00000000-0000-4000-8000-000000000933') <> 175.25
        or exists (select 1 from public.referral_reward_payments p join public.referral_reward_qualifications q on q.id=p.qualification_id where p.amount<>q.reward_amount or p.currency<>q.currency)
        or (select count(*) from public.referral_audit_events where event_type='programme_setting.changed' and actor_user_id='${userId}' and occurred_at is not null and changes ? 'previous' and changes ? 'new' and changes ? 'approval_reference') <> 2
        or not exists (select 1 from public.referral_audit_events where event_type='programme_setting.changed' and changes->>'kind'='student_reward' and changes->'previous'->>'amount'='170.00' and changes->'new'->>'amount'='175.25')
      then raise exception 'Settings audit or historical reward invariant failed.'; end if;
    end $$;`);
  const settingsAudit = await get("audit?entityType=programme_setting");
  assert.equal(settingsAudit.status, 200);
  const settingsAuditPage = await settingsAudit.json();
  assert.equal(settingsAuditPage.items.length, 2);
  assert.equal(
    JSON.stringify(settingsAuditPage).includes("test-approval"),
    false,
  );
  const updatedRewards = await get("rewards");
  assert.equal(updatedRewards.status, 200);
  assert.ok(
    (await updatedRewards.json()).items.some((item) => item.amount === 175.25),
  );
  assert.throws(() => sql(settingsRollback), /Rollback refused/);

  const reviewPath = "duplicates/9007199254740993/review";
  const postReview = (body, requestHeaders = headers) =>
    fetch(`${apiUrl}/admin/v1/${reviewPath}`, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const review = {
    outcome: "pending",
    rationale: "Further evidence is needed",
    reference: null,
    revision: null,
    reviewedEvidence: false,
  };
  assert.equal((await get(reviewPath, {})).status, 401);
  assert.equal((await get(reviewPath, participantHeaders)).status, 403);
  assert.equal((await postReview(review, participantHeaders)).status, 403);
  assert.equal((await postReview({ ...review, rationale: " " })).status, 400);
  assert.equal(
    (await postReview({ ...review, outcome: "confirmed_duplicate" })).status,
    400,
  );
  assert.equal((await postReview(review)).status, 204);
  let reviewHistory = await (await get(reviewPath)).json();
  assert.equal(reviewHistory.status, "pending");
  assert.equal(reviewHistory.items[0].rationale, "Further evidence is needed");
  const decision = {
    ...review,
    outcome: "confirmed_duplicate",
    rationale: "External records support the same individual",
    reference: "case-1",
    revision: reviewHistory.revision,
    reviewedEvidence: true,
  };
  const decisions = await Promise.all([
    postReview(decision),
    postReview(decision),
  ]);
  assert.deepEqual(decisions.map((r) => r.status).sort(), [204, 409]);
  reviewHistory = await (await get(reviewPath)).json();
  assert.equal(reviewHistory.status, "confirmed_duplicate");
  assert.equal(reviewHistory.items[0].actorId, userId);
  const firstDecision = reviewHistory.items[0].id;
  assert.equal(
    (
      await postReview({
        ...decision,
        outcome: "not_duplicate",
        revision: reviewHistory.revision,
        reviewedEvidence: false,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await postReview({
        ...decision,
        outcome: "pending",
        revision: reviewHistory.revision,
        rationale: "Reopen after reviewing original evidence",
        reviewedEvidence: true,
      })
    ).status,
    204,
  );
  reviewHistory = await (await get(reviewPath)).json();
  assert.equal(reviewHistory.status, "pending");
  assert.equal(reviewHistory.items[0].previousDecisionId, firstDecision);
  const reopenEvent = reviewHistory.items[0].id;
  assert.equal(
    (
      await postReview({
        ...decision,
        outcome: "not_duplicate",
        revision: reviewHistory.revision,
        reviewedEvidence: false,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await postReview({
        ...decision,
        outcome: "not_duplicate",
        revision: reviewHistory.revision,
        rationale: "Evidence supports different students",
      })
    ).status,
    204,
  );
  reviewHistory = await (await get(reviewPath)).json();
  assert.equal(reviewHistory.status, "not_duplicate");
  assert.equal(reviewHistory.items.length, 4);
  assert.equal(reviewHistory.items[0].previousDecisionId, reopenEvent);
  sql(`do $$ begin
    if not exists (
      select 1 from public.referral_audit_events where id=${reviewHistory.items[0].id}::bigint
        and changes->>'original_evidence_reviewed'='true'
    ) then raise exception 'Reopened decision lacked evidence acknowledgement.'; end if;
  end $$;`);
  assert.equal((await get("audit?entityType=duplicate_review")).status, 200);
  const legacyPath = "duplicates/9007199254740995/review";
  const legacy = await (await get(legacyPath)).json();
  assert.equal(legacy.items[0].rationale, null);
  const legacyCorrection = await fetch(`${apiUrl}/admin/v1/${legacyPath}`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      outcome: "not_duplicate",
      rationale: "Original external evidence reviewed",
      reference: null,
      revision: legacy.revision,
      reviewedEvidence: true,
    }),
  });
  assert.equal(legacyCorrection.status, 204);
  const legacyHistory = await (await get(legacyPath)).json();
  assert.equal(legacyHistory.items[0].previousDecisionId, legacy.items[0].id);
  assert.equal(legacyHistory.items[1].rationale, null);
  sql(`insert into public.referral_duplicate_review_flags (id, referral_id, candidate_referral_id, flag_source)
    overriding system value values (-9223372036854775808,
      '00000000-0000-4000-8000-000000000932','00000000-0000-4000-8000-000000000933','automated_check');`);
  const signedIdPath = "duplicates/-9223372036854775808/review";
  assert.equal((await get(signedIdPath)).status, 200);
  assert.equal(
    (
      await fetch(`${apiUrl}/admin/v1/${signedIdPath}`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(review),
      })
    ).status,
    204,
  );
  assert.equal(
    (
      await postReview({
        ...decision,
        outcome: "pending",
        revision: reviewHistory.revision,
        rationale: "Further external review required",
      })
    ).status,
    204,
  );
  reviewHistory = await (await get(reviewPath)).json();
  for (let index = 0; index < 26; index++) {
    assert.equal(
      (
        await postReview({
          ...review,
          revision: reviewHistory.revision,
          rationale: `Follow-up ${index}`,
        })
      ).status,
      204,
    );
    reviewHistory = await (await get(reviewPath)).json();
  }
  assert.equal(reviewHistory.items.length, 25);
  assert.ok(reviewHistory.nextBefore);
  const olderHistory = await (
    await get(`${reviewPath}?before=${reviewHistory.nextBefore}`)
  ).json();
  assert.equal(
    olderHistory.items.at(-1).rationale,
    "Further evidence is needed",
  );
  assert.equal(olderHistory.nextBefore, null);
  const ownerClient = new pg.Client({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "postgres",
    password,
  });
  await ownerClient.connect();
  let ownerChanged = false;
  try {
    await ownerClient.query("begin");
    await ownerClient.query(
      `update public.referrals set referrer_id=$1,
        attributed_referral_code=(select referral_code from public.referral_participants where user_id=$1)
       where id='00000000-0000-4000-8000-000000000931'`,
      [userId],
    );
    let settled = false;
    const pendingReview = postReview({
      ...review,
      revision: reviewHistory.revision,
    }).then((response) => {
      settled = true;
      return response;
    });
    await sleep(500);
    assert.equal(
      settled,
      false,
      "Review must wait for a concurrent ownership change.",
    );
    await ownerClient.query("commit");
    ownerChanged = true;
    assert.equal((await pendingReview).status, 403);
  } finally {
    if (!ownerChanged) await ownerClient.query("rollback");
    else
      await ownerClient.query(
        `update public.referrals set referrer_id=$1,
          attributed_referral_code=(select referral_code from public.referral_participants where user_id=$1)
         where id='00000000-0000-4000-8000-000000000931'`,
        [participantId],
      );
    await ownerClient.end();
  }
  assert.throws(() => sql(duplicateRollback), /Rollback refused/);
  sql(`do $$ begin
    if (select admission_status from public.referrals where id='00000000-0000-4000-8000-000000000931') <> 'enrolled'
      or (select reward_amount from public.referral_reward_qualifications where referral_id='00000000-0000-4000-8000-000000000934') <> 170
    then raise exception 'Duplicate review altered unrelated lifecycle or reward history.'; end if;
  end $$;`);
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='admin' where user_id='${participantId}';`);
  assert.equal((await get(reviewPath, participantHeaders)).status, 403);
  assert.equal(
    (
      await postReview(
        { ...decision, revision: reviewHistory.revision },
        participantHeaders,
      )
    ).status,
    403,
  );
  const secondProof = proofService.issue(secondParticipantBinding);
  const secondHeaders = {
    authorization: `Bearer ${secondProof}`,
    "x-admin-user-token": secondParticipantToken,
  };
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='admin' where user_id='00000000-0000-4000-8000-000000000902';`);
  assert.equal((await get(reviewPath, secondHeaders)).status, 403);
  assert.equal(
    (
      await postReview(
        { ...decision, revision: reviewHistory.revision },
        secondHeaders,
      )
    ).status,
    403,
  );
  const duplicatePool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_duplicate_api",
    password: duplicatePassword,
    max: 1,
  });
  try {
    const client = await duplicatePool.connect();
    try {
      await assert.rejects(
        client.query("select * from public.referral_duplicate_review_flags"),
        { code: "42501" },
      );
      await client.query("begin");
      await client.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
        [
          participantId,
          JSON.stringify({
            sub: participantId,
            session_id: participantSession,
          }),
        ],
      );
      await assert.rejects(
        client.query(
          "select public.referral_admin_duplicate_decide(9007199254740993,'pending','reason',null,$1,true)",
          [reviewHistory.revision],
        ),
        { code: "42501" },
      );
      await client.query("rollback");
    } finally {
      client.release();
    }
  } finally {
    await duplicatePool.end();
  }
  const referralReviewPool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_review_api",
    password: referralReviewPassword,
    max: 1,
  });
  try {
    const client = await referralReviewPool.connect();
    try {
      await assert.rejects(client.query("select * from public.referrals"), {
        code: "42501",
      });
      await assert.rejects(
        client.query("select * from public.referral_review_history"),
        { code: "42501" },
      );
      await client.query("begin");
      await client.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
        [
          "00000000-0000-4000-8000-000000000999",
          JSON.stringify({
            sub: "00000000-0000-4000-8000-000000000999",
            session_id: "00000000-0000-4000-8000-000000000998",
          }),
        ],
      );
      await assert.rejects(
        client.query(
          "select public.referral_admin_review_transition($1,'pending','under_review',0,'forbidden')",
          ["00000000-0000-4000-8000-000000000933"],
        ),
        { code: "42501" },
      );
      await client.query("rollback");
    } finally {
      client.release();
    }
  } finally {
    await referralReviewPool.end();
  }
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='participant'
      where user_id in ('${participantId}', '00000000-0000-4000-8000-000000000902');`);

  sql(`update public.referral_submission_policies set is_active = false
    where locale = 'en' and is_active;
    insert into public.referral_submission_policies
    (locale, policy_version, notice_text, consent_text, is_active)
    values ('en', 'concurrent-test-only', 'Isolated test notice.', 'Isolated test consent.', true);`);
  const submissionPool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "postgres",
    password,
    max: 2,
  });
  const submissionClient = await submissionPool.connect();
  let submissions;
  let lifecycleReference;
  const submit = (accessToken, email, idempotencyKey) =>
    fetch(`${supabaseUrl}/rest/v1/rpc/submit_participant_referral`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        p_student_name: "Concurrent Fixture",
        p_student_email: email,
        p_student_phone: null,
        p_locale: "en",
        p_policy_version: "concurrent-test-only",
        p_consent_accepted: true,
        p_idempotency_key: idempotencyKey,
      }),
    });
  const firstKey = randomUUID();
  const secondKey = randomUUID();
  try {
    await submissionClient.query("begin");
    await submissionClient.query(
      "select pg_advisory_xact_lock(hashtextextended('referral-email:' || $1, 0))",
      ["concurrent-claim@example.test"],
    );
    const pending = [
      submit(participantToken, "Concurrent-Claim@example.test", firstKey),
      submit(
        secondParticipantToken,
        "concurrent-claim@example.test",
        secondKey,
      ),
    ];
    try {
      await waitFor(async () => {
        const result = await submissionClient.query(
          "select count(*)::int as count from pg_locks where locktype = 'advisory' and not granted",
        );
        return result.rows[0].count >= 2;
      }, "Concurrent referral submissions");
    } catch (error) {
      await submissionClient.query("commit");
      await Promise.allSettled(pending);
      throw error;
    }
    await submissionClient.query("commit");
    submissions = await Promise.all(pending);
    assert.deepEqual(
      submissions.map((response) => response.status),
      [200, 200],
    );
    const submitted = await Promise.all(
      submissions.map((response) => response.json()),
    );
    lifecycleReference = submitted[0].reference;
    assert.notEqual(submitted[0].reference, submitted[1].reference);
    assert.deepEqual(submitted.map((item) => item.reviewRequired).sort(), [
      false,
      true,
    ]);
    const retry = await submit(
      participantToken,
      "Concurrent-Claim@example.test",
      firstKey,
    );
    assert.equal(retry.status, 200);
    assert.equal((await retry.json()).reference, submitted[0].reference);
    const unrelated = await submit(
      secondParticipantToken,
      "different-claim@example.test",
      randomUUID(),
    );
    assert.equal(unrelated.status, 200);
    assert.equal((await unrelated.json()).reviewRequired, false);
    const state = await submissionClient.query(`
      select
        (select count(*)::int from public.referrals
          where referred_student_email_normalized = 'concurrent-claim@example.test'
            and review_status = 'pending'
            and admission_confirmation_status = 'unconfirmed'
            and registration_confirmation_status = 'unconfirmed') as referrals,
        (select count(*)::int from public.referral_duplicate_review_flags f
          join public.referrals r on r.id = f.referral_id
          join public.referrals c on c.id = f.candidate_referral_id
          where r.referred_student_email_normalized = 'concurrent-claim@example.test'
            and c.referred_student_email_normalized = 'concurrent-claim@example.test'
            and f.review_status = 'pending') as flags,
        (select count(*)::int from public.referral_reward_qualifications q
          join public.referrals r on r.id = q.referral_id
          where r.referred_student_email_normalized = 'concurrent-claim@example.test') as rewards,
        (select count(*)::int from public.referral_audit_events e
          join public.referrals r on e.entity_id = r.id::text
          where r.referred_student_email_normalized = 'concurrent-claim@example.test'
            and e.event_type = 'referral.created' and e.actor_user_id = r.referrer_id) as audit_events
    `);
    assert.deepEqual(state.rows[0], {
      referrals: 2,
      flags: 1,
      rewards: 0,
      audit_events: 2,
    });
    for (const [accessToken, own, other] of [
      [participantToken, submitted[0].reference, submitted[1].reference],
      [secondParticipantToken, submitted[1].reference, submitted[0].reference],
    ]) {
      const read = await fetch(
        `${supabaseUrl}/rest/v1/referrals?select=reference&reference=in.(${own},${other})`,
        { headers: { authorization: `Bearer ${accessToken}` } },
      );
      assert.equal(read.status, 200);
      assert.deepEqual(await read.json(), [{ reference: own }]);
    }
  } finally {
    submissionClient.release();
    await submissionPool.end();
  }

  const admissionVerificationPool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_verification_api",
    password: admissionVerificationPassword,
    max: 1,
  });
  try {
    const client = await admissionVerificationPool.connect();
    try {
      await assert.rejects(client.query("select * from public.referrals"), {
        code: "42501",
      });
      await assert.rejects(
        client.query(
          "select * from public.referral_manual_verification_history",
        ),
        { code: "42501" },
      );
      await client.query("begin");
      await client.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
        [
          participantId,
          JSON.stringify({
            sub: participantId,
            session_id: participantSession,
          }),
        ],
      );
      await assert.rejects(
        client.query(
          "select public.referral_admin_manual_verification_confirm($1,'admission')",
          ["00000000-0000-4000-8000-000000000933"],
        ),
        { code: "42501" },
      );
      await client.query("rollback");
    } finally {
      client.release();
    }
  } finally {
    await admissionVerificationPool.end();
  }
  const rewardMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611260001_referral_reward_decisions.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const rewardRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611260001_referral_reward_decisions.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(rewardMigration);
  sql(rewardRollback);
  sql(rewardMigration);
  const rewardReadMigration = readFileSync(
    new URL(
      "../supabase/migrations/202611270001_referral_reward_read_status.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const rewardReadRollback = readFileSync(
    new URL(
      "../supabase/rollback/202611270001_referral_reward_read_status.down.sql",
      import.meta.url,
    ),
    "utf8",
  );
  sql(rewardReadMigration);
  sql(rewardReadRollback);
  sql(rewardReadMigration);
  sql("notify pgrst, 'reload schema'");
  await sleep(500);
  rewardRead = services.rewards;
  sql(`do $$ begin
    if has_function_privilege('authenticated', 'public.referral_admin_reward_paid(uuid)', 'EXECUTE')
      or has_table_privilege('referral_admin_read', 'public.referral_reward_payments', 'SELECT')
    then raise exception 'Reward read privileges exceed the intended boundary.'; end if;
  end $$;`);
  sql(`alter role referral_admin_reward_api login password '${rewardPassword}';
    do $$ begin
      if pg_has_role('authenticated','referral_admin_reward_api','MEMBER')
        or has_table_privilege('referral_admin_reward_api','public.referral_reward_qualifications','SELECT,INSERT,UPDATE,DELETE')
        or has_table_privilege('referral_admin_reward_api','public.referral_reward_decision_history','SELECT,INSERT,UPDATE,DELETE')
        or has_function_privilege('authenticated','public.referral_admin_reward_decide(uuid,text,text,text)','EXECUTE')
      then raise exception 'Unexpected reward decision privileges.'; end if;
    end $$;`);
  sql(`select set_config('request.jwt.claim.sub','${participantId}',false);
    insert into public.referrals (id,referrer_id,attributed_referral_code,referred_student_name,referred_student_email)
    select id::uuid, user_id, referral_code, 'Reward Fixture', email
      from public.referral_participants
      cross join (values
        ('00000000-0000-4000-8000-000000000941','reward-one@example.test'),
        ('00000000-0000-4000-8000-000000000942','reward-two@example.test')
      ) as fixture(id,email)
      where user_id='${participantId}';
    select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000902',false);
    insert into public.referrals (id,referrer_id,attributed_referral_code,referred_student_name,referred_student_email)
    select '00000000-0000-4000-8000-000000000943',user_id,referral_code,'Reward Fixture','reward-three@example.test'
      from public.referral_participants where user_id='00000000-0000-4000-8000-000000000902';`);
  const rewardReferral = "00000000-0000-4000-8000-000000000941";
  const unconfirmedRewardReferral = "00000000-0000-4000-8000-000000000942";
  const rewardPath = `referrals/${rewardReferral}/reward-decision`;
  const postReward = (path, body, requestHeaders = headers) =>
    fetch(`${apiUrl}/admin/v1/${path}`, {
      method: "POST",
      headers: { ...requestHeaders, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await get(rewardPath, {})).status, 401);
  assert.equal((await get(rewardPath, participantHeaders)).status, 403);
  assert.equal((await get(rewardPath)).status, 200);
  assert.equal(
    (
      await postReward(rewardPath, {
        stage: "eligibility",
        outcome: "qualified",
        rationale: "",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await postReward(rewardPath, {
        stage: "eligibility",
        outcome: "qualified",
        rationale: "review",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await postManualVerification(
        { type: "successful_registration" },
        headers,
        `referrals/${rewardReferral}/admission-verification`,
      )
    ).status,
    204,
  );
  assert.equal(
    (
      await put("student-reward", {
        amount: "170.00",
        currency: "EUR",
        revision: "2",
        approvalReference: "fixture-reset",
      })
    ).status,
    200,
  );
  sql(`insert into public.referral_reward_qualifications (referral_id)
    values ('${unconfirmedRewardReferral}');`);
  const rewardPool = new pg.Pool({
    host: "127.0.0.1",
    port: databasePort,
    database: "postgres",
    user: "referral_admin_reward_api",
    password: rewardPassword,
    max: 2,
  });
  const overviewBeforeReward = await (await get("overview")).json();
  async function rewardDecision(actor, session, id, stage, outcome) {
    const client = await rewardPool.connect();
    try {
      await client.query("begin");
      await client.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)",
        [actor, JSON.stringify({ sub: actor, session_id: session })],
      );
      await client.query(
        "select public.referral_admin_reward_decide($1,$2,$3,$4)",
        [id, stage, outcome, "Isolated fixture review"],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }
  try {
    await assert.rejects(
      rewardPool.query("select * from public.referral_reward_qualifications"),
      { code: "42501" },
    );
    await assert.rejects(
      rewardDecision(
        participantId,
        participantSession,
        rewardReferral,
        "eligibility",
        "qualified",
      ),
      { code: "42501" },
    );
    await assert.rejects(
      rewardDecision(
        "00000000-0000-4000-8000-000000000904",
        secondAdminBinding.sessionId,
        rewardReferral,
        "eligibility",
        "qualified",
      ),
      { code: "42501" },
    );
    await assert.rejects(
      rewardDecision(
        userId,
        sessionId,
        "00000000-0000-4000-8000-000000000935",
        "eligibility",
        "qualified",
      ),
      { code: "42501" },
    );
    await assert.rejects(
      rewardDecision(
        userId,
        sessionId,
        unconfirmedRewardReferral,
        "eligibility",
        "qualified",
      ),
      { code: "P1201" },
    );
    const eligibilityRace = await Promise.all([
      postReward(rewardPath, {
        stage: "eligibility",
        outcome: "qualified",
        rationale: "first",
      }),
      postReward(rewardPath, {
        stage: "eligibility",
        outcome: "qualified",
        rationale: "second",
      }),
    ]);
    assert.deepEqual(eligibilityRace.map((r) => r.status).sort(), [204, 409]);
    const qualificationId = (await (await get(rewardPath)).json()).qualification
      .id;
    const qualifiedPage = await (await get("rewards?limit=25")).json();
    const qualifiedRow = qualifiedPage.items.find(
      (row) => row.id === qualificationId,
    );
    assert.equal(qualifiedRow.decision, "qualified");
    assert.equal(qualifiedRow.approvalStatus, "pending");
    assert.equal(qualifiedRow.paid, false);
    assert.deepEqual(
      await (await get("overview")).json(),
      overviewBeforeReward,
    );
    assert.ok(
      qualifiedPage.items.some(
        (row) => row.approvalStatus === "legacy_unknown",
      ),
    );
    assert.ok(
      qualifiedPage.items.some(
        (row) => row.approvalStatus === "legacy_unknown" && row.paid,
      ),
    );
    assert.ok(
      qualifiedPage.items.some(
        (row) => row.decision === "pending" && !row.paid,
      ),
    );
    assert.equal((await get("rewards", participantHeaders)).status, 403);
    assert.equal((await get("rewards", {})).status, 401);
    assert.throws(
      () =>
        sql(`select set_config('request.jwt.claim.sub','${userId}',false);
        insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
        select id,now(),'${userId}' from public.referral_reward_qualifications
        where referral_id='${rewardReferral}';`),
      /Reward approval is required/,
    );
    const approvalRace = await Promise.all([
      postReward(rewardPath, {
        stage: "approval",
        outcome: "approved",
        rationale: "first",
      }),
      postReward(rewardPath, {
        stage: "approval",
        outcome: "approved",
        rationale: "second",
      }),
    ]);
    assert.deepEqual(approvalRace.map((r) => r.status).sort(), [204, 409]);
    const approvedRow = (
      await (await get("rewards?limit=25")).json()
    ).items.find((row) => row.id === qualificationId);
    assert.equal(approvedRow.approvalStatus, "approved");
    assert.equal(approvedRow.paid, false);
    assert.deepEqual(
      await (await get("overview")).json(),
      overviewBeforeReward,
    );
    sql(`do $$ begin
      if not exists (
        select 1 from public.referral_reward_qualifications q
        where q.referral_id='${rewardReferral}' and q.decision='qualified'
          and q.approval_status = 'approved'
          and q.reward_amount=170 and q.currency='EUR'
          and not exists (select 1 from public.referral_reward_payments p where p.qualification_id=q.id)
      ) or (select count(*) from public.referral_reward_decision_history h
          join public.referral_reward_qualifications q on q.id=h.qualification_id
          where q.referral_id='${rewardReferral}' and h.actor_id='${userId}'
            and h.decided_at is not null) <> 2
      then raise exception 'Reward decision invariant failed.'; end if;
    end $$;`);
    const rewardHistoryResponse = await get(rewardPath);
    assert.equal(rewardHistoryResponse.status, 200);
    const rewardHistory = await rewardHistoryResponse.json();
    assert.equal(rewardHistory.registrationConfirmed, true);
    assert.equal(rewardHistory.qualification.decision, "qualified");
    assert.equal(rewardHistory.qualification.amount, "170.00");
    assert.equal(rewardHistory.qualification.paid, false);
    assert.equal(rewardHistory.items.length, 2);
    assert.equal(
      (
        await postManualVerification(
          { type: "successful_registration" },
          headers,
          `referrals/${unconfirmedRewardReferral}/admission-verification`,
        )
      ).status,
      204,
    );
    const ineligiblePath = `referrals/${unconfirmedRewardReferral}/reward-decision`;
    assert.equal(
      (
        await postReward(ineligiblePath, {
          stage: "eligibility",
          outcome: "ineligible",
          rationale: "Fixture ineligible",
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await postReward(ineligiblePath, {
          stage: "approval",
          outcome: "approved",
          rationale: "Cannot approve",
        })
      ).status,
      409,
    );
    assert.equal((await get(ineligiblePath)).status, 200);
    const rejectReferral = "00000000-0000-4000-8000-000000000943";
    assert.equal(
      (
        await postManualVerification(
          { type: "successful_registration" },
          headers,
          `referrals/${rejectReferral}/admission-verification`,
        )
      ).status,
      204,
    );
    const rejectPath = `referrals/${rejectReferral}/reward-decision`;
    assert.equal(
      (
        await postReward(rejectPath, {
          stage: "eligibility",
          outcome: "qualified",
          rationale: "Fixture qualified",
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await postReward(rejectPath, {
          stage: "approval",
          outcome: "rejected",
          rationale: "Fixture rejected",
        })
      ).status,
      204,
    );
    assert.equal((await get(rejectPath)).status, 200);
    const rejectedId = (await (await get(rejectPath)).json()).qualification.id;
    const rejectedRow = (
      await (await get("rewards?limit=25")).json()
    ).items.find((row) => row.id === rejectedId);
    assert.equal(rejectedRow.approvalStatus, "rejected");
    assert.equal(rejectedRow.paid, false);
    assert.throws(
      () =>
        sql(`select set_config('request.jwt.claim.sub','${userId}',false);
        insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
        select id,now(),'${userId}' from public.referral_reward_qualifications
        where referral_id='${rejectReferral}';`),
      /Reward approval is required/,
    );
    assert.equal(
      (
        await put("student-reward", {
          amount: "175.25",
          currency: "EUR",
          revision: "3",
          approvalReference: "fixture-change",
        })
      ).status,
      200,
    );
    sql(`do $$ begin
      if (select reward_amount from public.referral_reward_qualifications
        where referral_id='${rewardReferral}') <> 170
      then raise exception 'Approved reward snapshot changed.'; end if;
    end $$;`);
    sql(`select set_config('request.jwt.claim.sub','${userId}',false);
      insert into public.referral_reward_payments (qualification_id,paid_at,recorded_by)
      select id,now(),'${userId}' from public.referral_reward_qualifications
      where referral_id='${rewardReferral}';
      do $$ begin
        if not exists (
          select 1 from public.referral_reward_payments p
          join public.referral_reward_qualifications q on q.id=p.qualification_id
          where q.referral_id='${rewardReferral}' and p.amount=170 and p.currency='EUR'
        ) then raise exception 'Explicit payment did not preserve the approved amount.'; end if;
      end $$;`);
    assert.equal(
      (await (await get(rewardPath)).json()).qualification.paid,
      true,
    );
    const paidRow = (await (await get("rewards?limit=25")).json()).items.find(
      (row) => row.id === qualificationId,
    );
    assert.equal(paidRow.paid, true);
    assert.equal(paidRow.amount, 170);
    assert.deepEqual(await (await get("overview")).json(), {
      paidTotals: [{ currency: "EUR", amount: "855.25" }],
    });
    const participantRewards = createParticipantRewards(
      supabaseUrl,
      "local-test-key",
      true,
    );
    const ownRewards = await participantRewards(
      participantToken,
      participantId,
    );
    const otherRewards = await participantRewards(
      secondParticipantToken,
      "00000000-0000-4000-8000-000000000902",
    );
    const ownPaid = ownRewards.find(
      (row) => row.reference === paidRow.referralReference,
    );
    assert.equal(ownPaid.approvalStatus, "approved");
    assert.equal(ownPaid.payment.amount, 170);
    assert.equal(
      otherRewards.some((row) => row.reference === paidRow.referralReference),
      false,
    );
    assert.equal(
      ownRewards.some((row) => row.reference === rejectedRow.referralReference),
      false,
    );
    await assert.rejects(
      participantRewards(
        participantToken,
        "00000000-0000-4000-8000-000000000902",
      ),
      /ownership verification failed/,
    );
    assert.equal(
      otherRewards.find(
        (row) => row.reference === rejectedRow.referralReference,
      ).approvalStatus,
      "rejected",
    );
    const ownApiResponse = await fetch(`${apiUrl}/participant/rewards`, {
      headers: { authorization: `Bearer ${participantToken}` },
    });
    assert.equal(ownApiResponse.status, 200);
    assert.deepEqual((await ownApiResponse.json()).rewards, ownRewards);
    assert.equal((await fetch(`${apiUrl}/participant/rewards`)).status, 401);
    const lifecycleRow = (
      await (await get("referrals?limit=25")).json()
    ).items.find((row) => row.reference === lifecycleReference);
    assert.ok(lifecycleRow);
    const lifecycleReview = `referrals/${lifecycleRow.id}/review`;
    const lifecycleVerification = `referrals/${lifecycleRow.id}/admission-verification`;
    const lifecycleReward = `referrals/${lifecycleRow.id}/reward-decision`;
    assert.equal(
      (
        await postReferralReview(
          {
            expectedStatus: "pending",
            nextStatus: "under_review",
            revision: "0",
            rationale: "Begin fixture review",
          },
          headers,
          lifecycleReview,
        )
      ).status,
      204,
    );
    assert.equal(
      (
        await postReferralReview(
          {
            expectedStatus: "under_review",
            nextStatus: "approved",
            revision: "1",
            rationale: "Approve fixture review",
          },
          headers,
          lifecycleReview,
        )
      ).status,
      204,
    );
    const beforeConfirmation = await (await get(lifecycleVerification)).json();
    assert.equal(beforeConfirmation.admission.status, "unconfirmed");
    assert.equal(
      beforeConfirmation.successfulRegistration.status,
      "unconfirmed",
    );
    assert.equal(
      (await (await get(lifecycleReward)).json()).qualification,
      null,
    );
    for (const type of ["admission", "successful_registration"]) {
      assert.equal(
        (await postManualVerification({ type }, headers, lifecycleVerification))
          .status,
        204,
      );
    }
    for (const [stage, outcome] of [
      ["eligibility", "qualified"],
      ["approval", "approved"],
    ]) {
      assert.equal(
        (
          await postReward(lifecycleReward, {
            stage,
            outcome,
            rationale: "Isolated lifecycle fixture",
          })
        ).status,
        204,
      );
    }
    const lifecycleHistory = await (await get(lifecycleReward)).json();
    assert.equal(lifecycleHistory.qualification.approvalStatus, "approved");
    assert.equal(lifecycleHistory.qualification.paid, false);
    const participantReferrals = createParticipantReferrals(
      supabaseUrl,
      "local-test-key",
      true,
    );
    const [ownReferrals, otherReferrals] = await Promise.all([
      participantReferrals(participantToken, participantId),
      participantReferrals(
        secondParticipantToken,
        "00000000-0000-4000-8000-000000000902",
      ),
    ]);
    const ownReferral = ownReferrals.find(
      (item) => item.reference === lifecycleReference,
    );
    assert.equal(ownReferral.admissionConfirmationStatus, "confirmed");
    assert.equal(ownReferral.registrationConfirmationStatus, "confirmed");
    assert.equal(
      otherReferrals.some((item) => item.reference === lifecycleReference),
      false,
    );
    await assert.rejects(
      participantReferrals(
        participantToken,
        "00000000-0000-4000-8000-000000000902",
      ),
      /Participant ownership verification failed/,
    );
    assert.equal(
      (await participantRewards(participantToken, participantId)).find(
        (item) => item.reference === lifecycleReference,
      ).approvalStatus,
      "approved",
    );
    assert.equal(
      (
        await participantRewards(
          secondParticipantToken,
          "00000000-0000-4000-8000-000000000902",
        )
      ).some((item) => item.reference === lifecycleReference),
      false,
    );
    sql(`do $$ begin
      if (select count(*) from public.referral_audit_events
        where entity_type = 'referral' and entity_id = '${lifecycleRow.id}'
          and event_type = 'referral.review_transition') <> 2
        or (select count(*) from public.referral_manual_verification_history
          where referral_id = '${lifecycleRow.id}') <> 2
        or (select count(*) from public.referral_audit_events
          where entity_type = 'referral' and entity_id = '${lifecycleRow.id}'
            and actor_user_id = '${userId}'
            and event_type in ('referral.admission_confirmed', 'referral.registration_confirmed')) <> 2
        or (select count(*) from public.referral_reward_decision_history h
          join public.referral_reward_qualifications q on q.id = h.qualification_id
          where q.referral_id = '${lifecycleRow.id}' and h.actor_id = '${userId}') <> 2
        or (select count(*) from public.referral_audit_events e
          join public.referral_reward_qualifications q on q.id::text = e.entity_id
          where q.referral_id = '${lifecycleRow.id}' and e.actor_user_id = '${userId}'
            and e.entity_type = 'reward_qualification'
            and e.event_type in ('reward.eligibility_recorded', 'reward.approval_recorded')) <> 2
        or not exists (select 1 from public.referral_duplicate_review_flags f
          where '${lifecycleRow.id}'::uuid in (f.referral_id, f.candidate_referral_id)
            and f.review_status = 'pending')
        or exists (select 1 from public.referral_reward_payments p
          join public.referral_reward_qualifications q on q.id = p.qualification_id
          where q.referral_id = '${lifecycleRow.id}')
      then raise exception 'End-to-end lifecycle audit invariant failed.'; end if;
    end $$;`);
    assert.deepEqual(await (await get("overview")).json(), {
      paidTotals: [{ currency: "EUR", amount: "855.25" }],
    });
    sql(rewardReadRollback);
    assert.throws(
      () => sql(rewardRollback),
      /reward decision history must be preserved/,
    );
    sql(rewardReadMigration);
    assert.throws(
      () =>
        sql(
          "update public.referral_reward_decision_history set rationale='changed';",
        ),
      /append-only/,
    );
  } finally {
    await rewardPool.end();
  }
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='participant' where user_id='${userId}';`);
  assert.equal((await get("referrals")).status, 403);
  assert.equal((await get("overview")).status, 403);
  assert.equal((await get("rewards")).status, 403);
  assert.equal((await get("settings/student-reward")).status, 403);
  assert.equal((await get("settings/partner-commission")).status, 403);
  assert.equal((await get(rewardPath)).status, 403);
  await assert.rejects(
    localRead.rewards.history(
      {
        actorId: userId,
        userAccessToken: token,
        capabilities: ["rewards.qualification.decide"],
      },
      rewardReferral,
    ),
    RewardDenied,
  );
  assert.equal(
    (
      await postReward(rewardPath, {
        stage: "approval",
        outcome: "approved",
        rationale: "Denied after revocation",
      })
    ).status,
    403,
  );
  assert.equal((await get(reviewPath)).status, 403);
  assert.equal((await postReview(decision)).status, 403);
  assert.equal((await get(manualVerificationPath)).status, 403);
  assert.equal(
    (await postManualVerification({ type: "admission" })).status,
    403,
  );
  assert.equal((await get(referralReviewPath)).status, 403);
  assert.equal(
    (await postReferralReview(finalReviewInput("approved"))).status,
    403,
  );
  const revokedReviewContext = {
    actorId: userId,
    userAccessToken: token,
    capabilities: ["referrals.review.record"],
  };
  await assert.rejects(
    localRead.referralReview.history(
      revokedReviewContext,
      "00000000-0000-4000-8000-000000000933",
    ),
    ReferralReviewDenied,
  );
  await assert.rejects(
    localRead.referralReview.transition(
      revokedReviewContext,
      "00000000-0000-4000-8000-000000000933",
      {
        expectedStatus: "under_review",
        nextStatus: "approved",
        revision: "1",
        rationale: "Revoked administrator",
      },
    ),
    ReferralReviewDenied,
  );
  const revokedAdmissionContext = {
    actorId: userId,
    userAccessToken: token,
    capabilities: ["admissions.verification.record"],
  };
  await assert.rejects(
    localRead.admissionVerification.history(
      revokedAdmissionContext,
      "00000000-0000-4000-8000-000000000933",
    ),
    AdmissionVerificationDenied,
  );
  await assert.rejects(
    localRead.admissionVerification.confirm(
      revokedAdmissionContext,
      "00000000-0000-4000-8000-000000000933",
      "admission",
    ),
    AdmissionVerificationDenied,
  );
  const revokedContext = {
    actorId: userId,
    userAccessToken: token,
    capabilities: ["duplicates.review.record"],
  };
  await assert.rejects(
    localRead.duplicates.history(revokedContext, "9007199254740993", null),
    DuplicateDenied,
  );
  await assert.rejects(
    localRead.duplicates.decide(revokedContext, "9007199254740993", decision),
    DuplicateDenied,
  );
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='admin' where user_id='${userId}';`);
  beforeNextPolicy = () =>
    sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='participant' where user_id='${userId}';`);
  assert.equal((await get("settings/student-reward")).status, 503);
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='admin' where user_id='${userId}';`);
  beforeNextRead = () =>
    sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='participant' where user_id='${userId}';`);
  assert.equal((await get("referrals")).status, 503);
  sql(`select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000904',false);
    update public.referral_participants set role='admin' where user_id='${userId}';`);
  beforeNextRead = async () => {
    const signOut = await fetch(`${supabaseUrl}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(signOut.status, 204);
  };
  assert.equal((await get("referrals")).status, 503);
  assert.equal((await get("referrals")).status, 403);
  assert.equal((await get("overview")).status, 403);
  assert.equal((await get("settings/student-reward")).status, 403);
  assert.equal((await get("settings/partner-commission")).status, 403);
  await pool.end();
  pool = undefined;
  await localRead.close();
  localRead = undefined;
  sql(
    readFileSync(
      new URL(
        "../supabase/rollback/202611230001_referral_admin_payment_totals.down.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql(
    "do $$ begin if to_regprocedure('public.referral_admin_payment_totals()') is not null then raise exception 'Payment totals rollback failed'; end if; end $$;",
  );
  sql(
    readFileSync(
      new URL(
        "../supabase/rollback/202611220003_referral_admin_read_adapter.down.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql(
    readFileSync(
      new URL(
        "../supabase/migrations/202611230001_referral_admin_payment_totals.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  sql(`do $$ begin
    if exists (select 1 from pg_roles where rolname='referral_admin_read_api')
      or to_regprocedure('public.referral_admin_bootstrap_attribution(bigint)') is not null
      or not exists (select 1 from pg_policies where policyname='referrals_select_owner' and tablename='referrals')
    then raise exception 'Rollback did not restore the expected authorization state.'; end if;
  end $$;`);
  sql(
    readFileSync(
      new URL(
        "../supabase/migrations/202611220003_referral_admin_read_adapter.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  console.log(
    "Real GoTrue, PostgREST, API and RLS adapter integration passed.",
  );
} catch (error) {
  for (const name of containers.filter(
    (entry) => entry === auth || entry === rest,
  )) {
    const logs = spawnSync("docker", ["logs", "--tail", "12", name], {
      encoding: "utf8",
    });
    const text = `${logs.stdout ?? ""}${logs.stderr ?? ""}`
      .split("\n")
      .filter(
        (line) =>
          line.includes('"level":"fatal"') || line.includes('"level":"error"'),
      )
      .join("\n")
      .replaceAll(password, "[redacted]")
      .replaceAll(settingsPassword, "[redacted]")
      .replaceAll(duplicatePassword, "[redacted]")
      .replaceAll(referralReviewPassword, "[redacted]")
      .replaceAll(admissionVerificationPassword, "[redacted]")
      .replaceAll(rewardPassword, "[redacted]")
      .replaceAll(jwtSecret, "[redacted]")
      .replace(
        /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
        "[redacted]",
      );
    if (text.trim())
      console.error(`Isolated ${name} diagnostics:\n${text.trim()}`);
  }
  throw error;
} finally {
  if (pool) await pool.end();
  if (localRead) await localRead.close();
  await close(api);
  await close(proxy);
  for (const name of containers.reverse()) {
    docker(["rm", "-f", name]);
  }
  if (networkCreated) docker(["network", "rm", network]);
}
