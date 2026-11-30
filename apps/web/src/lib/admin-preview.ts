export type AdminWorkspaceMode = "disabled" | "synthetic-preview";

export function getAdminWorkspaceMode(isDevelopment: boolean): AdminWorkspaceMode {
  return isDevelopment ? "synthetic-preview" : "disabled";
}
