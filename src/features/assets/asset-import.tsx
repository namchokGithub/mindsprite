import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';
import { prepareAssetImage } from '@/infrastructure/browser/asset-images';
import { projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

export function AssetImport({ projectId }: { projectId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const locked = useRef(false);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [showAllErrors, setShowAllErrors] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  const importFiles = async (files: File[]) => {
    if (locked.current || files.length === 0) return;
    locked.current = true;
    controller.current = new AbortController();
    const { signal } = controller.current;
    setBusy(true);
    setErrors([]);
    setShowAllErrors(false);
    let imported = 0;
    const failures: string[] = [];
    try {
      for (let index = 0; index < files.length; index++) {
        if (signal.aborted) break;
        const file = files[index];
        if (!file) continue;
        if (mounted.current)
          setStatus(`Importing ${index + 1} of ${files.length}: ${file.name}`);
        try {
          const image = await prepareAssetImage(file, signal);
          if (signal.aborted) break;
          await projectRepository.addSourceAsset({
            id: crypto.randomUUID(),
            projectId,
            name: file.name,
            ...image,
          });
          imported++;
        } catch (error) {
          if (signal.aborted) break;
          failures.push(
            `${file.name}: ${error instanceof Error ? error.message : 'Import failed. Try this file again.'}`,
          );
        }
      }
    } finally {
      locked.current = false;
      if (mounted.current) {
        setBusy(false);
        setErrors(failures);
        setStatus(
          `${imported} imported, ${failures.length} failed.${signal.aborted ? ' Import stopped; completed images are saved.' : ''}`,
        );
      }
    }
  };

  const drop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (!locked.current) void importFiles(Array.from(event.dataTransfer.files));
  };
  return (
    <section
      className={cn('asset-import', dragging && 'border-accent-text')}
      aria-label="Import images"
      aria-busy={busy}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepth.current++;
        if (!locked.current) setDragging(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
      }}
      onDrop={drop}
    >
      <Upload
        size={22}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-medium">Drop your sprite sheets here</h3>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Static PNG, JPEG, or WebP · up to 50 MB each · 8192 × 8192 px maximum
        </p>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        aria-label="Choose image files"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          void importFiles(files);
        }}
      />
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        Choose images
      </Button>
      {busy && (
        <Button variant="ghost" onClick={() => controller.current?.abort()}>
          Stop import
        </Button>
      )}
      {status && (
        <p
          role="status"
          className="w-full text-xs leading-5 break-words text-muted-foreground"
        >
          {status}
        </p>
      )}
      {errors.length > 0 && (
        <div className="w-full text-xs leading-5 break-words" role="alert">
          <ul className="list-disc space-y-1 pl-4">
            {errors
              .slice(0, showAllErrors ? errors.length : 10)
              .map((error, index) => (
                <li key={index}>{error}</li>
              ))}
          </ul>
          {errors.length > 10 && !showAllErrors && (
            <Button
              className="mt-2"
              variant="ghost"
              size="sm"
              onClick={() => setShowAllErrors(true)}
            >
              Show all {errors.length} failures
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
