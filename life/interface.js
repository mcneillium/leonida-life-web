const main = document.querySelector('#main');
const detailDialog = document.querySelector('#detail-dialog');
const utilityDialog = document.querySelector('#utility-dialog');
const toast = document.querySelector('#toast');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const icon = (name) =>
  '<span class="icon icon-' + name + '" aria-hidden="true">' + (glyphs[name] || '') + '</span>';
const action = (name, label, cls = '', id = '', symbol = '') =>
  '<button type="button" class="button ' +
  cls +
  '" data-action="' +
  name +
  '" data-id="' +
  esc(id) +
  '">' +
  (symbol ? icon(symbol) : '') +
  esc(label) +
  '</button>';
const outLink = (url, label, cls = 'button') =>
  '<a class="' + cls + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
function sourceLink(url, label, purpose = '') {
  let id;
  if (purpose === 'media') {
    const photo = hdPhotos.find(item => item.original === url);
    const movie = broadcastCredits.find(row => row.watch === url && row.art);
    if (photo) id = 'photo:' + photo.id;
    else if (movie) id = 'film:' + movie.art.split('/').pop();
  } else if (purpose === 'inbox' && isHosted && url === 'http://127.0.0.1:48763') {
    return '<a href="http://127.0.0.1:48763/" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
  }
  return id ? '<button type="button" class="source-credit" data-source="' + esc(id) + '">' + esc(label) + '</button>' : '';
}
const sourceDialog = document.querySelector('#source-dialog');
function openSourceRecord(button) {
  const id = button.dataset.source;
  const photo = hdPhotos.find(item => id === 'photo:' + item.id);
  const film = broadcastCredits.find(row => row.watch && row.art && id === 'film:' + row.art.split('/').pop());
  let body;
  if (film) {
    body = '<img class="source-image" src="'+esc(film.art)+'" alt=""><p>Leonida Life does not store trailers. Watch this one on Rockstar Games’ site.</p><p>'+outLink(film.source||VIDEO_SOURCE,'Open Rockstar Games videos','button primary')+'</p>';
  } else if (photo) {
    body = '<img class="source-image" src="'+esc('https://mcneillium.github.io/leonida-life-media/life/assets/hd/'+photo.id+'-original.jpg')+'" alt="'+esc(photo.title)+'"><p>'+esc(pictureKind(photo.author))+'</p>';
  } else return;
  sourceDialog.innerHTML='<div class="source-reader"><form method="dialog"><button class="button" autofocus>Close</button></form>'+
    kicker(film?'Film':'Full resolution')+'<h2 id="source-title">'+esc(button.textContent)+'</h2>'+body+'<p role="status"></p></div>';
  const medium=photo&&sourceDialog.querySelector('img');
  if(medium) medium.addEventListener('error',()=>{const status=sourceDialog.querySelector('[role=status]');
    if(!status || !medium.isConnected) return;
    status.textContent='The full-resolution photo is unavailable on this device. Close this viewer to return to the gallery preview.';});
  sourceDialog.showModal();
}
document.addEventListener('click', event=>{
  const button=event.target.closest('[data-source]');
  if(button) openSourceRecord(button);
  if(event.target.closest('#source-dialog a')) sourceDialog.close();
});
sourceDialog.addEventListener('close',()=>sourceDialog.replaceChildren());
window.addEventListener('hashchange',()=>{if(sourceDialog.open) sourceDialog.close();});
const photoRenditions = new Map(hdPhotos.filter(photo => photo.sha256 && photo.sizes?.screen && photo.sizes?.thumb).map(photo => [photo.id, photo]));
function publishedPhoto(src) {
  const folder = 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/';
  if (!src?.startsWith(folder)) return null;
  const match = /^([\w-]+)-(?:screen|thumb)\.webp$/.exec(src.slice(folder.length));
  return match && photoRenditions.get(match[1]);
}
// Only Android packaging supplies this table. Ordinary image markup can use the
// same filenames for its offline previews that the website uses for full photos.
function androidPhotoPack() {
  return typeof androidPhotoOriginals === 'undefined' ? null : androidPhotoOriginals;
}
function photoCardFile(src) {
  const photo = androidPhotoPack() && publishedPhoto(src);
  return photo ? 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/'+photo.id+'-thumb.webp' : src;
}
// Keep the current pixels visible throughout a download or decode failure.
async function upgradePhoto(image, file, current, failed) {
  const larger = new Image();
  larger.src = file;
  try {
    await larger.decode();
  } catch {
    if (image.isConnected && current()) failed?.();
    return;
  }
  if (image.isConnected && current()) image.src = file;
}
function photoCandidates(photo, large) {
  if (!photo || androidPhotoPack() || navigator.connection?.saveData) return '';
  const base = 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/'+photo.id+'-';
  const choices = [[base+'thumb.webp', photo.sizes.thumb[0]], [base+'screen.webp', photo.sizes.screen[0]]];
  if (large && photo.detailFile) choices.push([ASSETS+photo.detailFile[0], photo.detailFile[1]]);
  else if (large && photo.sizes.detail) choices.push([base+'detail.webp', photo.sizes.detail[0]]);
  return choices.map(([file,width]) => file+' '+width+'w').join(', ');
}
function photoAttributes(src, sizes) {
  const choices = sizes && photoCandidates(publishedPhoto(src), !src.endsWith('-thumb.webp'));
  return choices ? ' srcset="'+esc(choices)+'" sizes="'+esc(sizes)+'"' : '';
}
const picture = (src, alt = '', cls = '', lazy = true, sizes = '') =>
  '<img class="' +
  cls +
  '" src="' +
  esc(src) +
  '"'+photoAttributes(src, sizes)+' alt="' +
  esc(alt) +
  '" ' +
  (lazy ? 'loading="lazy" ' : '') +
  'decoding="async">';
const kicker = (label) => '<p class="kicker">' + esc(label) + '</p>';
const primaryViews = {
  discover: ['Map', 'atlas'],
  catalog: ['Browse', 'search'],
  guides: ['Guides', 'guide'],
  radio: ['Radio', 'radio'],

};
const entryViews = new Set(['phone','settings','app','welcome','about','atlas','session', ...Object.keys(primaryViews), 'gallery', 'hd', 'discover', 'credits', 'style', 'wardrobe','profiles','field','tonight','routes','legacy','assistant','garage','classic-codes','database','friends','online','cheats']);
let route = null;
const detailInvokers = new Map();
let dismissedItem = null;
let utilityInvoker = null;
let utilityKind = '';
let toastTimer = 0;
let oldScroll = {};
let atlasIndexScroll = 0;
let transition = null;

