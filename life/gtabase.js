/* Only local records and local media are rendered. Source URLs live in Credits. */
// gtabase-covers.js picks each record's cover (GTA Base often lists a map of the spawn point first) and names the
// placeholder art that stands in for a missing picture. An empty cover means no picture is shown for the record.
// Many of these pictures are Rockstar's own screenshots, which the app already holds in better copies (life/official-frames.js).
const officialFrames=new Map();
for(const [frame,ids] of Object.entries(officialFrameTable.frames))for(let i=0;i<ids.length;i+=8)officialFrames.set(ids.slice(i,i+8),frame);
const officialFrame=id=>id.startsWith('pic/')?'official/'+id.slice(4):id.startsWith('hd/')?id.slice(3):officialFrames.get(id.slice(0,8)) || ''; // pic/ and hd/: ones the record did not come with
const officialSource=id=>officialFrameTable.cuts[officialFrame(id)] || officialFrame(id); // a crop and its whole frame count as one picture
const gtaBaseHiddenPhotos=new Set(gtaBaseCovers.hide),gtaBaseMapPhotos=new Set(gtaBaseCovers.maps);
const gtaBaseById = new Map();
function baseRegister(rows) {
  for (const row of rows) {
    const cover = officialFrameTable.covers[row[0]] ?? gtaBaseCovers.covers[row[0]];
    if (cover !== undefined) row[5] = cover || '';
    gtaBaseById.set(row[0], row);
  }
  for (const [id, stays] of Object.entries(gtaBaseMoved)) gtaBaseById.set(id, gtaBaseById.get(stays));
}
baseRegister(gtaBaseRows);
function restoreStarterLibrary(rows) {
  gtaBaseRows.splice(0,gtaBaseRows.length,...rows);
  baseRegister(gtaBaseRows);
}
let baseComplete = false, baseLoading = null;
// Only the non-startup cover overrides and the map-photo labels are deferred.
// If the art table fails, keep text searchable and hide unclassified images.
let artworkLoading, pendingCovers;
function baseArtwork() {
  if (!window.leonidaLibraryArt) return Promise.resolve();
  return artworkLoading ||= window.leonidaLibraryArt().then(({covers,maps}) => {
    if (!plain(covers) || !Array.isArray(maps)) throw Error('Missing artwork index');
    Object.assign(gtaBaseCovers.covers,covers);
    for (const id of maps) gtaBaseMapPhotos.add(id);
    if (pendingCovers) {
      for (const [row,original] of pendingCovers) {
        const cover=covers[row[0]];
        row[5]=cover === undefined ? original : cover || '';
      }
      pendingCovers=null;
    }
    delete window.leonidaLibraryArt;
  }).finally(() => { artworkLoading=null; });
}
async function baseExpand(retry) {
  const path = ASSETS+'gtabase/library.json';
  const response = await fetch(path+(retry ? '?again='+Date.now() : ''));
  if (!response.ok) throw Error('Library unavailable');
  const bytes = await response.arrayBuffer();
  if (crypto.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(hash, b => b.toString(16).padStart(2,'0')).join('') !== baseLibraryDigest) throw Error('Wrong library edition');
  }
  // Restore the original order before exposing any rows. Full-text postings are offsets into it.
  let index = 0;
  const rows = JSON.parse(new TextDecoder().decode(bytes)).map(row => row ?? gtaBaseRows[index++]);
  if (index !== gtaBaseRows.length || rows.some(row => !Array.isArray(row) || row.length < 7)) throw Error('Incomplete library');
  try { await baseArtwork(); } catch {
    pendingCovers=new Map();
    for (const row of rows) {
      if (gtaBaseById.has(row[0]) || officialFrameTable.covers[row[0]] !== undefined) continue;
      pendingCovers.set(row,row[5]);
      row[5]='';
    }
  }
  baseRegister(rows);
  gtaBaseRows.splice(0, gtaBaseRows.length, ...rows);
  companionIndex = dispatchTitles = youWeights = null;
  baseComplete = true;
}
function baseLoad() {
  if (window.leonidaLoadScreens) return window.leonidaLoadScreens().then(()=>baseLoad(),()=>false);
  if (baseComplete && pendingCovers) return baseArtwork().then(()=>true,()=>true);
  return baseLoading ||= baseExpand(false).catch(() => baseExpand(true)).then(() => true, () => {
    baseLoading = null;
    return false;
  });
}
function baseWait(render) {
  const hash = location.hash;
  main.innerHTML = '<section class="page-shell"><p role="status">Opening the full library…</p></section>';
  const host = main.firstElementChild;
  baseLoad().then(ok => {
    if (!host.isConnected || hash !== location.hash) return;
    if (ok) { renderHeader(); render(); return; }
    host.innerHTML = '<p role="status">The full library could not load. Check your connection.</p><button class="button" type="button">Try again</button>';
    host.querySelector('button').onclick = () => baseWait(render);
  });
}
const gtaBaseNames={en:'English',de:'Deutsch',es:'Español',fr:'Français',it:'Italiano',pt:'Português'};
const gtaBaseSafe=new Set(['Vehicles','Weapons','Animals','Properties','Radio Stations','Artworks','Covers','Screenshots']);
// What the story setting lets through. The setting itself is in state.js (storyLevel, storyChosen, storyChapter).
// storyAllows(chapter): may something from this chapter be shown? A chapter nobody knows (null) is only for "Show everything".
// storyRecordChapter(id): the chapter a GTA Base record is first met in, or null. Missions come from intel-data.js, the
// rest from the table build-story.py writes into story-data.js.
// Until the player has said where they are, no story record is open: that is what the app did before there were levels.
const storyReach=()=>storyLevel()==='all'?Infinity:storyLevel()==='where' && storyChosen()?state.chapter:-1;
const storyAllows=chapter=>!state.spoilers || Number.isInteger(chapter) && chapter<=storyReach();
// Homes and map pins are named by a place, so they are measured differently. Somebody who has not said where they are is
// in Chapter 1 here, as the story setting implies ("Up to where I am"). storyHomeReach(): how far the homes and garages
// the story hands out may be shown; at "Hide the story" and "Gameplay only" that is the place the player gave, if any.
const storyPinReach=()=>!state.spoilers?Infinity:storyChosen()?Math.max(0,storyReach()):1;
const storyHomeReach=()=>!state.spoilers?Infinity:storyChosen()?Math.min(5,storyChapter()):1;
const storyHomeGroups=new Set(['Properties','Immobilien','Propiedades','Proprietes','Proprieta','Propriedades']);
// The chapter of a map pin (storyPins in story-data.js): null for a pin the table has nothing to say about, -1 for a garage
// outside the story, and 6, so only for "Show everything", for a home the table does not know.
let storyChapterByPin=null;
function storyPinChapter(row){
  if(!storyChapterByPin && typeof storyPins!=='undefined')
    storyChapterByPin=new Map(Object.entries(storyPins).flatMap(([chapter,ids])=>ids.split(' ').map(id=>[id,chapter==='open'?-1:Number(chapter)])));
  return storyChapterByPin?.get(row.id)??(row.kind==='safehouse'?6:null);
}
const storyNoteChapter=row=>typeof storyPinNotes==='undefined'?6:Number(Object.entries(storyPinNotes).find(([,ids])=>ids.split(' ').includes(row.id))?.[0]??0);
let storyChapterById=null;
function storyRecordChapter(id){
  if(!storyChapterById){
    if(typeof storyRecords==='undefined' || typeof intelData==='undefined')return null; // still loading: hidden, as before
    storyChapterById=new Map();
    for(const [chapter,ids] of Object.entries(storyRecords))for(const key of ids.split(' '))storyChapterById.set(key,Number(chapter));
    for(const mission of intelData.missions)if(Number.isInteger(mission.chapter))storyChapterById.set(mission.id,mission.chapter);
    // A guide article has no chapter of its own. One that the Chapters app sends people to opens with that chapter.
    const point=(id,chapter)=>{const row=gtaBaseById.get(id);if(row && !gtaBaseSafe.has(row[4]) && !storyChapterById.has(id))storyChapterById.set(id,chapter);};
    for(const gate of storyFacts.gates)for(const step of gate.before)if(step.link)point(step.link.split('/').pop(),gate.chapter);
    for(const row of storyFacts.missables)if(row.recordId)point(row.recordId,row.chapter);
  }
  return storyChapterById.get(id)??null;
}
// Names that belong to chapters after `limit`: missions, strangers and the cast, with the short forms the texts use.
// Case matters, and a name shared with an earlier chapter is not one. A common word can hide a harmless line; that is
// the cheaper mistake. People are also known without their capitals ("for moses"), unless the name is then a word, in
// English or in a language of the records (storyLowNot); mission titles are not ("checking out", "sunset").
// The second line is for the people added on 10 December 2026: each word is also a shop, a place, an animal, a song or somebody
// else in texts that were open before, so only the full name waits for its chapter ("Nicole Park", not the Nicole on a trading card).
const storyNameNot=new Set(['President','Doctor','Mister','Papa','Scarlet','Grant','Priest','Caminos','Pillar','Delight','West','Duval',
  'Aunt','Cecilia','Dante','Dodo','Fresh','Jeff','Kevin','Mario','Nate','Nicole','Park','Richardson','Wang','Cristóbal']);
