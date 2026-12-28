// Hilfen zum Lesen von Zauberlisten aus Beschreibungen (@UUID-Verweise), gemeinsam für l1-extras und focus-spells. Rein.
export const TRADITION_KEYS = ['arcane', 'divine', 'occult', 'primal'];
export const RANK_WORDS = {1: '1st', 2: '2nd', 3: '3rd'};

// Beschreibung in Text mit «uuid»-Marken umwandeln.
export function marked(html) {
  return String(html ?? '')
    .replace(/@UUID\[([^\]]+)\](\{[^}]*\})?/g, ' «$1» ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}
export const uuidsIn = text => [...String(text).matchAll(/«([^»]+)»/g)].map(m => m[1]);
export const run = text => (text.match(/^(?:[\s,;]|«[^»]+»|\bor\b)+/)?.[0] ?? '');
// Folge von Verweisen direkt nach einer Marke (z. B. "cantrips:").
export function after(text, label) {
  const m = new RegExp(`${label}\\s*:?\\s*(?=«)`, 'i').exec(text);
  if (!m) return [];
  return uuidsIn(run(text.slice(m.index + m[0].length)));
}

