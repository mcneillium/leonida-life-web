// Dispatch uses the same record visibility, pin IDs and playthrough as the pages it opens.
const dispatchGameNames = {
  vi:'GTA VI', v:'GTA V', online:'GTA Online', iv:'GTA IV', iii:'GTA III', sa:'GTA San Andreas',
  vice:'GTA Vice City', vcs:'GTA Vice City Stories', lcs:'GTA Liberty City Stories', ctw:'GTA Chinatown Wars', advance:'GTA Advance',
};
const dispatchLibraryGame = label => Object.keys(dispatchGameNames).find(id=>dispatchGameNames[id]===label);
const dispatchFieldIntents = [
  [/\b(price\w*|costs?|how much|expensive|cheap\w*|money|buy|afford)\b/i,/price|cost/i],
  [/\b(seat\w*|passenger\w*|how many people|fit|carry|capacity)\b/i,/seats|storage/i],
  [/\b(fast\w*|speed|performance|accelerat\w*|handl\w*)\b/i,/speed|acceleration|handling/i],
  [/\b(drive|awd|rwd|gear\w*|transmission)\b/i,/drive train|gears|transmission/i],
  [/\b(year|era|old\w*|newer)\b/i,/year|era/i],
  [/\b(manufacturer|make|makes|brand|builds)\b/i,/manufacturer/i],
  [/\b(class|type|kind|species)\b/i,/class|type|species/i],
];
const dispatchLocationIntent = /\b(where|location|directions?|spawn\w*|find it|find them|on the map)\b/i;
const dispatchCompareIntent = /\b(compare|versus|vs|difference|both|cheaper|faster|side by side)\b/i;
const dispatchContinueIntent = /\b(it|its|those|they|their|them|that one|both|there|these|his|her|he|she|which one)\b|^(?:and |what about |how (?:much|many)|where (?:exactly|can)|compare|which is)/i;
let dispatchTitles;
function dispatchLeonidaNames(question){
  const phrase=' '+normalise(question)+' ';
  return leonidaPeople.filter(person=>{
    const name=normalise(person.name);
    if(phrase.includes(' '+name+' '))return true;
    if(person.id==='real-dimez')return /\b(bae luxe|roxy)\b/.test(phrase);
    const first=name.split(' ')[0];
    return phrase.includes(' '+first+' ') && (first!=='cal' || /\b(who|character|hampton|friend)\b/.test(phrase));
  });
}
function dispatchLeonidaNote(person){
  const photo=leonidaPeoplePhoto(person.photo);
  return {title:person.name,text:person.bio,personId:person.id,sourceName:'Rockstar Games · People & Places',
    localPath:leonidaPeoplePath(person),url:leonidaPeopleSource+person.source,image:hdImageFile(photo,'thumb')};
}
function dispatchRegionNotes(question){
  const clean=normalise(question).replace(/\b(?:(?:in|of) )?(?:grand theft auto|gta) (?:6|vi)\b/g,' ').replace(/\s+/g,' ').trim();
  const match=clean.match(/^(?:what|which) region (?:contains|includes|covers|is home to) (.+)$/) ||
    clean.match(/^(?:what|which) region is (.+?)(?: located| situated| found)? in$/) ||
    clean.match(/^in (?:what|which) region (?:is|can i find) (.+?)(?: located| situated)?$/);
  if(!match)return null;
  const query=match[1].replace(/^the /,'');
  const places=library.filter(p=>p.type==='place' && allowed(p,state) &&
    [p.title,p.id,...(p.aliases||[])].some(name=>normalise(name).replace(/^the /,'')===query));
  if(!places.length)return [{title:'Regional atlas',text:'The regional atlas has no verified region for “'+match[1]+'”. Check the place name on the map.',sourceName:'Regional atlas',regionLookup:true,localPath:'#atlas'}];
  return places.map(place=>{
    const region=regions.find(r=>r.id===place.region);
    return {title:place.title,text:place.title+' is in '+region.title+'.',regionLookup:true,
      url:place.source,sourceName:'Regional atlas',localPath:pathFor('atlas',place,place.region)};
  });
}
function dispatchCastNames(question){
  const phrase=' '+normalise(question)+' ';
  return classicCast.filter(c=>!(c.id==='claude' && phrase.includes(' claude speed ')) &&
    [c.name,c.id,...(c.aliases||[])].some(name=>phrase.includes(' '+normalise(name)+' ')));
}
function dispatchCitySheets(question,ids){
  const clean=normalise(question);
  if(!/\b(map|maps|poster|posters|layout|cartography|compare)\b/.test(clean))return [];
  const years=clean.match(/\b(?:19|20)\d{2}\b/g) || [];
  const districts=classicCityPosters.filter(map=>clean.includes(normalise(map.city)));
  const matches=(districts.length?districts:classicCityPosters).filter(map=>
    years.length?years.includes(String(map.setting)) || years.includes(String(classicMapGame(map).year)):
    ids.includes(map.id));
  return matches.map(map=>({title:map.city+' · '+map.setting,text:classicMapGame(map).short+' was released in '+classicMapGame(map).year+
    ' and depicts '+map.city+' in '+map.setting+'. '+map.detail,sourceName:'Rockstar Games · printed map',
    url:map.stories?classicStoriesMapSource:classicTrilogyMapSource,image:classicMapAsset(map,true),cityMap:true,localPath:classicMapHash(map)}));
}

