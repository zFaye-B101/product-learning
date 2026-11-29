import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { routeDefinition, buildTwoWeekRoute } from '../scripts/two-week-route.mjs';
import { emptyProgress, validateProgress, mergeProgress } from '../src/progress.js';

function fixtureArticles() {
  const articles = new Map();
  for (const module of routeDefinition.modules) {
    for (const { key } of module.readings) articles.set(key, { id: key, pathKey: key, title: '完整原文', sourcePath: '测试/原文.md' });
    for (const ref of module.questions) {
      const key = ref.kind === 'feishu-question' ? `feishu/ai-pm-interview-290/${ref.block}` : ref.kind === 'question' ? `interview-bank/question/${encodeURIComponent(JSON.stringify([ref.source, ref.original]))}` : `lesson/${ref.number}`;
      articles.set(key, { id: key, pathKey: key, kind: ref.kind, questionNo: ref.number || ref.block || ref.original + 1000, track: ref.kind === 'lesson' ? 'pm' : 'ai', source:ref.kind==='feishu-question'?'feishu-interview':'interview-prep',title: `测试问题 ${ref.number || ref.block || ref.original}`, sourcePath: '测试/原文.md' });
    }
  }
  return [...articles.values()];
}

test('两周路线覆盖每天，重复基线题不增加必练量，题库重排不改变选题', () => {
  const articles = fixtureArticles(), plan = buildTwoWeekRoute(articles), byId = new Map(articles.map(a => [a.id, a]));
  assert.deepEqual(plan.modules.flatMap(m => m.days), [1,2,3,4,5,6,7,8,9,10,11,12,13,14]);
  assert.deepEqual(plan.modules.slice(0, 4).map(m => [m.id, m.days]), [['baseline', [1]], ['users-needs', [2]], ['ai-solutions', [3,4]], ['design', [5]]]);
  assert.equal(new Set(plan.core).size, 39);
  assert.deepEqual(plan.core.map(id => byId.get(id)).filter(a => a.kind === 'lesson').map(a => a.questionNo).sort((a,b) => a-b), [1,4,9,10,20,21,22,26,27,30,32,34,41,56,57]);
  assert.deepEqual(plan.core.filter(id => byId.get(id).kind === 'feishu-question').map(id => Number(id.split('/').at(-1))).sort((a,b) => a-b), [1007,1025,1077,1096,1130,1216,1347,1425,1548,2399,2454,2632,2772,2815,3138,3161,3357,3388,3450,3469,4821,4971,5206,5729]);
  assert.deepEqual(buildTwoWeekRoute(articles.map(a => a.kind === 'question' ? { ...a, questionNo: a.questionNo + 99 } : a)).core, plan.core);
  assert.throws(() => buildTwoWeekRoute(articles.filter(a => a.id !== plan.core[0])), /缺少题目/);
});

test('旧阅读进度兼容；答题自评、阶段笔记单独恢复，备份合并保留较新内容', () => {
  const old = { version: 1, records: { q: { status: 'done', note: '旧笔记', updatedAt: 10 } }, lastArticle: 'q', updatedAt: 10 };
  const ids = new Set(['q']), stages = new Set(['project']);
  const current = validateProgress(old, ids, stages);
  assert.equal(current.records.q.status, 'done');
  assert.deepEqual(current.practice, {});
  const incoming = { ...old, practice: { q: { state: 'prompted', updatedAt: 20 } }, stages: { project: { state: 'ready', note: '记录自己的决策证据', updatedAt: 30 }, unknown: { state: 'ready' } }, updatedAt: 30 };
  const restored = validateProgress(JSON.parse(JSON.stringify(incoming)), ids, stages);
  const merged = mergeProgress(current, restored);
  assert.equal(merged.records.q.status, 'done');
  assert.equal(merged.practice.q.state, 'prompted');
  assert.equal(merged.stages.project.note, '记录自己的决策证据');
  assert.equal(merged.stages.unknown, undefined);
  merged.practice.q = { state: 'ready', note: '', updatedAt: 50 };
  assert.equal(mergeProgress(merged, restored).practice.q.state, 'ready');
  assert.equal(mergeProgress(merged, validateProgress(old, ids, stages)).stages.project.note, '记录自己的决策证据');
});

test('首页、阶段和练习提供可达原文；薄弱题筛选与掌握状态一致', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.window = dom.window; globalThis.document = dom.window.document;
  const { moduleMarkup, scheduleMarkup } = await import('../src/roadmap.js');
  const { homeMarkup, practiceMarkup } = await import('../src/questions.js');
  const articles = fixtureArticles(), plan = buildTwoWeekRoute(articles), map = new Map(articles.map(a => [a.id, a]));
  const library = { articles, roadmap: plan, knowledge: { concepts: [], links: {}, questions: plan.core }, interview: { lessons: 59, questions: 688, rubrics: 500 } }, progress = emptyProgress();
  const homepage = new JSDOM(homeMarkup(library, progress, map)).window.document;
  assert(homepage.querySelector('a[href^="#/question/"]'), '首页必须直接进入题目，不能要求先进入顺序阶段');
  assert.equal(homepage.querySelectorAll('.day-strip a').length, 0, '日期安排只作为辅助，不能继续作为首页主结构');
  assert(homepage.querySelector('.home-question-list .ai a[href^="#/question/"]'), 'AI 题与通用题同时可进入');
  assert(homepage.querySelector('a[href="#/knowledge?track=pm"]'));
  assert.equal(new JSDOM(scheduleMarkup(library, progress, map)).window.document.querySelectorAll('.day-strip a').length,14);
  const stage = new JSDOM(moduleMarkup('users-needs', library, progress, map)).window.document;
  assert.equal(stage.querySelectorAll('[data-practice]').length, 8);
  assert(stage.querySelector('.route-source-list a[href^="#/read/"]'));
  const readyId = plan.modules.find(m => m.id === 'users-needs').questions[0];
  progress.practice[readyId] = { state: 'ready' };
  const filter = new JSDOM(practiceMarkup(library, progress, map, { scope:'core', track: 'pm', status: 'todo' })).window.document;
  assert.equal(filter.querySelectorAll('[data-practice]').length, 14);
  assert(![...filter.querySelectorAll('[data-practice]')].some(el => el.dataset.practice === readyId));
  dom.window.close();
});
