import { escapeHtml as esc, renderMarkdown } from './reader.js';
import { practiceState } from './progress.js';
import { stateSelect } from './roadmap.js';
import { primaryKnowledgeSource, primaryQuestionSource, practiceTrack, trackLabels } from './content-policy.js';
import { priorityLabels, priorityIds, priorityBadge, priorityPanel } from './priorities.js';
import { originalHref } from './originals.js';

export const typeLabels = { knowledge:'知识原文', question:'题目', case:'项目与实操', interview:'面试参考', resource:'工具与资源' };
const masteryLabels = { todo:'待补', prompted:'需提示', ready:'能独立回答' };
const shortTitle = article => article.title.replace(/^Q\d+[｜|]/, '').trim();
const questionHref = id => `#/question/${id}`;
const questionLabel = article => `${article.kind === 'feishu-question' ? `主练 · ${(article.chapter || '').split('、')[0]}` : article.kind === 'lesson' ? '精讲题' : '补充题'} Q${article.questionNo}`;
const linkedConcepts = (id, library) => (library.knowledge.links[id]?.concepts || []).map(key => library.knowledge.concepts.find(concept => concept.id === key)).filter(Boolean);

export function knowledgeHref(reading, question = '') {
  const params = new URLSearchParams({ section:reading.section });
  if (question) params.set('from', question);
  return `#/read/${reading.id}?${params}`;
}

function knowledgeLinks(concept, articles, question = '') {
  return concept.readings.map(reading => `<li><a href="${knowledgeHref(reading, question)}"><strong>${esc(reading.section)}</strong><span>${articles.get(reading.id).source===primaryKnowledgeSource?'主教材 · ':reading.supplement?'补充 · ':''}${esc(articles.get(reading.id).title)}</span></a></li>`).join('');
}

function questionRow(id, library, progress, articles, compact = false) {
  const article = articles.get(id), state = practiceState(progress.practice[id]);
  const concepts = linkedConcepts(id, library);
  const priority=library.priorities?.items[id], readings=library.knowledge.links[id]?.readings;
  const knowledge=readings?.length?readings.map(reading=>`<a href="${knowledgeHref(reading,id)}">${esc(reading.section)}</a>`).join(''):concepts.slice(0,3).map(concept=>`<a href="${knowledgeHref(concept.readings[0],id)}">${esc(concept.title)}</a>`).join('');
  return `<li class="question-entry ${article.track}"><div class="question-entry-main"><div class="question-entry-meta"><span>${trackLabels[practiceTrack(article)]}</span><span>${questionLabel(article)}</span>${priorityBadge(library,id)}${compact ? `<span>${masteryLabels[state]}</span>` : ''}</div><a class="question-title" href="${questionHref(id)}">${esc(shortTitle(article))}</a>${priority&&!compact?`<p class="priority-reason">${esc(priority.reason)}</p>`:''}<div class="question-concepts"><span>卡住可查</span>${knowledge}</div></div>${compact ? `<a class="question-start" href="${questionHref(id)}">尝试作答</a>` : stateSelect(id, state, 'practice', article.title)}</li>`;
}

function questionProgress(library, progress) {
  const core = library.roadmap.core;
  const ready = core.filter(id => practiceState(progress.practice[id]) === 'ready').length;
  return `<span class="question-progress">核心题能独立回答 <strong>${ready} / ${core.length}</strong></span>`;
}

