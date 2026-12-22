import type { ComponentProps } from 'react';
import { RadioGroup as RadixRadioGroup } from 'radix-ui';
import { cn } from '@/shared/lib/utils';

export function RadioGroup({
  className,
  ...props
}: ComponentProps<typeof RadixRadioGroup.Root>) {
  return (
    <RadixRadioGroup.Root
      data-slot="radio-group"
      className={cn('grid gap-2', className)}
      {...props}
    />
  );
}

export function RadioGroupItem({
  className,
  ...props
}: ComponentProps<typeof RadixRadioGroup.Item>) {
  return (
    <RadixRadioGroup.Item
      data-slot="radio-group-item"
      className={cn(
        'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-input bg-surface transition-colors outline-none hover:border-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary',
        className,
      )}
      {...props}
    >
      <RadixRadioGroup.Indicator className="flex items-center justify-center">
        <span className="size-2 rounded-full bg-primary" />
      </RadixRadioGroup.Indicator>
    </RadixRadioGroup.Item>
  );
}