function pathFor(view, detail, region = state.map.region) {
  return (
    '#' + view + (view === 'atlas' && region ? '/' + region : '') + (detail ? '/' + itemKey(detail) : '')
  );
}
const routeAliases = { home: 'welcome', missions: 'guides', media: 'gallery' };
function readRoute() {
  const [raw, ...parts] = location.hash.slice(1).split('/');
  const rawView = routeAliases[raw] || raw;
  const explicit = entryViews.has(rawView);
  const home = mobileNavigation.matches ? 'phone' : 'discover';
  const view = explicit ? rawView : state.intro && entryViews.has(state.lastView) && state.lastView !== 'app' && state.lastView !== 'settings' ? state.lastView : home;
  const region =
    view === 'atlas' ? (findItem('region', parts[0]) ? parts.shift() : explicit ? '' : state.map.region) : '';
  const [type, id] = parts;
  const detail = byKey(type + '/' + id) || (view === 'guides' && type ? findItem('guide', type) : null);
  return { view, region, detail };
}
// Set by a tap on a search result (catalog-search.js): the number of the list the page is opened from.
let searchTaken = 0;
const searchLists=new Map();
function navigate(hash, replace = false, meta = {}) {
  if (location.hash === hash && !replace) return;
  if (history.state?.pauseGroup && !replace && drawerLeaving) {
    // The menu has closed and its step back off both entries is on its way (D-A). A second step would land too
    // far back, so the page waits for that one and is opened where it lands (mobile-navigation.js).
    drawerOrigin = '';
    drawerLeaving.aside = hash;
    drawerLeaving.asideMeta = meta;
    return;
  }
  if (history.state?.pauseGroup && !replace) {
    // Leave the pause menu group's entry first; the page then takes the place of the menu's entry (mobile-navigation.js).
    drawerOrigin = '';
    drawerPending = [hash, meta];
    history.back();
    return;
  }
  // A page chosen in the menu takes the place of the menu's history entry. A search result goes on top of Search's, which Back
  // then opens again. Nothing may be added to the history on the way back: a browser's Back button skips pages that do that.
  const method = replace || (history.state?.studioDrawer && !searchTaken) ? 'replaceState' : 'pushState';
  if (history.state?.studioDrawer) drawerOrigin='';
  const depth = (history.state?.depth || 0) + (method === 'pushState' ? 1 : 0);
  const fromSearch = searchTaken || (replace && history.state?.fromSearch) || 0;
  searchTaken = 0;
  history[method]({ life: true, depth, ...meta, ...(fromSearch ? { fromSearch } : {}) }, '', hash);
  applyRoute();
}
function nav(view, replace = false) {
  if (view !== 'welcome') state.intro = true;
  const retained = view === 'atlas' ? findItem('place', state.map.selected) : null;
  navigate(pathFor(view, retained), replace);
}
function showDetail(item, invoker = document.activeElement, options = {}) {
  cancelCamera();
  save();
  detailInvokers.set(itemKey(item), invoker);
  cue('open');
  const returnMap = item.type === 'place' && atlas ? { ...state.map } : null;
  navigate(pathFor(route.view, item), false, { detail: true, resume: Boolean(options.resume), returnMap });
}
function closeDetail() {
  if (!route.detail) return;
  cue('back');
  if (history.state?.detail || searchLists.has(history.state?.fromSearch)) history.back();
  else navigate(pathFor(route.view), true);
}
function leaveWelcome(id, invoker) {
  state.intro = true;
  if (id) selectRegion(id, invoker);
  else nav('atlas');
}
let renderedRouteHash;
// Only the latest requested destination may take focus when a transfer ends.
let screenRequest=0,screenToast;
function cancelScreenRequest() {
  screenRequest++;
  if (screenToast && toastTimer===screenToast) toast.hidden=true;
  screenToast=null;
}
function waitForScreens(open) {
  cancelScreenRequest();
  const id=screenRequest,hash=location.hash;
  const current=()=>id===screenRequest && hash===location.hash;
  const timer=setTimeout(()=>{
    if(current()){
      notifyUser('Opening tools…',null,null,30000);
      screenToast=toastTimer;
    }
  },250);
  window.leonidaLoadScreens().then(()=>{
    clearTimeout(timer);
    if(!current())return;
    cancelScreenRequest();
    open();
  },()=>{
    clearTimeout(timer);
    if(!current())return;
    notifyUser('Could not load the tools. Check your connection.',()=>{
      if(current())waitForScreens(open);
    },'Retry',30000);
    screenToast=toastTimer;
  });
}
function applyRoute() {
  cancelScreenRequest();
  // On wide screens the launcher is the phone device over the map, not a screen of its own.
  if (location.hash.split('/')[0] === '#phone' && !mobileNavigation.matches) {
    setShellPref('phone', 'open');
    history.replaceState(history.state, '', '#discover');
  }
  // A link that names no screen: an app's id on its own (#trophies) opens that app; anything else goes home,
  // so the address never shows a page that is not the one on screen. Anchors inside a page (#main) are left alone.
  const named = location.hash.slice(1).split(/[/?]/)[0];
  if (named && !entryViews.has(named) && !routeAliases[named] && !document.getElementById(named)) {
    const app = phoneAppById.get(named.toLowerCase());
    history.replaceState(history.state, '', app && !app.action ? app.route : mobileNavigation.matches ? '#phone' : '#discover');
  }
  const next = readRoute();
  if (window.leonidaLoadScreens && next.view!=='online' && (!['phone','discover'].includes(next.view) || next.detail ||
      (next.view==='discover' && discoveryRoute().style)))
    return waitForScreens(applyRoute);
  const previous = route;
  if (typeof finderDraft !== 'undefined' && finderDraft && !/^#app\/story\/find(?:\/|$)/.test(location.hash)) finderDraft = null;
  if (previous?.view !== next.view) {
    if (previous) endStudioIntro?.();
    if (previous?.view==='hd' && utilityDialog.open && utilityDialog.dataset.utility==='hd') closeUtility();
    if(previous?.view==='assistant')stopDispatch();
    if (previous?.view === 'discover') unmountDiscoveryMap();
    if (previous) {
      // Remembered per screen: every launcher app is view 'app',
      // so a position is only restored on the same address it was left from.
      oldScroll[previous.view] = {y: scrollY, hash: renderedRouteHash};
      if (atlas) atlasIndexScroll = atlas.index.scrollTop;
    }
    cancelTransition();
    unmountAtlas();
  }
  const regionChanged = next.view === 'atlas' && next.region !== state.map.region;
  const resetRegion = Boolean(history.state?.regionReset);
  const animate = Boolean(history.state?.animate);
  const returnMap = previous?.returnMap;
  next.returnMap = history.state?.returnMap;
  if (resetRegion || animate)
    history.replaceState({ ...history.state, regionReset: false, animate: false }, '');
  if (regionChanged || resetRegion) {
    state.map.region = next.region;
    state.map.selected = '';
    state.map.category = 'All places';
    state.map.query = '';
    state.map.sheet = 'peek';
  }
  if(previous?.view==='radio' && next.view!=='radio')setRadioExpanded(false);
  route = next;
  if (next.view === 'discover' && previous?.view === 'discover') syncDiscoveryRoute();
  if (next.view === 'database' && previous?.view === 'database') researchView();
  if (next.view === 'catalog' && previous?.view === 'catalog') renderCatalog();
  if (next.view === 'legacy' && previous?.view === 'legacy') renderLegacy();
  if (next.view === 'hd' && previous?.view === 'hd') renderHdGallery();
  if (next.view === 'assistant' && previous?.view === 'assistant') renderDispatch();
  if (next.view==='routes' && previous?.view==='routes')renderRouteBook();
  if (next.view === 'friends' && previous?.view === 'friends') renderFriends();
  if (next.view === 'online' && previous?.view === 'online') renderOnline(true);
  if (next.view === 'app' && previous?.view === 'app') {
    const oldScreen = main.firstElementChild;
    renderHeader(); renderAppHub();
    // A filter that updated its list in place keeps its focus and scroll position.
    if (main.firstElementChild !== oldScreen) { phoneRevealApp(main.firstElementChild); scrollTo(0, 0); }
  }
  if (next.view === previous?.view && ['catalog','hd'].includes(next.view)) renderHeader();
  if (next.view===previous?.view && ['garage','classic-codes'].includes(next.view)) renderReferenceCollection(next.view);
  if (next.view !== 'welcome') state.intro = true;
  if (next.view !== 'welcome' && entryViews.has(next.view)) state.lastView = next.view;
  if (previous?.view !== next.view) {
    renderHeader();
    renderView();
    if(previous && next.view!=='welcome' && next.view!=='discover' && !animate && !phoneRevealApp(main.firstElementChild))revealSection(main.firstElementChild);
    phoneShell.launchFrom=null;
    if (atlas) atlas.index.scrollTop = atlasIndexScroll;
    const kept = oldScroll[next.view];
    scrollTo(0, next.view==='welcome' || location.hash.startsWith('#catalog/style/') || kept?.hash !== location.hash ? 0 : kept.y);
  }
  if (next.view === 'atlas' && (regionChanged || resetRegion)) {
    renderAtlasPanels();
    regionCamera(mapChoice(), animate && !next.detail);
  }
  if (next.detail?.type === 'place' && atlas) {
    const isNewSelection = state.map.selected !== next.detail.id;
    state.map.selected = next.detail.id;
    if (isNewSelection || previous?.view !== 'atlas') {
      renderAtlasPanels();
      paintMap();
      if (previous) fitSelection(next.detail);
      if (!detailDialog.open)
        atlas.sheet
          .querySelector('[data-action="guide"], .sheet-actions button')
          ?.focus({ preventScroll: true });
    }
  } else if (atlas && previous?.detail?.type === 'place' && !next.detail) {
    if (returnMap && returnMap.region === next.region) state.map = returnMap;
    else state.map.selected = '';
    renderAtlasPanels();
    paintMap();
    focusAtlasInvoker(previous.detail);
  }
  const atlasLink = document.querySelector('.primary-nav a[data-id="atlas"]');
  if (atlasLink) atlasLink.href = pathFor('atlas', findItem('place', state.map.selected));
  const asSheet = atlas && next.detail?.type === 'place';
  if (next.detail && !asSheet) renderDetail(next.detail, Boolean(history.state?.resume));
  else if (detailDialog.open) {
    dismissedItem = previous?.detail;
    detailDialog.close();
    restoreDetailFocus();
    if (atlas) renderAtlasCaption();
  }
  if (previous && previous.view !== next.view && !next.detail) main.focus({ preventScroll: true });
  renderedRouteHash=location.hash;
  youNote();
  save();
}
function renderHeader() {
  applyAppearance();
  renderShellHeader();
}
function renderView() {
  switch (route.view) {
    case 'phone': renderPhoneHome(); break;
    case 'settings': renderSettings(); break;
    case 'app': renderAppHub(); break;
    case 'discover': renderDiscoveryMap(); break;
    case 'routes': renderRouteBook(); break;
    case 'catalog': renderCatalog(); break;
    case 'database': researchView(); break;
    case 'cheats': drawCheatBook(main,collection.filter(row=>row.sequence),row=>allowed(row,state)); break;
    case 'garage': case 'classic-codes': renderReferenceCollection(route.view); break;
    case 'legacy': renderLegacy(); break;
    case 'assistant': renderDispatch(); break;
    case 'profiles': renderProfiles(); break;
    case 'wardrobe': renderWardrobe(); break;
    case 'field': renderField(); break;
    case 'tonight': renderTonight(); break;
    case 'about': renderStudioAbout(); break;
    case 'welcome':
      renderIntro();
      break;
    case 'atlas':
      mountAtlas();
      break;
    case 'guides':
      renderGuides();
      break;
    case 'online': renderOnline(); break;
    case 'friends': renderFriends(); break;
    case 'session':
      renderSession();
      break;
    case 'radio':
      renderRadio();
      break;
    case 'hd':
      renderHdGallery();
      break;
    case 'gallery':
      renderGallery();
      break;
    case 'credits':
      renderCredits();
      break;
    case 'style':
      renderStyleGuide();
      break;
  }
}
function renderStudioAbout() {
  const illustration=(name,alt,width)=>'<img src="life/assets/studio-'+name+'.webp" width="'+width+'" height="1280" alt="'+alt+'">';
  main.innerHTML='<article class="studio-about"><header><img class="about-signature" src="life/assets/studio-signature.svg" alt="ELPABLO Studios">'+
    '<h1>Behind the studio</h1><p>I built Leonida Life for the way I play GTA. My console runs the game. My phone keeps the map open, remembers the next stop and lets me tick things off as I go.</p>'+
    '<p class="unofficial-notice">Leonida Life is an unofficial fan companion by ELPABLO Studios. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive.</p>'+
    '<a class="button ghost" href="#welcome" data-action="studio-open">Replay character opening</a> <a class="button ghost" href="#credits">Credits and licences</a> <a class="button ghost" href="life/privacy.html">Privacy policy</a></header>'+
    '<section class="studio-help" aria-label="Getting started">'+
    '<a href="#app/lens/place">'+phoneGlyph('lens')+'<strong>Find your starting place</strong><span>In Lens, choose a map picture or type a landmark, then check the suggested match.</span></a>'+
    '<a href="#assistant">'+phoneGlyph('dispatch')+'<strong>Plan a short trip</strong><span>Tell Intel where to start and how long you have. Check the stops before opening Second Screen.</span></a>'+
    '<a href="#app/story">'+phoneGlyph('story')+'<strong>Keep surprises hidden</strong><span>Choose your chapter to limit what appears in guides and search. You can change it again as you play.</span></a>'+
    '</section><div class="studio-portraits" role="group" aria-label="Personal illustration from ELPABLO Studios">'+
    illustration('shore','A surfer in a wetsuit beside a stone wall at the shoreline',960)+'</div></article>';
}
function renderIntro() {
  main.innerHTML =
    '<section class="opening cinematic-opening" aria-label="Welcome to Leonida Life">' +
    rooftopPicture('opening-photo')+'<div class="opening-scrim"></div>' +
    '<div class="opening-inner"><div class="opening-meta"><span>' +
    icon('waypoint') +
    ' VICE CITY</span>' +
    '<div class="intro-controls">'+action('skip','Skip intro','ghost')+action('studio-replay','Replay the opening', 'ghost', '', 'play')+'</div>' +
    '</div><div class="hero-copy">' +
    '<img class="studio-signature" src="' +
    ASSETS +
    'studio-signature.svg" alt="ELPABLO Studios">' +
    '<h1 class="beta-name"><span class="sr-only">Leonida Life</span><img class="life-wordmark" src="life/assets/leonida-life.svg" alt=""></h1>' +
    '<p class="hero-deck">Unofficial fan companion for GTA VI</p>' +
    '<p class="unofficial-notice">Not affiliated with Rockstar Games or Take-Two Interactive.</p>' +
    '<div class="hero-actions">' +
    action('nav', 'Open the map', 'primary', 'discover', 'atlas') +
    action('nav', 'Browse catalog', 'ghost', 'catalog') + installAction('ghost') +
    '</div></div>' +
    '</div></section><nav class="field-doors" aria-label="Explore the companion">' +
    menuLink('about','About ELPABLO Studios') + menuLink('routes','Plan a route') + menuLink('guides','Mission library') + menuLink('legacy','Explore the GTA legacy') + menuLink('assistant','Ask Intel') + menuLink('online','GTA Online preview') +
    '</nav><section class="postcard-section" aria-labelledby="postcards-title"><div class="section-line"><div>' +
    '<h2 id="postcards-title">Pick a postcard</h2></div><span class="kicker">SIX REGIONS</span></div>' +
    '<div class="postcard-grid">' +
    regions.map((region) => regionCard(region)).join('') +
    '</div></section>';
}
function regionCard(region) {
  return (
    '<button type="button" class="postcard" style="--region-accent:' +
    region.accent +
    '" data-action="explore" data-id="' +
    region.id +
    '">' +
    '<span class="postcard-art"><img src="' +
    region.thumb +
    '" srcset="' +
    region.thumb +
    ' 400w, ' +
    region.image +
    ' 780w" sizes="(max-width: 820px) 46vw, 32vw" alt="" loading="lazy" decoding="async"></span>' +
    '<span class="postcard-copy"><span><strong>' +
    esc(region.title) +
    '</strong><small>' +
    esc(region.district) +
    '</small></span><span class="arrow" aria-hidden="true">↗</span></span></button>'
  );
}
function selectRegion(id, invoker) {
  const region = findItem('region', id);
  if (!region) return;
  const image = invoker?.querySelector('img');
  const from = image?.getBoundingClientRect();
  cancelCamera();
  cue('open');
  if (route.view === 'welcome') state.intro = true;
  navigate(pathFor('atlas', null, id), false, { animate: true, regionReset: true });
  if (from && atlas && !reduced.matches) playPostcard(region, from);
}
function cancelTransition() {
  if (!transition) return;
  transition.cancel();
  transition = null;
}
function playPostcard(region, from) {
  cancelTransition();
  const box = atlas.viewport.getBoundingClientRect();
  const node = document.createElement('img');
  node.src = region.image;
  node.alt = '';
  node.className = 'postcard-flight';
  node.style.cssText =
    'top:' + from.top + 'px;left:' + from.left + 'px;width:' + from.width + 'px;height:' + from.height + 'px';
  document.body.append(node);
  const scale = Math.min(3.4, Math.max(1, box.width / from.width));
  const x = box.left + box.width / 2 - from.left - from.width / 2;
  const y = box.top + box.height * 0.4 - from.top - from.height / 2;
  const animation = node.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 0.98, borderRadius: '8px' },
      {
        transform: 'translate(' + x * 0.85 + 'px,' + y * 0.85 + 'px) scale(' + scale * 0.87 + ')',
        opacity: 0.79,
        offset: 0.45,
      },
      {
        transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
        opacity: 0,
        borderRadius: '28px',
      },
    ],
    { duration: 620, easing: 'cubic-bezier(.2,.75,.2,1)' },
  );
  animation.onfinish = animation.oncancel = () => {
    node.remove();
    if (transition === animation) transition = null;
  };
  transition = animation;
}
function explorePlaces() {
  navigate(pathFor('atlas', null, ''), false, { animate: true, regionReset: true });
}
function renderAtlasPanels() {
  const region = mapChoice();
  const title = region?.title || 'Explore Leonida';
  const scroll = atlas.index.scrollTop;
  atlas.frame.style.setProperty('--region-accent', region?.accent || '#ffbc88');
  atlas.index.innerHTML =
    '<div class="index-heading">' +
    kicker('THE FIELD ATLAS') +
    '<h1>' +
    esc(title) +
    '</h1>' +
    '<p>' +
    esc(region?.summary || 'Browse the six regions and find named places on Rockstar’s print map.') +
    '</p></div>' +
    (region
      ? '<button class="index-postcard" data-action="regions" aria-label="Change region">' +
        picture(region.thumb, '', '', false) +
        '<span>Change region <span aria-hidden="true">↗</span></span></button>'
      : '<div class="mini-regions">' + regions.map(regionCard).join('') + '</div>') +
    '<div class="index-places"><div class="index-subhead"><h2>Place index</h2><span>' +
    visiblePlaces().length +
    '</span></div>' +
    '<label class="search-box atlas-search">' +
    icon('search') +
    '<input type="search" id="map-query" aria-label="Find a map place" placeholder="Find a place…" value="' +
    esc(state.map.query) +
    '"></label>' +
    '<div class="map-filter">' +
    filterPicker() +
    '</div><div class="place-list">' +
    placeList() +
    '</div></div>' +
    (region
      ? '<details class="index-region-details"><summary>Region guides and notes</summary><div class="region-resources">' +
        regionResources(region) +
        '</div></details>'
      : '');
  atlas.index.scrollTop = scroll;
  renderAtlasCaption();
  renderAtlasSheet();
}
function renderAtlasCaption() {
  const region = mapChoice();
  const resume = !state.map.selected && resumeItem();
  atlas.caption.innerHTML =
    '<button type="button" class="map-region-chip" data-action="regions" aria-label="Choose region">' +
    '<i></i><span>' +
    esc(region?.title || 'All Leonida') +
    '</span><span aria-hidden="true">⌄</span></button>' +
    '<a class="map-mode-link" href="#discover">Discovery map <span aria-hidden="true">↗</span></a>' +
    (resume ? action('resume', 'Resume guide', 'map-resume', resume.id, 'guide') : '');
}
function filterPicker() {
  return (
    '<label class="filter-control">' +
    icon('filter') +
    '<span class="sr-only">Map category</span><select data-field="category">' +
    POI_CATEGORIES.map(
      (category) =>
        '<option' + (category === state.map.category ? ' selected' : '') + '>' + esc(category) + '</option>',
    ).join('') +
    '</select></label>'
  );
}
function placeList() {
  const list = visiblePlaces();
  return list.length
    ? list
        .map(
          (place) =>
            '<button class="place-row" data-action="place" data-id="' +
            place.id +
            '" ' +
            (place.id === state.map.selected ? 'aria-current="location"' : '') +
            '>' +
            '<span class="row-icon">' +
            icon(state.active === itemKey(place) ? 'waypoint' : 'place') +
            '</span><span><strong>' +
            esc(place.title) +
            '</strong><small>' +
            esc(place.category) +
            ' · ' +
            place.grid +
            '</small></span><span aria-hidden="true">›</span></button>',
        )
        .join('')
    : '<p class="fine empty-inline">No places match these filters.</p>';
}
function renderAtlasSheet() {
  const place = findItem('place', state.map.selected);
  const region = mapChoice();
  const expanded = state.map.sheet === 'expanded';
  atlas.sheet.dataset.sheet = state.map.sheet;
  atlas.sheet.dataset.hasPlace = String(Boolean(place));
  const sheetBar =
    '<div class="sheet-mobile-head"><button class="sheet-grip" type="button" data-action="sheet" aria-label="' +
    (expanded ? 'Collapse' : 'Expand') +
    ' map sheet" aria-expanded="' +
    expanded +
    '"><span></span></button></div>';
  const dismiss =
    '<button type="button" class="icon-button close-sheet" data-action="close-detail" aria-label="Close place detail">×</button>';
  if (!place) {
    atlas.sheet.innerHTML =
      sheetBar +
      '<div class="sheet-body region-sheet"><div class="sheet-summary"><div>' +
      kicker(region ? region.district : 'ROCKSTAR GAMES PRINT MAP') +
      '<h2>' +
      esc(region?.title || 'Explore Leonida') +
      '</h2></div>' +
      '<button class="icon-button" data-action="regions" aria-label="Choose a postcard">' +
      icon('atlas') +
      '</button></div>' +
      '<p>' +
      esc(region?.summary || 'Choose a region or browse the print map.') +
      '</p>' +
      '<button class="button compact sheet-places" type="button" data-action="sheet" aria-expanded="' +
      expanded +
      '">' +
      (expanded ? 'Collapse' : 'Browse ' + visiblePlaces().length + ' places') +
      '</button>' +
      '<div class="region-extra"><label class="search-box sheet-search">' +
      icon('search') +
      '<input type="search" id="sheet-query" aria-label="Find a map place" placeholder="Find a place…" value="' +
      esc(state.map.query) +
      '"></label>' +
      '<div class="map-filter">' +
      filterPicker() +
      '</div><div class="place-list">' +
      placeList() +
      '</div>' +
      (region ? '<div class="sheet-meta">' + regionResources(region) + '</div>' : '') +
      '</div></div>';
    return;
  }
  const guide = findItem('guide', place.guide);
  const canRead = allowed(guide, state);
  const art =
    place.id === shop.id ? ASSETS+'deluge-entrance.svg' : place.id === 'key-lento' ? ASSETS + 'keys-flight.webp' : '';
  const active = state.active === itemKey(place);
  atlas.sheet.innerHTML =
    sheetBar +
    '<div class="sheet-art">' +
    (art ? picture(art, '', '', false) : posterLocator(place)) +
    '<span class="sheet-art-caption">' + (place.id === shop.id ? 'Studio entrance illustration' : art ? 'Leonida Keys · region photograph' : 'Rockstar print map · ' + esc(place.grid)) + '</span>' +
    dismiss +
    '</div>' +
    '<div class="sheet-body"><div class="sheet-summary"><div>' +
    kicker('MAP PLACE · GRID ' + place.grid) +
    '<h2>' +
    esc(place.title) +
    '</h2></div>' +
    '<span class="place-seal" title="'+(place.precision?'Surveyed storefront block':'Labelled on the official map')+'">' +
    icon('place') +
    '</span></div>' +
    '<p class="place-summary">' +
    esc(place.summary) +
    '</p>' +
    '<div class="sheet-actions">' +
    (canRead
      ? action('guide', 'Open guide', 'primary', guide.id, 'guide')
      : guide
        ? action('guide', 'View locked guide', 'primary', guide.id, 'spoiler-lock')
        : action('add', 'Add to session', 'primary', itemKey(place), 'session')) +
    action(
      'waypoint',
      active ? 'Waypoint set' : 'Set waypoint',
      active ? 'active-waypoint' : '',
      place.id,
      'waypoint',
    ) +
    '</div>' +
    placeMissionIndex(place) + routeSheetActions(place) + pilotActions(place) + '<div class="sheet-meta"><p class="fine">' +
    esc(place.caption || 'Named on Rockstar’s print map') +
    '</p>' +
    (canRead
      ? '<button class="inline-button" data-action="add" data-id="' +
        itemKey(place) +
        '">Add place to session</button>'
      : '') +
    '<label class="note-field"><span>' +
    icon('note') +
    ' Personal note</span><textarea data-field="place-note" maxlength="600" data-id="' +
    itemKey(place) +
    '" placeholder="Add a reminder for this stop…">' +
    esc(state.notes[itemKey(place)] || '') +
    '</textarea></label>' +
    '<p class="fine mono">' +
    place.point.join(' / ') +
    ' · ' +
    place.revision +
    '</p>' +
    '</div></div>';
}
function regionResources(region) {
  const guideRows = companionGuides.filter((guide) => guide.region === region.id && allowed(guide, state));
  const photo = hdPhotos.findIndex(item => item.id.startsWith(region.id + '-'));
  return (
    '<h3>Regional guides</h3>' +
    regionalExtras(region) +
    (guideRows.length
      ? guideRows.map((guide) => action('guide', guide.title, 'quiet', guide.id, 'guide')).join('')
      : '<p class="fine">There are no chapter-eligible local guides for this region.</p>') +
    '<label class="note-field"><span>' +
    icon('note') +
    ' Region note</span><textarea maxlength="600" data-field="place-note" data-id="' +
    itemKey(region) +
    '" placeholder="Add a note for this region…">' +
    esc(state.notes[itemKey(region)] || '') +
    '</textarea></label>' +
    (photo >= 0 ? action('hd-open', 'View region in HD', '', photo) : '')
  );
}
function setMapFilter() {
  for (const list of atlas.frame.querySelectorAll('.place-list')) list.innerHTML = placeList();
  const count = atlas.index.querySelector('.index-subhead span');
  if (count) count.textContent = visiblePlaces().length;
  const toggle = atlas.sheet.querySelector('.sheet-places');
  if (toggle && state.map.sheet === 'peek')
    toggle.textContent = 'Browse ' + visiblePlaces().length + ' places';
  paintMap();
  save();
}
function selectPlace(id, invoker) {
  const place = findItem('place', id);
  if (!place) return;
  if (!atlas) return navigate(pathFor('atlas', place, place.region));
  if (route.detail === place) return fitSelection(place);
  showDetail(place, invoker);
}
function readProgress(guide) {
  const done = recordFor(guide).steps.length;
  return {
    done,
    total: guide.steps.length,
    first: guide.steps.find((step) => !recordFor(guide).steps.includes(step.id)),
  };
}
function renderDetail(item, resume = false) {
  const focusAfter = !detailDialog.open;
  const restoreToast = toast.parentElement === detailDialog;
  if (!allowed(item, state)) {
    detailDialog.innerHTML =
      '<div class="dialog-top">' +
      kicker('SPOILER HIDDEN') +
      closeButton('close-detail') +
      '</div>' +
      '<div class="locked-detail">' +
      icon('spoiler-lock') +
      '<h2 id="detail-title">Chapter locked</h2>' +
      '<p>This entry is beyond the chapter selected in your spoiler settings.</p>' +
      action('reveal', 'Reveal this entry', 'primary', itemKey(item), 'spoiler-lock') +
      '</div>';
  } else if (item.type === 'entry') {
    detailDialog.innerHTML = entryDetail(item);
  } else if (item.type === 'guide') {
    const { done, total } = readProgress(item);
    const huntPin=item.huntPin && discoveryRecords().byId.get(item.huntPin);
    detailDialog.innerHTML =
      '<div class="dialog-top">' +
      kicker('FIELD GUIDE · ' + chapterName(item.chapter)) +
      closeButton('close-detail') +
      '</div>' +
      '<div class="guide-body"><div class="guide-heading"><h2 id="detail-title">' +
      esc(item.title) +
      '</h2>' +
      (item.summary ? '<p>' + esc(item.summary) + '</p>' : '') +
      (huntPin?.shot?'<figure class="hunt-photo">'+picture(discoveryCaptureBase+encodeURIComponent(huntPin.shot),huntPin.name)+
        '<figcaption>Gameplay capture at the recorded pin</figcaption></figure>':'')+
      (item.id==='randys-wish-list'?catalogAnchor('#catalog/study/zorrusso','See five views of the Zorrusso','class="button"'):'')+
      '</div>' +
      '<div class="guide-actions">' +
      action(
        'add',
        sessionStop(item) ? 'In My Session' : 'Add to session',
        'primary',
        itemKey(item),
        'session',
      ) +
      (secondGuideOk(item) ? '<a class="button" href="'+esc(secondHash('guide',item.id))+'">Second Screen</a>' : '') +
      '<button type="button" class="button" data-preferences="narration">Read aloud</button>' +
      action('close-detail', atlas ? 'Back to map' : 'Back', '', '', 'atlas') +
      '</div>' +
      (item.prerequisite
        ? '<p class="prerequisite"><strong>Before you start</strong> ' + esc(item.prerequisite) + '</p>'
        : '') +
      encounterDirections(item) +
      (item.repeatable
        ? '<p class="fine">Earlier runs: ' +
          (recordFor(item).runs?.length || 0).toLocaleString('en-GB') +
          '</p>' +
          (done === total ? action('restart-activity', 'Start another run', '', item.id) : '')
        : '') +
      '<div class="checklist-heading"><h3>Walkthrough steps</h3><span id="step-status" aria-live="polite">' +
      progressLabel(done, total) +
      '</span></div>' +
      '<progress id="guide-progress" aria-label="Objective progress" value="' +
      done +
      '" max="' +
      total +
      '"></progress>' +
      '<ol class="steps">' +
      item.steps
        .map(
          (step, index) =>
            '<li><label><input type="checkbox" data-field="step" data-id="' +
            step.id +
            '" ' +
            (recordFor(item).steps.includes(step.id) ? 'checked' : '') +
            '>' +
            '<span><span class="step-title">' +
            (step.title ? esc(step.title) : 'Step ' + (index + 1)) +
            '</span><span>' +
            esc(step.body) +
            '</span></span></label>' +
            (item.stepPaths?.[index] ? '<a class="step-reference" href="'+esc(item.stepPaths[index])+'">'+
              (item.stepPaths[index].startsWith('#discover/search/') ? 'Find locations in the atlas' :
               item.stepPaths[index].startsWith('#discover/') ? 'Open map location' :
               item.stepPaths[index].startsWith('#catalog/card/') ? 'Card details and sightings' :
               item.stepPaths[index] === '#garage' ? 'Open vehicle compendium' : 'Open guide')+'</a>'+pinPreviewButton(item.stepPaths[index],step.title) : '')+
            walkthroughStepLocation(item,step.id)+dispatchGuideLink(item,step.id)+'</li>',
        )
        .join('') +
      '</ol>' +
      missionSceneGallery(item) +
      (item.optional
        ? '<details class="optional"><summary>Optional objective · before leaving camp</summary><p>' +
          esc(item.optional) +
          '</p></details>'
        : '') +
      (item.planning
        ? '<details class="optional"><summary>' +
          esc(item.planning.title) +
          '</summary><ul>' +
          item.planning.items.map((instruction) => '<li>' + esc(instruction) + '</li>').join('') +
          '</ul></details>'
        : '') +
      missionReferencePanel(item) +
      (item.platform ? '<p class="fine">'+esc(item.platform)+'</p>' : '') + '</div>';
  } else {
    detailDialog.innerHTML =
      '<div class="dialog-top">' +
      kicker((item.type === 'mission' ? 'MISSION INDEX' : 'ATLAS') + ' · ' + chapterName(item.chapter)) +
      closeButton('close-detail') +
      '</div><div class="guide-body">' +
      '<h2 id="detail-title">' +
      esc(item.title) +
      '</h2><p>' +
      esc(item.summary || 'Mission reference and field notes.') +
      '</p>' +
      '<div class="guide-actions">' +
      (item.guide ? action('guide', 'Open walkthrough', 'primary', item.guide, 'guide') : '') +
      action('add', sessionStop(item) ? 'In My Session' : 'Add to session', '', itemKey(item), 'session') +
      '</div>' +
      (item.type === 'mission' ? missionReferencePanel(item) : '') +
      '</div>';
  }
  if (restoreToast) detailDialog.append(toast);
  if (!detailDialog.open) detailDialog.showModal();
  detailDialog.scrollTop = 0;
  if (focusDispatchGuideStep(item)) return;
  if (resume && allowed(item, state) && item.type === 'guide') {
    const first = detailDialog.querySelector('input[data-field="step"]:not(:checked)');
    first?.focus({ preventScroll: true });
    first?.closest('li').scrollIntoView({ block: 'center' });
  } else if (focusAfter)
    detailDialog.querySelector('[data-action="close-detail"]')?.focus({ preventScroll: true });
}
function closeButton(name) {
  return '<button type="button" class="icon-button" data-action="' + name + '" aria-label="Close">×</button>';
}
function progressLabel(done, total) {
  return done === total ? 'Complete · ' + total + '/' + total : done + ' of ' + total + ' complete';
}
function tickStep(input) {
  const guide = route.detail;
  if (!allowed(guide, state) || guide.type !== 'guide') return;
  const id = input.dataset.id;
  const record = recordFor(guide);
  record.steps = input.checked
    ? [...new Set([...record.steps, id])]
    : record.steps.filter((step) => step !== id);
  updateRecord(guide, record);
  state.lastGuide = guide.id;
  save();
  const { done, total } = readProgress(guide);
  detailDialog.querySelector('#step-status').textContent = progressLabel(done, total);
  detailDialog.querySelector('#guide-progress').value = done;
  cue(input.checked ? 'done' : 'click');
  if (
    guide.repeatable &&
    (done === total || detailDialog.querySelector('[data-action="restart-activity"]'))
  ) {
    renderDetail(guide);
    detailDialog.querySelector('[data-id="' + id + '"]')?.focus();
  }
  if (input.checked)
    notifyUser('Marked objective complete.', () => {
      if (input.isConnected) input.checked = false;
      const latest = recordFor(guide);
      latest.steps = latest.steps.filter((step) => step !== id);
      updateRecord(guide, latest);
      save();
      if (route.detail === guide) renderDetail(guide);
    });
}
// undo, if given, puts a button on the notice that calls it ("Undo", or label when one is given). ms: how long it stays.
function notifyUser(message, undo, label, ms) {
  const inside = detailDialog.open ? detailDialog : utilityDialog.open ? utilityDialog : document.body;
  if (toast.parentElement !== inside) inside.append(toast);
  toast.querySelector('span').textContent = message;
  toast.classList.remove('is-top');
  toast.style.bottom = '';
  const button = toast.querySelector('button');
  button.hidden = !undo;
  button.textContent = label || 'Undo';
  button.onclick = undo
    ? () => {
        toast.hidden = true;
        undo();
      }
    : null;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), ms || (undo ? 8000 : 3200));
}
function focusAtlasInvoker(item) {
  const invoker = detailInvokers.get(itemKey(item));
  const marker = atlas.markers.querySelector('[data-id="' + item.id + '"]');
  const row = atlas.frame.querySelector(
    (phoneLayout() ? '.map-sheet' : '.atlas-index') + ' .place-row[data-id="' + item.id + '"]',
  );
  const fallback = invoker?.matches('.place-row') ? row : marker || row;
  (invoker?.isConnected ? invoker : fallback || atlas.viewport)?.focus({ preventScroll: true });
}
function restoreDetailFocus() {
  if (!dismissedItem) return;
  const invoker = detailInvokers.get(itemKey(dismissedItem));
  if (invoker?.isConnected && invoker !== document.body) invoker.focus({ preventScroll: true });
  else if (route.detail?.type === 'place' && atlas) {
    atlas.sheet.querySelector('[data-action="guide"], .sheet-actions button')?.focus({ preventScroll: true });
  }
  dismissedItem = null;
  if (toast.parentElement === detailDialog) document.body.append(toast);
}
// A picture that fails to load is hidden in place (.missing-art). If its own request failed for want of a
// connection, its box says so instead (.needs-connection, interface.css) and it is asked for again when the
// connection returns. A picture still loading, one that only timed out and one the server refused are left alone.
// On the web "no connection" is navigator.onLine at the moment the request fails. The Android app has no
// permission to watch the network: its wrapper answers 503 to a download that found no route, and reports the
// browser offline after two such in a row and online on any answer from the network (OnlineMedia.java). So
// until that flag turns, the app asks the wrapper about the failed address once; after it, the flag is enough.
const pictureProbe = 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/vice-city-26-thumb.webp'; // never in the APK, so asking for it always goes out
let connectionProbe = 0,
  pictureStatus = null;
