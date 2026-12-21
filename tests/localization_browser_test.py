"""Exercise production JS/CSS with mock Foundry data via Playwright route interception.
No external HTTP server needed; this is not a live Foundry test.
"""
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
import mimetypes
import os
ROOT=Path(__file__).resolve().parents[1]

def serve(route):
    p=(ROOT/unquote(urlparse(route.request.url).path).lstrip('/')).resolve()
    if not p.is_relative_to(ROOT) or not p.is_file():
        route.fulfill(status=404,body='Not found');return
    route.fulfill(status=200,content_type='text/javascript' if p.suffix=='.mjs' else mimetypes.guess_type(p.name)[0] or 'application/octet-stream',body=p.read_bytes())

def check(page,lang):
    de=lang=='de'
    page.goto('http://mobile-player.test/tests/demo.html?lang='+lang)
    page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='Mobiler Charakter' if de else 'Mobile player',exact=True).click()
    ac=page.locator('.mp-ac')
    assert ac.locator('.mp-ac-label').inner_text()==('RK' if de else 'AC')
    assert ac.get_attribute('aria-label')==('Rüstungsklasse: 14' if de else 'Armor class: 14')
    assert ac.evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    assert page.locator('.mp-vitals').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    assert page.get_by_role('combobox',name='Charakter' if de else 'Character').locator('option').count()==1
    page.get_by_role('button',name='Trefferpunkte verringern' if de else 'Hit points decrease').click()
    page.get_by_text('18 / 19',exact=True).wait_for()
    tabs=['Entwicklung','Übersicht','Verteidigung','Angriff','Ausrüstung','Fertigkeiten','Zauber','Begleiter','Talente','Aktionen'] if de else ['Build','About','Defense','Offense','Gear','Skills','Spells','Pets','Feats','Actions']
    for t in tabs:
        page.get_by_role('button',name=t,exact=True).click()
        assert page.get_by_role('button',name=t,exact=True).get_attribute('aria-pressed')=='true'
        assert page.locator('.mp-root').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
    page.get_by_role('button',name=tabs[2],exact=True).click()
    page.get_by_role('combobox',name='Zustand hinzufügen' if de else 'Condition to add').locator('option[value="frightened"]').get_by_text('Verängstigt' if de else 'Frightened',exact=True).count()
    assert page.get_by_role('combobox',name='Zustand hinzufügen' if de else 'Condition to add').locator('option[value="frightened"]').inner_text()==('Verängstigt' if de else 'Frightened')
    page.get_by_role('button',name=tabs[5],exact=True).click()
    page.get_by_role('searchbox',name='Fertigkeiten suchen' if de else 'Search skills').fill('Athletik' if de else 'Athletics')
    page.get_by_text('Athletik' if de else 'Athletics',exact=True).wait_for()
    page.get_by_role('button',name='Würfeln' if de else 'Roll',exact=True).click()
    assert page.evaluate('window.rolled')
    page.get_by_role('button',name=tabs[4],exact=True).click()
    page.get_by_text('Langschwert' if de else 'Longsword',exact=True).wait_for()
    page.evaluate('window.mockActor.update({"system.attributes.hp.value":12})')
    page.get_by_text('12 / 19',exact=True).wait_for()
    page.get_by_role('button',name=tabs[1],exact=True).click()
    if de: page.screenshot(path=str(ROOT/'tests/preview-de.png'))
    page.get_by_role('button',name='Schließen' if de else 'Close',exact=True).click()
    assert page.locator('.mp-root').count()==0

with sync_playwright() as p:
    options={'headless':True,'args':['--no-sandbox']}
    if os.path.exists('/usr/bin/chromium'): options['executable_path']='/usr/bin/chromium'
    browser=p.chromium.launch(**options)
    for lang in ['de','en']:
        for width in [320,375,390]:
            page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
            page.route('http://mobile-player.test/**',serve)
            errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            check(page,lang)
            assert not errors,errors
            page.close()
            print(f'PASS: {lang}, {width}px, all eleven tabs, localized names, search, roll, sync and layout')
    browser.close()
