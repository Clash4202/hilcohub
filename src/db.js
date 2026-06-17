import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DB_PATH = process.env.CLARITY_DB || join(__dirname, '..', 'clarityhub.db');

// Uses Node's built-in SQLite (Node >= 22.5, run with --experimental-sqlite).
// No native compilation required — portable across machines.
export function getDb() {
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}
