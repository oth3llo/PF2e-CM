// Added for this module (not in PF2e Leveler). Prerequisite phrasings the vendored parser leaves "unknown"
// although the character sheet decides them: any weapon or save rank, slot rank, speeds, size, language count,
// stance and trait counts, spells in the repertoire, deity names, focus pool, construct companion.
// Strictly yes/no: a state the sheet cannot show returns met:null (counted as "no"), never a guess.
// Texts that need story facts (membership, death, alignment, animal shape, ...) stay unread on purpose.
const slugify=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const RANKS={trained:1,expert:2,master:3,legendary:4};
const NUMBERS={one:1,two:2,three:3,four:4,five:5,six:6};
const num=v=>NUMBERS[String(v).toLowerCase()]??Number(v);
const SIZES={tiny:'tiny',small:'sm',medium:'med',large:'lg',huge:'huge',gargantuan:'grg'};
const SIZE_WORD='(?:tiny|small|medium|large|huge|gargantuan)';
const clean=t=>String(t??'').replace(/\s+/g,' ').trim().replace(/[.]+$/,'').trim();
// Words that make a "worship ..." text a description instead of a list of deity names.
const NOT_A_NAME=/\b(?:deity|deities|aligned|alignment|specific|that|with|usher|patron|religion|philosophy|an?|the)\b/i;

export function parseExtensionPrerequisite(text){
 const raw=clean(text);if(!raw)return null;const t=raw.toLowerCase();let m;
 const make=(extra)=>({type:'extension',text:String(text).trim(),...extra});
 if(/^(?:you have )?a focus pool$/.test(t))return make({ext:'focusPool'});
 if((m=/^(?:you )?(?:must )?(?:worship|worships|follow)s? ([^,]+(?:,[^,]+)*)$/i.exec(raw))||(m=/^worshipper of (.+)$/i.exec(raw))){
  const names=m[1].split(/\s*,\s*|\s+or\s+/i).map(s=>s.trim()).filter(Boolean);
  if(names.length&&names.every(n=>!NOT_A_NAME.test(n)&&/^[\p{L}'’-]+(?: [\p{L}'’-]+)?$/u.test(n)))return make({ext:'deityNames',deities:names.map(slugify)});
 }
 if(/^worshipper of a specific deity$/.test(t))return make({ext:'deityAny',philosophy:false});
 if(/^follower of a specific religion$/.test(t))return make({ext:'deityAny',philosophy:false});
 if(/^follower of a specific religion or philosophy$/.test(t))return make({ext:'deityAny',philosophy:true});
 if((m=/^(trained|expert|master|legendary)(?: proficiency)? (?:in|with) (?:any kind of weapon(?: or unarmed attack)?|a weapon|at least one (?:type of )?weapon)$/.exec(t)))return make({ext:'anyWeapon',minRank:RANKS[m[1]]});
 if((m=/^(trained|expert|master|legendary)(?: proficiency)? in at least one saving throw$/.exec(t)))return make({ext:'anySave',minRank:RANKS[m[1]]});
 if((m=/^(?:can cast|ability to cast) (\d+)(?:st|nd|rd|th)[- ]rank(?: or higher)? spells?(?: from spell slots)?$/.exec(t)))return make({ext:'slotRank',minRank:Number(m[1])});
 if((m=/^(?:you )?(have|don['’]t have|do not have) an? (swim|fly|climb|burrow) speed(?: of at least (\d+) feet)?$/.exec(t))||(m=/^(fly|swim|climb|burrow) speed of at least (\d+) feet$/.exec(t))){
  const four=m.length===4;const negate=four&&/n['’]?t|not/.test(m[1]);
  return make({ext:'speed',kind:four?m[2]:m[1],min:Number((four?m[3]:m[2])??0),negate});
 }
 if((m=new RegExp(`^(${SIZE_WORD}(?:(?:,| or|, or) ${SIZE_WORD})*) size$`).exec(t)))return make({ext:'size',sizes:m[1].split(/,? or |, /).map(s=>SIZES[s.trim()]).filter(Boolean)});
 if((m=/^you speak at least (\w+) languages$/.exec(t))&&num(m[1]))return make({ext:'languageCount',min:num(m[1])});
 if((m=/^at least (\w+) stances?(?: feats?)?$/.exec(t))&&num(m[1]))return make({ext:'featTrait',trait:'stance',min:num(m[1])});
 if((m=/^any feat with the (\w+) trait$/.exec(t)))return make({ext:'featTrait',trait:m[1],min:1});
 if((m=/^([a-z' -]+?) in your (?:spell repertoire|spellbook(?: or repertoire)?|repertoire)$/.exec(t))&&!/^at least\b/.test(m[1]))return make({ext:'spellKnown',slug:slugify(m[1])});
 if((m=/^at least one (\w+) spell in your (?:spell repertoire|spellbook(?: or repertoire)?|repertoire)$/.exec(t)))return make({ext:'spellTraits',traits:[m[1]]});
 if((m=/^(?:can cast )?at least one spell with the ([a-z, ]+?) trait$/.exec(t)))return make({ext:'spellTraits',traits:m[1].split(/,? or |, /).map(s=>s.trim()).filter(Boolean)});
 if(/^spell repertoire or ability to prepare spells$/.test(t))return make({ext:'classSpellcasting'});
 if(/^construct companion$/.test(t))return make({ext:'companion',kind:'construct'});
 return null;
}

const max=values=>values.reduce((a,b)=>Math.max(a,Number(b)||0),0);
export function matchExtension(p,s){
 const res=met=>({met,text:p.text});
 switch(p.ext){
  case 'focusPool':return res(!!s.spellcasting?.focusPool);
  case 'deityNames':{if(!s.deity)return res(false);const keys=[s.deity.slug,s.deity.name].map(slugify);return res(p.deities.some(d=>keys.includes(d)));}
  case 'deityAny':return res(!!s.deity&&(p.philosophy||s.deity.category!=='philosophy'));
  case 'anyWeapon':return res(max(Object.values(s.weaponProficiencies??{}))>=p.minRank);
  case 'anySave':return res(max(['fortitude','reflex','will'].map(k=>s.proficiencies?.[k]))>=p.minRank);
  case 'slotRank':return s.spellcasting?.maxSlotRank===undefined?res(false):res(s.spellcasting.maxSlotRank>=p.minRank);
  case 'speed':{
   if(!(s.speeds instanceof Map))return p.negate?{met:null,text:p.text}:res(false);
   const v=s.speeds.get(p.kind)??0;const has=p.min?v>=p.min:v>0;return res(p.negate?!has:has);
  }
  case 'size':return s.size?res(p.sizes.includes(s.size)):{met:null,text:p.text};
  case 'languageCount':return res((s.languages instanceof Set?s.languages.size:0)>=p.min);
  case 'featTrait':return res((s.featTraits?.[p.trait]??0)>=p.min);
  case 'spellKnown':return res(!!s.spellcasting?.spellNames?.has(p.slug));
  case 'spellTraits':return res(p.traits.some(tr=>s.spellcasting?.spellTraits?.has(tr)));
  case 'classSpellcasting':return res(!!s.spellcasting?.hasClassSpellcasting);
  case 'companion':return s.companions?res(!!s.companions[p.kind]):{met:null,text:p.text};
  default:return {met:null,text:p.text};
 }
}
