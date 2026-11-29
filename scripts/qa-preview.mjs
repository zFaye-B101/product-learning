// Local browser checks use an independent key, never the actual learning password.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { deriveKey, encryptBytes, KDF_ITERATIONS } from '../src/crypto.js';
const dir=path.resolve('.local/qa-dist');
const port=Number(process.env.QA_PORT || 4174);
await fs.rm(dir,{recursive:true,force:true});
await fs.cp('dist',dir,{recursive:true});
await fs.rm(path.join(dir,'data'),{recursive:true,force:true});
await fs.mkdir(path.join(dir,'data/assets'),{recursive:true});
const salt=Buffer.alloc(32,7).toString('base64');
const key=await deriveKey('local-ui-check-only-not-production',salt);
const library=await fs.readFile('.local/library.json');
const map=JSON.parse(await fs.readFile('.local/asset-map.json','utf8'));
for(const [id,asset] of Object.entries(map))await fs.writeFile(path.join(dir,'data/assets',`${id}.bin`),await encryptBytes(key,await fs.readFile(asset.path),`asset:${id}`));
await fs.writeFile(path.join(dir,'data/library-qa.bin'),await encryptBytes(key,gzipSync(library),'library:v1'));
await fs.writeFile(path.join(dir,'data/vault.json'),JSON.stringify({version:1,id:'local-ui-check-v1',kdf:{name:'PBKDF2',hash:'SHA-256',iterations:KDF_ITERATIONS,salt},file:'library-qa.bin'}));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    const file=path.resolve(dir,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(dir+path.sep))throw new Error('invalid path');
    const bytes=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log(`QA preview: http://127.0.0.1:${port}/ (independent local-only test key)`));
