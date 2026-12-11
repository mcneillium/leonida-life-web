const BASE_KEY = 'leonida-life-v2';
let STATE_KEY = BASE_KEY;
try { STATE_KEY = localStorage.getItem('leonida-active-save') || BASE_KEY; } catch {}
try {
  const previous=localStorage.getItem('leonida-device-owner');
  if(previous && !sessionStorage.getItem('leonida-unlocked-'+previous) && localStorage.getItem('leonida-trusted-owner')!==previous)STATE_KEY=BASE_KEY;
} catch {}
const OLD_KEY = 'leonida-handbook-v1';
const BACKUP_KEY = 'leonida-life-legacy-backup-v1';
// Local saves are measured as strings. UTF-8 JSON files with Unicode notes can be larger.
const playthroughFileLimit = 32 * 1024 * 1024;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
const freshMap = () => ({
  revision: MAP.revision,
  x: MAP.width / 2,
  y: MAP.height / 2,
  z: 1,
  region: '',
  category: 'All places',
  query: '',
  sheet: 'peek',
  selected: '',
});
const freshState = () => ({
  version: 2,
  intro: false,
  lastView: 'atlas',
  appearance:{palette:'pause',typeface:'studio'},
  discoveryFound: [],
  atlasMarks: {},
  missionObjectives: {},
  vehicleScans: [],
  earnedTrophies: [],
  discoveryTrails: {active:'', routes:[]},
  lastGuide: '',
  chapter: 1,
  spoilers: true,
  story: { level: '', at: null, ticks: [] },
  reveals: [],
  records: {},
  repeats: {},
  queue: [],
  active: '',
  notes: {},
  trips: [], activeTrip: '',
  legacy:{current:'gta',stamps:[]},
  archive: {},
  mode:'story', identity:{name:'',region:'leonida-keys'}, looks:[], owned:[], styleChecklist:{}, mysteries:{}, milestones:{}, favourites:[], journal:[], followed:[], activeLook:'', goal:'Explore', minutes:30,
  migrated: false,
  map: freshMap(),
  audio: { station: stations[0].id, radio: 0.62, cues: 0.24, effects: false, mute: false },
});
// The spoiler level and the player's place in the story. `story` is an addition of 2.4: `chapter` and `spoilers` keep
// the meaning they have always had, so every screen that only reads those two is right at every level.
//   level  '' until the player chooses. 'strict' Hide the story, 'where' Up to where I am, 'gameplay' Gameplay only,
//          'all' Show everything. Strict and gameplay store chapter 0 with spoilers hidden.
//   at     how far the player really is: 0 not started, 1 to 5 the chapter, 6 finished. null until chosen.
//   ticks  ids ticked in the Chapters app (rows of storyFacts in story-data.js).
// An older version of the app can change `chapter` or `spoilers` without knowing about `story`. Those two win: the level
// is worked out from them, and the stored level only tells strict and gameplay apart from a player in the Prologue.
const storyLevels = ['strict', 'where', 'gameplay', 'all'];
const validStory = (value) =>
  plain(value) &&
  (value.level === '' || storyLevels.includes(value.level)) &&
  (value.at === null || (Number.isInteger(value.at) && value.at >= 0 && value.at <= 6)) &&
  Array.isArray(value.ticks) && value.ticks.length <= 400 &&
  value.ticks.every((id) => typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id));
const storyLevel = () =>
  !state.spoilers ? 'all' : ['strict', 'gameplay'].includes(state.story.level) && state.chapter === 0 ? state.story.level : 'where';
// Chapter 1 with spoilers hidden is how every playthrough starts, so on its own it is not a choice.
const storyChosen = () => state.story.level !== '' || state.chapter !== 1 || !state.spoilers;
const storyChapter = () =>
  ['strict', 'gameplay'].includes(storyLevel()) ? state.story.at ?? 0 : state.story.at === 6 && state.chapter === 5 ? 6 : state.chapter;
