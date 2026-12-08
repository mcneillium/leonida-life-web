// Published facts and pictures live in the app. Map records retain their own source notes.
const vehiclePhotos = {
  "'95 Grotti Cheetah":'95-grotti-cheetah-01.webp',
  "'67 Vapid Dominator Buggy":'67-vapid-dominator-buggy-01.webp',
  'Dinka Enduro':'dinka-enduro-motorcycle.webp',
  'Shitzu Squalo':'shitzu-squalo-01.webp',
};
const ratingLabels = ['Speed','Acceleration','Asphalt handling','Off-road handling','Strength'];
function vehicleCatalogImage(name) {
  if(vehiclePhotos[name]) return ['Studio-Kit/assets/ultimate-edition/'+vehiclePhotos[name],'Official picture'];
  const study=carStudies.find(item=>item.name===name);
  if(study) return [studyFile(study.id,'thumb'),'Fan illustration'];
  const profile=vehicleProfilePhoto(name);
  if(profile) return [profile[0],vehiclePictureLabel(profile)];
  return null;
}

function researchView() {
  const section = ['vehicles','profiles','wildlife','locations'].includes(location.hash.split('/')[1])
    ? location.hash.split('/')[1] : 'vehicles';
  const vehicles = section === 'vehicles', wildlife = section === 'wildlife', profiles=section==='profiles';
  const pins = discoveryRecords().rows;
  const byVehicle = new Map();
  if (vehicles) for (const row of pins) {
    if (!['Standout vehicle','Vehicle spawn'].includes(row.type)) continue;
    const key = normalise(row.name);
    if (!byVehicle.has(key)) byVehicle.set(key,[]);
    byVehicle.get(key).push(row);
  }
  const visiblePins = pins.filter(p=>!state.spoilers || publicDiscoveryKinds.has(p.kind) && !discoveryLater(p)).map(discoveryShown);
  const records = vehicles ? vehicleResearch.filter(row=>storyCardShown(row[0])).map(([name,maker,group,stats])=>{
    const locations = byVehicle.get(normalise(name)) || [];
    const capture = locations.find(p=>p.shot);
    const study=carStudies.find(item=>item.name===name);
    const photo=matchedVehiclePhoto(name);
    const media=vehicleCatalogImage(name);
    const useCapture=capture && !vehiclePhotos[name];
    const image=photo?photo[1]:useCapture?discoveryCaptureBase+encodeURIComponent(capture.shot):media?.[0] || '';
    const credit=photo?vehiclePictureLabel(photo):useCapture?'Community map capture':media?.[1] || '';
    return {name,group,info:maker,stats,image,credit,locations,study,photo};
  }) : profiles ? vehicleProfileRows.map(([name,,group,lead])=>{
    const photo=vehicleProfilePhoto(name);
    return {name,group,info:lead?'Community lead · identification pending':'',photo,image:photo[0],credit:vehiclePictureLabel(photo)};
  }) : wildlife ? wildlifeResearch.map(row=>({...row,info:row.photo?.species || '',
    image:row.photo?ASSETS+'wildlife/'+row.photo.file:'',credit:row.photo?'Real-world species':''})) :
    visiblePins.map(p=>({name:p.name,group:p.type,info:discoveryArea(p),image:p.shot?discoveryCaptureBase+encodeURIComponent(p.shot):'',
      credit:'Community map capture',locations:[p]}));
  const groups=[...new Set(records.map(r=>r.group))].sort();
  main.innerHTML='<section class="page-shell research-page">'+
    pageHeading('FIELD ENCYCLOPEDIA','Leonida database','Look up a model, identify an animal or find a place on the map.')+
    '<nav class="research-tabs" aria-label="Database collections">'+
    [['vehicles','Vehicles'],['profiles','Vehicle silhouettes'],['wildlife','Wildlife'],['locations','Locations']].map(([id,label])=>
      '<a href="#database/'+id+'" '+(section===id?'aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>'+
    '<p>'+ (vehicles?'The five tuning-menu ratings use a ten-point scale. Entries include named variants and vehicles identified in footage.' :
      profiles?'Compare vehicle shapes by model or class. Tap a drawing to enlarge it.':wildlife?'Study wildlife with binoculars. In water, swim near the animal for the study prompt. Species photographs are real-world identification references.' :
      'Location photographs and coordinates open in the discovery map. Your spoiler settings apply here.')+'</p>'+
    '<div class="research-filters"><label>Search records<input type="search" maxlength="100"></label><label>Category<select>'+
    choices([['','All categories'],...groups.map(g=>[g,g])],'')+'</select></label><label><input class="photos-only" type="checkbox"> With pictures</label>'+(vehicles?'<label><input class="hd-photos" type="checkbox"> HD photos only</label>':'')+'</div>'+
    '<p class="research-count" role="status"></p><ul class="research-grid"></ul><button class="button research-more">Show more</button>'+
    '</section>';
  const page=main.querySelector('.research-page'),search=page.querySelector('[type=search]'),category=page.querySelector('select');
  const photos=page.querySelector('.photos-only'),more=page.querySelector('.research-more'),list=page.querySelector('ul');
  const hd=page.querySelector('.hd-photos');
  const params=new URLSearchParams(location.hash.split('/')[2] || '');
  search.value=params.get('q') || '';
  const restored=history.state?.researchFilters;
  let limit=24;
  if (restored?.section===section) {
    search.value=restored.query;category.value=restored.group;photos.checked=restored.photos;limit=restored.limit;if(hd)hd.checked=!!restored.hd;
  }
  function paint() {
    const query=normalise(search.value);
    const found=records.filter(r=>(!category.value || category.value===r.group) && (!photos.checked || r.image) && (!hd?.checked || isHdVehiclePhoto(r.photo)) &&
      (!query || normalise([r.name,r.info,r.group].join(' ')).includes(query)));
    page.querySelector('.research-count').textContent=found.length+' of '+records.length+' records';
    list.innerHTML=found.slice(0,limit).map(r=>'<li>'+
      (Array.isArray(r.photo)?'<figure>'+vehiclePhotoButton(r.name,r.photo,profiles)+'<figcaption>'+esc(r.credit)+'</figcaption></figure>':r.image?'<figure><img loading="lazy" src="'+esc(r.image)+'" alt="'+esc((wildlife?'Real-world photograph of ':'')+r.name)+'"><figcaption>'+esc(r.credit)+'</figcaption></figure>':'')+
      '<div><small>'+esc(r.group)+'</small><h2>'+esc(r.name)+'</h2>'+(r.info?'<p>'+esc(r.info)+'</p>':'')+
      (r.stats?'<dl>'+r.stats.map((v,i)=>'<div><dt>'+ratingLabels[i]+'</dt><dd>'+v.toFixed(1)+'</dd></div>').join('')+'</dl>':'')+
      (r.study?catalogAnchor('#catalog/study/'+r.study.id,'View all five illustrations'):'')+
      (r.locations || []).map(p=>'<a href="'+discoveryPinHref(p.id)+'">Open map location'+(r.locations.length>1?' · '+esc(discoveryArea(p)):'')+'</a>').join('')+
      '</div></li>').join('');
    if(!found.length) list.innerHTML='<li><p>No matching records. Try a different name or category.</p></li>';
    more.hidden=found.length<=limit;
    history.replaceState({...history.state,researchFilters:{section,query:search.value,group:category.value,photos:photos.checked,hd:hd?.checked,limit}},'');
  }
  for(const input of [search,category,photos,hd].filter(Boolean)) input.addEventListener(input===search?'input':'change',()=>{limit=24;paint();});
  list.onclick=e=>{const button=e.target.closest('[data-car-photo]');if(button)openVehiclePhoto(button);};
  more.onclick=()=>{limit+=24;paint();};
  paint();
}
