// Rarity of feats as a marker: colour (like Pathbuilder) plus an abbreviation, so it also reads without colour vision.
// Common feats carry no marker. Rarity never blocks a feat for players; rules and prerequisites do that elsewhere.
const KEYS={uncommon:'Rarity short · uncommon',rare:'Rarity short · rare',unique:'Rarity short · unique'};
export function rarityOf(item){const r=String(item?.system?.traits?.rarity??item?.rarity??'common').toLowerCase();return r in KEYS?r:'common';}
export function rarityMarker(item){const r=rarityOf(item);return r==='common'?null:{rarity:r,key:KEYS[r]};}
