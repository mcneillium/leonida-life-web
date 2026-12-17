const isHosted = document.documentElement.dataset.edition !== 'portfolio' &&
  location.protocol === 'http:' && location.hostname === '127.0.0.1';
const uid = () => crypto.randomUUID();
const defaultProfile = { id: 'original', name: 'My playthrough', key: BASE_KEY };
let account = null,
  owner = 'guest',
  syncTimer = 0,
  syncBusy = false,
  syncAgain = false;
let syncStatus = '',
  profileImport = null,
  verifyingEmail = '';
const accountKey = (kind, who = owner) => 'leonida-' + kind + '-' + who;
function localJSON(key, fallback) {
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : JSON.parse(raw);
}
function roster() {
  return localJSON(accountKey('profiles'), owner === 'guest' ? [defaultProfile] : []);
}
function writeRoster(rows) {
  localStorage.setItem(accountKey('profiles'), JSON.stringify(rows));
}
function activeProfile() {
  return roster().find((p) => p.key === STATE_KEY) || roster()[0];
}
function saveKey(who, id) {
  return 'leonida-save-' + who + '-' + id;
}
function resetView(view) {
  searchLists.clear(); // each playthrough has its own searches
  resetDispatch();
  cancelCamera();
  guideSearch = '';
  guideFilter = 'All';
  pendingImport = null;
  profileImport = null;
  clearTimeout(toastTimer);
  toast.hidden = true;
  toast.querySelector('button').onclick = null;
  player.pause();
  player.removeAttribute('src');
  player.load();
  radioRequest++;
  clearTimeout(radioTimer);
  radioPhase = 'idle';
  detailInvokers.clear();
  guideDraft = null;
  wardrobeCompare = '';
  fieldQuery = '';
  fieldKind = 'All';
  unmountAtlas();
  unmountDiscoveryMap();
  if (detailDialog.open) detailDialog.close();
  if (utilityDialog.open) closeUtility();
  route = null;
  navigate('#' + view, true);
  updateRadioUI();
}
function activateProfile(profile, view = 'profiles') {
  STATE_KEY = profile.key;
  localStorage.setItem('leonida-active-save', STATE_KEY);
  localStorage.setItem(accountKey('selected'), profile.id);
  storageProblem = '';
  state = loadState();
  allowWrites = !storageProblem;
  resetView(view);
}
function newProfile(name, snapshot = freshState(), id = uid()) {
  const profile = { id, name: name.trim().slice(0, 60) || 'New playthrough', key: saveKey(owner, id) };
  const current = roster();
  localStorage.setItem(profile.key, JSON.stringify(snapshot));
  try {
    writeRoster([...current, profile]);
  } catch (error) {
    // A quota failure must not leave an imported save stranded outside the roster.
    localStorage.removeItem(profile.key);
    throw error;
  }
  activateProfile(profile);
  return profile;
}
function deviceBundle() {
  return {
    version: 1,
    profiles: Object.fromEntries(
      roster().map((p) => [p.id, { name: p.name, save: localJSON(p.key, freshState()) }]),
    ),
  };
}
// An older copy can hold ids today's data no longer has: a guide or step, a vehicle, a found place, a map mark, a piece of
// clothing. loadState() drops those quietly when a save is opened, so an import does the same instead of refusing the
// whole playthrough (SEC-B: copies carried from the portfolio's moved page are exactly as they were stored). Only ids are
// dropped: anything of the wrong shape is left as it is, for validatePlaythrough() to refuse. lastPruned counts what was
// left out, for the import preview to say so.
let lastPruned = 0;
// Runs and journal rows over their limits (and runs dated in the future) are counted apart from lastPruned, so the
// preview can say what they are (QA-B3-3). Set by validatePlaythrough().
let lastTrimmed = { runs: 0, future: 0, rows: 0 };
// The heaviest playthrough measured for 2.7 is about 930,000 characters of JSON and 28,000 values (SECFIX27-06, 11). The
// size limit is above the most the app can write (SECFIX27-13): every list at its limit at once (listsAtMost, about
// 2,020,000 measured) and free text up to the rest (textFits() in state.js). The nodes of that playthrough, about
// 174,000 with an archive as dense as JSON allows, are well under the node limit.
const playthroughSizeLimit = 3000000, playthroughNodeLimit = 300000, lookLimit = 500;
function prunePlaythrough(input) {
  // The copy below would take seconds on a crafted file of millions of empty rows, so the lists are measured first.
  const lists = [...Object.values(input), input.discoveryTrails?.routes].filter(Array.isArray);
  if (lists.some(list => list.length > 50000)) throw Error('This file is too large to be a Leonida Life playthrough.');
  // So are the fields of objects (SECFIX27-11): a file of millions of unknown fields held the page for seconds. Every
  // value at every depth is counted before the copy, and a file with more than any playthrough holds is refused. The
  // heaviest playthrough measured for 2.7 (every guide, pin, objective and trophy, 700 notes, 3,000 journal rows) has
  // about 28,000.
  let nodes = 0;
  for (const pile = [input]; pile.length;) {
    const node = pile.pop();
    if (Array.isArray(node)) {
      if ((nodes += node.length) > playthroughNodeLimit) throw Error('This file is too large to be a Leonida Life playthrough.');
      for (const value of node) if (value && typeof value === 'object') pile.push(value);
      continue;
    }
    for (const key in node) {
      if (!Object.hasOwn(node, key)) continue;
      if (++nodes > playthroughNodeLimit) throw Error('This file is too large to be a Leonida Life playthrough.');
      if (node[key] && typeof node[key] === 'object') pile.push(node[key]);
    }
  }
  const s = structuredClone(input), fresh = freshState();
  let dropped = 0;
  // JSON can give an object a field of its own called "__proto__", "constructor" or "prototype". No playthrough has one
  // at any depth, and a later copy or merge could mistake one for the real thing, so they go first, wherever they are.
  // A loop and not a function that calls itself: a crafted file can be nested deeper than the stack allows.
  for (const pile = [s]; pile.length;) {
    const node = pile.pop();
    if (Array.isArray(node)) { for (const value of node) if (value && typeof value === 'object') pile.push(value); continue; }
    for (const key of Object.keys(node)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') { delete node[key]; dropped++; }
      else if (node[key] && typeof node[key] === 'object') pile.push(node[key]);
    }
  }
  // Lists are cleaned only where they are present: a field an older copy does not have stays absent, for the defaults.
  // Only unknown text ids are dropped and counted. Anything else in a list, a repeated id included, is left for the strict
  // checks to refuse. A list far longer than any playthrough could make is refused first, so a crafted file cannot hold
  // the page up while it is cleaned, and so is a file with more to clean in all than any playthrough holds (many routes).
  let looked = 0;
  const tooLong = list => {
    looked += list.length;
    if (list.length > 50000 || looked > 200000) throw Error('This file is too large to be a Leonida Life playthrough.');
  };
  const keep = (list, ok) => {
    if (!Array.isArray(list)) return list;
    tooLong(list);
    return list.filter(id => { const kept = typeof id !== 'string' || ok(id); if (!kept) dropped++; return kept; });
  };
  const keepKeys = (book, ok) => {
    if (!plain(book)) return;
    const keys = Object.keys(book);
    tooLong(keys);
    for (const key of keys) if (!ok(key, book[key])) { delete book[key]; dropped++; }
  };
  const keepRows = (list, ok) => Array.isArray(list) ? (tooLong(list), list).filter(row => { const kept = !plain(row) || ok(row); if (!kept) dropped++; return kept; }) : list;
  for (const [group, repeatable] of [['records', false], ['repeats', true]])
    keepKeys(s[group], (id, record) => {
      const guide = findItem('guide', id);
      if (!guide || Boolean(guide.repeatable) !== repeatable) return false;
      if (plain(record) && Object.hasOwn(record, 'steps')) record.steps = keep(record.steps, step => guide.steps.some(row => row.id === step));
      return true;
    });
  const stops = new Set();
  if (Object.hasOwn(s, 'queue')) s.queue = keepRows(s.queue, stop => { if (typeof stop.key !== 'string' || exactKey(stop.key)) { stops.add(stop.key); return true; } return false; });
  if (typeof s.active === 'string' && s.active && !stops.has(s.active)) s.active = '';
  keepKeys(s.notes, key => key.startsWith('pin/') ? discoveryRecords().byId.has(key.slice(4)) : exactKey(key));
  if (Object.hasOwn(s, 'earnedTrophies')) s.earnedTrophies = keep(s.earnedTrophies, id => trophyArchive.some(t => t.id === id));
  if (Object.hasOwn(s, 'vehicleScans')) s.vehicleScans = keep(s.vehicleScans, id => vehicleModels.has(id));
  keepKeys(s.missionObjectives, (id, keys) => {
    const mission = findItem('mission', id);
    if (!mission) return false;
    const known = new Set(objectiveRows(mission).map(row => row.key));
    if (Array.isArray(keys)) s.missionObjectives[id] = keep(keys, key => known.has(key));
    return true;
  });
  const pin = id => discoveryRecords().byId.has(id);
  if (Object.hasOwn(s, 'discoveryFound')) s.discoveryFound = keep(s.discoveryFound, pin);
  if (plain(s.discoveryTrails) && Array.isArray(s.discoveryTrails.routes))
    for (const trail of s.discoveryTrails.routes) if (plain(trail) && Object.hasOwn(trail, 'stops')) trail.stops = keep(trail.stops, pin);
  keepKeys(s.atlasMarks, key => legendRows.get(key)?.[2] === 'mark');
  keepKeys(s.styleChecklist, (key, tick) => validStyleChecklist({ [key]: tick }));
  if (Array.isArray(s.trips))
    for (const trip of s.trips) if (plain(trip)) {
      if (Object.hasOwn(trip, 'stops')) trip.stops = keep(trip.stops, id => typeof id === 'string' && Boolean(placeOf(id)));
      const onRoute = Array.isArray(trip.stops) && new Set(trip.stops);
      if (onRoute && Object.hasOwn(trip, 'visited')) trip.visited = keep(trip.visited, id => onRoute.has(id));
    }
  if (plain(s.legacy)) {
    if (Object.hasOwn(s.legacy, 'stamps')) s.legacy.stamps = keep(s.legacy.stamps, id => legacyGames.some(g => g.id === id));
    if (typeof s.legacy.current === 'string' && !legacyGames.some(g => g.id === s.legacy.current)) { s.legacy.current = fresh.legacy.current; dropped++; }
  }
  if (Object.hasOwn(s, 'owned')) s.owned = keep(s.owned, id => Boolean(wardrobeItem(id)));
  if (Object.hasOwn(s, 'journal')) s.journal = keepRows(s.journal, entry => typeof entry.key !== 'string' || exactKey(entry.key));
  if (Array.isArray(s.looks))
    for (const look of s.looks) if (plain(look) && Object.hasOwn(look, 'pieces')) look.pieces = keep(look.pieces, id => wardrobeItem(id)?.character === look.character);
  keepKeys(s.mysteries, id => Boolean(findItem('entry', id)?.mystery));
  keepKeys(s.milestones, key => milestones.some(([label]) => slug(label) === key));
  if (plain(s.identity) && typeof s.identity.region === 'string' && !findItem('region', s.identity.region)) { s.identity.region = fresh.identity.region; dropped++; }
  if (typeof s.lastView === 'string' && !entryViews.has(s.lastView)) s.lastView = fresh.lastView;
  // A file can carry fields this version has never had, and text where a switch or a number belongs, in the places the
  // strict checks do not look (security review, 5 December 2026). Nothing shows them unescaped today; so that it stays
  // true, an import keeps only the fields a playthrough has: those of freshState() and the Voice studio's scripts, at every level.
  // A known field of the wrong kind in one of those places goes back to its default. Every one left out is counted.
  // Only the copy being imported is cleaned: a save already on the device is never rewritten (saved data is a contract),
  // and a file from a newer version loses only what this version could not have used.
  for (const key of Object.keys(s)) if (!Object.hasOwn(fresh, key) && key !== 'voiceScripts') { delete s[key]; dropped++; }
  // One script that is too long, or is not text, is left out on its own: the others in the file are the player's work.
  if (Object.hasOwn(s, 'voiceScripts') && !plain(s.voiceScripts)) { delete s.voiceScripts; dropped++; }
  else if (Object.hasOwn(s, 'voiceScripts')) {
    let room = 400, cut = 0;
    for (const [key, text] of Object.entries(s.voiceScripts))
      if (room-- <= 0 || key.length > 160 || typeof text !== 'string' || text.length > 2000) { delete s.voiceScripts[key]; dropped++; cut++; }
    if (cut && !Object.keys(s.voiceScripts).length) delete s.voiceScripts;
  }
  const short = value => typeof value === 'string' && value.length <= 200;
  // The same one level down (security review SECFIX27-01, 10 December 2026): each of these holds only the fields the app
  // writes there. identity: edition.js. legacy: legacy.js. Itineraries: discoveryCreateTrail(). Routes: addTrip().
  // Looks: newLook(). Journal: secondary.js. A personal map position: atlas-legend.js.
  const only = (book, keys) => { if (plain(book)) for (const key of Object.keys(book)) if (!keys.includes(key)) { delete book[key]; dropped++; } };
  const rowsOnly = (list, keys) => { if (Array.isArray(list)) for (const row of list) only(row, keys); };
  only(s.identity, ['name', 'region']);
  only(s.legacy, ['current', 'stamps']);
  only(s.discoveryTrails, ['active', 'routes']);
  if (plain(s.discoveryTrails)) rowsOnly(s.discoveryTrails.routes, ['id', 'name', 'stops']);
  rowsOnly(s.trips, ['id', 'name', 'stops', 'visited']);
  rowsOnly(s.looks, ['id', 'character', 'name', 'pieces']);
  rowsOnly(s.journal, ['id', 'key', 'date']);
  if (plain(s.atlasMarks)) rowsOnly(Object.values(s.atlasMarks), ['x', 'y']);
  // Free text and ids have the length the app's own fields give them. A look's name is cut to the 60 its box allows; a
  // journal row whose date is not a short piece of text goes, and an id of the wrong kind is taken off its row.
  if (Array.isArray(s.looks))
    for (const look of s.looks) if (plain(look) && typeof look.name === 'string' && look.name.length > 60) { look.name = look.name.slice(0, 60); dropped++; }
  if (Array.isArray(s.journal)) {
    s.journal = s.journal.filter(row => { const kept = !plain(row) || (typeof row.date === 'string' && row.date.length <= 40); if (!kept) dropped++; return kept; });
    // A journal id is what secondary.js writes, crypto.randomUUID() (SECFIX27-09).
    for (const row of s.journal) if (plain(row) && Object.hasOwn(row, 'id') && !(typeof row.id === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(row.id))) { delete row.id; dropped++; }
  }
  // Each of these three holds ids of one kind, and only once (SECFIX27-06): a reveal is the key of a library item
  // (secondary.js, 'reveal'), a favourite an entry's id (edition.js, 'favourite'), a followed region a region's id.
  const once = ok => { const seen = new Set(); return id => !seen.has(id) && ok(id) && Boolean(seen.add(id)); };
  if (Object.hasOwn(s, 'reveals')) s.reveals = keep(s.reveals, once(exactKey));
  if (Object.hasOwn(s, 'favourites')) s.favourites = keep(s.favourites, once(id => Boolean(findItem('entry', id))));
  if (Object.hasOwn(s, 'followed')) s.followed = keep(s.followed, once(id => Boolean(findItem('region', id))));
  // The archive is kept by size, by the same rule as a session import (cleanArchive() in state.js).
  if (plain(s.archive)) { const clean = cleanArchive(s.archive); s.archive = clean.archive; dropped += clean.dropped; }
  const tidy = (book, base, key, ok) => { if (Object.hasOwn(book, key) && !ok(book[key])) { book[key] = base[key]; dropped++; } };
  for (const part of ['map', 'audio', 'appearance']) if (plain(s[part]))
    for (const key of Object.keys(s[part])) if (!Object.hasOwn(fresh[part], key)) { delete s[part][key]; dropped++; }
  if (plain(s.map)) for (const key of ['region', 'category', 'selected', 'query']) tidy(s.map, fresh.map, key, short);
  if (plain(s.audio)) {
    for (const key of ['effects', 'mute']) tidy(s.audio, fresh.audio, key, value => typeof value === 'boolean');
    tidy(s.audio, fresh.audio, 'station', id => stations.some(station => station.id === id));
  }
  if (plain(s.appearance)) for (const key of ['palette', 'typeface']) tidy(s.appearance, fresh.appearance, key, value => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value));
  else if (Object.hasOwn(s, 'appearance')) { s.appearance = fresh.appearance; dropped++; }
  for (const key of ['goal', 'lastGuide', 'activeLook']) tidy(s, fresh, key, short);
  for (const key of ['intro', 'migrated']) tidy(s, fresh, key, value => typeof value === 'boolean');
  tidy(s, fresh, 'minutes', value => Number.isFinite(value) && value >= 0 && value <= 1440);
  lastPruned = dropped;
  return s;
}
function validatePlaythrough(input, options) {
  if (!plain(input) || input.version !== 2 || !plain(input.records) || !Array.isArray(input.queue))
    throw Error('Choose a Leonida Life playthrough export.');
  const s = { ...freshState(), ...prunePlaythrough(input) };
  if (plain(s.map)) {
    const camera = freshMap();
    s.map = s.map.revision === camera.revision ? { ...camera, ...s.map } : camera;
  }
  if(!plain(s.legacy)||!legacyGames.some(g=>g.id===s.legacy.current)||!Array.isArray(s.legacy.stamps)||s.legacy.stamps.length>legacyGames.length||s.legacy.stamps.some(id=>!legacyGames.some(g=>g.id===id)))throw Error('Invalid legacy passport.');
  if (!validTripBook(s)) throw Error('Invalid saved routes.');
  if (!validStyleChecklist(s.styleChecklist)) throw Error('Invalid shopping checklist.');
  if (!validVehicleScans(s.vehicleScans)) throw Error('Invalid vehicle scan checklist.');
  if (!validAtlasMarks(s.atlasMarks)) throw Error('Invalid personal map positions.');
  if (!validDiscoveryFound(s.discoveryFound)) throw Error('Invalid discovery checklist.');
  if (!validDiscoveryTrailBook(s.discoveryTrails)) throw Error('Invalid discovery itineraries.');
  const core = validateImport({ ...s, format: 'leonida-life-session', version: 2 }, options);
  s.earnedTrophies = core.earnedTrophies;
  s.story = core.story;
  for (const key of ['records', 'repeats', 'queue', 'notes']) s[key] = core[key];
  lastTrimmed = { runs: core.runsLeftOut, future: core.runsFuture, rows: 0 };
  if (
    s.mode !== 'story' ||
    !plain(s.identity) ||
    typeof s.identity.name !== 'string' ||
    s.identity.name.length > 60 ||
    !findItem('region', s.identity.region) ||
    !plain(s.milestones) ||
    !Object.entries(s.milestones).every(([key, value]) =>
      milestones.some(
        ([label, max]) => slug(label) === key && Number.isInteger(value) && value >= 0 && value <= max,
      ),
    ) ||
    !plain(s.map) ||
    ![s.map.x, s.map.y, s.map.z].every(Number.isFinite) ||
    s.map.x < 0 || s.map.x > MAP.width || s.map.y < 0 || s.map.y > MAP.height ||
    s.map.z < 1 || s.map.z > 52 ||
    !['peek', 'expanded'].includes(s.map.sheet) ||
    typeof s.map.query !== 'string' ||
    typeof s.spoilers !== 'boolean' ||
    !plain(s.audio) ||
    ![s.audio.radio, s.audio.cues].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
    !plain(s.mysteries) ||
    !Object.entries(s.mysteries).every(([id, n]) => findItem('entry', id)?.mystery && [0, 1, 2].includes(n))
  )
    throw Error('Invalid profile settings or progress counters.');
  if (
    !Number.isInteger(s.chapter) ||
    s.chapter < 0 ||
    s.chapter > 5 ||
    !entryViews.has(s.lastView) ||
    !plain(s.map) ||
    !plain(s.audio) ||
    !Array.isArray(s.reveals) ||
    !s.reveals.every((key) => typeof key === 'string') ||
    !Array.isArray(s.favourites) ||
    !s.favourites.every((id) => typeof id === 'string') ||
    !Array.isArray(s.followed) ||
    !s.followed.every((id) => typeof id === 'string') ||
    !Array.isArray(s.owned) ||
    !s.owned.every((id) => wardrobeItem(id)) ||
    !plain(s.mysteries) ||
    !Array.isArray(s.journal) ||
    !s.journal.every((j) => plain(j) && exactKey(j.key) && Number.isFinite(Date.parse(j.date))) ||
    !Array.isArray(s.looks) ||
    !s.looks.every(
      (l) =>
        plain(l) &&
        typeof l.id === 'string' &&
        /^[a-zA-Z0-9-]{1,80}$/.test(l.id) &&
        typeof l.name === 'string' &&
        ['Jason', 'Lucia'].includes(l.character) &&
        Array.isArray(l.pieces) &&
        l.pieces.every((id) => wardrobeItem(id)?.character === l.character),
    )
  )
    throw Error('This playthrough contains invalid fields.');
  // Every list above is checked for what is in it; these say how much (SECFIX27-06). A list longer than a player could
  // make, or a playthrough larger in all than the heaviest one measured, is refused whole and the player is told, so
  // one file cannot fill the browser's storage and nothing is cut without a word.
  // The app never writes more than these: it keeps the newest journalLimit rows and refuses a look past lookLimit
  // (SECFIX27-13). A journal from before that limit keeps its newest rows, and the rest are counted.
  if (s.journal.length > journalLimit) {
    lastTrimmed.rows = s.journal.length - journalLimit;
    s.journal = keepNewest(s.journal, journalLimit, (row) => row.date);
  }
  if (s.looks.length > lookLimit) throw Error('This playthrough has more saved looks than Leonida Life keeps. Nothing was imported.');
  if (JSON.stringify(s).length > playthroughSizeLimit) throw Error('This playthrough is larger than Leonida Life keeps. Nothing was imported.');
  return s;
}
function installBundle(bundle) {
  if (
    !plain(bundle) ||
    bundle.version !== 1 ||
    !plain(bundle.profiles) ||
    !Object.keys(bundle.profiles).length
  )
    throw Error('Invalid account save.');
  // A sync brings back this device's own saves with the account's. validatePlaythrough() cleans a copy; writing that copy
  // over a save already here would rewrite it (saved data is a contract, SECFIX27-13). So a save the bundle carries
  // exactly as it is stored here is left alone, and one changed elsewhere keeps this device's archive when it carries
  // that archive unchanged (an archive from before the limits is never cut). Everything else is checked as an import.
  // Returns what the limits left out of the saves written, for the caller to tell the player (SECFIX27-16).
  const cut = { runs: 0, future: 0, rows: 0 };
  const records = Object.entries(bundle.profiles).map(([id, p]) => {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id) || !plain(p) || typeof p.name !== 'string')
      throw Error('Invalid playthrough.');
    const key = saveKey(owner, id);
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
    if (plain(stored) && equalSave(stored, p.save)) return { id, name: p.name, key, save: null };
    const save = validatePlaythrough(p.save, { keepFuture: true });
    for (const part of ['runs', 'future', 'rows']) cut[part] += lastTrimmed[part];
    if (plain(stored) && plain(p.save) && plain(stored.archive) && equalSave(stored.archive, p.save.archive)) save.archive = stored.archive;
    return { id, name: p.name, key, save };
  });
  const before = records.map((p) => [p.key, localStorage.getItem(p.key)]);
  try {
    for (const p of records) if (p.save) localStorage.setItem(p.key, JSON.stringify(p.save));
    writeRoster(records.map(({ id, name, key }) => ({ id, name, key })));
  } catch (error) {
    for (const [key, raw] of before) if (raw === null) localStorage.removeItem(key);
    for (const [key, raw] of before) if (raw !== null) localStorage.setItem(key, raw);
    throw error;
  }
  return cut;
}
// What a sync or a sign-in says when the limits shortened a save it brought to this device (SECFIX27-16).
function syncCutNote(cut) {
  const lines = trimmedText(cut, true);
  if (lines.length) notifyUser('Your account copy was brought to this device. ' + lines.join(' '), null, null, 12000);
  return lines.join(' ');
}
async function api(path, data, expectedOwner = account?.uid) {
  const response = await fetch('/api/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(expectedOwner && path !== 'me' ? { 'X-Leonida-Owner': expectedOwner } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || 'Local service unavailable.'), { status: response.status });
  return result;
}
let dbPromise;
function profileDB() {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('leonida-playthroughs', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('replicas');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return dbPromise;
}
async function replica(key, value) {
  const db = await profileDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('replicas', value === undefined ? 'readonly' : 'readwrite');
    const store = tx.objectStore('replicas');
    const req =
      value === undefined ? store.get(key) : value === null ? store.delete(key) : store.put(value, key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}
function equalSave(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equalSave(v, b[i]));
  if (!plain(a) || !plain(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => own(b, k) && equalSave(a[k], b[k]));
}
// Keep divergent edits to the same field as a separately named playthrough.
function mergeBundles(base, local, remote) {
  const profiles = { ...remote.profiles };
  for (const [id, mine] of Object.entries(local.profiles)) {
    const prior = base?.profiles?.[id],
      theirs = profiles[id];
    if (!theirs || equalSave(prior, theirs)) {
      profiles[id] = mine;
      continue;
    }
    if (equalSave(prior, mine) || equalSave(mine, theirs)) continue;
    let conflict = false;
    function merge(a, b, c, field) {
      if (equalSave(a, b)) return c;
      if (equalSave(a, c) || equalSave(b, c)) return b;
      if (['map', 'audio', 'lastView', 'lastGuide', 'intro'].includes(field)) return b;
      if (plain(b) && plain(c)) {
        const merged = Object.create(null);
        for (const k of new Set([...Object.keys(b), ...Object.keys(c)])) {
          const value = merge(a?.[k], b[k], c[k], k);
          if (value !== undefined) merged[k] = value;
        }
        return merged;
      }
      conflict = true;
      return c;
    }
    profiles[id] = merge(prior, mine, theirs);
    if (conflict) profiles[uid()] = { name: mine.name + ' · device copy', save: mine.save };
  }
  return { version: 1, profiles };
}
function syncMessage(message) {
  syncStatus = message;
  const el = document.querySelector('#sync-status');
  if (el) el.textContent = message;
}
async function syncAccount() {
  if (!isHosted || !account) return;
  if (syncBusy) {
    syncAgain = true;
    return;
  }
  syncBusy = true;
  const who = owner;
  let cutNote = '';
  try {
    const current = deviceBundle();
    let meta = (await replica(who)) || { revision: 0, base: null };
    if (!equalSave(meta.base, current) && !equalSave(meta.pending?.payload, current)) {
      meta = { ...meta, pending: { op: uid(), payload: current } };
      await replica(who, meta);
    }
    const latest = await api('save', undefined, who);
    if (owner !== who) return;
    let payload = current;
    if (latest.revision !== meta.revision && latest.body)
      payload = mergeBundles(meta.base, payload, latest.body);
    const op = meta.pending && equalSave(meta.pending.payload, payload) ? meta.pending.op : uid();
    const pending = { op, payload };
    await replica(who, { ...meta, pending });
    if (owner !== who) return;
    const unchanged = equalSave(payload, latest.body);
    const version = unchanged
      ? latest.revision
      : (await api('save', { op, expected: latest.revision, payload }, who)).revision;
    if (owner !== who) return;
    const now = deviceBundle();
    const result = equalSave(now, current) ? payload : mergeBundles(current, now, payload);
    if (!equalSave(now, result)) {
      const active = activeProfile()?.id;
      cutNote = syncCutNote(installBundle(result));
      const profile = roster().find((p) => p.id === active) || roster()[0];
      STATE_KEY = profile.key;
      state = loadState();
      if (route && !detailDialog.open && !utilityDialog.open) {
        if (atlas) {
          renderAtlasPanels();
          paintMap();
        } else renderView();
      }
    }
    await replica(who, { revision: version, base: payload });
    if (owner !== who) return;
    if (!equalSave(result, payload)) syncAgain = true;
    syncMessage('Saved to your local account.' + (cutNote ? ' ' + cutNote : ''));
  } catch (err) {
    if (owner !== who) return;
    if (err.status === 409) syncAgain = true;
    syncMessage('Saved on this device. ' + err.message);
  } finally {
    syncBusy = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync();
    }
  }
}
function scheduleSync() {
  if (!account) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncAccount, 700);
}
async function enterAccount(user) {
  const latest = await api('save', undefined, user.uid); // Keep the guest active until the owner's save arrives.
  const guestOwner = owner;
  const previouslyActive = STATE_KEY;
  owner = user.uid;
  try {
    if (!roster().length) {
      if (latest.body) syncCutNote(installBundle(latest.body));
      else {
        const p = { id: uid(), name: 'My story', key: '' };
        p.key = saveKey(owner, p.id);
        localStorage.setItem(p.key, JSON.stringify(freshState()));
        writeRoster([p]);
      }
      await replica(owner, { revision: latest.revision, base: latest.body });
    }
    account = user;
    localStorage.setItem('leonida-device-owner', owner);
    const p = roster().find((x) => x.id === localStorage.getItem(accountKey('selected'))) || roster()[0];
    activateProfile(p);
    await syncAccount();
  } catch (error) {
    owner = guestOwner;
    STATE_KEY = previouslyActive;
    throw error;
  }
}
async function leaveAccount(remove = false) {
  const old = owner;
  if (!remove) {
    await syncAccount();
    if (syncBusy || !syncStatus.startsWith('Saved to your local account'))
      throw Error('Finish syncing or export your changes before signing out.');
  }
  await api(
    remove ? 'delete' : 'signout',
    remove ? { confirm: document.querySelector('#delete-confirm').value } : {},
  );
  await clearAccountCache(old);
  clearTimeout(syncTimer);
  account = null;
  owner = 'guest';
  myTips = [];
  localStorage.removeItem('leonida-device-owner');
  const selected = roster().find((p) => p.id === localStorage.getItem(accountKey('selected'))) || roster()[0];
  syncStatus = '';
  activateProfile(selected);
}
async function clearAccountCache(who) {
  const rows = localJSON(accountKey('profiles', who), []);
  for (const p of rows) {
    localStorage.removeItem(p.key);
    localStorage.removeItem('leonida-dispatch-reports-' + p.key);
    localStorage.removeItem(journeyStorageKey(p.key));
    localStorage.removeItem(onlineStorageKey(p.key));
    youDrop(p.key);
  }
  for (const k of ['profiles', 'selected']) localStorage.removeItem(accountKey(k, who));
  localStorage.removeItem('leonida-trusted-owner');
  sessionStorage.removeItem('leonida-unlocked-' + who);
  await replica(who, null);
}
function downloadProfile() {
  const body = {
    format: 'leonida-playthrough',
    version: 1,
    name: activeProfile()?.name || 'My story',
    save: state,
  };
  saveDocument(new Blob([JSON.stringify(body)], {type:'application/json'}),'Leonida Life-playthrough.json');
}

async function saveDocument(blob, name) {
  if (packagedAndroid) {
    const reader = new FileReader();
    reader.onload = () => window.LeonidaFiles.save(name, blob.type, String(reader.result).split(',')[1]);
    reader.onerror = () => notifyUser('Could not read the export.');
    reader.readAsDataURL(blob);
    return;
  }
  const link = document.createElement('a'),
    url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
