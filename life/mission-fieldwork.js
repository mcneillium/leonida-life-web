// Mission and prerequisite records share stable research identifiers.
const missionsBySource = new Map(missions.map(m => [m.source, m]));
const startsByPlace = new Map();
const publicDiscoveryKinds = new Set(['shop','food','hotel','transport','leisure','civic','nature']);
for (const mission of missions) {
  const evidence = missionEvidence[mission.source];
  if (!evidence) continue;
  const parts = (evidence.start || '').split(/\s*>\s*/).reverse();
  const area = parts.map(part => places.find(p => normalise(p.title) === normalise(part))).find(Boolean);
  mission.startArea = area?.id || '';
  mission.summary = [evidence.kind, evidence.start, evidence.character].filter(Boolean).join(' · ');
  mission.searchMetadata = [evidence.giver, evidence.kind, evidence.requirement, evidence.reward, ...(evidence.objectives || []), ...parts].filter(Boolean);
  if (area) {
    if (!startsByPlace.has(area.id)) startsByPlace.set(area.id, []);
    startsByPlace.get(area.id).push(mission);
  }
}

function missionForGuide(item) {
  if (item.type === 'mission') return item;
  return item.missionId ? findItem('mission', item.missionId) : missions.find(m => m.guide === item.id);
}

function registerMissionGuides(chapter, entries) {
  for (const entry of entries) {
    const mission = findItem('mission',entry.id);
    if (!mission || mission.chapter !== chapter || mission.guide) continue;
    const facts = missionEvidence[mission.source];
    const area = findItem('place',mission.startArea);
    const stops = (entry.stops || []).map(([id,label]) => ({id,label}));
    const category = facts.kind === 'Story mission' ? 'Story missions' : 'Side missions';
    const guide = addGuide('walk-' + mission.id,mission.title,category,chapter,entry.landmark,entry.steps,{
      checked:'2026-12-01', missionId:mission.id, region:area?.region || mission.region || '',
      source:mission.source, sourceLabel:'Mission research · PowerPyx',
      encounter:{landmark:facts.start, placeId:area?.id || '', precision:'', discoveryStops:stops},
    });
    mission.guide=guide.id;
    companionGuides.push(guide);
    library.push(guide);
  }
}

function objectiveRows(mission) {
  const counts = new Map();
  return (missionEvidence[mission.source]?.objectives || []).map(label => {
    const text = normalise(label);
    const occurrence = (counts.get(text) || 0) + 1;
    counts.set(text, occurrence);
    return {label, key:text + '/' + occurrence};
  });
}

function validMissionObjectives(book) {
  return plain(book) && Object.entries(book).every(([id, keys]) => {
    const mission = findItem('mission', id);
    if (!mission || !Array.isArray(keys) || new Set(keys).size !== keys.length) return false;
    const known = new Set(objectiveRows(mission).map(row => row.key));
    return keys.every(key => known.has(key));
  });
}

function objectiveSheet(mission) {
  const rows = objectiveRows(mission);
  if (!rows.length) return '';
  const done = state.missionObjectives[mission.id] || [];
  return '<details class="mission-objectives" data-mission="'+esc(mission.id)+'"><summary>Mission objectives <span aria-live="polite">'+done.length+' / '+rows.length+'</span></summary>' +
    rows.map(({key,label}) => '<label><input type="checkbox" data-mission-objective="'+esc(key)+'" '+(done.includes(key)?'checked':'')+'><span>'+esc(label)+'</span></label>').join('')+'</details>';
}

document.addEventListener('change', event => {
  const input = event.target.closest('input[data-mission-objective]');
  if (!input) return;
  const panel = input.closest('.mission-objectives');
  const mission = findItem('mission',panel.dataset.mission);
  if (!allowed(mission,state)) return;
  const key = input.dataset.missionObjective;
  const previous = state.missionObjectives;
  const keys = new Set(previous[mission.id] || []);
  if (input.checked) keys.add(key); else keys.delete(key);
  state.missionObjectives = {...previous, [mission.id]: [...keys]};
  if (!save()) {
    state.missionObjectives = previous;
    input.checked = !input.checked;
    notifyUser('Could not save this objective on this device.');
    return;
  }
  panel.querySelector('summary span').textContent = keys.size+' / '+objectiveRows(mission).length;
});

