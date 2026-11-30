import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const source = `## 第 1 页

示例面试指南适用范围:练习材料。

面试官使用方式先核对经历。

总体评分维度维度权重重点评估内容业务判断5 0 %说明依据。

技术理解5 0 %说明边界。

题目清单一面:业务判断建议主面试官:产品经理

本轮目标:了解判断依据。

场景选择0 0 1 .怎样判断值得做?考察重点核对用户和任务。

低分信号只有口号。

高分回答应包含

完整说明失败

## 第 2 页

后的处理方法。

补充评估问题谁处理异常?评分参考4分:依据充分。

二面:方案判断建议主面试官:技术负责人

本轮评分口径说明取舍。

方案选择

## 第 3 页

0 0 2 .怎样验证方案?考察重点代表性样本。

低分信号只看演示。

高分回答应包含完整评估过程。

补充评估问题如何复查?

评分参考保留最后一题的末段。

面试记录建议保留面试记录。

资料口径保留资料来源末段。
`;
const compact = text => text.replace(/^## 第 \d+ 页\s*$/gm, '').replace(/\s/g, '');

test('分层全文保留全部文字、跨页答案和末尾附录，并按轮次主题定位', async () => {
  const { parseInterviewManual, manualBodyMarkup, manualTocMarkup } = await import('../src/interview-manual.js');
  const model = parseInterviewManual(source);
  assert.deepEqual(model.rounds.map(r => r.name), ['一面', '二面']);
  assert.deepEqual(model.rounds.map(r => r.topics[0].title), ['场景选择', '方案选择']);
  assert.deepEqual(model.questions.map(q => q.number), [1, 2]);
  const document = new JSDOM(manualBodyMarkup(model, { originalId: 'original' })).window.document;
  assert.equal(compact([...document.querySelectorAll('[data-manual-source]')].map(el => el.textContent).join('')), compact(source));
  assert(document.body.textContent.includes('完整说明失败后的处理方法。'));
  assert(document.body.textContent.includes('保留最后一题的末段。'));
  assert(document.body.textContent.includes('保留资料来源末段。'));
  assert.equal([...document.querySelectorAll('h4')].filter(el=>/^\d/.test(el.textContent)).length, 2);
  assert.equal(document.querySelectorAll('h5').length, 10);
  assert(![...document.querySelectorAll('h2,h3')].some(el => /^第 \d+ 页$/.test(el.textContent)));
  const nav = new JSDOM(manualTocMarkup(model)).window.document;
  for (const link of nav.querySelectorAll('a[data-scroll]')) assert(document.getElementById(link.dataset.scroll));
  assert.equal(nav.querySelectorAll('.manual-round-nav .manual-topic-nav').length, 2);
  assert.equal(nav.querySelectorAll('.manual-question-link').length, 2);
  assert.equal(source.includes('## 第 2 页'), true);
});

test('无法完整识别的指南回退到原文，不静默省略题目', async () => {
  const { parseInterviewManual } = await import('../src/interview-manual.js');
  assert.equal(parseInterviewManual(source.replace('低分信号只看演示。', '未知栏目只看演示。')), null);
  assert.equal(parseInterviewManual(source.replace('0 0 2 .', '0 0 3 .')), null);
});

test('原始资料默认分层，按页与文件原貌仍可逐字核对', async () => {
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const { originalPageMarkup }=await import('../src/originals.js');
  const doc={id:'manual',title:'面试官指南_全文',kind:'markdown',articleIds:['full'],sourcePath:'07_面试官指南/面试官指南_全文.md',files:[]};
  const articles=new Map([['full',{id:'full',markdown:source,originalMarkdown:source}]]);
  const page=new JSDOM(originalPageMarkup(doc,articles,{}).html).window.document;
  assert(page.querySelector('.manual-toc'));
  assert.equal([...page.querySelectorAll('a[aria-current="page"]')].map(e=>e.textContent).join(''),'分层阅读');
  assert(page.querySelector('a[href*="mode=pages"]'));assert(page.querySelector('a[href*="mode=raw"]'));
  const paged=originalPageMarkup(doc,articles,{mode:'pages'});
  assert.deepEqual(paged.toc.map(t=>t.title),['第 1 页','第 2 页','第 3 页']);
  const raw=new JSDOM(originalPageMarkup(doc,articles,{mode:'raw'},source).html).window.document;
  assert.equal(raw.querySelector('.original-raw').textContent,source);
  dom.window.close();
});
