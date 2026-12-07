/* Only local records and local media are rendered. Source URLs live in Credits. */
// gtabase-covers.js picks each record's cover (GTA Base often lists a map of the spawn point first) and names the
// placeholder art that stands in for a missing picture. An empty cover means no picture is shown for the record.
for(const row of gtaBaseRows){const cover=gtaBaseCovers.covers[row[0]];if(cover!==undefined)row[5]=cover||'';}
const gtaBaseHiddenPhotos=new Set(gtaBaseCovers.hide),gtaBaseMapPhotos=new Set(gtaBaseCovers.maps);
const gtaBaseById=new Map(gtaBaseRows.map(row=>[row[0],row]));
const gtaBaseNames={en:'English',de:'Deutsch',es:'Español',fr:'Français',it:'Italiano',pt:'Português'};
const gtaBaseSafe=new Set(['Vehicles','Weapons','Animals','Properties','Radio Stations','Artworks','Covers','Screenshots']);
const gtaBaseVisible=row=>!state.spoilers || gtaBaseSafe.has(row[4]) ||
  (row[3]==='GTA VI' && row[4]==='Characters' && ['Jason Duval','Lucia Caminos'].includes(row[1]));
const gtaBasePhoto=id=>ASSETS+'gtabase/images/'+id+'.webp';
const basePublicField=/^(vehicle class|model year|manufacturer|style|era|weapon class|animal species|class|type|(?:story mode )?price|top speed|transmission|mass(?: \/ weight)?|seats|drive train|power|handling|speed|acceleration|gears|storage)$/i;
const baseVisibleFields=data=>data.fields.filter(([label])=>!state.spoilers || basePublicField.test(label));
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
  return baseBundle('records',id.slice(0,2),gtaBaseVersions,window.leonidaGtaBaseParts).then(part=>part[id]);
}
async function baseTextMatches(query){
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
function renderBaseLibrary(){
  const params=new URLSearchParams(location.hash.split('?')[1]);
  const back=catalogAnchor('#catalog','Browse');
  main.innerHTML='<section class="page-shell catalog-page base-library">'+back+pageHeading('REFERENCE LIBRARY','GTA Base','')+
    '<div class="base-filters"><label>Search the library<input id="base-query" type="search" maxlength="120"></label>'+
    '<label>Game<select id="base-game"></select></label><label>Collection<select id="base-category"></select></label>'+
    '<label>Edition language<select id="base-lang"></select></label></div>'+
    (!state.spoilers?'<label><input id="base-deep" type="checkbox"> Search inside guides and specifications</label>':'')+
    '<p id="base-count" role="status"></p><div id="base-grid" class="base-grid"></div>'+
    '<button type="button" class="button" id="base-more">Show more</button>'+
    (state.spoilers?'<p>Story records are hidden. '+action('spoilers','Spoiler settings')+'</p>':'')+'</section>';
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
    options(group,rows.filter(r=>r[2]===lang.value && (!game.value || r[3]===game.value)).map(r=>r[4]),chosen,'All collections');
  }
  games(params.get('game')??'GTA VI');groups(params.get('group')||'');
  const deep=main.querySelector('#base-deep');
  if(deep)deep.checked=params.get('text')==='1';
  let limit=36,bodyHits=new Set(),pending=false,lookupFailed=false,serial=0,timer;
  function draw(){
    const words=catalogFold(input.value).split(' ').filter(Boolean);
    let matches=rows.filter(r=>{
      if(r[2]!==lang.value || game.value && r[3]!==game.value || group.value && r[4]!==group.value)return false;
      if(!words.length)return true;
      const text=catalogFold(r[1]+' '+r[3]+' '+r[4]+' '+r[7]);return words.every(w=>text.includes(w)) || bodyHits.has(r[0]);
    });
    const quality=row=>Number(Boolean(row[5]))*2+row[6];
    matches.sort((a,b)=>quality(b)-quality(a) || a[1].localeCompare(b[1]));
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
      matches.length?matches.length.toLocaleString()+' records':'No matching records. Try another game or collection.';
    grid.innerHTML=matches.slice(0,limit).map(row=>'<a href="#catalog/gtabase/'+row[0]+'">'+
      (row[5]?picture(gtaBasePhoto(row[5]),''):'')+'<span><small>'+esc(row[3]+' · '+row[4])+'</small><strong>'+esc(row[1])+'</strong>'+
      (!row[6] && row[5]?'<small>Photo record</small>':'')+'</span></a>').join('');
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
    history.replaceState(history.state,'','#catalog/gtabase?'+query);limit=36;searchBody();
  }
  input.oninput=change;lang.onchange=()=>{games(game.value);groups('');change();};
  game.onchange=()=>{groups('');change();};group.onchange=change;
  if(deep)deep.onchange=change;
  more.onclick=()=>{limit+=36;draw();};searchBody();
}
async function renderBaseRecord(id,openHeatmap=false){
  const row=gtaBaseById.get(id);
  const backPath=row?'#catalog/gtabase?'+new URLSearchParams({lang:row[2],game:row[3],group:row[4]}):'#catalog/gtabase';
  const back=catalogAnchor(backPath,'GTA Base library');
  if(!row || !gtaBaseVisible(row)){
    main.innerHTML='<section class="page-shell">'+back+pageHeading('GTA BASE','Record unavailable','Check your spoiler settings or choose another record.')+
      (row?action('spoilers','Spoiler settings'):'')+'</section>';return;
  }
  main.innerHTML='<article class="page-shell catalog-page base-record">'+back+pageHeading(row[3]+' · '+row[4],row[1],gtaBaseNames[row[2]]||row[2])+
    '<div id="base-detail" aria-live="polite">Opening record…</div></article>';
  const host=main.querySelector('#base-detail');
  try{
    const data=await baseRecordData(id);
    if(!host.isConnected)return;
    const protectedView=state.spoilers;
    const fields=baseVisibleFields(data);
    const priority=['Manufacturer','Model Year','Vehicle Class','Price','Location','Style','Seats'];
    const order=label=>{const rank=priority.indexOf(label);return rank<0?priority.length:rank;};
    fields.sort(([a],[b])=>order(a)-order(b));
    const facts=list=>'<dl class="base-facts">'+list.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
    // The record's cover leads; placeholder art is left out; without a cover no picture leads.
    const usable=data.photos.filter(p=>!gtaBaseHiddenPhotos.has(p[0]));
    const lead=row[5]?usable.find(p=>p[0]===row[5]):null;
    const photos=protectedView?(lead?[lead]:usable.slice(0,1)):lead?[lead,...usable.filter(p=>p!==lead)]:usable;
    const gallery=lead?photos.slice(1):photos;
    const heatmap=data.photos.find(p=>p[2]===true);
    const shot=([asset,caption],i)=>(caption=caption||(gtaBaseMapPhotos.has(asset)?'Where to find it on the map':''),'<figure><button class="base-shot" type="button" data-photo="'+asset+'" aria-label="Enlarge '+esc(caption||row[1])+'">'+
      picture(gtaBasePhoto(asset),caption||row[1],'',i>0)+'</button>'+(caption?'<figcaption>'+esc(caption)+'</figcaption>':'')+'</figure>');
    const related=data.related.map(key=>gtaBaseById.get(key)).filter(r=>r && gtaBaseVisible(r));
    const pins=row[3]==='GTA VI' && ['Map Locations','Properties','Shops'].includes(row[4])
      ?discoveryRecords().rows.filter(pin=>normalise(pin.name)===normalise(row[1]) && catalogVisible({data:{pin}})):[];
    host.innerHTML=(lead?shot(lead,0):'')+
      (dispatchLibraryGame(row[3])?catalogAnchor('#assistant/record/'+id,'Ask Dispatch about this','class="button"'):'')+
      (heatmap?'<button type="button" class="button" data-heatmap>View spawn heatmap</button>':'')+
      (pins.length===1?catalogAnchor(discoveryPinHref(pins[0].id),'View in Field atlas','class="button"'):'')+
      (fields.length?facts(fields.slice(0,6)):'')+
      (fields.length>6?'<details><summary>More specifications ('+(fields.length-6)+')</summary>'+facts(fields.slice(6))+'</details>':'')+
      (protectedView && (data.blocks.length || fields.length<data.fields.length || data.photos.length>1)?
        '<p>Full notes and gallery are available with story spoilers enabled.</p>'+action('spoilers','Spoiler settings'):
        baseArticleBlocks(data.blocks))+
      (gallery.length?'<details><summary>Gallery ('+gallery.length+')</summary><div class="base-gallery">'+gallery.map((p,i)=>shot(p,i+1)).join('')+'</div></details>':'')+
      (!row[6]?'<p>'+(usable.length?'This edition has the source photographs for this record. Article text is pending.':'GTA Base has no article text or picture of this yet. The source link below has the latest.')+'</p>':'')+
      (related.length?'<details><summary>Related records ('+related.length+')</summary><ul>'+related.map(r=>'<li>'+baseRecordLink(r)+'</li>').join('')+'</ul></details>':'')+
      '<details><summary>Source credit</summary><p>'+esc([data.author,data.date].filter(Boolean).join(' · '))+'</p>'+
      (data.source?sourceLink(data.source,'GTA Base · gtabase.com','credits'):'GTA Base · gtabase.com')+'</details>'+
      '<dialog class="base-lightbox" aria-label="Photo viewer"><form method="dialog"><button class="button">Close photo</button> '+
      '<button class="button" type="button" data-zoom>Actual size</button></form><div class="base-photo-scroll" tabindex="0"><img alt=""></div></dialog>';
    const dialog=host.querySelector('dialog');
    function enlarge(asset,alt){
      const img=dialog.querySelector('img');img.src=gtaBasePhoto(asset);img.alt=alt;
      dialog.classList.remove('actual-size');dialog.querySelector('[data-zoom]').textContent='Actual size';dialog.showModal();
    }
    dialog.querySelector('[data-zoom]').onclick=event=>{
      event.currentTarget.textContent=dialog.classList.toggle('actual-size')?'Fit to screen':'Actual size';
    };
    host.querySelectorAll('.base-shot').forEach(button=>button.onclick=()=>enlarge(button.dataset.photo,button.querySelector('img').alt));
    if(heatmap){
      host.querySelector('[data-heatmap]').onclick=()=>enlarge(heatmap[0],heatmap[1]);
      if(openHeatmap)enlarge(heatmap[0],heatmap[1]);
    }
  }catch{
    if(host.isConnected){host.innerHTML='<p>This record could not load.</p><button type="button" class="button">Retry</button>';host.querySelector('button').onclick=()=>renderBaseRecord(id);}
  }
}
