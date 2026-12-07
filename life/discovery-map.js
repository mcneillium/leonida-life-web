// In this view, one map unit is 32 game units. Source Y increases southward.
const discoverySource = 'https://github.com/fbritoferreira/gta6/tree/' + discoveryData.rev;
const discoveryCaptureBase = ASSETS + 'discovery/captures/';
// A pin's capture is shown wherever the pin is listed. Two layers are the exception while spoilers are hidden: a picture
// of a random event or a gang operation gives more away than its name, so those stay behind a tap.
const discoverySpoilerLayers = new Set(['Random events','Gang operations']);
const discoveryThumbOk = row => !!row?.shot && !(state.spoilers && discoverySpoilerLayers.has(discoveryLayer(row)));
const discoveryThumb = (row, cls) => discoveryThumbOk(row)
  ? '<img class="'+cls+'" data-thumb src="'+esc(discoveryCaptureBase+encodeURIComponent(row.shot))+'" alt="" loading="lazy" decoding="async">' : '';
// A thumbnail that cannot load (offline, or not yet cached by the Android app) leaves no broken frame behind.
document.addEventListener('error', event => { if (event.target instanceof HTMLImageElement && event.target.hasAttribute('data-thumb')) event.target.remove(); }, true);
const discoveryThemes = ['day','night','field','street','gtadb-day'];
const discoveryIconNames = new Set(openMapData.icons);
let discoveryIndex;
let discoveryView = null;

function discoveryRecords() {
  if (discoveryIndex) return discoveryIndex;
  const hiddenShots = new Set(pictureAudit.hiddenPinShots);
  const rows = discoveryData.rows.map(([id,name,type,kind,x,y,area,district,description,shot,confidence,sources]) => {
    if (hiddenShots.has(id)) shot = '';
    const category = discoveryData.kinds[kind]?.[0] || kind;
    const [counterpart,service,latitude,longitude] = openMapData.notes[id] || [];
    const query = normalise([name,type,category,area,district,description,counterpart,service].join(' '));
    return {id,name,type,kind,x,y,area,district,description,shot,confidence,sources,category,counterpart,service,latitude,longitude,query};
  });
  const landmarks=rows.filter(row=>row.type==='Named place' && row.confidence!=='unverified');
  const landmarkCells=new Map();
  for(const place of landmarks){
    const key=Math.floor(place.x/32)+','+Math.floor(place.y/32);
    if(!landmarkCells.has(key))landmarkCells.set(key,[]);
    landmarkCells.get(key).push(place);
  }
  discoveryIndex = {rows, byId:new Map(rows.map(row => [row.id,row])),
    searchIndex:rows.map(it=>({it,name:normalise(it.name),text:it.query})),
    types:new Map(rows.map(row=>[normalise(row.type),row.type])),
    landmarks,landmarkCells};
  return discoveryIndex;
}

function validDiscoveryFound(ids) {
  if (!Array.isArray(ids) || ids.length > discoveryData.rows.length || new Set(ids).size !== ids.length) return false;
  return !ids.length || ids.every(id => discoveryRecords().byId.has(id));
}

