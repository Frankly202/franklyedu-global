import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import type { AdminCapability } from "../../../api/src/admin-auth";
import {
  parseAdminReadSearch,
  type AdminQueueResult,
  type AdminSettings,
  type AdminWorkspaceData,
} from "./admin-reads";

type AdminSessionState = "signed-in" | "signed-out" | "unavailable" | "disabled";

type WorkspaceResponse = {
  session: AdminSessionState;
  data: AdminWorkspaceData;
};

export type AdminShellResponse = {
  session: AdminSessionState;
  capabilities: AdminCapability[];
  source?: AdminWorkspaceData["source"];
  authenticated: boolean;
};

export type AdminOverviewResponse = {
  session: AdminSessionState;
  capabilities: AdminCapability[];
  source?: AdminWorkspaceData["source"];
  overview?: AdminWorkspaceData["overview"];
  activity?: AdminQueueResult;
};

export type AdminSettingsResponse = {
  session: AdminSessionState;
  capabilities: AdminCapability[];
  source?: AdminWorkspaceData["source"];
  settings?: AdminSettings;
};

type ResolvedTransport =
  | { kind: "disabled" }
  | { kind: "unavailable"; source?: AdminWorkspaceData["source"] }
  | { kind: "signed-out"; source?: AdminWorkspaceData["source"] }
  | {
      kind: "ready";
      source?: AdminWorkspaceData["source"];
      authenticated: boolean;
      transport: (path: string, init: RequestInit) => Promise<Response>;
      credential: string;
    };

async function resolveAdminTransport(): Promise<ResolvedTransport> {
  const {
    isLocalAdminDev,
    isProductionAdminEnabled,
    isStagingAdminEnabled,
    isStagingPreviewMockEnabled,
    localAdminReadTransport,
    adminSession,
  } = await import("./admin-login.server");

  const localDev = isLocalAdminDev();
  const stagingEnabled = !localDev && isStagingAdminEnabled();
  const productionEnabled = !localDev && !stagingEnabled && isProductionAdminEnabled();

  if (!localDev && !stagingEnabled && !productionEnabled) {
    return { kind: "disabled" };
  }

  // Staging UI preview with representative mock data: STILL requires real admin authentication!
  if (stagingEnabled && isStagingPreviewMockEnabled()) {
    const authState = await adminSession().catch(() => "unavailable" as const);
    if (authState === "disabled") return { kind: "disabled" };
    if (authState === "unavailable") return { kind: "unavailable", source: "staging-preview-mock" };
    if (authState !== "signed-in") return { kind: "signed-out", source: "staging-preview-mock" };
    const { createSyntheticAdminTransport, syntheticAdminCredential } =
      await import("./admin-synthetic.server");
    return {
      kind: "ready",
      source: "staging-preview-mock",
      authenticated: true,
      transport: createSyntheticAdminTransport(),
      credential: syntheticAdminCredential,
    };
  }

  const readFlag = productionEnabled
    ? process.env["ADMIN_PRODUCTION_READ_ENABLED"]
    : stagingEnabled
      ? process.env["ADMIN_STAGING_READ_ENABLED"]
      : process.env["ADMIN_READ_LOCAL_ENABLED"];

  if (readFlag && readFlag !== "false" && readFlag !== "true") {
    console.error(JSON.stringify({ event: "admin_local_read_configuration_invalid" }));
    return { kind: "unavailable" };
  }
  if ((stagingEnabled || productionEnabled) && readFlag !== "true") {
    return { kind: "disabled" };
  }

  if (readFlag === "true") {
    const source = productionEnabled
      ? ("production-database" as const)
      : stagingEnabled
        ? ("staging-database" as const)
        : ("local-database" as const);
    try {
      const connection = await localAdminReadTransport();
      if (!connection) return { kind: "signed-out", source };
      return {
        kind: "ready",
        source,
        authenticated: true,
        transport: connection.transport,
        credential: connection.credential,
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "admin_local_read_failure",
          errorType: error instanceof Error ? error.name : "UnknownError",
        }),
      );
      return { kind: "unavailable", source };
    }
  }

  // Local development synthetic preview (no live DB configured)
  const { createSyntheticAdminTransport, syntheticAdminCredential } =
    await import("./admin-synthetic.server");
  const session = await adminSession().catch(() => "signed-out" as const);
  return {
    kind: "ready",
    source: undefined,
    authenticated: session === "signed-in",
    transport: createSyntheticAdminTransport(),
    credential: syntheticAdminCredential,
  };
}

export const getAdminShellSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminShellResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const resolved = await resolveAdminTransport();
    if (resolved.kind !== "ready") {
      return {
        session: resolved.kind,
        capabilities: [],
        source: "source" in resolved ? resolved.source : undefined,
        authenticated: false,
      };
    }
    const { loadAdminSessionCapabilities } = await import("./admin-read-client.server");
    const check = await loadAdminSessionCapabilities(resolved.transport, resolved.credential);
    if (check.status !== "authorized") {
      return {
        session:
          check.status === "expired" || check.status === "forbidden" ? "signed-out" : "unavailable",
        capabilities: [],
        source: resolved.source,
        authenticated: false,
      };
    }
    return {
      session: resolved.authenticated ? "signed-in" : "signed-out",
      capabilities: check.capabilities,
      source: resolved.source,
      authenticated: resolved.authenticated,
    };
  },
);

