// Fokuszauber und von der Unterklasse gewährte Zauber, die PF2e 8.7.2 nicht selbst anlegt (am Testserver geprüft, 28.12.2026):
// Blutlinien, Schulen und Domänen haben keine GrantItem-Regeln für Zauber, die Listen stehen nur in den Beschreibungen
// (Domänen im Journal "Domains", hier als Tabelle in domain-spells.mjs). Rein, kein Foundry-Aufruf.
import {marked, uuidsIn, after, TRADITION_KEYS} from './spell-text.mjs';
import {domainSpells, domainKey} from './domain-spells.mjs';
import {LESSON_HEXES} from './focus-choices.mjs';

// Englisch "2nd:", deutsche Beschreibungen (Welt von Jules) "2.:". Der Text kommt aus dem Bogen und kann übersetzt sein.
const ORDINAL=r=>`(?<!\\d)(?:${r}${r===1?'st':r===2?'nd':r===3?'rd':'th'}|${r}\\.)`;
export const ORDINAL_LABEL = ORDINAL;
const firstUuid = (text, label) => after(text, label)[0] ?? null;

// Fokuszauber der Unterklasse: {initial, advanced, greater} (Blutlinie "Bloodline Spells initial: ... advanced: ... greater: ...").
export function parseFocus(html) {
  const text = marked(html), at = text.search(/\b(?:Bloodline|Mystery|Revelation|Domain|School|Order) Spells\b|Blutlinienzauber|Schulenzauber|Domänenzauber|Offenbarungszauber/);
  const seg = at >= 0 ? text.slice(at) : text;
  return {initial: firstUuid(seg, '(?:initial|Grundlagenzauber|Grundlegend|Anfangszauber)'), advanced: firstUuid(seg, '(?:advanced|Vertiefter Zauber|Vertieft|Verbesserter Zauber)'), greater: firstUuid(seg, '(?:greater|Mächtiger Zauber)')};
}

// Gewährte Zauber der Blutlinie nach Rang (0 = Zaubertrick): {0: [uuid], 1: [uuid], ...}. Steht an einem Rang "variable" oder "see ...",
// fehlt der Rang (abhängig von der Wahl, z. B. Elementar, Drache, Dschinn): der Aufrufer meldet ihn statt zu raten.
export function parseGranted(html) {
  const text = marked(html), start = text.search(/Sorcerous Gifts|Granted Spells|Verliehene Zauber/), end = text.search(/Bloodline Spells|Blutlinienzauber/);
  if (start < 0) return {};
  const seg = text.slice(start, end > start ? end : undefined), out = {};
  const c = after(seg, '(?:cantrip|Zaubertrick)'); if (c.length) out[0] = c;
  for (let r = 1; r <= 9; r++) { const u = after(seg, ORDINAL(r)); if (u.length) out[r] = u; }
  return out;
}

// Tradition aus der Beschreibung ("Tradition primal" oder "Spell List primal"); null, wenn die Wahl (Drachenahn) sie erst festlegt.
export function parseTradition(html) {
  const DE = {arkan: 'arcane', göttlich: 'divine', okkult: 'occult', natur: 'primal'};
  const m = /(?:Tradition|Spell List)\s+([\wäöüß]+)/i.exec(marked(html));
  const key = m ? (DE[m[1].toLowerCase()] ?? m[1].toLowerCase()) : null;
  return key && TRADITION_KEYS.includes(key) ? key : null;
}

// Lore-Fertigkeiten einer Apparition ("Apparition Skill(s) Fortune-Telling Lore, Mountain Lore Apparition Spells ...").
export function parseApparitionLores(html) {
  const m = /Apparition Skills?\s+(.+?)\s+Apparition Spells/.exec(marked(html));
  if (!m) return [];
  return [...new Set(m[1].split(',').map(s => s.trim()).filter(s => /\bLore$/.test(s)))];
}
export const loreItemData = name => ({name, type: 'lore', img: 'systems/pf2e/icons/default-icons/lore.svg', system: {proficient: {value: 1}}});

