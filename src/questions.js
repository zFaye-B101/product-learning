import { escapeHtml as esc, renderMarkdown } from './reader.js';
import { practiceState } from './progress.js';
import { stateSelect } from './roadmap.js';

export const typeLabels = { knowledge:'知识原文', question:'题目', case:'项目与实操', interview:'面试参考', resource:'工具与资源' };
const masteryLabels = { todo:'待补', prompted:'需提示', ready:'能独立回答' };
const shortTitle = article => article.title.replace(/^Q\d+[｜|]/, '');
const questionHref = id => `#/question/${id}`;
const questionLabel = article => `${article.kind === 'lesson' ? '精讲题' : '题库题'} Q${article.questionNo}`;
const linkedConcepts = (id, library) => (library.knowledge.links[id]?.concepts || []).map(key => library.knowledge.concepts.find(concept => concept.id === key)).filter(Boolean);

export function knowledgeHref(reading, question = '') {
  const params = new URLSearchParams({ section:reading.section });
  if (question) params.set('from', question);
  return `#/read/${reading.id}?${params}`;
}

function knowledgeLinks(concept, articles, question = '') {
  return concept.readings.map(reading => `<li><a href="${knowledgeHref(reading, question)}"><strong>${esc(reading.section)}</strong><span>${esc(articles.get(reading.id).title)}</span></a></li>`).join('');
}

function questionRow(id, library, progress, articles, compact = false) {
  const article = articles.get(id), state = practiceState(progress.practice[id]);
  const concepts = linkedConcepts(id, library);
  return `<li class="question-entry ${article.track}"><div class="question-entry-main"><div class="question-entry-meta"><span>${article.track === 'ai' ? 'AI 应用' : '通用产品'}</span><span>${questionLabel(article)}</span>${compact ? `<span>${masteryLabels[state]}</span>` : ''}</div><a class="question-title" href="${questionHref(id)}">${esc(shortTitle(article))}</a><div class="question-concepts"><span>卡住可查</span>${concepts.slice(0, 3).map(concept => `<a href="${knowledgeHref(concept.readings[0], id)}">${esc(concept.title)}</a>`).join('')}</div></div>${compact ? `<a class="question-start" href="${questionHref(id)}">尝试作答</a>` : stateSelect(id, state, 'practice', article.title)}</li>`;
}

function questionProgress(library, progress) {
  const core = library.roadmap.core;
  const ready = core.filter(id => practiceState(progress.practice[id]) === 'ready').length;
  return `<span class="question-progress">核心题能独立回答 <strong>${ready} / ${core.length}</strong></span>`;
}

export function homeMarkup(library, progress, articles) {
  const core = library.roadmap.core;
  const choose = track => core.filter(id => articles.get(id).track === track).sort((left, right) => Number(practiceState(progress.practice[left]) === 'ready') - Number(practiceState(progress.practice[right]) === 'ready')).slice(0, 2);
  const resume = articles.get(progress.lastQuestion);
  const knowledgeCount = library.articles.filter(article => article.contentType === 'knowledge').length;
  return `<div class="page-heading"><div><h1>从一道问题开始</h1><p>先尝试回答，哪里卡住就查哪里。通用产品和 AI 题都可以直接选。</p></div>${questionProgress(library, progress)}</div>
    <div class="question-intro"><p>选题作答 <span>›</span> 按卡点查知识原文 <span>›</span> 回原题重答</p>${resume ? `<a href="${questionHref(resume.id)}">继续上次作答：${esc(shortTitle(resume))}</a>` : '<p class="route-small">无需先读完某一章，也无需等到某一天。</p>'}</div>
    <div class="home-question-grid">${[['pm','通用产品问题'],['ai','AI 应用问题']].map(([track, title]) => `<section><div class="route-section-title"><h2>${title}</h2><a href="#/practice?track=${track}">更多题目</a></div><ul class="home-question-list">${choose(track).map(id => questionRow(id, library, progress, articles, true)).join('')}</ul></section>`).join('')}</div>
    <div class="question-home-actions"><a class="button primary" href="#/practice">查看 25 道核心题</a><a class="button secondary" href="#/practice?scope=all">浏览全部 ${library.knowledge.questions.length} 道题</a><a href="#/practice?status=prompted">复练需要提示的题</a></div>
    <section class="knowledge-home"><div class="route-section-title"><h2>知识和实操也在这里</h2><a href="#/knowledge">打开知识地图</a></div><p>知识教材、方法、项目案例都有独立入口；参考答案只作为作答后的对照。</p><div class="knowledge-home-links"><a href="#/knowledge?track=pm"><strong>通用产品知识</strong><span>用户、需求、设计、数据、商业与协作</span></a><a href="#/knowledge?track=ai"><strong>AI 应用知识</strong><span>模型、Prompt、RAG、Agent、评测与成本</span></a><a href="#/library?type=case"><strong>项目与实操原文</strong><span>把方法用到具体任务，查看完整项目资料</span></a></div><p class="route-small">知识地图包含 ${library.knowledge.concepts.length} 个主题；<a href="#/library?type=knowledge">全部 ${knowledgeCount} 篇知识原文</a>可单独检索。</p></section>
    <div class="question-footer"><a href="#/schedule">两周时间安排（可调整）</a><a href="#/workspace">项目与复盘记录</a><a href="#/library">完整资料库</a></div>`;
}

