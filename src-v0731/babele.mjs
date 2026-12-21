// Babele translates pack indexes asynchronously. Foundry keeps an index that was read before that finished,
// so index reads wait for Babele. Some Babele builds do not expose game.babele.initialized, hence the hook is remembered.
let waiting=null;let readySeen=false;
try{globalThis.Hooks?.once?.('babele.ready',()=>{readySeen=true;});}catch{}
export function babelePending(game=globalThis.game){
 return Boolean(game?.modules?.get?.('babele')?.active)&&game?.babele?.initialized!==true&&!readySeen;
}
export function whenBabeleReady({game=globalThis.game,hooks=globalThis.Hooks,timeoutMs=30000}={}){
 if(!babelePending(game))return Promise.resolve(true);
 if(waiting)return waiting;
 waiting=new Promise(resolve=>{
  let done=false;
  const finish=value=>{if(done)return;done=true;waiting=null;clearTimeout(timer);resolve(value);};
  const timer=setTimeout(()=>finish(false),timeoutMs);
  try{hooks?.once?.('babele.ready',()=>finish(true));}catch{finish(false);}
 });
 return waiting;
}
