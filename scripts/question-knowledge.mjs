import MarkdownIt from 'markdown-it';
import { isQuestionArticle } from '../src/content-policy.js';
import { prioritySelection } from './primary-priorities.mjs';

const a = name => `aipm/docs/${name}.md`;
const b = name => `aipm-wiki/docs/${name}.md`;
const card = 'interview-prep/02_知识卡/01_估算与指标卡.md';
const ref = (key, section) => ({ key, section });
const concept = (id, title, track, gap, readings) => ({ id, title, track, gap, readings });
const feishu = block => ({key:`feishu/ai-pm-knowledge-base/${block}`});
const mainReadings = {
  llm:[5,157,301], prompt:[469,506,750], 'rag-choice':[2170,2177], 'rag-flow':[839,800],
  agent:[4141,5338], 'tool-control':[5155,10159], 'eval-set':[8265,9461],
  'rag-debug':[3881,2596], cost:[8989,9136], release:[9461,8760],
};

// Navigation hints only. Explanations stay in the complete source documents.
export const knowledgeDefinitions = [
  concept('product-value', '产品判断与用户价值', 'pm', '不知道产品分析从哪里开始', [ref(a('pm/index'), '方法论总图'), ref(a('pm/requirements'), '判断需求的价值')]),
  concept('competition', '竞品与定位', 'pm', '比较了功能，却说不出差异与取舍', [ref(a('pm/user-research'), '竞品分析方法'), ref(a('pm/strategy'), '细分市场选择（STP）')]),
  concept('research', '用户研究与需求证据', 'pm', '分不清用户事实、自己的推断和需求', [ref(a('pm/user-research'), '事实、推断与决策三分'), ref(a('pm/requirements'), '需求定义')]),
  concept('priority', '需求优先级', 'pm', '不知道先做哪个需求，或者如何解释取舍', [ref(a('pm/requirements'), '优先级模型'), ref(a('pm/requirements'), '优先级是组合判断')]),
  concept('design', '产品流程与异常路径', 'pm', '能列功能，但说不清用户如何完成任务', [ref(a('pm/design'), '信息架构与流程设计'), ref(a('pm/design'), '状态迁移：每个状态都要有失败分支')]),
  concept('scope', 'MVP、PRD 与验收', 'pm', '方案太大，或者不知道做到什么程度算完成', [ref(a('pm/project-management'), 'MVP 是实验，不是最小产品'), ref(a('pm/prd'), '二、PRD 结构模板')]),
  concept('metrics', '指标口径与异常归因', 'pm', '指标变化后，不知道先检查什么', [ref(a('pm/data-analysis'), '指标拆解：公式拆解与贡献归因'), ref(a('pm/data-analysis'), '指标异常时怎么办')]),
  concept('estimation', '数量估算与假设', 'pm', '缺少数据时，不知道如何拆公式和做校验', [ref(card, '一、费米估算五步'), ref(a('pm/monetization'), '关键假设与情景分析')]),
  concept('funnel', '漏斗、转化与留存', 'pm', '只知道增长下降，不知道卡在哪个环节', [ref(a('pm/data-analysis'), '转化率口径'), ref(a('pm/data-analysis'), '留存分析')]),
  concept('growth', '增长机制与实验', 'pm', '想了很多活动，却没有增长假设和验证方法', [ref(a('pm/monetization'), '从 AARRR 到 growth loops'), ref(b('02-pm-skills/model-evaluation/ab-testing-for-ai-products'), '四、可操作的实验设计原则（至少做到这些）')]),
  concept('business', '商业模式与收入', 'pm', '讲不清谁付费、为什么付费以及收入怎么算', [ref(a('pm/monetization'), '商业模式全景'), ref(card, '四、指标卡（必须能说出分子分母）')]),
  concept('collaboration', '协作、范围与交付', 'pm', '遇到分歧或延期，不知道怎么推动下一步', [ref(a('pm/project-management'), '范围与承诺管理'), ref(a('pm/project-management'), 'DRI 与升级路径')]),
  concept('llm', '模型基础与能力边界', 'ai', 'Token、上下文和模型能做什么还不清楚', [ref(a('ai/llm-basics'), '核心概念'), ref(a('ai/capabilities'), '做得到与做不到')]),
  concept('prompt', '提示词与上下文', 'ai', '不知道问题能否通过改 Prompt 解决', [ref(a('ai/prompting'), '基本结构'), ref(a('ai/prompting'), '常见失败模式')]),
  concept('rag-choice', 'RAG、微调与长上下文', 'ai', '不知道应该检索知识、微调还是直接放入上下文', [ref(a('ai/rag'), 'RAG vs 微调 vs 长上下文'), ref(a('ai/rag'), 'RAG 适用与不适用场景')]),
  concept('rag-flow', '文档问答与 RAG 流程', 'ai', '文件如何变成可检索、可引用的回答还不清楚', [ref(a('ai/rag'), 'RAG 的基本流程'), ref(a('ai/rag'), '文档处理与切块')]),
  concept('agent', '工作流与 Agent', 'ai', '分不清固定流程、辅助工具与自主执行', [ref(a('ai/agent'), 'Agent 与 Chatbot、Copilot、Workflow 的区别'), ref(a('ai/agent'), '工作流 vs Agent 的决策表')]),
  concept('tool-control', '工具调用与权限边界', 'ai', '担心 Agent 调错工具，或不知道在哪一步让人确认', [ref(a('ai/agent-tools'), '机制：模型建议，程序执行'), ref(a('ai/agent-tools'), '工具安全')]),
  concept('eval-set', '评测集与效果验证', 'ai', '只有几个演示样例，不知道如何评估是否有效', [ref(a('ai/evaluation'), '1. 评测集(离线)'), ref(a('ai/evaluation'), '按产品形态选指标')]),
  concept('rag-debug', '检索与生成诊断', 'ai', '回答不准时，不知道是检索还是生成出了问题', [ref(a('ai/rag'), '常见失败模式'), ref(a('ai/rag'), '怎么测：指标口径')]),
  concept('cost', '成本与单位经济模型', 'ai', '调用成本、用户价值和毛利之间算不清楚', [ref(a('tools/llm-cost'), '成本估算三步法'), ref(a('tools/llm-cost'), '单位经济模型(Unit Economics)')]),
  concept('release', '幻觉、灰度与上线判断', 'ai', '有严重错误时，不知道是否上线以及如何兜底', [ref(a('ai/llm-basics'), '幻觉深入'), ref(a('ai/evaluation'), '线上评估与灰度'), ref(a('pm/project-management'), '灰度、监控与回滚')]),
  concept('ai-value','AI 场景与商业价值','ai','不知道该不该引入 AI、如何判断业务收益',[feishu(9344),feishu(8852)]),
  concept('ai-needs','AI 需求与产品设计','ai','需要把业务问题转成 AI 产品的边界与验收',[feishu(8888),feishu(8114)]),
  concept('ai-metrics','AI 产品指标与用户反馈','ai','效果、用户满意度和业务指标难以串起来',[feishu(8186),feishu(8558)]),
  concept('ai-project','AI 迭代与协作','ai','讲不清自己在项目中的判断、协作和迭代',[feishu(8435),feishu(8262)]),
  concept('ai-memory','多轮对话与上下文','ai','不知道如何保留用户信息、处理记忆与意图变化',[feishu(750),feishu(3754)]),
].map(item => mainReadings[item.id] ? {...item, readings:[...mainReadings[item.id].map(feishu),...item.readings.map(reading=>({...reading,supplement:true}))]} : item);

