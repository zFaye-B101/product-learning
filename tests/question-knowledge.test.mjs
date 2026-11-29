import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { knowledgeDefinitions, coreKnowledgeLinks, primaryQuestionLinks, buildQuestionKnowledge, contentType } from '../scripts/question-knowledge.mjs';
import { emptyProgress, validateProgress, mergeProgress } from '../src/progress.js';
import { searchArticles } from '../src/search.js';
import { prioritySelection } from '../scripts/primary-priorities.mjs';

function fixtures() {
  const originals = new Map();
  for (const concept of knowledgeDefinitions) for (const reading of concept.readings) {
    if (!originals.has(reading.key)) originals.set(reading.key,{id:reading.key,pathKey:reading.key,title:'知识教材',sourcePath:reading.key,source:reading.key.startsWith('feishu/')?'feishu-knowledge':'aipm',category:'pm',markdown:'# 完整教材\n'});
    const article = originals.get(reading.key);
    if (!article.markdown.includes(`## ${reading.section}\n`)) article.markdown += `\n## ${reading.section}\n\n完整解释及条件。\n`;
  }
  const questions = coreKnowledgeLinks.map(ref => {
    const pathKey = ref.kind === 'lesson' ? `lesson-${ref.number}` : `interview-bank/question/${encodeURIComponent(JSON.stringify([ref.source,ref.original]))}`;
    return {id:pathKey,pathKey,kind:ref.kind,questionNo:ref.number || ref.original,track:ref.kind==='lesson'?'pm':'ai',source:'fixture',title:'测试问题',category:'interview',markdown:'# 问题\n\n完整答案，保留最后一段。',answerMarkdown:ref.kind==='question'?'完整答案，保留最后一段。':undefined};
  });
  for(const item of prioritySelection)for(const block of item.readings){
    const key=`feishu/ai-pm-knowledge-base/${block}`;
    if(!originals.has(key))originals.set(key,{id:key,pathKey:key,title:'指定知识章节',sourcePath:key,source:'feishu-knowledge',category:'ai',markdown:'# 指定知识章节\n完整解释'});
  }
  const primary=[...new Set([...primaryQuestionLinks.map(([block])=>block),...prioritySelection.map(item=>item.block)])].map(block=>({id:`feishu/ai-pm-interview-290/${block}`,pathKey:`feishu/ai-pm-interview-290/${block}`,kind:'feishu-question',source:'feishu-interview',questionNo:1,chapter:'一、项目',title:'题目',track:'ai',category:'interview',markdown:'## 题目\n完整原文'}));
  const articles = [...originals.values(),...questions,...primary,{...questions[0],id:'other',pathKey:'other',questionNo:999,title:'如何做用户研究？',topic:'用户研究'}];
  articles.forEach(article=>article.contentType=contentType(article));
  return {articles,core:questions.map(q=>q.id)};
}

test('知识链接定位真实标题；核心逐题关联，其他题按主题提示；坏链接与面试答案拒绝导入', () => {
  const {articles,core} = fixtures(), result=buildQuestionKnowledge(articles,core);
  assert.equal(result.concepts.length,27);
  assert(result.concepts.filter(c=>c.track==='ai').every(c=>c.readings.filter(r=>!r.supplement).every(r=>r.id.startsWith('feishu/ai-pm-knowledge-base/'))));
  assert.equal(result.concepts.flatMap(c=>c.readings).length,77);
  assert.equal(Object.values(result.links).filter(link=>link.readings?.length).length,48);
  assert(Object.values(result.links).flatMap(link=>link.readings||[]).every(reading=>reading.id.startsWith('feishu/ai-pm-knowledge-base/')));
  assert(core.every(id=>result.links[id].mode==='curated'));
  assert.equal(result.links.other.mode,'topic');
  assert.deepEqual(result.links.other.concepts,['research','priority']);
  const first = articles[0];
  assert.throws(()=>buildQuestionKnowledge(articles.map(a=>a===first?{...a,markdown:'# 删除了章节'}:a),core),/定位章节不存在/);
  assert.throws(()=>buildQuestionKnowledge(articles.map(a=>a===first?{...a,category:'interview'}:a),core),/不能用面试答案替代知识/);
  assert.throws(()=>buildQuestionKnowledge(articles.filter(a=>a.id!==core[0]),core),/核心题缺少知识关联/);
});

test('作答页保留草稿与完整答案，答案默认关闭；知识链接携带章节与返回原题上下文', async () => {
  const dom=new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {exerciseMarkup,knowledgeContextMarkup,knowledgeMarkup}=await import('../src/questions.js');
  const {articles,core}=fixtures(), knowledge=buildQuestionKnowledge(articles,core), map=new Map(articles.map(a=>[a.id,a]));
  const library={articles,knowledge,sources:[{id:'fixture',name:'题库来源'}]}, progress=emptyProgress();
  const question=articles.find(a=>a.kind==='question');progress.practice[question.id]={note:'先独立解释 <边界> & 证据',state:'prompted'};
  const page=new JSDOM(exerciseMarkup(question,library,progress,map).html).window.document;
  assert.equal(page.querySelector('textarea').value,progress.practice[question.id].note);
  const answer=page.querySelector('.full-reference');assert(!answer.open);
  assert(answer.textContent.includes(question.answerMarkdown));
  const target=page.querySelector('.knowledge-reading-list a'), query=new URLSearchParams(target.getAttribute('href').split('?')[1]);
  assert.equal(query.get('from'),question.id);assert(query.get('section'));
  assert.match(target.getAttribute('href'),/^#\/read\//);
  const context=new JSDOM(knowledgeContextMarkup(articles[0],library,map,question.id)).window.document;
  assert.equal(context.querySelector('a').getAttribute('href'),`#/question/${question.id}`);
  const topics=new JSDOM(knowledgeMarkup(library,map,{track:'ai'})).window.document;
  assert.equal(topics.querySelectorAll('.knowledge-topic.pm').length,0);
  assert(topics.querySelector('a[href="#/library?type=knowledge"]'));
  const topicPage=new JSDOM(exerciseMarkup(map.get('other'),library,progress,map).html).window.document;
  assert(topicPage.querySelector('.question-support').textContent.includes('按主题关联'));
  dom.window.close();
});

test('知识检索排除面试答案；旧备份合并不会抹掉答题草稿和最近题目', () => {
  const articles=[{id:'k',contentType:'knowledge',title:'RAG',text:'检索增强生成'},{id:'q',contentType:'question',title:'RAG',text:'检索增强生成'},{id:'i',contentType:'interview',title:'RAG',text:'检索增强生成'}];
  assert.deepEqual(searchArticles(articles,'RAG',{type:'knowledge'}).map(a=>a.id),['k']);
  const ids=new Set(['q']),current=validateProgress({version:1,records:{},practice:{q:{state:'prompted',note:'我的草稿',updatedAt:20}},lastQuestion:'q',updatedAt:20},ids);
  const old=validateProgress({version:1,records:{q:{status:'done',updatedAt:30}},updatedAt:30},ids);
  const result=mergeProgress(current,old);
  assert.equal(result.practice.q.note,'我的草稿');assert.equal(result.lastQuestion,'q');assert.equal(result.records.q.status,'done');
});
