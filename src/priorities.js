import { escapeHtml as esc } from './reader.js';

export const priorityLabels={p0:'P0 · 两周先练',p1:'P1 · 有余力选练',p2:'P2 · 按岗位补充'};
export function priorityIds(library,level){
  return Object.entries(library.priorities?.items||{}).filter(([,item])=>item.level===level).sort((a,b)=>a[1].order-b[1].order).map(([id])=>id);
}
export function priorityBadge(library,id){
  const item=library.priorities?.items[id];
  return item?`<span class="priority-badge ${item.level}">${priorityLabels[item.level]}</span>`:'';
}
export function priorityPanel(library,id){
  const item=library.priorities?.items[id];
  return item?`<section class="priority-guidance ${item.level}"><div>${priorityBadge(library,id)}<span>${esc(item.theme)}</span></div><p><strong>为什么放在这一档：</strong>${esc(item.reason)}</p><p><strong>练到什么程度：</strong>${esc(item.checkpoint)}</p></section>`:'';
}
