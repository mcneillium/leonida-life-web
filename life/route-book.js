const packagedAndroid=location.hostname==='appassets.androidplatform.net' && !!window.LeonidaFiles;
const canInstallWeb =
  !packagedAndroid && isSecureContext && ['https:', 'http:'].includes(location.protocol) && 'serviceWorker' in navigator;
let installPrompt = null;
let installFinished = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let shellRegistration;
// Development: set localStorage 'leonida.dev.nosw' to work without the offline cache.
const offlineShellOff = (() => { try { return !!localStorage.getItem('leonida.dev.nosw'); } catch { return false; } })();
if (canInstallWeb && !offlineShellOff) {
  // A returning visitor's page is answered from the cache of the release they already have. The next release
  // installs behind it and takes control (offline.js: skipWaiting, clients.claim), but this page goes on running
  // the older one. Say so. A page no worker was serving (a first visit, a forced refresh) has nothing to update.
  const servedByWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (servedByWorker && navigator.serviceWorker.controller) showUpdateNotice();
  });
  shellRegistration = navigator.serviceWorker.register('offline.js').catch(() => null);
} else if (canInstallWeb) {
  navigator.serviceWorker.getRegistrations().then(list => list.forEach(item => item.unregister())).catch(() => {});
}
// The player chooses when to reload: doing it for them could lose something half typed. Reloading keeps the
// address, so they come back to the same screen. Nothing is stored; a dismissed notice is gone until the next release.
function updateNoticeBlocked() {
  // A dialog on top (Search, the opening, a detail) puts the rest of the page out of reach.
  try { return !!document.querySelector('dialog:modal'); } catch { return !!document.querySelector('dialog[open]'); }
}
let updateNoticeWait = 0;
function showUpdateNotice() {
  if (document.querySelector('#update-notice')) return;
  if (updateNoticeBlocked()) {
    // Wait for it to close. The opening removes its dialog without a close event reaching the page, so look again.
    updateNoticeWait ||= setInterval(() => {
      if (updateNoticeBlocked()) return;
      clearInterval(updateNoticeWait);
      updateNoticeWait = 0;
      showUpdateNotice();
    }, 400);
    return;
  }
  const notice = document.createElement('div');
  notice.id = 'update-notice';
  notice.className = 'toast update-notice';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', 'App update');
  notice.innerHTML =
    '<span role="status"></span>' +
    '<button type="button" class="button primary" data-update="reload">Reload</button>' +
    '<button type="button" class="icon-button" data-update="dismiss" aria-label="Dismiss update notice">×</button>';
  // Dismissing hands the keyboard back to wherever it was before it came into the notice.
  let cameFrom = null;
  notice.addEventListener('focusin', (event) => {
    if (event.relatedTarget && !notice.contains(event.relatedTarget)) cameFrom = event.relatedTarget;
  });
  const dismiss = () => {
    const held = notice.contains(document.activeElement);
    notice.remove();
    if (held && cameFrom?.isConnected) cameFrom.focus();
  };
  notice.querySelector('[data-update=reload]').onclick = () => location.reload();
  notice.querySelector('[data-update=dismiss]').onclick = dismiss;
  notice.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss();
  });
  // First in the page after the skip link, so the keyboard meets it early. It does not take the focus.
  const bar = document.querySelector('#topbar');
  if (bar) bar.before(notice);
  else document.body.prepend(notice);
  // A screen reader announces text that arrives after the live region exists.
  setTimeout(() => {
    notice.querySelector('[role=status]').innerHTML =
      '<strong>Update ready</strong><span class="sr-only"> Reload to use the new version.</span>';
  }, 80);
}
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
});
async function offlineWorker() {
  const registration = await shellRegistration;
  if (!registration) throw Error('Open the secure web app and retry the map download.');
  if (registration.active) return registration.active;
  const worker = registration.installing || registration.waiting;
  if (!worker) throw Error('Offline setup is unavailable. Reload to retry.');
  return new Promise((resolve, reject) => {
    function check() {
      if (!['activated', 'redundant'].includes(worker.state)) return;
      worker.removeEventListener('statechange', check);
      if (worker.state === 'activated') resolve(worker);
      else reject(Error('Offline setup did not finish. Reconnect and reload to retry.'));
    }
    worker.addEventListener('statechange', check);
    check();
  });
}
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installFinished = true;
  document.querySelectorAll('[data-action="install"]').forEach((button) => button.remove());
  if (utilityKind === 'install') closeUtility();
});
function installAction(style = '') {
  return installFinished || packagedAndroid ? '' : action('install', 'Install app', style);
}
function installationHelp() {
  const apple =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const message = !canInstallWeb
    ? 'Open Leonida Life through the Studio launcher on your computer or a trusted HTTPS address on your phone to install it.'
    : apple
      ? 'In Safari, tap Share, then Add to Home Screen. If prompted, enable Open as Web App and tap Add.'
      : 'Open your browser menu and choose Install app or Add to Home screen if offered. On a computer, look for the install icon in the address bar.';
  return (
    '<div class="install-note"><img src="life/assets/app-192.png" width="72" height="72" alt=""><p>' +
    message +
    '</p><p class="fine">Your route book saves on this device. Download the map regions for each route before going offline.</p></div>'
  );
}
async function installLife() {
  if (!installPrompt) return openUtility('install');
  const prompt = installPrompt;
  installPrompt = null;
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    openUtility('install');
  }
}

