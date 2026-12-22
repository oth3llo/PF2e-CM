"""Browser acceptance with the actual manifest ES module graph and mocked Foundry documents."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parents[1]
manifest=json.loads((base/'module.json').read_text())
entry=Path(manifest['esmodules'][0])
files={p.name:p.read_text() for p in (base/entry.parent).glob('*.mjs')}
styles='\n'.join((base/s).read_text() for s in manifest['styles'])
modules='''const sources=%s;const moduleUrls=new Map();function moduleUrl(name,stack=[]){if(moduleUrls.has(name))return moduleUrls.get(name);if(stack.includes(name))throw Error('Circular import '+name);if(!(name in sources))throw Error('Missing module '+name);const source=sources[name].replace(/(from\\s*['"])\\.\\/([^'"\\n]+)(['"])/g,(_,a,dep,b)=>a+moduleUrl(dep,[...stack,name])+b);const resolved=source.replace(/(import\\s*\\(\\s*['"])\\.\\/([^'"\\n]+)(['"]\\s*\\))/g,(_,a,dep,b)=>a+moduleUrl(dep,[...stack,name])+b);const url=URL.createObjectURL(new Blob([resolved],{type:'text/javascript'}));moduleUrls.set(name,url);return url;}await import(moduleUrl(%s));'''%(json.dumps(files,ensure_ascii=False),json.dumps(entry.name))
extra=r'''
const label=(de,en)=>lang==='de'?de:en;
a.level=3;a.system.details.level={value:3};a.system.attributes.hp={value:70,max:80,temp:12};a.system.attributes.ac.value=19;a.system.resources.heroPoints.value=2;
a.class.system={slug:'fighter',classFeatLevels:{value:[1,2,4,6,8,10,12,14,16,18,20]},skillFeatLevels:{value:[2,4,6,8,10,12,14,16,18,20]},generalFeatLevels:{value:[3,7,11,15,19]},ancestryFeatLevels:{value:[1,5,9,13,17]},skillIncreaseLevels:{value:[3,5,7,9,11,13,15,17,19]},items:{f:{level:4,name:'Class feature'}}};
a.system.proficiencies={defenses:{light:{rank:1},medium:{rank:1},heavy:{rank:1},unarmored:{rank:1}}};
a.saves={fortitude:{...skill,label:label('Zähigkeit','Fortitude'),mod:12,rank:2},reflex:{...skill,label:label('Reflex','Reflex'),mod:9,rank:1},will:{...skill,label:label('Willen','Will'),mod:10,rank:1}};
a.getStatistic=slug=>a.saves[slug]?{...a.saves[slug],check:{...skill.check,modifiers:[{label:'CON',type:'ability',modifier:3},{label:label('Kompetenz','Proficiency'),type:'proficiency',modifier:6}]}}:skill;
const flags=new Map(Object.entries(window.INITIAL_FLAGS??{}));window.mockFlags=flags;window.actorWrites=0;const oldUpdate=a.update.bind(a);a.update=async p=>{window.actorWrites++;return oldUpdate(p)};
game.user.getFlag=(scope,key)=>flags.get(scope+':'+key);game.user.setFlag=async(scope,key,value)=>{flags.set(scope+':'+key,structuredClone(value));callbacks.updateUser?.()};
game.pf2e={settings:{variants:{fa:true,gab:false,abp:'noABP'},campaign:{mythic:'disabled'}}};game.modules.get('pf2e-mobile-player').version='0.7.2.1';
const html='<p>Einleitender Text.</p><p>\n\n<br><br></p><table style="height:900px" onclick="window.bad=1"><thead><tr><th>Spezialisierung</th><th>Anwendbare Gegenstände</th></tr></thead><tbody>'+Array.from({length:18},(_,i)=>`\n\n<tr style="height:200px"><td><p>${i===0?'Alchemie*':i===1?'Buchbinderei':'Spezialisierung '+i}</p></td><td><p>${i===0?'Alchemistische Gegenstände wie Elixiere':i===1?'Bücher und Papier':'Gegenstände '+i}</p></td></tr>`).join('')+'</tbody></table><p>@UUID[Compendium.foo.bar]{Schildblock} @Check[type:fortitude|dc:20]</p><section class="secret">GM secret</section><span data-visibility="gm">GM only</span><img src="https://example.invalid/leak" onerror="window.bad=1"><script>window.bad=1<\/script>';
const makeFeat=(id,name,category,level,traits)=>({id,_id:id,name,type:'feat',system:{slug:id,level:{value:level},category,traits:{value:traits,rarity:'common'},maxTakable:1,description:{value:html}},getDescription:async()=>({value:html}),toObject(){return {type:this.type,name:this.name,system:this.system}}});
const feats=[makeFeat('fighterA','Doppelschnitt/Double Slice','class',1,['fighter']),makeFeat('fighterB','Reaktive Attacke/Reactive Strike','class',4,['fighter']),makeFeat('high','Zu hoch/Too High','class',10,['fighter']),makeFeat('wizard','Magiertalent/Wizard Feat','class',2,['wizard']),makeFeat('skillA','Handwerksspezialist/Specialty Crafting','skill',1,['skill','general']),makeFeat('skillB','Kampfmedizin/Battle Medicine','skill',1,['skill','general']),makeFeat('archetypeA','Archetyp/Archetype','class',2,['archetype','dedication'])];
const featPack={visible:true,documentName:'Item',collection:'pf2e.feats',title:'Feats',getIndex:async()=>new Map(feats.map(i=>[i.id,i])),getDocument:async id=>feats.find(i=>i.id===id)};game.packs.set(featPack.collection,featPack);
a.items.contents.push({...feats[4],name:'Handwerksspezialist (Schmiedearbeit)',id:'ownedcraft',system:{...feats[4].system,level:{value:1,taken:2}}});
const shield={id:'shield',type:'shield',name:'Holzschild/Wooden Shield',isEquipped:true,system:{quantity:1,usage:{type:'held',hands:1},equipped:{carryType:'held',handsHeld:1},hardness:3,hp:{value:12,max:12,brokenThreshold:6},description:{value:'<p>Shield text</p>'}}};a.items.contents.push(shield);
'''
def fixture(lang,initial=None):
 html=(base/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang='+json.dumps(lang)+';')
 lp=next(l['path'] for l in manifest['languages'] if l['lang']==lang)
 html=html.replace("const dictionary=await fetch('../lang-v0713/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/lp).read_text()+';')
 html=html.replace("await import('../src-v0713/main.mjs');",'window.INITIAL_FLAGS='+json.dumps(initial or {},ensure_ascii=False)+';'+extra+modules)
 return html.replace('<link rel="stylesheet" href="../styles-v0713/mobile.css">','<style>'+styles+'</style>')

# Extend the v0.7.0 fixture with an existing level-20 character and real prerequisite strings.
extra += r'''
a.level=20;a.system.details.level={value:20};a.system.build={attributes:{boosts:{1:['str','dex','con','wis'],5:['str','dex','con','wis'],10:['str','dex','con','wis'],15:['str','dex','con','wis'],20:['str','dex','con','wis']}}};
a.skills.athletics={...skill,rank:4};a.skills.crafting={...skill,label:label('Handwerkskunst','Crafting'),rank:2};
a.class.type='class';a.class.system.keyAbility={value:['str','dex'],selected:'str'};a.ancestry={name:label('Mensch','Human'),slug:'human',type:'ancestry',system:{boosts:{a:{value:['str','dex','con','int','wis','cha'],selected:'dex'},b:{value:['str','dex','con','int','wis','cha'],selected:'con'}}}};
a.background.system={boosts:{a:{value:['str','con'],selected:'str'},b:{value:['str','dex','con','int','wis','cha'],selected:'wis'}}};
const elf={id:'elf',_id:'elf',name:'Elf/Elf',slug:'elf',type:'ancestry',system:{slug:'elf',boosts:{a:{value:['dex']},b:{value:['int','wis']},c:{value:['str','dex','con','int','wis','cha']}}}};
const ancestryPack={visible:true,documentName:'Item',collection:'pf2e.ancestries',title:'Ancestries',getIndex:async()=>new Map([[elf.id,elf]]),getDocument:async id=>id===elf.id?elf:null};game.packs.set(ancestryPack.collection,ancestryPack);
const old=makeFeat('old','Doppelschnitt/Double Slice','class',1,['fighter']);old.slug='double-slice';old.system.slug='double-slice';old.system.level.taken=1;old.system.prerequisites={value:[]};a.items.contents.push(old);
const dependency=makeFeat('later','Abhängiges Talent/Dependent Feat','class',4,['fighter']);dependency.system.level.taken=4;dependency.system.prerequisites={value:[{value:'Double Slice'}]};a.items.contents.push(dependency);
const replacement=makeFeat('new','Plötzlicher Sturmangriff/Sudden Charge','class',1,['fighter']);replacement.slug='sudden-charge';replacement.system.slug='sudden-charge';replacement.system.prerequisites={value:[{value:'trained in Athletics'}]};feats.push(replacement);
'''
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang in ['de','en']:
  page=browser.new_page(viewport={'width':393,'height':671},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(6500);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  de=lang=='de';page.set_content(fixture(lang),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5')
  boost=page.locator('.mp-panel').filter(has=page.get_by_role('heading',name='Attributssteigerungen' if de else 'Ability boosts',exact=True));assert boost.locator('.mp-attributes button').count()==6;assert boost.locator('.mp-attributes button').first.inner_text().endswith('✓')
  boost.locator('.mp-attributes button').first.click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.boosts[5]?.length===3');page.wait_for_timeout(160);boost.locator('.mp-attributes button').nth(3).click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.boosts[5]?.includes("int")');page.wait_for_timeout(160)
  page.locator('.mp-line').filter(has_text='Athletik' if de else 'Athletics').get_by_role('button',name='+',exact=True).click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.skills[5]?.includes("athletics")');page.wait_for_timeout(160)
  if de:
   boost.evaluate("el=>el.scrollIntoView({block:'start'})");page.screenshot(path=str(base/'tests/historical-boosts-v071.png'))
  page.locator('.mp-level-bar select').select_option('1');creation=page.locator('.mp-panel').filter(has=page.get_by_role('heading',name='Erstellungsentwurf · Stufe 1' if de else 'Level 1 creation draft',exact=True));assert creation.count()==1
  creation.locator('.mp-plan-slot').filter(has_text='Mensch' if de else 'Human').get_by_role('button',name='Auswahl ändern' if de else 'Change selection',exact=True).click();dlg=page.locator('dialog[open]').last;dlg.locator('article').filter(has_text='Elf').get_by_role('button',name='Auswahl planen' if de else 'Plan selection').click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.creation.items.ancestry?.id==="elf"');page.wait_for_timeout(160)
  init=page.locator('.mp-panel').filter(has=page.get_by_role('heading',name='Fertigkeiten bei Erstellung' if de else 'Initial skill training',exact=True));init.get_by_role('button',name='Athletik' if de else 'Athletics',exact=True).click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.creation.skills?.includes("athletics")');page.wait_for_timeout(160)
  free=page.locator('.mp-panel').filter(has=page.get_by_role('heading',name='Freie Attributssteigerungen bei Erstellung' if de else 'Free starting ability boosts',exact=True));assert free.locator('.mp-attributes button').count()==6
  free.locator('.mp-attributes button').first.click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.boosts[1]?.length===3');page.wait_for_timeout(160)
  page.get_by_role('button',name='Umlernen planen' if de else 'Plan retraining',exact=True).first.click();dlg=page.locator('dialog[open]').last;candidate=dlg.locator('article').filter(has_text='Sudden Charge');candidate.wait_for();assert candidate.get_attribute('data-eligibility')=='blocked';candidate.locator('.mp-feat-toggle').click();candidate.locator('.mp-description').wait_for();assert candidate.get_by_role('button',name='Talent planen' if de else 'Plan feat').count()==0;dlg.locator('.mp-dialog-close').click();assert page.evaluate('!mockFlags.get("pf2e-mobile-player:advancement-a")?.retraining.old')
  assert page.get_by_role('button',name='Plan mit Leveler prüfen' if de else 'Check plan with Leveler',exact=True).count()==0;page.locator('.mp-level-bar select').select_option('4');dependent=page.locator('[data-rule-key="later"]');dependent.locator('.mp-auto-rule').wait_for();page.wait_for_function('document.querySelector("[data-rule-key=later]")?.dataset.eligibility==="blocked"');assert page.evaluate('actorWrites')==0;assert not errors,errors
  if de:page.screenshot(path=str(base/'tests/automatic-review-v0721.png'))
  stored=page.evaluate('Object.fromEntries(mockFlags)');page.set_content(fixture(lang,stored),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5');assert boost.locator('.mp-attributes button').nth(3).inner_text().endswith('✓');assert not errors,errors
  print('PASS '+lang+' 393x671: historical level 5 and level 1 boosts, skill draft, ancestry/initial skill draft, Leveler preview, historical retraining, persistence, no actor writes',flush=True);page.close()
 browser.close()
