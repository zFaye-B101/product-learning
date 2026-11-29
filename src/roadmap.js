import { escapeHtml as esc } from './reader.js';
import { practiceState } from './progress.js';

const labels = { todo: '待补', prompted: '需提示', ready: '能独立回答' };
const dayLabel = module => `第 ${module.days[0]}${module.days.length > 1 ? `–${module.days.at(-1)}` : ''} 天`;
const filename = article => article.sourcePath.split('/').at(-1);
const readyCount = (ids, progress) => ids.filter(id => practiceState(progress.practice[id]) === 'ready').length;
const readLink = (id, stage) => `#/read/${id}${stage ? `?stage=${stage}` : ''}`;

function stateSelect(id, state, kind, label) {
  return `<label class="mastery-control"><span>${kind === 'stage' ? '阶段自查' : '答题自评'}</span><select data-${kind}="${esc(id)}" aria-label="${esc(label)}的${kind === 'stage' ? '阶段自查' : '答题自评'}">${Object.entries(labels).map(([value, name]) => `<option value="${value}" ${state === value ? 'selected' : ''}>${kind === 'stage' && value === 'ready' ? '已达标' : name}</option>`).join('')}</select></label>`;
}

function sourceLinks(module, articles, level = 'primary') {
  return module.readings.filter(item => item.level === level).map(item => {
    const article = articles.get(item.id);
    return `<li><a href="${readLink(item.id, module.id)}">${esc(filename(article))}</a><p>${esc(item.focus)}</p><small>${esc(article.title)}</small></li>`;
  }).join('');
}

function questionRows(ids, articles, progress, stage = '') {
  return ids.map(id => {
    const article = articles.get(id), state = practiceState(progress.practice[id]);
    return `<li class="practice-row"><div><span class="question-label ${article.track}">${article.kind === 'lesson' ? '精讲' : '题库'} Q${article.questionNo}</span><a href="${readLink(id, stage)}">${esc(article.title.replace(/^Q\d+[｜|]/, ''))}</a></div>${stateSelect(id, state, 'practice', article.title)}</li>`;
  }).join('');
}

export function routeProgressMarkup(library, progress) {
  const plan = library.roadmap, done = readyCount(plan.core, progress);
  const stages = plan.modules.filter(module => practiceState(progress.stages[module.id]) === 'ready').length;
  return `<section class="route-progress-block"><div class="progress-label"><span>核心题能独立回答</span><strong>${done} / ${plan.core.length}</strong></div><div class="progress-bar"><span style="width:${done / plan.core.length * 100}%"></span></div><p>通用产品 ${readyCount(plan.core.filter(id => library.articles.find(a => a.id === id).track === 'pm'), progress)} / ${plan.counts.pm} · AI ${readyCount(plan.core.filter(id => library.articles.find(a => a.id === id).track === 'ai'), progress)} / ${plan.counts.ai} · 阶段自查 ${stages} / ${plan.modules.length}</p></section>`;
}

