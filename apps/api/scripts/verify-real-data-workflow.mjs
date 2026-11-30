import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";

const envContent = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
function getEnv(key) {
  const match = envContent.match(new RegExp(`^${key}="?([^"\\n]+)"?`, "m"));
  return match ? match[1] : null;
}

const port = Number(getEnv("ADMIN_READ_DB_PORT") ?? 55432);
const readPassword = getEnv("ADMIN_READ_DB_PASSWORD");
const reviewPassword = getEnv("ADMIN_REFERRAL_REVIEW_DB_PASSWORD");
const verificationPassword = getEnv("ADMIN_ADMISSIONS_DB_PASSWORD");
const rewardPassword = getEnv("ADMIN_REWARDS_DB_PASSWORD");

const adminUserId = "00000000-0000-4000-8000-000000000888";
const adminSessionId = "00000000-0000-4000-8000-000000000889";
const participantUserId = "00000000-0000-4000-8000-000000000999";
const participantSessionId = "00000000-0000-4000-8000-000000000998";
const testReferralId = "00000000-0000-4000-8000-000000000777";
const testReferralCode = "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

const superPool = new pg.Pool({
  host: "127.0.0.1",
  port,
  database: "postgres",
  user: "postgres",
  password: "postgres",
  ssl: false,
});

const readPool = new pg.Pool({
  host: "127.0.0.1",
  port,
  database: "postgres",
  user: "referral_admin_read_api",
  password: readPassword,
  ssl: false,
});