export function homeMarkup(library, progress, articles) {
  const primary=library.knowledge.questions.filter(id=>articles.get(id).source===primaryQuestionSource);
  const firstRound=priorityIds(library,'p0'),focus=firstRound.length?firstRound:primary;
  const growthRank=id=>{const n=articles.get(id).questionNo;return [41,51,33,32,46].includes(n)?[41,51,33,32,46].indexOf(n):99;};
  const choose=track => (track==='ai'?(firstRound.length?firstRound:library.roadmap.core.filter(id=>articles.get(id).source===primaryQuestionSource)):library.knowledge.questions.filter(id=>practiceTrack(articles.get(id))===track)).sort((a,b)=>Number(practiceState(progress.practice[a])==='ready')-Number(practiceState(progress.practice[b])==='ready') || (track==='growth'?growthRank(a)-growthRank(b):0)).slice(0,2);
  const resume=articles.get(progress.lastQuestion), ready=focus.filter(id=>practiceState(progress.practice[id])==='ready').length;
  return `<div class="page-heading"><div><h1>从一道问题开始</h1><p>先答题，按卡点回查原文，再回来独立重答。</p></div><a class="button secondary" href="#/materials">主教材与准备方式</a></div>
    ${library.preparation ? '<div class="prep-home-entry"><div><strong>围绕自己的简历准备面试</strong><p>逐句追问、项目证据和知识原文，在同一页边答边查。</p></div><a class="button secondary" href="#/prep">进入面试工作台</a></div>' : ''}
    <section class="primary-materials"><div><span class="source-priority">AI 主线</span><h2>真面试290题 × 知识星球主教材</h2><p>两周先练 P0 的 24 题：产品判断、AI 方案、效果成本与项目表达。每题保留完整原题和答案，卡住就回查知识星球对应章节。</p><div class="question-home-actions"><a class="button primary" href="#/practice?priority=p0">开始练 P0 首轮题</a><a class="button secondary" href="#/materials">查知识星球主教材</a></div></div><p class="route-small">首轮 ${ready} / ${focus.length} 题能独立回答。P1 的 24 题有余力再练；P2 按 JD 和项目选，不要求刷完 ${primary.length} 题。</p><a href="#/practice?priority=all">查看全部题目与优先级</a></section>
    ${resume?`<div class="question-intro"><a href="${questionHref(resume.id)}">继续上次作答：${esc(shortTitle(resume))}</a></div>`:''}
    <div class="home-question-grid source-first-grid">${[['ai','AI 产品 · 主练题'],['pm','传统产品 · 从题目进入'],['growth','产品运营／增长 · 备选方向']].map(([track,title])=>`<section class="home-${track}"><div class="route-section-title"><h2>${title}</h2><a href="#/practice?track=${track}">查看题目</a></div><ul class="home-question-list">${choose(track).map(id=>questionRow(id,library,progress,articles,true)).join('')}</ul></section>`).join('')}</div>
    <section class="knowledge-home"><div class="route-section-title"><h2>按当前问题补知识</h2><a href="#/knowledge?track=ai">查看知识关联</a></div><div class="knowledge-home-links"><a href="#/materials"><strong>AI 主教材目录</strong><span>知识星球采集原文，按原章节查阅</span></a><a href="#/knowledge?track=pm"><strong>传统产品与增长方法</strong><span>练题后回查需求、指标、漏斗与商业方法</span></a><a href="#/library?type=case"><strong>项目与实操原文</strong><span>把方法接到自己的项目证据</span></a></div></section>
    <div class="question-footer"><a href="#/schedule">两周时间安排（可调整）</a><a href="#/practice?scope=all">其他题库与变式</a><a href="#/library">完整资料库</a></div>`;
}

