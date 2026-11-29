import { prioritySelection } from './primary-priorities.mjs';
const prep = file => `interview-prep/${file}`;
const chapter = file => prep(`01_题目精讲/${file}.md`);
const a = file => `aipm/docs/${file}.md`;
const b = file => `aipm-wiki/docs/${file}.md`;
const reading = (key, focus, level = 'primary') => ({ key, focus, level });
const pm = (...numbers) => numbers.map(number => ({ kind: 'lesson', number }));
// Stable Feishu block IDs preserve progress and link to the user-selected primary question book.
const ai = (...blocks) => blocks.map(block => ({ kind: 'feishu-question', block }));
const fk = block => `feishu/ai-pm-knowledge-base/${block}`;
const standard = prep('00_通用答题标准.md');
const followups = prep('03_面试追问库/00_高频追问Top20.md');
const scorecard = prep('07_面试官指南/00_评分卡.md');

export const routeDefinition = {
  id: 'two-weeks-v1', days: 14,
  title: '两周时间安排（可调整）',
  audience: 'AI 应用产品经理实习 / 初级岗位',
  pace: '每天约 2–3 小时，可按实际空闲时间调整。',
  daily: ['40–60 分钟：先独立答题，暴露卡点。', '45–60 分钟：只查卡点对应的原文，再核对例子。', '30–45 分钟：重新作答、接受追问，接到自己的项目。'],
  principles: [
    '通用产品与 AI 专项同样重要，任何一天都能直接选题。时间表仅供分配两周精力，不设学习门槛。',
    'AI 主练《AI产品经理真面试290题》，知识优先查《AI产品经理（知识星球）》；其他 AI 资料仅作补充。',
    '传统产品和产品运营／增长从题目进入；本站导读只提供选题、知识定位和时间参考。参考答案、表格、追问和整章原文保留，读过不等于会答。',
  ],
  cautions: '题库包含历史面试题和练习材料。历史产品事实需按当时背景理解；示例指标、公式、灰度比例、实验周期与 AI 方案结论需要核对适用条件。评分指南面向中高级岗位，可借用评价维度，不要求你具备相同资历。',
  defer: '行业大全、工具目录、复杂多智能体、全部中高级评分题暂时按需查阅；运营与笔试题依据目标 JD 补充。两周内不另起一个大型项目。',
  modules: [
    {
      id: 'baseline', days: [1], title: '摸清基线，建立答题框架', track: 'mixed',
      goal: '先知道自己卡在哪里，再决定原文读到哪一层。',
      learn: ['不看答案，试答产品分析、需求取舍、数据归因与 AI 方案判断。', '把卡点记为概念、推理、指标或案例证据；确定一个贯穿两周的项目。'],
      caution: '框架是检查遗漏的工具；不需要把所有问题都背成固定七段。',
      output: '留下四题初答和缺口清单，选定一个项目。',
      checkpoint: '能指出四题各自的卡点，并知道下一步查哪份原文。',
      questions: [...pm(9, 21, 26), ...ai(1007,2772)],
      readings: [reading(standard, '答题结构、术语与自查方式'), reading(scorecard, '借用评分维度，关注实习 / 初级岗位能提供的证据')],
    },
    {
      id: 'users-needs', days: [2], title: '产品分析、用户与需求', track: 'pm',
      goal: '说清为谁解决什么问题，以及为什么先做这一件事。',
      learn: ['用户、场景、问题、价值与替代方案。', '需求优先级、竞品差异、决策依据与取舍成本。'],
      caution: '用户画像落到行为和任务；比较竞品要服务于一个具体判断。说选择时，也说放弃另一方案的代价。',
      output: '围绕熟悉产品，完成一轮分析与需求优先级口述。',
      checkpoint: '能独立回答核心题，并回应“为什么”“另一种方案呢”两类追问。',
      questions: [...pm(9,10,20,21,22),...ai(2454,2632,2815)],
      readings: [reading(chapter('二_产品分析'), '先看框架，再定位 Q9、Q10'), reading(chapter('三_用户研究'), '定位 Q20、Q21、Q22，保留各题追问一起看'), reading(a('pm/requirements'), '需求拆解与优先级有卡点时补充', 'supplement')],
    },
    {
      id: 'design', days: [5], title: '产品设计与需求表达', track: 'pm',
      goal: '把想法讲成可以实现、可以验收的方案。',
      learn: ['核心用户流程、最小可行产品（MVP）与范围边界。', '正常路径、失败路径、验收标准与需求文档（PRD）。', '把前两天的 AI 方案放回用户流程：哪些步骤用模型，哪里由规则或人工处理。'],
      caution: '功能清单不等于设计。解释范围和取舍，补上异常处理与验收；无需临时制作一个大项目。',
      output: '用自己的项目说明一条核心流程、一个异常分支和验收标准。',
      checkpoint: '能在 3 分钟内讲清方案，并回答范围与验收的两轮追问。',
      questions: [...pm(1,4),...ai(3138,3357)],
      readings: [reading(chapter('一_产品设计'), '定位 Q1、Q4，阅读方案和追问'), reading(a('pm/prd'), '按需看边界、流程、失败路径与验收部分', 'supplement')],
    },
    {
      id: 'metrics', days: [6, 7], title: '数据、实验、增长与商业化', track: 'pm',
      goal: '用明确口径判断问题与方案，而不是只罗列指标。',
      learn: ['指标拆解、分母与时间窗，异常归因和数量估算。', '实验设计、漏斗、留存、收入与成本之间的关系。'],
      caution: '题中数字通常是假设。自己复算公式，区分 CTR、收入和 eCPM 的口径；实验周期与灰度比例需结合样本和风险判断。',
      output: '为项目列一个主指标、护栏指标和最小验证方式；AI 功能也要回到用户任务与业务结果。',
      checkpoint: '能说明口径、推理过程和待验证假设，并接住两轮数据追问。',
      questions: [...pm(26,27,30,32,34,41),...ai(1025,1130,1347)],
      readings: [reading(chapter('四_数据与实验'), '定位 Q26、Q27、Q30'), reading(chapter('五_增长与商业化'), '定位 Q32、Q34、Q41'), reading(a('pm/data-analysis'), '指标拆解、漏斗、留存、异常分析按卡点查阅', 'supplement')],
    },
    {
      id: 'mock-one', days: [8], title: '第一次模拟，找出三个缺口', track: 'mixed',
      goal: '把分散练习串成一次真实节奏的面试。',
      learn: ['项目介绍 → 产品设计 → AI 方案取舍 → 数据判断 → 连续追问。', '录音复听，对照框架和评分卡，选出最影响表达的三个缺口。'],
      caution: '先完整答完，再看答案。区分“会看懂”与“能独立讲”，把卡住的追问原样记下来。',
      output: '一份模拟记录、三个优先补齐点，以及对应原文入口。',
      checkpoint: '完成一次模拟，并逐条确定三个缺口的补习动作。',
      questions: [],
      readings: [reading(followups, '用追问检验理由、证据、替代方案与失败情况'), reading(scorecard, '模拟结束后对照评分')],
    },
    {
      id: 'ai-solutions', days: [3, 4], title: 'AI 方案选择与产品边界', track: 'ai',
      goal: '能说明为什么用这套 AI 方案，以及失败时怎么办。',
      learn: ['Prompt 与系统架构的分工，检索增强生成（RAG）与微调的选择。', '文件问答的边界，工作流、工具与智能体（Agent）的区别。', '工具调用权限、失败恢复、人工接管与结果校验。'],
      caution: '从任务和失败模式选组件。复杂模型原理按题目需要查；方案结论要结合数据、权限与成本条件。',
      output: '画出项目的一条处理流程，指出失败点和兜底方式。',
      checkpoint: '能独立解释方案取舍，并回答失败处理与替代方案两轮追问。',
      questions: ai(3469,3388,3450,4971,1077,2399),
      readings: [reading(fk(2170), '主教材：RAG、提示工程与微调的落地路径'), reading(fk(839), '主教材：RAG 流程'), reading(fk(4141), '主教材：Agent 基本概念及原理'), reading(fk(5155), '主教材：工具调用与知识检索')],
    },
    {
      id: 'ai-evaluation', days: [9], title: 'AI 评测、成本与上线判断', track: 'ai',
      goal: '给出“效果够不够好、是否值得上线”的证据。',
      learn: ['评测集与基线，检索和生成分开诊断。', '慢、不准、重复回答的定位，单任务成本与收益。', '严重错误、护栏、人工兜底、上线与回滚条件。'],
      caution: '区分模型质量、用户任务成功与业务结果；保留失败样例（bad cases），不把一次演示当效果证明。',
      output: '给项目设计一个小型评测表、成本口径和上线门槛。',
      checkpoint: '能从题目现象回到证据，解释评测口径并作出上线取舍。',
      questions: ai(1096,1548,1216,3161),
      readings: [reading(fk(8265), '主教材：模型效果评估流程'), reading(fk(9461), '主教材：建立 AI 产品评估体系'), reading(fk(8989), '主教材：成本评估维度'), reading(fk(3881), '主教材：RAG 排查策略')],
    },
    {
      id: 'project', days: [10, 11, 12], title: '项目深挖、协作与求职表达', track: 'mixed',
      goal: '用已有项目讲清自己的判断、贡献和下一步验证。',
      learn: ['3 分钟项目故事：问题、方案、取舍、证据与复盘。', '协作分歧、延期处理、个人贡献和目标岗位匹配。'],
      caution: '区分已验证结果、已定方案与尚未实现；实现工具和个人贡献如实说明，不编造用户、数据或独立开发经历。',
      output: '一版项目讲述、两个决策案例和待验证清单。',
      checkpoint: '能讲清自己的贡献，回答方案取舍、失败和协作追问。',
      questions: [...pm(56,57),...ai(1425,5206,5729,4821)],
      readings: [reading(chapter('十_职业认知'), '定位 Q56、Q57'), reading(b('04-interview/preparation/project-deep-dive'), '用已有项目核对证据与连续追问')],
      useProject: true,
    },
    {
      id: 'mock-two', days: [13, 14], title: '查缺补漏，完成第二次模拟', track: 'mixed',
      goal: '把有限时间留给尚不能独立回答的题。',
      learn: ['重答“待补”和“需提示”的核心题，回到原文补具体卡点。', '完整模拟项目、通用产品、AI、动机与反问。'],
      caution: '停止无目的扩充阅读量。新题作为同主题变式加入；必要时按目标 JD 补题，不自动增加两周必学任务。',
      output: '第二次模拟记录、最终薄弱点与面试前复习清单。',
      checkpoint: '核心题能独立组织约 3 分钟回答并接受两轮追问；剩余缺口有明确补习动作。',
      questions: [],
      readings: [reading(followups, '复练卡住的追问'), reading(standard, '最后检查逻辑、证据、指标和边界')],
    },
  ],
};

