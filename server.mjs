// Runs the software on this computer without the Netlify tool: node server.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

process.loadEnvFile('.env');
const { default: api } = await import('./app/api/api.mjs');
const { default: cleanup } = await import('./app/api/cleanup.mjs');
// move bills older than 90 days to the archive: at start, then once a day
const archive = () => cleanup().catch(e => console.error('Archiving failed: ' + e.message));
archive(); setInterval(archive, 24 * 60 * 60 * 1000);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:8888');
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const reply = await api(new Request(url, {
        method: req.method, headers: req.headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      }));
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      return res.end(Buffer.from(await reply.arrayBuffer()));
    }
    const name = url.pathname === '/' ? 'index.html' : normalize(url.pathname);
    const file = await readFile(join('dist', name));
    res.writeHead(200, { 'content-type': types[extname(name)] || 'application/octet-stream' });
    res.end(file);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(e);
    res.writeHead(e.code === 'ENOENT' ? 404 : 500);
    res.end('Error');
  }
}).listen(8888, 'localhost', () => console.log('Ready: open http://localhost:8888'));
