import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { deriveKey, decryptBytes } from '../src/crypto.js';

const root=process.cwd(), output=path.resolve(process.argv[2] || 'dist');
const shared=path.resolve(process.env.SHARED_ROOT || '../shared');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const password=(await fs.readFile('.private/学习站口令.txt','utf8')).trim();
const settings=JSON.parse(await fs.readFile('.private/vault-settings.json','utf8'));
const vault=JSON.parse(await fs.readFile(path.join(output,'data/vault.json'),'utf8'));
assert.deepEqual(Object.keys(vault).sort(),['file','id','kdf','version']);
assert.match(vault.file,/^library-[a-f0-9]{16}\.bin$/);
assert.equal(vault.kdf.iterations,600000);
assert.equal(vault.id,settings.id);
const key=await deriveKey(password,vault.kdf.salt,vault.kdf.iterations);
const encrypted=await fs.readFile(path.join(output,'data',vault.file));
const library=JSON.parse(gunzipSync(await decryptBytes(key,encrypted,'library:v1')));
const original=await fs.readFile('.local/library.json','utf8');
assert.equal(JSON.stringify(library),original,'发布资料与导入资料不一致');
const map=JSON.parse(await fs.readFile('.local/asset-map.json','utf8'));
const nonces=new Set([encrypted.subarray(0,12).toString('hex')]);
for(const [id,asset] of Object.entries(map)) {
  const bytes=await fs.readFile(path.join(output,'data/assets',`${id}.bin`));
  const nonce=bytes.subarray(0,12).toString('hex');
  assert(!nonces.has(nonce),'AES-GCM nonce 不得重用');nonces.add(nonce);
  assert.equal(hash(await decryptBytes(key,bytes,`asset:${id}`)),hash(await fs.readFile(asset.path)),`配图解密失败：${id}`);
}
const checksums=JSON.parse(await fs.readFile('.local/source-checksums.json','utf8'));
for(const [relative,digest] of Object.entries(checksums)) assert.equal(hash(await fs.readFile(path.join(shared,relative))),digest,`原始资料被改动：${relative}`);
async function walk(dir){const files=[];for(const entry of await fs.readdir(dir,{withFileTypes:true})){assert(!entry.isSymbolicLink(),'发布包不能含符号链接');const full=path.join(dir,entry.name);if(entry.isDirectory())files.push(...await walk(full));else files.push(full);}return files;}
const files=await walk(output), texts=[];
for(const file of files){
  const rel=path.relative(output,file);
  assert(!/(^|\/)(\.private|\.local|node_modules)(\/|$)|\.map$/.test(rel),`不能发布：${rel}`);
  const bytes=await fs.readFile(file);
  assert(!bytes.includes(Buffer.from(password)),`发布包包含学习口令：${rel}`);
  assert(!bytes.includes(Buffer.from(settings.assetSecret)),`发布包包含私有密钥：${rel}`);
  if(rel.startsWith('data/')) assert(rel==='data/vault.json'||rel===`data/${vault.file}`||/^data\/assets\/[a-f0-9]{32}\.bin$/.test(rel),`资料目录存在额外文件：${rel}`);
  else if(/\.(js|css|html|json|txt)$/.test(rel))texts.push(bytes.toString('utf8'));
}
const publicText=texts.join('\n');
assert(!publicText.includes('/Users/'),'发布包包含本机绝对路径');
assert(!publicText.includes('__local_library')&&!publicText.includes('__local_asset'),'生产包包含本地预览入口');
for(const article of library.articles){if(article.text.length<200)continue;const sentinel=article.text.slice(80,200);assert(!publicText.includes(sentinel),`发布包包含正文明文：${article.id}`);}
const ids=new Set(library.articles.map(a=>a.id));
assert.equal(ids.size,library.articles.length);
for(const track of library.curriculum)for(const stage of track.stages)for(const id of stage.readings)assert(ids.has(id),`路线链接无效：${id}`);
for(const article of library.articles)for(const match of article.markdown.matchAll(/asset:([a-f0-9]{32})/g))assert(map[match[1]],`缺少配图：${match[1]}`);
console.log(JSON.stringify({result:'PASS',articles:library.articles.length,assetsVerified:Object.keys(map).length,originalFilesUnchanged:Object.keys(checksums).length,productionFiles:files.length,plaintextLeaks:0,duplicateNonces:0},null,2));