const discoveryTrailLimit=40;
function validDiscoveryTrail(trail) {
  return plain(trail) && typeof trail.name==='string' && trail.name.length>0 && trail.name.length<=64 &&
    trail.name.trim()===trail.name && !/[\u0000-\u001f\u007f\ud800-\udfff]/u.test(trail.name) &&
    Array.isArray(trail.stops) && trail.stops.length<=discoveryTrailLimit && validDiscoveryFound(trail.stops);
}
function validDiscoveryTrailBook(book) {
  return plain(book) && Array.isArray(book.routes) && book.routes.length<=200 &&
    book.routes.every(trail=> validDiscoveryTrail(trail) && typeof trail.id==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(trail.id)) &&
    new Set(book.routes.map(trail=>trail.id)).size===book.routes.length &&
    (book.active==='' || book.routes.some(trail=>trail.id===book.active));
}
function discoveryShareURL(hash) {
  const hosted=location.protocol==='https:' && location.hostname!=='appassets.androidplatform.net' &&
    !['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const url=new URL(hosted?location.href:'https://paulmartinmcneill.com/projects/leonida-life/play.html');
  url.search='';url.hash=hash;
  return url.href;
}
const discoveryTrailHash=trail=>'#discover/trail/'+encodeURIComponent(trail.name)+'/'+trail.stops.join(',');
// Progress bits follow the ordered pin IDs. Refuse a link if its catalogue changed.
function discoveryChecklistHash(found) {
  const rows=discoveryRecords().rows, bytes=new Uint8Array(Math.ceil(rows.length/8));
  rows.forEach((row,i)=>{if(found.has(row.id)) bytes[i>>3]|=1<<(i%8);});
  const code=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return '#discover/checklist/'+discoveryData.rev+'/'+code;
}
function readDiscoveryChecklist(rev,code) {
  const rows=discoveryRecords().rows;
  if(rev!==discoveryData.rev || typeof code!=='string' || code.length!==Math.ceil(Math.ceil(rows.length/8)*4/3) || !/^[\w-]+$/.test(code)) return null;
  const bits=atob(code.replaceAll('-','+').replaceAll('_','/'));
  return rows.filter((_,i)=>bits.charCodeAt(i>>3)&(1<<(i%8))).map(row=>row.id);
}

function discoveryRoute() {
  if (location.hash.startsWith('#discover/trail/') && location.hash.length>6000) return {invalidTrail:true};
  const [,kind,value,ids,...extra] = location.hash.slice(1).split('/');
  if(kind==='view') {
    const p=new URLSearchParams(value),x=Number(p.get('x')),y=Number(p.get('y')),zoom=Number(p.get('z'));
    if(!value || value.length>1400 || ids || extra.length || !p.has('x') || !p.has('y') ||
        !validDiscoveryPoint(x,y) || zoom<.75 || zoom>192 || !Number.isFinite(zoom)) return {invalidView:true};
    return {camera:{x,y,zoom,theme:p.get('style'),district:p.get('district') || '',layer:p.get('layer') || '',legend:p.get('legend') || '',
      query:p.get('q') || '',photosOnly:p.has('photos'),hide:p.has('hide')},id:p.get('pin') || ''};
  }
  if(kind==='checklist') return {checklist:extra.length?null:readDiscoveryChecklist(value,ids)};
  if(kind==='district') {
    try { return {district:decodeURIComponent(value || '')}; } catch { return {district:''}; }
  }
  if (kind === 'point') {
    const x = Number(value), y = Number(ids);
    return value && ids && !extra.length && validDiscoveryPoint(x,y) ? {point:{x,y}} : {invalidPoint:true};
  }
  if (kind==='trail') {
    if (extra.length || !ids) return {invalidTrail:true};
    try {
      const trail={name:decodeURIComponent(value),stops:ids.split(',')};
      return validDiscoveryTrail(trail) ? {trail} : {invalidTrail:true};
    } catch { return {invalidTrail:true}; }
  }
  if (kind === 'search') {
    try { return {query:decodeURIComponent(value || '').slice(0,120)}; }
    catch { return {query:''}; }
  }
  return {id:kind || '',style:value==='style' && !extra.length ? ids : ''};
}

const discoveryWorld = (() => {
  const [x,y,w,h] = discoveryData.extent;
  return {x,y,w,h};
})();
const discoveryTileSet = new Set(discoveryData.tiles);
function validDiscoveryPoint(x,y) {
  const world=discoveryWorld;
  return Number.isFinite(x) && Number.isFinite(y) && x>=world.x && x<=world.x+world.w && y>=world.y && y<=world.y+world.h;
}
const discoveryLayer = row => row.type === 'Easter Egg' ? 'Easter eggs' : row.category;
const discoveryArea = row => {
  if (!row.district || normalise(row.area).includes(normalise(row.district))) return row.area;
  return [row.district,row.area].filter(Boolean).join(' · ');
};
const discoveryNumber = value => Number(value.toFixed(2)).toString();
const discoveryPinHref = id => '#discover/' + encodeURIComponent(openMapData.aliases[id] || id);

function discoveryDefaults() {
  return {theme:'field',district:'',query:'',layer:'Buildings and landmarks',hide:false,photosOnly:false,limit:28,
    x:discoveryWorld.x + discoveryWorld.w/2, y:discoveryWorld.y + discoveryWorld.h/2, zoom:1};
}

function rememberDiscovery() {
  const view = discoveryView;
  if (!view || !location.hash.startsWith('#discover')) return;
  const {theme,district,query,layer,legend,hide,photosOnly,limit,x,y,zoom} = view;
  history.replaceState({...history.state,discovery:{theme,district,query,layer,legend,hide,photosOnly,limit,x,y,zoom}},'');
  rememberMapMemory();
}

function unmountDiscoveryMap() {
  if (!discoveryView) return;
  discoveryView.closeLegend?.();
  discoveryView.resize.disconnect();
  discoveryView.abort.abort();
  cancelAnimationFrame(discoveryView.frame);
  cancelAnimationFrame(discoveryView.motion);
  clearTimeout(discoveryView.rememberTimer);
  clearTimeout(discoveryView.pressTimer);
  discoveryView = null;
}

function renderDiscoveryMap() {
  unmountDiscoveryMap();
  const source = discoveryRecords();
  const layers = [...new Set(source.rows.map(discoveryLayer))].sort((a,b) => a.localeCompare(b));
  const counts = new Map();
  for (const row of source.rows) counts.set(discoveryLayer(row),(counts.get(discoveryLayer(row)) || 0)+1);
  main.innerHTML = '<section class="discovery-page" data-pane="map" aria-labelledby="discovery-heading">' +
    '<header class="discovery-head"><div><p class="discovery-brow">LEONIDA FIELD ATLAS</p><h1 id="discovery-heading">Discovery map</h1></div>' +
    '<a href="#atlas" data-action="nav" data-id="atlas">Regional atlas <span aria-hidden="true">↗</span></a></header>' +
    '<div class="discovery-layout"><aside class="discovery-rail" aria-label="Discovery index">' +
    '<div class="discovery-tools"><label for="discovery-search">Search the map</label><input id="discovery-search" type="search" maxlength="120" placeholder="Place, clue or activity…" autocomplete="off">' +
    '<details class="discovery-extra"><summary>Map filters</summary><div class="discovery-filter"><label for="discovery-layer">Layer</label><select id="discovery-layer"><option value="">All locations</option>' +
    layers.map(layer=>'<option value="'+esc(layer)+'">'+esc(layer)+' ('+counts.get(layer)+')</option>').join('') +
    '</select></div><div class="discovery-filter"><label for="discovery-district">District</label><select id="discovery-district"><option value="">All districts</option>'+
    [...new Set(source.rows.map(row=>row.district).filter(Boolean))].sort().map(d=>'<option>'+esc(d)+'</option>').join('')+
    '</select></div><div class="discovery-switches"><label class="discovery-check"><input type="checkbox" id="discovery-photos"> With photo</label><label class="discovery-check"><input type="checkbox" id="discovery-hide"> Hide found locations</label></div>' +
    '<details class="coordinate-tool"><summary>Go to coordinates</summary><form id="discovery-coordinate-form"><label>Coordinate system<select name="system"><option value="map">Source map X / Y</option><option value="game">Game X / Y</option></select></label><div><label>X<input required type="number" step="any" name="x"></label><label>Y<input required type="number" step="any" name="y"></label></div><button type="submit">Show on map</button><small role="status"></small></form></details></details><div class="map-pane-switch" aria-label="Location display"><button type="button" data-pane-choice="map" aria-pressed="true">Map</button><button type="button" data-pane-choice="list" aria-pressed="false">Results</button></div></div>' +
    '<button class="legend-clear" type="button" hidden></button><details class="map-in-view"><summary>In view</summary><ol></ol></details><div id="discovery-results"></div></aside><div class="discovery-map-column">' +
    '<div id="shop-map-context"></div><div class="discovery-stage"><canvas id="discovery-canvas" tabindex="0" role="region" aria-label="Discovery map. Drag to pan, pinch to zoom or use the arrow and plus or minus keys. Press Enter to inspect the centre. Every pin is also in the location index."></canvas>' +
    '<div class="discovery-map-buttons" aria-label="Map controls"><button type="button" data-discovery="in" aria-label="Zoom in">+</button><button type="button" data-discovery="out" aria-label="Zoom out">−</button><button type="button" data-discovery="fit" aria-label="Fit all matching locations">⛶</button></div>' +
    '<label class="map-style"><span id="map-style-label">Map style</span><select id="discovery-theme" aria-labelledby="map-style-label"><option value="field">Field atlas</option><option value="day">Daylight</option><option value="night">After dark</option><option value="street">Street and rail detail</option><option value="gtadb-day">GTADB road map</option></select></label><span class="discovery-north" aria-hidden="true">↑ N</span><span class="discovery-scale" aria-hidden="true"></span></div>' +
    '<p id="street-legend" hidden>Gold · highways &nbsp; Teal · main roads &nbsp; Ivory · streets &nbsp; Dashed pink · rail</p><div class="discovery-credit"><p class="discovery-unofficial">Leonida Life is an unofficial fan-made companion. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive. Pin positions are community reports.</p><span id="gtadb-map-credit" hidden>GTA VI Map Tiles · GTADB.ORG and contributors · CC BY 4.0</span><button type="button" class="discovery-link" data-discovery="copy-view">Copy this map view</button> <a class="discovery-link" href="#hd/maps">Explore full-resolution maps</a></div>' +
    '<section id="discovery-trails" aria-label="Discovery itineraries"></section><details class="map-checklist"><summary>Share found checklist</summary><div></div></details><div id="discovery-detail"></div></div></div></section>';
  const page=main.querySelector('.discovery-page'), canvas=page.querySelector('canvas');
  const view = discoveryView = {...discoveryDefaults(),source,layers,page,canvas,ctx:canvas.getContext('2d'),active:null,
    matches:[],hits:[],images:new Map(),rasters:new Map(),pointers:new Map(),frame:0,rememberTimer:0,abort:new AbortController()};
  const on=(node,type,fn,options={})=>node.addEventListener(type,fn,{signal:view.abort.signal,...options});
  mountAtlasLegend(view);
  on(page.querySelector('.legend-clear'),'click',()=>{view.legend='';discoveryFilterChanged();page.querySelector('#discovery-search').focus();});
  on(page,'click',discoveryClick);
  on(page,'click',event=>{
    const choice=event.target.closest('[data-pane-choice]');
    if(choice) discoveryPane(choice.dataset.paneChoice);
  });
  on(page,'submit',discoveryTrailSubmit);
  on(page.querySelector('.map-in-view'),'toggle',discoveryPaintSoon);
  on(document,'keydown',event=>{
    if(document.querySelector('dialog[open]') || event.altKey || event.metaKey || event.ctrlKey) return;
    const search=page.querySelector('#discovery-search');
    if(event.key==='/' && !event.target.matches('input,select,textarea,[contenteditable=true]')) {
      event.preventDefault();search.focus();return;
    }
    const results=[...page.querySelectorAll('#discovery-results .discovery-result')];
    const index=results.indexOf(event.target);
    if(event.target!==search && index<0) return;
    if(event.key==='Escape'){search.value='';view.query='';discoveryFilterChanged();search.focus();}
    else if(event.key==='Enter' && event.target===search && results[0]) results[0].click();
    else if(event.key==='ArrowDown') results[Math.min(index+1,results.length-1)]?.focus();
    else if(event.key==='ArrowUp' && index>=0) (results[index-1] || search).focus();
    else return;
    event.preventDefault();
  });
  on(page.querySelector('#discovery-coordinate-form'),'submit',event=>{
    event.preventDefault();
    const form=event.currentTarget, fields=form.elements;
    let x=fields.x.valueAsNumber, y=fields.y.valueAsNumber;
    if (fields.system.value==='game') { x=(x+16384)/32; y=(16384-y)/32; }
    const hint=form.querySelector('[role=status]');
    if (!validDiscoveryPoint(x,y)) { hint.textContent='Outside the discovery map. Check the coordinate system and both numbers.'; return; }
    hint.textContent='';
    rememberDiscovery();
    navigate('#discover/point/'+x+'/'+y);
    page.querySelector('#discovery-coordinate-heading')?.focus({preventScroll:true});
  });
  on(page,'change',event=>{
    if (event.target.id==='discovery-trail-select') discoverySetActiveTrail(event.target.value);
  });
  on(page.querySelector('#discovery-search'),'input',e=>{
    discoveryPane(e.target.value?'list':'map');
    view.query=e.target.value; view.layer=''; view.legend=''; discoveryFilterChanged();
  });
  on(page.querySelector('#discovery-layer'),'change',e=>{
    view.layer=e.target.value; view.legend=''; discoveryFilterChanged();
  });
  on(page.querySelector('#discovery-theme'),'change',event=>{
    view.theme=event.target.value;
    page.querySelector('#street-legend').hidden=view.theme!=='street';
    page.querySelector('#gtadb-map-credit').hidden=view.theme!=='gtadb-day';
    rememberDiscovery();
    discoveryPaintSoon();
    mapWorkspaceSync();
  });
  on(page.querySelector('#discovery-district'),'change',event=>{
    view.district=event.target.value;
    view.layer='';
    discoveryFilterChanged();
    if(view.matches.length) discoveryFit(view.matches);
  });
  on(page.querySelector('#discovery-hide'),'change',e=>{
    view.hide=e.target.checked; discoveryFilterChanged();
  });
  on(page.querySelector('#discovery-photos'),'change',e=>{
    view.photosOnly=e.target.checked; discoveryFilterChanged();
  });
  on(canvas,'pointerdown',discoveryDown); on(canvas,'pointermove',discoveryMove);
  on(canvas,'pointerup',discoveryUp);
  // Pointer handlers select the marker. A second, synthetic tap can land on a newly opened result.
  on(canvas,'touchend',event=>{if(event.cancelable)event.preventDefault();},{passive:false});
  for(const event of ['pointercancel','lostpointercapture']) on(canvas,event,e=>{clearTimeout(view.pressTimer);view.pointers.delete(e.pointerId);});
  on(canvas,'contextmenu',e=>{e.preventDefault();clearTimeout(view.pressTimer);discoveryInspect(discoveryPixel(e));});
  // Wheel notches, trackpad scrolls and trackpad pinches (reported with ctrlKey) all zoom in proportion.
  on(canvas,'wheel',e=>{
    e.preventDefault();discoveryStopMotion();
    const delta=clamp(e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?320:1),-360,360);
    discoveryZoom(Math.exp(-delta*(e.ctrlKey?.0105:.0021)),discoveryPixel(e));
  },{passive:false});
  on(canvas,'dblclick',e=>{e.preventDefault();discoveryZoomTo(e.shiftKey?.5:2,discoveryPixel(e));});
  on(canvas,'keydown',discoveryKey);
  on(window,'online',()=>{
    for (const [key,img] of view.rasters) if(img.complete && !img.naturalWidth) view.rasters.delete(key);
    for (const [name,image] of view.images) if (image.complete && !image.naturalWidth) view.images.delete(name);
    discoveryPaintSoon();
  });
  view.resize = new ResizeObserver(discoveryPaintSoon);
  view.resize.observe(canvas);
  mountMapWorkspace(view);
  syncDiscoveryRoute();
}

