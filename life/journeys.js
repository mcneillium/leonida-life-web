// One active Intel journey per playthrough. Never export it or store a question, label or picture.
// Home can resume a journey before Intel or Second Screen has opened.
let dispatchTurns = [];
const secondHash = (...parts) => '#app/second'+parts.map(part => '/'+encodeURIComponent(part)).join('');
const journeyStorageKey = (key=STATE_KEY) => 'leonida.journey.v1.'+key;
const journeyGoals = {variety:'Variety',complete:'Collectibles',cars:'Vehicles',nature:'Nature',photos:'With photos'};
const journeyEnds={garage:'Garage',atm:'ATM',fuel:'Gas station',marina:'Marina',cafe:'Café and takeout',bus:'Bus stop',gym:'Gym',ferry:'Ferry'};
function journeyConstraints(phrase,pin) {
  const match=phrase.match(/\b(?:finish|end)(?: somewhere)? (?:at|near|by|with) (?:(?:a|an|the) )?(garage|atm|cash machine|gas station|petrol station|marina|cafe(?: and takeout)?|bus stop|gym|ferry)\b/);
  const finish=match?({'cash machine':'atm','gas station':'fuel','petrol station':'fuel','cafe and takeout':'cafe','bus stop':'bus'}[match[1]]||match[1]):'';
  let words=match?phrase.replace(match[0],' '):phrase;
  let district='';
  // A district can restrict the confirmed start, never silently move it.
  if(pin.district){
    const name=normalise(pin.district);
    const area=words.match(new RegExp('\\b(?:in|within|around|stick to|stay in) (?:the )?('+name+'|this district|this area)(?: only)?\\b'));
    if(area){district=pin.district;words=words.replace(area[0],' ');}
  }
  return {words:words.replace(/\s+/g,' ').trim(),district,finish};
}
let journeyLoaded = '', journeyUndo = null, journeyStored;
function journeyInvalidate() {
  journeyLoaded='';journeyUndo=null;visionTrip=null;journeyStored=undefined;
  for(const turn of dispatchTurns)if(turn.result?.vision)turn.result.vision=null;
  if(location.hash.startsWith('#app/second/vision')) {
    history.replaceState(history.state,'','#app/second');
    queueMicrotask(()=>{route=readRoute();renderView();});
  } else if(location.hash.startsWith('#assistant') || location.hash==='#app/second')queueMicrotask(renderView);
  else {
    refreshPhoneHome();
    if(route?.view==='discover' && discoveryView?.page?.isConnected && discoveryView.active)discoveryDetails();
  }
}
window.addEventListener('storage',event=>{
  if(event.key===null || event.key===journeyStorageKey())journeyInvalidate();
});
function journeyDistance(trip) {
  let last=visionById(trip.origin), distance=0;
  for(const id of trip.ids) {
    const next=visionById(id);
    distance+=visionDistance(last,next);
    last=next;
  }
  return distance;
}
function journeyCurrent() {
  const key=visionKey();
  if(journeyLoaded!==key) {
    journeyLoaded=key; visionTrip=null; journeyUndo=null;
    try {
      const raw=journeyStored=localStorage.getItem(journeyStorageKey());
      if(!raw || raw.length>12000)return null;
      const t=JSON.parse(raw);
      const idsOk=(list,max)=>Array.isArray(list) && list.length<=max &&
        list.every(id=>typeof id==='string' && id.length<=100) && new Set(list).size===list.length;
      if(t?.version!==1 || t.key!==key || typeof t.goal!=='string' || !Object.hasOwn(journeyGoals,t.goal) ||
        !Number.isInteger(t.minutes) || t.minutes<5 || t.minutes>120 ||
        !idsOk(t.ids,6) || !t.ids.length || t.ids.includes(t.origin) || !idsOk(t.skip,60) || !idsOk(t.locked,6) ||
        !t.locked.every(id=>t.ids.includes(id)) || typeof t.origin!=='string' ||
        !Number.isInteger(t.position) || t.position<1 || t.position>t.ids.length || !visionTrail(t))return null;
      const finish=t.finish===true?'garage':t.finish||'', district=t.district||'';
      if(typeof finish!=='string' || finish && (!Object.hasOwn(journeyEnds,finish) ||
        !t.locked.includes(t.ids.at(-1)) || discoveryType(visionById(t.ids.at(-1)))!==journeyEnds[finish]))return null;
      if(typeof district!=='string' || district && ![t.origin,...t.ids].every(id=>visionById(id).district===district))return null;
      visionTrip={key,created:Number.isSafeInteger(t.created)?t.created:Date.now(),token:++visionSequence,origin:t.origin,minutes:t.minutes,ids:t.ids,goal:t.goal,finish,district,
        locked:t.locked,skip:t.skip,position:t.position,length:journeyDistance(t),liked:[],started:t.started===true};
    } catch {return null;}
  }
  return visionTrip && visionTrail(visionTrip) ? visionTrip : null;
}
function journeyKeep(trip) {
  if(!visionTrail(trip))return;
  if(visionTrip!==trip)journeyUndo=null;
  visionTrip=trip;
  journeyLoaded=trip.key;
  const {key,origin,minutes,ids,goal,finish,locked,skip,position,started}=trip;
  try {
    if(journeyStored!==undefined && localStorage.getItem(journeyStorageKey())!==journeyStored)return journeyInvalidate();
    const fields={version:1,created:trip.created,district:trip.district,key,origin,minutes,ids,goal,finish,locked,skip,position,started};
    if(journeyStored?.startsWith(JSON.stringify(fields).slice(0,-1)+',"updated":'))return;
    const json=JSON.stringify({...fields,updated:Date.now()});
    localStorage.setItem(journeyStorageKey(),json);journeyStored=json;
  }
  catch {notifyUser('Storage is full or unavailable. This journey will last until you close the app.');}
}
function journeyForget() {
  try {
    if(localStorage.getItem(journeyStorageKey())!==journeyStored)return journeyInvalidate();
    localStorage.removeItem(journeyStorageKey()); journeyStored=null;
  } catch {return notifyUser('Could not clear this journey from storage.');}
  if(location.hash==='#assistant/journey' && visionTrip)
    history.replaceState(history.state,'','#assistant/pin/'+encodeURIComponent(visionTrip.origin));
  visionTrip=null; journeyUndo=null;
  for(const turn of dispatchTurns)if(turn.result?.vision)turn.result.vision=null;
  if(route?.view==='assistant')renderDispatch();
}
function journeyHomeCard() {
  const trip=journeyCurrent();
  if(!trip)return '';
  const pin=visionById(trip.ids[trip.position-1]), found=discoveryFinds();
  const done=trip.ids.filter(id=>found.has(id)).length;
  const text=done===trip.ids.length?'Journey complete':(trip.started?'Resume':'Review')+' · Stop '+trip.position+' of '+trip.ids.length;
  const world=discoveryWorld;
  return '<a class="phone-map-widget journey-home" href="'+(trip.started && done<trip.ids.length?secondHash('vision',trip.position):'#assistant/journey')+'">'+
    '<span class="phone-map-art" style="background-position:'+((pin.x-world.x)/world.w*100)+'% '+((pin.y-world.y)/world.h*100)+'%" aria-hidden="true"><i></i></span>'+
    '<span class="phone-map-copy"><small>'+text+'</small><strong>'+esc(discoveryName(pin))+'</strong>'+
    '<span class="phone-meter"><i style="width:'+(done*100/trip.ids.length)+'%"></i></span><em>'+done+' of '+trip.ids.length+' found · '+esc(discoveryArea(pin))+'</em></span>'+phoneGlyph('routes')+'</a>';
}
function journeyPinLink(id) {
  const trip=journeyCurrent(), i=trip?.ids.indexOf(id)??-1;
  return i<0?'':'<a class="journey-back" href="'+secondHash('vision',i+1)+'">'+phoneGlyph('routes')+' Stop '+(i+1)+' of '+trip.ids.length+' · Return to journey</a>';
}
function journeyResumeTurn() {
  const trip=journeyCurrent();
  if(!trip)return;
  const context='pin'+trip.origin;
  if(dispatchTurns.at(-1)?.result?.vision===trip)return;
  dispatchTurns.push({question:'My journey',ids:['vi'],scope:'GTA VI',context,label:'Saved on this device',notes:[],
    answer:'From '+discoveryName(visionById(trip.origin)),result:{intent:'vision',engine:'intel',known:true,
      headline:'From '+discoveryName(visionById(trip.origin)),vision:trip,links:[],items:[],notes:[],chips:[]}});
  dispatchTurns=dispatchTurns.slice(-10);
}
function journeyShortcut() {
  const trip=journeyCurrent();
  if(!trip || dispatchTurns.at(-1)?.result?.vision===trip)return '';
  return '<a class="journey-back" href="#assistant/journey">'+phoneGlyph('routes')+'Open journey · '+esc(discoveryName(visionById(trip.origin)))+'</a>';
}
// Penalise repeating the same activity and site. Do not extrapolate road access from map points.
function journeyPool(origin,goal,skip,district='') {
  return visionRank(origin,skip,district).filter(row=>goal==='variety' ||
    (goal==='photos'?discoveryThumbOk(row.pin):row.topic===goal));
}
function journeyPick(pool,chosen) {
  let best=Infinity,index=-1;
  pool.forEach(({pin,score},i)=>{
    let cost=score;
    for(const other of chosen) {
      if(other.kind===pin.kind)cost+=1.75;
      if(visionDistance(other,pin)<1.25)cost+=1.2;
    }
    if(cost<best){best=cost;index=i;}
  });
  return index<0?null:pool.splice(index,1)[0];
}
function visionPlan(origin,minutes,skip=[],goal='variety',finish='',district='') {
  if(finish===true)finish='garage';
  const count=Math.max(1,Math.min(6,Math.floor(minutes/5))), selected=[];
  const end=finish?visionRank(origin,skip,district).find(r=>discoveryType(r.pin)===journeyEnds[finish]):null;
  const pool=finish && !end?[]:journeyPool(origin,goal,end?[...skip,end.pin.id]:skip,district);
  while(pool.length && selected.length<count-Number(!!finish))selected.push(journeyPick(pool,selected.map(row=>row.pin)));
  const {rows,length}=visionOrder(origin,selected,selected.length || goal==='variety' || goal==='cars' && end?.topic==='cars'?end:null);
  return {created:Date.now(),token:++visionSequence,key:visionKey(),origin:origin.id,minutes,skip,ids:rows.map(r=>r.pin.id),length,
    liked:[],locked:end && rows.length?[end.pin.id]:[],goal,finish,district,position:1,started:false};
}
function journeyEdit(trip,action,id) {
  if(!visionTrail(trip))return;
  const old=trip.ids.slice(), active=old[trip.position-1], i=old.indexOf(id), locked=trip.locked;
  if(action==='undo' && journeyUndo?.token===trip.token) {
    Object.assign(trip,journeyUndo); journeyUndo=null;
    trip.liked=trip.liked.filter(id=>trip.ids.includes(id));
  } else {
    const snapshot={token:trip.token,ids:old,skip:trip.skip.slice(),position:trip.position,finish:trip.finish,locked:locked.slice()};
    if(i<0)return;
    if(action==='lock'){
      if(id===old.at(-1) && locked.includes(id))trip.finish='';
      trip.locked=locked.includes(id)?locked.filter(k=>k!==id):[...locked,id];
    }
    else if(locked.includes(id))return;
    else if(action==='up'||action==='down') {
      const j=i+(action==='up'?-1:1);
      if(!old[j]||locked.includes(old[j]))return;
      [trip.ids[i],trip.ids[j]]=[old[j],old[i]];
    } else if(action==='replace'||action==='remove') {
      if(discoveryFinds().has(id))return 'Undo the find before editing a completed stop.';
      if(action==='replace') {
        const pool=journeyPool(visionById(trip.origin),trip.goal,[...trip.skip,...old],trip.district);
        const replacement=journeyPick(pool,old.filter(k=>k!==id).map(visionById));
        if(!replacement)return 'No other matching stops nearby. Your journey is unchanged.';
        trip.ids[i]=replacement.pin.id;
      } else {
        if(old.length===1)return 'Use End journey to remove the final stop.';
        if(locked.some(k=>old.indexOf(k)>i))return 'Unlock the later stops before removing this one.';
        trip.ids.splice(i,1);
      }
      trip.skip=[...trip.skip,id].slice(-60);
    } else return;
    trip.position=trip.ids.includes(active)?trip.ids.indexOf(active)+1:Math.min(trip.position,trip.ids.length);
    journeyUndo=snapshot;
  }
  trip.length=journeyDistance(trip);
  if(!journeyCurrent()?.started || visionTrip===trip)journeyKeep(trip);
  return '';
}

