import test from 'node:test';
import assert from 'node:assert/strict';

function fakeChrome(){
  const listeners={},data={stored:{},registered:new Map(),executions:[],messages:[],granted:true,failExecution:false};
  const chrome={
    storage:{local:{get:async key=>({[key]:data.stored[key]}),set:async value=>Object.assign(data.stored,value)}},
    permissions:{contains:async()=>data.granted,remove:async()=>true,onRemoved:{addListener:f=>listeners.permissionRemoved=f}},
    scripting:{
      getRegisteredContentScripts:async opts=>[...data.registered.values()].filter(item=>!opts?.ids || opts.ids.includes(item.id)),
      registerContentScripts:async items=>{items.forEach(item=>data.registered.set(item.id,item))},
      unregisterContentScripts:async opts=>{opts.ids.forEach(id=>data.registered.delete(id))},
      executeScript:async opts=>{if(data.failExecution)throw Error('This site is protected');data.executions.push(opts)}
    },
    tabs:{sendMessage:async (...args)=>{data.messages.push(args)}},
    runtime:{onInstalled:{addListener:f=>listeners.installed=f},onStartup:{addListener:f=>listeners.startup=f},onMessage:{addListener:f=>listeners.message=f}}
  };
  return {chrome,listeners,data};
}
function send(listeners,payload){return new Promise(resolve=>listeners.message(payload,{},resolve));}

test('site opt-in registers only precise match, disable removes it, protected sites roll back',async()=>{
  const {chrome,listeners,data}=fakeChrome();
  globalThis.chrome=chrome;
  await import('../background.js?runtime-test');
  const site='https://example.com';
  let reply=await send(listeners,{type:'topbottom:update-site',origin:site,enabled:true,tabId:11});
  assert.equal(reply.ok,true);
  assert.equal(data.registered.size,1);
  assert.equal([...data.registered.values()][0].matches[0],'https://example.com/*');
  assert.equal(data.executions.length,1);
  assert.equal(data.stored.settings.sites[site],true);
  reply=await send(listeners,{type:'topbottom:update-site',origin:site,enabled:false,tabId:11});
  assert.equal(reply.ok,true);
  assert.equal(data.registered.size,0);
  assert.equal(data.stored.settings.sites[site],undefined);
  assert.equal(data.messages[0][1].type,'topbottom:remove');
  data.granted=false;
  reply=await send(listeners,{type:'topbottom:update-site',origin:site,enabled:true,tabId:11});
  assert.equal(reply.ok,false);
  assert.equal(data.registered.size,0);
  data.granted=true;
  data.failExecution=true;
  reply=await send(listeners,{type:'topbottom:update-site',origin:site,enabled:true,tabId:11});
  assert.equal(reply.ok,false);
  assert.equal(data.registered.size,0,'failed injection must unregister script');
  assert.equal(data.stored.settings.sites[site],undefined,'failed injection must undo persisted site permission');
  delete globalThis.chrome;
});

test('preferences and opt-in writes are serialized and cannot overwrite the site map',async()=>{
  const {chrome,listeners,data}=fakeChrome();globalThis.chrome=chrome;
  await import('../background.js?concurrent-preferences');
  const site='https://example.com';
  const [enabled,changed]=await Promise.all([
    send(listeners,{type:'topbottom:update-site',origin:site,enabled:true,tabId:11}),
    send(listeners,{type:'topbottom:update-preferences',patch:{mode:'top',sites:{'https://unrequested.test':true}}})
  ]);
  assert.equal(enabled.ok,true);assert.equal(changed.ok,true);
  assert.equal(data.stored.settings.mode,'top');
  assert.deepEqual(data.stored.settings.sites,{[site]:true});
  await send(listeners,{type:'topbottom:update-preferences',patch:{position:'left',smooth:false,language:'ar'}});
  assert.equal(data.stored.settings.sites[site],true,'preference changes retain an enabled site');
  const [disabled,secondChange]=await Promise.all([
    send(listeners,{type:'topbottom:update-site',origin:site,enabled:false,tabId:11}),
    send(listeners,{type:'topbottom:update-preferences',patch:{size:'large'}})
  ]);
  assert.equal(disabled.ok,true);assert.equal(secondChange.ok,true);
  assert.deepEqual(data.stored.settings.sites,{});assert.equal(data.stored.settings.size,'large');
  delete globalThis.chrome;
});

test('revoking a site permission clears its saved opt-in and registered script',async()=>{
  const {chrome,listeners,data}=fakeChrome();globalThis.chrome=chrome;
  await import('../background.js?permission-removal');
  await send(listeners,{type:'topbottom:update-site',origin:'https://example.com',enabled:true,tabId:11});
  data.granted=false;listeners.permissionRemoved();
  // A queued preference message drains reconciliation deterministically.
  await send(listeners,{type:'topbottom:update-preferences',patch:{}});
  assert.deepEqual(data.stored.settings.sites,{});
  assert.equal(data.registered.size,0);delete globalThis.chrome;
});

test('turning off one port retains a host grant used by another enabled port',async()=>{
  const {chrome,listeners,data}=fakeChrome();const removed=[];
  chrome.permissions.remove=async request=>{removed.push(request);return true;};globalThis.chrome=chrome;
  await import('../background.js?shared-host-port');
  await send(listeners,{type:'topbottom:update-site',origin:'http://localhost:8080',enabled:true,tabId:11});
  await send(listeners,{type:'topbottom:update-site',origin:'http://localhost:3000',enabled:true,tabId:12});
  await send(listeners,{type:'topbottom:update-site',origin:'http://localhost:8080',enabled:false,tabId:11});
  assert.equal(removed.length,0);assert.equal(data.stored.settings.sites['http://localhost:3000'],true);
  await send(listeners,{type:'topbottom:update-site',origin:'http://localhost:3000',enabled:false,tabId:12});
  assert.deepEqual(removed,[{origins:['http://localhost/*']}]);delete globalThis.chrome;
});