export function practiceMarkup(library, progress, articles, filters = {}, limit = 40) {
  const scope=['all','core'].includes(filters.scope)?filters.scope:'primary', track=filters.track || (scope==='primary'?'ai':'');
  const priority=filters.priority||(scope==='primary'&&track==='ai'&&library.priorities?'p0':'all');
  const terms=(filters.q||'').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const candidates=scope==='core'?library.roadmap.core:library.knowledge.questions;
  const ids=candidates.filter(id=>{
    const article=articles.get(id),text=`${article.title} ${article.topic}`.normalize('NFKC').toLowerCase();
    return (scope!=='primary'||track!=='ai'||article.source===primaryQuestionSource)&&(!track||practiceTrack(article)===track)&&(priority==='all'||library.priorities?.items[id]?.level===priority)&&(!filters.status||practiceState(progress.practice[id])===filters.status)&&(!filters.concept||linkedConcepts(id,library).some(c=>c.id===filters.concept))&&(!filters.group||article.chapter===filters.group)&&terms.every(term=>text.includes(term));
  }).sort((a,b)=>(library.priorities?.items[a]?.order??10000)-(library.priorities?.items[b]?.order??10000));
  const href=(field,value)=>{const params=new URLSearchParams();for(const key of ['scope','track','status','concept','q','group','priority']){const entry=key===field?value:filters[key];if(entry&&!(['group','priority'].includes(key)&&['track','scope'].includes(field)))params.set(key,entry);}return `#/practice?${params}`;};
  const groups=track==='ai'&&scope==='primary'?[...new Set(candidates.map(id=>articles.get(id)).filter(a=>a.source===primaryQuestionSource).map(a=>a.chapter))]:[];
  const summary=scope==='all'?'全部资料中的题目，含补充题库。':scope==='core'?`两周参考：290 题首轮 24 题与通用产品选练 15 题，同类问题可按缺口选，不额外要求全部刷完。`:track==='ai'?'主练《AI产品经理真面试290题》，先练 P0，再根据卡点选 P1；全部原题与答案始终可读。':track==='growth'?'以产品运营／用户增长为备选方向，优先练需求反馈、转化留存、实验和新功能推广。':'传统产品直接从题目练习，需要时再查方法原文。';
  return `<div class="page-heading"><div><h1>${trackLabels[track] || '全部方向'}题目训练</h1><p>${summary}</p></div><a class="button secondary" href="${track==='ai'?'#/materials':'#/knowledge?track=pm'}">查知识原文</a></div>
    <div class="question-scope">${[['primary','主练材料'],['core','两周参考题'],['all','全部题库与变式']].map(([value,label])=>`<a class="filter-tab ${scope===value?'selected':''}" href="${href('scope',value==='primary'?'':value)}">${label}</a>`).join('')}</div>
    ${scope==='primary'&&track==='ai'&&library.priorities?`<section class="priority-overview"><nav class="priority-filters" aria-label="按练习优先级筛选">${[...Object.entries(priorityLabels),['all','全部 290 题']].map(([value,label])=>`<a class="filter-tab ${priority===value?'selected':''}" href="${href('priority',value)}" ${priority===value?'aria-current="true"':''}>${label}${value==='all'?'':` · ${library.priorities.counts[value]} 题`}</a>`).join('')}</nav><p>首轮覆盖用户与产品判断、AI 方案与边界、效果与成本、项目与沟通。建议每天新练 2–3 题，同时复练卡题；最后 2 天用于模拟与补漏。</p><p class="route-small">${esc(library.priorities.selectionBasis)}</p></section>`:''}
    <form class="question-search" data-question-search role="search"><label class="sr-only" for="question-query">搜索题目标题或主题</label><input id="question-query" type="search" value="${esc(filters.q||'')}" placeholder="搜索题目标题或主题"><button class="button secondary">搜索题目</button></form>
    <div class="practice-filters"><div aria-label="按方向筛选">${Object.entries(trackLabels).map(([value,label])=>`<a class="filter-tab ${track===value?'selected':''}" href="${href('track',value)}">${label}</a>`).join('')}</div><div aria-label="按答题自评筛选">${[['','全部状态'],...Object.entries(masteryLabels)].map(([value,label])=>`<a class="filter-tab ${(filters.status||'')===value?'selected':''}" href="${href('status',value)}">${label}</a>`).join('')}</div></div>
    ${groups.length?`<label class="question-group">主题库章节<select data-question-group><option value="">全部章节</option>${groups.map(group=>`<option value="${esc(group)}" ${filters.group===group?'selected':''}>${esc(group)}</option>`).join('')}</select></label>`:''}
    ${filters.concept?`<p class="concept-filter">关联知识：${esc(library.knowledge.concepts.find(c=>c.id===filters.concept)?.title||filters.concept)} <a href="${href('concept','')}">清除此筛选</a></p>`:''}<p class="route-small">找到 ${ids.length} 道题。明确区分逐题关联与按主题关联，任选一道开始。</p>
    <ul class="question-results">${ids.slice(0,limit).map(id=>questionRow(id,library,progress,articles)).join('')}</ul>${!ids.length?'<p class="practice-empty">当前筛选下没有题目，试试其他关键词或切换到全部题库。</p>':''}${ids.length>limit?'<button class="button secondary load-more" data-action="more-questions">再显示 40 道题</button>':''}
    <p class="route-caution">来源和原题号保留。题库中涉及个人经历的问题要用自己的事实回答；参考答案只用于对照，完整原文保持可读。</p><div class="question-footer"><a href="#/materials">主材料与准备方式</a><a href="#/schedule">两周时间安排</a></div>`;
}

