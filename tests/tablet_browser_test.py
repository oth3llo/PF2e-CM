"""Adaptive tablet layout: sidebar only in landscape >= 1024 px, no horizontal scroll at the six matrix sizes,
rotation keeps the same root, tab and plan level. Reuses the v060 Foundry simulation."""
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parents[1]
ns={'__file__':str(base/'tests/v060_browser_test.py')}
exec((base/'tests/v060_browser_test.py').read_text().split('with sync_playwright() as p:')[0],ns)
ns['extra']+=r'''
a.class.system=a.class.system||{};a.class.system.items={a:{name:'Bravery',level:3},b:{name:'Weapon Mastery',level:5}};
'''
SIZES=[(375,667),(430,932),(768,1024),(1024,768),(1024,1366),(1366,1024)]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w,h in SIZES:
  page=browser.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(10000)
  errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
  page.set_content(ns['fixture']('de'),wait_until='domcontentloaded');page.locator('.mp-root').wait_for()
  page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5')
  landscape=w>=1024 and w>h
  tabs=page.locator('.mp-tabs button');assert tabs.count()==11
  nav=page.locator('.mp-tabs').bounding_box()
  assert (nav['width']==224)==landscape,(w,h,nav)
  assert page.locator('.mp-side-id').is_visible()==landscape
  if landscape:
   for i in range(11):assert tabs.nth(i).bounding_box()['height']>=44
   assert page.evaluate('(()=>{const n=document.querySelector(".mp-tabs");return getComputedStyle(n).overflowY==="auto"})()')
  if w>=768:
   assert page.locator('.mp-class-features').bounding_box()['x']>page.locator('.mp-plan-slots').bounding_box()['x'],(w,h)
  else:
   assert page.locator('.mp-class-features').bounding_box()['x']==page.locator('.mp-plan-slots').bounding_box()['x']
  assert not page.evaluate('document.documentElement.scrollWidth>innerWidth||document.querySelector(".mp-main").scrollWidth>document.querySelector(".mp-main").clientWidth'),(w,h)
  assert not errors,errors
  print(f'PASS {w}x{h}: sidebar={landscape}, two columns={w>=768}, no horizontal scroll',flush=True);page.close()
 page=browser.new_page(viewport={'width':1024,'height':768},is_mobile=True,has_touch=True,user_agent='iPhone');page.set_default_timeout(10000)
 page.set_content(ns['fixture']('de'),wait_until='domcontentloaded');page.locator('.mp-root').wait_for()
 page.locator('.mp-tabs button').nth(0).click();page.locator('.mp-level-bar select').select_option('5');page.evaluate('window.__root=document.querySelector(".mp-root")')
 page.set_viewport_size({'width':768,'height':1024});page.wait_for_timeout(300)
 assert page.evaluate('window.__root===document.querySelector(".mp-root")');assert page.locator('.mp-level-bar select').input_value()=='5'
 assert page.locator('.mp-tabs button.active').inner_text()=='Entwicklung'
 print('PASS rotation: same root, level 5 and Development tab kept',flush=True)
 browser.close()