function pictureFailed(img) {
  img.classList.add('missing-art');
  const src = img.currentSrc || img.src;
  if (!navigator.onLine) pictureNeedsConnection(img);
  else if (packagedAndroid && src)
    fetch(src, { method: 'HEAD', cache: 'no-store' })
      .then((answer) => {
        const same = img.isConnected && (img.currentSrc || img.src) === src && img.complete && !img.naturalWidth;
        if (answer.status === 503 && same && img.classList.contains('missing-art')) pictureNeedsConnection(img);
      })
      .catch(() => {});
}
function pictureNeedsConnection(img) {
  const first = !document.querySelector('img.needs-connection');
  img.classList.add('needs-connection');
  if (first) sayPicturesWaiting();
  if (packagedAndroid && !connectionProbe) connectionProbe = setInterval(probeConnection, 20000);
  // Measured with the class on: it takes the size the loaded picture has (interface.css).
  const width = img.offsetWidth,
    height = img.offsetHeight;
  if (!width || !height) return;
  // The words need room; a thumbnail gets the symbol alone.
  img.classList.toggle('needs-connection-small', width < 120 || height < 56);
  if (getComputedStyle(img).position === 'static') img.classList.add('needs-connection-anchor');
  if (!img.getAttribute('alt')) {
    // Chromium draws the label only for a picture that has a text alternative, so a decorative one borrows
    // the label's words, unless that would move anything. It stays out of a screen reader's way, as it was:
    // the status line says it once for the screen.
    img.dataset.plainAlt = (img.hasAttribute('alt') ? 'empty' : 'none') + (img.hasAttribute('aria-hidden') ? '' : ' hide');
    img.alt = 'Needs a connection';
    if (img.offsetWidth !== width || img.offsetHeight !== height) restorePictureAlt(img);
    else if (img.dataset.plainAlt.endsWith(' hide')) img.setAttribute('aria-hidden', 'true');
  }
}
function restorePictureAlt(img) {
  const plain = img.dataset.plainAlt;
  if (!plain) return;
  if (plain.startsWith('none')) img.removeAttribute('alt');
  else img.alt = '';
  if (plain.endsWith(' hide')) img.removeAttribute('aria-hidden');
  delete img.dataset.plainAlt;
}
function sayPicturesWaiting() {
  if (!pictureStatus) {
    pictureStatus = document.createElement('p');
    pictureStatus.id = 'picture-status';
    pictureStatus.className = 'sr-only';
    pictureStatus.setAttribute('role', 'status');
    document.body.append(pictureStatus);
  }
  // Emptied first, so the same words are announced again on the next screen that needs them.
  pictureStatus.textContent = '';
  setTimeout(() => {
    pictureStatus.textContent = document.querySelector('img.needs-connection') ? 'Some pictures need a connection.' : '';
  }, 300);
}
function pictureArrived(img) {
  img.classList.remove('missing-art', 'needs-connection', 'needs-connection-small', 'needs-connection-anchor');
  restorePictureAlt(img);
  if (pictureStatus && !document.querySelector('img.needs-connection')) pictureStatus.textContent = '';
}
function retryPictures() {
  for (const img of document.querySelectorAll('img.needs-connection')) {
    const src = img.getAttribute('src');
    pictureArrived(img);
    // Setting the same address again starts the request again; if it fails, the error handler is back.
    if (src !== null) img.src = src;
  }
}
// Only the Android app asks, and only while its flag is offline or a picture is waiting: nothing else tells it
// the network is back. Any answer but the wrapper's 503 came from the network.
function probeConnection() {
  if (!packagedAndroid) return;
  if (navigator.onLine && !document.querySelector('img.needs-connection')) {
    clearInterval(connectionProbe);
    connectionProbe = 0;
    return;
  }
  if (document.visibilityState !== 'visible') return;
  fetch(pictureProbe, { method: 'HEAD', cache: 'no-store' })
    .then((answer) => {
      if (answer.status !== 503) retryPictures();
    })
    .catch(() => {});
}
addEventListener('offline', () => {
  if (packagedAndroid && !connectionProbe) connectionProbe = setInterval(probeConnection, 20000);
});
addEventListener('online', retryPictures);
document.addEventListener('visibilitychange', probeConnection);
document.addEventListener(
  'load',
  (event) => {
    if (event.target instanceof HTMLImageElement && event.target.classList.contains('needs-connection'))
      pictureArrived(event.target);
  },
  true,
);
// The 1.x migration's note (QA-B3-4): a notice in the top bar's row, like "Update ready" (route-book.js), in the panel's
// own colours, until the player dismisses it. It is kept as migrationNote in leonida.shell.v1 until then, so it is
// there again after a reload, and once dismissed it does not come back. #storage-warning is for storage problems only.
let migrationNoteWait = 0;
function showMigrationNote() {
  // Only a positive whole number is a count; anything else in device storage shows nothing.
  const stored = Number(shellPrefs().migrationNote);
  const count = Number.isSafeInteger(stored) && stored > 0 ? stored : 0;
  if (!count || document.querySelector('#migration-note')) return;
  if (updateNoticeBlocked()) {
    migrationNoteWait ||= setInterval(() => {
      if (updateNoticeBlocked()) return;
      clearInterval(migrationNoteWait);
      migrationNoteWait = 0;
      showMigrationNote();
    }, 400);
    return;
  }
  const notice = document.createElement('div');
  notice.id = 'migration-note';
  notice.className = 'toast update-notice migration-note';
  notice.setAttribute('role', 'region');
  notice.setAttribute('aria-label', 'Your earlier save');
  notice.innerHTML = '<span role="status"></span>' + (legacyBackupBlob() ? '<button type="button" class="migration-download">Download it</button>' : '') +
    '<button type="button" class="icon-button" aria-label="Dismiss this note">×</button>';
  notice.querySelector('.migration-download')?.addEventListener('click', () => {
    const blob = legacyBackupBlob();
    if (blob) saveDocument(blob, 'Leonida Life 1.x save.json');
  });
  let cameFrom = null;
  notice.addEventListener('focusin', (event) => {
    if (event.relatedTarget && !notice.contains(event.relatedTarget)) cameFrom = event.relatedTarget;
  });
  const dismiss = () => {
    const held = notice.contains(document.activeElement);
    setShellPref('migrationNote', 0);
    notice.remove();
    if (held && cameFrom?.isConnected) cameFrom.focus();
  };
  notice.querySelector('.icon-button').onclick = dismiss;
  notice.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dismiss();
  });
  // After the bar: on a phone it sits in the page under the bar and scrolls with it, covering nothing (QA-H3); on a wide
  // screen it is fixed in the bar's row, as "Update ready" is.
  const bar = document.querySelector('#topbar');
  if (bar) bar.after(notice);
  else document.body.prepend(notice);
  // Text that arrives after the live region exists is announced.
  setTimeout(() => (notice.querySelector('[role=status]').textContent = legacyArchiveNote(count)), 60);
}
function initialise() {
  document.querySelector('#storage-warning').textContent = storageProblem;
  if (legacyArchiveCut) setShellPref('migrationNote', legacyArchiveCut);
  showMigrationNote();
  if (!location.hash || location.hash === '#main') {
    const view = readRoute().view;
    showLeonidaArrival();
    history.replaceState(
      { life: true },
      '',
      pathFor(view, view === 'atlas' ? findItem('place', state.map.selected) : null),
    );
  } else if (history.state === null) {
    // A deep link or shortcut opened as the tab's first page: mark it as the app's own first entry,
    // so Back from here goes to the home screen instead of doing nothing.
    history.replaceState({ life: true, depth: 0 }, '');
  }
  mountPhoneShell();
  const entry = readRoute();
  if (entry.detail && !history.state?.detail && !(history.state?.depth > 0)) {
    const deepLink = location.hash;
    history.replaceState({ life: true }, '', pathFor(entry.view, null, entry.region));
    history.pushState({ life: true, detail: true }, '', deepLink);
  }
  applyRoute();
  const header = document.querySelector('#topbar');
  new ResizeObserver(() =>
    document.body.style.setProperty('--bar-actual', header.offsetHeight + 'px'),
  ).observe(header);
  addEventListener('popstate', applyRoute);
  addEventListener('hashchange', () => {
    // Fragment navigation can deliver both events for one history entry.
    // A second render would replace the input after the player focused it.
    if(renderedRouteHash===location.hash)return;
    const next = readRoute();
    if (['app','friends','database','garage','classic-codes','discover','legacy','hd','assistant','routes'].includes(next.view) || next.view !== route.view || next.region !== route.region || next.detail !== route.detail)
      applyRoute();
  });
  detailDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDetail();
  });
  detailDialog.addEventListener('close', restoreDetailFocus);
  utilityDialog.addEventListener('close', () => {
    const fallback = document.querySelector('.menu-button');
    if (!utilityDialog.open && (!utilityInvoker?.isConnected || document.activeElement===document.body || utilityInvoker===document.activeElement))
      (utilityInvoker?.isConnected ? utilityInvoker : fallback)?.focus({ preventScroll: true });
    if (toast.parentElement === utilityDialog) document.body.append(toast);
  });
  document.addEventListener(
    'error',
    (event) => {
      if (event.target instanceof HTMLImageElement) {
        if (event.target.hasAttribute('srcset') && publishedPhoto(event.target.getAttribute('src')) && event.target.currentSrc !== event.target.src) {
          event.target.removeAttribute('srcset');
          return;
        }
        pictureFailed(event.target);
        if (event.target.matches('.map-base')) {
          atlas?.caption.insertAdjacentHTML(
            'beforeend',
            '<span class="map-warning" role="status">Map image missing. The place index is still available.</span>',
          );
        }
      }
    },
    true,
  );
}

const catalogAnchor=(path,title,attrs='')=>'<a href="'+esc(path)+'" '+attrs+'>'+esc(title)+'</a>';