export function materialsMarkup(library,articles) {
  const chapters=new Map();let current='其他章节',ordinal=-1;
  const bilingual=library.articles.filter(a=>a.kind==='bilingual');
  for(const article of library.articles.filter(a=>a.source===primaryKnowledgeSource)){const number=article.title.match(/^(\d+)、/);if(number&&Number(number[1])>ordinal&&article.markdown.trimStart().startsWith('# ')){ordinal=Number(number[1]);current=article.title;}if(!chapters.has(current))chapters.set(current,[]);chapters.get(current).push(article);}
  return `<div class="page-heading"><div><h1>主教材与准备方式</h1><p>AI 有固定的主教材与主题库；传统产品和产品运营／增长按题目暴露的卡点补知识。</p></div></div>
    <section class="primary-materials"><h2>AI 产品</h2><p>主教材：<strong>AI产品经理（知识星球）</strong>；主练：<strong>AI产品经理真面试290题</strong>。</p><p>直接答题 → 查主教材对应部分 → 回原题重答。遇到基础术语可以从下方原目录进入，不设先读完一章的门槛。</p><div class="question-home-actions"><a class="button primary" href="#/practice">练真面试290题</a><a class="button secondary" href="#/knowledge?track=ai">按卡点查知识</a></div><p class="route-small">其他 AIPM 仓库、题库、评分指南是补充材料；不会替代上述主线。</p></section>
    <div class="preparation-tracks"><section><h2>传统产品</h2><p>从需求判断、产品设计、用户研究与数据题进入，按题目查方法，不额外增加一套必学课程。</p><a href="#/practice?track=pm">开始传统产品练习</a></section><section><h2>产品运营／用户增长</h2><p>作为转产品的备选方向，优先练需求反馈、转化留存、实验、功能推广；产品营销关注用户定位、价值表达和上市验证。</p><a href="#/practice?track=growth">开始产品运营／增长练习</a></section></div>
    <div class="route-section-title"><h2>知识星球主教材 · 原目录</h2><a href="#/library?source=feishu-knowledge">搜索本教材</a></div><div class="primary-chapters">${[...chapters].map(([title,items])=>`<details><summary>${esc(title)}<span>${items.length} 个阅读入口</span></summary><ul>${items.map(a=>`<li><a href="#/read/${a.id}">${esc(a.title)}</a></li>`).join('')}</ul></details>`).join('')}</div>
    <section class="optional-resources"><h2>英文参考 · 中英对照</h2><p>两份参考均有站内中英对照学习导读，可搜索、收藏和记录进度；官方全文与课程入口保留在导读中。</p><ul class="bilingual-links">${bilingual.map(a=>`<li><a href="#/read/${a.id}">${esc(a.title)}</a></li>`).join('')}</ul><p class="route-small">按当前题目需要选读，不额外增加两周必学量。</p></section><div class="question-footer"><a href="#/schedule">两周时间参考</a><a href="#/library">查看所有补充资料</a></div>`;
}

export function knowledgeMarkup(library, articles, filters = {}) {
  const concepts = library.knowledge.concepts.filter(concept => !filters.track || concept.track === filters.track).sort((a,b)=>Number(b.track==='ai')-Number(a.track==='ai'));
  const from = library.knowledge.questions.includes(filters.from) ? filters.from : '';
  return `<div class="page-heading"><div><h1>知识地图</h1><p>AI 优先查知识星球主教材；标注“补充”的资料按需展开。传统产品与增长按题目查方法。</p></div><a class="button secondary" href="#/library?type=knowledge">搜索全部知识原文</a></div>${from ? `<div class="return-to-question"><a href="${questionHref(from)}">返回原题继续作答</a><p>${esc(shortTitle(articles.get(from)))}</p></div>` : ''}
    <div class="filter-tabs" aria-label="知识方向">${[['','全部知识'],['pm','通用产品'],['ai','AI 应用']].map(([value,label]) => `<a class="filter-tab ${(filters.track || '') === value ? 'selected' : ''}" href="#/knowledge?track=${value}${from ? `&from=${from}` : ''}">${label}</a>`).join('')}</div>
    <div class="knowledge-grid">${concepts.map(concept => `<section class="knowledge-topic ${concept.track}"><div class="knowledge-topic-heading"><h2>${esc(concept.title)}</h2><span>${concept.track === 'pm' ? '通用产品' : 'AI 应用'}</span></div><p>${esc(concept.gap)}</p><ul class="knowledge-reading-list">${knowledgeLinks(concept,articles,from)}</ul><a class="related-question-link" href="#/practice?scope=all&concept=${concept.id}">用相关题目检查理解</a></section>`).join('')}</div>`;
}

