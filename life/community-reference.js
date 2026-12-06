const vehicleModels = new Set(communityReference.vehicles.map(row => row[0]));
function validVehicleScans(ids) {
  return Array.isArray(ids) && ids.length<=vehicleModels.size && new Set(ids).size===ids.length && ids.every(id=>vehicleModels.has(id));
}
const classicConflicts = new Set(communityReference.classic.filter(([platform,,,code], i, all) =>
  all.some(([p,,,other], j) => i !== j && p === platform && code === other)
).map(([platform,,,code]) => platform + '|' + code));
const repositoryURL = index => {
  const source = communityReference.notices[index];
  return 'https://github.com/' + source.repository + '/tree/' + source.revision;
};
const communityCredits = () => '<h2>Community reference collections</h2>' +
  communityReference.notices.map((record,i) => '<details class="source-box"><summary>' +
    esc(['Vehicle compendium · NotHGM','Chapter reminders and cheat requirements · HintAtlas',
      'San Andreas cheat inputs · Th3ryks'][i]) + '</summary><p>' + esc(repositoryURL(i)) +
    '</p><pre class="reference-license">' + esc(record.license) + '</pre></details>').join('');

function chapterReminders() {
  const links = {'balcony-meditation':'ch1-down-to-earth','the-missing-link':'ch3-the-missing-link',
    'making-gainz':'ch4-making-gainz','bad-driver':'ch4-bad-driver','protective-custody':'ch5-protective-custody'};
  const rows = communityReference.warnings.filter(w => w.chapters.includes(state.chapter));
  return '<details class="chapter-reminders"><summary>Missables in '+esc(chapterName(state.chapter))+'</summary>' +
    (rows.length ? rows.map(w => {
      const guide=findItem('guide',findItem('mission',links[w.id])?.guide);
      return '<details><summary>'+esc(w.name)+'</summary><p><strong>'+esc(w.when)+'.</strong> '+esc(w.warning)+'</p>'+
        (guide && allowed(guide,state)?'<a href="#guides/guide/'+esc(guide.id)+'">Open '+esc(guide.title)+'</a>':'')+'</details>';
    }).join(''):'<p>There are no reminders for this chapter in this edition.</p>')+
    '</details>';
}

function vehiclePhotoChoices(name) {
  const base=vehiclePhotoIndex.images[vehiclePhotoIndex.models[name]];
  const photos=[vehicleExtraPhotos[name],vehicleVariantPhotos[name],base,vehicleProfilePhoto(name)].filter(Array.isArray);
  return [...new Map(photos.map(photo=>[photo[0],photo])).values()].sort((a,b)=>
    Number(a[4].includes('illustration'))-Number(b[4].includes('illustration')) || b[2]*b[3]-a[2]*a[3]);
}
function isHdVehiclePhoto(photo){return !!photo && !photo[4].includes('illustration') && photo[2]>=1280 && photo[3]>=720;}
function matchedVehiclePhoto(name) {
  return vehiclePhotoChoices(name)[0];
}
function vehiclePhotoButton(name,photo,profileOnly=false) {
  if(!photo)return '';
  return '<button type="button" class="garage-photo" data-car-photo="'+esc(name)+'" '+(profileOnly?'data-profile-only ':'')+'aria-label="Enlarge '+(photo[4].includes('illustration')?'illustration':'photograph')+' of '+esc(name)+'">'+
    '<img src="'+esc(photo[1])+'" alt="" loading="lazy" decoding="async"><span>'+icon('search')+
    (isHdVehiclePhoto(photo)?' HD':'')+'</span></button>';
}
function openVehiclePhoto(button){
  const name=button.dataset.carPhoto,photos=button.hasAttribute('data-profile-only')?[vehicleProfilePhoto(name)].filter(Boolean):vehiclePhotoChoices(name);
  if(!photos.length)return;
  const [first]=photos;
  openUtility('capture',{vehicleImage:true,src:first[0],alt:name+' · '+first[4],naturalWidth:first[2],naturalHeight:first[3]});
  if(photos.length<2)return;
  const caption=utilityDialog.querySelector('.utility-body>p');
  const chooser=document.createElement('label'),select=document.createElement('select');
  select.setAttribute('aria-label','Photograph');
  chooser.className='vehicle-view-choice';chooser.append('Photograph ',select);
  photos.forEach((photo,i)=>select.add(new Option(photo[4]+' · '+photo[2]+' × '+photo[3],i)));
  select.onchange=()=>{
    const [src,,w,h,credit]=photos[select.selectedIndex];
    const img=utilityDialog.querySelector('.capture-viewport img');
    img.alt=name+' · '+credit;img.src=src;
    caption.textContent=img.alt+' · '+w+' × '+h;
  };
  caption.after(chooser);
}
function garageMenu(){
  const destinations=[
    ['gallery','Illustrated vehicle studies','#catalog/group/Vehicle%20studies'],
    ['gallery','Vehicle silhouettes','#database/profiles'],
    ['waypoint','Randy’s car locations','#guides/guide/randys-wish-list'],
    ['guide','How to scan a vehicle','#field/entry/vehicle-scan'],
    ['search','Vehicle photos and tuning ratings','#database/vehicles']
  ];
  return '<nav class="vehicle-links garage-menu" aria-label="Vehicle guides">'+destinations.map(([glyph,title,url])=>
    '<a href="'+url+'">'+icon(glyph)+'<span>'+title+'</span><span aria-hidden="true">›</span></a>').join('')+'</nav>';
}

