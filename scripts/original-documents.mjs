import path from 'node:path';

// One entry per source file/document. Article bodies and their existing IDs stay intact.
export async function buildOriginalDocuments({ articles, shared, addAsset, exists, idFor }) {
  const groups = new Map();
  for (const article of articles) {
    if (article.source === 'bilingual-guides' || !article.sourcePath) continue;
    if (article.originalMarkdown === undefined && !/\/(blocks\.jsonl|merged\.json|manual\.json)$/.test(article.sourcePath)) continue;
    const group = groups.get(article.sourcePath) || [];
    group.push(article); groups.set(article.sourcePath, group);
  }
  const documents = [];
  for (const [sourcePath, group] of groups) {
    const first = group[0], capture = sourcePath.endsWith('/blocks.jsonl');
    const markdown = first.originalMarkdown !== undefined;
    const id = idFor(`original:${sourcePath}`), files = [];
    if (!markdown) {
      const transcript = path.join(path.dirname(sourcePath), '页面文字转录.md');
      for (const relative of [...(capture && await exists(path.join(shared, transcript)) ? [transcript] : []), sourcePath]) {
        const asset = await addAsset(path.join(shared, relative));
        if (!asset) throw new Error(`原始文件不可读：${relative}`);
        files.push({ asset, name: path.basename(relative), path: relative });
      }
    }
    const primary = ['feishu-knowledge', 'feishu-interview'].includes(first.source);
    const title = first.source === 'feishu-knowledge' ? 'AI产品经理（知识星球）'
      : first.source === 'feishu-interview' ? 'AI产品经理真面试290题'
      : sourcePath.endsWith('/merged.json') ? '传统产品与运营 · 五库合并题库'
      : sourcePath.endsWith('/manual.json') ? '面试官指南 · 原始评分记录'
      : capture ? path.basename(path.dirname(sourcePath)) : first.title;
    documents.push({ id, title, source: first.source, sourcePath, kind: capture ? 'capture' : markdown ? 'markdown' : 'records',
      articleIds: group.map(a => a.id), files, origin: first.origin || '',
      pinned: primary ? first.source === 'feishu-knowledge' ? 1 : 2 : /00_通用答题标准\.md$/.test(sourcePath) ? 3 : /merged\.json$/.test(sourcePath) ? 4 : /面试官指南_全文\.md$/.test(sourcePath) ? 5 : 0 });
    for (const article of group) article.originalId = id;
  }
  const byArticle = new Map(articles.map(a => [a.id, a]));
  for (const article of articles) if (article.chapterId) article.originalId = byArticle.get(article.chapterId)?.originalId;
  return documents;
}
