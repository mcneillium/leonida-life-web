// Full-screen map workspace. The discovery map keeps its renderer, data and deep links;
// this module rearranges its controls into a floating search bar, a control stack and one
// sheet (bottom sheet on phones, side panel on wide screens), and remembers the map between apps.
const MAP_MEMORY_KEY = 'leonida.map.v1';
const mapQuickLayers = ['Buildings and landmarks','Collectibles','Easter eggs','Hidden packages','Collectible cards','Standout vehicles','Weapon pickups','Races','Stunts and stunt jumps','Safehouses','Shops and services','Food, bars and clubs','Random events','Treasures'];
const mapStyles = [['field','Atlas'],['coastal','Coastal Atlas'],['neon','Neon Night'],['day','Daylight'],['night','After dark'],['street','Streets'],['gtadb-day','Road map']];
const MAP_ZERO_PAD = Object.freeze({top:0, right:0, bottom:0, left:0});
// A phone on its side: the panel stands at the left, under the search, and the map keeps the full height beside it.
const mapLowLandscape = matchMedia('(pointer:coarse) and (max-height:540px) and (max-width:1024px) and (orientation:landscape)');
let mapWorkspace = null;

function mapMemory() {
  try {
    const saved = JSON.parse(localStorage.getItem(MAP_MEMORY_KEY) || 'null');
    return saved && typeof saved === 'object' && saved.view && typeof saved.view === 'object' ? saved : null;
  } catch { return null; }
}
// For "Forget everything" in For you. The camera, the layers and a planned run stay.
function forgetMapSearch() {
  try {
    const saved = JSON.parse(localStorage.getItem(MAP_MEMORY_KEY) || 'null');
    if (!saved?.view) return;
    saved.view.query = '';
    if (/^#discover\/search\//.test(saved.hash)) saved.hash = '#discover';
    localStorage.setItem(MAP_MEMORY_KEY, JSON.stringify(saved));
  } catch { /* Nothing readable is stored. */ }
}
function rememberMapMemory() {
  const view = discoveryView;
  if (!view || !location.hash.startsWith('#discover')) return;
  const {theme, district, layer, picked, legend, shade, hide, photosOnly, limit, x, y, zoom} = view, off = youMemory().off, query = off ? '' : view.query;
  // A shared view link is a one-off; coming back should restore the camera, not replay the link.
  // With the memory off (For you) what was typed is not kept either.
  const hash = /^#discover\/(view|checklist)\//.test(location.hash) || off && /^#discover\/search\//.test(location.hash) ? '#discover' : location.hash;
  try { localStorage.setItem(MAP_MEMORY_KEY, JSON.stringify({hash, view:{theme, district, query, layer, picked, legend, shade, hide, photosOnly, limit, x, y, zoom, exploreFilters:view.exploreFilters}, three:map3dMemory(), run:mapRunMemory(view)})); }
  catch { /* The map still works without device storage. */ }
}

// The part of the canvas not covered by the sheet, the search bar or the phone.
function mapFocusPad() {
  const ws = mapWorkspace;
  if (!ws || discoveryView?.legendDialog?.open) return MAP_ZERO_PAD;
  // Measured on first use, after the results are written, so opening the map lays the page out once and not twice.
  return ws.pad ||= {...mapPadTarget()};
}
function mapPadTarget() {
  const ws = mapWorkspace, page = ws.page;
  if (document.body.dataset.mapChrome === 'hidden') return MAP_ZERO_PAD;
  if (phoneDesktop()) {
    const panel = page.dataset.sheet === 'closed' ? 0 : ws.sheet.offsetLeft + ws.sheet.offsetWidth + ws.toggle.offsetWidth;
    const top = ws.chips.offsetHeight ? Math.max(0, ws.chips.offsetTop + ws.chips.offsetHeight - ws.stage.offsetTop + 12) : 0;
    return {top, bottom:0, left:panel, right:phoneOpen() ? phoneShell.device.offsetWidth + 40 : 0};
  }
  if (mapLowLandscape.matches) return page.dataset.sheet === 'peek' ? {top:56, right:0, bottom:58, left:0} : {top:0, right:0, bottom:0, left:ws.sheet.offsetLeft + ws.sheet.offsetWidth};
  const stage = ws.stage.clientHeight, shown = page.dataset.sheet === 'peek' ? 96 : Math.min(stage * .5, 460), top = 64;
  // Keep a strip clear of the chips for the selected pin.
  return {top, right:0, left:0, bottom:Math.max(0, Math.min(shown, stage - top - 116))};
}
// Work something out for the room the map will have once the panel has finished moving.
function mapPadAhead(work) {
  const ws = mapWorkspace, now = ws?.pad;
  if (!now) return work();
  ws.pad = {...mapPadTarget()};
  try { return work(); } finally { ws.pad = now; }
}
// What the chips and the round buttons cover of the uncovered part of the map, in from its top, right and bottom. Pins
// may pass under them; the stops of a run are kept clear.
function mapControlRoom() {
  const ws = mapWorkspace, full = document.body.dataset.mapChrome === 'hidden';
  if (!ws || discoveryView.legendDialog?.open) return {top:0, right:0, bottom:0};
  if (phoneDesktop()) return {top:full ? 68 : 0, right:70, bottom:0};
  const chips = full || getComputedStyle(ws.chips).display === 'none' ? 0 : ws.chips.offsetTop + ws.chips.offsetHeight - 8;
  return {top:Math.max(0, chips - mapFocusPad().top), right:ws.stage.clientWidth - ws.stage.querySelector('.discovery-map-buttons').offsetLeft, bottom:full ? 66 : 0};
}
// The round buttons and the compass as [left, top, right, bottom], for the names in 3D. Read once for each layout.
function mapButtonBoxes() {
  const ws = mapWorkspace;
  if (!ws) return [];
  const key = [ws.stage.clientWidth, ws.stage.clientHeight, ws.page.dataset.sheet, document.body.dataset.mapChrome, map3d.want].join();
  if (ws.boxes?.key !== key) {
    const b = ws.stage.getBoundingClientRect(), list = [mapCompassBox()].filter(Boolean);
    for (const node of ws.page.querySelectorAll('.discovery-map-buttons,.mw-search,.mw-chips,.discovery-scale')) {
      if (!node.offsetWidth) continue;
      const a = node.getBoundingClientRect();
      const right = node.classList.contains('discovery-scale') ? Math.max(a.right,a.left+190) : a.right;
      list.push([a.left-b.left-3, a.top-b.top-3, right-b.left+3, a.bottom-b.top+3]);
    }
    ws.boxes = {key, list};
  }
  return ws.boxes.list;
}
// The compass on the map, as [left, top, right, bottom], while 3D shows it.
function mapCompassBox() {
  const button = mapWorkspace?.stage.querySelector('.map3d-compass');
  if (!button?.offsetWidth) return null;
  const a = button.getBoundingClientRect(), b = mapWorkspace.stage.getBoundingClientRect();
  return [a.left - b.left, a.top - b.top, a.right - b.left, a.bottom - b.top];
}
function mapPadSync(animate = true) {
  const ws = mapWorkspace;
  if (!ws) return;
  if (!ws.pad) { discoveryPaintSoon(); return; }
  const from = {...ws.pad}, to = mapPadTarget();
  cancelAnimationFrame(ws.padFrame);
  if (!animate || reduced.matches || ['top','right','bottom','left'].every(side => Math.abs(from[side] - to[side]) < 2)) {
    ws.pad = {...to}; discoveryPaintSoon(); return;
  }
  const start = performance.now();
  const step = now => {
    if (mapWorkspace !== ws) return;
    const t = Math.min(1, (now - start) / 260), e = 1 - (1 - t) ** 3;
    for (const side of ['top','right','bottom','left']) ws.pad[side] = from[side] + (to[side] - from[side]) * e;
    discoveryPaintSoon();
    if (t < 1) ws.padFrame = requestAnimationFrame(step);
  };
  ws.padFrame = requestAnimationFrame(step);
}

function mapSheet(state, tab) {
  const ws = mapWorkspace;
  if (!ws) return;
  const page = ws.page;
  if (tab) {
    if (page.dataset.tab !== tab) ws.sheet.querySelector('.mw-body').scrollTop = 0;
    page.dataset.tab = tab;
    for (const button of ws.sheet.querySelectorAll('[role=tab]')) {
      const on = button.dataset.mwTab === tab;
      button.setAttribute('aria-selected', String(on)); button.tabIndex = on ? 0 : -1;
    }
    for (const panel of ws.sheet.querySelectorAll('[role=tabpanel]')) panel.hidden = panel.dataset.mwPanel !== tab;
  }
  if (state) {
    if (phoneDesktop() && state !== 'closed') state = 'half';
    if (!phoneDesktop() && state === 'closed') state = 'peek';
    if (mapLowLandscape.matches && state === 'full') state = 'half';
    page.dataset.sheet = state;
    ws.sheet.style.height = '';
    for (const handle of ws.sheet.querySelectorAll('[data-mw=peek]')) handle.setAttribute('aria-expanded', String(state !== 'peek' && state !== 'closed'));
    ws.page.querySelector('[data-mw=panel]')?.setAttribute('aria-pressed', String(state !== 'closed'));
  }
  ws.sheet.querySelector('.mw-grip').setAttribute('aria-label', discoveryView?.active && page.dataset.sheet === 'peek' ? 'Place details' : 'Resize the map panel');
  mapPadSync();
}
// Called by the map whenever its selection, results or pane change.
function mapWorkspaceSync(pane) {
  const ws = mapWorkspace, view = discoveryView;
  if (!ws || !view || view.page !== ws.page) return;
  const row = view.active, count = (view.stack || view.matches).length;
  ws.sheet.toggleAttribute('data-has-place', !!row);
  const peek = ws.sheet.querySelector('.mw-peek-text');
  const inLayer = view.widened ? '' : view.layer, asked = view.query ? '“'+view.query+'”' : '';
  const run = view.run && !view.stack && mapRunCurrent(view) ? mapRunRows(view) : [];
  const layerName = view.legend ? legendRows.get(view.legend)?.[0] : asked ? asked+(inLayer ? ' in '+inLayer : '') : inLayer || 'All locations';
  // A place's set count stays in sight under its name ("1 of 547 found"), not only in the notice after a tap.
  const setRows = row && view.found && !discoveryHeld(row) ? discoveryRows().filter(other => discoveryLayer(other) === discoveryLayer(row)) : [];
  const setCount = setRows.length ? setRows.filter(other => view.found.has(other.id)).length.toLocaleString('en-GB')+' of '+setRows.length.toLocaleString('en-GB')+' found' : '';
  const reported=view.point && !window.leonidaLoadScreens && surveyPointReport(view.point);
  peek.innerHTML = row ? '<strong>'+esc(discoveryName(row))+'</strong><small>'+esc([setCount, discoveryType(row), discoveryArea(row)].filter(Boolean).join(' · '))+'</small><span class="mw-landscape-details">Place details</span>' :
    view.previewTrail ? '<strong>'+esc(view.previewTrail.name)+'</strong><small>'+(discoveryOwnJourney(view.previewTrail) ? count+(count===1?' stop':' stops') : 'Shared itinerary')+'</small>' :
    reported ? '<strong>'+esc(reported.name)+'</strong><small>Community report · '+esc(reported.category)+'</small>' :
    view.point ? '<strong>Map point</strong><small>'+esc(view.point.x)+' / '+esc(view.point.y)+'</small>' :
    run.length ? '<strong>Your run: '+run.length+' '+(run.length === 1 ? 'stop' : 'stops')+'</strong><small>About '+discoveryLength(mapRunLength(view.run.from, run))+' in straight lines</small>' :
    '<strong>'+count.toLocaleString('en-GB')+' '+(count === 1 ? 'location' : 'locations')+'</strong><small>'+esc(layerName || 'All locations')+(view.district ? ' · '+esc(view.district) : '')+'</small>';
  for (const command of ['explore','complete']) {
    ws.sheet.querySelector('[data-mw='+command+']').setAttribute('aria-pressed', String((command === 'complete') === !!view.exploreFilters));
  }
  ws.sheet.querySelector('.mw-clear').hidden = !(row || view.point);
  ws.sheet.querySelector('.mw-near').hidden = !!(row || view.point || view.previewTrail || view.stack || run.length || !count);
  ws.sheet.querySelector('.mw-filter-head .mw-reset').hidden = !(view.district || view.hide || view.photosOnly || view.query || view.layer || view.legend);
  // Marking a place found is the main thing to do with it, so the folded panel offers it too, next to its name: folded,
  // the panel is too short to show the record's own button. It ticks that button, so the count and Undo are the same.
  const foundButton = ws.sheet.querySelector('.mw-found'), foundNow = Boolean(row && view.found?.has(row.id));
  foundButton.hidden = !row || discoveryHeld(row);
  foundButton.setAttribute('aria-pressed', String(foundNow));
  foundButton.innerHTML = foundNow ? phoneGlyph('check')+'<span>Found</span>' : '<span>Mark found</span>';
  // A newly selected place opens at the top of its record, not wherever the last one was scrolled to.
  const fresh = row !== ws.row;
  if (fresh) { ws.row = row; if (row) ws.sheet.querySelector('.mw-body').scrollTop = 0; }
  // One count on screen. The heading gives it when no place, point, itinerary or run has the heading; then the tab does.
  const tally = ws.sheet.querySelector('[data-mw-tab=results] b');
  tally.textContent = count > 999 ? '999+' : String(count);
  tally.hidden = !(row || view.previewTrail || view.point || run.length);
  const active = [view.district, view.hide, view.photosOnly, view.legend].filter(Boolean).length;
  const badge = ws.page.querySelector('.mw-filter-count');
  badge.textContent = active || ''; badge.hidden = !active;
  for (const chip of ws.chips.querySelectorAll('[data-mw-layer]'))
    chip.setAttribute('aria-pressed', String(chip.dataset.mwLayer === inLayer && !view.legend && (inLayer !== '' || !view.query)));
  const district = ws.chips.querySelector('.mw-district');
  district.querySelector('select').value = view.district;
  district.querySelector('span').textContent = view.district || 'District';
  district.classList.toggle('is-set', !!view.district);
  for (const button of ws.sheet.querySelectorAll('[data-mw-style]'))
    button.setAttribute('aria-checked', String(button.dataset.mwStyle === view.theme));
  if (pane === 'list') mapSheet(ws.page.dataset.sheet === 'full' ? 'full' : 'half', 'results');
  else if (pane === 'map') {
    // On a phone a place that has just been chosen leaves the panel resting low, so the map around it is in view. Its name
    // is there; a tap or a swipe up opens the rest. On a wide screen the panel is beside the map and opens.
    if (row && !phoneDesktop()) mapSheet(fresh ? 'peek' : null, 'info');
    else if (row || view.point) mapSheet(ws.page.dataset.sheet === 'peek' || ws.page.dataset.sheet === 'closed' ? 'half' : ws.page.dataset.sheet, 'info');
    else if (!phoneDesktop() && ws.page.dataset.tab === 'info') mapSheet('peek');
  }
  // A shared itinerary or checklist, or the message for a link that could not be read, is written into
  // the More tab: bring that tab forward once for each, instead of leaving it behind Results.
  const notice = view.previewTrail || (view.invalidTrail ? 'invalid itinerary' : view.sharedChecklist === null ? 'invalid checklist' : view.sharedChecklist) || null;
  if (notice !== ws.notice) {
    ws.notice = notice;
    if (notice) mapWorkspaceReveal('more');
  }
}
// Show one tab of the map panel, raising the sheet on a phone if it is collapsed.
function mapWorkspaceReveal(tab) {
  if (mapWorkspace) mapSheet(mapWorkspace.page.dataset.sheet === 'full' ? 'full' : 'half', tab);
}

function mountMapWorkspace(view) {
  const page = view.page, q = selector => page.querySelector(selector);
  const stage = q('.discovery-stage'), search = q('#discovery-search');
  page.classList.add('map-immersive');
  q('#discovery-heading').classList.add('sr-only');

  const bar = document.createElement('div');
  bar.className = 'mw-search';
  bar.innerHTML = '<button type="button" class="mw-icon mw-back" data-action="phone-back" aria-label="Back">'+phoneGlyph('back')+'</button><span class="mw-search-glyph" aria-hidden="true">'+phoneGlyph('search')+'</span>' +
    '<button type="button" class="mw-icon" data-mw="filters" aria-label="Filters and map style">'+phoneGlyph('filter')+'<b class="mw-filter-count" hidden></b></button>';
  search.placeholder = 'Search the map';
  search.setAttribute('aria-label', 'Search the map');
  search.setAttribute('enterkeyhint', 'search');
  bar.querySelector('.mw-search-glyph').after(search);

  const chips = document.createElement('div');
  chips.className = 'mw-chips';
  chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Quick layers');
  chips.innerHTML = '<label class="mw-district"><span aria-hidden="true">District</span>'+phoneGlyph('chevron')+'<select aria-label="District"><option value="">All districts</option>' +
    [...q('#discovery-district').options].slice(1).map(option => '<option>'+esc(option.value)+'</option>').join('')+'</select></label>' +
    '<button type="button" data-mw-layer="" aria-pressed="false">All</button>' +
    mapQuickLayers.filter(layer => view.layers.includes(layer)).map(layer => '<button type="button" data-mw-layer="'+esc(layer)+'" aria-pressed="false">'+esc(layer === 'Buildings and landmarks' ? 'Landmarks' : layer)+'</button>').join('');

  const controls = q('.discovery-map-buttons');
  controls.innerHTML = map3dCompassButton() +
    '<button type="button" class="map3d-toggle" data-mw="3d" data-needs3d="yes" aria-label="3D view" aria-keyshortcuts="3" hidden><span aria-hidden="true">3D</span></button>' +
    '<button type="button" data-discovery="in" aria-label="Zoom in">'+phoneGlyph('plus')+'</button>' +
    '<button type="button" data-discovery="out" aria-label="Zoom out">'+phoneGlyph('minus')+'</button>' +
    '<button type="button" data-discovery="fit" aria-label="Fit all matching locations">'+phoneGlyph('fit')+'</button>' +
    '<button type="button" data-mw="legend" aria-label="Map legend">'+phoneGlyph('layers')+'</button>' +
    '<button type="button" data-mw="immersive" aria-label="Full-screen map" aria-pressed="false">'+phoneGlyph('expand')+'</button>';

  const sheet = document.createElement('section');
  sheet.className = 'mw-sheet';
  sheet.setAttribute('aria-label', 'Map panel');
  const tabs = [['info','Info','info'],['results','Results','list'],['filters','Filters','filter'],['more','More','more']];
  sheet.innerHTML = '<div class="mw-head"><button type="button" class="mw-grip" data-mw="peek" aria-label="Resize the map panel" aria-expanded="false"><i aria-hidden="true"></i><span>Place details</span></button>' +
    '<div class="mw-peek"><button type="button" class="mw-peek-text" data-mw="peek"></button>' +
    '<button type="button" class="mw-near" data-mw="nearby" aria-label="Nearest to map centre" hidden>'+phoneGlyph('fit')+'Nearest</button>' +
    '<button type="button" class="mw-found" data-mw="found" aria-label="Found" aria-pressed="false" hidden></button><button type="button" class="mw-icon mw-clear" data-mw="clear" aria-label="Clear selection" hidden>'+phoneGlyph('close')+'</button></div>' +
    '<div class="mw-tabs" role="tablist" aria-label="Map panel sections">'+tabs.map(([id, label, glyph]) =>
      '<button type="button" role="tab" id="mw-tab-'+id+'" data-mw-tab="'+id+'" aria-controls="mw-panel-'+id+'" aria-selected="false" tabindex="-1">'+phoneGlyph(glyph)+'<span>'+label+'</span>'+(id === 'results' ? '<b></b>' : '')+'</button>').join('')+'</div></div>' +
    '<div class="mw-body">'+tabs.map(([id]) => '<div role="tabpanel" id="mw-panel-'+id+'" data-mw-panel="'+id+'" aria-labelledby="mw-tab-'+id+'" tabindex="-1" hidden></div>').join('')+'</div>';
  const panel = id => sheet.querySelector('[data-mw-panel='+id+']');
  panel('info').append(q('#shop-map-context'), q('#discovery-detail'));
  panel('results').append(q('.legend-clear'), q('#discovery-results'), q('.map-in-view'));
  const styleGroup = document.createElement('div');
  styleGroup.className = 'mw-styles';
  styleGroup.setAttribute('role', 'radiogroup'); styleGroup.setAttribute('aria-label', 'Map style');
  styleGroup.innerHTML = '<h3>Map style</h3><div>'+mapStyles.map(([id, label]) => '<button type="button" role="radio" aria-checked="false" data-mw-style="'+id+'"><i data-style="'+id+'" aria-hidden="true"></i><span>'+label+'</span></button>').join('')+'</div>';
  const extra = q('.discovery-extra');
  extra.open = true;
  panel('filters').innerHTML = '<div class="mw-filter-head"><h3>Show on map</h3><button class="mw-reset" type="button" data-mw="reset">Clear filters</button></div>';
  panel('filters').insertAdjacentHTML('afterbegin', '<section class="mw-modes" aria-label="Map shortcuts"><h3>Map shortcuts</h3><div>'+
    '<button type="button" data-mw="explore">Explore</button><button type="button" data-mw="complete">Completionist</button>'+
    '<a href="#app/second">Playing now</a></div><small>Completionist hides found pins and shades districts. Explore restores your filters. Playing now opens Second Screen.</small></section>');
  panel('filters').append(extra, styleGroup);
  panel('filters').insertAdjacentHTML('beforeend', map3dPanel());
  // More: what the 1.x page had as small links under the map, as rows. One link to the map editions, not two.
  const credit = q('.discovery-credit');
  for (const old of credit.querySelectorAll('.discovery-link')) old.remove();
  const links = document.createElement('nav');
  links.className = 'mw-rows';
  links.setAttribute('aria-label', 'More about the map');
  const more = (glyph, title, note) => phoneGlyph(glyph)+'<span><strong>'+title+'</strong><small>'+note+'</small></span>'+phoneGlyph('chevron');
  links.innerHTML = '<button type="button" data-discovery="copy-view">'+more('share', 'Copy this map view', 'A link to this place, zoom, style and filters')+'</button>' +
    '<a href="#hd/maps">'+more('layers', 'Full-resolution map editions', 'The printed map and community editions, whole')+'</a>' +
    '<a href="#atlas" data-action="nav" data-id="atlas">'+more('map', 'Regional atlas', 'The older atlas, region by region')+'</a>' +
    '<a href="#credits">'+more('info', 'Map data and credits', 'Where the pins and pictures come from')+'</a>';
  panel('more').append(q('#discovery-trails'), q('.map-checklist'), q('#street-legend'), links, credit);
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'mw-panel-toggle'; toggle.dataset.mw = 'panel';
  toggle.setAttribute('aria-label', 'Show or hide the map panel'); toggle.setAttribute('aria-pressed', 'true');
  toggle.innerHTML = phoneGlyph('back');
  const exit = document.createElement('button');
  exit.type = 'button'; exit.className = 'mw-exit'; exit.dataset.mw = 'immersive';
  exit.innerHTML = phoneGlyph('contract')+'<span>Exit full screen</span>';
  page.append(bar, chips, sheet, toggle, exit);

  const ws = mapWorkspace = {page, stage, sheet, chips, toggle, pad:null, padFrame:0};
  page.dataset.sheet = phoneDesktop() ? 'half' : 'peek';
  mapSheet(null, 'results');
  const on = (node, type, fn, options = {}) => node.addEventListener(type, fn, {signal:view.abort.signal, ...options});
  const setLayer = value => { const select = q('#discovery-layer'); select.value = value; select.dispatchEvent(new Event('change', {bubbles:true})); };
  // A distance sort is a snapshot. Dragging under an open list must never move a result out from under a tap.
  function sortNearby(enabled) {
    view.nearFrom = enabled ? {x:view.x, y:view.y} : null;
    view.limit = 28;
    // On a short phone the half sheet fits the sort controls but no actual result.
    if (enabled && innerHeight < 760) mapSheet('full', 'results');
    else mapWorkspaceReveal('results');
    const stripped = !enabled && mapDistanceQuery(view.query);
    if (stripped) {
      view.query = stripped;
      discoveryFilterChanged();
    } else {
      discoveryResults();
      rememberDiscovery();
    }
    sheet.querySelector('.mw-body').scrollTop = 0;
    q('[data-mw="distance"]')?.focus({preventScroll:true});
  }
  const setImmersive = hidden => {
    // If all the results were in view, they are again once the map has its new size.
    const run = mapRunShown(view), rows = mapWhole(view, true);
    if (hidden) document.body.dataset.mapChrome = 'hidden'; else delete document.body.dataset.mapChrome;
    for (const button of page.querySelectorAll('[data-mw=immersive]')) button.setAttribute('aria-pressed', String(hidden));
    if (hidden) document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    mapPadSync();
    clearTimeout(ws.refit);
    const at = [view.x, view.y, view.zoom].join();
    if (rows) ws.refit = setTimeout(() => { if (discoveryView === view && at === [view.x, view.y, view.zoom].join()) { if (map3dLive()) map3dFit(rows, map3d.bearing, rows !== view.matches || undefined); else discoveryFit(rows, rows !== view.matches); if (run) mapRunShow(view, true); } }, 420);
  };
  on(page, 'click', event => {
    const layer = event.target.closest('[data-mw-layer]');
    if (layer) {
      phoneTap();
      // A layer narrows the search that is typed. "All" lifts the layer first, then clears the search.
      if (!layer.dataset.mwLayer && (!view.layer || view.widened)) { view.query = ''; search.value = ''; }
      setLayer(layer.dataset.mwLayer);
      if (view.matches.length && layer.dataset.mwLayer) discoveryFit(view.matches);
      return;
    }
    const style = event.target.closest('[data-mw-style]');
    if (style) { const select = q('#discovery-theme'); select.value = style.dataset.mwStyle; select.dispatchEvent(new Event('change', {bubbles:true})); mapWorkspaceSync(); return; }
    const tab = event.target.closest('[data-mw-tab]');
    if (tab) { mapSheet(page.dataset.sheet === 'peek' || page.dataset.sheet === 'closed' ? 'half' : null, tab.dataset.mwTab); return; }
    const explore = event.target.closest('[data-mw-explore]');
    if (explore) { phoneTap(); mapExploreGo(view, explore.dataset.mwExplore); return; }
    const run = event.target.closest('[data-mw-run]');
    if (run) { mapRunAction(view, run.dataset.mwRun, run); return; }
    const command = event.target.closest('[data-mw]')?.dataset.mw;
    if (command === 'nearby' || command === 'distance') sortNearby(command === 'nearby' || !view.nearFrom);
    else if (command === 'unfound' || command === 'photos') {
      q(command === 'photos' ? '#discovery-photos' : '#discovery-hide').click();
      if (command === 'photos' && view.photosOnly && !phoneDesktop()) mapSheet('full','results');
      q('[data-mw="'+command+'"]')?.focus({preventScroll:true});
    }
    else if (command === 'complete' || command === 'explore') {
      if (command === 'complete') {
        view.exploreFilters ||= {hide:view.hide, shade:view.shade};
        view.hide = true;
        view.shade = true;
      } else if (view.exploreFilters) {
        Object.assign(view, view.exploreFilters);
        view.exploreFilters = null;
      }
      rememberDiscovery();
      discoveryRefresh();
      mapSheet(command === 'complete' ? 'half' : phoneDesktop() ? 'closed' : 'peek', 'results');
      view.canvas.focus({preventScroll:true});
    }
    else if (command === 'reset') {
      view.exploreFilters = null;
      Object.assign(view, {query:'', layer:'', picked:false, district:'', legend:'', hide:false, photosOnly:false, nearFrom:null});
      discoveryFilterChanged();
      mapWorkspaceReveal('results');
      q('[data-mw-tab=results]').focus({preventScroll:true});
    }
    else if (command === '3d') { phoneTap(); map3dToggle(); }
    else if (command === 'filters') mapSheet(page.dataset.sheet === 'full' ? 'full' : 'half', 'filters');
    else if (command === 'legend') q('.legend-launch')?.click();
    else if (command === 'immersive') setImmersive(document.body.dataset.mapChrome !== 'hidden');
    else if (command === 'panel') mapSheet(page.dataset.sheet === 'closed' ? 'half' : 'closed');
    else if (command === 'peek' && page.dataset.sheet === 'peek' && view.active) {
      mapSheet('half', 'info');
      q('#discovery-record-heading')?.focus({preventScroll:true});
    }
    else if (command === 'peek') mapSheet(page.dataset.sheet === 'peek' ? 'half' : page.dataset.sheet === 'half' && !phoneDesktop() && !mapLowLandscape.matches ? 'full' : 'peek');
    else if (command === 'clear') { discoveryFilterChanged(); if (!phoneDesktop()) mapSheet('peek', 'results'); }
    else if (command === 'found') {
      // A quick second tap is taken as a double tap, not as "undo what I just did".
      if (performance.now() - (ws.foundTapped || 0) < 600) return;
      ws.foundTapped = performance.now();
      q('[data-discovery=found]')?.click(); sheet.querySelector('.mw-found')?.focus({preventScroll:true});
    }
  });
  on(chips.querySelector('select'), 'change', event => { const select = q('#discovery-district'); select.value = event.target.value; select.dispatchEvent(new Event('change', {bubbles:true})); });
  // A mouse wheel can reach the same off-screen layers as a horizontal swipe.
  on(chips, 'wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    chips.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 32 : 1);
    event.preventDefault();
  }, {passive:false});
  on(page, 'change', event => {
    if (event.target.matches('[data-mw-shade]')) { view.shade = event.target.checked; rememberDiscovery(); discoveryPaintSoon(); }
    else if (event.target.closest('.map-run-form')) mapRunForm(view, event.target);
  });
  // A kept run can be folded by its own line as well as by the button.
  on(page, 'toggle', event => {
    if (!view.plan || !event.target.matches('.map-run-kept')) return;
    view.plan.open = event.target.open; q('[data-mw-run=open]')?.setAttribute('aria-expanded', String(view.plan.open));
  }, {capture:true});
  on(page, 'submit', event => { if (event.target.matches('.map-run-save')) { event.preventDefault(); mapRunSave(view, event.target); } });
  on(sheet.querySelector('.mw-tabs'), 'keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    const all = [...sheet.querySelectorAll('[role=tab]')], index = all.indexOf(document.activeElement);
    const next = all[(index + (event.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
    next.focus(); next.click(); event.preventDefault();
  });
  on(search, 'focus', () => { if (!phoneDesktop() && search.value) mapSheet('full', 'results'); });
  on(search, 'input', () => { if (!phoneDesktop() && search.value) mapSheet('full', 'results'); });
  on(document, 'fullscreenchange', () => { if (!document.fullscreenElement && document.body.dataset.mapChrome === 'hidden') setImmersive(false); });
  on(document, 'keydown', event => {
    if (event.key === 'Escape' && document.body.dataset.mapChrome === 'hidden' && !document.querySelector('dialog[open]')) { setImmersive(false); event.preventDefault(); }
  });
  on(window, 'leonida:shell', () => mapPadSync());
  on(window, 'resize', () => { if (phoneDesktop() && page.dataset.sheet !== 'closed') page.dataset.sheet = 'half'; else if (!phoneDesktop() && page.dataset.sheet === 'closed') page.dataset.sheet = 'peek'; else if (mapLowLandscape.matches && page.dataset.sheet === 'full') page.dataset.sheet = 'half'; mapPadSync(false);
    // A run that was being shown whole is shown whole again in the new shape.
    const run = view.run, at = [view.x, view.y, view.zoom].join();
    if (!mapRunShown(view)) return;
    clearTimeout(ws.refit); ws.refit = setTimeout(() => { if (discoveryView === view && view.run === run && at === [view.x, view.y, view.zoom].join()) mapRunShow(view); }, 250);
  });

  // Drag the sheet between its three heights. A flick picks the next height in that direction.
  const head = sheet.querySelector('.mw-head');
  let drag = null;
  const heights = () => mapLowLandscape.matches ? {peek:58, half:stage.clientHeight - 66, full:stage.clientHeight - 66} : ({peek:96, half:Math.min(stage.clientHeight * .5, 460), full:stage.clientHeight - 72});
  on(head, 'pointerdown', event => {
    if (phoneDesktop() || event.button !== 0 || event.target.closest('.mw-tabs,.mw-clear')) return;
    drag = {id:event.pointerId, y:event.clientY, start:sheet.getBoundingClientRect().height, moved:false, last:event.clientY, speed:0, time:event.timeStamp};
  });
  on(head, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; head.setPointerCapture(event.pointerId); sheet.classList.add('is-dragging'); }
    const elapsed = Math.max(1, event.timeStamp - drag.time);
    drag.speed = (event.clientY - drag.last) / elapsed; drag.last = event.clientY; drag.time = event.timeStamp;
    const h = heights();
    sheet.style.height = Math.max(h.peek - 20, Math.min(h.full, drag.start - dy))+'px';
  });
  const release = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const moved = drag.moved, speed = drag.speed;
    drag = null;
    if (!moved) return;
    sheet.classList.remove('is-dragging');
    const h = heights(), now = sheet.getBoundingClientRect().height, order = ['peek','half','full'];
    let state = order.reduce((best, name) => Math.abs(h[name] - now) < Math.abs(h[best] - now) ? name : best, 'peek');
    if (Math.abs(speed) > .45) state = order[Math.max(0, Math.min(2, order.indexOf(page.dataset.sheet) + (speed < 0 ? 1 : -1)))];
    mapSheet(state);
    // The click that follows a drag must not toggle the sheet again.
    const swallow = click => click.stopPropagation();
    head.addEventListener('click', swallow, {capture:true, once:true});
    setTimeout(() => head.removeEventListener('click', swallow, true), 80);
  };
  on(head, 'pointerup', release); on(head, 'pointercancel', release);
  for (const handle of sheet.querySelectorAll('[data-mw=peek]')) on(handle, 'keydown', event => {
    const order = ['peek','half','full'], index = order.indexOf(page.dataset.sheet);
    if (event.key === 'ArrowUp') { mapSheet(order[Math.min(2, index + 1)]); event.preventDefault(); }
    else if (event.key === 'ArrowDown') { mapSheet(order[Math.max(0, index - 1)]); event.preventDefault(); }
  });
  mapRunRestore(view);
  view.abort.signal.addEventListener('abort', () => {
    cancelAnimationFrame(ws.padFrame); clearTimeout(ws.refit);
    if (document.body.dataset.mapChrome) { delete document.body.dataset.mapChrome; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }
    if (mapWorkspace === ws) mapWorkspace = null;
  });
}