// Einzelner Zauber hinter einem Label ("Order Spell <uuid>" beim Druiden, "Conflux Spell <uuid>" beim Magus).
export const ORDER_LABEL = '(?:Order Spell|Ordenszauber)';
export const labelledSpell = (html, label) => after(marked(html), label)[0] ?? null;
// Zauber, die das Talent mit dem Slug nur zur Wahl stellt (der Spieler entscheidet, das Modul rät nicht).
export const FOCUS_CHOICE_FEATS = ['basic-lesson', 'greater-lesson', 'major-lesson'];
const COUNTER_PERFORMANCE = 'Compendium.pf2e.spells-srd.Item.WILXkjU5Yq3yw10r';
export const COURAGEOUS_ANTHEM = 'Compendium.pf2e.spells-srd.Item.IAjvwqgiDr3qGYxY';
export {COUNTER_PERFORMANCE};
const tagOf = (items, tag) => (items ?? []).find(i => (i?.system?.traits?.otherTags ?? []).includes(tag)) ?? null;
const slugOfItem = i => i?.system?.slug ?? String(i?.name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const descOf = i => i?.system?.description?.value ?? '';
// Domäne einer Talentwahl (Domain Initiate: Auswahl "domainInitiate"), als Domänen-Slug. PF2e 8.7.2 speichert die Wahl im Regelelement
// (`system.rules[ChoiceSet].selection`); `flags.pf2e.rulesSelections` gibt es nur am vorbereiteten Item, nicht in der Quelle (am Testserver geprüft).
export function domainOf(feat) {
  const rule = (feat?.system?.rules ?? []).find(r => r?.key === 'ChoiceSet' && /domain/i.test(String(r.flag ?? '')) && typeof r.selection === 'string');
  if (rule) return domainKey(rule.selection.split('.').pop());
  const sel = feat?.flags?.pf2e?.rulesSelections ?? feat?.flags?.system?.rulesSelections ?? {};
  for (const [k, v] of Object.entries(sel)) if (/domain/i.test(k) && typeof v === 'string') return domainKey(v.split('.').pop());
  return null;
}

// Fokuszauber, die der Charakter nach seinen Merkmalen und Talenten haben soll.
// items: Quellen der Items (toObject). planned: Slugs von Talenten, die mit der Stufe dazukommen (Plan), noch nicht auf dem Bogen.
// Rückgabe {spells:[{uuid, source, rank:'initial'|'advanced'|'greater', tradition|null}], notes:[{code, ...}]}.
export function focusWanted({classSlug, items = [], planned = []} = {}) {
  const feats = items.filter(i => i?.type === 'feat');
  const slugs = new Set([...feats.map(slugOfItem), ...planned]);
  const spells = [], notes = [];
  const take = (uuid, source, rank, tradition = null) => { if (uuid) spells.push({uuid, source, rank, tradition}); else notes.push({code: 'focus-spell-unresolved', source, rank}); };
  if (classSlug === 'sorcerer') {
    const b = tagOf(items, 'sorcerer-bloodline');
    if (!b) notes.push({code: 'bloodline-missing'});
    else {
      const f = parseFocus(descOf(b)), tr = parseTradition(descOf(b));
      take(f.initial, b.name, 'initial', tr);
      if (slugs.has('advanced-bloodline')) take(f.advanced, b.name, 'advanced', tr);
      if (slugs.has('greater-bloodline')) take(f.greater, b.name, 'greater', tr);
    }
  } else if (classSlug === 'wizard') {
    const s = tagOf(items, 'wizard-arcane-school');
    if (!s) notes.push({code: 'school-missing'});
    else {
      const f = parseFocus(descOf(s)), p = f.initial ? f : {initial: firstUuid(marked(descOf(s)), 'initial'), advanced: firstUuid(marked(descOf(s)), 'advanced')};
      take(p.initial, s.name, 'initial', 'arcane');
      if (slugs.has('advanced-school-spell')) take(p.advanced, s.name, 'advanced', 'arcane');
    }
  } else if (classSlug === 'oracle') {
    const m = tagOf(items, 'oracle-mystery');
    if (!m) notes.push({code: 'mystery-missing'});
    else {
      const f = parseFocus(descOf(m));
      take(f.initial, m.name, 'initial', 'divine');
      if (slugs.has('advanced-revelation')) take(f.advanced, m.name, 'advanced', 'divine');
      if (slugs.has('greater-revelation')) take(f.greater, m.name, 'greater', 'divine');
    }
  } else if (classSlug === 'druid') {
    const o = tagOf(items, 'druid-order');
    if (!o) notes.push({code: 'order-missing'}); else take(labelledSpell(descOf(o), ORDER_LABEL), o.name, 'initial', 'primal');
  } else if (classSlug === 'magus') {
    const h = tagOf(items, 'magus-hybrid-study');
    if (!h) notes.push({code: 'study-missing'}); else take(labelledSpell(descOf(h), 'Conflux Spell'), h.name, 'initial', 'arcane');
  } else if (classSlug === 'witch') {
    // Lektionen liegen nach der Wahl am Bogen; ihr Hex-Zauber wird nachgetragen, sobald der nächste Aufstieg läuft.
    for (const l of items.filter(i => (i?.system?.traits?.otherTags ?? []).includes('witch-lesson'))) {
      const uuid = LESSON_HEXES[slugOfItem(l)];
      if (uuid) spells.push({uuid, source: l.name, rank: 'lesson', tradition: null});
    }
  } else if (classSlug === 'bard') {
    take(COUNTER_PERFORMANCE, 'composition-spells', 'initial', 'occult');
  } else if (classSlug === 'cleric') {
    const domains = [...new Set(feats.filter(f => ['domain-initiate', 'expanded-domain-initiate'].includes(slugOfItem(f))).map(domainOf).filter(Boolean))];
    for (const d of domains) { const e = domainSpells(d); if (e) take(e.initial, d, 'initial', 'divine'); else notes.push({code: 'domain-unknown', domain: d}); }
    if (slugs.has('advanced-domain')) {
      if (domains.length === 1) take(domainSpells(domains[0])?.advanced ?? null, domains[0], 'advanced', 'divine');
      else notes.push({code: 'domain-choice-needed'});
    }
  }
  for (const slug of FOCUS_CHOICE_FEATS) if (slugs.has(slug)) notes.push({code: 'focus-choice-needed', feat: slug});
  return {spells, notes};
}

// Zauber eines gewährten Rangs für ein Repertoire (Zauberer): {uuids, missing:[Rang]} für die verlangten Ränge.
export function grantedFor(html, ranks) {
  const g = parseGranted(html), uuids = [], missing = [];
  for (const r of ranks) { const u = g[r]; if (u?.length === 1) uuids.push({rank: r, uuid: u[0]}); else missing.push(r); }
  return {uuids, missing};
}
export {uuidsIn};

// Lehrplan der Schule: Zauberlisten je Rang 1..9 ("1st:", "2nd:" ...). Rang 0 (Zaubertricks) wird hier nicht gelesen.
export function parseCurriculumRanks(html){
  const text=marked(html),at=text.search(/Curriculum|Lehrplan/i);
  if(at<0)return {};
  const part=text.slice(at),out={};
  for(let r=1;r<=9;r++){const list=after(part,ORDINAL(r));if(list.length)out[r]=list;}
  return out;
}
