import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { deriveKey, encryptBytes, decryptBytes, KDF_ITERATIONS } from '../src/crypto.js';
import { curriculum } from './curriculum.mjs';
import { interviewSources, loadInterviewContent } from './interview-content.mjs';
import { buildTwoWeekRoute } from './two-week-route.mjs';
import { buildQuestionKnowledge, contentType } from './question-knowledge.mjs';
import { feishuQuestionMetadata, practiceTrack } from '../src/content-policy.js';
import { buildPrimaryPriorities } from './primary-priorities.mjs';
import { bilingualArticles } from './bilingual-content.mjs';
import { buildOriginalDocuments } from './original-documents.mjs';
import { loadPreparation } from './preparation-content.mjs';

const root = process.cwd();
const shared = path.resolve(process.env.SHARED_ROOT || path.join(root, '../shared'));
const privateDir = path.join(root, '.private');
const localDir = path.join(root, '.local');
await fs.mkdir(privateDir, { recursive: true, mode: 0o700 });
await fs.mkdir(localDir, { recursive: true });
const stateFile = path.join(privateDir, 'vault-settings.json');
let settings;
try { settings = JSON.parse(await fs.readFile(stateFile, 'utf8')); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  settings = { id: randomBytes(12).toString('hex'), salt: randomBytes(32).toString('base64'), assetSecret: randomBytes(32).toString('hex') };
  await fs.writeFile(stateFile, JSON.stringify(settings), { mode: 0o600, flag: 'wx' });
  await fs.writeFile(path.join(privateDir, '学习站口令.txt'), randomBytes(32).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' });
}
const password = (await fs.readFile(path.join(privateDir, '学习站口令.txt'), 'utf8')).trim();
if (password.length < 24) throw new Error('发布口令必须至少包含 24 个字符。');
const key = await deriveKey(password, settings.salt);
const articles = [], assets = {}, aliases = {}, sourceChecksums = {}, warnings = [];
const exists = async p => !!(await fs.stat(p).catch(() => null));
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stableId = value => createHash('sha256').update(value).digest('hex').slice(0, 20);
const cleanText = value => value.replace(/<[^>]+>/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*`>|_]/g, '').replace(/\s+/g, ' ').trim();
async function read(p) {
  const bytes = await fs.readFile(p);
  sourceChecksums[path.relative(shared, p)] = createHash('sha256').update(bytes).digest('hex');
  return bytes.toString('utf8');
}
async function walk(p) {
  const entries = await fs.readdir(p, { withFileTypes: true });
  const result = [];
  for (const e of entries.sort((a,b) => a.name.localeCompare(b.name))) {
    if (e.isSymbolicLink() || e.name.startsWith('.')) continue;
    const full = path.join(p, e.name);
    if (e.isDirectory()) result.push(...await walk(full)); else result.push(full);
  }
  return result;
}
function mime(p) { return ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' })[path.extname(p).toLowerCase()] || 'application/octet-stream'; }
async function addAsset(file) {
  const resolved = path.resolve(file);
  if (!resolved.startsWith(shared + path.sep) || !await exists(resolved)) return null;
  const stat = await fs.lstat(resolved);
  if (!stat.isFile() || stat.isSymbolicLink()) return null;
  const bytes = await fs.readFile(resolved);
  const id = createHmac('sha256', settings.assetSecret).update(bytes).digest('hex').slice(0, 32);
  assets[id] ||= { path: resolved, mime: mime(resolved), size: bytes.length };
  sourceChecksums[path.relative(shared, resolved)] = createHash('sha256').update(bytes).digest('hex');
  return id;
}
function classification(source, rel) {
  if (/^docs\/(product-manager-tech|computer-science)\//.test(rel)) return { category: 'pm', track: 'pm', topic: '产品经理技术基础' };
  if (/^docs\/vertical\//.test(rel)) return { category: 'practice', track: 'pm', topic: '行业与业务场景' };
  if (/^docs\/tools\/(design-tools|pm-workbench|misc)/.test(rel)) return { category: 'tools', track: 'pm', topic: '产品工具' };
  if (/^docs\/(tools|05-resources)\/|^templates\//.test(rel)) return { category: 'tools', track: 'ai', topic: '工具与资源' };
  if (/^docs\/(job|04-interview)\//.test(rel)) return { category: 'interview', track: 'pm', topic: '面试与求职' };
  if (/^docs\/(practice|case|cases|03-case-studies)\/|\/(vibe-coding|practice)\/|^assets\//.test(rel)) return { category: 'practice', track: 'ai', topic: '项目与案例' };
  if (/^docs\/(pm|product-manager|management|business|intro|00-roadmap|02-pm-skills)\//.test(rel)) return { category: 'pm', track: 'pm', topic: /business|management|strategy|monetization/.test(rel) ? '商业与经营' : /design|prd/.test(rel) ? '产品设计' : /data-analysis/.test(rel) ? '数据分析' : '产品方法' };
  return { category: 'ai', track: 'ai', topic: /rag/.test(rel) ? 'RAG 与知识库' : /agent/.test(rel) ? '智能体与工作流' : /prompt|context/.test(rel) ? '提示词与上下文' : /eval/.test(rel) ? '评测与迭代' : /tech/.test(rel) ? '技术与工程' : 'AI 基础' };
}
const sources = [
  { id: 'aipm', name: 'AIPM 补充资料库', author: 'AI-PM-Wiki 及贡献者', url: 'https://github.com/AI-PM-Wiki/AIPM', license: 'CC BY-SA 4.0 / SATA；特殊内容遵循原许可', date: '2026-11-17', dir: path.join(shared, '找工作资料/产品经理/参考资料/AI-PM-Wiki-AIPM') },
  { id: 'aipm-wiki', name: 'AIPM 学习与实践', author: 'archlizheng / 破壁 BreakingWall', url: 'https://github.com/archlizheng/AIPM-Wiki', license: 'CC BY-NC-SA 4.0', date: '2026-10-18', dir: path.join(shared, '找工作资料/产品经理/参考资料/archlizheng-AIPM-Wiki') },
  { id: 'feishu-knowledge', name: 'AI产品经理（知识星球）', author: '原飞书文档作者', license: '个人学习归档，保留原作者权益', date: '2026-11-29' },
  { id: 'feishu-interview', name: 'AI产品经理真面试290题', author: '原飞书文档作者', license: '个人学习归档，保留原作者权益', date: '2026-11-29' },
  { id: 'feishu-linked', name: '飞书实操与扩展', author: '各原始资料作者', license: '个人学习归档，保留原作者权益', date: '2026-11-29' },
  ...interviewSources(shared),
  { id: 'personal-projects', name: '个人项目与决策记录', author: '项目参与者', license: '个人学习与求职材料', date: '2026-11-29', url: 'https://github.com/zFaye-B101/shared', repositoryPath: '找工作资料/产品经理/02-项目案例', dir: path.join(shared, '找工作资料/产品经理/02-项目案例') },
];
for (const source of sources.slice(0, 2)) {
  const files = (await walk(path.join(source.dir, 'docs'))).filter(f => f.endsWith('.md'));
  for (const extra of ['README.md', 'assets/internal-service-assistant/teaching-materials.md', 'templates/interview-experience.md', 'templates/case-study.md', 'templates/interview-question.md']) {
    if (await exists(path.join(source.dir, extra))) files.push(path.join(source.dir, extra));
  }
  for (const file of files) {
    const original = await read(file);
    let markdown = original.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '');
    // Preserve readable content while excluding YAML front matter from the reading body.
    if (markdown.startsWith('---\n')) markdown = markdown.replace(/^---\n(?:[^#\n]+\n)*?---\n/, '');
    const rel = path.relative(source.dir, file).replaceAll(path.sep, '/');
    const pathKey = `${source.id}/${rel}`;
    const firstHeading = markdown.match(/^#{1,2}\s+(.+)$/m)?.[1];
    const title = cleanText(firstHeading || original.match(/^title:\s*["']?([^\n"']+)/m)?.[1] || path.basename(file, '.md'));
    const id = stableId(pathKey);
    aliases[pathKey] = id;
    articles.push({ id, pathKey, title, markdown, file, source: source.id, sourcePath: path.relative(shared, file), origin: `${source.url}/blob/main/${rel.split('/').map(encodeURIComponent).join('/')}`, ...classification(source.id, rel), isIndex: /(?:README|index)\.md$/i.test(rel) });
  }
}
const archive = path.join(shared, 'feishu-capture/2026-11-29');
const feishuDirs = [path.join(archive, 'ai-pm-knowledge-base'), path.join(archive, 'ai-pm-interview-290'), ...(await fs.readdir(path.join(archive, 'linked'), { withFileTypes: true })).filter(e => e.isDirectory()).map(e => path.join(archive, 'linked', e.name))];
for (const dir of feishuDirs) {
  const blocksPath = path.join(dir, 'blocks.jsonl');
  const sourceId = dir.endsWith('ai-pm-knowledge-base') ? 'feishu-knowledge' : dir.endsWith('ai-pm-interview-290') ? 'feishu-interview' : 'feishu-linked';
  const metaPath = path.join(dir, await exists(path.join(dir, 'capture_summary.json')) ? 'capture_summary.json' : 'source.json');
  const meta = JSON.parse(await read(metaPath));
  const baseName = path.basename(dir);
  if (!await exists(blocksPath)) {
    const slideImages = (await walk(dir)).filter(f => /\.(png|jpg|jpeg)$/i.test(f) && !f.includes('/screenshots/')).sort();
    if (slideImages.length) {
      let markdown = '';
      for (let i=0; i<slideImages.length; i++) { const id = await addAsset(slideImages[i]); markdown += `\n## 第 ${i+1} 页\n\n![第 ${i+1} 页](asset:${id})\n`; }
      articles.push({ id: stableId(baseName), title: meta.title || 'MCP 幻灯片', markdown, source: sourceId, sourcePath: path.relative(shared, metaPath), origin: meta.url || '', category: 'ai', track: 'ai', topic: '智能体与工作流', pathKey: `feishu/${baseName}` });
    }
    continue;
  }
  const blocks = (await read(blocksPath)).trim().split('\n').map(JSON.parse);
  const manifestPath = path.join(dir, 'images_manifest.json');
  const images = await exists(manifestPath) ? JSON.parse(await read(manifestPath)) : [];
  const imageMap = new Map(images.map(i => [i.block_id, i.file]));
  const ocrPath = path.join(dir, '图片文字OCR.jsonl');
  const ocr = await exists(ocrPath) ? (await read(ocrPath)).trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  const ocrMap = new Map(ocr.map(item => [item.block_id, [...new Set((item.lines || []).map(line => line.text))].join(' · ')]));
  let chapter = meta.title || '', section = null;
  const sections = [];
  for (const block of blocks) {
    if (block.type === 'heading1') chapter = block.text;
    if (/^heading[12]$/.test(block.type) || !section) {
      section = { start: block.id, title: block.text || meta.title || baseName, chapter, blocks: [] };
      sections.push(section);
    }
    section.blocks.push(block);
  }
  for (const section of sections) {
    let markdown = '';
    for (const block of section.blocks) {
      const t = block.text || '';
      if (/^heading\d$/.test(block.type)) markdown += `\n${'#'.repeat(Math.min(6, Number(block.type.slice(-1))))} ${t}\n\n`;
      else if (block.type === 'image') {
        const file = imageMap.get(block.id);
        if (file) { const id = await addAsset(path.join(dir, file)); if (id) markdown += `\n![原文配图](asset:${id})\n\n`; }
        const text = ocrMap.get(block.id);
        if (text) markdown += `<details class="ocr-text"><summary>图片文字（OCR，可能存在识别误差）</summary><p>${escape(text)}</p></details>\n\n`;
      }
      else if (block.type === 'table' && block.rows?.length) {
        const cells = row => row.map(cell => escape(cell).replaceAll('\n', '<br>')).map(cell => `<td>${cell}</td>`).join('');
        markdown += `\n<table><tbody>${block.rows.map(row => `<tr>${cells(row)}</tr>`).join('')}</tbody></table>\n\n`;
      } else if (block.type === 'code') markdown += `\n\`\`\`text\n${t}\n\`\`\`\n\n`;
      else if (block.type === 'bullet') markdown += `- ${t}\n`;
      else if (block.type === 'ordered') markdown += `1. ${t}\n`;
      else if (block.type === 'quote' || block.type === 'callout') markdown += t.split('\n').map(l => `> ${l}`).join('\n') + '\n\n';
      else if (block.type === 'divider') markdown += '\n---\n\n';
      else markdown += t + '\n\n';
      const extraLinks = (block.links || []).filter(l => l.url && !t.includes(l.url));
      if (extraLinks.length && block.type !== 'table') markdown += extraLinks.map(l => `[${l.text || '原文链接'}](${l.url})`).join(' · ') + '\n\n';
    }
    const category = sourceId === 'feishu-interview' ? 'interview' : sourceId === 'feishu-linked' ? 'practice' : /^(8|10|15)、/.test(section.chapter) ? 'pm' : /^(18|19)、/.test(section.chapter) ? 'tools' : /^(6|14|17)、/.test(section.chapter) ? 'practice' : /^12、/.test(section.chapter) ? 'interview' : 'ai';
    const track = category === 'pm' || (sourceId === 'feishu-interview' && !/^[三四]、/.test(section.chapter)) ? 'pm' : 'ai';
    const id = stableId(`${baseName}/${section.start}`);
    articles.push({ id, title: section.title, markdown, source: sourceId, sourcePath: path.relative(shared, blocksPath), origin: meta.url || '', chapter: section.chapter, category, track, topic: section.chapter.replace(/^[\d一二三四五六七八九十]+[、.]/, ''), pathKey: `feishu/${baseName}/${section.start}`, isIndex: section.blocks.length === 1, ...feishuQuestionMetadata(sourceId,section) });
    for (const block of section.blocks) aliases[`feishu/${baseName}/block-${block.id}`] = id;
  }
}
const importedInterview = await loadInterviewContent({ shared, read, walk, idFor: stableId });
articles.push(...importedInterview.articles);
Object.assign(aliases, importedInterview.aliases);
const projectSource = sources.find(s => s.id === 'personal-projects');
if (await exists(projectSource.dir)) for (const file of await walk(projectSource.dir)) {
  if (path.basename(file) !== '产品迭代与决策记录.md') continue;
  const markdown = await read(file), relative = path.relative(projectSource.dir, file).replaceAll(path.sep, '/');
  const pathKey = `personal-projects/${relative}`, id = stableId(pathKey);
  aliases[pathKey] = id;
  articles.push({ id, pathKey, title: markdown.match(/^#\s+(.+)$/m)?.[1] || path.basename(file), markdown, file, kind: 'project', source: projectSource.id, sourcePath: path.relative(shared, file), origin: `${projectSource.url}/blob/main/${`${projectSource.repositoryPath}/${relative}`.split('/').map(encodeURIComponent).join('/')}`, category: 'practice', track: 'pm', topic: '个人项目与决策' });
}
const companyCourse = {
  id: 'company-course', name: '怎样快速搞懂一家公司', author: '白杨（得到课程）',
  license: '课程版权归原作者及得到所有；本站为个人学习用转录存档', date: '2026-12-02',
  dir: path.join(shared, '找工作资料/产品经理/参考资料/得到-怎样快速搞懂一家公司'),
};
sources.push(companyCourse);
if (await exists(companyCourse.dir)) for (const file of await walk(companyCourse.dir)) {
  if (!file.endsWith('.md') || path.basename(file) === 'README.md') continue;
  const original = await read(file);
  const markdown = original.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '');
  const relative = path.relative(companyCourse.dir, file).replaceAll(path.sep, '/');
  const pathKey = `${companyCourse.id}/${relative}`, id = stableId(pathKey);
  aliases[pathKey] = id;
  const title = cleanText(markdown.match(/^#\s+(.+)$/m)?.[1] || path.basename(file, '.md'));
  articles.push({ id, pathKey, title, markdown, file, source: companyCourse.id,
    sourcePath: path.relative(shared, file), origin: '', category: 'pm', track: 'pm', topic: '公司研究方法', kind: 'reference' });
}
const bilingual=JSON.parse(await fs.readFile(path.join(privateDir,'bilingual-guides.json'),'utf8'));
sources.push({id:'bilingual-guides',name:'英文参考 · 中英对照导读',author:'本站学习导读',license:'原创导读；外部原文与课程权益归原作者',date:'2026-11-29'});
articles.push(...bilingualArticles(bilingual,stableId));

// Resolve source-relative links without changing source files. Chapters own file links;
// individual questions retain the same file only as the base for relative assets.
const byAbsoluteFile = new Map(articles.filter(a => a.file && !a.section).map(a => [path.resolve(a.file), a.id]));
for (const article of articles) {
  if (article.file) {
    // Keep the exact UTF-8 source separately from display-only link/image normalization.
    // The original is encrypted with the library and can be downloaded without rewriting it.
    if (!article.section) article.originalMarkdown = await read(article.file);
    // Normalize authored HTML images too; code-fenced examples stay untouched.
    const chunks = article.markdown.split(/(^```[^\n]*\n[\s\S]*?^```\s*$)/gm);
    article.markdown = chunks.map((chunk, index) => index % 2 ? chunk : chunk.replace(/<img\b[^>]*>/gi, tag => {
      const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
      const alt = tag.match(/\balt=["']([^"']*)["']/i)?.[1] || '原文配图';
      return src ? `![${alt}](${src})` : '';
    })).join('');
    const matches = [...article.markdown.matchAll(/(!?)\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)];
    for (const match of matches) {
      const [full, image, label, raw] = match;
      if (/^(?:https?:|mailto:|data:|asset:|#)/i.test(raw)) continue;
      let decoded; try { decoded = decodeURIComponent(raw.split('#')[0]); } catch { decoded = raw.split('#')[0]; }
      const absolute = path.resolve(path.dirname(article.file), decoded);
      let resolved = byAbsoluteFile.get(absolute);
      if (!resolved) resolved = byAbsoluteFile.get(path.join(absolute, 'index.md')) || byAbsoluteFile.get(path.join(absolute, 'README.md'));
      if (!image && resolved) article.markdown = article.markdown.replace(full, `[${label}](#/read/${resolved})`);
      else if (image || /\.(pdf|png|jpe?g|svg|webp|gif)$/i.test(decoded)) {
        const asset = await addAsset(absolute);
        if (asset) article.markdown = article.markdown.replace(full, `${image}[${label}](asset:${asset})`);
        else warnings.push({ article: article.id, link: raw });
      } else {
        // Preserve unmatched source links as explicit upstream links, never as broken local routes.
        const source = sources.find(s => s.id === article.source);
        const rel = path.relative(source.dir, absolute).replaceAll(path.sep, '/');
        const upstream = [source.repositoryPath, rel].filter(Boolean).join('/');
        if (!rel.startsWith('..')) article.markdown = article.markdown.replace(full, `[${label}](${source.url}/blob/main/${upstream.split('/').map(encodeURIComponent).join('/')})`);
      }
    }
  }
  article.text = cleanText(article.markdown);
  article.contentType = contentType(article);
  article.practiceTrack = practiceTrack(article);
  article.summary ||= article.text.replace(article.title, '').trim().slice(0, 165);
  article.minutes = Math.max(1, Math.ceil(article.text.length / 650));
  delete article.file;
}
for (const track of curriculum) for (const stage of track.stages) {
  stage.readings = stage.readings.map(key => {
    if (!aliases[key]) throw new Error(`学习路线缺少资料：${key}`);
    return aliases[key];
  });
}
const roadmap = buildTwoWeekRoute(articles);
const originals = await buildOriginalDocuments({ articles, shared, addAsset, exists, idFor: stableId });
const prep = await loadPreparation({
  directory: path.join(localDir, '面试知识库'), existingArticles: articles,
  addAsset: async (file, bytes) => {
    const id = createHmac('sha256', settings.assetSecret).update(bytes).digest('hex').slice(0, 32);
    assets[id] ||= { path: file, mime: mime(file), size: bytes.length };
    return id;
  },
});
articles.push(...prep.articles);
sources.push({ id: 'preparation', name: '我的面试知识库', author: '个人备考整理', license: '个人学习材料', date: prep.preparation.updated });
await fs.writeFile(path.join(localDir, 'preparation-source-checksums.json'), JSON.stringify(prep.checksums));
await fs.writeFile(path.join(localDir, '面试知识库/维护/工作台链接索引.json'), JSON.stringify({
  entry: 'https://zfaye-b101.github.io/product-learning/#/prep',
  items: prep.preparation.items.map(item => ({ id: item.id, group: item.group, question: item.question, detail: item.detail,
    url: `https://zfaye-b101.github.io/product-learning/#/prep/${item.id}`,
    related: item.related, readings: item.readings.map(r => ({ section: r.section, url: `https://zfaye-b101.github.io/product-learning/#/prep/${item.id}?${new URLSearchParams({ref:r.id,refSection:r.section})}` })),
  })),
}, null, 2));
const library = {
  preparation: prep.preparation,
  version: 1, builtAt: new Date().toISOString(), articles, originals, curriculum, interview: importedInterview.interview, roadmap, priorities:buildPrimaryPriorities(articles), knowledge: buildQuestionKnowledge(articles, roadmap.core),
  sources: sources.map(({ dir, ...s }) => ({ ...s, count: articles.filter(a => a.source === s.id).length })),
  assets: Object.fromEntries(Object.entries(assets).map(([id, asset]) => [id, { mime: asset.mime, size: asset.size }])),
  externalReferences: [{ title: 'get259/AIPM', url: 'https://github.com/get259/AIPM', description: '按原收录约定，仅保留链接。' }],
};
await fs.writeFile(path.join(localDir, 'library.json'), JSON.stringify(library));
await fs.writeFile(path.join(localDir, 'asset-map.json'), JSON.stringify(assets));
await fs.writeFile(path.join(localDir, 'source-checksums.json'), JSON.stringify(sourceChecksums));
const staged = path.join(localDir, 'encrypted-data');
await fs.rm(staged, { recursive: true, force: true });
await fs.mkdir(path.join(staged, 'assets'), { recursive: true });
for (const [id, asset] of Object.entries(assets)) {
  const original = await fs.readFile(asset.path);
  let bytes;
  try {
    const previous = await fs.readFile(path.join(root, 'public/data/assets', `${id}.bin`));
    if (Buffer.from(await decryptBytes(key, previous, `asset:${id}`)).equals(original)) bytes = previous;
  } catch { /* A new image or changed key requires fresh encryption. */ }
  await fs.writeFile(path.join(staged, 'assets', `${id}.bin`), bytes || await encryptBytes(key, original, `asset:${id}`));
}
const encrypted = await encryptBytes(key, gzipSync(JSON.stringify(library)), 'library:v1');
const libraryName = `library-${createHash('sha256').update(encrypted).digest('hex').slice(0, 16)}.bin`;
await fs.writeFile(path.join(staged, libraryName), encrypted);
await fs.writeFile(path.join(staged, 'vault.json'), JSON.stringify({ version: 1, id: settings.id, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: KDF_ITERATIONS, salt: settings.salt }, file: libraryName }));
const output = path.join(root, 'public/data');
await fs.rm(output, { recursive: true, force: true });
await fs.rename(staged, output);
await fs.writeFile(path.join(localDir, 'import-report.json'), JSON.stringify({ articles: articles.length, images: Object.keys(assets).length, bytes: Object.values(assets).reduce((n,a) => n+a.size,0), warnings, counts: library.sources, checkedFiles: Object.keys(sourceChecksums).length }, null, 2));
console.log(JSON.stringify({ articles: articles.length, assets: Object.keys(assets).length, encryptedTextMiB: +(encrypted.length/1024**2).toFixed(2), imageMiB: +(Object.values(assets).reduce((n,a)=>n+a.size,0)/1024**2).toFixed(2), unresolvedImages: warnings.length, sources: library.sources.map(s=>[s.name,s.count]) }, null, 2));
console.log('口令只保存在 .private/学习站口令.txt，未写入网站或日志。');