// Whether every row is in the uncovered part of the map (with `edges`, anywhere on it), from here or from `at`.
function mapShowsAll(view, rows, at, edges) {
  const cam = map3dCamera(at || {x:view.x, y:view.y, zoom:view.zoom, bearing:map3d.on ? map3d.bearing : 0, pitch:map3d.on ? map3d.pitch : 0});
  return !!cam && rows.every(row => {
    const [x, y, depth] = map3dProject(cam, row.x, row.y);
    return depth > 0 && (edges ? x >= 0 && x <= cam.w && y >= 0 && y <= cam.h : Math.abs(x - cam.cx) <= cam.fw / 2 && Math.abs(y - cam.cy) <= cam.fh / 2);
  });
}
// What the player is looking at as a whole, or null: the run if it was just shown, else all the results, else the run. (A
// run that is only kept must not pull the map away from the results.) Going in or out of 3D also stays with a chosen pin;
// full screen (`edges`) does not mind one.
function mapWhole(view, edges) {
  if (!edges && (view.active || view.point)) return null;
  const run = view.run && !view.previewTrail ? [view.run.from, ...mapRunRows(view)] : [];
  return (mapRunShown(view) ? [run, view.matches] : [view.matches, run]).find(rows => rows.length > 1 && mapShowsAll(view, rows, null, edges)) || null;
}
// Whether the map is still where "Show it all" put it.
function mapRunShown(view) {
  const ws = mapWorkspace, at = ws?.shownAt;
  return !!view.run && ws?.shown === view.run && Math.hypot(at.x - view.x, at.y - view.y) < 1e-6 && Math.abs(at.zoom / view.zoom - 1) < 1e-6;
}

