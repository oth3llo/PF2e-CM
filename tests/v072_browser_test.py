"""Approved Pathbuilder interaction: inline read-only invalid feats, automatic
historical dependency propagation, actual manifest module graph, no actor writes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from json import dumps

base=Path(__file__).resolve().parents[1]
# Reuse the pre-existing Foundry simulation and module graph without running its test loop.
ns={'__file__':str(base/'tests/v060_browser_test.py')}
exec((base/'tests/v060_browser_test.py').read_text().split('with sync_playwright() as p:')[0],ns)
base_extra=ns['extra']
list_extra=r'''
for(const f of feats){f.system.prerequisites={value:[]};f.system.rules=[];f.system.description={value:'<p>Eine kurze Talentbeschreibung mit <strong>Regeltext</strong>.</p><section class="secret">GM secret</section>'};f.getDescription=async()=>({value:f.system.description.value});}
const add=(id,name,l,req,rarity='common')=>{const f=makeFeat(id,name,'class',l,['fighter']);f.system.prerequisites={value:req.map(value=>({value}))};f.system.traits.rarity=rarity;f.system.rules=[];f.getDescription=async()=>({value:'<p>Die Beschreibung bleibt auch bei gesperrten Talenten vollständig lesbar.</p><p><strong>Wirkung:</strong> Beispielregel zur Browserprüfung.</p><section class="secret">GM secret</section>'});feats.push(f);return f;};
const missing=add('needs-slice','Abwehrtechnik/Guarded Technique',4,['Double Slice']);
const unknown=add('campaign','Kampagnentalent/Campaign Feat',1,['Campaign requirement'],'rare');
const stale=add('stale','Veralteter Index/Stale Index',1,['Double Slice']);
const oldIndex=featPack.getIndex;featPack.getIndex=async()=>{const index=await oldIndex();index.set(stale.id,{...stale,system:{...stale.system,prerequisites:{value:[]}}});return index;};
'''
chain_extra=r'''
a.level=20;a.system.details.level={value:20};a.system.build={attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','int'],5:['str','dex','con','wis'],10:['str','dex','con','int'],15:['str','dex','con','wis'],20:['str','dex','con','wis']},flaws:{ancestry:[]}}};
a.system.abilities={str:{mod:6,base:6},dex:{mod:4,base:4},con:{mod:5,base:5},int:{mod:2,base:2},wis:{mod:4,base:4},cha:{mod:0,base:0}};
a.ancestry={name:'Human',slug:'human',type:'ancestry',system:{boosts:{a:{value:['str','dex','con','int','wis','cha'],selected:'str'},b:{value:['str','dex','con','int','wis','cha'],selected:'dex'}}}};
const old=makeFeat('original','Doppelschnitt/Double Slice','class',1,['fighter']);old.system.slug='double-slice';old.system.level.taken=1;old.system.prerequisites={value:[]};old.system.rules=[];
const later=makeFeat('later','Abhängiges Talent/Dependent Feat','class',4,['fighter']);later.system.slug='dependent-feat';later.system.level.taken=4;later.system.prerequisites={value:[{value:'Double Slice'}]};later.system.rules=[];
const third=makeFeat('third','Folgetalent/Third Feat','class',8,['fighter']);third.system.level.taken=8;third.system.prerequisites={value:[{value:'Dependent Feat'}]};third.system.rules=[];
const replacement=makeFeat('new','Anderes Talent/Replacement Feat','class',1,['fighter']);replacement.system.prerequisites={value:[]};replacement.system.rules=[];
a.items.contents.push(old,later,third);feats.push(old,later,third,replacement);
'''

def fixture(lang,extra,initial=None):
 ns['extra']=base_extra+extra
 return ns['fixture'](lang,initial)

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang in ['de','en']:
  de=lang=='de';page=browser.new_page(viewport={'width':393,'height':671},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(10000);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture(lang,list_extra),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-plan-slot').first.locator('button').first.click();d=page.locator('dialog[open]');d.locator('.mp-feat-option').first.wait_for();
  assert 'Leveler' not in d.inner_text();assert 'Leveler' not in page.locator('.mp-main').inner_text();assert d.locator('.mp-feat-option').filter(has_text='Double Slice').get_attribute('data-eligibility')=='met';
  high=d.locator('.mp-feat-option').filter(has_text='Too High');missing=d.locator('.mp-feat-option').filter(has_text='Guarded Technique');unknown=d.locator('.mp-feat-option').filter(has_text='Campaign Feat');stale=d.locator('.mp-feat-option').filter(has_text='Stale Index');
  assert high.get_attribute('data-eligibility')=='blocked';assert missing.get_attribute('data-eligibility')=='blocked';assert unknown.get_attribute('data-eligibility')=='blocked';assert stale.get_attribute('data-eligibility')=='met'
  states=d.locator('.mp-feat-option').evaluate_all('(nodes)=>nodes.map(n=>n.dataset.eligibility)');order={'met':0,'blocked':1};assert [order[x] for x in states]==sorted(order[x] for x in states)
  assert high.locator('.mp-feat-title strong').evaluate('(n)=>getComputedStyle(n).color')=='rgb(224, 138, 126)'
  missing.locator('.mp-feat-toggle').click();missing.locator('.mp-description').wait_for();assert missing.get_by_role('button',name='Talent planen' if de else 'Plan feat').count()==0;assert 'Double Slice' in missing.inner_text();assert 'GM secret' not in missing.inner_text();assert 'Leveler' not in missing.inner_text();assert missing.locator('.mp-feat-toggle').get_attribute('aria-expanded')=='true';assert page.locator('dialog[open]').count()==1
  if de:
   missing.locator('.mp-feat-toggle').evaluate('(n)=>n.scrollIntoView({block:"center"})');page.screenshot(path=str(base/'tests/feat-browser-v0721.png'))
  high.locator('.mp-feat-toggle').click();high.locator('.mp-description').wait_for();assert high.get_by_role('button',name='Talent planen' if de else 'Plan feat').count()==0;assert missing.locator('.mp-feat-detail').is_hidden()
  stale.locator('.mp-feat-toggle').click();stale.locator('.mp-description').wait_for();assert stale.get_attribute('data-eligibility')=='blocked';assert stale.get_by_role('button',name='Talent planen' if de else 'Plan feat').count()==0
  assert page.evaluate('mockFlags.get("pf2e-mobile-player:plan-a")===undefined');assert page.evaluate('actorWrites')==0
  unknown.locator('.mp-feat-toggle').click();unknown.locator('.mp-description').wait_for();assert unknown.get_by_role('button',name='Talent planen' if de else 'Plan feat').count()==0;assert unknown.locator('.mp-feat-title strong').evaluate('(n)=>getComputedStyle(n).color')=='rgb(224, 138, 126)';assert unknown.get_attribute('data-eligibility')=='blocked'
  d.locator('.mp-dialog-close').click();assert not errors,errors
  print('PASS '+lang+' 393x671: ordered eligibility states, red titles, inline readable blocked choices, document recheck, unknown blocked, no engine labels or actor writes',flush=True)
  page.close()
  page=browser.new_page(viewport={'width':393,'height':671},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(10000);errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture(lang,chain_extra),wait_until='domcontentloaded');page.locator('.mp-root').wait_for();page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('1');page.get_by_role('button',name='Umlernen planen' if de else 'Plan retraining',exact=True).first.click();d=page.locator('dialog[open]');r=d.locator('.mp-feat-option').filter(has_text='Replacement Feat');r.locator('.mp-feat-toggle').click();r.get_by_role('button',name='Talent planen' if de else 'Plan feat').click();page.wait_for_function('mockFlags.get("pf2e-mobile-player:advancement-a")?.retraining.original?.id==="new"');d.wait_for(state='detached')
  page.wait_for_function('document.querySelector(".mp-level-bar option[value=\\"4\\"]")?.textContent.includes("⚠")&&document.querySelector(".mp-level-bar option[value=\\"8\\"]")?.textContent.includes("⚠")')
  page.locator('.mp-level-bar select').select_option('4');later=page.locator('[data-rule-key="later"]');page.wait_for_function('document.querySelector("[data-rule-key=later]")?.dataset.eligibility==="blocked"');assert ('Voraussetzungen nicht erfüllt.' if de else 'Prerequisites not met.') in later.inner_text()
  if de:page.screenshot(path=str(base/'tests/historical-conflict-v0721.png'))
  page.locator('.mp-level-bar select').select_option('8');page.wait_for_function('document.querySelector("[data-rule-key=third]")?.dataset.eligibility==="blocked"');assert page.evaluate('actorWrites')==0
  page.locator('.mp-level-bar select').select_option('1');page.locator('.mp-plan-slots').get_by_role('button',name='Entfernen' if de else 'Remove',exact=True).click();page.wait_for_function('!mockFlags.get("pf2e-mobile-player:advancement-a")?.retraining.original');page.locator('.mp-level-bar select').select_option('8');page.wait_for_function('document.querySelector("[data-rule-key=third]")?.dataset.eligibility==="met"');assert page.evaluate('actorWrites')==0;assert not errors,errors
  print('PASS '+lang+' 393x671: automatic level 1 -> 4 -> 8 conflict, reset clears dependency errors, active actor unchanged',flush=True);page.close()
 browser.close()
