import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import texmath from 'markdown-it-texmath';
import katex from 'katex';
import { diagramSource } from './diagram-source.js';
export const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function normalizeMarkdown(source) {
  const lines = source.split('\n'), out = [];
  let inFence = false;
  for (let i=0; i<lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) inFence = !inFence;
    const match = !inFence && line.match(/^(\s*)(?:!!!|\?\?\?\+?)\s*([\w-]+)(?:\s+"([^"]+)")?\s*$/);
    if (match) {
      const body = [];
      while (i+1 < lines.length && (/^\s{4,}/.test(lines[i+1]) || !lines[i+1].trim())) body.push(lines[++i].replace(/^ {4}/, ''));
      out.push(`> **${match[3] || ({ note: '说明', tip: '提示', warning: '注意', example: '示例' }[match[2]] || match[2])}**`, '>', ...body.map(l => `> ${l}`), '');
    } else out.push(line);
  }
  return out.join('\n');
}
export function renderMarkdown(source, { headingPrefix = 'section', diagramOffset = 0 } = {}) {
  const md = new MarkdownIt({ html: true, linkify: true, breaks: false }).use(texmath, { engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false, strict: false, trust: false, output: 'mathml' } });
  const toc = [], diagrams = [];
  const defaultFence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, opts, env, render) => {
    if (tokens[idx].info.trim() !== 'mermaid') return defaultFence(tokens, idx, opts, env, render);
    const id = diagrams.push(tokens[idx].content) - 1 + diagramOffset;
    return `<figure class="diagram" data-diagram="${id}"><div class="diagram-canvas" aria-label="流程图">正在绘制流程图…</div><details><summary>查看图表源代码</summary><pre><code>${escapeHtml(tokens[idx].content)}</code></pre></details></figure>`;
  };
  md.renderer.rules.heading_open = (tokens, idx, opts, env, render) => {
    const title = tokens[idx+1]?.content || '', id = `${headingPrefix}-${toc.length}`;
    toc.push({ title, id, level: Number(tokens[idx].tag.slice(1)) });
    tokens[idx].attrSet('id', id);
    return render.renderToken(tokens, idx, opts);
  };
  md.renderer.rules.image = (tokens, idx) => {
    const token = tokens[idx], src = token.attrGet('src') || '', alt = escapeHtml(token.content || '原文配图');
    if (/^asset:[a-f0-9]{32}$/.test(src)) return `<figure class="article-figure"><img data-asset="${src.slice(6)}" alt="${alt}" loading="lazy"><figcaption>${alt}</figcaption></figure>`;
    if (/^https?:\/\//.test(src)) return `<a class="external-image" href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer">查看原文外部配图：${alt}</a>`;
    return `<span class="missing-image">原文配图：${alt}</span>`;
  };
  md.renderer.rules.link_open = (tokens, idx, opts, env, render) => {
    const href = tokens[idx].attrGet('href') || '';
    if (/^https?:/.test(href)) { tokens[idx].attrSet('target', '_blank'); tokens[idx].attrSet('rel', 'noopener noreferrer'); }
    if (/^asset:[a-f0-9]{32}$/.test(href)) { tokens[idx].attrSet('data-download-asset', href.slice(6)); tokens[idx].attrSet('href', '#'); }
    return render.renderToken(tokens, idx, opts);
  };
  const html = DOMPurify.sanitize(md.render(normalizeMarkdown(source)), {
    ADD_TAGS: ['math', 'semantics', 'annotation'], ADD_ATTR: ['target'],
    FORBID_TAGS: ['iframe', 'object', 'embed', 'form', 'input', 'button', 'script', 'style', 'link', 'video', 'audio', 'source'],
    FORBID_ATTR: ['style'],
  });
  // Raw HTML cannot load an external image or bypass the encrypted asset loader.
  const safe = document.createElement('template'); safe.innerHTML = html;
  for (const img of safe.content.querySelectorAll('img')) if (!/^[a-f0-9]{32}$/.test(img.dataset.asset || '')) img.remove();
  for (const anchor of safe.content.querySelectorAll('a[href]')) {
    if (/^https?:/i.test(anchor.getAttribute('href'))) { anchor.target = '_blank'; anchor.rel = 'noopener noreferrer'; }
  }
  return { html: safe.innerHTML, toc, diagrams };
}

let mermaidPromise, diagramSequence = 0;
export async function renderDiagrams(container, diagrams) {
  if (!diagrams.length) return;
  mermaidPromise ||= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, theme: 'neutral', fontFamily: 'system-ui, sans-serif', htmlLabels: false, maxTextSize: 60000 });
    return mermaid;
  });
  const mermaid = await mermaidPromise;
  for (const element of container.querySelectorAll('[data-diagram]')) {
    if (!element.isConnected) return;
    const code = diagramSource(diagrams[Number(element.dataset.diagram)]);
    const canvas = element.querySelector('.diagram-canvas');
    try {
      const { svg } = await mermaid.render(`study-diagram-${++diagramSequence}`, code);
      if (!element.isConnected) return;
      canvas.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['foreignObject', 'script', 'image', 'a'] });
      const image=canvas.querySelector('svg'), width=image?.viewBox.baseVal.width;
      if (width) image.style.setProperty('--diagram-width',`${width}px`);
      const button=document.createElement('button');button.className='text-button diagram-size';button.type='button';button.textContent='放大图表';button.setAttribute('aria-pressed','false');
      button.onclick=()=>{const expanded=element.classList.toggle('diagram-expanded');button.textContent=expanded?'适应宽度':'放大图表';button.setAttribute('aria-pressed',String(expanded));};
      canvas.after(button);
    } catch { canvas.textContent = '原文图表语法暂不兼容，可展开下方源代码阅读。'; }
  }
}
