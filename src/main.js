import './style.css';
import './roadmap.css';
import './questions.css';
import './originals.css';
import './interview-manual.css';
import './preparation.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import { gunzipSync } from 'fflate';
import { deriveKey, encryptBytes, decryptBytes, fromBase64, toBase64 } from './crypto.js';
import { emptyProgress, validateProgress, mergeProgress, practiceState } from './progress.js';
import { renderMarkdown, renderDiagrams, escapeHtml as esc } from './reader.js';
import { scheduleMarkup, moduleMarkup, workspaceMarkup, routeProgressMarkup } from './roadmap.js';
import { homeMarkup, practiceMarkup, knowledgeMarkup, exerciseMarkup, knowledgeContextMarkup, materialsMarkup, typeLabels } from './questions.js';
import { priorityIds } from './priorities.js';
import { originalsMarkup, originalPageMarkup, originalHref, originalFileIndex } from './originals.js';
import { isInterviewManual, parseInterviewManual, manualBodyMarkup, manualTocMarkup } from './interview-manual.js';
import { preparationIndexMarkup, preparationQuestionMarkup, preparationHref, withoutReference } from './preparation.js';
import { createReferencePanel } from './reference-panel.js';

const icons = {
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4zM13 7a3 3 0 0 1 3-3h5v14h-5a3 3 0 0 0-3 3"/>',
  route: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v6a3 3 0 0 0 3 3h6a3 3 0 0 0 0-6h-3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  ai: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  case: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v3h4v-3"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  chart: '<path d="M4 3v18h17M9 17v-5m5 5V7m5 10v-8"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  external: '<path d="M14 3h7v7m0-7L10 14M10 4H4v16h16v-6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.book}</svg>`;
const categories = { pm: '通用产品', ai: 'AI 专项', practice: '项目与案例', interview: '面试与求职', tools: '工具与资源' };
const app = document.querySelector('#app');
let library, vault, vaultKey, progress = emptyProgress(), articleMap = new Map(), searchWorker;
let route = {}, results = [], visibleCount = 40, searchId = 0, currentArticle, imageObserver, diagramObserver;
let saveQueue = Promise.resolve(), noteTimer, stageNoteTimer, questionNoteTimer, scrollTimer, isPreview = false, progressWritable = true;
let referencePanel, previousBase = '';
const assetUrls = new Map();
const record = id => progress.records[id] || { status: 'new', saved: false, note: '', scroll: 0, updatedAt: 0 };
const storageKey = () => isPreview ? 'pm-learning-preview-v1' : `pm-learning-${vault.id}`;
const sourceName = id => library.sources.find(s => s.id === id)?.name || id;
function toast(message) {
  const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('visible');
  clearTimeout(el.timer); el.timer = setTimeout(() => el.classList.remove('visible'), 3600);
}
async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`资料暂时无法读取（${response.status}），请刷新重试。`);
  return new Uint8Array(await response.arrayBuffer());
}
function unlockScreen(error = '') {
  app.innerHTML = `<main class="unlock-layout" id="main-content">
    <section class="unlock-intro"><a class="brand brand-large" href="#">${icon('book')}<span>产品学习手册</span></a>
      <div class="unlock-copy"><h1>从一个问题出发，<br>找到需要的知识。</h1><p>直接尝试通用产品与 AI 应用题，<br>遇到卡点，再回到知识原文。</p></div>
      <div class="unlock-paths"><span>${icon('target')} 通用产品</span><span>${icon('ai')} AI 应用</span><span>${icon('case')} 项目与面试</span></div>
      <p class="unlock-footer">从理解用户开始，走到可验证的产品方案。</p></section>
    <section class="unlock-form-wrap"><form id="unlock-form" class="unlock-form">
      <div class="lock-symbol">${icon('lock')}</div><h2>打开你的学习空间</h2>
      <p class="muted">输入学习口令，在当前浏览器解锁资料。</p>
      <label for="password">学习口令</label><div class="password-field"><input id="password" type="password" autocomplete="current-password" required spellcheck="false" placeholder="输入你的学习口令"><button type="button" id="show-password" class="text-button">显示</button></div>
      <p id="unlock-error" class="form-error" role="alert">${esc(error)}</p>
      <button class="button primary full" type="submit" id="unlock-button">解锁并开始学习 ${icon('arrow')}</button>
      <p class="privacy-copy">正文、图片和搜索索引均已加密。<br>口令仅在浏览器内使用，不会上传。</p>
    </form></section></main>`;
  document.querySelector('#show-password').onclick = event => { const field = document.querySelector('#password'); field.type = field.type === 'password' ? 'text' : 'password'; event.currentTarget.textContent = field.type === 'password' ? '显示' : '隐藏'; };
  document.querySelector('#unlock-form').onsubmit = async event => {
    event.preventDefault(); const button = document.querySelector('#unlock-button'); button.disabled = true; button.textContent = '正在解锁资料…';
    document.querySelector('#unlock-error').textContent = '';
    const password = document.querySelector('#password').value;
    try {
      vaultKey = await deriveKey(password, vault.kdf.salt, vault.kdf.iterations);
      const plain = await decryptBytes(vaultKey, await fetchBytes(`./data/${vault.file}`), 'library:v1');
      library = JSON.parse(new TextDecoder().decode(gunzipSync(plain)));
      await enterLibrary();
    } catch (error) {
      vaultKey = null;
      document.querySelector('#unlock-error').textContent = error.name === 'OperationError' ? '口令不正确。请检查大小写，或复制完整口令后重试。' : `解锁未完成：${error.message}`;
      button.disabled = false; button.innerHTML = `解锁并开始学习 ${icon('arrow')}`;
    }
  };
}
async function loadProgress() {
  try {
    const stored = localStorage.getItem(storageKey());
    if (!stored) return;
    const value = isPreview ? JSON.parse(stored) : JSON.parse(new TextDecoder().decode(await decryptBytes(vaultKey, fromBase64(stored), `progress:${vault.id}`)));
    progress = validateProgress(value, new Set(articleMap.keys()), new Set(library.roadmap.modules.map(m => m.id)));
  } catch {
    try { localStorage.setItem(`${storageKey()}-recovery-${Date.now()}`, localStorage.getItem(storageKey())); }
    catch { progressWritable = false; }
    toast('已有进度暂时无法读取，原记录已保留；可在设置中导入备份。');
  }
}
function saveProgress() {
  const snapshot = JSON.stringify(progress);
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    try {
      if (!progressWritable) throw new Error('请先导出当前进度。');
      const value = isPreview ? snapshot : toBase64(await encryptBytes(vaultKey, new TextEncoder().encode(snapshot), `progress:${vault.id}`));
      localStorage.setItem(storageKey(), value);
      return true;
    } catch { toast('浏览器未能保存进度，请到设置导出备份。'); return false; }
  });
  return saveQueue;
}
function updateRecord(id, changes) {
  progress.records[id] = { ...record(id), ...changes, updatedAt: Date.now() };
  progress.updatedAt = Date.now(); saveProgress(); updateSidebarProgress();
}
function updateRouteRecord(field, id, changes) {
  progress[field][id] = { state: 'todo', note: '', ...progress[field][id], ...changes, updatedAt: Date.now() };
  progress.updatedAt = Date.now(); const saved = saveProgress(); updateSidebarProgress(); return saved;
}
function saveStageNotes() {
  clearTimeout(stageNoteTimer);
  for (const field of document.querySelectorAll('[data-stage-note]')) {
    if (field.value !== (progress.stages[field.dataset.stageNote]?.note || '')) updateRouteRecord('stages', field.dataset.stageNote, { note: field.value });
  }
}
function saveQuestionNote() {
  clearTimeout(questionNoteTimer);
  const field = document.querySelector('[data-question-note]');
  if (field && field.value !== (progress.practice[field.dataset.questionNote]?.note || '')) updateRouteRecord('practice', field.dataset.questionNote, { note: field.value });
  return saveQueue;
}
async function enterLibrary() {
  articleMap = new Map(library.articles.map(a => [a.id, a]));
  await loadProgress();
  searchWorker = new Worker(new URL('./search-worker.js', import.meta.url), { type: 'module' });
  searchWorker.postMessage({ type: 'init', data: library.articles.map(({ markdown, originalMarkdown, privateOriginalMarkdown, answerMarkdown, sourcePath, origin, ...a }) => a) });
  searchWorker.onmessage = ({ data }) => {
    if (data.type === 'results' && data.id === searchId && route.page === 'library') {
      results = data.results; renderSearchResults();
    }
  };
  app.innerHTML = `<div class="app-shell"><button class="sidebar-shade" aria-label="关闭导航"></button><aside class="sidebar" aria-label="主导航">
    <a class="brand" href="#/home">${icon('book')}<span>产品学习手册<small>你的产品成长笔记</small></span></a>
    <nav class="primary-nav">
      ${nav('home','target','开始练题')}${nav('prep','case','面试工作台')}${nav('practice','case','题目训练')}${nav('materials','book','AI 主教材')}${nav('originals','book','原始资料')}${nav('knowledge','grid','知识关联')}${nav('library','grid','完整资料库')}${nav('workspace','case','项目与复盘')}
      <div class="nav-label">我的空间</div>
      ${nav('schedule','route','两周时间安排')}${nav('saved','bookmark','我的收藏')}${nav('progress','chart','学习进度')}${nav('settings','settings','设置与备份')}
    </nav><div class="sidebar-bottom"><div id="sidebar-progress"></div><button class="lock-button" data-action="lock">${icon('lock')} ${isPreview ? '查看解锁入口' : '锁定学习空间'}</button></div>
  </aside><div class="workspace"><header class="topbar"><button class="icon-button mobile-menu" aria-label="打开导航" data-action="menu">${icon('menu')}</button>
    <form id="global-search" class="global-search" role="search"><label class="sr-only" for="global-query">搜索全部资料</label>${icon('search')}<input id="global-query" type="search" placeholder="搜索问题、概念或关键词" autocomplete="off"><kbd>⌘ K</kbd></form>
    <span class="privacy-status">${icon('lock')} ${isPreview ? '本地预览' : '私人学习空间'}</span></header><main id="main-content" tabindex="-1"></main><footer class="workspace-footer"><span>阅读、思考，再动手验证。</span><a href="#/settings">资料来源与备份</a></footer></div></div>`;
  document.querySelector('#global-search').onsubmit = event => {
    event.preventDefault();
    const params=new URLSearchParams({q:document.querySelector('#global-query').value.trim()});
    if(route.page==='materials') params.set('source','feishu-knowledge');
    else if(route.page==='library') { for(const key of ['source','type','category']) if(route[key]) params.set(key,route[key]); }
    if(route.page==='knowledge') params.set('type','knowledge');
    if (route.page === 'originals') { if (route.source) params.set('source', route.source); location.hash=`/originals?${params}`; }
    else location.hash=`/library?${params}`;
  };
  app.addEventListener('submit', event => {
    if (event.target.matches('[data-prep-search]')) {
      event.preventDefault(); const params = new URLSearchParams();
      for (const [key, value] of new FormData(event.target)) if (value) params.set(key, value);
      location.hash = `/prep${params.size ? `?${params}` : ''}`; return;
    }
    if (event.target.matches('[data-original-search]')) {
      event.preventDefault(); const params = new URLSearchParams();
      const q = document.querySelector('#original-query').value.trim(), source = document.querySelector('#original-source').value;
      if (q) params.set('q',q); if (source) params.set('source',source);
      location.hash = `/originals?${params}`; return;
    }
    if (!event.target.matches('[data-question-search]')) return;
    event.preventDefault(); const params = new URLSearchParams();
    for (const key of ['scope','track','status','concept','group','priority']) if (route[key]) params.set(key,route[key]);
    const q = document.querySelector('#question-query').value.trim(); if (q) params.set('q',q);
    location.hash = `/practice?${params}`;
  });
  app.addEventListener('click', onClick);
  app.addEventListener('change', event => {
    const select = event.target;
    if (select.matches('[data-question-group]')) {
      const params=new URLSearchParams();for(const key of ['scope','track','q','status','concept','priority'])if(route[key])params.set(key,route[key]);if(select.value)params.set('group',select.value);location.hash=`/practice?${params}`;
    } else if (select.matches('[data-practice]')) {
      saveQuestionNote();
      updateRouteRecord('practice', select.dataset.practice, { state: select.value });
      if (route.page === 'practice') setMain(practiceMarkup(library, progress, articleMap, route, visibleCount));
      toast('答题自评已保存；阅读状态保持独立。');
    } else if (select.matches('[data-stage]')) {
      saveStageNotes(); updateRouteRecord('stages', select.dataset.stage, { state: select.value });
      toast('阶段自查已保存。');
    }
  });
  app.addEventListener('input', event => {
    if (event.target.matches('[data-stage-note]')) { clearTimeout(stageNoteTimer); stageNoteTimer = setTimeout(saveStageNotes, 450); }
    if (event.target.matches('[data-question-note]')) {
      document.querySelector('#draft-status').textContent = '正在保存草稿…'; clearTimeout(questionNoteTimer);
      questionNoteTimer = setTimeout(async () => { const saved = await saveQuestionNote(); const status = document.querySelector('#draft-status'); if (status) status.textContent = saved ? '草稿已保存' : '保存失败，请导出备份'; },450);
    }
  });
  document.querySelector('.sidebar-shade').onclick = () => document.body.classList.remove('menu-open');
  window.addEventListener('hashchange', navigate);
  document.addEventListener('keydown', event => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector('#global-query')?.focus(); } if (event.key === 'Escape') document.body.classList.remove('menu-open'); });
  window.addEventListener('scroll', trackScroll, { passive: true });
  referencePanel = createReferencePanel({ host: document.querySelector('.app-shell'), articles: articleMap, library, getRoute: () => route, assetUrl, toast });
  window.addEventListener('pagehide', saveCurrentNote);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveCurrentNote(); });
  updateSidebarProgress(); navigate();
}
function nav(url, glyph, title) { return `<a class="nav-link" href="#/${url}" data-nav="${url}">${icon(glyph)}<span>${title}</span></a>`; }
function updateSidebarProgress() {
  const target = document.querySelector('#sidebar-progress'); if (!target) return;
  const ids = priorityIds(library,'p0'), done = ids.filter(id => practiceState(progress.practice[id]) === 'ready').length;
  target.innerHTML = `<div class="progress-label"><span>P0 首轮能独立回答</span><span>${done} / ${ids.length}</span></div><div class="progress-bar"><span style="width:${ids.length?done/ids.length*100:0}%"></span></div>`;
}
function parseRoute() {
  const [url, query] = (location.hash.slice(1) || '/home').split('?');
  const parts = url.split('/').filter(Boolean), params = new URLSearchParams(query || '');
  return { page: parts[0] || 'home', id: parts[1], ...Object.fromEntries(['category','source','q','status','topic','role','track','stage','type','section','from','scope','concept','group','priority','at','mode','file','ref','refSection'].map(key=>[key,params.get(key)||''])) };
}
function navigate() {
  if (!library) return;
  const nextBase = withoutReference(location.hash || '#/home');
  if (previousBase === nextBase) { route = parseRoute(); referencePanel?.sync(); return; }
  previousBase = nextBase;
  clearTimeout(noteTimer); saveCurrentNote(); currentArticle = null; imageObserver?.disconnect(); diagramObserver?.disconnect();
  route = parseRoute(); visibleCount = 40; document.body.classList.remove('menu-open');
  for (const link of document.querySelectorAll('[data-nav]')) link.classList.toggle('active', link.dataset.nav === (['plan','curriculum'].includes(route.page) ? 'schedule' : route.page === 'question' ? 'practice' : route.page === 'original' ? 'originals' : route.page));
  document.querySelector('#global-query').value = route.q || '';
  const main = document.querySelector('#main-content'); main.className = route.page === 'read' ? `reading-main ${route.from ? 'with-question' : ''}` : route.page === 'question' ? 'question-main' : '';
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (route.page === 'home') setMain(homeMarkup(library, progress, articleMap));
  else if (route.page === 'prep') {
    main.className = 'preparation-main';
    if (route.id) {
      const item = library.preparation?.items.find(c => c.id === route.id);
      if (item) { progress.lastPreparation = item.articleId; progress.updatedAt = Date.now(); saveProgress(); }
      setMain(preparationQuestionMarkup(library.preparation, route.id, progress));
    } else setMain(preparationIndexMarkup(library.preparation, progress, route));
  }
  else if (route.page === 'schedule') setMain(scheduleMarkup(library, progress, articleMap));
  else if (route.page === 'materials') setMain(materialsMarkup(library, articleMap));
  else if (route.page === 'originals') setMain(originalsMarkup(library, route, visibleCount));
  else if (route.page === 'original') renderOriginal(route.id).catch(error => toast(`原始文件读取失败：${error.message}`));
  else if (route.page === 'knowledge') setMain(knowledgeMarkup(library, articleMap, route));
  else if (route.page === 'question') renderQuestion(route.id);
  else if (route.page === 'plan') setMain(moduleMarkup(route.id, library, progress, articleMap));
  else if (route.page === 'practice') setMain(practiceMarkup(library, progress, articleMap, route, visibleCount));
  else if (route.page === 'workspace') setMain(workspaceMarkup(library, progress, articleMap));
  else if (route.page === 'curriculum') renderCurriculum();
  else if (route.page === 'library') renderLibrary();
  else if (route.page === 'read') renderArticle(route.id);
  else if (route.page === 'saved') renderSaved();
  else if (route.page === 'progress') renderProgress();
  else if (route.page === 'settings') renderSettings();
  else main.innerHTML = empty('页面没有找到', '可以从学习路线重新开始。', '#/home', '回到学习路线');
  document.title = route.page === 'original' ? `${library.originals?.find(d=>d.id===route.id)?.title || '原始资料'} · 产品学习手册` : ['read','question'].includes(route.page) ? `${articleMap.get(route.id)?.title || '阅读'} · 产品学习手册` : '产品学习手册';
  referencePanel?.sync();
}
const setMain = html => { document.querySelector('#main-content').innerHTML = html; };
const empty = (title, body, href, label) => `<div class="empty-state">${icon('book')}<h2>${esc(title)}</h2><p>${esc(body)}</p>${href ? `<a class="button secondary" href="${href}">${esc(label)}</a>` : ''}</div>`;
function renderCurriculum() {
  const last = articleMap.get(progress.lastArticle);
  setMain(`<div class="page-heading"><div><h1>扩展学习路线</h1><p>两周路线以外，按具体问题补充阅读；这里的篇数不计入两周核心任务。</p></div><a href="#/schedule" class="button secondary">回到两周时间安排 ${icon('arrow')}</a></div>
    ${last ? `<a href="#/read/${last.id}" class="continue-reading"><span class="continue-symbol">${icon('book')}</span><span><small>继续上次阅读</small><strong>${esc(last.title)}</strong></span><span class="continue-meta">${Math.round(record(last.id).scroll*100)}% ${icon('arrow')}</span></a>` : `<div class="start-note">${icon('route')}<p><strong>先选一个熟悉的产品或场景。</strong> 一边阅读，一边积累需求分析、原型、评测和复盘。</p></div>`}
    <div class="track-grid">${library.curriculum.map(track => {
      const ids = track.stages.flatMap(s=>s.readings), count = ids.filter(id=>record(id).status === 'done').length;
      return `<section class="learning-track ${track.color}"><div class="track-heading"><div class="track-symbol">${icon(track.id === 'pm' ? 'target' : 'ai')}</div><div><h2>${track.title}</h2><p>${track.subtitle}</p></div></div><div class="track-progress"><span>${count} / ${ids.length} 篇已完成</span><div class="progress-bar"><span style="width:${count/ids.length*100}%"></span></div></div>
      <ol class="stage-list">${track.stages.map((stage,index) => {
        const done = stage.readings.filter(id=>record(id).status==='done').length, complete = done === stage.readings.length;
        const next = stage.readings.find(id=>record(id).status!=='done') || stage.readings[0];
        return `<li class="stage ${complete ? 'complete' : ''}"><div class="stage-number">${complete ? icon('check') : index+1}</div><details ${index===0 ? 'open' : ''}><summary><span><strong>${esc(stage.title)}</strong><small>${done} / ${stage.readings.length} 篇</small></span>${icon('chevron')}</summary><p class="stage-question">${esc(stage.question)}</p><ul class="stage-readings">${stage.readings.map(id=>`<li><a href="#/read/${id}">${record(id).status==='done' ? icon('check') : icon('book')}<span>${esc(articleMap.get(id).title)}</span></a></li>`).join('')}</ul><div class="stage-output"><span>动手产出</span><p>${esc(stage.output)}</p></div><a class="stage-start" href="#/read/${next}">${done ? '继续这个阶段' : '开始这个阶段'} ${icon('arrow')}</a></details></li>`;
      }).join('')}</ol></section>`;
    }).join('')}</div>
    ${library.interview ? `<section class="interview-home"><div><h2>准备一次面试</h2><p>${library.interview.lessons} 道精讲、${library.interview.questions} 道题库和 ${library.interview.rubrics} 条评分标准，接着练习表达与追问。</p></div><a class="button secondary" href="#/library?category=interview">进入面试准备</a></section>` : ''}
    <section class="source-strip"><div><h2>资料就在手边</h2><p>不同来源统一检索，原始出处随时可查。</p></div><div class="source-links">${library.sources.map(s=>`<a href="#/library?source=${s.id}"><span>${esc(s.name)}</span><strong>${s.count}</strong></a>`).join('')}</div></section>`);
}
function interviewOverview() {
  if (!library.interview || route.type === 'knowledge' || route.category !== 'interview' || route.source || route.q || route.topic || route.role) return '';
  const info = library.interview;
  const collections = [
    ['interview-prep', '精讲与练习', `${info.lessons} 道精讲，配合知识卡与笔试练习`],
    ['interview-bank', '按岗位刷题', `${info.questions} 道题，覆盖 AI、B 端、C 端与运营`],
    ['interview-rubric', '对照评分标准', `${info.rubrics} 条标准，检查考点、回答和追问`],
  ];
  return `<section class="interview-guide" aria-label="面试准备入口"><h2>从答题框架开始，再按岗位练习</h2><div class="interview-start">${info.start.map(item => `<a href="#/read/${item.id}">${esc(item.title)}</a>`).join('')}</div><div class="interview-collections">${collections.map(([source, title, description]) => `<a href="#/library?category=interview&source=${source}"><strong>${title}</strong><span>${description}</span></a>`).join('')}</div></section>`;
}
function renderLibrary() {
  const title = route.q ? `搜索「${esc(route.q)}」` : route.source ? esc(sourceName(route.source)) : route.category ? categories[route.category] : typeLabels[route.type] || '全部学习资料';
  const candidates = library.articles.filter(a => (!route.category || a.category === route.category) && (!route.source || a.source === route.source) && (!route.type || a.contentType === route.type));
  const roles = ['AI 产品', 'B 端/SaaS', 'C 端产品', '运营'].filter(role => candidates.some(a => a.interviewRole === role));
  const topics = [...new Set(candidates.filter(a => !route.role || a.interviewRole === route.role).map(a => a.topic).filter(Boolean))].sort((a,b) => a.localeCompare(b,'zh-CN'));
  setMain(`<div class="page-heading"><div><h1>${title}</h1><p>${route.q ? '搜索覆盖标题与正文，支持多个关键词组合。' : '按当前问题查阅，可区分知识原文、题目、面试参考和项目材料。'}</p></div><span class="count-badge">${library.articles.length} 篇资料</span></div>
    ${interviewOverview()}
    <div class="library-filters"><div class="filter-tabs" role="group" aria-label="资料分类"><button class="filter-tab ${!route.category?'selected':''}" data-category="">全部</button>${Object.entries(categories).map(([id,name])=>`<button class="filter-tab ${route.category===id?'selected':''}" data-category="${id}">${name}</button>`).join('')}</div><div class="select-filters"><label>来源<select id="source-filter"><option value="">全部来源</option>${library.sources.map(s=>`<option value="${s.id}" ${route.source===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><label>状态<select id="status-filter"><option value="">全部状态</option><option value="new" ${route.status==='new'?'selected':''}>未开始</option><option value="reading" ${route.status==='reading'?'selected':''}>学习中</option><option value="done" ${route.status==='done'?'selected':''}>已完成</option></select></label></div></div>
    <div class="results-heading" id="results-heading" role="status">正在查找资料…</div><div id="search-results" class="article-list"><div class="loading-row">正在检索正文…</div></div><div id="load-more"></div>`);
  document.querySelector('#source-filter').onchange = e=>changeFilter('source',e.target.value);
  document.querySelector('#status-filter').onchange = e=>changeFilter('status',e.target.value);
  const options = (items, selected) => items.map(item => `<option value="${esc(item)}" ${selected===item?'selected':''}>${esc(item)}</option>`).join('');
  document.querySelector('.select-filters').insertAdjacentHTML('beforeend', `${roles.length ? `<label>岗位方向<select id="role-filter"><option value="">全部岗位</option>${options(roles,route.role)}</select></label>` : ''}<label>主题<select id="topic-filter"><option value="">全部主题</option>${options(topics,route.topic)}</select></label>`);
  document.querySelector('#role-filter')?.addEventListener('change',e=>changeFilter('role',e.target.value));
  document.querySelector('#topic-filter').onchange = e=>changeFilter('topic',e.target.value);
  document.querySelector('.select-filters').insertAdjacentHTML('afterbegin', `<label>内容类型<select id="type-filter"><option value="">全部类型</option>${Object.entries(typeLabels).map(([id,label]) => `<option value="${id}" ${route.type===id?'selected':''}>${label}</option>`).join('')}</select></label>`);
  document.querySelector('#type-filter').onchange = e=>changeFilter('type',e.target.value);
  searchWorker.postMessage({ type: 'search', id: ++searchId, query: route.q, filters: { category: route.category, source: route.source, topic: route.topic, role: route.role, type: route.type } });
}
function changeFilter(key,value) {
  const params = new URLSearchParams();
  const next = { ...route, [key]: value };
  if (['category','source','type'].includes(key)) { next.topic = ''; next.role = ''; }
  if (key === 'role') next.topic = '';
  for (const name of ['q','category','source','status','topic','role','type']) if (next[name]) params.set(name,next[name]);
  location.hash = `/library?${params}`;
}
function highlight(text,query) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  if (!terms.length) return esc(text);
  const regex = new RegExp(`(${terms.join('|')})`,'gi');
  return String(text).split(regex).map((part,i)=>i%2?`<mark>${esc(part)}</mark>`:esc(part)).join('');
}
function articleRow(a, snippet = a.summary, query = '') {
  const r = record(a.id);
  return `<article class="article-row"><div class="article-kind ${a.track}">${icon(a.category==='interview'?'case':a.track==='pm'?'target':'ai')}</div><a class="article-row-content" href="${a.preparationId ? preparationHref(a.preparationId) : `#/${a.contentType==='question'?'question':'read'}/${a.id}`}"><div class="article-row-top"><span class="content-type">${typeLabels[a.contentType] || '资料'}</span><span class="topic">${esc(a.topic)}</span>${a.isIndex?'<span class="index-label">目录</span>':''}<span class="read-status ${r.status}">${r.status==='done'?'已完成':r.status==='reading'?'学习中':''}</span></div><h2>${highlight(a.title,query)}</h2><p>${highlight(snippet,query)}</p><div class="article-meta"><span>${esc(sourceName(a.source))}</span><span>约 ${a.minutes} 分钟</span></div></a><button class="icon-button save-article ${r.saved?'is-saved':''}" data-action="save" data-id="${a.id}" aria-label="${r.saved?'取消收藏':'收藏'}：${esc(a.title)}" aria-pressed="${r.saved}">${icon('bookmark')}</button></article>`;
}
function renderSearchResults() {
  const filtered = results.filter(r=>!route.status || record(r.id).status===route.status);
  document.querySelector('#results-heading').textContent = `找到 ${filtered.length} 篇资料${route.source ? ` · ${sourceName(route.source)}` : ''}`;
  document.querySelector('#search-results').innerHTML = filtered.length ? filtered.slice(0,visibleCount).map(r=>articleRow(articleMap.get(r.id),r.snippet,route.q)).join('') : empty('没有找到对应资料','试试更短的关键词，或调整来源、岗位、主题与学习状态筛选。');
  document.querySelector('#load-more').innerHTML = filtered.length>visibleCount ? `<button class="button secondary load-more" data-action="more">再显示 ${Math.min(40,filtered.length-visibleCount)} 篇</button>` : '';
}
async function assetBytes(id) {
  if (!library.assets[id]) throw new Error('未找到这张配图。');
  if (import.meta.env.DEV && isPreview) return fetchBytes(`/__local_asset/${id}`);
  return decryptBytes(vaultKey,await fetchBytes(`./data/assets/${id}.bin`),`asset:${id}`);
}
async function assetUrl(id) {
  if (import.meta.env.DEV && isPreview) return `/__local_asset/${id}`;
  if (assetUrls.has(id)) return assetUrls.get(id);
  const bytes = await assetBytes(id);
  const url = URL.createObjectURL(new Blob([bytes],{type:library.assets[id].mime})); assetUrls.set(id,url); return url;
}
async function originalFile(doc, index = 0) {
  const file = doc.files[originalFileIndex(doc,index)];
  if (file) return { bytes: await assetBytes(file.asset), name: file.name };
  return { bytes: new TextEncoder().encode(articleMap.get(doc.articleIds[0]).originalMarkdown), name: doc.sourcePath.split('/').at(-1) };
}
async function renderOriginal(id) {
  const doc = library.originals?.find(d => d.id === id), current = route;
  if (!doc) return setMain(empty('未找到原始资料','可从原始资料目录重新选择。','#/originals','打开原始资料'));
  let raw = '';
  if (current.mode === 'raw') {
    setMain('<p role="status">正在读取完整原始文件…</p>');
    raw = new TextDecoder('utf-8',{ignoreBOM:true}).decode((await originalFile(doc, current.file)).bytes);
    if (route !== current) return;
  }
  const rendered = originalPageMarkup(doc, articleMap, current, raw);
  setMain(rendered.html);
  if(rendered.manual) initializeManualNavigation();
  if (current.mode !== 'raw') {
    enhanceArticleContent(rendered.toc, rendered.diagrams, true);
    const at = articleMap.get(current.at);
    const targetId = current.section ? rendered.toc.find(t=>t.title===current.section || t.id===current.section)?.id : at?.chapterId ? rendered.toc.find(t => t.title === at.title)?.id : at && `original-part-${at.id}`;
    if (targetId) requestAnimationFrame(() => {
      if (route !== current) return;
      const target = document.getElementById(targetId);
      target?.setAttribute('tabindex','-1'); target?.scrollIntoView({block:'start',behavior:'instant'}); target?.focus({preventScroll:true});
    });
  }
}
function renderArticle(id) {
  const a = articleMap.get(id);
  if (!a) return setMain(empty('这篇资料暂时不在资料库中','资料更新后旧链接可能失效，请重新搜索标题。','#/library','查找资料'));
  currentArticle = a;
  const previous = record(id), savedScroll = previous.scroll;
  progress.lastArticle = id; updateRecord(id,{status:previous.status==='done'?'done':'reading'});
  const leadingHeading = a.markdown.match(/^#{1,2}\s+(.+)\r?\n/);
  const body = a.kind && leadingHeading?.[1].trim() === a.title.trim() ? a.markdown.slice(leadingHeading[0].length) : a.markdown;
  const manual=isInterviewManual(a) && route.mode!=='pages' ? parseInterviewManual(body) : null;
  const {html,toc,diagrams} = manual ? {html:manualBodyMarkup(manual,{originalId:a.originalId}),toc:manual.blocks.map(({title,id,level})=>({title,id,level})),diagrams:[]} : renderMarkdown(body);
  const source = library.sources.find(s=>s.id===a.source);
  const originalArticle = a.chapterId ? articleMap.get(a.chapterId) : a;
  const context = new URLSearchParams();
  if (route.from) context.set('from',route.from);
  if (route.stage) context.set('stage',route.stage);
  const stageQuery = context.size ? `?${context}` : '';
  setMain(`<div class="reader-top"><a href="#/library${a.category?`?category=${a.category}`:''}" class="back-link">${icon('back')} ${categories[a.category] || '资料库'}</a><div class="reader-buttons"><button class="button secondary ${previous.saved?'is-saved':''}" data-action="save" data-id="${id}">${icon('bookmark')} ${previous.saved?'已收藏':'收藏'}</button><button class="button ${previous.status==='done'?'secondary':'primary'}" id="complete-button" data-action="complete" data-id="${id}">${icon('check')} ${previous.status==='done'?'已完成 · 重新学习':'标记为已完成'}</button></div></div>
    ${knowledgeContextMarkup(a, library, articleMap, route.from)}
    <div class="reader-layout ${manual?'manual-reader-layout':''}">${manual?manualTocMarkup(manual):''}<article class="reader-article"><header class="article-header"><div class="article-topic"><span class="topic-label ${a.track}">${categories[a.category]}</span><span>${esc(a.topic)}</span></div><h1 tabindex="-1">${esc(a.title)}</h1><div class="article-meta"><span>${esc(source.name)}</span><span>${icon('clock')} 约 ${a.minutes} 分钟</span><span>快照 ${source.date}</span></div>${manual?`<p class="manual-reading-note">按原有轮次、主题和题目连续阅读。跨页内容已衔接，正文完整保留。</p>`:''}</header>
      ${a.originalId || a.originalMarkdown || a.chapterId ? `<div class="original-access">${a.originalId ? `<a href="${originalHref(a, route.from)}">查看所属原文 · 整份资料</a>` : a.chapterId ? `<a href="#/read/${a.chapterId}${stageQuery}">阅读整章原文</a>` : '<span>完整原文</span>'}${originalArticle?.originalMarkdown ? `<button class="text-button" data-action="original" data-id="${originalArticle.id}">${icon('download')} 下载原始 Markdown</button>` : ''}</div>` : ''}
      ${a.questionIds?.length ? `<details class="chapter-questions"><summary>按题练习（整章原文在下方）</summary><ul>${a.questionIds.map(q => `<li><a href="#/question/${q}">${esc(articleMap.get(q).title)}</a></li>`).join('')}</ul></details>` : ''}
      ${manual?`<nav class="manual-view-links" aria-label="原文查看方式"><span aria-current="page">分层阅读</span><a href="#/original/${a.originalId}?mode=pages&at=${a.id}">按原页阅读</a><a href="#/original/${a.originalId}?mode=raw&at=${a.id}">文件原貌</a></nav>`:''}
      <div class="article-content ${manual?'manual-content':''}">${html}</div>
      <section class="reading-notes"><h2>把这次阅读留下来</h2><p>写下一个判断、一个疑问，或你准备尝试的动作。</p><label class="sr-only" for="article-note">本篇学习笔记</label><textarea id="article-note" rows="5" maxlength="30000" placeholder="例如：我会如何把这个方法用到自己的项目里？">${esc(previous.note)}</textarea><div class="notes-footer"><span id="note-status">笔记随学习进度保存在当前浏览器</span><button class="button primary" data-action="complete" data-id="${id}">${icon('check')} ${previous.status==='done'?'重新学习':'完成这篇阅读'}</button></div></section>
      <section class="source-note"><h2>资料来源</h2><p>${esc(source.author)} · ${esc(source.license)}</p><p>此处按归档快照呈现。产品能力、价格与招聘信息请结合原始来源核对。</p>${a.origin?`<a href="${esc(a.origin)}" target="_blank" rel="noopener noreferrer">打开原始出处 ${icon('external')}</a>`:''}</section></article>
      ${manual?'':`<aside class="reader-toc" aria-label="文章目录"><h2>本篇目录</h2><div class="toc-links">${toc.filter(t=>t.level<=3).slice(0,80).map(t=>`<a href="#${t.id}" data-scroll="${t.id}" class="toc-level-${t.level}">${esc(t.title)}</a>`).join('') || '<p class="muted">全文按段落顺序呈现。</p>'}</div><div class="reading-position"><span>阅读位置</span><strong id="reading-percent">${Math.round(savedScroll*100)}%</strong><div class="progress-bar"><span id="reading-position-bar" style="width:${savedScroll*100}%"></span></div></div></aside>`}</div>`);
  if(manual) initializeManualNavigation();
  document.querySelector('#article-note').addEventListener('input',()=>{ document.querySelector('#note-status').textContent='正在保存…'; clearTimeout(noteTimer); noteTimer=setTimeout(()=>{saveCurrentNote();document.querySelector('#note-status').textContent='笔记已保存到当前浏览器';},450); });
  enhanceArticleContent(toc,diagrams);
  if (route.section) {
    const pageNumber=Number(route.section.match(/^第 (\d+) 页$/)?.[1]);
    const section = toc.find(item => item.title === route.section || item.id===route.section) || (manual && pageNumber ? manual.blocks.find(block=>block.page>=pageNumber) : null);
    if (section) requestAnimationFrame(() => {
      const target = document.getElementById(section.id);
      if(!manual) target?.classList.add('reading-target'); target?.setAttribute('tabindex','-1');
      target?.scrollIntoView({block:'start',behavior:'instant'}); target?.focus({preventScroll:true});
    });
    else toast('未找到对应章节，已打开完整原文，可通过目录查找。');
  } else if(savedScroll>0 && savedScroll<0.98) requestAnimationFrame(()=>window.scrollTo({top:savedScroll*Math.max(0,document.documentElement.scrollHeight-innerHeight),behavior:'instant'}));
}
function initializeManualNavigation() {
  const navigation=document.querySelector('.manual-toc');
  if(navigation) navigation.open=!window.matchMedia('(max-width: 980px)').matches;
}
function renderQuestion(id) {
  const article = articleMap.get(id);
  if (!article || !library.knowledge.questions.includes(id)) return setMain(empty('没有找到这道题','请从题目训练中重新选择。','#/practice','查看题目'));
  progress.lastQuestion = id; progress.updatedAt = Date.now(); saveProgress();
  const rendered = exerciseMarkup(article,library,progress,articleMap);
  setMain(rendered.html); enhanceArticleContent(rendered.toc,rendered.diagrams);
}
function enhanceArticleContent(toc,diagrams,lazyDiagrams = false) {
  imageObserver = new IntersectionObserver(entries=>{ for(const entry of entries) if(entry.isIntersecting) { const img=entry.target; imageObserver.unobserve(img); assetUrl(img.dataset.asset).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{img.alt='配图加载失败，请刷新后重试';}); } },{rootMargin:'500px'});
  document.querySelectorAll('img[data-asset]').forEach(img=>imageObserver.observe(img));
  if (lazyDiagrams) {
    diagramObserver = new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) {
      diagramObserver.unobserve(entry.target);
      renderDiagrams(entry.target, diagrams).catch(()=>toast('流程图加载失败，原文代码仍可阅读。'));
    } }, {rootMargin:'500px'});
    document.querySelectorAll('.article-content .diagram').forEach(figure => { const wrap = document.createElement('div'); figure.before(wrap); wrap.append(figure); diagramObserver.observe(wrap); });
  } else renderDiagrams(document.querySelector('.article-content'), diagrams).catch(()=>toast('流程图加载失败，原文代码仍可阅读。'));
  document.querySelector('.article-content').addEventListener('click',event=>{
    const image = event.target.closest('img[data-asset]');
    if (image?.src) { window.open(image.src, '_blank', 'noopener'); return; }
    const anchor=event.target.closest('a'); if(!anchor)return;
    if(anchor.dataset.downloadAsset) { event.preventDefault();assetUrl(anchor.dataset.downloadAsset).then(url=>window.open(url,'_blank','noopener')).catch(e=>toast(e.message)); }
    else if(anchor.hash && !anchor.hash.startsWith('#/')) { event.preventDefault(); const label=anchor.textContent.trim();const target=toc.find(t=>t.title===label||t.id===anchor.hash.slice(1));if(target)document.getElementById(target.id)?.scrollIntoView({behavior:'smooth',block:'start'});else toast('请通过本篇目录定位对应章节。'); }
  });
}
function saveCurrentNote() { saveStageNotes(); saveQuestionNote(); if(currentArticle) { const field=document.querySelector('#article-note'); if(field && field.value!==record(currentArticle.id).note) updateRecord(currentArticle.id,{note:field.value}); } }
function trackScroll() {
  if(!currentArticle)return;
  const ratio=Math.max(0,Math.min(1,window.scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)));
  const percent=document.querySelector('#reading-percent');if(percent)percent.textContent=`${Math.round(ratio*100)}%`;
  const bar=document.querySelector('#reading-position-bar');if(bar)bar.style.width=`${ratio*100}%`;
  clearTimeout(scrollTimer);const id=currentArticle.id;scrollTimer=setTimeout(()=>updateRecord(id,{scroll:ratio}),350);
}
function renderSaved() {
  const list=library.articles.filter(a=>record(a.id).saved).sort((a,b)=>record(b.id).updatedAt-record(a.id).updatedAt);
  setMain(`<div class="page-heading"><div><h1>我的收藏</h1><p>把值得再读的内容，留在一个容易找到的地方。</p></div><span class="count-badge">${list.length} 篇</span></div><div class="article-list">${list.length?list.map(a=>articleRow(a)).join(''):empty('收藏你的第一篇资料','阅读时点击收藏，就能在这里找到它。','#/library','去浏览资料')}</div>`);
}
function renderProgress() {
  const all=Object.entries(progress.records).filter(([id])=>articleMap.has(id));
  const done=all.filter(([,r])=>r.status==='done'),reading=all.filter(([,r])=>r.status==='reading'),notes=all.filter(([,r])=>r.note.trim());
  const history=all.filter(([,r])=>r.status!=='new').sort((a,b)=>b[1].updatedAt-a[1].updatedAt);
  setMain(`<div class="page-heading"><div><h1>学习进度</h1><p>完成状态由你确认。读过的资料、写下的想法，都保留在这里。</p></div><a href="#/settings" class="button secondary">${icon('download')} 备份进度</a></div>
    ${routeProgressMarkup(library, progress)}<div class="route-footer-links"><a href="#/practice">按掌握程度复练核心题</a><a href="#/workspace">查看阶段笔记与模拟记录</a></div>
    <div class="progress-summary"><div><strong>${done.length}</strong><span>篇阅读已完成</span></div><div><strong>${reading.length}</strong><span>篇学习中</span></div><div><strong>${notes.length}</strong><span>篇留下笔记</span></div></div>
    <div class="progress-tracks">${library.curriculum.map(t=>{const ids=t.stages.flatMap(s=>s.readings),count=ids.filter(id=>record(id).status==='done').length;return `<section><h2>${t.title}</h2><div class="progress-label"><span>扩展路线阅读</span><span>${count} / ${ids.length}</span></div><div class="progress-bar ${t.color}"><span style="width:${count/ids.length*100}%"></span></div></section>`;}).join('')}</div>
    <h2 class="section-heading">最近学习</h2><div class="article-list">${history.length?history.slice(0,80).map(([id])=>articleRow(articleMap.get(id))).join(''):empty('从一篇阅读开始','先尝试一道题，按卡点查阅对应知识原文。','#/home','开始练题')}</div>`);
}
function renderSettings() {
  setMain(`<div class="page-heading"><div><h1>设置与备份</h1><p>让资料有出处，也让自己的学习记录有备份。</p></div></div>
    <section class="settings-section"><div><h2>保存你的学习进度</h2><p>阅读状态、答题草稿与自评、阶段复盘、收藏、阅读位置和笔记保存在当前浏览器。换电脑或浏览器时，导出备份后再导入。</p><p>${isPreview?'本地预览使用独立记录。正式网站的备份会加密。':'备份文件使用当前学习口令加密；导入时会合并记录，并保留较新的修改。'}</p></div><div class="backup-actions"><button class="button primary" data-action="export">${icon('download')} 导出进度备份</button><button class="button secondary" data-action="import">${icon('upload')} 导入进度备份</button><input type="file" id="backup-input" accept=".json" hidden></div></section>
    <section class="settings-section"><div><h2>资料来源</h2><p>站内正文保留原作者署名和许可。飞书资料为个人归档快照，图片识别与原始内容可能存在遗漏。</p></div><div class="source-table">${library.sources.map(s=>`<div><strong>${esc(s.name)}</strong><span>${s.count} 篇 · ${s.date}</span><p>${esc(s.author)}<br>${esc(s.license)}</p></div>`).join('')}</div></section>
    <section class="settings-section"><div><h2>扩展参考</h2><p>以下资料按原收录约定，只保留外部链接。</p></div>${library.externalReferences.map(ref=>`<a class="reference-link" href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${esc(ref.title)} ${icon('external')}</a>`).join('')}</section>
    <section class="settings-section privacy-explanation"><div><h2>关于私密性</h2><p>网站入口与加密文件可公开访问；持有完整学习口令的人才能解密正文。口令不会保存在网站代码或浏览器存储中，刷新页面后需要重新解锁。</p><p>站内没有统计脚本或在线模型调用，搜索在浏览器内完成。外部原文链接只会在你主动点击时打开。</p></div><button class="button secondary" data-action="lock">${icon('lock')} 锁定学习空间</button></section>`);
  document.querySelector('#backup-input').onchange=importBackup;
}
async function exportBackup() {
  saveCurrentNote();await saveQueue;
  const backup=isPreview?{format:'pm-learning-preview',progress}:{format:'pm-learning-backup',version:1,vaultId:vault.id,data:toBase64(await encryptBytes(vaultKey,new TextEncoder().encode(JSON.stringify(progress)),`backup:${vault.id}`))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download=`产品学习进度-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('进度备份已导出。');
}
async function importBackup(event) {
  const file=event.target.files[0];if(!file)return;
  try {
    if(file.size>10*1024**2)throw new Error('备份文件过大，请选择学习进度 JSON 文件。');
    const backup=JSON.parse(await file.text());let value;
    if(isPreview&&backup.format==='pm-learning-preview')value=backup.progress;
    else {if(isPreview||backup.format!=='pm-learning-backup'||backup.vaultId!==vault.id)throw new Error('这份备份不属于当前学习空间。');value=JSON.parse(new TextDecoder().decode(await decryptBytes(vaultKey,fromBase64(backup.data),`backup:${vault.id}`)));}
    progress=mergeProgress(progress,validateProgress(value,new Set(articleMap.keys()),new Set(library.roadmap.modules.map(m=>m.id))));await saveProgress();updateSidebarProgress();toast('进度已合并，较新的记录已保留。');
  } catch(error) {toast(`导入失败：${error.name==='OperationError'?'口令不匹配或文件已损坏。':error.message}`);}
  event.target.value='';
}
async function onClick(event) {
  if (referencePanel?.handleClick(event)) return;
  const filter=event.target.closest('[data-category]');if(filter)return changeFilter('category',filter.dataset.category);
  const toc=event.target.closest('[data-scroll]');if(toc){
    event.preventDefault();const navigation=toc.closest('.manual-toc'), target=document.getElementById(toc.dataset.scroll);
    if(navigation){
      navigation.querySelectorAll('[aria-current="location"]').forEach(link=>link.removeAttribute('aria-current'));
      toc.setAttribute('aria-current','location');
      if(matchMedia('(max-width: 980px)').matches) navigation.open=false;
    }
    target?.scrollIntoView({behavior:navigation || matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
    if(navigation) target?.focus({preventScroll:true});
    return;
  }
  const control=event.target.closest('[data-action]');if(!control)return;
  const {action,id}=control.dataset;
  if(action==='copy-study-link') {
    try { await navigator.clipboard.writeText(location.href); toast('链接已复制；打开后仍需原口令解锁。'); }
    catch { toast('复制未成功，请复制浏览器地址栏中的链接。'); }
    return;
  }
  if(action==='menu')document.body.classList.toggle('menu-open');
  if(action==='more'){visibleCount+=40;renderSearchResults();}
  if(action==='more-questions'){visibleCount+=40;setMain(practiceMarkup(library,progress,articleMap,route,visibleCount));}
  if(action==='more-originals'){visibleCount+=40;setMain(originalsMarkup(library,route,visibleCount));}
  if(action==='download-original-file'){
    try {
      const doc=library.originals.find(d=>d.id===id), file=await originalFile(doc,Number(control.dataset.file)||0);
      const url=URL.createObjectURL(new Blob([file.bytes],{type:'application/octet-stream'})), anchor=document.createElement('a');
      anchor.href=url;anchor.download=file.name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已下载未经改写的原始文件。');
    } catch(error) { toast(`原始文件下载失败：${error.message}`); }
  }
  if(action==='show-knowledge'){const target=document.querySelector('#question-knowledge');target?.scrollIntoView({behavior:'instant',block:'start'});target?.focus({preventScroll:true});}
  if(action==='retry-question'){document.querySelector('.full-reference')?.removeAttribute('open');const target=document.querySelector('#question-answer');target?.scrollIntoView({behavior:'instant',block:'center'});target?.focus({preventScroll:true});}
  if(action==='save'){
    updateRecord(id,{saved:!record(id).saved});toast(record(id).saved?'已加入收藏。':'已取消收藏。');
    if(route.page==='read'){control.classList.toggle('is-saved',record(id).saved);control.innerHTML=`${icon('bookmark')} ${record(id).saved?'已收藏':'收藏'}`;}
    else if(route.page==='saved')renderSaved();else if(route.page==='library')renderSearchResults();else if(route.page==='progress')renderProgress();
  }
  if(action==='complete'){
    saveCurrentNote();const done=record(id).status!=='done';updateRecord(id,{status:done?'done':'reading'});
    for(const button of document.querySelectorAll('[data-action="complete"]')) {button.innerHTML=`${icon('check')} ${done?'已完成 · 重新学习':'标记为已完成'}`;button.classList.toggle('primary',!done);button.classList.toggle('secondary',done);}
    toast(done?'这篇阅读已完成，学习进度已更新。':'已改为学习中。');
  }
  if(action==='export')await exportBackup();
  if(action==='import')document.querySelector('#backup-input').click();
  if(action==='original'){
    const original=articleMap.get(id);if(!original?.originalMarkdown)return;
    const url=URL.createObjectURL(new Blob([original.originalMarkdown],{type:'text/markdown;charset=utf-8'})),anchor=document.createElement('a');
    anchor.href=url;anchor.download=original.sourcePath.split('/').at(-1);anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('已导出未经改写的原始 Markdown。');
  }
  if(action==='lock'){
    saveCurrentNote();await saveQueue;
    if(isPreview){location.href='./?locked=1';return;}
    searchWorker?.terminate();for(const url of assetUrls.values())URL.revokeObjectURL(url);assetUrls.clear();vaultKey=null;library=null;progress=emptyProgress();location.replace('./');
  }
}
async function boot() {
  try {
    if(import.meta.env.DEV&&!new URLSearchParams(location.search).has('locked')){
      const response=await fetch('/__local_library');if(!response.ok)throw new Error('请先运行 npm run prepare:content 导入 shared 资料。');library=await response.json();isPreview=true;await enterLibrary();return;
    }
    const response=await fetch('./data/vault.json',{cache:'no-store'});if(!response.ok)throw new Error('资料包尚未就绪，请稍后刷新。');vault=await response.json();
    if(vault.version!==1||vault.kdf.iterations<600000||vault.kdf.iterations>2000000)throw new Error('资料包版本不兼容，请更新页面。');
    unlockScreen();
  }catch(error){app.innerHTML=`<main class="startup-error" id="main-content"><h1>学习空间暂时未能打开</h1><p>${esc(error.message)}</p><button class="button primary">重新加载</button></main>`;document.querySelector('.startup-error button').onclick=()=>location.reload();}
}
boot();
