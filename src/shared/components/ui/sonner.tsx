import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useThemeStore } from '@/app/providers/theme-store';

export function Toaster(props: ToasterProps) {
  const theme = useThemeStore((state) => state.theme);
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'border border-border bg-popover text-popover-foreground shadow-lg font-sans text-xs',
          description: 'text-muted-foreground',
          actionButton:
            'bg-primary text-primary-foreground font-medium hover:bg-primary-hover',
          cancelButton: 'bg-muted text-muted-foreground',
          closeButton:
            'border-border bg-surface text-muted-foreground hover:text-foreground',
        },
      }}
      {...props}
    />
  );
}