function dispatchContext() {
  const [view,kind,raw,extra] = location.hash.slice(1).split('/');
  if(view!=='assistant' || !raw)return null;
  let id;
  const missing={kind:'unavailable',game:'vi',title:'Reference unavailable',label:'Field desk',path:'#assistant'};
  try{
    id=decodeURIComponent(raw);
    if(kind==='early'){
      const person=earlyPeople.find(p=>p.id===id);
      return person?{kind,id,game:person.game,title:person.name,label:earlyPersonTitle(person),path:earlyPath(person.game,person.id)}:missing;
    }
    if(kind==='objective')return dispatchGuideContext(id,decodeURIComponent(extra||'')) || missing;
  }catch{return missing;}
  if(kind==='record'){
    const row=gtaBaseById.get(id), game=row && dispatchLibraryGame(row[3]);
    if(game && gtaBaseVisible(row))return {kind,id,game,title:row[1],label:row[3]+' · '+row[4],path:'#catalog/gtabase/'+id};
  }
  if(kind==='style'){
    const item=styleById.get(id);
    if(item)return {kind,id,game:'vi',title:styleTitle(item),label:styleGroup(item)+' · '+styleCharacter(item),path:'#catalog/style/'+item.id};
  }
  if(kind==='pin'){
    const pin=discoveryRecords().byId.get(id);
    if(pin && catalogVisible({data:{pin}}))return {kind,id,game:'vi',title:pin.name,label:'Field atlas',path:discoveryPinHref(id)};
  }
  if(kind==='cast'){
    const person=classicCast.find(p=>p.id===id);
    if(person)return {kind,id,game:person.home,title:person.name,label:'The GTA legacy',path:'#legacy/cast/'+id};
  }
  if(kind==='people'){
    const person=leonidaPeople.find(row=>row.id===id);
    if(person)return {kind,id,game:'vi',title:person.name,label:'GTA VI · People & Places',path:leonidaPeoplePath(person)};
  }
  if(kind==='image'){
    const item=[...fieldMapEditions,...hdPhotos].find(p=>p.id===id && p.collection);
    if(item)return {kind,id,game:'vi',title:item.title,label:item.collection==='maps'?'Map editions':item.region,path:dispatchImagePath(item)};
  }
  return missing;
}
const dispatchImagePath=item=>'#hd/'+item.collection+'/'+encodeURIComponent(item.id);
function dispatchImageNote(item,question){
  const size=hdDimensions(item).join(' × ');
  const position=hdSurveyPoint(item);
  const surveyPath=position && validDiscoveryPoint(...position)?'#discover/point/'+position.map(discoveryNumber).join('/'):'';
  const pair=landmarkCounterparts[item.id];
  if(pair && /\b(real|florida|counterpart|inspiration|inspired)\b/i.test(question))return {
    title:pair.title,text:pair.comparison+' The Florida survey places it in '+pair.city+'.',
    sourceName:pair.author+' · '+pair.licenseName,imageId:item.id,image:'https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/'+item.id+'-screen.webp',
    url:pair.source,localPath:dispatchImagePath(item)+'/counterpart',surveyPath,
  };
  const text=dispatchLocationIntent.test(question)?
    item.gameXY?item.surveyName+'. The survey records game coordinates '+item.gameXY.map(v=>Math.round(v)).join(', ')+'.':
      'The source identifies '+item.region+'. The precise viewpoint is unrecorded for this image.':
    (item.caption || item.title)+' '+(item.collection==='maps'?'Map dimensions':'Original image dimensions')+': '+size+' pixels.';
  return {title:item.title,text,score:95,imageId:item.id,url:item.source,sourceName:item.author,
    image:hdImageFile(item,'thumb'),localPath:dispatchImagePath(item),surveyPath};
}
function findDispatchImages(question){
  if(!/\b(photo\w*|picture\w*|screenshot\w*|image\w*|wallpaper\w*|posters?)\b/i.test(question))return [];
  const ignore=new Set('a an of the in on to and me my any some all that with showing show find photos photo photographs photograph picture pictures pictures screenshot screenshots image images wallpaper wallpapers what where can is are have looking for do gta vi 6 there i want see please as at'.split(' '));
  const terms=[...new Set(normalise(question).split(' ').filter(t=>!ignore.has(t)))].slice(0,10);
  if(!terms.length)return [];
  const wantsWallpaper=/\b(wallpapers?|posters?)\b/i.test(question);
  const scored=hdPhotos.filter(item=>wantsWallpaper?item.collection==='wallpapers':item.collection==='release' || item.collection==='landmarks').map(item=>{
    const title=normalise(item.title+' '+item.region).split(' '),caption=normalise(item.caption+' '+(item.surveyName||'')).split(' ');
    const matches=terms.map(term=>title.includes(term)?3:caption.includes(term)?2:term.length>=4 && [...title,...caption].some(word=>word.startsWith(term.replace(/s$/,'')))?1:0);
    return {item,score:matches.every(Boolean)?matches.reduce((a,b)=>a+b,0):0};
  });
  return scored.filter(m=>m.score).sort((a,b)=>b.score-a.score).slice(0,3).map(m=>dispatchImageNote(m.item,question));
}

