// Presentation only: never replace PF2e's native roll or modifier computation.
// A native prepared label may include both the attack total and MAP penalty.
// Prefer the system's explicit numbers; never guess a value from a multi-number label.
export function compactAttackLabel(strike, variant, index, localizedLabel) {
  const signed = n => `${n >= 0 ? '+' : ''}${n}`;
  if (Number.isFinite(variant?.modifier)) return signed(variant.modifier);
  if (Number.isFinite(strike?.totalModifier)) {
    if (Number.isFinite(variant?.penalty)) return signed(strike.totalModifier + variant.penalty);
    if (index === 0) return signed(strike.totalModifier);
  }
  const label = String(localizedLabel ?? '').trim();
  // Only strip a label when a single signed integer is present; ambiguity falls back to native text.
  const numbers = label.match(/[+\-\u2212]\s*\d+/g) ?? [];
  return numbers.length === 1 ? numbers[0].replace(/\s/g, '').replace('\u2212', '-') : label || '\u2014';
}

// PF2e currently uses legacy modifier Applications. Recognize V2 equivalents as well.
const names = new Set(['CheckModifiersDialog','CheckModifierDialog','DamageModifierDialog','DamageModifiersDialog','RollResolver']);
export function isRollDialog(app, node, allowGeneric = false) {
  if (names.has(app?.constructor?.name)) return true;
  if (node?.matches?.('.roll-modifiers-dialog')) return true;
  if (allowGeneric) {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (typeof DialogV2 === 'function' && app instanceof DialogV2) return true;
    if (app?.constructor?.name === 'Dialog' || app?.constructor?.name === 'DialogV2') return true;
  }
  return false;
}
export function nativeElement(app, html) {
  for (const candidate of [app?.element, html]) {
    const n = candidate?.nodeType === 1 ? candidate : candidate?.[0];
    if (n?.nodeType !== 1) continue;
    const outer = n.closest?.('.window-app, .application, dialog');
    if (outer) return outer;
    if (n.matches?.('.roll-modifiers-dialog')) return n;
  }
  return null;
}

// Foundry's own chat visibility is authoritative. Never read a hidden roll's totals.
// actorIds: ein Actor oder eine Liste (Charakter samt Begleitern und Vertrautem; deren Würfe zeigt die Leiste ebenfalls).
export function ownActorRoll(message, actorIds) {
  const ids = (Array.isArray(actorIds) ? actorIds : [actorIds]).filter(Boolean);
  return ids.length > 0 && message?.isAuthor === true && message?.isRoll === true &&
    (ids.includes(message.speaker?.actor) || ids.includes(message.speakerActor?.id));
}
export function visibleRollTotals(message, actorId) {
  if (!ownActorRoll(message, actorId) || message.visible !== true || message.isContentVisible !== true) return [];
  return Array.from(message.rolls ?? []).map(roll => roll?.total).filter(Number.isFinite);
}
