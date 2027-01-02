// Archetyp-Talente ohne eingetragene Voraussetzung (PF2e-Daten: z. B. "Gestalt des Rächenden Bären", Bear Empathy) zeigten
// früher immer "erfüllt". Strikt ja/nein (Jules, 01.01.2027):
// - Artefakt-Archetyp (Merkmale archetype + artifact, Beschreibung nennt den Gegenstand kursiv): der Charakter muss den Gegenstand besitzen.
// - anderer Archetyp-Talent (kein Widmungstalent) ohne Voraussetzung: der Charakter muss mindestens ein Widmungstalent besitzen.
// Rein, keine Foundry-Globale. gate = null heißt: nicht zuständig.
const norm=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
// Zuordnung Archetyp-Talent -> geforderte Grundtalente (Kompendium verknüpft sie nicht; Gruppen nach Beschreibung/Herkunft, Stand PF2e 8.7.2).
// entry: Einstiegstalent, nichts zu fordern. any: mindestens eines davon muss besessen sein. Nicht aufgeführte Talente fallen auf "irgendeine Widmung".
const SNOW={any:['snowcaster'],label:'Schneezauberei / Snowcaster'},URSINE={any:['ursine-avenger-form'],label:'Gestalt des Rächenden Bären / Ursine Avenger Form'};
export const ARCHETYPE_REQUIRES=Object.freeze({
 'snowcaster':{entry:true},'bear-empathy':{entry:true},
 'snow-step':SNOW,'greater-snow-step':SNOW,'winters-embrace':SNOW,'winters-kiss':SNOW,'frozen-breadth':SNOW,'first-frost':SNOW,'icy-apotheosis':SNOW,'expert-snowcasting':SNOW,'master-snowcasting':SNOW,
 'fearsome-fangs':URSINE,'bear-hug':URSINE,'senses-of-the-bear':URSINE,'call-ursine-ally':URSINE
});
const traitsOf=d=>(d?.system?.traits?.value??[]).map(x=>String(x).toLowerCase());
export function artifactName(html){const m=String(html??'').match(/<em>([^<]+)<\/em>/i);return m?m[1].trim():'';}
/** owned: {items:[{names:[..],traits:[..]}], dedications:number}. Rückgabe {state:'met'|'blocked', reason} oder null. */
export function archetypeGate(feat,owned){
 const traits=traitsOf(feat);
 if(feat?.type&&feat.type!=='feat')return null;
 if(!traits.includes('archetype')||traits.includes('dedication'))return null;
 if((feat?.system?.prerequisites?.value??[]).length)return null;
 if(traits.includes('artifact')){
  const name=artifactName(feat?.system?.description?.value);
  if(!name){
   // Listenzeile ohne Beschreibung: nur prüfen, ob überhaupt ein Artefakt vorhanden ist; die genaue Prüfung folgt beim Aufklappen.
   return (owned?.items??[]).some(i=>i.traits.includes('artifact'))?null:{state:'blocked',reason:"Requires the archetype's artifact item."};
  }
  const want=norm(name);
  const has=(owned?.items??[]).some(i=>i.names.some(n=>norm(n)===want));
  return has?{state:'met',reason:''}:{state:'blocked',reason:'Requires the item {item}.',item:name};
 }
 const slug=norm(feat?.system?.slug||feat?.slug||String(feat?.name??'').split('/').pop());const rule=ARCHETYPE_REQUIRES[slug];
 if(rule?.entry)return null;
 if(rule?.any){return rule.any.some(x=>(owned?.featSlugs??[]).includes(x))?null:{state:'blocked',reason:'Requires the feat {item}.',item:rule.label};}
 return (owned?.dedications??0)>0?null:{state:'blocked',reason:'Requires an archetype dedication feat.'};
}
export function ownedFacts(actor){
 const list=Array.from(actor?.items??[]);
 const items=list.filter(i=>i.type!=='feat').map(i=>({names:[i.name,i.slug,i.system?.slug,i.flags?.babele?.originalName].filter(Boolean),traits:(i.system?.traits?.value??[]).map(x=>String(x).toLowerCase())}));
 const dedications=list.filter(i=>i.type==='feat'&&traitsOf(i).includes('dedication')&&traitsOf(i).includes('archetype')).length;
 const featSlugs=list.filter(i=>i.type==='feat').map(i=>norm(i.system?.slug||i.slug||''));
 return {items,dedications,featSlugs};
}
