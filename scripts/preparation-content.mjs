import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('hex');
const idFor = value => digest(`preparation:${value}`).slice(0, 20);
const links = text => [...text.matchAll(/(!?)\[([^\]]*)\]\((?:<([^>]+)>|([^\s)]+))\)/g)];
const titleOf = (text, file) => text.match(/^# (.+)$/m)?.[1] || path.basename(file);

// Import only the explicitly linked files, never a directory tree or secret configuration.
export async function loadPreparation({ directory, existingArticles, addAsset }) {
  const checksums = {};
  const read = async file => {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('备考来源必须是普通文件');
    const bytes = await fs.readFile(file); checksums[file] = digest(bytes); return bytes;
  };
  const json = async name => JSON.parse(await read(path.join(directory, '维护', name)));
  const claims = await json('简历条目.json'), associations = await json('题目关联.json');
  const config = await json('工作台映射.json');
  const documents = (await fs.readdir(directory)).filter(name => /^\d\d-.+\.md$/.test(name)).sort();
  const records = new Map(), assets = new Map();
  for (const name of documents) {
    const file = path.join(directory, name), raw = (await read(file)).toString('utf8');
    records.set(file, { id: idFor(`topic:${name}`), title: titleOf(raw, name), raw, name, kind: 'preparation-topic' });
  }
  const linkedFiles = new Set();
  for (const record of records.values()) for (const link of links(record.raw)) {
    const file = (link[3] || link[4]).split('#')[0];
    if (path.isAbsolute(file) && !records.has(file)) linkedFiles.add(file);
  }
  for (const [diagram, pages] of Object.entries(config.diagrams || {})) {
    if (!linkedFiles.has(diagram)) throw new Error('流程配图须属于已经引用的流程文件');
    for (const file of pages) { if (path.extname(file) !== '.svg') throw new Error('流程预览须为 SVG'); linkedFiles.add(file); }
  }
  for (const file of linkedFiles) {
    const ext = path.extname(file).toLowerCase(), bytes = await read(file);
    if (['.md', '.java', '.ts', '.json'].includes(ext)) {
      const raw = bytes.toString('utf8');
      records.set(file, { id: idFor(`evidence:${file}`), title: titleOf(raw, file), raw, name: path.basename(file), kind: 'preparation-evidence', code: ext !== '.md' ? ext.slice(1) : '' });
    } else if (['.pdf', '.docx', '.drawio', '.svg', '.png'].includes(ext)) {
      assets.set(file, await addAsset(file, bytes));
      if (ext === '.drawio') {
        const svg = file.replace(/\.drawio$/, '.svg');
        try { assets.set(svg, await addAsset(svg, await read(svg))); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        records.set(file, { id: idFor(`evidence:${file}`), title: path.basename(file, ext), raw: '', name: path.basename(file), kind: 'preparation-evidence', diagram: file });
      }
    } else throw new Error(`备考来源类型未获支持：${ext}`);
  }
  const convert = (raw, from) => raw.replace(/(!?)\[([^\]]*)\]\((?:<([^>]+)>|([^\s)]+))\)/g, (full, image, label, wrapped, plain) => {
    const target = wrapped || plain;
    if (/^https:\/\/zfaye-b101\.github\.io\/product-learning\/#\//i.test(target)) return `${image}[${label}](${target.slice(target.indexOf('#'))})`;
    if (/^(https?:|mailto:|asset:|#\/)/i.test(target)) return full;
    const [local, anchor] = target.split('#');
    if (!local) return full;
    const file = path.resolve(path.dirname(from), decodeURI(local));
    if (records.has(file)) {
      const section = anchor ? `?section=${encodeURIComponent(/^p\d+$/i.test(anchor) ? anchor.toUpperCase() : decodeURIComponent(anchor))}` : '';
      return `[${label}](#/read/${records.get(file).id}${section})`;
    }
    if (assets.has(file)) return `${image}[${label}](asset:${assets.get(file)})`;
    // The original is retained below; uncollected local links must not become broken web links.
    return `${label}（见本地原始文件）`;
  });
  const articles = [...records.entries()].map(([file, r]) => {
    let markdown = r.code ? `# ${r.title}\n\n\`\`\`\`${r.code}\n${r.raw}\n\`\`\`\`` : convert(r.raw, file);
    if (r.diagram) {
      const pages = config.diagrams?.[file] || [file.replace(/\.drawio$/, '.svg')];
      markdown = `# ${r.title}\n\n` + pages.filter(p => assets.has(p)).map((p,i) => `## 第 ${i+1} 页 · ${path.basename(p,'.svg')}\n\n![${path.basename(p,'.svg')}](asset:${assets.get(p)})\n\n`).join('') + `[下载原始流程文件](asset:${assets.get(file)})`;
    }
    const text = markdown.replace(/[#*`>_]/g, ' ').replace(/\s+/g, ' ').trim();
    return { id: r.id, title: r.title, markdown, privateOriginalMarkdown: r.raw, source: 'preparation', sourcePath: r.name, kind: r.kind, contentType: 'resource', category: 'interview', track: 'ai', practiceTrack: 'ai', topic: '个人面试准备', text, summary: text.slice(0, 165), minutes: Math.max(1, Math.ceil(text.length / 650)) };
  });
  const topics = documents.map(name => ({ id: records.get(path.join(directory, name)).id, name, title: records.get(path.join(directory, name)).title }));
  const topicId = name => { const topic = topics.find(t => t.name === name); if (!topic) throw new Error('备考专题缺失'); return topic.id; };
  const allIds = new Set([...existingArticles, ...articles].map(a => a.id));
  const items = claims.map(claim => {
    const mapping = config.items[claim.id];
    if (!mapping) throw new Error(`缺少逐题知识映射：${claim.id}`);
    const readings = mapping.readings.map(r => ({ id: topicId(r.file), section: r.section }));
    for (const reading of readings) {
      const article = articles.find(a => a.id === reading.id);
      if (!article.markdown.split('\n').some(line => /^#{1,6} /.test(line) && line.replace(/^#+ /, '') === reading.section)) throw new Error(`备考知识章节失效：${claim.id}`);
    }
    const questionLinks = mapping.blocks.map(block => {
      const association = associations.find(a => a.block === block);
      if (!association || !allIds.has(association.question)) throw new Error(`原题关联失效：${claim.id}`);
      return association;
    });
    const articleId = idFor(`question:${claim.id}`);
    const markdown = `# ${claim.question}\n\n简历表述：${claim.detail}\n\n## 继续追问\n\n${claim.followup}\n`;
    articles.push({ id: articleId, title: claim.question, markdown, text: `${claim.group} ${claim.detail} ${claim.question} ${claim.followup}`, kind: 'preparation-question', preparationId: claim.id, contentType: 'resource', source: 'preparation', sourcePath: claim.id, topic: claim.group, track: 'ai', practiceTrack: 'ai', category: 'interview', summary: claim.detail, minutes: 3 });
    return { ...claim, articleId, readings, questionLinks, related: mapping.related, resumeId: topicId('10-简历原文与版本.md') };
  });
  for (const item of items) for (const id of item.related) if (!items.some(c => c.id === id)) throw new Error('相似追问链接失效');
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('备考题号重复');
  if (config.firstRound.some(id => !items.some(c => c.id === id))) throw new Error('首轮题号失效');
  return { articles, preparation: { version: 1, updated: config.updated, firstRound: config.firstRound, items, topics, associations }, checksums };
}
