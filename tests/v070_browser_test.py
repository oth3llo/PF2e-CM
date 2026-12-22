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
 html=html.replace("const dictionary=await fetch('../lang-v0714/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/lp).read_text()+';')
 html=html.replace("await import('../src-v0714/main.mjs');",'window.INITIAL_FLAGS='+json.dumps(initial or {},ensure_ascii=False)+';'+extra+modules)
 return html.replace('<link rel="stylesheet" href="../styles-v0714/mobile.css">','<style>'+styles+'</style>')

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang in ['de','en']:
  page=browser.new_page(viewport={'width':393,'height':671},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture(lang),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5')
  page.locator('.mp-attributes button').first.click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.boosts[5]?.length===1');page.wait_for_timeout(200)
  page.locator('.mp-line').filter(has_text='Athletics' if lang=='en' else 'Athletik').get_by_role('button',name='+',exact=True).click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.skills[5]?.length===1');page.wait_for_timeout(200)
  page.locator('.mp-level-bar select').select_option('2');page.get_by_role('button',name='Umlernen planen' if lang=='de' else 'Plan retraining',exact=True).click();d=page.locator('dialog[open]').last;d.locator('article').filter(has_text='Battle Medicine').locator('.mp-feat-toggle').click();d.locator('article').filter(has_text='Battle Medicine').get_by_role('button',name='Talent planen' if lang=='de' else 'Plan feat').click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.retraining.ownedcraft?.id==="skillB"');assert page.evaluate('actorWrites')==0;assert not errors,errors
  stored=page.evaluate('Object.fromEntries(mockFlags)');page.set_content(fixture(lang,stored),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5');assert page.locator('.mp-attributes button').first.inner_text().endswith('✓');page.locator('.mp-level-bar select').select_option('2');assert 'Kampfmedizin' in page.locator('.mp-plan-slots').inner_text() if lang=='de' else 'Battle Medicine' in page.locator('.mp-plan-slots').inner_text();print('PASS '+lang+' 393x671: boosts, skill increase, historical retraining, persistence, no actor writes',flush=True);page.close()
 browser.close()