export function practiceMarkup(library, progress, articles, filters = {}, limit = 40) {
  const scope = filters.scope === 'all' ? 'all' : 'core';
  const terms = (filters.q || '').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const candidates = scope === 'all' ? library.knowledge.questions : library.roadmap.core;
  const ids = candidates.filter(id => {
    const article = articles.get(id), text = `${article.title} ${article.topic}`.normalize('NFKC').toLowerCase();
    return (!filters.track || article.track === filters.track) && (!filters.status || practiceState(progress.practice[id]) === filters.status) && (!filters.concept || linkedConcepts(id, library).some(concept => concept.id === filters.concept)) && terms.every(term => text.includes(term));
  });
  const href = (field, value) => {
    const params = new URLSearchParams();
    for (const key of ['scope','track','status','concept','q']) { const entry = key === field ? value : filters[key]; if (entry) params.set(key,entry); }
    return `#/practice?${params}`;
  };
  return `<div class="page-heading"><div><h1>题目训练</h1><p>任选一道开始。每题都可以查知识原文，参考答案默认折叠。</p></div><a class="button secondary" href="#/knowledge">查知识</a></div>
    <div class="question-scope"><a class="filter-tab ${scope === 'core' ? 'selected' : ''}" href="${href('scope','')}">核心 25 题</a><a class="filter-tab ${scope === 'all' ? 'selected' : ''}" href="${href('scope','all')}">全部 ${library.knowledge.questions.length} 题</a>${questionProgress(library, progress)}</div>
    <form class="question-search" data-question-search role="search"><label class="sr-only" for="question-query">搜索题目标题或主题</label><input id="question-query" type="search" value="${esc(filters.q || '')}" placeholder="搜索题目标题或主题"><button class="button secondary">搜索题目</button></form>
    <div class="practice-filters"><div aria-label="按方向筛选">${[['','全部方向'],['pm','通用产品'],['ai','AI 应用']].map(([value,label]) => `<a class="filter-tab ${(filters.track || '') === value ? 'selected' : ''}" href="${href('track',value)}">${label}</a>`).join('')}</div><div aria-label="按答题自评筛选">${[['','全部状态'],...Object.entries(masteryLabels)].map(([value,label]) => `<a class="filter-tab ${(filters.status || '') === value ? 'selected' : ''}" href="${href('status',value)}">${label}</a>`).join('')}</div></div>
    ${filters.concept ? `<p class="concept-filter">关联知识：${esc(library.knowledge.concepts.find(c => c.id === filters.concept)?.title || filters.concept)} <a href="${href('concept','')}">清除此筛选</a></p>` : ''}<p class="route-small">找到 ${ids.length} 道题。核心题逐题关联知识；其他题标注为“按主题关联”，可按实际卡点选择。</p>
    <ul class="question-results">${ids.slice(0,limit).map(id => questionRow(id, library, progress, articles)).join('')}</ul>${!ids.length ? '<p class="practice-empty">当前筛选下没有题目，试试其他关键词或切换到全部题目。</p>' : ''}${ids.length > limit ? '<button class="button secondary load-more" data-action="more-questions">再显示 40 道题</button>' : ''}
    <p class="route-caution">题库同时包含历史面试题与练习材料，页面保留来源信息；未经逐题核实的内容不统一称为真题。查知识与看答案分开，示例数据和方案结论需结合条件理解。</p><div class="question-footer"><a href="#/library?type=interview">面试框架、整章精讲与评分参考</a><a href="#/schedule">两周时间安排</a></div>`;
}

