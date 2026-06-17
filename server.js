import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import { getDb, DB_PATH } from './src/db.js';
import { itemFeedback, askAcross } from './src/ai.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

if (!existsSync(DB_PATH)) {
  console.error('\nNo database found. Run:  npm run seed\n');
  process.exit(1);
}

const db = getDb();
const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, 'public')));

// --- Read APIs ---
app.get('/api/teams', (req, res) => res.json(db.prepare('SELECT * FROM teams').all()));
app.get('/api/people', (req, res) => res.json(db.prepare('SELECT * FROM people').all()));

app.get('/api/items', (req, res) => {
  let sql = 'SELECT * FROM items', clauses = [], params = [];
  if (req.query.owner) { clauses.push('owner = ?'); params.push(req.query.owner); }
  if (req.query.status) { clauses.push('status = ?'); params.push(req.query.status); }
  if (clauses.length) sql += ' WHERE ' + clauses.join(' AND ');
  sql += ' ORDER BY id';
  res.json(db.prepare(sql).all(...params));
});

app.get('/api/items/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });
  res.json(item);
});

// --- Write APIs (it's a real database) ---
app.post('/api/items', (req, res) => {
  const b = req.body || {};
  const info = db.prepare(`INSERT INTO items (owner,title,deal,stage,status,updated,blocker,next,note)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(
    b.owner, b.title, b.deal || '', b.stage || 'Intake', b.status || 'on',
    b.updated || 'just now', b.blocker || '', b.next || '', b.note || '');
  res.status(201).json(db.prepare('SELECT * FROM items WHERE id = ?').get(info.lastInsertRowid));
});

app.patch('/api/items/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'not found' });
  const m = { ...cur, ...req.body };
  db.prepare(`UPDATE items SET owner=?,title=?,deal=?,stage=?,status=?,updated=?,blocker=?,next=?,note=? WHERE id=?`)
    .run(m.owner, m.title, m.deal, m.stage, m.status, m.updated, m.blocker, m.next, m.note, m.id);
  res.json(db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id));
});

// --- AI APIs (one model, every pipeline) ---
app.post('/api/items/:id/feedback', async (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });
  const owner = db.prepare('SELECT * FROM people WHERE id = ?').get(item.owner);
  res.json(await itemFeedback(item, owner ? owner.name : item.owner));
});

app.post('/api/ask', async (req, res) => {
  const q = (req.body && req.body.question || '').trim();
  if (!q) return res.status(400).json({ error: 'question required' });
  const people = db.prepare('SELECT id,name,role,team FROM people').all();
  const rows = db.prepare('SELECT * FROM items').all();
  const byId = Object.fromEntries(people.map(p => [p.id, p.name]));
  const items = rows.map(i => ({ ...i, ownerName: byId[i.owner] || i.owner }));
  res.json(await askAcross(q, people, items, buildDependencies(items)));
});

// Cross-pipeline dependency chains, derived from "Item #N" references in each item's note.
function buildDependencies(items) {
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const deps = [];
  for (const item of items) {
    const refs = [...item.note.matchAll(/Item #(\d+)/g)].map(m => Number(m[1]));
    for (const refId of refs) {
      const target = byId[refId];
      if (!target) continue;
      deps.push({
        from: `${item.ownerName}'s "${item.title}" (#${item.id})`,
        to: `${target.ownerName}'s "${target.title}" (#${target.id})`,
      });
    }
  }
  return deps;
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  const live = process.env.ANTHROPIC_API_KEY ? 'LIVE (Claude)' : 'fallback (no API key)';
  console.log(`\n  ClarityHub running → http://localhost:${PORT}`);
  console.log(`  Embedded AI: ${live}\n`);
});
