import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { prioritySelection, buildPrimaryPriorities } from '../scripts/primary-priorities.mjs';
import { bilingualArticles } from '../scripts/bilingual-content.mjs';
import { emptyProgress } from '../src/progress.js';

test('优先级覆盖每一道主练题，重排不改变首练顺序且不改写原题或答案',()=>{
  const articles=[...prioritySelection.map(item=>({id:`q-${item.block}`,pathKey:`feishu/ai-pm-interview-290/${item.block}`,source:'feishu-interview',kind:'feishu-question',title:'原始题目',markdown:'原始答案\n包括最后一段。'})),{id:'remaining',pathKey:'feishu/ai-pm-interview-290/6003',source:'feishu-interview',kind:'feishu-question',markdown:'保留的其他问题'}];
  const before=JSON.stringify(articles),result=buildPrimaryPriorities(articles);
  assert.deepEqual(result.counts,{p0:24,p1:24,p2:1});
  assert.equal(result.items['q-2772'].level,'p0');assert.equal(result.items['q-4554'].level,'p1');assert.equal(result.items.remaining.level,'p2');
  assert.equal(JSON.stringify(articles),before);
  assert.equal(buildPrimaryPriorities([...articles].reverse()).items['q-1007'].order,result.items['q-1007'].order);
  assert.throws(()=>buildPrimaryPriorities(articles.filter(a=>a.id!=='q-2772')),/缺失/);
});

test('题库默认首轮、切换优先级与状态交叉筛选，原文、草稿和对应主教材可达',async()=>{
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {practiceMarkup,exerciseMarkup}=await import('../src/questions.js');
  const articles=['p2','p0','p1'].map((level,i)=>({id:level,kind:'feishu-question',source:'feishu-interview',track:'ai',chapter:'一、项目',questionNo:i+1,title:`原题 ${level}`,markdown:`## 原题 ${level}\n\n原始答案第一段。\n\n最后一段，不能删。`}));
  articles.push({id:'knowledge',title:'对应章节',source:'feishu-knowledge',markdown:'# 对应章节\n解释'});
  const map=new Map(articles.map(a=>[a.id,a])),progress=emptyProgress();progress.practice.p0={state:'prompted',note:'我的原始草稿'};
  const library={articles,roadmap:{core:['p0']},sources:[{id:'feishu-interview',name:'主题库'}],priorities:{counts:{p0:1,p1:1,p2:1},items:Object.fromEntries(['p0','p1','p2'].map((level,order)=>[level,{level,order,reason:'选题理由',checkpoint:'能独立说明取舍',theme:'判断'}]))},knowledge:{questions:['p2','p0','p1'],concepts:[],links:{p0:{mode:'curated',concepts:[],readings:[{id:'knowledge',section:'对应章节'}]}}}};
  const links=filters=>[...new JSDOM(practiceMarkup(library,progress,map,filters)).window.document.querySelectorAll('.question-title')].map(a=>a.getAttribute('href'));
  assert.deepEqual(links({}),['#/question/p0']);
  assert.deepEqual(links({priority:'p1'}),['#/question/p1']);
  assert.deepEqual(links({priority:'p2'}),['#/question/p2']);
  assert.deepEqual(links({priority:'all'}),['#/question/p0','#/question/p1','#/question/p2']);
  assert.deepEqual(links({priority:'p0',status:'ready'}),[]);
  assert.deepEqual(links({priority:'p0',status:'prompted',group:'一、项目',q:'原题'}),['#/question/p0']);
  const filtered=new JSDOM(practiceMarkup(library,progress,map,{priority:'p1',group:'一、项目',q:'原题'})).window.document;
  assert(filtered.querySelector('a[href*="status=prompted"]').getAttribute('href').includes('priority=p1'));
  const page=new JSDOM(exerciseMarkup(map.get('p0'),library,progress,map).html).window.document;
  assert.equal(page.querySelector('textarea').value,'我的原始草稿');assert(!page.querySelector('.full-reference').open);assert(page.querySelector('.full-reference').textContent.includes('最后一段，不能删。'));
  const href=page.querySelector('.priority-readings a').getAttribute('href');assert(href.startsWith('#/read/knowledge?'));assert.equal(new URLSearchParams(href.split('?')[1]).get('from'),'p0');
  dom.window.close();
});

test('中英导读保留逐条对应和官方链接，缺少一侧文字时拒绝导入',async()=>{
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {renderMarkdown}=await import('../src/reader.js');
  const source={key:'test',title:'对照导读',intro:'学习入口',origin:'https://example.com/official',sourceLabel:'官方原文',practice:'回去练习',rows:[{title:'业务目标 / Business goals',zh:'中文完整说明 <script>示例</script>',en:'Complete English guidance.'}]};
  const before=JSON.stringify(source),[article]=bilingualArticles([source],value=>value);
  const page=new JSDOM(renderMarkdown(article.markdown).html).window.document;
  assert.equal(page.querySelectorAll('.bilingual-pair [lang]').length,2);
  assert(page.querySelector('[lang="zh-CN"]').textContent.includes('中文完整说明'));
  assert(page.querySelector('[lang="en"]').textContent.includes('Complete English guidance.'));
  assert.equal(page.querySelector('a').getAttribute('href'),source.origin);assert.equal(page.querySelectorAll('script').length,0);
  assert.equal(JSON.stringify(source),before);
  assert.throws(()=>bilingualArticles([{...source,rows:[{zh:'只有中文'}]}],value=>value),/逐条/);
  dom.window.close();
});
