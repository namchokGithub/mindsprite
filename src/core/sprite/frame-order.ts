/**
 * Moves `id` to the position `overId` holds now, as a sortable drop does.
 * Returns null when either id is missing or nothing moves.
 */
export function moveId(
  orderedIds: readonly string[],
  id: string,
  overId: string,
): string[] | null {
  const from = orderedIds.indexOf(id);
  const to = orderedIds.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return null;
  const next = orderedIds.filter((other) => other !== id);
  next.splice(to, 0, id);
  return next;
}

/**
 * Full order after duplication: each copy directly follows its original.
 * `orderedIds` is the project order with the copies appended (as `create`
 * leaves it); `copies` maps original id to copy id.
 */
export function orderWithCopies(
  orderedIds: readonly string[],
  copies: ReadonlyMap<string, string>,
): string[] {
  const copyIds = new Set(copies.values());
  return orderedIds
    .filter((id) => !copyIds.has(id))
    .flatMap((id) => {
      const copy = copies.get(id);
      return copy === undefined ? [id] : [id, copy];
    });
}
