/* A single local index serves the header search, guide search and browsable collections. */
let companionIndex,catalogTexts=null; // life/build-meaning.py sets a Map here to be given the words of each record
// Hosted Home and map start with complete save keys and the pilot wardrobe.
// Local source and Android already have every row.
let moreCatalog;
function completeCatalog() {
  if (!window.leonidaMoreTables) return Promise.resolve();
  return moreCatalog ||= window.leonidaMoreTables().then(data => {
    const lists = {styleItems, meowStyleItems, detailTables};
    const records = {meowStyleOffers, meowStylePhotos, meowGarmentPhotos};
    if (!Object.keys(lists).every(k => Array.isArray(data[k]) && data[k].length) ||
        !Object.keys(records).every(k => plain(data[k]))) throw Error('Incomplete catalogue');
    for (const [key, list] of Object.entries(lists)) {
      list.length = 0;
      for (const row of data[key]) list.push(row);
    }
    for (const [key, obj] of Object.entries(records)) Object.assign(obj, data[key]);
    indexStyles();
    dispatchStyleNames = null;
    companionIndex = null;
    delete window.leonidaMoreTables;
    performance.mark('catalog-complete');
  }).finally(() => { moreCatalog = null; });
}
function catalogWait(host, retry) {
  if (!window.leonidaMoreTables) return false;
  host.innerHTML = '<section class="catalog-wait"><p role="status">Loading the full catalogue…</p></section>';
  const box = host.firstElementChild;
  const resume = () => { if (box.isConnected) retry(); };
  completeCatalog().then(resume, () => {
    if (!box.isConnected) return;
    box.firstElementChild.textContent = 'The catalogue download was interrupted. Check your connection and try again.';
    const button = document.createElement('button');
    button.className = 'button';
    button.textContent = 'Try again';
    button.onclick = resume;
    box.append(button);
  });
  return true;
}
const catalogPlates=[...betaPlates,{
  id:'gtadb-leonida-v15',title:'Leonida coastline revisions, community map version 15',group:'Maps',variant:'Community map comparison',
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
// Words players use for a list that its name does not contain. Search vocabulary only: none of it is displayed,
// and none of it is a fact about the game (DATA_SOURCES.md, "Search words").
const catalogListWords = {"Pay 'n' Spray":'pns respray paint shop', 'Ammu-Nation':'gun shop gunshop guns weapons store', 'Gas station':'petrol fuel',
  'Mod shop':'tuning customs', 'Garage':'garages', 'Hidden packages':'packages package'};
// Where a result sits before its words are scored: the app's own destinations first, then GTA VI and the app's
// language. These reorder; nothing is hidden, and an exact title still wins.
function catalogPrior(doc) {
  if(doc.group==='Apps') return 16;
  if(doc.data.list) return 14;
  if(doc.group==='App destinations') return 10;
  const base=doc.data.base;
  if(base) return 3+(base[2]==='en'?0:-12)+(base[3]==='GTA VI'?0:-4);
  return doc.data.table?-2:3;   // raw data-table rows sit below reference pages
}
// Makers and models only: "1st generation", "sports car" or "front end" in a description are not names to find it by.
const catalogRealSkip=new Set('and or the of a an with from based on in for to gen generation first second third fourth fifth sixth model series class style design front rear end body car cars vehicle truck van bus boat bike motorcycle pickup sedan coupe suv sports sport muscle custom variant version modified mix elements some similar inspired classic new old rifle pistol shotgun revolver gun carbine'.split(' '));
const catalogRealWords=real=>real?catalogFold(real).split(' ').filter(word=>!catalogRealSkip.has(word) && !/^\d(?:st|nd|rd|th)$/.test(word)).join(' '):'';
function withinTwoEdits(a,b) {
  if(Math.abs(a.length-b.length)>2) return false;
  let previous=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    const row=[i]; let best=i;
    for(let j=1;j<=b.length;j++) {
      row[j]=Math.min(previous[j]+1,row[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
      if(row[j]<best) best=row[j];
    }
    if(best>2) return false;
    previous=row;
  }
  return previous[b.length]<=2;
}
function catalogIndex() {
  if (companionIndex) return companionIndex;
  const docs = [], terms = new Map(), byPath = new Map();
  const register = (title, group, meta, path, data, searchText='', aliases='') => {
    const doc = {title,group,meta,path,data,name:catalogFold(title)};
    const weights = new Map();
    const tokenize = (value,weight) => {
      for(const word of catalogFold(value).split(' ')) if(word && word.length<=64) weights.set(word,weight);
    };
    tokenize(searchText,1); tokenize(group+' '+meta,3); tokenize(aliases,5); tokenize(title,8);
    const id = docs.push(doc)-1;
    catalogTexts?.set(doc,[searchText,aliases]);
    byPath.set(path,doc);
    for(const [word,weight] of weights) {
      if(!terms.has(word)) terms.set(word,[]);
      terms.get(word).push(id,weight);
    }
  };
  for(const app of phoneApps) if(!app.action) register(app.name,'Apps',app.description,app.route,{},'',app.keywords);
  // Each app's map checklists ("Gas stations", "Hidden packages") are destinations in their own right. A set with no
  // pins has no screen of its own (the hub leaves it out), so it is not a result either.
  for(const app of phoneApps) (app.sets || []).forEach((set,index)=>{
    if(!hubSetRows(set).length) return;
    const label=set[2] || set[1];
    register(label,'Lists',app.name+' · checklist and map',app.route+'/'+index,{list:true},'',
      [set[1],set[1].replace(/[^a-z0-9]+/gi,''),catalogListWords[set[1]] || ''].join(' '));
  });
  register('Cheat codes','App destinations','Controller inputs','#cheats',{},'cheats PS5 Xbox D-pad directions story codes');
  register('Reference library','App destinations','Game guides and photographs','#catalog/gtabase',{},'gtabase database archive');
  register('The classic cast','App destinations','Characters across the GTA series','#legacy/cast',{},'portraits people protagonist archive');
  register('Only in Leonida','App destinations','Rockstar scene archive','#hd/scenes',{},'regional film poster motion artwork official videos');
  for(const trophy of trophyArchive)register(trophy.title,'Trophies',trophy.tier,'#app/trophies/'+trophy.id,{trophy},trophy.requirement);
  legacyCityMapCatalog(register);
  legacyEarlyCatalog(register);
  leonidaPeopleCatalog(register);
  register('Match a screenshot','App destinations','On-device image search','#hd/match',{},'find by photo image reverse search screenshot map capture');
  for(const [id,pair] of Object.entries(landmarkCounterparts)){
    register(pair.title,'Florida counterparts',pair.city,'#hd/landmarks/'+id+'/counterpart',
      {media:['https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/'+id+'-screen.webp',pair.caption]},[pair.title,pair.city,pair.caption,pair.comparison,pair.licenseName,'real world photograph Florida inspiration'].join(' '));
  }
  for(const person of classicCast){
    const games=person.games.map(id=>legacyGames.find(g=>g.id===id)?.short).filter(Boolean).join(' · ');
    register(person.name,'Classic cast',games,'#legacy/cast/'+person.id,{media:[person.art.file,person.art.alt]},[person.role,person.bio,...(person.aliases||[])].join(' '));
  }
  for(const image of [...fieldMapEditions,...hdPhotos.filter(p=>p.collection)]){
    register(image.title,image.collection==='maps'?'Map editions':'Photo collections',image.region,dispatchImagePath(image),
      {photo:image,media:[hdImageFile(image,'thumb'),image.caption]},[image.series,image.surveyName,image.caption,...image.dimensions,'photograph image'].filter(Boolean).join(' '));
  }
  const baseTitles=new Set();
  // The real car or gun behind a design, as GTA Base reads it (intel-data.js), so "lamborghini" finds the Infernus.
  const realNames=new Map([...intelData.vehicles,...intelData.weapons].filter(row=>row.real).map(row=>[row.id,row.real]));
  for(const row of gtaBaseRows){
    const key=JSON.stringify([row[1],row[3],row[4]]);
    if(row[2]!=='en' && baseTitles.has(key))continue;
    baseTitles.add(key);
    const label=[row[3],baseGuide(row)?'Guide':row[4],row[2]!=='en'?gtaBaseNames[row[2]]:''].filter(Boolean).join(' · ');
    register(row[1],'Reference library',label,'#catalog/gtabase/'+row[0],{base:row,real:realNames.get(row[0])},row[7],catalogRealWords(realNames.get(row[0])));
  }
  register('GTA Online','App destinations','What is confirmed','#online',{},
    'GTA 6 online multiplayer roadmap online map crew progress planned features');
  const views={guide:'guides',mission:'guides',entry:'field',region:'atlas',place:'atlas',station:'radio'};
  const cardNames=new Map(cardSets.map(([set,,cards])=>[cardGuideId(set),cards.map(card=>card[0])])); // the guide's own steps follow the story setting
  for(const item of library) {
    const path=item.type==='region'?'#atlas/'+item.id:pathFor(views[item.type],item,item.region || '');
    register(item.title,'Guides & places',item.category || item.type,path,{item},
      [item.summary,item.sequence?'cheat cheats code codes '+cheatSearchText(item):'',...item.aliases || [],...item.searchMetadata || [],...(item.steps || []).map(s=>s.title+' '+s.body),...cardNames.get(item.id) || []].join(' '));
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
// Tools, apps and services that the story hands out, by the chapter they come in (GTA Base's guides). Their names say what is
// coming, as a mission's title does. Intel keeps them back; storyLaterPattern() is the place for the rest of the app.
const storyLaterThings = {2:['Scooter Bros', 'Slim Jim', 'Real Estate app'], 3:['Cut-Off Tool', 'cutoff tool', 'cutter tool', 'cutting tool', 'Snap Gun', 'Key Cloner', 'Dye Pack Jammer']};
function catalogVisible(doc) {
  if(doc.data.base && baseTitleNamed(doc.title)) return false; // sources are named on Credits only
  if(!state.spoilers) return true;
  if(doc.data.florida) return storyFloridaShown(doc.data.florida);
  if(doc.data.set) return storyCardShown(doc.title);
  if(doc.data.trophy)return !doc.data.trophy.hidden;
  if(doc.data.base)return gtaBaseVisible(doc.data.base);
  if(doc.data.item) return Boolean(doc.data.item.sequence) || allowed(doc.data.item,state); // cheat codes are always findable
  if(doc.data.pin) return storyPinShown(doc.data.pin);
  if(doc.data.photo) return storyPhotoShown(doc.data.photo);
  if(doc.group==='Vehicles') return storyCardShown(doc.title);
  if(doc.data.table) return !detailGroups.has(doc.group) && catalogLabelOk(doc);
  return true;
}
// Names read from the game's files (detailTables) are written every way: "the_cartel_heist", "CARTEL HEIST". They go
// through storyTextOk() and then the same names again whatever the capitals. The answer is kept for each chapter reached.
let catalogLabelReach=null,catalogLabelPattern=null;
function catalogLabelOk(doc) {
  const reach=Math.max(0,storyReach());
  if(reach!==catalogLabelReach) {
    const later=storyLaterPattern(reach);
    if(!later) return false;
    catalogLabelReach=reach;catalogLabelPattern=RegExp(later.source,'iu');
  }
  if(doc.reach!==reach) {
    // A song on a station is by a real artist, who may share a name with someone in the story ("Billy Idol"): only the station is read.
    const row=doc.data.row,song=doc.group==='Radio tracks' && row[3]!=='ADDITIONAL MUSIC';
    const text=row.slice(song?3:1).join(' · ').replaceAll('_',' ');
    doc.reach=reach;doc.open=storyTextOk(text) && !catalogLabelPattern.test(storyPlain(text).replace(storyOtherNames,'·'));
  }
  return doc.open;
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
// Question words. They are looked for like any other word first, so "This/That" and "The Tyrone Show" are found, and
// left out when the rest of the query finds more ("what radio stations are there" is read as "radio stations").
const catalogSoftWords=new Set(['what','who','when','there','this','that','should','near','nearest','closest','any','some','show','list']);
// Words of the last search that matched nothing and were set aside; the search box says so.
let catalogSetAside=[];
// True when the best of the last search was found by its meaning and not by its words; the search box says so too.
let catalogClose=false;
// The index words a typed word stands for, each with a quality: 8 the word itself, 4 a word that starts with it, 6 its
// singular, 1 one changed letter, .5 two (words of seven letters or more). Near misses are looked for when the word as
// typed finds nothing, or when `loose` asks for them because the whole query found nothing.
function catalogWords(term,index,loose=false) {
  const key=loose?term+'~':term;
  if(index.cache.has(key)) return index.cache.get(key);
  const matches=[];
  for(const word of index.vocab) {
    if(word===term) matches.push([word,8]);
    else if(term.length>=2 && word.startsWith(term)) matches.push([word,4]);
  }
  const other={car:'vehicle',vehicle:'car'}[term]; // catalogFold writes "cars" as "vehicle", so "car" has to find that too
  if(other && index.terms.has(other))matches.push([other,6]);
  const typed=matches.length;
  const seen=new Set(matches.map(match=>match[0]));
  // A plural also finds its singular ("bars" a Bar pin, "collectibles" a collectible). "es" comes off only after
  // s, x, z, ch or sh, so "notes" is "note" and never "not"; a word ending "ss" is not a plural.
  if(term.length>=4 && term.endsWith('s') && !term.endsWith('ss')) {
    const stems=[term.slice(0,-1)];
    if(/(?:s|x|z|ch|sh)es$/.test(term)) stems.push(term.slice(0,-2));
    if(term.endsWith('ies')) stems.push(term.slice(0,-3)+'y');
    for(const stem of stems) if(stem.length>=3 && index.terms.has(stem) && !seen.has(stem)) { matches.push([stem,6]); seen.add(stem); }
    // A plural nobody wrote down ("tats") still finds the words its singular starts ("tattoo").
    if(!matches.length && stems[0].length>=3) for(const word of index.vocab) if(word.startsWith(stems[0])) { matches.push([word,3]); seen.add(word); }
  }
  if((loose || !typed) && term.length>=4) {
    let near=0;
    for(const word of index.vocab) if(!seen.has(word) && oneEdit(term,word)) { matches.push([word,1]); near++; }
    if(!near && !typed && term.length>=7) for(const word of index.vocab) if(word[0]===term[0] && !seen.has(word) && withinTwoEdits(term,word)) matches.push([word,.5]);
  }
  if(index.cache.size>=150) index.cache.clear();
  index.cache.set(key,matches);
  return matches;
}
// The word search. Returns [record, score] pairs, the best first; `words`, how many words were looked for; and `strict`, the records
// that hold every one of them as typed.
function catalogWordSearch(query,group='') {
  const index=catalogIndex();
  // Raw tables are searched inside their own collection, or everywhere once the player has chosen "Show everything".
  const accepts=d=>group?d.group===group && catalogVisible(d):!(state.spoilers && d.data.table) && catalogVisible(d);
  const queryText=catalogFold(query).replace(/\b(?:grand theft auto|gta)\s*(?:vi|6)\b/g,'').trim();
  catalogSetAside=[];
  if(!queryText) {
    const matches=index.docs.filter(accepts);
    if(group==='Clothes' || group==='Hairstyles') matches.sort((a,b)=>
      Number(Boolean(meowStylePhotos[b.data.style.id]))-Number(Boolean(meowStylePhotos[a.data.style.id])) ||
      Number(Boolean(garmentReference(b.data.style)))-Number(Boolean(garmentReference(a.data.style))) ||
      a.title.localeCompare(b.title));
    return {pairs:matches.map(doc=>[doc,0]),words:0,strict:new Set()};
  }
  const typed=[...new Set(finderTerms(queryText))].filter(Boolean).slice(0,14);
  if(!typed.length) return {pairs:[],words:0,strict:new Set()};
  // The words that carry the question: the typed words without the question words, unless that leaves none.
  const core=typed.filter(term=>!catalogSoftWords.has(term));
  const words=core.length && core.length<typed.length ? core : typed;
  // A word's best score in each document.
  const mapFor=(term,loose)=>{
    const found=new Map();
    for(const [word,quality] of catalogWords(term,index,loose)) {
      const postings=index.terms.get(word);
      for(let i=0;i<postings.length;i+=2) found.set(postings[i],Math.max(found.get(postings[i])||0,quality*postings[i+1]));
    }
    return found;
  };
  // The documents that hold every word and may be shown, with their summed scores.
  const every=maps=>{
    const out=new Map(), [first,...rest]=[...maps].sort((a,b)=>a.size-b.size);
    if(first) for(const [id,score] of first) {
      let total=score;
      for(const map of rest) { const more=map.get(id); if(more===undefined) { total=-1; break; } total+=more; }
      if(total>=0 && accepts(index.docs[id])) out.set(id,total);
    }
    return out;
  };
  // 1. Every word as typed; then the same without the question words. A document found both ways keeps the first score.
  let scores=every(typed.map(term=>mapFor(term)));
  if(words!==typed) for(const [id,score] of every(words.map(term=>mapFor(term)))) if(!scores.has(id)) scores.set(id,score);
  const strict=new Set([...scores.keys()].map(id=>index.docs[id]));
  // 2. Nothing holds every word: allow near misses for all of them ("vice beech", where "beech" starts a real word).
  if(!scores.size) scores=every(words.map(term=>mapFor(term,true)));
  // 3. Still nothing: set aside the words that match nothing at all, but only when real words outnumber them (a real
  // word has three letters or more and is in the index as typed or as the start of a word), so input that is half
  // nonsense or more stays empty. 4. Failing that, or when only one or two documents hold all of three or more words,
  // a document may miss one word, at a cost.
  if(scores.size<3 && words.length>1) {
    const maps=words.map(term=>mapFor(term,true));
    const known=maps.filter(map=>map.size), unmatched=words.filter((term,i)=>!maps[i].size);
    const real=words.filter(term=>term.length>=3 && catalogWords(term,index).some(match=>match[1]===8 || match[1]===4)).length;
    if(real>unmatched.length) {
      if(!scores.size && unmatched.length && known.length) { scores=every(known); if(scores.size) catalogSetAside=unmatched; }
      if(scores.size<3 && known.length>2) {
        const seen=new Map();
        for(const map of known) for(const [id,score] of map) { const entry=seen.get(id) || [0,0]; entry[0]++; entry[1]+=score; seen.set(id,entry); }
        const before=scores.size;
        for(const [id,[count,total]] of seen) if(count>=known.length-1 && !scores.has(id) && accepts(index.docs[id])) scores.set(id,total-20);
        if(!before && scores.size) catalogSetAside=unmatched;
      }
    }
  }
  // A pin whose note is kept back by the story setting is not found by the words of that note, nor a set of trading cards
  // by the name on a card that is.
  if(state.spoilers) for(const id of [...scores.keys()]) {
    const doc=index.docs[id],pin=doc.data.pin,cards=doc.data.item?.category==='Trading cards' && doc.data.item;
    if(pin?!discoveryTextLater(pin):!cards) continue;
    const open=' '+(pin?discoveryWords(pin):normalise([doc.title,doc.group,cards.category,cards.summary,...cards.steps.map(step=>step.title+' '+step.body)].join(' ')))+' ';
    if(words.some(term=>!catalogSetAside.includes(term) && !catalogWords(term,index,true).some(([word])=>open.includes(' '+word+' ')))) scores.delete(id);
  }
  const phrase=typed.join(' '), corePhrase=words===typed?'':words.join(' ');
  const pairs=[...scores].map(([id,score])=>{
    const doc=index.docs[id];
    const style=doc.data.style;
    const shoppingDetail=style ? Number(Number.isFinite(style.price))+Number(Boolean(meowStylePhotos[style.id])) : 0;
    // A title typed in full is that title, also when some of its words are ones the search leaves out ("Prison Tower (6)", "How to get money").
    const named=doc.name===phrase || doc.name===queryText?180:doc.name.startsWith(phrase)?28:corePhrase && doc.name===corePhrase?40:corePhrase && doc.name.startsWith(corePhrase)?14:0;
    return [doc,score+named+catalogPrior(doc)+shoppingDetail];
  }).sort((a,b)=>b[1]-a[1] || a[0].title.localeCompare(b[0].title));
  return {pairs,words:words.length,strict,phrase:catalogFold(query)};
}
// The records for a query, the best first: by their words and, over the whole app and once its table has arrived, by what the query
// means (life/search-meaning.js).
function catalogSearch(query,group='') {
  const hits=catalogWordSearch(query,group);
  catalogClose=false;
  if(group || !hits.words && !normalise(query))return uniqueDiscoveryPlaces(hits.pairs.map(pair=>pair[0]), doc=>doc.data.pin?.id);
  const wanted=doc=>!(state.spoilers && doc.data.table) && catalogVisible(doc);
  return uniqueDiscoveryPlaces(catalogGather(meaningRank(query,hits,wanted),wanted), doc=>doc.data.pin?.id);
}
// The same search over the library alone, for its own search box: the ids of the records the player may open, the best first.
function searchLibrary(text) {
  const group='Reference library',wanted=doc=>doc.group===group && gtaBaseVisible(doc.data.base) && catalogVisible(doc);
  return normalise(text)?meaningRank(text,catalogWordSearch(text,group),wanted,group).map(doc=>doc.data.base[0]):[];
}
// One result for one thing. A vehicle or an animal has a page in the library and up to four older ones (the database, the side profile, the
// study, the compendium). The library page stands for them, where the best of them came. A mission's two walkthroughs are one result, after its
// library page, and map pins of that name follow the page too. Names are compared whatever the order of their words: "Pegassi '96 Infernus", "Pegassi Infernus '96".
const catalogOlder=new Set(['Vehicles','Wildlife','Vehicle silhouettes','Vehicle studies','Vehicle compendium']);
const catalogKey=doc=>doc.key||=doc.name.split(' ').sort().join(' ');
function catalogGather(list,wanted) {
  const index=catalogIndex();
  if(!index.pages) {
    index.pages=new Map();
    for(const doc of index.docs)if(doc.data.base && doc.data.base[2]==='en' && doc.data.base[3]==='GTA VI' && !index.pages.has(catalogKey(doc)))index.pages.set(catalogKey(doc),doc);
  }
  const out=new Set(),first=new Map();
  for(const doc of list) {
    const key=catalogKey(doc),older=catalogOlder.has(doc.group),task=['guide','mission'].includes(doc.data.item?.type),page=index.pages.get(key);
    const stands=page && wanted(page)?page:null;
    if(stands && stands!==doc && (older || task || doc.data.pin))out.add(stands);
    if(older || task) {
      if(older && stands || first.has(key))continue;
      first.set(key,doc);
    }
    out.add(doc);
  }
  return [...out];
}

const catalogPlateFile=(plate,thumb=false)=>ASSETS+'plates/'+plate.id+(thumb?'-thumb':'')+'.webp';
let catalogAsked=[]; // the words of the search on screen
// One short line that helps to choose: what it is, then the one thing that tells it from the next. The game comes first if it is an older one.
const catalogKinds={Apps:'App',Lists:'List','App destinations':'Screen',Vehicles:'Vehicle',Wildlife:'Animal',Trophies:'Trophy',Clothes:'Clothes',Hairstyles:'Hairstyle','Trading cards':'Trading card','Console controls':'Control','GTA VI cast':'Character',
  'GTA VI regions':'Region','Radio tracks':'Song',Wallpapers:'Wallpaper','Vehicle silhouettes':'Vehicle','Vehicle studies':'Vehicle','Map editions':'Map','Classic cast':'Older games','Leonida sightings':'Seen in the trailers','Florida counterparts':'Real place'};
const catalogItemKinds={region:'Region',place:'Place',guide:'Walkthrough',mission:'Mission',station:'Radio station'};
function catalogLine(doc) {
  const {base,pin,item}=doc.data;
  if(base)return libraryCardLine(base)+(base[2]==='en'?'':' · '+(doc.meta.split(' · ')[2] || 'Other language'));
  if(pin)return doc.meta;
  if(doc.data.set)return ['Trading card',...doc.meta.split(' · ').filter(part=>part.trim())].join(' · ');
  if(doc.group==='Lists')return 'List · '+doc.meta.split(' · ')[0];
  const meta=['region','mission'].includes(item?.type) || doc.group==='Apps' || doc.meta===doc.group?'':doc.meta.split(' · ').filter(part=>part.trim()).join(' · ');
  return [item?catalogItemKinds[item.type]:catalogKinds[doc.group] || doc.group,meta].filter(Boolean).join(' · ');
}
// A row without a picture has the symbol of its app or its kind.
const catalogGlyphs={Trophies:'trophies',Clothes:'wardrobe',Hairstyles:'wardrobe',Wardrobe:'wardrobe',Vehicles:'vehicles',Wildlife:'wildlife','GTA VI cast':'characters','Radio tracks':'radio','Radio stations':'radio','Trading cards':'collectibles','Console controls':'guides',Maps:'map','Map editions':'map',Inventory:'weapons'};
const catalogBaseGlyphs={Vehicles:'vehicles',Weapons:'weapons',Animals:'wildlife',Characters:'characters',Properties:'properties','Radio Stations':'radio',Missions:'missions',Strangers:'missions'};
function catalogGlyph(doc) {
  const app=['Apps','Lists','App destinations'].includes(doc.group) && phoneApps.find(one=>doc.path===one.route || doc.path.startsWith('#app/'+one.id+'/')),{item,base,pin}=doc.data;
  const glyph=app?app.glyph || app.id:pin?'pin':doc.meta==='Radio station'?'radio':item?{guide:'guides',mission:'missions',station:'radio',place:'map',region:'map'}[item.type] || 'field':base?catalogBaseGlyphs[base[4]] || 'guides':catalogGlyphs[doc.group] || 'field';
  return '<span class="shop-match-thumb search-glyph" aria-hidden="true"'+(app?' style="'+appPaint(app)+'"':'')+'>'+phoneGlyph(glyph)+'</span>';
}
// `twin` is the map pin of the same name that this row stands for as well (catalogPick).
function catalogRow(doc,twin) {
  let preview=doc.data.pin?pinPreviewButton(doc.path,doc.title):twin?pinPreviewButton(twin.path,twin.title):'';
  if(doc.data.style) {
    const pins=styleShopTargets(doc.data.style);
    if(pins?.size===1) {
      const [pin]=pins.values();
      preview=pinPreviewButton(discoveryPinHref(pin.id)+'/style/'+doc.data.style.id,pin.name);
    }
  }
  // Every row that has a picture shows it, not only clothes. A pin keeps the map's rule for spoiler-sensitive layers.
  const image=doc.data.style || (doc.data.pin && !discoveryThumbOk(doc.data.pin)) ? null : catalogImage(doc);
  const opened=typeof youOpened==='function' && youOpened(doc);
  return '<li class="search-row">'+(doc.data.style?picture(styleFile(doc.data.style),'','shop-match-thumb'):image?'<img class="shop-match-thumb" data-thumb src="'+esc(image[0])+'" alt="" loading="lazy" decoding="async">':catalogGlyph(doc))+
    '<span class="search-words">'+catalogAnchor(doc.path,doc.title,'data-action="discovery-search"')+' <small>'+esc(catalogLine(doc))+(opened?'<span class="search-opened">Opened before</span>':'')+'</small>'+catalogRealNote(doc,catalogAsked)+'</span>'+preview+'</li>';
}
// Why a vehicle or gun is in the list when its own name does not say so.
const catalogRealNote=(doc,terms)=>{
  if(!doc.data.real)return '';
  const name=' '+doc.name,real=' '+catalogFold(doc.data.real);
  return terms.some(term=>term.length>2 && real.includes(' '+term) && !name.includes(' '+term))?'<small class="search-real">Based on '+esc(doc.data.real)+', a guide says</small>':'';
};
// Back from a result returns to the list it came from, with the same words, order and place, so that results can be compared. The lists
// are kept for this visit only. The history entry Search was open on has the number of its list: on a phone that is Search's own entry
// (mobile-navigation.js), on a wide screen the page under it. Going back adds no entry.
const searchScroller=()=>[utilityDialog,...utilityDialog.querySelectorAll('*')].find(node=>node.scrollHeight>node.clientHeight+1 && /auto|scroll/.test(getComputedStyle(node).overflowY));
function searchKeep() {
  const field=document.getElementById('global-search'),id=history.state?.searchList;
  if(!id || !utilityDialog.open || !field || !normalise(field.value))return;
  searchLists.set(id,{query:field.value,top:searchScroller()?.scrollTop || 0,order:[...document.querySelectorAll('#global-results .search-row .search-words a')].map(link=>link.hash)});
  searchTaken=id;
  setTimeout(()=>{if(searchTaken===id){searchTaken=0;searchLists.delete(id);}}); // it led nowhere
}
document.addEventListener('click',event=>{if(event.target.closest?.('#global-results a[href], #global-results .result-main'))searchKeep();},true);
function searchShow(left) {
  openUtility('search');
  const field=document.getElementById('global-search');
  if(!left || !field)return;
  field.value=left.query;field.dispatchEvent(new InputEvent('input',{bubbles:true}));
  const rows=document.querySelector('#global-results .search-ranked ul'),at=row=>{const place=left.order.indexOf(row.querySelector('.search-words a')?.hash);return place<0?99:place;};
  if(rows)rows.append(...[...rows.children].sort((a,b)=>at(a)-at(b))); // what was just opened counts for more from the next search on
  if(mobileNavigation.matches)field.blur(); // the list, not the keyboard
  const box=searchScroller();
  if(box)box.scrollTop=left.top;
}
// Phone: the player has come to Search's own entry, from a result or with Forward.
function searchReturn() {
  const left=searchLists.get(history.state?.searchList),drawn=renderedRouteHash===location.hash;
  if(!left && !drawn){history.back();return;} // the list is gone (a reload, or the memory was cleared): on to the page it was opened from
  if(!drawn)applyRoute();
  searchShow(left);
}
// Wide screen: the player has come to the page Search was open on.
addEventListener('popstate',()=>{
  if(mobileNavigation.matches)return;
  if(utilityDialog.open && utilityKind==='search' && renderedRouteHash!==location.hash)closeUtility();
  const id=history.state?.searchList,left=searchLists.get(id);
  if(left)setTimeout(()=>{
    if(utilityDialog.open || history.state?.searchList!==id)return;
    searchLists.delete(id); // once: the same page reached again later has nothing over it
    searchShow(left);
  },60);
},true);
// One answer above the results when the words are plainly a question the records answer (intelQuick, intel-engine.js).
function catalogAnswer(query) {
  const answer=typeof intelQuick==='function'?intelQuick(query):null;
  return answer?'<section class="intel-card" aria-label="Answer">'+intelAnswerMarkup(answer,{compact:mobileNavigation.matches?1:3}).replaceAll('<a href=','<a data-action="discovery-search" href=')+
    '<a class="button intel-card-open" data-action="discovery-search" href="#assistant/ask/'+encodeURIComponent(query.trim())+'">Open in Intel</a></section>':'';
}
// Half-typed words give half answers ("under 5" on the way to "under 50k"), so the card waits for a pause in the typing.
// Enter does not wait.
let catalogAnswerWait=0;
function catalogAnswerSoon(query) {
  clearTimeout(catalogAnswerWait);
  // With the engine here the card takes its place at once, still blank, so that the results do not move under a finger when it is shown.
  const card=lateMissing('intel') || intelUnsure(query)?null:catalogAnswer(query);
  if(card==='')return '<div class="intel-slot"></div>';
  catalogAnswerWait=setTimeout(catalogAnswerShow,450);
  if(card)return '<div class="intel-slot intel-waiting">'+card+'</div>';
  return '<div class="intel-slot" data-query="'+esc(query)+'"></div>';
}
function catalogAnswerShow() {
  clearTimeout(catalogAnswerWait);
  document.querySelector('#global-results .intel-waiting')?.classList.remove('intel-waiting');
  const slot=document.querySelector('#global-results .intel-slot[data-query]');
  if(!slot || slot.parentElement.contains(document.activeElement))return; // the player is already among the results
  const query=slot.dataset.query;
  delete slot.dataset.query;
  const fill=()=>{if(slot.isConnected && !slot.parentElement.contains(document.activeElement))slot.innerHTML=catalogAnswer(query);};
  const show=()=>intelUnsure(query)?intelPassages().then(fill):fill();
  if(lateMissing('intel'))latePart('intel').then(show).catch(()=>{});else show(); // no card if the engine cannot be fetched; the results stand
}
// The rows of the search box: the best of the list, whatever kind they are. A name comes once, and a street with eight shops does not fill
// it: after four map pins, two of them in the first five rows, the next ones wait until everything else has had a turn.
// A page that keeps the name of the one map pin called the same (a shop's guide entry, a vehicle and where it is parked) is noted in
// `twins`, a Map the caller gives, so that its row can offer that pin's map preview: one row, both destinations.
function catalogPick(matches,most,twins) {
  const picked=[],later=[],names=new Map(),paths=new Set();let pins=0;
  for(const doc of matches.slice(0,200)) {
    if(picked.length===most)break;
    if(paths.has(doc.path))continue; // "Cheats" and "Cheat codes" are one screen
    paths.add(doc.path);
    const same=names.get(doc.name) || 0;
    if(doc.data.pin && pins>=(picked.length<5?2:4) || same){later.push(doc);continue;}
    if(doc.data.pin)pins++;
    names.set(doc.name,same+1);picked.push(doc);
  }
  const rows=[...picked,...later.slice(0,most-picked.length)];
  if(twins) {
    const pinned=new Map();
    for(const doc of matches.slice(0,200))if(doc.data.pin)pinned.set(doc.name,pinned.has(doc.name)?null:doc); // null: more than one pin has the name
    // A row that stands for many places (a list such as "Pay 'n' Spray", an app, a region) is not the one pin of its name.
    const many=doc=>doc.data.list || ['Lists','Apps','App destinations'].includes(doc.group) || doc.data.item?.type==='region';
    for(const doc of rows) {
      const pin=pinned.get(doc.name);
      if(pin && !doc.data.pin && !doc.data.style && !many(doc) && !rows.includes(pin))twins.set(doc,pin);
    }
  }
  return rows;
}
function catalogGlobal(query,save) {
  const matches=catalogSearch(query),aside=catalogClose?[]:catalogSetAside,terms=finderTerms(query);
  catalogAsked=terms;
  const twins=new Map(),rows=catalogPick(matches,12,twins);
  // A walkthrough or a mission keeps its row with the Add to session button; any other page with a pin of its name has the row with the map preview.
  const saved=doc=>save && doc.data.item && !(twins.has(doc) && !['guide','mission'].includes(doc.data.item.type));
  const note=catalogClose?'<p class="search-aside">Found by meaning. Your exact words may not be in them.</p>':
    aside.length?'<p class="search-aside">Nothing matches '+aside.map(word=>'“'+esc(word)+'”').join(', ')+'. Showing results for the other words.</p>':'';
  const list=rows.length?'<section class="map-search-matches search-ranked"><h3>'+(catalogClose?'Closest matches':'Best matches')+'</h3>'+note+'<ul>'+
    rows.map(doc=>saved(doc)?'<li class="search-saved">'+resultRow(doc.data.item,save)+'</li>':catalogRow(doc,twins.get(doc))).join('')+'</ul></section>':'';
  const help='<p class="search-none">No catalog matches. Try a name, district or shorter spelling'+(meaningReady()?', or say what you want to do in a few plain words':'')+'.</p>'+
    '<nav class="search-help" aria-label="Other ways to look">'+[['#assistant/ask/'+encodeURIComponent(query.trim()),'Ask Intel'],['#catalog','Browse everything'],['#guides','Guides and missions']]
      .map(([path,label])=>catalogAnchor(path,label,'class="button" data-action="discovery-search"')).join(' ')+'</nav>';
  return (save?'':catalogAnswerSoon(query))+list+finderLinks(terms,new Set(rows.flatMap(doc=>[doc.path,doc.name])))+
    (matches.length?catalogAnchor('#catalog/search/'+encodeURIComponent(query),(matches.length===1?'See 1 result':'See all '+matches.length.toLocaleString()+' results'),'class="button" data-action="discovery-search"'):help)+
    catalogMapLink(terms.join(' ')||query);
}
// Where the map goes on: how many places it has for these words. Before a chapter is chosen the map names more of them than the list does.
// Words that match no place are compared with every name for their spelling, so the count waits for a pause in the typing.
let catalogMapWait=0;
function catalogMapLink(words) {
  clearTimeout(catalogMapWait);
  catalogMapWait=setTimeout(()=>{
    const link=document.querySelector('#global-results .atlas-crosslink[data-words]');
    if(!link || link.dataset.words!==words)return;
    const source=discoveryRecords(),query=discoveryQuery(words),type=discoveryExactType(source,query);
    const found=type?{items:discoveryRows().filter(row=>type.has(discoveryType(row)))}:searchOpenMap(discoverySearchIndex(source),query,[],[],9999),places=found.fuzzy?0:uniqueDiscoveryPlaces(found.items).length;
    if(places)link.textContent=places.toLocaleString('en-GB')+(places===1?' place':' places')+' on the map for “'+words+'”';
  },400);
  return '<a class="atlas-crosslink" data-action="discovery-search" data-words="'+esc(words)+'" href="#discover/search/'+encodeURIComponent(words)+'">Search the map for “'+esc(words)+'”</a>';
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
    const real=floridaPhotoFor(place);
    const photo=real?'<figure class="catalog-figure"><a href="'+hdImagePath(real)+'" aria-label="Enlarge '+esc(real.title)+'">'+
      picture(hdImageFile(real,'screen'),real.caption)+'</a><figcaption>Real Florida · '+esc(real.title)+' · Tap to enlarge</figcaption></figure>':'';
    const gameImage=place.frame?KIT+'screenshots/'+place.frame+'.webp':
      pin?.shot?discoveryCaptureBase+encodeURIComponent(pin.shot):'';
    const frame=gameImage?'<figure class="catalog-figure">'+picture(gameImage,place.name+' in GTA VI')+
      '<figcaption>'+esc(place.name)+(place.frame?' · GTA VI regional still':' · Gameplay photograph at the recorded pin')+'</figcaption></figure>':'';
    const coordinates=Number.isFinite(place.latitude) && Number.isFinite(place.longitude)?
      '<dt>Real-world coordinates</dt><dd>'+esc(place.latitude.toFixed(5)+'°, '+place.longitude.toFixed(5)+'°')+'</dd>':'';
    const confidence={press:'Press reporting',community:'Community identification',official:'Official material',unverified:'Unverified identification'};
    const description=place.place || (real?'A real-world view of '+real.title+' for comparison.':'A Florida counterpart has yet to be identified.');
    return '<h2>'+(place.sighting?'Leonida sighting':'Florida counterpart')+'</h2><p>'+esc(description)+'</p><dl>'+coordinates+'<dt>How it was identified</dt><dd>'+
      esc(confidence[place.confidence] || place.confidence)+'</dd></dl>'+gameMap+
      (frame || photo?'<div class="landmark-images">'+frame+photo+'</div>':'')+
      (coordinates?'<p class="fine">Game pins use the Leonida atlas. The coordinates above locate the Florida site.</p>':'');
  }
  if(plate) {
    const address=catalogPlateFile(plate);
    const master=wallpaperByPlate.get(plate.id);
    const shopPin = [['stock-305','clothing-001'],['sara-s','haircut-001'],['electric-fang','tattoo-001']].find(([prefix])=>plate.id.startsWith(prefix));
    return '<figure class="catalog-figure">'+(plate.panorama?'<div tabindex="0" aria-label="Scrollable terrain profile" class="relief-scroll">'+picture(address,plate.title)+'</div>':picture(address,plate.title))+'<figcaption>'+esc(pictureKind(plate.author || 'none'))+' · '+esc(plate.edition.replaceAll('-',' '))+' · '+plate.size.join(' × ')+'</figcaption></figure>'+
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
    '<p class="fine">Some names are inferred from save data. Confidence is shown where it is recorded.</p>';
}
function catalogImage(doc,who) {
  if(doc.data.base?.[5])return [gtaBasePhoto(doc.data.base[5],'thumb'),doc.data.base[4]];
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
  if(florida) {
    const real=floridaPhotoFor(florida);
    if(real) return [hdImageFile(real,'thumb'),'Real Florida photograph'];
  }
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
      if(record && gtaBaseVisible(record) && !gtaBaseHiddenPhotos.has(id))files.push([gtaBasePhoto(id),'Image',size,'',name,record]);
    }
  } catch {referenceUnavailable=true;}
  if(!list.isConnected) return;
  let limit=30;
  const draw=()=>{
    const words=normalise(search.value).split(' ').filter(Boolean);
    const found=files.filter(([path,type,,,name,record])=>{
      if(kind.value && type!==kind.value)return false;
      if(!words.length)return true;
      const terms=normalise(record?record[1]+' '+name:path);
      return words.every(word=>terms.includes(word));
    });
    count.textContent=found.length.toLocaleString()+' of '+files.length.toLocaleString()+' files'+(referenceUnavailable?' · the library’s pictures are unavailable':'');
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
      node.src=type==='Image'?photoCardFile(path):path;body.append(node);
      if(type==='Image' && androidPhotoPack() && !navigator.connection?.saveData){
        const original=androidPhotoPack()[path] || path;
        if(original!==node.getAttribute('src')) upgradePhoto(node,original,()=>row.open);
      }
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
  const local = parts[1] === 'gtabase' && gtaBaseById.get(parts[2]) ||
    ['plate','card','record','style','florida','study','control'].includes(parts[1]);
  if (!baseComplete && !local) return baseWait(renderCatalog);
  if(parts[1]?.split('?')[0]==='gtabase')return parts[2]?renderBaseRecord(parts[2],parts[3]==='heatmap'):renderBaseLibrary();
  if(parts[1]==='assets') return renderMediaIndex();
  if(!['plate','card','florida','study','control'].includes(parts[1]) && catalogWait(main,renderCatalog)) return;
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
  const group=(['owned','group','photos'].includes(parts[1])?decode(parts[2]):'').replace(/^GTA Base$/,'Reference library'); // its name in links made before 2.4
  const query=parts[1]==='search'?decode(parts[2]):decode(parts[3]);
  const groups=[...new Set(catalogIndex().docs.filter(catalogVisible).map(d=>d.group))];
  main.innerHTML='<section class="page-shell catalog-page">'+'<header class="page-heading"><div><h1>Browse</h1><p></p></div></header>'+
    '<nav class="catalog-shelves browse-covers" aria-label="Visual collections">'+browseCovers()+'</nav>'+
    '<nav class="shop-browse" aria-label="Catalog collections"><a id="catalog-picture-link" href="#catalog/photos">'+(photos?'All records':'Picture index')+'</a><a href="#catalog/gtabase">Reference library</a><a href="#catalog/assets">Media archive</a></nav><div class="research-filters"><label>Search the catalog<input id="catalog-query" type="search" maxlength="120" value="'+esc(query)+'"></label><label>Collection<select id="catalog-group" aria-label="Collection">'+choices([['','All collections'],...groups.map(g=>[g,g])],group)+'</select></label></div><div id="shop-filters" class="research-filters"><label>Character<select id="shop-who"><option>Both characters</option><option>Jason</option><option>Lucia</option></select></label><label>Shopping checklist<select id="shop-status"><option>All items</option><option>Still to get</option><option>In collection</option></select></label><label class="shop-ready"><input id="shop-exact-photo" type="checkbox"> Exact gameplay photos</label><label class="shop-ready"><input id="shop-ready" type="checkbox"> With price and exact shop pin</label></div><div id="catalog-list"></div></section>';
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
// The search box by keyboard: Down goes into the results, Up and Down move through them, Up from the first (or any letter)
// goes back to the field, and Enter in the field opens the answer in Intel or, without one, the first result.
document.addEventListener('keydown',event=>{
  const box=document.getElementById('global-results'),field=document.getElementById('global-search');
  if(!box || !field || event.ctrlKey || event.metaKey || event.altKey || event.isComposing)return;
  const inField=event.target===field;
  if(!inField && !box.contains(event.target))return;
  const stops=[...box.querySelectorAll('a[href],button.result-main')].filter(node=>node.offsetParent && node.tabIndex>=0);
  if(event.key==='Enter' && inField){
    const asked=field.value;
    if(!normalise(asked))return;
    event.preventDefault();
    const open=()=>{
      if(!field.isConnected || field.value!==asked || document.activeElement!==field)return; // the player has gone on
      catalogAnswerShow();
      (box.querySelector('.intel-card-open') || [...box.querySelectorAll('a[href],button.result-main')].find(node=>node.offsetParent && node.tabIndex>=0))?.click();
    };
    // In the first seconds of a visit the engine may still be on its way: give it a moment, then open the first result.
    if(lateMissing('intel'))Promise.race([latePart('intel'),new Promise(done=>setTimeout(done,1500))]).then(open,open);else open();
    return;
  }
  if(event.key==='ArrowDown' || event.key==='ArrowUp' || (!inField && (event.key==='Home' || event.key==='End'))){
    if(!stops.length || !normalise(field.value))return;
    if(inField)box.querySelector('.intel-waiting')?.classList.remove('intel-waiting');
    const down=event.key==='ArrowDown',at=inField?-1:stops.includes(event.target)?stops.indexOf(event.target):stops.findIndex(node=>node.closest('li')?.contains(event.target));
    if(inField && !down)return;
    event.preventDefault();
    const to=event.key==='Home'?0:event.key==='End'?stops.length-1:at+(down?1:-1);
    if(to<0){field.focus();return;}
    const next=stops[Math.min(to,stops.length-1)];
    next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
  }else if(!inField && (event.key==='Backspace' || event.key.length===1 && event.key!==' '))field.focus(); // keep typing
});
