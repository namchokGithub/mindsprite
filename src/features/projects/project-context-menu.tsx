import { ContextMenu } from 'radix-ui';
import type { ReactElement } from 'react';
import type { ProjectMenuAction } from './project-menu';
export function ProjectContextMenu({
  children,
  onAction,
}: {
  children: ReactElement;
  onAction: (action: ProjectMenuAction) => void;
}) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="project-menu">
          {(['rename', 'duplicate', 'delete'] as const).map((action) => (
            <ContextMenu.Item
              key={action}
              className="project-menu-item"
              onSelect={() => onAction(action)}
            >
              {action.charAt(0).toUpperCase() + action.slice(1)}
            </ContextMenu.Item>
          ))}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
