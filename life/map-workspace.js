// Full-screen map workspace. The discovery map keeps its renderer, data and deep links;
// this module rearranges its controls into a floating search bar, a control stack and one
// sheet (bottom sheet on phones, side panel on wide screens), and remembers the map between apps.
const MAP_MEMORY_KEY = 'leonida.map.v1';
const mapQuickLayers = ['Buildings and landmarks','Easter eggs','Hidden packages','Collectible cards','Standout vehicles','Weapon pickups','Races','Stunts and stunt jumps','Safehouses','Shops and services','Food, bars and clubs','Random events','Treasures'];
const mapStyles = [['field','Atlas'],['day','Daylight'],['night','After dark'],['street','Streets'],['gtadb-day','Road map']];
const MAP_ZERO_PAD = Object.freeze({top:0, right:0, bottom:0, left:0});
const mapLowLandscape = matchMedia('(pointer:coarse) and (max-height:540px) and (orientation:landscape)');
let mapWorkspace = null;

function mapMemory() {
  try {
    const saved = JSON.parse(localStorage.getItem(MAP_MEMORY_KEY) || 'null');
    return saved && typeof saved === 'object' && saved.view && typeof saved.view === 'object' ? saved : null;
  } catch { return null; }
}
function rememberMapMemory() {
  const view = discoveryView;
  if (!view || !location.hash.startsWith('#discover')) return;
  const {theme, district, query, layer, legend, hide, photosOnly, limit, x, y, zoom} = view;
  // A shared view link is a one-off; coming back should restore the camera, not replay the link.
  const hash = /^#discover\/(view|checklist)\//.test(location.hash) ? '#discover' : location.hash;
  try { localStorage.setItem(MAP_MEMORY_KEY, JSON.stringify({hash, view:{theme, district, query, layer, legend, hide, photosOnly, limit, x, y, zoom}})); }
  catch { /* The map still works without device storage. */ }
}