async function run() {
  console.log("=== STARTING REAL-DATA VERIFICATION WORKFLOW ===");
  const superClient = await superPool.connect();

  try {
    // 0. Clean up any previous test remnants
    console.log("Cleaning up prior test data...");
    await cleanUp(superClient);

    // Ensure authorized test admin account & session exist for admin read operations
    await ensureAdminAccount(superClient);

    // 1. Get initial baseline metrics via referral_admin_read_api
    const baseline = await getOverviewMetrics();
    console.log("1. BASELINE OVERVIEW METRICS:", JSON.stringify(baseline));
    assert.equal(baseline.submittedReferrals, 14);
    assert.equal(baseline.referralsAwaitingReview, 14);
    assert.equal(baseline.confirmedRegistrations, 0);
    assert.equal(baseline.approvedUnpaidRewards, 0);
    assert.equal(baseline.participantAccounts, 14);
    assert.deepEqual(baseline.paidTotals, []);

    // 2. Set up test participant and new submitted referral
    console.log("2. Inserting isolated test participant and referral...");
    await superClient.query(`
      insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
      values ('${participantUserId}', 'authenticated', 'authenticated', 'test-participant-realdata@franklyedu.test', 'encrypted', now())
      on conflict (id) do nothing;

      insert into auth.sessions (id, user_id, created_at, updated_at)
      values ('${participantSessionId}', '${participantUserId}', now(), now())
      on conflict (id) do nothing;

      insert into public.referral_participants (user_id, role, referral_code)
      values ('${participantUserId}', 'participant', '${testReferralCode}')
      on conflict (user_id) do nothing;

      select set_config('request.jwt.claim.sub', '${participantUserId}', false);

      insert into public.referrals (
        id, reference, referrer_id, attributed_referral_code, referred_student_name, referred_student_email,
        referred_student_phone, review_status, admission_status,
        admission_confirmation_status, registration_confirmation_status, created_at
      ) values (
        '${testReferralId}', 'FE-TEST-00000000000000000001', '${participantUserId}', '${testReferralCode}',
        'Verified Test Student', 'verified-student@franklyedu.test',
        '+905330000000', 'pending', 'submitted',
        'unconfirmed', 'unconfirmed', now()
      );
    `);

    // Verify overview after referral submission
    const afterReferral = await getOverviewMetrics();
    console.log("AFTER REFERRAL SUBMISSION:", JSON.stringify(afterReferral));
    assert.equal(afterReferral.submittedReferrals, 15, "submittedReferrals must be 15");
    assert.equal(afterReferral.referralsAwaitingReview, 15, "referralsAwaitingReview must be 15");

    // 3. Step A: Referral Review Transitions (pending -> under_review -> approved)
    console.log("3. Executing Referral Review transitions via referral_admin_review_api...");
    const reviewPool = new pg.Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_review_api",
      password: reviewPassword,
      ssl: false,
    });
    const reviewClient = await reviewPool.connect();
    try {
      await reviewClient.query("begin");
      await reviewClient.query("set local role referral_admin_review_api");
      await reviewClient.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [adminUserId, JSON.stringify({ sub: adminUserId, session_id: adminSessionId })]
      );

      // Transition pending -> under_review
      await reviewClient.query(
        "select public.referral_admin_review_transition($1, $2, $3, $4, $5)",
        [testReferralId, "pending", "under_review", 0, "Test review in progress"]
      );

      // Transition under_review -> approved
      await reviewClient.query(
        "select public.referral_admin_review_transition($1, $2, $3, $4, $5)",
        [testReferralId, "under_review", "approved", 1, "Test review approved"]
      );
      await reviewClient.query("commit");
    } finally {
      reviewClient.release();
      await reviewPool.end();
    }

    // Verify overview: referralsAwaitingReview decreased back to 14
    const afterReview = await getOverviewMetrics();
    console.log("AFTER REFERRAL REVIEW:", JSON.stringify(afterReview));
    assert.equal(afterReview.referralsAwaitingReview, 14, "referralsAwaitingReview must return to 14");

    // 4. Step B: Manual Admission & Registration Confirmation
    console.log("4. Executing Manual Verification (admission & registration) via referral_admin_verification_api...");
    const verificationPool = new pg.Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_verification_api",
      password: verificationPassword,
      ssl: false,
    });
    const verificationClient = await verificationPool.connect();
    try {
      await verificationClient.query("begin");
      await verificationClient.query("set local role referral_admin_verification_api");
      await verificationClient.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [adminUserId, JSON.stringify({ sub: adminUserId, session_id: adminSessionId })]
      );

      // Confirm admission
      await verificationClient.query(
        "select public.referral_admin_manual_verification_confirm($1, $2)",
        [testReferralId, "admission"]
      );

      // Confirm registration
      await verificationClient.query(
        "select public.referral_admin_manual_verification_confirm($1, $2)",
        [testReferralId, "successful_registration"]
      );
      await verificationClient.query("commit");
    } finally {
      verificationClient.release();
      await verificationPool.end();
    }

    // Verify overview: confirmedRegistrations increased to 1
    const afterVerification = await getOverviewMetrics();
    console.log("AFTER REGISTRATION CONFIRMATION:", JSON.stringify(afterVerification));
    assert.equal(afterVerification.confirmedRegistrations, 1, "confirmedRegistrations must be 1");

    // 5. Step C: Reward Decision (Eligibility -> Qualified, Approval -> Approved)
    console.log("5. Executing Reward Decisions via referral_admin_reward_api...");
    const rewardPool = new pg.Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_reward_api",
      password: rewardPassword,
      ssl: false,
    });
    const rewardClient = await rewardPool.connect();
    try {
      await rewardClient.query("begin");
      await rewardClient.query("set local role referral_admin_reward_api");
      await rewardClient.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [adminUserId, JSON.stringify({ sub: adminUserId, session_id: adminSessionId })]
      );

      // Eligibility decision
      await rewardClient.query(
        "select public.referral_admin_reward_decide($1, $2, $3, $4)",
        [testReferralId, "eligibility", "qualified", "Student completed enrollment qualifications"]
      );

      // Approval decision
      await rewardClient.query(
        "select public.referral_admin_reward_decide($1, $2, $3, $4)",
        [testReferralId, "approval", "approved", "Approved student referral reward"]
      );
      await rewardClient.query("commit");
    } finally {
      rewardClient.release();
      await rewardPool.end();
    }

    // Verify overview: approvedUnpaidRewards increased to 1
    const afterApproval = await getOverviewMetrics();
    console.log("AFTER REWARD APPROVAL:", JSON.stringify(afterApproval));
    assert.equal(afterApproval.approvedUnpaidRewards, 1, "approvedUnpaidRewards must be 1");

    // 6. Step D: Offline Payment Recording
    console.log("6. Recording Offline Payment via referral_admin_record_payment...");
    const paymentPool = new pg.Pool({
      host: "127.0.0.1",
      port,
      database: "postgres",
      user: "referral_admin_reward_api",
      password: rewardPassword,
      ssl: false,
    });
    const paymentClient = await paymentPool.connect();
    try {
      await paymentClient.query("begin");
      await paymentClient.query("set local role referral_admin_reward_api");
      await paymentClient.query(
        "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
        [adminUserId, JSON.stringify({ sub: adminUserId, session_id: adminSessionId })]
      );

      await paymentClient.query(
        "select public.referral_admin_record_payment($1, now(), $2)",
        [testReferralId, "OFFLINE-TEST-TX-001"]
      );
      await paymentClient.query("commit");
    } finally {
      paymentClient.release();
      await paymentPool.end();
    }

    // Verify overview: approvedUnpaidRewards decreased back to 0, and paidTotals reflects EUR 170.00
    const afterPayment = await getOverviewMetrics();
    console.log("AFTER OFFLINE PAYMENT RECORDING:", JSON.stringify(afterPayment));
    assert.equal(afterPayment.approvedUnpaidRewards, 0, "approvedUnpaidRewards must return to 0");
    assert.ok(afterPayment.paidTotals.length > 0, "paidTotals must have at least one entry");
    const eurPayment = afterPayment.paidTotals.find((t) => t.currency === "EUR");
    assert.ok(eurPayment, "EUR payment must exist in paidTotals");
    assert.equal(eurPayment.amount, "170.00", "EUR payment amount must be 170.00");
    console.log("VERIFIED PAID TOTALS RECORDED:", JSON.stringify(eurPayment));

    // 7. Step E: Participant Dashboard View Verification
    console.log("7. Verifying Participant Dashboard View against persisted record...");
    const participantQuery = await superClient.query(`
      select
        r.id as referral_id,
        r.admission_confirmation_status,
        r.registration_confirmation_status,
        q.decision as reward_decision,
        q.approval_status as reward_approval,
        q.reward_amount,
        q.currency,
        p.paid_at,
        p.internal_reference
      from public.referrals r
      left join public.referral_reward_qualifications q on q.referral_id = r.id
      left join public.referral_reward_payments p on p.qualification_id = q.id
      where r.id = '${testReferralId}' and r.referrer_id = '${participantUserId}';
    `);

    assert.equal(participantQuery.rowCount, 1);
    const pRow = participantQuery.rows[0];
    console.log("PARTICIPANT DASHBOARD RECORD:", JSON.stringify(pRow));
    assert.equal(pRow.admission_confirmation_status, "confirmed");
    assert.equal(pRow.registration_confirmation_status, "confirmed");
    assert.equal(pRow.reward_decision, "qualified");
    assert.equal(pRow.reward_approval, "approved");
    assert.ok(pRow.paid_at !== null, "paid_at timestamp must be present");
    assert.equal(pRow.internal_reference, "OFFLINE-TEST-TX-001");
    assert.equal(pRow.currency, "EUR");
    assert.equal(pRow.reward_amount, "170.00");

    // 8. Step F: Safely clean up isolated test records
    console.log("8. Safely cleaning up isolated test records...");
    await cleanUp(superClient);

    // 9. Step G: Verify metrics returned exactly to baseline
    const finalMetrics = await getOverviewMetrics();
    console.log("9. FINAL OVERVIEW METRICS AFTER CLEANUP:", JSON.stringify(finalMetrics));
    assert.deepEqual(finalMetrics, baseline, "Metrics must exactly match baseline after cleanup");
    console.log("=== ALL REAL-DATA VERIFICATION STEPS PASSED SUCCESSFULLY ===");
  } finally {
    superClient.release();
    await superPool.end();
    await readPool.end();
  }
}

