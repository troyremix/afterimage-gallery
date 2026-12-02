/** Put a dragged work before its target. Ignore stale, self, and external drags. */
export function reorderAlbumWorks(ids: string[], draggedId: string, targetId: string): string[] {
  if (!draggedId || draggedId === targetId || !ids.includes(draggedId) || !ids.includes(targetId)) return ids;
  const next = ids.filter(id => id !== draggedId);
  next.splice(next.indexOf(targetId), 0, draggedId);
  return next;
}