function relatedMissionList(title, rows) {
  const visible = rows.filter(m => m && allowed(m,state));
  if (!visible.length) return '';
  return '<p>'+title+'</p><ul>'+visible.map(m => '<li><a href="'+pathFor('guides',findItem('guide',m.guide) || m)+'">'+esc(m.title)+'</a></li>').join('')+'</ul>';
}

function missionReferencePanel(item) {
  const mission = missionForGuide(item);
  const facts = mission && missionEvidence[mission.source];
  if (!facts) return '';
  const area = findItem('place', mission.startArea);
  const prior = (facts.priorSources || []).map(key => missionsBySource.get(key));
  const following = missions.filter(m => missionEvidence[m.source]?.priorSources?.includes(mission.source));
  const fields = [['Start', facts.start], ['Contact', facts.giver], ['Playable', facts.character], ['Requires', facts.requirement], ['Reward', facts.reward]];
  return '<section class="mission-field"><h3>Mission briefing</h3><dl>' +
    fields.filter(([, value]) => value).map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
    '</dl>' + objectiveSheet(mission) + (area ? '<a href="' + pathFor('atlas', area, area.region) + '">View ' + esc(area.title) + ' on the print map</a><small>Area label on Rockstar’s poster.</small>' : '') +
    relatedMissionList('Earlier missions in the unlock notes',prior) + relatedMissionList('Later missions that list this prerequisite',following) +
    pinDirections(mission,item) + localLocationPanel(item,mission) + '</section>';
}

const venuePins = {
  "Jason's House": 'safehouse-001',
  'Starlet Motel': 'safehouse-003',
  'Thrillbilly Mud Club': 'landmark-022',
  'VCIA': 'landmark-011',
  'Y Hotel': 'safehouse-004',
  'Gellhorn Outfitters (Ammu-Nation Gun Shop)': 'ammu-nation-023',
};
const guidePinStops = {
  'gone-fishing': [['landmark-002', 'Landing at Brian’s Marina']],
  'shirleys-errand': [['random-event-075', 'Meet Shirley'], ['liquor-store-002', 'Three Sheets Liquor']],
  'necklace': [['smash-n-grab-001', 'The Siren’s Chest storefront']],
  'get-the-chop': [['haircut-004', 'Barnacle Beauties']],
  'groceries': [['safehouse-001', 'Deliver the groceries to Jason’s house']],
  'flowers': [['safehouse-001', 'Jason’s house (delivery address)']],
  'reveal-gellhorn': [['safehouse-003', 'Starlet Motel']],
};

// These are destinations for individual actions. A mission's general starting
// area cannot identify where a later objective takes place.
const walkthroughPins = {
  'gone-fishing': {'step-4':['landmark-002','safehouse-001']},
  'get-the-chop': {'step-1':['haircut-004']},
  'groceries': {'step-3':['safehouse-001']},
  'necklace': {'step-1':['smash-n-grab-001']},
  'shirleys-errand': {'step-1':['random-event-075'], 'step-2':['liquor-store-002'], 'step-3':['random-event-075']},
  'enc-tree-effigies': {'step-2':['random-event-055'], 'step-3':['random-event-056'], 'step-4':['random-event-057']},
};
// A failed optional photo index must not prevent guide text, stops or the rest of the app from loading.
const scenesByMission = new Map();
function indexMissionScenes() {
  for (const [title,stages] of Object.entries(missionSceneData)) scenesByMission.set(normalise(title),stages);
}
if (typeof missionSceneData !== 'undefined') indexMissionScenes();
// The stable research ID joins the mission data; this published walkthrough is also available in Credits.
const fishingGuide = findItem('guide','gone-fishing');
fishingGuide.walkthroughURL = 'https://www.powerpyx.com/gta-6-gone-fishing-walkthrough/';
fishingGuide.references = [...(fishingGuide.references || []), ['Gone Fishing walkthrough · PowerPyx', fishingGuide.walkthroughURL]];
const fishingPhotos = {
  'step-1':['ed65978f3401629d4e04','Jason and Cal collecting the packages by boat'],
  'step-2':['bf25e955e1c20895cd47','The meeting on the swamp dock'],
  'step-3':['8c6e02782ed19ffb401e','The turbine landmark near Donnie’s shack'],
  'step-4':['0637cd7eaf688bca2c8c','Landing the seaplane at Brian’s Marina'],
};

