// World setting "Enforce prerequisites" (PF2e Leveler: "Voraussetzungen erzwingen"). Default on.
// On: a clear "no" blocks the feat, anything the module cannot read or verify stays selectable with a hint.
// Off: nothing is blocked by prerequisites, the hint names what is not met. Rarity access stays a separate GM decision.
export const ENFORCE_KEY='enforcePrerequisites';
export function enforcePrerequisites(settings=globalThis.game?.settings,id='pf2e-mobile-player'){
 try{return settings?.get?.(id,ENFORCE_KEY)!==false;}catch{return true;}
}
// eligibility is the raw verdict of the rule check: 'met', 'blocked' (clear no) or 'unknown'.
export function passesRules(eligibility,enforce=enforcePrerequisites()){
 return eligibility==='met'||eligibility==='unknown'||(eligibility==='blocked'&&!enforce);
}
// World setting "Archetype dedication rule" (two feats of the current archetype before another dedication). Default on.
export const DEDICATION_KEY='dedicationRule';
export function dedicationRuleEnabled(settings=globalThis.game?.settings,id='pf2e-mobile-player'){
 try{return settings?.get?.(id,DEDICATION_KEY)!==false;}catch{return true;}
}
