// Read-only Salesforce sync: pulls deal/account context into ClarityHub so the AI can
// reference it, but never writes back. ClarityHub sits alongside Salesforce, not on top
// of the deal record.
//
// MOCKED for now — no Salesforce sandbox/API credentials available yet. Records are
// generated deterministically from the deal name (same deal name always returns the same
// record) since deals are now freely typed by users rather than a fixed seed list. To
// switch to the real API later, replace the body of fetchDealRecord() with an actual SOQL
// query via the Salesforce REST API (jsforce or a plain OAuth + fetch client) — everything
// that calls fetchDealRecord() stays the same.
import { seededRandom, pick } from './mockRandom.js';

const STAGES = ['Qualification', 'Needs Analysis', 'Value Proposition', 'Proposal/Price Quote', 'Negotiation/Review'];

// Swap point for the real integration: replace this function's body with a SOQL query
// against the live org (e.g. `SELECT Id, Account.Name, StageName, Amount, CloseDate
// FROM Opportunity WHERE Name = :dealName`), keeping the same return shape.
export async function fetchDealRecord(dealName) {
  if (!dealName) return null;
  const rand = seededRandom('sf:' + dealName);
  return {
    sfId: '006Hs' + Math.floor(rand() * 1e8).toString().padStart(8, '0'),
    accountName: `${dealName} Holdings LLC`,
    stageName: pick(rand, STAGES),
    amount: Math.round((2_000_000 + rand() * 65_000_000) / 100000) * 100000,
    closeDate: `2026-${String(7 + Math.floor(rand() * 6)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 27)).padStart(2, '0')}`,
  };
}
