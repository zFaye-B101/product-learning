const a = path => `aipm/docs/${path}`;
const b = path => `aipm-wiki/docs/${path}`;
const interview = path => `interview-prep/${path}`;
export const curriculum = [
  { id: 'pm', title: '通用产品基本功', subtitle: '从理解问题，到推动一个有价值的产品落地。', color: 'blue', stages: [
    { title: '产品判断与用户价值', question: '为谁解决什么问题，为什么值得做？', output: '一页产品拆解：用户、场景、替代方案与价值。', readings: [a('pm/index.md'), a('pm/strategy.md'), a('pm/product-lifecycle.md')] },
    { title: '用户研究与需求分析', question: '把用户的诉求，变成有证据的需求。', output: '访谈提纲、需求清单，以及明确的优先级理由。', readings: [a('pm/user-research.md'), a('pm/requirements.md')] },
    { title: '产品设计与需求表达', question: '让方案能够被理解、实现和验收。', output: '核心流程图、可点击原型和简版 PRD。', readings: [a('pm/design.md'), a('pm/design-prototyping.md'), a('pm/prd.md')] },
    { title: '数据分析与增长', question: '用什么指标判断改动真的有效？', output: '指标口径、埋点方案和一份数据分析结论。', readings: [a('pm/data-analysis.md'), a('pm/monetization.md')] },
    { title: '交付、协作与迭代', question: '在时间与资源约束下，推动方案落地。', output: '一次迭代计划，以及反馈、修改、复验记录。', readings: [a('pm/project-management.md'), a('pm/design-evaluation.md')] },
    { title: '作品集与面试表达', question: '用真实证据说明你的判断和贡献。', output: '一个完整案例，准备 3 分钟与 10 分钟讲述，并练习追问。', readings: [b('04-interview/preparation/project-deep-dive.md'), b('04-interview/preparation/portfolio-and-demo.md'), interview('00_通用答题标准.md'), interview('03_面试追问库/00_高频追问Top20.md')] },
  ]},
  { id: 'ai', title: 'AI 应用专项', subtitle: '把模型能力接到真实任务，并验证效果与成本。', color: 'green', stages: [
    { title: '理解模型与能力边界', question: '什么任务适合 AI，什么时候容易失败？', output: '一份任务试用记录，包含成功样例与失败边界。', readings: [a('ai/llm-basics.md'), a('ai/capabilities.md')] },
    { title: '提示词与上下文', question: '如何让模型稳定理解任务和输出要求？', output: '一组提示词版本，以及相同样例上的对比。', readings: [a('ai/prompting.md')] },
    { title: '知识库与 RAG', question: '怎样让回答有依据，能追溯到资料？', output: '一个小型知识库问答原型与检索失败记录。', readings: [a('ai/rag.md'), a('tools/frameworks.md')] },
    { title: '工作流与智能体', question: '让模型参与流程，需要哪些工具与边界？', output: '任务流程、工具调用和失败时的人工接管方案。', readings: [a('ai/agent.md'), a('ai/agent-tools.md')] },
    { title: '评测、成本与迭代', question: '效果是否足够好，投入是否值得？', output: '起步评测集、失败案例分析和单任务成本估算。', readings: [a('ai/evaluation.md'), b('02-pm-skills/model-evaluation/build-your-eval-set.md'), b('02-pm-skills/cost-and-tech/llm-cost-101.md')] },
    { title: '完成一个应用项目', question: '把需求、方案、验证和复盘连接起来。', output: '一个可演示项目，注明教学推演与真实成果的边界。', readings: [b('02-pm-skills/practice/README.md'), b('02-pm-skills/vibe-coding/from-idea-to-demo.md')] },
  ]},
];
