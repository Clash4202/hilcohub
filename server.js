import express from 'express';
import session from 'express-session';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';
import { getDb, DB_PATH } from './src/db.js';
import { itemFeedback, askAcross, askEverything } from './src/ai.js';
import { fetchDealRecord } from './src/salesforce.js';
import { fetchDealFiles } from './src/box.js';
import { fetchAvailability } from './src/outlook.js';
import { hashPassword, verifyPassword } from './src/auth.js';

const PERSON_COLS = 'id,name,email,role,team,color'; // never select password_hash into a client-facing response

const __dirname = dirname(fileURLToPath(import.meta.url));

if (!existsSync(DB_PATH)) {
  console.error('\nNo database found. Run:  npm run seed\n');
  process.exit(1);
}

const db = getDb();
const app = express();
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'clarityhub-dev-secret-do-not-use-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(express.static(join(__dirname, 'public')));

// Per-person login with a real password (scrypt-hashed, never sent back to the client).
// The session cookie is what enforces edit ownership afterward.
function requireAuth(req, res, next) {
  if (!req.session.personId) return res.status(401).json({ error: 'not logged in' });
  next();
}

app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  const p = db.prepare('SELECT * FROM people WHERE email = ?').get((email || '').trim().toLowerCase());
  if (!p || !verifyPassword(password || '', p.password_hash)) {
    return res.status(401).json({ error: 'incorrect email or password' });
  }
  req.session.personId = p.id;
  const { password_hash, ...safe } = p;
  res.json(safe);
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', (req, res) => {
  const p = req.session.personId && db.prepare(`SELECT ${PERSON_COLS} FROM people WHERE id = ?`).get(req.session.personId);
  if (!p) return res.status(401).json({ error: 'not logged in' });
  res.json(p);
});

// --- Read APIs ---
app.get('/api/teams', (req, res) => res.json(db.prepare('SELECT * FROM teams').all()));
app.get('/api/people', (req, res) => res.json(db.prepare(`SELECT ${PERSON_COLS} FROM people`).all()));

const PERSON_COLORS = ['#2E6FA8', '#1f9d6b', '#8a5cc4', '#c98a17', '#d24b4b', '#3a6ea5', '#46b487', '#a85c9c'];

