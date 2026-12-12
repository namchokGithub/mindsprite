import { useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Project } from '@/core/models/project';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { ProjectDialog } from '@/features/projects/project-dialog';
import { Button } from '@/shared/components/ui/button';
import { storageDatabase as db } from './storage';
import { formatStorageBytes } from './use-storage';
async function listProjectStorage() {
  return db.transaction(
    'r',
    [
      db.projects,
      db.assets,
      db.frames,
      db.collections,
      db.animations,
      db.workspaces,
      db.drafts,
    ],
    async () => {
      const projects = await db.projects.toArray();
      const totals = new Map(
        projects.map((project) => [project.id, project.bytes]),
      );
      // Read stored byte counters; do not decode image data or recalculate the ledger.
      for (const table of [
        db.assets,
        db.frames,
        db.collections,
        db.animations,
        db.workspaces,
        db.drafts,
      ]) {
        await table.each((row) =>
          totals.set(
            row.projectId,
            (totals.get(row.projectId) ?? 0) + row.bytes,
          ),
        );
      }
      return projects
        .map((project) => ({
          project,
          bytes: totals.get(project.id) ?? project.bytes,
        }))
        .sort((a, b) => b.bytes - a.bytes);
    },
  );
}
export function ProjectStorage() {
  const { state, retry } = useProjectQuery(listProjectStorage);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  return (
    <section
      className="settings-section mt-6"
      aria-labelledby="project-storage-heading"
    >
      <h2 id="project-storage-heading">Storage by project</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Back up a project before deleting it. Removing a project also removes
        its images, frames, animations, layout, and recovery draft.
      </p>
      {state.status === 'loading' && (
        <p role="status" className="mt-4">
          Loading projects…
        </p>
      )}
      {state.status === 'error' && (
        <Button className="mt-4" variant="outline" onClick={retry}>
          Retry project storage
        </Button>
      )}
      {state.status === 'ready' && (
        <ul className="mt-4 divide-y">
          {state.data.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">
              No project data stored.
            </li>
          )}
          {state.data.map(({ project, bytes }) => (
            <li
              key={project.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <Link
                to={`/projects/${project.id}`}
                className="min-w-0 flex-1 truncate text-sm hover:underline"
              >
                {project.name}
              </Link>
              <span className="font-mono text-xs">
                {formatStorageBytes(bytes)}
              </span>
              <Button asChild size="sm" variant="outline">
                <Link to={`/projects/${project.id}/export`}>Back up</Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Delete ${project.name}`}
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  setDeleting(project);
                }}
              >
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ProjectDialog
          action={{ type: 'delete', project: deleting }}
          onClose={() => setDeleting(null)}
          onComplete={() => setDeleting(null)}
          returnFocus={() =>
            trigger.current?.isConnected && trigger.current.focus()
          }
        />
      )}
    </section>
  );
}
