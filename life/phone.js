// The in-game phone: status bar, launcher, dock and the navigation chrome around every app.
// Phones and small tablets become the phone (no drawn bezel). Larger screens get a
// phone device that slides over the map, toggled with P and remembered between visits.
const phoneShell = {overlay:false, launchFrom:null, wake:null, battery:null, device:null, nav:null};
const phoneDesktop = () => !mobileNavigation.matches;
// Until the player chooses, the phone starts open only where it leaves room for the map.
const phonePinned = () => { const choice = shellPrefs().phone; return choice === 'auto' ? innerWidth >= 1280 : choice === 'open'; };
const phoneOpen = () => phoneDesktop() && (route?.view === 'discover' ? phonePinned() : phoneShell.overlay);

// The Android app holds no VIBRATE permission, so navigator.vibrate() does nothing there. Its wrapper offers
// LeonidaFiles.haptic() instead (GuideActivity.java): no argument, one short system touch feedback, no permission.
// Where that exists it is used; everywhere else the browser's vibration is. Settings shows the switch if either exists.
const phoneHapticBridge = () => typeof window.LeonidaFiles?.haptic === 'function';
function phoneTap(ms = 8) {
  if (!shellPrefs().haptics || navigator.userActivation?.hasBeenActive === false) return;
  try { if (phoneHapticBridge()) window.LeonidaFiles.haptic(); else navigator.vibrate?.(ms); } catch { /* Vibration is optional. */ }
}
// The text zoom factor for the launcher's chrome (--sh-unzoom) is measured by applyPhoneTextZoom() in life/arrival.js,
// which the opening needs too and which is the one file the hosted instant shell also carries.
function phoneDock() {
  if (!classicPhonePages()) return phonePinLayout().dock.filter(Boolean);
  // Search was an app until 2.5 and is in many saved docks. Intel, which answers questions, takes its place.
  const dock = shellPrefs().dock, saved = (Array.isArray(dock) ? dock : []).map(id => id === 'search' ? 'dispatch' : id);
  const valid = [...new Set(saved)].filter(id => phoneAppById.has(id)).slice(0, 4);
  return valid.length ? valid : shellDefaults.dock;
}
// "Show app names" in Settings: smaller discs with each app's name under it, in place of the one name line.
// A device preference (appNames in leonida.shell.v1); only a stored true turns it on. The launcher carries it as
// data-names on .phone-home, which phone.css and wirePhoneNames() both read.
const phoneNamesOn = () => shellPrefs().appNames === true;
// "Icon shape" in Settings: the outline of every app disc (launcher, dock, hub heroes, the bar chip, reminder rows).
// A device preference (iconShape in leonida.shell.v1); anything but these three is the circle. It is carried as
// data-icon-shape on <html>, set before the first screen is drawn, and phone.css turns it into --disc-radius.
const phoneIconShapes = [['circle','Circle'],['rounded','Rounded square'],['square','Square']];
function phoneIconShape() {
  const choice = shellPrefs().iconShape;
  return phoneIconShapes.some(([id]) => id === choice) ? choice : 'circle';
}
function applyPhoneIconShape() { document.documentElement.dataset.iconShape = phoneIconShape(); }
const phoneAppearances = [['midnight','Midnight'],['daylight','Daylight'],['auto','Automatic']];
function phoneAppearance() {
  const id = shellPrefs().appearance;
  return phoneAppearances.some(([key]) => id === key) ? id : 'midnight';
}
function applyPhoneAppearance() {
  const choice = phoneAppearance();
  document.documentElement.dataset.appearance = choice === 'auto'
    ? (matchMedia('(prefers-color-scheme: light)').matches ? 'daylight' : 'midnight') : choice;
}
function phoneTime() {
  const now = new Date();
  return {clock: now.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}),
    date: now.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})};
}
// The middle of a phone's status bar is where the home screen says what the app is: the home screen is a fixed layout
// with no page to end, so the unofficial line of the content screens (shellNotice) has no place there. Sighted users get
// the short form; a screen reader gets the rest of the sentence. The desktop device has its camera island there and shows
// no carrier: it stands over the map or a content screen, and both carry the line.
function phoneStatusMarkup() {
  const {clock} = phoneTime(), battery = phoneShell.battery;
  const level = battery ? Math.round(battery.level * 100) : null;
  const native = !phoneDesktop() && !!window.LeonidaFiles;
  return '<div class="phone-status'+(native?' native-status':'')+'">'+
    (native?'<strong>Leonida Life</strong>':'<time data-phone-clock>'+clock+'</time>')+
    '<span class="phone-carrier">Unofficial fan app<span class="sr-only">. Not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive.</span></span>' +
    '<span class="phone-status-icons"><span data-phone-network'+(native && navigator.onLine?' hidden':'')+' title="'+(navigator.onLine ? 'Online' : 'Offline: saved content only')+'">'+phoneGlyph(navigator.onLine ? 'signal' : 'offline')+'</span>' +
    (level === null || native ? '' : '<span class="phone-battery" title="Device battery '+level+'%"><i style="width:'+level+'%"></i></span>') + '</span></div>';
}
function phoneAppIcon(app, extra = '', addHome = false) {
  const current = phoneAppForRoute()?.id === app.id && route?.view !== 'phone';
  // A count, "New" or an in-progress dot from app-progress.js: drawn on the icon, read out after the name.
  const badge = typeof phoneAppBadge === 'function' ? phoneAppBadge(app) : null;
  // No caption is drawn: .phone-label is the link's name, and wirePhoneNames() shows it in .phone-name. A flag or a badge
  // is said after the name, so the link carries the whole name itself ("Online, preview", "100%, new"): read from its
  // parts it came out as "Preview Online" and "100% , new".
  const said = [app.name, ...(app.flag ? [app.flag.toLowerCase()] : []), ...(badge ? [badge.text] : [])];
  const tag = addHome ? 'button' : 'a';
  const action = addHome ? 'type="button" aria-label="'+esc('Add '+app.name+' to Home')+'"' :
    'href="'+esc(app.route)+'" data-action="phone-launch"'+(said.length > 1 ? ' aria-label="'+esc(said.join(', '))+'"' : '')+
    (current ? ' aria-current="page"' : '');
  return '<'+tag+' class="phone-app'+extra+'" '+action+' data-id="'+app.id+'" draggable="false" style="'+appPaint(app)+'"' +
    ' title="'+esc(app.description)+'"><span class="phone-icon">'+phoneGlyph(app.icon) +
    (app.flag ? '<b class="phone-flag">'+esc(app.flag)+'</b>' : '')+(badge ? badge.mark : '')+'</span><span class="phone-label">'+esc(app.name)+'</span>' +
    (badge ? '<span class="sr-only">, '+esc(badge.text)+'</span>' : '')+'</'+tag+'>';
}
function phoneFoundSummary() {
  const visible = uniqueDiscoveryPlaces(discoveryRows()), visited = discoveryFinds();
  const total = visible.length, found = visible.reduce((sum, row) => sum + Number(visited.has(row.id)), 0);
  return {total, found, share: total ? found / total : 0};
}
function phoneGridOrder() {
  const saved = shellPrefs().gridOrder;
  const defaults = [...phoneApps].sort((a,b) => a.page - b.page).map(app => app.id);
  if (!Array.isArray(saved)) return defaults;
  return [...new Set([...saved.filter(id => phoneAppById.has(id)), ...defaults])];
}
const classicPhonePages = () => shellPrefs().classicPages === true;
function classicPhoneGrid() {
  const ordered = phoneGridOrder().map(id => phoneAppById.get(id));
  const pages = Array.from({length:Math.ceil(ordered.length / 16)}, (_, i) => ordered.slice(i * 16, (i+1) * 16));
  return '<div class="phone-pages" tabindex="-1">' + pages.map((apps, index) =>
    '<section class="phone-grid" aria-label="'+(index ? 'More apps' : 'Apps')+'">'+apps.map(app => phoneAppIcon(app)).join('')+'</section>').join('') + '</div>' +
    '<div class="phone-dots" role="tablist" aria-label="App pages">'+pages.map((_, index) =>
      '<button type="button" role="tab" data-phone-page="'+index+'" aria-selected="'+(index === 0)+'" aria-label="App page '+(index + 1)+'"></button>').join('')+'</div>' +
    '<p class="phone-name" aria-hidden="true"'+(shellPrefs().iconHold === true ? '' : ' data-hint="Hold an icon to see its name"')+'></p>';
}
function compactPhoneTools() {
  return '<div class="phone-tools">'+[['lens','Scan with Lens'],['dispatch','Ask Intel']].map(([id,label]) => {
    const app = phoneAppById.get(id);
    return '<a data-action="phone-launch" data-id="'+id+'" href="'+esc(app.route)+'" style="'+appPaint(app)+'">'+
      phoneGlyph(app.icon)+'<span>'+label+'</span></a>';
  }).join('')+'</div>'+phonePinRow('home')+'<div class="phone-app-actions">'+
    '<button class="phone-apps-button" type="button" data-action="phone-apps" aria-haspopup="dialog"><span class="phone-up" aria-hidden="true">⌃</span> All apps</button>'+
    (phonePinLayout().home.includes(null) ? '<button class="phone-add-app" type="button" data-action="phone-add" aria-haspopup="dialog" aria-label="Add app to Home"><span aria-hidden="true"></span>Add app</button>' : '')+
    '</div>';
}
function phoneDrawerContent(addHome = false) {
  const layout = phonePinLayout();
  const sorted = phoneApps.filter(app => !addHome || (!phonePinSource(layout,app.id) && !['lens','dispatch'].includes(app.id)))
    .sort((a,b) => a.name.localeCompare(b.name,'en-GB',{numeric:true}));
  return '<label class="search-box">'+phoneGlyph('search')+
    '<input type="search" data-app-filter aria-label="Find an app" placeholder="Find an app" maxlength="100" autocomplete="off"></label>'+
    (addHome ? '<p class="phone-add-hint">Choose an app to pin above All apps.</p>' :
      '<div class="phone-drawer-tools"><select data-app-group aria-label="Filter apps by group">'+
      '<option value="">All apps A–Z</option><option value="pinned">Pinned</option><option value="recent">Recent</option>'+
      [...new Set(sorted.map(app => app.category))].sort().map(name=>'<option value="group:'+esc(name)+'">'+esc(name)+'</option>').join('')+
      '</select><button type="button" data-pin-arrange aria-pressed="false">Arrange apps</button></div>')+
    '<div class="phone-drawer-grid">'+sorted.map(app => phoneAppIcon(app,'',addHome)).join('')+'</div>'+
    '<p class="phone-drawer-empty" role="status" hidden>No matching apps.</p>';
}
function wirePhoneDrawer(addHome = false) {
  wirePhonePinDrawer(addHome);
  const input = utilityDialog.querySelector('[data-app-filter]');
  const grid = utilityDialog.querySelector('.phone-drawer-grid');
  const links = [...grid.querySelectorAll('.phone-app')];
  const empty = utilityDialog.querySelector('.phone-drawer-empty');
  const groups = utilityDialog.querySelector('[data-app-group]');
  function filter(event) {
    const query = input.value.trim().toLocaleLowerCase();
    const selected = groups?.value || '';
    const memory = selected === 'recent' ? youMemory() : null;
    const recent = new Map(memory && !memory.off ? memory.seen
      .filter(([key]) => key.startsWith('app/') && phoneAppById.has(key.slice(4)))
      .map(([key,,time]) => [key.slice(4),time]) : []);
    if (event.target === groups) {
      links.sort((a,b) => selected==='recent'
        ? (recent.get(b.dataset.id)||0) - (recent.get(a.dataset.id)||0)
        : phoneAppById.get(a.dataset.id).name.localeCompare(phoneAppById.get(b.dataset.id).name,'en-GB',{numeric:true}));
      grid.append(...links);
    }
    const layout = phonePinLayout();
    for (const link of links) {
      const app = phoneAppById.get(link.dataset.id);
      const shown = !selected || selected === 'group:'+app.category ||
        (selected === 'pinned' && phonePinSource(layout, app.id)) ||
        (selected === 'recent' && recent.has(app.id));
      const alias = app.aliases?.split('|').some(term=>term.startsWith(query));
      link.hidden = !shown || !(alias || app.name.toLocaleLowerCase().includes(query));
    }
    empty.textContent = selected === 'recent' && !recent.size
      ? (memory.off ? 'Recent apps are off in For you.' : 'Apps you open will appear here.') : 'No matching apps.';
    empty.hidden = links.some(link => !link.hidden);
    grid.scrollTop = 0;
  }
  input.addEventListener('input', filter);
  groups?.addEventListener('change', filter);
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      const query = input.value.trim().toLocaleLowerCase();
      const exact = links.find(link => !link.hidden && phoneAppById.get(link.dataset.id).name.toLocaleLowerCase() === query);
      if (!exact) return;
      event.preventDefault();
      exact.click();
      return;
    }
    const first = links.find(link => !link.hidden);
    if (!first || event.key !== 'ArrowDown') return;
    event.preventDefault();
    first.focus();
  });
  grid.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
    const visible = links.filter(link => !link.hidden), at = visible.indexOf(document.activeElement);
    if (at < 0) return;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next = {ArrowLeft:at-1,ArrowRight:at+1,ArrowUp:at-columns,ArrowDown:at+columns,Home:0,End:visible.length-1};
    event.preventDefault();
    visible[Math.max(0,Math.min(visible.length-1,next[event.key]))].focus();
  });
}
function phoneHomeMarkup() {
  const {clock, date} = phoneTime(), progress = phoneFoundSummary(), memory = mapMemory()?.view;
  const world = discoveryWorld, x = memory ? (memory.x - world.x) / world.w : .5, y = memory ? (memory.y - world.y) / world.h : .5;
  const classic = classicPhonePages();
  const wallpaper = phoneWallpaper();
  const journey = !classic && typeof journeyHomeCard==='function' && journeyHomeCard();
  return '<div class="phone-home" data-layout="'+(classic ? 'classic' : 'compact')+'" data-wallpaper="'+wallpaper+'"'+(phoneNamesOn() ? ' data-names' : '')+'>' +
    '<div class="phone-wall" style="background-image:'+phoneWallpaperImage(wallpaper)+'" aria-hidden="true"></div>' +
    '<header class="phone-greet"><p data-phone-date>'+esc(date)+'</p><p class="phone-clock" data-phone-clock>'+clock+'</p></header>' +
    // One search on each screen: this bar on a phone's home screen, the button in the top bar everywhere else.
    (phoneDesktop() ? '' : '<button type="button" class="phone-searchbar" data-action="search">'+phoneGlyph('search')+'<span>Search or ask a question</span></button>') +
    (journey || '<a class="phone-map-widget" href="#discover" data-action="phone-map" draggable="false" aria-label="Open the map. '+progress.found+' of '+progress.total.toLocaleString('en-GB')+' locations found.">' +
    '<span class="phone-map-art" aria-hidden="true" style="background-position:'+(x * 100).toFixed(1)+'% '+(y * 100).toFixed(1)+'%"><i></i></span>' +
    '<span class="phone-map-copy"><small>Map</small><strong>'+(memory ? 'Pick up where you left off' : 'Explore Leonida')+'</strong>' +
    '<span class="phone-meter"><i style="width:'+Math.max(1.5, progress.share * 100).toFixed(1)+'%"></i></span>' +
    '<em>'+progress.found.toLocaleString('en-GB')+' of '+progress.total.toLocaleString('en-GB')+' locations found</em></span>' +
    '<span class="phone-map-go" aria-hidden="true">'+phoneGlyph('expand')+'</span></a>') +
    // The one-time "How far are you?" card (app-story.js) stands where the reminder would until it is answered or put away.
    (typeof storyAsking === 'function' && storyAsking() ? storyAskCard() : phoneReminderStrip() || youStrip()) +
    (classic ? classicPhoneGrid() : compactPhoneTools()) +
    (classic ? '<nav class="phone-dock" aria-label="Pinned apps">'+phoneDock().map(id => phoneAppIcon(phoneAppById.get(id), ' in-dock')).join('')+'</nav>' : phonePinRow('dock'))+'</div>';
}
// The icons carry no captions. As on the phone in the game, one app at a time is highlighted and its name is shown in
// one place (.phone-name, above the dock). An app is highlighted while the mouse is on it or the keyboard is. On a touch
// screen a tap opens the app and shows nothing; a press held for 450ms rings the icon, shows its name and does not open
// the app, so nobody has to open an app to learn what it is. The ring and the name appear only when the hold has taken,
// which is the sign that letting go is safe; they clear two seconds after the finger lifts.
// With nothing highlighted the line names the app that is open, if the launcher is over one.
// Device note in leonida.shell.v1: iconHold (true once a hold has been made here; the hint is then no longer shown).
// With "Show app names" on (data-names on the launcher) every icon in the grid has its caption, the name line is not
// drawn and a hold is nothing special: no ring, no hint used up, and the click that may follow it is left alone.
// Android does not send that click: about half a second into a press it sends contextmenu instead, and lifting the
// finger then ends in pointerup and nothing more (seen in the Android app on an emulator). So with names on, a touch
// that got a contextmenu on an icon opens that icon when it lifts while still on it. The browser's own click is given
// 80ms to arrive first: where one does come it opens the app as usual and nothing is added, so the app opens once.
// A hold also offers every name at once: the "Show app names" switch in Settings, from where the player is. Undo puts it
// back. It is offered on the first three holds on this device only (namesOffered in leonida.shell.v1), for four seconds,
// and it goes as soon as the player moves to another screen, where it would make no sense. Both notices sit at the top
// of the screen (.toast.is-top), over the clock: at the bottom they would lie over the dock and take its taps.
function offerAllNames() {
  const offered = Number(shellPrefs().namesOffered) || 0;
  if (offered >= 3) return;
  setShellPref('namesOffered', offered + 1);
  const ask = 'Show names under every icon?';
  notifyUser(ask, () => {
    setShellPref('appNames', true);
    notifyUser('App names are on. Turn them off in Settings.', () => setShellPref('appNames', false));
    document.querySelector('#toast')?.classList.add('is-top');
  }, 'Show names', 4000);
  document.querySelector('#toast')?.classList.add('is-top');
  addEventListener('hashchange', () => {
    const toast = document.querySelector('#toast');
    if (toast?.querySelector('span').textContent === ask) toast.hidden = true;
  }, {once: true});
}
function wirePhoneNames(home) {
  const line = home.querySelector('.phone-name');
  let held = null, timer = 0, fade = 0, touch = false, pressed = null, waiting = null, down = null, downId = -1;
  const noHover = matchMedia('(hover:none)');
  const appOf = event => event.target.closest?.('.phone-app');
  const light = app => {
    if (app) clearTimeout(fade);
    for (const lit of home.querySelectorAll('.phone-app[data-lit]')) if (lit !== app) lit.removeAttribute('data-lit');
    app?.setAttribute('data-lit', '');
    home.toggleAttribute('data-lit-on', Boolean(app));
    // Where nothing can hover and no hold has been made yet, the line is left empty at rest so that the hint shows.
    const open = line.hasAttribute('data-hint') && noHover.matches ? null : home.querySelector('.phone-app[aria-current=page]');
    line.textContent = (app || open)?.querySelector('.phone-label').textContent || '';
  };
  // At rest the highlight goes back to the app the keyboard is on, if there is one.
  const rest = () => { const at = document.activeElement; light(home.contains(at) && at.matches('.phone-app:focus-visible') ? at : null); };
  home.addEventListener('pointerover', event => { const app = event.pointerType === 'mouse' && appOf(event); if (app) light(app); });
  home.addEventListener('pointerout', event => { if (event.pointerType === 'mouse' && appOf(event) && !appOf(event).contains(event.relatedTarget)) rest(); });
  // Only the keyboard's focus highlights: the launcher is also focused by script when it opens, and by a tap.
  home.addEventListener('focusin', event => { const app = appOf(event); if (app?.matches(':focus-visible')) light(app); });
  // Focus leaving the highlighted icon ends its highlight; focus leaving some other icon (a held one keeps its name) does not.
  home.addEventListener('focusout', event => { if (appOf(event)?.hasAttribute('data-lit')) rest(); });
  home.addEventListener('pointerdown', event => {
    const app = appOf(event);
    clearTimeout(timer); clearTimeout(fade);
    held = pressed = null;
    touch = event.pointerType !== 'mouse';
    // The icon a finger is on, and which pointer it is: a long press counts only while that finger is still down.
    down = touch ? app : null; downId = event.pointerId;
    if (!touch) { if (app) light(app); return; }
    light(null);
    if (app && !home.hasAttribute('data-names')) timer = setTimeout(() => {
      held = app; light(app); phoneTap(12);
      if (line.hasAttribute('data-hint')) { line.removeAttribute('data-hint'); setShellPref('iconHold', true); }
      offerAllNames();
    }, 450);
  });
  // After a hold the click that follows is swallowed (below). Where no click follows, the hold must not swallow a
  // later key press or switch activation, so it is forgotten shortly after the finger lifts.
  const lift = () => {
    clearTimeout(timer);
    if (!held) return;
    const was = held;
    setTimeout(() => { if (held === was) held = null; }, 350);
    fade = setTimeout(rest, 2000);
  };
  home.addEventListener('pointerup', event => {
    // Only the finger that made the long press opens the app: not a mouse button let go over the icon later.
    const app = event.pointerId === downId && event.pointerType !== 'mouse' ? pressed : null;
    pressed = down = null; downId = -1;
    lift();
    const x = event.clientX, y = event.clientY;
    const still = () => app.isConnected && home.hasAttribute('data-names') && app.contains(document.elementFromPoint(x, y));
    if (!app || !still()) return;
    waiting = app;
    // Asked again when the wait is over: by then a dialog may have opened over the icon, or the names been turned off.
    setTimeout(() => { if (waiting !== app) return; waiting = null; if (still()) app.click(); }, 80);
  });
  // The browser takes the touch over when it becomes a swipe between pages.
  home.addEventListener('pointercancel', () => { pressed = down = null; downId = -1; if (held) lift(); else { clearTimeout(timer); rest(); } });
  home.addEventListener('click', event => {
    // The browser sent its own click after a long press with names on: the one kept in reserve (above) is not needed.
    if (waiting && appOf(event) === waiting) waiting = null;
    if (held && appOf(event) === held) { event.preventDefault(); event.stopPropagation(); }
    held = null;
  }, true);
  // A held touch must not bring up the browser's menu for the link; a right click still does. With names on it is
  // remembered, to open the app when the finger lifts, but only while that finger is still down on the icon: a
  // contextmenu that comes after the finger has lifted is not a long press in progress and must open nothing later.
  home.addEventListener('contextmenu', event => {
    const app = touch && appOf(event);
    if (!app) return;
    event.preventDefault();
    if (home.hasAttribute('data-names') && down === app) pressed = app;
  });
  rest();
  return rest;
}
function wirePhoneHome(root) {
  const pages = root.querySelector('.phone-pages'), dots = [...root.querySelectorAll('[data-phone-page]')];
  if (!pages) {
    const home = root.querySelector('.phone-home'), button = home.querySelector('[data-action="phone-apps"]');
    wirePhonePinGestures(home);
    let start = null;
    // Accept an upward stroke on the wallpaper or its drawer button. Interactive cards keep their own taps.
    home.addEventListener('touchstart', event => {
      const target = event.target.closest('a,button,input,select,summary');
      const canScrollDown = home.scrollHeight - home.scrollTop - home.clientHeight > 1;
      start = event.touches.length === 1 && !canScrollDown && (!target || target === button) ? event.touches[0] : null;
    }, {passive:true});
    home.addEventListener('touchcancel', () => { start = null; });
    home.addEventListener('touchend', event => {
      if (!start) return;
      const end = event.changedTouches[0], rise = start.clientY - end.clientY, across = Math.abs(end.clientX - start.clientX);
      start = null;
      if (rise < 40 || rise <= across) return;
      if (event.cancelable) event.preventDefault();
      button.focus({preventScroll:true});
      openUtility('apps');
    }, {passive:false});
    return;
  }
  const rest = wirePhoneNames(root.querySelector('.phone-home'));
  let shown = 0;
  pages.addEventListener('scroll', () => {
    const index = Math.round(pages.scrollLeft / Math.max(1, pages.clientWidth));
    dots.forEach((dot, i) => dot.setAttribute('aria-selected', String(i === index)));
    // The highlight does not follow an app off the screen.
    if (index !== shown) { shown = index; rest(); }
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
// On the hosted site the instant-load cheat reader may have renamed the tab before this file runs; it leaves the plain title here.
const shellBaseTitle = window.leonidaBaseTitle || document.title;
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

const shellTitle = () => ({phone:'Home', credits:'Credits'}[route.view] || phoneAppForRoute()?.name || {welcome:'Welcome'}[route.view] || 'Leonida Life');
function shellTabTitle() {
  const title = shellTitle(), view = route.view;
  // The browser tab, history and bookmarks name the screen (the map and the opening keep the plain title).
  const record = gtaBaseById.get(location.hash.match(/^#catalog\/gtabase\/([0-9a-f]{20})/)?.[1]), named = record && gtaBaseVisible(record) ? record[1]+' · ' : '';
  document.title = named ? named+'Leonida Life' : view === 'welcome' || view === 'discover' && !mobileNavigation.matches || title === 'Leonida Life' ? shellBaseTitle : title+' · Leonida Life';
}
function phoneShortcuts() {
  return ['lens', 'dispatch'].map(id => {
    const app = phoneAppById.get(id);
    return '<button type="button" class="shell-shortcut" data-nav="'+id+'" data-action="phone-shortcut" data-id="'+id+'"'+
      (phoneAppForRoute()?.id === id ? ' aria-current="page"' : '')+'>'+phoneGlyph(app.icon)+'<span>'+esc(app.name)+'</span></button>';
  }).join('');
}
function renderShellHeader() {
  const bar = document.querySelector('#topbar'), view = route.view, app = phoneAppForRoute();
  const chip = app ? '<span class="shell-chip" style="'+appPaint(app)+'">'+phoneGlyph(app.icon)+'</span>' : '';
  const title = shellTitle();
  shellTabTitle();
  bar.className = 'topbar shell-bar';
  shellNoticeWatch ||= (watch => (watch.observe(main, {childList:true}), watch))(new MutationObserver(shellNotice));
  shellNotice();
  if (phoneDesktop()) {
    bar.innerHTML = '<a class="shell-brand" href="#discover" data-action="phone-home" title="Home (H)"><img src="life/assets/leonida-life.svg" alt="Leonida Life home"></a>' +
      '<div class="shell-crumb">'+(view === 'discover' ? '' : '<button type="button" class="shell-round" data-action="phone-back" aria-label="Back">'+phoneGlyph('back')+'</button>') +
      chip+'<strong>'+esc(title)+'</strong></div>' +
      '<div class="shell-actions">'+phoneShortcuts()+'<button type="button" class="shell-search" data-action="search" aria-label="Search everything" title="Search everything (Ctrl K)">'+phoneGlyph('search')+'<span>Search everything</span><kbd>Ctrl K</kbd></button>' +
      '<button type="button" class="shell-round" data-action="phone-map" aria-label="Map (M)" title="Map (M)"'+(view === 'discover' ? ' aria-current="page"' : '')+'>'+phoneGlyph('map')+'</button>' +
      '<button type="button" class="shell-round shell-you" data-action="phone-you" aria-label="For you" title="For you"'+(phoneAppForRoute()?.id === 'you' ? ' aria-current="page"' : '')+'>'+phoneGlyph('you')+'</button>' +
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
  const classic = classicPhonePages();
  document.body.dataset.launcherLayout = classic ? 'classic' : 'compact';
  const personalHome = view === 'phone' && !classic;
  const frequent = phoneShell.nav.querySelector('[data-nav="frequent"]');
  frequent.hidden = !personalHome;
  if (personalHome) {
    const layout = phonePinLayout();
    const id = youFrequentApp(new Set(['lens','map','dispatch', ...layout.home, ...layout.dock]));
    const app = phoneAppById.get(id);
    if (app && frequent.dataset.id !== id) {
      frequent.dataset.id = id;
      frequent.innerHTML = phoneGlyph(app.icon)+'<span>'+esc(app.name)+'</span>';
    }
  }
  for (const button of phoneShell.nav.querySelectorAll('[data-nav]')) {
    if (button.dataset.nav === 'dispatch') button.hidden = personalHome;
    // There is nowhere to go back to from the home screen.
    if (button.dataset.nav === 'back') button.hidden = !classic || view === 'phone';
    if (button.dataset.nav === 'you') button.hidden = !classic;
    const current = button.dataset.nav === (view === 'phone' ? 'home' : view === 'discover' ? 'map' : phoneAppForRoute()?.id);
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
  if (!open) return;
  // The launcher opens on the page that holds the open app, with the focus on its icon; otherwise on the first icon.
  const at = phoneShell.device.querySelector('.phone-grid .phone-app[aria-current=page],.phone-apps-button') || phoneShell.device.querySelector('.phone-app');
  const pages = phoneShell.device.querySelector('.phone-pages'), grid = at?.closest('.phone-grid');
  if (pages && grid) pages.scrollTo({left: pages.clientWidth * [...pages.children].indexOf(grid), behavior: 'auto'});
  at?.focus({preventScroll:true});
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
  if (history.state?.depth > 0 || ((history.state === null || history.state.linked) && history.length > 1)) history.back();
  else if (phoneDesktop()) phoneGoMap();
  else navigate('#phone', true);
}
function phoneLaunch(link, id) {
  const app = phoneAppById.get(id);
  if (!app) return;
  if (utilityDialog.open && utilityKind === 'apps') utilityDialog.close();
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
  applyPhoneIconShape();
  applyPhoneAppearance();
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyPhoneAppearance);
  applyPhoneTextZoom();
  const nav = phoneShell.nav = document.createElement('nav');
  nav.id = 'phone-nav';
  nav.setAttribute('aria-label', 'Phone navigation');
  nav.innerHTML = [['back','Back','back','phone-back'],['home','Home','home','phone-home'],['map','Map','map','phone-map'],['you','For you','you','phone-you']]
    .map(([key, label, glyph, act]) => '<button type="button" data-nav="'+key+'" data-action="'+act+'">'+phoneGlyph(glyph)+'<span>'+label+'</span></button>').join('') + phoneShortcuts()+
    '<button type="button" data-nav="frequent" data-action="phone-shortcut" hidden></button>';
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
    if (['wallpaper','dock','gridOrder','classicPages','homePins'].includes(event.detail.key)) refreshPhoneHome();
    if (['homePins','dock'].includes(event.detail.key)) syncPhoneShell();
    if (event.detail.key === 'classicPages') syncPhoneShell();
    if (event.detail.key === 'iconShape') applyPhoneIconShape();
    if (event.detail.key === 'appearance') applyPhoneAppearance();
    // Every launcher that is drawn follows the switch at once, on the page it is showing; one drawn later reads the preference.
    if (event.detail.key === 'appNames') for (const home of document.querySelectorAll('.phone-home')) home.toggleAttribute('data-names', phoneNamesOn());
    if (event.detail.key === 'wake') phoneWakeLock();
  });
  document.addEventListener('visibilitychange', phoneWakeLock);
  for (const type of ['online','offline']) window.addEventListener(type, () => {
    for (const node of document.querySelectorAll('[data-phone-network]')) {
      node.innerHTML = phoneGlyph(navigator.onLine ? 'signal' : 'offline');
      node.hidden = navigator.onLine && !!node.closest('.native-status');
      node.title = navigator.onLine ? 'Online' : 'Offline: saved content only';
    }
    if (!navigator.onLine && !document.querySelector('.journey-offline') && !location.hash.startsWith('#assistant')) notifyUser('You are offline. Saved content still works.');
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
  'phone-apps': button => { button.focus({preventScroll:true}); openUtility('apps'); },
  'phone-add': button => { button.focus({preventScroll:true}); openUtility('apps',{addHome:true}); },
  'phone-launch': phoneLaunch,
  'phone-shortcut': (button, id) => {
    if (phoneAppForRoute()?.id !== id) phoneLaunch(button, id);
    else if (phoneOpen()) setPhoneOpen(false);
  },
  'phone-you': () => navigate('#app/you'),
  'phone-home': () => { phoneTap(); phoneGoHome(); },
  'phone-map': () => { phoneTap(); if (phoneDesktop() && route?.view === 'discover') setPhoneOpen(false); else phoneGoMap(); },
  'phone-back': () => { phoneTap(); phoneBack(); },
  'phone-toggle': () => { phoneTap(); setPhoneOpen(!phoneOpen()); },
};
