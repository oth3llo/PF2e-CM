from pathlib import Path
import re
from playwright.sync_api import sync_playwright
base=Path(__file__).resolve().parents[1]
code='\n'.join(re.sub(r'^import .*?;\s*$','',(base/'src-v0716'/n).read_text(),flags=re.M).replace('export ','') for n in ('roll-ui.mjs','i18n.mjs','adapter.mjs','inventory.mjs','item-names.mjs','mobile-warning.mjs','spells.mjs','compendium.mjs','language.mjs','planner.mjs','description.mjs','main.mjs'))
styles='\n'.join((base/'styles-v0716'/n).read_text() for n in ('tokens.css','mobile.css','design-system.css','compact.css','rpg.css','codex.css'))
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang in ('de','en'):
  fixture=(base/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang='+repr(lang)+';').replace("const dictionary=await fetch('../lang-v0716/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/f'lang-v0716/{lang}.json').read_text()+';')
  fixture=fixture.replace("await import('../src-v0716/main.mjs');",code+'\n').replace('<link rel="stylesheet" href="../styles-v0716/mobile.css">','<style>'+styles+'</style>')
  for w,h in ((320,700),(393,671),(768,1024),(1024,768)):
   page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(5000)
   errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.set_content(fixture,wait_until='domcontentloaded');page.wait_for_load_state('networkidle');page.locator('.mp-root').wait_for() if page.locator('.mp-root').count() else page.locator('.mp-launcher').click()
   root=page.locator('.mp-root');assert root.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
   for idx in range(11):
    page.locator('.mp-tabs button').nth(idx).click();page.wait_for_function('document.querySelector("main").dataset.loading !== "true"')
    assert page.locator('.mp-main').evaluate('(e)=>e.scrollWidth<=e.clientWidth'),(lang,w,idx,'main overflow')
    assert root.evaluate('(e)=>e.scrollWidth<=e.clientWidth'),(lang,w,idx,'root overflow')
    assert page.locator('.mp-tabs button[aria-current=page]').count()==1
    assert page.locator('.mp-tabs button svg').count()==11
    assert page.locator('.mp-main').evaluate('(e)=>e.clientHeight>0'),(lang,w,idx,'no space for content')
    if lang=='de' and w==393 and idx in (1,2,3,4,5):page.screenshot(path=str(base/f'tests/audit-tab-{idx}.png'))
   assert not errors,errors
   print(f'PASS {lang} {w}x{h}: all eleven tabs, no root/content horizontal overflow, icons and active navigation',flush=True);page.close()
 browser.close()