async function ensureAdminAccount(client) {
  await client.query(`
    insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
    values ('${adminUserId}', 'authenticated', 'authenticated', 'test-admin-realdata@franklyedu.test', 'encrypted', now())
    on conflict (id) do nothing;

    insert into auth.sessions (id, user_id, created_at, updated_at)
    values ('${adminSessionId}', '${adminUserId}', now(), now())
    on conflict (id) do nothing;

    insert into public.referral_participants (user_id, role, referral_code)
    values ('${adminUserId}', 'admin', 'ADMINTESTCODE00000000000000000001')
    on conflict (user_id) do nothing;
  `);
}

async function cleanUp(client) {
  await client.query(`
    alter table public.referral_reward_decision_history disable trigger reward_decision_history_immutable;
    alter table public.referral_manual_verification_history disable trigger referral_manual_verification_history_row_immutable;
    alter table public.referral_review_history disable trigger referral_review_history_row_immutable;

    delete from public.referral_reward_payments where qualification_id in (
      select id from public.referral_reward_qualifications where referral_id = '${testReferralId}'
    );
    delete from public.referral_reward_decision_history where qualification_id in (
      select id from public.referral_reward_qualifications where referral_id = '${testReferralId}'
    );
    delete from public.referral_reward_qualifications where referral_id = '${testReferralId}';
    delete from public.referral_manual_verification_history where referral_id = '${testReferralId}';
    delete from public.referral_review_history where referral_id = '${testReferralId}';
    delete from public.referral_audit_events where entity_id = '${testReferralId}';
    delete from public.referrals where id = '${testReferralId}';

    alter table public.referral_review_history enable trigger referral_review_history_row_immutable;
    alter table public.referral_manual_verification_history enable trigger referral_manual_verification_history_row_immutable;
    alter table public.referral_reward_decision_history enable trigger reward_decision_history_immutable;

    delete from public.referral_submission_rate_limits where participant_id in ('${adminUserId}', '${participantUserId}');
    delete from public.referral_participants where user_id = '${participantUserId}';
    delete from auth.sessions where user_id = '${participantUserId}';
    delete from auth.users where id = '${participantUserId}';
  `);
}

