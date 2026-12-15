export type WorkspaceShortcutEvent = Pick<KeyboardEvent,'key'|'metaKey'|'ctrlKey'|'altKey'|'shiftKey'|'defaultPrevented'|'isComposing'|'repeat'>;

/** Navigation must never steal input from another dialog, editing field or IME. */
export function shouldOpenWorkspaceSearch(event: WorkspaceShortcutEvent, editable: boolean, otherModalOpen: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || otherModalOpen || editable) return false;
  if (event.altKey || event.shiftKey) return false;
  return (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) ||
    (event.key === '/' && !event.metaKey && !event.ctrlKey);
}
