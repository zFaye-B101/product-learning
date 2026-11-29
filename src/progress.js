export const emptyProgress = () => ({ version: 1, records: {}, lastArticle: null, updatedAt: 0 });
export function validateProgress(input, validIds) {
  if (!input || input.version !== 1 || !input.records || Array.isArray(input.records) || typeof input.records !== 'object') throw new Error('这不是有效的学习进度备份。');
  const clean = emptyProgress();
  for (const [id, record] of Object.entries(input.records)) {
    if (!validIds.has(id) || !record || typeof record !== 'object') continue;
    clean.records[id] = {
      status: ['new', 'reading', 'done'].includes(record.status) ? record.status : 'new',
      saved: record.saved === true,
      note: typeof record.note === 'string' ? record.note.slice(0, 30000) : '',
      scroll: Number.isFinite(record.scroll) ? Math.max(0, Math.min(1, record.scroll)) : 0,
      updatedAt: Number.isFinite(record.updatedAt) ? record.updatedAt : 0,
    };
  }
  clean.lastArticle = validIds.has(input.lastArticle) ? input.lastArticle : null;
  clean.updatedAt = Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now();
  return clean;
}
export function mergeProgress(current, imported) {
  const merged = structuredClone(current);
  for (const [id, value] of Object.entries(imported.records)) {
    if (!merged.records[id] || value.updatedAt >= merged.records[id].updatedAt) merged.records[id] = value;
  }
  if (imported.updatedAt >= current.updatedAt) merged.lastArticle = imported.lastArticle;
  merged.updatedAt = Math.max(current.updatedAt, imported.updatedAt);
  return merged;
}
