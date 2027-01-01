// Kenntnisfertigkeiten (Lore): Spieler legen sie jederzeit selbst an, setzen den Rang frei (0 bis 4, Hausregel ohne Stufenprogression) und können sie entfernen.
import {owned} from './adapter.mjs';
import {guardedWrite} from './backup.mjs';
import {loreItemData} from './focus-spells.mjs';

export const LORE_MAX_LENGTH = 60;
export const cleanLoreTopic = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, LORE_MAX_LENGTH);

/** Name des Gegenstands, Schreibweise wie "Lore: Alchemie". prefix ist das lokalisierte Wort für Lore. */
export const loreName = (topic, prefix = 'Lore') => `${prefix}: ${cleanLoreTopic(topic)}`;

/** Legt eine Lore mit Rang "geübt" an. Gibt das neue Item zurück. Doppelte Namen (ohne Groß-/Kleinschreibung) werden abgewiesen. */
export async function addLore(actor, topic, {prefix = 'Lore'} = {}) {
  if (!owned(actor)) throw Error('Character is not editable.');
  const clean = cleanLoreTopic(topic);
  if (!clean) throw Error('Enter a topic for the Lore.');
  const name = loreName(clean, prefix);
  const same = n => String(n ?? '').toLocaleLowerCase() === name.toLocaleLowerCase();
  const exists = Array.from(actor.items?.contents ?? actor.items ?? []).some(i => i?.type === 'lore' && same(i.name));
  if (exists) throw Error('This Lore already exists.');
  const made = await guardedWrite(actor, {reason: 'add-item', risk: 'routine'}, () => actor.createEmbeddedDocuments('Item', [loreItemData(name)]));
  return Array.isArray(made) ? made[0] : made;
}

const loreItem = (actor, id) => {
  const item = actor?.items?.get?.(id) ?? Array.from(actor?.items?.contents ?? actor?.items ?? []).find(i => i?.id === id);
  if (!item || item.type !== 'lore') throw Error('Lore not found.');
  return item;
};
/** Von anderen Gegenständen gewährte Kenntnisfertigkeiten bleiben unberührt. */
export const loreGranted = item => !!(item?.flags?.pf2e?.grantedBy ?? item?._source?.flags?.pf2e?.grantedBy);
export const validRank = rank => Number.isInteger(rank) && rank >= 0 && rank <= 4;

/** Setzt den Rang einer Kenntnisfertigkeit auf einen absoluten Wert 0 bis 4. */
export async function setLoreRank(actor, id, rank) {
  if (!owned(actor) || actor.isOwner === false) throw Error('Character is not editable.');
  if (!validRank(rank)) throw Error('Invalid rank.');
  const item = loreItem(actor, id);
  if (Number(item.system?.proficient?.value) === rank) return item;
  await guardedWrite(actor, {reason: 'lore-rank', risk: 'routine'}, () => item.update({'system.proficient.value': rank}));
  return item;
}

/** Entfernt eine selbst angelegte Kenntnisfertigkeit (Sicherung zuerst). */
export async function removeLore(actor, id) {
  if (!owned(actor) || actor.isOwner === false) throw Error('Character is not editable.');
  const item = loreItem(actor, id);
  if (loreGranted(item)) throw Error('This Lore is granted by another item and cannot be removed here.');
  await guardedWrite(actor, {reason: 'lore-remove', risk: 'risky'}, () => actor.deleteEmbeddedDocuments('Item', [item.id]));
}
