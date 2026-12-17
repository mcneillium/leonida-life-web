// In this view, one map unit is 32 game units. Source Y increases southward.
const discoverySource = 'https://github.com/fbritoferreira/gta6/tree/' + discoveryData.rev;
const discoveryCaptureBase = ASSETS + 'discovery/captures/';
// A pin's capture is shown wherever the pin is listed. Two layers are the exception while spoilers are hidden: a picture
// of a random event or a gang operation gives more away than its name, so those stay behind a tap.
const discoverySpoilerLayers = new Set(['Random events','Gang operations']);
const discoveryThumbOk = row => !!row?.shot && !discoveryTextLater(row) && !(state.spoilers && discoverySpoilerLayers.has(discoveryLayer(row)));
// What the map may say about a pin while some of the story is hidden. A player who has not said where they are is in
// Chapter 1 here (storyPinReach in gtabase.js).
//   discoveryHeld(row)       a home or garage the story hands out later. A nameless pin among the safehouses, beside a
//                            hotel with a name, would still tell, so it is left out of the map, the lists and the counts.
//   discoveryLater(row)      its name or type gives away something later. It stays, under a neutral name.
//   discoveryTextLater(row)  only its description does. It keeps its name and loses the description and the photograph.
// The answers are worked out once for each place in the story, because a frame of the map asks for every name it draws.
// Descriptions are read when one is first needed, or all together by the first search.
const discoveryLaterName = 'Later in the story';
let discoveryLaterKept = {key:null};
function discoveryLaterPins() {
  const key = state.spoilers ? storyPinReach()+'/'+storyHomeReach()+'/'+(typeof storyPins !== 'undefined') : '';
  if (key === discoveryLaterKept.key) return discoveryLaterKept;
  const {rows} = discoveryRecords(), ids = new Set(), held = new Set();
  if (key) for (const row of rows) {
    const chapter = storyPinChapter(row), home = row.kind === 'safehouse';
    if (chapter !== null ? chapter > (home ? storyHomeReach() : storyPinReach()) : !storyTextOk([row.name, row.type], storyPinReach())) (home ? held : ids).add(row.id);
  }
  return discoveryLaterKept = {key, ids, held, text:new Map(), index:null, rows:held.size ? rows.filter(row => !held.has(row.id)) : rows};
}
const discoveryHeld = row => discoveryLaterPins().held.has(row.id);
const discoveryLater = row => { const kept = discoveryLaterPins(); return kept.ids.has(row.id) || kept.held.has(row.id); };
function discoveryTextLater(row) {
  const kept = discoveryLaterPins();
  if (!kept.key) return false;
  if (!kept.text.has(row.id)) {
    // "After Chapter 1, ..." belongs to Chapter 2, and how a home is lost ("until ...") to the chapter after it was given.
    const reach = storyPinReach(), after = Number(/^After Chapter ([1-4]),/i.exec(row.description)?.[1] || 9);
    const peerId=discoveryPlacePairs.get(row.id) || discoveryPlaceAliases.get(row.id), peer=peerId && discoveryRecords().byId.get(peerId);
    kept.text.set(row.id, discoveryLater(row) || peer && (discoveryLater(peer) || storyNoteChapter(peer)>reach) || !!(row.description || row.counterpart || row.service) && (storyNoteChapter(row) > reach || reach <= after && after < 9 ||
      row.kind === 'safehouse' && storyPinChapter(row) >= 0 && reach < 5 && reach <= Math.max(1, storyPinChapter(row)) && /\buntil\b/.test(row.description) ||
      !storyTextOk([row.description, row.counterpart, row.service], reach)));
  }
  return kept.text.get(row.id);
}
// The pins a list, a count or a search may use.
const discoveryRows = () => discoveryLaterPins().rows;
const discoveryName = row => discoveryLater(row) ? discoveryLaterName : row.name;
const discoveryType = row => discoveryHeld(row) ? '' : discoveryLater(row) && !storyTextOk(row.type, storyPinReach()) ? discoveryLayer(row) : row.type;
// The pin as another screen may print it: the same record, or a copy without what must not be read yet.
const discoveryShown = row => discoveryTextLater(row)
  ? {...row, name:discoveryName(row), type:discoveryType(row), description:'', counterpart:'', service:'', shot:''} : row;
// The words a pin can be found by. A search must not find one by a name or a sentence it is hiding.
const discoveryWords = row => discoveryTextLater(row)
  ? normalise([discoveryName(row), discoveryType(row), ...(discoveryLater(row) ? [] : [row.category, row.area]), row.district].join(' ')) : row.query;
function discoverySearchIndex(source) {
  const kept = discoveryLaterPins();
  if (!kept.key) return source.searchIndex;
  return kept.index ||= source.searchIndex.filter(entry => !kept.held.has(entry.it.id)).map(entry => discoveryTextLater(entry.it)
    ? {it:entry.it, name:normalise(discoveryName(entry.it)), text:discoveryWords(entry.it)} : entry);
}
// Index the *visible* vocabulary only. When the story gate changes, its old index
// and postings can be collected. Normal browsing and exact hits need no postings.
const discoveryPostings = new WeakMap();
function discoveryTerms(index,batch=Infinity) {
  let build=discoveryPostings.get(index);
  if(!build)discoveryPostings.set(index,build={terms:new Map(),next:0});
  const {terms}=build,end=Math.min(index.length,build.next+batch);
  for(;build.next<end;build.next++){
    const i=build.next,text=index[i].text;
    for(const term of text.split(' ')){
      let ids=terms.get(term);
      if(!ids)terms.set(term,ids=[]);
      if(ids[ids.length-1]!==i)ids.push(i);
    }
  }
  return build.next===index.length?terms:null;
}
function discoveryWarmSearch(view,place) {
  const warm=deadline=>{
    if(view!==discoveryView || view.place!==place)return;
    if(!view.still || map3dLive())return;
    const end=performance.now()+8;
    while(performance.now()<end && (!deadline || deadline.timeRemaining()>3)){
      if(discoveryTerms(discoverySearchIndex(view.source),256))return;
    }
    schedule();
  };
  const schedule=()=>window.requestIdleCallback ? requestIdleCallback(warm) : setTimeout(warm,24);
  schedule();
}
// One bounded edit-distance pass for all three permitted prefix lengths, including
// adjacent transpositions. Reuse the scratch rows for every word in the vocabulary.
function discoveryPrefix(word) {
  const n=word.length,max=n<7?1:2;
  let prev=new Uint16Array(n+2),row=new Uint16Array(n+2),before=new Uint16Array(n+2);
  return term=>{
    if(term.includes(word))return true;
    if(n<4 || term.length<n-1)return false;
    const end=Math.min(term.length,n+1);
    for(let j=0;j<=end;j++)prev[j]=j;
    for(let i=1;i<=n;i++){
      let least=row[0]=i;
      for(let j=1;j<=end;j++){
        let d=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+Number(word[i-1]!==term[j-1]));
        if(i>1 && j>1 && word[i-1]===term[j-2] && word[i-2]===term[j-1])d=Math.min(d,before[j-2]+1);
        row[j]=d;
        if(d<least)least=d;
      }
      if(least>max)return false;
      const spare=before;before=prev;prev=row;row=spare;
    }
    for(let j=n-1;j<=end;j++)if(prev[j]<=max)return true;
    return false;
  };
}
function discoveryIndexedSearch(index,query,limit) {
  // Keep the canonical matcher and tie order. Only reduce the documents it must
  // scan. Unusual input uses its own normalisation and length rules directly.
  if(query.length>100 || !/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(query))return searchOpenMap(index,query,[],[],limit);
  const words=query.split(' '),exact=index.filter(e=>words.every(w=>e.text.includes(w)));
  if(exact.length)return searchOpenMap(exact,query,[],[],limit);
  // Typing during a cold load must never synchronously finish the entire index.
  const terms=discoveryTerms(index,0);
  if(!terms)return searchOpenMap(index,query,[],[],limit);
  const hits=new Uint8Array(index.length);
  let count=0;
  for(const word of new Set(words)){
    const matches=discoveryPrefix(word);
    let any=false;
    for(const [term,ids] of terms)if(matches(term))for(const id of ids)if(hits[id]===count){hits[id]++;any=true;}
    if(!any)return {items:[],fuzzy:true};
    count++;
  }
  return searchOpenMap(index.filter((_,i)=>hits[i]===count),query,[],[],limit);
}
// One line over a list that has hidden names, or that a later home was left out of: why, and the way to change it.
function discoveryHiddenNote(shown, match = () => true) {
  const kept = discoveryLaterPins();
  if (!kept.key || !shown.some(discoveryLater) && !discoveryRecords().rows.some(row => kept.held.has(row.id) && match(row))) return '';
  return '<p class="discovery-hidden-note">'+(storyChosen() ? 'Names from later in the story are hidden. ' : 'Names from after Chapter 1 are hidden until you say where you are. ') +
    action('spoilers', 'Story setting')+'</p>';
}
const discoveryThumb = (row, cls) => discoveryThumbOk(row)
  ? '<img class="'+cls+'" data-thumb src="'+esc(discoveryCaptureBase+encodeURIComponent(row.shot))+'" alt="" loading="lazy" decoding="async">' : '';
// A thumbnail that cannot load (offline, or not yet cached by the Android app) leaves no broken frame behind.
document.addEventListener('error', event => { if (event.target instanceof HTMLImageElement && event.target.hasAttribute('data-thumb')) event.target.remove(); }, true);
const discoveryThemes = ['day','night','field','street','gtadb-day','coastal','neon'];
const discoveryIconNames = new Set(openMapData.icons);
let discoveryIndex;
let discoveryView = null;
// Pins the source files under "Fence" that no guide we have read lists as one, and what each real one buys.
// [type, layer, description], where '' keeps what the source has. Sources: docs/audits/NEXT_GEN_CONTENT.md, FC-23 and FC-34.
const pawnNote = ' Takes collectibles such as cards, doubloons and meteorites. No source we have read says it buys stolen goods.';
const pinCorrections = {
  'fence-001':['Pawn shop','shop','A pawn shop in Crosstown, Vice City.'+pawnNote],
  'fence-002':['Pawn shop','shop','A pawn shop in La Perle, Vice City.'+pawnNote],
  'fence-003':['Pawn shop','shop','A pawn shop in Salton, Vice City.'+pawnNote],
  'fence-004':['Pawn shop','shop','A pawn shop in Hamlet.'+pawnNote],
  'fence-009':['','','Buys high-end cars only. Unlocked: Chapter 3'],
  'fence-010':['Hunting','hunting','A hunting cabin. Not confirmed as a buyer of stolen goods.'],
  'fence-011':['','','Not confirmed: no guide we have read says that Pete buys stolen goods.'],
  'fence-012':['','','Pays well for narcotics. Unlocked: Chapter 3'],
  'fence-013':['','','Pays well for jewelry and marked bills. Unlocked: Chapter 3'],
  'fence-014':['Treasure buyer','','Buys treasure from shipwreck dives, not stolen goods. Unlocked: Chapter 1']
};

