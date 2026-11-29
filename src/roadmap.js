import { escapeHtml as esc } from './reader.js';
import { practiceState } from './progress.js';

const labels = { todo: '待补', prompted: '需提示', ready: '能独立回答' };
const dayLabel = module => `第 ${module.days[0]}${module.days.length > 1 ? `–${module.days.at(-1)}` : ''} 天`;
const filename = article => article.source?.startsWith('feishu-')?article.title:article.sourcePath.split('/').at(-1);
const readyCount = (ids, progress) => ids.filter(id => practiceState(progress.practice[id]) === 'ready').length;
const readLink = (id, stage) => `#/read/${id}${stage ? `?stage=${stage}` : ''}`;

export function stateSelect(id, state, kind, label) {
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
    return `<li class="practice-row"><div><span class="question-label ${article.track}">${article.kind === 'lesson' ? '通用选练' : 'P0 首轮'} ${article.kind==='feishu-question'?`${(article.chapter||'').split('、')[0]} · `:''}Q${article.questionNo}</span><a href="#/question/${id}">${esc(article.title.replace(/^Q\d+[｜|]/, ''))}</a></div>${stateSelect(id, state, 'practice', article.title)}</li>`;
  }).join('');
}

export function routeProgressMarkup(library, progress) {
  const plan = library.roadmap, done = readyCount(plan.core, progress);
  const stages = plan.modules.filter(module => practiceState(progress.stages[module.id]) === 'ready').length;
  return `<section class="route-progress-block"><div class="progress-label"><span>参考题能独立回答</span><strong>${done} / ${plan.core.length}</strong></div><div class="progress-bar"><span style="width:${done / plan.core.length * 100}%"></span></div><p>通用选练 ${readyCount(plan.core.filter(id => library.articles.find(a => a.id === id).track === 'pm'), progress)} / ${plan.counts.pm} · 290 题 P0 首轮 ${readyCount(plan.core.filter(id => library.articles.find(a => a.id === id).track === 'ai'), progress)} / ${plan.counts.ai} · 阶段自查 ${stages} / ${plan.modules.length}</p></section>`;
}