function syncDiscoveryRoute() {
  const view = discoveryView;
  if (!view) return;
  view.pendingFit=null;
  const route = discoveryRoute();
  const stored = history.state?.discovery;
  const baseline = discoveryDefaults();
  // Returning to the plain map restores the last camera and filters; a deep link keeps only the map style.
  const memory = mapMemory()?.view, plain = !location.hash.slice(1).split('/')[1];
  const previous = stored || route.camera || (memory ? plain ? {...baseline,...memory} : {...baseline,theme:memory.theme} : baseline);
  view.query = typeof previous.query === 'string' ? previous.query.slice(0,120) : '';
  view.layer = previous.layer === '' || view.layers.includes(previous.layer) ? previous.layer : baseline.layer;
  view.legend=typeof legendRows.get(previous.legend)?.[2]==='function'?previous.legend:'';
  view.limit = Number.isInteger(previous.limit) ? clamp(previous.limit,28,view.source.rows.length) : 28;
  view.theme=discoveryThemes.includes(previous.theme)?previous.theme:baseline.theme;
  view.district=previous.district && view.source.rows.some(row=>row.district===previous.district)?previous.district:'';
  view.hide = previous.hide === true;
  view.photosOnly = previous.photosOnly === true;
  for (const key of ['x','y','zoom']) view[key]=Number.isFinite(previous[key]) ? previous[key] : baseline[key];
  discoveryClamp();
  view.active=view.source.byId.get(openMapData.aliases[route.id] || route.id) || null;
  view.sharedChecklist=route.checklist;
  view.previewTrail=route.trail || null;
  view.point=route.point || null;
  view.invalidTrail=Boolean(route.invalidTrail);
  if (!stored && 'query' in route) { view.query=route.query; view.layer=''; }
  if(!stored && route.district) {view.district=route.district;view.layer='';}
  if (view.point && !stored) {
    view.layer=''; view.query=''; view.hide=false; view.photosOnly=false;
    view.x=view.point.x; view.y=view.point.y; view.zoom=18;
  }
  if (view.active && !stored && !route.camera) {
    view.query=''; view.layer=discoveryLayer(view.active); view.hide=false;
    view.x=view.active.x; view.y=view.active.y; view.zoom=13;
  }
  discoveryPane(route.camera || view.active || view.point || !view.query?'map':'list');
  view.stack=null;
  if (view.previewTrail) { view.layer='';view.query='';view.hide=false;view.photosOnly=false; }
  discoveryRefresh();
  if(!stored && route.district && view.matches.length) discoveryFit(view.matches);
  if (view.previewTrail && !stored) discoveryFit(view.previewTrail.stops.map(id=>view.source.byId.get(id)));
  if (route.id && !view.active) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">This pin is missing from the current edition.</p>');
  if (route.invalidPoint) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">The linked coordinates are outside this atlas.</p>');
  if (route.invalidView) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">This shared view contains invalid map coordinates.</p>');
}

function discoveryFilterChanged() {
  const view=discoveryView;
  view.limit=28; view.stack=null; view.active=null;view.pendingFit=null;
  view.previewTrail=null;view.invalidTrail=false;view.point=null;
  view.sharedChecklist=undefined;
  history.replaceState({...history.state},'',view.query ? '#discover/search/'+encodeURIComponent(view.query) : view.district?'#discover/district/'+encodeURIComponent(view.district):'#discover');
  rememberDiscovery();
  discoveryRefresh();
}

function discoveryRefresh() {
  const view=discoveryView;
  view.found=new Set(Array.isArray(state.discoveryFound) ? state.discoveryFound : []);
  view.page.querySelector('#discovery-search').value=view.query;
  view.page.querySelector('#discovery-layer').value=view.layer;
  view.page.querySelector('#discovery-theme').value=view.theme;
  view.page.querySelector('#street-legend').hidden=view.theme!=='street';
  view.page.querySelector('#gtadb-map-credit').hidden=view.theme!=='gtadb-day';
  view.page.querySelector('#discovery-district').value=view.district;
  view.page.querySelector('#discovery-hide').checked=view.hide;
  view.page.querySelector('#discovery-photos').checked=view.photosOnly;
  const query=normalise(view.query),exactType=view.source.types.get(query);
  let candidates=view.source.rows;
  view.fuzzy=false;
  if(query && !exactType) {
    if(view.lastSearch?.query!==query) {
      const result=query.length<2?{items:candidates.filter(row=>row.query.includes(query)),fuzzy:false}:
        searchOpenMap(view.source.searchIndex,query,[],[],candidates.length);
      view.lastSearch={query,result};
    }
    candidates=view.lastSearch.result.items;
    view.fuzzy=view.lastSearch.result.fuzzy && candidates.length>0;
  }
  view.matches=view.previewTrail ? view.previewTrail.stops.map(id=>view.source.byId.get(id)) : candidates.filter(row=>
    (!view.legend || legendMatch(view.legend,row)) && (!view.district || row.district===view.district) && (!view.layer || discoveryLayer(row)===view.layer) &&
    (!view.photosOnly || row.shot) && (!view.hide || !view.found.has(row.id)) && (!exactType || row.type===exactType));
  const clear=view.page.querySelector('.legend-clear');
  clear.hidden=!view.legend;clear.textContent=view.legend?'Clear filter · '+legendRows.get(view.legend)[0]:'';
  discoveryResults();
  const checklist=view.page.querySelector('.map-checklist');
  if(view.sharedChecklist!==undefined) checklist.open=true;
  checklist.querySelector('div').innerHTML=view.sharedChecklist===null?'<p>This checklist link is invalid or belongs to a different map edition.</p>':
    Array.isArray(view.sharedChecklist)?'<p>Shared checklist · '+view.sharedChecklist.length+' found locations. Add these to the current playthrough?</p><button type="button" class="button" data-discovery="merge-found">Add finds to my checklist</button>':
    '<p>'+view.found.size+' found in this playthrough. The link includes only the marked map pins.</p><a data-discovery="copy" href="'+discoveryChecklistHash(view.found)+'">Copy checklist link</a>';
  discoveryDetails();
  discoveryTrailPanel();
  discoveryPaintSoon();
  mapWorkspaceSync();
}

function discoveryPane(pane) {
  const page=discoveryView.page;
  // The workspace shows the map and its sheet together, so the old one-pane-at-a-time switch only labels the state there.
  page.dataset.pane=page.classList.contains('map-immersive')?'both':pane;
  for(const button of page.querySelectorAll('[data-pane-choice]'))
    button.setAttribute('aria-pressed',String(button.dataset.paneChoice===pane));
  if(pane==='map') {
    if(discoveryView.pendingFit) discoveryFit(discoveryView.pendingFit);
    discoveryPaintSoon();
  }
  mapWorkspaceSync(pane);
}
function discoveryResults() {
  const view=discoveryView, rows=view.stack || view.matches;
  const displayed=rows.slice(0,view.limit);
  if (view.active && !view.stack && rows.includes(view.active) && !displayed.includes(view.active)) displayed.unshift(view.active);
  const list=view.page.querySelector('#discovery-results');
  const count=rows.length.toLocaleString('en-GB');
  view.page.querySelector('[data-pane-choice=list]').textContent='Results ('+count+')';
  const heading=view.stack ? 'Pins at this point' : view.fuzzy?'Closest spelling matches':'Location index';
  list.innerHTML='<div class="discovery-list-title"><h2>'+heading+'</h2><span role="status">'+count+' '+(rows.length===1?'result':'results')+'</span></div>'+
    (view.stack?'<button class="discovery-link" data-discovery="all">Back to results</button>':'')+
    (rows.length?'<ol>'+displayed.map(row=>{
      const active=row.id===view.active?.id;
      return '<li><a class="discovery-result" href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'"'+(active?' aria-current="location"':'')+'>'+
        '<span class="discovery-result-mark" aria-hidden="true">'+(view.found.has(row.id)?'✓':'◆')+'</span><span><strong>'+esc(row.name)+'</strong><small>'+
        esc([row.type,discoveryArea(row)].filter(Boolean).join(' · '))+'</small></span>'+discoveryThumb(row,'discovery-result-thumb')+'</a></li>';
    }).join('')+'</ol>':'<p class="discovery-empty">No matches. Try a shorter search or another layer.</p>')+
    (rows.length>view.limit?'<button type="button" class="discovery-more" data-discovery="more">Show more locations</button>':'');
  mapWorkspaceSync();
}

function discoverySelect(row) {
  const view=discoveryView;
  if (!row) return;
  view.closeLegend?.();
  rememberDiscovery();
  const foundHidden=view.hide && view.found.has(row.id);
  const next={...history.state?.discovery,x:row.x,y:row.y,zoom:Math.max(view.zoom,13),
    hide:foundHidden?false:view.hide};
  if (!view.matches.includes(row)) { next.legend=''; next.query=''; if(row.district!==next.district) next.district=''; next.layer=discoveryLayer(row); if (!row.shot) next.photosOnly=false; }
  if (location.hash===discoveryPinHref(row.id)) {
    history.replaceState({...history.state,discovery:next},'');
    syncDiscoveryRoute();
  } else navigate(discoveryPinHref(row.id),false,{discovery:next});
  discoveryPane('map');
  const title=view.page.querySelector('#discovery-record-heading');
  title?.focus({preventScroll:true});
}

