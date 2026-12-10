import './build-desk.mjs';
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../dist/desk/', import.meta.url));
const files = new Map();
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff': 'font/woff', '.woff2': 'font/woff2'
};
async function index(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) await index(target);
    else if (entry.isFile() && !entry.name.startsWith('.')) {
      files.set('/' + path.relative(root, target).split(path.sep).join('/'), target);
    }
  }
}
await index(root);
files.set('/', files.get('/index.html'));
const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const filename = files.get(req.url.split('?')[0]);
  if (!filename) { res.writeHead(404).end('File not found'); return; }
  try {
    const body = await readFile(filename);
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'text/plain',
      'Content-Length': body.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(500).end('Unable to read file'); }
});
const port = Number(process.env.PORT || 8000);
server.on('error', e => { console.error('Could not start the desk:', e.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log('Open http://127.0.0.1:' + server.address().port + '/'));

