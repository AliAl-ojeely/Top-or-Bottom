import { DEFAULT_SETTINGS, normalizeSettings, parseHttpOrigin, matchPattern, scriptId } from './core/settings.js';

// Every write shares this queue, including permission reconciliation. Popup copies
// cannot restore stale site permissions or lose a preference changed concurrently.
let mutations=Promise.resolve();
function enqueue(task) {
  const result=mutations.then(task,task);
  mutations=result.catch(()=>{});
  return result;
}
async function load() {
  const {settings}=await chrome.storage.local.get('settings');
  return normalizeSettings(settings||DEFAULT_SETTINGS);
}
async function register(origin) {
  const id=scriptId(origin);
  const registered=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
  if(registered.length) return;
  await chrome.scripting.registerContentScripts([{id,matches:[matchPattern(origin)],js:['content/content.js'],runAt:'document_idle',allFrames:false,persistAcrossSessions:true}]);
}
async function unregister(origin) {
  const id=scriptId(origin);
  const exists=await chrome.scripting.getRegisteredContentScripts({ids:[id]});
  if(exists.length) await chrome.scripting.unregisterContentScripts({ids:[id]});
}
async function reconcile() {
  const state=await load();
  const registered=await chrome.scripting.getRegisteredContentScripts();
  const valid=new Set();
  let changed=false;
  for(const origin of Object.keys(state.sites)) {
    if(!await chrome.permissions.contains({origins:[matchPattern(origin)]})) {
      delete state.sites[origin];changed=true;continue;
    }
    const id=scriptId(origin);valid.add(id);
    if(!registered.some(x=>x.id===id)) await register(origin);
  }
  const stale=registered.filter(item=>item.id.startsWith('tb_')&&!valid.has(item.id)).map(item=>item.id);
  if(stale.length) await chrome.scripting.unregisterContentScripts({ids:stale});
  // Existing tabs hear this and remove their controls after access is revoked.
  if(changed) await chrome.storage.local.set({settings:state});
}
async function updatePreferences(patch) {
  if(!patch||typeof patch!=='object'||Array.isArray(patch)) throw new Error('Invalid preferences');
  const allowed=['mode','position','size','smooth','language'];
  const sanitized=Object.fromEntries(Object.entries(patch).filter(([key])=>allowed.includes(key)));
  const settings=normalizeSettings({...await load(),...sanitized});
  await chrome.storage.local.set({settings});
  return settings;
}
async function updateSite({origin,enabled,tabId}) {
  if(parseHttpOrigin(origin)!==origin||typeof enabled!=='boolean') throw new Error('Invalid site preference');
  const settings=await load();
  const alreadyEnabled=settings.sites[origin]===true;
  if(enabled) {
    if(!await chrome.permissions.contains({origins:[matchPattern(origin)]})) throw new Error('Site permission not granted');
    settings.sites[origin]=true;
  } else delete settings.sites[origin];
  await chrome.storage.local.set({settings});
  if(enabled) {
    try {
      await register(origin);
      if(Number.isInteger(tabId)) await chrome.scripting.executeScript({target:{tabId},files:['content/content.js']});
    } catch(error) {
      if(!alreadyEnabled) {
        delete settings.sites[origin];
        await chrome.storage.local.set({settings});
        await unregister(origin);
      }
      throw error;
    }
  } else {
    await unregister(origin);
    if(Number.isInteger(tabId)) {
      try {await chrome.tabs.sendMessage(tabId,{type:'topbottom:remove'});} catch { /* A closed tab or one without a script needs no message. */ }
    }
    // Chrome host patterns cover all ports. Keep the grant if another explicitly
    // enabled port still uses it; the content script checks the exact origin.
    const pattern=matchPattern(origin);
    if(!Object.keys(settings.sites).some(site=>matchPattern(site)===pattern)) await chrome.permissions.remove({origins:[pattern]});
  }
  return settings;
}
chrome.runtime.onInstalled.addListener(()=>{enqueue(reconcile).catch(console.error);});
chrome.runtime.onStartup.addListener(()=>{enqueue(reconcile).catch(console.error);});
chrome.permissions.onRemoved.addListener(()=>{enqueue(reconcile).catch(console.error);});
chrome.runtime.onMessage.addListener((message,_sender,respond)=>{
  let action;
  if(message?.type==='topbottom:update-site') action=()=>updateSite(message);
  else if(message?.type==='topbottom:update-preferences') action=()=>updatePreferences(message.patch);
  else return false;
  enqueue(action).then(settings=>respond({ok:true,settings}),error=>respond({ok:false,error:String(error)}));
  return true;
});