function dispatchNamedRecords(question,ids) {
  if(!dispatchTitles){
    dispatchTitles=new Map();
    for(const row of gtaBaseRows){
      if(row[2]!=='en' || !dispatchLibraryGame(row[3]))continue;
      const name=normalise(row[1]);
      if(name.length<4)continue;
      if(!dispatchTitles.has(name))dispatchTitles.set(name,[]);
      dispatchTitles.get(name).push(row);
      if(row[4]==='Vehicles' && name.includes(' ')){
        const short=name.slice(name.indexOf(' ')+1);
        if(short.length>=4 && !/^\d+$/.test(short)){
          if(!dispatchTitles.has(short))dispatchTitles.set(short,[]);
          dispatchTitles.get(short).push(row);
        }
      }
    }
  }
  const games=ids.map(id=>dispatchGameNames[id]);
  const words=normalise(question).split(' '), matches=[];
  // Prefer a full title over a shorter title inside it. Preserve the order in the question.
  for(let start=0;start<words.length;start++){
    for(let end=Math.min(start+14,words.length);end>start;end--){
      const rows=dispatchTitles.get(words.slice(start,end).join(' '));
      const match=rows?.filter(r=>games.includes(r[3]) && gtaBaseVisible(r));
      if(!match?.length)continue;
      for(const row of match)if(!matches.includes(row[0]))matches.push(row[0]);
      start=end-1;
      break;
    }
  }
  return matches.slice(0,3);
}

