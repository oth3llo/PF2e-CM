from pathlib import Path
import re, json
base=Path(__file__).resolve().parents[1]
# Inline mock fixture and application sources, without requiring an HTTP server.
# This tests the real source behavior in a synthetic DOM, not Foundry itself.
fixture=(base/"tests/demo.html").read_text()
fixture=fixture.replace('const lang=new URLSearchParams(location.search).get(\'lang\')===\'de\'?\'de\':\'en\';', 'const lang="de";')
fixture=fixture.replace("const dictionary=await fetch('../lang-v0715/'+lang+'.json').then(r=>r.json());", "const dictionary="+(base/"lang-v0715/de.json").read_text()+";")
code="\n".join(re.sub(r"^import .*?;\s*$", "", (base/"src-v0715"/name).read_text(),flags=re.M).replace("export ","") for name in ("roll-ui.mjs","i18n.mjs","adapter.mjs","inventory.mjs","item-names.mjs","mobile-warning.mjs","spells.mjs","compendium.mjs","planner.mjs","description.mjs","main.mjs"))
fixture=fixture.replace("await import('../src-v0715/main.mjs');",code+"\n")
fixture=fixture.replace('<link rel="stylesheet" href="../styles-v0715/mobile.css">',"<style>"+'\n'.join((base/'styles-v0715'/n).read_text() for n in ('tokens.css','mobile.css','design-system.css','compact.css','rpg.css','codex.css'))+"</style>")
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox','--allow-file-access-from-files'])
    for width in (320,375,390,768):
        page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(fixture)
        page.wait_for_load_state('networkidle')
        page.get_by_role('button',name='Mobiler Charakter').click(timeout=5000)
        page.get_by_role('button',name='Angriff',exact=True).click()
        buttons=page.locator('.mp-strike-variant')
        assert buttons.count()==3
        assert page.locator('.mp-strike-value').all_text_contents()==['+13','+9','+5']
        rects=[buttons.nth(i).bounding_box() for i in range(3)]
        assert max(r['y'] for r in rects)-min(r['y'] for r in rects)<2
        assert all(r['width']>=44 for r in rects)
        assert rects[0]['x']<rects[1]['x']<rects[2]['x']
        page.evaluate('window.savedRoot=document.querySelector(".mp-root")')
        buttons.first.click()
        dialog=page.locator('.mp-native-roll')
        dialog.wait_for()
        assert dialog.evaluate('(e)=>Number(getComputedStyle(e).zIndex)>Number(getComputedStyle(document.querySelector(".mp-root")).zIndex)')
        page.get_by_role('button',name='Confirm mock roll').click()
        assert page.evaluate('window.savedRoot===document.querySelector(".mp-root")')
        page.locator('.mp-damage-grid button').first.click()
        page.get_by_role('button',name='Cancel mock roll').click()
        assert page.evaluate('window.savedRoot===document.querySelector(".mp-root")')
        page.get_by_role('button',name='Fertigkeiten',exact=True).click()
        page.locator('.mp-option input').uncheck()
        page.get_by_role('button',name='Würfeln',exact=True).first.click()
        page.get_by_role('button',name='Confirm mock roll').click()
        assert page.evaluate('window.savedRoot===document.querySelector(".mp-root")')
        page.evaluate('window.mockChat(true)')
        page.locator('.mp-roll-result strong').get_by_text('17',exact=True).wait_for()
        page.evaluate('window.mockChat(false)')
        page.locator('.mp-roll-result').wait_for(state='detached')
        page.get_by_role('button',name='Ausrüstung',exact=True).click()
        page.get_by_role('searchbox',name='Inventar durchsuchen').fill('Langschwert')
        page.locator('.mp-gear-header').get_by_text('Langschwert',exact=True).click()
        page.get_by_role('button',name='Einhändig halten').click()
        page.wait_for_function('window.mockActor.items.contents[1].isEquipped===true')
        page.get_by_role('spinbutton',name='Menge').fill('3')
        page.get_by_role('button',name='Menge setzen').click()
        page.wait_for_function('window.mockActor.items.contents[1].system.quantity===3')
        page.get_by_role('searchbox',name='Inventar durchsuchen').fill('Heiltrank')
        page.locator('.mp-gear-header').get_by_text('Heiltrank',exact=True).click()
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button',name='Verbrauchen',exact=True).click()
        page.wait_for_function('window.mockActor.items.contents[2].quantity===1')
        assert page.evaluate('window.savedRoot===document.querySelector(".mp-root")')
        assert not errors,errors
        page.close()
        print(f'PASS: {width}px, one-row MAP, attack confirm, damage cancel, skill dialog, root retained, inventory search, equip, quantity, consume')
    browser.close()
