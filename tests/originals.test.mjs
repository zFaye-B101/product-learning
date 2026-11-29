import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

test('整份原文保留来源顺序和答案末段；文件原貌逐字呈现，回题链接保留', async () => {
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {originalPageMarkup,originalHref}=await import('../src/originals.js');
  const articles=new Map([
    ['b',{id:'b',title:'第二题在前',originalId:'book',markdown:'## 第二题在前\n\n完整的答案第一段。\n\n第二题最后一段。\n\n```text\n原文未闭合的代码围栏'}],
    ['a',{id:'a',title:'第一题在后',originalId:'book',markdown:'## 第一题在后\n\n第一题最后一段。'}],
  ]);
  const doc={id:'book',title:'整份题库',kind:'capture',articleIds:['b','a'],sourcePath:'capture/blocks.jsonl',files:[{name:'原文.md',path:'capture/原文.md',asset:'asset'}]};
  const page=new JSDOM(originalPageMarkup(doc,articles,{from:'b',at:'b'}).html).window.document;
  assert.deepEqual([...page.querySelectorAll('.article-content h2')].map(el=>el.textContent),['第二题在前','第一题在后']);
  assert(page.querySelector('.article-content').textContent.includes('第二题最后一段。'));assert(page.querySelector('.article-content').textContent.includes('第一题最后一段。'));
  assert(page.querySelector('#original-part-b'));assert(page.querySelector('a[href="#/question/b"]'));
  assert(!page.querySelector('.priority-panel'));assert(!page.querySelector('.full-reference'));
  const raw='\n---\r\n未经改写\n---\n<script>不会执行</script>\n最后一行\n';
  const original=new JSDOM(originalPageMarkup(doc,articles,{mode:'raw'},raw).html).window.document;
  assert.equal(original.querySelector('.original-raw').textContent,raw);assert.equal(original.querySelectorAll('script').length,0);
  assert.equal(originalHref(articles.get('b'),'b'),'#/original/book?at=b&from=b');
  dom.window.close();
});

test('原文件目录按来源及文件路径检索，常用原文单独置顶',async()=>{
  const {originalsMarkup,originalFileIndex}=await import('../src/originals.js');
  const library={sources:[{id:'ai',name:'飞书教材'},{id:'pm',name:'产品题库'}],originals:[{id:'book',title:'整份教材',source:'ai',sourcePath:'feishu/blocks.jsonl',kind:'capture',pinned:1},{id:'chapter',title:'答题标准',source:'pm',sourcePath:'面试/标准.md',kind:'markdown',pinned:0}]};
  const all=new JSDOM(originalsMarkup(library)).window.document;
  assert(all.querySelector('.original-featured a[href="#/original/book"]'));
  const filtered=new JSDOM(originalsMarkup(library,{q:'标准.md',source:'pm'})).window.document;
  assert.equal(filtered.querySelectorAll('.original-file').length,1);assert.equal(filtered.querySelector('.original-file').getAttribute('href'),'#/original/chapter');
  assert.equal(originalFileIndex({files:[{},{}]},99),1);assert.equal(originalFileIndex({files:[{},{}]},-2),0);
});
