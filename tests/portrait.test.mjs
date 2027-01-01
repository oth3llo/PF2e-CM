import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeDataUrl,extensionOf,portraitKey,parkedPortrait,portraitSrc,parkPortrait,pendingPortraits,tokenReplaceable,publishPortrait,MAX_CHARS,ID} from '../src/portrait.mjs';

const png='data:image/png;base64,iVBORw0KGgo=';
const mkUser=(id,flags={},isGM=false)=>({id,isGM,flags,getFlag:(m,k)=>flags[k],setFlag:async(m,k,v)=>{flags[k]=v;},unsetFlag:async(m,k)=>{delete flags[k];}});
const mkActor=(id,owners=[],extra={})=>({id,type:'character',img:'old.webp',prototypeToken:{texture:{src:'old.webp'}},testUserPermission:(u,l)=>owners.includes(u.id),update:async function(d){this.updated=d;this.img=d.img;},...extra});

test('PORTRAIT-1 only small image data-URLs pass (no SVG, no script, length limit)',()=>{
 assert.equal(isSafeDataUrl(png),true);
 assert.equal(isSafeDataUrl('data:image/svg+xml;base64,PHN2Zz4='),false);
 assert.equal(isSafeDataUrl('data:text/html;base64,PGI+'),false);
 assert.equal(isSafeDataUrl('https://x/y.png'),false);
 assert.equal(isSafeDataUrl('data:image/png;base64,'+'A'.repeat(MAX_CHARS)),false);
 assert.equal(extensionOf('data:image/jpeg;base64,AAAA'),'jpg');
});
test('PORTRAIT-2 parked copy shows for owners, newest wins, foreign players are ignored',()=>{
 const a=mkActor('a1',['u1','u2']);
 const u1=mkUser('u1',{[portraitKey('a1')]:{data:png,at:10}});
 const u2=mkUser('u2',{[portraitKey('a1')]:{data:png.replace('iVBOR','iVBOS'),at:20}});
 const u3=mkUser('u3',{[portraitKey('a1')]:{data:png.replace('iVBOR','iVBOT'),at:99}});
 const p=parkedPortrait(a,[u1,u2,u3]);
 assert.equal(p.userId,'u2');
 assert.equal(portraitSrc(a,[mkUser('u9')]),'old.webp');
 assert.ok(portraitSrc(a,[u1]).startsWith('data:image/png'));
});
test('PORTRAIT-3 parking needs ownership and a safe picture',async()=>{
 const a=mkActor('a1',['u1']);const u=mkUser('u1');
 await parkPortrait(u,a,png,{now:5,name:'x.png'});
 assert.equal(u.flags['portrait-a1'].at,5);
 await assert.rejects(()=>parkPortrait(mkUser('u2'),a,png),/not editable/);
 await assert.rejects(()=>parkPortrait(u,a,'data:image/svg+xml;base64,AA=='),/unavailable/);
});
test('PORTRAIT-4 pending list marks superseded entries',()=>{
 const a=mkActor('a1',['u1','u2']);
 const u1=mkUser('u1',{'portrait-a1':{data:png,at:1}});const u2=mkUser('u2',{'portrait-a1':{data:png,at:2}});
 const list=pendingPortraits({users:[u1,u2],actors:[a]});
 assert.deepEqual(list.map(x=>[x.user.id,x.superseded]),[['u1',true],['u2',false]]);
});
test('PORTRAIT-5 tokens: default or old image is replaced, custom art is kept',()=>{
 assert.equal(tokenReplaceable('icons/svg/mystery-man.svg',['old.webp']),true);
 assert.equal(tokenReplaceable('old.webp',['old.webp']),true);
 assert.equal(tokenReplaceable('custom/token.webp',['old.webp']),false);
 assert.equal(tokenReplaceable('',[undefined]),true);
});
test('PORTRAIT-6 publish: upload, actor, tokens, then flag removal; flag stays on error or when a newer picture arrived',async()=>{
 const a=mkActor('a1',['u1']);const u=mkUser('u1',{'portrait-a1':{data:png,at:7}});
 const mkTok=(id,src,actorId='a1')=>({id,actorId,texture:{src}});
 const updates=[];
 const scenes=[{tokens:[mkTok('t1','old.webp'),mkTok('t2','mine.webp'),mkTok('t3','old.webp','other')],updateEmbeddedDocuments:async(type,u)=>{updates.push(...u);}}];
 const deps={upload:async f=>'worlds/w/pf2emp-portraits/'+f.name,reencode:async()=>({blob:new Blob(['x'],{type:'image/webp'}),ext:'webp'}),scenes,guard:async(ac,o,fn)=>fn()};
 const r=await publishPortrait({actor:a,user:u,entry:u.flags['portrait-a1']},deps);
 assert.equal(r.path,'worlds/w/pf2emp-portraits/a1-7.webp');
 assert.deepEqual(a.updated,{img:r.path,'prototypeToken.texture.src':r.path});
 assert.deepEqual(updates.map(x=>x._id),['t1']);assert.equal(r.keptTokens,1);
 assert.equal(u.flags['portrait-a1'],undefined);
 // Fehler: Upload liefert nichts
 const u2=mkUser('u1',{'portrait-a1':{data:png,at:8}});
 await assert.rejects(()=>publishPortrait({actor:a,user:u2,entry:u2.flags['portrait-a1']},{...deps,upload:async()=>''}),/Upload failed/);
 assert.ok(u2.flags['portrait-a1']);
 // neueres Bild kam dazu: Flag bleibt
 const u3=mkUser('u1',{'portrait-a1':{data:png,at:9}});const entry={data:png,at:9};
 u3.flags['portrait-a1']={data:png,at:10};
 await publishPortrait({actor:a,user:u3,entry},deps);
 assert.equal(u3.flags['portrait-a1'].at,10);
});

test('PORTRAIT-7 a changed sheet picture is flagged as conflict, not overwritten silently',async()=>{
 const a=mkActor('a1',['u1']);const u=mkUser('u1');
 await parkPortrait(u,a,png,{now:1});
 assert.equal(u.flags['portrait-a1'].base,'old.webp');
 assert.equal(pendingPortraits({users:[u],actors:[a]})[0].conflict,false);
 a.img='gm-changed.webp';
 assert.equal(pendingPortraits({users:[u],actors:[a]})[0].conflict,true);
});