function renderReferenceCollection(mode) {
  const garage=mode==='garage';
  const collection=garage ? communityReference.vehicles : communityReference.classic;
  const categories=[...new Set(collection.map(row=>row[garage?2:1]))].sort();
  main.innerHTML='<section class="page-shell reference-page '+(garage?'garage-page':'')+'">'+
    hero(garage?'GTA VI · VEHICLE SCANS':'GTA SAN ANDREAS · LEGACY',
      garage?'Vehicle compendium':'San Andreas cheat book',garage?
      'Find a model by its game identifier and record the vehicles you have scanned in this playthrough.':
      'Look up an effect or input for the classic game. Keep a separate save before experimenting with cheats.',
      garage?'Studio-Kit/assets/screenshots/vice-city-24.webp':ASSETS+'legacy-1.webp')+
    (garage?garageMenu():'<a class="button" href="#legacy">The GTA legacy</a>')+
    '<div class="reference-filters"><label>Search '+(garage?'models':'cheats')+'<input type="search" maxlength="100" autocomplete="off"></label>'+
    (!garage?'<label>Platform<select name="platform"><option>PC keyboard</option><option>PlayStation</option></select></label>':'')+
    '<label>Category<select name="category"><option value="">All categories</option>'+categories.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>'+
    (garage?'<label class="reference-check"><input type="checkbox" name="hd"> HD photos only</label><label class="reference-check"><input type="checkbox" name="remaining"> Unscanned only</label>':'')+
    '</div><p role="status" class="reference-count"></p><ul class="reference-list"></ul><button class="button" type="button" data-more>Show more</button>'+
    '<p class="fine">'+(garage?'Scan marks are saved to this playthrough.':
      'Inputs can vary by game edition.')+'</p></section>';
  const page=main.querySelector('.reference-page'), filters=page.querySelector('.reference-filters');
  const search=filters.querySelector('[type=search]'), category=filters.querySelector('[name=category]');
  const hd=filters.querySelector('[name=hd]');
  const platform=filters.querySelector('[name=platform]'), remaining=filters.querySelector('[name=remaining]');
  const list=page.querySelector('ul'), more=page.querySelector('[data-more]'), count=page.querySelector('[role=status]');
  const [,kind,value]=location.hash.slice(1).split('/');
  if(value && (garage?kind==='model':['pc','ps'].includes(kind))) {
    try {search.value=decodeURIComponent(value).slice(0,100);} catch {search.value='';}
    if(platform) platform.value=kind==='ps'?'PlayStation':'PC keyboard';
  }
  const restored=history.state?.referenceFilters;
  let limit=24;
  if(restored?.mode===mode) {
    search.value=restored.query;category.value=restored.category;
    if(platform) platform.value=restored.platform;
    if(remaining) remaining.checked=restored.remaining;
    if(hd)hd.checked=!!restored.hd;
    limit=restored.limit;
  }
  function remember() {
    history.replaceState({...history.state,referenceFilters:{mode,query:search.value,category:category.value,
      platform:platform?.value,remaining:remaining?.checked,hd:hd?.checked,limit}},'');
  }
  function paint() {
    const q=search.value.trim().toLowerCase();
    const rows=collection.filter(row=>(!category.value || category.value===row[garage?2:1]) &&
      (!platform || platform.value===row[0]) && (!hd?.checked || isHdVehiclePhoto(matchedVehiclePhoto(row[0]))) && (!remaining?.checked || !state.vehicleScans.includes(row[0])) &&
      (!q || row.join(' ').toLowerCase().includes(q) || (garage && row[0].includes(q.replace(/\s+/g,'')))));
    count.textContent=rows.length+' matches'+(garage?' · '+state.vehicleScans.length+' / '+collection.length+' marked scanned':'');
    list.innerHTML=rows.slice(0,limit).map(row=>{
      if(garage) {
        const [model,gameName,section,grade]=row;
        const places=(communityReference.sightings[model] || []).map(id=>discoveryRecords().byId.get(id));
        return '<li>'+vehiclePhotoButton(model,matchedVehiclePhoto(model))+'<div><small>'+esc(section)+'</small><strong>'+esc(model)+'</strong>'+
          (model!==gameName?'<span>Game name · '+esc(gameName)+'</span>':'')+
          (grade!=='confirmed'?'<span>'+ (grade==='likely'?'Probable match in the save data':'Compendium key unconfirmed')+'</span>':'')+
          (places.length?'<details><summary>Related vehicle pins ('+places.length+')</summary>'+places.map(place=>
            '<a href="'+discoveryPinHref(place.id)+'">'+esc(place.name)+' · '+esc(discoveryArea(place))+'</a>').join('')+'</details>':'')+
          '</div><label><input type="checkbox" data-model="'+esc(model)+'" '+(state.vehicleScans.includes(model)?'checked':'')+' aria-label="Mark '+esc(model)+' scanned"> Scanned</label></li>';
      }
      const [system,group,effect,code]=row;
      const conflict=classicConflicts.has(system+'|'+code);
      return '<li><div><small>'+esc(group)+'</small><strong>'+esc(effect)+'</strong><code>'+esc(code)+'</code>'+
        (conflict?'<span>Disputed input. The source assigns this sequence to two effects.</span>':'')+'</div></li>';
    }).join('');
    if(!rows.length) list.innerHTML='<li>Try another search or category.</li>';
    more.hidden=rows.length<=limit;
  }
  filters.addEventListener('input',()=>{limit=24;remember();paint();});
  more.onclick=()=>{const first=limit;limit+=24;remember();paint();const next=list.children[first];if(next){next.tabIndex=-1;next.focus();}};
  list.onclick=e=>{const button=e.target.closest('[data-car-photo]');if(button)openVehiclePhoto(button);};
  list.onchange=e=>{
    const input=e.target, model=input.dataset.model;
    if(!garage || !vehicleModels.has(model)) return;
    const previous=state.vehicleScans, index=[...list.children].indexOf(input.closest('li'));
    state.vehicleScans=input.checked?[...new Set([...previous,model])]:previous.filter(id=>id!==model);
    if(!save()){state.vehicleScans=previous;notifyUser('Could not save the scan on this device.');}
    paint();
    const next=list.querySelector('[data-model="'+CSS.escape(model)+'"]') || list.children[index]?.querySelector('input') || remaining;
    next.focus({preventScroll:true});
  };
  paint();
}
