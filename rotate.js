(() => {
  'use strict';
  const previous=document.querySelector('[data-video-rotate-root]');
  if(previous) return;
  const entries = new Map();
  let controlsVisible = true;
  let visibilityRevision = 0;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.controlsVisible) {
      visibilityRevision++;
      controlsVisible = changes.controlsVisible.newValue !== false;
    }
  });
  const initialRevision = visibilityRevision;
  chrome.storage.local.get('controlsVisible').then(settings => {
    if (initialRevision === visibilityRevision) controlsVisible = settings.controlsVisible !== false;
  });
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  host.setAttribute('data-video-rotate-root','');
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `<style>
    button{all:unset;box-sizing:border-box;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:9px;color:white;background:rgba(25,25,28,.42);cursor:pointer;pointer-events:auto;transition:opacity .15s,background .15s;}
    button:hover,button:focus-visible{opacity:1;background:rgba(25,25,28,.75);outline:2px solid rgba(255,255,255,.8);outline-offset:2px}
    .tools{position:fixed;display:flex;flex-direction:column;transform-origin:right center;align-items:center;gap:5px;background:rgba(25,25,28,.8);opacity:.18;transition:opacity .18s;border-radius:9px;padding:4px;pointer-events:auto;color:white;font:12px system-ui} .tools:hover,.tools:focus-within{opacity:1} input{writing-mode:vertical-lr;direction:rtl;width:30px;height:var(--track);margin:0;cursor:pointer;accent-color:#0a84ff} output{min-width:38px;text-align:center} svg{width:25px;height:25px;pointer-events:none}
  </style>`;
  document.documentElement.append(host);
  function add(video) {
    if(entries.has(video)) return;
    const button=document.createElement('button');
    button.type='button'; button.title='顺时针旋转 90°'; button.setAttribute('aria-label',button.title);
    button.innerHTML='<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="11" width="13" height="13" rx="1.2"/><path d="M7 7a9 9 0 0 1 15 3M22 4v6h-6"/></svg>';
    const panel=document.createElement('div');panel.className='tools';
    const slider=document.createElement('input');slider.type='range';slider.min=10;slider.max=200;slider.value=100;slider.setAttribute('aria-label','视频缩放');
    const output=document.createElement('output');output.textContent='100%';
    slider.oninput=()=>{video.style.scale=slider.value/100;output.textContent=slider.value+'%';};
    slider.step='1';
    const adjust = delta => {
      slider.value=String(Math.max(10,Math.min(200,Number(slider.value)+delta)));
      slider.oninput();
    };
    const minus=document.createElement('button');minus.type='button';minus.textContent='−';minus.title='缩小 1%';minus.setAttribute('aria-label',minus.title);
    const plus=document.createElement('button');plus.type='button';plus.textContent='+';plus.title='放大 1%';plus.setAttribute('aria-label',plus.title);
    minus.onclick=()=>adjust(-1);plus.onclick=()=>adjust(1);
    panel.addEventListener('click',event=>event.stopPropagation());
    panel.addEventListener('dblclick',event=>event.stopPropagation());
    panel.append(button,plus,slider,minus,output);
    const state={button,panel,angle:0,base:video.style.rotate,baseScale:video.style.scale};
    button.addEventListener('click',event=>{
      event.preventDefault(); event.stopPropagation();
      state.angle=(state.angle+90)%360;
      video.style.rotate=state.angle ? `${state.angle}deg` : state.base;
    });
    root.append(panel); entries.set(video,state);
  }
  function scan(scope) {
    scope.querySelectorAll('video').forEach(add);
    scope.querySelectorAll('*').forEach(el=>{if(el.shadowRoot) scan(el.shadowRoot);});
  }
  // Measure the original playback box synchronously; restore before painting.
  // Clearing only our individual rotate/scale leaves the site's transform intact.
  function playbackRect(video,state,time) {
    if(state.rect && time-state.measuredAt<100) return state.rect;
    const saved=['rotate','scale','transition'].map(name=>[name,video.style.getPropertyValue(name),video.style.getPropertyPriority(name)]);
    try {
      video.style.setProperty('transition','none','important');
      video.style.setProperty('rotate',state.base || 'none','important');
      video.style.setProperty('scale',state.baseScale || 'none','important');
      state.rect=video.getBoundingClientRect();
      state.measuredAt=time;
      return state.rect;
    } finally {
      for(const [name,value,priority] of saved) {
        if(value) video.style.setProperty(name,value,priority);
        else video.style.removeProperty(name);
      }
    }
  }
  let lastScan=0;
  function layout(time) {
    if(time-lastScan>1000){scan(document);lastScan=time;}
    const fullscreen=document.fullscreenElement;
    const parent=fullscreen && fullscreen.tagName!=='VIDEO' ? fullscreen : document.documentElement;
    if(host.parentNode!==parent) parent.append(host);
    const candidates=[];
    for(const [video,state] of entries){
      if(!video.isConnected){state.panel.remove();entries.delete(video);continue;}
      const rect=fullscreen && fullscreen.contains(video)?{width:innerWidth,height:innerHeight,top:0,left:0,right:innerWidth,bottom:innerHeight}:playbackRect(video,state,time);
      let shown=true;
      for(let el=video;el;el=el.parentElement || el.getRootNode()?.host){
        const css=getComputedStyle(el);
        if(css.display==='none' || css.visibility!=='visible' || Number(css.opacity)===0){shown=false;break;}
      }
      if(video.checkVisibility && !video.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) shown=false;
      const visible=shown && controlsVisible && (!fullscreen || fullscreen.contains(video)) && rect.width>=60 && rect.height>=50 && rect.bottom>0 && rect.right>0 && rect.top<innerHeight && rect.left<innerWidth && getComputedStyle(video).visibility!=='hidden';
      state.panel.style.display='none';
      if(visible){
        const width=Math.max(0,Math.min(innerWidth,rect.right)-Math.max(0,rect.left));
        const height=Math.max(0,Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top));
        if(width>=60 && height>=50) candidates.push({video,state,rect,height,area:width*height});
      }
    }
    // Main visible playback area wins over preview / preloaded videos.
    candidates.sort((a,b)=>b.area-a.area || Number(a.video.paused)-Number(b.video.paused));
    for(const {state,rect,height} of candidates.slice(0,1)){
      state.panel.style.display='flex';
      const style=state.panel.style;
      const available=height-12;
      style.setProperty('--track', Math.min(90,Math.max(44,available-152))+'px');
      style.transform=`translateY(-50%) scale(${Math.min(1,available/196)})`;
      state.panel.style.left=`${Math.max(0,Math.min(innerWidth-state.panel.offsetWidth-2,rect.right-state.panel.offsetWidth-2))}px`;
      state.panel.style.top=`${Math.max(0,rect.top)+height/2}px`;
    }
    requestAnimationFrame(layout);
  }
  scan(document); requestAnimationFrame(layout);
})();