function discoveryDirections(row,other) {
  const dx=other.x-row.x, dy=other.y-row.y;
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  const bearing=(Math.atan2(dx,-dy)*180/Math.PI+360)%360;
  const distance=Math.hypot(dx,dy);
  return distance<.02?'Same map point':directions[Math.round(bearing/45)%8]+' · '+discoveryNumber(distance)+' map units';
}

function discoveryReference(row) {
  let nearest=null, best=Infinity;
  for (const candidate of discoveryRecords().landmarks) {
    if (candidate.id===row.id || candidate.name===row.name) continue;
    const distance=(row.x-candidate.x)**2+(row.y-candidate.y)**2;
    if (distance<best) { nearest=candidate; best=distance; }
  }
  if (!nearest) return '';
  const link='<a href="'+discoveryPinHref(nearest.id)+'" data-discovery="pin" data-pin="'+esc(nearest.id)+'">'+esc(nearest.name)+'</a>';
  return '<p class="discovery-reference"><strong>Nearest named reference</strong> '+link+
    ' · '+discoveryDirections(nearest,row)+' to this pin, measured straight across the map.</p>';
}

function discoveryInspect([px,py]) {
  const g=discoveryGeometry();
  const x=Number(((px-g.left)/g.scale).toFixed(4)),y=Number(((py-g.top)/g.scale).toFixed(4));
  if(!validDiscoveryPoint(x,y)) {notifyUser('Choose a point inside the Leonida atlas.');return;}
  discoveryView.closeLegend?.();
  rememberDiscovery();
  navigate('#discover/point/'+x+'/'+y,false,{discovery:history.state?.discovery});
  const heading=discoveryView.page.querySelector('#discovery-coordinate-heading');
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:'nearest'});
}

function discoveryReportForm(missing) {
  return '<details class="map-report"><summary>'+ (missing?'Record a missing location':'Record a map correction')+'</summary>'+
    '<form class="map-report-form"><label>Observation<textarea name="note" required maxlength="1600" rows="3" placeholder="What did you find here?"></textarea></label>'+
    '<label>Gameplay photo (optional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    '<p>Download a field report with this position, your note and an optional photo. It stays on your device.</p>'+
    '<button class="button" type="submit">Download field report</button><small role="status"></small></form></details>';
}

function nearbyLandmarkPhoto(point) {
  let nearest = null, distance = 300; // game units, measured directly between the two map positions
  for (const photo of hdPhotos) {
    if (photo.collection !== 'landmarks') continue;
    const [x,y] = hdSurveyPoint(photo);
    const separation = Math.hypot(point.x-x, point.y-y)*32;
    if (separation < distance) { nearest = photo; distance = separation; }
  }
  if (!nearest) return '';
  const label = distance < 1 ? 'At this map point' : Math.round(distance) + ' game units away';
  return '<a class="nearby-landmark-photo" href="' + esc(hdImagePath(nearest)) + '" data-action="drawer-link">' +
    picture(hdFile(nearest,'thumb'), '', '', true) + '<span><small>Nearby 4K landmark photograph</small><strong>' +
    esc(nearest.title) + '</strong><small>' + label + '</small></span></a>';
}
async function exportDiscoveryReport(form) {
  const row=discoveryView.point || discoveryView.active,button=form.querySelector('button'),status=form.querySelector('[role=status]');
  const text=form.elements.note.value.trim();
  if(!row || !text){status.textContent='Describe your observation first.';return;}
  const report={edition:discoveryData.rev,pin:row.id || null,place:row.name || null,
    map:{x:row.x,y:row.y},game:{x:row.x*32-16384,y:16384-row.y*32},note:text};
  const file=form.elements.photo.files[0];
  button.disabled=true;
  try {
    if(file) {
      if(file.size>8*1024*1024 || !['image/png','image/jpeg','image/webp'].includes(file.type)) {
        status.textContent='Choose a JPEG, PNG or WebP up to 8 MB.';return;
      }
      const image=await createImageBitmap(file);
      try {
        const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(image.width,image.height));
        canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        report.photo=canvas.toDataURL('image/jpeg',.84);
      } finally {image.close();}
    }
    await saveDocument(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),'Leonida-field-report-'+(row.id || row.x+'-'+row.y)+'.json');
    status.textContent='Field report ready to save.';
  } catch {status.textContent='Could not prepare the report. Try again or choose a different photo.';}
  finally {button.disabled=false;}
}

function discoveryDetails() {
  const view=discoveryView,row=view.active,panel=view.page.querySelector('#discovery-detail');
  const shopping=view.page.querySelector('#shop-map-context');
  shopping.innerHTML=styleMapCard(view);
  shopping.hidden=!shopping.firstElementChild;
  if (view.point) {
    const point=view.point, distance=row=>(row.x-point.x)**2+(row.y-point.y)**2;
    const nearest=view.source.rows.map(row=>({row,d:distance(row)})).sort((a,b)=>a.d-b.d).slice(0,5);
    panel.innerHTML='<section class="coordinate-result"><h2 id="discovery-coordinate-heading" tabindex="-1">Map point '+esc(point.x)+' / '+esc(point.y)+'</h2>' +
      '<p>Game X / Y · '+discoveryNumber(point.x*32-16384)+' / '+discoveryNumber(16384-point.y*32)+'</p><h3>Closest mapped locations</h3><ol>'+
      nearest.map(({row})=>'<li><a data-discovery="pin" data-pin="'+esc(row.id)+'" href="'+discoveryPinHref(row.id)+'">'+esc(row.name)+'</a> <small>'+discoveryDirections(point,row)+'</small></li>').join('')+'</ol>'+
      '<a data-discovery="copy" href="'+esc(location.hash)+'">Copy coordinates link</a>'+nearbyLandmarkPhoto(point)+discoveryReportForm(true)+'</section>';
    return;
  }
  if (!row) {
    const hold=matchMedia('(pointer:coarse)').matches ? 'Hold' : 'Right-click';
    panel.innerHTML='<p class="discovery-hint">Choose a pin to see its notes, coordinates and source. '+hold+' the map to check any other spot and record a find there.</p>'+mapNearestMarkup();
    return;
  }
  const found=view.found.has(row.id), direct=discoveryPinHref(row.id);
  const nearby=view.source.rows.filter(other=> other.id!==row.id && (!view.district || view.district===other.district) && discoveryLayer(other)===discoveryLayer(row) && !view.found.has(other.id)).
    sort((a,b)=>((a.x-row.x)**2+(a.y-row.y)**2)-((b.x-row.x)**2+(b.y-row.y)**2)).slice(0,3);
  const guideLinks=companionGuides.filter(g=>allowed(g,state) && g.encounter?.discoveryStops?.some(stop=>stop.id===row.id));
  const confidence=row.confidence==='press'?'Press reference':row.confidence==='unverified'?'Unverified report':'Community-reported location';
  panel.innerHTML='<article class="discovery-record"><div class="discovery-record-title"><div><p class="discovery-brow">'+esc(row.type)+'</p>'+
    '<h2 id="discovery-record-heading" tabindex="-1">'+esc(row.name)+'</h2></div><label class="discovery-found"><input type="checkbox" data-discovery="found" '+(found?'checked':'')+'> Found</label></div>'+
    '<p class="discovery-area">'+esc(discoveryArea(row) || 'Leonida')+' · '+confidence+'</p>'+
    (row.counterpart?'<p class="discovery-reference"><strong>Real-world counterpart</strong> '+esc(row.counterpart)+(Number.isFinite(row.latitude)?'<br>'+esc(row.latitude)+'°, '+esc(row.longitude)+'°':'')+'</p>':'')+
    (row.service?'<p><strong>Service</strong> '+esc(row.service)+'</p>':'')+
    (row.description?'<p class="discovery-clue">'+esc(row.description)+'</p>':'<p class="discovery-hint">The contributor supplied a map position without an approach or trigger.</p>')+
    (guideLinks.length?'<div class="discovery-related">'+guideLinks.map(g=>'<a href="#guides/guide/'+esc(g.id)+'">'+esc(g.title)+' ↗</a>').join('')+'</div>':'')+
    (row.shot?'<div class="discovery-media"><button type="button" class="discovery-link" data-discovery="photo">View location capture</button><div class="discovery-photo"></div></div>':'')+
    discoveryReference(row)+nearbyLandmarkPhoto(row)+
    '<div class="discovery-facts"><span><small>Source map X / Y</small>'+row.x+' / '+row.y+'</span>'+
    '<span><small>Game X / Y · converted</small>'+discoveryNumber(row.x*32-16384)+' / '+discoveryNumber(16384-row.y*32)+'</span></div>'+
    '<div class="discovery-sources">'+
    '<a href="'+esc(direct)+'" data-discovery="copy">Copy pin link</a>'+
    (catalogVisible({data:{pin:row}})?'<a href="#assistant/pin/'+esc(encodeURIComponent(row.id))+'">Ask Dispatch</a>':'')+
    discoveryAddButton(row.id)+'</div>'+privatePinEditor(row)+discoveryReportForm(false)+
    (nearby.length?'<details class="discovery-near"><summary>Nearby unfound locations in this layer</summary><ul>'+nearby.map(other=>'<li><a href="'+discoveryPinHref(other.id)+'" data-discovery="pin" data-pin="'+esc(other.id)+'">'+esc(other.name)+'</a><small>'+discoveryDirections(row,other)+'</small></li>').join('')+'</ul></details>':'')+
    '<p class="discovery-attribution">Community-reported position. Check individual reports in game.</p></article>';
  // The pin's own picture opens with the panel; it used to wait behind the button.
  if (discoveryThumbOk(row)) discoveryShowCapture(row, panel.querySelector('[data-discovery=photo]'), true);
}

