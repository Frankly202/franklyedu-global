import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { parseAdminReadSearch, type AdminWorkspaceData } from "./admin-reads";

type WorkspaceResponse = {
  session: "signed-in" | "signed-out" | "unavailable" | "disabled";
  data: AdminWorkspaceData;
};

export const getAdminReadWorkspace = createServerFn({ method: "GET" })
  .validator((input: unknown) => parseAdminReadSearch(input))
  .handler(async ({ data }): Promise<WorkspaceResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    // Keep mock records and synthetic credentials off the browser and out of deployed builds.
    if (!import.meta.env.DEV)
      return {
        session: "disabled",
        data: { search: data, capabilities: [], result: { status: "unavailable" } },
      };
    const localRead = process.env["ADMIN_READ_LOCAL_ENABLED"];
    if (localRead && localRead !== "false" && localRead !== "true") {
      console.error(JSON.stringify({ event: "admin_local_read_configuration_invalid" }));
      return {
        session: "unavailable",
        data: { search: data, capabilities: [], result: { status: "unavailable" } },
      };
    }
    if (localRead === "true") {
      try {
        const [
          { loadAdminRead, loadAdminDashboard, loadAdminSettings },
          { localAdminReadTransport },
        ] = await Promise.all([
          import("./admin-read-client.server"),
          import("./admin-login.server"),
        ]);
        const connection = await localAdminReadTransport();
        if (!connection)
          return {
            session: "signed-out",
            data: {
              search: data,
              capabilities: [],
              result: { status: "expired" },
              source: "local-database",
            },
          };
        const workspace = await loadAdminRead(data, connection.transport, connection.credential);
        if (workspace.capabilities.length) {
          const dashboard =
            workspace.result.status === "ready"
              ? await loadAdminDashboard(
                  connection.transport,
                  connection.credential,
                  workspace.capabilities,
                )
              : null;
          const settings = await loadAdminSettings(
            connection.transport,
            connection.credential,
            workspace.capabilities,
          );
          if (dashboard?.denied || settings.denied)
            return {
              session: "signed-out",
              data: {
                search: data,
                capabilities: [],
                result: { status: "expired" },
                source: "local-database",
              },
            };
          if (dashboard) {
            workspace.overview = dashboard.overview;
            workspace.activity = dashboard.activity;
          }
          workspace.settings = settings.settings;
        }
        return {
          session: workspace.result.status === "expired" ? "signed-out" : "signed-in",
          data: { ...workspace, source: "local-database" },
        };
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "admin_local_read_failure",
            errorType: error instanceof Error ? error.name : "UnknownError",
          }),
        );
        return {
          session: "unavailable",
          data: {
            search: data,
            capabilities: [],
            result: { status: "unavailable" },
            source: "local-database",
          },
        };
      }
    }
    const [
      { loadAdminRead, loadAdminSettings },
      { createSyntheticAdminTransport, syntheticAdminCredential },
    ] = await Promise.all([
      import("./admin-read-client.server"),
      import("./admin-synthetic.server"),
    ]);
    const transport = createSyntheticAdminTransport();
    const workspace = await loadAdminRead(data, transport, syntheticAdminCredential);
    if (workspace.capabilities.length) {
      const settings = await loadAdminSettings(
        transport,
        syntheticAdminCredential,
        workspace.capabilities,
      );
      if (settings.denied)
        return {
          session: "signed-out",
          data: { search: data, capabilities: [], result: { status: "expired" } },
        };
      workspace.settings = settings.settings;
    }
    const { adminSession } = await import("./admin-login.server");
    const session = await adminSession().catch(() => "signed-out" as const);
    return {
      session: session === "signed-in" ? "signed-in" : "signed-out",
      data: workspace,
    };
  });