export function buildTwoWeekRoute(articles) {
  const byKey = new Map(articles.map(article => [article.pathKey, article]));
  const resolve = key => {
    const article = byKey.get(key);
    if (!article) throw new Error(`两周路线缺少原文：${key}`);
    return article.id;
  };
  const modules = [...routeDefinition.modules].sort((left, right) => left.days[0] - right.days[0]).map(module => {
    const questions = module.questions.map(ref => {
      const key = ref.kind === 'feishu-question' ? `feishu/ai-pm-interview-290/${ref.block}` : ref.kind === 'question' ? `interview-bank/question/${encodeURIComponent(JSON.stringify([ref.source, ref.original]))}` : null;
      const article = key ? byKey.get(key) : articles.find(a => a.kind === 'lesson' && a.questionNo === ref.number);
      if (!article) throw new Error(`两周路线缺少题目：${JSON.stringify(ref)}`);
      return article.id;
    });
    const readings = module.readings.map(({ key, ...rest }) => ({ ...rest, id: resolve(key) }));
    if (module.useProject) for (const article of articles.filter(a => a.source === 'personal-projects')) readings.push({ id: article.id, focus: '对照现有决策记录讲述，核对当前实现与验证状态', level: 'primary' });
    return { ...module, questions, readings };
  });
  const core = [...new Set(modules.flatMap(module => module.questions))];
  const counts = Object.fromEntries(['pm', 'ai'].map(track => [track, core.filter(id => articles.find(a => a.id === id).track === track).length]));
  const firstRound=prioritySelection.filter(item=>item.level==='p0').map(item=>resolve(`feishu/ai-pm-interview-290/${item.block}`));
  if(counts.pm!==15||counts.ai!==firstRound.length||firstRound.some(id=>!core.includes(id)))throw new Error('两周参考须覆盖全部 P0 首轮题，传统产品 15 题保留为同类选练。');
  return { ...routeDefinition, modules, core, counts };
}
