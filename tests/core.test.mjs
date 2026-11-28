import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SETTINGS,normalizeSettings,parseHttpOrigin,matchPattern,scriptId,canScroll,findScrollTarget} from '../core/settings.js';

test('settings defaults are minimal and do not enable any site',()=>{
  assert.deepEqual(DEFAULT_SETTINGS.sites,{});
  assert.equal(DEFAULT_SETTINGS.mode,'both');
  assert.equal(DEFAULT_SETTINGS.position,'right');
});
test('settings retain supported choices and reject unexpected keys',()=>{
  const saved=normalizeSettings({mode:'top',position:'left',smooth:false,size:'large',language:'ar',sites:{'https://example.com':true,'file:///tmp':true,'https://bad.example.com':false}});
  assert.deepEqual(saved,{mode:'top',position:'left',smooth:false,size:'large',language:'ar',sites:{'https://example.com':true}});
  assert.equal(normalizeSettings({mode:'silly',size:'huge'}).mode,'both');
});
test('only http/https origins qualify',()=>{
  assert.equal(parseHttpOrigin('https://example.com/p?q=1'),'https://example.com');
  assert.equal(parseHttpOrigin('http://localhost:8765/test'),'http://localhost:8765');
  for(const url of ['chrome://settings','about:blank','file:///tmp/site.html','javascript:alert(1)','not a url']) assert.equal(parseHttpOrigin(url),null);
});
test('match patterns are precise to scheme and host',()=>{
  assert.equal(matchPattern('https://example.com/docs'),'https://example.com/*');
  assert.equal(matchPattern('http://localhost:8765/test'),'http://localhost/*');
  assert.throws(()=>matchPattern('chrome://newtab'));
});
test('script ids are deterministic and scoped to origins',()=>{
  assert.equal(scriptId('https://example.com'),scriptId('https://example.com'));
  assert.notEqual(scriptId('https://example.com'),scriptId('http://example.com'));
  assert.match(scriptId('https://example.com'),/^tb_[0-9a-f]{8}$/);
  assert.throws(()=>scriptId('https://example.com/page'));
});
test('scrollable viewport is selected before nested elements',()=>{
  const root={scrollHeight:2000,clientHeight:400};
  const doc={scrollingElement:root,querySelectorAll:()=>{throw Error('unnecessary DOM scan')}};
  assert.equal(findScrollTarget(doc),root);
  assert.equal(canScroll({scrollHeight:110,clientHeight:100}),true);
  assert.equal(canScroll({scrollHeight:103,clientHeight:100}),false);
});
test('nested scrollable view wins on pages with fixed viewport',()=>{
  const root={scrollHeight:400,clientHeight:400};
  const good={scrollHeight:1200,clientHeight:300,getBoundingClientRect:()=>({width:300,height:300})};
  const bad={scrollHeight:1500,clientHeight:300,getBoundingClientRect:()=>({width:80,height:300})};
  const doc={scrollingElement:root,querySelectorAll:()=>[bad,good]};
  assert.equal(findScrollTarget(doc,()=>({overflowY:'auto'})),good);
});
test('unscrollable page does not cause failure',()=>{
  const root={scrollHeight:400,clientHeight:400};
  assert.equal(findScrollTarget({scrollingElement:root,querySelectorAll:()=>[]}),root);
});
