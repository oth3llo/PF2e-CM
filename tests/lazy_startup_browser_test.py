"""Exercise the complete native ES-module graph through Blob URLs (offline browser).
No module flattening. Static and dynamic relative URLs are mapped to Blob URLs.
The optional Leveler engine is deliberately missing, syntactically invalid, or throws
at evaluation in three tests. All tests check that core gameplay survives.
"""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
MANIFEST = json.loads((BASE / 'module.json').read_text())
ENTRY = Path(MANIFEST['esmodules'][0])
FILES = {p.name:p.read_text() for p in (BASE / ENTRY.parent).glob('*.mjs')}
STYLES = '\n'.join((BASE / s).read_text() for s in MANIFEST['styles'])
EXTRA = r'''
const flags = new Map(); game.user.getFlag=(scope,key)=>flags.get(scope+':'+key);
game.user.setFlag=async(scope,key,val)=>{flags.set(scope+':'+key,structuredClone(val));callbacks.updateUser?.()};
window.testFlags=flags;window.actorWrites=0;const realUpdate=a.update.bind(a);a.update=async p=>{window.actorWrites++;return realUpdate(p)};
a.level=3;a.system.details.level={value:3};a.class.slug='fighter';a.class.system={slug:'fighter',classFeatLevels:{value:[1,2,4]},skillFeatLevels:{value:[2,4]},generalFeatLevels:{value:[3]},ancestryFeatLevels:{value:[1,5]},skillIncreaseLevels:{value:[3,5]},items:{}};
a.system.proficiencies={defenses:{light:{rank:1},medium:{rank:1},heavy:{rank:1},unarmored:{rank:1}}};
game.pf2e={settings:{variants:{fa:false,gab:false,abp:'noABP'},campaign:{mythic:'disabled'}}};
const newFeat={id:'fighter-feat',_id:'fighter-feat',name:'Testtalent/Test feat',slug:'test-feat',type:'feat',system:{slug:'test-feat',category:'class',level:{value:1},traits:{value:['fighter'],rarity:'common'},maxTakable:1,prerequisites:{value:[{value:'trained in Athletics'}]}}};
const featPack={visible:true,documentName:'Item',collection:'pf2e.feats',title:'Feats',getIndex:async()=>new Map([[newFeat.id,newFeat]]),getDocument:async()=>newFeat};game.packs.set(featPack.collection,featPack);
'''


