// Oberfläche für Neuanlage und Wechsel (Paket 2 und 3, Entwurf). Schreibt nur über writeBuild (abc-write.mjs).
// deps aus main.mjs: el, button, dialog(title), pickRow(options,onPick).
import {t, attributeLabel, typeLabel, statisticLabel} from './i18n.mjs';
import {readablePacks, searchIndex, indexDisplayNames, packMayHold} from './compendium.mjs';
import {isCompanionTemplate} from './companions.mjs';
import {boostSlots, writeBuild, changeImpact, CANCEL, ATTRS, KINDS, levelOneSlots, skillBudget, featFits, writeLevelOne, backgroundLores, BASIC_SKILL_KEYS, spellSetup, spellFits, TRADITIONS, loadSpellDoc} from './abc-write.mjs';
import {extrasFor, apparitionSpells, apparitionsReady, extraEntries} from './l1-extras.mjs';
import {takeSnapshot, listSnapshots, restoreSnapshot} from './backup.mjs';
import {requestCharacter, waitForActor, gmOnline} from './character-create-wire.mjs';
import {ID} from './adapter.mjs';

const snapshot = a => takeSnapshot(a, {reason: 'build-change', kind: 'pre'});
const restore = async (a, snap) => {
  const entry = listSnapshots(a.id).find(x => x.key === snap.key);
  if (!entry) throw Error('Backup unavailable.');
  return restoreSnapshot(a, entry, {keepVitals: false});
};
const shortAttr = a => String(attributeLabel(a)).slice(0, 3).toLocaleUpperCase();
const uuidOf = (pack, row) => `Compendium.${pack.collection}.Item.${row._id}`;

