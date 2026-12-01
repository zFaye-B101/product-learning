import { renderMarkdown, renderDiagrams, escapeHtml as esc } from './reader.js';
import { referenceHref, withoutReference } from './preparation.js';

// Use one coordinate system: offsetTop is relative to an offset parent, not the viewport.
function scrollToSection(body, target) {
  body.scrollTop += target.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
}

export function createReferencePanel({ host, articles, library, getRoute, assetUrl, toast }) {
  const panel = document.createElement('aside'); panel.className = 'reference-panel'; panel.hidden = true; panel.tabIndex = -1;
  panel.setAttribute('aria-labelledby', 'reference-title');
  host.append(panel);
  const shade = document.createElement('button'); shade.className = 'reference-shade'; shade.hidden = true; shade.setAttribute('aria-label', '关闭参考资料'); host.append(shade);
  let current = '', opener, history = [], activeBase = '', observer, activeToc = [];
  const mobile = matchMedia('(max-width: 1180px)');
  const close = () => { location.hash = withoutReference(location.hash); };
  shade.onclick = close;
  function applyMode() {
    const modal = mobile.matches && !panel.hidden;
    panel.setAttribute('role', modal ? 'dialog' : 'complementary');
    if (modal) panel.setAttribute('aria-modal', 'true'); else panel.removeAttribute('aria-modal');
    shade.hidden = !modal;
    for (const element of host.querySelectorAll('.workspace,.sidebar,.sidebar-shade')) element.inert = modal;
    document.body.classList.toggle('reference-modal', modal);
  }
  mobile.addEventListener('change', applyMode);
  document.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key === 'Tab' && mobile.matches) {
      const focusables = [...panel.querySelectorAll('button,a[href],summary,select')].filter(el => el.getClientRects().length && !el.disabled);
      const first = focusables[0], last = focusables.at(-1);
      if (!first) { event.preventDefault(); panel.focus(); }
      else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel)) { event.preventDefault(); first.focus(); }
    }
  });
  function handleClick(event) {
    const control = event.target.closest('[data-ref-action]');
    if (control) {
      event.preventDefault();
      if (control.dataset.refAction === 'close') close();
      if (control.dataset.refAction === 'back') { const previous = history.pop(); if (previous) location.hash = referenceHref(location.hash, previous.id, previous.section); }
      if (control.dataset.refAction === 'section') {
        const target = panel.querySelector(`#${control.dataset.target}`), body = panel.querySelector('.reference-body');
        if (target) scrollToSection(body, target);
      }
      if (control.dataset.refAction === 'image') {
        const expanded = control.closest('figure').classList.toggle('reference-image-expanded');
        control.textContent = expanded ? '适应侧栏宽度' : '放大配图';
        control.setAttribute('aria-pressed', String(expanded));
      }
      return true;
    }
    const anchor = event.target.closest('a');
    if (!anchor || anchor.hasAttribute('data-full-page') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return false;
    if (!(panel.contains(anchor) || ['prep','question'].includes(getRoute().page))) return false;
    if (anchor.dataset.downloadAsset) {
      if (!panel.contains(anchor)) return false;
      event.preventDefault(); assetUrl(anchor.dataset.downloadAsset).then(url => window.open(url, '_blank', 'noopener')).catch(e => toast(e.message)); return true;
    }
    const hash = anchor.getAttribute('href') || '';
    if (panel.contains(anchor) && /^#[^/]/.test(hash)) {
      event.preventDefault();
      const fragment = decodeURIComponent(hash.slice(1)), label = anchor.textContent.trim();
      const section = activeToc.find(t => t.id === fragment || t.title === label || t.title.toLowerCase().replace(/\s+/g, '-') === fragment);
      const target = section && panel.querySelector(`#${section.id}`), body = panel.querySelector('.reference-body');
      if (target) scrollToSection(body, target); else toast('请展开本篇目录定位章节。');
      return true;
    }
    if (!/^#\/(read|original)\//.test(hash) && !(anchor.hasAttribute('data-reference') && /^#\/question\//.test(hash))) return false;
    const [base, query] = hash.slice(2).split('?'), [kind, rawId] = base.split('/'), params = new URLSearchParams(query || '');
    const id = kind === 'original' ? params.get('at') || library.originals.find(d => d.id === rawId)?.articleIds[0] : rawId;
    if (!id || !articles.has(id)) return false;
    event.preventDefault();
    if (panel.hidden) opener = anchor;
    if (current && getRoute().ref !== id) history.push({id: getRoute().ref, section: getRoute().refSection});
    location.hash = referenceHref(location.hash, id, params.get('section') || ''); return true;
  }
  function sync() {
    const route = getRoute(), base = withoutReference(location.hash);
    if (activeBase !== base) { history = []; activeBase = base; }
    if (!route.ref) {
      const wasOpen = !panel.hidden; panel.hidden = true; panel.innerHTML = ''; current = ''; observer?.disconnect();
      document.body.classList.remove('reference-open'); applyMode();
      if (wasOpen && opener?.isConnected) opener.focus({ preventScroll: true });
      opener = null; return;
    }
    const signature = `${route.ref}:${route.refSection}`;
    if (signature === current) { applyMode(); return; }
    const wasHidden = panel.hidden; current = signature;
    panel.hidden = false; document.body.classList.add('reference-open'); applyMode();
    const article = articles.get(route.ref);
    const rendered = article ? renderMarkdown(article.markdown, {headingPrefix: `ref-${article.id}`}) : { html: '<p>这份参考不存在或已调整。请关闭侧栏重新选择。</p>', toc: [], diagrams: [] };
    activeToc = rendered.toc;
    panel.innerHTML = `<header class="reference-header"><div><h2 id="reference-title">参考资料</h2><p>当前问题与草稿仍保留</p></div><button class="button secondary" data-ref-action="close" aria-label="关闭参考资料">关闭</button></header><div class="reference-toolbar">${history.length ? '<button class="text-button" data-ref-action="back">返回上一份参考</button>' : ''}${article ? `<a data-full-page href="#/read/${article.id}${route.refSection ? `?section=${encodeURIComponent(route.refSection)}` : ''}" target="_blank" rel="noopener">在新标签页阅读全文</a>` : ''}<button class="text-button" data-action="copy-study-link">复制题目与参考链接</button></div><div class="reference-body"><p class="reference-source">${esc(library.sources.find(s => s.id === article?.source)?.name || '资料')} · ${article?.kind?.startsWith('preparation-') ? '个人整理 / 项目材料' : '采集原文'}</p>${rendered.toc.length > 1 ? `<details class="reference-toc"><summary>本篇目录</summary><ul>${rendered.toc.map(t => `<li><button data-ref-action="section" data-target="${t.id}">${esc(t.title)}</button></li>`).join('')}</ul></details>` : ''}<div class="article-content">${rendered.html}</div></div>`;
    observer?.disconnect();
    const body = panel.querySelector('.reference-body');
    observer = new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) { const img = entry.target; observer.unobserve(img); assetUrl(img.dataset.asset).then(url => { if (img.isConnected) img.src = url; }).catch(() => { img.alt = '配图加载失败，请重新打开参考'; }); } }, {root: body, rootMargin: '300px'});
    panel.querySelectorAll('img[data-asset]').forEach(img => {
      observer.observe(img);
      const button = document.createElement('button'); button.className = 'text-button'; button.dataset.refAction = 'image'; button.textContent = '放大配图'; button.setAttribute('aria-pressed','false');
      img.closest('figure')?.prepend(button);
    });
    renderDiagrams(panel, rendered.diagrams).catch(() => toast('图表暂时无法绘制，可以查看源代码。'));
    if (route.refSection) {
      const section = rendered.toc.find(t => t.title === route.refSection);
      const target = section && panel.querySelector(`#${section.id}`);
      if (target) scrollToSection(body, target);
      else toast('章节位置已调整，已打开完整参考。');
    }
    if (wasHidden) panel.querySelector('[data-ref-action="close"]').focus({preventScroll: true});
  }
  return { sync, handleClick };
}