async function getOverviewMetrics() {
  const client = await readPool.connect();
  try {
    await client.query("begin");
    await client.query("set local role referral_admin_read");
    await client.query(
      "select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)",
      [adminUserId, JSON.stringify({ sub: adminUserId, session_id: adminSessionId })]
    );

    const totals = await client.query('select public.referral_admin_payment_totals() as "paidTotals"');
    const counts = await client.query(`
      select
        (select count(*)::integer from public.referrals) as "submittedReferrals",
        (select count(*)::integer from public.referrals where review_status = 'pending') as "referralsAwaitingReview",
        (select count(*)::integer from public.referral_reward_qualifications where decision = 'qualified' and approval_status = 'approved' and not public.referral_admin_reward_paid(id)) as "approvedUnpaidRewards",
        (select count(distinct entity_id)::integer from public.referral_audit_events where event_type = 'referral.registration_confirmed') as "confirmedRegistrations",
        (select count(distinct actor_user_id)::integer from public.referral_audit_events where event_type = 'participant.account_bootstrapped') as "participantAccounts"
    `);
    await client.query("commit");
    return {
      ...counts.rows[0],
      paidTotals: totals.rows[0].paidTotals,
    };
  } finally {
    client.release();
  }
}

run().catch((err) => {
  console.error("FATAL ERROR in real-data verification workflow:", err);
  process.exit(1);
});
