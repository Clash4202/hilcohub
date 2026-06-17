// Read-only Outlook sync: surfaces calendar busy/free info so the AI can answer "is X
// free?" without ever creating, editing, or cancelling a calendar event.
//
// MOCKED for now — no Outlook/Microsoft Graph credentials available yet. Each person's
// schedule is generated deterministically from their id, so it's stable across requests.
// Swap point for the real integration: replace the body of fetchAvailability() with a
// Microsoft Graph call (e.g. GET /me/calendarView or /users/{id}/calendar/getSchedule) —
// everything that calls fetchAvailability() stays the same.
import { seededRandom, pick } from './mockRandom.js';

const SLOTS = ['9:00–9:30 AM', '10:00–11:00 AM', '11:30 AM–12:00 PM', '1:00–2:00 PM', '2:30–3:00 PM', '3:30–4:30 PM'];
const SUBJECTS = ['Client call', 'Internal sync', 'Site visit', 'Underwriting review', 'Lender call', 'Team standup', 'Deal review'];

function dayBusy(rand) {
  return SLOTS.filter(() => rand() < 0.4).map(time => ({ time, subject: pick(rand, SUBJECTS) }));
}

export async function fetchAvailability(personId) {
  const rand = seededRandom('outlook:' + personId);
  return {
    today: dayBusy(rand),
    tomorrow: dayBusy(rand),
  };
}