// One place can be a landmark and a hotel. Keep both IDs and row order for
// shared bitsets, private notes, old itineraries and category-specific links.
// Only reviewed pairs belong here. Never automatically merge nearby pins.
const discoveryPlacePairs = new Map([
  ['L36','landmark-007'],   // Ocean View Hotel
  ['L186','landmark-032'],  // Galina Ballet Opera House
  ['L187','landmark-010'],  // Sahara Arena
  ['L196','landmark-003'],  // Fleeca Field (the station remains separate)
  ['L212','landmark-033'],  // El Gabeto Center
  ['L317','landmark-035'],  // Bocamar Bridge
  ['L1781','landmark-026'], // Vice Vinyl
]);
const discoveryPlaceKey = id => discoveryPlacePairs.get(id) || id;
const discoveryPlaceAliases = new Map([...discoveryPlacePairs].map(([alias, id]) => [id, alias]));
function discoveryPlacePeer(view, row) {
  return row && view.source.byId.get(discoveryPlacePairs.get(row.id) || discoveryPlaceAliases.get(row.id));
}
function uniqueDiscoveryPlaces(rows, idOf = row => row.id) {
  // Preserve rank and keep the named-place row when it is the only member in the chosen category.
  const present = new Set();
  for (const row of rows) {
    const id = idOf(row);
    if (discoveryPlaceAliases.has(id)) present.add(id);
  }
  return rows.filter(row => !present.has(discoveryPlacePairs.get(idOf(row))));
}
// Canonical IDs for totals and sharing. Expand only for per-category membership.
function discoveryFoundIds(ids = state.discoveryFound) {
  return new Set((Array.isArray(ids) ? ids : []).filter(id => typeof id === 'string').map(discoveryPlaceKey));
}
function discoveryFinds(ids = state.discoveryFound) {
  const found = discoveryFoundIds(ids);
  for (const [alias, mainId] of discoveryPlacePairs) {
    if (found.has(mainId)) found.add(alias);
  }
  return found;
}
function discoveryRecords() {
  if (discoveryIndex) return discoveryIndex;
  const hiddenShots = new Set(pictureAudit.hiddenPinShots), unverified = new Set(pinUnverified.split(' '));
  const rows = discoveryData.rows.map(([id,name,type,kind,x,y,area,district,description,shot,confidence,sources]) => {
    if (hiddenShots.has(id)) shot = '';
    else if (!shot && fieldPhotoPins.has(id)) shot = 'gta6-'+id+'.webp';
    if (pinCorrections[id]) { const [a,b,c] = pinCorrections[id]; type = a || type; kind = b || kind; description = c || description; }
    description = description.replace('Pawn shop that buys collectibles, like cards, doubloons and meteorites.', 'Pawn shop.'+pawnNote);
    const category = discoveryData.kinds[kind]?.[0] || kind;
    // Eight garages carry the price with BuckMe Gold; pinFullPrices has the full one. Both are said. (story-data.js)
    if (pinFullPrices[id]) description = description.replace(/^Price: ([^;]+)/, (text, gold) => 'Price: '+gold+' with BuckMe Gold, '+pinFullPrices[id]+' without');
    if (unverified.has(id)) confidence = 'unverified';
    const [counterpart,service,latitude,longitude] = openMapData.notes[id] || [];
    const query = normalise([name,type,category,area,district,description,counterpart,service].join(' '));
    return {id,name,type,kind,x,y,area,district,description,shot,confidence,sources,category,counterpart,service,latitude,longitude,query};
  });
  const byId=new Map(rows.map(row => [row.id,row]));
  for (const [alias, mainId] of discoveryPlacePairs) {
    const place=byId.get(alias), landmark=byId.get(mainId);
    if (!place || !landmark || place.name !== landmark.name) continue;
    // Apply normal spoiler and photo checks to the enriched records below.
    place.description ||= landmark.description;
    if (!hiddenShots.has(alias)) place.shot ||= landmark.shot;
    if (!landmark.counterpart && place.counterpart) {
      landmark.counterpart=place.counterpart;
      landmark.latitude=place.latitude;
      landmark.longitude=place.longitude;
    }
    landmark.area = place.area || landmark.area;
    for (const pin of [place, landmark]) {
      pin.query = normalise([pin.query,place.type,place.area,landmark.type,pin.description,pin.counterpart].join(' '));
    }
  }
  const landmarks=rows.filter(row=>row.type==='Named place' && row.confidence!=='unverified');
  const landmarkCells=new Map();
  for(const place of landmarks){
    const key=Math.floor(place.x/32)+','+Math.floor(place.y/32);
    if(!landmarkCells.has(key))landmarkCells.set(key,[]);
    landmarkCells.get(key).push(place);
  }
  // Some types are spelt in two ways ("Bus stop", "Bus Stop"); a search for one finds both.
  const types=new Map();
  for(const row of rows){const key=normalise(row.type);if(!types.has(key))types.set(key,new Set());types.get(key).add(row.type);}
  discoveryIndex = {rows, byId,
    searchIndex:rows.map(it=>({it,name:normalise(it.name),text:it.query})),
    types,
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
  const url=new URL(hosted?location.href:'https://leonidalife.app/play.html');
  url.search='';url.hash=hash;
  return url.href;
}
// A saved itinerary retains its historical IDs. Display each reviewed place at its first stop.
function discoveryStopIds(ids) {
  const seen=new Set();
  return ids.filter(id=>{
    const key=discoveryPlaceKey(id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const discoveryTrailHash=trail=>'#discover/trail/'+encodeURIComponent(trail.name)+'/'+discoveryStopIds(trail.stops).join(',');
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
// "Collectibles" is every layer the map data files under that heading, shown together.
const discoveryCollectibles = 'Collectibles';
const discoveryIsCollectible = row => discoveryData.kinds[row.kind]?.[1] === 'Collectibles';
const discoveryInLayer = (row,layer) => layer === discoveryCollectibles ? discoveryIsCollectible(row) : discoveryLayer(row) === layer;
// What players type for things the map files under another name. Both sides are in the form normalise() gives.
const discoveryAliases = [
  [/\b(?:ammunation|amunation|ammo nation|amu nation|gun (?:shop|store))s?\b/g,'ammu nation'],
  [/\b(?:paynspray|pay and spray|pay spray|respray)\b/g,'pay n spray'],
  [/\b(?:petrol|fuel|filling) stations?\b/g,'gas station'],
  [/\bsafe houses?\b/g,'safehouse'],
  [/\b(?:cash machine|cashpoint|cash point)s?\b/g,'atm'],
  [/\b(?:barbers?|hairdressers?|barber shop)\b/g,'hair salon'],
  [/\btattoo (?:shop|studio)s?\b/g,'tattoo parlour'],
  [/\boff licences?\b/g,'liquor store'],
  [/\bcorner shops?\b/g,'convenience store'],
  [/\bstunt ramps?\b/g,'stunt jump'],
  [/\bfood trucks?\b/g,'street food'],
];
const discoveryQuery = text => discoveryAliases.reduce((query,[said,meant])=>query.replace(said,meant),normalise(text));
// "Nearest ATM" and "gas stations near me" refer to the map centre. The app never asks the device where it is.
function mapDistanceQuery(text) {
  const query=normalise(text);
  const stripped=query.replace(/^(?:(?:where (?:is|are)|find me|find|show me) )?(?:the )?(?:nearest|closest|nearby) /,'')
    .replace(/ (?:near me|near here|nearby|closest to me)$/,'');
  return stripped && stripped!==query ? stripped : '';
}
// "Hidden packages" inside a sentence, leaving names such as WAiNK and Ahol as they are written.
const discoverySetName = layer => /^(?:[A-Z][a-z]+ [a-z]|[A-Z][a-z]+$|[A-Z][a-z]+, )/.test(layer) && !/^(?:Bret|Kenton|Ahol)/.test(layer) ? layer[0].toLowerCase()+layer.slice(1) : layer;
// One map unit is 32 game units. Players' own notes on three dive pins give distances in metres that come out close to
// one game unit each (MAP_ARCHITECTURE.md), so distances are shown in metres, rounded and always as "about".
function discoveryLength(units) {
  const metres=units*32;
  return metres<995 ? Math.max(5,metres<100?Math.round(metres/5)*5:Math.round(metres/10)*10)+' m' : (metres/1000).toFixed(metres<9950?1:0)+' km';
}
const discoveryArea = row => {
  if (!row.district || normalise(row.area).includes(normalise(row.district))) return row.area;
  return [row.district,row.area].filter(Boolean).join(' · ');
};
const discoveryNumber = value => Number(value.toFixed(2)).toString();
const discoveryPinHref = id => '#discover/' + encodeURIComponent(openMapData.aliases[id] || id);

function discoveryDefaults() {
  // `picked` says the player chose the layer, so a search stays inside it. The layer the map opens on is not a choice.
  return {theme:'field',district:'',query:'',layer:'Buildings and landmarks',picked:false,shade:false,hide:false,photosOnly:false,limit:28,
    x:discoveryWorld.x + discoveryWorld.w/2, y:discoveryWorld.y + discoveryWorld.h/2, zoom:1};
}

function rememberDiscovery() {
  const view = discoveryView;
  if (!view || !location.hash.startsWith('#discover')) return;
  const {theme,district,query,layer,picked,legend,shade,hide,photosOnly,limit,x,y,zoom,nearFrom} = view;
  history.replaceState({...history.state,discovery:{theme,district,query,layer,picked,legend,shade,hide,photosOnly,limit,x,y,zoom,nearFrom,exploreFilters:view.exploreFilters}},'');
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
  discoveryHoldOff(discoveryView);
  clearTimeout(discoveryView.sayTimer);
  clearTimeout(discoveryView.stillTimer);
  dropGround(discoveryView);
  discoveryView = null;
}

// Every layer, also one that has nothing to show at this place in the story: a remembered layer is looked up here.
const discoveryLayers = () => [discoveryCollectibles,...[...new Set(discoveryRecords().rows.map(discoveryLayer))].sort((a,b) => a.localeCompare(b))];
// The Layer menu, with how many pins each layer has at this place in the story.
function discoveryLayerOptions() {
  const counts = new Map();
  for (const row of discoveryRows()) counts.set(discoveryLayer(row),(counts.get(discoveryLayer(row)) || 0)+1);
  counts.set(discoveryCollectibles,discoveryRows().filter(discoveryIsCollectible).length);
  return '<option value="">All locations</option>'+discoveryLayers().map(layer=>'<option value="'+esc(layer)+'">'+esc(layer===discoveryCollectibles?'All collectibles':layer)+' ('+(counts.get(layer) || 0)+')</option>').join('');
}
function renderDiscoveryMap() {
  unmountDiscoveryMap();
  const source = discoveryRecords();
  main.innerHTML = '<section class="discovery-page" data-pane="map" aria-labelledby="discovery-heading">' +
    '<header class="discovery-head"><div><p class="discovery-brow">LEONIDA FIELD ATLAS</p><h1 id="discovery-heading">Discovery map</h1></div>' +
    '<a href="#atlas" data-action="nav" data-id="atlas">Regional atlas <span aria-hidden="true">↗</span></a></header>' +
    '<div class="discovery-layout"><aside class="discovery-rail" aria-label="Discovery index">' +
    '<div class="discovery-tools"><label for="discovery-search">Search the map</label><input id="discovery-search" type="search" maxlength="120" placeholder="Place, clue or activity…" autocomplete="off">' +
    '<details class="discovery-extra"><summary>Map filters</summary><div class="discovery-filter"><label for="discovery-layer">Layer</label><select id="discovery-layer">'+discoveryLayerOptions()+'</select></div><div class="discovery-filter"><label for="discovery-district">District</label><select id="discovery-district"><option value="">All districts</option>'+
    [...new Set(source.rows.map(row=>row.district).filter(Boolean))].sort().map(d=>'<option>'+esc(d)+'</option>').join('')+
    '</select></div><div class="discovery-switches"><label class="discovery-check"><input type="checkbox" id="discovery-photos"> With photo</label><label class="discovery-check"><input type="checkbox" id="discovery-hide"> Hide found locations</label></div>' +
    '<details class="coordinate-tool"><summary>Go to coordinates</summary><form id="discovery-coordinate-form"><label>Coordinate system<select name="system"><option value="map">Map X / Y</option><option value="game">Game X / Y</option></select></label><div><label>X<input required type="number" step="any" name="x"></label><label>Y<input required type="number" step="any" name="y"></label></div><button type="submit">Show on map</button><small role="status"></small></form></details></details><div class="map-pane-switch" aria-label="Location display"><button type="button" data-pane-choice="map" aria-pressed="true">Map</button><button type="button" data-pane-choice="list" aria-pressed="false">Results</button></div></div>' +
    '<button class="legend-clear" type="button" hidden></button><details class="map-in-view"><summary>In view</summary><ol></ol></details><div id="discovery-results"></div></aside><div class="discovery-map-column">' +
    '<div id="shop-map-context"></div><div class="discovery-stage"><canvas id="discovery-canvas" tabindex="0" role="region" aria-label="Discovery map. Drag to pan, pinch to zoom or use the arrow and plus or minus keys. Press Enter to look up the centre. Press 3 for the 3D view, where Q and E turn the map and Page Up and Page Down tilt it. Every pin is also in the results list."></canvas>' +
    '<div class="discovery-map-buttons" aria-label="Map controls"><button type="button" data-discovery="in" aria-label="Zoom in">+</button><button type="button" data-discovery="out" aria-label="Zoom out">−</button><button type="button" data-discovery="fit" aria-label="Fit all matching locations">⛶</button></div>' +
    '<label class="map-style"><span id="map-style-label">Map style</span><select id="discovery-theme" aria-labelledby="map-style-label"><option value="field">Field atlas</option><option value="coastal">Coastal Atlas</option><option value="neon">Neon Night</option><option value="day">Daylight</option><option value="night">After dark</option><option value="street">Street and rail detail</option><option value="gtadb-day">Road map</option></select></label><span class="discovery-north" aria-hidden="true">↑ N</span><span class="discovery-scale" aria-hidden="true"></span></div>' +
    '<p id="street-legend" hidden>Gold · highways &nbsp; Teal · main roads &nbsp; Ivory · streets &nbsp; Dashed pink · rail</p><div class="discovery-credit"><p class="discovery-unofficial">Leonida Life is an unofficial fan-made companion. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive. Pin positions are community reports.</p><button type="button" class="discovery-link" data-discovery="copy-view">Copy this map view</button> <a class="discovery-link" href="#hd/maps">Explore full-resolution maps</a> <a class="discovery-link" href="#credits">Map data and credits</a></div>' +
    '<section id="discovery-trails" aria-label="Discovery itineraries"></section><details class="map-checklist"><summary>Share found checklist</summary><div></div></details><div id="discovery-detail"></div></div></div></section>';
  const page=main.querySelector('.discovery-page'), canvas=page.querySelector('canvas');
  const view = discoveryView = {...discoveryDefaults(),source,layers:discoveryLayers(),page,canvas,ctx:canvas.getContext('2d'),active:null,
    matches:[],hits:[],images:new Map(),rasters:new Map(),pointers:new Map(),frame:0,rememberTimer:0,abort:new AbortController()};
  const on=(node,type,fn,options={})=>node.addEventListener(type,fn,{signal:view.abort.signal,...options});
  // Outside the stage: the legend's dialog takes the stage in while it is open, and has a status line of its own.
  page.insertAdjacentHTML('beforeend','<p class="sr-only" id="discovery-said" role="status"></p>');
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
    if(event.key==='Escape'){search.value='';view.query='';view.nearFrom=null;discoveryFilterChanged();search.focus();}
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
    if (event.target.id==='map-nearby-service') mapNearbyResults(event.target, view.point || view.active);
  });
  let semanticTimer;
  on(page.querySelector('#discovery-search'),'input',e=>{
    discoveryPane(e.target.value?'list':'map');
    const wasDistanceQuery=mapDistanceQuery(view.query);
    view.query=e.target.value; view.legend='';
    // Exact matches work immediately. Learn synonyms only after a pause in typing.
    clearTimeout(semanticTimer);
    if (!navigator.connection?.saveData && normalise(view.query).length>=3) {
      semanticTimer=setTimeout(()=>{
        if (view!==discoveryView || !page.isConnected || !view.query) return;
        if (window.leonidaLoadScreens) window.leonidaLoadScreens().then(meaningLoadAfterTools,()=>{});
        else meaningLoadAfterTools();
        function meaningLoadAfterTools(){ if (!meaningReady()) meaningLoad(); }
      },350);
    }
    // A manually chosen sort survives typing a place or category. Removing a typed distance request clears it.
    if(mapDistanceQuery(view.query))view.nearFrom ||= {x:view.x,y:view.y};
    else if(wasDistanceQuery || !view.query)view.nearFrom=null;
    if(!view.picked) view.layer='';
    discoveryFilterChanged();
  });
  on(page.querySelector('#discovery-layer'),'change',e=>{
    view.layer=e.target.value; view.picked=view.layer!==''; view.legend=''; discoveryFilterChanged();
    // The search has nothing in the layer just asked for: the layer wins.
    if(view.widened){view.query='';discoveryFilterChanged();}
  });
  on(page.querySelector('#discovery-theme'),'change',event=>{
    view.theme=event.target.value;
    page.querySelector('#street-legend').hidden=view.theme!=='street';
    rememberDiscovery();
    discoveryPaintSoon();
    mapWorkspaceSync();
  });
  on(page.querySelector('#discovery-district'),'change',event=>{
    view.district=event.target.value;
    if(!view.picked) view.layer='';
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
  for(const event of ['pointercancel','lostpointercapture']) on(canvas,event,e=>{discoveryHoldOff(view);if(view.pointers.delete(e.pointerId))map3d.pair=null;});
  on(canvas,'contextmenu',e=>{
    e.preventDefault();
    // In 3D the right button also turns the map; map3dUp() opens the spot if the mouse did not move.
    if(map3dLive() && e.button===2 && e.pointerType!=='touch') return;
    discoveryHoldOff(view);discoveryInspect(discoveryPixel(e));
  });
  // Wheel notches, trackpad scrolls and trackpad pinches (reported with ctrlKey) all zoom in proportion.
  on(canvas,'wheel',e=>{
    e.preventDefault();map3dStopTour();discoveryStopMotion();
    const delta=clamp(e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?320:1),-360,360);
    discoveryZoom(Math.exp(-delta*(e.ctrlKey?.0105:.0021)),discoveryPixel(e));
  },{passive:false});
  on(canvas,'dblclick',e=>{e.preventDefault();discoveryZoomTo(e.shiftKey?.5:2,discoveryPixel(e));});
  on(canvas,'keydown',discoveryKey);
  on(window,'online',()=>{
    for (const [key,img] of view.rasters) if(img.complete && !img.naturalWidth) view.rasters.delete(key);
    for (const [name,image] of view.images) if (image.complete && !image.naturalWidth) view.images.delete(name);
    if(retryFieldTiles())dropGround(view);
    discoveryPaintSoon();
  });
  view.resize = new ResizeObserver(discoveryPaintSoon);
  view.resize.observe(canvas);
  mountMapWorkspace(view);
  syncDiscoveryRoute();
  map3dMount(view);
}

function syncDiscoveryRoute() {
  const view = discoveryView;
  if (!view) return;
  const before=map3dLive()?{x:view.x,y:view.y,zoom:view.zoom}:null;
  map3dStopTour();
  if(before) discoveryStopMotion();
  view.pendingFit=null;
  const route = discoveryRoute();
  const stored = history.state?.discovery;
  const baseline = discoveryDefaults();
  // Returning to the plain map restores the last camera and filters; a deep link keeps only the map style.
  const memory = mapMemory()?.view, plain = !location.hash.slice(1).split('/')[1];
  const previous = stored || route.camera || (memory ? plain ? {...baseline,...memory} : {...baseline,theme:memory.theme} : baseline);
  view.query = typeof previous.query === 'string' ? previous.query.slice(0,120) : '';
  view.layer = previous.layer === '' || view.layers.includes(previous.layer) ? previous.layer : baseline.layer;
  view.picked = previous.picked === true && view.layer !== '';
  view.shade = previous.shade === true;
  view.legend=typeof legendRows.get(previous.legend)?.[2]==='function'?previous.legend:'';
  view.limit = Number.isInteger(previous.limit) ? clamp(previous.limit,28,view.source.rows.length) : 28;
  view.theme=discoveryThemes.includes(previous.theme)?previous.theme:baseline.theme;
  view.district=previous.district && view.source.rows.some(row=>row.district===previous.district)?previous.district:'';
  view.exploreFilters = typeof previous.exploreFilters?.hide === 'boolean' && typeof previous.exploreFilters?.shade === 'boolean'
    ? {hide:previous.exploreFilters.hide, shade:previous.exploreFilters.shade} : null;
  view.hide = previous.hide === true;
  view.photosOnly = previous.photosOnly === true;
  for (const key of ['x','y','zoom']) view[key]=Number.isFinite(previous[key]) ? previous[key] : baseline[key];
  discoveryClamp();
  view.active=view.source.byId.get(openMapData.aliases[route.id] || route.id) || null;
  view.sharedChecklist=route.checklist;
  view.previewTrail=route.trail || null;
  view.point=route.point || null;
  view.invalidTrail=Boolean(route.invalidTrail);
  if (!stored && 'query' in route) { view.query=route.query; view.layer=''; view.picked=false; }
  if(!stored && route.district) {view.district=route.district;view.layer='';view.picked=false;}
  if (view.point && !stored) {
    view.layer=''; view.picked=false; view.query=''; view.hide=false; view.photosOnly=false;
    view.x=view.point.x; view.y=view.point.y; view.zoom=18;
  }
  if (view.active && !stored && !route.camera) {
    view.query=''; view.layer=discoveryLayer(view.active); view.picked=false; view.hide=false;
    view.x=view.active.x; view.y=view.active.y; view.zoom=discoveryCloseUp(view.active);
    discoveryCloseUpLater(view,view.active);
  }
  const from=stored?.nearFrom;
  view.nearFrom=validDiscoveryPoint(from?.x,from?.y)?from:mapDistanceQuery(view.query)?{x:view.x,y:view.y}:null;
  discoveryPane(route.camera || view.active || view.point || !view.query?'map':'list');
  view.stack=null;
  if (view.previewTrail) { view.layer='';view.query='';view.hide=false;view.photosOnly=false; }
  discoveryRefresh();
  if (stored?.resultsReturn) discoveryRestoreResults(view, stored.resultsReturn);
  const nearby = history.state?.nearbyReturn;
  const picker = nearby?.origin === location.hash && view.page.querySelector('#map-nearby-service');
  if (picker) {
    picker.value=nearby.type;
    picker.closest('details').open=true;
    mapNearbyResults(picker, view.point || view.active);
    mapSheet(nearby.full ? 'full' : 'half','info');
    const link=[...picker.closest('details').querySelectorAll('[data-pin]')].find(el=>el.dataset.pin===nearby.pin);
    (link || picker).focus();
  }
  if(!stored && route.district && view.matches.length) discoveryFit(view.matches);
  if (view.previewTrail && !stored) discoveryFit(discoveryStopIds(view.previewTrail.stops).map(id=>view.source.byId.get(id)));
  if (route.id && !view.active) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">This pin is not on the current map.</p>');
  if (route.invalidPoint) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">The linked coordinates are outside this atlas.</p>');
  if (route.invalidView) view.page.querySelector('#discovery-detail').insertAdjacentHTML('afterbegin','<p role="status">This shared view has a position that is not on the map.</p>');
  map3dArrive(before);
}

function discoveryFilterChanged() {
  const view=discoveryView;
  if(view.page.dataset.tab==='results') view.page.querySelector('.mw-body').scrollTop=0;
  view.limit=28; view.stack=null; view.active=null;view.pendingFit=null;
  view.previewTrail=null;view.invalidTrail=false;view.point=null;
  view.sharedChecklist=undefined;
  // A run being planned is kept, folded to one line, so the new results are not pushed down.
  if(view.plan) view.plan.open=false;
  history.replaceState({...history.state},'',view.query ? '#discover/search/'+encodeURIComponent(view.query) : view.district?'#discover/district/'+encodeURIComponent(view.district):'#discover');
  rememberDiscovery();
  discoveryRefresh();
}

function discoveryRefresh() {
  const view=discoveryView;
  view.found=discoveryFinds();
  view.page.querySelector('#discovery-search').value=view.query;
  // The setting can change while the map is open: the menu's counts follow it, and so does a legend filter that names somebody.
  const layers=view.page.querySelector('#discovery-layer'),place=discoveryLaterPins().key;
  if(view.place!==undefined && view.place!==place) {layers.innerHTML=discoveryLayerOptions();mapRunTrim(view);}
  if(view.place!==place)discoveryWarmSearch(view,place);
  view.place=place;
  if(view.legend && !legendOpen(legendRows.get(view.legend))) view.legend='';
  layers.value=view.layer;
  view.page.querySelector('#discovery-theme').value=view.theme;
  view.page.querySelector('#street-legend').hidden=view.theme!=='street';
  view.page.querySelector('#discovery-district').value=view.district;
  view.page.querySelector('#discovery-hide').checked=view.hide;
  view.page.querySelector('#discovery-photos').checked=view.photosOnly;
  const query=discoveryQuery(mapDistanceQuery(view.query) || view.query),exactType=discoveryExactType(view.source,query) || discoveryPreset(query);
  let candidates=discoveryRows();
  view.fuzzy=false;
  if(query && !exactType) {
    const index=discoverySearchIndex(view.source);
    if(view.lastSearch?.query!==query || view.lastSearch.index!==index) {
      const result=query.length<2?{items:index.filter(entry=>entry.text.includes(query)).map(entry=>entry.it),fuzzy:false}:
        discoveryIndexedSearch(index,query,candidates.length);
      view.lastSearch={query,index,result};
    }
    candidates=view.lastSearch.result.items;
    view.fuzzy=view.lastSearch.result.fuzzy && candidates.length>0;
  }
  const inLayer=layer=>candidates.filter(row=>
    (!view.legend || legendMatch(view.legend,row)) && (!view.district || row.district===view.district) && (!layer || discoveryInLayer(row,layer)) &&
    (!view.photosOnly || row.shot && !discoveryTextLater(row)) && (!view.hide || !view.found.has(row.id)) && (!exactType || exactType.has(discoveryType(row))));
  view.matches=view.previewTrail ? discoveryStopIds(view.previewTrail.stops).map(id=>view.source.byId.get(id)) : inLayer(view.layer);
  // A search that has nothing in the chosen layer looks in all of them, and the results say so.
  view.widened=false;
  if(query && view.layer && !view.matches.length && !view.previewTrail) {
    const wider=inLayer('');
    if(wider.length){view.matches=wider;view.widened=true;}
  }
  if (!view.previewTrail) view.matches=uniqueDiscoveryPlaces(view.matches);
  const clear=view.page.querySelector('.legend-clear');
  clear.hidden=!view.legend;clear.textContent=view.legend?'Clear filter · '+legendRows.get(view.legend)[0]:'';
  discoveryResults();
  const checklist=view.page.querySelector('.map-checklist');
  if(view.sharedChecklist!==undefined) checklist.open=true;
  checklist.querySelector('div').innerHTML=view.sharedChecklist===null?'<p>This checklist link is invalid or belongs to a different map edition.</p>':
    Array.isArray(view.sharedChecklist)?'<p>Shared checklist · '+discoveryFoundIds(view.sharedChecklist).size+' found locations. Add these to the current playthrough?</p><button type="button" class="button" data-discovery="merge-found">Add finds to my checklist</button>':
    '<p>'+discoveryFoundIds().size+' found in this playthrough. The link includes only the marked map pins.</p><a data-discovery="copy" href="'+discoveryChecklistHash(discoveryFoundIds())+'">Copy checklist link</a>';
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
// "Hospital" and "hospitals" are a kind of place: the map shows all of that kind and nothing else.
const discoveryExactType=(source,query)=>source.types.get(query) || source.types.get(query.replace(/s$/,''));
// A search that stands for several types at once. "lose the heat": every kind of place the Heat card sends a player to
// (the `near` types of heat-data.js, so the two cannot disagree). The Heat app links here; it is typed like any search.
const discoveryPresetNames={'lose the heat':()=>typeof heatFacts==='undefined'?[]:heatFacts.known.flatMap(item=>item.near.map(([type])=>type))};
const discoveryPresetHash=name=>'#discover/search/'+encodeURIComponent(name);
function discoveryPreset(query) {
  // Own names only: "constructor" or "toString" typed into the search box is a word, not a preset.
  const types=Object.hasOwn(discoveryPresetNames,query) ? discoveryPresetNames[query]() : null;
  return types?.length ? new Set(types) : null;
}
// "haircut" on the map means the hair salons. The app's search knows such words (search-meaning.js); its lists are sets of pins.
let discoveryMeaning=['',''];
function discoveryMeant(text) {
  if(normalise(text).length<3 || typeof meaningReady!=='function' || !meaningReady())return '';
  const asked=[text,state.spoilers,state.story?.level,state.chapter].join('|');
  if(discoveryMeaning[0]===asked)return discoveryMeaning[1];
  const links=catalogSearch(text).slice(0,5).filter(doc=>doc.data.list && meaningTotals.get(doc)>=.65).slice(0,2).map(doc=>{
    const [,id,index]=doc.path.match(/^#app\/([\w-]+)\/(\d+)$/) || [],set=phoneAppById.get(id)?.sets?.[index],count=set?hubSetRows(set).length:0;
    return count && discoveryQuery(text)!==normalise(set[1])?'<a class="discovery-link discovery-meant" href="'+esc(hubSetMapHash(set))+'">'+phoneGlyph('pin')+'<span>'+esc(doc.title)+' <small>'+count.toLocaleString('en-GB')+' on the map</small></span></a>':'';
  }).join('');
  discoveryMeaning=[asked,links];
  return links;
}
function discoveryResults() {
  const view=discoveryView;
  // Only sort the list. The original order determines how map markers are grouped and shared stops are numbered.
  const origin=!view.stack && !view.previewTrail && view.nearFrom;
  const rows=origin ? view.matches.map(row=>({row, distance:(row.x-origin.x)**2+(row.y-origin.y)**2}))
    .sort((a,b)=>a.distance-b.distance).map(entry=>entry.row) : view.stack || view.matches;
  const displayed=rows.slice(0,view.limit);
  if (view.active && !origin && !view.stack && rows.includes(view.active) && !displayed.includes(view.active)) displayed.unshift(view.active);
  const list=view.page.querySelector('#discovery-results');
  const count=rows.length.toLocaleString('en-GB');
  view.page.querySelector('[data-pane-choice=list]').textContent='Results ('+count+')';
  const heading=view.stack ? 'Pins at this point' : view.fuzzy?'Closest spelling matches':'Results';
  const gallery=view.photosOnly && !view.stack && !view.previewTrail;
  list.innerHTML='<div class="discovery-list-title"><h2'+(view.stack || view.fuzzy?'':' class="sr-only"')+'>'+heading+'</h2><span role="status">'+count+' '+(rows.length===1?'result':'results')+'</span></div>'+
    (view.stack?'<button class="discovery-link" data-discovery="all">Back to results</button>':mapResultsTools(view))+
    (view.stack || view.previewTrail?'':discoveryMeant(view.query))+
    (view.stack || !normalise(view.query)?'':'<button type="button" class="discovery-link discovery-everywhere" data-action="search" data-search="'+esc(view.query)+'">Search the whole app for “'+esc(view.query)+'”</button>')+
    discoveryHiddenNote(displayed,row=>!view.previewTrail && (!view.layer || discoveryInLayer(row,view.layer)) && (!view.district || row.district===view.district))+
    (rows.length?'<ol'+(gallery?' class="mw-photo-grid"':'')+'>'+displayed.map(row=>{
      const active=row.id===view.active?.id, found=view.found.has(row.id);
      const thumb=discoveryThumb(row,'discovery-result-thumb');
      const fallback=gallery ? '<small class="mw-photo-note">'+(thumb?'Photo unavailable':'Open pin to see photo')+'</small>' : '';
      return '<li><a class="discovery-result'+(found?' is-found':'')+'" href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'"'+(active?' aria-current="location"':'')+'>'+
        '<span class="discovery-result-mark">'+(found?phoneGlyph('check')+'<span class="sr-only">Found </span>':phoneGlyph('pin'))+'</span><span><strong>'+esc(discoveryName(row))+'</strong><small>'+
        esc([discoveryType(row),discoveryArea(row)].filter(Boolean).join(' · '))+'</small>'+
        (origin?'<small class="mw-distance">'+esc(discoveryDirections(origin,row))+'</small>':'')+'</span>'+thumb+fallback+'</a></li>';
    }).join('')+'</ol>':'<div class="discovery-empty"><p>Nothing matches. Try a shorter search or clear the filters.</p><button type="button" class="mw-reset" data-mw="reset">Clear filters</button></div>')+
    (rows.length>view.limit?'<button type="button" class="discovery-more" data-discovery="more">Show more</button>':'');
  mapWorkspaceSync();
}

// Choosing a place comes in to zoom 13. For a pin out at sea that showed dark water and nothing else, so there the zoom
// stops where the nearest land is still in the picture, about a third of the free map's shorter side away. Land is read
// from the overview picture the map already has (one unit in two is enough): everything that is not one of its two
// colours of water. Until that picture is here, and on land, it is 13 as before. It never zooms out.
function discoveryLand() {
  const v=discoveryView;
  if(v.land!==undefined) return v.land;
  const picture=discoveryImage('overview.webp');
  if(!picture.naturalWidth) return null;
  const w=Math.round(discoveryWorld.w/2),h=Math.round(discoveryWorld.h/2),canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  try {
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(picture,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data,land=new Uint8Array(w*h),near=(i,r,g,b)=>Math.abs(data[i]-r)<12 && Math.abs(data[i+1]-g)<12 && Math.abs(data[i+2]-b)<12;
    for(let i=0;i<w*h;i++) land[i]=near(i*4,16,35,44) || near(i*4,25,52,64)?0:1;
    v.land={w,h,land};
  } catch { v.land=null; }
  return v.land;
}
// How far the nearest land is from a place, in map units; 0 on land, Infinity when it cannot be told.
function discoveryOffshore(row) {
  const mask=discoveryLand();
  if(!mask) return Infinity;
  const {w,h,land}=mask,cx=Math.round((row.x-discoveryWorld.x)/2),cy=Math.round((row.y-discoveryWorld.y)/2);
  let best=Infinity;
  for(let reach=0;reach<Math.max(w,h) && reach-1<=best;reach++)
    for(let dy=-reach;dy<=reach;dy++) for(let dx=-reach;dx<=reach;dx+=Math.abs(dy)===reach?1:2*reach || 1) {
      const x=cx+dx,y=cy+dy;
      if(x>=0 && y>=0 && x<w && y<h && land[y*w+x]) best=Math.min(best,Math.hypot(dx,dy));
    }
  return best*2;
}
function discoveryCloseUp(row) {
  const away=discoveryOffshore(row),g=discoveryGeometry();
  if(!g.scale || !Number.isFinite(away) || away<4) return 13;
  return clamp(.3*Math.min(g.fw,g.fh)/(g.scale/discoveryView.zoom)/away,1.5,13);
}
// A link to a pin can be opened before the overview picture is here. If the map has not been zoomed by then, a pin out
// at sea is given its coast when the picture arrives.
function discoveryCloseUpLater(view,row) {
  if(view.land!==undefined) return;
  const picture=loadDiscoveryImage(view.images,'overview.webp',()=>{if(discoveryView===view) discoveryPaintSoon();});
  const settle=()=>{
    if(discoveryView!==view || view.active!==row || view.zoom!==13 || view.pointers.size || view.motion) return;
    const zoom=discoveryCloseUp(row);
    if(zoom<13){view.zoom=zoom;discoveryCameraChanged();}
  };
  if(picture.naturalWidth) requestAnimationFrame(settle); else picture.addEventListener('load',()=>requestAnimationFrame(settle),{once:true,signal:view.abort.signal});
}
// A result can be several pages down, or one of a group of pins at the same point.
// Keep its place on the list's own history entry so Back reopens the list as it was.
function discoveryRestoreResults(view, saved) {
  if (Array.isArray(saved.stack)) {
    const available = new Set(view.matches);
    const rows = saved.stack.map(id => view.source.byId.get(id)).filter(row => available.has(row));
    if (rows.length) { view.stack = rows; discoveryResults(); }
  }
  mapSheet(saved.full ? 'full' : 'half', 'results');
  const links = [...view.page.querySelectorAll('#discovery-results .discovery-result')];
  const link = links.find(item => item.dataset.pin === saved.pin) || links[Math.min(saved.index, links.length - 1)];
  const body = view.page.querySelector('.mw-body');
  if (link) {
    body.scrollTop += link.getBoundingClientRect().top - body.getBoundingClientRect().top - saved.offset;
    link.focus({preventScroll:true});
  } else view.page.querySelector('[data-mw-tab=results]').focus({preventScroll:true});
}

function discoverySelect(row, resultLink) {
  const view=discoveryView;
  if (!row) return;
  view.closeLegend?.();
  rememberDiscovery();
  const foundHidden=view.hide && view.found.has(row.id), again=view.active===row;
  const next={...history.state?.discovery,x:row.x,y:row.y,zoom:Math.max(view.zoom,discoveryCloseUp(row)),
    hide:foundHidden?false:view.hide};
  if (!view.matches.includes(row)) { next.legend=''; next.query=''; if(row.district!==next.district) next.district=''; next.layer=discoveryLayer(row); next.picked=false; if (!row.shot) next.photosOnly=false; }
  if (location.hash===discoveryPinHref(row.id)) {
    history.replaceState({...history.state,discovery:next},'');
    syncDiscoveryRoute();
  } else {
    if (resultLink) {
      const body = view.page.querySelector('.mw-body');
      const resultsReturn = {pin:row.id, full:view.page.dataset.sheet === 'full',
        index:[...resultLink.closest('ol').children].indexOf(resultLink.parentElement),
        offset:resultLink.getBoundingClientRect().top - body.getBoundingClientRect().top,
        stack:view.stack?.map(item => item.id)};
      history.replaceState({...history.state, discovery:{...history.state.discovery, resultsReturn}}, '');
    }
    navigate(discoveryPinHref(row.id),false,{discovery:next});
  }
  discoveryPane('map');
  // Pressing the chosen pin once more opens its details, where the panel rests low.
  if (again && !phoneDesktop()) mapSheet('half','info');
  const title=view.page.querySelector(view.page.dataset.sheet==='peek'?'.mw-peek-text':'#discovery-record-heading');
  title?.focus({preventScroll:true});
}

function discoveryDirections(row,other) {
  const dx=other.x-row.x, dy=other.y-row.y;
  const directions=['N','NE','E','SE','S','SW','W','NW'];
  const distance=Math.hypot(dx,dy);
  return distance<.02?'Same spot':directions[discoveryHeading(dx,dy)]+' · about '+discoveryLength(distance);
}
const discoveryHeading=(dx,dy)=>Math.round((Math.atan2(dx,-dy)*180/Math.PI+360)%360/45)%8;

function discoveryNearestLandmark(row, maxDistance=Infinity) {
  let nearest=null, best=maxDistance**2;
  for (const candidate of discoveryRecords().landmarks) {
    if (candidate.id===row.id || candidate.name===row.name || discoveryLater(candidate)) continue;
    const distance=(row.x-candidate.x)**2+(row.y-candidate.y)**2;
    if (distance<best) { nearest=candidate; best=distance; }
  }
  return nearest;
}
function discoveryReference(row) {
  const nearest=discoveryNearestLandmark(row);
  if (!nearest) return '';
  const link='<a href="'+discoveryPinHref(nearest.id)+'" data-discovery="pin" data-pin="'+esc(nearest.id)+'">'+esc(discoveryName(nearest))+'</a>';
  const dx=row.x-nearest.x,dy=row.y-nearest.y,away=Math.hypot(dx,dy);
  const way=['north','north-east','east','south-east','south','south-west','west','north-west'][discoveryHeading(dx,dy)];
  return '<p class="discovery-reference"><strong>Nearest landmark</strong> '+(away<.02?'At ':'About '+discoveryLength(away)+' '+way+' of ')+link+(away<.02?'.':', in a straight line.')+'</p>';
}

function discoveryInspect([px,py]) {
  const g=discoveryGeometry(),spot=map3dLive()?map3dPoint([px,py]) || [NaN,NaN]:[(px-g.left)/g.scale,(py-g.top)/g.scale];
  const [x,y]=spot.map(value=>Number(value.toFixed(4)));
  if(!validDiscoveryPoint(x,y)) {notifyUser('Choose a spot on the map of Leonida.');return;}
  discoveryView.closeLegend?.();
  rememberDiscovery();
  navigate('#discover/point/'+x+'/'+y,false,{discovery:history.state?.discovery});
  const heading=discoveryView.page.querySelector('#discovery-coordinate-heading');
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:'nearest'});
}

function discoveryReportForm(missing) {
  return '<details class="map-report"><summary>'+ (missing?'Record a missing location':'Report a wrong pin')+'</summary>'+
    '<form class="map-report-form"><label>Observation<textarea name="note" required maxlength="1600" rows="3" placeholder="What did you find here?"></textarea></label>'+
    '<label>Gameplay photo (optional)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    '<p>Saves a file on your device with this position, your note and the photo if you add one. Nothing is sent.</p>'+
    '<button class="button" type="submit">Download field report</button><small role="status"></small></form></details>';
}

function discoverySurveyLink(point) {
  if(window.leonidaLoadScreens)return '<span hidden data-pending-report></span>';
  const report=surveyPointReport(point);
  return report ? '<a class="survey-map-link" href="'+surveyReportPath(report)+'">Reported here · '+esc(report.name)+'</a>' : '';
}
function nearbyLandmarkPhoto(point) {
  if (window.leonidaLoadScreens) return '<span hidden data-pending-landmark></span>';
  let nearest = null, distance = 300; // game units, measured directly between the two map positions
  for (const photo of hdPhotos) {
    if (photo.collection !== 'landmarks' || !storyPhotoShown(photo)) continue;
    const [x,y] = hdSurveyPoint(photo);
    const separation = Math.hypot(point.x-x, point.y-y)*32;
    if (separation < distance) { nearest = photo; distance = separation; }
  }
  if (!nearest) return '';
  const label = distance < 1 ? 'At this spot' : 'About ' + discoveryLength(distance/32) + ' away';
  return '<a class="nearby-landmark-photo" href="' + esc(hdImagePath(nearest)) + '" data-action="drawer-link">' +
    picture(hdFile(nearest,'thumb'), '', '', true) + '<span><small>Landmark photo nearby</small><strong>' +
    esc(nearest.title) + '</strong><small>' + label + '</small></span></a>';
}
async function exportDiscoveryReport(form) {
  const row=discoveryView.point || discoveryView.active,button=form.querySelector('button'),status=form.querySelector('[role=status]');
  const text=form.elements.note.value.trim();
  if(!row || !text){status.textContent='Say what you saw first.';return;}
  const report={edition:discoveryData.rev,pin:row.id || null,place:row.name ? discoveryName(row) : null,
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
  // A point and its coordinates never depend on an optional photo download.
  if (window.leonidaLoadScreens && (view.point || row)) {
    const target=view.point || row;
    window.leonidaLoadScreens().then(()=>{
      if(view!==discoveryView || target!==(view.point || view.active))return;
      // Attach only the optional media. Never reset an open report or its input.
      const photo=panel.querySelector('[data-pending-landmark]');
      if(photo)photo.outerHTML=nearbyLandmarkPhoto(target);
      const link=panel.querySelector('[data-pending-report]');
      if(link){
        link.outerHTML=discoverySurveyLink(target);
        mapWorkspaceSync();
      }
    },()=>{});
  }
  const shopping=view.page.querySelector('#shop-map-context');
  if (!discoveryRoute().style || !catalogWait(shopping, discoveryDetails)) shopping.innerHTML=styleMapCard(view);
  shopping.hidden=!shopping.firstElementChild;
  if (view.point) {
    const point=view.point, distance=row=>(row.x-point.x)**2+(row.y-point.y)**2;
    const nearest=discoveryRows().map(row=>({row,d:distance(row)})).sort((a,b)=>a.d-b.d).slice(0,5);
    panel.innerHTML='<section class="coordinate-result"><h2 id="discovery-coordinate-heading" tabindex="-1">Map point '+esc(point.x)+' / '+esc(point.y)+'</h2>' +
      discoverySurveyLink(point)+
      '<p>Game X / Y · '+discoveryNumber(point.x*32-16384)+' / '+discoveryNumber(16384-point.y*32)+'</p>'+
      '<div class="discovery-sources"><button type="button" data-discovery="recenter">Centre on this point</button><a data-discovery="copy" href="'+esc(location.hash)+'">Copy a link to this spot</a></div><h3>Closest pins</h3><ol>'+
      nearest.map(({row})=>'<li><a data-discovery="pin" data-pin="'+esc(row.id)+'" href="'+discoveryPinHref(row.id)+'">'+esc(discoveryName(row))+'</a> <small>'+discoveryDirections(point,row)+'</small></li>').join('')+'</ol>'+
      mapNearbyServices()+nearbyLandmarkPhoto(point)+discoveryReportForm(true)+'</section>';
    return;
  }
  if (!row) {
    const hold=matchMedia('(pointer:coarse)').matches ? 'Hold' : 'Right-click';
    panel.innerHTML='<p class="discovery-hint">Choose a pin to read about it. '+hold+' the map to look up any other spot.</p>'+mapNearestMarkup()+mapExplorationMarkup(view);
    return;
  }
  const direct=discoveryPinHref(row.id), later=discoveryLater(row), held=discoveryHeld(row), shown=discoveryShown(row);
  const nearby=later?[]:view.matches.filter(other=>discoveryPlaceKey(other.id)!==discoveryPlaceKey(row.id) && !discoveryLater(other) && discoveryLayer(other)===discoveryLayer(row) && !view.found.has(other.id)).
    sort((a,b)=>((a.x-row.x)**2+(a.y-row.y)**2)-((b.x-row.x)**2+(b.y-row.y)**2)).slice(0,3);
  const next=nearby[0];
  const guideLinks=later?[]:companionGuides.filter(g=>allowed(g,state) && g.encounter?.discoveryStops?.some(stop=>stop.id===row.id));
  const confidence=row.confidence==='press'?'From press coverage':row.confidence==='unverified'?'Reported by a player, not confirmed':'Reported by players';
  const sibling=discoveryPlacePeer(view,row);
  const type=sibling && !later && !discoveryLater(sibling) ? 'Landmark · Named place' : discoveryType(row);
  const evidencePin=visibleNotePin(row.id) || (!later && sibling && visibleNotePin(sibling.id));
  panel.innerHTML='<article class="discovery-record"><div class="discovery-record-title"><div><p class="discovery-brow">'+esc(type || 'Map pin')+'</p>'+
    '<h2 id="discovery-record-heading" tabindex="-1">'+esc(discoveryName(row))+'</h2></div></div>'+
    (!held && !later && typeof journeyPinLink==='function' ? journeyPinLink(row.id) : '')+(held?'':discoveryFoundMarkup(view,row))+
    (next && view.found.has(row.id)?'<a class="mw-next" href="'+discoveryPinHref(next.id)+'" data-discovery="pin" data-pin="'+esc(next.id)+'">'+phoneGlyph('pin')+
      '<span><small>Nearest unfound · '+esc(discoveryDirections(row,next))+'</small><strong>'+esc(discoveryName(next))+'</strong></span>'+phoneGlyph('chevron')+'</a>':'')+
    '<div class="discovery-sources"><button type="button" class="discovery-link" data-discovery="recenter">Centre on this pin</button>'+discoveryAddButton(row.id)+
    (!later && evidencePin?'<a href="#assistant/pin/'+esc(encodeURIComponent(evidencePin.id))+'">Ask Intel</a>':'')+
    '<a href="'+esc(direct)+'" data-discovery="copy">Copy pin link</a></div>'+
    '<p class="discovery-area">'+esc(discoveryArea(row) || 'Leonida')+' · '+confidence+'</p>'+
    (shown!==row?'<p class="discovery-clue">'+(later?'This one gives away something from later than where you are, so its details are hidden.':'The description of this one gives away something from later than where you are, so it is hidden.')+' <a href="#app/story">Change where you are in the story</a></p>':
    (row.counterpart?'<p class="discovery-reference"><strong>Real-life place</strong> '+esc(row.counterpart)+(Number.isFinite(row.latitude)?'<br>'+esc(row.latitude)+'°, '+esc(row.longitude)+'°':'')+'</p>':'')+
    (row.service?'<p><strong>Service</strong> '+esc(row.service)+'</p>':'')+
    (row.description?'<p class="discovery-clue">'+esc(row.description)+'</p>':'')+
    (row.confidence==='unverified' && row.kind==='safehouse'?'<p class="discovery-hint">Unverified: no garage guide we have read lists this one.</p>':''))+
    (guideLinks.length?'<div class="discovery-related">'+guideLinks.map(g=>'<a href="#guides/guide/'+esc(g.id)+'">'+esc(g.title)+' ↗</a>').join('')+'</div>':'')+
    (shown.shot?'<div class="discovery-media"><button type="button" class="discovery-link" data-discovery="photo">Show the photo</button><div class="discovery-photo"></div></div>':'')+
    (later?'':mapNearbyServices())+(held?'':discoveryReference(row)+nearbyLandmarkPhoto(row))+
    (evidencePin?.id===row.id?privatePinEditor(row):'')+
    (sibling && !later && visibleNotePin(sibling.id) && (evidencePin?.id!==row.id || privatePinText(sibling.id))?'<a class="discovery-link" data-discovery="pin" data-pin="'+esc(sibling.id)+'" href="'+discoveryPinHref(sibling.id)+'">Open private note on the '+esc(discoveryType(sibling).toLowerCase())+' record</a>':'')+
    discoveryReportForm(false)+
    (nearby.length?'<details class="discovery-near"><summary>Closest ones you have not found</summary><ul>'+nearby.map(other=>'<li><a href="'+discoveryPinHref(other.id)+'" data-discovery="pin" data-pin="'+esc(other.id)+'">'+esc(discoveryName(other))+'</a><small>'+discoveryDirections(row,other)+'</small></li>').join('')+'</ul></details>':'')+
    '<details class="map-coordinates"><summary>Coordinates</summary><div class="discovery-facts"><span><small>Map X / Y</small>'+row.x+' / '+row.y+'</span>'+
    '<span><small>Game X / Y</small>'+discoveryNumber(row.x*32-16384)+' / '+discoveryNumber(16384-row.y*32)+'</span></div>'+
    '<p>Worked out from the map position. Distances on this page take one game unit as about a metre.</p></details>'+
    '<p class="discovery-attribution">Positions are reported by players, not published by the game. Check them in the game.</p></article>';
  // The pin's own picture opens with the panel; it used to wait behind the button.
  if (discoveryThumbOk(row)) discoveryShowCapture(row, panel.querySelector('[data-discovery=photo]'), true);
}

// The main thing to do with a pin, so it is the width of the panel and says how the set is going. It is a checkbox
// underneath: it has two states and keeps the name "Found" for assistive technology.
function discoveryFoundCount(view,layer) {
  const rows=discoveryRows().filter(row=>discoveryLayer(row)===layer);
  return rows.filter(row=>view.found.has(row.id)).length.toLocaleString('en-GB')+' of '+rows.length.toLocaleString('en-GB')+' '+discoverySetName(layer);
}
function discoveryFoundMarkup(view,row) {
  const found=view.found.has(row.id);
  return '<label class="discovery-found map-found"><input type="checkbox" data-discovery="found" aria-label="Found" aria-describedby="map-found-count" '+(found?'checked':'')+'>'+
    '<span class="map-found-face" aria-hidden="true"><i>'+(found?phoneGlyph('check'):'')+'</i><b>'+(found?'Found':'Mark as found')+'</b>'+(found?'<small>Tap to undo</small>':'')+'</span></label>'+
    '<p class="map-found-count" id="map-found-count">'+esc(discoveryFoundCount(view,discoveryLayer(row)))+' found</p>';
}
function discoverySetFound(id,found) {
  const previous=state.discoveryFound,next=new Set(Array.isArray(previous)?previous:[]);
  const key = discoveryPlaceKey(id);
  for (const [alias, mainId] of discoveryPlacePairs) if (mainId === key) next.delete(alias);
  if(found) next.add(key); else next.delete(key);
  state.discoveryFound=[...next];
  if(save()) return true;
  state.discoveryFound=previous;notifyUser('Could not save this on this device.');
  return false;
}
// Loads a pin's capture into its panel. `quiet` is the automatic load: if the picture cannot be fetched the button
// simply comes back, with no error line under every pin when the device is offline.
function discoveryShowCapture(row, button, quiet) {
  const area=button?.parentElement?.querySelector('.discovery-photo');
  if (!area || !row?.shot || discoveryTextLater(row)) return;
  const wrapper=document.createElement('button');
  wrapper.type='button'; wrapper.disabled=true;
  const img=new Image(); img.alt=row.name; img.decoding='async';
  const caption=document.createElement('small');caption.textContent='Loading the photo…';
  img.onerror=()=>{
    if (quiet) wrapper.remove(); else { wrapper.replaceWith(caption);caption.textContent='This photo could not load.'; }
    button.hidden=false;
  };
  img.onload=()=>{caption.textContent='Enlarge photo';wrapper.disabled=false;};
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
  const trail=activeDiscoveryTrail(), index=trail?discoveryStopIds(trail.stops).findIndex(stop=>discoveryPlaceKey(stop)===discoveryPlaceKey(id)):-1;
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
  // A run being planned is drawn instead of the saved itinerary, so asking for one puts the run away.
  if (persistDiscoveryBook({...state.discoveryTrails,active:id})) {mapRunAside(discoveryView);discoveryRefresh();}
}
function discoveryEditTrail(changes) {
  const trail=activeDiscoveryTrail();
  if (!trail) return false;
  return persistDiscoveryBook({...state.discoveryTrails,
    routes:state.discoveryTrails.routes.map(item=>item.id===trail.id ? {...item,...changes} : item)});
}
function discoveryTrailList(trail,editable) {
  const {byId}=discoveryRecords();
  const stops=discoveryStopIds(trail.stops);
  const control=(action,label,symbol,id,disabled)=>'<button type="button" data-discovery="trail-'+action+
    '" data-pin="'+esc(id)+'" aria-label="'+esc(label)+'"'+(disabled?' disabled':'')+'>'+symbol+'</button>';
  return '<ol class="discovery-trail-list">'+stops.map((id,i)=>{
    const row=byId.get(id);
    return '<li><span class="discovery-step">'+(i+1)+'</span><a href="'+discoveryPinHref(id)+'" data-discovery="pin" data-pin="'+esc(id)+'">'+esc(discoveryName(row))+'</a>'+
      (editable?'<span class="discovery-step-actions">'+
        control('up','Move '+discoveryName(row)+' earlier','↑',id,i===0)+
        control('down','Move '+discoveryName(row)+' later','↓',id,i===stops.length-1)+
        control('remove','Remove '+discoveryName(row)+' from itinerary','×',id,false)+'</span>':'')+'</li>';
  }).join('')+'</ol>';
}
function discoveryOwnJourney(issued) {
  if(!issued || typeof journeyCurrent!=='function' || typeof visionTrail!=='function')return false;
  const local=visionTrail(journeyCurrent());
  return !!local && issued.name===local.name && issued.stops.length===local.stops.length &&
    issued.stops.every((id,i)=>id===local.stops[i]);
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
    const own=discoveryOwnJourney(issued);
    holder.innerHTML='<div class="discovery-trail-preview">'+(own?
      '<h2>Journey preview</h2><a class="journey-back" href="#assistant/journey">'+phoneGlyph('routes')+' Edit journey</a>':
      '<p class="discovery-brow">Shared itinerary</p><h2>'+esc(issued.name)+'</h2>')+
      '<p class="discovery-trail-note">The line joins the stops in order. It does not follow roads.</p>'+discoveryTrailList(issued,false)+'<button type="button" class="button primary" data-discovery="trail-import">Save to this playthrough</button></div>';
    return;
  }
  const wasOpen=holder.querySelector('details')?.open;
  const route=activeDiscoveryTrail(),total=book.routes.length;
  holder.innerHTML='<details class="discovery-trail-book"'+(wasOpen?' open':'')+'><summary>My itineraries <small>'+
    (route?esc(route.name)+' · '+discoveryStopIds(route.stops).length+' stops':total+' saved')+'</small></summary><div class="discovery-trail-inside">'+
    (total?'<label for="discovery-trail-select">Saved itinerary</label><select id="discovery-trail-select">'+book.routes.map(r=>
      '<option value="'+esc(r.id)+'"'+(r.id===book.active?' selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select>':'')+
    (route?'<form data-trail-form="rename"><label>Itinerary name<input required maxlength="64" name="name" value="'+esc(route.name)+'"></label><button type="submit">Rename</button></form>'+
      (route.stops.length?journeyShortenButton(route)+discoveryTrailList(route,true)+'<div class="discovery-trail-actions"><button class="discovery-link" type="button" data-discovery="trail-fit">Fit itinerary on map</button>'+(mapCanFly()?'<button class="discovery-link" type="button" data-mw-run="fly-trail">Fly the itinerary</button>':'')+
        '<a class="discovery-link" data-discovery="copy" href="'+esc(discoveryTrailHash(route))+'">Copy itinerary link</a></div>'+
        '<a class="button" href="'+fieldRoutePath(route)+'">Follow itinerary</a> <a class="button" href="#app/second/route">Open in Second Screen</a>'+routeStreetControls()+'<p class="discovery-trail-note">The line joins the stops in order. It does not follow roads. The link shares the name and the stops.</p>':'<p class="discovery-trail-note">Choose a map pin and select Add to itinerary.</p>'):'')+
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
    const identity=stops=>discoveryStopIds(stops).map(discoveryPlaceKey).join(',');
    const signature=identity(shared.stops);
    const prior=book.routes.find(r=>r.name===shared.name && identity(r.stops)===signature);
    const done=prior?persistDiscoveryBook({...book,active:prior.id}):discoveryCreateTrail(shared.name,shared.stops);
    if (!done) return;
    view.previewTrail=null;view.invalidTrail=false;
    history.replaceState({...history.state},'','#discover');
    const note=prior?'This itinerary is already saved.':'Itinerary saved to this playthrough.',run=view.run;
    if(run)mapRunClose(view,note+' Run closed.',true);
    rememberDiscovery();discoveryRefresh();discoveryTrailAction('trail-open',target);
    if(!run)notifyUser(note);
    return;
  }
  if (cmd==='trail-add') {
    const id=view.active?.id;if(!id)return;
    if (trail && trail.stops.length>=discoveryTrailLimit) {notifyUser('This itinerary holds up to '+discoveryTrailLimit+' stops.');return;}
    if (trail?.stops.some(stop=>discoveryPlaceKey(stop)===discoveryPlaceKey(id))) return;
    const added=trail?discoveryEditTrail({stops:[...trail.stops,id]}):discoveryCreateTrail('Field itinerary',[id]);
    if(added){discoveryRefresh();notifyUser('Stop added to '+activeDiscoveryTrail().name+'.');view.page.querySelector('[data-discovery=trail-open]')?.focus({preventScroll:true});}
    return;
  }
  if (!trail) return;
  const order=discoveryStopIds(trail.stops);
  if(cmd==='trail-shorten'){
    const shorter=journeyShorten(trail);
    if(!shorter || view.previewTrail)return;
    const title=Array.from(trail.name).slice(0,25).join('')+' · Shorter';
    if(discoveryCreateTrail(title,shorter.stops)){
      mapRunAside(view);discoveryRefresh();discoveryTrailAction('trail-open',target);
      notifyUser('Shorter copy saved. Your original is still in My itineraries.');
    }
    return;
  }
  if(cmd==='trail-download'){saveRouteStreets({...trail,stops:order},target,view);return;}
  if (cmd==='trail-fit') {mapRunAside(view);discoveryFit(order.map(id=>view.source.byId.get(id)));view.canvas.focus({preventScroll:true});return;}
  const id=target.dataset.pin,idx=order.indexOf(id);if(idx<0)return;
  if(cmd==='trail-remove') order.splice(idx,1);
  else {
    const dest=cmd==='trail-up'?idx-1:idx+1;
    if(!['trail-up','trail-down'].includes(cmd)||dest<0||dest>=order.length)return;
    [order[idx],order[dest]]=[order[dest],order[idx]];
  }
  // Only explicit edits change the saved order. Move both historical IDs with their one stop.
  const stops=order.flatMap(stop=>trail.stops.filter(raw=>discoveryPlaceKey(raw)===discoveryPlaceKey(stop)));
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
      const existing=discoveryFoundIds(prior);
      state.discoveryFound=[...prior,...[...discoveryFoundIds(view.sharedChecklist)].filter(id=>!existing.has(id))];
      if(!save()){state.discoveryFound=prior;notifyUser('Could not save this checklist.');break;}
      view.sharedChecklist=undefined;history.replaceState(history.state,'','#discover');
      discoveryRefresh();notifyUser('Map finds added to this playthrough.');break;
    }
    case 'recenter': {
      const spot = view.point || view.active;
      if (!spot) break;
      map3dStopTour(); discoveryStopMotion();
      view.fitRows = null;
      view.x = spot.x; view.y = spot.y;
      if (!phoneDesktop()) mapSheet('peek','info');
      discoveryCameraChanged();
      view.canvas.focus({preventScroll:true});
      discoverySaySoon();
      break;
    }
    case 'pin': {
      const nearby=target.closest('.map-nearby');
      if (nearby) history.replaceState({...history.state,nearbyReturn:{origin:location.hash, type:nearby.querySelector('select').value,
        pin:target.dataset.pin, full:view.page.dataset.sheet==='full'}},'');
      discoverySelect(view.source.byId.get(target.dataset.pin), target.closest('.discovery-result'));
      break;
    }
    case 'found': {
      const id=view.active.id,found=target.checked,layer=discoveryLayer(view.active);
      const saved=discoverySetFound(id,found);
      discoveryRefresh(); view.page.querySelector('[data-discovery=found]')?.focus({preventScroll:true});
      if(saved) notifyUser((found?'Found. ':'No longer marked as found. ')+discoveryFoundCount(view,layer)+'.',()=>{
        if(discoverySetFound(id,!found) && discoveryView) discoveryRefresh();
      });
      // On a phone the notice would lie over the folded panel, the place's name and its Found button: it sits just above
      // the panel instead, near the thumb that tapped, and clear of the map's search and filters.
      const sheet=view.page.querySelector('.mw-sheet'),toast=document.querySelector('#toast');
      if(saved && toast && sheet && !phoneDesktop()) toast.style.bottom=Math.round(innerHeight-sheet.getBoundingClientRect().top+10)+'px';
      break;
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

function discoveryGeometry(zoom=discoveryView.zoom) {
  const {canvas,x,y}=discoveryView;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  // The camera centres on the part of the canvas that panels do not cover.
  const pad=mapFocusPad(),fw=Math.max(80,w-pad.left-pad.right),fh=Math.max(80,h-pad.top-pad.bottom);
  // Reserve the filter strip in the desktop overview. The moving phone sheet must never rescale the map.
  const scale=Math.min(w/discoveryWorld.w,(phoneDesktop()?fh:h)/discoveryWorld.h)*zoom;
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
  discoveryView.fitRows=null;
  if(map3dLive()) return map3dZoom(factor,pixel);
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
  const finish=map3d.settle;
  if(finish){map3d.settle=null;finish();}
}
// Eased zoom about a screen point, for buttons, keys and double taps.
function discoveryZoomTo(factor, pixel, ms=240) {
  map3dStopTour();discoveryStopMotion();
  if(map3dLive()) return map3dZoomTo(factor,pixel,ms);
  const v=discoveryView,g=discoveryGeometry();if(!g.scale)return;
  v.fitRows=null;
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
// Where the flat map shows every row. `clear` is for a run: each stop is also kept from under the chips and the buttons.
function discoveryFitTarget(rows,clear) {
  if(clear) return map3dFitTarget(rows,0,0,true);
  const {fw:w,fh:h,scale}=discoveryGeometry(),xs=rows.map(r=>r.x),ys=rows.map(r=>r.y);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  return {x:(left+right)/2,y:(top+bottom)/2,zoom:clamp(Math.min(w*.82/Math.max(1,right-left),h*.82/Math.max(1,bottom-top))/(scale/discoveryView.zoom),.75,64)};
}
function discoveryFit(rows,clear) {
  const v=discoveryView;
  if(clear===undefined && discoveryOwnJourney(v.previewTrail))clear=true;
  if (!discoveryGeometry().scale) {
    // The phone's results pane hides the canvas until the player switches back to Map.
    v.pendingFit=rows;
    return;
  }
  v.pendingFit=null;
  map3dStopTour();discoveryStopMotion();
  if(map3dLive()) return map3dFit(rows,0,clear);
  // If the map is on its way into a remembered 3D view, that view fits the same rows its own way.
  v.fitRows=rows;
  const to=rows.length?clear?mapPadAhead(()=>discoveryFitTarget(rows,true)):discoveryFitTarget(rows):discoveryDefaults();
  v.x=to.x;v.y=to.y;v.zoom=to.zoom;
  discoveryCameraChanged();
}
function discoveryPixel(event) {
  const rect=discoveryView.canvas.getBoundingClientRect();return [event.clientX-rect.left,event.clientY-rect.top];
}
// A finger held still for 600 ms opens the spot under it (REL27-04). Two things decide "still". The finger has not left
// a small circle round where it came down: 8 px for a finger or a pen, the usual touch slop, and 4 px for a mouse; the
// same distance starts a drag, and a touch that has dragged can never become a hold. And the page has heard all of the
// finger's movements: a browser hands those over with the next frame, so where a frame takes a second (software
// graphics) the 600 ms used to be up before the first movement of a slow drag had arrived, and the drag opened Map
// point. So when the time is up the answer waits for one frame, which brings the movements with it.
const discoverySlop=e=>e.pointerType==='mouse'?4:8;
const discoveryHoldMs=600;
function discoveryHoldOff(v) {
  clearTimeout(v.pressTimer);v.pressTimer=0;
  cancelAnimationFrame(v.pressFrame);v.pressFrame=0;
}
function discoveryHold(e,finger) {
  const v=discoveryView;
  discoveryHoldOff(v);
  if(e.pointerType!=='touch' || v.pointers.size!==1) return;
  v.pressTimer=setTimeout(()=>{
    v.pressFrame=requestAnimationFrame(()=>{
      v.pressFrame=0;
      if(discoveryView!==v || v.pointers.size!==1 || v.pointers.get(e.pointerId)!==finger || finger.drag) return;
      finger.drag=true;discoveryInspect(finger.start);
    });
  },discoveryHoldMs);
}
function discoveryDown(e) {
  if(e.button===0||e.button===2&&map3dLive()) discoveryStopMotion();
  if(map3dLive()) return map3dDown(e);
  if(e.button!==0) return;
  discoveryView.fitRows=null;
  discoveryStopMotion();
  const v=discoveryView,p=discoveryPixel(e);v.canvas.setPointerCapture(e.pointerId);
  const finger={p,start:p,drag:false,slop:discoverySlop(e),trace:[[e.timeStamp,p[0],p[1]]]};
  v.pointers.set(e.pointerId,finger);
  discoveryHold(e,finger);
  if(v.pointers.size>1) for(const finger of v.pointers.values()) finger.drag=true;
}
function discoveryMove(e) {
  if(map3dLive()) return map3dMove(e);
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
    if(!f.drag && Math.hypot(p[0]-f.start[0],p[1]-f.start[1])<f.slop) return;
    discoveryHoldOff(v);
    const origin=f.drag ? before : f.start;f.drag=true;
    v.x-=(p[0]-origin[0])/g.scale; v.y-=(p[1]-origin[1])/g.scale;
    f.trace.push([e.timeStamp,p[0],p[1]]);
    while(f.trace.length>2 && e.timeStamp-f.trace[0][0]>90) f.trace.shift();
  }
  discoveryCameraChanged();
}
function discoveryUp(e) {
  const v=discoveryView,f=v.pointers.get(e.pointerId);if(!f) return;
  // Under load pointerup can be delivered ahead of the timer or its animation frame.
  // The release supplies the final coordinates. A drag or second finger has already cancelled the hold.
  if((v.pressTimer || v.pressFrame) && !f.drag && e.pointerType==='touch' && v.pointers.size===1 && e.timeStamp-f.trace[0][0]>=discoveryHoldMs) {
    const [x,y]=discoveryPixel(e);
    if(Math.hypot(x-f.start[0],y-f.start[1])<f.slop) {
      discoveryHoldOff(v);
      v.pointers.delete(e.pointerId);
      discoveryInspect(f.start);
      return;
    }
  }
  if(map3dLive()) return map3dUp(e);
  discoveryHoldOff(v);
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
// The keys are the screen reader's drag: arrows move the map, plus and minus zoom, Home shows everything, Enter looks up
// the centre. A picture that has moved says nothing, so a moment after the last key the new place is put into words in
// a quiet live region: what is nearest the centre, which way and how far, and how many of the results are in view.
// Names go through discoveryName(), so a place the story setting holds back is not named here either.
function discoverySaid() {
  const v=discoveryView,rows=v.matches;
  let nearest=null,best=Infinity;
  for(const row of rows){const d=Math.hypot(row.x-v.x,row.y-v.y);if(d<best){best=d;nearest=row;}}
  const seen=new Set(v.hits.flatMap(hit=>hit.rows)).size;
  if(!nearest) return 'No results on the map. The centre is at '+Math.round(v.x)+', '+Math.round(v.y)+'.';
  const way=['north','north-east','east','south-east','south','south-west','west','north-west'][discoveryHeading(v.x-nearest.x,v.y-nearest.y)];
  const area=discoveryArea(nearest);
  return 'Centre of the map: '+(best<.02?'at ':'about '+discoveryLength(best)+' '+way+' of ')+discoveryName(nearest)+(area?', '+area:'')+'. '+
    seen.toLocaleString('en-GB')+' of '+rows.length.toLocaleString('en-GB')+' '+(rows.length===1?'result':'results')+' in view.';
}
function discoverySaySoon() {
  const v=discoveryView;
  clearTimeout(v.sayTimer);
  v.sayTimer=setTimeout(()=>{
    if(discoveryView!==v) return;
    // Not while it is still moving or waiting to be drawn: the count of what is in view comes from the last picture.
    if(v.motion || v.frame) return discoverySaySoon();
    const said=v.page.querySelector('#discovery-said'),text=discoverySaid();
    if(said) said.textContent=said.textContent===text?text+'\u00a0':text;
  },700);
}
function discoveryKey(e) {
  if(map3d.settle) discoveryStopMotion();
  if(map3dLive() && map3dKey(e)) {e.preventDefault();discoverySaySoon();return;}
  const v=discoveryView,g=discoveryGeometry(),step=(e.shiftKey?140:50)/g.scale;
  switch(e.key) {
    case 'ArrowLeft':v.x-=step;break;case 'ArrowRight':v.x+=step;break;
    case 'ArrowUp':v.y-=step;break;case 'ArrowDown':v.y+=step;break;
    case '+':case '=':discoveryZoomTo(1.8);e.preventDefault();discoverySaySoon();return;case '-':discoveryZoomTo(1/1.8);e.preventDefault();discoverySaySoon();return;
    case 'Enter':discoveryInspect([g.cx,g.cy]);e.preventDefault();return;
    case 'Home':discoveryFit(v.matches);break;default:return;
  }
  e.preventDefault();discoveryCameraChanged();discoverySaySoon();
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
// Vector ground (the Field atlas, the lines of Streets) is drawn once into pictures, "boards", and a drag moves those.
// Stroking every road again for each frame took over a second where graphics are drawn in software (B28-06). The boards
// are software canvases on purpose: those draw the same paths some twenty times faster there, and the time can be measured.
// `view.ground` keeps them between frames: `set` is the one in use, `old` the last whole one, stretched until `set` is
// ready, and `island` a coarse picture of everything, for ground that neither covers (the Field atlas has the overview).
const groundBoardMost=512;
function emptyBoards(set) {
  for(const board of set?.boards.values() || [])board.width=0;
}
// Gives the memory back at once; a canvas that is only let go of can keep it for a long time.
function dropGround(view) {
  const ground=view.ground;if(!ground)return;
  emptyBoards(ground.set);emptyBoards(ground.old);
  if(ground.island)ground.island.width=0;
  view.ground=null;
}
function drawGroundBoards(ctx,g,view,look,{has,ready,paint,island,strips=0,strip,uncached},repaint,time=6) {
  const dpr=ctx.getTransform().a,tile=discoveryData.tile,now=performance.now(),kind=look+' '+dpr;
  if(view.ground?.kind!==kind)dropGround(view);
  const ground=view.ground ||= {kind};
  if(ground.scale!==g.scale){ground.scale=g.scale;ground.since=now;}
  // While the zoom is changing, what is there is stretched and nothing is drawn. Once it rests, draw at the new scale.
  // A cold pinch has no board yet. Keep the overview under the pins until the scale settles
  // instead of stroking a board that the next frame immediately has to stretch or discard.
  const fresh=ground.set?.scale!==g.scale,zooming=fresh && (ground.old || ground.set?.boards.size || uncached) && now-ground.since<80;
  if(fresh && !zooming) {
    if(ground.set?.whole){emptyBoards(ground.old);ground.old=ground.set;}else emptyBoards(ground.set);
    ground.set={scale:g.scale,boards:new Map(),whole:false,size:tile/2**Math.max(0,Math.ceil(Math.log2(tile*g.scale*dpr/groundBoardMost)))};
  }
  // Edges fall on whole pixels, so boards meet without a seam and are not resampled at their own scale.
  const unit=g.scale*dpr,ox=Math.round(g.left*dpr),oy=Math.round(g.top*dpr),edge=n=>Math.round(n*unit);
  const box=(x,y,s)=>[ox+edge(x),oy+edge(y),edge(x+s)-edge(x),edge(y+s)-edge(y)];
  const inView=(x,y,s)=>ox+edge(x+s)>0 && oy+edge(y+s)>0 && ox+edge(x)<g.w*dpr && oy+edge(y)<g.h*dpr;
  const cells=(size,each)=>{
    for(let x=Math.floor(-g.left/g.scale/size)*size;x<=(g.w-g.left)/g.scale;x+=size)
      for(let y=Math.floor(-g.top/g.scale/size)*size;y<=(g.h-g.top)/g.scale;y+=size) {
        const tx=Math.floor(x/tile)*tile,ty=Math.floor(y/tile)*tile;
        if(inView(x,y,size) && has(tx,ty))each(x,y,tx,ty);
      }
  };
  // Draws kept pictures and closes off what they cover: the lines of Streets are see-through and must not lie twice.
  const placeAll=kept=>{
    if(!kept)return;
    ctx.beginPath();ctx.rect(0,0,ctx.canvas.width,ctx.canvas.height);
    for(const [key,board] of kept.boards) {
      const [x,y]=key.split(',').map(Number);
      if(inView(x,y,kept.size)){ctx.drawImage(board,...box(x,y,kept.size));ctx.rect(...box(x,y,kept.size));}
    }
    ctx.clip('evenodd');
  };
  const placeBehind=()=>{
    placeAll(ground.old);
    const {x,y,w,h}=discoveryWorld;
    if(island && !strips)ground.island ||= island();
    // Close in, the coarse roads of Streets would be thick blurred bands; the map beneath shows the roads faintly instead.
    if(ground.island && !(strips && w*g.scale>8*ground.island.width))ctx.drawImage(ground.island,ox+x*unit,oy+y*unit,w*unit,h*unit);
  };
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingQuality='medium';
  if(zooming) {
    // Parsing SVG paths also costs main-thread time, even when the fetch is asynchronous.
    // During zoom warm only the nearest missing tile per interval. At rest all visible cells
    // are considered again, including tiles the camera swept past on a brief reversal.
    if(!uncached)cells(tile,(x,y)=>ready(x,y));
    else if(now>=(ground.nextTile || 0)){
      let nearest=Infinity,tx,ty;
      cells(tile,(x,y)=>{
        if(!uncached(x,y))return;
        const d=Math.hypot(g.left+(x+tile/2)*g.scale-g.cx,g.top+(y+tile/2)*g.scale-g.cy);
        if(d<nearest){nearest=d;tx=x;ty=y;}
      });
      if(tx!==undefined){ground.nextTile=now+100;ready(tx,ty);}
    }
    placeAll(ground.set);placeBehind();ctx.restore();repaint();return;
  }
  ground.nextTile=0;
  const {set}=ground,{size,boards}=set,seen=new Set(),missing=[];
  cells(size,(x,y,tx,ty)=>{
    const key=x+','+y,board=boards.get(key);seen.add(key);
    if(!board){missing.push([x,y,tx,ty,key]);return;}
    ctx.drawImage(board,...box(x,y,size));boards.delete(key);boards.set(key,board); // the last used go last
  });
  const far=([x,y])=>Math.hypot(g.left+(x+size/2)*g.scale-g.w/2,g.top+(y+size/2)*g.scale-g.h/2);
  const gaps=[];let whole=true,more=false,drawn=0;
  for(const cell of missing.sort((a,b)=>far(a)-far(b))) {
    const [x,y,tx,ty,key]=cell,state=ready(tx,ty);
    if(state!=='ready'){gaps.push(cell);if(state==='waiting')whole=false;continue;}
    if(drawn && performance.now()-now>time){gaps.push(cell);whole=false;more=true;continue;}
    const board=document.createElement('canvas'),place=box(x,y,size),w=size*g.scale;
    board.width=place[2];board.height=place[3];
    const c=board.getContext('2d',{willReadFrequently:true});
    if(!c){gaps.push(cell);continue;} // out of memory: what lies behind stays in view
    c.setTransform(board.width/w,0,0,board.height/w,0,0);
    paint(c,{scale:g.scale,left:-x*g.scale,top:-y*g.scale,w,h:w},tx,ty);
    // Placed at once: the browser does the drawing when the picture is first used, so this keeps it inside the time.
    boards.set(key,board);ctx.drawImage(board,...place);drawn++;
  }
  if(gaps.length) {
    ctx.beginPath();
    for(const [x,y] of gaps)ctx.rect(...box(x,y,size));
    ctx.clip();placeBehind();
  }
  ctx.restore();
  if(whole){set.whole=true;emptyBoards(ground.old);ground.old=null;}
  // A coarse picture that takes long to draw is made a strip at a time, once the map rests and all in view is drawn.
  const at=ox+','+oy,resting=ground.at===at;ground.at=at;
  if(whole && (ground.strips || 0)<strips && (ground.island ||= island())) {
    if(resting && !drawn)strip(ground.island,ground.strips=(ground.strips || 0)+1);
    more=true;
  }
  if(more)repaint();
  // Boards just out of view are kept for the way back, up to half as many as are in view.
  for(const [key,board] of boards) {
    if(boards.size<=seen.size*1.5+2)break;
    if(!seen.has(key)){board.width=0;boards.delete(key);}
  }
}
function drawFieldAtlasTiles(ctx,g,imageFor,repaint,gameColours,view,time) {
  if(!gameColours && g.scale<=1.25) {dropGround(view);return;}
  const step=discoveryData.tile;
  // The first pinch can uncover dozens of SVGs at once. Spread their parsing over several frames.
  // Each new tile requests another paint when ready. Cached tiles and pin previews need no delay.
  let requests=0;
  const spreading=view===discoveryView && !gameColours && !view.still && typeof Path2D==='function';
  drawGroundBoards(ctx,g,view,gameColours?'game':fieldVectorStyle(view.theme)?view.theme:'field',{
    has:(x,y)=>discoveryTileSet.has(x+'-'+y),
    uncached:spreading && ((x,y)=>!fieldGeometryCache.has(x+'-'+y)),
    ready:(x,y)=>{
      const name=x+'-'+y;
      if(fieldGeometryCache.get(name)?.layers)return 'ready';
      if(spreading && !fieldGeometryCache.has(name) && ++requests>2)return 'waiting';
      // Asks for the tile. It draws nothing until the tile is here, and says no if it cannot be had.
      if(paintFieldTile(null,name,x,y,step,g,repaint,gameColours))return 'waiting';
      const image=imageFor(name+'.svg');
      return !image.complete?'waiting':image.naturalWidth?'ready':'failed';
    },
    paint:(c,at,x,y)=>{
      // Without its lines, the tile's own picture goes on the board.
      if(!paintFieldTile(c,x+'-'+y,x,y,step,at,repaint,gameColours,view.theme))
        c.drawImage(imageFor(x+'-'+y+'.svg'),at.left+x*at.scale,at.top+y*at.scale,step*at.scale,step*at.scale);
    },
    island:gameColours && (()=>{const overview=imageFor('overview.webp');return overview.naturalWidth?fieldGamePicture(overview):null;})
  },repaint,time);
}

// Districts name an area. At overview scale a short offset can keep their names clear of the clustered pins.
const districtOffsets=[[0,0],[0,-15],[0,15],[0,-23],[0,23],[-18,0],[18,0],[-18,-18],[18,-18],[-18,18],[18,18],[0,-32],[0,32]];
function drawDiscoveryLabels(c,g,active,showRoutes,showPlaces,preview=false,boxes=[]) {
  c.save();c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  const px=x=>g.left+x*g.scale,py=y=>g.top+y*g.scale;
  if(preview && active)boxes.push([px(active.x)-17,py(active.y)-41,px(active.x)+17,py(active.y)+6]);
  function label(name,x,y,kind){
    if(x<0 || y<0 || x>g.w || y>g.h)return;
    const shield=kind==='route',place=kind==='place';
    const air=place && !preview ? 5 : 0;
    c.font=shield?'700 11px system-ui':place?'550 12px system-ui':'750 11px system-ui';
    const half=c.measureText(name).width/2+4;
    // Try just above or below a cluster before dropping a district name. Route shields stay on their roads.
    // At street level allow the marker's radius (up to 15px) plus half a line of text.
    const offsets=place?[[0,24],[0,-24],[half+16,0],[-half-16,0],[0,36],[0,-36]]:shield || preview?[[0,0]]:districtOffsets;
    let box,cy;
    for(const [dx,dy] of offsets) {
      cy=y+dy;
      const left=x+dx-half, right=x+dx+half, top=cy-8, bottom=cy+8;
      if(left<3 || top<3 || right>g.w-3 || bottom>g.h-3 ||
        boxes.some(b=>left-air<b[2] && right+air>b[0] && top-air<b[3] && bottom+air>b[1]))continue;
      box=[left,top,right,bottom];
      x+=dx;
      break;
    }
    if(!box)return;
    boxes.push(box);
    if(shield){
      c.fillStyle='#27383d';c.strokeStyle='#e5c690';c.lineWidth=1;
      c.beginPath();c.roundRect(box[0],cy-7,2*half,14,3);c.fill();c.stroke();
    }else{
      c.lineWidth=3.5;c.strokeStyle='#10202a';c.strokeText(name,x,cy);
      if(place && preview){
        c.beginPath();c.arc(x,y,2.5,0,2*Math.PI);c.fillStyle='#e4dec7';c.fill();c.lineWidth=1;c.stroke();
      }
    }
    c.fillStyle=shield?'#ffdfab':place?'#dee6dc':'#f6f0e4';c.fillText(name,x,cy);
    return true;
  }
  if(showRoutes)for(const [name,x,y] of discoveryData.routes)label(name,px(x),py(y),'route');
  const shares=!preview && discoveryView?.shade && mapExploration();
  for(const [name,x,y] of discoveryData.districts){
    const share=shares && shares.find(entry=>entry.name===name);
    label(name.toUpperCase()+(share?'  '+mapShareText(share):''),px(x),py(y),'district');
  }
  if(showPlaces){
    const cells=discoveryRecords().landmarkCells,visible=[];
    const minX=Math.floor(-g.left/g.scale/32),minY=Math.floor(-g.top/g.scale/32);
    const maxX=Math.floor((g.w-g.left)/g.scale/32),maxY=Math.floor((g.h-g.top)/g.scale/32);
    for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++)
      for(const place of cells.get(x+','+y)||[])if(place!==active && place.name!==active?.name && !discoveryHeld(place))visible.push(place);
    const distance=p=>Math.hypot(px(p.x)-g.w/2,py(p.y)-g.h/2);
    visible.sort((a,b)=>distance(a)-distance(b));
    const printed=new Map();
    for(const place of visible){
      const name=discoveryName(place),x=px(place.x),y=py(place.y),near=printed.get(name);
      if(near?.some(p=>Math.hypot(p.x-x,p.y-y)<200))continue;
      if(label(name,x,y,'place')){
        if(near)near.push({x,y});else printed.set(name,[{x,y}]);
      }
    }
  }
  c.restore();
}

function mapPixelRatio(width,height) {
  return Math.min(window.devicePixelRatio || 1,Math.sqrt(8_000_000/Math.max(1,width*height)));
}
function drawDiscoveryRaster(view,ctx,g,dpr,requestPaint,sharp) {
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
  // The overview fills gaps while a zoomed-in tile is decoding.
  const levels=edition?(g.scale*dpr*step>edition.sizes.screen[0]*256/edition.dimensions[0]?[level]:[]):[...new Set([-2,level])];
  if(edition){
    const [ox,oy]=edition.tileOrigin;
    ctx.imageSmoothingQuality=levels.length?'medium':sharp;
    const preview=imageFor(mapEditionFile(edition,'screen.webp'));
    if(preview.complete && preview.naturalWidth)
      ctx.drawImage(preview,g.left+ox*step*g.scale,g.top+oy*step*g.scale,edition.dimensions[0]/2**level*g.scale,edition.dimensions[1]/2**level*g.scale);
  }
  const finest=edition?.native && g.scale*dpr>2**edition.sourceLevel;
  for(const z of levels) {
    ctx.imageSmoothingQuality=z===level && !finest?sharp:'medium';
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
  if(finest) {
    ctx.imageSmoothingQuality=sharp;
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

// The stops drawn on the map, in order: a shared itinerary, else a run being planned, else the saved one in use.
// `line` is what the line passes through; a planned run starts from where the player said.
function discoveryTrailRows(v) {
  const run=v.previewTrail?null:v.run,trail=v.previewTrail || run || activeDiscoveryTrail(),stops=trail?discoveryStopIds(trail.stops):[];
  const key=(run?run.from.x+','+run.from.y+';':'')+stops.join();
  if(v.trailCache?.key===key) return v.trailCache;
  const rows=stops.map(id=>v.source.byId.get(id)).filter(Boolean);
  const start=run && rows[0] && Math.hypot(rows[0].x-run.from.x,rows[0].y-run.from.y)>.01?run.from:null;
  return v.trailCache={key,rows,set:new Set(rows),line:run?[run.from,...rows]:rows,start};
}
// The parts of the page that follow the picture: the "In view" list and the scale.
function discoveryNotes(scale,visible) {
  const v=discoveryView,inView=v.page.querySelector('.map-in-view');
  if(inView.open) {
    const nearest=v.matches.filter(visible)
      .sort((a,b)=>Math.hypot(a.x-v.x,a.y-v.y)-Math.hypot(b.x-v.x,b.y-v.y)).slice(0,30);
    const list=inView.querySelector('ol'),signature=discoveryLaterPins().key+';'+nearest.map(r=>r.id).join(',');
    if(list.dataset.pins!==signature) {
      list.dataset.pins=signature;
      list.innerHTML=nearest.length?nearest.map(row=>'<li><a href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'">'+esc(discoveryName(row))+'</a></li>').join(''):'<li>No matching pins in view.</li>';
    }
  }
  // A round distance and a bar of that length, between 40 and 100 pixels.
  const most=100/scale*32,power=10**Math.floor(Math.log10(most)),round=[5,2,1].find(n=>n*power<=most)*power;
  const text='about '+(round>=1000?round/1000+' km':round>=1?round+' m':Math.round(round*100)+' cm'),bar=v.page.querySelector('.discovery-scale');
  if(bar.textContent!==text) bar.textContent=text;
  const width=(round/32*scale).toFixed(0)+'px';
  if(v.barWidth!==width){v.barWidth=width;bar.style.setProperty('--bar',width);}
}

function paintDiscovery() {
  // The first flat picture after 3D takes the place of a finished one, so it gets longer to draw the ground.
  if(map3dLive() && map3dPaint()) {dropGround(discoveryView);discoveryView.after3d=true;return;}
  const v=discoveryView,c=v.ctx,g=discoveryGeometry();if(!g.scale||!c)return;
  const dpr=mapPixelRatio(g.w,g.h),time=v.after3d?50:undefined;v.after3d=false;
  if(v.canvas.width!==Math.round(g.w*dpr)||v.canvas.height!==Math.round(g.h*dpr)) {
    v.canvas.width=Math.round(g.w*dpr);v.canvas.height=Math.round(g.h*dpr);
  }
  // The finest smoothing is slow for a stretched picture, so it waits until the map is still and no finger is on it, and
  // a picture that only fills gaps behind others never has it.
  const camera=[g.left,g.top,g.scale].join();
  if(v.camera!==camera || v.still && v.pointers.size) {
    const wait=()=>{v.stillTimer=setTimeout(()=>{if(v.pointers.size)return wait();v.still=true;discoveryPaintSoon();discoveryWarmSearch(v,v.place);},150);};
    v.camera=camera;v.still=false;clearTimeout(v.stillTimer);wait();
  }
  const palette=fieldStyles[v.theme],vector=fieldVectorStyle(v.theme);
  const sharp=v.still?'high':'medium',behind=!vector || g.scale>1.25;
  c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingQuality=behind?'medium':sharp;const gameColours=v.legendDialog?.open && v.theme==='field';c.fillStyle=gameColours?'#45bfd0':palette?.inks['#10222c'] || '#10222c';c.fillRect(0,0,g.w,g.h);
  const px=x=>g.left+x*g.scale,py=y=>g.top+y*g.scale;
  const overview=discoveryImage('overview.webp');
  const baseImage=overview.naturalWidth ? overview : window.leonidaAtlasOverview;
  if(!gameColours && baseImage?.naturalWidth) c.drawImage(fieldStylePicture(baseImage,v.theme),px(discoveryWorld.x),py(discoveryWorld.y),discoveryWorld.w*g.scale,discoveryWorld.h*g.scale);
  if(vector) drawFieldAtlasTiles(c,g,discoveryImage,discoveryPaintSoon,gameColours,v,time);
  else drawDiscoveryRaster(v,c,g,dpr,()=>{if(discoveryView===v) discoveryPaintSoon();},sharp);
  c.imageSmoothingQuality=sharp;
  if(v.theme==='street')drawStreetBoards(c,g,v,time);else if(!vector)dropGround(v);
  if(v.shade)mapShadePaint(c,g);
  c.lineJoin='round';c.textAlign='center';c.textBaseline='middle';
  const {rows:trailRows,set:trailSet,line:trailLine,start:trailStart}=discoveryTrailRows(v);
  const peer=discoveryPlacePeer(v,v.active);
  const selectedStop=v.active ? trailRows.findIndex(row=>row===v.active || row===peer) : -1;
  if(trailLine.length>1){
    c.beginPath();
    trailLine.forEach((row,i)=>i ? c.lineTo(px(row.x),py(row.y)) : c.moveTo(px(row.x),py(row.y)));
    c.strokeStyle='#111b20';c.lineWidth=4;c.stroke();
    c.setLineDash([7,5]);c.lineWidth=palette?3:2;c.strokeStyle=palette?.route || '#ffb477';c.stroke();c.setLineDash([]);
  }
  // Pins close together are drawn as one disc with a count. The squares that decide which pins go together are fixed to
  // the map, not to the screen: squares fixed to the screen made every pin cross from one to the next as the map was
  // dragged, so the discs split, merged and changed their numbers on every frame. A square's size changes only in
  // half-zoom steps (band), so it is 36px to 51px across on screen (52px to 74px on the overview, 12px to 17px close in) and the groups also hold still
  // while a pinch or the wheel stays within a step. Pins a little way off the screen are counted too, so a disc at the
  // edge has its full number before it comes into view; a disc is drawn where its own pins are, on the map.
  const bins=new Map(),res=v.zoom>=80?12:v.zoom<2?52:36,band=2**(Math.floor(Math.log2(g.scale)*2)/2),cell=res/band,edge=res*2;
  const rows=v.matches;
  for(const row of rows) {
    if(row===v.active || row===peer || trailSet.has(row))continue;
    const x=px(row.x),y=py(row.y);if(x< -edge||x>g.w+edge||y< -edge||y>g.h+edge)continue;
    const id=Math.floor(row.x/cell)+'/'+Math.floor(row.y/cell);
    let bin=bins.get(id);if(!bin){bin={px:0,py:0,rows:[]};bins.set(id,bin);}
    bin.px+=row.x;bin.py+=row.y;bin.rows.push(row);
  }
  // Two squares side by side can each hold a few pins at their shared edge: their discs would then touch. A disc closer than
  // 26px (35px on the overview) to one kept in a neighbouring square joins it, unless it would then stand over 36px (52px on the overview) from
  // one of its own pins. Distances are taken at the step's own scale (band), and only the eight neighbouring squares are
  // looked at, so this too holds still while the map moves or a pinch stays within a step, and it stays quick with every
  // location shown.
  const kept=new Map();
  for(const [id,bin] of bins){
    const [cx,cy]=id.split('/').map(Number),n=bin.rows.length,x=bin.px/n,y=bin.py/n;
    let into=null;
    for(let dx=-1;dx<=1 && !into;dx++)for(let dy=-1;dy<=1 && !into;dy++){
      const k=kept.get((cx+dx)+'/'+(cy+dy));if(!k)continue;
      const m=k.rows.length;if(Math.hypot(k.px/m-x,k.py/m-y)*band>=(v.zoom<2?35:26))continue;
      const tx=(k.px+bin.px)/(m+n),ty=(k.py+bin.py)/(m+n);
      const reach=Math.max(36,res);
      if(k.rows.every(r=>Math.hypot(r.x-tx,r.y-ty)*band<=reach) && bin.rows.every(r=>Math.hypot(r.x-tx,r.y-ty)*band<=reach))into=k;
    }
    if(into){into.px+=bin.px;into.py+=bin.py;into.rows.push(...bin.rows);}
    kept.set(id,into||bin);
  }
  const hits=[], markers=[], occupied=mapButtonBoxes().slice();
  for(const bin of new Set(kept.values())){
    const n=bin.rows.length;bin.px=px(bin.px/n);bin.py=py(bin.py/n);
    if(bin.px< -12||bin.px>g.w+12||bin.py< -12||bin.py>g.h+12)continue;
    markers.push(bin);
  }
  // Keep marker coordinates and hit areas fixed. Choose the clearest side of
  // the selected pin for its name, protecting controls and numbered stops first.
  const stops=trailLine.map(stop=>[px(stop.x),py(stop.y)]);
  for(const [x,y] of stops)occupied.push([x-13,y-13,x+13,y+13]);
  let selection=null;
  if(v.active){
    const x=px(v.active.x),y=py(v.active.y);
    if(x>=0 && x<=g.w && y>=0 && y<=g.h){
      const known=discoveryName(v.active),name=known.length>38 ? known.slice(0,36)+'…' : known;
      c.font='650 13px system-ui';
      const width=Math.min(c.measureText(name).width+24,Math.max(24,g.fw-8));
      const min=g.cx-g.fw/2+4,max=g.cx+g.fw/2-width-4;
      const middle=clamp(x-width/2,min,max);
      let best=Infinity;
      for(const [left,top] of [[middle,y-47],[middle,y+19],[x+20,y-14],[x-width-20,y-14]]){
        if(left<min || left>max || top<g.cy-g.fh/2+3 || top+28>g.cy+g.fh/2-3)continue;
        if(occupied.some(b=>left<b[2] && left+width>b[0] && top<b[3] && top+28>b[1]))continue;
        let score=0;
        for(const hit of markers)if(hit.px>left-14 && hit.px<left+width+14 && hit.py>top-14 && hit.py<top+42)score++;
        if(score<best){selection={x,y,left,top,width,name};best=score;}
        if(!score)break;
      }
      occupied.push([x-15,y-15,x+15,y+15]);
      if(selection)occupied.push([selection.left,selection.top,selection.left+width,selection.top+28]);
      else selection={x,y};
    }
  }
  for(const bin of markers){
    const n=bin.rows.length,x=bin.px,y=bin.py,done=v.found.size && bin.rows.every(row=>v.found.has(row.id));
    const radius=n>99?14:n>1?12:done?8:6;
    const space=n===1 && (v.zoom>=8 || gameColours)?11:radius+1;
    // A covered count must not protrude through a selected ring or route badge.
    if(selection && Math.hypot(x-selection.x,y-selection.y)<space+16 ||
        stops.some(([sx,sy])=>Math.hypot(x-sx,y-sy)<space+13))continue;
    hits.push(bin);
    occupied.push([x-space,y-space,x+space,y+space]);
    c.beginPath();c.arc(x,y,radius,0,2*Math.PI);
    c.fillStyle=done?'#7bf0c6':n>1?'#16172b':'#ffbd82';
    c.fill();c.strokeStyle=n>1 && !done?(gameColours?'#edeadf':'#ffac83'):'#0e1722';c.lineWidth=2;c.stroke();
    if(n===1 && !done && (v.zoom>=8 || gameColours)) {
      const key=bin.rows[0].id.replace(/-\d+$/,'');
      if(discoveryIconNames.has(key)) {
        const pin=discoveryImage('icons/pins/'+key+'.webp');
        if(pin.complete && pin.naturalWidth) c.drawImage(pin,x-10,y-10,20,20);
      }
    }
    if(n>1){c.fillStyle=done?'#102733':'#fff8ed';c.font='700 11px system-ui';c.fillText(n>999?'999+':String(n),x,y+.5);}
    else if(done){
      c.beginPath();c.moveTo(x-3.5,y);c.lineTo(x-1,y+2.5);c.lineTo(x+4,y-3);
      c.strokeStyle='#0e2530';c.lineWidth=2;c.stroke();
    }
  }
  c.textAlign='center';c.textBaseline='middle';
  drawDiscoveryLabels(c,g,v.active,v.zoom>3,v.zoom>=9,false,occupied);
  if(trailStart){
    const x=px(trailStart.x),y=py(trailStart.y);
    c.beginPath();c.arc(x,y,5.5,0,Math.PI*2);c.fillStyle='#fff3e2';c.fill();c.strokeStyle='#142029';c.lineWidth=2;c.stroke();
    c.font='bold 11px system-ui';c.lineWidth=3;c.strokeText('Start',x,y+15);c.fillText('Start',x,y+15);
  }
  trailRows.forEach((row,i)=>{
    if(i===selectedStop)return;
    const x=px(row.x),y=py(row.y);
    if(x< -15||x>g.w+15||y< -15||y>g.h+15)return;
    c.beginPath();c.arc(x,y,10.5,0,Math.PI*2);
    c.fillStyle=palette?.stop || '#ffb477';c.fill();c.strokeStyle='#142029';c.lineWidth=2;c.stroke();
    c.fillStyle='#142029';c.font='bold 11px system-ui';c.fillText(String(i+1),x,y+.5);
    hits.unshift({px:x,py:y,rows:[row]});
  });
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
  // Keep the selected stop above clusters, route numbers and player marks.
  if(selection){
    const {x,y,left,top,width,name}=selection;
    c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.fillStyle='#181425';c.fill();
    c.strokeStyle='#ff89ae';c.lineWidth=3;c.stroke();
    c.fillStyle='#fff7ed';
    if(selectedStop>=0){c.font='700 12px system-ui';c.fillText(String(selectedStop+1),x,y+.5);}
    else {c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill();}
    if(name){
      c.fillStyle='#181425';c.beginPath();c.roundRect(left,top,width,28,10);c.fill();
      c.lineWidth=1.5;c.strokeStyle='#ff9f9a';c.stroke();
      c.font='650 13px system-ui';c.fillStyle='#fff7ed';c.fillText(name,left+width/2,top+14,width-16);
    }
    hits.unshift({px:x,py:y,rows:[v.active]});
  }
  v.hits=hits;
  discoveryNotes(g.scale,row=>px(row.x)>=0 && px(row.x)<=g.w && py(row.y)>=0 && py(row.y)<=g.h);
}

const mapEditionFile = (item, file) => ASSETS + 'map-editions/' + item.id + '/' + file;
