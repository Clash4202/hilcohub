// Read-only Box sync: surfaces what documents exist for a deal so the AI can point people
// to them, without ever writing/uploading back to Box.
//
// MOCKED for now — no Box API credentials available yet. File lists are generated
// deterministically from the deal name. Swap point for the real integration: replace the
// body of fetchDealFiles() with a Box API search/list call (e.g. GET /2.0/search?query=...)
// scoped to the firm's deal folder structure — everything that calls fetchDealFiles() stays
// the same.
import { seededRandom, pick } from './mockRandom.js';

const FILE_KINDS = [
  { suffix: 'Offering Memorandum', ext: 'pdf' },
  { suffix: 'Rent Roll', ext: 'xlsx' },
  { suffix: 'Purchase Agreement (draft)', ext: 'docx' },
  { suffix: 'Comps Analysis', ext: 'xlsx' },
  { suffix: 'Site Photos', ext: 'zip' },
  { suffix: 'Title Report', ext: 'pdf' },
  { suffix: 'Lease Abstract', ext: 'docx' },
];
const MODIFIED = ['today', 'yesterday', '2 days ago', '4 days ago', 'last week'];

export async function fetchDealFiles(dealName) {
  if (!dealName) return [];
  const rand = seededRandom('box:' + dealName);
  const count = 2 + Math.floor(rand() * 3);
  const used = new Set();
  const files = [];
  while (files.length < count && used.size < FILE_KINDS.length) {
    const kind = pick(rand, FILE_KINDS);
    if (used.has(kind.suffix)) continue;
    used.add(kind.suffix);
    files.push({
      name: `${dealName} — ${kind.suffix}.${kind.ext}`,
      modified: pick(rand, MODIFIED),
      folder: `Deals/${dealName}/`,
    });
  }
  return files;
}
