/**
 * Frame selection: a set plus the active frame (the inspector target) and the
 * anchor that Shift ranges extend from. `activeId` is always in `ids` or null.
 */
export interface FrameSelection {
  ids: ReadonlySet<string>;
  activeId: string | null;
  anchorId: string | null;
}

/**
 * `replace`: click. `toggle`: Cmd/Ctrl-click. `range`: Shift-click selects
 * anchor..target. `add-range`: Shift+Cmd/Ctrl-click adds that range.
 */
export type SelectGesture = 'replace' | 'toggle' | 'range' | 'add-range';

export const EMPTY_SELECTION: FrameSelection = {
  ids: new Set(),
  activeId: null,
  anchorId: null,
};

export function gestureFromEvent(event: {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}): SelectGesture {
  const toggle = event.metaKey || event.ctrlKey;
  if (event.shiftKey) return toggle ? 'add-range' : 'range';
  return toggle ? 'toggle' : 'replace';
}

/** Drops ids that are not in `orderedIds`, e.g. after delete or undo. */
export function pruneSelection(
  selection: FrameSelection,
  orderedIds: readonly string[],
): FrameSelection {
  const present = new Set(orderedIds);
  if ([...selection.ids].every((id) => present.has(id))) {
    if (selection.anchorId === null || present.has(selection.anchorId))
      return selection;
    return { ...selection, anchorId: null };
  }
  const ids = new Set([...selection.ids].filter((id) => present.has(id)));
  return {
    ids,
    activeId:
      selection.activeId && ids.has(selection.activeId)
        ? selection.activeId
        : (orderedIds.find((id) => ids.has(id)) ?? null),
    anchorId:
      selection.anchorId && present.has(selection.anchorId)
        ? selection.anchorId
        : null,
  };
}

export function selectFrame(
  current: FrameSelection,
  orderedIds: readonly string[],
  id: string,
  gesture: SelectGesture,
): FrameSelection {
  const selection = pruneSelection(current, orderedIds);
  const target = orderedIds.indexOf(id);
  if (target < 0) return selection;
  const anchor =
    selection.anchorId === null ? -1 : orderedIds.indexOf(selection.anchorId);
  if ((gesture === 'range' || gesture === 'add-range') && anchor >= 0) {
    const [from, to] = anchor < target ? [anchor, target] : [target, anchor];
    const range = orderedIds.slice(from, to + 1);
    const ids = new Set(
      gesture === 'add-range' ? [...selection.ids, ...range] : range,
    );
    return { ids, activeId: id, anchorId: selection.anchorId };
  }
  if (gesture === 'toggle' || gesture === 'add-range') {
    const ids = new Set(selection.ids);
    if (ids.delete(id)) {
      const activeId =
        selection.activeId !== id
          ? selection.activeId
          : (orderedIds.find((other) => ids.has(other)) ?? null);
      return { ids, activeId, anchorId: id };
    }
    ids.add(id);
    return { ids, activeId: id, anchorId: id };
  }
  return { ids: new Set([id]), activeId: id, anchorId: id };
}
