// The in-game phone: status bar, launcher, dock and the navigation chrome around every app.
// Phones and small tablets become the phone (no drawn bezel). Larger screens get a
// phone device that slides over the map, toggled with P and remembered between visits.
const phoneWallpapers = [
  ['vice-city','Vice City'],['leonida-keys','Leonida Keys'],['grassrivers','Grassrivers'],['port-gellhorn','Port Gellhorn'],
  ['ambrosia','Ambrosia'],['mount-kalaga','Mount Kalaga'],['night','Night drive'],
];
const phoneShell = {overlay:false, launchFrom:null, wake:null, battery:null, device:null, nav:null};
const phoneDesktop = () => !mobileNavigation.matches;
// Until the player chooses, the phone starts open only where it leaves room for the map.
const phonePinned = () => { const choice = shellPrefs().phone; return choice === 'auto' ? innerWidth >= 1280 : choice === 'open'; };
const phoneOpen = () => phoneDesktop() && (route?.view === 'discover' ? phonePinned() : phoneShell.overlay);

function phoneTap(ms = 8) {
  if (shellPrefs().haptics && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate?.(ms); } catch { /* Vibration is optional. */ }
}
function phoneWallpaper() {
  const choice = shellPrefs().wallpaper;
  return phoneWallpapers.some(([id]) => id === choice) ? choice : 'vice-city';
}
function phoneDock() {
  const dock = shellPrefs().dock;
  const valid = (Array.isArray(dock) ? dock : []).filter(id => phoneAppById.has(id)).slice(0, 4);
  return valid.length ? valid : shellDefaults.dock;
}
function phoneTime() {
  const now = new Date();
  return {clock: now.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}),
    date: now.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})};
}
function phoneStatusMarkup() {
  const {clock} = phoneTime(), battery = phoneShell.battery;
  const level = battery ? Math.round(battery.level * 100) : null;
  return '<div class="phone-status"><time data-phone-clock>'+clock+'</time><span class="phone-carrier">Leonida Life</span>' +
    '<span class="phone-status-icons"><span data-phone-network title="'+(navigator.onLine ? 'Online' : 'Offline: saved content only')+'">'+phoneGlyph(navigator.onLine ? 'signal' : 'offline')+'</span>' +
    (level === null ? '' : '<span class="phone-battery" title="Device battery '+level+'%"><i style="width:'+level+'%"></i></span>') + '</span></div>';
}
function phoneAppIcon(app, extra = '') {
  const current = phoneAppForRoute()?.id === app.id && route?.view !== 'phone';
  // A count, "New" or an in-progress dot from app-progress.js: drawn on the icon, read out after the name.
  const badge = typeof phoneAppBadge === 'function' ? phoneAppBadge(app) : null;
  return '<a class="phone-app'+extra+'" href="'+esc(app.route)+'" data-action="phone-launch" data-id="'+app.id+'" style="--a:'+app.palette[0]+';--b:'+app.palette[1]+'"' +
    (current ? ' aria-current="page"' : '')+' title="'+esc(app.description)+'"><span class="phone-icon">'+phoneGlyph(app.icon) +
    (app.flag ? '<b class="phone-flag">'+esc(app.flag)+'</b>' : '')+(badge ? badge.mark : '')+'</span><span class="phone-label">'+esc(app.name)+'</span>' +
    (badge ? '<span class="sr-only">, '+esc(badge.text)+'</span>' : '')+'</a>';
}
function phoneFoundSummary() {
  const total = discoveryRecords().rows.length, found = new Set(state.discoveryFound || []).size;
  return {total, found, share: total ? found / total : 0};
}
function phoneHomeMarkup() {
  const {clock, date} = phoneTime(), progress = phoneFoundSummary(), memory = mapMemory()?.view;
  const world = discoveryWorld, x = memory ? (memory.x - world.x) / world.w : .5, y = memory ? (memory.y - world.y) / world.h : .5;
  const pages = [...new Set(phoneApps.map(app => app.page))].sort().map(page => phoneApps.filter(app => app.page === page));
  return '<div class="phone-home" data-wallpaper="'+phoneWallpaper()+'">' +
    '<div class="phone-wall" aria-hidden="true"></div>' +
    '<header class="phone-greet"><p data-phone-date>'+esc(date)+'</p><p class="phone-clock" data-phone-clock>'+clock+'</p></header>' +
    '<button type="button" class="phone-searchbar" data-action="search">'+phoneGlyph('search')+'<span>Search Leonida</span><kbd>Ctrl K</kbd></button>' +
    '<a class="phone-map-widget" href="#discover" data-action="phone-map" aria-label="Open the map. '+progress.found+' of '+progress.total.toLocaleString('en-GB')+' locations found.">' +
    '<span class="phone-map-art" aria-hidden="true" style="background-position:'+(x * 100).toFixed(1)+'% '+(y * 100).toFixed(1)+'%"><i></i></span>' +
    '<span class="phone-map-copy"><small>Map</small><strong>'+(memory ? 'Pick up where you left off' : 'Explore Leonida')+'</strong>' +
    '<span class="phone-meter"><i style="width:'+Math.max(1.5, progress.share * 100).toFixed(1)+'%"></i></span>' +
    '<em>'+progress.found.toLocaleString('en-GB')+' of '+progress.total.toLocaleString('en-GB')+' locations found</em></span>' +
    '<span class="phone-map-go" aria-hidden="true">'+phoneGlyph('expand')+'</span></a>' +
    (typeof phoneReminderStrip === 'function' ? phoneReminderStrip() : '') +
    '<div class="phone-pages" tabindex="-1">' + pages.map((apps, index) =>
      '<section class="phone-grid" aria-label="'+(index ? 'More apps' : 'Apps')+'">'+apps.map(app => phoneAppIcon(app)).join('')+'</section>').join('') + '</div>' +
    '<div class="phone-dots" role="tablist" aria-label="App pages">'+pages.map((_, index) =>
      '<button type="button" role="tab" data-phone-page="'+index+'" aria-selected="'+(index === 0)+'" aria-label="App page '+(index + 1)+'"></button>').join('')+'</div>' +
    '<nav class="phone-dock" aria-label="Pinned apps">'+phoneDock().map(id => phoneAppIcon(phoneAppById.get(id), ' in-dock')).join('')+'</nav></div>';
}
function wirePhoneHome(root) {
  const pages = root.querySelector('.phone-pages'), dots = [...root.querySelectorAll('[data-phone-page]')];
  if (!pages) return;
  pages.addEventListener('scroll', () => {
    const index = Math.round(pages.scrollLeft / Math.max(1, pages.clientWidth));
    dots.forEach((dot, i) => dot.setAttribute('aria-selected', String(i === index)));
  }, {passive:true});
  for (const dot of dots) dot.addEventListener('click', () =>
    pages.scrollTo({left: pages.clientWidth * Number(dot.dataset.phonePage), behavior: reduced.matches ? 'auto' : 'smooth'}));
  // A swipe up on the map card expands it, like pulling a card to full screen.
  const widget = root.querySelector('.phone-map-widget');
  let startY = null;
  widget.addEventListener('pointerdown', event => { startY = event.clientY; });
  widget.addEventListener('pointerup', event => {
    if (startY !== null && startY - event.clientY > 36) { event.preventDefault(); phoneGoMap(); }
    startY = null;
  });
}
function renderPhoneHome() {
  main.innerHTML = '<section class="phone-home-view" aria-label="Phone home screen"><h1 class="sr-only">Leonida Life</h1>'+phoneHomeMarkup()+'</section>';
  wirePhoneHome(main);
}

