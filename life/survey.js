// Community reports are point references. Never append them to the ordered checklist.
const surveyRoot = ASSETS+'field-library/';
const surveyReports = surveyData.reports.map(([id,name,category,kind,x,y],index) =>
  ({id,name,type:category,category,kind,x,y,index,description:'',shot:''}));
const surveyReportById = new Map(surveyReports.map(r => [r.id,r]));
const surveyReportPath = r => '#hd/field/'+r.id;
const surveyPoint = r => '#discover/point/'+r.x+'/'+r.y;
const surveyRoad = 'easter-egg-235';
function surveyVisible(row) {
  if (!row || !storyTextOk(row.name,storyPinReach()) || !storyPinShown(row)) return false;
  if (state.spoilers && !publicDiscoveryKinds.has(row.kind) && storyLevel()==='where' && storyChapter()===0) return false;
  return !discoveryLater(row) && discoveryShown(row).name===row.name && !discoveryTextLater(row);
}
function surveyThumbnail(row) {
  const n=row.index%48;
  return '<span class="survey-thumb" aria-hidden="true" style="background-image:url('+surveyRoot+'r'+Math.floor(row.index/48)+'.webp);background-position:'+n%6*20+'% '+Math.floor(n/6)*100/7+'%"></span>';
}
function surveyClock(frame) {
  return Math.floor(frame/1800)+':'+String(Math.floor(frame/30)%60).padStart(2,'0');
}
function surveyFilmPhoto(film,frame) {
  return surveyRoot+'f'+film+'-'+frame+'.webp';
}
function surveyFilmPath(film,frame) { return '#hd/films/'+film+'-'+frame; }
const surveyPicks=surveyData.films.flatMap(([title,picks],film)=>picks.map(([frame,name])=>({film,frame,title,name})));
function surveyFilmTile(item) {
  return '<a class="survey-card" href="'+surveyFilmPath(item.film,item.frame)+'"><img loading="lazy" alt="" width="768" height="432" src="'+surveyFilmPhoto(item.film,item.frame)+'"><span><small>'+esc(item.title)+' · '+surveyClock(item.frame)+'</small><strong>'+esc(item.name)+'</strong></span></a>';
}
// Never reuse a visible landmark from a different story setting.
let surveyPlaceScope;
const surveyPlaces=new Map();
function surveyLocality(row) {
  const scope=discoveryLaterPins();
  if(scope!==surveyPlaceScope){surveyPlaces.clear();surveyPlaceScope=scope;}
  if(surveyPlaces.has(row.id))return surveyPlaces.get(row.id);
  const cells=discoveryRecords().landmarkCells, cx=Math.floor(row.x/32),cy=Math.floor(row.y/32);
  let best=16**2,near;
  for(let x=cx-1;x<=cx+1;x++)for(let y=cy-1;y<=cy+1;y++){
    for(const pin of cells.get(x+','+y)||[]){
      const score=(row.x-pin.x)**2+(row.y-pin.y)**2;
      if(score>=best || discoveryLater(pin) || !storyPinShown(pin))continue;
      best=score;near=pin;
    }
  }
  const label=near ? discoveryLength(Math.sqrt(best))+' from '+discoveryName(near) :
    'Map '+discoveryNumber(row.x)+' / '+discoveryNumber(row.y);
  surveyPlaces.set(row.id,label);
  return label;
}
function surveyReportCard(r) {
  return '<a class="survey-card" href="'+surveyReportPath(r)+'">'+surveyThumbnail(r)+'<span><small>'+esc(r.category)+' · Reported</small><strong>'+esc(r.name)+'</strong><span class="survey-area">'+esc(surveyLocality(r))+'</span></span></a>';
}
function surveyDetail(row) {
  const description=row.id===surveyRoad ? 'Players report a tune from grooves by the yellow line on I-297, near Exit 1 south of Millport. Try listening with the in-game radio off. The tune and direction are disputed.' :
    row.kind==='vehicle' ? 'A player saw this vehicle here. It may move or appear only occasionally.' :
    'A player recorded this spot. The label and exact position still need checking.';
  return '<section class="survey-detail">'+surveyThumbnail(row)+'<div><small>'+esc(row.category)+' · Community report</small><h2>'+esc(row.name)+'</h2><p class="survey-area">'+esc(surveyLocality(row))+'</p><p>'+description+'</p><div class="survey-actions"><a class="button primary" href="'+surveyPoint(row)+'">Show reported point</a><a class="button" href="#hd/field">All reports</a></div></div></section>';
}
function surveyFilmDetail(film,frame) {
  const data=surveyData.films[film];
  if (!data || !data[2].includes(frame)) return '';
  const pick=surveyPicks.find(p=>p.film===film && p.frame===frame);
  const artwork=pick ? '<img width="768" height="432" alt="'+esc(pick.name)+'" src="'+surveyFilmPhoto(film,frame)+'">' : '';
  return '<section class="survey-detail'+(pick?'':' survey-time')+'">'+artwork+'<div><small>Official footage</small><h2>'+esc(data[0])+' · '+surveyClock(frame)+'</h2><p>'+
    (pick ? esc(pick.name) : 'Look around '+surveyClock(frame)+' in the film. This exact frame is not saved on your device.')+
    '</p><div class="survey-actions"><a class="button" href="#hd/films">All stills</a><a class="button" href="#hd/match">Match a screenshot</a></div></div></section>'+
    (pick ? '' : '<h2>Saved stills from this film</h2><div class="survey-grid">'+surveyPicks.filter(p=>p.film===film).map(surveyFilmTile).join('')+'</div>');
}
let surveyFilter={category:'',query:'',limit:24},surveyOwner,surveyScope;
function renderSurvey(header,section) {
  if (utilityKind==='hd' && utilityDialog.open) closeUtility();
  const id=location.hash.split('/')[2] || '';
  const photos=section==='films',row=surveyReportById.get(id);
  const match=/^([0-4])-(\d{1,6})$/.exec(id);
  const detail=photos ? match && surveyFilmDetail(+match[1],+match[2]) : surveyVisible(row) && surveyDetail(row);
  if(id) {
    main.innerHTML=header+(detail || '<p>This entry is unavailable at your current settings.</p><a class="button" href="#hd/'+section+'">Back to collection</a>')+'</div>';
    return;
  }
  if(photos){
    main.innerHTML=header+'<p class="survey-note"><a class="button" href="#hd/match">Identify a film frame</a></p>'+
      surveyData.films.map(([title],film)=>'<section><h2>'+esc(title)+'</h2><div class="survey-grid">'+surveyPicks.filter(p=>p.film===film).map(surveyFilmTile).join('')+'</div></section>').join('')+'</div>';
    return;
  }
  const scope=[storyLevel(),storyChosen(),storyChapter()].join('/');
  if (surveyOwner!==state || surveyScope!==scope) {
    surveyOwner=state;
    surveyScope=scope;
    surveyFilter={category:'',query:'',limit:24};
  }
  const rows=surveyReports.filter(surveyVisible);
  const cats=[...new Set(rows.map(r=>r.category))].sort();
  if(!cats.includes(surveyFilter.category)) surveyFilter.category='';
  main.innerHTML=header+'<div class="survey-tools"><label>Search reports<input type="search" maxlength="90" placeholder="Place, landmark or vehicle" value="'+esc(surveyFilter.query)+'"></label><label>Category<select>'+choices([['','All reports'],...cats.map(c=>[c,c])],surveyFilter.category)+'</select></label><button class="button">Clear</button></div>'+
    (rows.length<surveyReports.length ? '<button class="button survey-settings" data-action="spoilers">Story settings</button>' : '')+
    '<p class="survey-note" role="status"></p><div class="survey-grid"></div><button class="button survey-more">More reports</button></div>';
  const input=main.querySelector('.survey-tools input'),select=main.querySelector('.survey-tools select'),more=main.querySelector('.survey-more');
  function draw(reset) {
    if (reset) surveyFilter={category:select.value,query:input.value,limit:24};
    const terms=normalise(input.value).split(' ').filter(Boolean);
    const list=rows.filter(r=>(!select.value || r.category===select.value) && terms.every(t=>normalise(r.name+' '+r.category+' '+surveyLocality(r)+(r.id===surveyRoad?' Millport I-297 singing road':'')).includes(t)));
    main.querySelector('.survey-note').textContent=(list.length ? list.length+' community '+(list.length===1?'report.':'reports.') : 'No reports match. Try another name or clear the filters.')+
      (rows.length<surveyReports.length ? ' Some reports are hidden by your story setting.' : '');
    main.querySelector('.survey-grid').innerHTML=list.slice(0,surveyFilter.limit).map(surveyReportCard).join('');
    more.hidden=list.length<=surveyFilter.limit;
  }
  input.oninput=select.onchange=()=>draw(true);
  main.querySelector('.survey-tools button').onclick=()=>{input.value=select.value='';draw(true);input.focus();};
  more.onclick=()=>{const first=surveyFilter.limit;surveyFilter.limit+=24;draw(false);main.querySelectorAll('.survey-card')[first]?.focus();};
  draw(false);
}

