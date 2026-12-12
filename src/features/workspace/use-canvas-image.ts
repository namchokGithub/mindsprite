import { useEffect, useState } from 'react';
import { validateImageDimensions } from '../../core/image/image-validation';
import { projectRepository } from '../storage/storage';

type ImageResult = { id: string; attempt: number; signal: AbortSignal } & (
  | { status: 'ready'; image: HTMLImageElement }
  | { status: 'error'; message: string }
);
export function useCanvasImage(id: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ImageResult>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    let image: HTMLImageElement | undefined;
    let cancel = () => {};
    void projectRepository
      .getSourceAsset(id)
      .then(async (asset) => {
        if (signal.aborted) return;
        if (!asset)
          throw new Error(
            'This image is no longer available. Select another source image.',
          );
        image = new Image();
        const loaded = image;
        url = URL.createObjectURL(asset.blob);
        await new Promise<void>((resolve, reject) => {
          cancel = () => reject(new DOMException('Cancelled', 'AbortError'));
          loaded.onload = () => resolve();
          loaded.onerror = () =>
            reject(
              new Error(
                'This browser could not decode the image. Try again or select another source.',
              ),
            );
          loaded.src = url ?? '';
        });
        validateImageDimensions(loaded.naturalWidth, loaded.naturalHeight);
        if (!signal.aborted)
          setResult({ id, attempt, signal, status: 'ready', image: loaded });
      })
      .catch((error) => {
        if (!signal.aborted)
          setResult({
            id,
            attempt,
            signal,
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Could not load this image.',
          });
      });
    return () => {
      controller.abort();
      cancel();
      if (image) {
        image.onload = null;
        image.onerror = null;
        image.removeAttribute('src');
      }
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, attempt]);
  const current =
    result?.id === id && result.attempt === attempt && !result.signal.aborted
      ? result
      : undefined;
  return {
    state: !id
      ? { status: 'empty' as const }
      : (current ?? { status: 'loading' as const }),
    retry: () => setAttempt((value) => value + 1),
  };
}