app.post('/api/people', (req, res) => {
  const b = req.body || {};
  const name = (b.name || '').trim();
  const email = (b.email || '').trim().toLowerCase();
  const team = b.team;
  const password = b.password || '';
  if (!name) return res.status(400).json({ error: 'name required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'valid email required' });
  if (password.length < 4) return res.status(400).json({ error: 'password must be at least 4 characters' });
  if (!db.prepare('SELECT id FROM teams WHERE id = ?').get(team)) return res.status(400).json({ error: 'unknown team' });
  if (db.prepare('SELECT id FROM people WHERE email = ?').get(email)) return res.status(400).json({ error: 'an account with that email already exists' });

  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'person';
  let id = slug, n = 2;
  while (db.prepare('SELECT id FROM people WHERE id = ?').get(id)) id = `${slug}-${n++}`;

  const count = db.prepare('SELECT COUNT(*) AS n FROM people').get().n;
  const color = PERSON_COLORS[count % PERSON_COLORS.length];

  db.prepare('INSERT INTO people (id,name,email,role,team,color,password_hash) VALUES (?,?,?,?,?,?,?)')
    .run(id, name, email, b.role || 'Team member', team, color, hashPassword(password));
  const created = db.prepare(`SELECT ${PERSON_COLS} FROM people WHERE id = ?`).get(id);
  broadcast('people-changed', {});
  res.status(201).json(created);
});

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

// --- Live updates (Server-Sent Events) ---
// Every connected browser gets a push the moment any item changes, so the board stays
// current without polling or a websocket dependency.
const sseClients = new Set();

app.get('/api/events', (req, res) => {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.write('retry: 2000\n\n');
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) client.write(msg);
}

// --- Write APIs (it's a real database) ---
// Items are always created/edited as the logged-in person — owner is never taken from the
// client, so one person can't write into another person's pipeline.
app.post('/api/items', requireAuth, (req, res) => {
  const b = req.body || {};
  const info = db.prepare(`INSERT INTO items (owner,title,deal,stage,status,updated,blocker,next,note)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(
    req.session.personId, b.title, b.deal || '', b.stage || 'Intake', b.status || 'on',
    b.updated || 'just now', b.blocker || '', b.next || '', b.note || '');
  const created = db.prepare('SELECT * FROM items WHERE id = ?').get(info.lastInsertRowid);
  broadcast('item-changed', { id: created.id });
  res.status(201).json(created);
});

app.patch('/api/items/:id', requireAuth, (req, res) => {
  const cur = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'not found' });
  if (cur.owner !== req.session.personId) return res.status(403).json({ error: 'not your item' });
  const m = { ...cur, ...req.body, owner: cur.owner };
  db.prepare(`UPDATE items SET owner=?,title=?,deal=?,stage=?,status=?,updated=?,blocker=?,next=?,note=? WHERE id=?`)
    .run(m.owner, m.title, m.deal, m.stage, m.status, m.updated, m.blocker, m.next, m.note, m.id);
  broadcast('item-changed', { id: Number(req.params.id) });
  res.json(db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id));
});

app.delete('/api/items/:id', requireAuth, (req, res) => {
  const cur = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'not found' });
  if (cur.owner !== req.session.personId) return res.status(403).json({ error: 'not your item' });
  db.prepare('DELETE FROM items WHERE id = ?').run(req.params.id);
  broadcast('item-changed', { id: Number(req.params.id), deleted: true });
  res.json({ ok: true });
});

// --- Salesforce (read-only) ---
app.get('/api/items/:id/salesforce', async (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });
  res.json(await fetchDealRecord(item.deal));
});

// --- AI APIs (one model, every pipeline) ---
app.post('/api/items/:id/feedback', async (req, res) => {
  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });
  const owner = db.prepare(`SELECT ${PERSON_COLS} FROM people WHERE id = ?`).get(item.owner);
  const sfRecord = await fetchDealRecord(item.deal);
  res.json(await itemFeedback(item, owner ? owner.name : item.owner, sfRecord));
});

app.post('/api/ask', async (req, res) => {
  const q = (req.body && req.body.question || '').trim();
  if (!q) return res.status(400).json({ error: 'question required' });
  const people = db.prepare('SELECT id,name,role,team FROM people').all();
  const rows = db.prepare('SELECT * FROM items').all();
  const byId = Object.fromEntries(people.map(p => [p.id, p.name]));
  const items = rows.map(i => ({ ...i, ownerName: byId[i.owner] || i.owner }));
  const deals = [...new Set(items.map(i => i.deal).filter(Boolean))];
  const sfByDeal = Object.fromEntries(
    (await Promise.all(deals.map(async d => [d, await fetchDealRecord(d)]))).filter(([, r]) => r)
  );
  res.json(await askAcross(q, people, items, buildDependencies(items), sfByDeal));
});

// --- Ask Everything: HilcoHub + Salesforce + Box + Outlook in one chat ---
app.post('/api/everything/ask', async (req, res) => {
  const q = (req.body && req.body.question || '').trim();
  if (!q) return res.status(400).json({ error: 'question required' });
  const people = db.prepare('SELECT id,name,role,team FROM people').all();
  const rows = db.prepare('SELECT * FROM items').all();
  const byId = Object.fromEntries(people.map(p => [p.id, p.name]));
  const items = rows.map(i => ({ ...i, ownerName: byId[i.owner] || i.owner }));
  const deals = [...new Set(items.map(i => i.deal).filter(Boolean))];

  const [sfPairs, boxPairs, outlookPairs] = await Promise.all([
    Promise.all(deals.map(async d => [d, await fetchDealRecord(d)])),
    Promise.all(deals.map(async d => [d, await fetchDealFiles(d)])),
    Promise.all(people.map(async p => [p.id, await fetchAvailability(p.id)])),
  ]);
  const salesforceByDeal = Object.fromEntries(sfPairs.filter(([, r]) => r));
  const boxByDeal = Object.fromEntries(boxPairs.filter(([, files]) => files.length));
  const outlookByPerson = Object.fromEntries(outlookPairs);

  res.json(await askEverything(q, {
    people, items, dependencies: buildDependencies(items), salesforceByDeal, boxByDeal, outlookByPerson,
  }));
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
  console.log(`\n  HilcoHub running → http://localhost:${PORT}`);
  console.log(`  Embedded AI: ${live}\n`);
});