function dispatchRequestedFields(question,fields) {
  const requests=dispatchFieldIntents.filter(([pattern])=>pattern.test(question));
  if(requests.length)return fields.filter(([label])=>requests.some(([,pattern])=>pattern.test(label)));
  const priorities=['Vehicle Class','Manufacturer','Model Year','Story Mode Price','Seats','Drive Train','Animal Species','Style','Role','Type'];
  const rank=([label])=>priorities.includes(label)?priorities.indexOf(label):priorities.length;
  return [...fields].sort((a,b)=>rank(a)-rank(b)).slice(0,6);
}

async function dispatchRecordNote(id,question) {
  const row=gtaBaseById.get(id);
  if(!row || !gtaBaseVisible(row))return null;
  const data=await baseRecordData(id);
  if(!data || !gtaBaseVisible(row))return null;
  const fields=dispatchRequestedFields(question,baseVisibleFields(data));
  const note={title:row[1],url:data.source,recordId:id,sourceName:'GTA Base · '+row[3],score:90,
    localPath:'#catalog/gtabase/'+id, image:row[5]?gtaBasePhoto(row[5]):'', fields};
  const wantsLocation=dispatchLocationIntent.test(question);
  if(wantsLocation){
    const matches=['Shops','Map Locations','Properties'].includes(row[4]) && row[3]==='GTA VI'
      ?discoveryRecords().rows.filter(pin=>catalogVisible({data:{pin}}) && normalise(pin.name)===normalise(row[1])):[];
    if(matches.length===1){note.pinId=matches[0].id;note.text=dispatchPinText(matches[0]);}
    else if(data.photos.some(photo=>photo[2]===true)){
      note.heatmap=true;
      note.text='The location evidence for '+row[1]+' is a spawn heatmap. It shows an area to search. A guaranteed spawn point is unknown.';
    }else{
      const place=baseVisibleFields(data).find(([label])=>/^(location|locations|where to find)$/i.test(label));
      note.text=place?'Listed area for '+row[1]+': '+place[1]+'.':'The available record has no confirmed map pin or spawn heatmap for '+row[1]+'.';
    }
  }else if(fields.length){
    note.text=row[1]+' — '+fields.map(([label,value])=>label+': '+value).join(' · ')+'.';
  }else if(dispatchFieldIntents.some(([pattern])=>pattern.test(question))){
    note.text='The available record for '+row[1]+' does not list that specification.';
  }else{
    const paragraph=!state.spoilers && data.blocks.find(([kind,text])=>kind==='p' && typeof text==='string' && text.length>20);
    note.text=paragraph?paragraph[1].slice(0,600):row[1]+' is listed in '+row[3]+' under '+row[4]+'.';
  }
  return note;
}

function dispatchPinText(pin){
  const attribution=pin.confidence==='unverified'?'Unverified community report':pin.confidence==='press'?'Press reference on the community map':'Community-reported map position';
  return [pin.name,discoveryArea(pin),attribution+' ('+pin.x+', '+pin.y+')'].filter(Boolean).join(' · ')+'.';
}
function dispatchPinNote(pin,extra=''){
  return {title:pin.name,text:dispatchPinText(pin)+(extra?' '+extra:''),score:98,pinId:pin.id,
    sourceName:'Field atlas',url:discoverySource,localPath:discoveryPinHref(pin.id),
    image:pin.shot?discoveryCaptureBase+encodeURIComponent(pin.shot):''};
}

