// A single route card coordinates the map, planning controls and the hands-free reader.
function visionMarkup(trip) {
  const trail=visionTrail(trip);
  if(!trail)return '';
  const memory=youMemory(),found=discoveryFinds(),model=visionModel(memory);
  const remaining=trip.ids.filter(id=>!found.has(id)).length;
  const stop=(id,i)=>{
    const pin=visionById(id),name=esc(discoveryName(pin)), lock=trip.locked.includes(id), done=found.has(id);
    const action=(cmd,label,disabled=false,extra='')=>'<button type="button" data-edit="'+cmd+'" '+extra+(disabled?' disabled':'')+'>'+label+'</button>';
    return '<li data-stop="'+esc(id)+'"'+(i===trip.position-1?' class="current"':'')+'>'+
      '<a class="journey-stop" href="'+esc(discoveryPinHref(id))+'"><strong>'+name+'</strong><small>'+
        esc(discoveryType(pin))+(done?' · Found':lock?' · Locked':!memory.off && model[visionTopic(pin)]>.2?' · Fits your interests':'')+'</small></a>'+
      '<details><summary aria-label="Edit stop '+(i+1)+' · '+name+'">Edit</summary>'+
      '<section class="journey-tools">'+action('lock',lock?'Unlock':'Lock position')+
      action('replace','Replace',lock||done,'data-route-skip="'+esc(id)+'"')+
      action('up','Move up',lock||!i||trip.locked.includes(trip.ids[i-1]))+
      action('down','Move down',lock||i===trip.ids.length-1||trip.locked.includes(trip.ids[i+1]))+
      action('remove','Remove',lock||done||trip.ids.length===1)+
      action('found',done?'Undo find':'Mark found')+'</section>'+
      (memory.off?'':'<small>Shape future journeys on this device</small><section class="journey-tools">'+
        action('more',trip.liked.includes(id)?'Liked':'More like this',trip.liked.includes(id),'data-route-like="'+esc(id)+'"')+
        action('less',trip.liked.includes('-'+id)?'Noted':'Fewer like this',trip.liked.includes('-'+id))+'</section>')+
      '</details></li>';
  };
  const draft=journeyCurrent()?.started && trip!==visionTrip;
  const preview=esc(discoveryTrailHash(trail));
  return '<section class="vision-route" data-plan="'+trip.token+'" aria-label="Intel journey">'+
    '<header><span class="journey-tag">'+(remaining?'Your journey · '+journeyGoals[trip.goal]+(trip.district?' · '+esc(trip.district):'')+(trip.finish?' · Finish at '+esc(journeyEnds[trip.finish]):''):'Journey complete')+'</span>'+
    '<strong>'+trip.minutes+' min · '+trip.ids.length+' '+(trip.ids.length===1?'stop':'stops')+'</strong>'+
    '<small>'+remaining+' of '+trip.ids.length+' left · '+discoveryLength(trip.length)+' straight line</small></header>'+
    '<section class="journey-grid"><aside><a class="journey-atlas" href="'+preview+'" aria-label="Preview on map">'+
      '<canvas aria-hidden="true"></canvas><span>Preview on map ↗</span></a>'+
    '<small>Allow 5 minutes per stop, up to six stops. Travel time varies.</small></aside>'+
    '<section class="journey-list"><button type="button" data-route-start>'+(draft?'Switch journey and start':(trip.started?'Resume':'Start')+' Second Screen')+'</button>'+
    '<ol>'+trip.ids.map(stop).join('')+'</ol></section></section>'+
    '<footer><button type="button" data-edit="save">Save itinerary</button>'+
    (journeyUndo?.token===trip.token?'<button type="button" data-edit="undo">Undo edit</button>':'')+
    (draft?'<button type="button" data-edit="keep">Keep current journey</button>':'<button type="button" data-edit="end">End journey</button>')+'</footer><p class="journey-note" role="status"></p></section>';
}
function visionRouteAction(button) {
  const card=button.closest('.vision-route'),trip=dispatchTurns.at(-1)?.result?.vision;
  if(!card || !visionTrail(trip) || Number(card.dataset.plan)!==trip.token)return;
  const id=button.closest('li')?.dataset.stop,cmd=button.dataset.edit;
  const note=text=>{card.querySelector('.journey-note').textContent=text;};
  if(button.hasAttribute('data-route-start')) {
    if(journeyCurrent()?.started && trip!==visionTrip && button.dataset.confirm!=='yes') {
      button.dataset.confirm='yes';button.textContent='Confirm switch';note('This replaces the journey in progress. Your finds and saved itineraries will stay.');return;
    }
    trip.started=true;journeyKeep(trip);
    return navigate(secondHash('vision',trip.position));
  }
  if(cmd==='keep')return location.hash==='#assistant/journey'?renderDispatch():navigate('#assistant/journey');
  if(cmd==='save') {
    const trail=visionTrail(trip);
    if(discoveryCreateTrail(trail.name,trail.stops)){button.disabled=true;button.textContent='Saved';note('Saved as the active map itinerary.');}
    return;
  }
  if(cmd==='end') {
    if(button.dataset.confirm!=='yes') {button.dataset.confirm='yes';button.textContent='Confirm end';note('Your finds and saved itineraries will stay.');return;}
    return journeyForget();
  }
  const index=trip.ids.indexOf(id);
  if(cmd!=='undo' && index<0)return;
  if(cmd==='more'||cmd==='less') {
    const yes=cmd==='more';
    if(!visionVote('stop',yes?'yes':'no',visionTopic(visionById(id))))return;
    trip.liked=trip.liked.filter(v=>v!==id && v!=='-'+id);
    trip.liked.push(yes?id:'-'+id);
    button.disabled=true;button.textContent=yes?'Liked':'Noted';
    const other=button.parentElement.querySelector(yes?'[data-edit=less]':'[data-edit=more]');
    other.disabled=false;other.textContent=yes?'Fewer like this':'More like this';
    return;
  }
  if(cmd==='found') {
    if(!discoverySetFound(id,!discoveryFinds().has(id)))return;
  } else {
    const error=journeyEdit(trip,cmd,id);
    if(error){notifyUser(error);return;}
  }
  card.outerHTML=visionMarkup(trip);
  journeyPaint();
  const updated=main.querySelector('.vision-route');
  const target=trip.ids.includes(id)?trip.ids.indexOf(id):Math.max(0,Math.min(index,trip.ids.length-1));
  const item=updated.querySelectorAll('li')[target];
  const focus=item.querySelector('summary');
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:'nearest'});
  updated.querySelector('.journey-note').textContent=cmd==='undo'?'Edit undone.':cmd==='replace'?'Stop replaced. Your preferences are unchanged.':'Journey updated.';
}
let journeyCanvasRelease;
function journeyPaint() {
  journeyCanvasRelease?.();
  const canvas=main.querySelector('.journey-atlas canvas'),trip=dispatchTurns.at(-1)?.result?.vision;
  if(!canvas || !visionTrail(trip))return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const pins=[trip.origin,...trip.ids].map(visionById);
  const xs=pins.map(p=>p.x),ys=pins.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const view={theme:'coastal',images:new Map()}, overview=new Image();
  let frame=0,closed=false;
  function release(){
    closed=true;cancelAnimationFrame(frame);observer.disconnect();removal.disconnect();
    dropGround(view);view.images.clear();overview.onload=null;journeyCanvasRelease=null;
  }
  function queue(){
    if(!closed && !frame)frame=requestAnimationFrame(paint);
  }
  function paint(){
    frame=0;
    if(!canvas.isConnected)return release();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w || !h)return;
    const scale=Math.min(42,Math.max(.2,(w-62)/Math.max(x1-x0,1)),Math.max(.2,(h-62)/Math.max(y1-y0,1)));
    const left=w/2-(x0+x1)/2*scale,top=h/2-(y0+y1)/2*scale;
    const dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#173743';ctx.fillRect(0,0,w,h);
    if(overview.naturalWidth)ctx.drawImage(fieldStylePicture(overview,'coastal'),left+discoveryWorld.x*scale,top+discoveryWorld.y*scale,discoveryWorld.w*scale,discoveryWorld.h*scale);
    drawFieldAtlasTiles(ctx,{w,h,left,top,scale},name=>loadDiscoveryImage(view.images,name,queue),queue,false,view);
    ctx.fillStyle='rgba(7,16,33,.3)';ctx.fillRect(0,0,w,h);
    const points=pins.map(p=>[left+p.x*scale,top+p.y*scale]);
    ctx.lineJoin='round';ctx.beginPath();
    points.forEach(([x,y])=>ctx.lineTo(x,y));
    ctx.strokeStyle='#0b1829';ctx.lineWidth=6;ctx.stroke();
    ctx.strokeStyle='#6affde';ctx.lineWidth=3;ctx.stroke();
    const drawn=[];
    for(let i=points.length-1;i>=0;i--) {
      const [x,y]=points[i];
      let a=x,b=y;
      for(let j=0;j<32 && drawn.some(([u,v])=>Math.hypot(a-u,b-v)<26);j++) {
        a=Math.min(w-15,Math.max(15,x+Math.cos(j*2.4)*Math.sqrt(j+1)*13));
        b=Math.min(h-15,Math.max(15,y+Math.sin(j*2.4)*Math.sqrt(j+1)*13));
      }
      drawn.push([a,b]);
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle='#fff3df';ctx.lineWidth=1.5;ctx.stroke();
      ctx.beginPath();ctx.arc(a,b,12,0,2*Math.PI);ctx.fillStyle=i===0?'#ff8ca0':i===trip.position?'#65efd3':'#fff3df';ctx.fill();
      ctx.strokeStyle='#111b2b';ctx.lineWidth=2;ctx.stroke();
      ctx.fillStyle='#09121c';ctx.textAlign='center';ctx.font='bold 13px system-ui';ctx.fillText(i||'S',a,b+4.5);
    }
  }
  const observer=new ResizeObserver(queue),removal=new MutationObserver(()=>{if(!canvas.isConnected)release();});
  observer.observe(canvas);removal.observe(main,{childList:true,subtree:true});
  overview.onload=queue;overview.src=ASSETS+'discovery/overview.webp';
  journeyCanvasRelease=release;queue();
}
for(const eventName of ['online','offline'])window.addEventListener(eventName,()=>{
  const status=document.querySelector('.journey-offline');
  if(status)status.hidden=navigator.onLine;
});

