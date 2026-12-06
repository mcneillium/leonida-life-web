/* A single local index serves the header search, guide search and browsable collections. */
let companionIndex;
const catalogPlates=[...betaPlates,{
  id:'gtadb-leonida-v15',title:'Leonida coastline revisions · Yanis V15',group:'Maps',variant:'Community map comparison',
  edition:'August 2026',author:'GTADB.ORG and contributors',size:[4000,4000],
  source:'https://github.com/rolux/gtadb.org/blob/ab8ea601dbdd5ff508eabf9d54e5f336aa244d00/files/LeonidaV15GainsAndLosses.png',
  note:'This August 2026 study highlights changes to the community’s outline of Leonida. For a present-day game location, open the interactive map.',
}];
catalogPlates.push(...[
  {
    "id": "gtadb-gta4relief",
    "title": "GTA IV terrain profile",
    "group": "Maps",
    "variant": "Terrain profile",
    "edition": "Community cartography",
    "author": "GTADB.ORG and contributors",
    "size": [
      5190,
      420
    ],
    "source": "https://github.com/rolux/gtadb.org/blob/ab8ea601dbdd5ff508eabf9d54e5f336aa244d00/files/GTA4Relief.png",
    "note": "Swipe or scroll across the elevation profile to compare the terrain.",
    "panorama": true
  },
  {
    "id": "gtadb-gta5relief",
    "title": "GTA V terrain profile",
    "group": "Maps",
    "variant": "Terrain profile",
    "edition": "Community cartography",
    "author": "GTADB.ORG and contributors",
    "size": [
      7625,
      804
    ],
    "source": "https://github.com/rolux/gtadb.org/blob/ab8ea601dbdd5ff508eabf9d54e5f336aa244d00/files/GTA5Relief.png",
    "note": "Swipe or scroll across the elevation profile to compare the terrain.",
    "panorama": true
  },
  {
    "id": "gtadb-gta6relief",
    "title": "GTA VI terrain profile",
    "group": "Maps",
    "variant": "Terrain profile",
    "edition": "Community cartography",
    "author": "GTADB.ORG and contributors",
    "size": [
      11960,
      405
    ],
    "source": "https://github.com/rolux/gtadb.org/blob/ab8ea601dbdd5ff508eabf9d54e5f336aa244d00/files/GTA6Relief.png",
    "note": "Swipe or scroll across the elevation profile to compare the terrain.",
    "panorama": true
  },
  {
    "id": "gtadb-gta456relief",
    "title": "GTA IV, V and VI terrain profile",
    "group": "Maps",
    "variant": "Terrain profile",
    "edition": "Community cartography",
    "author": "GTADB.ORG and contributors",
    "size": [
      11960,
      804
    ],
    "source": "https://github.com/rolux/gtadb.org/blob/ab8ea601dbdd5ff508eabf9d54e5f336aa244d00/files/GTA456Relief.png",
    "note": "Swipe or scroll across the elevation profile to compare the terrain.",
    "panorama": true
  }
]);
const detailGroups = new Set(['Gang operations','Recorded tasks']);
const catalogFold = value => normalise(value).replace(/\b(cars|automobiles?|vehicles)\b/g,'vehicle').replace(/\bclothes\b/g,'clothing');
function catalogIndex() {
  if (companionIndex) return companionIndex;
  const docs = [], terms = new Map(), byPath = new Map();
  const register = (title, group, meta, path, data, searchText='') => {
    const doc = {title,group,meta,path,data,name:catalogFold(title)};
    const weights = new Map();
    const tokenize = (value,weight) => {
      for(const word of catalogFold(value).split(' ')) if(word && word.length<=64) weights.set(word,weight);
    };
    tokenize(searchText,1); tokenize(group+' '+meta,3); tokenize(title,8);
    const id = docs.push(doc)-1;
    byPath.set(path,doc);
    for(const [word,weight] of weights) {
      if(!terms.has(word)) terms.set(word,[]);
      terms.get(word).push(id,weight);
    }
  };
  for(const app of phoneApps) if(!app.action) register(app.name,'Apps',app.description,app.route,{},app.keywords);
  register('Cheat codes','App destinations','Controller inputs','#cheats',{},'cheats PS5 Xbox D-pad directions story codes');
  register('GTA Base library','App destinations','Game guides and photographs','#catalog/gtabase',{},'gtabase database archive');
  register('The classic cast','App destinations','Characters across the GTA series','#legacy/cast',{},'portraits people protagonist archive');
  register('Only in Leonida','App destinations','Rockstar scene archive','#hd/scenes',{},'regional film poster motion artwork official videos');
  register('Trophy cabinet','App destinations','PlayStation trophies and Xbox achievements','#hd/trophies',{},'progress gamerscore requirements');
  for(const trophy of trophyArchive)register(trophy.title,'Trophies',trophy.tier,'#hd/trophies/'+trophy.id,{trophy},trophy.requirement);
  legacyCityMapCatalog(register);
  legacyEarlyCatalog(register);
  leonidaPeopleCatalog(register);
  register('Match a screenshot','App destinations','On-device image search','#hd/match',{},'find by photo image reverse search screenshot map capture');
  for(const [id,pair] of Object.entries(landmarkCounterparts)){
    register(pair.title,'Florida counterparts',pair.city+' · '+pair.author,'#hd/landmarks/'+id+'/counterpart',
      {media:['https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/'+id+'-screen.webp',pair.caption]},[pair.title,pair.city,pair.caption,pair.comparison,pair.licenseName,'real world photograph Florida inspiration'].join(' '));
  }
  for(const person of classicCast){
    const games=person.games.map(id=>legacyGames.find(g=>g.id===id)?.short).filter(Boolean).join(' · ');
    register(person.name,'Classic cast',games,'#legacy/cast/'+person.id,{media:[person.art.file,person.art.alt]},[person.role,person.bio,...(person.aliases||[])].join(' '));
  }
  for(const image of [...fieldMapEditions,...hdPhotos.filter(p=>p.collection)]){
    register(image.title,image.collection==='maps'?'Map editions':'Photo collections',image.region,dispatchImagePath(image),
      {media:[hdImageFile(image,'thumb'),image.caption]},[image.series,image.surveyName,image.caption,...image.dimensions,'photograph image'].filter(Boolean).join(' '));
  }
  const baseTitles=new Set();
  for(const row of gtaBaseRows){
    const key=JSON.stringify([row[1],row[3],row[4]]);
    if(row[2]!=='en' && baseTitles.has(key))continue;
    baseTitles.add(key);
    const label=[row[3],row[4],row[2]!=='en'?gtaBaseNames[row[2]]:''].filter(Boolean).join(' · ');
    register(row[1],'GTA Base',label,'#catalog/gtabase/'+row[0],{base:row},row[7]);
  }
  register('GTA Online','App destinations','What is confirmed','#online',{},
    'GTA 6 online multiplayer roadmap online map crew progress planned features');
  const views={guide:'guides',mission:'guides',entry:'field',region:'atlas',place:'atlas',station:'radio'};
  for(const item of library) {
    const path=item.type==='region'?'#atlas/'+item.id:pathFor(views[item.type],item,item.region || '');
    register(item.title,'Guides & places',item.category || item.type,path,{item},
      [item.summary,...item.aliases || [],...item.searchMetadata || [],...(item.steps || []).map(s=>s.title+' '+s.body)].join(' '));
  }
  for(const pin of discoveryRecords().rows)
    register(pin.name,'Map locations',[pin.type,discoveryArea(pin)].filter(Boolean).join(' · '),discoveryPinHref(pin.id),{pin},pin.description);
  for(const place of floridaPlaces) {
    const region=findItem('region',place.region);
    register(place.name,place.sighting?'Leonida sightings':'Florida counterparts',region.title,'#catalog/florida/'+place.id,{florida:place},
      place.place+' real world inspiration comparison '+place.confidence);
  }
  for(const [section, rows] of [['Vehicles',vehicleResearch],['Wildlife',wildlifeResearch]]) {
    for(const row of rows) {
      const [name,meta] = section==='Vehicles'?[row[0],row.slice(1,3).join(' · ')]:[row.name,row.group];
      const media=section==='Wildlife' && row.photo ? [ASSETS+'wildlife/'+row.photo.file,'Real-world species photograph'] :
        section==='Vehicles'?vehicleCatalogImage(name):null;
      register(name,section,meta,'#database/'+section.toLowerCase()+'/q='+encodeURIComponent(name),{media});
    }
  }
  for(const [name,,group,lead] of vehicleProfileRows)
    register(name,'Vehicle silhouettes',group+(lead?' · community lead':''),'#database/profiles/q='+encodeURIComponent(name),
      {media:vehicleCatalogImage(name)},'car vehicle side profile drawing illustration');
  for(const [set,source,cards] of cardSets) for(const [name,county,district,number] of cards)
    register(name,'Trading cards',set+' · '+district+' · '+county,'#catalog/card/'+cardRecordId(set,number),{set,source,number,county,district});
  for(const study of carStudies)
    register(study.name,'Vehicle studies','Five illustrated views','#catalog/study/'+study.id,{study},'car vehicle image angles '+(study.aliases || ''));
  for(const control of consoleShortcuts)
    register(control.title,'Console controls',control.context,'#catalog/control/'+control.id,{control},
      control.tags+' controller buttons PS5 Xbox '+control.inputs.flatMap(([,id])=>controlButtons[id]).join(' '));
  for(const plate of catalogPlates) register(plate.title,plate.group,
    plate.group==='Wardrobe'?plate.edition.replaceAll('-',' '):plate.variant,'#catalog/plate/'+plate.id,{plate},
    plate.group==='Wardrobe'?'clothes clothing looks hairstyle shops':plate.group==='Wallpapers'?'art artwork wallpaper background':'map poster');
  for(const style of styleById.values())
    register(styleTitle(style),styleGroup(style),styleCharacter(style)+' · '+styleQuote(style),
      '#catalog/style/'+style.id,{style},[style.kind,styleGroup(style)==='Hairstyles'?'hair haircut barber salon':'clothes clothing outfit',
      ...style.shops.map(([name,area])=>name+' '+area)].join(' '));
  for(const table of detailTables) for(const row of table.rows)
    register(row[1],table.group,table.group==='Radio tracks'?row.slice(2).filter(Boolean).join(' · '):'', '#catalog/record/'+row[0],{table,row},row.slice(2).join(' '));
  companionIndex={docs,terms,byPath,vocab:[...terms.keys()].sort(),cache:new Map()};
  return companionIndex;
}
function catalogVisible(doc) {
  if(!state.spoilers) return true;
  if(doc.data.trophy)return !doc.data.trophy.hidden;
  if(doc.data.base)return gtaBaseVisible(doc.data.base);
  if(doc.data.item) return allowed(doc.data.item,state);
  if(doc.data.pin) return publicDiscoveryKinds.has(doc.data.pin.kind);
  return !detailGroups.has(doc.group);
}
// Adjacent transpositions, a missing letter, an extra letter, or a substitution.
function oneEdit(a,b) {
  if(Math.abs(a.length-b.length)>1) return false;
  let i=0;
  while(i<a.length && a[i]===b[i]) i++;
  if(a.length!==b.length) return a.length<b.length?a.slice(i)===b.slice(i+1):a.slice(i+1)===b.slice(i);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}