// Optimise each gap between completed stops. The original stays available for old links and readers.
function journeyShorten(trail) {
  const ids=discoveryStopIds(trail.stops);
  if(ids.length<4 || ids.length>discoveryTrailLimit)return null;
  const pins=ids.map(visionById);
  if(pins.some(p=>!p))return null;
  const found=discoveryFinds(), dist=visionDistance;
  const length=rows=>rows.slice(1).reduce((sum,p,i)=>sum+dist(rows[i],p),0);
  const out=pins.slice();
  let start=0;
  for(let i=1;i<pins.length;i++){
    if(i<pins.length-1 && !found.has(pins[i].id) && !found.has(discoveryPlaceKey(pins[i].id)))continue;
    const original=pins.slice(start,i+1), pool=original.slice(1,-1);
    const rows=[pins[start]];
    while(pool.length){
      const last=rows.at(-1);
      let best=0;
      for(let j=1;j<pool.length;j++)if(dist(last,pool[j])<dist(last,pool[best]))best=j;
      rows.push(pool.splice(best,1)[0]);
    }
    rows.push(pins[i]);
    // 2-opt is bounded even for the longest allowed itinerary.
    for(let pass=0;pass<8;pass++){
      let changed=false;
      for(let a=1;a<rows.length-2;a++)for(let b=a+1;b<rows.length-1;b++){
        if(dist(rows[a-1],rows[b])+dist(rows[a],rows[b+1])+1e-7 <
           dist(rows[a-1],rows[a])+dist(rows[b],rows[b+1])){
          rows.splice(a,b-a+1,...rows.slice(a,b+1).reverse());changed=true;
        }
      }
      if(!changed)break;
    }
    if(length(rows)<length(original))out.splice(start,rows.length,...rows);
    start=i;
  }
  const before=length(pins),after=length(out);
  if(before-after<.01)return null;
  const stops=out.flatMap(p=>trail.stops.filter(raw=>discoveryPlaceKey(raw)===discoveryPlaceKey(p.id)));
  return {stops,before,after};
}
function journeyShortenButton(trail){
  const order=journeyShorten(trail);
  if(!order)return '';
  return '<div class="shorter-trip"><strong>Shorter itinerary</strong><span>'+esc(discoveryLength(order.before))+
    ' → '+esc(discoveryLength(order.after))+' straight line</span><small>Keeps the first, last and completed stops in position. Your original stays saved.</small>'+
    '<button type="button" data-discovery="trail-shorten">Save shorter copy</button></div>';
}