export const coreKnowledgeLinks = [
  ...[[1,['research','design','scope']], [4,['priority','scope']], [9,['product-value','competition']], [10,['competition','business']], [20,['research','product-value']], [21,['priority','research']], [22,['priority','design']], [26,['metrics','funnel']], [27,['estimation','metrics']], [30,['business','metrics']], [32,['growth','funnel']], [34,['business','product-value']], [41,['funnel','growth']], [56,['product-value','collaboration']], [57,['collaboration','scope']]].map(([number, concepts]) => ({ kind:'lesson', number, concepts })),
  ...[[58,['prompt','rag-choice','llm']], [162,['rag-choice','llm']], [22,['rag-flow','scope']], [44,['agent','tool-control']], [292,['tool-control','release']], [71,['eval-set','metrics']], [92,['rag-debug','eval-set']], [209,['rag-debug','cost']], [77,['cost','business']], [192,['release','eval-set']]].map(([original, concepts]) => ({ kind:'question', original, source:'AI产品', concepts })),
];
export const primaryQuestionLinks = [
  [3469,['prompt','ai-needs']], [3388,['rag-choice','llm']], [3450,['rag-flow','ai-needs']], [3869,['agent','tool-control']], [2399,['tool-control','release']],
  [1096,['eval-set','ai-metrics']], [1548,['rag-debug','eval-set']], [1216,['rag-debug','eval-set']], [1130,['cost','ai-value']], [3161,['release','eval-set']],
  [1077,['llm','cost']], [1007,['ai-project','ai-value']],
];

export function contentType(article) {
  if (isQuestionArticle(article)) return 'question';
  if (article.kind === 'project' || article.category === 'practice') return 'case';
  if (article.sourcePath?.includes('/02_知识卡/')) return 'knowledge';
  if (article.pathKey === a('tools/llm-cost')) return 'knowledge';
  if (article.category === 'interview' || ['chapter','rubric'].includes(article.kind)) return 'interview';
  if (article.category === 'tools') return 'resource';
  return 'knowledge';
}

