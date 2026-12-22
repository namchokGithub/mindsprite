import type { ComponentProps } from 'react';
import { Progress as RadixProgress } from 'radix-ui';
import { cn } from '@/shared/lib/utils';

export interface ProgressProps extends ComponentProps<
  typeof RadixProgress.Root
> {
  indicatorClassName?: string;
}

export function Progress({
  className,
  indicatorClassName,
  value,
  max = 100,
  ...props
}: ProgressProps) {
  const safeMax = max > 0 ? max : 100;
  const pct =
    value == null ? null : Math.min(100, Math.max(0, (value / safeMax) * 100));

  return (
    <RadixProgress.Root
      data-slot="progress"
      value={value}
      max={safeMax}
      className={cn(
        'relative h-2 w-full overflow-hidden rounded-full bg-muted',
        className,
      )}
      {...props}
    >
      <RadixProgress.Indicator
        className={cn(
          'h-full rounded-full bg-primary transition-[width] duration-200 ease-out',
          pct === null && 'w-1/3 animate-pulse',
          indicatorClassName,
        )}
        style={pct === null ? undefined : { width: `${pct}%` }}
      />
    </RadixProgress.Root>
  );
}
