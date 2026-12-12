import { useEffect, useRef, useState } from 'react';
import { frameWindow } from '@/core/workspace/virtual-window';

/** Shares resize/scroll windowing between frame and sequence strips. */
export function useHorizontalWindow(count: number, stride: number) {
  const host = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ left: 0, width: 800 });
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let scheduled = 0;
    const refresh = () => {
      cancelAnimationFrame(scheduled);
      scheduled = requestAnimationFrame(() =>
        setViewport({ left: element.scrollLeft, width: element.clientWidth }),
      );
    };
    const resize = new ResizeObserver(refresh);
    resize.observe(element);
    element.addEventListener('scroll', refresh, { passive: true });
    refresh();
    return () => {
      cancelAnimationFrame(scheduled);
      resize.disconnect();
      element.removeEventListener('scroll', refresh);
    };
  }, [count]);
  return {
    host,
    window: frameWindow(count, viewport.left, viewport.width, stride),
    scrollTo(index: number) {
      if (!host.current) return;
      host.current.scrollLeft = index * stride;
      setViewport({
        left: host.current.scrollLeft,
        width: host.current.clientWidth,
      });
    },
  };
}
