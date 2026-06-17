// Seeds clarityhub.db with the Hilco Real Estate sample data used in the prototype.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getDb, DB_PATH } from '../src/db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = getDb();

// Drop and recreate (rather than CREATE TABLE IF NOT EXISTS + DELETE) so schema changes —
// like adding a column — apply cleanly to an existing database on reseed.
db.exec('DROP TABLE IF EXISTS items; DROP TABLE IF EXISTS people; DROP TABLE IF EXISTS teams;');
db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));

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
