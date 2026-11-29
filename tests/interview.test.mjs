import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bankArticle, rubricArticle, splitInterviewChapter } from '../scripts/interview-content.mjs';
import { searchArticles } from '../src/search.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { loadInterviewContent } from '../scripts/interview-content.mjs';

test('按精讲题目拆分时保留框架、表格、追问与最后一题', () => {
  const introduction = '# 产品设计\n\n## 通用框架\n\n先定义用户与场景。';
  const first = '## Q1｜如何设计提醒功能？\n\n### 参考答案\n\n| 用户 | 场景 |\n| --- | --- |\n| 学生 | 上课前 |\n\n### 追问\n\n如何验证？';
  const last = '## Q2｜如何评估提醒效果？\n\n答案包含送达率与关闭率。';
  const result = splitInterviewChapter(`${introduction}\n\n${first}\n\n${last}\n`);
  assert.equal(result.introduction, introduction);
  assert.deepEqual(result.questions.map(q => q.number), [1, 2]);
  assert.equal(result.questions[0].markdown, first);
  assert.equal(result.questions[1].markdown, last);
});

test('整章入口仍包含所有原文，单题页能回到该章，不以目录替代正文', async () => {
  const shared = await fs.mkdtemp(path.join(os.tmpdir(), 'pm-full-chapter-'));
  const directory = path.join(shared, '找工作资料/产品经理/03-面试');
  const original = '# 产品设计\n\n章节框架与适用边界。\n\n## Q1｜第一题\n\n完整答案。\n\n| 条件 | 结论 |\n| --- | --- |\n| A | B |\n\n## Q2｜末题\n\n最后一段不可遗漏。\n';
  const fixtures = {
    '00_通用答题标准.md': '# 答题标准', '07_面试官指南/00_评分卡.md': '# 评分卡',
    '03_面试追问库/00_高频追问Top20.md': '# 追问', '04_笔试客观题/04_限时自测.md': '# 自测',
    '01_题目精讲/一_产品设计.md': original,
    '06_题库五库合并/merged.json': '[]', '07_面试官指南/manual.json': '[]',
  };
  try {
    for (const [relative, text] of Object.entries(fixtures)) {
      const file = path.join(directory, relative); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, text);
    }
    const result = await loadInterviewContent({ shared, read: file => fs.readFile(file, 'utf8'), walk: async () => Object.keys(fixtures).map(file => path.join(directory, file)), idFor: value => value });
    const chapter = result.articles.find(article => article.kind === 'chapter');
    assert.equal(chapter.markdown, original);
    const questions = result.articles.filter(article => article.kind === 'lesson');
    assert.deepEqual(chapter.questionIds, questions.map(article => article.id));
    assert(questions.every(article => article.chapterId === chapter.id));
    assert(questions[1].markdown.includes('最后一段不可遗漏。'));
  } finally { await fs.rm(shared, { recursive: true, force: true }); }
});

const row = { no: 1, title: '如何验证提醒功能？', cat: '四、数据与实验', track: 'B 端/SaaS', source: '测试题库', orig: 7, type: '要点', answer: '**指标**：送达率。\n\n- 抽样检查\n- 保留失败案例' };
test('题库重排后保留学习标识，答案完整且默认折叠', async () => {
  const article = bankArticle(row);
  assert.equal(article.pathKey, bankArticle({ ...row, no: 99 }).pathKey);
  assert.notEqual(article.pathKey, bankArticle({ ...row, source: '另一题库' }).pathKey);
  assert(article.markdown.includes(row.answer));
  assert(!article.summary.includes('送达率'));
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  const { renderMarkdown } = await import('../src/reader.js');
  const html = new JSDOM(renderMarkdown(article.markdown).html).window.document;
  const answer = html.querySelector('details.interview-answer');
  assert(answer);
  assert.equal(answer.hasAttribute('open'), false);
  assert.equal(answer.querySelector('summary').textContent, '查看参考要点');
  assert.equal(answer.querySelectorAll('li').length, 2);
  assert.equal(answer.querySelector('strong').textContent, '指标');
  dom.window.close();
});

test('评分指南保留五个维度，并允许岗位、主题与全文联合筛选', () => {
  const fields = { i: 3, q: '如何处理异常？', kaocha: '定位问题', low: '忽略故障', high: '定义回滚', supp: '补充样例', score: '以证据评分' };
  const rubric = rubricArticle(fields);
  for (const key of ['kaocha', 'low', 'high', 'supp', 'score']) assert(rubric.markdown.includes(fields[key]));
  const articles = [
    { ...bankArticle(row), id: 'bank', text: row.answer, category: 'interview', source: 'bank' },
    { ...rubric, id: 'rubric', text: rubric.markdown, category: 'interview', source: 'rubric' },
  ];
  assert.deepEqual(searchArticles(articles, '送达率', { category: 'interview', role: 'B 端/SaaS', topic: '数据与实验' }).map(a => a.id), ['bank']);
  assert.equal(searchArticles(articles, '送达率', { role: 'AI 产品' }).length, 0);
  assert.deepEqual(searchArticles(articles, '回滚', { role: 'AI 产品' }).map(a => a.id), ['rubric']);
});
