import express from 'express';
import cors from 'cors';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'db.json');

// Default seed if db.json doesn't exist
const defaultDB = {
  updatedAt: Date.now(),
  themes: [],
};

async function loadDB() {
  if (!existsSync(DB_PATH)) {
    await writeFile(DB_PATH, JSON.stringify(defaultDB, null, 2), 'utf-8');
    return { ...defaultDB };
  }
  try {
    const raw = await readFile(DB_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { ...defaultDB };
  }
}

let db = await loadDB();

async function saveDB() {
  db.updatedAt = Date.now();
  await writeFile(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));

const PORT = process.env.PORT || 4000;

// GET /api/themes?since=<timestamp>
// Returns themes + server updatedAt for conflict resolution
app.get('/api/themes', (_req, res) => {
  res.json({ updatedAt: db.updatedAt, themes: db.themes });
});

// PUT /api/themes  —  full replace with client-provided data
// Body: { updatedAt: number, themes: [...] }
// Server accepts if client updatedAt >= server updatedAt (no stale overwrites)
app.put('/api/themes', (req, res) => {
  const client = req.body;
  if (!client || !Array.isArray(client.themes)) {
    return res.status(400).json({ ok: false, error: 'Invalid payload' });
  }
  // Conflict resolution: prefer whichever is newer
  if ((client.updatedAt || 0) >= db.updatedAt) {
    db.themes = client.themes;
    saveDB();
    return res.json({ ok: true, updatedAt: db.updatedAt, action: 'accepted' });
  }
  // Server has newer data — send it back, don't overwrite
  return res.json({ ok: true, updatedAt: db.updatedAt, action: 'rejected', themes: db.themes });
});

// PATCH /api/themes/:id —  update or insert a single theme
// Body: the full theme object including all photos/notes/scores
app.patch('/api/themes/:id', (req, res) => {
  const id = req.params.id;
  const theme = req.body;
  if (!theme || typeof theme !== 'object') return res.status(400).json({ ok: false });
  const idx = db.themes.findIndex(t => t.id === id);
  if (idx >= 0) db.themes[idx] = theme;
  else db.themes.push(theme);
  saveDB();
  res.json({ ok: true, updatedAt: db.updatedAt });
});

// DELETE /api/themes/:id
app.delete('/api/themes/:id', (req, res) => {
  const id = req.params.id;
  db.themes = db.themes.filter(t => t.id !== id);
  saveDB();
  res.json({ ok: true, updatedAt: db.updatedAt });
});

// GET /api/meta —  simple health + last-updated
app.get('/api/meta', (_req, res) => {
  res.json({ ok: true, updatedAt: db.updatedAt, count: db.themes.length });
});

// Serve a minimal status page at root
app.get('/', (_req, res) => {
  res.send(`<pre>
观片 · Guanpian Sync Server
GET  /api/themes     — 获取全部主题
PUT  /api/themes     — 全量覆盖上传
GET  /api/themes/:id — 获取单个主题
PATCH/api/themes/:id — 更新/新增一个主题
DEL  /api/themes/:id — 删除主题
GET  /api/meta       — 健康检查
</pre>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n📡 Guanpian sync server: http://localhost:${PORT}`);
  console.log(`   data stored at ${DB_PATH}\n`);
});
