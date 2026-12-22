import {
  matchesShortcut,
  usePreferencesStore,
} from '@/features/preferences/preferences-store';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { useStore } from 'zustand';
import {
  ArrowLeft,
  Download,
  FolderOpen,
  Hand,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Scan,
  Grid2X2,
} from 'lucide-react';
import type { Project } from '@/core/models/project';
import { fitViewport, zoomAround, type Size } from '@/core/workspace/viewport';
import { projectRepository } from '@/features/storage/storage';
import { DraftRecovery } from '@/features/storage/draft-recovery';
import { StorageStatus } from '@/features/storage/storage-status';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { ProjectMenu } from '@/features/projects/project-menu';
import {
  ProjectDialog,
  type ProjectAction,
} from '@/features/projects/project-dialog';
import { AssetThumbnail } from '@/features/assets/asset-image';
import { CanvasViewport } from '@/features/workspace/canvas-viewport';
import { isShortcutBlocked } from '@/features/workspace/keyboard';
import { getEditorMode } from '@/features/workspace/editor-modes';
import { AnimationProvider } from '@/features/animation/animation-provider';
import { AnimationPreview } from '@/features/animation/animation-preview';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { AnimationTimeline } from '@/features/animation/animation-timeline';
import { FrameStrip } from '@/features/workspace/frame-strip';
import { HistoryControls } from '@/features/workspace/history-controls';
import { ModeSwitcher } from '@/features/workspace/mode-switcher';
import { useWorkspace } from '@/features/workspace/workspace-context';
import { WorkspaceProvider } from '@/features/workspace/workspace-provider';
import { useWorkspaceLayout } from '@/features/workspace/use-layout';
import { ResizeHandle } from '@/features/workspace/resize-handle';
import { WorkspaceMessage } from '@/features/workspace/workspace-message';
import {
  downloadPng,
  exportSourcePng,
} from '@/infrastructure/browser/asset-images';
import { Button } from '@/shared/components/ui/button';

async function loadWorkspace(projectId: string) {
  const [overview, layout, assets] = await Promise.all([
    projectRepository.getProjectOverview(projectId),
    projectRepository.getWorkspaceLayout(projectId),
    projectRepository.listSourceAssets(projectId),
  ]);
  return overview ? { ...overview, layout, assets } : null;
}
type WorkspaceData = NonNullable<Awaited<ReturnType<typeof loadWorkspace>>>;

export function WorkspacePage() {
  const { projectId = '' } = useParams();
  return <WorkspaceRoute key={projectId} projectId={projectId} />;
}
function WorkspaceRoute({ projectId }: { projectId: string }) {
  const query = useCallback(() => loadWorkspace(projectId), [projectId]);
  const { state, retry } = useProjectQuery(query);
  const back = (
    <Button asChild variant="outline">
      <Link to="/projects">All projects</Link>
    </Button>
  );
  if (state.status === 'loading')
    return (
      <div className="workspace-standalone">
        <WorkspaceMessage title="Loading workspace…" />
      </div>
    );
  if (state.status === 'error')
    return (
      <div className="workspace-standalone">
        <WorkspaceMessage
          error
          title="Workspace unavailable"
          description="Allow local site storage in your browser, then retry."
          action={
            <div className="flex gap-2">
              <Button variant="outline" onClick={retry}>
                Retry workspace
              </Button>
              {back}
            </div>
          }
        />
      </div>
    );
  if (!state.data)
    return (
      <div className="workspace-standalone">
        <WorkspaceMessage
          title="Project not found"
          description="It may have been deleted in another tab. Return to your projects to continue."
          action={back}
        />
      </div>
    );
  return (
    <WorkspaceProvider project={state.data.project} assets={state.data.assets}>
      <AnimationProvider>
        <Workspace data={state.data} />
      </AnimationProvider>
    </WorkspaceProvider>
  );
}

