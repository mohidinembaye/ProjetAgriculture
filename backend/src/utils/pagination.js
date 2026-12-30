export function parsePagination(query = {}, { defaultLimit = 50, maxLimit = 200 } = {}) {
  const hasLimit = query?.limit !== undefined && query.limit !== '';
  const hasOffset = query?.offset !== undefined && query.offset !== '';
  if (!hasLimit && !hasOffset) {
    return null;
  }
  const rawLimit = hasLimit ? Number(query.limit) : defaultLimit;
  const rawOffset = hasOffset ? Number(query.offset) : 0;

  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), maxLimit)
    : defaultLimit;
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;

  return { limit, offset };
}

export function applyPagination(items, pagination) {
  if (!pagination) return items;
  return items.slice(pagination.offset, pagination.offset + pagination.limit);
}
