import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { ProjectSnapshot } from '@/core/archive/project-archive';
import { storageDatabase } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { Progress } from '@/shared/components/ui/progress';
import { useExportTask } from './use-export-task';

export function RestoreProject() {
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const task = useExportTask();
  const [candidate, setCandidate] = useState<ProjectSnapshot | null>(null);
  const choose = async (file: File) => {
    setCandidate(null);
    const result = await task.run(async (options) => {
      const { readProjectArchive } =
        await import('@/infrastructure/archive/project-archive');
      return readProjectArchive(file, options);
    });
    if (result) setCandidate(result);
  };
  const restore = async () => {
    if (!candidate) return;
    const result = await task.run(async (options) => {
      const { restoreProject } =
        await import('@/infrastructure/repositories/project-portability');
      return restoreProject(storageDatabase, candidate, options);
    });
    if (result) {
      setCandidate(null);
      toast.success(`Restored "${result.name}".`);
      navigate(`/projects/${result.id}`);
    }
  };
  return (
    <div className="min-w-0 space-y-2">
      <input
        ref={input}
        className="sr-only"
        type="file"
        aria-label="Project archive"
        accept=".mindsprite"
        disabled={task.pending}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void choose(file);
        }}
      />
      <Button
        variant="outline"
        disabled={task.pending}
        onClick={() => input.current?.click()}
      >
        <Upload aria-hidden="true" />
        Restore project
      </Button>
      {task.pending && (
        <div className="flex items-center gap-2">
          <Progress
            aria-label="Restore progress"
            max={1}
            value={task.progress}
            className="w-28"
          />
          <Button size="sm" variant="ghost" onClick={task.cancel}>
            Cancel restore
          </Button>
        </div>
      )}
      {candidate && (
        <div
          className="max-w-sm space-y-2 rounded-md border bg-surface p-3 text-sm"
          role="region"
          aria-label="Restore preview"
        >
          <p className="font-medium break-words">{candidate.project.name}</p>
          <p className="text-xs text-muted-foreground">
            {candidate.assets.length} images · {candidate.frames.length} frames
            · {candidate.animations.length} animations
          </p>
          <p className="text-xs text-muted-foreground">
            Restore as a new project. Existing projects are kept.
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={task.pending}
              onClick={() => void restore()}
            >
              Restore as new project
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={task.pending}
              onClick={() => setCandidate(null)}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}
      <p role="status" className="max-w-sm text-xs text-muted-foreground">
        {task.message}
      </p>
    </div>
  );
}