export function exerciseMarkup(article, library, progress, articles) {
  const state = progress.practice[article.id] || {}, concepts = linkedConcepts(article.id,library);
  const source = library.sources.find(source => source.id === article.source);
  const answer = renderMarkdown(article.answerMarkdown ?? article.markdown);
  return { ...answer, html:`<div class="question-reader-top"><a class="back-link" href="#/practice">返回题目训练</a><a href="${article.originalId ? originalHref(article,article.id) : `#/read/${article.id}?from=${article.id}`}">${article.originalId ? '查看所属原文 · 整份资料' : '阅读题目原文'}</a></div>
    <article class="exercise"><header><div class="question-entry-meta"><span>${trackLabels[practiceTrack(article)]}</span><span>${questionLabel(article)}</span><span>${esc(source.name)}</span></div><h1>${esc(shortTitle(article))}</h1></header>${priorityPanel(library,article.id)}
    <section class="answer-draft"><label for="question-answer">先写下自己的回答或卡点</label><textarea id="question-answer" data-question-note="${article.id}" maxlength="30000" rows="6" placeholder="先写判断、理由和依据；如果不会，直接记下不懂的概念。">${esc(state.note || '')}</textarea><div class="answer-actions"><button class="button secondary" data-action="show-knowledge">卡住了，查知识</button><span id="draft-status" role="status">草稿自动保存在当前浏览器</span></div></section>
    <section class="question-support" id="question-knowledge" tabindex="-1"><div class="route-section-title"><h2>哪里卡住了？</h2><span>${library.knowledge.links[article.id].mode === 'curated' ? '按这道题关联' : '按主题关联，可按需选择'}</span></div><p>下面链接进入知识教材或方法原文。读完可直接返回这道题。</p>${library.knowledge.links[article.id].readings?.length?`<section class="priority-readings"><h3>这道题先查 · 知识星球对应章节</h3><ul class="knowledge-reading-list">${knowledgeLinks({readings:library.knowledge.links[article.id].readings},articles,article.id)}</ul></section>`:''}<div class="question-support-grid">${concepts.map(concept => `<section><h3>${esc(concept.title)}</h3><p>${esc(concept.gap)}</p><ul class="knowledge-reading-list">${knowledgeLinks({...concept,readings:concept.readings.filter(r=>!r.supplement)},articles,article.id)}</ul>${concept.readings.some(r=>r.supplement)?`<details class="supplementary"><summary>其他资料补充</summary><ul class="knowledge-reading-list">${knowledgeLinks({...concept,readings:concept.readings.filter(r=>r.supplement)},articles,article.id)}</ul></details>`:''}</section>`).join('')}</div><a class="related-question-link" href="#/knowledge?from=${article.id}">还有其他概念不清楚？打开知识地图</a></section>
    <details class="full-reference"><summary>对照参考答案（完整原文）</summary><p class="reference-caption">来自 ${esc(source.name)}，仅对照思路；原文中的事实、假设与适用边界需要分别判断。</p><div class="article-content">${answer.html}</div><a href="#/read/${article.chapterId || article.id}?from=${article.id}">${article.chapterId ? '阅读整章原文与上下文' : '查看原文与出处'}</a></details>
    <section class="question-retry"><h2>回到这道题，再答一次</h2><p>合上参考答案，尝试独立解释理由，并检查还有哪些追问接不住。</p><div><button class="button primary" data-action="retry-question">回到自己的回答</button>${stateSelect(article.id,practiceState(state),'practice',article.title)}</div></section></article>` };
}

export function knowledgeContextMarkup(article, library, articles, from) {
  if (library.knowledge.questions.includes(from)) {
    return `<section class="return-to-question"><div><span>正在为这道题补知识</span><p>${esc(shortTitle(articles.get(from)))}</p></div><a class="button secondary" href="${questionHref(from)}">返回原题继续作答</a></section>`;
  }
  if (article.contentType === 'question') return `<section class="return-to-question"><p>可以先独立作答，再按卡点查知识，最后对照这份原文。</p><a class="button secondary" href="${questionHref(article.id)}">进入这道题的练习</a></section>`;
  return '';
}
