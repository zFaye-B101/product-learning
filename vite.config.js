import { defineConfig } from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true, fs: { strict: true } },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  build: { sourcemap: false, chunkSizeWarningLimit: 1200 },
  plugins: [{ name: 'loopback-local-preview', configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url !== '/__local_library' && !req.url?.startsWith('/__local_asset/')) return next();
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) { res.statusCode = 403; return res.end(); }
      try {
        res.setHeader('Cache-Control', 'no-store');
        if (req.url === '/__local_library') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          return res.end(await fs.readFile(path.resolve('.local/library.json')));
        }
        const id = req.url.slice('/__local_asset/'.length);
        if (!/^[a-f0-9]{32}$/.test(id)) { res.statusCode = 404; return res.end(); }
        const map = JSON.parse(await fs.readFile(path.resolve('.local/asset-map.json'), 'utf8'));
        if (!map[id]) { res.statusCode = 404; return res.end(); }
        res.setHeader('Content-Type', map[id].mime);
        return res.end(await fs.readFile(map[id].path));
      } catch { res.statusCode = 503; return res.end('请先运行 npm run prepare:content'); }
    });
  }}],
});
