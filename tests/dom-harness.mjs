/** Tiny DOM for UI behavior tests. No layout, painting, network or native APIs. */
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const VOID_TAGS=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
class Element {
  constructor(tagName,attributes={}) {
    this.tagName=tagName.toLowerCase();this.attributes={...attributes};this.children=[];this.parentElement=null;
    this.textContent='';this.innerHTML='';this.value=attributes.value||'';this.checked='checked'in attributes;this.disabled='disabled'in attributes;
    this.hidden='hidden'in attributes;this.dataset={};this.listeners=new Map();this.offsetWidth=120;
    this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};
    const classes=new Set((attributes.class||'').split(/\s+/).filter(Boolean));
    this.classList={add:(...names)=>names.forEach(name=>classes.add(name)),remove:(...names)=>names.forEach(name=>classes.delete(name)),contains:name=>classes.has(name),toggle:(name,force)=>{
      const next=force===undefined?!classes.has(name):!!force;if(next)classes.add(name);else classes.delete(name);return next;
    }};
    for(const [key,value]of Object.entries(attributes)) if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]=value;
    for(const property of ['lang','dir'])Object.defineProperty(this,property,{get:()=>this.attributes[property],set:value=>{this.attributes[property]=String(value);}});
  }
  append(child){child.parentElement=this;this.children.push(child);}
  setAttribute(name,value){this.attributes[name]=String(value);}
  getAttribute(name){return this.attributes[name]??null;}
  addEventListener(name,callback){const current=this.listeners.get(name)||[];current.push(callback);this.listeners.set(name,current);}
  all(){return [this,...this.children.flatMap(child=>child.all())];}
  matches(selector){
    if(selector.startsWith('#'))return this.attributes.id===selector.slice(1);
    if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));
    const attr=selector.match(/^\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]$/);
    if(attr)return attr[1]in this.attributes&&(attr[2]===undefined||this.attributes[attr[1]]===attr[2]);
    return this.tagName===selector.toLowerCase();
  }
  querySelectorAll(selector){return this.all().slice(1).filter(element=>element.matches(selector));}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  async dispatch(name){
    const path=[];for(let node=this;node;node=node.parentElement)path.push(node);
    if(name==='click'&&path.some(node=>node.tagName==='button'&&node.disabled))return;
    const event={target:this,currentTarget:this,type:name};
    const pending=[];
    for(const node of path){event.currentTarget=node;for(const callback of node.listeners.get(name)||[])pending.push(callback(event));}
    await Promise.all(pending);await settle();
  }
}
export async function settle(){await Promise.resolve();await new Promise(resolve=>setImmediate(resolve));await Promise.resolve();}
export function parseHtml(html){
  const container=new Element('document');const stack=[container];
  for(const token of html.matchAll(/<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][^>]*>/gi)){
    const text=token[0];if(text.startsWith('<!'))continue;
    const tag=text.match(/^<(\/?)([a-z][\w-]*)/i);if(!tag)continue;
    const name=tag[2].toLowerCase();
    if(tag[1]){while(stack.length>1){const end=stack.pop();if(end.tagName===name)break;}continue;}
    const attributes={};const tail=text.slice(tag[0].length,-1);
    for(const attr of tail.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attributes[attr[1]]=attr[2]??attr[3]??attr[4]??'';
    const element=new Element(name,attributes);stack.at(-1).append(element);
    if(!VOID_TAGS.has(name)&&!text.endsWith('/>'))stack.push(element);
  }
  const root=container.querySelector('html');
  const document={documentElement:root,body:container.querySelector('body'),hidden:false,getElementById:id=>container.all().find(element=>element.attributes.id===id)||null,querySelector:s=>container.querySelector(s),querySelectorAll:s=>container.querySelectorAll(s),addEventListener(){}};
  return document;
}
export async function executeUi({root,html,modules,chrome,search='',audioFailure=false}){
  const document=parseHtml(await readFile(new URL(html,root),'utf8'));
  const sounds=[],errors=[],timers=new Map();let sequence=0;
  class AudioMock {
    constructor(src){this.src=src;this.volume=1;this.events={};}
    addEventListener(name,callback){this.events[name]=callback;}
    pause(){}
    async play(){sounds.push({src:this.src,volume:this.volume});if(audioFailure)throw new Error('Simulated audio failure');}
  }
  const context={document,chrome,Audio:AudioMock,URL,URLSearchParams,location:{search},Date,console:{warn:message=>errors.push(String(message)),error:message=>errors.push(String(message))},
    setTimeout:callback=>{const id=++sequence;timers.set(id,callback);return id;},clearTimeout:id=>timers.delete(id),setInterval:()=>++sequence,clearInterval(){}};
  context.window=context;
  const sources=await Promise.all(modules.map(async path=>{
    const source=await readFile(new URL(path,root),'utf8');
    return source.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'');
  }));
  const result=vm.runInNewContext(sources.join('\n'),context,{filename:`${html}:bundled-ui`});
  if(result?.then)await result;await settle();
  function element(selector){const node=selector.startsWith('#')?document.getElementById(selector.slice(1)):document.querySelector(selector);if(!node)throw new Error(`Actual markup has no selector: ${selector}`);return node;}
  return {document,sounds,errors,element,click:selector=>element(selector).dispatch('click'),change:async(selector,values)=>{Object.assign(element(selector),values);await element(selector).dispatch('change');},timers};
}
export function storageMock(initial={}) {
  const data=structuredClone(initial),listeners=[];
  const local={
    get:async keys=>{
      const names=Array.isArray(keys)?keys:typeof keys==='string'?[keys]:Object.keys(data);
      return Object.fromEntries(names.map(key=>[key,structuredClone(data[key])]));
    },
    set:async value=>{
      const changes={};for(const [key,next]of Object.entries(value)){changes[key]={oldValue:structuredClone(data[key]),newValue:structuredClone(next)};data[key]=structuredClone(next);}
      for(const listener of listeners)listener(changes,'local');
    }
  };
  return {data,storage:{local,onChanged:{addListener:listener=>listeners.push(listener)}}};
}
