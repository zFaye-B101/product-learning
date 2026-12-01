export const emptyProgress = () => ({ version: 1, records: {}, practice: {}, stages: {}, lastArticle: null, lastQuestion: null, lastPreparation: null, updatedAt: 0 });
export const practiceState = record => ['todo', 'prompted', 'ready'].includes(record?.state) ? record.state : 'todo';
export function validateProgress(input, validIds, validStages = new Set()) {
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
  clean.lastQuestion = validIds.has(input.lastQuestion) ? input.lastQuestion : null;
  clean.lastPreparation = validIds.has(input.lastPreparation) ? input.lastPreparation : null;
  for (const [field, allowed] of [['practice', validIds], ['stages', validStages]]) {
    if (!input[field] || typeof input[field] !== 'object' || Array.isArray(input[field])) continue;
    for (const [id, value] of Object.entries(input[field])) {
      if (!allowed.has(id) || !value || typeof value !== 'object') continue;
      clean[field][id] = { state: practiceState(value), note: typeof value.note === 'string' ? value.note.slice(0, 30000) : '', updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : 0 };
    }
  }
  clean.updatedAt = Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now();
  return clean;
}
export function mergeProgress(current, imported) {
  const merged = structuredClone(current);
  for (const [id, value] of Object.entries(imported.records)) {
    if (!merged.records[id] || value.updatedAt >= merged.records[id].updatedAt) merged.records[id] = value;
  }
  for (const field of ['practice', 'stages']) {
    merged[field] ||= {};
    for (const [id, value] of Object.entries(imported[field] || {})) {
      if (!merged[field][id] || value.updatedAt >= merged[field][id].updatedAt) merged[field][id] = value;
    }
  }
  if (imported.updatedAt >= current.updatedAt) merged.lastArticle = imported.lastArticle;
  if (imported.updatedAt >= current.updatedAt && imported.lastQuestion) merged.lastQuestion = imported.lastQuestion;
  if (imported.updatedAt >= current.updatedAt && imported.lastPreparation) merged.lastPreparation = imported.lastPreparation;
  merged.updatedAt = Math.max(current.updatedAt, imported.updatedAt);
  return merged;
}
