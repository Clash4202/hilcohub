// Read-only Salesforce sync: pulls deal/account context into ClarityHub so the AI can
// reference it, but never writes back. ClarityHub sits alongside Salesforce, not on top
// of the deal record.
//
// MOCKED for now — no Salesforce sandbox/API credentials available yet. The mock data
// below is keyed by deal name to line up with the sample Hilco items. To switch to the
// real API later, replace the body of fetchDealRecord() with an actual SOQL query via
// the Salesforce REST API (jsforce or a plain OAuth + fetch client) — everything that
// calls fetchDealRecord() stays the same.

const MOCK_DEALS = {
  'Riverside Portfolio': { sfId: '006Hs00001Riverside', accountName: 'Riverside Industrial Holdings LLC', stageName: 'Negotiation/Review', amount: 42500000, closeDate: '2026-09-30', opportunityOwner: 'Maria Chen' },
  'Market St. Retail': { sfId: '006Hs00001MarketSt', accountName: 'Market Street Retail Partners', stageName: 'Proposal/Price Quote', amount: 11200000, closeDate: '2026-08-15', opportunityOwner: 'Maria Chen' },
  'Northgate Mall': { sfId: '006Hs00001Northgate', accountName: 'Northgate Properties Inc.', stageName: 'Qualification', amount: 28000000, closeDate: '2026-12-01', opportunityOwner: 'Maria Chen' },
  'Eastside Logistics': { sfId: '006Hs00001Eastside', accountName: 'Eastside Logistics Fund II', stageName: 'Value Proposition', amount: 19500000, closeDate: '2026-10-15', opportunityOwner: 'James Okafor' },
  'Harbor Point': { sfId: '006Hs00001Harbor', accountName: 'Harbor Point Towers LLC', stageName: 'Negotiation/Review', amount: 67000000, closeDate: '2026-07-31', opportunityOwner: 'David Kim' },
  'Sunset Plaza': { sfId: '006Hs00001Sunset', accountName: 'Sunset Plaza Holdings', stageName: 'Needs Analysis', amount: 8400000, closeDate: '2026-11-01', opportunityOwner: 'Priya Patel' },
  'Cedar Business Park': { sfId: '006Hs00001Cedar', accountName: 'Cedar Business Park Trust', stageName: 'Qualification', amount: 15300000, closeDate: '2026-12-15', opportunityOwner: 'Tom Walsh' },
};

// Swap point for the real integration: replace this function's body with a SOQL query
// against the live org (e.g. `SELECT Id, Account.Name, StageName, Amount, CloseDate
// FROM Opportunity WHERE Name = :dealName`), keeping the same return shape.
export async function fetchDealRecord(dealName) {
  return MOCK_DEALS[dealName] || null;
}