export function homeMarkup(library, progress, articles) {
  const plan = library.roadmap;
  const next = plan.modules.find(module => practiceState(progress.stages[module.id]) !== 'ready');
  const last = articles.get(progress.lastArticle);
  return `<div class="page-heading"><div><h1>两周，练到能独立回答</h1><p>${esc(plan.audience)} · 通用产品与 AI 专项并重</p></div><a class="button secondary" href="#/practice">开始真题训练</a></div>
    <section class="route-intro"><div><h2>${next ? `下一步：${esc(next.title)}` : '两周阶段自查已完成'}</h2><p>${next ? `${dayLabel(next)} · ${esc(next.goal)}` : '再练一遍薄弱题，把最后的疑问带入第二次模拟。'}</p><a class="button primary" href="${next ? `#/plan/${next.id}` : '#/practice'}">${next ? '查看这一阶段' : '复练核心题'}</a></div><div>${routeProgressMarkup(library, progress)}<p class="route-small">15 道通用产品题、10 道 AI 题、一个已有项目、两次模拟。无需读完整个资料库。</p></div></section>
    <nav class="day-strip" aria-label="14 天学习顺序">${Array.from({ length: 14 }, (_, i) => {
      const day = i + 1, module = plan.modules.find(m => m.days.includes(day));
      const complete = practiceState(progress.stages[module.id]) === 'ready';
      return `<a href="#/plan/${module.id}" class="${module.track} ${complete ? 'complete' : ''}" aria-label="第 ${day} 天：${esc(module.title)}${complete ? '，阶段已达标' : ''}"><small>第</small><strong>${day}</strong><small>天</small></a>`;
    }).join('')}</nav>
    <div class="route-section-title"><h2>按这个顺序准备</h2><span>${esc(plan.pace)}</span></div>
    <ol class="route-agenda">${plan.modules.map(module => {
      const state = practiceState(progress.stages[module.id]);
      return `<li class="agenda-row ${module.track}"><div class="agenda-day">${dayLabel(module)}<span>${state === 'ready' ? '阶段已达标' : state === 'prompted' ? '需提示' : module.id === next?.id ? '建议下一步' : ''}</span></div><div class="agenda-body"><a class="agenda-title" href="#/plan/${module.id}">${esc(module.title)}</a><p>${esc(module.goal)}</p><div class="agenda-sources"><span>原文</span>${module.readings.filter(r => r.level === 'primary').map(r => `<a href="${readLink(r.id, module.id)}">${esc(filename(articles.get(r.id)))}</a>`).join('')}</div></div><a class="agenda-open" href="#/plan/${module.id}" aria-label="查看${esc(module.title)}的任务、题目与注意点">查看任务</a></li>`;
    }).join('')}</ol>
    <div class="route-guidance"><section><h2>每天怎么学</h2><ol>${plan.daily.map(text => `<li>${esc(text)}</li>`).join('')}</ol>${last ? `<a class="resume-link" href="#/read/${last.id}">继续上次阅读：${esc(last.title)}</a>` : ''}</section><section><h2>控制阅读范围</h2><ul>${plan.principles.map(text => `<li>${esc(text)}</li>`).join('')}</ul><p>${esc(plan.defer)}</p></section></div>
    <p class="route-caution">${esc(plan.cautions)}</p>
    <div class="route-footer-links"><a href="#/library">完整资料库</a><a href="#/curriculum">扩展学习路线</a><a href="#/workspace">项目与复盘</a></div>`;
}

export function moduleMarkup(id, library, progress, articles) {
  const plan = library.roadmap, index = plan.modules.findIndex(module => module.id === id), module = plan.modules[index];
  if (!module) return '<h1>没有找到这个阶段</h1><p><a href="#/home">返回两周路线</a></p>';
  const weak = plan.core.filter(q => practiceState(progress.practice[q]) !== 'ready');
  const questions = module.id === 'mock-two' ? weak : module.questions;
  const stage = progress.stages[id] || {};
  return `<a class="back-link" href="#/home">返回两周路线</a><div class="page-heading module-heading"><div><p class="module-day ${module.track}">${dayLabel(module)}</p><h1>${esc(module.title)}</h1><p>${esc(module.goal)}</p></div></div>
    <div class="module-overview"><section><h2>这一块要学什么</h2><ul>${module.learn.map(text => `<li>${esc(text)}</li>`).join('')}</ul></section><section><h2>留意这些地方</h2><p>${esc(module.caution)}</p><h3>本阶段产出</h3><p>${esc(module.output)}</p></section></div>
    <section class="module-sources"><h2>先看这些原文</h2><p class="route-small">先答题，再按卡点定位到指定部分。点击文件进入完整正文；整章和单题均可阅读。</p><ul class="route-source-list">${sourceLinks(module, articles)}</ul>${module.readings.some(r => r.level === 'supplement') ? `<details class="supplementary"><summary>有卡点时再补充</summary><ul class="route-source-list">${sourceLinks(module, articles, 'supplement')}</ul></details>` : ''}</section>
    <section class="module-practice"><div class="route-section-title"><h2>${module.id === 'mock-two' ? '优先复练的核心题' : '本阶段练习'}</h2><a href="#/practice">全部 25 道核心题</a></div>${questions.length ? `<p class="route-small">先独立作答。看懂答案后，再合上原文重答；自评与阅读完成状态分别保存。</p><ul class="practice-list">${questionRows(questions, articles, progress, id)}</ul>` : `<p class="route-small">${module.id === 'mock-two' ? '所有核心题均已自评能独立回答，接下来完整模拟并检查追问。' : '本阶段把之前练过的题串起来模拟，记录具体卡点。'}</p>`}</section>
    <section class="stage-review"><h2>阶段自查与记录</h2><p>${esc(module.checkpoint)}</p>${stateSelect(id, practiceState(stage), 'stage', module.title)}<label class="route-note-label" for="stage-note">写下卡点、项目证据或模拟追问</label><textarea id="stage-note" data-stage-note="${id}" rows="5" maxlength="30000" placeholder="哪些能独立讲清？哪里还需要提示？下次回看哪份原文？">${esc(stage.note || '')}</textarea><p class="route-small">记录自动保存到当前浏览器，并随加密进度备份导出。</p></section>
    <nav class="module-pagination" aria-label="阶段切换">${index > 0 ? `<a href="#/plan/${plan.modules[index - 1].id}">上一步：${esc(plan.modules[index - 1].title)}</a>` : '<a href="#/home">查看完整路线</a>'}${index < plan.modules.length - 1 ? `<a href="#/plan/${plan.modules[index + 1].id}">下一步：${esc(plan.modules[index + 1].title)}</a>` : '<a href="#/workspace">查看项目与复盘</a>'}</nav>`;
}

export function practiceMarkup(library, progress, articles, filters) {
  const plan = library.roadmap;
  const modules = plan.modules.filter(module => module.id !== 'baseline' && module.questions.length);
  const href = (field, value) => {
    const params = new URLSearchParams();
    for (const [key, entry] of Object.entries({ track: filters.track || '', status: filters.status || '', [field]: value })) if (entry) params.set(key, entry);
    return `#/practice?${params}`;
  };
  let total = 0;
  const sections = modules.map(module => {
    const ids = module.questions.filter(id => (!filters.track || articles.get(id).track === filters.track) && (!filters.status || practiceState(progress.practice[id]) === filters.status));
    total += ids.length;
    return ids.length ? `<section class="practice-group"><div class="route-section-title"><h2>${esc(module.title)}</h2><a href="#/plan/${module.id}">回到阶段导读</a></div><ul class="practice-list">${questionRows(ids, articles, progress, module.id)}</ul></section>` : '';
  }).join('');
  return `<div class="page-heading"><div><h1>真题训练</h1><p>先把这 25 道练熟，其他题作为同主题变式按需查阅。</p></div><a class="button secondary" href="#/library?category=interview">浏览全部面试资料</a></div>${routeProgressMarkup(library, progress)}
    <div class="practice-filters"><div aria-label="按方向筛选">${[['', '全部方向'], ['pm', '通用产品'], ['ai', 'AI 专项']].map(([value, label]) => `<a class="filter-tab ${filters.track === value ? 'selected' : ''}" href="${href('track', value)}">${label}</a>`).join('')}</div><div aria-label="按答题自评筛选">${[['', '全部状态'], ...Object.entries(labels)].map(([value, label]) => `<a class="filter-tab ${filters.status === value ? 'selected' : ''}" href="${href('status', value)}">${label}</a>`).join('')}</div></div>
    <p class="route-small">当前显示 ${total} 道。自评标准：能独立组织约 3 分钟回答，并回应两轮追问。</p>${sections || '<p class="practice-empty">这个筛选下没有核心题。可以切换状态，或进入下一阶段。</p>'}
    <section class="practice-extension"><h2>需要更多变式时</h2><p>新增题库已接入全文搜索和岗位、主题筛选。参考答案保留原文，点击后可展开。</p><div class="route-footer-links"><a href="#/library?source=interview-prep">${library.interview.lessons} 道精讲与配套练习</a><a href="#/library?source=interview-bank">${library.interview.questions} 道合并题库</a><a href="#/library?source=interview-rubric">${library.interview.rubrics} 条评分参考</a></div><p class="route-small">${esc(plan.cautions)}</p></section>`;
}

