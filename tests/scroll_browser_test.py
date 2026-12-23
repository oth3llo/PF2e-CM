from pathlib import Path
import re
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
fixture=(base/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang="de";').replace("const dictionary=await fetch('../lang-v0725/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/'lang-v0725/de.json').read_text()+';')
code='\n'.join(re.sub(r'^import .*?;\s*$','',(base/'src-v0725'/n).read_text(),flags=re.M).replace('export ','') for n in ('roll-ui.mjs','i18n.mjs','adapter.mjs','inventory.mjs','item-names.mjs','mobile-warning.mjs','spells.mjs','compendium.mjs','language.mjs','planner.mjs','description.mjs','main.mjs'))
fixture=fixture.replace("await import('../src-v0725/main.mjs');",'''const mockGroup={id:2,maxRank:2,label:'Grad 2',uses:{max:35},active:Array.from({length:35},(_,i)=>({spell:{id:'s'+i,name:'Zauber '+i,rank:2,system:{cast:{focusPoints:0}},toMessage:async()=>{}},castRank:2,expended:false}))};const mockEntry={id:'entry1',name:'Arkan',getSheetData:async()=>{await new Promise(r=>setTimeout(r,70));return {isPrepared:true,groups:[mockGroup]}},cast:async(s,o)=>{mockGroup.active[o.slotId].expended=true;callbacks.updateItem?.();}};a.spellcasting={collections:new Map([['entry1',{id:'entry1',entry:mockEntry}]])};window.refreshActor=()=>callbacks.updateActor?.();\n'''+code+'\n').replace('<link rel="stylesheet" href="../styles-v0725/mobile.css">','<style>'+ '\n'.join((base/'styles-v0725'/n).read_text() for n in ('tokens.css','mobile.css','design-system.css','compact.css','rpg.css','codex.css'))+'</style>')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in ((320,700),(393,671),(768,1024),(1024,768)):
  page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(5000)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.set_content(fixture,wait_until='domcontentloaded');page.wait_for_load_state('networkidle');page.locator('.mp-root').wait_for() if page.locator('.mp-root').count() else page.locator('.mp-launcher').click();page.get_by_role('button',name='Zauber',exact=True).click()
  card=page.locator('.mp-spell-card').nth(23);card.wait_for();card.evaluate('(e)=>{const p=e.closest("main");p.scrollTop=e.offsetTop-p.offsetTop-15;}');card.get_by_role('button',name='Zauber wirken').scroll_into_view_if_needed();before=card.evaluate('(e)=>e.getBoundingClientRect().top-e.closest("main").getBoundingClientRect().top');card.get_by_role('button',name='Zauber wirken').click();card.get_by_text('Verbraucht',exact=False).wait_for();page.wait_for_function('document.querySelector("main").dataset.loading === "false"');after=card.evaluate('(e)=>e.getBoundingClientRect().top-e.closest("main").getBoundingClientRect().top');assert abs(before-after)<=3,(w,before,after)
  page.evaluate('window.refreshActor()');page.wait_for_timeout(200);after2=card.evaluate('(e)=>e.getBoundingClientRect().top-e.closest("main").getBoundingClientRect().top');assert abs(before-after2)<=3,(w,before,after2)
  assert page.locator('.mp-tabs svg').count()==11;assert page.locator('.mp-main').evaluate('(e)=>e.scrollWidth<=e.clientWidth');assert not errors,errors
  if w==393:page.screenshot(path=str(base/'tests/spellbook-preview.png'))
  print(f'PASS {w}x{h}: long spell list, cast and GM refresh preserve anchor, eleven navigation icons, no horizontal content overflow');page.close()
 browser.close()