function walkthroughPhoto(src, caption) {
  return '<figure><button type="button" class="location-photo" aria-label="'+esc('Enlarge '+caption)+'">'+
    '<img loading="lazy" decoding="async" alt="'+esc(caption)+'" src="'+esc(src)+'"></button><figcaption>'+
    esc(caption)+'</figcaption></figure>';
}

function walkthroughStepLocation(item,stepId) {
  const ids = walkthroughPins[item.id]?.[stepId] || [];
  const scene = item.id==='gone-fishing' && fishingPhotos[stepId];
  const frame = scene ? '<div class="walkthrough-frame">'+walkthroughPhoto(gtaBasePhoto(scene[0]),scene[1])+'</div>' : '';
  return frame+ids.map(id=>{
    const pin = discoveryRecords().byId.get(id);
    if (!pin) return '';
    const path = discoveryPinHref(id);
    const label = item.encounter?.discoveryStops?.find(stop=>stop.id===id)?.label || pin.name;
    const photo = pin.shot && !scene ? walkthroughPhoto(discoveryCaptureBase+encodeURIComponent(pin.shot),'Location reference · '+label) : '';
    return '<div class="walkthrough-stop">'+photo+'<div><a href="'+esc(path)+'">'+icon('waypoint')+esc(label)+'</a>'+
      '<small>'+esc(discoveryArea(pin))+'</small>'+pinPreviewButton(path,label)+'</div></div>';
  }).join('');
}

function missionSceneStage(stages, index) {
  const [title,assets] = stages[index];
  return '<div class="mission-scene-photos">'+assets.map((asset,i)=>
    walkthroughPhoto(gtaBasePhoto(asset),title+(assets.length>1?' · '+(i+1)+' of '+assets.length:''))).join('')+'</div>';
}

function missionSceneGallery(item) {
  const mission = missionForGuide(item);
  const stages = mission && scenesByMission.get(normalise(mission.title));
  if (!stages?.length) return '';
  return '<section class="mission-scenes" data-scene-guide="'+esc(item.id)+'"><h3>Mission photos</h3>'+
    '<label>Choose an objective<select>'+stages.map(([title],i)=>'<option value="'+i+'">'+(i+1)+'. '+esc(title)+'</option>').join('')+
    '</select></label><div class="mission-scene-stage">'+missionSceneStage(stages,0)+'</div></section>';
}

