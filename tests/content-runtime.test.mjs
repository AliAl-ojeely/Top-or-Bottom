import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../content/content.js',import.meta.url),'utf8');

// Behavioral DOM simulator: verifies scheduling/state, not CSS rendering or an
// installed extension. Real Chrome layout and host permissions need browser QA.
function harness({height=3000,viewport=600,smooth=true,reduced=false,enabled=true,nested=false}={}) {
  let clock=0,sequence=0;const raf=new Map(),timers=new Map(),events={},listeners={};
  class Element {
    constructor(tag='div') {
      this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.parentElement=null;
      this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};
      this.classList={values:new Set(),add(value){this.values.add(value);},remove(value){this.values.delete(value);}};
      this.scrollTop=0;this.scrollHeight=0;this.clientHeight=0;this.disabled=false;this.isConnected=false;this.inert=false;
    }
    append(...nodes) {for(const node of nodes){node.parentElement=this;node.isConnected=this.isConnected;this.children.push(node);}}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(item=>item!==this);this.isConnected=false;}
    setAttribute(k,v){this.attributes[k]=String(v);}
    addEventListener(event,listener){this['on'+event]=listener;}
    attachShadow(){this.shadow=new Element('shadow');this.shadow.isConnected=true;return this.shadow;}
    all(){return this.children.flatMap(item=>[item,...item.all()]);}
    querySelectorAll(selector){return this.all().filter(item=>selector==='button'?item.tagName==='button':selector==='.control'?item.className==='control':/data-direction/.test(selector)?item.dataset.direction===selector.match(/data-direction=['"]?(\w+)/)?.[1]:false);}
    querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
    contains(node){return node===this||this.all().includes(node);}
    getBoundingClientRect(){return {width:650,height:this.clientHeight,top:0,bottom:this.clientHeight};}
    scrollTo({top}){this.scrollTop=Math.min(this.scrollHeight-this.clientHeight,Math.max(0,top));}
  }
  const root=new Element('html');root.isConnected=true;root.scrollHeight=nested?viewport:height;root.clientHeight=viewport;
  const body=new Element('body');root.append(body);
  const panel=new Element();panel.scrollHeight=height;panel.clientHeight=viewport;panel.isConnected=true;
  if(nested)body.append(panel);
  const doc={documentElement:root,body,scrollingElement:root,createElement:tag=>new Element(tag),getElementById:id=>root.all().find(el=>el.id===id)||null,querySelectorAll:()=>body.all(),addEventListener:(event,fn)=>events[event]=fn};
  const motion={matches:reduced,addEventListener:(event,fn)=>listeners.motion=fn};
  const stored={settings:{mode:'both',position:'right',size:'medium',smooth,language:'en',sites:enabled?{'https://example.com':true}:{}}};
  const context={document:doc,location:{origin:'https://example.com'},innerHeight:viewport,getComputedStyle:()=>({overflowY:'auto'}),matchMedia:()=>motion,performance:{now:()=>clock},console,
    requestAnimationFrame:fn=>{const id=++sequence;raf.set(id,fn);return id;},cancelAnimationFrame:id=>raf.delete(id),
    setTimeout:fn=>{const id=++sequence;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),
    ResizeObserver:class{constructor(fn){listeners.resizeObserver=fn;}observe(){}disconnect(){}},MutationObserver:class{constructor(fn){listeners.mutations=fn;}observe(){}},
    chrome:{storage:{local:{get:async()=>stored},onChanged:{addListener:fn=>listeners.storage=fn}},runtime:{onMessage:{addListener:fn=>listeners.message=fn}}},
    addEventListener:(event,fn)=>events[event]=fn};
  context.window=context;
  const ctx=vm.createContext(context);
  function frames(count=1){for(let n=0;n<count;n++){clock+=16;const callbacks=[...raf.values()];raf.clear();for(const callback of callbacks)callback(clock);}}
  function save(patch){stored.settings={...stored.settings,...patch};listeners.storage({settings:{newValue:stored.settings}},'local');}
  const host=()=>doc.getElementById('top-or-bottom-extension-control-v020');
  const button=direction=>host()?.shadow.querySelector(`[data-direction=${direction}]`);
  return {run:()=>vm.runInContext(source,ctx),frames,save,root,panel,button,host,events,motion,listeners,stored,timers,raf,context};
}

test('controls appear only after opt-in and hide the arrow at each boundary',async()=>{
  const h=harness({enabled:false});await h.run();h.frames(4);assert.equal(h.host(),null);
  h.save({sites:{'https://example.com':true}});h.frames(4);
  assert.equal(h.button('top').disabled,true);assert.equal(h.button('bottom').disabled,false);
  h.root.scrollTop=2400;h.events.scroll();h.frames();
  assert.equal(h.button('top').disabled,false);assert.equal(h.button('bottom').disabled,true);
});

test('smooth navigation has intermediate positions and stops at a finite bottom',async()=>{
  const h=harness();await h.run();h.frames(4);h.button('bottom').onclick();h.frames(5);
  assert.ok(h.root.scrollTop>0&&h.root.scrollTop<2400);
  h.frames(70);assert.equal(h.root.scrollTop,2400);assert.equal(h.button('bottom').disabled,true);
  assert.equal(h.raf.size,0);
});

test('manual input cancels animation and reduced motion navigates instantly',async()=>{
  const h=harness();await h.run();h.frames(4);h.button('bottom').onclick();h.frames(4);
  h.events.wheel();const stop=h.root.scrollTop;h.frames(70);assert.equal(h.root.scrollTop,stop);
  h.motion.matches=true;h.button('bottom').onclick();assert.equal(h.root.scrollTop,2400);
  h.frames();h.button('top').onclick();assert.equal(h.root.scrollTop,0);
});

test('re-enabling during the exit animation restores operable controls',async()=>{
  const h=harness();await h.run();h.frames(4);h.save({sites:{}});assert.equal(h.button('bottom').disabled,true);
  h.save({sites:{'https://example.com':true}});h.frames(4);
  assert.equal(h.button('bottom').disabled,false);assert.equal(h.timers.size,0);
  h.save({sites:{}});for(const fn of h.timers.values())fn();assert.equal(h.host(),null);
});

test('a dynamically growing page gains controls without a scroll event',async()=>{
  const h=harness({height:600});await h.run();h.frames(4);assert.equal(h.button('bottom').disabled,true);
  h.root.scrollHeight=2200;h.listeners.resizeObserver();h.frames();assert.equal(h.button('bottom').disabled,false);
});

test('fixed viewport uses nested scroll container and applies Arabic labels',async()=>{
  const h=harness({nested:true,smooth:false});await h.run();h.frames(4);h.save({language:'ar',position:'left'});h.frames();
  assert.equal(h.button('bottom').attributes['aria-label'],'أسفل الصفحة');
  h.button('bottom').onclick();assert.equal(h.panel.scrollTop,2400);assert.equal(h.root.scrollTop,0);
  const firstHost=h.host();await h.run();h.frames();assert.equal(h.host(),firstHost,'reinjection keeps one control host');
});
