import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';
import type {
  SpriteAnimation,
  SpriteCollection,
} from '@/core/models/animation';
import { createPlaybackSampler, frameStart } from '@/core/animation/playback';
import { animationRepository } from '@/features/storage/storage';
import { useProjectQuery } from '@/features/projects/use-project-query';
import {
  useFrames,
  useWorkspace,
  useWorkspaceSession,
} from '@/features/workspace/workspace-context';

export function useAnimationState() {
  const { project, session } = useWorkspace();
  const { frames, selectedFrames } = useFrames();
  const enabled = useWorkspaceSession((s) => s.mode === 'animation');
  const query = useCallback(
    async () => ({
      collections: await animationRepository.listCollections(project.id),
      animations: await animationRepository.listAnimations(project.id),
    }),
    [project.id],
  );
  const { state, retry } = useProjectQuery(query);
  const collections = state.status === 'ready' ? state.data.collections : [];
  const animations = state.status === 'ready' ? state.data.animations : [];
  const [collectionId, setCollectionId] = useState('');
  const collection =
    collections.find((c) => c.id === collectionId) ?? collections[0];
  const [animationId, setAnimationId] = useState('');
  const animation =
    animations.find(
      (a) => a.id === animationId && a.collectionId === collection?.id,
    ) ?? animations.find((a) => a.collectionId === collection?.id);
  const key = animation ? `${animation.id}:${animation.revision}` : '';
  const [clock, setClock] = useState({ key: '', playing: false, elapsed: 0 });
  const current =
    clock.key === key ? clock : { key, playing: false, elapsed: 0 };
  const frameMap = useMemo(
    () => new Map(frames.map((frame) => [frame.id, frame])),
    [frames],
  );
  const count = animation?.frameIds.length ?? 0;
  const fps = animation?.fps ?? 12;
  const mode = animation?.loopMode ?? 'loop';
  const durations = animation?.frameDurationsMs;
  const playback = useMemo(
    () => createPlaybackSampler(count, fps, mode, durations),
    [count, fps, mode, durations],
  );
  const sample = playback.sample(current.elapsed);
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = current.elapsed;
  }, [current.elapsed, key]);
  useEffect(
    () =>
      session.subscribe((next, previous) => {
        if (previous.mode === 'animation' && next.mode !== 'animation')
          setClock((s) => ({ ...s, playing: false, elapsed: elapsed.current }));
      }),
    [session],
  );
  useEffect(() => {
    if (!current.playing || !enabled || count === 0) return;
    let handle = 0;
    let start: number | undefined;
    const base = elapsed.current;
    let lastIndex = playback.sample(base).index;
    const tick = (time: number) => {
      start ??= time;
      const next = base + time - start;
      const { index, finished } = playback.sample(next);
      elapsed.current = next;
      if (index !== lastIndex || finished) {
        lastIndex = index;
        setClock({ key, elapsed: next, playing: !finished });
      }
      if (!finished) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    const pause = () => {
      if (document.hidden)
        setClock((s) => ({ ...s, playing: false, elapsed: elapsed.current }));
    };
    document.addEventListener('visibilitychange', pause);
    return () => {
      cancelAnimationFrame(handle);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [current.playing, enabled, key, count, playback]);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [notice, setNotice] = useState('');
  async function run(action: () => Promise<unknown>, successMessage?: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('Saving…');
    try {
      await action();
      setNotice('Saved locally.');
      if (successMessage) toast.success(successMessage);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not save. Try again.';
      setNotice(message);
      toast.error(message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const saveAnimation = (
    next: SpriteAnimation,
    successMessage = 'Animation saved.',
  ) =>
    run(
      () => animationRepository.saveAnimation(project.id, next),
      successMessage,
    );
  const saveCollection = (next: SpriteCollection) =>
    run(
      () => animationRepository.saveCollection(project.id, next),
      'Collection saved.',
    );
  const chooseAnimation = (id: string) => {
    setAnimationId(id);
    setClock({ key: '', playing: false, elapsed: 0 });
  };
  return {
    project,
    frames,
    selectedFrames,
    status: state.status,
    retry,
    collections,
    animations,
    collection,
    animation,
    busy,
    notice,
    run,
    saveAnimation,
    saveCollection,
    chooseCollection: (id: string) => {
      setCollectionId(id);
      chooseAnimation('');
    },
    chooseAnimation,
    createCollection: () =>
      run(async () => {
        const row = await animationRepository.saveCollection(project.id, {
          id: crypto.randomUUID(),
          projectId: project.id,
          name: 'Sprite collection',
          frameIds: (selectedFrames.length ? selectedFrames : frames).map(
            (f) => f.id,
          ),
          directions: ['single'],
          revision: 0,
        });
        setCollectionId(row.id);
        chooseAnimation('');
      }, 'Collection created.'),
    createAnimation: () =>
      collection &&
      run(async () => {
        const row = await animationRepository.saveAnimation(project.id, {
          id: crypto.randomUUID(),
          projectId: project.id,
          collectionId: collection.id,
          name: 'New animation',
          action: 'idle',
          direction: collection.directions[0]!,
          fps: 12,
          loopMode: 'loop',
          frameIds: [...collection.frameIds],
          revision: 0,
        });
        chooseAnimation(row.id);
      }, 'Animation created.'),
    index: sample.index,
    frame: frameMap.get(animation?.frameIds[sample.index] ?? '') ?? null,
    playing: enabled && current.playing,
    duration: playback.duration,
    play: () => {
      elapsed.current = sample.finished ? 0 : current.elapsed;
      if (count)
        setClock({
          key,
          playing: true,
          elapsed: sample.finished ? 0 : current.elapsed,
        });
    },
    pause: () =>
      setClock({ ...current, playing: false, elapsed: elapsed.current }),
    stop: () => {
      elapsed.current = 0;
      setClock({ key, playing: false, elapsed: 0 });
    },
    seek: (index: number) => {
      elapsed.current = frameStart(
        Math.max(0, Math.min(count - 1, index)),
        fps,
        durations,
      );
      setClock({ key, playing: false, elapsed: elapsed.current });
    },
  };
}
type AnimationState = ReturnType<typeof useAnimationState>;
export const AnimationContext = createContext<AnimationState | null>(null);
export function useAnimation() {
  const value = useContext(AnimationContext);
  if (!value) throw new Error('AnimationProvider is required.');
  return value;
}