document.addEventListener('change',event=>{
  const gallery = event.target.closest('.mission-scenes');
  if (!gallery || !event.target.matches('select')) return;
  const guide = findItem('guide',gallery.dataset.sceneGuide);
  const mission = guide && missionForGuide(guide);
  const stages = mission && scenesByMission.get(normalise(mission.title));
  const index = event.target.selectedIndex;
  if (stages?.[index]) gallery.querySelector('.mission-scene-stage').innerHTML=missionSceneStage(stages,index);
});
let discoveryDistrictNames;
function pinDirections(mission, item) {
  const parts = (missionEvidence[mission.source].start || '').split('>').map(part => part.trim()).reverse();
  const stopName = parts[0].replaceAll('’',"'");
  const stops = [...(guidePinStops[item.type === 'guide' ? item.id : mission.guide] || [])];
  if (venuePins[stopName] && !stops.some(([id]) => id === venuePins[stopName]))
    stops.unshift([venuePins[stopName], stopName]);
  if (!stops.length) {
    discoveryDistrictNames ||= new Set(discoveryRecords().rows.flatMap(row=>[normalise(row.area),normalise(row.district)]));
    const district = parts.map(part=>part.replace(/\s*\([^)]*\)$/, '')).find(part =>
      part && discoveryDistrictNames.has(normalise(part)));
    return district ? '<p><a href="#discover/search/' + encodeURIComponent(district) + '">Explore locations in ' + esc(district) + '</a><small>Area search from the published starting location.</small></p>' : '';
  }
  return '<h4>On the discovery map</h4><ul>' + stops.map(([id,label]) =>
    '<li><a href="#discover/' + encodeURIComponent(id) + '">' + esc(label) + '</a>'+pinPreviewButton(discoveryPinHref(id),label)+'</li>').join('') + '</ul>';
}

function localLocationPanel(item,mission) {
  const guide = item.type === 'guide' ? item : findItem('guide',mission?.guide);
  const stops = new Map(guide?.encounter?.discoveryStops?.map(stop => [stop.id,stop.label]) || []);
  for (const [id,label] of guidePinStops[guide?.id] || []) if (!stops.has(id)) stops.set(id,label);
  const venue = missionEvidence[mission?.source]?.start?.split('>').pop().trim().replaceAll('’',"'");
  if (venuePins[venue] && !stops.has(venuePins[venue])) stops.set(venuePins[venue],venue);
  const rows = [...stops].map(([id,label])=>({row:discoveryRecords().byId.get(id),label})).filter(stop=>stop.row && !discoveryHeld(stop.row)).map(stop=>({...stop,row:discoveryShown(stop.row)}));
  if (!rows.length) {
    const area = findItem('place',guide?.encounter?.placeId || mission?.startArea);
    return area?.point ? '<details class="mission-locations"><summary>Starting area on the print map</summary>'+posterLocator(area)+'<a href="'+pathFor('atlas',area,area.region)+'">'+esc(area.title)+'</a></details>' : '';
  }
  return '<details class="mission-locations"><summary>Mapped locations <span>'+rows.length+'</span></summary>'+rows.map(({row,label}) => {
    const image = row.shot ? '<button type="button" class="location-photo" aria-label="'+esc('Enlarge map reference for '+row.name)+'"><img loading="lazy" alt="'+esc('Map reference for '+row.name)+'" src="'+esc(discoveryCaptureBase+encodeURIComponent(row.shot))+'"></button>' : '';
    return '<figure>'+image+'<figcaption><a href="#discover/'+encodeURIComponent(row.id)+'">'+esc(label)+'</a><small>'+
      esc([row.name,discoveryArea(row)].filter(Boolean).join(' · '))+'</small></figcaption></figure>';
  }).join('')+'</details>';
}

document.addEventListener('click',event=>{
  const image=event.target.closest('.location-photo')?.querySelector('img');
  if (image?.naturalWidth) openUtility('capture',image);
});

function posterLocator(place) {
  const scale = 0.48;
  const style = 'background-size:' + (MAP.width * scale) + 'px ' + (MAP.height * scale) + 'px;' +
    'background-position:calc(50% + ' + ((MAP.width/2-place.point[0])*scale) + 'px) calc(50% + ' + ((MAP.height/2-place.point[1])*scale) + 'px)';
  return '<div class="sheet-locator" role="img" aria-label="' + esc(place.title + ' on the official print map') +
    '" style="' + style + '"><i aria-hidden="true"></i></div>';
}

