(() => {
  'use strict';
  const previous=document.querySelector('[data-video-rotate-root]');
  if(previous) return;
  const entries = new Map();
  let controlsVisible=false;
  let frameRequest=0;
  let synced=false;
  function show(visible){
    if(visible===controlsVisible) return;
    controlsVisible=visible;
    if(visible){
      scan(document);
      frameRequest=requestAnimationFrame(layout);
    } else {
      cancelAnimationFrame(frameRequest);
      host.remove();
    }
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(window===top){
      if(message.type==='toggle') show(!controlsVisible);
      if(['toggle','query','sync'].includes(message.type)) reply(controlsVisible);
    } else if(message.type==='sync'){
      synced=true;
      show(message.visible);
    }
  });
  if(window!==top){
    chrome.runtime.sendMessage({type:'initial'}).then(visible=>{
      if(!synced && visible===true) show(true);
    }).catch(()=>{});
  }
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  host.setAttribute('data-video-rotate-root','');
  const root = host.attachShadow({mode:'closed'});
  root.innerHTML = `<style>
    button{all:unset;box-sizing:border-box;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:9px;color:white;background:rgba(25,25,28,.42);cursor:pointer;pointer-events:auto;transition:opacity .15s,background .15s;}
    button:hover{background:#55565b}
    button:focus-visible,input:focus-visible{outline:2px solid white;outline-offset:1px}
    .tools{position:fixed;display:flex;flex-direction:column;transform-origin:top left;align-items:center;gap:5px;background:rgba(25,25,28,.8);opacity:.56;transition:opacity .18s;border-radius:9px;padding:4px;pointer-events:auto;color:white;font:12px system-ui} .tools:hover,.tools:focus-within{opacity:1} input{writing-mode:vertical-lr;direction:rtl;width:30px;height:var(--track);margin:0;cursor:pointer;accent-color:#0a84ff} .zoom-value{min-width:38px;text-align:center;font-variant-numeric:tabular-nums} svg{width:25px;height:25px;pointer-events:none}
    .grip{width:38px;height:28px;display:grid;place-items:center;cursor:grab;touch-action:none;user-select:none;font-size:14px}
    .grip::before{content:"";width:24px;height:12px;background:radial-gradient(circle,white 1.5px,transparent 1.7px) 0 0/6px 6px}
    .grip:active{cursor:grabbing}
    .tools.compact{flex-direction:row}
    .tools.compact input{writing-mode:horizontal-tb;direction:ltr;width:var(--track);height:28px}
    @media (prefers-reduced-motion: reduce){button,.tools{transition:none}}
  </style>`;

  function add(video) {
    if(entries.has(video)) return;
    const button=document.createElement('button');
    button.type='button'; button.title='顺时针旋转 90°'; button.setAttribute('aria-label',button.title);
    button.innerHTML='<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="11" width="13" height="13" rx="1.2"/><path d="M7 7a9 9 0 0 1 15 3M22 4v6h-6"/></svg>';
    const panel=document.createElement('div');panel.className='tools';
    panel.lang='zh-CN';
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','视频旋转与缩放');
    const slider=document.createElement('input');slider.type='range';slider.min=10;slider.max=200;slider.value=100;slider.setAttribute('aria-label','视频缩放');
    const output=document.createElement('span');output.className='zoom-value';output.textContent='100%';
    slider.setAttribute('aria-valuetext','100%');
    slider.oninput=()=>{video.style.scale=slider.value/100;output.textContent=slider.value+'%';slider.setAttribute('aria-valuetext',output.textContent);};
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
    const grip=document.createElement('button');
    grip.type='button';
    grip.className='grip';
    grip.title='拖动工具栏，双击或按 Enter 恢复位置';
    grip.setAttribute('aria-label','恢复工具栏位置');
    grip.onclick=event=>{if(event.detail===0) grip.ondblclick();};
    panel.append(grip,button,plus,slider,minus,output);
    const state={button,panel,angle:0,base:video.style.rotate,baseScale:video.style.scale};
    let drag=null;
    grip.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary || drag) return;
      e.preventDefault();
      e.stopPropagation();
      const box=panel.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX-box.left,y:e.clientY-box.top};
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove=e=>{
      if(!drag || drag.id!==e.pointerId) return;
      const {left,top,dx,dy}=state.bounds;
      const fraction=(offset,span)=>Math.min(1,Math.max(0,offset/span));
      if(dx>0) state.x=fraction(e.clientX-drag.x-left,dx);
      if(dy>0) state.y=fraction(e.clientY-drag.y-top,dy);
    };
    grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=e=>{
      if(drag?.id===e.pointerId) drag=null;
    };
    grip.ondblclick=()=>{state.x=1;state.y=0.5;};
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
      if(visible){
        const width=Math.max(0,Math.min(innerWidth,rect.right)-Math.max(0,rect.left));
        const height=Math.max(0,Math.min(innerHeight,rect.bottom)-Math.max(0,rect.top));
        if(width>=60 && height>=50) candidates.push({video,state,rect,width,height,area:width*height});
      }
    }
    // Main visible playback area wins over preview / preloaded videos.
    candidates.sort((a,b)=>b.area-a.area || Number(a.video.paused)-Number(b.video.paused));
    const main=candidates[0];
    for(const state of entries.values()){
      state.panel.style.display=state===main?.state ? 'flex' : 'none';
    }
    if(main){
      const {state,rect,width,height}=main;
      const {panel}=state;
      const left=Math.max(0,rect.left)+2;
      const top=Math.max(0,rect.top)+6;
      const available=height-12;
      const compact=height<240 && width>=254;
      panel.classList.toggle('compact',compact);
      const trackSpace=compact ? width-222 : available-210;
      panel.style.setProperty('--track',Math.min(90,Math.max(36,trackSpace))+'px');
      const scale=Math.min(1,available/panel.offsetHeight,(width-4)/panel.offsetWidth);
      // Store fractions of the available travel so resizing keeps the panel inside.
      const dx=Math.max(0,Math.min(innerWidth,rect.right)-2-left-panel.offsetWidth*scale);
      const dy=Math.max(0,available-panel.offsetHeight*scale);
      state.bounds={left,top,dx,dy};
      panel.style.transform=`scale(${scale})`;
      panel.style.left=`${left+dx*(state.x??1)}px`;
      panel.style.top=`${top+dy*(state.y??0.5)}px`;
    }
    frameRequest=requestAnimationFrame(layout);
  }

})();