/* ---------- Above the results: what is being searched, plan a run ---------- */

const mapFlyGlyph = '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 3 10.500l7 3.500 3.500 7zM10 14l5-5"/></svg>';
const mapCanFly = () => (map3d.supported ?? map3dLikely()) && !reduced.matches;
function mapResultsTools(view) {
  const scope = view.widened ? '<p class="map-scope">Nothing in '+esc(view.layer)+' for this search, so every layer is shown.</p>'
    : view.query && view.layer ? '<p class="map-scope">Searching '+esc(view.layer)+' only. <button type="button" class="discovery-link" data-mw-layer="">Search every layer</button></p>' : '';
  if (view.previewTrail) return scope;
  const plan = view.matches.length || view.plan ? '<button type="button" data-mw-run="open" aria-expanded="'+!!(view.plan && (view.plan.open || mapRunCurrent(view)))+'">'+phoneGlyph('routes')+'Plan a run</button>' : '';
  return scope+'<div class="map-tools">' +
    '<button type="button" data-mw="distance" aria-pressed="'+!!view.nearFrom+'" aria-label="Nearest to map centre">'+phoneGlyph('fit')+'Nearest</button>' +
    '<button type="button" data-mw="photos" aria-pressed="'+view.photosOnly+'">'+phoneGlyph('photos')+'With photos</button>' +
    '<button type="button" data-mw="unfound" aria-pressed="'+view.hide+'">'+phoneGlyph('check')+'Hide found</button>'+plan+'</div>' +
    (view.photosOnly ? '<a class="survey-map-link" href="#hd/field">Browse community photo reports '+phoneGlyph('photos')+'</a>' : '')+
    (view.nearFrom ? '<div class="mw-origin">From the last map centre<button type="button" data-mw="nearby">Update here</button></div>' : '') +
    (view.plan ? mapRunMarkup(view) : '');
}

