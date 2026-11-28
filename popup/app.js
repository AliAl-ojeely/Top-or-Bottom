import { DEFAULT_SETTINGS, normalizeSettings, parseHttpOrigin, matchPattern } from '../core/settings.js';

const translations = {
  en: { title:'Less scrolling.<br /><em>More exploring.</em>',desc:'Take the shortcut.',unsupported:'This page is protected',enable:'Enable on this site',disable:'Disable on this site',hint:'Only on the websites you choose.',unsupportedHint:'Open a regular website to enable the buttons.',settings:'Button settings',mode:'Show these buttons',top:'Top',bottom:'Bottom',both:'Both',position:'Page side',left:'Left',right:'Right',size:'Button size',small:'S',medium:'M',large:'L',smallFull:'Small buttons',mediumFull:'Medium buttons',largeFull:'Large buttons',smooth:'Smooth scrolling',privacy:'No tracking. Just shortcuts.',success:'Site preference saved.',failure:'Could not save. Check site access and try again.',saved:'Saved.',lang:'عربي',languageLabel:'Switch to Arabic',on:'Enabled on this site',off:'Disabled on this site' },
  ar: { title:'تمرير أقل.<br /><em>تصفّح أكثر.</em>',desc:'اختصر الطريق بضغطة.',unsupported:'هذه الصفحة محمية',enable:'تفعيل الأزرار في هذا الموقع',disable:'تعطيل الأزرار في هذا الموقع',hint:'تعمل فقط على المواقع التي تختارها.',unsupportedHint:'افتح موقعًا عاديًا لتفعيل الأزرار.',settings:'إعدادات الأزرار',mode:'الأزرار التي تظهر',top:'أعلى',bottom:'أسفل',both:'الاثنان',position:'جهة الأزرار',left:'اليسار',right:'اليمين',size:'حجم الزر',small:'صغير',medium:'وسط',large:'كبير',smallFull:'أزرار صغيرة',mediumFull:'أزرار متوسطة',largeFull:'أزرار كبيرة',smooth:'تمرير سلس',privacy:'دون تتبّع. فقط اختصارات.',success:'تم حفظ إعداد الموقع.',failure:'تعذّر الحفظ. تحقق من صلاحية الموقع وحاول مجددًا.',saved:'تم الحفظ.',lang:'EN',languageLabel:'Switch to English',on:'مفعّل في هذا الموقع',off:'معطّل في هذا الموقع' }
};
const $ = id => document.getElementById(id);
const state = { settings: { ...DEFAULT_SETTINGS }, origin: null, tabId: null, enabled: false, busy: false };
const labels = () => translations[state.settings.language];
let previewTimer, feedbackTimer, saveQueue = Promise.resolve();
function setText(id, text) { $(id).textContent = text; }
function feedback(text, error = false) {
  clearTimeout(feedbackTimer);
  setText('feedback', text);
  $('feedback').classList.toggle('error', error);
  if (!error) feedbackTimer = setTimeout(() => setText('feedback',''), 3200);
}
function render() {
  const l = labels();
  document.documentElement.lang = state.settings.language;
  document.documentElement.dir = state.settings.language === 'ar' ? 'rtl' : 'ltr';
  setText('lang-button', l.lang); $('lang-button').setAttribute('aria-label',l.languageLabel);
  // Markup here comes solely from the constant translation table, never a website.
  $('summary-title').innerHTML = l.title;
  setText('summary-body',l.desc);
  setText('site-hostname',state.origin ? new URL(state.origin).host : l.unsupported);
  setText('site-toggle',state.origin ? (state.enabled ? l.disable : l.enable) : l.unsupported);
  $('site-toggle').disabled = !state.origin || state.busy;
  $('site-toggle').classList.toggle('active',state.enabled);
  $('site-toggle').setAttribute('aria-pressed',String(state.enabled));
  $('status-dot').classList.toggle('disabled',!state.enabled);
  $('status-dot').setAttribute('aria-label',state.enabled?l.on:l.off);
  setText('site-hint',state.origin?l.hint:l.unsupportedHint);
  $('settings-section').setAttribute('aria-label',l.settings);
  setText('mode-label',l.mode);
  setText('mode-top',l.top);setText('mode-bottom',l.bottom);setText('mode-both',l.both);
  setText('position-label',l.position);setText('position-left',l.left);setText('position-right',l.right);
  setText('size-label',l.size);setText('size-small',l.small);setText('size-medium',l.medium);setText('size-large',l.large);
  for (const size of ['small','medium','large']) $('size-'+size).setAttribute('aria-label',l[size+'Full']);
  setText('smooth-title',l.smooth);setText('privacy-note',l.privacy);
  for (const field of ['mode','position','size']) {
    document.querySelectorAll(`[data-${field}]`).forEach(button => {
      const selected = button.dataset[field] === state.settings[field];
      button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
    });
  }
  $('smooth').checked = state.settings.smooth;
  $('mock-top').hidden = state.settings.mode === 'bottom';
  $('mock-bottom').hidden = state.settings.mode === 'top';
}
function preview() {
  clearTimeout(previewTimer);
  const card=document.querySelector('.summary');
  card.dataset.preview = state.settings.mode === 'top' ? 'top' : 'bottom';
  if (state.settings.mode === 'both') previewTimer=setTimeout(()=>{card.dataset.preview='top';},850);
}
function saveSettings(patch) {
  // The worker owns writes. A stale popup must never overwrite the site's opt-in map.
  state.settings = normalizeSettings({...state.settings,...patch});
  render();preview();
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    const result=await chrome.runtime.sendMessage({type:'topbottom:update-preferences',patch});
    if (!result?.ok) throw new Error(result?.error || 'Could not save preferences');
  }).catch(async error=>{
    console.warn('Could not save preferences:',error);
    const {settings}=await chrome.storage.local.get('settings');
    state.settings=normalizeSettings(settings);render();feedback(labels().failure,true);
  });
  return saveQueue;
}
async function toggleSite() {
  if (!state.origin || state.busy) return;
  state.busy=true; render();
  const next=!state.enabled;
  try {
    // The permission request remains directly in the user's click handler.
    if (next && !await chrome.permissions.request({origins:[matchPattern(state.origin)]})) throw new Error('Site permission denied');
    const result=await chrome.runtime.sendMessage({type:'topbottom:update-site',origin:state.origin,enabled:next,tabId:state.tabId});
    if (!result?.ok) throw new Error(result?.error || 'Operation failed');
    state.enabled=next;
    const {settings}=await chrome.storage.local.get('settings');
    state.settings=normalizeSettings(settings);
    // Revocation belongs to the worker so another enabled port on this host stays usable.
    feedback(labels().success);
  } catch(error) {console.warn('Site preference failed:',error);feedback(labels().failure,true);}
  finally {state.busy=false;render();}
}
async function init() {
  const {settings}=await chrome.storage.local.get('settings');
  state.settings=normalizeSettings(settings);
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    state.origin=parseHttpOrigin(tab?.url);
    state.tabId=Number.isInteger(tab?.id)?tab.id:null;
    state.enabled=!!(state.origin && state.settings.sites[state.origin] && await chrome.permissions.contains({origins:[matchPattern(state.origin)]}));
  } catch {state.origin=null;}
  render();
  $('lang-button').addEventListener('click',()=>saveSettings({language:state.settings.language==='en'?'ar':'en'}));
  $('site-toggle').addEventListener('click',toggleSite);
  for(const field of ['mode','position','size']) document.querySelectorAll(`[data-${field}]`).forEach(button=>button.addEventListener('click',()=>saveSettings({[field]:button.dataset[field]})));
  $('smooth').addEventListener('change',e=>saveSettings({smooth:e.target.checked}));
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.settings) return;
    state.settings=normalizeSettings(changes.settings.newValue);
    state.enabled=!!state.settings.sites[state.origin];render();
  });
}
init().catch(error=>{console.error(error);feedback(translations.en.failure,true);});
