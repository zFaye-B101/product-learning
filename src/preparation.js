import { escapeHtml as esc } from './reader.js';
import { practiceState } from './progress.js';

export const preparationHref = id => `#/prep${id ? `/${encodeURIComponent(id)}` : ''}`;
export function withoutReference(hash) {
  const [base, query] = hash.split('?'), params = new URLSearchParams(query || '');
  params.delete('ref'); params.delete('refSection'); params.sort();
  return base + (params.size ? `?${params}` : '');
}
export function referenceHref(hash, id, section = '') {
  const [base, query] = withoutReference(hash).split('?'), params = new URLSearchParams(query || '');
  if (id) params.set('ref', id);
  if (id && section) params.set('refSection', section);
  return base + (params.size ? `?${params}` : '');
}
const labels = { todo: '未测', prompted: '需要提示', ready: '能独立回答' };
const refLink = (reading, label) => `<a href="#/read/${esc(reading.id)}${reading.section ? `?section=${encodeURIComponent(reading.section)}` : ''}" data-reference>${esc(label || reading.section)}</a>`;
function itemRow(item, progress, firstRound) {
  return `<li class="prep-row"><a href="${preparationHref(item.id)}"><span>${esc(item.id)} · ${esc(item.group)}${firstRound.includes(item.id) ? ' · 首轮' : ''}</span><strong>${esc(item.question)}</strong><p>${esc(item.detail)}</p></a><span class="prep-state">${labels[practiceState(progress.practice[item.articleId])]}</span></li>`;
}
export function preparationIndexMarkup(prep, progress, route = {}) {
  if (!prep) return '<h1>面试工作台暂未导入</h1><p>请先更新加密资料库。</p>';
  const query = (route.q || '').normalize('NFKC').toLowerCase().trim();
  const items = prep.items.filter(item => (!route.group || item.group === route.group) && (route.scope !== 'first' || prep.firstRound.includes(item.id)) && (!route.status || practiceState(progress.practice[item.articleId]) === route.status) && `${item.id} ${item.group} ${item.question} ${item.detail} ${item.followup}`.normalize('NFKC').toLowerCase().includes(query));
  if (route.scope === 'first') items.sort((a, b) => prep.firstRound.indexOf(a.id) - prep.firstRound.indexOf(b.id));
  const last = prep.items.find(item => item.articleId === progress.lastPreparation);
  return `<div class="page-heading"><div><h1>面试工作台</h1><p>从简历里的一个细节出发，边答题，边查项目与知识原文。</p></div><button class="button secondary" data-action="copy-study-link">复制本页链接</button></div>
    <div class="prep-start"><div><strong>先练 ${prep.firstRound.length} 题，再按卡点继续</strong><p>AI 产品优先；通用产品结合项目和实习补齐。看过参考后，仍需独立重答。</p></div><a class="button primary" href="${preparationHref(last?.id || prep.firstRound[0])}">${last ? '继续上次作答' : '开始首轮第 1 题'}</a></div>
    <form class="prep-filters" data-prep-search role="search"><label>查找问题<input name="q" type="search" value="${esc(route.q)}" placeholder="输入概念、项目或题号"></label><label>范围<select name="scope"><option value="">全部 ${prep.items.length} 题</option><option value="first" ${route.scope === 'first' ? 'selected' : ''}>首轮 ${prep.firstRound.length} 题</option></select></label><label>经历<select name="group"><option value="">全部经历</option>${[...new Set(prep.items.map(i => i.group))].map(group => `<option ${route.group === group ? 'selected' : ''}>${esc(group)}</option>`).join('')}</select></label><label>自评<select name="status"><option value="">全部状态</option>${Object.entries(labels).map(([value, label]) => `<option value="${value}" ${route.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button class="button secondary">查找</button></form>
    <div class="prep-index-layout"><section><h2>逐句追问 <span>${items.length} 题</span></h2>${items.length ? `<ol class="prep-list">${items.map(item => itemRow(item, progress, prep.firstRound)).join('')}</ol>` : '<p class="prep-empty">没有匹配的问题。试试减少筛选条件，或<a href="#/prep">查看全部追问</a>。</p>'}</section><aside class="prep-topics"><h2>随时查阅</h2><p>参考在侧栏打开。</p><ul>${prep.topics.map(topic => `<li>${refLink(topic, topic.title)}</li>`).join('')}</ul><p>更新于 ${esc(prep.updated)}。正文是个人备考整理，引用的教材与证据保留来源。</p></aside></div>`;
}
export function preparationQuestionMarkup(prep, id, progress) {
  const item = prep?.items.find(c => c.id === id);
  if (!item) return '<h1>没有找到这道追问</h1><p><a href="#/prep">返回面试工作台</a></p>';
  const practice = progress.practice[item.articleId] || {}, index = prep.firstRound.indexOf(id);
  const nextId = index >= 0 ? prep.firstRound[index + 1] : prep.items[prep.items.indexOf(item) + 1]?.id;
  const next = prep.items.find(c => c.id === nextId);
  const related = item.related.map(key => prep.items.find(c => c.id === key)).filter(Boolean);
  const knowledge = [...new Map(item.questionLinks.flatMap(q => q.readings).map(r => [`${r.id}:${r.section}`, r])).values()];
  return `<div class="question-reader-top"><a href="#/prep" class="back-link">返回面试工作台</a><button class="text-button" data-action="copy-study-link">复制此题链接</button></div><article class="prep-question"><header><h1>${esc(item.question)}</h1><p class="prep-meta">${esc(item.id)} · ${esc(item.group)}${index >= 0 ? ` · 首轮 ${index + 1} / ${prep.firstRound.length}` : ''}</p><p class="prep-claim">简历中的表述：${esc(item.detail)}</p><p class="prep-origin">核对简历原句：${item.paragraphs.map(p => refLink({id: item.resumeId, section: `P${p}`}, `P${p}`)).join(' · ')}</p></header>
    <section class="answer-draft"><label for="question-answer">先用自己的话回答</label><textarea id="question-answer" data-question-note="${item.articleId}" maxlength="30000" placeholder="先说结论，再补一个亲自做过的例子和证据。查过参考后，在下方补上修正与卡点。">${esc(practice.note || '')}</textarea><div class="answer-actions"><span id="draft-status" role="status">${practice.note ? '已恢复草稿' : '草稿自动保存到本浏览器'}</span><label>自评 <select data-practice="${item.articleId}" aria-label="本题掌握程度">${Object.entries(labels).map(([state, label]) => `<option value="${state}" ${practiceState(practice) === state ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div></section>
    <section class="prep-references"><h2>卡住时，看这里</h2><p>点击打开右侧参考。保留当前题目和草稿，看完继续回答。</p><ul>${item.readings.map(r => `<li>${refLink(r)}</li>`).join('')}</ul><details><summary>回查知识星球原文</summary><ul>${knowledge.map(r => `<li>${refLink(r)}</li>`).join('')}</ul></details><details><summary>同类面试原题与完整参考</summary><ul>${item.questionLinks.map(q => `<li><a data-reference href="#/question/${q.question}">${esc(q.title)}</a></li>`).join('')}</ul></details></section>
    <section class="prep-followup"><h2>面试官可能继续问</h2><p>${esc(item.followup)}</p><h3>相近问题</h3><ul>${related.map(c => `<li><a href="${preparationHref(c.id)}">${esc(c.id)} · ${esc(c.question)}</a></li>`).join('')}</ul></section>
    <footer class="prep-next"><p>关掉参考，再脱稿答一次；能独立回答后再调整自评。</p>${next ? `<a class="button primary" href="${preparationHref(next.id)}">下一题：${esc(next.question)}</a>` : '<a class="button primary" href="#/prep">本轮结束，选择下一个卡点</a>'}<a href="#/settings">导出加密进度备份</a></footer></article>`;
}
