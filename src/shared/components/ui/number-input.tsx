import { useRef, type ComponentProps } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

function parseNum(
  v: string | number | readonly string[] | undefined,
): number | null {
  if (v === undefined || v === '' || Array.isArray(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function decimalsFor(step: number): number {
  const s = String(step);
  const idx = s.indexOf('.');
  return idx === -1 ? 0 : s.length - idx - 1;
}

export interface NumberInputProps extends Omit<
  ComponentProps<'input'>,
  'type'
> {
  inputClassName?: string;
  hideStepper?: boolean;
}

export function NumberInput({
  className,
  inputClassName,
  hideStepper = false,
  min,
  max,
  step,
  value,
  disabled,
  readOnly,
  ...props
}: NumberInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const minNum = parseNum(min);
  const maxNum = parseNum(max);
  const stepNum = parseNum(step) ?? 1;
  const currentNum = parseNum(value);

  const atMin = minNum !== null && currentNum !== null && currentNum <= minNum;
  const atMax = maxNum !== null && currentNum !== null && currentNum >= maxNum;

  const adjust = (delta: 1 | -1) => {
    const el = inputRef.current;
    if (!el || disabled || readOnly) return;
    const base = parseNum(el.value) ?? minNum ?? 0;
    let next = base + delta * stepNum;
    const decimals = decimalsFor(stepNum);
    if (decimals > 0) {
      next = Number(next.toFixed(decimals));
    }
    if (minNum !== null) next = Math.max(minNum, next);
    if (maxNum !== null) next = Math.min(maxNum, next);

    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;
    if (setter) {
      setter.call(el, String(next));
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };

  return (
    <div
      data-slot="number-input"
      className={cn(
        'group flex h-9 w-full min-w-0 items-stretch overflow-hidden rounded-md border border-input bg-surface transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        readOnly={readOnly}
        className={cn(
          'no-number-spinner h-full w-full min-w-0 flex-1 bg-transparent px-2.5 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed',
          inputClassName,
        )}
        {...props}
      />
      {!hideStepper && (
        <div className="flex shrink-0 border-l border-border/70">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Decrease value"
            disabled={disabled || readOnly || atMin}
            onClick={() => adjust(-1)}
            className="flex w-6 items-center justify-center text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
          >
            <Minus size={12} aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Increase value"
            disabled={disabled || readOnly || atMax}
            onClick={() => adjust(1)}
            className="flex w-6 items-center justify-center border-l border-border/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-35"
          >
            <Plus size={12} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
