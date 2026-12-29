import { ListSwitcher } from '../fcv/ListSwitcher';
import type { TradingWorkspacePersistence } from './useTradingWorkspacePersistence';

/**
 * FirstChartView's layout name in the top bar (FCV-7): the workspace's name opens a menu of the saved workspaces
 * and their actions (create, rename, duplicate, open in a new window, delete).
 */
export function TradingWorkspaceSwitcher({
  persistence,
  disabled,
  onCreate,
  onRename,
  onDuplicate,
  onOpenWindow,
  onDelete,
}: {
  persistence: Pick<TradingWorkspacePersistence, 'workspaces' | 'activeWorkspaceId' | 'selectWorkspace'>;
  disabled: boolean;
  onCreate: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onOpenWindow: () => void;
  onDelete: () => void;
}) {
  const { workspaces, activeWorkspaceId } = persistence;
  return (
    <ListSwitcher
      triggerLabel="Switch workspace"
      menuLabel="Workspaces"
      itemLabel={(name) => `Open workspace ${name}`}
      groups={[{ label: 'Your workspaces', items: workspaces.map((workspace) => ({ id: workspace.workspaceId, name: workspace.name })), showCount: true }]}
      activeId={activeWorkspaceId}
      activeName={workspaces.find((workspace) => workspace.workspaceId === activeWorkspaceId)?.name ?? 'Workspace'}
      disabled={disabled}
      actions={[
        { label: 'Create workspace', onSelect: onCreate },
        { label: 'Rename workspace', onSelect: onRename },
        { label: 'Duplicate workspace', onSelect: onDuplicate },
        { label: 'Open workspace in a new window', onSelect: onOpenWindow },
        { label: 'Delete workspace', onSelect: onDelete, disabled: workspaces.length <= 1 },
      ]}
      onSelect={(workspaceId) => void persistence.selectWorkspace(workspaceId)}
    />
  );
}