// Plan a run: pick the closest of the current results and put them in a short order. There is no road network with
// turn-by-turn data for Leonida, so this is the order of straight lines, and the panel says so.
const mapRunMost = 25, mapRunSizes = [5,10,15,20,25];
const mapRunReach = [[0,'Any distance'],[500,'Within 500 m'],[1000,'Within 1 km'],[2000,'Within 2 km'],[5000,'Within 5 km']];
function mapRunLength(from, rows) {
  let sum = 0, last = from;
  for (const row of rows) { sum += Math.hypot(row.x - last.x, row.y - last.y); last = row; }
  return sum;
}
// Undo crossings: while turning a stretch round makes the path shorter, do it. The start is fixed, the end is free.
function mapRunUncross(from, rows) {
  rows = [...rows];
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let again = true, turns = 0; again && turns < 200; turns++) {
    again = false;
    for (let i = 0; i < rows.length - 1; i++) for (let j = i + 1; j < rows.length; j++) {
      const before = i ? rows[i - 1] : from, after = rows[j + 1];
      const saved = gap(before, rows[i]) + (after ? gap(rows[j], after) : 0) - gap(before, rows[j]) - (after ? gap(rows[i], after) : 0);
      if (saved > 1e-9) { rows.splice(i, j - i + 1, ...rows.slice(i, j + 1).reverse()); again = true; }
    }
  }
  return rows;
}
// Nearest neighbour, then uncrossed; the list as it came, uncrossed, is kept instead if that is shorter. So the answer
// is never longer than the list it was given.
function mapRunOrder(from, rows) {
  const left = [...rows], near = [];
  for (let at = from; left.length;) {
    const next = left.reduce((best, row) => Math.hypot(row.x - at.x, row.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? row : best);
    left.splice(left.indexOf(next), 1); near.push(next); at = next;
  }
  const a = mapRunUncross(from, near), b = mapRunUncross(from, rows);
  return mapRunLength(from, a) <= mapRunLength(from, b) ? a : b;
}
function mapRunBuild(view) {
  const plan = view.plan, from = plan.start === 'pin' && plan.pin ? plan.pin : plan.centre;
  const reach = plan.reach / 32, away = row => Math.hypot(row.x - from.x, row.y - from.y);
  // A pin whose name is kept for later in the story would be a stop nobody can look for. The pin it starts from is a stop too.
  const rows = view.matches.filter(row => discoveryPlaceKey(row.id) !== discoveryPlaceKey(from.id) && !discoveryLater(row) && (!plan.unfound || !view.found.has(row.id)) && (!reach || away(row) <= reach)), first = from === plan.pin ? 1 : 0;
  plan.candidates = rows.length + first; plan.of = mapRunFilters(view);
  const chosen = new Set([...rows].sort((a, b) => away(a) - away(b)).slice(0, plan.stops - first)), listed = rows.filter(row => chosen.has(row));
  if (first) listed.unshift(plan.pin);
  plan.listed = mapRunLength(from, listed);
  const ordered = mapRunOrder(from, listed);
  view.run = ordered.length ? {from:{x:from.x, y:from.y}, stops:ordered.map(row => row.id), best:true} : null;
}
const mapRunRows = view => (view.run?.stops || []).map(id => view.source.byId.get(id));
// The filters a run was picked with. While they are the same the form can change it; after that the run is left alone.
const mapRunFilters = view => ({legend:view.legend, layer:view.widened ? '' : view.layer, district:view.district, query:view.query.trim(), hide:view.hide, photosOnly:view.photosOnly});
const mapRunCurrent = view => JSON.stringify(view.plan.of) === JSON.stringify(mapRunFilters(view));
function mapRunFrom({legend, layer, district, query}, none) {
  const named = legend && legendRows.get(legend);
  return (named && legendOpen(named) ? named[0] : layer || query || none)+(district ? ' in '+district : '');
}
// Kept on this device with the map's other memory, so another app, a reload or a new filter does not lose it.
function mapRunMemory(view) {
  const {run, plan} = view;
  if (!run || !plan) return undefined;
  return {from:[run.from.x, run.from.y], stops:run.stops, best:run.best, plan:{stops:plan.stops, reach:plan.reach, unfound:plan.unfound, start:plan.start, pin:plan.pin?.id, centre:[plan.centre.x, plan.centre.y], listed:plan.listed, candidates:plan.candidates, name:plan.name, of:plan.of}};
}
// Every value is checked: what is on the device may be damaged, or from another edition of the map.
function mapRunRestore(view) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(MAP_MEMORY_KEY) || 'null')?.run; } catch { /* Start without one. */ }
  const thing = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {}, spot = value => Array.isArray(value) && validDiscoveryPoint(value[0], value[1]) ? {x:value[0], y:value[1]} : null;
  const {from:start, stops, best, plan:chosen} = thing(saved), from = spot(start), plan = thing(chosen), of = thing(plan.of), row = id => typeof id === 'string' && view.source.byId.get(id) || null, words = (value, most) => typeof value === 'string' ? value.slice(0, most) : '';
  if (!from || !Array.isArray(stops)) return;
  const ids = [...new Set(stops.filter(row))].slice(0, mapRunMost), pin = row(plan.pin), count = value => Number.isFinite(value) && value > 0 ? value : 0;
  view.run = {from, stops:ids, best:best === true};
  view.plan = {stops:mapRunSizes.includes(plan.stops) ? plan.stops : 15, reach:mapRunReach.some(([reach]) => reach === plan.reach) ? plan.reach : 0, unfound:plan.unfound === true, pin, start:plan.start === 'pin' && pin ? 'pin' : 'centre', centre:spot(plan.centre) || from,
    listed:count(plan.listed), candidates:count(plan.candidates), name:words(plan.name, 64) || undefined,
    of:{legend:legendRows.has(of.legend) ? of.legend : '', layer:view.layers.includes(of.layer) ? of.layer : '', district:view.source.rows.some(item => item.district === of.district) ? of.district || '' : '', query:words(of.query, 120), hide:of.hide === true, photosOnly:of.photosOnly === true}};
  mapRunTrim(view);
}
// Takes out stops the story setting keeps for later.
function mapRunTrim(view) {
  if (!view.run) return;
  const stops = view.run.stops.filter(id => !discoveryLater(view.source.byId.get(id)));
  if (view.plan.pin && discoveryLater(view.plan.pin)) { view.plan.pin = null; view.plan.start = 'centre'; }
  if (!stops.length) view.run = view.plan = null;
  else if (stops.length < view.run.stops.length) view.run = {...view.run, stops};
}
// Puts the run away, with a way back. `show`: the map was then moved to something else, so Undo goes back to the run.
function mapRunClose(view, message = 'Run closed.', show = false) {
  const {run, plan} = view;
  view.run = view.plan = null; rememberDiscovery();
  if (run) notifyUser(message, () => {
    const now = discoveryView;
    if (now) {
      // Undone in a flight: back to how the map was held before it.
      const home = map3d.tour?.home || map3d.takeoff;
      if (home) map3dStopTour();
      if (home?.flat || map3d.busy) map3dLeave(false);
      if (home && !phoneDesktop()) mapSheet(home.sheet === 'full' ? 'half' : home.sheet, home.tab);
      plan.open = true; Object.assign(now, {run, plan}); mapRunRefresh(now, '#map-run-title');
      if (show) mapRunShow(now);
      if (document.activeElement?.id !== 'map-run-title') now.canvas.focus({preventScroll:true}); // its panel is put away
      return;
    }
    // Undone from another app: it is there when the map opens again.
    try { localStorage.setItem(MAP_MEMORY_KEY, JSON.stringify({...JSON.parse(localStorage.getItem(MAP_MEMORY_KEY)), run:mapRunMemory({run, plan})})); } catch { /* Nothing to put it in. */ }
  });
}
// A run is drawn instead of the saved itinerary, so asking to see or fly the itinerary puts the run away.
function mapRunAside(view) {
  if (view.run) { mapRunClose(view, undefined, true); discoveryResults(); discoveryPaintSoon(); }
}
// The whole run in view, each stop clear of the chips and the buttons.
function mapRunShow(view, done) {
  if (!done) discoveryFit([view.run.from, ...mapRunRows(view)], true);
  const {x, y, zoom} = map3dLive() && view.motion ? map3d.goal.to : view;
  mapWorkspace.shown = view.run; mapWorkspace.shownAt = {x, y, zoom};
}
function mapRunName(view) {
  return (mapRunFrom(view.plan.of, 'Map')+' run').replace(/[\u0000-\u001f\u007f\ud800-\udfff]/g, '').slice(0, 64).trim();
}
function mapRunMarkup(view) {
  const plan = view.plan, rows = mapRunRows(view), run = view.run, current = mapRunCurrent(view);
  const pick = (name, label, options, value) => '<label>'+label+'<select name="'+name+'">'+options.map(([id, text]) => '<option value="'+id+'"'+(String(id) === String(value) ? ' selected' : '')+'>'+esc(text)+'</option>').join('')+'</select></label>';
  const button = (action, label, symbol, index, off) => '<button type="button" data-mw-run="'+action+'" data-index="'+index+'" aria-label="'+esc(label)+'"'+(off ? ' disabled' : '')+'>'+symbol+'</button>';
  return (current ? '<section class="map-run" aria-labelledby="map-run-title"><h3 id="map-run-title" tabindex="-1">Plan a run</h3>'
    : '<details class="map-run map-run-kept"'+(plan.open ? ' open' : '')+'><summary id="map-run-title">Your run: '+rows.length+' '+(rows.length === 1 ? 'stop' : 'stops')+'</summary>') +
    (!current ? '<p class="map-run-note">Planned from '+esc(mapRunFrom(plan.of, 'all locations'))+', before the filters changed.</p>'+(view.matches.length ? '<div class="map-tools"><button type="button" data-mw-run="again">Plan again from these results</button></div>' : '') :
    '<div class="map-run-form">'+pick('start', 'Start from', [['centre','Centre of the map'], ...(plan.pin ? [['pin',discoveryName(plan.pin)]] : [])], plan.start) +
    pick('stops', 'Stops', mapRunSizes.map(n => [n, 'Up to '+n]), plan.stops)+pick('reach', 'How far', mapRunReach, plan.reach) +
    '<label class="discovery-check"><input type="checkbox" name="unfound"'+(plan.unfound ? ' checked' : '')+'> Only ones I have not found</label></div>') +
    (rows.length ? '<p class="map-run-sum" role="status"><strong>'+rows.length+' '+(rows.length === 1 ? 'stop' : 'stops')+', about '+discoveryLength(mapRunLength(run.from, rows))+'</strong> ' +
      (run.best && plan.listed > mapRunLength(run.from, rows) * 1.02 ? 'In list order it would be '+discoveryLength(plan.listed)+'. ' : '') +
      (plan.candidates > rows.length ? 'The closest of '+plan.candidates.toLocaleString('en-GB')+'. ' : '')+'</p>' +
      '<p class="map-run-note">Straight lines between stops, in a short order. It does not follow roads.</p>' +
      '<form class="map-run-save"><label>Name<input name="name" required maxlength="64" value="'+esc(plan.name ?? mapRunName(view))+'"></label><button type="submit" class="button primary">Save run</button></form>' +
      '<div class="map-tools"><button type="button" data-mw-run="show">Show it all</button>'+(mapCanFly() ? '<button type="button" data-mw-run="fly-run">'+mapFlyGlyph+'Fly the run</button>' : '') +
      (run.best ? '' : '<button type="button" data-mw-run="best">Shortest order</button>')+'</div>' +
      '<ol class="discovery-trail-list">'+rows.map((row, i) => '<li><span class="discovery-step">'+(i + 1)+'</span><a href="'+discoveryPinHref(row.id)+'" data-discovery="pin" data-pin="'+esc(row.id)+'">'+esc(discoveryName(row))+'</a><span class="discovery-step-actions">' +
        button('up', 'Move '+discoveryName(row)+' earlier', '↑', i, i === 0)+button('down', 'Move '+discoveryName(row)+' later', '↓', i, i === rows.length - 1)+button('drop', 'Take '+discoveryName(row)+' out of the run', '×', i)+'</span></li>').join('')+'</ol>'
      : '<p class="map-run-sum" role="status">Nothing left to visit with these choices. Try a longer distance, or include the ones you have found.</p>') +
    '<button type="button" class="discovery-link map-run-close" data-mw-run="close">Close the planner</button>'+(current ? '</section>' : '</details>');
}
function mapRunRefresh(view, focus) {
  discoveryResults(); discoveryPaintSoon(); rememberDiscovery();
  if (focus) view.page.querySelector(focus)?.focus({preventScroll:true});
}
function mapRunForm(view, field) {
  if (!view.plan) return;
  if (field.name === 'unfound') view.plan.unfound = field.checked;
  else if (field.name === 'start') view.plan.start = field.value;
  else view.plan[field.name] = Number(field.value);
  mapRunBuild(view); mapRunRefresh(view, '.map-run-form [name='+field.name+']');
  if (view.run) mapRunShow(view);
}
function mapRunAction(view, action, target) {
  const index = Number(target.dataset.index), stops = view.run ? [...view.run.stops] : [];
  // The button folds and unfolds a run from other filters. It does not put it away.
  if (action === 'open' && view.plan && !mapRunCurrent(view)) { view.plan.open = !view.page.querySelector('.map-run-kept')?.open; mapRunRefresh(view, '[data-mw-run=open]'); return; }
  if (action === 'open' && view.plan) action = 'close';
  if (view.plan && target.closest('.map-run')) view.plan.open = true; // being used, so it stays unfolded when it is drawn again
  if (action === 'open' || action === 'again') {
    if (toast.textContent.includes('Run closed.')) toast.hidden = true; // its Undo would replace the new run
    const pin = view.active && !discoveryLater(view.active) ? view.active : null, unfound = view.matches.some(row => !view.found.has(row.id)), {stops:most = 15, reach = 0} = view.plan || {};
    view.plan = {stops:most, reach, unfound, pin, start:pin ? 'pin' : 'centre', centre:{x:view.x, y:view.y}};
    mapRunBuild(view); mapRunRefresh(view, '#map-run-title');
    if (view.run) mapRunShow(view);
  } else if (action === 'close') { mapRunClose(view); mapRunRefresh(view, '[data-mw-run=open]'); }
  else if (action === 'show') mapRunShow(view);
  else if (action === 'best') { view.run = {...view.run, stops:mapRunOrder(view.run.from, mapRunRows(view)).map(row => row.id), best:true}; mapRunRefresh(view, '#map-run-title'); }
  else if (action === 'fly-run') map3dFly(mapRunRows(view), 'Run', [view.run.from, ...mapRunRows(view)]);
  else if (action === 'fly-trail') { mapRunAside(view); map3dFly(discoveryTrailRows(view).rows, 'Itinerary'); }
  else if (action === 'drop' && stops.length === 1 && !mapRunCurrent(view)) { mapRunClose(view); mapRunRefresh(view, '[data-mw-run=open]'); }
  else if (['up','down','drop'].includes(action) && view.run) {
    const kept = stops[index], to = action === 'up' ? index - 1 : index + 1;
    if (action === 'drop') stops.splice(index, 1); else [stops[index], stops[to]] = [stops[to], stops[index]];
    // With a stop gone, the length in list order no longer compares.
    if (action === 'drop') view.plan.listed = 0;
    view.run = stops.length ? {...view.run, stops, best:false} : null;
    const at = stops.indexOf(kept);
    mapRunRefresh(view, at < 0 ? '#map-run-title' : '.map-run li:nth-child('+(at + 1)+') [data-mw-run='+action+']:not(:disabled),.map-run li:nth-child('+(at + 1)+') a');
  }
}
function mapRunSave(view, form) {
  const name = form.elements.name.value.trim();
  if (!view.run || !name || !validDiscoveryTrail({name, stops:[]})) { notifyUser('Use a name of 1 to 64 characters.'); return; }
  if (!discoveryCreateTrail(name, view.run.stops)) return;
  view.plan = view.run = null; rememberDiscovery();
  discoveryRefresh();
  view.page.querySelector('[data-mw-run=open]')?.focus({preventScroll:true});
  notifyUser('Run saved. Find it under More, in Routes and on Second Screen.');
}

