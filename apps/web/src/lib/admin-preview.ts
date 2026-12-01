export type AdminWorkspaceMode = "disabled" | "synthetic-preview" | "staging";

export function getAdminWorkspaceMode(isDevelopment: boolean): AdminWorkspaceMode {
  return isDevelopment ? "synthetic-preview" : "disabled";
}