function journeyOptions(pin,trip){
  const same=trip?.origin===pin.id;
  const current=same?{time:trip.minutes,goal:trip.goal,area:trip.district,end:trip.finish}:{};
  const select=(id,title,items)=>'<label>'+title+'<select data-journey-field="'+id+'">'+
    items.map(([value,label])=>'<option value="'+esc(String(value))+'"'+(current[id]===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';
  return '<details class="journey-options"><summary>'+phoneGlyph('routes')+' Plan a custom journey</summary><div>'+
    select('time','Time',[...new Set([10,15,20,25,30,...(same?[trip.minutes]:[])])].sort((a,b)=>a-b).map(t=>[t,t+' minutes']))+
    select('goal','Focus',Object.entries(journeyGoals))+
    (pin.district?select('area','Where',[['','Nearby'],[pin.district,pin.district+' only']]):'')+
    select('end','Last stop',[['','Any destination'],...Object.entries(journeyEnds)])+
    '<button class="button" type="button" data-journey-plan>Plan journey</button></div></details>';
}
document.addEventListener('click',event=>{
  const box=event.target.closest('[data-journey-plan]')?.closest('.journey-options');
  if(!box || dispatchRun)return;
  const field=id=>box.querySelector('[data-journey-field="'+id+'"]')?.value;
  const area=field('area'),goal=field('goal'),end=field('end');
  const topic={complete:'collectibles',nature:'nature',cars:'vehicles',photos:'photos'}[goal];
  const destination=end?(end==='atm'?'an ATM':'a '+journeyEnds[end].toLowerCase()):'';
  askDispatch('Plan '+field('time')+' minutes'+(topic?' for '+topic:'')+
    (area?' in '+area:'')+(end?' and finish at '+destination:''));
});