/* ---------- Exploration: how much of each district's collectibles is found ---------- */

let mapExploreIndex = null;
// Counts only pins the map data files under Collectibles, in the ten districts it draws.
function mapExploration() {
  const found = discoveryView.found;
  if (mapExploreIndex?.found === found) return mapExploreIndex.list;
  const rows = mapExploreIndex?.rows || discoveryRecords().rows.filter(discoveryIsCollectible), names = discoveryData.districts.map(([name]) => name);
  const list = names.map(name => ({name, found:0, total:0})), by = new Map(list.map(entry => [entry.name, entry])), outside = {name:'', found:0, total:0};
  for (const row of rows) { const entry = by.get(row.district) || outside; entry.total++; if (found.has(row.id)) entry.found++; }
  list.outside = outside;
  mapExploreIndex = {found, rows, list:Object.assign(list.filter(entry => entry.total), {outside})};
  return mapExploreIndex.list;
}
const mapShareText = entry => entry.found.toLocaleString('en-GB')+' of '+entry.total.toLocaleString('en-GB');
// Dark violet for none found, through rose, to bright mint for all of them: lighter always means more.
function mapShadeInk(share) {
  const stops = [[70,48,122],[214,92,138],[134,246,214]], at = Math.min(1.999, Math.max(0, share) * 2), i = Math.floor(at);
  return stops[i].map((value, k) => Math.round(value + (stops[i + 1][k] - value) * (at - i)));
}
let mapShadePaths = null;
function mapShadePaint(c, g) {
  if (!map3d.ground) { map3dGroundData().then(discoveryPaintSoon, () => {}); return; }
  mapShadePaths ||= map3d.ground.districts.map(({name, rings}) => {
    const path = new Path2D();
    for (const ring of rings) { path.moveTo(ring[0], ring[1]); for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1]); path.closePath(); }
    return {name, path};
  });
  const shares = mapExploration();
  c.save(); c.translate(g.left, g.top); c.scale(g.scale, g.scale); c.lineWidth = 1.4 / g.scale; c.lineJoin = 'round';
  for (const {name, path} of mapShadePaths) {
    const entry = shares.find(item => item.name === name);
    if (!entry) continue;
    const ink = mapShadeInk(entry.found / entry.total).join();
    c.fillStyle = 'rgba('+ink+',.44)'; c.fill(path, 'evenodd'); c.strokeStyle = 'rgba('+ink+',.95)'; c.stroke(path);
  }
  c.restore();
}
function mapExplorationMarkup(view) {
  const list = mapExploration(), outside = list.outside;
  return '<section class="map-explore" aria-labelledby="map-explore-title"><h3 id="map-explore-title">Collectibles by district</h3>' +
    '<label class="discovery-check"><input type="checkbox" role="switch" data-mw-shade'+(view.shade ? ' checked' : '')+'> Shade the map by how much is found</label>' +
    '<ul>'+[...list].sort((a, b) => b.found / b.total - a.found / a.total || b.total - a.total).map(entry => {
      const ink = 'rgb('+mapShadeInk(entry.found / entry.total).join()+')';
      const pin = view.source.byId.get(districtPhotoPins[entry.name]);
      const image = pin && !discoveryHeld(pin) && discoveryThumbOk(pin)
        ? '<img data-thumb alt="" loading="lazy" decoding="async" src="'+ASSETS+'discovery/districts/'+encodeURIComponent(pin.id)+'.webp">' : '';
      return '<li><button type="button" data-mw-explore="'+esc(entry.name)+'">'+image+'<span>'+esc(entry.name)+'</span><b>'+mapShareText(entry)+'</b><i aria-hidden="true"><em style="width:'+(entry.found / entry.total * 100).toFixed(1)+'%;background:'+ink+'"></em></i></button></li>';
    }).join('')+'</ul><p>Tap a district to see its collectibles. '+(outside.total ? mapShareText(outside)+' more are outside these districts. ' : '')+'Counts are the pins on this map, which players reported.</p></section>';
}
function mapExploreGo(view, name) {
  view.query = ''; view.legend = ''; view.layer = discoveryCollectibles; view.picked = true; view.district = name;
  discoveryFilterChanged();
  mapWorkspaceReveal('results');
  if (view.matches.length) discoveryFit(view.matches);
}
