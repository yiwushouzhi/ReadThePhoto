import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT || 8000;
const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = existsSync(join(HERE, 'public'))
  ? join(HERE, 'public')
  : existsSync(join(HERE, 'dist'))
    ? join(HERE, 'dist')
    : join(HERE, 'build-out');
const DB_PATH = join(process.env.TMPDIR || tmpdir(), 'guanpian-db.json');

let db = { updatedAt: 0, themes: [] };

async function loadDB() {
  try {
    db = JSON.parse(await readFile(DB_PATH, 'utf-8'));
  } catch {
    db = { updatedAt: 0, themes: [] };
  }
  if (!Array.isArray(db.themes)) db.themes = [];
}

async function saveDB() {
  db.updatedAt = Date.now();
  try {
    await mkdir(join(process.env.TMPDIR || tmpdir()), { recursive: true });
    await writeFile(DB_PATH, JSON.stringify(db), 'utf-8');
  } catch (e) {
    console.error('[db] persist failed:', e.message);
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJSON(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, limit = 60 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf-8')) : {});
      } catch {
        resolve(null);
      }
    });
    req.on('error', reject);
  });
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || !extname(rel)) rel = '/index.html';
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR) || !existsSync(filePath)) {
    const fallback = join(PUBLIC_DIR, 'index.html');
    if (!existsSync(fallback)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const html = await readFile(fallback);
    res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
    return res.end(html);
  }
  try {
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
    res.end(data);
  } catch {
    res.writeHead(500);
    res.end('Read error');
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const { pathname } = url;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  // GET /api/meta
  if (pathname === '/api/meta' && req.method === 'GET') {
    return sendJSON(res, 200, { ok: true, updatedAt: db.updatedAt, count: db.themes.length });
  }

  // GET /api/themes | PUT /api/themes
  if (pathname === '/api/themes') {
    if (req.method === 'GET') {
      return sendJSON(res, 200, { updatedAt: db.updatedAt, themes: db.themes });
    }
    if (req.method === 'PUT') {
      const body = await readBody(req);
      if (!body || !Array.isArray(body.themes)) return sendJSON(res, 400, { ok: false, error: 'invalid payload' });
      if ((body.updatedAt || 0) >= db.updatedAt) {
        db.themes = body.themes;
        await saveDB();
        return sendJSON(res, 200, { ok: true, action: 'accepted', updatedAt: db.updatedAt });
      }
      return sendJSON(res, 200, { ok: true, action: 'rejected', updatedAt: db.updatedAt, themes: db.themes });
    }
  }

  // /api/themes/:id
  const match = pathname.match(/^\/api\/themes\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (req.method === 'GET') {
      const t = db.themes.find((x) => x.id === id);
      if (!t) return sendJSON(res, 404, { ok: false });
      return sendJSON(res, 200, t);
    }
    if (req.method === 'PATCH') {
      const theme = await readBody(req);
      if (!theme || typeof theme !== 'object') return sendJSON(res, 400, { ok: false });
      const idx = db.themes.findIndex((x) => x.id === id);
      if (idx >= 0) db.themes[idx] = { ...db.themes[idx], ...theme, id };
      else db.themes.push({ ...theme, id });
      await saveDB();
      return sendJSON(res, 200, { ok: true, updatedAt: db.updatedAt });
    }
    if (req.method === 'DELETE') {
      db.themes = db.themes.filter((x) => x.id !== id);
      await saveDB();
      return sendJSON(res, 200, { ok: true, updatedAt: db.updatedAt });
    }
  }

  if (pathname.startsWith('/api/')) return sendJSON(res, 404, { ok: false });
  return serveStatic(req, res, pathname);
});

await loadDB();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`观片 server listening on 0.0.0.0:${PORT}`);
  console.log(`static: ${PUBLIC_DIR}`);
});
