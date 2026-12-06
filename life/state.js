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
const progressStore = (guide) => (guide.repeatable ? state.repeats : state.records);
const recordFor = (guide) => progressStore(guide)[guide.id] || { saved: false, steps: [] };
function updateRecord(guide, changes) {
  progressStore(guide)[guide.id] = { ...recordFor(guide), ...changes };
}
const sessionStop = (item) => state.queue.find((stop) => stop.key === itemKey(item));

function sessionExport() {
  const { records, repeats, queue, notes, active, archive, discoveryFound, missionObjectives, vehicleScans } = state;
  return { format: 'leonida-life-session', version: 2, records, repeats, queue, notes, active, archive, discoveryFound, missionObjectives, vehicleScans, earnedTrophies:state.earnedTrophies };
}

function validateImport(data) {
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
        const runs = record.runs ?? [];
        if (
          !Array.isArray(runs) ||
          runs.some((run) => typeof run !== 'string' || Number.isNaN(Date.parse(run)))
        )
          throw Error('This file contains an invalid activity history.');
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
  const discoveries = data.discoveryFound === undefined ? [] : data.discoveryFound;
  if (!validDiscoveryFound(discoveries)) throw Error('This file contains an invalid discovery checklist.');
  const seen = new Set();
  const queue = data.queue.map((stop) => {
    if (
      !plain(stop) ||
      !byKey(stop.key) ||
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
  if (notes.some(([key, value]) =>
    typeof value !== 'string' || value.length > 600 ||
    !(key.startsWith('pin/') ? discoveryRecords().byId.has(key.slice(4)) : byKey(key))))
    throw Error('This file contains an invalid note.');
  if (data.active && !seen.has(data.active)) throw Error('The active stop is missing from this file.');
  return { ...data, records, repeats, queue, vehicleScans, earnedTrophies:[...new Set(earnedTrophies)], missionObjectives, discoveryFound:discoveries, notes: Object.fromEntries(notes) };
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
      if (group === 'repeats')
        current[group][id].runs = [...new Set([...(local.runs || []), ...incoming.runs])].sort();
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
  current.archive = { ...data.archive, ...current.archive };
  current.active =
    [current.active, data.active].find((key) =>
      current.queue.some((stop) => stop.key === key && !stop.done),
    ) || '';
  if (!allowWrites) throw Error('Browser storage is unavailable. Your current session was kept.');
  localStorage.setItem(STATE_KEY, JSON.stringify(current));
  state = current;
  save();
}
