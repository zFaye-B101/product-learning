import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { feishuQuestionMetadata, practiceTrack } from '../src/content-policy.js';
import { emptyProgress } from '../src/progress.js';
import { diagramSource } from '../src/diagram-source.js';

test('飞书主练题识别章节内题号，保留空格题名；前言不混入题库',()=>{
  const section={title:' 26、你知道哪些 Agent 架构？',blocks:[{type:'heading2'}]};
  assert.deepEqual(feishuQuestionMetadata('feishu-interview',section),{kind:'feishu-question',questionNo:26,track:'ai'});
  assert.deepEqual(feishuQuestionMetadata('feishu-interview',{...section,blocks:[{type:'heading1'}]}),{});
  assert.deepEqual(feishuQuestionMetadata('feishu-knowledge',section),{});
  assert.equal(practiceTrack({source:'feishu-interview',track:'pm'}),'ai');
  assert.equal(practiceTrack({interviewRole:'运营',track:'pm'}),'growth');
});

test('默认练飞书主材料，补充 AI 题要主动切换；产品运营与传统产品可单独选',async()=>{
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {practiceMarkup,homeMarkup}=await import('../src/questions.js');
  const articles=[{id:'primary',kind:'feishu-question',source:'feishu-interview',track:'ai',chapter:'一、项目',questionNo:1,title:'主练题'},{id:'extra',kind:'question',source:'interview-bank',track:'ai',questionNo:2,title:'补充 AI 题'},{id:'pm',kind:'lesson',track:'pm',questionNo:3,title:'传统产品题'},{id:'growth',kind:'question',track:'pm',interviewRole:'运营',questionNo:4,title:'产品增长题'}];
  const map=new Map(articles.map(a=>[a.id,a])),progress=emptyProgress(),library={articles,roadmap:{core:articles.map(a=>a.id)},knowledge:{questions:articles.map(a=>a.id),links:{},concepts:[]}};
  const links=filter=>[...new JSDOM(practiceMarkup(library,progress,map,filter)).window.document.querySelectorAll('.question-title')].map(a=>a.getAttribute('href'));
  assert.deepEqual(links({}),['#/question/primary']);assert.deepEqual(links({scope:'all',track:'ai'}),['#/question/primary','#/question/extra']);
  assert.deepEqual(links({track:'pm'}),['#/question/pm']);assert.deepEqual(links({track:'growth'}),['#/question/growth']);
  const home=new JSDOM(homeMarkup(library,progress,map)).window.document;
  assert.equal(home.querySelector('.home-ai .question-title').getAttribute('href'),'#/question/primary');
  assert(home.querySelector('a[href="#/materials"]'));dom.window.close();
});

test('原文图表的兼容显示能解析，节点文本与原始代码保留',async()=>{
  const dom=new JSDOM('<!doctype html><body></body>');globalThis.window=dom.window;globalThis.document=dom.window.document;
  const {default:mermaid}=await import('mermaid');mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,htmlLabels:false});
  const cases=['flowchart TB\n A["新任务"] --> B{ "步骤能预先枚举？" }\n B -->|是| C["Workflow"]','flowchart LR\n technology[生产技术 f(x1,x2)] --> output[既定产量 y]','flowchart TD\n style[风格指南：视觉规则] --> system[设计系统]','erDiagram\n SCHOOL ||--o{ CLASS : Offers\n CLASS {\n string code PK\n }'];
  for(const code of cases){await assert.rejects(mermaid.parse(code));await mermaid.parse(diagramSource(code));}
  const {renderMarkdown}=await import('../src/reader.js');const original=cases[0];
  const output=renderMarkdown('```mermaid\n'+original+'\n```');assert.equal(output.diagrams[0].trim(),original);
  assert(new JSDOM(output.html).window.document.querySelector('code').textContent.includes('{ "步骤能预先枚举？" }'));
  dom.window.close();
});