export function workspaceMarkup(library, progress, articles) {
  const modules = ['project', 'mock-one', 'mock-two'].map(id => library.roadmap.modules.find(module => module.id === id));
  return `<div class="page-heading"><div><h1>项目与复盘</h1><p>把原文里的方法接到真实经历，保留自己的决策与追问记录。</p></div><a class="button secondary" href="#/home">查看两周路线</a></div><p class="route-caution">项目描述区分已验证结果、计划与待实现项；自己的贡献以实际做过的判断和工作为依据。这里的记录与阶段页同步。</p>${modules.map(module => `<section class="workspace-note"><div class="route-section-title"><h2>${esc(module.title)}</h2><a href="#/plan/${module.id}">${dayLabel(module)}任务</a></div><p>${esc(module.output)}</p>${module.id === 'project' ? `<ul class="route-source-list">${sourceLinks(module, articles)}</ul>` : ''}<label class="route-note-label" for="note-${module.id}">${module.id === 'project' ? '项目讲述、个人贡献与证据' : '模拟记录、卡住的追问与补习动作'}</label><textarea id="note-${module.id}" data-stage-note="${module.id}" rows="7" maxlength="30000" placeholder="在这里记录；也可以在对应的阶段页继续。">${esc(progress.stages[module.id]?.note || '')}</textarea>${stateSelect(module.id, practiceState(progress.stages[module.id]), 'stage', module.title)}</section>`).join('')}`;
}

export function readerPracticeMarkup(article, library, progress, stageId) {
  const modules = library.roadmap.modules.filter(module => module.questions.includes(article.id) || module.readings.some(item => item.id === article.id));
  const stage = modules.find(module => module.id === stageId) || modules.find(module => module.id !== 'baseline') || modules[0];
  if (!stage) return '';
  const isQuestion = library.roadmap.core.includes(article.id);
  return `<section class="reader-route-context" aria-label="两周路线导读"><div><span>${dayLabel(stage)} · 路线导读</span><a href="#/plan/${stage.id}">${esc(stage.title)}</a><p>${esc(isQuestion ? '先独立作答，再核对原文；读过与能回答分别记录。' : stage.readings.find(item => item.id === article.id)?.focus || stage.goal)}</p></div>${isQuestion ? stateSelect(article.id, practiceState(progress.practice[article.id]), 'practice', article.title) : ''}</section>`;
}
