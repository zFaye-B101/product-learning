import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { deriveKey, encryptBytes, decryptBytes } from '../src/crypto.js';
import { searchArticles } from '../src/search.js';
import { emptyProgress, validateProgress, mergeProgress } from '../src/progress.js';

test('正文和笔记可解密恢复；错误口令、修改密文与串用图片均被拒绝', async () => {
  const salt = randomBytes(32).toString('base64');
  const key = await deriveKey('test-only-password-not-a-real-secret', salt);
  const other = await deriveKey('wrong-password', salt);
  const content = new TextEncoder().encode('用户研究：先理解场景，再判断需求。');
  const encrypted = await encryptBytes(key, content, 'library:v1');
  assert.deepEqual(await decryptBytes(key, encrypted, 'library:v1'), content);
  await assert.rejects(decryptBytes(other, encrypted, 'library:v1'));
  await assert.rejects(decryptBytes(key, encrypted, 'asset:another-image'));
  const changed = encrypted.slice(); changed[20] ^= 1;
  await assert.rejects(decryptBytes(key, changed, 'library:v1'));
  const again = await encryptBytes(key, content, 'library:v1');
  assert.notDeepEqual(encrypted, again);
});

const articles = [
  { id: 'a', title: '需求分析与 PRD', text: '用访谈识别需求，写出验收标准。', category: 'pm', source: 'one', track: 'pm' },
  { id: 'b', title: 'RAG 实战', text: '将需求和 PRD 接到知识库，评估召回。', category: 'ai', source: 'two', track: 'ai' },
  { id: 'c', title: '需求分析', text: '通用产品基本功', category: 'pm', source: 'two', track: 'pm' },
];
test('中英文组合全文搜索、标题优先与来源筛选', () => {
  assert.deepEqual(searchArticles(articles, '需求 ｐｒｄ').map(a=>a.id), ['a','b']);
  assert.equal(searchArticles(articles, '需求分析')[0].id, 'c');
  assert.deepEqual(searchArticles(articles, '需求', { source: 'two', category: 'pm' }).map(a=>a.id), ['c']);
  assert.equal(searchArticles(articles, '不存在的词').length, 0);
  assert.equal(searchArticles(articles, '[.*+?').length, 0);
});
test('学习备份恢复收藏、笔记、完成状态，并保留较新修改', () => {
  const restored = validateProgress({ version: 1, records: {
    a: { status: 'done', saved: true, note: '访谈后补充反例', scroll: 0.65, updatedAt: 20 },
    removed: { status: 'done' },
  }, lastArticle: 'a', updatedAt: 20 }, new Set(['a','b']));
  assert.deepEqual(restored.records.a, { status:'done', saved:true, note:'访谈后补充反例', scroll:.65, updatedAt:20 });
  assert.equal(restored.records.removed, undefined);
  const current = emptyProgress(); current.records.a = { ...restored.records.a, note: '最新笔记', updatedAt: 30 }; current.updatedAt=30;
  assert.equal(mergeProgress(current,restored).records.a.note,'最新笔记');
  assert.equal(mergeProgress(emptyProgress(),restored).lastArticle,'a');
  assert.throws(()=>validateProgress({ records:[] },new Set(['a'])));
});
test('阅读器保留章节、数学与流程图，清理脚本和外部自动请求', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window=dom.window; globalThis.document=dom.window.document;
  const { renderMarkdown } = await import('../src/reader.js');
  const source = '# 用户研究\n\n正文 $x^2$\n\n```mermaid\nflowchart LR\n A[用户] --> B[需求]\n```\n\n<script>alert(1)</script><img src="https://bad.invalid/track" onerror="alert(2)"><a href="javascript:alert(3)">bad</a>\n\n![图](asset:12345678901234567890123456789012)';
  const rendered = renderMarkdown(source);
  const doc = new JSDOM(rendered.html).window.document;
  assert.equal(rendered.toc[0].title,'用户研究');
  assert.equal(rendered.diagrams.length,1);
  assert.equal(doc.querySelectorAll('math').length,1);
  assert.equal(doc.querySelectorAll('script,img[src],[onerror],a[href^="javascript:"]').length,0);
  assert.equal(doc.querySelectorAll('img[data-asset]').length,1);
  dom.window.close();
});
