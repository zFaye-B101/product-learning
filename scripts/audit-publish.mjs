import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { deriveKey, decryptBytes } from '../src/crypto.js';
import MarkdownIt from 'markdown-it';
import { isQuestionArticle } from '../src/content-policy.js';
import { diagramSource } from '../src/diagram-source.js';
import { JSDOM } from 'jsdom';

const root=process.cwd(), output=path.resolve(process.argv[2] || 'dist');
const shared=path.resolve(process.env.SHARED_ROOT || '../shared');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const password=(await fs.readFile('.private/学习站口令.txt','utf8')).trim();
const settings=JSON.parse(await fs.readFile('.private/vault-settings.json','utf8'));
const vault=JSON.parse(await fs.readFile(path.join(output,'data/vault.json'),'utf8'));
assert.deepEqual(Object.keys(vault).sort(),['file','id','kdf','version']);
assert.match(vault.file,/^library-[a-f0-9]{16}\.bin$/);
assert.equal(vault.kdf.iterations,600000);
assert.equal(vault.id,settings.id);
const key=await deriveKey(password,vault.kdf.salt,vault.kdf.iterations);
const encrypted=await fs.readFile(path.join(output,'data',vault.file));
const library=JSON.parse(gunzipSync(await decryptBytes(key,encrypted,'library:v1')));
const original=await fs.readFile('.local/library.json','utf8');
assert.equal(JSON.stringify(library),original,'发布资料与导入资料不一致');
const map=JSON.parse(await fs.readFile('.local/asset-map.json','utf8'));
const nonces=new Set([encrypted.subarray(0,12).toString('hex')]);
for(const [id,asset] of Object.entries(map)) {
  const bytes=await fs.readFile(path.join(output,'data/assets',`${id}.bin`));
  const nonce=bytes.subarray(0,12).toString('hex');
  assert(!nonces.has(nonce),'AES-GCM nonce 不得重用');nonces.add(nonce);
  assert.equal(hash(await decryptBytes(key,bytes,`asset:${id}`)),hash(await fs.readFile(asset.path)),`配图解密失败：${id}`);
}
const checksums=JSON.parse(await fs.readFile('.local/source-checksums.json','utf8'));
for(const [relative,digest] of Object.entries(checksums)) assert.equal(hash(await fs.readFile(path.join(shared,relative))),digest,`原始资料被改动：${relative}`);
async function walk(dir){const files=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){assert(!entry.isSymbolicLink(),'发布包不能含符号链接');const full=path.join(dir,entry.name);if(entry.isDirectory())files.push(...await walk(full));else files.push(full);}return files;}
const files=await walk(output), texts=[];
for(const file of files){
  const rel=path.relative(output,file);
  assert(!/(^|\/)(\.private|\.local|node_modules)(\/|$)|\.map$/.test(rel),`不能发布：${rel}`);
  const bytes=await fs.readFile(file);
  assert(!bytes.includes(Buffer.from(password)),`发布包包含学习口令：${rel}`);
  assert(!bytes.includes(Buffer.from(settings.assetSecret)),`发布包包含私有密钥：${rel}`);
  if(rel.startsWith('data/')) assert(rel==='data/vault.json'||rel===`data/${vault.file}`||/^data\/assets\/[a-f0-9]{32}\.bin$/.test(rel),`资料目录存在额外文件：${rel}`);
  else if(/\.(js|css|html|json|txt)$/.test(rel))texts.push(bytes.toString('utf8'));
}
const publicText=texts.join('\n');
assert(!publicText.includes('/Users/'),'发布包包含本机绝对路径');
assert(!publicText.includes('__local_library')&&!publicText.includes('__local_asset'),'生产包包含本地预览入口');
for(const article of library.articles){if(article.text.length<200)continue;const sentinel=article.text.slice(80,200);assert(!publicText.includes(sentinel),`发布包包含正文明文：${article.id}`);}
const ids=new Set(library.articles.map(a=>a.id));
assert.equal(ids.size,library.articles.length);
assert.equal(library.roadmap.core.length,39);
assert.deepEqual(library.roadmap.counts,{pm:15,ai:24});
assert.deepEqual(library.roadmap.modules.flatMap(m=>m.days),Array.from({length:14},(_,i)=>i+1));
for(const module of library.roadmap.modules)for(const id of [...module.questions,...module.readings.map(r=>r.id)])assert(ids.has(id),`两周路线链接无效：${module.id}/${id}`);
const articlesById=new Map(library.articles.map(a=>[a.id,a])), markdown=new MarkdownIt();
const concepts=new Map(library.knowledge.concepts.map(c=>[c.id,c]));
assert.deepEqual(new Set(library.knowledge.questions),new Set(library.articles.filter(isQuestionArticle).map(a=>a.id)));
for(const concept of concepts.values())for(const reading of concept.readings){
  const article=articlesById.get(reading.id);assert(article,`知识原文缺失：${reading.id}`);
  assert(['knowledge','resource'].includes(article.contentType),`知识入口不能替代为面试答案：${reading.id}`);
  const tokens=markdown.parse(article.markdown,{});
  assert(tokens.some((token,index)=>token.type==='heading_open'&&tokens[index+1]?.content===reading.section),`知识章节失效：${reading.section}`);
}
for(const id of library.knowledge.questions){const link=library.knowledge.links[id];assert(link?.concepts.length&&link.concepts.every(key=>concepts.has(key)),`题目知识关联缺失：${id}`);}
for(const id of library.roadmap.core)assert.equal(library.knowledge.links[id].mode,'curated');
assert.equal(library.articles.filter(a=>a.kind==='feishu-question').length,290);
assert.deepEqual(library.priorities.counts,{p0:24,p1:24,p2:242});
assert.deepEqual(new Set(Object.keys(library.priorities.items)),new Set(library.articles.filter(a=>a.kind==='feishu-question').map(a=>a.id)));
for(const [id,item] of Object.entries(library.priorities.items))if(item.level!=='p2'){
  const readings=library.knowledge.links[id].readings;assert(readings?.length,`优先题缺少对应主教材：${id}`);
  if(item.level==='p0')assert(library.roadmap.core.includes(id));
  for(const reading of readings){
    const article=articlesById.get(reading.id);assert.equal(article?.source,'feishu-knowledge');
    const tokens=markdown.parse(article.markdown,{});
    assert(tokens.some((token,i)=>token.type==='heading_open'&&tokens[i+1]?.content===reading.section),`优先题主教材定位失效：${id}`);
  }
}
const bilingual=library.articles.filter(a=>a.kind==='bilingual');assert.equal(bilingual.length,2);
for(const article of bilingual){assert.equal((article.markdown.match(/lang="zh-CN"/g)||[]).length,8);assert.equal((article.markdown.match(/lang="en"/g)||[]).length,8);assert(article.markdown.includes(article.origin));}
for(const id of library.roadmap.core.filter(id=>articlesById.get(id).track==='ai'))assert.equal(articlesById.get(id).source,'feishu-interview');
for(const concept of concepts.values())if(concept.track==='ai')for(const reading of concept.readings.filter(r=>!r.supplement))assert.equal(articlesById.get(reading.id).source,'feishu-knowledge');
const dom=new JSDOM('<!doctype html><html><body></body></html>');globalThis.window=dom.window;globalThis.document=dom.window.document;
const {default:mermaid}=await import('mermaid');mermaid.initialize({startOnLoad:false,suppressErrorRendering:true,htmlLabels:false,maxTextSize:60000});
let diagramsVerified=0;
for(const article of library.articles)for(const token of markdown.parse(article.markdown,{}).filter(t=>t.type==='fence'&&t.info.trim()==='mermaid')){
  try{await mermaid.parse(diagramSource(token.content));diagramsVerified++;}catch(error){throw new Error(`图表无法解析：${article.id} / ${error.message}`);}
}
const { originalPageMarkup } = await import('../src/originals.js');
const { isInterviewManual, parseInterviewManual } = await import('../src/interview-manual.js');
const compactManual=text=>text.replace(/^## 第 \d+ 页\s*$/gm,'').replace(/\s/g,'');
for(const doc of library.originals.filter(isInterviewManual)){
  const source=articlesById.get(doc.articleIds[0]).markdown, model=parseInterviewManual(source);
  assert(model,'面试官指南必须完整识别后再提供分层阅读');
  assert.equal(model.rounds.length,4);assert.equal(model.topics.length,20);assert.equal(model.questions.length,500);
  assert.deepEqual(model.questions.map(q=>q.number),Array.from({length:500},(_,i)=>i+1));
  const page=dom.window.document.createElement('div');page.innerHTML=originalPageMarkup(doc,articlesById,{}).html;
  const displayed=[...page.querySelectorAll('[data-manual-source]')].map(el=>el.textContent).join('');
  assert.equal(compactManual(displayed),compactManual(source),'分层阅读删改或重排了原文；只允许移除页码及调整排版空白');
  assert.equal(page.querySelectorAll('.manual-field').length,2500,'500 道题的五个评分栏目须全部保留');
  for(const link of page.querySelectorAll('.manual-toc [data-scroll]'))assert(page.querySelector(`#${link.dataset.scroll}`),'分层目录存在无效定位');
  const paged=originalPageMarkup(doc,articlesById,{mode:'pages'});
  assert.equal(paged.toc.filter(t=>/^第 \d+ 页$/.test(t.title)).length,204);
}
for(const doc of library.originals.filter(d=>['feishu-knowledge','feishu-interview'].includes(d.source))){
  const page=dom.window.document.createElement('div');
  page.innerHTML=originalPageMarkup(doc,articlesById,{}).html;
  assert.deepEqual([...page.querySelectorAll('.original-part')].map(el=>el.id),doc.articleIds.map(id=>`original-part-${id}`),'原文渲染遗漏章节（检查未闭合的代码围栏）');
  const headings=[...page.querySelectorAll('.original-content [id]')].map(el=>el.id);
  assert.equal(headings.length,new Set(headings).size,'原文目录锚点重复');
}
dom.window.close();
let originalsVerified=0;
assert(library.originals?.length > 1000, '缺少原始资料入口');
const originalDocuments = new Map(library.originals.map(d=>[d.id,d]));
assert.equal(new Set(library.originals.map(d=>d.sourcePath)).size,library.originals.length,'同一原文件重复列出');
for(const doc of library.originals){
  assert(doc.articleIds.length,'原文不能是空文件');
  for(const id of doc.articleIds)assert.equal(articlesById.get(id)?.originalId,doc.id,'原文与章节关联断开');
  for(const file of doc.files){
    assert(map[file.asset],`原始文件未加密：${file.path}`);
    assert.equal(hash(await fs.readFile(map[file.asset].path)),hash(await fs.readFile(path.join(shared,file.path))),'原始文件字节存在变化');
  }
  if(doc.kind==='capture'){
    const blocks=(await fs.readFile(path.join(shared,doc.sourcePath),'utf8')).trim().split('\n').map(JSON.parse);
    const starts=blocks.filter((block,index)=>index===0||/^heading[12]$/.test(block.type)).map(block=>String(block.id));
    assert.deepEqual(doc.articleIds.map(id=>articlesById.get(id).pathKey.split('/').at(-1)),starts,'整份原文遗漏或重排了章节');
  }
}
for(const article of library.articles)if(article.kind==='feishu-question'||article.originalMarkdown!==undefined||article.chapterId){
  assert(originalDocuments.has(article.originalId),`缺少所属原文：${article.id}`);
}
for(const article of library.articles)if(article.originalMarkdown!==undefined){
  assert.equal(article.originalMarkdown,await fs.readFile(path.join(shared,article.sourcePath),'utf8'),`原始 Markdown 存在删改：${article.sourcePath}`);
  originalsVerified++;
}
for(const track of library.curriculum)for(const stage of track.stages)for(const id of stage.readings)assert(ids.has(id),`路线链接无效：${id}`);
for(const item of library.interview?.start || [])assert(ids.has(item.id),`面试入口无效：${item.title}`);
for(const article of library.articles)for(const match of article.markdown.matchAll(/\]\(#\/read\/([^\s)]+)\)/g))assert(ids.has(match[1].split(/[?#]/)[0]),`内部阅读链接无效：${article.id}`);
const preparation = library.preparation;
assert(preparation?.items.length, '缺少私人面试工作台');
const prepIds = new Set(preparation.items.map(item => item.id));
assert.equal(prepIds.size, preparation.items.length);
for (const item of preparation.items) {
  assert(ids.has(item.articleId)); assert(ids.has(item.resumeId));
  assert(item.related.every(id => prepIds.has(id)), '面试追问关联断开');
  for (const reading of [...item.readings, ...item.questionLinks.flatMap(q => q.readings)]) {
    const article = articlesById.get(reading.id); assert(article, '备考参考缺失');
    const tokens = markdown.parse(article.markdown, {});
    assert(tokens.some((t,i) => t.type === 'heading_open' && tokens[i+1]?.content === reading.section), '备考章节定位失效');
  }
  for (const question of item.questionLinks) assert(library.knowledge.questions.includes(question.question), '原题关联失效');
  for (const text of [item.detail, item.question, item.followup]) if (text.length > 16) assert(!publicText.includes(text), '公开构建包含私人追问明文');
}
for (const id of preparation.firstRound) assert(prepIds.has(id));
for (const [file, digest] of Object.entries(JSON.parse(await fs.readFile('.local/preparation-source-checksums.json','utf8')))) assert.equal(hash(await fs.readFile(file)), digest, '私人来源在导入后发生变化');
for (const article of library.articles.filter(a => a.source === 'preparation')) {
  assert(!/\]\(<?\/(?:Users|private)\//.test(article.markdown), '备考正文保留了不可用的本机链接');
  if (article.privateOriginalMarkdown?.length > 100) assert(!publicText.includes(article.privateOriginalMarkdown.slice(0,100)), '公开构建包含私人原文');
}
const wrongKey = await deriveKey('publication-audit-invalid-key',vault.kdf.salt,vault.kdf.iterations);
await assert.rejects(decryptBytes(wrongKey,encrypted,'library:v1'),'错误口令不应读取资料');
if(library.interview){
  const directory=path.join(shared,'找工作资料/产品经理/03-面试');
  const bank=JSON.parse(await fs.readFile(path.join(directory,'06_题库五库合并/merged.json'),'utf8'));
  const manual=JSON.parse(await fs.readFile(path.join(directory,'07_面试官指南/manual.json'),'utf8'));
  const questions=library.articles.filter(a=>a.kind==='question'),rubrics=library.articles.filter(a=>a.kind==='rubric');
  assert.equal(questions.length,bank.length);assert.equal(rubrics.length,manual.length);
  assert.equal(library.interview.questions,bank.length);assert.equal(library.interview.rubrics,manual.length);
  for(const row of bank){const article=questions.find(a=>a.questionNo===row.no);assert(article?.markdown.includes(row.answer.trim()),`题库答案遗漏：${row.no}`);assert.equal(article.answerMarkdown,row.answer,`练习页答案被改写：${row.no}`);assert.equal(article.interviewRole,row.track);}
  for(const row of manual){const article=rubrics.find(a=>a.questionNo===row.i);for(const field of ['kaocha','low','high','supp','score'])assert(article?.markdown.includes(row[field].trim()),`评分字段遗漏：${row.i}/${field}`);}
  let lessonCount=0;
  for(const file of await fs.readdir(path.join(directory,'01_题目精讲'))){
    if(!file.endsWith('.md'))continue;
    const original=await fs.readFile(path.join(directory,'01_题目精讲',file),'utf8');
    const chapter=library.articles.find(a=>a.kind==='chapter'&&a.sourcePath.endsWith(`/${file}`));
    assert.equal(chapter?.originalMarkdown,original,`整章原文遗漏：${file}`);
    const starts=[...original.matchAll(/^## Q(\d+)[｜|].+$/gm)];lessonCount+=starts.length;
    for(let i=0;i<starts.length;i++){
      const section=original.slice(starts[i].index,starts[i+1]?.index??original.length).trim();
      const article=library.articles.find(a=>a.kind==='lesson'&&a.questionNo===Number(starts[i][1]));
      assert(article?.markdown.includes(section),`精讲内容遗漏：${file}/Q${starts[i][1]}`);
      assert(chapter.markdown.includes(section),`整章正文被压缩：${file}/Q${starts[i][1]}`);
      assert.equal(article.chapterId,chapter.id);
    }
  }
  assert.equal(library.articles.filter(a=>a.kind==='lesson').length,lessonCount);assert.equal(library.interview.lessons,lessonCount);
}
for(const article of library.articles)for(const match of article.markdown.matchAll(/asset:([a-f0-9]{32})/g))assert(map[match[1]],`缺少配图：${match[1]}`);
console.log(JSON.stringify({result:'PASS',diagramsVerified,articles:library.articles.length,coreQuestions:library.roadmap.counts,priorities:library.priorities.counts,bilingualGuides:bilingual.length,questionsWithKnowledge:library.knowledge.questions.length,knowledgeConcepts:concepts.size,knowledgeSections:library.knowledge.concepts.flatMap(c=>c.readings).length,originalMarkdownVerified:originalsVerified,assetsVerified:Object.keys(map).length,originalFilesUnchanged:Object.keys(checksums).length,productionFiles:files.length,plaintextLeaks:0,duplicateNonces:0},null,2));