function setStory(level, at = storyChapter(), target = state) {
  target.story = { ...target.story, level, at };
  target.spoilers = level !== 'all';
  target.chapter = level === 'strict' || level === 'gameplay' ? 0 : Math.min(at, 5);
}
// The archive is what a 1.x save held that this version could not place (readLegacy() below). Nothing shows it and it
// has no fixed fields, so it is kept by size: 400 entries, a title of 200 characters, a value no longer than 4,000
// characters of JSON and 200,000 in all, with no field called __proto__, constructor or prototype at any depth
// (SECFIX27-01 and 08). Entries over a limit, and those that would take the archive past 200,000 in all, are left out
// and counted (SECFIX27-13): the archive is a 1.x leftover, so an export with a large one is the player's own and is cut,
// not refused. Both imports and the 1.x migration use it; an archive already in a save on the device is never cut.
// Returns a new object and the number left out.
const archiveLimits = { entries: 400, title: 200, value: 4000, total: 200000 };
const unsafeKey = (key) => key === '__proto__' || key === 'constructor' || key === 'prototype';
function cleanArchive(archive) {
  const kept = {};
  let room = archiveLimits.entries, total = 2, dropped = 0;
  for (const key of Object.keys(archive)) {
    let text = null;
    try { text = JSON.stringify(archive[key]); } catch {}
    if (room <= 0 || unsafeKey(key) || key.length > archiveLimits.title || typeof text !== 'string' || text.length > archiveLimits.value) {
      dropped++;
      continue;
    }
    const value = JSON.parse(text);
    // A loop and not a function that calls itself: a value can be nested deeper than the stack allows.
    for (const pile = [value]; pile.length;) {
      const node = pile.pop();
      if (!node || typeof node !== 'object') continue;
      for (const inner of Object.keys(node)) {
        if (unsafeKey(inner)) { delete node[inner]; dropped++; }
        else pile.push(node[inner]);
      }
    }
    // Measured as JSON.stringify() of the whole archive measures it: the key, its colon, the value and a comma.
    const size = JSON.stringify(key).length + JSON.stringify(value).length + 2;
    if (total + size - 1 > archiveLimits.total) { dropped++; continue; }
    room--;
    kept[key] = value;
    total += size;
  }
  return { archive: kept, dropped };
}
// What the 1.x migration left out of the archive, for the note shown when the app opens (SECFIX27-13). The 1.x save
// itself stays in this browser under BACKUP_KEY.
// initialise() (interface.js) keeps the count in leonida.shell.v1 as migrationNote until the player dismisses the note,
// so a note missed on the first opening is still there on the next (QA-B3-4).
let legacyArchiveCut = 0;
// Says what was left (items of the 1.x save's lists and notes) and that the whole 1.x save can still be downloaded (QA-H4).
const legacyArchiveNote = (count = legacyArchiveCut) => !count ? '' : count.toLocaleString('en-GB') +
  (count === 1 ? ' item from your 1.x save was' : ' items from your 1.x save were') + ' too large to bring over. The full 1.x save is still in this browser.';
// The 1.x save as it was, for the notice's Download button. Null when this browser holds none.
function legacyBackupBlob() {
  const raw = localStorage.getItem(BACKUP_KEY);
  return raw ? new Blob([raw], { type: 'application/json' }) : null;
}
function readLegacy(target, raw, oldSound) {
  const original = JSON.parse(raw || '{}');
  if (!plain(original)) throw Error('Legacy save must contain an object.');
  for (const [title, value] of Object.entries(original)) {
    const id = own(legacyKeyMap, title) && legacyKeyMap[title];
    if (!id || !plain(value)) {
      target.archive = Object.fromEntries([...Object.entries(target.archive), [title, value]]);
      continue;
    }
    const guide = findItem('guide', id);
    const steps = Array.isArray(value.steps)
      ? value.steps.flatMap((index) =>
          Number.isInteger(index) && guide.steps[index] ? [guide.steps[index].id] : [],
        )
      : [];
    const current = target.records[id] || {};
    target.records[id] = {
      saved: Boolean(value.saved || current.saved),
      steps: [...new Set([...(current.steps || []), ...steps])],
    };
    if (
      Object.keys(value).some((key) => key !== 'steps' && key !== 'saved') ||
      (Array.isArray(value.steps) &&
        value.steps.some((index) => !Number.isInteger(index) || !guide.steps[index]))
    ) {
      target.archive[title] = value;
    }
    const key = itemKey(guide);
    if (value.saved && !target.queue.some((stop) => stop.key === key))
      target.queue.push({ key, done: false, note: '' });
  }
  if (Object.keys(target.records).length) {
    target.intro = true;
    target.lastView = 'guides';
  }
  // The archive is kept by the same limits as an import, so a 1.x save cannot become a playthrough its export refuses.
  const clean = cleanArchive(target.archive);
  target.archive = clean.archive;
  legacyArchiveCut = clean.dropped;
  if (oldSound === 'on') target.audio.effects = true;
  target.migrated = true;
  return target;
}