function dispatchNextStep(){
  const queued=state.queue.filter(stop=>!stop.done).map(stop=>byKey(stop.key));
  const items=[byKey(state.active),...queued,findItem('guide',state.lastGuide)];
  for(const guide of items){
    if(guide?.type!=='guide' || !allowed(guide,state))continue;
    const done=recordFor(guide).steps,next=guide.steps.find(step=>!done.includes(step.id));
    if(next){
      const notes=dispatchGuideNotes(dispatchGuideContext(guide.id,next.id));
      return {...notes[0],text:'Next unchecked step in '+guide.title+': '+notes[0].title+'. '+notes[0].text};
    }
  }
  return {title:'My Session',text:'There is no unfinished guide in your session or recent guides. Open the mission library to choose one.',
    score:100,sourceName:'My playthrough',localPath:'#guides'};
}

async function dispatchEvidence(question,ids,context,prior){
  if(context?.kind==='unavailable')return [{title:'Reference unavailable',text:'That reference is missing or hidden in this playthrough. Clear focus to ask about another subject.',sourceName:'Field desk',localPath:'#assistant'}];
  if(ids.includes('vi')){
    const route=dispatchItinerary(question,context);
    if(route)return route;
    const areas=dispatchRegionNotes(question);
    if(areas)return areas;
  }
  if(context?.kind==='objective')return dispatchGuideNotes(context);
  if(context?.kind==='image')return [dispatchImageNote([...fieldMapEditions,...hdPhotos].find(p=>p.id===context.id),question)];
  if(ids.includes('vi') && (!context || context.kind==='style')){
    const shopping=dispatchStyleNotes(question,context,prior);
    if(shopping.length)return shopping;
    if(/\brandy(?:s|'s|’s)?\b/i.test(question) && /\b(car|cars|vehicle\w*|list|zorrusso|delivery|showroom)\b/i.test(question)){
      const guide=findItem('guide','randys-wish-list');
      if(!allowed(guide,state))return [{title:'Randy’s car guide',text:'This vehicle guide opens in Chapter '+guide.chapter+'. Your spoiler settings are hiding its locations.',sourceName:'Your playthrough',routeHelpGuide:true,localPath:pathFor('guides',guide)}];
      const words=normalise(question).split(' ');
      const step=guide.steps.find(s=>normalise(s.title).split(' ').slice(1).some(w=>w.length>3 && words.includes(w))) || guide.steps[0];
      return dispatchGuideNotes(dispatchGuideContext(guide.id,step.id));
    }
  }
  if(context?.kind==='early')return earlyDispatchNotes(context.title,[context.game]);
  const early=earlyDispatchNotes(question,ids);
  if(early.length)return early;
  if(!context && !ids.includes('vi')){
    const sheets=dispatchCitySheets(question,ids);
    if(sheets.length)return sheets;
  }
  if(!context && ids.includes('vi')){
    const photos=findDispatchImages(question);
    if(photos.length)return photos;
  }
  if(ids.includes('vi') && (!context || context.kind==='people')){
    const people=dispatchLeonidaNames(question);
    const focus=context?.kind==='people'?leonidaPeople.find(p=>p.id===context.id):null;
    if(people.length && /\b(who|character|characters|about|bio|knows?|friends?|work\w*|lives?|backstory|story|where.*from)\b/i.test(question))return people.map(dispatchLeonidaNote);
    if(!people.length && dispatchContinueIntent.test(question)){
      const person=focus || leonidaPeople.find(p=>p.id===prior?.notes[0]?.personId);
      if(person)return [dispatchLeonidaNote(person)];
    }
    if(focus && !people.length && /\b(profile|background|bio)\b/i.test(question))return [dispatchLeonidaNote(focus)];
  }
  if(/\b(my (?:session|next (?:unchecked )?(?:step|stop)|unfinished guide)|resume my|where (?:did i leave|was i)|what should i do next)\b/i.test(question))return [dispatchNextStep()];
  const sameGame=prior?.ids.some(id=>ids.includes(id));
  const continuing=sameGame && dispatchContinueIntent.test(question);
  const named=dispatchNamedRecords(question,ids);
  const names=dispatchCastNames(question);
  const mentionedCast=names.filter(c=>c.games.some(id=>ids.includes(id)));
  const outsideCast=!mentionedCast.length && names[0];
  if(outsideCast && !named.length)return [{title:outsideCast.name,text:'The cast archive has no verified appearance for '+outsideCast.name+' in '+ids.map(id=>legacyGames.find(g=>g.id===id)?.short || id).join(' or ')+'. The profile lists documented appearances.',castId:outsideCast.id,localPath:'#legacy/cast/'+outsideCast.id,image:outsideCast.art.file,sourceName:'The GTA legacy'}];
  const person=mentionedCast[0] || (context?.kind==='cast'?classicCast.find(c=>c.id===context.id):
    (!named.length && continuing && classicCast.find(c=>c.id===prior.notes[0]?.castId)));
  const castNote=person && {title:person.name,text:person.bio,sourceName:'The GTA legacy',url:person.source,
    castId:person.id,localPath:'#legacy/cast/'+person.id,image:person.art.file,score:98};
  if(person && /\b(which games?|which titles?|appea\w*|other games?|where else)\b/i.test(question)){
    castNote.text='Documented appearances for '+person.name+': '+person.games.map(id=>legacyGames.find(g=>g.id===id)?.short).filter(Boolean).join(', ')+'.';
    return [castNote];
  }
  if(person && /\b(connect\w*|relationship\w*|allies|friends?|associates?|crew|knows?|related)\b/i.test(question)){
    const links=person.connections.filter(c=>mentionedCast.length<2 || mentionedCast.some(p=>p.id===c.id));
    const linked=links.map(link=>{
      const target=classicCast.find(c=>c.id===link.id);
      return target && {title:target.name,text:link.label,castId:target.id,image:target.art.file,localPath:'#legacy/cast/'+target.id,url:target.source,sourceName:'The GTA legacy'};
    }).filter(Boolean);
    castNote.text=linked.length?linked.map(n=>n.title+' · '+n.text).join('\n'):'The cast archive does not document that connection.';
    return [castNote,...linked];
  }
  const pinId=context?.kind==='pin'?context.id:(!named.length && continuing?prior.notes.find(n=>n.pinId)?.pinId:null);
  const pin=pinId && discoveryRecords().byId.get(pinId);
  if(pin && catalogVisible({data:{pin}})){
    const notes=[dispatchPinNote(pin)];
    if(/nearby|nearest|around|next stop/i.test(question)){
      const found=new Set(state.discoveryFound);
      const nearby=discoveryRecords().landmarks.filter(p=>p.id!==pin.id && p.name!==pin.name && catalogVisible({data:{pin:p}}) && !found.has(p.id))
        .sort((a,b)=>Math.hypot(a.x-pin.x,a.y-pin.y)-Math.hypot(b.x-pin.x,b.y-pin.y)).slice(0,3);
      for(const p of nearby)notes.push(dispatchPinNote(p,discoveryDirections(pin,p)+' from '+pin.name+' in a straight line.'));
      notes[0].text=nearby.length?'Closest unmarked landmarks to '+pin.name+': '+nearby.map(p=>p.name+' ('+discoveryDirections(pin,p)+')').join('; ')+'. Distances are measured straight across the map.':'No visible unmarked landmarks nearby.';
    }
    return notes;
  }
  let records=named;
  if(context?.kind==='record' && (!named.length || dispatchCompareIntent.test(question)))records=[...new Set([context.id,...named])].slice(0,3);
  else if(!named.length && continuing)records=prior.notes.filter(n=>n.recordId).map(n=>n.recordId);
  const settled=await Promise.allSettled(records.map(id=>dispatchRecordNote(id,question)));
  const recordsFound=settled.filter(r=>r.status==='fulfilled' && r.value).map(r=>r.value);
  if(castNote && (!recordsFound.length || context?.kind==='cast' || !dispatchFieldIntents.some(([pat])=>pat.test(question))))return [castNote,...recordsFound].slice(0,4);
  if(recordsFound.length)return recordsFound;
  if(records.length && settled.some(r=>r.status==='rejected'))return [{title:'Catalogue unavailable',text:'This catalogue entry could not load. Open it to retry.',localPath:'#catalog/gtabase/'+records[0],sourceName:'Local catalogue'}];
  return retrieveDispatch(question,ids);
}

function dispatchEvidenceCard(note){
  if(note.guideId)return dispatchGuideCard(note);
  if(!note.localPath && !note.pinId)return '';
  const path=note.localPath || discoveryPinHref(note.pinId);
  const label=note.regionLookup?'Open regional atlas':note.personId?'Open character and photographs':note.styleId?'Item and sellers':note.earlyCast?'Early-era exhibit':note.cityMap?'Explore original map':note.itinerary?'Preview and save route':note.routeHelp?'Open Field Atlas':note.imageId?'Inspect original':note.castId?'Character profile':note.pinId?'Open '+note.title+' on the map':note.recordId?'Catalogue record':'Open reference';
  return '<div class="dispatch-source-card">'+(note.image?'<img src="'+esc(note.image)+'" alt="" loading="lazy">':'')+
    '<div><small>'+esc(note.sourceName || label)+'</small><strong>'+esc(note.title)+'</strong>'+
    '<a class="button" href="'+esc(path)+'">'+esc(label)+'</a>'+
    (note.storePath?'<a class="button" href="'+esc(note.storePath)+'">Open shop on map</a>':'')+
    (note.surveyPath?'<a class="button" href="'+esc(note.surveyPath)+'">Open survey position</a>':'')+
    (note.pinId && path!==discoveryPinHref(note.pinId)?'<a class="button" href="'+esc(discoveryPinHref(note.pinId))+'">Open pin</a>':'')+
    privatePinNoteEvidence(note.pinId)+
    (note.heatmap?'<a class="button" href="'+esc(path+'/heatmap')+'">Open spawn heatmap</a>':'')+'</div></div>';
}
function dispatchComparison(notes){
  if(notes.length<2 || !notes.every(note=>note.recordId && note.fields?.length))return '';
  const labels=[...new Set(notes.flatMap(n=>n.fields.map(([label])=>label)))];
  return '<div class="dispatch-comparison" tabindex="0" role="region" aria-label="Compare specifications"><table><caption>Recorded specifications</caption><thead><tr><th scope="col">Specification</th>'+
    notes.map(n=>'<th scope="col">'+esc(n.title)+'</th>').join('')+'</tr></thead><tbody>'+
    labels.map(label=>'<tr><th scope="row">'+esc(label)+'</th>'+notes.map(n=>'<td>'+esc(n.fields.find(([key])=>key===label)?.[1] || 'Unlisted')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function dispatchPriceComparison(question,notes){
  if(!/\b(cheap\w*|expensive|costlier|price difference|difference in price)\b/i.test(question))return '';
  const prices=notes.map(note=>{
    const value=note.fields?.find(([key])=>key==='Story Mode Price')?.[1];
    return typeof value==='string' && /^\$[\d,]+$/.test(value.trim())?{name:note.title,price:Number(value.replace(/[$,]/g,''))}:null;
  });
  if(prices.some(p=>!p) || prices.length<2)return '';
  prices.sort((a,b)=>a.price-b.price);
  const low=prices[0],high=prices.at(-1);
  const amount=n=>'$'+n.toLocaleString('en-US');
  if(low.price===high.price)return 'Their recorded story-mode prices are the same at '+amount(low.price)+'.';
  return low.name+' costs '+amount(low.price)+', '+amount(high.price-low.price)+' less than '+high.name+' at '+amount(high.price)+'.';
}
