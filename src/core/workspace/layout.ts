export interface WorkspaceLayout {
  explorerWidth: number;
  inspectorWidth: number;
  explorerCollapsed: boolean;
  inspectorCollapsed: boolean;
}
export interface WorkspaceRecord extends WorkspaceLayout {
  projectId: string;
}
export const MIN_PANEL_WIDTH = 240;
export const MAX_PANEL_WIDTH = 320;
export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  explorerWidth: 260,
  inspectorWidth: 280,
  explorerCollapsed: false,
  inspectorCollapsed: false,
};
export function validateWorkspaceLayout(layout: WorkspaceLayout): void {
  for (const width of [layout.explorerWidth, layout.inspectorWidth]) {
    if (
      !Number.isInteger(width) ||
      width < MIN_PANEL_WIDTH ||
      width > MAX_PANEL_WIDTH
    )
      throw new Error('Workspace panels must be 240–320 px wide.');
  }
  if (
    typeof layout.explorerCollapsed !== 'boolean' ||
    typeof layout.inspectorCollapsed !== 'boolean'
  )
    throw new Error('Invalid workspace panel state.');
}
