import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { createAssetThumbnail } from '@/infrastructure/browser/asset-images';
import { projectRepository } from '@/features/storage/storage';

export function AssetThumbnail({ id, name }: { id: string; name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState<{
    signal: AbortSignal;
    url?: string;
    failed?: boolean;
  }>();
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setVisible(true);
      });
      return () => {
        active = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(entries.some((entry) => entry.isIntersecting));
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    let url: string | undefined;
    void projectRepository
      .getSourceAsset(id)
      .then(async (asset) => {
        if (!asset) throw new Error('Asset not found.');
        return createAssetThumbnail(asset.blob, controller.signal);
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setImage({ signal: controller.signal, url });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setImage({ signal: controller.signal, failed: true });
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, visible]);
  const current = visible && image && !image.signal.aborted ? image : undefined;
  return (
    <div ref={container} className="asset-thumbnail">
      {current?.url ? (
        <img src={current.url} alt={`Thumbnail of ${name}`} />
      ) : current?.failed ? (
        <span className="flex flex-col items-center gap-2 text-xs">
          <ImageOff size={20} aria-hidden="true" />
          Preview unavailable
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">Loading preview…</span>
      )}
    </div>
  );
}

export function OriginalAssetImage({
  blob,
  name,
}: {
  blob: Blob;
  name: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  const [failedBlob, setFailedBlob] = useState<Blob | null>(null);
  const failed = failedBlob === blob;
  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(blob);
    element.src = url;
    return () => {
      element.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return (
    <div className="asset-original">
      {failed && (
        <p role="alert">
          The original image cannot be displayed in this browser.
        </p>
      )}
      <img
        ref={image}
        alt={`Original ${name}`}
        className={failed ? 'hidden' : undefined}
        onError={(event) => {
          if (event.currentTarget.getAttribute('src')) setFailedBlob(blob);
        }}
      />
    </div>
  );
}
