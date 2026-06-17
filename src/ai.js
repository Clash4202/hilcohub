// The embedded "one model" for ClarityHub.
// Every pipeline is read by the SAME model, so feedback stays consistent firm-wide.
// If ANTHROPIC_API_KEY is set, this calls Claude live. Otherwise it falls back to a
// deterministic rule-based "clarity read" so the app always works (e.g. in a demo).

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = process.env.CLARITY_MODEL || 'claude-haiku-4-5-20251001';

const STATUS_LABEL = { on: 'On track', risk: 'At risk', block: 'Blocked', done: 'Done' };

async function callClaude(system, user) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 400,
      system,
      messages: [{ role: 'user', content: user }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return (data.content || []).map(c => c.text || '').join('').trim();
}

function parseFeedback(text) {
  const out = { status: '', blocker: '', next: '', waiting: '' };
  const map = { 'STATUS': 'status', 'BLOCKER': 'blocker', 'NEXT STEP': 'next', 'NEXT': 'next', 'WAITING ON': 'waiting', 'WAITING': 'waiting' };
  text.split(/\n+/).forEach(line => {
    const m = line.match(/^[\-\*\s]*([A-Za-z][A-Za-z\s]+?)\s*[:\-–]\s*(.+)$/);
    if (m) { const k = map[m[1].trim().toUpperCase()]; if (k) out[k] = m[2].trim(); }
  });
  return out;
}

function scriptedFeedback(item, ownerName) {
  const first = ownerName.split(' ')[0];
  return {
    status:
      item.status === 'on' ? `Progressing in ${item.stage}; no major issues flagged as of ${item.updated}.`
      : item.status === 'risk' ? `At risk in ${item.stage} — ${item.blocker || 'timing pressure'}.`
      : item.status === 'block' ? `Blocked in ${item.stage}: ${item.blocker}.`
      : 'Complete.',
    blocker: item.blocker || 'None',
    next: item.next,
    waiting: item.blocker ? (/(Item #\d+)/.test(item.note) ? item.note : `Action by ${first}`) : 'No one',
  };
}

export async function itemFeedback(item, ownerName, sfRecord = null) {
  const system = `You are ClarityHub, the AI assistant embedded in Hilco Real Estate's internal workflow platform. A teammate is looking at one work item and needs a clear, plain-language read anyone in the office could understand. If Salesforce deal context is provided, use it as read-only background (e.g. deal size, stage, close date) — never suggest writing back to Salesforce. Respond ONLY with these four labeled lines, each under 25 words, professional and direct:
STATUS: <one sentence on where it stands>
BLOCKER: <the blocker or main risk, or "None">
NEXT STEP: <the single most important next action>
WAITING ON: <who or what it's waiting on, or "No one">`;
  const user = `Work item:\n${JSON.stringify({ ...item, owner: ownerName, statusLabel: STATUS_LABEL[item.status] }, null, 2)}\n\nSalesforce deal context (read-only, for reference only):\n${sfRecord ? JSON.stringify(sfRecord, null, 2) : '(no matching Salesforce record)'}`;
  try {
    const text = await callClaude(system, user);
    if (text) {
      const fb = parseFeedback(text);
      if (fb.status || fb.next) return { ...fb, live: true };
    }
  } catch (e) { /* fall through */ }
  return { ...scriptedFeedback(item, ownerName), live: false };
}

export async function askAcross(question, people, items, dependencies = [], salesforceByDeal = {}) {
  const system = `You are ClarityHub, the AI embedded in Hilco Real Estate's workflow platform. You can see every person's work pipeline, the cross-pipeline dependency chains between items, and read-only Salesforce deal context (provided). Answer the question clearly in 2-4 sentences, referencing specific people, items, and blockers where relevant — and when one item depends on or blocks another (even across different people's pipelines), say so explicitly using the dependency list. Salesforce context is for background only — never suggest writing back to Salesforce. Be direct and useful for a busy team.`;
  const user = `Pipelines:\n${JSON.stringify({ people, items }, null, 2)}\n\nCross-pipeline dependencies (item A depends on item B):\n${dependencies.length ? dependencies.map(d => `- ${d.from} depends on ${d.to}`).join('\n') : '(none detected)'}\n\nSalesforce deal context by deal name (read-only):\n${Object.keys(salesforceByDeal).length ? JSON.stringify(salesforceByDeal, null, 2) : '(none available)'}\n\nQuestion: ${question}`;
  try {
    const text = await callClaude(system, user);
    if (text) return { answer: text, live: true };
  } catch (e) { /* fall through */ }
  const flagged = items.filter(i => i.status === 'block' || i.status === 'risk');
  let answer = 'Live model not configured (set ANTHROPIC_API_KEY). Quick read from the data: ' +
    flagged.map(i => `${i.ownerName}'s "${i.title}" is ${STATUS_LABEL[i.status].toLowerCase()} — ${i.blocker || i.next}.`).join(' ');
  if (dependencies.length) {
    answer += ' Cross-pipeline chains: ' + dependencies.map(d => `${d.from} depends on ${d.to}`).join('; ') + '.';
  }
  return { answer, live: false };
}
