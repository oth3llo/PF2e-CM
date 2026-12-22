from pathlib import Path
import re
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
fixture=(base/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang="de";').replace("const dictionary=await fetch('../lang-v0714/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/'lang-v0714/de.json').read_text()+';')
code='\n'.join(re.sub(r'^import .*?;\s*$','',(base/'src-v0714'/n).read_text(),flags=re.M).replace('export ','') for n in ('roll-ui.mjs','i18n.mjs','adapter.mjs','inventory.mjs','item-names.mjs','mobile-warning.mjs','spells.mjs','compendium.mjs','language.mjs','planner.mjs','description.mjs','main.mjs'))
fixture=fixture.replace("await import('../src-v0714/main.mjs');",'''sword.name='Holzschild/Wooden Shield'; game.modules.set('lang-de-pf2e',{active:true}); sword.img='data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="44" height="44"/%3E'; sword.system.traits={value:['invested']}; a.toggleInvested=async()=>{sword.isInvested=!sword.isInvested;};\n'''+code+'\n').replace('<link rel="stylesheet" href="../styles-v0714/mobile.css">','<style>'+ '\n'.join((base/'styles-v0714'/n).read_text() for n in ('tokens.css','mobile.css','design-system.css','compact.css','rpg.css','codex.css'))+'\nbutton{height:32px;white-space:nowrap;line-height:32px}</style>')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width in (320,390,768):
  page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True,user_agent='iPhone')
  page.set_default_timeout(4000)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(fixture,wait_until='domcontentloaded');page.wait_for_load_state('networkidle')
  (page.locator('.mp-root').wait_for() if page.locator('.mp-root').count() else page.locator('.mp-launcher').click());page.get_by_role('button',name='Ausrüstung',exact=True).click()
  page.get_by_role('searchbox').fill('Wooden Shield')
  card=page.locator('.mp-gear-header');assert card.count()==1
  assert 'Wooden Shield' not in card.inner_text() and 'Holzschild' in card.inner_text();assert 'Nicht investiert' in card.inner_text()
  assert card.evaluate('(e)=>{const a=e.getBoundingClientRect(),b=e.querySelector("strong").getBoundingClientRect();return b.right<=a.right && b.bottom<=a.bottom && b.left>=a.left && b.top>=a.top}')
  card.click();page.get_by_role('button',name='Investieren',exact=True).click();page.get_by_text('Investiert',exact=True).wait_for()
  page.evaluate('''()=>{let n=document.createElement('div');n.id='notifications';for(const text of ['Foundry Virtual Tabletop requires a usable window dimension of 1024px by 768px or greater. The current window are 393px by 671px.','Foundry VTT WebGL error']){let c=document.createElement('div');c.className='notification';c.textContent=text;n.append(c)}document.body.append(n)}''')
  page.wait_for_function("document.querySelector('#notifications .notification').style.display==='none'")
  assert page.locator('#notifications .notification').nth(1).evaluate('(e)=>e.style.display!=="none"')
  assert not errors,errors
  print(f'PASS {width}px: long name, bilingual search, investment, targeted warning filter',flush=True);page.close()
 browser.close()