// Zeilen eines Typs aus allen lesbaren Compendien, sortiert nach angezeigtem Namen.
export async function rowsFor(kind, query = '') {
  const out = [];
  for (const pack of readablePacks()) {
    if (!packMayHold(pack, [kind])) continue;
    let rows = [];
    try { rows = await searchIndex(pack, [kind], query); } catch { continue; }
    for (const row of rows) if (!isCompanionTemplate(row, pack)) out.push({row, uuid: uuidOf(pack, row), name: indexDisplayNames(row).primary || row.name});
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// Eine Frage von PF2e (ChoiceSet) in der Modul-Oberfläche stellen. Antwort: Wert, null oder CANCEL.
export function askChoice(info, {el, button, dialog}) {
  return new Promise(resolve => {
    let done = false;
    const d = dialog(info.name || t('Choice'));
    const finish = v => { if (done) return; done = true; resolve(v); if (d.open) d.close(); };
    d.addEventListener('close', () => finish(CANCEL), {once: true});
    if (info.prompt) d.append(el('p', 'mp-muted', info.prompt));
    const list = el('div', 'mp-build-list');
    let query = '';
    const draw = () => {
      list.replaceChildren();
      for (const c of info.choices.filter(c => !query || c.label.toLocaleLowerCase().includes(query))) list.append(button(c.label, () => finish(c.value)));
    };
    if (info.choices.length > 12) {
      const q = el('input', 'mp-input'); q.type = 'search'; q.placeholder = t('Search');
      q.addEventListener('input', () => { query = q.value.trim().toLocaleLowerCase(); draw(); });
      d.append(q);
    }
    d.append(list); draw();
    if (info.allowNoSelection) d.append(button(t('No selection'), () => finish(null)));
    d.append(button(t('Cancel'), () => finish(CANCEL)));
  });
}

// Auswahlliste mit Suche. onPick(entry)
function pickerList(host, kind, {el, button}, {filter = () => true, onPick, selected = null}) {
  const q = el('input', 'mp-input'); q.type = 'search'; q.placeholder = t('Search');
  const list = el('div', 'mp-build-list');
  let token = 0;
  const draw = async () => {
    const mine = ++token;
    const rows = (await rowsFor(kind, q.value)).filter(x => filter(x.row));
    if (mine !== token) return;
    list.replaceChildren();
    if (!rows.length) list.append(el('p', 'mp-muted', t('Nothing found.')));
    for (const x of rows.slice(0, 80)) {
      const b = button(x.name, () => onPick(x), selected === x.uuid ? 'is-on' : '');
      list.append(b);
    }
    if (rows.length > 80) list.append(el('small', 'mp-muted', t('Narrow the search to see more.')));
  };
  q.addEventListener('input', draw);
  host.append(q, list); draw();
}

// Mehrfachauswahl mit Suche und Obergrenze. picked: Map uuid -> Name (wird verändert), onChange()
function multiPicker(host, kind, {el, button}, {filter = () => true, picked, limit, onChange}) {
  const q = el('input', 'mp-input'); q.type = 'search'; q.placeholder = t('Search');
  const info = el('small', 'mp-muted'), list = el('div', 'mp-build-list');
  let token = 0;
  const count = () => { info.textContent = `${picked.size} / ${limit}`; };
  const draw = async () => {
    const mine = ++token;
    const rows = (await rowsFor(kind, q.value)).filter(x => filter(x.row));
    if (mine !== token) return;
    list.replaceChildren(); count();
    for (const x of rows.slice(0, 120)) {
      const b = button(x.name, () => {
        if (picked.has(x.uuid)) picked.delete(x.uuid); else if (picked.size < limit) { picked.set(x.uuid, x.name); (picked.slugs ??= new Map()).set(x.uuid, x.row?.system?.slug ?? ''); }
        b.classList.toggle('is-on', picked.has(x.uuid)); count(); onChange?.();
      }, picked.has(x.uuid) ? 'is-on' : '');
      list.append(b);
    }
    if (!rows.length) list.append(el('p', 'mp-muted', t('Nothing found.')));
  };
  q.addEventListener('input', draw);
  host.append(q, info, list); draw();
}

// Attributswahl je Item: eine Reihe aus sechs Knöpfen je offenem Platz.
async function slotsOf(entry) {
  if (!entry) return [];
  const doc = await fromUuid(entry.uuid);
  const src = doc?.toObject?.() ?? {};
  return {src, kind: src.type, slots: boostSlots(src.type, src)};
}
const lockedOf = src => Object.values(src?.system?.boosts ?? {}).filter(b => Array.isArray(b?.value) && b.value.length === 1).map(b => b.value[0]);

// Gemeinsamer Ablauf: Wahl der Items, Attribute, Schreiben. kinds: Reihenfolge der Schritte.
function runWizard(deps, {title, kinds, actor = null, resume = null, name = false, free = false, heading = null, onDone}) {
  const {el, button, dialog, pickRow} = deps;
  const d = dialog(title);
  const body = el('div', 'mp-build-body'); d.append(body);
  const st = {name: (actor ?? resume)?.name ?? '', entries: {}, picks: {}, sources: {}, free: [], busy: false, error: '', target: null, w: null};
  d.addEventListener('close', () => st.w?.cancel());
  d.addEventListener('cancel', e => { if (st.busy && !st.w) e.preventDefault(); });
  const lock = on => { const x = d.querySelector('.mp-dialog-close'); if (x) x.disabled = on; };
  const steps = [...(name ? ['name'] : []), ...kinds, 'attributes', 'summary'];
  let i = 0;
  const go = n => { i = n; draw().catch(e => { st.error = t(e?.message ?? 'Operation failed.'); body.append(el('p', 'mp-plan-review', st.error)); }); };
  const nav = (next = true) => { const row = el('div', 'mp-menu-actions'); if (i > 0 && !st.busy) row.append(button(t('Back'), () => go(i - 1))); if (next) row.append(button(t('Next'), () => go(i + 1), 'mp-primary')); return row; };
  async function draw() {
    body.replaceChildren();
    if (heading) body.append(heading);
    const step = steps[i];
    body.append(el('small', 'mp-gold', `${i + 1} / ${steps.length}`));
    if (step === 'name') {
      const n = el('input', 'mp-input'); n.value = st.name; n.maxLength = 60; n.placeholder = t('Name');
      n.addEventListener('input', () => { st.name = n.value; nx.disabled = !n.value.trim(); });
      body.append(el('h3', '', t('Name')), n);
      const row = nav(); const nx = row.querySelector('.mp-primary'); nx.disabled = !st.name.trim(); body.append(row);
    } else if (KINDS.includes(step)) {
      body.append(el('h3', '', typeLabel(step)));
      const anc = st.entries.ancestry;
      const slug = anc?.row?.system?.slug;
      pickerList(body, step, deps, {
        selected: st.entries[step]?.uuid ?? null,
        filter: step === 'heritage' && slug ? row => !row.system?.ancestry?.slug || row.system.ancestry.slug === slug : () => true,
        onPick: x => { const before = st.entries[step]?.uuid; st.entries[step] = x; st.picks[step] = {}; delete st.sources[step]; if (step === 'ancestry' && before !== x.uuid) { delete st.entries.heritage; delete st.picks.heritage; delete st.sources.heritage; } go(i + 1); },
      });
      if (st.entries[step]) body.append(el('p', '', `${t('Selected')}: ${st.entries[step].name}`), nav());
      else body.append(nav(false));
    } else if (step === 'attributes') {
      body.append(el('h3', '', t('Ability boosts')));
      let any = false;
      for (const k of kinds) {
        const e = st.entries[k]; if (!e) continue;
        if (!st.sources[k]) st.sources[k] = await slotsOf(e);
        const {src, slots} = st.sources[k];
        const chosenIn = () => Object.values(st.picks[k] ?? {});
        for (const slot of slots) {
          any = true;
          const taken = new Set([...lockedOf(src), ...Object.entries(st.picks[k] ?? {}).filter(([key]) => key !== slot.key).map(([, v]) => v)]);
          body.append(el('small', 'mp-muted', `${e.name}: ${t(k === 'class' ? 'Key attribute' : slot.options.length >= 6 ? 'Free ability boost' : 'Ability boost')}`));
          body.append(pickRow(slot.options.map(o => ({v: o, label: shortAttr(o), aria: attributeLabel(o), on: st.picks[k]?.[slot.key] === o, disabled: taken.has(o) && k !== 'class'})), o => { st.picks[k] = {...st.picks[k], [slot.key]: o.v}; draw(); }));
        }
      }
      if (free) {
        any = true;
        body.append(el('small', 'mp-muted', t('Four free ability boosts at level 1, all different.')));
        body.append(pickRow(ATTRS.map(a => ({v: a, label: shortAttr(a), aria: attributeLabel(a), on: st.free.includes(a)})), o => { st.free = st.free.includes(o.v) ? st.free.filter(x => x !== o.v) : st.free.length < 4 ? [...st.free, o.v] : st.free; draw(); }));
      }
      if (!any) body.append(el('p', 'mp-muted', t('Nothing to choose here.')));
      const open = kinds.some(k => st.sources[k]?.slots.some(s => !s.options.includes(st.picks[k]?.[s.key]))) || (free && st.free.length !== 4);
      const row = nav(); row.querySelector('.mp-primary').disabled = open; body.append(row);
    } else {
      body.append(el('h3', '', t('Summary')));
      if (name) body.append(el('p', '', st.name));
      for (const k of kinds) body.append(el('p', '', `${typeLabel(k)}: ${st.entries[k]?.name ?? '—'}`));
      if (free) body.append(el('p', '', `${t('Ability boosts')}: ${st.free.map(attributeLabel).join(', ')}`));
      body.append(el('p', 'mp-muted', t('PF2e may ask further questions of the chosen options. You answer them here. A backup is made first. If you cancel, everything is undone.')));
      const row = el('div', 'mp-menu-actions');
      if (!st.busy) row.append(button(t('Back'), () => go(i - 1)));
      const ok = button(t(actor ? 'Apply change' : 'Create character'), async () => {
        if (st.busy) return; st.busy = true; ok.disabled = true; st.error = '';
        try {
          let target = actor ?? st.target ?? resume;
          if (!target) {
            const r = await requestCharacter({name: st.name});
            if (!r.ok) throw Error(r.reason === 'setup' ? 'Setup not finished.' : r.reason === 'pending' ? 'Character request is waiting for a GM.' : r.reason === 'limit' ? 'You own too many characters.' : r.reason === 'rate' ? 'Too many characters created today.' : 'Character could not be created.');
            if (r.direct) target = r.actor;
            else {
              const w = st.w = waitForActor(r.requestId);
              const cancel = button(t('Stop waiting'), () => w.cancel());
              body.replaceChildren(el('p', '', t(gmOnline() ? 'Waiting for the GM to create the empty character. Stay on this screen.' : 'No GM is online. The character is created as soon as a GM logs in. Stay on this screen or close it and continue later.')), cancel);
              try { target = await w.promise; }
              catch (e) {
                st.busy = false;
                if (e?.message === 'Cancelled.') { if (d.open) d.close(); return; }
                throw e;
              }
              st.w = null;
              if (!d.open) return;
              body.replaceChildren(el('p', '', t('Character created. Writing your choices.')));
            }
            st.target = target;
          }
          const extra = {};
          if (free) extra['system.build.attributes.boosts.1'] = st.free;
          if (!actor) extra[`flags.${ID}.created.state`] = 'levelone';
          lock(true);
          await writeBuild(target, kinds.map(k => ({kind: k, uuid: st.entries[k].uuid, picks: st.picks[k] ?? {}})), {ask: info => askChoice(info, deps), snapshot, restore, extraUpdate: extra});
          st.busy = false; if (d.open) d.close(); if (!actor) openLevelOne(target, deps, {onDone}); else onDone?.(target);
        } catch (e) {
          st.busy = false; ok.disabled = false; lock(false);
          const msg = t(e?.message === 'Cancelled.' ? 'Cancelled. Nothing was changed.' : (e?.message ?? 'Operation failed.'));
          body.querySelector('.mp-write-error')?.remove(); if (!body.contains(ok)) { go(i); setTimeout(() => body.append(el('p', 'mp-plan-review mp-write-error', msg)), 60); } else body.append(el('p', 'mp-plan-review mp-write-error', msg));
          console.error(ID, e);
        }
      }, 'mp-primary');
      row.append(ok); body.append(row);
    }
  }
  go(0);
  return d;
}

export function openCreateWizard(deps, {onDone, resume = null} = {}) {
  return runWizard(deps, {title: t('Create character'), kinds: ['ancestry', 'heritage', 'background', 'class'], name: !resume, free: true, actor: null, resume, onDone});
}

const CHOOSE = {keyAbility: 'Key attribute', classChoices: 'Class choices', classSkills: 'Trained skills of the class', classFeats: 'Class feats', spells: 'Spells', skillIncreases: 'Skill increases',
  ancestryBoosts: 'Ancestry ability boosts', heritage: 'Heritage', ancestryFeats: 'Ancestry feats', languages: 'Languages', backgroundBoosts: 'Background ability boosts', backgroundSkill: 'Background skill'};
const REVIEW_AT = {classFeats: 'class', ancestryFeats: 'ancestry'};
// Bestätigungsfenster: nennt nur, was neu zu wählen ist.
export function changeNotice(kind, items, level, {el}) {
  const impact = changeImpact(kind, items, level);
  const box = el('div', 'mp-build-notice');
  box.append(el('p', '', t('PF2e removes the old one first. You choose again:')));
  const ul = el('ul');
  for (const key of impact.choose) {
    const names = REVIEW_AT[key] === kind ? impact.review : [];
    ul.append(el('li', '', `${t(CHOOSE[key])}${names.length ? ` (${names.join(', ')})` : ''}`));
  }
  box.append(ul);
  if (impact.leftover.length) box.append(el('p', 'mp-muted', `${t('Stays on the character, not deleted')}: ${impact.leftover.join(', ')}`));
  return box;
}

export function openChangeWizard(actor, kind, deps, {onDone} = {}) {
  const kinds = kind === 'ancestry' ? ['ancestry', 'heritage'] : [kind];
  const items = actor.toObject().items ?? [];
  const notice = changeNotice(kind, items, actor.level ?? 1, deps);
  return runWizard(deps, {title: t('Change {kind}', {kind: typeLabel(kind)}), kinds, actor, heading: notice, onDone});
}

// Stufe 1: Talente der Plätze und zusätzliche Fertigkeiten. Schreibt über writeLevelOne, danach gilt der Charakter als fertig.
export function openLevelOne(actor, deps, {onDone} = {}) {
  const {el, button, dialog, pickRow} = deps;
  const cls = actor.class?.toObject?.() ?? null;
  const slots = cls ? levelOneSlots(cls) : [];
  const intMod = Number(actor.system?.abilities?.int?.mod ?? 0);
  const budget = cls ? skillBudget(cls, intMod) : 0;
  const owned = new Set(actor.items.filter(i => i.type === 'feat').map(i => i.slug ?? i.name));
  const ctx = {ancestrySlug: actor.ancestry?.slug ?? null, classSlug: actor.class?.slug ?? null, owned};
  const free = BASIC_SKILL_KEYS.filter(k => (actor.skills?.[k]?.rank ?? 0) === 0);
  const classSlug = actor.class?.slug ?? null;
  const hasEntry = kind => actor.items.some(i => i.type === 'spellcastingEntry' && i.system?.prepared?.value === kind);
  let setup = classSlug ? spellSetup({classSlug}) : null;
  if (setup && hasEntry(setup.kind)) setup = null;
  // Schule, Patron, Eidolon, Apparitionen: was PF2e nicht selbst anlegt (src/l1-extras.mjs). Quellen der Merkmale, die die Klasse gewährt hat.
  const extras = (setup || (classSlug === 'champion' && !hasEntry('focus'))) && classSlug ? extrasFor(classSlug, actor.items.filter(i => i.type === 'feat').map(i => i.toObject()), {font: actor.deity?.system?.font ?? null}) : null;
  // Gewährte Zauber der Blutlinie zählen zur Zahl der Wahlen: sie werden angelegt, der Spieler wählt entsprechend weniger.
  const grantedL1 = extras?.granted ?? [];
  if (setup && grantedL1.length) setup = {...setup, cantrips: Math.max(0, setup.cantrips - grantedL1.filter(g => g.rank === 0).length), rank1: Math.max(0, setup.rank1 - grantedL1.filter(g => g.rank === 1).length)};
  const grantedSet = new Set(grantedL1.map(g => g.uuid));
  const tradFromItems = !!(setup?.needsTradition && extras?.tradition);
  const spells = {tradition: setup?.tradition ?? (tradFromItems ? extras.tradition : null), cantrips: new Map(), rank1: new Map()};
  const more = {picks: {}, apparitions: [], primary: null, list: null};
  const d = dialog(t('Level 1 choices'));
  const body = el('div', 'mp-build-body'); d.append(body);
  const st = {feats: {}, skills: [], busy: false};
  d.addEventListener('cancel', e => { if (st.busy) e.preventDefault(); });
  const lock = on => { const x = d.querySelector('.mp-dialog-close'); if (x) x.disabled = on; };
  const steps = [...slots.map(sl => ({type: 'feat', slot: sl})), ...(budget > 0 ? [{type: 'skills'}] : []),
    ...(setup?.needsTradition && !tradFromItems ? [{type: 'tradition'}] : []), ...(setup?.cantrips ? [{type: 'spells', rank: 0}] : []), ...(setup?.rank1 ? [{type: 'spells', rank: 1}] : []),
    ...(extras?.choose ?? []).map(c => ({type: 'extra', c})), ...(extras?.apparitions ? [{type: 'apparition'}] : []), {type: 'summary'}];
  let i = 0;
  const go = n => { i = n; draw().catch(e => body.append(el('p', 'mp-plan-review', t(e?.message ?? 'Operation failed.')))); };
  let drawToken = 0;
  const nameCache = new Map();
  const spellName = async u => { if (!nameCache.has(u)) nameCache.set(u, (await loadSpellDoc(u).catch(() => null))?.name ?? u.split('.').pop()); return nameCache.get(u); };
  async function draw() {
    const token = ++drawToken;
    body.replaceChildren();
    const step = steps[i];
    body.append(el('small', 'mp-gold', `${i + 1} / ${steps.length}`));
    if (step.type === 'feat') {
      body.append(el('h3', '', t('{kind} feat', {kind: typeLabel(step.slot.kind === 'ancestry' ? 'ancestry' : step.slot.kind === 'class' ? 'class' : 'feat')})));
      const taken = new Set(Object.entries(st.feats).filter(([k]) => k !== step.slot.key).map(([, v]) => v.uuid));
      if (deps.browseFeat) {
        // Wie der Planer: Voraussetzungen strikt ja/nein, nur wählbare Talente lassen sich übernehmen.
        body.append(button(t('Choose feat'), () => deps.browseFeat(actor, step.slot, x => { st.feats[step.slot.key] = {uuid: x.uuid, name: x.name, kind: step.slot.kind}; go(i + 1); }), 'mp-primary'));
      } else pickerList(body, 'feat', deps, {selected: st.feats[step.slot.key]?.uuid ?? null, filter: row => featFits(step.slot.kind, row, ctx) && !taken.has(row.uuid),
        onPick: x => { st.feats[step.slot.key] = {uuid: x.uuid, name: x.name, kind: step.slot.kind}; go(i + 1); }});
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      if (st.feats[step.slot.key]) { body.append(el('p', '', `${t('Selected')}: ${st.feats[step.slot.key].name}`)); row.append(button(t('Next'), () => go(i + 1), 'mp-primary')); }
      body.append(row);
    } else if (step.type === 'skills') {
      body.append(el('h3', '', t('Additional trained skills')));
      body.append(el('small', 'mp-muted', t('Choose {count} skills.', {count: budget})));
      body.append(pickRow(free.map(k => ({v: k, label: statisticLabel(k, k), on: st.skills.includes(k)})), o => { st.skills = st.skills.includes(o.v) ? st.skills.filter(x => x !== o.v) : st.skills.length < budget ? [...st.skills, o.v] : st.skills; draw(); }));
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      const nx = button(t('Next'), () => go(i + 1), 'mp-primary'); nx.disabled = st.skills.length !== budget; row.append(nx); body.append(row);
    } else if (step.type === 'tradition') {
      body.append(el('h3', '', t('Magic tradition')));
      body.append(el('small', 'mp-muted', t('Your bloodline, patron or similar choice sets the tradition. Choose the one it names.')));
      body.append(pickRow(TRADITIONS.map(x => ({v: x, label: t(x), on: spells.tradition === x})), o => { if (spells.tradition !== o.v) { spells.tradition = o.v; spells.cantrips.clear(); spells.rank1.clear(); } draw(); }));
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      const nx = button(t('Next'), () => go(i + 1), 'mp-primary'); nx.disabled = !spells.tradition; row.append(nx); body.append(row);
    } else if (step.type === 'spells') {
      const cant = step.rank === 0, picked = cant ? spells.cantrips : spells.rank1, need = cant ? setup.cantrips : setup.rank1;
      body.append(el('h3', '', t(cant ? 'Cantrips' : '1st-rank spells')));
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      const must = !cant && setup.mustHave ? setup.mustHave : null;
      const ready = () => picked.size === need && (!must || [...picked.keys()].some(u => picked.slugs?.get(u) === must));
      const nx = button(t('Next'), () => go(i + 1), 'mp-primary'); nx.disabled = !ready(); row.append(nx);
      const ownedSpells = new Set(actor.items.filter(x => x.type === 'spell').map(x => x.slug ?? x.name));
      if (must) body.append(el('p', 'mp-muted', t('This class always has Harm in its list. Pick it as one of the spells.')));
      multiPicker(body, 'spell', deps, {filter: r => spellFits(r, {tradition: spells.tradition, cantrip: cant, owned: ownedSpells, also: must}) && !grantedSet.has(r.uuid), picked, limit: need, onChange: () => { nx.disabled = !ready(); }});
      body.append(row);
    } else if (step.type === 'extra') {
      const c = step.c, picked = more.picks[c.id] ?? (more.picks[c.id] = []);
      body.append(el('h3', '', t(c.id === 'devotion' ? 'Devotion spell' : c.id === 'curriculum-cantrip' ? 'Curriculum cantrip' : c.id === 'curriculum-rank1' ? 'Curriculum spells (1st rank)' : 'Familiar lesson spell')));
      body.append(el('small', 'mp-muted', t(c.id === 'devotion' ? 'Choose one. It becomes your focus spell.' : c.id === 'familiar-lesson' ? 'Choose one. Your familiar learns it.' : 'Choose {count} of the list. They are added to your spellbook.', {count: c.count})));
      const docs = await Promise.all(c.options.map(async u => ({v: u, label: await spellName(u)})));
      if (token !== drawToken) return;
      body.append(pickRow(docs.map(o => ({...o, on: picked.includes(o.v)})), o => { const at = picked.indexOf(o.v); if (at >= 0) picked.splice(at, 1); else if (picked.length < c.count) picked.push(o.v); draw(); }));
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      const nx = button(t('Next'), () => go(i + 1), 'mp-primary'); nx.disabled = picked.length !== c.count; row.append(nx); body.append(row);
    } else if (step.type === 'apparition') {
      body.append(el('h3', '', t('Apparitions')));
      if (!more.list) {
        body.append(el('small', 'mp-muted', t('Loading apparitions …')));
        const pack = globalThis.game?.packs?.get('pf2e.classfeatures');
        const index = pack ? await pack.getIndex({fields: ['system.traits.otherTags']}) : [];
        if (token !== drawToken) return;
        more.list = [...index].filter(e => (e.system?.traits?.otherTags ?? []).includes('animist-apparition')).map(e => ({uuid: `Compendium.pf2e.classfeatures.Item.${e._id}`, name: e.name})).sort((a, b) => a.name.localeCompare(b.name));
        return draw();
      }
      body.append(el('small', 'mp-muted', t('Choose two apparitions to attune to.')));
      body.append(pickRow(more.list.map(a => ({v: a.uuid, label: a.name, on: more.apparitions.some(x => x.uuid === a.uuid)})), o => {
        const at = more.apparitions.findIndex(x => x.uuid === o.v);
        if (at >= 0) more.apparitions.splice(at, 1); else if (more.apparitions.length < 2) more.apparitions.push({uuid: o.v, name: o.label});
        if (!more.apparitions.some(x => x.uuid === more.primary)) more.primary = null;
        draw();
      }));
      if (more.apparitions.length === 2) {
        body.append(el('small', 'mp-muted', t('Choose the primary apparition.')));
        body.append(pickRow(more.apparitions.map(a => ({v: a.uuid, label: a.name, on: more.primary === a.uuid})), o => { more.primary = o.v; draw(); }));
      }
      const row = el('div', 'mp-menu-actions');
      if (i > 0) row.append(button(t('Back'), () => go(i - 1)));
      const nx = button(t('Next'), () => go(i + 1), 'mp-primary'); nx.disabled = !apparitionsReady(more.apparitions, more.primary); row.append(nx); body.append(row);
    } else {
      body.append(el('h3', '', t('Summary')));
      if (setup) body.append(el('p', '', `${t('Spells')}: ${[...spells.cantrips.values(), ...spells.rank1.values()].join(', ') || t(setup.kind === 'prepared' ? 'Spells are prepared later.' : '—')}`));
      if (extras) {
        const spellNames = await Promise.all([...Object.values(more.picks).flat(), ...extras.focus, ...extras.focusCantrips, ...extras.book].map(spellName));
        if (token !== drawToken) return;
        const bits = [...(extras.school ? [extras.school] : []), ...(extras.patron ? [extras.patron] : []), ...spellNames,
          ...more.apparitions.map(a => a.name + (a.uuid === more.primary ? ' *' : ''))];
        if (bits.length) body.append(el('p', '', `${t('Extra spells')}: ${bits.join(', ')}`));
      }
      for (const sl of slots) body.append(el('p', '', `${typeLabel(sl.kind === 'ancestry' || sl.kind === 'class' ? sl.kind : 'feat')}: ${st.feats[sl.key]?.name ?? '—'}`));
      if (budget) body.append(el('p', '', `${t('Additional trained skills')}: ${st.skills.map(k => statisticLabel(k, k)).join(', ')}`));
      body.append(el('p', 'mp-muted', t('A backup is made first. If you cancel, everything is undone.')));
      const row = el('div', 'mp-menu-actions');
      row.append(button(t('Back'), () => go(i - 1)));
      const ok = button(t('Finish character'), async () => {
        if (st.busy) return; st.busy = true; ok.disabled = true; lock(true); body.querySelector('.mp-write-error')?.remove();
        try {
          let apparition = null;
          if (extras?.apparitions) {
            const attuned = await Promise.all(more.apparitions.map(async a => ({uuid: a.uuid, source: (await fromUuid(a.uuid))?.toObject?.() ?? null})));
            if (attuned.some(a => !a.source)) throw Error('Choice is not valid.');
            apparition = apparitionSpells(attuned, more.primary);
          }
          const tradition = spells.tradition ?? extras?.tradition ?? null;
          const focusIds = new Set((extras?.choose ?? []).filter(c => c.target === 'focus').map(c => c.id));
          const focusPicks = Object.entries(more.picks).filter(([id]) => focusIds.has(id)).flatMap(([, v]) => v);
          const book = extras ? [...extras.book, ...Object.entries(more.picks).filter(([id]) => !focusIds.has(id)).flatMap(([, v]) => v)] : [];
          const mainSlots = {...(setup?.slots ?? {})};
          for (const [rank, n] of Object.entries(extras?.extraSlots ?? {})) mainSlots[rank] = (mainSlots[rank] ?? 0) + n;
          const entries = extras ? extraEntries({classSlug, extras: {...extras, tradition, focus: [...extras.focus, ...focusPicks]}, apparition}).map(m => ({...m, name: t(m.id === 'focus' ? 'Focus spells' : 'Apparition spells')})) : [];
          await writeLevelOne(actor, {feats: slots.map(sl => ({kind: sl.kind, uuid: st.feats[sl.key]?.uuid})), skills: st.skills, more: entries, lores: [...new Set([...backgroundLores(actor), ...(apparition?.lores ?? [])])],
            spell: setup ? {setup: {...setup, tradition: spells.tradition, slots: mainSlots}, uuids: [...spells.cantrips.keys(), ...spells.rank1.keys(), ...book], name: `${actor.name} ${t('Spells')}`, ability: actor.system?.details?.keyability?.value ?? 'int'} : null, ask: info => askChoice(info, deps), snapshot, restore,
            extraUpdate: {[`flags.${ID}.created.state`]: 'ready'}});
          st.busy = false; if (d.open) d.close(); onDone?.(actor);
        } catch (e) {
          st.busy = false; ok.disabled = false; lock(false);
          body.append(el('p', 'mp-plan-review mp-write-error', t(e?.message === 'Cancelled.' ? 'Cancelled. Nothing was changed.' : (e?.message ?? 'Operation failed.'))));
          console.error(ID, e);
        }
      }, 'mp-primary');
      row.append(ok); body.append(row);
    }
  }
  go(0);
  return d;
}
