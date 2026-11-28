import test from 'node:test';
import assert from 'node:assert/strict';
import {executeUi,storageMock,settle} from './dom-harness.mjs';
import {normalizeSettings as topSettings} from '../core/settings.js';
const root=new URL('../',import.meta.url);

function topMock(initial={},url='https://example.com/long-article') {
  const storage=storageMock(initial),messages=[];let granted=false;
  const chrome={storage:storage.storage,tabs:{query:async()=>[{id:2,url}]},permissions:{contains:async()=>granted,request:async()=>{granted=true;return true;}},runtime:{sendMessage:async message=>{
    messages.push(message);let settings=topSettings(storage.data.settings);
    if(message.type==='topbottom:update-preferences') settings=topSettings({...settings,...message.patch});
    else if(message.type==='topbottom:update-site') {if(message.enabled)settings.sites[message.origin]=true;else delete settings.sites[message.origin];}
    else throw new Error('Unexpected UI request: '+message.type);
    await storage.storage.local.set({settings});return {ok:true,settings};
  }}};
  return {chrome,data:storage.data,messages};
}
const loadTop=backend=>executeUi({root,html:'popup/index.html',modules:['core/settings.js','popup/app.js'],chrome:backend.chrome});

test('actual Top or Bottom popup retains site opt-in after changing controls and switches to Arabic',async()=>{
  const backend=topMock(),ui=await loadTop(backend);
  assert.equal(ui.element('#site-hostname').textContent,'example.com');
  await ui.click('#site-toggle');assert.equal(backend.data.settings.sites['https://example.com'],true);
  await ui.click('[data-mode="top"]');await settle();
  assert.equal(backend.data.settings.mode,'top');assert.equal(backend.data.settings.sites['https://example.com'],true);
  assert.equal(ui.element('[data-mode="top"]').getAttribute('aria-pressed'),'true');
  await ui.click('#lang-button');await settle();assert.equal(ui.document.documentElement.dir,'rtl');
  assert.equal(ui.element('#mode-top').textContent,'أعلى');
  await ui.click('#site-toggle');assert.equal(backend.data.settings.sites['https://example.com'],undefined);
  assert.equal(ui.element('#site-toggle').getAttribute('aria-pressed'),'false');
  assert.equal(ui.errors.length,0);
});

test('actual Top or Bottom popup disables site activation for an unsupported page',async()=>{
  const backend=topMock({},'chrome://extensions'),ui=await loadTop(backend);
  assert.equal(ui.element('#site-toggle').disabled,true);
  assert.match(ui.element('#site-hostname').textContent,/protected/);
  await ui.click('#site-toggle');assert.equal(backend.messages.length,0);
});