// The part of the canvas not covered by the sheet, the search bar or the phone.
function mapFocusPad() {
  const ws = mapWorkspace;
  if (!ws || discoveryView?.legendDialog?.open) return MAP_ZERO_PAD;
  return ws.pad;
}
function mapPadTarget() {
  const ws = mapWorkspace, page = ws.page;
  if (document.body.dataset.mapChrome === 'hidden') return MAP_ZERO_PAD;
  if (phoneDesktop()) {
    const panel = page.dataset.sheet === 'closed' ? 0 : ws.sheet.offsetWidth + 32;
    return {top:0, bottom:0, left:panel, right:phoneOpen() ? phoneShell.device.offsetWidth + 40 : 0};
  }
  const stage = ws.stage.clientHeight, low = mapLowLandscape.matches;
  const shown = page.dataset.sheet === 'peek' ? (low ? 58 : 96) : low ? stage * .62 : Math.min(stage * .5, 460);
  // Keep a strip clear of the chips (and on a phone on its side, of the control stack) for the selected pin.
  const top = low ? 104 : 64;
  return {top, right:0, left:0, bottom:Math.max(0, Math.min(shown, stage - top - (low ? 46 : 116)))};
}
function mapPadSync(animate = true) {
  const ws = mapWorkspace;
  if (!ws) return;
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
    page.dataset.sheet = state;
    ws.sheet.style.height = '';
    const grip = ws.sheet.querySelector('.mw-grip');
    grip.setAttribute('aria-expanded', String(state !== 'peek' && state !== 'closed'));
    ws.page.querySelector('[data-mw=panel]')?.setAttribute('aria-pressed', String(state !== 'closed'));
  }
  mapPadSync();
}
// Called by the map whenever its selection, results or pane change.
function mapWorkspaceSync(pane) {
  const ws = mapWorkspace, view = discoveryView;
  if (!ws || !view || view.page !== ws.page) return;
  const row = view.active, count = (view.stack || view.matches).length;
  const peek = ws.sheet.querySelector('.mw-peek-text');
  const layerName = view.legend ? legendRows.get(view.legend)?.[0] : view.layer || (view.query ? '“'+view.query+'”' : 'All locations');
  peek.innerHTML = row ? '<strong>'+esc(row.name)+'</strong><small>'+esc([row.type, discoveryArea(row)].filter(Boolean).join(' · '))+'</small>' :
    view.previewTrail ? '<strong>'+esc(view.previewTrail.name)+'</strong><small>Shared itinerary</small>' :
    view.point ? '<strong>Map point</strong><small>'+esc(view.point.x)+' / '+esc(view.point.y)+'</small>' :
    '<strong>'+count.toLocaleString('en-GB')+' '+(count === 1 ? 'location' : 'locations')+'</strong><small>'+esc(layerName || 'All locations')+(view.district ? ' · '+esc(view.district) : '')+'</small>';
  ws.sheet.querySelector('.mw-clear').hidden = !(row || view.point);
  // A newly selected place opens at the top of its record, not wherever the last one was scrolled to.
  if (row !== ws.row) { ws.row = row; if (row) ws.sheet.querySelector('.mw-body').scrollTop = 0; }
  ws.sheet.querySelector('[data-mw-tab=results] b').textContent = count > 999 ? '999+' : String(count);
  const active = [view.district, view.hide, view.photosOnly, view.legend].filter(Boolean).length;
  const badge = ws.page.querySelector('.mw-filter-count');
  badge.textContent = active || ''; badge.hidden = !active;
  for (const chip of ws.chips.querySelectorAll('[data-mw-layer]'))
    chip.setAttribute('aria-pressed', String(chip.dataset.mwLayer === view.layer && !view.query && !view.legend));
  for (const button of ws.sheet.querySelectorAll('[data-mw-style]'))
    button.setAttribute('aria-checked', String(button.dataset.mwStyle === view.theme));
  if (pane === 'list') mapSheet(ws.page.dataset.sheet === 'full' ? 'full' : 'half', 'results');
  else if (pane === 'map') {
    if (row || view.point) mapSheet(ws.page.dataset.sheet === 'peek' || ws.page.dataset.sheet === 'closed' ? 'half' : ws.page.dataset.sheet, 'info');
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
  bar.innerHTML = '<span class="mw-search-glyph" aria-hidden="true">'+phoneGlyph('search')+'</span>' +
    '<button type="button" class="mw-icon" data-mw="filters" aria-label="Filters and map style">'+phoneGlyph('filter')+'<b class="mw-filter-count" hidden></b></button>';
  search.placeholder = 'Search the map';
  search.setAttribute('aria-label', 'Search the map');
  search.setAttribute('enterkeyhint', 'search');
  bar.querySelector('.mw-search-glyph').after(search);

  const chips = document.createElement('div');
  chips.className = 'mw-chips';
  chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Quick layers');
  chips.innerHTML = '<button type="button" data-mw-layer="" aria-pressed="false">All</button>' +
    mapQuickLayers.filter(layer => view.layers.includes(layer)).map(layer => '<button type="button" data-mw-layer="'+esc(layer)+'" aria-pressed="false">'+esc(layer)+'</button>').join('');

  const controls = q('.discovery-map-buttons');
  controls.innerHTML = '<button type="button" data-discovery="in" aria-label="Zoom in">'+phoneGlyph('plus')+'</button>' +
    '<button type="button" data-discovery="out" aria-label="Zoom out">'+phoneGlyph('minus')+'</button>' +
    '<button type="button" data-discovery="fit" aria-label="Fit all matching locations">'+phoneGlyph('fit')+'</button>' +
    '<button type="button" data-mw="legend" aria-label="Map legend">'+phoneGlyph('layers')+'</button>' +
    '<button type="button" data-mw="immersive" aria-label="Full-screen map" aria-pressed="false">'+phoneGlyph('expand')+'</button>';

  const sheet = document.createElement('section');
  sheet.className = 'mw-sheet';
  sheet.setAttribute('aria-label', 'Map panel');
  const tabs = [['info','Info','info'],['results','Results','list'],['filters','Filters','filter'],['more','More','more']];
  sheet.innerHTML = '<div class="mw-head"><button type="button" class="mw-grip" data-mw="peek" aria-label="Resize the map panel" aria-expanded="false"><i aria-hidden="true"></i></button>' +
    '<div class="mw-peek"><button type="button" class="mw-peek-text" data-mw="peek"></button><button type="button" class="mw-icon mw-clear" data-mw="clear" aria-label="Clear selection" hidden>'+phoneGlyph('close')+'</button></div>' +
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
  const filterTitle = document.createElement('h3'); filterTitle.textContent = 'Filters';
  panel('filters').append(styleGroup, filterTitle, extra);
  const links = document.createElement('p');
  links.className = 'mw-links';
  links.innerHTML = '<a href="#atlas" data-action="nav" data-id="atlas">Regional atlas</a><a href="#hd/maps">Full-resolution map editions</a>';
  panel('more').append(q('#discovery-trails'), q('.map-checklist'), q('#street-legend'), q('.discovery-credit'), links);
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'mw-panel-toggle'; toggle.dataset.mw = 'panel';
  toggle.setAttribute('aria-label', 'Show or hide the map panel'); toggle.setAttribute('aria-pressed', 'true');
  toggle.innerHTML = phoneGlyph('back');
  const exit = document.createElement('button');
  exit.type = 'button'; exit.className = 'mw-exit'; exit.dataset.mw = 'immersive';
  exit.innerHTML = phoneGlyph('contract')+'<span>Exit full screen</span>';
  page.append(bar, chips, sheet, toggle, exit);

  const ws = mapWorkspace = {page, stage, sheet, chips, pad:{top:0, right:0, bottom:0, left:0}, padFrame:0};
  page.dataset.sheet = phoneDesktop() ? 'half' : 'peek';
  mapSheet(null, 'results');
  ws.pad = {...mapPadTarget()};
  const on = (node, type, fn, options = {}) => node.addEventListener(type, fn, {signal:view.abort.signal, ...options});
  const setLayer = value => { const select = q('#discovery-layer'); select.value = value; select.dispatchEvent(new Event('change', {bubbles:true})); };
  const setImmersive = hidden => {
    if (hidden) document.body.dataset.mapChrome = 'hidden'; else delete document.body.dataset.mapChrome;
    for (const button of page.querySelectorAll('[data-mw=immersive]')) button.setAttribute('aria-pressed', String(hidden));
    if (hidden) document.documentElement.requestFullscreen?.({navigationUI:'hide'}).catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    mapPadSync();
  };
  on(page, 'click', event => {
    const layer = event.target.closest('[data-mw-layer]');
    if (layer) {
      phoneTap();
      if (view.query) { view.query = ''; search.value = ''; }
      setLayer(layer.dataset.mwLayer);
      if (view.matches.length && layer.dataset.mwLayer) discoveryFit(view.matches);
      return;
    }
    const style = event.target.closest('[data-mw-style]');
    if (style) { const select = q('#discovery-theme'); select.value = style.dataset.mwStyle; select.dispatchEvent(new Event('change', {bubbles:true})); mapWorkspaceSync(); return; }
    const tab = event.target.closest('[data-mw-tab]');
    if (tab) { mapSheet(page.dataset.sheet === 'peek' || page.dataset.sheet === 'closed' ? 'half' : null, tab.dataset.mwTab); return; }
    const command = event.target.closest('[data-mw]')?.dataset.mw;
    if (command === 'filters') mapSheet(page.dataset.sheet === 'full' ? 'full' : 'half', 'filters');
    else if (command === 'legend') q('.legend-launch')?.click();
    else if (command === 'immersive') setImmersive(document.body.dataset.mapChrome !== 'hidden');
    else if (command === 'panel') mapSheet(page.dataset.sheet === 'closed' ? 'half' : 'closed');
    else if (command === 'peek') mapSheet(page.dataset.sheet === 'peek' ? 'half' : page.dataset.sheet === 'half' && !phoneDesktop() ? 'full' : 'peek');
    else if (command === 'clear') { discoveryFilterChanged(); if (!phoneDesktop()) mapSheet('peek', 'results'); }
  });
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
  on(window, 'resize', () => { if (phoneDesktop() && page.dataset.sheet !== 'closed') page.dataset.sheet = 'half'; else if (!phoneDesktop() && page.dataset.sheet === 'closed') page.dataset.sheet = 'peek'; mapPadSync(false); });

  // Drag the sheet between its three heights. A flick picks the next height in that direction.
  const head = sheet.querySelector('.mw-head');
  let drag = null;
  const heights = () => ({peek:96, half:Math.min(stage.clientHeight * .5, 460), full:stage.clientHeight - 72});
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
  on(sheet.querySelector('.mw-grip'), 'keydown', event => {
    const order = ['peek','half','full'], index = order.indexOf(page.dataset.sheet);
    if (event.key === 'ArrowUp') { mapSheet(order[Math.min(2, index + 1)]); event.preventDefault(); }
    else if (event.key === 'ArrowDown') { mapSheet(order[Math.max(0, index - 1)]); event.preventDefault(); }
  });
  view.abort.signal.addEventListener('abort', () => {
    cancelAnimationFrame(ws.padFrame);
    if (document.body.dataset.mapChrome) { delete document.body.dataset.mapChrome; if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }
    if (mapWorkspace === ws) mapWorkspace = null;
  });
}