const storyLowNot=new Set('audacity bailey benedict bill billy chase cisco delgado dunk gallo joey kirk león linda mangrove manuel pete pilot randy rosebud russo tomas'.split(' '));
const storyLeads=new Set(['Jason Duval','Lucia Caminos']); // the two people you play are no secret at any level
const storyFlat=content=>Array.isArray(content)?content.map(storyFlat).join(' '):String(content??'');
const storyPlain=text=>storyFlat(text).replace(/[‘’]/g,"'").replace(/[“”]/g,'"');
// A Chapter 4 mission shares its name with the neighbourhood, and a biker gang is called Final Chapter: neither gives anything away.
const storyPlaceNames=new Set(['Ocean Beach']),storyGangName=/\bFinal Chapter\b/g;
// Streets, shop signs, players on trading cards and paint jobs that share a word with a later name and are something else.
// The last three are the names of things: two vehicles and a place called after a group, and a motorcycle called after a person.
// A name stays a name; a sentence that says who the group or the person is waits for the chapter (storyLaterPattern).
const storyOtherNames=/\b(?:Sunset (?:Blvd|Boulevard|Dr|Drive|RV Park|Sanchez|Baller)|Neon Sunset|(?:Elias|Christian) Delgado|Delgado & Sons|Noah Marcus|Kyle Lewicki|Bill Norton|Lori Scott|Brian Bradley|Hampton Social|Pizza Pete|Brian's Boat Works|Dunk's Bar|Randy's Big Gas Mart|Coffee Break Cafe|(?:Police|Car) Chase|Ernesto's Pawn|Ernesto Ferro|Karim Denz|Cellerica (?:Caddy|Shamal)|Chateau Cellerica|KD's SFB 1000)\b/g;
// Homes under the names that only a home has. A hotel or a tower is also a public place, so its plain name counts only
// when it is all the text there is: that is how a home is listed. Two garages are also known by their street alone.
const storyHomeNames={2:['Starlet Motel Safehouse'],3:['Bayside Apartment','Bayside apartment','Bayside Apartments',"Lucia's Apartment","Lucia's apartment"],4:['Room 701','room 701','Thompson Court'],5:['NE 15th Street']};
const storyHomeAlone={2:['Starlet Motel'],3:[],4:['The Y Hotel','Y Hotel','Y Vice City'],5:['Pegassi Residences']};
const storyEscape=name=>name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const storyLaterNames=new Map();
function storyLaterPattern(limit){
  if(!storyLaterNames.has(limit)){
    if(storyRecordChapter('')===null && !storyChapterById)return null;
    const early=new Set(),late=new Set();
    for(const row of gtaBaseRows){
      // A group with a chapter (Cellerica, Dodos Rising) waits like a person does, under its whole name.
      if(row[2]!=='en' || row[3]!=='GTA VI' || !['Missions','Strangers','Side Missions','Characters','Properties','Gangs'].includes(row[4]))continue;
      const chapter=storyRecordChapter(row[0]);if(chapter===null)continue;
      if(storyLeads.has(row[1]) || Object.values(storyHomeAlone).flat().includes(row[1]))continue;
      const title=storyPlain(row[1]),names=[title,title.replace(/\s*\(.*\)/,'')];
      // The same title as others write it: "Back In The Game" for "Back in the Game", and without its dots.
      names.push(names[1].replace(/ (the|an?|of|in|to|and|for|on)(?= )/g,word=>' '+word[1].toUpperCase()+word.slice(2)).replace(/\s*…$/,''));
      if(row[4]==='Characters'){
        const nick=title.match(/"(.+?)"/)?.[1],words=title.replace(/"(.+?)"\s*/,'').split(' ');
        if(nick)names.push(nick);
        names.push(words.join(' '));
        for(const word of [words[0],words.at(-1)])if(word.length>3 && !storyNameNot.has(word))names.push(word);
        names.push(...names.map(name=>name.toLowerCase()).filter(name=>name.length>3 && !storyLowNot.has(name)));
      }
      for(const name of names)(chapter>limit?late:early).add(name);
    }
    const later=table=>Object.entries(table).flatMap(([chapter,names])=>chapter>limit?names:[]);
    for(const name of later(storyHomeNames))late.add(name);
    // Two capitals are a name too ("KD"); two other letters are not.
    const list=[...late].filter(name=>(name.length>2 || /^\p{Lu}{2}$/u.test(name)) && !early.has(name) && !storyPlaceNames.has(name)).sort((a,b)=>b.length-a.length);
    storyLaterNames.set(limit,list.length?RegExp('(?:^|[^\\p{L}\\d])(?:'+list.map(storyEscape).join('|')+')(?![\\p{L}\\d])'+
      later(storyHomeAlone).map(name=>'|^\\s*'+storyEscape(name)+'\\s*$').join(''),'u'):/(?!)/);
  }
  return storyLaterNames.get(limit);
}
const storyEndWords=/\b(?:endings?|finale|epilogue|(?:the|end) credits|(?:final|last) (?:mission|heist|chapter)|post-?game|(?:after|finish|finished|finishing|complete|completing|completed|beat|beating) (?:the )?(?:main |whole |entire )?story)\b/i;
const storyChapterWord=/(?:chapters?|kapitel|chapitres?|cap[ií]tulos?|capitol[oi])\s*(\d)(?:\s*(?:-|–|to|and|&)\s*(\d))?/gi;
// True when a text names nothing from later than the player is. "Gameplay only" reads as a player who has not started.
function storyTextOk(text,limit=Math.max(0,storyReach())){
  if(!state.spoilers)return true;
  const flat=storyPlain(text),names=storyLaterPattern(limit);
  if(!names)return false;
  for(const hit of flat.matchAll(storyChapterWord))if(Math.max(Number(hit[1]),Number(hit[2]||0))>limit)return false;
  return !(limit<5 && storyEndWords.test(flat.replace(storyGangName,''))) && !names.test(flat.replace(storyOtherNames,'·'));
}
// A person's role ("Antagonist", "Minor Character") tells what becomes of them, so it is for "Show everything" only: the field
// and the sentence that repeats it. Intel has the same rule.
const storyRoleField=/^role$/i,storyRoleLine=/appears as an? [^.]*(?:Character|Freaks|Cameo)[^.]* in Grand Theft Auto VI/;
// The article of a record with the later story taken out: lines that name it, sections headed by it, and the later
// entries of a list of appearances. Returns the same array when nothing had to go.
// The section that says how the story can end and what decides it is for "Show everything" only (ENDS in own_words.py).
const storyEndsHeading='How the story can end',storyTellsEnd=blocks=>blocks.some(block=>block[0]==='h' && block[1]===storyEndsHeading);
function storyBlocks(blocks){
  if(!state.spoilers)return blocks;
  const limit=Math.max(0,storyReach());let skip=false,cut=false,out=[];
  for(const block of blocks){
    const [kind,content]=block;
    if(kind==='h'){skip=content===storyEndsHeading || !storyTextOk(content);if(skip)cut=true;else out.push(block);continue;}
    if(skip)continue;
    if(typeof content==='string' && storyRoleLine.test(content)){cut=true;continue;}
    if(kind==='table'){
      const rows=content.filter(row=>storyTextOk(row.map(cell=>cell[1])));
      if(rows.length<content.length)cut=true;
      if(rows.some(row=>row.some(cell=>cell[0]!=='th')))out.push(rows.length<content.length?[kind,rows]:block);
      continue;
    }
    if(storyTextOk(content)){out.push(block);continue;}
    cut=true;
    const list=typeof content==='string' && content.match(/^([^:]{3,60}:)\s*(.*\(\s*Chapter\s*\d\s*\).*)$/s);
    const kept=list?[...list[2].matchAll(/(.+?)\(\s*Chapter\s*(\d)\s*\)/gs)].filter(hit=>Number(hit[2])<=limit && storyTextOk(hit[1])).map(hit=>hit[1].trim()+' (Chapter '+hit[2]+')'):[];
    if(kept.length)out.push([kind,list[1]+' '+kept.join(', ')]);
  }
  if(!cut)return blocks;
  return out.filter((block,i)=>block[0]!=='h' || out[i+1] && out[i+1][0]!=='h'); // no headings over nothing
}
// The same for two lists that are in no story table. A Florida counterpart that is a player's guess may not say where
// somebody lives before the player has met them; Rockstar's own sightings are public. A trading card goes by the person on it.
const storyFloridaShown=place=>place.confidence==='official' || storyTextOk(place.name,storyPinReach());
const storyCardShown=name=>storyTextOk(name,storyPinReach());
// A landmark photograph follows its pin. Rockstar's own published pictures are always shown.
const storyPhotoShown=photo=>photo.collection!=='landmarks' || storyCardShown(photo.title);
// May this map pin be named in a list or in search? Shops and the like always. The rest (packages, weapons, vehicles)
// once the player has chosen a level that covers them, never random events or gang operations. Homes and garages at every
// level. And nothing the map itself keeps under a neutral name (discoveryLater in discovery-map.js).
const storyPinShown=row=>!state.spoilers || !discoveryLater(row) && (publicDiscoveryKinds.has(row.kind) || row.kind==='safehouse' ||
  (storyLevel()==='gameplay' || storyLevel()==='where' && storyChosen()) && !discoverySpoilerLayers.has(discoveryLayer(row)));
// Which records are listed and may be opened.
const storyGameplayGroups=new Set(['Side Missions','Activities','Map Locations']);
const storyGear=new Set(['Vehicles','Weapons']);
// A guide opens from its chapter in storyGuides (story-data.js), and storyBlocks takes out the later lines. Until the player
// has said where they are, the guides of Chapter 1 are open too, but their lines read as for somebody who has not started, as
// they do at "Hide the story" and "Gameplay only".
const storyGuideGroups=new Set(['Articles','Guides']);
// The two groups are one list, "How-to guides". Links to either still work.
const baseGuide=row=>row[2]==='en' && row[3]==='GTA VI' && storyGuideGroups.has(row[4]),baseGroup=row=>baseGuide(row)?'Articles':row[4];
const baseGuidesPath='#catalog/gtabase?lang=en&game=GTA+VI&group=Articles';
let storyGuideFrom=null;
function storyGuideOpen(id){
  if(!storyGuideFrom){
    if(typeof storyGuides==='undefined')return false; // still loading
    storyGuideFrom=new Map(Object.entries(storyGuides).flatMap(([chapter,ids])=>ids.split(' ').map(key=>[key,Number(chapter)])));
  }
  return storyGuideFrom.get(id)<=(storyChosen()?Math.max(0,storyReach()):1);
}
// The answer for a title is kept for each place in the story: lists ask for hundreds at a time.
const storyTitles=new Map();
function storyTitleOk(row){
  const reach=storyPinReach();
  if(!storyLaterPattern(reach))return false;
  if(!storyTitles.has(reach))storyTitles.set(reach,new Map());
  const kept=storyTitles.get(reach);
  if(!kept.has(row[0]))kept.set(row[0],storyTextOk(row[1],reach));
  return kept.get(row[0]);
}
// Nothing outside Credits names where the app's facts come from (life/credits.js). Articles say it in passing, so a sentence, or
// a part between dots, that names one of the app's own sources is left out. Articles about a source's own site are not listed.
const baseSourceNames=/gta ?base\b|mybase|gta ?wiki|gta\.wiki|gta ?db\b|gtadb|power ?pyx|meow ?db|nia ?db|hint ?atlas|grind ?coast|map ?heist|games atlas|smackdown hotel|broughy/i;
// An article whose title names a site or a magazine is left out whole.
const baseTitleNamed=title=>baseSourceNames.test(title) || /game informer|gamesradar|\bIGN\b/i.test(title);
function baseText(text){
  if(!baseSourceNames.test(text))return text;
  return text.split(' · ').map(part=>part.split(/(?<=[.!?…:])\s+/).filter(sentence=>!baseSourceNames.test(sentence)).join(' ')).filter(Boolean).join(' · ');
}
const baseCleaned=new WeakSet();
function baseRecordCleaned(data){
  if(!data || baseCleaned.has(data))return data;
  const clean=value=>Array.isArray(value)?value.map(clean):typeof value==='string'?baseText(value):value;
  data.fields=data.fields.map(([label,value])=>[label,clean(value)]).filter(([,value])=>value);
  data.blocks=data.blocks.map(([kind,content])=>[kind,clean(content)]).filter(([,content])=>content.length);
  data.photos=data.photos.map(([asset,caption,...rest])=>[asset,caption?baseText(caption):caption,...rest]);
  baseCleaned.add(data);
  return data;
}
const gtaBaseVisible=row=>{
  if(baseTitleNamed(row[1]))return false;
  if(!state.spoilers)return true;
  if(row[3]!=='GTA VI')return gtaBaseSafe.has(row[4]);
  if(row[4]==='Characters' && storyLeads.has(row[1]))return true;
  if(row[2]==='en' && storyGuideGroups.has(row[4]))return storyGuideOpen(row[0]);
  const level=storyLevel(),chapter=storyRecordChapter(row[0]);
  // A home is shown once the player is in its chapter, whatever the level; one with no chapter is simply for sale.
  if(storyHomeGroups.has(row[4])){
    if(typeof storyRecords==='undefined')return false;
    return chapter===null?gtaBaseSafe.has(row[4]):chapter<=storyHomeReach() && (gtaBaseSafe.has(row[4]) || level==='where' && storyChosen());
  }
  // A vehicle or weapon is shown when the map may name its pin: by its chapter, if it has one, and by its name.
  if(storyGear.has(row[4]))return (chapter===null || chapter<=storyPinReach()) && storyTitleOk(row);
  if(chapter!==null && level==='where' && storyChosen())return storyAllows(chapter);
  if(gtaBaseSafe.has(row[4]))return true;
  return level==='gameplay' && chapter===null && storyGameplayGroups.has(row[4]) && storyTextOk(row[1]);
};
// May more than the plain specifications of this record be read (with storyBlocks and storyTextOk applied)? Until the player has
// said where they are: animals, vehicles, weapons, homes, radio stations and the two leads, with every line about the story left out.
const storyPlainKinds=/\/(?:animals|vehicles|weapons|properties|radio-stations)\/|\/characters\/(?:gta-6\/)?(?:jason|lucia)/;
const storyReads=data=>!state.spoilers || /gta-6/.test(data.source||'') && (storyLevel()==='gameplay' || storyLevel()==='where' && (storyChosen() || storyPlainKinds.test(data.source)));
// size: 'screen' (1200 wide) or 'thumb' (400 wide). Only official pictures come in two sizes.
const gtaBasePhoto=(id,size='screen')=>{
  if(id.startsWith('real/'))return ASSETS+'wildlife/'+id.slice(5);
  if(id.startsWith('art/'))return ASSETS+'official/'+id.slice(4)+'-art.webp';
  const frame=officialFrame(id);
  return !frame?ASSETS+'gtabase/images/'+id+'.webp':frame.startsWith('official/')?ASSETS+frame+(size==='thumb'?'-thumb':'')+'.webp':'https://mcneillium.github.io/leonida-life-media/life/assets/hd/'+frame+'-'+size+'.webp';
};
const basePublicField=/^(vehicle class|model year|manufacturer|style|era|weapon class|animal species|class|type|(?:story mode )?price|top speed|transmission|mass(?: \/ weight)?|seats|drive train|power|handling|speed|acceleration|gears|storage|asphalt handling|off-road handling|strength|damage|accuracy|range|overall|ammo capacity|animal class|habitat|size|recommended weapon|scientific name|music genre|radio frequency)$/i;
// "Required for 100%: Yes" on these activities is contradicted by GTA Base's own 100% guide (docs/audits/NEXT_GEN_CONTENT.md, FC-35).
const baseNotRequired=/\/gta-6\/(parachuting|fishing|gym-working-out|off-road-races|sea-races)$/;
const baseVisibleFields=data=>data.fields.filter(([label])=>label!=='Required for 100%' || !baseNotRequired.test(data.source||'')).filter(([label,value])=>!state.spoilers || basePublicField.test(label) || !storyRoleField.test(label) && storyReads(data) && storyTextOk(label+' '+value));
const gtaBasePartLoads=new Map();
window.leonidaGtaBaseParts=Object.create(null);

function baseBundle(folder,prefix,versions,registry){
  const key=folder+'/'+prefix;
  if(!versions[prefix])return Promise.resolve({});
  if(!gtaBasePartLoads.has(key)){
    const loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=ASSETS+'gtabase/'+key+'-'+versions[prefix]+'.js';
      script.onload=()=>{script.remove();resolve(registry[prefix]);};
      script.onerror=()=>{script.remove();gtaBasePartLoads.delete(key);reject(Error('Unavailable'));};
      document.head.append(script);
    });
    gtaBasePartLoads.set(key,loading);
  }
  return gtaBasePartLoads.get(key);
}
// The word index is data, not script: each part is gzip-compressed JSON (life/gtabase_words.py).
function baseWordPart(prefix){
  const key='words/'+prefix,version=gtaBaseWordVersions[prefix];
  if(!version)return Promise.resolve({});
  if(!gtaBasePartLoads.has(key)){
    gtaBasePartLoads.set(key,fetch(ASSETS+'gtabase/'+key+'-'+version+'.dat').then(response=>{
      if(!response.ok)throw Error('Unavailable');
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
    }).catch(error=>{gtaBasePartLoads.delete(key);throw error;}));
  }
  return gtaBasePartLoads.get(key);
}
function baseRecordData(id){
  return baseBundle('records',id.slice(0,2),gtaBaseVersions,window.leonidaGtaBaseParts).then(part=>baseRecordCleaned(part[id]));
}
async function baseTextMatches(query){
  if (!baseComplete && !await baseLoad()) throw Error('Full library unavailable');
  const plain=query.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const words=[...new Set(plain.match(/\b[a-z0-9]{2,48}\b/g)||[])];
  if(!words.length || typeof gtaBaseWordVersions==='undefined')return new Set();
  const lists=await Promise.all(words.map(async word=>{
    const prefix=((word.charCodeAt(0)*31+word.charCodeAt(1))%64).toString(16).padStart(2,'0');
    // One index part may be unavailable (blocked or not yet cached): search on the remaining words instead of failing outright.
    try{
      const part=await baseWordPart(prefix);
      return Object.hasOwn(part,word)?part[word]:[];
    }catch{return null;}
  })).then(found=>found.filter(Boolean));
  if(!lists.length)throw Error('Unavailable');
  lists.sort((a,b)=>a.length-b.length);
  const [first,...rest]=lists,others=rest.map(list=>new Set(list));
  return new Set(first.filter(i=>others.every(set=>set.has(i))).map(i=>gtaBaseRows[i][0]));
}
function baseRecordLink(row){
  return catalogAnchor('#catalog/gtabase/'+row[0],row[1]);
}
function baseArticleBlocks(blocks){
  let out='',list='';
  for(const [kind,content] of blocks){
    const next=kind==='li'?'ul':kind==='step'?'ol':'';
    if(next!==list){if(list)out+='</'+list+'>';if(next)out+='<'+next+'>';list=next;}
    if(list)out+='<li>'+esc(content)+'</li>';
    else if(kind==='table'){
      const rows=content.map(row=>'<tr>'+row.map(([type,text])=>{
        const cell=type==='th'?'th':'td';return '<'+cell+'>'+esc(text)+'</'+cell+'>';
      }).join('')+'</tr>').join('');
      out+='<div class="base-table"><table><tbody>'+rows+'</tbody></table></div>';
    }else out+=kind==='h'?'<h2>'+esc(content)+'</h2>':'<p>'+esc(content)+'</p>';
  }
  return out+(list?'</'+list+'>':'');
}
const baseListLimits=new Map(); // how much of each list was open, for the way back
function renderBaseLibrary(){
  const params=new URLSearchParams(location.hash.split('?')[1]);
  const back=catalogAnchor('#catalog','Browse');
  main.innerHTML='<section class="page-shell catalog-page base-library">'+back+pageHeading('GUIDES AND PICTURES','Reference library','')+
    '<div class="base-filters"><label>Search the library<input id="base-query" type="search" maxlength="120"></label>'+
    '<label>Game<select id="base-game"></select></label><label>Collection<select id="base-category"></select></label>'+
    '<label>Language<select id="base-lang"></select></label><label hidden>Class<select id="base-class"></select></label><label hidden>Order<select id="base-sort"></select></label></div>'+
    (!state.spoilers?'<label><input id="base-deep" type="checkbox"> Search inside guides and specifications</label>':'')+
    '<p id="base-count" role="status"></p><p id="base-ranked" hidden></p><div id="base-grid" class="base-grid"></div>'+
    '<button type="button" class="button" id="base-more">Show more</button>'+
    (state.spoilers?'<p>'+(storyReach()<0?'Story records are hidden. ':'Story records after '+chapterName(state.chapter)+' are hidden. ')+action('spoilers','Spoiler settings')+'</p>':'')+'</section>';
  const input=main.querySelector('#base-query'),game=main.querySelector('#base-game'),lang=main.querySelector('#base-lang'),
    group=main.querySelector('#base-category'),grid=main.querySelector('#base-grid'),more=main.querySelector('#base-more');
  const options=(el,values,chosen,all,labels={})=>{
    el.replaceChildren();if(all)el.add(new Option(all,''));
    for(const v of [...new Set(values)].sort())el.add(new Option(labels[v]||v,v));
    if([...el.options].some(o=>o.value===chosen))el.value=chosen;
  };
  const rows=gtaBaseRows.filter(gtaBaseVisible);
  options(lang,gtaBaseRows.map(r=>r[2]),params.get('lang')||'en','',gtaBaseNames);
  input.value=(params.get('q')||'').slice(0,120);
  function games(chosen){
    options(game,rows.filter(r=>r[2]===lang.value).map(r=>r[3]),chosen,'All games');
  }
  function groups(chosen){
    options(group,rows.filter(r=>r[2]===lang.value && (!game.value || r[3]===game.value)).map(baseGroup),chosen,'All collections',lang.value==='en' && game.value==='GTA VI'?{Articles:'How-to guides'}:{});
  }
  games(params.get('game')??'GTA VI');groups(params.get('group')==='Guides' && lang.value==='en' && game.value==='GTA VI'?'Articles':params.get('group')||'');
  // Vehicles and weapons can be narrowed to a class and put in order of price or rating.
  const kind=main.querySelector('#base-class'),sort=main.querySelector('#base-sort'),ranked=main.querySelector('#base-ranked');
  const listed=()=>lang.value==='en' && game.value==='GTA VI' && ['Vehicles','Weapons'].includes(group.value);
  function classes(chosen='',order=''){
    kind.parentElement.hidden=sort.parentElement.hidden=!listed();
    const of=listed()?rows.filter(r=>libraryOurs(r) && r[4]===group.value).map(libraryListed).filter(Boolean):[];
    options(kind,of.flatMap(item=>item.cls?item.cls.split(', '):[]),chosen,'All classes',libraryValues);
    const car=group.value==='Vehicles';sort.replaceChildren();
    for(const [value,label] of [['','Suggested'],['name','Name'],[car?'speed':'overall',car?'Fastest first':'Best rated first'],['price','Cheapest first'],['dear','Dearest first']])sort.add(new Option(label,value));
    if([...sort.options].some(o=>o.value===order))sort.value=order;
  }
  classes(params.get('class')||'',params.get('sort')||'');
  const deep=main.querySelector('#base-deep');
  if(deep)deep.checked=params.get('text')==='1';
  let limit=baseListLimits.get(location.hash)||36,bodyHits=new Set(),pending=false,lookupFailed=false,serial=0,timer;
  function draw(){
    const words=catalogFold(input.value).split(' ').filter(Boolean);
    // The app's own search, by words and by meaning (search-meaning.js), so that "lose the police" finds the guide to the Wanted Level.
    const found=new Map(words.length && lang.value==='en'?searchLibrary(input.value).map((id,i)=>[id,i]):[]);
    let matches=rows.filter(r=>{
      if(r[2]!==lang.value || game.value && r[3]!==game.value || group.value && baseGroup(r)!==group.value)return false;
      if(listed() && kind.value && !libraryListed(r)?.cls?.split(', ').includes(kind.value))return false;
      if(!words.length)return true;
      const text=catalogFold(r[1]+' '+r[3]+' '+r[4]+' '+r[7]);return words.every(w=>text.includes(w)) || bodyHits.has(r[0]) || found.has(r[0]);
    });
    const quality=row=>Number(Boolean(row[5]))*2+row[6];
    if(group.value==='Missions' && game.value==='GTA VI')matches.sort((a,b)=>libraryStoryOrder(a)-libraryStoryOrder(b) || a[1].localeCompare(b[1]));
    else if(listed() && sort.value){
      // What has no figure goes last, whichever way the list runs.
      const key=sort.value==='dear'?'price':sort.value,up=sort.value==='price',of=new Map(matches.map(row=>[row,key==='name'?null:libraryListed(row)?.[key]??null]));
      matches.sort((a,b)=>(of.get(a)===null)-(of.get(b)===null) || (up?of.get(a)-of.get(b):of.get(b)-of.get(a)) || a[1].localeCompare(b[1]));
    }
    else matches.sort((a,b)=>quality(b)-quality(a) || a[1].localeCompare(b[1]));
    if(found.size && !(listed() && sort.value))matches.sort((a,b)=>(found.get(a[0])??1e6)-(found.get(b[0])??1e6));
    // The guides for somebody who has just started come first, and say so.
    const first=group.value==='Articles' && game.value==='GTA VI' && lang.value==='en' && !words.length?youTopics.start.guides:[],place=row=>(first.indexOf(row[0])+first.length+1)%(first.length+1);
    if(first.length)matches.sort((a,b)=>place(a)-place(b));
    const page=listed() && kind.value && libraryRankingPage(libraryValue(kind.value));
    ranked.hidden=!page;ranked.innerHTML=page?'<a href="#catalog/gtabase/'+page[0]+'">Compare every rating in one table</a>':'';
    if(!group.value && !words.length){
      const categories=new Map();
      for(const row of matches){
        if(!categories.has(row[4]))categories.set(row[4],[]);
        categories.get(row[4]).push(row);
      }
      // Show something from each collection before filling a second row of the same kind.
      const gridRows=[];
      for(const bucket of categories.values())bucket.forEach((row,i)=>(gridRows[i]||=[]).push(row));
      matches=gridRows.flat();
    }
    main.querySelector('#base-count').textContent=pending?'Searching article text…':lookupFailed?'Article text unavailable. Showing title and specification matches.':
      matches.length?matches.length.toLocaleString()+(matches.length===1?' record':' records'):'No matching records. Try another game or collection.';
    grid.innerHTML=matches.slice(0,limit).map(row=>'<a href="#catalog/gtabase/'+row[0]+'">'+
      (row[5]?picture(gtaBasePhoto(row[5],'thumb'),''):'')+'<span><strong>'+esc(row[1])+'</strong><small>'+esc(first.includes(row[0])?'Start here':libraryCardLine(row))+'</small></span></a>').join('');
    more.hidden=matches.length<=limit;
  }
  function searchBody(){
    clearTimeout(timer);const request=++serial;
    bodyHits=new Set();lookupFailed=false;pending=Boolean(deep?.checked && input.value.trim());
    if(pending)timer=setTimeout(async()=>{
      try{
        const matches=await baseTextMatches(input.value);
        if(request!==serial || !grid.isConnected)return;
        bodyHits=matches;
      }catch{if(request!==serial || !grid.isConnected)return;lookupFailed=true;}
      pending=false;draw();
    },160);
    draw();
  }
  function change(){
    const query=new URLSearchParams({lang:lang.value,game:game.value});
    if(input.value)query.set('q',input.value);if(group.value)query.set('group',group.value);
    if(deep?.checked)query.set('text','1');
    if(listed() && kind.value)query.set('class',kind.value);if(listed() && sort.value)query.set('sort',sort.value);
    history.replaceState(history.state,'','#catalog/gtabase?'+query);limit=36;searchBody();
  }
  input.oninput=change;lang.onchange=()=>{games(game.value);groups('');classes();change();};
  game.onchange=()=>{groups('');classes();change();};group.onchange=()=>{classes();change();};kind.onchange=sort.onchange=change;
  if(deep)deep.onchange=change;
  more.onclick=()=>{limit+=36;baseListLimits.set(location.hash,limit);draw();};searchBody();
}
async function renderBaseRecord(id,openHeatmap=false){
  const row=gtaBaseById.get(id);
  const backPath=row?'#catalog/gtabase?'+new URLSearchParams({lang:row[2],game:row[3],group:row[4]}):'#catalog/gtabase';
  const back=catalogAnchor(backPath,'Reference library');
  if(!row || !gtaBaseVisible(row)){
    main.innerHTML='<section class="page-shell">'+back+pageHeading('REFERENCE LIBRARY','Record unavailable',row?'Your story setting hides this record. Choose how far you are in the story to open it.':'This record is no longer in the app. Choose another from the library.')+
      (row?action('spoilers','Spoiler settings'):'')+'</section>';return;
  }
  main.innerHTML='<article class="page-shell catalog-page base-record">'+back+pageHeading(libraryOurs(row)?libraryKind(row):[row[3],row[4],row[2]==='en'?'':gtaBaseNames[row[2]]||row[2]].filter(Boolean).join(' · '),row[1],'')+
    '<div id="base-detail"><p role="status">Opening record…</p></div></article>';
  const heading=main.querySelector('h1');heading.tabIndex=-1;if([document.body,main].includes(document.activeElement))heading.focus({preventScroll:true});
  const host=main.querySelector('#base-detail');
  try{
    const [data]=await Promise.all([baseRecordData(row[0]),baseArtwork().catch(()=>{})]);
    if(!host.isConnected)return;
    const partial=!!window.leonidaLibraryArt;
    drawLibraryRecord(host,row,partial?{...data,photos:[]}:data,openHeatmap); // life/library-page.js
    if (partial) {
      const retry=document.createElement('button');
      retry.type='button'; retry.className='button'; retry.textContent='Retry missing pictures';
      retry.onclick=()=>renderBaseRecord(id,openHeatmap);
      host.prepend(retry);
    }
  }catch{
    if(host.isConnected){host.innerHTML='<p>This record could not load.'+(navigator.onLine?'':' You are offline, and it has not been opened on this device before.')+'</p><button type="button" class="button">Retry</button>';host.querySelector('button').onclick=()=>renderBaseRecord(id);}
  }
}