// The top bar. On a phone it is the status bar (home) or an app bar; on wide screens a slim title bar.
const shellBaseTitle = document.title;
// Every content screen ends with the unofficial line. The home screen, the map and the opening are fixed layouts with
// no page to end; the opening, Settings and About carry the notice for those. Screens redraw #main themselves, so the
// line is put back whenever it goes missing.
const shellNoticeViews = new Set(['phone', 'discover', 'welcome', 'atlas']);
function shellNotice() {
  const wanted = route && !shellNoticeViews.has(route.view), found = main.querySelector(':scope > .shell-notice');
  if (!wanted) { found?.remove(); return; }
  if (found && found === main.lastElementChild) return;
  const note = found || Object.assign(document.createElement('p'), {className:'shell-notice',
    textContent:'Leonida Life is an unofficial fan-made companion. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive.'});
  main.append(note);
}
let shellNoticeWatch = null; // started on the first header draw: #main is declared in a later file

function renderShellHeader() {
  const bar = document.querySelector('#topbar'), view = route.view, app = phoneAppForRoute();
  const chip = app ? '<span class="shell-chip" style="--a:'+app.palette[0]+';--b:'+app.palette[1]+'">'+phoneGlyph(app.icon)+'</span>' : '';
  const title = view === 'phone' ? 'Home' : app?.name || {welcome:'Welcome'}[view] || 'Leonida Life';
  // The browser tab, history and bookmarks name the screen (the map and the opening keep the plain title).
  document.title = view === 'welcome' || view === 'discover' && !mobileNavigation.matches || title === 'Leonida Life' ? shellBaseTitle : title+' · Leonida Life';
  bar.className = 'topbar shell-bar';
  shellNoticeWatch ||= (watch => (watch.observe(main, {childList:true}), watch))(new MutationObserver(shellNotice));
  shellNotice();
  if (phoneDesktop()) {
    bar.innerHTML = '<a class="shell-brand" href="#discover" data-action="phone-home" title="Home (H)"><img src="life/assets/leonida-life.svg" alt="Leonida Life home"></a>' +
      '<div class="shell-crumb">'+(view === 'discover' ? '' : '<button type="button" class="shell-round" data-action="phone-back" aria-label="Back">'+phoneGlyph('back')+'</button>') +
      chip+'<strong>'+esc(title)+'</strong></div>' +
      '<div class="shell-actions"><button type="button" class="shell-search" data-action="search">'+phoneGlyph('search')+'<span>Search</span><kbd>Ctrl K</kbd></button>' +
      '<button type="button" class="shell-round" data-action="phone-map" aria-label="Map (M)" title="Map (M)"'+(view === 'discover' ? ' aria-current="page"' : '')+'>'+phoneGlyph('map')+'</button>' +
      '<button type="button" class="shell-round shell-phone-toggle" data-action="phone-toggle" aria-label="Phone (P)" title="Phone (P)" aria-pressed="'+phoneOpen()+'">'+phoneGlyph('phone')+'</button></div>';
  } else if (view === 'phone') {
    bar.innerHTML = phoneStatusMarkup();
  } else {
    bar.innerHTML = '<button type="button" class="shell-round" data-action="phone-back" aria-label="Back">'+phoneGlyph('back')+'</button>' +
      '<div class="shell-crumb">'+chip+'<strong>'+esc(title)+'</strong></div>' +
      '<button type="button" class="shell-round" data-action="search" aria-label="Search">'+phoneGlyph('search')+'</button>';
  }
  document.body.dataset.view = view;
  document.body.dataset.shell = 'phone';
  syncPhoneShell();
}
function syncPhoneShell() {
  if (!phoneShell.nav) return;
  const view = route?.view, open = phoneOpen();
  document.body.dataset.phone = open ? 'open' : 'closed';
  document.body.dataset.form = phoneDesktop() ? 'desktop' : 'phone';
  for (const button of phoneShell.nav.querySelectorAll('[data-nav]')) {
    // There is nowhere to go back to from the home screen.
    if (button.dataset.nav === 'back') button.hidden = view === 'phone';
    const current = button.dataset.nav === (view === 'phone' ? 'home' : view === 'discover' ? 'map' : '');
    if (current) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  }
  const device = phoneShell.device;
  device.inert = !open;
  device.setAttribute('aria-hidden', String(!open));
  // Redraw when the device is opened over a different page, or after a save changed its counts.
  if (open && (!device.querySelector('.phone-home') || phoneShell.deviceStale || phoneShell.deviceHash !== location.hash)) drawPhoneDevice();
  document.querySelector('.shell-phone-toggle')?.setAttribute('aria-pressed', String(open));
  window.dispatchEvent(new CustomEvent('leonida:shell'));
}
function drawPhoneDevice() {
  const screen = phoneShell.device.querySelector('.phone-screen');
  screen.innerHTML = phoneStatusMarkup() + phoneHomeMarkup();
  wirePhoneHome(screen);
  phoneShell.deviceStale = false;
  phoneShell.deviceHash = location.hash;
}
function refreshPhoneHome() {
  if (route?.view === 'phone' && !phoneDesktop()) renderPhoneHome();
  if (phoneShell.device?.querySelector('.phone-home')) drawPhoneDevice();
}
function setPhoneOpen(open) {
  if (!phoneDesktop()) return;
  if (route?.view === 'discover') setShellPref('phone', open ? 'open' : 'closed');
  else phoneShell.overlay = open;
  syncPhoneShell();
  if (open) phoneShell.device.querySelector('.phone-app')?.focus({preventScroll:true});
}
function phoneGoMap() {
  const memory = mapMemory();
  if (route?.view === 'discover') { if (!phoneDesktop()) return; return; }
  state.intro = true;
  navigate(memory?.hash?.startsWith('#discover') ? memory.hash : '#discover', false, memory?.view ? {discovery: memory.view} : {});
}
function phoneGoHome() {
  state.intro = true;
  if (phoneDesktop()) {
    if (route?.view === 'discover') setPhoneOpen(true);
    else { setShellPref('phone', 'open'); phoneGoMap(); }
  } else if (route?.view !== 'phone') navigate('#phone');
}
function phoneBack() {
  if (utilityDialog.open) return closeUtility();
  if (history.state?.depth > 0 || (history.state === null && history.length > 1)) history.back();
  else if (phoneDesktop()) phoneGoMap();
  else navigate('#phone', true);
}
function phoneLaunch(link, id) {
  const app = phoneAppById.get(id);
  if (!app) return;
  phoneTap();
  if (app.action === 'search') return openUtility('search');
  const box = link.querySelector('.phone-icon')?.getBoundingClientRect();
  phoneShell.launchFrom = box ? [box.left + box.width / 2, box.top + box.height / 2] : null;
  state.intro = true;
  if (phoneDesktop() && route?.view !== 'discover') phoneShell.overlay = false;
  if (app.id === 'map') { if (route?.view === 'discover') setPhoneOpen(false); else phoneGoMap(); return; }
  if (location.hash === app.route) { syncPhoneShell(); return; }
  navigate(app.route);
}
// Apps open from their icon: the incoming screen grows out of the point that was tapped.
function phoneRevealApp(node) {
  const from = phoneShell.launchFrom;
  phoneShell.launchFrom = null;
  if (!from || !node || reduced.matches || !node.animate) return false;
  const box = node.getBoundingClientRect();
  node.animate([{opacity:0, transform:'scale(.82)', transformOrigin:(from[0] - box.left)+'px '+(from[1] - box.top)+'px'},
    {opacity:1, transform:'none', transformOrigin:(from[0] - box.left)+'px '+(from[1] - box.top)+'px'}],
    {duration:300, easing:'cubic-bezier(.2,.85,.25,1)'});
  return true;
}

