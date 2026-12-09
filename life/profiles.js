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
function prunePlaythrough(input) {
  // The copy below would take seconds on a crafted file of millions of empty rows, so the lists are measured first.
  const lists = [...Object.values(input), input.discoveryTrails?.routes].filter(Array.isArray);
  if (lists.some(list => list.length > 50000)) throw Error('This file is too large to be a Leonida Life playthrough.');
  const s = structuredClone(input), fresh = freshState();
  let dropped = 0;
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
  if (Object.hasOwn(s, 'queue')) s.queue = keepRows(s.queue, stop => { if (typeof stop.key !== 'string' || byKey(stop.key)) { stops.add(stop.key); return true; } return false; });
  if (typeof s.active === 'string' && s.active && !stops.has(s.active)) s.active = '';
  keepKeys(s.notes, key => key.startsWith('pin/') ? discoveryRecords().byId.has(key.slice(4)) : Boolean(byKey(key)));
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
  if (Object.hasOwn(s, 'journal')) s.journal = keepRows(s.journal, entry => typeof entry.key !== 'string' || Boolean(byKey(entry.key)));
  if (Array.isArray(s.looks))
    for (const look of s.looks) if (plain(look) && Object.hasOwn(look, 'pieces')) look.pieces = keep(look.pieces, id => wardrobeItem(id)?.character === look.character);
  keepKeys(s.mysteries, id => Boolean(findItem('entry', id)?.mystery));
  keepKeys(s.milestones, key => milestones.some(([label]) => slug(label) === key));
  if (plain(s.identity) && typeof s.identity.region === 'string' && !findItem('region', s.identity.region)) { s.identity.region = fresh.identity.region; dropped++; }
  if (typeof s.lastView === 'string' && !entryViews.has(s.lastView)) s.lastView = fresh.lastView;
  lastPruned = dropped;
  return s;
}
function validatePlaythrough(input) {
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
  const core = validateImport({ ...s, format: 'leonida-life-session', version: 2 });
  s.earnedTrophies = core.earnedTrophies;
  s.story = core.story;
  for (const key of ['records', 'repeats', 'queue', 'notes']) s[key] = core[key];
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
    !s.journal.every((j) => plain(j) && byKey(j.key) && Number.isFinite(Date.parse(j.date))) ||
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
  const records = Object.entries(bundle.profiles).map(([id, p]) => {
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id) || !plain(p) || typeof p.name !== 'string')
      throw Error('Invalid playthrough.');
    return { id, name: p.name, key: saveKey(owner, id), save: validatePlaythrough(p.save) };
  });
  const before = records.map((p) => [p.key, localStorage.getItem(p.key)]);
  try {
    for (const p of records) localStorage.setItem(p.key, JSON.stringify(p.save));
    writeRoster(records.map(({ id, name, key }) => ({ id, name, key })));
  } catch (error) {
    for (const [key, raw] of before) if (raw === null) localStorage.removeItem(key);
    for (const [key, raw] of before) if (raw !== null) localStorage.setItem(key, raw);
    throw error;
  }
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
      installBundle(result);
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
    syncMessage('Saved to your local account.');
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
      if (latest.body) installBundle(latest.body);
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
