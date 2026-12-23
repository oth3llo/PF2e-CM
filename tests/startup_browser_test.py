"""Exercise the complete native ES-module graph in a mock Foundry browser.
Blob URLs replace relative URLs because the test runner blocks localhost HTTP.
Exports/imports are not removed or concatenated. The manifest is the entry point.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parents[1]
manifest = json.loads((base / 'module.json').read_text())
entry = Path(manifest['esmodules'][0])
files = {p.name: p.read_text() for p in (base / entry.parent).glob('*.mjs')}
styles = '\n'.join((base / s).read_text() for s in manifest['styles'])
modules = '''const sources = %s;
const moduleUrls = new Map();
function moduleUrl(name, stack = []) {
  if (moduleUrls.has(name)) return moduleUrls.get(name);
  if (stack.includes(name)) throw new Error('Circular test import: ' + name);
  if (!(name in sources)) throw new Error('Missing module: ' + name);
  const source = sources[name].replace(/(from\\s*['"])\\.\\/([^'"\\n]+)(['"])/g,
    (_, before, dep, after) => before + moduleUrl(dep, [...stack, name]) + after);
  const resolved = source.replace(/(import\\s*\\(\\s*['"])\\.\\/([^'"\\n]+)(['"]\\s*\\))/g, (_, a, dep, b) => a + moduleUrl(dep, [...stack, name]) + b);
  const url = URL.createObjectURL(new Blob([resolved], {type:'text/javascript'}));
  moduleUrls.set(name, url);
  return url;
}
await import(moduleUrl(%s));
window.testModuleImported = true;
''' % (json.dumps(files, ensure_ascii=False), json.dumps(entry.name))

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for lang, width, gm, mobile, override, empty in [
        ('de',393,False,True,None,False),
        ('en',768,False,True,None,False),
        ('en',1200,False,False,None,False),
        ('de',393,True,True,None,False),
        ('de',393,False,True,'0',False),
        ('en',393,False,True,None,True),
    ]:
        fixture = (base/'tests/demo.html').read_text()
        fixture = fixture.replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang='+json.dumps(lang)+';')
        langpath = next(l['path'] for l in manifest['languages'] if l['lang']==lang)
        fixture = fixture.replace("const dictionary=await fetch('../lang-v0726/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (base/langpath).read_text()+';')
        setup = f"game.user.isGM={str(gm).lower()};game.modules.get('pf2e-mobile-player').version={json.dumps(manifest['version'])};"
        if empty: setup += 'game.actors.contents=[];game.user.character=null;'
        if override is not None:
            setup += "const RealParams=window.URLSearchParams;window.URLSearchParams=class extends RealParams{get(k){return k==='mobile-player'?'0':super.get(k)}};"
        fixture = fixture.replace("await import('../src-v0726/main.mjs');",setup+modules)
        fixture = fixture.replace('<link rel="stylesheet" href="../styles-v0726/mobile.css">','<style>'+styles+'</style>')
        page = browser.new_page(viewport={'width':width,'height':671 if width<700 else 1024},is_mobile=mobile,has_touch=mobile,user_agent='iPhone' if mobile else 'Desktop Chrome')
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_content(fixture, wait_until='domcontentloaded')
        page.wait_for_function('window.testModuleImported')
        page.wait_for_function("game.modules.get('pf2e-mobile-player').api")
        assert page.locator('.mp-launcher').count()==int(mobile),(lang,width,mobile)
        assert page.evaluate('window.testModuleImported'),errors
        expect_auto = mobile and not gm and override!='0'
        assert page.locator('.mp-root').count()==int(expect_auto),(lang,width,gm,override,empty,errors)
        if not expect_auto:
            if mobile: page.locator('.mp-launcher').click()
            else: page.evaluate("game.modules.get('pf2e-mobile-player').api.open()")
        page.locator('.mp-root').wait_for()
        page.locator('.mp-tabs button').last.click()
        assert manifest['version'] in page.locator('.mp-main').inner_text()
        assert page.locator('.mp-main select').count()==1
        if not empty:
            page.locator('.mp-tabs button').nth(2).click()
            assert page.locator('.mp-main button').count()>0
            page.locator('.mp-tabs button').nth(4).click()
            assert page.locator('.mp-main').inner_text()
        assert not errors,errors
        print(f'PASS {lang} {width}px gm={gm} mobile={mobile} override={override} empty={empty}: ES-module graph, startup, menu and navigation',flush=True)
        page.close()
    browser.close()
