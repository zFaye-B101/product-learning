import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bankArticle, rubricArticle, splitInterviewChapter } from '../scripts/interview-content.mjs';
import { searchArticles } from '../src/search.js';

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