export function scheduleMarkup(library, progress, articles) {
  const plan = library.roadmap;
  const next = plan.modules.find(module => practiceState(progress.stages[module.id]) !== 'ready');
  const last = articles.get(progress.lastArticle);
  return `<div class="page-heading"><div><h1>两周时间安排</h1><p>这是可调整的时间参考；任何题目和知识都可以直接进入。</p></div><a class="button secondary" href="#/practice">直接选题</a></div>
    <section class="route-intro"><div><h2>${next ? `下一步：${esc(next.title)}` : '两周阶段自查已完成'}</h2><p>${next ? `${dayLabel(next)} · ${esc(next.goal)}` : '再练一遍薄弱题，把最后的疑问带入第二次模拟。'}</p><a class="button primary" href="${next ? `#/plan/${next.id}` : '#/practice'}">${next ? '查看这一阶段' : '复练首轮题'}</a></div><div>${routeProgressMarkup(library, progress)}<p class="route-small">先练 290 题中的 P0 ${plan.counts.ai} 题，已含通用产品基本功；另有 ${plan.counts.pm} 道传统产品变式可按缺口选。围绕一个已有项目，保留两次模拟，不叠加为全量必刷任务。</p><a href="#/practice?priority=p0">直接查看 P0 首轮题</a></div></section>
    <nav class="day-strip" aria-label="14 天时间参考">${Array.from({ length: 14 }, (_, i) => {
      const day = i + 1, module = plan.modules.find(m => m.days.includes(day));
      const complete = practiceState(progress.stages[module.id]) === 'ready';
      return `<a href="#/plan/${module.id}" class="${module.track} ${complete ? 'complete' : ''}" aria-label="第 ${day} 天：${esc(module.title)}${complete ? '，阶段已达标' : ''}"><small>第</small><strong>${day}</strong><small>天</small></a>`;
    }).join('')}</nav>
    <div class="route-section-title"><h2>参考节奏，按卡点调整</h2><span>${esc(plan.pace)}</span></div>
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
  if (!module) return '<h1>没有找到这个阶段</h1><p><a href="#/schedule">返回时间安排</a></p>';
  const weak = plan.core.filter(q => practiceState(progress.practice[q]) !== 'ready');
  const questions = module.id === 'mock-two' ? weak : module.questions;
  const stage = progress.stages[id] || {};
  return `<a class="back-link" href="#/schedule">返回时间安排</a><div class="page-heading module-heading"><div><p class="module-day ${module.track}">${dayLabel(module)}</p><h1>${esc(module.title)}</h1><p>${esc(module.goal)}</p></div></div>
    <div class="module-overview"><section><h2>这一块要学什么</h2><ul>${module.learn.map(text => `<li>${esc(text)}</li>`).join('')}</ul></section><section><h2>留意这些地方</h2><p>${esc(module.caution)}</p><h3>本阶段产出</h3><p>${esc(module.output)}</p></section></div>
    <section class="module-sources"><h2>按需回查原文</h2><p class="route-small">先答题，再按卡点定位到指定部分。点击文件进入完整正文；整章和单题均可阅读。</p><ul class="route-source-list">${sourceLinks(module, articles)}</ul>${module.readings.some(r => r.level === 'supplement') ? `<details class="supplementary"><summary>有卡点时再补充</summary><ul class="route-source-list">${sourceLinks(module, articles, 'supplement')}</ul></details>` : ''}</section>
    <section class="module-practice"><div class="route-section-title"><h2>${module.id === 'mock-two' ? '优先复练的参考题' : '本阶段练习'}</h2><a href="#/practice?priority=p0">P0 首轮 ${plan.counts.ai} 题</a></div>${questions.length ? `<p class="route-small">先练 P0，同主题的通用产品题按卡点选。先独立作答，查原文后合上重答；自评与阅读完成状态分别保存。</p><ul class="practice-list">${questionRows(questions, articles, progress, id)}</ul>` : `<p class="route-small">${module.id === 'mock-two' ? '所有参考题均已自评能独立回答，接下来完整模拟并检查追问。' : '本阶段把之前练过的题串起来模拟，记录具体卡点。'}</p>`}</section>
    <section class="stage-review"><h2>阶段自查与记录</h2><p>${esc(module.checkpoint)}</p>${stateSelect(id, practiceState(stage), 'stage', module.title)}<label class="route-note-label" for="stage-note">写下卡点、项目证据或模拟追问</label><textarea id="stage-note" data-stage-note="${id}" rows="5" maxlength="30000" placeholder="哪些能独立讲清？哪里还需要提示？下次回看哪份原文？">${esc(stage.note || '')}</textarea><p class="route-small">记录自动保存到当前浏览器，并随加密进度备份导出。</p></section>
    <nav class="module-pagination" aria-label="阶段切换">${index > 0 ? `<a href="#/plan/${plan.modules[index - 1].id}">上一步：${esc(plan.modules[index - 1].title)}</a>` : '<a href="#/schedule">查看时间安排</a>'}${index < plan.modules.length - 1 ? `<a href="#/plan/${plan.modules[index + 1].id}">下一步：${esc(plan.modules[index + 1].title)}</a>` : '<a href="#/workspace">查看项目与复盘</a>'}</nav>`;
}

export function workspaceMarkup(library, progress, articles) {
  const modules = ['project', 'mock-one', 'mock-two'].map(id => library.roadmap.modules.find(module => module.id === id));
  return `<div class="page-heading"><div><h1>项目与复盘</h1><p>把原文里的方法接到真实经历，保留自己的决策与追问记录。</p></div><a class="button secondary" href="#/schedule">查看时间安排</a></div><p class="route-caution">项目描述区分已验证结果、计划与待实现项；自己的贡献以实际做过的判断和工作为依据。这里的记录与阶段页同步。</p>${modules.map(module => `<section class="workspace-note"><div class="route-section-title"><h2>${esc(module.title)}</h2><a href="#/plan/${module.id}">${dayLabel(module)}任务</a></div><p>${esc(module.output)}</p>${module.id === 'project' ? `<ul class="route-source-list">${sourceLinks(module, articles)}</ul>` : ''}<label class="route-note-label" for="note-${module.id}">${module.id === 'project' ? '项目讲述、个人贡献与证据' : '模拟记录、卡住的追问与补习动作'}</label><textarea id="note-${module.id}" data-stage-note="${module.id}" rows="7" maxlength="30000" placeholder="在这里记录；也可以在对应的阶段页继续。">${esc(progress.stages[module.id]?.note || '')}</textarea>${stateSelect(module.id, practiceState(progress.stages[module.id]), 'stage', module.title)}</section>`).join('')}`;
}
