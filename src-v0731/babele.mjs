// Index names come out untranslated when a pack index is read before Babele has finished
// (Foundry then keeps that index; found in the archived pf2e-cm in 0.2.0). Every first index read
// of this module waits for Babele, with a time limit so the module never hangs without it.
let waiting=null;
export function babelePending(game=globalThis.game){
 return Boolean(game?.modules?.get?.('babele')?.active)&&game?.babele?.initialized!==true;
}
export function whenBabeleReady({game=globalThis.game,hooks=globalThis.Hooks,timeoutMs=30000}={}){
 if(!babelePending(game))return Promise.resolve(true);
 if(waiting)return waiting;
 waiting=new Promise(resolve=>{
  let done=false;const finish=value=>{if(done)return;done=true;waiting=null;clearTimeout(timer);resolve(value);};
  const timer=setTimeout(()=>{waiting=null;finish(false);},timeoutMs);
  try{hooks?.once?.('babele.ready',()=>finish(true));}catch{finish(false);}
 });
 return waiting;
}
