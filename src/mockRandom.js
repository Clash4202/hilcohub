// A tiny deterministic PRNG so mocked integration data (Salesforce/Box/Outlook) is stable
// across requests for the same key (deal name, person id), without hardcoding every value.
function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

export function seededRandom(key) {
  let state = hashString(String(key)) || 1;
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) / 0x1000000;
  };
}

export function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length)];
}
