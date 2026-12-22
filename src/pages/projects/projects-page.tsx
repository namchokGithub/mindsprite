import { useRef, useState } from 'react';
import { FolderOpen, Plus, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import type { Project } from '@/core/models/project';
import {
  ProjectDialog,
  type ProjectAction,
} from '@/features/projects/project-dialog';
import { RestoreProject } from '@/features/export/restore-project';
import { ProjectMenu } from '@/features/projects/project-menu';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';

import { ExampleProjects } from '@/features/examples/example-projects';
import { ProjectContextMenu } from '@/features/projects/project-context-menu';

const loadProjects = () => projectRepository.listProjects();
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function ProjectsPage() {
  const { state, retry } = useProjectQuery(loadProjects);
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState<'all' | 'recent'>('all');
  const [action, setAction] = useState<ProjectAction | null>(null);
  const [message, setMessage] = useState('');
  const focusTarget = useRef<HTMLButtonElement | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const projects = state.status === 'ready' ? state.data : [];
  const matching = projects.filter((project) =>
    project.name
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  const visible = [...matching].sort((a, b) => {
    if (view === 'recent' || sort === 'updated')
      return b.updatedAt - a.updatedAt || a.id.localeCompare(b.id);
    if (sort === 'created')
      return b.createdAt - a.createdAt || a.id.localeCompare(b.id);
    const byName =
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: 'base',
      }) || a.id.localeCompare(b.id);
    return sort === 'name-desc' ? -byName : byName;
  });
  const displayed = view === 'recent' ? visible.slice(0, 6) : visible;

  const complete = (project?: Project) => {
    setAction(null);
    if ((action?.type === 'create' || action?.type === 'duplicate') && project)
      navigate(`/projects/${project.id}`);
    else
      setMessage(
        action?.type === 'delete' ? 'Project deleted.' : 'Project renamed.',
      );
  };

  return (
    <div className="page-container">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="page-heading mb-0">
          <h1>Projects</h1>
          <p>A home for your characters, one project at a time.</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <RestoreProject />
          <Button
            ref={createButton}
            disabled={state.status !== 'ready'}
            onClick={() => {
              focusTarget.current = createButton.current;
              setAction({ type: 'create' });
            }}
          >
            <Plus aria-hidden="true" />
            New project
          </Button>
        </div>
      </div>
      {state.status === 'loading' && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading projects…
        </p>
      )}
      {state.status === 'error' && (
        <div role="alert">
          <p className="mb-4 text-sm">
            Projects could not be loaded. Allow site storage in your browser and
            retry.
          </p>
          <Button variant="outline" onClick={retry}>
            Retry projects
          </Button>
        </div>
      )}
      {state.status === 'ready' && (
        <>
          {projects.length > 0 && (
            <div className="project-toolbar">
              <div
                className="flex gap-1"
                role="group"
                aria-label="Project view"
              >
                <Button
                  variant={view === 'all' ? 'outline' : 'ghost'}
                  size="sm"
                  aria-pressed={view === 'all'}
                  onClick={() => setView('all')}
                >
                  All projects
                </Button>
                <Button
                  variant={view === 'recent' ? 'outline' : 'ghost'}
                  size="sm"
                  aria-pressed={view === 'recent'}
                  onClick={() => setView('recent')}
                >
                  Recent
                </Button>
              </div>
              <div className="relative w-full min-w-0 sm:max-w-xs sm:flex-1">
                <Search
                  size={15}
                  className="pointer-events-none absolute top-3 left-3 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Search projects"
                  placeholder="Search projects…"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <Select
                value={view === 'recent' ? 'updated' : sort}
                disabled={view === 'recent'}
                onValueChange={setSort}
              >
                <SelectTrigger
                  aria-label="Sort projects"
                  className="h-9 w-auto min-w-36"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Last modified</SelectItem>
                  <SelectItem value="created">Newest created</SelectItem>
                  <SelectItem value="name">Name A–Z</SelectItem>
                  <SelectItem value="name-desc">Name Z–A</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {view === 'recent' && projects.length > 0 && (
            <p className="mb-4 text-xs text-muted-foreground">
              Up to six matching projects, ordered by last modification.
            </p>
          )}
          {projects.length === 0 ? (
            <section
              className="empty-state"
              aria-labelledby="projects-empty-heading"
            >
              <FolderOpen size={36} strokeWidth={1.25} aria-hidden="true" />
              <h2 id="projects-empty-heading">
                Make room for your first sprite
              </h2>
              <p>
                Create a project to get started. Your work stays in this
                browser.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  focusTarget.current = createButton.current;
                  setAction({ type: 'create' });
                }}
              >
                Create your first project
              </Button>
            </section>
          ) : displayed.length === 0 ? (
            <div className="empty-state">
              <h2>No matching projects</h2>
              <p>Try a different name or clear your search.</p>
              <Button variant="outline" onClick={() => setSearch('')}>
                Clear search
              </Button>
            </div>
          ) : (
            <div className="project-grid">
              {displayed.map((project) => (
                <ProjectContextMenu
                  key={project.id}
                  onAction={(type) => {
                    focusTarget.current = createButton.current;
                    setAction({ type, project });
                  }}
                >
                  <article
                    tabIndex={0}
                    className="project-card"
                    aria-label={project.name}
                  >
                    <Link
                      to={`/projects/${project.id}`}
                      className="project-thumbnail"
                      aria-label={`Open ${project.name}`}
                    >
                      <img
                        src={`${import.meta.env.BASE_URL}images/mindsprite-128x128.png`}
                        width={128}
                        height={128}
                        alt=""
                        loading="lazy"
                      />
                    </Link>
                    <div className="flex min-w-0 items-start justify-between gap-2 p-4">
                      <div className="min-w-0">
                        <h2 className="mb-2 text-sm font-medium">
                          <Link
                            to={`/projects/${project.id}`}
                            className="block truncate hover:underline"
                            title={project.name}
                          >
                            {project.name}
                          </Link>
                        </h2>
                        <p className="text-xs leading-5 text-muted-foreground">
                          Modified{' '}
                          <time
                            dateTime={new Date(project.updatedAt).toISOString()}
                          >
                            {dateFormat.format(project.updatedAt)}
                          </time>
                        </p>
                      </div>
                      <ProjectMenu
                        name={project.name}
                        onAction={(type, trigger) => {
                          focusTarget.current = trigger;
                          setAction({ type, project });
                        }}
                      />
                    </div>
                  </article>
                </ProjectContextMenu>
              ))}
            </div>
          )}
        </>
      )}
      <p className="mt-4 text-sm text-muted-foreground" role="status">
        {message}
      </p>
      <ExampleProjects />
      {action && (
        <ProjectDialog
          action={action}
          onClose={() => setAction(null)}
          onComplete={complete}
          returnFocus={() => {
            if (focusTarget.current?.isConnected) focusTarget.current.focus();
            else createButton.current?.focus();
          }}
        />
      )}
    </div>
  );
}
