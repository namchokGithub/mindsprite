import { useCallback, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { DraftRecovery } from '@/features/storage/draft-recovery';
import { AssetLibrary } from '@/features/assets/asset-library';
import type { Project } from '@/core/models/project';
import {
  ProjectDialog,
  type ProjectAction,
} from '@/features/projects/project-dialog';
import { ProjectMenu } from '@/features/projects/project-menu';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';

export function ProjectPage() {
  const { projectId = '' } = useParams();
  return <ProjectDetails key={projectId} projectId={projectId} />;
}

function ProjectDetails({ projectId }: { projectId: string }) {
  const query = useCallback(
    () => projectRepository.getProjectOverview(projectId),
    [projectId],
  );
  const { state, retry } = useProjectQuery(query);
  const overview = state.status === 'ready' ? state.data : undefined;
  const navigate = useNavigate();
  const [action, setAction] = useState<ProjectAction | null>(null);
  const [message, setMessage] = useState('');
  const focusTarget = useRef<HTMLButtonElement | null>(null);
  const complete = (project?: Project) => {
    setAction(null);
    if (!project) navigate('/projects');
    else if (action?.type === 'duplicate') navigate(`/projects/${project.id}`);
    else setMessage('Project renamed.');
  };
  return (
    <div className="page-container">
      <div className="mb-6 flex flex-wrap gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link to="/projects">
            <ArrowLeft aria-hidden="true" />
            All projects
          </Link>
        </Button>
        {overview && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/projects/${projectId}`}>Open workspace</Link>
          </Button>
        )}
        {overview && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/projects/${projectId}/export`}>Export Center</Link>
          </Button>
        )}
      </div>
      {state.status === 'loading' && <p role="status">Loading project…</p>}
      {state.status === 'error' && (
        <div role="alert">
          <p className="mb-4">
            Project storage is unavailable. Allow site storage, then retry.
          </p>
          <Button variant="outline" onClick={retry}>
            Retry project
          </Button>
        </div>
      )}
      {state.status === 'ready' &&
        (overview ? (
          <>
            <div className="mb-8 flex min-w-0 items-start justify-between gap-4">
              <div className="page-heading mb-0 min-w-0">
                <h1 className="break-words">{overview.project.name}</h1>
                <p>Saved locally in this browser.</p>
              </div>
              <ProjectMenu
                name={overview.project.name}
                onAction={(type, trigger) => {
                  focusTarget.current = trigger;
                  setAction({ type, project: overview.project });
                }}
              />
            </div>
            <section className="project-summary" aria-label="Project details">
              <img
                src={`${import.meta.env.BASE_URL}images/mindsprite-128x128.png`}
                alt=""
                width={128}
                height={128}
              />
              <dl className="grid min-w-0 gap-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Created</dt>
                  <dd className="mt-1">
                    {new Date(overview.project.createdAt).toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Last modified</dt>
                  <dd className="mt-1">
                    {new Date(overview.project.updatedAt).toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Source images</dt>
                  <dd className="mt-1">{overview.sourceAssetCount}</dd>
                </div>
              </dl>
            </section>
            {overview.hasDraft && (
              <p
                className="mt-6 rounded-md border p-4 text-sm leading-6"
                role="status"
              >
                This project has an unsaved recovery draft. Its saved name is
                protected from renaming until you recover or discard the draft.
              </p>
            )}
            <div className="my-4">
              <DraftRecovery projectId={projectId} />
            </div>
            <AssetLibrary projectId={projectId} />
          </>
        ) : (
          <div className="page-heading">
            <h1>Project not found</h1>
            <p>
              It may have been deleted in another tab or browser session. Return
              to your projects to continue.
            </p>
          </div>
        ))}
      <p className="mt-4 text-sm text-muted-foreground" role="status">
        {message}
      </p>
      {action && (
        <ProjectDialog
          action={action}
          onClose={() => setAction(null)}
          onComplete={complete}
          returnFocus={() =>
            focusTarget.current?.isConnected && focusTarget.current.focus()
          }
        />
      )}
    </div>
  );
}
