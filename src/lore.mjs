// Kenntnisfertigkeiten (Lore) anlegen. Hausregel am Tisch: meist vergibt der SL sie, darum ist die Schreibfreigabe für Spieler eine Welteinstellung (Standard aus).
import {owned} from './adapter.mjs';
import {guardedWrite} from './backup.mjs';
import {loreItemData} from './focus-spells.mjs';

export const LORE_MAX_LENGTH = 60;
export const cleanLoreTopic = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, LORE_MAX_LENGTH);
export const loreAllowed = (user, setting) => !!user?.isGM || setting === true;

/** Name des Gegenstands, Schreibweise wie "Lore: Alchemie". prefix ist das lokalisierte Wort für Lore. */
export const loreName = (topic, prefix = 'Lore') => `${prefix}: ${cleanLoreTopic(topic)}`;

/** Legt eine Lore mit Rang "geübt" an. Gibt das neue Item zurück. Doppelte Namen (ohne Groß-/Kleinschreibung) werden abgewiesen. */
export async function addLore(actor, topic, {prefix = 'Lore', allowed = true} = {}) {
  if (!allowed) throw Error('Adding a Lore is switched off by the GM.');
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