async function phoneWakeLock() {
  const wanted = shellPrefs().wake && 'wakeLock' in navigator && !document.hidden;
  try {
    if (wanted && !phoneShell.wake) {
      phoneShell.wake = await navigator.wakeLock.request('screen');
      phoneShell.wake.addEventListener('release', () => { phoneShell.wake = null; });
    } else if (!wanted && phoneShell.wake) { await phoneShell.wake.release(); phoneShell.wake = null; }
  } catch { phoneShell.wake = null; /* Refused, for example in battery saver. */ }
}

function mountPhoneShell() {
  const nav = phoneShell.nav = document.createElement('nav');
  nav.id = 'phone-nav';
  nav.setAttribute('aria-label', 'Phone navigation');
  nav.innerHTML = [['back','Back','back','phone-back'],['home','Home','home','phone-home'],['map','Map','map','phone-map'],['search','Search','search','search']]
    .map(([key, label, glyph, act]) => '<button type="button" data-nav="'+key+'" data-action="'+act+'">'+phoneGlyph(glyph)+'<span>'+label+'</span></button>').join('');
  const device = phoneShell.device = document.createElement('aside');
  device.id = 'phone-device';
  device.setAttribute('aria-label', 'Phone');
  device.innerHTML = '<div class="phone-body"><span class="phone-island" aria-hidden="true"></span><div class="phone-screen"></div>' +
    '<button type="button" class="phone-homebar" data-action="phone-toggle" aria-label="Put the phone away (P)"></button></div>';
  document.body.append(nav, device);

  mobileNavigation.addEventListener('change', () => {
    if (!route) return;
    phoneShell.overlay = false;
    // The launcher is a screen of its own on a phone and a device over the map on wide screens.
    if (phoneDesktop() && route.view === 'phone') { setShellPref('phone', 'open'); navigate('#discover', true); return; }
    renderShellHeader();
  });
  // A save (a find ticked on the map, say) changes the device's counts: redraw it now if it is open and
  // not being used, otherwise the next time it is shown.
  document.addEventListener('life-saved', () => {
    phoneShell.deviceStale = true;
    if (phoneDesktop() && phoneOpen() && !phoneShell.device.contains(document.activeElement)) drawPhoneDevice();
  });
  window.addEventListener('leonida:prefs', event => {
    if (['wallpaper','dock'].includes(event.detail.key)) refreshPhoneHome();
    if (event.detail.key === 'wake') phoneWakeLock();
  });
  document.addEventListener('visibilitychange', phoneWakeLock);
  for (const type of ['online','offline']) window.addEventListener(type, () => {
    for (const node of document.querySelectorAll('[data-phone-network]')) {
      node.innerHTML = phoneGlyph(navigator.onLine ? 'signal' : 'offline');
      node.title = navigator.onLine ? 'Online' : 'Offline: saved content only';
    }
    if (!navigator.onLine) notifyUser('You are offline. Saved content still works.');
  });
  setInterval(() => {
    const {clock, date} = phoneTime();
    for (const node of document.querySelectorAll('[data-phone-clock]')) if (node.textContent !== clock) node.textContent = clock;
    for (const node of document.querySelectorAll('[data-phone-date]')) if (node.textContent !== date) node.textContent = date;
  }, 15000);
  navigator.getBattery?.().then(battery => {
    phoneShell.battery = battery;
    const update = () => { if (route?.view === 'phone' && !phoneDesktop()) renderShellHeader(); };
    battery.addEventListener('levelchange', update);
    update();
  }).catch(() => {});
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    // Typing fields keep their keys; a ticked checkbox, a radio or a slider does not need P, M or H.
    if (event.target.matches?.('input:not([type=checkbox],[type=radio],[type=range]),select,textarea,[contenteditable=true]')) return;
    const key = event.key.toLowerCase();
    if (key === 'p' && phoneDesktop()) { event.preventDefault(); setPhoneOpen(!phoneOpen()); }
    else if (key === 'm') { event.preventDefault(); phoneGoMap(); }
    else if (key === 'h') { event.preventDefault(); phoneGoHome(); }
    else if (key === 'escape' && phoneDesktop() && phoneOpen() && route?.view !== 'discover') { event.preventDefault(); setPhoneOpen(false); }
  });
  phoneWakeLock();
}

const phoneActions = {
  'phone-launch': phoneLaunch,
  'phone-home': () => { phoneTap(); phoneGoHome(); },
  'phone-map': () => { phoneTap(); if (phoneDesktop() && route?.view === 'discover') setPhoneOpen(false); else phoneGoMap(); },
  'phone-back': () => { phoneTap(); phoneBack(); },
  'phone-toggle': () => { phoneTap(); setPhoneOpen(!phoneOpen()); },
};
