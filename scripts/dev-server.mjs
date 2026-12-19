// Local stand-in for Vercel: serves the static site and runs api/*.js handlers.
//   DATABASE_URL=postgres://user:pw@localhost:5432/argus node scripts/dev-server.mjs 8090
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] || 8090);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream' };

http.createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (path.startsWith('/api/')) {
      const name = path.slice(5).replace(/[^a-z]/g, '');
      const mod = await import(new URL(`../api/${name}.js`, import.meta.url));
      return await mod.default(req, res);
    }
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
    const body = await readFile(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch (e) {
    res.statusCode = e.code === 'ENOENT' || e.code === 'ERR_MODULE_NOT_FOUND' ? 404 : 500;
    res.end(String(e.message));
  }
}).listen(port, () => console.log(`ARGUS dev server on http://localhost:${port}`));