const coastSample = {
  name: 'Keys to Ocean Beach',
  stops: ['key-lento', 'corsair-key', 'deluge-ocean-beach'],
  visited: [],
};
const placeOf = (id) => findItem('place', id);
const currentTrip = () => state.trips.find((trip) => trip.id === state.activeTrip);
const nextStop = (trip) => trip.stops.find((id) => !trip.visited.includes(id));
function validTrip(trip) {
  if (!plain(trip) || typeof trip.name !== 'string' || !trip.name.trim() || trip.name.length > 64)
    return false;
  if (
    ![trip.stops, trip.visited].every(
      (list) => Array.isArray(list) && list.length <= places.length && new Set(list).size === list.length,
    )
  )
    return false;
  return (
    trip.stops.every((id) => typeof id === 'string' && placeOf(id)) &&
    trip.visited.every((id) => trip.stops.includes(id))
  );
}
function validTripBook(s) {
  return (
    Array.isArray(s.trips) &&
    s.trips.length <= 200 &&
    s.trips.every((t) => validTrip(t) && typeof t.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(t.id)) &&
    new Set(s.trips.map((t) => t.id)).size === s.trips.length &&
    (s.activeTrip === '' || s.trips.some((t) => t.id === s.activeTrip))
  );
}
function addTrip(data) {
  if (!validTrip(data) || state.trips.length >= 200)
    throw Error('Check the route name, stops and route book capacity (200 routes).');
  const trip = { id: uid(), name: data.name.trim(), stops: [...data.stops], visited: [...data.visited] };
  state.trips.push(trip);
  state.activeTrip = trip.id;
  return trip;
}
function persistTrip(message, focus) {
  const saved = save();
  if (route.view === 'routes') renderRouteBook();
  if (atlas) {
    renderAtlasPanels();
    paintTripLine();
  }
  if (focus) main.querySelector(focus)?.focus({ preventScroll: true });
  if (message && saved) notifyUser(message);
}
function routeSheetActions(place) {
  const trip = currentTrip();
  if (!trip?.stops.includes(place.id))
    return (
      '<div class="route-sheet-tools">' +
      action('trip-pin', 'Add to route', 'quiet', place.id) +
      namedView('routes', 'Route book', 'quiet') +
      '</div>'
    );
  const visited = trip.visited.includes(place.id);
  return (
    '<div class="route-sheet-tools"><span>' +
    esc(trip.name) +
    ' · Stop ' +
    (trip.stops.indexOf(place.id) + 1) +
    '</span>' +
    action('trip-visit', visited ? 'Undo visit' : 'Mark visited', '', place.id) +
    namedView('routes', 'Route book', 'quiet') +
    '</div>'
  );
}
function paintTripLine() {
  const layer = atlas?.frame.querySelector('.journey-layer');
  if (!layer) return;
  const ids = currentTrip()?.stops || [];
  const line = ids.join('/');
  if (layer.dataset.line === line) return;
  layer.dataset.line = line;
  layer.innerHTML =
    ids.length < 2
      ? ''
      : '<svg width="' +
        MAP.width +
        '" height="' +
        MAP.height +
        '" viewBox="0 0 ' +
        MAP.width +
        ' ' +
        MAP.height +
        '"><polyline points="' +
        ids.map((id) => placeOf(id).point.join(',')).join(' ') +
        '" fill="none" stroke="#ffe1ae" stroke-width="2.5" stroke-dasharray="7 6" vector-effect="non-scaling-stroke"/></svg>';
}
function placeTripLabels(marks, w, h, padding) {
  const step = 2 * padding + 1;
  const labels = [];
  for (const [px, py] of marks) {
    let located = false;
    for (const radius of [0, step, step * 2, step * 3]) {
      for (let n = 0; n < 8; n++) {
        const angle = (n * Math.PI) / 4;
        const lx = clamp(px + radius * Math.cos(angle), padding, w - padding),
          ly = clamp(py + radius * Math.sin(angle), padding, h - padding);
        if (labels.every(([a, b]) => Math.hypot(a - lx, b - ly) >= step - 2)) {
          labels.push([lx, ly]);
          located = true;
          break;
        }
      }
      if (located) break;
    }
    if (!located) labels.push([px, py]);
  }
  return labels;
}
// Fit the route and preserve the poster aspect ratio inside the ticket's map window.
function tripPlot(trip, w = 300, h = 228) {
  const points = trip.stops.map((id) => placeOf(id).point);
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  let x = MAP.width / 2,
    y = MAP.height / 2,
    span = MAP.height;
  if (points.length) {
    x = (Math.min(...xs) + Math.max(...xs)) / 2;
    y = (Math.min(...ys) + Math.max(...ys)) / 2;
    span = Math.max(
      900,
      (Math.max(...xs) - Math.min(...xs)) * 1.35,
      ((Math.max(...ys) - Math.min(...ys)) * 1.3 * w) / h,
    );
  }
  const scale = w / span;
  if (span <= MAP.width) x = clamp(x, span / 2, MAP.width - span / 2);
  const visibleHeight = h / scale;
  if (visibleHeight <= MAP.height) y = clamp(y, visibleHeight / 2, MAP.height - visibleHeight / 2);
  const projectPoint = ([px, py]) => [w / 2 + (px - x) * scale, h / 2 + (py - y) * scale];
  const marks = points.map(projectPoint);
  const labels = placeTripLabels(marks, w, h, 12);
  return (
    '<svg class="ticket-map" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" role="img" aria-label="Stop order plotted on the Leonida print map">' +
    '<image href="life/assets/map-overview.webp" x="' +
    projectPoint([0, 0])[0] +
    '" y="' +
    projectPoint([0, 0])[1] +
    '" width="' +
    MAP.width * scale +
    '" height="' +
    MAP.height * scale +
    '" preserveAspectRatio="none"/>' +
    '<rect width="100%" height="100%" fill="#141321" opacity=".45"/><polyline fill="none" stroke="#ffdfaa" stroke-width="2.5" stroke-dasharray="5 4" points="' +
    marks.map((p) => p.join(',')).join(' ') +
    '"/>' +
    labels
      .map(
        ([x, y], i) =>
          '<line x1="' +
          marks[i][0] +
          '" y1="' +
          marks[i][1] +
          '" x2="' +
          x +
          '" y2="' +
          y +
          '" stroke="#fff1d8" stroke-width="1.5"/>',
      )
      .join('') +
    labels
      .map(
        ([x, y], i) =>
          '<g transform="translate(' +
          x +
          ' ' +
          y +
          ')"><circle r="11" fill="' +
          (trip.visited.includes(trip.stops[i]) ? '#99e0d4' : '#ffbc96') +
          '" stroke="#251c2b" stroke-width="2"/><text text-anchor="middle" y="4" fill="#281b29" font-size="12" font-weight="bold">' +
          (i + 1) +
          '</text></g>',
      )
      .join('') +
    '</svg>'
  );
}
// The directory says what the map says: no home from later in the story, and a neutral name where the map has one. A place
// that was merged into another pin follows that pin, which is the one its link opens.
function communityShown() {
  const {byId} = discoveryRecords();
  return communityPlaces.flatMap(([id, name, area, real]) => {
    const pin = byId.get(openMapData.aliases[id] || id);
    if (!pin) return storyTextOk([name, real], storyPinReach()) ? [[id, name, area, real]] : [];
    if (discoveryHeld(pin)) return [];
    return [[id, discoveryLater(pin) ? discoveryName(pin) : name, area, discoveryTextLater(pin) ? '' : real]];
  });
}
// One line where a name is hidden. It looks only at the rows on the screen, so a search says nothing about what was left out.
const communityNote = (items) => discoveryHiddenNote(items.map(([id]) => discoveryRecords().byId.get(openMapData.aliases[id] || id)).filter(Boolean), () => false);
function communityRows(items) {
  return items
    .map(
      ([id, name, area, real]) =>
        '<li>' +
        '<a href="'+discoveryPinHref(id)+'">'+esc(name)+'</a>' +
        '<small>' +
        esc(area) +
        '</small>' +
        (real ? '<small>Community real-world match · ' + esc(real) + '</small>' : '') +
        '</li>',
    )
    .join('');
}
function searchCommunity(limit = 20) {
  const input = main.querySelector('#community-search'),
    results = main.querySelector('#community-results');
  const words = normalise(input.value).split(' ').filter(Boolean);
  const rows = communityShown().filter(([, name, area, real]) => {
    const text = normalise([name, area, real].join(' '));
    return words.every((word) => text.includes(word));
  });
  results.innerHTML =
    '<p class="fine" role="status">' +
    rows.length +
    ' matches</p>' +
    communityNote(rows.slice(0, limit)) +
    '<ul>' +
    communityRows(rows.slice(0, limit)) +
    '</ul>' +
    (rows.length > limit ? action('community-more', 'Show more places', '', String(limit + 20)) : '');
}
function localArea(place) {
  if (!place) return '';
  const title = place.id === shop.id ? 'ocean beach' : normalise(place.title);
  const nearby = communityShown().filter(
    ([, name, area]) => area.split(',').some((s) => normalise(s) === title) || normalise(name) === title,
  );
  if (!nearby.length) return '';
  return (
    '<details class="area-directory"><summary>Places around ' +
    esc(place.title) +
    ' <small>' +
    nearby.length +
    '</small></summary>' +
    communityNote(nearby) +
    '<ul>' +
    communityRows(nearby) +
    '</ul></details>'
  );
}
function tripRow(trip, id, i) {
  const p = placeOf(id),
    done = trip.visited.includes(id);
  const move = (direction, label, disabled) =>
    '<button type="button" class="route-arrow" data-action="trip-' +
    direction +
    '" data-id="' +
    id +
    '" aria-label="' +
    label +
    ' ' +
    esc(p.title) +
    '" ' +
    (disabled ? 'disabled' : '') +
    '>' +
    (direction === 'up' ? '↑' : '↓') +
    '</button>';
  return (
    '<li class="trip-stop ' +
    (done ? 'visited' : '') +
    '"><button class="stop-stamp" type="button" aria-label="' +
    (done ? 'Undo visit to ' : 'Mark visited: ') +
    esc(p.title) +
    '" aria-pressed="' +
    done +
    '" data-action="trip-visit" data-id="' +
    id +
    '">' +
    (done ? '✓' : String(i + 1).padStart(2, '0')) +
    '</button><div class="stop-copy"><button data-action="locate" data-id="' +
    id +
    '">' +
    esc(p.title) +
    '</button><small>' +
    esc(findItem('region', p.region).title) +
    ' · ' +
    esc(p.grid) +
    '</small></div><div class="stop-edit">' +
    move('up', 'Move up', !i) +
    move('down', 'Move down', i === trip.stops.length - 1) +
    '<button type="button" class="route-arrow" data-action="trip-remove" data-id="' +
    id +
    '" aria-label="Remove ' +
    esc(p.title) +
    '">×</button></div></li>'
  );
}
const chartResize = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    if (!target.isConnected) {
      chartResize.unobserve(target);
      continue;
    }
    if (contentRect.width > 0 && contentRect.height > 0)
      target.innerHTML = tripPlot(currentTrip() || coastSample, contentRect.width, contentRect.height);
  }
});
function renderRouteBook() {
  chartResize.disconnect();
  if(location.hash.startsWith('#routes/field/')){renderFieldRoute();return;}
  const active = currentTrip(),
    trip = active || coastSample,
    next = nextStop(trip);
  const first = placeOf(trip.stops[0]),
    last = placeOf(trip.stops.at(-1));
  const regionIds = new Set(trip.stops.map((id) => placeOf(id).region));
  const art =
    first && first.region !== 'leonida-keys'
      ? ASSETS + first.region + '-card.webp'
      : ASSETS + 'keys-flight.webp';
  const menu = state.trips.map((t) => [t.id, t.name]);
  const available = places
    .filter((p) => !trip.stops.includes(p.id))
    .sort((a, b) => a.title.localeCompare(b.title));
  main.innerHTML =
    '<div class="route-page"><header class="route-mast"><div>' +
    kicker('MY SESSION') +
    '<h1>Route book</h1></div><div class="route-library">' +
    (menu.length
      ? '<label>Saved routes<select id="choose-trip">' + choices(menu, state.activeTrip) + '</select></label>'
      : '') +
    action('trip-new', 'New route') +
    '</div></header>' + fieldRouteBook() +
    '<article class="pass"><div class="pass-photo" style="background-image:linear-gradient(0deg,rgba(21,14,29,.95),rgba(21,14,29,.09) 88%),url(&quot;' +
    art +
    '&quot;)">' +
    '<span class="pass-label">' +
    (active ? 'PERSONAL ITINERARY' : 'FEATURED ITINERARY') +
    '</span><div><h2>' +
    esc(trip.name) +
    '</h2><p>' +
    esc(first?.title || 'Choose your first stop') +
    (last && last !== first ? ' <span>→</span> ' + esc(last.title) : '') +
    '</p></div></div>' +
    '<div class="pass-chart"><div class="plot-window">' +
    tripPlot(trip) +
    '</div><div class="pass-folio"><b>' +
    trip.stops.length +
    ' stops</b><span>' +
    regionIds.size +
    ' ' +
    (regionIds.size === 1 ? 'region' : 'regions') +
    '</span></div></div></article>' +
    '<div class="route-body"><section class="trip-main"><div class="route-line"><h2>Itinerary</h2><span>' +
    (active ? trip.visited.length + ' / ' + trip.stops.length + ' visited' : 'Preview') +
    '</span></div>' +
    (active
      ? '<ol class="trip-stops">' +
        trip.stops.map((id, i) => tripRow(trip, id, i)).join('') +
        '</ol><div class="add-stop"><label>Add a place<select id="new-stop">' +
        choices(
          available.map((p) => [p.id, p.title]),
          available[0]?.id,
        ) +
        '</select></label>' +
        (available.length ? action('trip-add', 'Add stop') : '') +
        '</div>'
      : '<ol class="sample-stops">' +
        trip.stops
          .map(
            (id, i) => '<li><b>' + String(i + 1).padStart(2, '0') + '</b>' + esc(placeOf(id).title) + '</li>',
          )
          .join('') +
        '</ol>' +
        action('trip-sample', 'Save this route', 'primary')) +
    (active ? localArea(placeOf(next)) : localArea(first)) +
    '<details class="area-directory" id="community-directory"><summary>Community place directory <small>' +
    communityShown().length.toLocaleString('en-GB') +
    '</small></summary><label>Search places or real-world counterparts<input id="community-search" type="search"></label><div id="community-results"></div><p class="fine">' +
    '</p></details>' +
    '</section><aside class="trip-tools">' +
    (active
      ? '<div class="next-destination">' +
        kicker(next ? 'NEXT STOP' : 'ROUTE STATUS') +
        '<h2>' +
        esc(next ? placeOf(next).title : trip.stops.length ? 'Route complete' : 'Ready to plan') +
        '</h2>' +
        (next ? action('locate', 'Open on atlas', 'primary', next, 'waypoint') : '') +
        '</div>' +
        '<label>Route name<input id="trip-name" maxlength="64" value="' +
        esc(trip.name) +
        '"></label>' +
        (canInstallWeb && trip.stops.length
          ? action('trip-pack', 'Download route maps') +
            '<p id="trip-pack-status" class="fine" role="status"></p>'
          : '') +
        (trip.stops.length ? action('trip-postcard', 'Export route postcard') : '') +
        action('trip-delete', 'Delete route', 'quiet')
      : '<h2>Carry a route</h2><p>Save an itinerary, mark places as you visit and take its map regions offline.</p>') +
    (packagedAndroid?'<p class="fine">The regional atlas works offline. Save street detail on a route to carry its close-ups and stop photos.</p>':'')+'<label class="route-upload">Import route postcard<input type="file" accept="image/png,.png" id="trip-file"></label><p class="fine">An original Leonida Life postcard carries its stop order and visited places.</p>' +
    installAction('quiet') +
    '</aside></div></div>';
  chartResize.observe(main.querySelector('.plot-window'));
  updateTripPackStatus();
  main.querySelector('#community-directory').addEventListener('toggle', (e) => {
    if (e.target.open) searchCommunity();
  });
  main.querySelector('#community-search').addEventListener('input', () => searchCommunity());
}
async function updateTripPackStatus() {
  const el = main.querySelector('#trip-pack-status');
  if (!el) return;
  const regions = new Set(currentTrip().stops.map((id) => placeOf(id).region));
  try {
    const cache = await caches.open('leonida-map-' + MAP.revision);
    const saved = new Set((await cache.keys()).map((req) => req.url));
    const complete = [...regions].filter((id) =>
      regionMapFiles(id).every((file) => saved.has(new URL(file, document.baseURI).href)),
    ).length;
    el.textContent = complete + ' of ' + regions.size + ' map regions ready offline on this device.';
  } catch {
    el.textContent = 'Offline map storage is unavailable.';
  }
}
function addTripStop(id) {
  if (!placeOf(id)) return;
  const trip = currentTrip() || addTrip({ name: 'My route', stops: [], visited: [] });
  if (!trip.stops.includes(id)) trip.stops.push(id);
  persistTrip('Added to ' + trip.name + '.');
}
function shiftStop(id, direction) {
  const trip = currentTrip(),
    i = trip.stops.indexOf(id),
    j = i + direction;
  if (i < 0 || j < 0 || j >= trip.stops.length) return;
  [trip.stops[i], trip.stops[j]] = [trip.stops[j], trip.stops[i]];
  persistTrip('Stop order saved.', '[data-action="locate"][data-id="' + id + '"]');
}
const tripActions = {
  'community-more': (_, limit) => searchCommunity(Number(limit)),
  install: () => guarded(installLife),
  'trip-sample': () =>
    guarded(() => {
      addTrip(coastSample);
      persistTrip('Route saved.');
    }),
  'trip-new': () =>
    guarded(() => {
      addTrip({ name: 'My route', stops: [], visited: [] });
      persistTrip('', '#trip-name');
      document.querySelector('#trip-name')?.select();
    }),
  'trip-pin': (_, id) => guarded(() => addTripStop(id)),
  'trip-add': () => guarded(() => addTripStop(document.querySelector('#new-stop').value)),
  'trip-up': (_, id) => shiftStop(id, -1),
  'trip-down': (_, id) => shiftStop(id, 1),
  'trip-visit': (_, id) => {
    const t = currentTrip();
    if (!t?.stops.includes(id)) return;
    t.visited = t.visited.includes(id) ? t.visited.filter((s) => s !== id) : [...t.visited, id];
    persistTrip('', '[data-action="trip-visit"][data-id="' + id + '"]');
  },
  'trip-remove': (_, id) => {
    const t = currentTrip(),
      before = [...t.stops],
      visited = [...t.visited];
    t.stops = t.stops.filter((s) => s !== id);
    t.visited = t.visited.filter((s) => s !== id);
    persistTrip();
    notifyUser('Stop removed.', () => {
      t.stops = before;
      t.visited = visited;
      persistTrip();
    });
  },
  'trip-delete': () => {
    const trip = currentTrip();
    if (!trip) return;
    state.trips = state.trips.filter((t) => t !== trip);
    state.activeTrip = state.trips.at(-1)?.id || '';
    persistTrip();
    notifyUser('Route deleted.', () => {
      state.trips.push(trip);
      state.activeTrip = trip.id;
      persistTrip();
    });
  },
  'trip-pack': (button) =>
    guarded(async () => {
      const trip = currentTrip(),
        ids = new Set(trip.stops.map((id) => placeOf(id).region));
      button.disabled = true;
      button.textContent = 'Downloading…';
      try {
        if (!(await shellRegistration)) throw Error('Offline setup failed. Reopen the secure app and retry.');
        for (const region of ids) await downloadPack(region);
        await updateTripPackStatus();
        notifyUser('Route maps ready offline.');
      } finally {
        button.disabled = false;
        button.textContent = 'Download route maps';
      }
    }),
  'trip-postcard': () => guarded(() => exportPostcard(currentTrip())),
};
document.addEventListener('change', (e) => {
  if (e.target.id === 'choose-trip') {
    state.activeTrip = e.target.value;
    persistTrip('', '#choose-trip');
  }
  if (e.target.id === 'trip-name') {
    const t = currentTrip();
    t.name = e.target.value.trim() || t.name;
    // Keep other controls mounted so a tap away from the input still activates its target.
    e.target.value = t.name;
    main.querySelector('.pass h2').textContent = t.name;
    main.querySelector('#choose-trip').selectedOptions[0].textContent = t.name;
    save();
  }
  if (e.target.id === 'trip-file') {
    const file = e.target.files[0],
      key = STATE_KEY;
    if (file)
      guarded(async () => {
        const data = await readPostcard(file);
        if (key !== STATE_KEY || route.view !== 'routes') return;
        addTrip(data);
        persistTrip('Imported as a new route.');
      });
    e.target.value = '';
  }
});