def fixture(mode):
    files=dict(FILES)
    files['leveler-adapter.mjs']='globalThis.testEngineEvaluated=(globalThis.testEngineEvaluated??0)+1;\n'+files['leveler-adapter.mjs']
    if mode=='syntax': files['leveler-prerequisites-parsers.mjs']='export const = ;'
    if mode=='runtime': files['leveler-adapter.mjs']='globalThis.testEngineEvaluated=1;throw Error("Injected Leveler initialization failure");export const createLevelerEvaluator=()=>{};export const inspectPlanPrerequisites=()=>{};'
    if mode=='warning-filter': files['mobile-warning.mjs']=files['mobile-warning.mjs'].replace('export function installResolutionFilter(){','export function installResolutionFilter(){throw Error("injected resolution observer error");')
    # Revoked URL produces an actual rejected dynamic import, without network access.
    modules=r'''
const sources=%s,mode=%s;const moduleUrls=new Map();
function moduleUrl(name,stack=[]){
 if(moduleUrls.has(name))return moduleUrls.get(name);
 if(stack.includes(name))throw Error('Circular import '+name);
 if(!(name in sources))throw Error('Missing module '+name);
 if(mode==='missing'&&name==='leveler-adapter.mjs'){
  const url=URL.createObjectURL(new Blob(['export const unused=0'],{type:'text/javascript'}));URL.revokeObjectURL(url);moduleUrls.set(name,url);return url;
 }
 const source=sources[name].replace(/(from\s*['"])\.\/([^'"\n]+)(['"])/g,(_,a,dep,b)=>a+moduleUrl(dep,[...stack,name])+b);
 const resolved=source.replace(/(import\s*\(\s*['"])\.\/([^'"\n]+)(['"]\s*\))/g,(_,a,dep,b)=>a+moduleUrl(dep,[...stack,name])+b);
 const url=URL.createObjectURL(new Blob([resolved],{type:'text/javascript'}));moduleUrls.set(name,url);return url;
}
await import(moduleUrl(%s));callbacks.init?.();callbacks.setup?.();callbacks.ready();window.testReady=true;
'''%(json.dumps(files,ensure_ascii=False),json.dumps(mode),json.dumps(ENTRY.name))
    html=(BASE/'tests/demo.html').read_text().replace("const lang=new URLSearchParams(location.search).get('lang')==='de'?'de':'en';",'const lang="en";')
    lp=next(l['path'] for l in MANIFEST['languages'] if l['lang']=='en')
    html=html.replace("const dictionary=await fetch('../lang-v0722/'+lang+'.json').then(r=>r.json());",'const dictionary='+ (BASE/lp).read_text()+';')
    setup=EXTRA+f"game.modules.get('pf2e-mobile-player').version={json.dumps(MANIFEST['version'])};\n"
    html=html.replace("await import('../src-v0722/main.mjs');callbacks.ready();",setup+modules)
    return html.replace('<link rel="stylesheet" href="../styles-v0722/mobile.css">','<style>'+STYLES+'</style>')

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,mobile in [('healthy',393,True),('healthy',1200,False),('missing',393,True),('syntax',1200,False),('runtime',393,True),('warning-filter',393,True)]:
        page=browser.new_page(viewport={'width':width,'height':671 if mobile else 900},is_mobile=mobile,has_touch=mobile,user_agent='iPhone' if mobile else 'Desktop Chrome')
        page.set_default_timeout(6500)
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(fixture(mode),wait_until='domcontentloaded')
        page.wait_for_function('window.testReady===true')
        page.wait_for_function("game.modules.get('pf2e-mobile-player').api")
        assert page.locator('.mp-launcher').count()==int(mobile)
        assert page.evaluate('window.testEngineEvaluated??0')==0
        if not mobile: page.evaluate("game.modules.get('pf2e-mobile-player').api.open()")
        page.locator('.mp-root').wait_for()
        tabs=page.locator('.mp-tabs button')
        tabs.nth(2).click(); assert page.locator('.mp-main').inner_text()
        tabs.nth(4).click(); assert 'Longsword' in page.locator('.mp-main').inner_text()
        tabs.nth(0).click()
        # The planner may load its optional engine automatically; ordinary startup did not.
        page.get_by_role('button',name='Choose feat',exact=True).first.click()
        dialog=page.locator('dialog[open]').last
        candidate=dialog.locator('article').filter(has_text='Test feat');candidate.wait_for()
        bad=mode in ('missing','syntax','runtime')
        if bad:
            assert 'Rule checks unavailable. Selection disabled.' in dialog.inner_text(),dialog.inner_text()
            assert candidate.get_attribute('data-eligibility')=='blocked'
        else:
            assert candidate.get_attribute('data-eligibility') in ('met','blocked')
            assert page.evaluate('window.testEngineEvaluated')==1
        candidate.locator('.mp-feat-toggle').click()
        candidate.locator('.mp-description').wait_for()
        if candidate.get_attribute('data-eligibility')=='blocked':
            assert candidate.get_by_role('button',name='Plan feat',exact=True).count()==0
            dialog.locator('.mp-dialog-close').click()
        else:
            candidate.get_by_role('button',name='Plan feat',exact=True).click()
        dialog.wait_for(state='detached');assert page.evaluate('actorWrites')==0
        assert page.get_by_role('button',name='Check plan with Leveler',exact=True).count()==0
        if bad: page.get_by_text('Rule checks unavailable. Selection disabled.',exact=True).wait_for()
        tabs.nth(5).click(); assert page.locator('.mp-main').inner_text()
        tabs.nth(4).click(); assert 'Longsword' in page.locator('.mp-main').inner_text()
        tabs.last.click(); assert MANIFEST['version'] in page.locator('.mp-main').inner_text()
        assert not errors,errors
        print(f'PASS deferred engine {mode} {width}px: launcher, navigation, review/fallback, draft only, core UI survives',flush=True)
        page.close()
    browser.close()
