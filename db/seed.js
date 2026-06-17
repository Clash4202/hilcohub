// Seeds clarityhub.db with the Hilco Real Estate sample data used in the prototype.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getDb, DB_PATH } from '../src/db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = getDb();

db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
db.exec('DELETE FROM items; DELETE FROM people; DELETE FROM teams;');
// Reset the items autoincrement counter so item ids restart at 1 on every reseed —
// item notes reference fixed ids like "Item #1", which must match across reseeds.
db.exec("DELETE FROM sqlite_sequence WHERE name='items'");

// Only teams are seeded — people and items start empty so a real office can add their own
// people from the login screen ("+ Add yourself") and build their own pipelines from there.
const teams = [
  ['brk', 'Brokerage', '#2E6FA8'],
  ['val', 'Valuation & Advisory', '#1f9d6b'],
  ['cap', 'Capital Markets', '#8a5cc4'],
  ['int', 'Interns / Capstone', '#c98a17'],
];

const insTeam = db.prepare('INSERT INTO teams (id,name,color) VALUES (?,?,?)');

db.exec('BEGIN');
teams.forEach(t => insTeam.run(...t));
db.exec('COMMIT');

console.log(`Seeded ${teams.length} teams. No people or items — add yourself from the login screen.`);
console.log(`Database: ${DB_PATH}`);
db.close();
