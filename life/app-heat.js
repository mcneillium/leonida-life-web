// The Heat app (#app/heat) and "Nearest" on the map. Heat is a reference card built from heat-data.js: the player
// picks what the police know and gets how to clear it, with the closest place to do it. Nothing is read from the
// console; "nearest" is a straight line from where the player's map was last centred.

// Where "nearest" is measured from: the open map's centre, else the last remembered map view, else nothing.
function nearestOrigin() {
  if (typeof discoveryView !== 'undefined' && discoveryView && route?.view === 'discover') return {x:discoveryView.x, y:discoveryView.y, live:true};
  const memory = mapMemory()?.view;
  return memory && validDiscoveryPoint(memory.x, memory.y) ? {x:memory.x, y:memory.y, live:false} : null;
}
// The closest pins of one type to a point, nearest first. Straight-line distance in map units.
function nearestPins(type, from, count = 1) {
  return discoveryRows().filter(row => row.type === type && row.id !== from.id && !discoveryLater(row))
    .map(row => ({row, distance:Math.hypot(row.x - from.x, row.y - from.y)}))
    .sort((a, b) => a.distance - b.distance).slice(0, count);
}
const heatGlyphs = {
  face:'<circle cx="12" cy="9" r="4.500"/><path d="M4.500 21a7.500 7.500 0 0 1 15 0"/>',
  car:'<path d="m3 13 2-5.500A2 2 0 0 1 6.900 6h10.200A2 2 0 0 1 19 7.500L21 13v5h-3v-2H6v2H3zm0 0h18"/>',
  shirt:'<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  weapon:'<path d="M3 8h15l3 2v2h-9l-1.500 3H7l1-3H6l-1 6H3z"/>',
  pair:'<circle cx="8" cy="9" r="3.200"/><circle cx="16.500" cy="9" r="3.200"/><path d="M2 20a6 6 0 0 1 12 0m-1-3.500a6 6 0 0 1 9 3.500"/>',
  camera:'<path d="M3 7h12v7H3zm12 2 6-2.500v8L15 12M7 14v4h8"/>',
  cloud:'<path d="M7 18a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.600 1.200A3.500 3.500 0 0 1 17 18z"/><path d="M9.500 14.500h5"/>'
};
const heatGlyph = key => '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">'+(heatGlyphs[key] || '')+'</svg>';
const heatSourceNote = id => id === 'both' ? 'Guides agree' : 'From one guide only';
let heatPicked = new Set();

