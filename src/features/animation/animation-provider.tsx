import type { ReactNode } from 'react';
import { AnimationContext, useAnimationState } from './animation-context';
export function AnimationProvider({ children }: { children: ReactNode }) {
  const value = useAnimationState();
  return <AnimationContext value={value}>{children}</AnimationContext>;
}
