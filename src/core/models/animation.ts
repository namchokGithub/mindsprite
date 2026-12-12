/** Collections and sequences reference existing frames; they never copy pixels. */
export interface SpriteCollection {
  id: string;
  projectId: string;
  name: string;
  frameIds: string[];
  directions: string[];
  revision: number;
}

export type LoopMode = 'loop' | 'once' | 'ping-pong';

export interface SpriteAnimation {
  id: string;
  projectId: string;
  collectionId: string;
  name: string;
  action: string;
  direction: string;
  fps: number;
  loopMode: LoopMode;
  /** Per-entry durations in milliseconds; absent uses 1000 / fps. */
  frameDurationsMs?: number[];
  /** Ordered references; repeated frames are intentional. Empty means a draft. */
  frameIds: string[];
  revision: number;
}
