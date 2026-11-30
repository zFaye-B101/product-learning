// Reading-only structure: every heading and paragraph is a slice of the original.
// Never use the separate scorecard or parsed question bank to replace this text.
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const pagePattern = /^## 第 (\d+) 页[^\S\n]*$/gm;
const fields = ['考察重点', '低分信号', '高分回答应包含', '补充评估问题', '评分参考'];
const introLabels = ['适用范围', '面试官使用方式', '四轮面试分工', '单轮建议结构', '总体评分维度', '5分制打分标准', '红黄绿灯判断', '职级参考'];
const roundLabels = ['建议主面试官', '本轮目标', '本轮重点观察', '本轮评分口径'];

export const isInterviewManual = item => /(?:^|\/)面试官指南_全文\.md$/.test(item?.sourcePath || '');

export function reflowManualText(text) {
  return text.replace(/\s*^## 第 \d+ 页[^\S\n]*(?:\n|$)\s*/gm, (match, offset) => {
    const before = text.slice(0, offset).trimEnd();
    return !before || /[。！？?!；;：:]$/.test(before) ? '\n\n' : '';
  }).trim();
}

export function parseInterviewManual(source) {
  const pages = [...source.matchAll(pagePattern)].map(m => ({ start:m.index, number:Number(m[1]) }));
  const matches = [...source.matchAll(/(^|\n\n)([^\n]*?)([0-5]\s*\d\s*\d)\s*[.．]\s*(?=[^\d\n])/g)];
  if (!pages.length || !matches.length || matches.some((m,i) => Number(m[3].replace(/\s/g,'')) !== i+1)) return null;
  const tokens = [], rounds = [], topics = [], questions = [], intro = [], appendix = [];
  const pageAt = at => pages.findLast(p => p.start <= at)?.number || 1;
  const token = (start, end, kind, id, level) => {
    const value = { start, end, kind, id, level, title:reflowManualText(source.slice(start,end)).replace(/\s+/g,' ') };
    tokens.push(value); return value;
  };
  for (const m of source.matchAll(/^(?:题目清单)?((一面|二面|三面|终面)[:：][^\n]+?)(?=建议主面试官[:：])/gm)) {
    const start=m.index+m[0].indexOf(m[1]);
    rounds.push({ ...token(start,start+m[1].length,'round',`manual-round-${rounds.length+1}`,2), name:m[2], topics:[] });
  }
  if (!rounds.length) return null;
  const appendixStart = source.search(/^面试记录建议/m);
  for (const [index,m] of matches.entries()) {
    const start=m.index+m[1].length+m[2].length, number=index+1;
    let topicText=m[2].trim(), topicStart=m.index+m[1].length;
    if (!topicText) {
      const previous=source.slice(0,start).replace(/\s*## 第 \d+ 页\s*$/,'').trimEnd();
      const candidate=previous.slice(previous.lastIndexOf('\n\n')+2).trim();
      if (candidate && candidate.length<50 && !/[。！？?!:：；;\n]/.test(candidate)) {
        topicText=candidate; topicStart=source.lastIndexOf(candidate,start);
      }
    }
    const round=rounds.findLast(r=>r.start<start);
    if (!round) return null;
    if (topicText) {
      const topic={...token(topicStart,topicStart+topicText.length,'topic',`manual-topic-${number}`,3), questions:[]};
      topics.push(topic); round.topics.push(topic);
    }
    const topic=round.topics.at(-1);
    if (!topic) return null;
    const nextStart=matches[index+1]?.index ?? source.length;
    const end=Math.min(nextStart,rounds.find(r=>r.start>start)?.start ?? source.length,appendixStart>start?appendixStart:source.length);
    const body=source.slice(start,end), positions=fields.map(label=>body.indexOf(label));
    if (positions.some((pos,i)=>pos<0 || (i && pos<=positions[i-1]))) return null;
    const question={...token(start,start+positions[0],'question',`manual-q-${String(number).padStart(3,'0')}`,4), number};
    questions.push(question); topic.questions.push(question);
    fields.forEach((label,i)=>token(start+positions[i],start+positions[i]+label.length,'field',`${question.id}-field-${i+1}`,5));
  }
  const addLabels=(labels,start,end,kind,prefix,level,list=[])=>{
    const text=source.slice(start,end);
    labels.forEach((label,i)=>{
      const at=text.indexOf(label);
      if(at>=0) list.push(token(start+at,start+at+label.length,kind,`${prefix}-${i+1}`,level));
    });
  };
  const firstContent=pages[0].start+source.slice(pages[0].start).indexOf('\n');
  const titleEnd=source.indexOf('适用范围',firstContent);
  if(titleEnd>firstContent) token(firstContent,titleEnd,'title','manual-title',2);
  addLabels(introLabels,firstContent,rounds[0].start,'intro','manual-intro',3,intro);
  if(rounds.some(r=>!r.topics.length)) return null;
  rounds.forEach(r=>addLabels(roundLabels,r.end,r.topics[0].start,'round-intro',r.id,4));
  if(appendixStart>=0) addLabels(['面试记录建议','资料口径'],appendixStart,source.length,'appendix','manual-appendix',2,appendix);
  tokens.sort((a,b)=>a.start-b.start);
  if(tokens.some((t,i)=>i && t.start<tokens[i-1].end)) return null;
  const blocks=tokens.map((t,i)=>{
    const end=tokens[i+1]?.start ?? source.length;
    const citationEnd=t.kind==='question' ? tokens.find(next=>next.start>t.start && ['question','topic','round','appendix'].includes(next.kind))?.start ?? source.length : end;
    const lastText=source.slice(0,citationEnd).replace(/\s*## 第 \d+ 页\s*$/,'').trimEnd().length;
    return {...t,heading:source.slice(t.start,t.end),body:source.slice(t.end,end),page:pageAt(t.start),lastPage:pageAt(Math.max(t.start,lastText-1))};
  });
  // This invariant also protects against future parser changes dropping a prefix.
  const prefix=source.slice(0,tokens[0].start);
  const recovered=prefix+blocks.map(b=>b.heading+b.body).join('');
  if(recovered!==source) return null;
  return {source,prefix,blocks,rounds,topics,questions,intro,appendix,pageCount:pages.length};
}

function paragraphs(text) {
  return reflowManualText(text).split(/\n\s*\n/).filter(Boolean).map(p=>`<p>${esc(p)}</p>`).join('');
}

function sourceTable(block) {
  const text=reflowManualText(block.body);
  let labels, rows;
  if(block.title==='总体评分维度' && text.startsWith('维度权重重点评估内容')) {
    labels=['维度','权重','重点评估内容'];
    rows=text.slice(labels.join('').length).trim().split(/\n\s*\n/).map(row=>row.match(/^(.*?)([\d\s]+%)([\s\S]*)$/)?.slice(1));
  } else if(block.title==='5分制打分标准' && text.startsWith('分数判断标准面试中的典型表现')) {
    labels=['分数','判断标准','面试中的典型表现'];
    rows=text.slice(labels.join('').length).trim().split(/\n\s*\n/).map(row=>row.match(/^([1-5]分)(明显高于岗位要求|达到中高级要求|基本符合部分要求|风险较大|不建议通过)([\s\S]*)$/)?.slice(1));
  } else if(block.title==='四轮面试分工' && text.startsWith('轮次主面试官核心判断主要淘汰风险')) {
    labels=['轮次','主面试官','核心判断','主要淘汰风险'];
    rows=text.slice(labels.join('').length).trim().split(/\n\s*\n/).map(row=>{
      const m=row.match(/^[一二三终]面/);
      const core=row.search(/项目真实性|模型、RAG|复杂业务落地|商业判断/);
      const risk=row.search(/项目细节证据不足|方案验收口径不清|方案停留在演示层面|商业测算、风险控制/);
      return m && core>2 && risk>core ? [row.slice(0,2),row.slice(2,core),row.slice(core,risk),row.slice(risk)] : null;
    });
  }
  if(!rows?.length || rows.some(row=>!row)) return null;
  if((labels.join('')+rows.flat().join('')).replace(/\s/g,'')!==text.replace(/\s/g,'')) return null;
  return `<div class="manual-table-wrap"><table><thead><tr>${labels.map(label=>`<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td data-label="${esc(labels[i])}">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function manualBodyMarkup(model, {originalId=''}={}) {
  const prefix=paragraphs(model.prefix);
  return `${prefix?`<div data-manual-source>${prefix}</div>`:''}${model.blocks.map(block=>{
    const pageLabel=block.page===block.lastPage?`原第 ${block.page} 页`:`原第 ${block.page}–${block.lastPage} 页`;
    const href=`#/original/${originalId}?mode=pages&section=${encodeURIComponent(`第 ${block.page} 页`)}`;
    const citation=originalId && ['round','topic','question','intro','appendix'].includes(block.kind)?`<a class="manual-page-link" href="${href}">${pageLabel}</a>`:'';
    return `<section class="manual-block manual-${block.kind}" id="${block.id}" tabindex="-1"><h${block.level} data-manual-source>${esc(reflowManualText(block.heading))}</h${block.level}>${citation}<div data-manual-source>${sourceTable(block) || paragraphs(block.body)}</div></section>`;
  }).join('')}`;
}

export function manualTocMarkup(model) {
  const link=(item,cls='')=>`<a class="${cls}" href="#${item.id}" data-scroll="${item.id}">${esc(item.title)}</a>`;
  return `<details class="manual-toc" open><summary>全文目录</summary><nav aria-label="面试官指南分层目录"><details class="manual-intro-nav" open><summary>使用说明与总体评分</summary>${model.intro.map(item=>link(item)).join('')}</details>${model.rounds.map(round=>`<details class="manual-round-nav"><summary>${esc(round.title)}</summary>${link({...round,title:'本轮目标与评价口径'})}${round.topics.map(topic=>`<details class="manual-topic-nav"><summary>${esc(topic.title)}<small>${topic.questions.length} 题</small></summary>${link({...topic,title:'从本主题开始阅读'})}${topic.questions.map(question=>link({...question,title:question.title.replace(/^[\d\s]+[.．]\s*/,`${String(question.number).padStart(3,'0')} · `)},'manual-question-link')).join('')}</details>`).join('')}</details>`).join('')}${model.appendix.map(item=>link(item)).join('')}</nav></details>`;
}
