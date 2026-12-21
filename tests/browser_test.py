from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True, executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8765/tests/demo.html')
    page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='Mobile player').click()
    assert page.get_by_role('combobox',name='Character').locator('option').count()==1
    page.get_by_role('button',name='Hit points decrease').click()
    page.get_by_text('18 / 19',exact=True).wait_for()
    page.get_by_role('button',name='Hero points increase').click()
    page.get_by_text('2 / 3',exact=True).wait_for()
    for t in ['Build','Defense','Offense','Gear','Skills','Spells','Pets','Feats','Actions','About']:
        page.get_by_role('button',name=t,exact=True).click()
        assert page.get_by_role('button',name=t,exact=True).get_attribute('aria-pressed')=='true'
    page.get_by_role('button',name='Skills',exact=True).click()
    page.get_by_role('button',name='Roll',exact=True).last.click()
    assert page.evaluate('window.rolled')
    page.evaluate('window.mockActor.update({"system.attributes.hp.value":12})')
    page.get_by_text('12 / 19',exact=True).wait_for()
    page.get_by_role('button',name='About',exact=True).click()
    assert page.locator('.mp-root').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    page.screenshot(path=str(Path(__file__).parent/'preview.png'))
    page.get_by_role('button',name='Close').click()
    assert page.locator('.mp-root').count()==0
    assert not errors,errors
    browser.close()
    print('PASS: mocked browser, ownership, counters, all tabs, roll, hook, layout, close; no page errors')