function Workspace({ data }: { data: WorkspaceData }) {
  const { project, assets } = data;
  const navigate = useNavigate();
  const session = useStore(useWorkspace().session);
  const mode = getEditorMode(session.mode);
  const {
    layout,
    update,
    status: layoutStatus,
    retry: retryLayout,
    reset,
  } = useWorkspaceLayout(project.id, data.layout);
  const [size, setSize] = useState<Size>({ width: 1, height: 1 });
  const onSize = useCallback((next: Size) => setSize(next), []);
  const [action, setAction] = useState<ProjectAction | null>(null);
  const [message, setMessage] = useState('');
  const [exporting, setExporting] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement | null>(null);
  const exportController = useRef<AbortController | null>(null);
  const main = useRef<HTMLDivElement>(null);
  const active = useRef(true);
  const selected = assets.find((asset) => asset.id === session.selectedId);
  useEffect(() => {
    main.current?.focus({ preventScroll: true });
    active.current = true;
    return () => {
      active.current = false;
      exportController.current?.abort();
    };
  }, []);
  const fitTarget = session.fitTarget ?? selected;
  const fit = () => {
    if (fitTarget) session.setViewport(fitViewport(size, fitTarget));
  };
  const zoom = (scale: number) =>
    session.setViewport(
      zoomAround(
        session.viewport,
        { x: size.width / 2, y: size.height / 2 },
        scale,
      ),
    );
  const zoomPercent = Math.round(session.viewport.scale * 100);
  const presets = [10, 25, 50, 100, 200, 400, 800, 1600];
  const manage = (
    <Button asChild variant="outline" size="sm">
      <Link to={`/projects/${project.id}/assets`}>Import images</Link>
    </Button>
  );
  const exportPng = async () => {
    if (!selected || exporting) return;
    exportController.current = new AbortController();
    const { signal } = exportController.current;
    setExporting(true);
    setMessage('Preparing PNG…');
    try {
      const source = await projectRepository.getSourceAsset(selected.id);
      if (!source)
        throw new Error(
          'This image is no longer available. Select another source image.',
        );
      const png = await exportSourcePng(source.blob, signal);
      if (!signal.aborted) {
        downloadPng(png, source.name);
        setMessage('PNG download started.');
        toast.success('PNG download started.');
      }
    } catch (error) {
      if (active.current) {
        const text =
          error instanceof Error
            ? error.message
            : 'PNG export failed. Try again.';
        setMessage(text);
        toast.error(text);
      }
    } finally {
      if (active.current) setExporting(false);
    }
  };
  const exportBinding = usePreferencesStore((state) => state.shortcuts.export);
  useEffect(() => {
    const exportShortcut = (event: KeyboardEvent) => {
      if (!matchesShortcut(event, exportBinding) || isShortcutBlocked(event))
        return;
      event.preventDefault();
      navigate(`/projects/${project.id}/export`, {
        state: { frameIds: [...session.frameSelection.ids] },
      });
    };
    window.addEventListener('keydown', exportShortcut);
    return () => window.removeEventListener('keydown', exportShortcut);
  }, [navigate, project.id, session.frameSelection.ids, exportBinding]);
  const complete = (result?: Project) => {
    setAction(null);
    if (!result) navigate('/projects');
    else if (action?.type === 'duplicate') navigate(`/projects/${result.id}`);
    else setMessage('Project renamed.');
  };
  const leftWidth = layout.explorerCollapsed ? 0 : layout.explorerWidth;
  const rightWidth = layout.inspectorCollapsed ? 0 : layout.inspectorWidth;
  return (
    <div className="workspace-root">
      <a
        className="skip-link"
        href="#workspace-main"
        onClick={(event) => {
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to canvas
      </a>
      <header className="workspace-header">
        <div className="flex min-w-0 basis-full items-center gap-3 sm:flex-1 sm:basis-auto">
          <Button asChild variant="ghost" size="icon">
            <Link to="/projects" aria-label="All projects">
              <ArrowLeft aria-hidden="true" />
            </Link>
          </Button>
          <img
            src={`${import.meta.env.BASE_URL}images/mindsprite-64x64.png`}
            alt=""
            width={28}
            height={28}
          />
          <h1 className="truncate text-sm font-semibold" title={project.name}>
            {project.name}
          </h1>
        </div>
        <ModeSwitcher />
        <div className="flex flex-wrap items-center gap-2">
          <HistoryControls onMessage={setMessage} />
          <DraftRecovery projectId={project.id} />
          <Button asChild variant="outline" size="sm">
            <Link to={`/projects/${project.id}/assets`}>Manage assets</Link>
          </Button>
          <Button
            size="sm"
            disabled={!selected || exporting}
            onClick={() => {
              void exportPng();
            }}
          >
            <Download aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export PNG'}
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link
              to={`/projects/${project.id}/export`}
              state={{ frameIds: [...session.frameSelection.ids] }}
            >
              Export Center
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to={`/projects/${project.id}/playground`}>Playground</Link>
          </Button>
          <ProjectMenu
            name={project.name}
            onAction={(type, trigger) => {
              menuTrigger.current = trigger;
              setAction({ type, project });
            }}
          />
        </div>
      </header>
      <div
        className="workspace-toolbar"
        role="toolbar"
        aria-label="Canvas tools"
      >
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!layout.explorerCollapsed}
          aria-expanded={!layout.explorerCollapsed}
          aria-controls="workspace-explorer"
          onClick={() =>
            update({ explorerCollapsed: !layout.explorerCollapsed })
          }
        >
          <PanelLeft aria-hidden="true" />
          Explorer
        </Button>
        <Button
          variant={session.tool === 'select' ? 'outline' : 'ghost'}
          size="icon"
          aria-label="Select tool"
          aria-pressed={session.tool === 'select'}
          disabled={!selected}
          onClick={() => session.setTool('select')}
        >
          <MousePointer2 aria-hidden="true" />
        </Button>
        <Button
          variant={session.tool === 'hand' ? 'outline' : 'ghost'}
          size="icon"
          aria-label="Pan tool"
          aria-pressed={session.tool === 'hand'}
          disabled={!selected}
          onClick={() => session.setTool('hand')}
        >
          <Hand aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="sm" disabled={!fitTarget} onClick={fit}>
          <Scan aria-hidden="true" />
          Fit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!selected}
          onClick={() => zoom(1)}
        >
          100%
        </Button>
        <Select
          disabled={!selected}
          value={String(zoomPercent)}
          onValueChange={(value) => zoom(Number(value) / 100)}
        >
          <SelectTrigger aria-label="Canvas zoom" className="h-8 w-22">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {!presets.includes(zoomPercent) && (
              <SelectItem value={String(zoomPercent)}>
                {zoomPercent}%
              </SelectItem>
            )}
            {presets.map((value) => (
              <SelectItem key={value} value={String(value)}>
                {value}%
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Checkerboard background"
          aria-pressed={session.checkerboard}
          onClick={session.toggleCheckerboard}
        >
          <Grid2X2 aria-hidden="true" />
        </Button>
        <Suspense fallback={null}>
          <mode.Toolbar />
        </Suspense>
        <span className="hidden min-w-0 flex-1 truncate px-2 text-xs text-muted-foreground lg:block">
          {selected?.name ?? 'Canvas'}
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!layout.inspectorCollapsed}
          aria-expanded={!layout.inspectorCollapsed}
          aria-controls="workspace-inspector"
          onClick={() =>
            update({ inspectorCollapsed: !layout.inspectorCollapsed })
          }
        >
          <PanelRight aria-hidden="true" />
          Inspector
        </Button>
      </div>
      <div
        ref={main}
        tabIndex={-1}
        id="workspace-main"
        className="workspace-main"
        style={{
          gridTemplateColumns: `${leftWidth}px ${leftWidth ? 6 : 0}px minmax(0, 1fr) ${rightWidth ? 6 : 0}px ${rightWidth}px`,
        }}
      >
        {!layout.explorerCollapsed && (
          <aside
            id="workspace-explorer"
            className="workspace-panel workspace-explorer"
            aria-label="Project explorer"
          >
            <h2>Project explorer</h2>
            <p className="workspace-project-name">
              <FolderOpen size={16} aria-hidden="true" />
              <span title={project.name}>{project.name}</span>
            </p>
            <h3 className="px-4 pb-2 text-xs text-muted-foreground">
              Source images
            </h3>
            {assets.length === 0 ? (
              <WorkspaceMessage title="No images yet" action={manage} />
            ) : (
              <div className="px-2 pb-4">
                {assets.map((asset) => (
                  <button
                    key={asset.id}
                    className="workspace-source"
                    aria-label={`Select image ${asset.name}`}
                    aria-pressed={selected?.id === asset.id}
                    onClick={() => {
                      if (session.selectedId !== asset.id) {
                        setMessage('');
                        session.select(asset.id, fitViewport(size, asset));
                      }
                    }}
                  >
                    <AssetThumbnail id={asset.id} name={asset.name} />
                    <span className="min-w-0">
                      <span className="block truncate" title={asset.name}>
                        {asset.name}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {asset.width} × {asset.height} px
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}
        {!layout.explorerCollapsed && (
          <ResizeHandle
            name="Project Explorer"
            side="left"
            width={layout.explorerWidth}
            onResize={(explorerWidth) => update({ explorerWidth })}
          />
        )}
        {session.mode === 'animation' ? (
          <AnimationPreview onSize={onSize} />
        ) : (
          <CanvasViewport
            selectedId={selected?.id ?? null}
            viewport={session.viewport}
            tool={session.tool}
            checkerboard={session.checkerboard}
            onViewport={session.setViewport}
            onSize={onSize}
            onFit={fit}
            onTool={session.setTool}
            onInspect={() => update({ inspectorCollapsed: false })}
            emptyAction={manage}
            overlay={
              <Suspense fallback={null}>
                <mode.CanvasOverlay />
              </Suspense>
            }
          />
        )}
        {!layout.inspectorCollapsed && (
          <ResizeHandle
            name="Inspector"
            side="right"
            width={layout.inspectorWidth}
            onResize={(inspectorWidth) => update({ inspectorWidth })}
          />
        )}
        {!layout.inspectorCollapsed && (
          <aside
            id="workspace-inspector"
            className="workspace-panel workspace-inspector"
            aria-label="Inspector"
          >
            <h2>Inspector</h2>
            <Suspense fallback={<WorkspaceMessage title="Loading…" />}>
              <mode.Inspector />
            </Suspense>
            <div className="border-t p-4">
              <Button variant="ghost" size="sm" onClick={reset}>
                Reset panel layout
              </Button>
            </div>
          </aside>
        )}
      </div>
      {session.mode === 'animation' ? <AnimationTimeline /> : <FrameStrip />}
      <footer className="workspace-status">
        <span className="flex min-w-0 flex-wrap items-center gap-3">
          <span>
            {selected
              ? `${selected.width} × ${selected.height} px · ${zoomPercent}%`
              : 'Select a source image'}
          </span>
          <span role="status" className="min-w-0 break-words">
            {message}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <span>{layoutStatus}</span>
          {layoutStatus.startsWith('Layout not saved:') && (
            <Button variant="ghost" size="sm" onClick={retryLayout}>
              Retry layout
            </Button>
          )}
        </span>
        <StorageStatus />
      </footer>
      {action && (
        <ProjectDialog
          action={action}
          onClose={() => setAction(null)}
          onComplete={complete}
          returnFocus={() => {
            if (menuTrigger.current?.isConnected) menuTrigger.current.focus();
          }}
        />
      )}
    </div>
  );
}