// Loads a pin's capture into its panel. `quiet` is the automatic load: if the picture cannot be fetched the button
// simply comes back, with no error line under every pin when the device is offline.
function discoveryShowCapture(row, button, quiet) {
  const area=button?.parentElement?.querySelector('.discovery-photo');
  if (!area || !row?.shot) return;
  const wrapper=document.createElement('button');
  wrapper.type='button'; wrapper.disabled=true;
  const img=new Image(); img.alt=row.name+' · contributor capture'; img.decoding='async';
  const caption=document.createElement('small');caption.textContent='Loading location capture…';
  img.onerror=()=>{
    if (quiet) wrapper.remove(); else { wrapper.replaceWith(caption);caption.textContent='This capture could not load.'; }
    button.hidden=false;
  };
  img.onload=()=>{caption.textContent='Enlarge location capture';wrapper.disabled=false;};
  wrapper.onclick=()=>openUtility('capture',img);
  wrapper.append(img,caption); area.replaceChildren(wrapper); button.hidden=true;
  img.src=discoveryCaptureBase+encodeURIComponent(row.shot);
}
function activeDiscoveryTrail() {
  const book=state.discoveryTrails;
  const active=Array.isArray(book?.routes) && book.routes.find(row=>row?.id===book.active);
  return validDiscoveryTrail(active) ? active : undefined;
}
function discoveryAddButton(id) {
  const trail=activeDiscoveryTrail(), index=trail?.stops.indexOf(id) ?? -1;
  return '<button type="button" class="discovery-link" data-discovery="'+(index<0?'trail-add':'trail-open')+'">'+
    (index<0?'Add to itinerary':'Itinerary stop '+(index+1))+'</button>';
}
function persistDiscoveryBook(next) {
  if (!validDiscoveryTrailBook(next)) { notifyUser('Check the itinerary name and stops.');return false; }
  const previous=state.discoveryTrails;
  state.discoveryTrails=next;
  if (!save()) { state.discoveryTrails=previous;notifyUser('Could not save this itinerary on this device.');return false; }
  return true;
}
function discoveryCreateTrail(name,stops=[]) {
  const book=state.discoveryTrails;
  if (book.routes.length>=200) {notifyUser('This playthrough already has 200 itineraries.');return false;}
  const trail={id:uid(),name,stops:[...stops]};
  return persistDiscoveryBook({active:trail.id,routes:[...book.routes,trail]});
}
function discoverySetActiveTrail(id) {
  if (persistDiscoveryBook({...state.discoveryTrails,active:id})) discoveryRefresh();
}
function discoveryEditTrail(changes) {
  const trail=activeDiscoveryTrail();
  if (!trail) return false;
  return persistDiscoveryBook({...state.discoveryTrails,
    routes:state.discoveryTrails.routes.map(item=>item.id===trail.id ? {...item,...changes} : item)});
}
function discoveryTrailList(trail,editable) {
  const {byId}=discoveryRecords();
  const control=(action,label,symbol,id,disabled)=>'<button type="button" data-discovery="trail-'+action+
    '" data-pin="'+esc(id)+'" aria-label="'+esc(label)+'"'+(disabled?' disabled':'')+'>'+symbol+'</button>';
  return '<ol class="discovery-trail-list">'+trail.stops.map((id,i)=>{
    const row=byId.get(id);
    return '<li><span class="discovery-step">'+(i+1)+'</span><a href="'+discoveryPinHref(id)+'" data-discovery="pin" data-pin="'+esc(id)+'">'+esc(row.name)+'</a>'+
      (editable?'<span class="discovery-step-actions">'+
        control('up','Move '+row.name+' earlier','↑',id,i===0)+
        control('down','Move '+row.name+' later','↓',id,i===trail.stops.length-1)+
        control('remove','Remove '+row.name+' from itinerary','×',id,false)+'</span>':'')+'</li>';
  }).join('')+'</ol>';
}
function discoveryTrailPanel() {
  const view=discoveryView,holder=view.page.querySelector('#discovery-trails');
  const issued=view.previewTrail, book=state.discoveryTrails;
  if (!validDiscoveryTrailBook(book)) {
    holder.innerHTML='<p class="discovery-trail-warning">Saved itineraries could not be read. Export your playthrough before editing itineraries.</p>';
    return;
  }
  if (view.invalidTrail) {
    holder.innerHTML='<p class="discovery-trail-warning" role="status">This link contains an invalid or unavailable itinerary. Your saved routes are intact.</p>';
    return;
  }
  if (issued) {
    holder.innerHTML='<div class="discovery-trail-preview"><p class="discovery-brow">Shared itinerary</p><h2>'+esc(issued.name)+'</h2>'+
      '<p class="discovery-trail-note">The line connects stops in visit order.</p>'+discoveryTrailList(issued,false)+'<button type="button" class="button primary" data-discovery="trail-import">Save to this playthrough</button></div>';
    return;
  }
  const wasOpen=holder.querySelector('details')?.open;
  const route=activeDiscoveryTrail(),total=book.routes.length;
  holder.innerHTML='<details class="discovery-trail-book"'+(wasOpen?' open':'')+'><summary>My itineraries <small>'+
    (route?esc(route.name)+' · '+route.stops.length+' stops':total+' saved')+'</small></summary><div class="discovery-trail-inside">'+
    (total?'<label for="discovery-trail-select">Saved itinerary</label><select id="discovery-trail-select">'+book.routes.map(r=>
      '<option value="'+esc(r.id)+'"'+(r.id===book.active?' selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select>':'')+
    (route?'<form data-trail-form="rename"><label>Itinerary name<input required maxlength="64" name="name" value="'+esc(route.name)+'"></label><button type="submit">Rename</button></form>'+
      (route.stops.length?discoveryTrailList(route,true)+'<div class="discovery-trail-actions"><button class="discovery-link" type="button" data-discovery="trail-fit">Fit itinerary on map</button>'+
        '<a class="discovery-link" data-discovery="copy" href="'+esc(discoveryTrailHash(route))+'">Copy itinerary link</a></div>'+
        '<a class="button" href="'+fieldRoutePath(route)+'">Follow itinerary</a>'+routeStreetControls()+'<p class="discovery-trail-note">The line shows stop order. The link shares the name and locations.</p>':'<p class="discovery-trail-note">Choose a map pin and select Add to itinerary.</p>'):'')+
    '<form data-trail-form="new"><label>New itinerary<input required maxlength="64" name="name" placeholder="Itinerary name"></label><button type="submit">Create</button></form></div></details>';
}
function discoveryTrailSubmit(event) {
  if(event.target.matches('form.map-report-form')) {
    event.preventDefault();exportDiscoveryReport(event.target);return;
  }
  const form=event.target.closest('form[data-trail-form]');if (!form) return;
  event.preventDefault();
  const name=form.elements.namedItem('name').value.trim();
  if (!name || !validDiscoveryTrail({name,stops:[]})) {notifyUser('Use an itinerary name of 1–64 characters.');return;}
  const done=form.dataset.trailForm==='new' ? discoveryCreateTrail(name) : discoveryEditTrail({name});
  if (done) {
    discoveryRefresh();notifyUser('Itinerary saved.');
    discoveryView.page.querySelector('#discovery-trail-select')?.focus({preventScroll:true});
  }
}
function discoveryTrailAction(cmd,target) {
  const view=discoveryView,trail=activeDiscoveryTrail(),book=state.discoveryTrails;
  if (!validDiscoveryTrailBook(book)) {notifyUser('Could not read saved itineraries.');return;}
  if (cmd==='trail-open') {
    const summary=view.page.querySelector('.discovery-trail-book');
    if(summary){summary.open=true;mapWorkspaceReveal('more');summary.querySelector('summary').focus();}
    return;
  }
  if (cmd==='trail-import') {
    const shared=view.previewTrail;if (!shared || !validDiscoveryTrail(shared)) return;
    const prior=book.routes.find(r=>r.name===shared.name && r.stops.length===shared.stops.length && r.stops.every((id,i)=>id===shared.stops[i]));
    const done=prior?persistDiscoveryBook({...book,active:prior.id}):discoveryCreateTrail(shared.name,shared.stops);
    if (!done) return;
    view.previewTrail=null;view.invalidTrail=false;
    history.replaceState({...history.state},'','#discover');
    rememberDiscovery();discoveryRefresh();discoveryTrailAction('trail-open',target);
    notifyUser(prior?'This itinerary is already saved.':'Itinerary saved to this playthrough.');
    return;
  }
  if (cmd==='trail-add') {
    const id=view.active?.id;if(!id)return;
    if (trail && trail.stops.length>=discoveryTrailLimit) {notifyUser('This itinerary holds up to '+discoveryTrailLimit+' stops.');return;}
    if (trail?.stops.includes(id)) return;
    const added=trail?discoveryEditTrail({stops:[...trail.stops,id]}):discoveryCreateTrail('Field itinerary',[id]);
    if(added){discoveryRefresh();notifyUser('Stop added to '+activeDiscoveryTrail().name+'.');view.page.querySelector('[data-discovery=trail-open]')?.focus({preventScroll:true});}
    return;
  }
  if (!trail) return;
  if(cmd==='trail-download'){saveRouteStreets(trail,target,view);return;}
  if (cmd==='trail-fit') {discoveryFit(trail.stops.map(id=>view.source.byId.get(id)));view.canvas.focus({preventScroll:true});return;}
  const id=target.dataset.pin,idx=trail.stops.indexOf(id);if(idx<0)return;
  const stops=[...trail.stops];
  if(cmd==='trail-remove') stops.splice(idx,1);
  else {
    const dest=cmd==='trail-up'?idx-1:idx+1;
    if(!['trail-up','trail-down'].includes(cmd)||dest<0||dest>=stops.length)return;
    [stops[idx],stops[dest]]=[stops[dest],stops[idx]];
  }
  if (discoveryEditTrail({stops})) {
    discoveryRefresh();
    const retained=view.page.querySelector('.discovery-trail-list [data-pin="'+CSS.escape(id)+'"]');
    (retained || view.page.querySelector('.discovery-trail-book summary'))?.focus({preventScroll:true});
  }
}

async function discoveryClick(event) {
  const target=event.target.closest('[data-discovery]');
  if (!target || (target.tagName==='A' && (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey))) return;
  const view=discoveryView,cmd=target.dataset.discovery;
  if (target.tagName==='A') event.preventDefault();
  if (cmd.startsWith('trail-')) {discoveryTrailAction(cmd,target);return;}
  switch(cmd) {
    case 'merge-found': {
      if(!Array.isArray(view.sharedChecklist)) break;
      const prior=state.discoveryFound;
      state.discoveryFound=[...new Set([...prior,...view.sharedChecklist])];
      if(!save()){state.discoveryFound=prior;notifyUser('Could not save this checklist.');break;}
      view.sharedChecklist=undefined;history.replaceState(history.state,'','#discover');
      discoveryRefresh();notifyUser('Map finds added to this playthrough.');break;
    }
    case 'pin': discoverySelect(view.source.byId.get(target.dataset.pin)); break;
    case 'found': {
      const id=view.active.id;
      const previous=state.discoveryFound;
      if (target.checked) view.found.add(id); else view.found.delete(id);
      state.discoveryFound=[...view.found];
      if (!save()) { state.discoveryFound=previous;notifyUser('Could not save this location on this device.'); }
      discoveryRefresh(); view.page.querySelector('[data-discovery=found]')?.focus({preventScroll:true}); break;
    }
    case 'photo': discoveryShowCapture(view.active, target, false); break;
    case 'nearest': mapNearestGo(target.dataset.type); break;
    case 'copy':
    case 'copy-view': {
      let hash=target.hash;
      if(cmd==='copy-view') {
        const params=new URLSearchParams({x:String(view.x),y:String(view.y),z:String(view.zoom),style:view.theme,layer:view.layer});
        for(const [key,value] of Object.entries({q:view.query,legend:view.legend,district:view.district,pin:view.active?.id,photos:view.photosOnly,hide:view.hide}))
          if(value) params.set(key,String(value));
        hash='#discover/view/'+params;
      }
      const url=discoveryShareURL(hash);
      try { await navigator.clipboard.writeText(url); notifyUser('Map link copied.'); }
      catch { const range=document.createElement('input');range.value=url;range.readOnly=true;range.setAttribute('aria-label','Shareable map link');target.after(range);range.focus();range.select();range.onblur=()=>range.remove(); }
      break;
    }
    case 'all': view.stack=null;discoveryResults();break;
    case 'more': {
      view.limit+=28;discoveryResults();rememberDiscovery();
      view.page.querySelectorAll('.discovery-result')[view.limit-28]?.focus({preventScroll:true});break;
    }
    case 'in': discoveryZoomTo(1.8);break;
    case 'out': discoveryZoomTo(1/1.8);break;
    case 'fit': discoveryFit(view.matches);break;
  }
}

function discoveryGeometry() {
  const {canvas,x,y,zoom}=discoveryView;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const scale=Math.min(w/discoveryWorld.w,h/discoveryWorld.h)*zoom;
  // The camera centres on the part of the canvas that panels do not cover.
  const pad=mapFocusPad(),fw=Math.max(80,w-pad.left-pad.right),fh=Math.max(80,h-pad.top-pad.bottom);
  const cx=pad.left+fw/2,cy=pad.top+fh/2;
  return {w,h,scale,left:cx-x*scale,top:cy-y*scale,cx,cy,fw,fh};
}
function discoveryClamp() {
  const v=discoveryView;
  v.zoom=clamp(v.zoom,.75,192); v.x=clamp(v.x,discoveryWorld.x,discoveryWorld.x+discoveryWorld.w); v.y=clamp(v.y,discoveryWorld.y,discoveryWorld.y+discoveryWorld.h);
}
function discoveryCameraChanged() {
  discoveryClamp(); discoveryPaintSoon();
  clearTimeout(discoveryView.rememberTimer);
  discoveryView.rememberTimer=setTimeout(rememberDiscovery,120);
}
function discoveryZoom(factor, pixel) {
  const v=discoveryView,g=discoveryGeometry();if (!g.scale) return;
  const [px,py]=pixel || [g.cx,g.cy];
  const gx=(px-g.left)/g.scale,gy=(py-g.top)/g.scale;
  v.zoom=clamp(v.zoom*factor,.75,192);
  const next=discoveryGeometry();
  v.x=gx-(px-g.cx)/next.scale;v.y=gy-(py-g.cy)/next.scale;discoveryCameraChanged();
}
function discoveryStopMotion() {
  const v=discoveryView;if(!v||!v.motion)return;
  cancelAnimationFrame(v.motion);v.motion=0;
}
// Eased zoom about a screen point, for buttons, keys and double taps.
function discoveryZoomTo(factor, pixel, ms=240) {
  const v=discoveryView,g=discoveryGeometry();if(!g.scale)return;
  discoveryStopMotion();
  if(reduced.matches){discoveryZoom(factor,pixel);return;}
  const [px,py]=pixel || [g.cx,g.cy],gx=(px-g.left)/g.scale,gy=(py-g.top)/g.scale;
  const from=v.zoom,to=clamp(from*factor,.75,192),start=performance.now();
  const step=now=>{
    if(discoveryView!==v)return;
    const t=Math.min(1,(now-start)/ms),e=1-(1-t)**3;
    v.zoom=from*(to/from)**e;
    const next=discoveryGeometry();
    v.x=gx-(px-next.cx)/next.scale;v.y=gy-(py-next.cy)/next.scale;
    discoveryCameraChanged();
    v.motion=t<1?requestAnimationFrame(step):0;
  };
  v.motion=requestAnimationFrame(step);
}
// Carry a released drag on with decaying speed (pixels per millisecond).
function discoveryFling(vx,vy) {
  const v=discoveryView;discoveryStopMotion();
  if(reduced.matches)return;
  let last=performance.now();
  const step=now=>{
    if(discoveryView!==v)return;
    const dt=Math.min(34,now-last),scale=discoveryGeometry().scale;last=now;
    if(!scale)return;
    v.x-=vx*dt/scale;v.y-=vy*dt/scale;
    const decay=Math.exp(-dt/300);vx*=decay;vy*=decay;
    discoveryCameraChanged();
    v.motion=Math.hypot(vx,vy)>.025?requestAnimationFrame(step):0;
  };
  v.motion=requestAnimationFrame(step);
}
function discoveryFit(rows) {
  const v=discoveryView;
  const {fw:w,fh:h,scale}=discoveryGeometry();
  if (!scale) {
    // The phone's results pane hides the canvas until the player switches back to Map.
    v.pendingFit=rows;
    return;
  }
  v.pendingFit=null;
  if (!rows.length) {const d=discoveryDefaults();v.x=d.x;v.y=d.y;v.zoom=d.zoom;}
  else {
    const xs=rows.map(r=>r.x),ys=rows.map(r=>r.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    v.x=(left+right)/2;v.y=(top+bottom)/2;
    v.zoom=clamp(Math.min(w*.82/Math.max(1,right-left),h*.82/Math.max(1,bottom-top))/(scale/v.zoom),.75,64);
  }
  discoveryCameraChanged();
}
function discoveryPixel(event) {
  const rect=discoveryView.canvas.getBoundingClientRect();return [event.clientX-rect.left,event.clientY-rect.top];
}
function discoveryDown(e) {
  if(e.button!==0) return;
  discoveryStopMotion();
  const v=discoveryView,p=discoveryPixel(e);v.canvas.setPointerCapture(e.pointerId);
  v.pointers.set(e.pointerId,{p,start:p,drag:false,trace:[[e.timeStamp,p[0],p[1]]]});
  clearTimeout(v.pressTimer);
  if(e.pointerType==='touch' && v.pointers.size===1) v.pressTimer=setTimeout(()=>{
    const finger=v.pointers.get(e.pointerId);
    if(finger && !finger.drag){finger.drag=true;discoveryInspect(p);}
  },600);
  if(v.pointers.size>1) for(const finger of v.pointers.values()) finger.drag=true;
}
function discoveryMove(e) {
  const v=discoveryView,f=v.pointers.get(e.pointerId);if(!f) return;
  const p=discoveryPixel(e),before=f.p,g=discoveryGeometry();if (!g.scale) return;
  f.p=p;
  const fingers=[...v.pointers.values()];
  if(fingers.length===2) {
    const second=fingers.find(t=>t!==f).p;
    const prior=Math.hypot(before[0]-second[0],before[1]-second[1]);
    const now=Math.hypot(p[0]-second[0],p[1]-second[1]);
    const cx=(before[0]+second[0])/2,cy=(before[1]+second[1])/2;
    discoveryZoom(now/Math.max(1,prior),[cx,cy]);
    const s=discoveryGeometry().scale;v.x-=(p[0]-before[0])/(2*s);v.y-=(p[1]-before[1])/(2*s);
  } else {
    if(!f.drag && Math.hypot(p[0]-f.start[0],p[1]-f.start[1])<4) return;
    const origin=f.drag ? before : f.start;f.drag=true;
    v.x-=(p[0]-origin[0])/g.scale; v.y-=(p[1]-origin[1])/g.scale;
    f.trace.push([e.timeStamp,p[0],p[1]]);
    while(f.trace.length>2 && e.timeStamp-f.trace[0][0]>90) f.trace.shift();
  }
  discoveryCameraChanged();
}
function discoveryUp(e) {
  const v=discoveryView,f=v.pointers.get(e.pointerId);if(!f) return;
  clearTimeout(v.pressTimer);
  v.pointers.delete(e.pointerId);
  if(f.drag) {
    const first=f.trace[0],span=e.timeStamp-first[0];
    if(!v.pointers.size && f.trace.length>1 && span>12 && e.timeStamp-f.trace.at(-1)[0]<60) {
      const vx=(f.p[0]-first[1])/span,vy=(f.p[1]-first[2])/span;
      if(Math.hypot(vx,vy)>.28) discoveryFling(vx,vy);
    }
    return;
  }
  const [px,py]=discoveryPixel(e);
  const hit=v.hits.map(h=>({h,d:Math.hypot(h.px-px,h.py-py)})).filter(c=>c.d<(e.pointerType==='mouse'?20:26)).sort((a,b)=>a.d-b.d)[0]?.h;
  if(!hit) {
    // A second tap in the same place zooms in; mice use the dblclick event instead.
    if(e.pointerType!=='mouse') {
      const prior=v.lastTap;
      if(prior && e.timeStamp-prior[0]<330 && Math.hypot(px-prior[1],py-prior[2])<34) {v.lastTap=null;discoveryZoomTo(2.2,[px,py]);}
      else v.lastTap=[e.timeStamp,px,py];
    }
    return;
  }
  if(hit.rows.length===1) return discoverySelect(hit.rows[0]);
  const same=hit.rows.every(row=>Math.hypot(row.x-hit.rows[0].x,row.y-hit.rows[0].y)<.07);
  if (same || v.zoom>=80) {
    v.stack=hit.rows;v.limit=28;discoveryResults();discoveryPane('list');
    v.page.querySelector('#discovery-results .discovery-result')?.focus();
  } else {
    const g=discoveryGeometry();v.x=(hit.px-g.left)/g.scale;v.y=(hit.py-g.top)/g.scale;v.zoom*=2.8;discoveryCameraChanged();
  }
}
function discoveryKey(e) {
  const v=discoveryView,g=discoveryGeometry(),step=(e.shiftKey?140:50)/g.scale;
  switch(e.key) {
    case 'ArrowLeft':v.x-=step;break;case 'ArrowRight':v.x+=step;break;
    case 'ArrowUp':v.y-=step;break;case 'ArrowDown':v.y+=step;break;
    case '+':case '=':discoveryZoomTo(1.8);e.preventDefault();return;case '-':discoveryZoomTo(1/1.8);e.preventDefault();return;
    case 'Enter':discoveryInspect([g.cx,g.cy]);e.preventDefault();return;
    case 'Home':discoveryFit(v.matches);break;default:return;
  }
  e.preventDefault();discoveryCameraChanged();
}
function discoveryPaintSoon() {
  const v=discoveryView;if(!v||v.frame)return;
  v.frame=requestAnimationFrame(()=>{if(discoveryView===v){v.frame=0;paintDiscovery();}});
}
function loadDiscoveryImage(images,name,onLoad) {
  if (images.has(name)) return images.get(name);
  const img=new Image();
  img.onload=onLoad;
  img.src=ASSETS+'discovery/'+name;images.set(name,img);return img;
}
function discoveryImage(name) {
  const v=discoveryView;
  return loadDiscoveryImage(v.images,name,()=>{if(discoveryView===v) discoveryPaintSoon();});
}
function drawFieldAtlasTiles(ctx,g,imageFor,repaint=discoveryPaintSoon,gameColours=false) {
  if(!gameColours && g.scale<=1.25) return;
  const step=discoveryData.tile;
  for(let x=Math.floor(-g.left/g.scale/step)*step;x<=(g.w-g.left)/g.scale;x+=step){
    for(let y=Math.floor(-g.top/g.scale/step)*step;y<=(g.h-g.top)/g.scale;y+=step){
      const name=x+'-'+y;if(!discoveryTileSet.has(name))continue;
      if(paintFieldTile(ctx,name,x,y,step,g,repaint,gameColours))continue;
      const tile=imageFor(name+'.svg');
      if(tile.complete && tile.naturalWidth)ctx.drawImage(tile,g.left+x*g.scale,g.top+y*g.scale,step*g.scale+.2,step*g.scale+.2);
    }
  }
}

function drawDiscoveryLabels(c,g,active,showRoutes,showPlaces,preview=false,boxes=[]) {
  c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  const px=x=>g.left+x*g.scale,py=y=>g.top+y*g.scale;
  if(preview && active)boxes.push([px(active.x)-17,py(active.y)-41,px(active.x)+17,py(active.y)+6]);
  function label(name,x,y,kind){
    if(x<0 || y<0 || x>g.w || y>g.h)return;
    const shield=kind==='route',place=kind==='place';
    c.font=shield?'700 10px system-ui':place?'500 11px system-ui':'650 11px system-ui';
    const half=c.measureText(name).width/2+5,offset=place?13:0,cy=y+offset;
    const box=[x-half,cy-9,x+half,cy+9];
    if(box[0]<3 || box[1]<3 || box[2]>g.w-3 || box[3]>g.h-3 ||
      boxes.some(b=>box[0]<b[2] && box[2]>b[0] && box[1]<b[3] && box[3]>b[1]))return;
    boxes.push(box);
    if(shield){
      c.fillStyle='#27383d';c.strokeStyle='#e5c690';c.lineWidth=1;
      c.beginPath();c.roundRect(box[0],cy-7,2*half,14,3);c.fill();c.stroke();
    }else{
      c.lineWidth=3;c.strokeStyle='#1a272a';c.strokeText(name,x,cy);
      if(place && preview){
        c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fillStyle='#e4dec7';c.fill();c.lineWidth=1;c.stroke();
      }
    }
    c.fillStyle=shield?'#ffdfab':place?'#dee6dc':'#f6f0e4';c.fillText(name,x,cy);
  }
  if(showRoutes)for(const [name,x,y] of discoveryData.routes)label(name,px(x),py(y),'route');
  for(const [name,x,y] of discoveryData.districts)label(name.toUpperCase(),px(x),py(y),'district');
  if(showPlaces){
    const cells=discoveryRecords().landmarkCells,visible=[];
    const minX=Math.floor(-g.left/g.scale/32),minY=Math.floor(-g.top/g.scale/32);
    const maxX=Math.floor((g.w-g.left)/g.scale/32),maxY=Math.floor((g.h-g.top)/g.scale/32);
    for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)
      for(const place of cells.get(x+','+y)||[])if(place!==active)visible.push(place);
    const distance=p=>Math.hypot(px(p.x)-g.w/2,py(p.y)-g.h/2);
    visible.sort((a,b)=>distance(a)-distance(b));
    for(const place of visible)label(place.name,px(place.x),py(place.y),'place');
  }
  c.restore();
}

function mapPixelRatio(width,height) {
  return Math.min(window.devicePixelRatio || 1,Math.sqrt(8_000_000/Math.max(1,width*height)));
}
function drawDiscoveryRaster(view,ctx,g,dpr,requestPaint) {
  const visible=new Set();
  const imageFor=url=>{
    visible.add(url);
    let image=view.rasters.get(url);
    if(!image){image=new Image();image.onload=requestPaint;image.src=url;view.rasters.set(url,image);}
    return image;
  };
  const edition=view.theme==='gtadb-day' && fieldMapEditions.find(item=>item.id==='gtadb-day');
  const level=edition ? edition.sourceLevel : clamp(Math.ceil(Math.log2(g.scale*dpr/4)),-2,5);
  const step=256/2**level;
  if(edition){
    const [ox,oy]=edition.tileOrigin;
    const preview=imageFor(mapEditionFile(edition,'screen.webp'));
    if(preview.complete && preview.naturalWidth)
      ctx.drawImage(preview,g.left+ox*step*g.scale,g.top+oy*step*g.scale,edition.dimensions[0]/2**level*g.scale,edition.dimensions[1]/2**level*g.scale);
  }
  // The overview fills gaps while a zoomed-in tile is decoding.
  const levels=edition?(g.scale*dpr*step>edition.sizes.screen[0]*256/edition.dimensions[0]?[level]:[]):new Set([-2,level]);
  for(const z of levels) {
    const size=256/2**z;
    const base=view.theme==='street'?'day':view.theme;
    const bounds=edition?[...edition.tileOrigin,edition.tileOrigin[0]+edition.dimensions[0]/256-1,edition.tileOrigin[1]+edition.dimensions[1]/256-1]:openMapData.bounds[base][z];
    const [xmin,ymin,xmax,ymax]=bounds;
    const left=Math.max(xmin,Math.floor(-g.left/g.scale/size));
    const top=Math.max(ymin,Math.floor(-g.top/g.scale/size));
    const right=Math.min(xmax,Math.floor((g.w-g.left)/g.scale/size));
    const bottom=Math.min(ymax,Math.floor((g.h-g.top)/g.scale/size));
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
      const url=edition?mapEditionFile(edition,(x-xmin)+'-'+(y-ymin)+'.jpg'):ASSETS+'discovery/raster/'+base+'/'+z+'/'+[z,y,x].join(',')+'.webp';
      const image=imageFor(url);
      if(image.complete && image.naturalWidth) {
        const ax=Math.round((g.left+x*size*g.scale)*dpr)/dpr, ay=Math.round((g.top+y*size*g.scale)*dpr)/dpr;
        const bx=Math.round((g.left+(x+1)*size*g.scale)*dpr)/dpr, by=Math.round((g.top+(y+1)*size*g.scale)*dpr)/dpr;
        ctx.drawImage(image,ax,ay,bx-ax,by-ay);
      }
    }
  }
  if(edition?.native && g.scale*dpr>2**edition.sourceLevel) {
    const fine=edition.native, pixelsPerUnit=2**fine.sourceLevel;
    const step=fine.tileSize/pixelsPerUnit, originX=fine.tileOrigin[0]*256/pixelsPerUnit, originY=fine.tileOrigin[1]*256/pixelsPerUnit;
    const x0=Math.max(0,Math.floor((-g.left/g.scale-originX)/step)), y0=Math.max(0,Math.floor((-g.top/g.scale-originY)/step));
    const x1=Math.min(Math.ceil(fine.dimensions[0]/fine.tileSize),Math.ceil(((g.w-g.left)/g.scale-originX)/step));
    const y1=Math.min(Math.ceil(fine.dimensions[1]/fine.tileSize),Math.ceil(((g.h-g.top)/g.scale-originY)/step));
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) {
      const tile=imageFor(mapEditionFile(edition,'native/'+x+'-'+y+'.webp'));
      if(!tile.complete || !tile.naturalWidth) continue;
      const left=g.left+(originX+x*step)*g.scale,top=g.top+(originY+y*step)*g.scale;
      ctx.drawImage(tile,left,top,tile.naturalWidth*g.scale/pixelsPerUnit,tile.naturalHeight*g.scale/pixelsPerUnit);
    }
  }
  for(const key of view.rasters.keys()) {
    if(view.rasters.size<=24) break;
    if(!visible.has(key)) view.rasters.delete(key);
  }
}

