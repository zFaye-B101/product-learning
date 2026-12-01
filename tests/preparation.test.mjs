import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { loadPreparation } from '../scripts/preparation-content.mjs';
import { emptyProgress, validateProgress, mergeProgress } from '../src/progress.js';

test('私人导入保留原文、稳定题号、逐题章节；仅导入显式来源，坏映射失败', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'prep-fixture-'));
  try {
    await fs.mkdir(path.join(directory, '维护'));
    const topic = '00-练习.md', resume = '10-简历原文与版本.md', evidence = path.join(directory, 'evidence.md');
    const raw = `# 个人练习\n\n## 校验\n\n解释。\n\n[项目证据](<${evidence}>)\n\n[原题](https://zfaye-b101.github.io/product-learning/#/question/source-q)`;
    await fs.writeFile(path.join(directory, topic), raw);
    await fs.writeFile(path.join(directory, resume), '# 版本\n\n## P2\n\n原句。');
    await fs.writeFile(evidence, '# 证据\n\n[不递归导入](secret.md)');
    await fs.writeFile(path.join(directory, 'secret.md'), 'SHOULD_NOT_IMPORT');
    const write = (name, value) => fs.writeFile(path.join(directory, '维护', name), JSON.stringify(value));
    await write('简历条目.json', [{id: 'CV01', group:'例子', topic, detail:'示例表述', question:'如何校验', followup:'还有什么', paragraphs:[2]}]);
    await write('题目关联.json', [{question:'source-q',block:1,readings:[{id:'source-knowledge',section:'教材原文'}]}]);
    const config = {updated:'2026-12-01',firstRound:['CV01'],items:{CV01:{readings:[{file:topic,section:'校验'}],blocks:[1],related:[]}}};
    await write('工作台映射.json', config);
    const options = {directory,existingArticles:[{id:'source-q'},{id:'source-knowledge'}],addAsset:()=>assert.fail('没有附件时不应导入附件')};
    const imported = await loadPreparation(options), repeated = await loadPreparation(options);
    assert.deepEqual(imported.preparation.items, repeated.preparation.items);
    assert.equal(imported.articles[0].privateOriginalMarkdown, raw);
    assert(imported.articles[0].markdown.includes('](#/question/source-q)'));
    assert(!JSON.stringify(imported).includes('SHOULD_NOT_IMPORT'));
    assert(imported.articles.every(a => !/\]\(<?\//.test(a.markdown)));
    config.items.CV01.readings[0].section = '不存在的章节'; await write('工作台映射.json',config);
    await assert.rejects(loadPreparation(options), /章节失效/);
  } finally { await fs.rm(directory, {recursive:true,force:true}); }
});

test('旧学习记录与新面试草稿共同恢复，合并不会覆盖较新回答', () => {
  const valid = new Set(['old', 'prep-q']);
  const old = validateProgress({version:1,records:{old:{note:'原有笔记',updatedAt:10}},practice:{old:{state:'ready',note:'旧题答案',updatedAt:10}},lastQuestion:'old',updatedAt:10},valid);
  assert.equal(old.lastPreparation,null);
  const newer = validateProgress({...emptyProgress(),practice:{'prep-q':{state:'prompted',note:'新题草稿',updatedAt:30}},lastPreparation:'prep-q',updatedAt:30},valid);
  const merged = mergeProgress(old,newer);
  assert.equal(merged.records.old.note,'原有笔记'); assert.equal(merged.practice.old.state,'ready');
  assert.equal(merged.lastQuestion,'old'); assert.equal(merged.lastPreparation,'prep-q');
  assert.equal(mergeProgress(merged,old).practice['prep-q'].note,'新题草稿');
  assert.equal(validateProgress(merged,valid).practice['prep-q'].state,'prompted');
});

test('侧栏开关和换参考保留同一个输入节点、草稿与选择位置；移动端焦点隔离', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="app"><div class="workspace"><main><textarea>尚未保存的回答</textarea><a href="#/read/a?section=校验">查参考</a></main></div><aside class="sidebar"></aside></div></body>',{url:'https://example.test/#/prep/CV01'});
  globalThis.window=dom.window; globalThis.document=dom.window.document; globalThis.location=dom.window.location;
  const media = {matches:false,addEventListener(){}};
  globalThis.matchMedia=()=>media;
  globalThis.IntersectionObserver=class{observe(){} unobserve(){} disconnect(){}};
  const { withoutReference, referenceHref, preparationIndexMarkup, preparationQuestionMarkup }=await import('../src/preparation.js');
  const { createReferencePanel }=await import('../src/reference-panel.js');
  const route = {page:'prep',id:'CV01',ref:'',refSection:''};
  const articles = new Map([['a',{id:'a',title:'参考',markdown:'# 参考\n\n## 校验\n\n原文正文。',source:'source'}]]);
  const panel = createReferencePanel({host:document.querySelector('#app'),articles,library:{sources:[{id:'source',name:'原文'}],originals:[]},getRoute:()=>route,assetUrl:()=>{},toast:()=>{}});
  const field=document.querySelector('textarea');field.setSelectionRange(2,5);
  const before=field.value;
  const anchor=document.querySelector('main a');
  assert(panel.handleClick({target:anchor,preventDefault(){}}));
  assert.equal(withoutReference(location.hash),'#/prep/CV01');
  assert(location.hash.includes('ref=a'));
  Object.assign(route,{ref:'a',refSection:'校验'});panel.sync();
  assert.equal(document.querySelector('textarea'),field);assert.equal(field.value,before);assert.equal(field.selectionStart,2);
  assert.equal(document.querySelector('.reference-panel').getAttribute('role'),'complementary');
  media.matches=true;panel.sync();assert.equal(document.querySelector('.workspace').inert,true);
  assert.equal(document.querySelector('.reference-panel').getAttribute('aria-modal'),'true');
  Object.assign(route,{ref:'',refSection:''}); location.hash=withoutReference(location.hash);panel.sync();
  assert.equal(document.querySelector('.workspace').inert,false);assert.equal(document.activeElement,anchor);
  assert.equal(field.value,before);assert.equal(field.selectionEnd,5);
  assert.equal(referenceHref('#/prep?group=example&ref=old','a','新章节'), '#/prep?group=example&ref=a&refSection=%E6%96%B0%E7%AB%A0%E8%8A%82');
  assert.equal(withoutReference(referenceHref('#/prep/CV01','a','校验')),'#/prep/CV01');
  const item={id:'CV01',articleId:'q',question:'示例问题',detail:'示例细节',group:'例子',paragraphs:[2],resumeId:'resume',readings:[{id:'a',section:'校验'}],questionLinks:[],related:[],followup:'示例追问'};
  const prep={items:[item],firstRound:['CV01'],topics:[],updated:'2026-12-01'};
  assert(preparationQuestionMarkup(prep,'CV01',emptyProgress()).includes('data-question-note="q"'));
  assert(preparationIndexMarkup(prep,emptyProgress(),{q:'不存在'}).includes('没有匹配的问题'));
  dom.window.close();
});