// Compare locally against four-bit colour cells. Do not claim a location from a similar skyline.
let surveyIndex;
async function surveyLoad() {
  if(!surveyIndex) surveyIndex=(async()=>{
    const response=await fetch(surveyRoot+'matches.dat');
    if(!response.ok) throw Error('Missing photo references');
    const bytes=new Uint8Array(await response.arrayBuffer());
    const count=surveyData.films.reduce((n,f)=>n+f[2].length,0)+surveyReports.length+surveyData.pins.length;
    if(bytes.length!==count*54) throw Error('Incomplete photo references');
    if(globalThis.crypto?.subtle){
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(digest!==surveyData.sha256) throw Error('Different photo edition');
    }
    return bytes;
  })().catch(error=>{surveyIndex=null;throw error;});
  return surveyIndex;
}
async function surveyMatch(sample) {
  if(sample.length<50)return [];
  const bytes=await surveyLoad(),hits=[],rgb=new Uint8Array(108);
  let pos=0;
  function score(){
    let distance=0;
    for(let i=0;i<108;i+=2){
      const value=bytes[pos++];
      rgb[i]=(value&240)+8;rgb[i+1]=(value&15)*16+8;
      distance+=Math.abs(rgb[i]-sample.rgb[i])+Math.abs(rgb[i+1]-sample.rgb[i+1]);
    }
    if(distance>108*20)return Infinity;
    // The midpoint of a four-bit channel can differ by eight levels. Very dark
    // photos have little contrast, so also accept close absolute colour agreement.
    const metric=frameDistance(sample,frameSignature(rgb));
    return distance<=108*5.5 && metric<.060 ? metric*.55 : metric;
  }
  surveyData.films.forEach(([name,,frames],film)=>{
    for(const frame of frames){
      const s=score();
      if(s<.034)hits.push({kind:'film',score:s,entry:{id:film+'-'+frame,film,frame,name}});
    }
  });
  for(const entry of surveyReports){
    const s=score();
    if(s<.034 && surveyVisible(entry))hits.push({kind:'report',score:s,entry});
  }
  const byId=discoveryRecords().byId;
  for(const id of surveyData.pins){
    const s=score();
    if(s>=.034)continue;
    const entry=byId.get(id);
    if(entry && discoveryThumbOk(entry) && storyPinShown(entry) && discoveryShown(entry).shot)
      hits.push({kind:'pin',score:s,entry});
  }
  hits.sort((a,b)=>a.score-b.score);
  return hits.filter((hit,i)=>hit.score<=hits[0].score+.007 &&
    !(hit.kind==='film' && hits.slice(0,i).some(other=>other.kind==='film' &&
      other.entry.film===hit.entry.film && Math.abs(other.entry.frame-hit.entry.frame)<=30))).slice(0,4);
}
function surveyHit(hit) {
  const {kind,entry:r}=hit;
  if(kind==='film')return {title:r.name+' · '+surveyClock(r.frame),href:surveyFilmPath(r.film,r.frame),label:'Check film time',note:'Possible film frame'};
  if(kind==='report' && surveyVisible(r))return {title:r.name,href:surveyReportPath(r),label:'View report',note:'Community report · Check the location'};
  if(kind==='pin' && storyPinShown(r) && discoveryThumbOk(r))return {title:r.name,href:discoveryPinHref(r.id),label:'Open recorded map pin',note:discoveryArea(r)};
  return null;
}
function surveyResultMarkup(hit) {
  const info=surveyHit(hit);
  if(!info)return '';
  const r=hit.entry;
  const preview=hit.kind==='report'?surveyThumbnail(r):hit.kind==='pin' ?
    '<img src="'+esc(discoveryCaptureBase+encodeURIComponent(r.shot))+'" alt="" loading="lazy">' : '';
  return '<article class="frame-result survey-hit">'+preview+'<div><small>'+esc(info.note)+'</small><h2>'+esc(info.title)+'</h2><a class="button" href="'+esc(info.href)+'">'+info.label+'</a></div></article>';
}
function surveyPointReport(point){
  return point && surveyReports.find(r=>Math.abs(r.x-point.x)<.0001 && Math.abs(r.y-point.y)<.0001 && surveyVisible(r));
}