export function knowledgeMarkup(library, articles, filters = {}) {
  const concepts = library.knowledge.concepts.filter(concept => !filters.track || concept.track === filters.track);
  const from = library.knowledge.questions.includes(filters.from) ? filters.from : '';
  return `<div class="page-heading"><div><h1>知识地图</h1><p>按当前卡点查方法，直接定位原文章节；也可以独立阅读。</p></div><a class="button secondary" href="#/library?type=knowledge">搜索全部知识原文</a></div>${from ? `<div class="return-to-question"><a href="${questionHref(from)}">返回原题继续作答</a><p>${esc(shortTitle(articles.get(from)))}</p></div>` : ''}
    <div class="filter-tabs" aria-label="知识方向">${[['','全部知识'],['pm','通用产品'],['ai','AI 应用']].map(([value,label]) => `<a class="filter-tab ${(filters.track || '') === value ? 'selected' : ''}" href="#/knowledge?track=${value}${from ? `&from=${from}` : ''}">${label}</a>`).join('')}</div>
    <div class="knowledge-grid">${concepts.map(concept => `<section class="knowledge-topic ${concept.track}"><div class="knowledge-topic-heading"><h2>${esc(concept.title)}</h2><span>${concept.track === 'pm' ? '通用产品' : 'AI 应用'}</span></div><p>${esc(concept.gap)}</p><ul class="knowledge-reading-list">${knowledgeLinks(concept,articles,from)}</ul><a class="related-question-link" href="#/practice?scope=all&concept=${concept.id}">用相关题目检查理解</a></section>`).join('')}</div>`;
}

export function exerciseMarkup(article, library, progress, articles) {
  const state = progress.practice[article.id] || {}, concepts = linkedConcepts(article.id,library);
  const source = library.sources.find(source => source.id === article.source);
  const answer = renderMarkdown(article.answerMarkdown ?? article.markdown);
  return { ...answer, html:`<div class="question-reader-top"><a class="back-link" href="#/practice">返回题目训练</a><a href="#/read/${article.id}?from=${article.id}">阅读题目原文</a></div>
    <article class="exercise"><header><div class="question-entry-meta"><span>${article.track === 'ai' ? 'AI 应用' : '通用产品'}</span><span>${questionLabel(article)}</span><span>${esc(source.name)}</span></div><h1>${esc(shortTitle(article))}</h1></header>
    <section class="answer-draft"><label for="question-answer">先写下自己的回答或卡点</label><textarea id="question-answer" data-question-note="${article.id}" maxlength="30000" rows="6" placeholder="先写判断、理由和依据；如果不会，直接记下不懂的概念。">${esc(state.note || '')}</textarea><div class="answer-actions"><button class="button secondary" data-action="show-knowledge">卡住了，查知识</button><span id="draft-status" role="status">草稿自动保存在当前浏览器</span></div></section>
    <section class="question-support" id="question-knowledge" tabindex="-1"><div class="route-section-title"><h2>哪里卡住了？</h2><span>${library.knowledge.links[article.id].mode === 'curated' ? '按这道题关联' : '按主题关联，可按需选择'}</span></div><p>下面链接进入知识教材或方法原文。读完可直接返回这道题。</p><div class="question-support-grid">${concepts.map(concept => `<section><h3>${esc(concept.title)}</h3><p>${esc(concept.gap)}</p><ul class="knowledge-reading-list">${knowledgeLinks(concept,articles,article.id)}</ul></section>`).join('')}</div><a class="related-question-link" href="#/knowledge?from=${article.id}">还有其他概念不清楚？打开知识地图</a></section>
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
