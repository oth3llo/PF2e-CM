// Use the registered native language setting, never change the world default.
export async function setPlayerLanguage(lang,game=globalThis.game){
 if(!['de','en'].includes(lang))throw Error('Unsupported language.');
 const setting=game?.settings?.settings?.get('core.language');
 if(!setting||!['client','user'].includes(setting.scope))throw Error('Personal language setting unavailable.');
 return game.settings.set('core','language',lang);
}
