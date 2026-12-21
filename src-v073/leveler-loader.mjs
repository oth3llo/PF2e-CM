// Deferred optional engine. Failed imports can never prevent the launcher from loading.
let pending;
export function loadLeveler(){
 if(!pending)pending=import('./leveler-adapter.mjs').then(async engine=>{try{const table=await import('./english-prerequisites.mjs');await table.loadEnglishPrerequisites();}catch(error){console.warn('pf2e-mobile-player: English prerequisite table unavailable',error);}return engine;}).catch(error=>{pending=undefined;throw error;});
 return pending;
}
export function safeLevelerEvaluator(engine,actor,level,options){
 try{const evaluate=engine.createLevelerEvaluator(actor,level,options);return item=>{try{return evaluate(item);}catch(error){console.warn('pf2e-mobile-player: prerequisite check failed',error);return {status:'missing'};}};}
 catch(error){console.warn('pf2e-mobile-player: prerequisite context failed',error);return ()=>({status:'missing'});}
}
