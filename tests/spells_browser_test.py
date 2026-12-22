from pathlib import Path
import re
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
fixture=(base/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang="de";').replace("const dictionary=await fetch('../lang-v0711/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/'lang-v0711/de.json').read_text()+';')
code='\n'.join(re.sub(r'^import .*?;\s*$','',(base/'src-v0711'/n).read_text(),flags=re.M).replace('export ','') for n in ('roll-ui.mjs','i18n.mjs','adapter.mjs','inventory.mjs','item-names.mjs','mobile-warning.mjs','spells.mjs','compendium.mjs','language.mjs','planner.mjs','description.mjs','main.mjs'))
fixture=fixture.replace("await import('../src-v0711/main.mjs');",'''game.modules.set('lang-de-pf2e',{active:true});a.system.resources.focus={value:1,max:2};const mockSpell={id:'spell1',name:'Ausserordentlich langer Zaubername/Long spell name',rank:1,system:{cast:{focusPoints:0}},toMessage:async()=>{}};const mockGroup={id:2,maxRank:2,label:'Grad 2',uses:{max:2},active:[null,{spell:mockSpell,castRank:2,expended:false}]};const mockEntry={id:'entry1',name:'Arkan',getSheetData:async()=>({isPrepared:true,groups:[mockGroup]}),cast:async(s,o)=>{window.castOptions=o;mockGroup.active[o.slotId].expended=true;}};a.spellcasting={collections:new Map([['entry1',{id:'entry1',entry:mockEntry}]])};\n'''+code+'\n').replace('<link rel="stylesheet" href="../styles-v0711/mobile.css">','<style>'+ '\n'.join((base/'styles-v0711'/n).read_text() for n in ('tokens.css','mobile.css','design-system.css','compact.css','rpg.css','codex.css'))+'\nbutton{height:32px;white-space:nowrap;line-height:32px}</style>')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (320,390,768):
  page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(4000)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture,wait_until='domcontentloaded');page.wait_for_load_state('networkidle')
  (page.locator('.mp-root').wait_for() if page.locator('.mp-root').count() else page.locator('.mp-launcher').click());page.get_by_role('button',name='Zauber',exact=True).click()
  page.get_by_role('searchbox').fill('Long spell');card=page.locator('.mp-spell-card');card.wait_for()
  assert 'Long spell name' not in card.inner_text();assert card.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
  page.get_by_role('button',name='Zauber wirken').click();page.get_by_text('Verbraucht',exact=False).wait_for();assert page.get_by_role('button',name='Zauber wirken').is_disabled();assert page.evaluate('window.castOptions.slotId')==1;assert page.evaluate('window.castOptions.rank')==2
  assert not errors,errors
  print(f'PASS {width}px: bilingual search, wrapping, cast rank and slot, expended state, persistent view',flush=True);page.close()
 browser.close()
