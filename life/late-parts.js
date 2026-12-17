// Parts of the app that are fetched after it has opened, so a first visit on a phone does not wait for them. They share
// the global scope like every other file. A screen that needs one calls latePart(name) and waits; the rest come in idle time.
// portfolio/build.py reads this list: it publishes each file under a name made from its contents and changes the path here.
// offline.js keeps all of them for offline use.
const lateParts = {
  intel:'life/intel-engine.js',
  showroom:'life/app-showroom.js',
  lens:'life/app-lens.js',
};
// A file that arrived cut short still counts as loaded for the browser, so each is asked for the last thing it defines. The three
// files use var, not const or let, at the top level: a second, whole copy could not be read over the first otherwise.
const lateWhole = {intel:() => typeof intelQuick === 'function', showroom:() => 'showroom' in hubScreens, lens:() => 'lens' in hubScreens};
const lateHere = new Set(), lateLoads = {};
const lateMissing = name => Object.hasOwn(lateParts, name) && !lateHere.has(name);
const lateFetch = (name, past) => new Promise((done, fail) => {
  const script = document.createElement('script');
  script.src = lateParts[name]+past;
  script.onload = () => lateWhole[name]() ? done() : script.onerror();
  script.onerror = () => { script.remove(); fail(new Error('A part of the app did not load: '+name)); };
  document.head.append(script);
});
// The second try has an address that no cache holds, for a copy that was saved damaged. After that the next call starts again.
function latePart(name) {
  if (window.leonidaLoadScreens) return window.leonidaLoadScreens().then(()=>latePart(name));
  return lateLoads[name] ||= lateFetch(name, '').catch(() => lateFetch(name, '?again='+Date.now()))
    .then(() => { lateHere.add(name); }, error => { delete lateLoads[name]; throw error; });
}
// Drawn in place of a screen whose part is not here yet. The address decides: a player who has moved on is left alone.
function lateScreen(name, app) {
  const hash = location.hash, here = () => location.hash === hash && main.querySelector('.late-part');
  main.innerHTML = '<article class="hub late-part" aria-busy="true" style="'+appPaint(app)+'"><header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><h1>'+esc(app.name)+'</h1><p role="status">Opening…</p></div></header></article>';
  latePart(name).then(() => { if (here()) renderView(); }, () => {
    const page = here(); if (!page) return;
    page.removeAttribute('aria-busy');
    page.querySelector('[role=status]').textContent = 'This part of the app did not load. Check your connection and try again. If the app has just been updated, reload it.';
    page.insertAdjacentHTML('beforeend', '<p><button type="button" class="button">Try again</button> <button type="button" class="button">Reload</button></p>');
    const [again, reload] = page.querySelectorAll('button');
    again.onclick = () => { if (here()) lateScreen(name, app); };
    reload.onclick = () => location.reload();
  });
}
// One at a time, when the phone has nothing better to do. A failure is left for the screen that needs the part. Last comes the table
// search matches meaning with (search-meaning.js), unless the player's browser asks sites to save data.
function lateFetchAll() {
  const idle = window.requestIdleCallback || (run => setTimeout(run, 300)), names = Object.keys(lateParts);
  const next = () => { const name = names.shift(); if (name) idle(() => latePart(name).catch(() => {}).then(next), {timeout:10000}); else if (!navigator.connection?.saveData) idle(() => meaningLoad(), {timeout:10000}); };
  next();
}

// Used by Intel, Showroom and Lens, whichever comes first.
const intelNoPin = new Set(['Random events', 'Gang operations']); // never named while the story is hidden, as on the map
// Which pins may be named. Once the player has chosen a story setting it is the rule that lists and search follow. Before
// that it is the map's own rule for Chapter 1 (discoveryLater).
let intelPinSeen = new Map(), intelPinKey = '';
function intelPinOk(pin) {
  if (!state.spoilers) return true;
  const key = storyLevel()+storyChapter()+storyChosen(); if (key !== intelPinKey) { intelPinKey = key; intelPinSeen = new Map(); }
  if (!intelPinSeen.has(pin.id)) intelPinSeen.set(pin.id, storyChosen() ? storyPinShown(pin) : !discoveryLater(pin) && !intelNoPin.has(discoveryLayer(pin)));
  return intelPinSeen.get(pin.id);
}

// Used by record pages at once, and by Showroom.
const showroomById = new Map();
function indexShowroom() {
  for (const row of intelData.vehicles) showroomById.set(row.id,row);
}
if (intelData.vehicles) indexShowroom();
// For other files: can #app/showroom/<id> open this record? True for a known vehicle the player's spoiler setting allows.
function showroomHas(id) {
  return showroomById.has(id) && (!gtaBaseById.has(id) || gtaBaseVisible(gtaBaseById.get(id)));
}
