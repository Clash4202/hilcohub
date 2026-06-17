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

const teams = [
  ['brk', 'Brokerage', '#2E6FA8'],
  ['val', 'Valuation & Advisory', '#1f9d6b'],
  ['cap', 'Capital Markets', '#8a5cc4'],
  ['int', 'Interns / Capstone', '#c98a17'],
];
const people = [
  ['maria', 'Maria Chen', 'Senior Broker', 'brk', '#2E6FA8'],
  ['james', 'James Okafor', 'Acquisitions Analyst', 'brk', '#3f86c4'],
  ['priya', 'Priya Patel', 'Valuation Lead', 'val', '#1f9d6b'],
  ['tom', 'Tom Walsh', 'Valuation Associate', 'val', '#46b487'],
  ['david', 'David Kim', 'Capital Markets Mgr', 'cap', '#8a5cc4'],
  ['clay', 'Clayton Trevino', 'Summer Intern', 'int', '#c98a17'],
];
// owner, title, deal, stage, status, updated, blocker, next, note
const items = [
  ['maria','Riverside Industrial Portfolio — Disposition','Riverside Portfolio','Analysis','on','2 days ago','','Finalize pricing strategy with valuation team','6-building light-industrial portfolio; targeting institutional buyers.'],
  ['maria','Downtown Retail Center — Listing prep','Market St. Retail','Review','risk','yesterday',"Seller hasn't signed listing agreement; review stalling",'Call seller to confirm terms before Friday','Anchor tenant lease expires in 9 months — affects pricing.'],
  ['maria','Northgate Mall — Buyer outreach','Northgate Mall','Intake','on','today','','Build target buyer list','Early-stage; gauging market appetite.'],
  ['james','Comps & market analysis — Riverside','Riverside Portfolio','Analysis','block','3 days ago','Waiting on rent roll data from property manager','Escalate data request; Maria pricing depends on this','Blocks Maria disposition pricing (Item #1).'],
  ['james','Acquisition model — Eastside Logistics','Eastside Logistics','Analysis','on','yesterday','','Stress-test cap rate assumptions','Underwriting a 220k sf logistics asset.'],
  ['priya','Appraisal — Harbor Point Towers','Harbor Point','Review','on','today','','Internal QC review, then deliver to client','Two-tower mixed-use; income approach complete.'],
  ['priya','Valuation — Sunset Plaza','Sunset Plaza','Analysis','risk','4 days ago','Limited recent comps in submarket; confidence lower',"Pull Tom's market rent study before concluding value",'Depends on Tom study (Item #8).'],
  ['tom','Market rent study — Sunset Plaza','Sunset Plaza','Intake','on','yesterday','','Gather lease comps from CoStar','Feeds Priya valuation (Item #7).'],
  ['tom','BOV — Cedar Business Park','Cedar Business Park','Analysis','block','5 days ago','No site access granted yet for inspection','Coordinate with broker for property access','Broker opinion of value due to lender.'],
  ['david','Debt financing — Eastside Logistics','Eastside Logistics','Analysis','on','2 days ago','','Circulate term sheets to 3 lenders','Pairs with James acquisition model (Item #5).'],
  ['david','Refinance package — Harbor Point','Harbor Point','Review','risk','3 days ago','Rate lock window closing; lender needs final appraisal','Confirm appraisal delivery date with Priya','Tied to Priya appraisal (Item #6).'],
  ['clay','Company performance analysis (capstone)','Capstone','Analysis','on','today','','Finish financial-health assessment section','Intern capstone project.'],
  ['clay','ClarityHub prototype build','Capstone','Review','on','today','','Demo to execs and gather feedback','This platform.'],
];

const insTeam = db.prepare('INSERT INTO teams (id,name,color) VALUES (?,?,?)');
const insPerson = db.prepare('INSERT INTO people (id,name,role,team,color) VALUES (?,?,?,?,?)');
const insItem = db.prepare('INSERT INTO items (owner,title,deal,stage,status,updated,blocker,next,note) VALUES (?,?,?,?,?,?,?,?,?)');

db.exec('BEGIN');
teams.forEach(t => insTeam.run(...t));
people.forEach(p => insPerson.run(...p));
items.forEach(i => insItem.run(...i));
db.exec('COMMIT');

console.log(`Seeded ${teams.length} teams, ${people.length} people, ${items.length} items.`);
console.log(`Database: ${DB_PATH}`);
db.close();