function paintDiscovery() {
  const v=discoveryView,c=v.ctx,g=discoveryGeometry();if(!g.scale||!c)return;
  const dpr=mapPixelRatio(g.w,g.h);
  if(v.canvas.width!==Math.round(g.w*dpr)||v.canvas.height!==Math.round(g.h*dpr)) {
    v.canvas.width=Math.round(g.w*dpr);v.canvas.height=Math.round(g.h*dpr);
  }
  c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingQuality='high';const gameColours=v.legendDialog?.open && v.theme==='field';c.fillStyle=gameColours?'#45bfd0':'#10222c';c.fillRect(0,0,g.w,g.h);
  const px=x=>g.left+x*g.scale,py=y=>g.top+y*g.scale;
  const overview=discoveryImage('overview.webp');
  const baseImage=overview.naturalWidth ? overview : window.leonidaAtlasOverview;
  if(!gameColours && baseImage?.naturalWidth) c.drawImage(baseImage,px(discoveryWorld.x),py(discoveryWorld.y),discoveryWorld.w*g.scale,discoveryWorld.h*g.scale);
  if(v.theme==='field') drawFieldAtlasTiles(c,g,discoveryImage,discoveryPaintSoon,gameColours);
  else drawDiscoveryRaster(v,c,g,dpr,()=>{if(discoveryView===v) discoveryPaintSoon();});
  if(v.theme==='street')streetDetail(c,g);
  c.lineJoin='round';c.textAlign='center';c.textBaseline='middle';
  const trail=v.previewTrail || activeDiscoveryTrail();
  const trailRows=(trail?.stops || []).map(id=>v.source.byId.get(id)).filter(Boolean);
  const trailSet=new Set(trailRows);
  if(trailRows.length>1){
    c.beginPath();
    trailRows.forEach((row,i)=>i ? c.lineTo(px(row.x),py(row.y)) : c.moveTo(px(row.x),py(row.y)));
    c.strokeStyle='#111b20';c.lineWidth=4;c.stroke();
    c.setLineDash([7,5]);c.lineWidth=2;c.strokeStyle='#ffb477';c.stroke();c.setLineDash([]);
  }
  const bins=new Map(),res=v.zoom>=80?12:36;
  const rows=v.matches;
  for(const row of rows) {
    if(row===v.active || trailSet.has(row))continue;
    const x=px(row.x),y=py(row.y);if(x< -12||x>g.w+12||y< -12||y>g.h+12)continue;
    const id=Math.floor(x/res)+'/'+Math.floor(y/res);
    let bin=bins.get(id);if(!bin){bin={px:0,py:0,rows:[]};bins.set(id,bin);}
    bin.px+=x;bin.py+=y;bin.rows.push(row);
  }
  const hits=[];
  for(const bin of bins.values()){
    const n=bin.rows.length;bin.px/=n;bin.py/=n;
    hits.push(bin);
    const x=bin.px,y=bin.py,done=n===1&&v.found.has(bin.rows[0].id);
    c.beginPath();c.arc(x,y,n>1?12:5.5,0,2*Math.PI);c.fillStyle=n>1?'#1b303a':done?'#a4d6c6':'#f5c69f';
    c.fill();c.strokeStyle=n>1?(gameColours?'#edeadf':'#e89a63'):'#132026';c.lineWidth=2;c.stroke();
    if(n===1 && !done && (v.zoom>=8 || gameColours)) {
      const key=bin.rows[0].id.replace(/-\d+$/,'');
      if(discoveryIconNames.has(key)) {
        const pin=discoveryImage('icons/pins/'+key+'.webp');
        if(pin.complete && pin.naturalWidth) c.drawImage(pin,x-10,y-10,20,20);
      }
    }
    if(n>1){c.fillStyle='#f7eee2';c.font='bold 10px system-ui';c.fillText(n>999?'999+':String(n),x,y+.5);}
  }
  // Names go over the pins and clusters so a region name is never hidden by them; the trail, the
  // selected pin and personal marks are drawn last, over the names.
  c.textAlign='center';c.textBaseline='middle';
  drawDiscoveryLabels(c,g,v.active,v.zoom>3,v.zoom>=9);
  trailRows.forEach((row,i)=>{
    const x=px(row.x),y=py(row.y);
    if(x< -15||x>g.w+15||y< -15||y>g.h+15)return;
    c.beginPath();c.arc(x,y,row===v.active?13:10.5,0,Math.PI*2);
    c.fillStyle='#ffb477';c.fill();c.strokeStyle='#142029';c.lineWidth=2;c.stroke();
    c.fillStyle='#142029';c.font='bold 11px system-ui';c.fillText(String(i+1),x,y+.5);
    hits.unshift({px:x,py:y,rows:[row]});
  });
  if(v.active && !trailSet.has(v.active)){
    const row=v.active,x=px(row.x),y=py(row.y);
    if(x>=0&&x<=g.w&&y>=0&&y<=g.h){
      c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.fillStyle='#111b20';c.fill();
      c.strokeStyle='#ff712c';c.lineWidth=2.5;c.stroke();
      c.beginPath();c.arc(x,y,4,0,Math.PI*2);c.fillStyle='#ff712c';c.fill();
      c.font='600 12px system-ui';
      const name=row.name.length>38 ? row.name.slice(0,36)+'…' : row.name;
      const width=c.measureText(name).width+16, labelX=clamp(x,width/2+4,g.w-width/2-4), labelY=y>45?y-27:y+27;
      c.fillStyle='#10191ef0';c.fillRect(labelX-width/2,labelY-10,width,21);
      c.fillStyle='#ffe5c9';c.fillText(name,labelX,labelY);
      hits.unshift({px:x,py:y,rows:[row]});
    }
  }
  if (v.point) {
    const x=px(v.point.x),y=py(v.point.y);
    c.beginPath();c.moveTo(x-13,y);c.lineTo(x+13,y);c.moveTo(x,y-13);c.lineTo(x,y+13);
    c.strokeStyle='#142027';c.lineWidth=5;c.stroke();c.strokeStyle='#8bf1db';c.lineWidth=2;c.stroke();
  }
  for(const [key,point] of Object.entries(state.atlasMarks || {})){
    if(legendRows.get(key)?.[2]!=='mark' || !point || !validDiscoveryPoint(point.x,point.y))continue;
    const x=px(point.x),y=py(point.y);
    c.fillStyle='#72efcb';c.strokeStyle='#102629';c.lineWidth=2;
    c.beginPath();c.moveTo(x,y-8);c.lineTo(x+7,y);c.lineTo(x,y+8);c.lineTo(x-7,y);c.closePath();c.fill();c.stroke();
    const label=legendRows.get(key)[0];
    c.font='bold 12px system-ui';c.lineWidth=3;c.strokeStyle='#102629';c.strokeText(label,x,y-18);c.fillStyle='#fff';c.fillText(label,x,y-18);
  }
  v.hits=hits;
  const inView=v.page.querySelector('.map-in-view');
  if(inView.open) {
    const nearest=v.matches.filter(row=>px(row.x)>=0 && px(row.x)<=g.w && py(row.y)>=0 && py(row.y)<=g.h)
      .sort((a,b)=>Math.hypot(a.x-v.x,a.y-v.y)-Math.hypot(b.x-v.x,b.y-v.y)).slice(0,30);
    const list=inView.querySelector('ol'),signature=nearest.map(r=>r.id).join(',');
    if(list.dataset.pins!==signature) {
      list.dataset.pins=signature;
      list.innerHTML=nearest.length?nearest.map(row=>'<li><a href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'">'+esc(row.name)+'</a></li>').join(''):'<li>No matching pins in view.</li>';
    }
  }
  const span=Math.max(1,Math.round(64/g.scale*32));v.page.querySelector('.discovery-scale').textContent='64 px ≈ '+span+' game units';
}