function catalogWords(term,index) {
  if(index.cache.has(term)) return index.cache.get(term);
  const matches=[];
  for(const word of index.vocab) {
    if(word===term) matches.push([word,8]);
    else if(term.length>=2 && word.startsWith(term)) matches.push([word,4]);
    else if(term.length>=4 && oneEdit(term,word)) matches.push([word,1]);
  }
  if(index.cache.size>=150) index.cache.clear();
  index.cache.set(term,matches);
  return matches;
}
function catalogSearch(query,group='') {
  const index=catalogIndex();
  const accepts=d=>catalogVisible(d) && (!group || d.group===group);
  const queryText=catalogFold(query).replace(/\b(?:grand theft auto|gta)\s*(?:vi|6)\b/g,'').trim();
  if(!queryText) {
    const matches=index.docs.filter(accepts);
    if(group==='Clothes' || group==='Hairstyles') matches.sort((a,b)=>
      Number(Boolean(meowStylePhotos[b.data.style.id]))-Number(Boolean(meowStylePhotos[a.data.style.id])) ||
      Number(Boolean(garmentReference(b.data.style)))-Number(Boolean(garmentReference(a.data.style))) ||
      a.title.localeCompare(b.title));
    return matches;
  }
  const words=[...new Set(finderTerms(queryText))].filter(Boolean).slice(0,14);
  if(!words.length) return [];
  let scores;
  for(const term of words) {
    const next=new Map();
    for(const [word,quality] of catalogWords(term,index)) {
      const postings=index.terms.get(word);
      for(let i=0;i<postings.length;i+=2) {
        const id=postings[i];
        if(scores && !scores.has(id)) continue;
        next.set(id,Math.max(next.get(id)||0,(scores?.get(id)||0)+quality*postings[i+1]));
      }
    }
    scores=next;
    if(!scores.size) break;
  }
  const phrase=words.join(' ');
  return [...scores].filter(([id])=>accepts(index.docs[id])).map(([id,score])=>{
    const doc=index.docs[id];
    const style=doc.data.style;
    const shoppingDetail=style ? Number(Number.isFinite(style.price))+Number(Boolean(meowStylePhotos[style.id])) : 0;
    return [doc,score+(doc.name===phrase?180:doc.name.startsWith(phrase)?28:0)+(doc.data.table?0:3)+shoppingDetail];
  }).sort((a,b)=>b[1]-a[1] || a[0].title.localeCompare(b[0].title)).map(pair=>pair[0]);
}
const catalogAnchor=(path,title,attrs='')=>'<a href="'+esc(path)+'" '+attrs+'>'+esc(title)+'</a>';
const catalogPlateFile=(plate,thumb=false)=>ASSETS+'plates/'+plate.id+(thumb?'-thumb':'')+'.webp';
function catalogRow(doc) {
  let preview=doc.data.pin?pinPreviewButton(doc.path,doc.title):'';
  if(doc.data.style) {
    const pins=styleShopTargets(doc.data.style);
    if(pins?.size===1) {
      const [pin]=pins.values();
      preview=pinPreviewButton(discoveryPinHref(pin.id)+'/style/'+doc.data.style.id,pin.name);
    }
  }
  // Every row that has a picture shows it, not only clothes. A pin keeps the map's rule for spoiler-sensitive layers.
  const image=doc.data.style || (doc.data.pin && !discoveryThumbOk(doc.data.pin)) ? null : catalogImage(doc);
  return '<li>'+(doc.data.style?picture(styleFile(doc.data.style),'','shop-match-thumb'):image?'<img class="shop-match-thumb" data-thumb src="'+esc(image[0])+'" alt="" loading="lazy" decoding="async">':'')+catalogAnchor(doc.path,doc.title,'data-action="discovery-search"')+' <small>'+esc([doc.group,doc.meta].filter(Boolean).join(' · '))+'</small>'+preview+'</li>';
}
function catalogGlobal(query,save) {
  const matches=catalogSearch(query);
  const items=matches.filter(d=>d.data.item).slice(0,8).map(d=>d.data.item);
  const pins=matches.filter(d=>d.data.pin).slice(0,4);
  const detail=matches.filter(d=>!d.data.item && !d.data.pin).slice(0,6);
  const section=(title,docs)=>docs.length?'<section class="map-search-matches"><h3>'+title+'</h3><ul>'+docs.map(catalogRow).join('')+'</ul></section>':'';
  return finderLinks(finderTerms(query))+section('Catalog matches',detail)+section('Matching map locations',pins)+
    (items.length?items.map(item=>resultRow(item,save)).join(''):'')+
    (matches.length?catalogAnchor('#catalog/search/'+encodeURIComponent(query),(matches.length===1?'See 1 result':'See all '+matches.length.toLocaleString()+' results'),'class="button" data-action="discovery-search"'):'<p>No catalog matches. Try a name, district or shorter spelling.</p>')+
    discoverySearchLink(finderTerms(query).join(' ')||query);
}
function catalogLocationLinks(doc) {
  if(!doc.data.set) return '';
  const person=normalise(doc.title.replace(/\s*\([^)]*\)\s*$/,''));
  const pins=discoveryRecords().rows.filter(p=>p.kind==='card' && normalise(p.type).includes(normalise(doc.data.set)) &&
    normalise(p.name.split(':').pop())===person);
  return pins.length?'<h2>Reported map sightings</h2><p>Compare the district and card colour when you arrive.</p><ul>'+pins.map(p=>'<li>'+catalogAnchor(discoveryPinHref(p.id),discoveryArea(p) || p.name)+(p.shot?' · Location photo':'')+'</li>').join('')+'</ul>':'<p>The checklist identifies the district. A matching map pin has yet to be documented here.</p>';
}
function catalogArticle(doc) {
  const {plate,set,number,source,table,row,district,county}=doc.data;
  if(doc.data.control) return controllerArticle(doc.data.control);
  if(doc.data.study) return carStudyArticle(doc.data.study);
  if(doc.data.style) return styleArticle(doc.data.style);
  if(doc.data.florida) {
    const place=doc.data.florida;
    const region=findItem('region',place.region);
    const pin=discoveryRecords().byId.get(place.pin);
    // The motel's game record describes a chapter change. Other matched sites are public venues.
    const gameMap=pin && (!state.spoilers || pin.kind!=='safehouse')
      ? pinPreviewButton(discoveryPinHref(pin.id),pin.name)+' '+catalogAnchor(discoveryPinHref(pin.id),'Open full game map','class="button"')
      : catalogAnchor('#atlas/'+region.id,'Explore '+region.title,'class="button"');
    const photo=place.photo?'<figure class="catalog-figure">'+picture(ASSETS+'florida/'+place.photo+'.webp','Exterior of the Kaseya Center in Miami')+
      '<figcaption>Kaseya Center, Miami · Photograph by Phillip Pessar</figcaption></figure>':'';
    const gameImage=place.frame?KIT+'screenshots/'+place.frame+'.webp':
      pin?.shot?discoveryCaptureBase+encodeURIComponent(pin.shot):'';
    const frame=gameImage?'<figure class="catalog-figure">'+picture(gameImage,place.name+' in GTA VI')+
      '<figcaption>'+esc(place.name)+(place.frame?' · GTA VI regional still, Rockstar Games':' · Gameplay photograph at the recorded pin')+'</figcaption></figure>':'';
    const coordinates=Number.isFinite(place.latitude) && Number.isFinite(place.longitude)?
      '<dt>Real-world coordinates</dt><dd>'+esc(place.latitude.toFixed(5)+'°, '+place.longitude.toFixed(5)+'°')+'</dd>':'';
    const confidence={press:'Press reporting',community:'Community identification',official:'Official material cited by Mapheist',unverified:'Unverified identification'};
    return '<h2>'+(place.sighting?'Leonida sighting':'Florida counterpart')+'</h2><p>'+esc(place.place || 'A Florida counterpart has yet to be identified.')+'</p><dl>'+coordinates+'<dt>Source classification</dt><dd>'+
      esc(confidence[place.confidence] || place.confidence)+'</dd></dl>'+gameMap+
      (frame || photo?'<div class="landmark-images">'+frame+photo+'</div>':'')+
      (coordinates?'<p class="fine">Game pins use the Leonida atlas. The coordinates above locate the Florida site.</p>':'');
  }
  if(plate) {
    const address=catalogPlateFile(plate);
    const master=wallpaperByPlate.get(plate.id);
    const shopPin = [['stock-305','clothing-001'],['sara-s','haircut-001'],['electric-fang','tattoo-001']].find(([prefix])=>plate.id.startsWith(prefix));
    return '<figure class="catalog-figure">'+(plate.panorama?'<div tabindex="0" aria-label="Scrollable terrain profile" class="relief-scroll">'+picture(address,plate.title)+'</div>':picture(address,plate.title))+'<figcaption>'+esc(plate.author || 'Rockstar Games')+' · '+esc(plate.edition.replaceAll('-',' '))+' · '+plate.size.join(' × ')+'</figcaption></figure>'+
      (plate.note?'<p>'+esc(plate.note)+'</p>':'')+
      (doc.group==='Maps'?catalogAnchor('#discover','Explore the interactive map','class="button primary"'):
       shopPin?catalogAnchor(discoveryPinHref(shopPin[1]),'Show shop on map','class="button primary"')+
         pinPreviewButton(discoveryPinHref(shopPin[1]),doc.title):'')+
      (master?catalogAnchor(hdImagePath(master),'Inspect '+master.dimensions.join(' × ')+' original','class="button"'):'')+
      (doc.group==='Wallpapers' || doc.group==='Maps'?' '+action('save-plate',master?'Save original wallpaper':'Save image','',plate.id):'');
  }
  if(set) return '<p>Card '+number+' in '+esc(set)+'.</p><dl><dt>District</dt><dd>'+esc(district)+'</dd><dt>County</dt><dd>'+esc(county)+'</dd></dl>'+
    catalogAnchor('#guides/guide/'+cardGuideId(set),'Open set checklist','class="button primary"')+catalogLocationLinks(doc);
  const facts=Object.fromEntries(table.fields.map((k,i)=>[k,row[i+2]]));
  let related='';
  if(table.group==='Traffic areas' && facts.world_x && facts.world_y) {
    const x=(Number(facts.world_x)+16384)/32,y=(16384-Number(facts.world_y))/32;
    if(validDiscoveryPoint(x,y)) related=catalogAnchor('#discover/point/'+x+'/'+y,'Show traffic area reference point','class="button"');
  }
  return '<p>Community reference · '+esc(table.path.replaceAll('/',' / '))+'</p><dl>'+
    Object.entries(facts).filter(([,v])=>v).map(([k,v])=>'<dt>'+esc(k.replaceAll('_',' '))+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+related+
    '<p class="fine">Some names are inferred from save data. Confidence is shown where the source supplies it.</p>';
}
function catalogImage(doc,who) {
  if(doc.data.base?.[5])return [gtaBasePhoto(doc.data.base[5]),'GTA Base · '+doc.data.base[4]];
  const {pin,study,plate,media,style,florida}=doc.data;
  if(media) return media;
  if(pin?.shot) return [discoveryCaptureBase+encodeURIComponent(pin.shot),'Gameplay location'];
  if(study) return [studyFile(study.id,'thumb'),'Vehicle illustration'];
  if(plate) return [catalogPlateFile(plate,true),plate.variant || plate.group];
  if(style) {
    const photo=styleCapture(style,who);
    if(photo) return [stylePhotoFile(photo),['Gameplay capture',photo.who].filter(Boolean).join(' · ')];
    const reference=garmentReference(style,who);
    if(reference) return [stylePhotoFile(reference),referenceCaption(reference)];
    const sketch=studioStylePortrait(style);
    if(sketch) return [sketch,'Studio illustration'];
  }
  if(florida?.frame) return [KIT+'screenshots/'+florida.frame+'.webp','Regional still'];
  if(florida?.photo) return [ASSETS+'florida/'+florida.photo+'.webp','Florida landmark photograph'];
  return null;
}
async function renderMediaIndex() {
  main.innerHTML='<section class="page-shell catalog-page">'+catalogAnchor('#catalog','Field catalog')+
    pageHeading('FIELD CATALOG','Media archive','Search the files included in this edition. Open a row to preview its original artwork or recording.')+
    '<div class="research-filters"><label>Find a file<input id="media-query" type="search" maxlength="120"></label><label>Media type<select id="media-kind" aria-label="Media type">'+
    choices([['','All media'],...['Image','Audio','Video','Font'].map(k=>[k,k])],'')+'</select></label></div>'+
    '<p id="media-count" role="status">Opening archive…</p><div id="media-files"></div><button class="button" id="media-more" hidden>Show more files</button></section>';
  const list=main.querySelector('#media-files'),count=main.querySelector('#media-count'),more=main.querySelector('#media-more');
  const search=main.querySelector('#media-query'),kind=main.querySelector('#media-kind');
  let files,referenceUnavailable=false;
  try {
    const response=await fetch(ASSETS+'media-index.json');
    if(!response.ok) throw new Error('Media index unavailable');
    files=(await response.json()).files;
  } catch {
    count.textContent='The media archive could not load. Reopen it when your connection is available.';
    return;
  }
  try {
    const response=await fetch(ASSETS+'gtabase/edition.json');
    if(!response.ok)throw Error('Reference media unavailable');
    const edition=await response.json();
    for(const [id,name,size,owner] of edition.images){
      const record=gtaBaseById.get(owner);
      if(record && gtaBaseVisible(record))files.push([gtaBasePhoto(id),'Image',size,'',name,record]);
    }
  } catch {referenceUnavailable=true;}
  if(!list.isConnected) return;
  let limit=30;
  const draw=()=>{
    const words=normalise(search.value).split(' ').filter(Boolean);
    const found=files.filter(([path,type,,,name,record])=>{
      if(kind.value && type!==kind.value)return false;
      if(!words.length)return true;
      const terms=normalise(record?'GTA Base '+record[1]+' '+name:path);
      return words.every(word=>terms.includes(word));
    });
    count.textContent=found.length.toLocaleString()+' of '+files.length.toLocaleString()+' files'+(referenceUnavailable?' · GTA Base media index unavailable':'');
    list.innerHTML=found.slice(0,limit).map(([path,type,size,,name,record])=>'<details class="media-file"><summary><strong>'+esc(name||path.split('/').pop())+
      '</strong><small>'+esc(type)+' · '+Math.max(1,Math.round(size/1024)).toLocaleString()+' KB</small></summary><div>'+
      (record?baseRecordLink(record):'<small>'+esc(path)+'</small>')+'</div></details>').join('');
    more.hidden=limit>=found.length;
    [...list.children].forEach((row,index)=>row.ontoggle=()=>{
      const [path,type]=found[index],body=row.lastElementChild;
      if(!row.open) {body.querySelector('img,video,audio')?.remove();return;}
      if(body.childElementCount>1 || type==='Font') return;
      const node=document.createElement({Image:'img',Audio:'audio',Video:'video'}[type]);
      if(type==='Image') node.alt=path.split('/').pop();else {node.controls=true;node.preload='metadata';}
      node.src=path;body.append(node);
    });
  };
  search.oninput=kind.onchange=()=>{limit=30;draw();};
  more.onclick=()=>{limit+=30;draw();};
  draw();
}
function browseCovers() {
  const cover=(path,title,src)=>'<a href="#'+path+'">'+picture(src,'')+'<strong>'+title+'</strong></a>';
  const styles=Array.from(styleById.values());
  const styleCover=(kind,lead)=>{
    const item=styles.find(i=>i.name===lead && styleCapture(i)) || styles.find(i=>styleGroup(i)===kind && styleCapture(i));
    return cover('catalog/group/'+kind,kind,styleFile(item));
  };
  return styleCover('Clothes','AES Bomber Jacket')+styleCover('Hairstyles','Long Slick Back')+
    cover('garage','Cars',ASSETS+'vehicle-profiles/banshee.webp')+
    cover('catalog/group/Wallpapers','Wallpapers',catalogPlateFile(catalogPlates.find(p=>p.group==='Wallpapers'),true))+
    cover('discover','Field atlas',ASSETS+'discovery/overview.webp')+
    cover('radio','Radio',stations.find(s=>s.id==='flash-fm').art);
}
function renderCatalog() {
  const parts=location.hash.slice(1).split('/');
  if(parts[1]?.split('?')[0]==='gtabase')return parts[2]?renderBaseRecord(parts[2],parts[3]==='heatmap'):renderBaseLibrary();
  if(parts[1]==='assets') return renderMediaIndex();
  const decode=value=>{try{return decodeURIComponent(value||'').slice(0,160);}catch{return '';}};
  if(['plate','card','record','style','florida','study','control'].includes(parts[1])) {
    const doc=catalogIndex().byPath.get(location.hash);
    const available=doc && catalogVisible(doc);
    const parentGroup=available && (doc.data.style || doc.data.study || doc.data.control || doc.data.florida) ? doc.group : '';
    main.innerHTML='<article class="page-shell catalog-page catalog-article'+(available && doc.data.style?' shop-article':'')+'">'+catalogAnchor(parentGroup?'#catalog/group/'+encodeURIComponent(parentGroup):'#catalog',parentGroup?'Browse '+parentGroup.toLowerCase():'Browse catalog')+
      pageHeading(available?doc.group:'Catalog',available?doc.title:'Record unavailable',available?doc.meta:'Check your spoiler settings or browse another collection.')+(available?catalogArticle(doc):'')+'</article>';
    if(available && doc.data.style) scrollTo(0,0);
    if(available && doc.data.study) mountCarStudy();
    return;
  }
  const photos=parts[1]==='photos';
  const group=['owned','group','photos'].includes(parts[1])?decode(parts[2]):'';
  const query=parts[1]==='search'?decode(parts[2]):decode(parts[3]);
  const groups=[...new Set(catalogIndex().docs.filter(catalogVisible).map(d=>d.group))];
  main.innerHTML='<section class="page-shell catalog-page">'+'<header class="page-heading"><div><h1>Browse</h1><p></p></div></header>'+
    '<nav class="catalog-shelves browse-covers" aria-label="Visual collections">'+browseCovers()+'</nav>'+
    '<nav class="shop-browse" aria-label="Catalog collections"><a id="catalog-picture-link" href="#catalog/photos">'+(photos?'All records':'Picture index')+'</a><a href="#catalog/gtabase">GTA Base library</a><a href="#catalog/assets">Media archive</a></nav><div class="research-filters"><label>Search the catalog<input id="catalog-query" type="search" maxlength="120" value="'+esc(query)+'"></label><label>Collection<select id="catalog-group" aria-label="Collection">'+choices([['','All collections'],...groups.map(g=>[g,g])],group)+'</select></label></div><div id="shop-filters" class="research-filters"><label>Character<select id="shop-who"><option>Both characters</option><option>Jason</option><option>Lucia</option></select></label><label>Shopping checklist<select id="shop-status"><option>All items</option><option>Still to get</option><option>In collection</option></select></label><label class="shop-ready"><input id="shop-exact-photo" type="checkbox"> Exact gameplay photos</label><label class="shop-ready"><input id="shop-ready" type="checkbox"> With price and exact shop pin</label></div><div id="catalog-list"></div></section>';
  const search=main.querySelector('#catalog-query'),filter=main.querySelector('#catalog-group'),output=main.querySelector('#catalog-list');
  const shelves=main.querySelector('.catalog-shelves');
  shelves.before(search.closest('.research-filters'));
  const exactPhoto=main.querySelector('#shop-exact-photo');exactPhoto.checked=history.state?.shopExactPhoto===true;
  const filters=main.querySelector('#shop-filters'),who=main.querySelector('#shop-who'),status=main.querySelector('#shop-status');
  who.value=history.state?.shopWho || 'Both characters';status.value=parts[1]==='owned'?'In collection':history.state?.shopStatus || 'All items';
  const ready=main.querySelector('#shop-ready');ready.checked=history.state?.shopReady===true;
  let limit=32;
  const draw=()=>{
    const shopping=['Clothes','Hairstyles'].includes(filter.value);
    const florida=filter.value==='Florida counterparts';
    filters.hidden=!shopping;
    const queryPart=encodeURIComponent(search.value),groupPart=encodeURIComponent(filter.value);
    main.querySelector('#catalog-picture-link').href=photos?
      (groupPart?'#catalog/group/'+groupPart+'/'+queryPart:queryPart?'#catalog/search/'+queryPart:'#catalog'):
      '#catalog/photos/'+groupPart+'/'+queryPart;
    const controls=filter.value==='Console controls',studies=filter.value==='Vehicle studies';
    main.querySelector('.catalog-shelves').hidden=!!filter.value || !!search.value;
    main.querySelector('.page-heading h1').textContent=shopping || florida || controls || studies?filter.value:'Browse';
    main.querySelector('.page-heading h1 + p').textContent=studies?'Inspect each car from five angles, then look up its recorded locations.':
      controls?'Find a shortcut for PlayStation 5 or Xbox Series X|S.':florida?'Look up a Leonida landmark by its in-game name or its Florida counterpart.':shopping?
      (filter.value==='Clothes'?'Find a colourway, check its price and mark it collected at the shop.':'Find a cut for Jason or Lucia and keep a record of the styles you have tried.'):'';
    if(photos) {
      main.querySelector('.catalog-shelves').hidden=true;
      main.querySelector('.page-heading h1').textContent='Picture catalog';
      main.querySelector('.page-heading h1 + p').textContent='Open a photo or illustration to see its record. Location photos take you straight to their map pin.';
    }
    for(const link of main.querySelectorAll('.shop-browse a')) {
      if(link.hash==='#catalog/group/'+encodeURIComponent(filter.value)) link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    }
    const matches=catalogSearch(search.value,filter.value).filter(doc=>{
      if(photos && !catalogImage(doc,who.value)) return false;
      if(!shopping) return true;
      if(exactPhoto.checked && !styleCapture(doc.data.style,who.value))return false;
      if(ready.checked && !styleComplete(doc.data.style)) return false;
      if(who.value==='Both characters' && status.value==='All items') return true;
      const heroes=styleHeroes(doc.data.style).filter(h=>who.value==='Both characters' || who.value===h);
      return heroes.some(h=>status.value==='All items' || styleOwned(doc.data.style,h)===(status.value==='In collection'));
    });
    const landing=!photos && !filter.value && !search.value.trim();
    if(landing){output.replaceChildren();return;}
    const shown=matches.slice(0,limit);
    const visual=shown.length && shown.every(d=>d.data.plate);
    if(studies && !photos) {
      output.innerHTML='<p role="status">'+matches.length+' studies</p><div class="catalog-plates">'+shown.map(d=>'<a href="'+esc(d.path)+'">'+
        picture(studyFile(d.data.study.id,'thumb'),'')+'<strong>'+esc(d.title)+'</strong></a>').join('')+'</div>';
      if(!shown.length) output.insertAdjacentHTML('beforeend','<p>Try another model name.</p>');
      return;
    }
    const list=photos?'<div class="catalog-plates photo-index">'+shown.map(doc=>{
      const [src,kind]=catalogImage(doc,who.value);
      return '<a href="'+esc(doc.path)+'">'+picture(src,'')+'<small>'+esc(kind)+'</small><strong>'+esc(doc.title)+'</strong><small>'+esc(doc.meta)+'</small></a>';
    }).join('')+'</div>':shopping?'<div class="catalog-plates shop-tiles">'+shown.map(d=>styleTile(d,who.value)).join('')+'</div>':visual?'<div class="catalog-plates">'+shown.map(d=>'<a href="'+esc(d.path)+'">'+picture(catalogPlateFile(d.data.plate,true),'')+'<strong>'+esc(d.title)+'</strong><small>'+esc(d.meta)+'</small></a>').join('')+'</div>':'<ul class="catalog-hits">'+shown.map(catalogRow).join('')+'</ul>';
    output.innerHTML='<p role="status">'+matches.length.toLocaleString()+(matches.length===1?' result':' results')+'</p>'+(matches.length?list:'<p>Try a shorter name or another collection.</p>')+(matches.length>limit?'<button type="button" class="button" id="catalog-more">Show more results</button>':'');
    const more=output.querySelector('#catalog-more');if(more) more.onclick=()=>{limit+=32;draw();};
  };
  const change=()=>{
    limit=32;
    const hash=photos?'#catalog/photos/'+encodeURIComponent(filter.value)+'/'+encodeURIComponent(search.value):filter.value?'#catalog/group/'+encodeURIComponent(filter.value)+(search.value?'/'+encodeURIComponent(search.value):''):search.value?'#catalog/search/'+encodeURIComponent(search.value):'#catalog';
    history.replaceState({...history.state,shopWho:who.value,shopStatus:status.value,shopReady:ready.checked,shopExactPhoto:exactPhoto.checked},'',hash);draw();
  };
  search.oninput=change;filter.onchange=change;who.onchange=change;status.onchange=change;ready.onchange=change;exactPhoto.onchange=change;draw();
}
