import type { ComponentProps } from 'react';
import { Slider as RadixSlider } from 'radix-ui';
import { cn } from '@/shared/lib/utils';

export function Slider({
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: ComponentProps<typeof RadixSlider.Root>) {
  return (
    <RadixSlider.Root
      data-slot="slider"
      className={cn(
        'relative flex w-full touch-none items-center py-2 select-none data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <RadixSlider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
        <RadixSlider.Range className="absolute h-full bg-primary" />
      </RadixSlider.Track>
      <RadixSlider.Thumb
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className="block size-4 cursor-pointer rounded-full border-2 border-primary bg-background shadow-xs transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
      />
    </RadixSlider.Root>
  );
}
