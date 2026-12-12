import { useRef } from 'react';
import { Copy, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Button } from '@/shared/components/ui/button';

export type ProjectMenuAction = 'rename' | 'duplicate' | 'delete';

export function ProjectMenu({
  name,
  onAction,
}: {
  name: string;
  onAction: (
    action: ProjectMenuAction,
    trigger: HTMLButtonElement | null,
  ) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${name}`}
        >
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="project-menu"
          align="end"
          sideOffset={5}
          onCloseAutoFocus={(event) => {
            if (openingDialog.current) {
              event.preventDefault();
              openingDialog.current = false;
            }
          }}
        >
          {(
            [
              { action: 'rename', label: 'Rename', icon: Pencil },
              { action: 'duplicate', label: 'Duplicate', icon: Copy },
              { action: 'delete', label: 'Delete', icon: Trash2 },
            ] as const
          ).map(({ action, label, icon: Icon }) => (
            <DropdownMenu.Item
              key={action}
              className="project-menu-item"
              onSelect={() => {
                openingDialog.current = true;
                onAction(action, trigger.current);
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