function heatNearMarkup(near, origin) {
  if (!near.length) return '';
  if (!origin) return '<p class="heat-near-note">Open the map once and this card can name the closest place.</p>';
  return '<ul class="heat-near">'+near.map(([type, label]) => {
    const hit = nearestPins(type, origin)[0];
    if (!hit) return '';
    return '<li><a class="heat-near-pin" href="'+discoveryPinHref(hit.row.id)+'">'+phoneGlyph('pin')+'<span><strong>Nearest '+esc(label)+'</strong>' +
      '<small>'+esc(discoveryName(hit.row))+(discoveryArea(hit.row) ? ' · '+esc(discoveryArea(hit.row)) : '')+'</small>' +
      '<em>'+esc(discoveryDirections(origin, hit.row))+'</em></span></a>' +
      '<a class="heat-near-all" href="'+esc(hubSetMapHash(['type', type]))+'" aria-label="Show every '+esc(label)+' on the map">All</a></li>';
  }).join('')+'</ul>';
}
function heatAnswerMarkup() {
  const origin = nearestOrigin(), picked = heatFacts.known.filter(item => heatPicked.has(item.id));
  if (!picked.length) return '<p class="heat-empty">Pick each mark you can see under your stars. The card shows how to clear it.</p>';
  return picked.map(item => '<section class="heat-card" aria-label="'+esc(item.name)+'"><h3>'+heatGlyph(item.glyph)+esc(item.name)+'</h3><p>'+esc(item.means)+'</p>' +
    '<ul class="heat-steps">'+item.clear.map(step => '<li>'+esc(step)+'</li>').join('')+'</ul>'+heatNearMarkup(item.near, origin) +
    '<p class="heat-src">'+heatSourceNote(item.source)+'</p></section>').join('') +
    (origin ? '<p class="hub-note">Nearest is a straight line from where your map was last centred, not a road distance. Positions are community-reported.</p>' : '');
}
// The kinds of place the cards above send a player to, as the map's "lose the heat" search shows them all at once.
function heatPlaces() {
  const labels = [...new Map(heatFacts.known.flatMap(item => item.near)).values()];
  return labels.length > 1 ? labels.slice(0, -1).join(', ')+' and '+labels.at(-1)+' pins, in one view' : labels.join('');
}
hubScreens.heat = app => {
  const date = new Date(heatFacts.checked+'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
  main.innerHTML = '<article class="hub heat" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(heatFacts.intro)+'</p></div></header>' +
    '<a class="heat-map" href="'+esc(discoveryPresetHash('lose the heat'))+'">'+phoneGlyph('map')+'<span><strong>Lose the heat: every place on the map</strong><small>'+esc(heatPlaces())+'</small></span></a>' +
    '<section class="heat-pick" aria-labelledby="heat-pick-title"><h2 id="heat-pick-title">What do the police know?</h2>' +
    '<div class="heat-chips" role="group" aria-label="Marks under your stars">'+heatFacts.known.map(item =>
      '<button type="button" class="heat-chip" data-heat="'+item.id+'" aria-pressed="'+heatPicked.has(item.id)+'">'+heatGlyph(item.glyph)+'<span>'+esc(item.name)+'</span></button>').join('')+'</div>' +
    '<div class="heat-answer" aria-live="polite">'+heatAnswerMarkup()+'</div></section>' +
    '<section class="heat-states" aria-labelledby="heat-states-title"><h2 id="heat-states-title">What the stars are telling you</h2>' +
    heatFacts.states.map(item => '<details class="heat-state"><summary>'+esc(item.name)+'</summary><p>'+esc(item.means)+(item.look ? ' '+esc(item.look) : '')+'</p><p><strong>What helps:</strong> '+esc(item.helps)+'</p></details>').join('')+'</section>' +
    '<section class="heat-tips" aria-labelledby="heat-tips-title"><h2 id="heat-tips-title">Worth knowing</h2><ul>'+heatFacts.tips.map(tip => '<li>'+esc(tip.text)+'</li>').join('')+'</ul></section>' +
    '<p class="hub-note">Written for Leonida Life from three published guides and the official patch notes, read on '+esc(date)+'. Not checked in the game, and not official.</p></article>';
  main.querySelector('.heat-chips').addEventListener('click', event => {
    const chip = event.target.closest('[data-heat]');
    if (!chip) return;
    const id = chip.dataset.heat;
    if (heatPicked.has(id)) heatPicked.delete(id); else heatPicked.add(id);
    chip.setAttribute('aria-pressed', String(heatPicked.has(id)));
    main.querySelector('.heat-answer').innerHTML = heatAnswerMarkup();
  });
};

// "Nearest" on the map: quick buttons in the Info tab when no pin is open. Each opens the closest pin of its type
// to the centre of the map view and says how far it is.
const mapNearestTypes = [["Pay 'n' Spray",'Pay ’n’ Spray'],['Ammu-Nation','Ammu-Nation'],['Safehouse','Safehouse'],['Gas station','Gas station'],['ATM','ATM'],['Clothes shop','Clothes shop'],['Hair salon','Hair salon'],['Mod shop','Mod shop']];
function mapNearbyServices() {
  return '<details class="map-nearby"><summary>Find nearby services</summary>' +
    '<label for="map-nearby-service">Service</label><select id="map-nearby-service"><option value="">Choose a service</option>' +
    mapNearestTypes.map(([type,label]) => '<option value="'+esc(type)+'">'+esc(label)+'</option>').join('')+
    '</select><p role="status"></p><ol></ol></details>';
}
function mapNearbyResults(select, origin) {
  const panel = select.closest('.map-nearby');
  const hits = select.value ? nearestPins(select.value, origin, 3) : [];
  const start = origin.id ? discoveryName(origin) : 'this map point';
  panel.querySelector('[role=status]').textContent = !select.value ? '' : hits.length
    ? 'Closest by straight-line distance from '+start
    : 'No other pins for this service at your story setting.';
  panel.querySelector('ol').innerHTML = hits.map(({row}) => {
    const name=discoveryName(row);
    const repeated=hits.some(hit => hit.row.id !== row.id && discoveryName(hit.row) === name);
    // For repeated labels such as "ATM", add a named landmark within about 300 metres.
    const landmark=repeated && discoveryNearestLandmark(row, 300/32);
    return '<li><a href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'"><strong>'+
      esc(landmark ? name+' near '+discoveryName(landmark) : name)+'</strong><small>'+
      esc([discoveryArea(row),discoveryDirections(origin,row)].filter(Boolean).join(' · '))+'</small></a></li>';
  }).join('');
}
function mapNearestMarkup() {
  return '<div class="map-nearest"><h3>Nearest to the centre of the map</h3><div class="map-nearest-row">'+mapNearestTypes.map(([type, label]) =>
    '<button type="button" data-discovery="nearest" data-type="'+esc(type)+'">'+esc(label)+'</button>').join('')+'</div>' +
    '<p>Centre the map on where you are, then pick one. Distances are straight lines.</p></div>';
}
function mapNearestGo(type) {
  const origin = nearestOrigin(), hit = origin && nearestPins(type, origin)[0];
  if (!hit) { notifyUser('No '+type+' is recorded on the map.'); return; }
  const label = mapNearestTypes.find(([key]) => key === type)?.[1] || type;
  navigate(discoveryPinHref(hit.row.id));
  notifyUser('Nearest '+label+': '+discoveryName(hit.row)+', '+discoveryDirections(origin, hit.row)+' from the centre of your view, in a straight line.');
}
