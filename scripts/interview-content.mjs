import path from 'node:path';

const sourceRoot = '找工作资料/产品经理/03-面试';
const repository = 'https://github.com/zFaye-B101/shared';
const origin = relative => `${repository}/blob/main/${`${sourceRoot}/${relative}`.split('/').map(encodeURIComponent).join('/')}`;
const label = value => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
const topicName = value => label(value).replace(/^[一二三四五六七八九十]+[、_]/, '');

export function interviewSources(shared) {
  const common = { dir: path.join(shared, sourceRoot), url: repository, repositoryPath: sourceRoot, date: '2026-11-29', license: '个人学习归档，保留原作者权益' };
  return [
    { ...common, id: 'interview-prep', name: '面试精讲与练习', author: '共享资料整理者及各原始资料作者' },
    { ...common, id: 'interview-bank', name: '产品与运营题库', author: '五套原始题库作者及共享资料整理者' },
    { ...common, id: 'interview-rubric', name: 'AI 面试评分指南', author: '《AI 产品经理面试官使用指南（中高级）》原作者' },
  ];
}

export function splitInterviewChapter(markdown) {
  const matches = [...markdown.matchAll(/^## Q(\d+)[｜|](.+)$/gm)];
  const questions = matches.map((match, index) => ({
    number: Number(match[1]), title: match[2].trim(),
    markdown: markdown.slice(match.index, matches[index + 1]?.index ?? markdown.length).trim(),
  }));
  return { introduction: markdown.slice(0, matches[0]?.index ?? markdown.length).trim(), questions };
}

export function bankArticle(row) {
  // Original source identifiers survive reordering of the merged question bank.
  const identity = encodeURIComponent(JSON.stringify([row.source, row.orig]));
  return {
    pathKey: `interview-bank/question/${identity}`, title: label(row.title), kind: 'question', questionNo: row.no,
    topic: topicName(row.cat), interviewRole: row.track, track: row.track === 'AI 产品' ? 'ai' : 'pm',
    summary: `${label(row.track)} · ${topicName(row.cat)}。先作答，再展开${row.type === '要点' ? '参考要点' : '参考答案'}。`,
    markdown: `# ${label(row.title)}\n\n题库编号：${row.no} · 岗位方向：${label(row.track)}\n\n原始题库：${label(row.source)} · 原题编号：${label(row.orig)}\n\n## 先试着回答\n\n先组织自己的思路，再展开原题库的${row.type === '要点' ? '参考要点' : '参考答案'}。可以把自己的回答记在下方学习笔记中。\n\n<details class="interview-answer"><summary>查看${row.type === '要点' ? '参考要点' : '参考答案'}</summary>\n\n${String(row.answer).trim()}\n\n</details>`,
  };
}

export function rubricArticle(row) {
  const sections = [['考察重点', 'kaocha'], ['低分信号', 'low'], ['高分回答', 'high'], ['追问', 'supp'], ['评分标准', 'score']];
  return {
    pathKey: `interview-rubric/question/${row.i}`, title: label(row.q), kind: 'rubric', questionNo: row.i,
    topic: 'AI 场景与项目复盘', interviewRole: 'AI 产品', track: 'ai',
    markdown: `# ${label(row.q)}\n\n评分指南编号：${row.i}\n\n${sections.map(([heading, key]) => `## ${heading}\n\n${String(row[key]).trim()}`).join('\n\n')}`,
  };
}

export async function loadInterviewContent({ shared, read, walk, idFor }) {
  const directory = path.join(shared, sourceRoot), articles = [], aliases = {};
  function append(relative, source, article, hasFile = true) {
    const file = path.join(directory, relative);
    const pathKey = article.pathKey || `${source}/${relative}`;
    const entry = { category: 'interview', track: 'pm', source, sourcePath: `${sourceRoot}/${relative}`, origin: origin(relative), ...article, pathKey, id: idFor(pathKey) };
    if (hasFile) entry.file = file;
    articles.push(entry); aliases[pathKey] = entry.id;
    return entry;
  }
  for (const file of await walk(directory)) {
    const relative = path.relative(directory, file).replaceAll(path.sep, '/');
    if (!/^(?:00_通用答题标准\.md|0[1-4]_[^/]+\/[^/]+\.md|07_面试官指南\/(?:00_评分卡|面试官指南_全文)\.md)$/.test(relative)) continue;
    const markdown = await read(file);
    const title = markdown.match(/^#\s+(.+)$/m)?.[1] || path.basename(file, '.md');
    const topic = relative.startsWith('01_') ? topicName(path.basename(file, '.md')) : relative.startsWith('02_') ? '知识卡' : relative.startsWith('03_') ? '高频追问' : relative.startsWith('04_') ? '笔试与限时自测' : '答题框架与评分卡';
    if (relative.startsWith('01_')) {
      const { introduction, questions } = splitInterviewChapter(markdown);
      if (!questions.length) throw new Error(`精讲文件没有可识别的题目：${relative}`);
      const chapterKey = `interview-prep/${relative}`;
      const chapter = append(relative, 'interview-prep', { title, markdown: introduction, topic, kind: 'chapter', isIndex: true });
      for (const question of questions) {
        const entry = append(relative, 'interview-prep', {
          pathKey: `${chapterKey}#q-${question.number}`, title: `Q${question.number}｜${question.title}`,
          markdown: `${question.markdown}\n\n[查看本类框架与其他题目](#/read/${chapter.id})`,
          topic, kind: 'lesson', questionNo: question.number, section: true,
        });
        chapter.markdown += `\n\n- [${entry.title.replace(/[\[\]]/g, '')}](#/read/${entry.id})`;
      }
    } else {
      const isFullManual = relative.endsWith('面试官指南_全文.md');
      append(relative, isFullManual ? 'interview-rubric' : 'interview-prep', {
        title, markdown, topic: isFullManual ? '评分指南全文' : topic, kind: isFullManual ? 'reference' : 'guide',
        ...(relative.startsWith('07_') ? { track: 'ai', interviewRole: 'AI 产品' } : {}),
      });
    }
  }
  const bankFile = '06_题库五库合并/merged.json', manualFile = '07_面试官指南/manual.json';
  const bank = JSON.parse(await read(path.join(directory, bankFile)));
  const manual = JSON.parse(await read(path.join(directory, manualFile)));
  for (const row of bank) append(bankFile, 'interview-bank', bankArticle(row), false);
  for (const row of manual) append(manualFile, 'interview-rubric', rubricArticle(row), false);
  if (new Set(articles.map(a => a.id)).size !== articles.length) throw new Error('面试资料标识重复，不能覆盖已有学习进度。');
  const stats = { lessons: articles.filter(a => a.kind === 'lesson').length, questions: bank.length, rubrics: manual.length };
  const link = relative => aliases[`interview-prep/${relative}`];
  const start = [
    { title: '先建立答题框架', id: link('00_通用答题标准.md') },
    { title: '用评分卡检查回答', id: link('07_面试官指南/00_评分卡.md') },
    { title: '练习高频追问', id: link('03_面试追问库/00_高频追问Top20.md') },
    { title: '做一次限时自测', id: link('04_笔试客观题/04_限时自测.md') },
  ];
  if (start.some(item => !item.id)) throw new Error('面试准备入口缺少来源文件。');
  return { articles, aliases, interview: { ...stats, start } };
}