const topicLinks = [
  [/用户研究/, ['research','priority']], [/产品设计/, ['design','scope']], [/数据|指标/, ['metrics','funnel']],
  [/增长|商业化|运营/, ['growth','business']], [/产品分析|竞品|行业/, ['competition','product-value']],
  [/项目|协作|职业|行为/, ['collaboration','product-value']], [/逻辑|数学/, ['estimation','metrics']],
];
function suggestConcepts(article) {
  if (article.track === 'ai') {
    if (/记忆|多轮|上下文|意图|槽位/.test(article.title)) return ['ai-memory','prompt'];
    if (/ROI|业务价值|商业|需求|可行性|场景|MVP/.test(article.title)) return ['ai-value','ai-needs'];
    if (/模型选型|模型选择|选择.*模型/.test(article.title)) return ['llm','cost'];
    if (/RAG|检索|知识库|微调|文件问答/i.test(article.title)) return ['rag-choice','rag-flow','rag-debug'];
    if (/成本|计费|token|Token|毛利|价格/.test(article.title)) return ['cost','llm'];
    if (/评测|评估|准确率|幻觉|上线|灰度/.test(article.title)) return ['eval-set','release'];
    if (/Agent|智能体|MCP|工具调用|工作流/i.test(article.title)) return ['agent','tool-control'];
    if (/Prompt|提示词|上下文/i.test(article.title)) return ['prompt','llm'];
    return article.source === 'feishu-interview' ? ['ai-project','ai-needs'] : ['llm','product-value'];
  }
  return topicLinks.find(([pattern]) => pattern.test(article.topic))?.[1] || ['product-value','research'];
}

export function buildQuestionKnowledge(articles, core) {
  const byKey = new Map(articles.map(article => [article.pathKey, article]));
  const md = new MarkdownIt();
  const concepts = knowledgeDefinitions.map(({ readings, ...definition }) => ({ ...definition, readings: readings.map(({ key, section, supplement }) => {
    const article = byKey.get(key);
    if (!article) throw new Error(`知识原文不存在：${key}`);
    if (!['knowledge','resource'].includes(contentType(article))) throw new Error(`不能用面试答案替代知识原文：${key}`);
    const tokens = md.parse(article.markdown, {});
    const headings = tokens.flatMap((token, i) => token.type === 'heading_open' ? [tokens[i+1]?.content] : []);
    section ||= headings[0];
    if (!headings.includes(section)) throw new Error(`知识定位章节不存在：${key} / ${section}`);
    return { id: article.id, section, supplement:!!supplement };
  }) }));
  const questions = articles.filter(article => contentType(article) === 'question');
  const links = Object.fromEntries(questions.map(article => [article.id, { mode:'topic', concepts:suggestConcepts(article) }]));
  for (const item of coreKnowledgeLinks) {
    const key = item.kind === 'question' ? `interview-bank/question/${encodeURIComponent(JSON.stringify([item.source,item.original]))}` : '';
    const article = key ? byKey.get(key) : questions.find(article => article.kind === 'lesson' && article.questionNo === item.number);
    if (!article) throw new Error(`核心题缺少知识关联：${JSON.stringify(item)}`);
    links[article.id] = { mode:'curated', concepts:item.concepts };
  }
  for (const [block,concepts] of primaryQuestionLinks) {
    const article=byKey.get(`feishu/ai-pm-interview-290/${block}`);
    if (!article || !isQuestionArticle(article)) throw new Error(`AI 主练题缺失：${block}`);
    links[article.id]={mode:'curated',concepts};
  }
  for(const entry of prioritySelection){
    const article=byKey.get(`feishu/ai-pm-interview-290/${entry.block}`);
    if(!article)throw new Error(`首轮或选练题缺失：${entry.block}`);
    const readings=entry.readings.map(block=>{
      const reading=byKey.get(`feishu/ai-pm-knowledge-base/${block}`);
      if(!reading||reading.source!=='feishu-knowledge')throw new Error(`优先题必须链接知识星球原文：${block}`);
      const tokens=md.parse(reading.markdown,{}),index=tokens.findIndex(t=>t.type==='heading_open');
      if(index<0)throw new Error(`知识星球章节标题缺失：${block}`);
      return {id:reading.id,section:tokens[index+1].content,supplement:false};
    });
    links[article.id]={mode:'curated',concepts:entry.concepts,readings};
  }
  const conceptIds = new Set(concepts.map(concept => concept.id));
  for (const [id, link] of Object.entries(links)) if (!link.concepts.length || link.concepts.some(key => !conceptIds.has(key))) throw new Error(`题目知识关联无效：${id}`);
  for (const id of core) if (links[id]?.mode !== 'curated') throw new Error(`核心题必须逐题关联知识：${id}`);
  return { concepts, links, questions:questions.map(article => article.id) };
}
