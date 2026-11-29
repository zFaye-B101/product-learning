export const normalize = text => String(text || '').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
export function searchArticles(articles, query, filters = {}) {
  const terms = normalize(query).match(/"[^"]+"|[^\s]+/g)?.map(s => s.replace(/^"|"$/g, '')) || [];
  const result = [];
  for (const a of articles) {
    if (filters.category && a.category !== filters.category) continue;
    if (filters.source && a.source !== filters.source) continue;
    if (filters.track && a.track !== filters.track) continue;
    if (filters.topic && a.topic !== filters.topic) continue;
    if (filters.role && a.interviewRole !== filters.role) continue;
    if (filters.type && a.contentType !== filters.type) continue;
    const title = normalize(a.title), text = normalize(a.text), topic = normalize(a.topic);
    if (terms.some(term => !title.includes(term) && !text.includes(term) && !topic.includes(term))) continue;
    let score = a.isIndex ? -3 : 0;
    for (const term of terms) score += (title === term ? 100 : title.includes(term) ? 35 : 0) + (topic.includes(term) ? 8 : 0) + (text.includes(term) ? 2 : 0);
    let snippet = a.summary || text.slice(0, 140);
    if (terms.length) {
      const first = text.indexOf(terms.find(t => text.includes(t)) || '');
      if (first >= 0) snippet = `${first > 35 ? '…' : ''}${a.text.slice(Math.max(0, first - 35), first + 130)}…`;
    }
    result.push({ id: a.id, score, snippet });
  }
  return result.sort((a,b) => b.score - a.score);
}
