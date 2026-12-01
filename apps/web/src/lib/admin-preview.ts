export type AdminWorkspaceMode = "disabled" | "synthetic-preview" | "staging" | "production";

export function getAdminWorkspaceMode(isDevelopment: boolean): AdminWorkspaceMode {
  return isDevelopment ? "synthetic-preview" : "disabled";
}
