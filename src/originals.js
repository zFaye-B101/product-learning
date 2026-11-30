import { escapeHtml as esc, renderMarkdown } from './reader.js';
import { isInterviewManual, parseInterviewManual, manualBodyMarkup, manualTocMarkup } from './interview-manual.js';

export const originalFileIndex = (doc, value) => Math.max(0, Math.min(doc.files.length - 1, Math.floor(Number(value)) || 0));

export function originalHref(article, from = '') {
  if (!article?.originalId) return '';
  const params = new URLSearchParams({ at: article.id });
  if (from) params.set('from', from);
  return `#/original/${article.originalId}?${params}`;
}

export function originalsMarkup(library, route = {}, limit = 40) {
  const documents = library.originals || [], sourceName = id => library.sources.find(s => s.id === id)?.name || id;
  const words = (route.q || '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filtered = documents.filter(d => (!route.source || d.source === route.source) && words.every(word => `${d.title} ${d.sourcePath} ${sourceName(d.source)}`.toLocaleLowerCase().includes(word)));
  const row = d => `<a class="original-file" href="#/original/${d.id}"><span><strong>${esc(d.title)}</strong><small>${esc(sourceName(d.source))} · ${d.kind === 'capture' ? '整份采集快照' : d.kind === 'markdown' ? '原始 Markdown' : '完整题库记录'}</small><span class="original-path">${esc(d.sourcePath)}</span></span><span aria-hidden="true">→</span></a>`;
  return `<div class="page-heading"><div><h1>原始资料</h1><p>直接打开整份材料，按原文件顺序核对。题目、答案与章节内容完整保留。</p></div></div>
    ${!route.q && !route.source ? `<section class="original-featured"><h2>常用原文</h2>${documents.filter(d => d.pinned).sort((a,b) => a.pinned-b.pinned).map(row).join('')}</section>` : ''}
    <section class="original-catalog"><h2>按原文件查找</h2><form data-original-search class="original-search" role="search"><label class="sr-only" for="original-query">搜索原文件</label><input id="original-query" type="search" value="${esc(route.q || '')}" placeholder="搜索文件名、路径或来源"><label class="sr-only" for="original-source">原文件来源</label><select id="original-source"><option value="">全部来源</option>${library.sources.filter(s => documents.some(d => d.source === s.id)).map(s => `<option value="${esc(s.id)}" ${route.source === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="button secondary">查找</button></form><p class="muted">${filtered.length} 份原始资料${filtered.length > limit ? `，先显示 ${limit} 份` : ''}。飞书资料按整份文档收录，同一文件拆出的题目不重复列出。</p>
    <div class="original-file-list">${filtered.slice(0,limit).map(row).join('') || '<p>未找到对应文件，试试更短的关键词或其他来源。</p>'}</div>${filtered.length > limit ? '<button class="button secondary load-more" data-action="more-originals">继续显示原文件</button>' : ''}</section>`;
}

export function originalPageMarkup(doc, articles, route, rawText = '') {
  const params = new URLSearchParams();
  for (const key of ['at','from']) if (route[key]) params.set(key, route[key]);
  const base = `#/original/${doc.id}?`, reading = base + params;
  params.set('mode','raw');
  const raw = base + params, isRaw = route.mode === 'raw';
  const pagedParams=new URLSearchParams(params);pagedParams.set('mode','pages');
  const paged=base+pagedParams, isManual=isInterviewManual(doc);
  const manual=isManual && !isRaw && route.mode!=='pages' ? parseInterviewManual(articles.get(doc.articleIds[0]).markdown) : null;
  const fileIndex = originalFileIndex(doc, route.file);
  const filename = doc.files[fileIndex]?.name || doc.sourcePath.split('/').at(-1);
  const rendered = { html:'', toc:[], diagrams:[] };
  if (isRaw) rendered.html = `<pre class="original-raw" tabindex="0" aria-label="原始文件内容"><code>${esc(rawText).replaceAll('\r','&#13;')}</code></pre>`;
  else if(manual) {
    rendered.html=`<section id="original-part-${doc.articleIds[0]}" class="original-part">${manualBodyMarkup(manual,{originalId:doc.id})}</section>`;
    rendered.toc=manual.blocks.map(({title,id,level})=>({title,id,level}));
  } else for (const id of doc.articleIds) {
    // Isolate authored fences/HTML so an unfinished block cannot consume the next chapter.
    const part = renderMarkdown(articles.get(id).markdown, { headingPrefix:`original-section-${id}`, diagramOffset:rendered.diagrams.length });
    rendered.html += `<section id="original-part-${id}" class="original-part">${part.html}</section>`;
    rendered.toc.push(...part.toc); rendered.diagrams.push(...part.diagrams);
  }
  const at = articles.get(route.at);
  return { ...rendered, manual, html:`<div class="reader-top original-return"><a class="back-link" href="#/originals">← 原始资料</a>${route.from && articles.has(route.from) ? `<a class="button secondary" href="#/question/${esc(route.from)}">返回刚才的题目</a>` : at ? `<a class="button secondary" href="#/read/${at.id}">返回章节阅读</a>` : ''}</div>
    <header class="original-heading"><h1>${esc(doc.title)}</h1><p>${isRaw ? '以下文字与归档文件逐字一致，未做摘要或改写。' : manual ? `按原有轮次、主题和题目连续阅读，跨页内容已衔接。${manual.questions.length} 道题及评分内容完整保留。` : '按来源顺序连续展示，题目和答案全部展开。可切换「文件原貌」核对原始文字。'}</p><p class="original-path">${esc(isRaw ? doc.files[fileIndex]?.path || doc.sourcePath : doc.sourcePath)}</p></header>
    <div class="original-toolbar"><nav aria-label="原文查看方式"><a class="${!isRaw && route.mode!=='pages' ? 'selected' : ''}" ${!isRaw && route.mode!=='pages' ? 'aria-current="page"' : ''} href="${reading}">${isManual?'分层阅读':'连续阅读'}</a>${isManual?`<a class="${route.mode==='pages'?'selected':''}" ${route.mode==='pages'?'aria-current="page"':''} href="${paged}">按原页阅读</a>`:''}<a class="${isRaw ? 'selected' : ''}" ${isRaw ? 'aria-current="page"' : ''} href="${raw}">文件原貌</a></nav><button class="button secondary" data-action="download-original-file" data-id="${doc.id}" data-file="${fileIndex}">下载${isRaw ? ` ${esc(filename)}` : '原始文件'}</button></div>
    ${isRaw && doc.files.length > 1 ? `<nav class="original-file-tabs" aria-label="归档文件">${doc.files.map((file,index) => `<a href="${raw}&file=${index}" ${fileIndex === index ? 'aria-current="page"' : ''}>${esc(file.name)}</a>`).join('')}</nav>` : ''}
    <div class="original-layout ${manual?'manual-layout':''}">${manual?manualTocMarkup(manual):!isRaw ? `<details class="original-toc" open><summary>原文目录 · ${rendered.toc.filter(t => t.level <= 2).length} 节</summary><nav aria-label="原文目录">${rendered.toc.filter(t => t.level <= 2).map(t => `<a href="#${t.id}" data-scroll="${t.id}" class="toc-level-${t.level}">${esc(t.title)}</a>`).join('')}</nav></details>` : ''}<article class="article-content original-content ${manual?'manual-content':''} ${isRaw ? 'raw-mode' : ''}">${rendered.html}</article></div>` };
}
