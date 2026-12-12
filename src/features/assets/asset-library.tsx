import { useCallback, useRef, useState } from 'react';
import { useProjectQuery } from '@/features/projects/use-project-query';
import { ProjectMenu as AssetMenu } from '@/features/projects/project-menu';
import { projectRepository } from '@/features/storage/storage';
import { Button } from '@/shared/components/ui/button';
import { AssetImport } from './asset-import';
import { AssetThumbnail } from './asset-image';
import { AssetDialog, type AssetAction } from './asset-dialog';

export function AssetLibrary({ projectId }: { projectId: string }) {
  const query = useCallback(
    () => projectRepository.listSourceAssets(projectId),
    [projectId],
  );
  const { state, retry } = useProjectQuery(query);
  const [page, setPage] = useState(0);
  const count = state.status === 'ready' ? state.data.length : 0;
  const lastPage = Math.max(0, Math.ceil(count / 24) - 1);
  const currentPage = Math.min(page, lastPage);
  const [action, setAction] = useState<AssetAction | null>(null);
  const [message, setMessage] = useState('');
  const focusTarget = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <section
      className="mt-8 border-t pt-6"
      aria-labelledby="asset-library-heading"
    >
      <h2
        ref={heading}
        tabIndex={-1}
        id="asset-library-heading"
        className="mb-5 text-sm font-medium outline-none"
      >
        Asset library
      </h2>
      <AssetImport projectId={projectId} />
      {state.status === 'loading' && (
        <p role="status" className="mt-5 text-sm">
          Loading images…
        </p>
      )}
      {state.status === 'error' && (
        <div className="mt-5 text-sm" role="alert">
          <p>Could not load images. Check browser storage and retry.</p>
          <Button className="mt-3" variant="outline" onClick={retry}>
            Retry images
          </Button>
        </div>
      )}
      {state.status === 'ready' &&
        (state.data.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            No images yet. Import a sprite sheet or individual frames to keep
            them in this project.
          </p>
        ) : (
          <>
            {count > 24 && (
              <nav
                aria-label="Asset pages"
                className="mt-6 flex flex-wrap items-center gap-3 text-sm"
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  Previous images
                </Button>
                <span role="status">
                  Images {currentPage * 24 + 1}–
                  {Math.min(count, (currentPage + 1) * 24)} of {count}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentPage >= lastPage}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Next images
                </Button>
              </nav>
            )}
            <div className="asset-grid">
              {state.data
                .slice(currentPage * 24, (currentPage + 1) * 24)
                .map((asset) => (
                  <article
                    key={asset.id}
                    className="project-card"
                    aria-label={asset.name}
                  >
                    <button
                      type="button"
                      className="block w-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      aria-label={`Preview ${asset.name}`}
                      onClick={(event) => {
                        focusTarget.current = event.currentTarget;
                        setAction({ type: 'preview', asset });
                      }}
                    >
                      <AssetThumbnail id={asset.id} name={asset.name} />
                    </button>
                    <div className="flex min-w-0 items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <h3
                          className="truncate text-sm font-medium"
                          title={asset.name}
                        >
                          {asset.name}
                        </h3>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {asset.width} × {asset.height} px ·{' '}
                          {asset.type.replace('image/', '').toUpperCase()}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {asset.size.toLocaleString()} bytes
                        </p>
                      </div>
                      <AssetMenu
                        name={asset.name}
                        onAction={(type, trigger) => {
                          focusTarget.current = trigger;
                          setAction({ type, asset });
                        }}
                      />
                    </div>
                  </article>
                ))}
            </div>
          </>
        ))}
      {message && (
        <p className="mt-4 text-sm text-muted-foreground" role="status">
          {message}
        </p>
      )}
      {action && (
        <AssetDialog
          action={action}
          onClose={() => setAction(null)}
          onComplete={(message) => {
            setMessage(message);
            setAction(null);
          }}
          returnFocus={() => {
            if (focusTarget.current?.isConnected) focusTarget.current.focus();
            else heading.current?.focus();
          }}
        />
      )}
    </section>
  );
}