let storageProblem = '';
function loadState() {
  const defaults = freshState();
  try {
    const existing = localStorage.getItem(STATE_KEY);
    if (existing) {
      const saved = JSON.parse(existing);
      if (saved.version !== 2) throw Error('Unexpected save version');
      if (STATE_KEY === BASE_KEY && !own(saved,'looks') && !localStorage.getItem('leonida-before-field-edition'))
        localStorage.setItem('leonida-before-field-edition',existing);
      return {
        ...defaults,
        ...saved,
        styleChecklist: plain(saved.styleChecklist) ? Object.fromEntries(
          Object.entries(saved.styleChecklist).filter(([key,value])=>validStyleChecklist({[key]:value}))
        ) : {},
        vehicleScans: Array.isArray(saved.vehicleScans) ? [...new Set(saved.vehicleScans.filter(id=>vehicleModels.has(id)))] : [],
        earnedTrophies: Array.isArray(saved.earnedTrophies) ? [...new Set(saved.earnedTrophies.filter(id=>trophyArchive.some(t=>t.id===id)))] : [],
        story: validStory(saved.story) ? { level: saved.story.level, at: saved.story.at, ticks: [...new Set(saved.story.ticks)] } : defaults.story,
        missionObjectives: validMissionObjectives(saved.missionObjectives) ? saved.missionObjectives : {},
        discoveryFound: Array.isArray(saved.discoveryFound) ? [...new Set(saved.discoveryFound.filter(id => typeof id === 'string'))] : [],
        audio: { ...defaults.audio, ...saved.audio },
        map: saved.map?.revision === MAP.revision ? { ...defaults.map, ...saved.map } : defaults.map,
      };
    }
    if (STATE_KEY !== BASE_KEY) return defaults;
    const raw = localStorage.getItem(OLD_KEY);
    const sound = localStorage.getItem('leonida-sound');
    if (raw !== null || sound !== null) {
      if (localStorage.getItem(BACKUP_KEY) === null) {
        localStorage.setItem(BACKUP_KEY, JSON.stringify({ records: raw, sound }));
      }
      const migrated = readLegacy(defaults, raw, sound);
      localStorage.setItem(STATE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    storageProblem = 'Browser save could not be read. Existing data has been left in place.';
  }
  return defaults;
}
let state = loadState();
let allowWrites = !storageProblem;
function save() {
  if (!allowWrites) return false;
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    if (storageProblem) {
      storageProblem = '';
      document.querySelector('#storage-warning').textContent = '';
    }
    document.dispatchEvent(new Event('life-saved'));
    return true;
  } catch {
    storageProblem = 'Browser storage is unavailable. Export this session to keep the latest changes.';
    document.querySelector('#storage-warning').textContent = storageProblem;
    return false;
  }
}
// Free text (a note, a stop's note, a Voice studio script) is the one thing a player can add to without end: a note on
// every pin would be over 5 million characters. Everything else has a limit, and with every list at its limit at once a
// playthrough is about 2,020,000 characters (built and measured, 10 December 2026). So free text has the rest of
// playthroughSizeLimit (profiles.js) less a margin, and the app never writes a playthrough its import refuses
// (SECFIX27-13). Call after the change is made to `state`, with the text before and after; false means undo it.
const listsAtMost = 2100000;
const playthroughFullText = 'Not saved: this playthrough is full. Shorten or delete other notes first.';
const freeTextSize = (s = state) =>
  JSON.stringify([s.notes, s.queue.map((stop) => stop?.note), s.voiceScripts ?? {}]).length;
const freeTextShare = () => playthroughSizeLimit - listsAtMost;
const textFits = (before, after) =>
  String(after ?? '').length <= String(before ?? '').length || freeTextSize() <= freeTextShare();
const progressStore = (guide) => (guide.repeatable ? state.repeats : state.records);
const recordFor = (guide) => progressStore(guide)[guide.id] || { saved: false, steps: [] };
function updateRecord(guide, changes) {
  progressStore(guide)[guide.id] = { ...recordFor(guide), ...changes };
}
const sessionStop = (item) => state.queue.find((stop) => stop.key === itemKey(item));

function sessionExport() {
  const { records, repeats, queue, notes, active, archive, discoveryFound, missionObjectives, vehicleScans } = state;
  return { format: 'leonida-life-session', version: 2, records, repeats, queue, notes, active, archive, discoveryFound, missionObjectives, vehicleScans, earnedTrophies:state.earnedTrophies,
    story: { level: storyChosen() ? storyLevel() : '', at: storyChosen() ? storyChapter() : null, ticks: state.story.ticks } };
}

// What a player is told when the browser has no room left for a save (SECFIX27-07). The browser's own text names a
// storage key and a quota, which means nothing to a player.
function storageErrorText(error) {
  return error?.name === 'QuotaExceededError' || error?.code === 22
    ? 'This browser has no room left to save that. Delete a playthrough you no longer need, then try again.'
    : error?.message || String(error);
}
// A stop, a note or a journal row names one library item as "type/id", exactly as itemKey() writes it. byKey() reads
// only the first two parts of whatever it is given, so a one-item list or "guide/<id>/<more>" would pass it on its own
// (SECFIX27-09).
const exactKey = (key) => typeof key === 'string' && Boolean(byKey(key)) && itemKey(byKey(key)) === key;
// How much a repeat's history may hold: a run is an ISO date (24 characters), and 2,000 is more than five years of
// one a day (SECFIX27-06).
// The app keeps the newest 2,000 when it adds one (secondary.js, 'restart-activity'), so it never writes more than an
// import takes (SECFIX27-13). The same for the journal: the newest 5,000 rows (doneStop() in secondary.js).
// A save from before these limits can hold more; an import keeps its newest and counts the rest (keepNewest()).
const runLimit = 2000, journalLimit = 5000;
// The newest `limit` of a list, by date(row), in the list's own order. A date that cannot be read counts as the oldest
// (SECFIX27-14); of two the same, the later in the list is the newer.
function keepNewest(list, limit, date) {
  if (list.length <= limit) return list;
  const when = (row) => { const time = Date.parse(date(row)); return Number.isNaN(time) ? -Infinity : time; };
  const newest = new Set(list.map((row, i) => [when(row), i])
    .sort((a, b) => (b[0] > a[0]) - (b[0] < a[0]) || b[1] - a[1]).slice(0, limit).map(([, i]) => i));
  return list.filter((row, i) => newest.has(i));
}
// A session merge keeps every run already here and fills only the room left, up to runLimit, with the newest from the
// file (SECFIX27-14): a file cannot push out a player's own history. Gives the runs, by date, and how many of the
// file's new runs did not fit.
function mergeRuns(local = [], incoming = []) {
  const have = new Set(local), fresh = [...new Set(incoming)].filter((run) => !have.has(run));
  const taken = keepNewest(fresh, Math.max(0, runLimit - local.length), (run) => run);
  const runs = [...local, ...taken].map((run, i) => [Date.parse(run), i, run]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , run]) => run);
  return { runs, lost: fresh.length - taken.length };
}
// What an import leaves out of the run history and the journal, in the words both previews use (QA-B3-3). done: the
// past tense, for a sync that has already written the save (SECFIX27-16).
function trimmedText({ runs = 0, future = 0, rows = 0 }, done = false) {
  const n = (count) => count.toLocaleString('en-GB');
  const out = (count) => (done ? (count === 1 ? ' was' : ' were') : ' will be') + ' left out';
  return [
    runs ? 'The oldest ' + n(runs) + (runs === 1 ? ' activity run' : ' activity runs') + out(runs) + ': Leonida Life keeps the newest 2,000 of each.' : '',
    future ? n(future) + (future === 1 ? ' activity run is' : ' activity runs are') + ' dated in the future and' + out(future) + '.' : '',
    rows ? 'The oldest ' + n(rows) + (rows === 1 ? ' journal entry' : ' journal entries') + out(rows) + ': Leonida Life keeps the newest 5,000.' : '',
  ].filter(Boolean);
}
// How many runs in a session file a merge into this playthrough would leave out, for the preview.
const mergeRunsLost = (data) =>
  Object.entries(data.repeats).reduce((sum, [id, incoming]) => sum + mergeRuns(state.repeats[id]?.runs, incoming.runs).lost, 0);
