// Open a recorded pin without unmounting the originating search, shop or guide. A pin the story setting leaves out
// gets no preview, whoever asks (SECFIX27-10): the preview names and pictures it.
function pinPreviewButton(path,title) {
  const pin=/^#discover\/([\w-]+)(?:\/style\/[\w-]+)?$/.exec(path || '')?.[1];
  if (!pin || !discoveryRecords().byId.has(pin) || !storyPinShown(discoveryRecords().byId.get(pin))) return '';
  return '<button type="button" class="pin-preview-trigger" aria-haspopup="dialog" data-preview-path="'+esc(path)+
    '" aria-label="Preview map for '+esc(title || discoveryName(discoveryRecords().byId.get(pin)))+'">'+icon('waypoint')+'Preview map</button>';
}

(() => {
  const dialog=document.createElement('dialog');
  dialog.id='companion-map';
  dialog.setAttribute('aria-labelledby','pin-preview-title');
  document.body.append(dialog);
  const positions=new Map();
  let view=null;

  function geometry(v) {
    const w=v.canvas.clientWidth,h=v.canvas.clientHeight,scale=v.scale;
    return {w,h,scale,left:w/2-v.x*scale,top:h/2-v.y*scale};
  }

  function requestPaint() {
    if(!view || view.frame) return;
    const v=view;
    v.frame=requestAnimationFrame(()=>{
      v.frame=0;
      if(view!==v) return;
      const g=geometry(v),dpr=mapPixelRatio(g.w,g.h),c=v.ctx;
      if(!g.w || !g.h) return;
      if(v.canvas.width!==Math.round(g.w*dpr) || v.canvas.height!==Math.round(g.h*dpr)) {
        v.canvas.width=Math.round(g.w*dpr);v.canvas.height=Math.round(g.h*dpr);
      }
      c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingQuality=g.scale>1.25?'medium':'high';
      c.fillStyle='#19333e';c.fillRect(0,0,g.w,g.h);
      if(v.overview.naturalWidth) c.drawImage(v.overview,g.left+discoveryWorld.x*g.scale,g.top+discoveryWorld.y*g.scale,
        discoveryWorld.w*g.scale,discoveryWorld.h*g.scale);
      drawFieldAtlasTiles(c,g,name=>loadDiscoveryImage(v.images,name,()=>{if(view===v)requestPaint();}),requestPaint,false,v);
      const scaleText='about '+discoveryLength(64/g.scale);
      const scaleKey=dialog.querySelector('.pin-map-scale');
      if(scaleKey.textContent!==scaleText)scaleKey.textContent=scaleText;
      const controls=Array.from(dialog.querySelectorAll('.pin-map-tools,.pin-map-scale,.pin-map-north'),el=>
        [el.offsetLeft-3,el.offsetTop-3,el.offsetLeft+el.offsetWidth+3,el.offsetTop+el.offsetHeight+3]);
      drawDiscoveryLabels(c,g,v.pin,g.scale>=3,g.scale>=8,true,controls);
      const x=g.left+v.pin.x*g.scale,y=g.top+v.pin.y*g.scale;
      c.save();c.translate(x,y);
      c.strokeStyle='#fff5df';c.fillStyle='#d3511a';c.lineWidth=2.5;
      c.shadowColor='#18252b';c.shadowBlur=5;
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-3,-6,-13,-13,-13,-23);
      c.arc(0,-23,13,Math.PI,0);c.bezierCurveTo(13,-13,3,-6,0,0);c.closePath();c.fill();c.stroke();
      c.shadowBlur=0;c.fillStyle='#fff5df';c.beginPath();c.arc(0,-23,4,0,2*Math.PI);c.fill();c.restore();
      dialog.querySelector('[data-pin-zoom="in"]').disabled=v.scale>=maxScale();
      dialog.querySelector('[data-pin-zoom="out"]').disabled=v.scale<=1;
    });
  }

  function maxScale() {
    // Bound magnification on mobile devices with high pixel density.
    const {w,h}=geometry(view);
    return Math.max(20,128/mapPixelRatio(w,h));
  }
  function placeCamera(x,y,scale) {
    view.x=clamp(x,discoveryWorld.x,discoveryWorld.x+discoveryWorld.w);
    view.y=clamp(y,discoveryWorld.y,discoveryWorld.y+discoveryWorld.h);
    view.scale=clamp(scale,1,maxScale());
    requestPaint();
  }
  function zoom(factor,x=0,y=0) {
    const v=view,next=clamp(v.scale*factor,1,maxScale());
    placeCamera(v.x+x/v.scale-x/next,v.y+y/v.scale-y/next,next);
  }
  function wire(v) {
    const canvas=v.canvas,points=new Map();
    const on=(type,fn,opts={})=>canvas.addEventListener(type,fn,{...opts,signal:v.abort.signal});
    const point=e=>{const box=canvas.getBoundingClientRect();return [e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2];};
    on('wheel',e=>{e.preventDefault();zoom(Math.exp(-Math.sign(e.deltaY)*.21),...point(e));},{passive:false});
    on('pointerdown',e=>{
      if(e.button!==0 || points.size>=2)return;
      points.set(e.pointerId,point(e));canvas.setPointerCapture(e.pointerId);
    });
    on('pointermove',e=>{
      const prev=points.get(e.pointerId);if(!prev)return;
      const now=point(e);
      if(points.size===2) {
        const other=[...points.values()].find(p=>p!==prev);
        const oldDistance=Math.hypot(prev[0]-other[0],prev[1]-other[1]);
        const distance=Math.hypot(now[0]-other[0],now[1]-other[1]);
        const from=[(prev[0]+other[0])/2,(prev[1]+other[1])/2];
        zoom(distance/Math.max(1,oldDistance),...from);
        placeCamera(v.x-(now[0]-prev[0])/(2*v.scale),v.y-(now[1]-prev[1])/(2*v.scale),v.scale);
      } else placeCamera(v.x-(now[0]-prev[0])/v.scale,v.y-(now[1]-prev[1])/v.scale,v.scale);
      points.set(e.pointerId,now);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) on(type,e=>points.delete(e.pointerId));
    on('keydown',e=>{
      const pan={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(pan) placeCamera(v.x+pan[0]*60/v.scale,v.y+pan[1]*60/v.scale,v.scale);
      else if(['+','='].includes(e.key))zoom(1.6);
      else if(e.key==='-')zoom(1/1.6);
      else if(e.key==='Home')placeCamera(v.pin.x,v.pin.y,20);
      else return;
      e.preventDefault();
    });
  }
  function show(button,push=true) {
    const path=button.dataset.previewPath,found=discoveryRecords().byId.get(path.split('/')[1]),pin=found && discoveryShown(found);
    if(!pin || view) return;
    const randy=pin.type==='Vehicle request' && /\(Randy's request\)/i.test(pin.name);
    const title=randy?pin.name.replace(/\s*\(Randy's request\)/i,''):pin.name;
    const later=discoveryTextLater(found),missionCar= pin.id==='vehicle-request-013';
    let note=missionCar?'After Crosstown Traffic, wait for Randy’s message. In Clonin’ Keys, Makin’ Gs, check the east side of the ground-floor parking area at Hathaway Apartments.':
      pin.id==='vehicle-request-006'?'When Randy gives you his Waning Sands lead, check the garage on the right at the mansion on the southeastern tip.':
      pin.description?.replace(/\.\s*;\s*/g,'. ') || (randy?'A player reported this vehicle here. Check Randy’s current lead in the game for its spawn condition.':'A player recorded this map position without additional approach notes.');
    if(later || !storyTextOk(note,storyPinReach()))note='The details are hidden until you reach that part of the story.';
    const style=path.split('/')[2]==='style'?styleById.get(path.split('/')[3]):null;
    const offer=styleOfferAtPin(style,pin);
    const region=missionCar?'Hathaway Apartments · Ocean Beach':[discoveryArea(pin) || 'Leonida',pin.service].filter(Boolean).join(' · ');
    dialog.innerHTML='<header class="pin-preview-head"><div><p class="kicker">'+esc(randy?'Randy’s vehicle request':pin.type || 'Map pin')+'</p>'+
      '<h2 id="pin-preview-title">'+esc(title)+'</h2><p>'+esc(region)+'</p></div>'+
      '<button type="button" class="pin-preview-close" data-pin-close aria-label="Close map preview" autofocus>×</button></header>'+
      '<div class="pin-preview-body"><div class="pin-map-stage"><canvas tabindex="0" role="region" aria-label="Location map. Use the arrow keys to pan, plus or minus to zoom, and Home to centre the pin."></canvas>'+
      '<span class="pin-map-north" aria-hidden="true">↑ N</span><div class="pin-map-tools"><button type="button" data-pin-zoom="in" aria-label="Zoom in">+</button><button type="button" data-pin-zoom="out" aria-label="Zoom out">−</button>'+
      '<button type="button" data-pin-zoom="centre" aria-label="Centre on location">'+icon('recenter')+'</button></div><span class="pin-map-scale" aria-hidden="true"></span></div>'+
      '<section class="pin-map-notes" aria-label="Location details">'+(offer?'<p class="pin-map-item">'+esc(styleTitle(style))+' · '+esc(offer.price)+(offer.precise?'':' · Availability at this branch unconfirmed')+'</p>':'')+
      '<p>'+esc(note)+'</p><details><summary>Coordinates</summary><dl><dt>Map X / Y</dt><dd>'+pin.x+' / '+pin.y+'</dd><dt>Game X / Y</dt><dd>'+discoveryNumber(pin.x*32-16384)+' / '+discoveryNumber(16384-pin.y*32)+'</dd></dl></details>'+
      (pin.shot?'<figure><img decoding="async" src="'+esc(discoveryCaptureBase+encodeURIComponent(pin.shot))+'" alt="'+esc(title)+' location capture"><figcaption>Gameplay photograph at this pin</figcaption></figure>':'')+
      '<p class="pin-map-status">Community-reported position'+(pin.confidence==='unverified'?' · unverified':'')+'</p>'+
      '<a class="button" href="'+esc(path)+'" data-pin-atlas>Open full map '+icon('waypoint')+'</a></section></div>';
    const canvas=dialog.querySelector('canvas'),previous=positions.get(pin.id);
    const v=view={pin,path,button,url:location.href,canvas,ctx:canvas.getContext('2d'),abort:new AbortController(),
      x:previous?.x??pin.x,y:previous?.y??pin.y,scale:previous?.scale??20,images:new Map(),overview:new Image(),frame:0};
    if(push) history.pushState({...history.state,depth:(history.state?.depth || 0)+1,companionPin:path},'',location.href);
    dialog.showModal();wire(v);
    window.addEventListener('online',()=>{
      for(const [name,image] of v.images)if(image.complete && !image.naturalWidth)v.images.delete(name);
      if(retryFieldTiles())dropGround(v);requestPaint();
    },{signal:v.abort.signal});
    v.resize=new ResizeObserver(requestPaint);v.resize.observe(canvas);
    v.overview.onload=()=>{if(v===view)requestPaint();};
    v.overview.src=ASSETS+'discovery/overview.webp';
    const capture=dialog.querySelector('figure img');
    if(capture)capture.onerror=()=>{capture.hidden=true;dialog.querySelector('figcaption').textContent='Photograph unavailable on this device.';};
    requestPaint();
  }

  function finish() {
    const v=view;if(!v)return;
    v.resize.disconnect();v.abort.abort();cancelAnimationFrame(v.frame);dropGround(v);
    positions.delete(v.pin.id);positions.set(v.pin.id,{x:v.x,y:v.y,scale:v.scale});
    if(positions.size>24) positions.delete(positions.keys().next().value);
    view=null;dialog.close();dialog.replaceChildren();
    if(v.button.isConnected)v.button.focus({preventScroll:true});
    // The map takes the place of the preview's history entry.
    if(v.toAtlas){searchKeep();closeUtility();navigate(v.path,history.state?.companionPin===v.path);}
  }
  function close(toAtlas=false) {
    if(!view || view.closing) return;
    view.toAtlas=toAtlas;view.closing=true;
    if(history.state?.companionPin===view.path && !toAtlas) history.back();
    else finish();
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();close();}
  });
  dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-pin-close]')) close();
    if(event.target.closest('[data-pin-atlas]') && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();close(true);
    }
    const action=event.target.closest('[data-pin-zoom]')?.dataset.pinZoom;
    if(action==='centre')placeCamera(view.pin.x,view.pin.y,20);
    else if(action)zoom(action==='in'?1.6:1/1.6);
    if(event.target===dialog) {
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)close();
    }
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-preview-path]');
    if(button)show(button);
  });
  window.addEventListener('popstate',event=>{
    if(view) {
      const sameOriginPage=location.href===view.url;
      if(sameOriginPage) event.stopImmediatePropagation();
      finish();
    } else if(event.state?.companionPin) {
      const buttons=[...document.querySelectorAll('[data-preview-path]')];
      const button=buttons.find(b=>b.dataset.previewPath===event.state.companionPin && b.getClientRects().length);
      if(button){event.stopImmediatePropagation();show(button,false);}
    }
  },true);
})();
