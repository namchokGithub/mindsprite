import type { ComponentProps } from 'react';
import { cn } from '@/shared/lib/utils';

export interface ColorInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  value: string;
}

export function ColorInput({
  className,
  value,
  disabled,
  ...props
}: ColorInputProps) {
  return (
    <span
      data-slot="color-input"
      className={cn(
        'relative inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-input bg-surface px-2 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40 hover:border-muted-foreground/70',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <span
        className="size-4 shrink-0 rounded-[3px] border border-border shadow-2xs"
        style={{ backgroundColor: value }}
        aria-hidden="true"
      />
      <span className="font-mono text-xs text-foreground uppercase">
        {value}
      </span>
      <input
        type="color"
        value={value}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        {...props}
      />
    </span>
  );
}
