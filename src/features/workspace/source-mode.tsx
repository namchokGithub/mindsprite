import { useWorkspace, useWorkspaceSession } from './workspace-context';
import { WorkspaceMessage } from './workspace-message';

export function Toolbar() {
  return null;
}

export function Inspector() {
  const { assets } = useWorkspace();
  const selectedId = useWorkspaceSession((state) => state.selectedId);
  const selected = assets.find((asset) => asset.id === selectedId);
  if (!selected)
    return (
      <WorkspaceMessage
        title="Nothing selected"
        description="Select a source image to inspect its properties."
      />
    );
  return (
    <div className="p-4">
      <h3 className="mb-5 text-xs font-medium text-muted-foreground">
        Source image
      </h3>
      <dl className="workspace-properties">
        <dt>Name</dt>
        <dd>{selected.name}</dd>
        <dt>Dimensions</dt>
        <dd>
          {selected.width} × {selected.height} px
        </dd>
        <dt>Format</dt>
        <dd>{selected.type.replace('image/', '').toUpperCase()}</dd>
        <dt>Size</dt>
        <dd>{selected.size.toLocaleString()} bytes</dd>
        <dt>Imported</dt>
        <dd>{new Date(selected.createdAt).toLocaleString()}</dd>
      </dl>
      <p className="mt-6 text-xs leading-6 text-muted-foreground">
        Original pixels are preserved. PNG export uses the original dimensions
        and transparency.
      </p>
    </div>
  );
}

export function CanvasOverlay() {
  return null;
}