function encounterDirections(item) {
  const e = item.encounter;
  if (!e) return '';
  const area = findItem('place', e.placeId);
  return '<section class="mission-field"><h3>Find the start</h3><p>' + esc(e.landmark) + '</p>' +
    (e.precision ? '<small>' + esc(e.precision) + '</small>' : '') +
    (area ? '<a href="' + pathFor('atlas',area,area.region) + '">Open ' + esc(area.title) + ' on the print map</a>' : '') +
    (e.discoveryStops || []).map(pin => '<a href="#discover/' + encodeURIComponent(pin.id) + '">' + icon('waypoint') + esc(pin.label) + '</a>'+pinPreviewButton(discoveryPinHref(pin.id),pin.label)).join('') +
    (missionForGuide(item) ? '' : localLocationPanel(item,null)) + '</section>';
}

function placeMissionIndex(place) {
  const starts = (startsByPlace.get(place.id) || []).filter(m => allowed(m, state));
  const encounters = companionGuides.filter(g => g.encounter?.placeId === place.id && allowed(g, state));
  if (!starts.length && !encounters.length) return '';
  const rows = [...encounters, ...starts.map(m => findItem('guide',m.guide) || m)];
  const unique = rows.filter((r,i) => allowed(r,state) && rows.indexOf(r) === i);
  return '<details class="mission-field place-missions"><summary>Walkthroughs in this area <span>' + unique.length + '</span></summary><ul>' +
    unique.map(m => '<li><a href="' + pathFor('guides',m) + '">' + esc(m.title) + '</a></li>').join('') + '</ul></details>';
}

function discoverySearchLink(query) {
  return '<a class="atlas-crosslink" data-action="discovery-search" href="#discover/search/' + encodeURIComponent(query) + '">Search the discovery map for “' + esc(query) + '”</a>';
}

function shoppingMapDirectory() {
  const types = [['Clothes shop','Clothes shops'],['Hair salon','Hair salons'],['Shoe shop','Shoe shops'],['Tattoo parlour','Tattoo parlours']];
  const rows = discoveryRecords().rows;
  return '<nav class="edition-panel shop-map-index" aria-label="Shop locations"><h2>Shop locations</h2><ul>' +
    types.map(([type,label]) => '<li><a href="#discover/search/' + encodeURIComponent(type) + '">' + label +
      ' <small>' + rows.filter(row => row.type === type).length + '</small></a></li>').join('') + '</ul></nav>';
}

function discoveryNotebook() {
  const notes = privateMapNotebook();
  const saved = [...discoveryFoundIds()];
  if (!saved?.length) return notes;
  const catalog = discoveryRecords();
  const groups = new Map();
  for (const id of saved) {
    const row = catalog.byId.get(id);
    if (!row || discoveryHeld(row)) continue; // as on the map; the tick itself is kept
    const name = discoveryLayer(row);
    groups.set(name,(groups.get(name)||0)+1);
  }
  if (!groups.size) return notes;
  return notes + '<details class="edition-panel found-notebook"><summary>My map discoveries · ' + [...groups.values()].reduce((sum,count)=>sum+count) + '</summary>' +
    [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([name,count])=>
      '<details data-found-layer="' + esc(name) + '"><summary>' + esc(name) + ' · ' + count + ' of ' +
      discoveryRows().filter(row=>discoveryLayer(row)===name).length + ' mapped</summary><ul></ul></details>').join('') + '</details>';
}

document.addEventListener('toggle', event => {
  const details = event.target;
  if (!details.matches?.('details[data-found-layer][open]')) return;
  const catalog = discoveryRecords();
  const visits = [...discoveryFoundIds()].map(id=>catalog.byId.get(id)).filter(row=>row && !discoveryHeld(row) && discoveryLayer(row)===details.dataset.foundLayer);
  details.querySelector('ul').innerHTML = visits.reverse().map(row=>'<li><a href="' + discoveryPinHref(row.id) + '">' +
    esc(discoveryName(row)) + '</a> <small>' + esc(discoveryArea(row)) + '</small></li>').join('');
}, true);

function menuLink(view, label) {
  return '<a href="#' + view + '" data-action="nav" data-id="' + view + '">' + (view==='radio'?'<img class="directory-station" src="Studio-Kit/assets/radio/flash-fm.webp" alt="">':'') + esc(label) + '</a>';
}
