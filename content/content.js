/** Isolated controls; no page text, cookies or browsing history is collected. */
(async()=>{
  const RUNTIME_KEY='__topOrBottomController020';
  const ORIGIN=location.origin;
  if(window[RUNTIME_KEY]) {await window[RUNTIME_KEY].refresh();return;}
  // An open tab can still contain the old version until refreshed after an update.
  document.getElementById('top-or-bottom-extension-control-v010')?.remove();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const instance={host:null,shadow:null,settings:null,target:null,nextFrame:0,scrollFrame:0,removeTimer:0,targetDirty:true,observer:null};
  window[RUNTIME_KEY]=instance;
  function isScrollable(element) {return !!element&&element.scrollHeight-element.clientHeight>5;}
  function findTarget() {
    if(isScrollable(document.scrollingElement)) return document.scrollingElement;
    if(!instance.targetDirty&&instance.target?.isConnected&&isScrollable(instance.target)) return instance.target;
    let chosen=null,score=0;
    for(const element of Array.from(document.querySelectorAll('body *')).slice(0,500)) {
      if(element===instance.host||!isScrollable(element)) continue;
      if(!/auto|scroll/.test(getComputedStyle(element).overflowY||'')) continue;
      const box=element.getBoundingClientRect();
      if(box.width<100||box.height<100||box.bottom<0||box.top>innerHeight) continue;
      const weight=(element.scrollHeight-element.clientHeight)*box.width;
      if(weight>score) {score=weight;chosen=element;}
    }
    instance.targetDirty=false;
    instance.target=chosen||document.scrollingElement;
    instance.observer?.disconnect();
    if(document.body) instance.observer?.observe(document.body);
    if(instance.target&&instance.target!==document.body) instance.observer?.observe(instance.target);
    return instance.target;
  }
  function cancelScroll() {
    if(instance.scrollFrame) cancelAnimationFrame(instance.scrollFrame);
    instance.scrollFrame=0;
  }
  function scroll(direction) {
    const target=findTarget();
    if(!target) return;
    cancelScroll();
    const start=target.scrollTop;
    const endpoint=()=>direction==='top'?0:Math.max(0,target.scrollHeight-target.clientHeight);
    if(!instance.settings?.smooth||motion.matches) {
      target.scrollTo({top:endpoint(),behavior:'instant'});refreshFrame();return;
    }
    const destination=endpoint(),distance=Math.abs(destination-start);
    const duration=Math.min(720,Math.max(280,220+Math.sqrt(distance)*8));
    const begun=performance.now();
    function frame(now) {
      if(!target.isConnected) {cancelScroll();return;}
      const progress=Math.min(1,(now-begun)/duration);
      const eased=1-Math.pow(1-progress,3);
      // Honor dynamic page height up to the end of this finite animation.
      target.scrollTo({top:start+(endpoint()-start)*eased,behavior:'instant'});
      refreshFrame();
      instance.scrollFrame=progress<1?requestAnimationFrame(frame):0;
    }
    instance.scrollFrame=requestAnimationFrame(frame);
  }
  function createHost() {
    if(instance.host) {clearTimeout(instance.removeTimer);instance.host.classList.remove('tb-leaving');return;}
    const host=document.createElement('div');
    host.id='top-or-bottom-extension-control-v020';
    host.setAttribute('data-topbottom','true');
    host.style.cssText='all:initial!important;position:fixed!important;z-index:2147483646!important;pointer-events:none!important;display:block!important;';
    const shadow=host.attachShadow({mode:'closed'});
    const style=document.createElement('style');
    style.textContent=`
      :host{all:initial;color-scheme:light;}
      .control{display:flex;flex-direction:column;gap:0;pointer-events:none;transition:opacity .18s ease,transform .18s ease;}
      :host(.tb-leaving) .control{opacity:0;transform:translateY(9px) scale(.94);}
      .slot{box-sizing:border-box;width:calc(var(--tb-size) + 6px);height:0;opacity:0;transform:translateY(12px) scale(.76);overflow:clip;pointer-events:none;transition:height .25s cubic-bezier(.2,.8,.2,1),opacity .16s ease,transform .32s cubic-bezier(.2,1.35,.4,1);}
      .slot[data-visible=true]{height:calc(var(--tb-size) + 10px);opacity:1;transform:translateY(0) scale(1);overflow:visible;}
      button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:var(--tb-size);height:var(--tb-size);padding:0;margin:0;border:2.5px solid #25251f;border-radius:14px;background:#ffbd2e;color:#25251f;box-shadow:3px 4px 0 #25251f;font:800 27px/1 Arial,sans-serif;cursor:pointer;pointer-events:auto;transition:transform .16s cubic-bezier(.2,.8,.2,1),box-shadow .16s ease,background .16s ease;-webkit-tap-highlight-color:transparent;}
      [data-direction=bottom]{background:#e2d4ff;}
      .slot[data-visible=false] button{pointer-events:none;}
      button:hover{transform:translate(-1px,-3px);box-shadow:4px 7px 0 #25251f;background:#ffce61;}
      button[data-direction=bottom]:hover{background:#eee5ff;}
      button:active{transform:translate(3px,4px) scale(.97);box-shadow:0 0 0 #25251f;}
      button:focus-visible{outline:3px solid #fff;outline-offset:4px;box-shadow:3px 4px 0 #25251f,0 0 0 7px #25251f;}
      button svg{width:50%;height:50%;pointer-events:none;}
      @media(prefers-reduced-motion:reduce){.control,.slot,button{transition:none!important;}button:hover,button:active{transform:none;}}
    `;
    shadow.append(style);
    const wrapper=document.createElement('div');wrapper.className='control';wrapper.setAttribute('role','group');
    for(const direction of ['top','bottom']) {
      const slot=document.createElement('div');slot.className='slot';slot.dataset.visible='false';slot.inert=true;
      const button=document.createElement('button');button.type='button';button.dataset.direction=direction;
      button.innerHTML=direction==='top'?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M5 13l7 7 7-7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      button.addEventListener('click',()=>scroll(direction));slot.append(button);wrapper.append(slot);
    }
    shadow.append(wrapper);document.documentElement.append(host);
    instance.host=host;instance.shadow=shadow;
    // Commit the hidden state before showing, including the first injection.
    requestAnimationFrame(()=>requestAnimationFrame(refreshFrame));
  }
  function setVisible(button,visible) {
    const slot=button.parentElement;
    if(slot.dataset.visible!==String(visible)) slot.dataset.visible=String(visible);
    slot.inert=!visible;
    button.disabled=!visible;button.setAttribute('aria-hidden',String(!visible));
  }
  function updateButtons() {
    instance.nextFrame=0;
    if(!instance.host||!instance.settings||!instance.settings.sites?.[ORIGIN]) return;
    const target=findTarget();
    const maximum=Math.max(0,target?target.scrollHeight-target.clientHeight:0);
    const top=Number(target?.scrollTop||0);
    setVisible(instance.shadow.querySelector('[data-direction=top]'),instance.settings.mode!=='bottom'&&maximum>5&&top>8);
    setVisible(instance.shadow.querySelector('[data-direction=bottom]'),instance.settings.mode!=='top'&&maximum>5&&top<maximum-8);
  }
  function refreshFrame() {
    if(!instance.nextFrame&&instance.host) instance.nextFrame=requestAnimationFrame(updateButtons);
  }
  function removeHost() {
    cancelScroll();instance.observer?.disconnect();
    const host=instance.host;
    if(!host) return;
    host.classList.add('tb-leaving');
    instance.shadow.querySelectorAll('button').forEach(button=>{button.disabled=true;button.parentElement.inert=true;});
    clearTimeout(instance.removeTimer);
    instance.removeTimer=setTimeout(()=>{
      host.remove();if(instance.host===host) {instance.host=null;instance.shadow=null;}
    },motion.matches?0:190);
  }
  function applySettings(settings) {
    instance.settings=settings;
    if(!settings?.sites?.[ORIGIN]) {removeHost();return;}
    createHost();
    const size={small:40,medium:48,large:58}[settings.size]||48;
    const side=settings.position==='left'?'left':'right';
    instance.host.style.setProperty(side,'22px','important');
    instance.host.style.removeProperty(side==='left'?'right':'left');
    instance.host.style.setProperty('bottom','64px','important');
    instance.host.style.setProperty('--tb-size',`${size}px`);
    const ar=settings.language==='ar';
    instance.shadow.querySelector('.control').setAttribute('aria-label',ar?'تنقّل في الصفحة':'Page navigation');
    for(const direction of ['top','bottom']) {
      const button=instance.shadow.querySelector(`[data-direction=${direction}]`);
      const label=direction==='top'?(ar?'أعلى الصفحة':'Scroll to top'):(ar?'أسفل الصفحة':'Scroll to bottom');
      button.title=label;button.setAttribute('aria-label',label);
    }
    if(!settings.smooth) cancelScroll();
    if(document.body) instance.observer?.observe(document.body);
    instance.targetDirty=true;refreshFrame();
  }
  instance.refresh=async()=>{const {settings}=await chrome.storage.local.get('settings');applySettings(settings||{});};
  if(typeof ResizeObserver!=='undefined') instance.observer=new ResizeObserver(()=>{instance.targetDirty=true;refreshFrame();});
  const mutations=new MutationObserver(records=>{
    if(!instance.host) return;
    if(records.some(record=>record.target!==instance.host&&!instance.host.contains(record.target))) {instance.targetDirty=true;refreshFrame();}
  });
  mutations.observe(document.documentElement,{childList:true,subtree:true});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.settings) applySettings(changes.settings.newValue||{});});
  chrome.runtime.onMessage.addListener(message=>{if(message?.type==='topbottom:remove') {instance.settings={...instance.settings,sites:{}};removeHost();}});
  document.addEventListener('scroll',refreshFrame,{passive:true,capture:true});
  window.addEventListener('resize',()=>{instance.targetDirty=true;refreshFrame();},{passive:true});
  for(const event of ['wheel','touchstart','pointerdown']) document.addEventListener(event,cancelScroll,{passive:true,capture:true});
  document.addEventListener('keydown',event=>{if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' ','Escape'].includes(event.key)) cancelScroll();},{capture:true});
  motion.addEventListener('change',()=>{cancelScroll();refreshFrame();});
  await instance.refresh();
})().catch(error=>console.warn('Top or Bottom failed to initialize:',error));