const validRuns = (runs) => Array.isArray(runs) &&
  runs.every((run) => typeof run === 'string' && run.length <= 40 && !Number.isNaN(Date.parse(run)));
function validateImport(data, { keepFuture = false } = {}) {
  if (
    !plain(data) ||
    data.format !== 'leonida-life-session' ||
    data.version !== 2 ||
    !plain(data.records) ||
    !Array.isArray(data.queue) ||
    !plain(data.notes) ||
    !plain(data.archive) ||
    typeof data.active !== 'string'
  ) {
    throw Error('Choose a Leonida Life version 2 session export.');
  }
  // runsLeftOut: the oldest runs over runLimit. runsFuture: runs dated more than a day from now, or not a date the app
  // can write. Each is worded on its own in the previews (QA-B3-3).
  let runsLeftOut = 0, runsFuture = 0;
  function recordsFrom(value, repeatable) {
    if (!plain(value)) throw Error('This file contains an invalid progress list.');
    return Object.fromEntries(
      Object.entries(value).map(([id, record]) => {
        const guide = findItem('guide', id);
        if (
          !guide ||
          Boolean(guide.repeatable) !== repeatable ||
          !plain(record) ||
          typeof record.saved !== 'boolean' ||
          !Array.isArray(record.steps) ||
          !record.steps.every((step) => guide.steps.some((row) => row.id === step))
        ) {
          throw Error('This file contains an unknown guide or checklist step.');
        }
        let runs = record.runs ?? [];
        if (!validRuns(runs)) throw Error('This file contains an invalid activity history.');
        // Every run is written back as the app writes it, an ISO date, so runs order by date wherever they are compared.
        // One dated more than a day from now cannot be a run the player made: it is left out and counted (SECFIX27-14).
        // A sync keeps one up to a year ahead (SECFIX27-16): the account copy is the player's own, and another device's
        // clock may be wrong. Never without a bound: runs dated far ahead would count as the newest and push the player's
        // real runs out of the limit (R3-01).
        const latest = Date.now() + (keepFuture ? 366 : 1) * 86400000;
        runs = runs.flatMap((run) => {
          const time = Date.parse(run);
          if (time > latest) { runsFuture++; return []; }
          try { return [new Date(time).toISOString()]; } catch { runsFuture++; return []; }
        });
        // A save from before the limit: the newest 2,000 are kept, as the app keeps them, and the rest counted.
        if (runs.length > runLimit) {
          runsLeftOut += runs.length - runLimit;
          runs = keepNewest(runs, runLimit, (run) => run);
        }
        return [
          id,
          { saved: record.saved, steps: [...new Set(record.steps)], ...(repeatable ? { runs } : {}) },
        ];
      }),
    );
  }
  const records = recordsFrom(data.records, false);
  const repeats = recordsFrom(data.repeats ?? {}, true);
  const vehicleScans = data.vehicleScans === undefined ? [] : data.vehicleScans;
  const earnedTrophies = data.earnedTrophies ?? [];
  if (!Array.isArray(earnedTrophies) || earnedTrophies.length>trophyArchive.length || !earnedTrophies.every(id=>trophyArchive.some(t=>t.id===id))) throw Error('Unknown trophy in the playthrough.');
  if (!validVehicleScans(vehicleScans)) throw Error('This file contains an invalid vehicle checklist.');
  const missionObjectives = data.missionObjectives === undefined ? {} : data.missionObjectives;
  if (!validMissionObjectives(missionObjectives)) throw Error("Unknown mission objective in this session.");
  const story = data.story === undefined ? { level: '', at: null, ticks: [] } : data.story;
  if (!validStory(story)) throw Error('This file contains an invalid story position.');
  const discoveries = data.discoveryFound === undefined ? [] : data.discoveryFound;
  if (!validDiscoveryFound(discoveries)) throw Error('This file contains an invalid discovery checklist.');
  const seen = new Set();
  const queue = data.queue.map((stop) => {
    if (
      !plain(stop) ||
      !exactKey(stop.key) ||
      typeof stop.done !== 'boolean' ||
      typeof stop.note !== 'string' ||
      stop.note.length > 600 ||
      seen.has(stop.key)
    ) {
      throw Error('This file contains an invalid or duplicate session stop.');
    }
    seen.add(stop.key);
    return { key: stop.key, done: stop.done, note: stop.note };
  });
  const notes = Object.entries(data.notes);
  // A note belongs to one pin or one library item, so there can be no more notes than there are of those (SECFIX27-12).
  if (notes.length > discoveryRecords().rows.length + library.length)
    throw Error('This file holds more notes than Leonida Life keeps. Your session was kept.');
  if (notes.some(([key, value]) =>
    typeof value !== 'string' || value.length > 600 ||
    !(key.startsWith('pin/') ? discoveryRecords().byId.has(key.slice(4)) : exactKey(key))))
    throw Error('This file contains an invalid note.');
  if (data.active && !seen.has(data.active)) throw Error('The active stop is missing from this file.');
  // Free text has the share of the size limit the app keeps it to (textFits()), so that nothing the app then adds can
  // make a playthrough its own import refuses (SECFIX27-15). A file over it is refused whole; no note is cut.
  if (freeTextSize({ notes: data.notes, queue, voiceScripts: data.voiceScripts }) > freeTextShare())
    throw Error('The notes in this file are longer in all than Leonida Life keeps. Nothing was imported.');
  const { archive, dropped: archiveLeftOut } = cleanArchive(data.archive);
  return { ...data, archive, archiveLeftOut, runsLeftOut, runsFuture, records, repeats, queue, vehicleScans, story: { level: story.level, at: story.at, ticks: [...new Set(story.ticks)] }, earnedTrophies:[...new Set(earnedTrophies)], missionObjectives, discoveryFound:discoveries, notes: Object.fromEntries(notes) };
}
function mergeImport(data) {
  const current = structuredClone(state);
  for (const group of ['records', 'repeats']) {
    for (const [id, incoming] of Object.entries(data[group])) {
      const local = current[group][id] || { saved: false, steps: [] };
      current[group][id] = {
        saved: local.saved || incoming.saved,
        steps: [...new Set([...local.steps, ...incoming.steps])],
      };
      if (group === 'repeats') {
        // Every run here is kept, and the file's fill only the room left (SECFIX27-14). Runs already here beyond the limit
        // (a save from before it) are never cut: they only take no more.
        current[group][id].runs = mergeRuns(local.runs || [], incoming.runs).runs;
      }
    }
  }
  for (const incoming of data.queue) {
    const local = current.queue.find((stop) => stop.key === incoming.key);
    if (local) {
      local.done ||= incoming.done;
      local.note ||= incoming.note;
    } else current.queue.push(incoming);
  }
  current.notes = { ...data.notes, ...current.notes };
  for (const [id,keys] of Object.entries(data.missionObjectives)) {
    current.missionObjectives[id] = [...new Set([...(current.missionObjectives[id] || []), ...keys])];
  }
  current.vehicleScans = [...new Set([...current.vehicleScans, ...data.vehicleScans])];
  current.earnedTrophies = [...new Set([...current.earnedTrophies, ...data.earnedTrophies])];
  current.discoveryFound = [...new Set([...current.discoveryFound, ...data.discoveryFound])];
  // The file's archive was cleaned by validateImport(). What it adds must still fit beside what is here (SECFIX27-08); an
  // archive already over the limits (a large 1.x save) is never cut, it only takes no more.
  const added = Object.keys(data.archive).filter((key) => !own(current.archive, key));
  current.archive = { ...data.archive, ...current.archive };
  if (added.length && (Object.keys(current.archive).length > archiveLimits.entries || JSON.stringify(current.archive).length > archiveLimits.total))
    throw Error('The archive in this file does not fit beside the one already in this playthrough. Your session was kept.');
  // A file never overrules a story setting already chosen here; it only fills one in. Ticks are added together.
  if (data.story.level && !storyChosen()) setStory(data.story.level, data.story.at ?? 1, current);
  current.story = { ...current.story, ticks: [...new Set([...current.story.ticks, ...data.story.ticks])] };
  current.active =
    [current.active, data.active].find((key) =>
      current.queue.some((stop) => stop.key === key && !stop.done),
    ) || '';
  if (!allowWrites) throw Error('Browser storage is unavailable. Your current session was kept.');
  // The playthrough import refuses a playthrough larger in all than playthroughSizeLimit (profiles.js), so a merge may not
  // make one (SECFIX27-12): thousands of full notes would otherwise fill the browser's storage. A playthrough already
  // over the limit is never cut; it only takes no more.
  // The same for free text and its share (SECFIX27-15): a playthrough already over it is never cut.
  const words = freeTextSize(current);
  if (words > freeTextShare() && words > freeTextSize(state))
    throw Error('This file would make the notes in this playthrough longer in all than Leonida Life keeps. Your session was kept.');
  const text = JSON.stringify(current);
  if (text.length > playthroughSizeLimit && text.length > JSON.stringify(state).length)
    throw Error('This file would make this playthrough larger than Leonida Life keeps. Your session was kept.');
  localStorage.setItem(STATE_KEY, text);
  state = current;
  save();
}
