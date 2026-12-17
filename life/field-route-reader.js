function fieldRoutePath(trail,pin){
  return '#routes/field/'+encodeURIComponent(trail.id)+(pin?'/'+encodeURIComponent(pin.id):'');
}
function fieldVisibleStops(trail){
  return trail.stops.map(id=>discoveryRecords().byId.get(id)).filter(pin=>pin && (!state.spoilers || storyPinShown(pin)));
}
function readableStops(trail, visible = fieldVisibleStops(trail)){
  return discoveryStopIds(visible.map(pin=>pin.id)).map(id=>discoveryRecords().byId.get(id));
}
function fieldRouteBook(){
  if(!validDiscoveryTrailBook(state.discoveryTrails))return '';
  const routes=state.discoveryTrails.routes.filter(trail=>trail.stops.length);
  if(!routes.length)return '';
  const found=discoveryFinds();
  return '<section class="field-saved"><h2>Field Atlas itineraries</h2><ul>'+routes.map(trail=>{
    const pins=readableStops(trail),done=pins.filter(p=>found.has(p.id)).length;
    if(!pins.length)return '<li><strong>'+esc(trail.name)+'</strong><small>Stops hidden by your spoiler settings</small></li>';
    return '<li><a href="'+fieldRoutePath(trail)+'"><strong>'+esc(trail.name)+'</strong><small>'+(done===pins.length?'Complete · ':'')+done+' / '+pins.length+' found</small></a></li>';
  }).join('')+'</ul></section>';
}
function currentFieldStop(){
  const [top,kind,key,stop,extra]=location.hash.slice(1).split('/');
  if(top!=='routes' || kind!=='field' || extra!==undefined || !validDiscoveryTrailBook(state.discoveryTrails))return null;
  const trail=state.discoveryTrails.routes.find(t=>t.id===key);
  if(!trail)return null;
  const pins=readableStops(trail),found=discoveryFinds();
  const pin=stop ? trail.stops.includes(stop) && pins.find(p=>discoveryPlaceKey(p.id)===discoveryPlaceKey(stop))
    : pins.find(p=>!found.has(p.id)) || pins[0];
  return {trail,pins,pin,found,noteId:stop || pin?.id};
}
function fieldStopScript(stop){
  const {pins,trail}=stop,pin=discoveryShown(stop.pin);
  return [trail.name,'Stop '+(pins.indexOf(stop.pin)+1)+' of '+pins.length,pin.name,discoveryArea(pin),pin.description].filter(Boolean).join('. ').slice(0,1800);
}
function renderFieldRoute(){
  const stop=currentFieldStop();
  const back='<a class="button quiet" href="#routes">Route book</a>';
  if(!stop?.pin){
    main.innerHTML='<section class="page-shell"><h1>Itinerary unavailable</h1><p>Choose a saved route with stops visible in this playthrough.</p>'+back+'</section>';
    return;
  }
  const {trail,pins,found}=stop,pin=discoveryShown(stop.pin);
  if(location.hash===fieldRoutePath(trail))history.replaceState(history.state,'',fieldRoutePath(trail,pin));
  const index=pins.indexOf(stop.pin),visited=found.has(pin.id),complete=pins.filter(p=>found.has(p.id)).length;
  const adjacent=(p,label)=>p?'<a class="button quiet" href="'+fieldRoutePath(trail,p)+'">'+label+'</a>':'';
  main.innerHTML='<section class="field-stop-page"><nav aria-label="Itinerary">'+back+'</nav><header>'+
    '<p>'+esc(trail.name)+'</p><h1>'+esc(pin.name)+'</h1><span>Stop '+(index+1)+' of '+pins.length+' · '+esc(discoveryArea(pin) || pin.category)+'</span></header>'+
    '<div class="field-stop-body">'+(pin.shot?'<figure><img src="'+esc(discoveryCaptureBase+encodeURIComponent(pin.shot))+'" alt="'+esc(pin.name)+'"><figcaption>Location photograph · Field Atlas</figcaption></figure>':'')+
    '<div><p>'+esc(pin.description || pin.type)+'</p><p class="fine">'+esc(dispatchPinText(pin))+'</p>'+
    privatePinNoteEvidence(stop.noteId)+'<div class="field-stop-actions">'+pinPreviewButton(discoveryPinHref(pin.id),pin.name)+
    '<a class="button" href="'+discoveryPinHref(pin.id)+'">Open full map</a><button class="button quiet" type="button" data-preferences="narration">Read this stop</button></div>'+
    '<div class="field-stop-progress"><label for="field-visited">Itinerary progress · '+complete+' / '+pins.length+' found</label>'+
    '<progress id="field-visited" max="'+pins.length+'" value="'+complete+'"></progress>'+
    '<button type="button" id="field-mark" class="button '+(visited?'quiet':'primary')+'">'+(visited?'Mark as unvisited':'Mark as found')+'</button></div>'+
    '<nav class="field-stop-actions" aria-label="Itinerary stops">'+adjacent(pins[index-1],'Previous stop')+adjacent(pins[index+1],'Next stop')+'</nav></div></div></section>';
  const checkbox=main.querySelector('#field-mark');
  const photo=main.querySelector('figure img');
  if(photo)photo.onerror=()=>{
    photo.hidden=true;photo.nextElementSibling.textContent='Location photograph unavailable on this device.';
  };
  checkbox.onclick=()=>{
    if(!discoverySetFound(pin.id,!discoveryFinds().has(pin.id)))return;
    // Keep the current evidence on screen until the player explicitly chooses the next stop.
    history.replaceState(history.state,'',fieldRoutePath(trail,{id:stop.noteId}));
    renderFieldRoute();
    main.querySelector('#field-mark').focus({preventScroll:true});
  };
}

const dispatchPinCredit=pin=>pin.confidence==='unverified'?'Unverified community report':pin.confidence==='press'?'Press reference on the community map':'Community-reported map position';
// The printed route has no map to open, so it keeps the position in figures. An answer links to the pin instead.
function dispatchPinText(pin){
  return [discoveryName(pin),discoveryArea(pin),dispatchPinCredit(pin)+' ('+pin.x+', '+pin.y+')'].filter(Boolean).join(' · ')+'.';
}
