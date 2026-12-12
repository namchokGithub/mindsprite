import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { Upload } from 'lucide-react';
import { prepareAssetImage } from '@/infrastructure/browser/asset-images';
import { projectRepository, storageDatabase } from '@/features/storage/storage';
import { prepareGifImport } from '@/infrastructure/import/gif-import';
import { importAnimatedGif } from '@/infrastructure/repositories/animated-import';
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

  const importFiles = useCallback(
    async (files: File[]) => {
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
            setStatus(
              `Importing ${index + 1} of ${files.length}: ${file.name}`,
            );
          try {
            const signature = new TextDecoder().decode(
              await file.slice(0, 6).arrayBuffer(),
            );
            if (signature === 'GIF87a' || signature === 'GIF89a') {
              const decoded = await prepareGifImport(
                file,
                signal,
                (fraction) => {
                  if (mounted.current)
                    setStatus(
                      `Decoding ${file.name}: ${Math.round(fraction * 100)}%`,
                    );
                },
              );
              await importAnimatedGif(
                storageDatabase,
                projectId,
                file,
                decoded,
                { signal },
              );
            } else {
              const image = await prepareAssetImage(file, signal);
              if (signal.aborted) break;
              await projectRepository.addSourceAsset({
                id: crypto.randomUUID(),
                projectId,
                name: file.name,
                ...image,
              });
            }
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
    },
    [projectId],
  );

  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const target = event.target;
      if (
        event.defaultPrevented ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
            target.closest('[role="dialog"], [role="menu"]')))
      )
        return;
      const files = Array.from(event.clipboardData?.files ?? []).filter(
        (file) => file.type.startsWith('image/'),
      );
      if (!files.length || locked.current) return;
      event.preventDefault();
      void importFiles(
        files.map((file) =>
          file.name
            ? file
            : new File([file], `clipboard-${Date.now()}.png`, {
                type: file.type,
              }),
        ),
      );
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [importFiles]);

  const pasteImage = async () => {
    if (locked.current) return;
    setErrors([]);
    try {
      if (!navigator.clipboard?.read)
        throw new Error('Use Ctrl/Cmd+V on this page to paste an image.');
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const type = item.types.find((type) =>
          ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(type),
        );
        if (type)
          files.push(
            new File(
              [await item.getType(type)],
              `clipboard-${Date.now()}-${files.length + 1}.${type.split('/')[1]}`,
              { type },
            ),
          );
      }
      if (!files.length)
        throw new Error(
          'The clipboard contains no supported image. Copy an image, then paste again.',
        );
      if (mounted.current) await importFiles(files);
    } catch (error) {
      if (mounted.current)
        setErrors([
          error instanceof Error
            ? `${error.message} You can also use Ctrl/Cmd+V or Choose images.`
            : 'Clipboard access failed. Use Ctrl/Cmd+V or Choose images.',
        ]);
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
          PNG, JPEG, WebP, or GIF · up to 50 MB each · 8192 × 8192 px maximum.
          Paste with Ctrl/Cmd+V. GIF: up to 512 frames / 32 million total
          pixels; originals are preserved with decoded PNG sheets.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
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
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => void pasteImage()}
      >
        Paste image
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
