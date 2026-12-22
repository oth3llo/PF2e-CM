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
 html=html.replace("const dictionary=await fetch('../lang-v0715/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/lp).read_text()+';')
 html=html.replace("await import('../src-v0715/main.mjs');",'window.INITIAL_FLAGS='+json.dumps(initial or {},ensure_ascii=False)+';'+extra+modules)
 return html.replace('<link rel="stylesheet" href="../styles-v0715/mobile.css">','<style>'+styles+'</style>')

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang,w,h in [('de',393,671),('en',320,700),('de',768,1024),('en',1024,768)]:
  page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,user_agent='iPhone' if w<700 else 'iPad')
  page.set_default_timeout(5000);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture(lang),wait_until='domcontentloaded');
  try:page.locator('.mp-root').wait_for()
  except Exception:print('Startup errors:',errors,flush=True);raise
  page.wait_for_load_state('networkidle')
  page.locator('.mp-tabs button').nth(2).click()
  defense=page.locator('.mp-defense');assert defense.count()==1
  assert defense.locator('.mp-health').count()==1 and defense.locator('.mp-defense-ac').inner_text().endswith('19')
  assert defense.locator('.mp-defense-saves .mp-line').count()==3
  assert defense.locator('.mp-armor-rank').count()==4
  assert defense.locator('.mp-counter').count()==0
  assert defense.locator('.mp-conditions select').bounding_box()['y']+44<=h,(w,h,defense.locator('.mp-conditions select').bounding_box())
  assert defense.evaluate('(n)=>n.scrollWidth<=n.clientWidth+1')
  if lang=='de' and w==393:page.screenshot(path=str(base/'tests/defense-v070.png'))
  defense.locator('.mp-health-summary').click();hp=defense.locator('.mp-health-edit input');hp.fill('69');defense.locator('.mp-health-edit form button').click();page.wait_for_function('mockActor.system.attributes.hp.value===69');assert page.locator('.mp-health').get_attribute('open') is not None
  page.locator('.mp-health-summary').click();page.locator('.mp-defense-saves .mp-line').first.locator('button').last.click();page.wait_for_function('window.rolled===true');assert page.locator('.mp-root').count()==1
  # Rule descriptions: actual table, compact rows, independent scroll, hidden blocks excluded.
  page.locator('.mp-tabs button').nth(8).click();page.locator('.mp-document-row').filter(has_text='Handwerksspezialist').get_by_role('button',name='Beschreibung' if lang=='de' else 'Description').click()
  desc=page.locator('.mp-description');desc.locator('table').wait_for();assert desc.locator('tbody tr').count()==18
  assert max(desc.locator('tr').evaluate_all('(rows)=>rows.map(r=>r.getBoundingClientRect().height)'))<100
  txt=desc.inner_text();assert 'GM secret' not in txt and 'GM only' not in txt and '@Check' not in txt and '@UUID' not in txt
  assert desc.locator('script,img,[onclick],[onerror],[style]').count()==0
  close=page.locator('.mp-description-dialog .mp-dialog-close');header=close.bounding_box();assert header['width']>=43 and header['height']>=43
  desc.evaluate('(n)=>n.scrollTop=n.scrollHeight');assert abs(close.bounding_box()['y']-header['y'])<=1
  assert desc.bounding_box()['y']>=page.locator('.mp-description-dialog .mp-picker-heading').bounding_box()['y']+page.locator('.mp-description-dialog .mp-picker-heading').bounding_box()['height']-1
  if lang=='de' and w==393:
   desc.evaluate('(n)=>n.scrollTop=0');page.screenshot(path=str(base/'tests/description-v070.png'))
  close.click();assert page.locator('dialog[open]').count()==0
  # Native class schedule and separately persisted plan.
  page.locator('.mp-tabs button').nth(0).click();assert page.locator('.mp-level-bar select').input_value()=='4';assert page.locator('.mp-plan-slots .mp-plan-slot').count()==3
  snapshot=page.evaluate('JSON.stringify({level:mockActor.level,system:mockActor.system,items:mockActor.items.contents.map(i=>({id:i.id,name:i.name}))})');writes=page.evaluate('actorWrites')
  page.locator('.mp-plan-slot').first.locator('button').first.click();d=page.locator('dialog[open]').last;d.locator('article').first.wait_for();assert d.locator('article').count()==4
  names=d.locator('article').all_inner_texts();assert not any('Wizard Feat' in x or 'Specialty Crafting' in x for x in names),names
  max_label='Maximale Stufe / Grad' if lang=='de' else 'Maximum level';assert d.get_by_label(max_label,exact=True).input_value()=='';high=d.locator('article').filter(has_text='Too High');assert high.get_attribute('data-eligibility')=='blocked';high.locator('.mp-feat-toggle').click();high.locator('.mp-feat-detail .mp-description').wait_for();assert high.get_by_role('button',name='Talent planen' if lang=='de' else 'Plan feat').count()==0
  d.locator('input[type=search]').fill('Double Slice');page.wait_for_function("document.querySelectorAll('dialog[open] article').length===1")
  d.locator('article .mp-feat-toggle').click();d.get_by_role('button',name='Talent planen' if lang=='de' else 'Plan feat').click();page.wait_for_function("document.querySelectorAll('dialog[open]').length===0");page.wait_for_function("document.querySelector('.mp-plan-slot')?.textContent.includes('Doppelschnitt')||document.querySelector('.mp-plan-slot')?.textContent.includes('Double Slice')")
  assert page.evaluate('mockFlags.get("pf2e-mobile-player:plan-a")[0].id')=='fighterA';assert page.evaluate('actorWrites')==writes;assert page.evaluate('JSON.stringify({level:mockActor.level,system:mockActor.system,items:mockActor.items.contents.map(i=>({id:i.id,name:i.name}))})')==snapshot
  if lang=='de' and w==393:page.screenshot(path=str(base/'tests/planner-v070.png'))
  page.locator('.mp-level-bar select').select_option('6');page.locator('.mp-plan-slot').first.locator('button').first.click();d=page.locator('dialog[open]').last;d.locator('article').first.wait_for();duplicate=d.locator('article').filter(has_text='Double Slice');assert duplicate.get_attribute('data-eligibility')=='blocked';duplicate.locator('.mp-feat-toggle').click();duplicate.locator('.mp-feat-detail .mp-description').wait_for();assert duplicate.get_by_role('button',name='Talent planen' if lang=='de' else 'Plan feat').count()==0;d.locator('.mp-dialog-close').click()
  page.locator('.mp-level-bar select').select_option('4');page.locator('.mp-plan-slot').nth(1).locator('button').first.click();d=page.locator('dialog[open]').last;d.locator('article').first.wait_for();assert d.locator('article').count()==2 and 'Battle Medicine' in d.locator('article').filter(has_text='Battle Medicine').inner_text();assert d.locator('article').filter(has_text='Specialty Crafting').get_attribute('data-eligibility')=='blocked';d.locator('.mp-dialog-close').click()
  page.locator('.mp-plan-slot').nth(2).locator('button').first.click();d=page.locator('dialog[open]').last;d.locator('article').wait_for();assert d.locator('article').count()==1 and 'Archetype' in d.locator('article').inner_text();d.locator('.mp-dialog-close').click()
  # Reload simulated by constructing the same user flag data on a new document.
  stored=page.evaluate('Object.fromEntries(mockFlags)');page.set_content(fixture(lang,stored),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();assert ('Doppelschnitt' if lang=='de' else 'Double Slice') in page.locator('.mp-plan-slot').first.inner_text()
  page.locator('.mp-plan-slot').first.get_by_role('button',name='Entfernen' if lang=='de' else 'Remove').click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:plan-a").length===0');assert not errors,errors
  print(f'PASS {lang} {w}x{h}: compact defense, HP and roll, structured rules, locked feat slots, user flag save/reload/delete, no actor writes',flush=True)
  page.close()
 browser.close()