export const getAdminOverviewWorkspace = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminOverviewResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const resolved = await resolveAdminTransport();
    if (resolved.kind !== "ready") {
      return {
        session: resolved.kind,
        capabilities: [],
        source: "source" in resolved ? resolved.source : undefined,
      };
    }
    const { loadAdminSessionCapabilities, loadAdminDashboard } =
      await import("./admin-read-client.server");
    const check = await loadAdminSessionCapabilities(resolved.transport, resolved.credential);
    if (check.status !== "authorized") {
      return {
        session:
          check.status === "expired" || check.status === "forbidden" ? "signed-out" : "unavailable",
        capabilities: [],
        source: resolved.source,
      };
    }
    const dashboard = await loadAdminDashboard(
      resolved.transport,
      resolved.credential,
      check.capabilities,
    );
    if (dashboard.denied) {
      return {
        session: "signed-out",
        capabilities: [],
        source: resolved.source,
      };
    }
    return {
      session: resolved.authenticated ? "signed-in" : "signed-out",
      capabilities: check.capabilities,
      source: resolved.source,
      overview: dashboard.overview,
      activity: dashboard.activity,
    };
  },
);

export const getAdminQueueWorkspace = createServerFn({ method: "GET" })
  .validator((input: unknown) => parseAdminReadSearch(input))
  .handler(async ({ data }): Promise<WorkspaceResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const resolved = await resolveAdminTransport();
    if (resolved.kind !== "ready") {
      return {
        session: resolved.kind,
        data: {
          search: data,
          capabilities: [],
          result: { status: resolved.kind === "signed-out" ? "expired" : "unavailable" },
          source: "source" in resolved ? resolved.source : undefined,
        },
      };
    }
    const { loadAdminRead } = await import("./admin-read-client.server");
    const workspace = await loadAdminRead(data, resolved.transport, resolved.credential);
    return {
      session:
        workspace.result.status === "expired"
          ? "signed-out"
          : resolved.authenticated
            ? "signed-in"
            : "signed-out",
      data: { ...workspace, source: resolved.source },
    };
  });

export const getAdminSettingsWorkspace = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminSettingsResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const resolved = await resolveAdminTransport();
    if (resolved.kind !== "ready") {
      return {
        session: resolved.kind,
        capabilities: [],
        source: "source" in resolved ? resolved.source : undefined,
      };
    }
    const { loadAdminSessionCapabilities, loadAdminSettings } =
      await import("./admin-read-client.server");
    const check = await loadAdminSessionCapabilities(resolved.transport, resolved.credential);
    if (check.status !== "authorized") {
      return {
        session:
          check.status === "expired" || check.status === "forbidden" ? "signed-out" : "unavailable",
        capabilities: [],
        source: resolved.source,
      };
    }
    const settings = await loadAdminSettings(
      resolved.transport,
      resolved.credential,
      check.capabilities,
    );
    if (settings.denied) {
      return {
        session: "signed-out",
        capabilities: [],
        source: resolved.source,
      };
    }
    return {
      session: resolved.authenticated ? "signed-in" : "signed-out",
      capabilities: check.capabilities,
      source: resolved.source,
      settings: settings.settings,
    };
  },
);

export const getAdminReadWorkspace = createServerFn({ method: "GET" })
  .validator((input: unknown) => parseAdminReadSearch(input))
  .handler(async ({ data }): Promise<WorkspaceResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const resolved = await resolveAdminTransport();
    if (resolved.kind !== "ready") {
      return {
        session: resolved.kind,
        data: {
          search: data,
          capabilities: [],
          result: { status: resolved.kind === "signed-out" ? "expired" : "unavailable" },
          source: "source" in resolved ? resolved.source : undefined,
        },
      };
    }
    const { loadAdminRead, loadAdminDashboard, loadAdminSettings } =
      await import("./admin-read-client.server");
    const workspace = await loadAdminRead(data, resolved.transport, resolved.credential);
    if (workspace.capabilities.length) {
      const [dashboard, settings] = await Promise.all([
        workspace.result.status === "ready"
          ? loadAdminDashboard(resolved.transport, resolved.credential, workspace.capabilities)
          : Promise.resolve(null),
        loadAdminSettings(resolved.transport, resolved.credential, workspace.capabilities),
      ]);
      if (dashboard?.denied || settings.denied) {
        return {
          session: "signed-out",
          data: {
            search: data,
            capabilities: [],
            result: { status: "expired" },
            source: resolved.source,
          },
        };
      }
      if (dashboard) {
        workspace.overview = dashboard.overview;
        workspace.activity = dashboard.activity;
      }
      workspace.settings = settings.settings;
    }
    return {
      session:
        workspace.result.status === "expired"
          ? "signed-out"
          : resolved.authenticated
            ? "signed-in"
            : "signed-out",
      data: { ...workspace, source: resolved.source },
    };
  });
