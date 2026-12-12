import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { storageDatabase } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
export function ExampleProjects() {
  const navigate = useNavigate();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async (kind: 'lime' | 'blue') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const [{ createExampleSnapshot }, { restoreProject }] = await Promise.all(
        [
          import('./example-project'),
          import('@/infrastructure/repositories/project-portability'),
        ],
      );
      const project = await restoreProject(
        storageDatabase,
        await createExampleSnapshot(kind),
      );
      navigate(`/projects/${project.id}`);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Could not create example.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <section className="mt-8 border-t pt-6" aria-labelledby="examples-heading">
      <h2 id="examples-heading" className="text-lg font-medium">
        Try an example
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Eight original pixel frames, four directions, and Idle/Walk/Run
        animations. Each opens as a new editable project.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void load('lime')}
        >
          Open Lime walker
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void load('blue')}
        >
          Open Blue walker
        </Button>
      </div>
      {busy && (
        <p role="status" className="mt-3 text-sm">
          Creating example project…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      )}
    </section>
  );
}
