// Leonida Life: app-progress.js
// The 100% app (#app/progress), Reminders (#app/reminders), the reminder strip and icon badges on the phone home
// screen, and the banner shown when a 100% line reaches its target or a map set is finished.
// Nothing here adds to the saved playthrough. Counters are state.milestones, written exactly as the Story 100%
// checklist writes them; everything else is read from the save. Device-only notes live in shell prefs:
// `celebrated` (banners already shown, per save), `opened` (new apps opened once) and `dismissed` (reminders
// put away for today).

// Share of the game's 100% that each line is worth, in the order of `milestones` in edition-data.js. Sum 100.
// Source: GTA Base, "GTA 6 100% Completion Guide & Interactive Checklist",
// https://www.gtabase.com/articles/gta-6/gta-6-100-completion-guide-interactive-checklist (checked 2026-12-06).
// It gives the main story 50%, optional tasks 6%, gang operations 3% and every other requirement 1% or 2%.
const completionWeights = [50,6,3,2,2,2,2,2,2,2,2,2, 1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1, 1,1,1];
const completionSource = 'https://www.gtabase.com/articles/gta-6/gta-6-100-completion-guide-interactive-checklist';
// The three pages of the game's progress card. `from` and `to` index `milestones`; `guide` is the completion guide
// whose steps are the same lines in the same order (completion-guides.js) and carry each line's note and link.
const completionGroups = [
  {name:'Story and tasks', from:0, to:12, guide:'completion-story'},
  {name:'Exploration and activities', from:12, to:32, guide:'completion-exploration'},
  {name:'Discovery', from:32, to:35, guide:'completion-discovery'},
];
// Lines where one ticked map pin is one count, by line key (slug of its label) and map layer. Every other line is a
// counter the player keeps by hand.
const completionPinLayers = {
  'gang-operations':['Gang operations'], 'smash-n-grabs':["Smash 'n' Grabs"], 'stick-ups':['Stores to stick up'],
  'payday-loan-jobs':['Payday loans'], 'underwater-discoveries':['Underwater discoveries'],
  'magazines-books-and-comics':['Magazines, books and comics','Book swaps'], 'cocaine-flamingos':['Cocaine flamingos'],
  'basketball-hoops':['Basketball hoops'], 'drone-time-trials':['Drone time trials'], 'waink-location-scans':['WAiNK scans'],
};
const completionScanLine = 'base-model-vehicles-scanned'; // counted from the Garage's "Scanned" ticks
const completionNear = .8; // a line or set this far along, and not finished, is "nearly done"
const reminderLimit = 5;
const reminderSpoilerLayers = ['Random events','Gang operations']; // never a daily lead while spoilers are hidden
const reminderRadius = 45; // "near", in map units, around the last map position
const phoneNewApps = ['you','showroom','story','lens','briefing']; // the apps added with this update; marked until first opened

const completionNumber = value => value.toLocaleString('en-GB');
// One decimal, rounded down, so the figure never reads 100 before every line is done.
const completionPercent = value => (Math.floor(value * 10 + 1e-6) / 10).toLocaleString('en-GB', {maximumFractionDigits:1});
const completionMeter = (share, label) => '<span class="phone-meter" role="img" aria-label="'+esc(label)+'"><i style="width:'+(share > 0 ? Math.max(2, Math.min(1, share) * 100) : 0).toFixed(1)+'%"></i></span>';

// Pin ids by layer and by type. The pins are a fixed table, so this is built once.
let completionPinIndex = null;
function completionPins() {
  if (completionPinIndex) return completionPinIndex;
  const layer = new Map(), type = new Map();
  const add = (map, key, id) => { if (map.has(key)) map.get(key).push(id); else map.set(key, [id]); };
  for (const row of discoveryRecords().rows) { add(layer, discoveryLayer(row), row.id); add(type, row.type, row.id); }
  return completionPinIndex = {layer, type};
}
const completionTicked = (ids, found) => ids.reduce((sum, id) => sum + (found.has(id) ? 1 : 0), 0);
const completionFound = () => discoveryFinds();

// The 35 lines with the player's figures. `saved` is the counter, `ticked` what the map or Garage shows (null for
// a line kept by hand), `value` the larger of the two, capped at the target.
function completionLines(found = completionFound()) {
  const pins = completionPins();
  return milestones.map(([label, target], index) => {
    const id = slug(label), group = Math.max(0, completionGroups.findIndex(entry => index >= entry.from && index < entry.to));
    const guide = findItem('guide', completionGroups[group].guide), step = allowed(guide, state) ? guide.steps[index - completionGroups[group].from] : null;
    const saved = clamp(Math.floor(Number(state.milestones[id]) || 0), 0, target), layers = completionPinLayers[id];
    const ticked = layers ? layers.reduce((sum, layer) => sum + completionTicked(pins.layer.get(layer) || [], found), 0)
      : id === completionScanLine ? (state.vehicleScans || []).length : null;
    const value = Math.min(target, Math.max(saved, ticked || 0));
    return {index, id, label, target, group, weight:completionWeights[index] || 0, saved, ticked, layers, value, share:value / target, done:value >= target,
      note:step?.body || '', link:(step && guide.stepPaths?.[index - completionGroups[group].from]) || (layers ? hubSetMapHash(['layer', layers[0]]) : '')};
  });
}
// The estimate: each line's weight times how far along it is. Part-finished lines count in proportion, which is
// this app's assumption; the game may only credit a line once it is finished.
function completionEstimate(lines = completionLines()) {
  const groups = completionGroups.map((entry, index) => {
    const rows = lines.filter(line => line.group === index);
    return {name:entry.name, weight:rows.reduce((sum, line) => sum + line.weight, 0), earned:rows.reduce((sum, line) => sum + line.weight * line.share, 0),
      done:rows.filter(line => line.done).length, total:rows.length};
  });
  return {percent:groups.reduce((sum, entry) => sum + entry.earned, 0), groups};
}
// Every map set of every app, once each (Garages are listed by two apps), with how many pins are ticked.
function completionSets(found = completionFound()) {
  const pins = completionPins(), {held} = discoveryLaterPins(), seen = new Set(), sets = [];
  for (const app of phoneApps) (app.sets || []).forEach((set, index) => {
    const key = 'set:'+set[0]+':'+set[1], ids = (pins[set[0]]?.get(set[1]) || []).filter(id => !held.has(id));
    if (!ids.length || seen.has(key)) return;
    seen.add(key);
    sets.push({key, app, index, kind:set[0], value:set[1], label:set[2] || set[1], total:ids.length, found:completionTicked(ids, found)});
  });
  return sets;
}

function completionLink(line) {
  if (!line.link) return '';
  const [glyph, text, label] = line.link.startsWith('#discover') ? ['pin','Map','Show '+line.label+' on the map']
    : line.link.startsWith('#guides') ? ['guides','Guide','Open the guide for '+line.label]
    : line.link.startsWith('#garage') ? ['vehicles','Garage','Open the Garage for '+line.label] : ['chevron','Open','Open '+line.label];
  return '<a class="hub-map prog-link" href="'+esc(line.link)+'" aria-label="'+esc(label)+'">'+phoneGlyph(glyph)+'<span>'+text+'</span></a>';
}
// The changing part of a line: count, meter and what the map already shows.
function completionFigures(line) {
  const hint = line.ticked === null ? '' : line.id === completionScanLine ? completionNumber(line.ticked)+' marked scanned in the Garage' : completionNumber(line.ticked)+' ticked on the map';
  return '<span class="prog-count"><b>'+completionNumber(line.value)+'</b> / '+completionNumber(line.target) +
    (line.done ? '<span class="prog-done">'+phoneGlyph('check')+'Target reached</span>' :
      '<span class="prog-left">'+(line.target > 1000 ? '$' : '')+completionNumber(line.target - line.value)+' left</span>')+'</span>' +
    completionMeter(line.share, completionNumber(line.value)+' of '+completionNumber(line.target)) +
    (hint ? '<small class="prog-hint">'+hint+(line.ticked > line.saved ? ', counted here' : '')+'</small>' : '');
}
const completionStepSize = line => line.target > 1000 ? 5000 : 1; // the four fence lines are in dollars
function completionLineMarkup(line) {
  const step = completionNumber(completionStepSize(line));
  return '<li class="prog-line'+(line.done ? ' is-done' : '')+'" data-line="'+line.id+'"><div class="prog-main">' +
    '<span class="prog-head"><strong>'+esc(line.label)+'</strong><span class="prog-worth">worth '+line.weight+'%</span></span>' +
    (line.note ? '<small class="prog-note">'+esc(line.note)+'</small>' : '') +
    '<span class="prog-figures">'+completionFigures(line)+'</span></div>' +
    '<div class="prog-step" role="group" aria-label="'+esc('Your count for '+line.label)+'">' +
    '<button type="button" class="prog-btn" data-prog-step="-1" aria-label="'+esc('Take '+step+' off '+line.label)+'" aria-disabled="'+(line.saved <= 0)+'">'+phoneGlyph('minus')+'</button>' +
    '<input type="number" inputmode="numeric" min="0" max="'+line.target+'" step="1" value="'+line.saved+'" data-prog-line="'+line.id+'" aria-label="'+esc(line.label+': your count, target '+completionNumber(line.target))+'">' +
    '<button type="button" class="prog-btn" data-prog-step="1" aria-label="'+esc('Add '+step+' to '+line.label)+'" aria-disabled="'+line.done+'">'+phoneGlyph('plus')+'</button></div>' +
    completionLink(line)+'</li>';
}
function completionHeadline(estimate) {
  const percent = completionPercent(estimate.percent);
  return '<strong style="--complete:'+estimate.percent+'%">'+percent+'<small>%</small></strong><span>Estimate. Compare with Progress in the game.</span>';
}
// Use the same ordering as “Closest to done”. A fresh playthrough has no best match yet.
function completionResume(lines) {
  const next = lines.filter(line => !line.done && line.share > 0).sort((a,b) => b.share - a.share || b.weight - a.weight)[0];
  return next ? '<button type="button" class="prog-resume" data-resume="'+esc(next.id)+'"><span>Closest to done<strong>'+
    esc(next.label)+'</strong></span><b>'+completionNumber(next.value)+' / '+completionNumber(next.target)+'</b>'+phoneGlyph('chevron')+'</button>' : '';
}
function completionGroupMarkup(entry) {
  return '<li class="prog-group"><strong>'+esc(entry.name)+'</strong><b>'+completionPercent(entry.earned)+'<small> of '+entry.weight+'%</small></b>' +
    '<small>'+entry.done+' of '+entry.total+' goals done</small>'+completionMeter(entry.weight ? entry.earned / entry.weight : 0, completionPercent(entry.earned)+' of '+entry.weight+'%')+'</li>';
}
// Writes a counter the way the Story 100% checklist does: same key, same clamp, then save().
function completionWrite(id, value) {
  const line = milestones.find(([label]) => slug(label) === id);
  if (!line) return false;
  const had = own(state.milestones, id), previous = state.milestones[id];
  state.milestones[id] = clamp(Math.floor(Number(value) || 0), 0, line[1]);
  if (save()) return true;
  if (had) state.milestones[id] = previous; else delete state.milestones[id];
  notifyUser('Could not save this on this device.');
  return false;
}
function completionList(page, lines) {
  const filter = page.querySelector('[data-progress-filter][aria-pressed=true]').dataset.progressFilter;
  const closest = page.querySelector('#prog-order').value === 'closest';
  const shown = lines.filter(line => filter === 'all' || line.done === (filter === 'done'));
  const list = page.querySelector('.prog-results');
  const active = document.activeElement, current = active?.closest('[data-line]');
  const oldIndex = current ? [...list.querySelectorAll('[data-line]')].indexOf(current) : -1;
  const done = lines.filter(line => line.done).length;
  for (const button of page.querySelectorAll('[data-progress-filter]')) {
    const counts = {all:lines.length, todo:lines.length - done, done};
    button.querySelector('span').textContent = counts[button.dataset.progressFilter];
  }
  if (closest) shown.sort((a,b) => Number(a.done) - Number(b.done) || b.share - a.share || b.weight - a.weight);
  const key = (closest ? 'closest' : 'groups')+'-'+shown.map(line => line.index).join('-');
  if (list.dataset.order === key) return;
  list.dataset.order = key;
  const section = (title, rows) => rows.length ? '<section class="prog-section"><h2>'+esc(title)+'</h2><ol class="prog-lines">'+
    rows.map(completionLineMarkup).join('')+'</ol></section>' : '';
  list.innerHTML = closest ? section(filter === 'done' ? 'Completed goals' : 'Closest to done', shown) :
    completionGroups.map((entry, index) => section(entry.name, shown.filter(line => line.group === index))).join('');
  page.querySelector('.prog-status').textContent = shown.length ? shown.length+(shown.length === 1 ? ' goal' : ' goals') :
    filter === 'done' ? 'No goals completed yet. Choose To do to see what’s left.' : 'All goals complete.';
  if (oldIndex < 0) return;
  const row = list.querySelector('[data-line="'+current.dataset.line+'"]');
  const control = active.dataset.progStep ? '[data-prog-step="'+active.dataset.progStep+'"]' : 'input';
  const remaining = list.querySelectorAll('[data-line]');
  const next = row?.querySelector(control) || remaining[Math.min(oldIndex, remaining.length - 1)]?.querySelector('input');
  (next || page.querySelector('[data-progress-filter][aria-pressed=true]')).focus();
}
// Preserve the active field unless a changed count actually moves or removes its row.
function completionRefresh() {
  const page = main.querySelector('.prog');
  if (!page) return;
  const lines = completionLines(), estimate = completionEstimate(lines);
  page.querySelector('.hub-progress').innerHTML = completionHeadline(estimate);
  page.querySelector('.prog-continue').innerHTML = completionResume(lines);
  page.querySelector('.prog-groups').innerHTML = estimate.groups.map(completionGroupMarkup).join('');
  completionList(page, lines);
  for (const line of lines) {
    const row = page.querySelector('[data-line="'+line.id+'"]');
    if (!row) continue;
    row.classList.toggle('is-done', line.done);
    row.querySelector('.prog-figures').innerHTML = completionFigures(line);
    row.querySelector('input').value = line.saved;
    row.querySelector('[data-prog-step="-1"]').setAttribute('aria-disabled', String(line.saved <= 0));
    row.querySelector('[data-prog-step="1"]').setAttribute('aria-disabled', String(line.done));
  }
}
function renderCompletion(app, parts) {
  const lines = completionLines(), estimate = completionEstimate(lines);
  const filter = ['todo','done'].includes(parts?.[0]) ? parts[0] : 'all';
  main.innerHTML = '<article class="hub prog" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div>' +
    '<div class="hub-progress">'+completionHeadline(estimate)+'</div></header>' +
    '<div class="prog-continue">'+completionResume(lines)+'</div>' +
    '<div class="prog-tools"><div role="group" aria-label="Filter goals">'+
    [['all','All'],['todo','To do'],['done','Done']].map(([key,name]) => '<button type="button" data-progress-filter="'+key+'" aria-pressed="'+(filter === key)+'">'+name+' <span></span></button>').join('')+
    '</div><select id="prog-order" aria-label="Goal order"><option value="groups">By category</option><option value="closest"'+(filter === 'todo' ? ' selected' : '')+'>Closest to done</option></select>'+
    '<a href="#app/story">What can I miss?</a></div>'+
    '<details class="prog-overview"><summary>Progress by category</summary>'+
    '<ul class="prog-groups" aria-label="Estimate by group">'+estimate.groups.map(completionGroupMarkup).join('')+'</ul>' +
    '<p class="prog-how">The estimate gives partial credit for unfinished goals. The game may count only finished goals. The percentages come from a community guide checked on 6 December 2026.</p></details>'+
    '<p class="prog-status" role="status"></p><div class="prog-results"></div>'+
    '<p class="hub-note">Targets are the ones in the Story 100% checklist. Counts marked “ticked on the map” come from pins you have ticked and are used when they are higher than your own count. ' +
    'Leonida Life is unofficial and cannot read your game: check each line against Progress in the game.</p></article>';
  const page = main.querySelector('.prog');
  completionList(page, lines);
  page.addEventListener('change', event => {
    if (event.target.id === 'prog-order') return completionList(page, completionLines());
    const id = event.target.dataset.progLine;
    if (!id) return;
    if (!completionWrite(id, event.target.value)) completionRefresh();
  });
  page.addEventListener('click', event => {
    const resume = event.target.closest('[data-resume]');
    if (resume) {
      page.querySelector('[data-progress-filter="todo"]').click();
      const input = page.querySelector('[data-prog-line="'+resume.dataset.resume+'"]');
      input?.closest('[data-line]').scrollIntoView({block:'center'});
      input?.focus({preventScroll:true});
      return;
    }
    const choice = event.target.closest('[data-progress-filter]');
    if (choice) {
      for (const item of page.querySelectorAll('[data-progress-filter]')) item.setAttribute('aria-pressed', String(item === choice));
      completionList(page, completionLines());
      return;
    }
    const button = event.target.closest('[data-prog-step]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const line = completionLines().find(entry => entry.id === button.closest('[data-line]').dataset.line), up = button.dataset.progStep === '1';
    if (!line) return;
    // Adding starts from the figure on screen, which may be the map's count rather than the counter.
    if (completionWrite(line.id, (up ? line.value : line.saved) + (up ? 1 : -1) * completionStepSize(line))) phoneTap(10);
  });
}
hubScreens.progress = renderCompletion;

// Milestone banner. Finished lines and sets are compared with the ones already celebrated on this device.
function completionFinished() {
  const found = completionFound();
  return [...completionLines(found).filter(line => line.done).map(line =>
      ({key:'line:'+line.id, brow:'Target reached', name:line.label, detail:completionNumber(line.target)+' of '+completionNumber(line.target)+' · 100% line'})),
    ...completionSets(found).filter(set => set.found >= set.total).map(set =>
      ({key:set.key, brow:'Set complete', name:set.label, detail:'All '+completionNumber(set.total)+' ticked on the map'}))];
}
let milestoneSeen = '', milestoneTimer = 0, milestoneSound = null;
function milestoneRegion() {
  let region = document.querySelector('#milestone-live');
  if (!region) {
    region = document.createElement('div');
    region.id = 'milestone-live';
    region.className = 'milestone-live';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
  }
  // A modal dialog covers the page, so the banner goes inside whichever one is open (as the toast does).
  const inside = detailDialog.open ? detailDialog : utilityDialog.open ? utilityDialog : document.body;
  if (region.parentElement !== inside) inside.append(region);
  return region;
}
// A short two-note chime made with Web Audio, under the same setting and volume as the interface sounds.
function milestoneChime() {
  if (!state.audio.effects || state.audio.mute || !state.audio.cues) return;
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    const context = milestoneSound || (milestoneSound = new Context());
    if (context.state === 'suspended') context.resume().catch(() => {});
    const now = context.currentTime, out = context.createGain();
    out.gain.value = Math.min(1, state.audio.cues) * .5;
    out.connect(context.destination);
    for (const [pitch, at] of [[659.25, 0], [987.77, .12]]) {
      const tone = context.createOscillator(), level = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(.0001, now + at);
      level.gain.exponentialRampToValueAtTime(1, now + at + .02);
      level.gain.exponentialRampToValueAtTime(.0001, now + at + .34);
      tone.connect(level).connect(out);
      tone.start(now + at);
      tone.stop(now + at + .36);
    }
  } catch { /* Sound is optional. */ }
}
function milestoneBanner(entries) {
  const region = milestoneRegion(), [first, ...rest] = entries;
  clearTimeout(milestoneTimer);
  region.innerHTML = '<div class="milestone-banner'+(reduced.matches ? ' is-still' : '')+'"><span class="milestone-mark" aria-hidden="true">'+phoneGlyph('check')+'</span>' +
    '<span class="milestone-copy"><small>'+esc(first.brow)+'</small><strong>'+esc(first.name)+'</strong><em>'+esc(first.detail)+'</em>' +
    rest.map(entry => '<em>Also: '+esc(entry.brow.toLowerCase())+', '+esc(entry.name)+'</em>').join('')+'</span></div>';
  milestoneChime();
  phoneTap([14, 70, 22]);
  milestoneTimer = setTimeout(() => {
    region.firstElementChild?.classList.add('is-leaving');
    milestoneTimer = setTimeout(() => { region.innerHTML = ''; }, 320);
  }, 2500);
}
// `announce` is true after a save. The first look at a save only records what is already finished, so nothing old
// is celebrated; so does a change that finishes many things at once (an import or a merged checklist).
function milestoneCheck(announce) {
  const signature = STATE_KEY+'|'+(state.discoveryFound || []).length+'|'+(state.vehicleScans || []).length+'|'+JSON.stringify(state.milestones);
  if (signature === milestoneSeen) return;
  milestoneSeen = signature;
  const saved = shellPrefs().celebrated, book = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  const known = Array.isArray(book[STATE_KEY]) ? new Set(book[STATE_KEY]) : null, finished = completionFinished();
  const fresh = known ? finished.filter(entry => !known.has(entry.key)) : finished;
  if (known && !fresh.length) return;
  setShellPref('celebrated', {...book, [STATE_KEY]:[...(known || []), ...fresh.map(entry => entry.key)]});
  if (known && announce && fresh.length <= 3) milestoneBanner(fresh);
}

// Reminders. Each is built from saved data only: {id, kind, brow, title, note, href, glyph}.
const reminderToday = () => { const now = new Date(); return now.getFullYear()+'-'+String(now.getMonth() + 1).padStart(2, '0')+'-'+String(now.getDate()).padStart(2, '0'); };
// A small string hash (FNV-1a), used to put the layers in a different but repeatable order each day.
function reminderSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}
// The guide the player is part-way through: the last one touched, then the session, then any other record.
function reminderGuide() {
  const guides = [findItem('guide', state.lastGuide), byKey(state.active), ...state.queue.filter(stop => !stop.done).map(stop => byKey(stop.key)),
    ...Object.keys(state.repeats).reverse().map(id => findItem('guide', id)), ...Object.keys(state.records).reverse().map(id => findItem('guide', id))];
  for (const guide of guides) {
    if (guide?.type !== 'guide' || !allowed(guide, state)) continue;
    const {done, total, first} = readProgress(guide);
    if (done > 0 && first) return {id:'guide:'+guide.id, kind:'guide', brow:'Guide in progress', title:guide.title,
      note:'Next: step '+(guide.steps.indexOf(first) + 1)+' of '+total+(first.title ? ' · '+first.title : ''), href:pathFor('guides', guide), glyph:'guides'};
  }
  return null;
}
// The next unticked stop of the active route.
function reminderRoute(found) {
  const trail = activeDiscoveryTrail(), byId = discoveryRecords().byId;
  const stops = trail ? discoveryStopIds(trail.stops) : [];
  const at = stops.findIndex(id => byId.has(id) && !found.has(id));
  if (at < 0) return null;
  const pin = byId.get(stops[at]), hidden = state.spoilers && reminderSpoilerLayers.includes(discoveryLayer(pin));
  return {id:'route:'+trail.id, kind:'route', brow:'Active route', title:hidden ? 'Stop '+(at + 1)+' of '+stops.length : 'Next stop: '+discoveryName(pin),
    note:trail.name+' · stop '+(at + 1)+' of '+stops.length+(hidden ? ' · name hidden by your spoiler setting' : discoveryArea(pin) ? ' · '+discoveryArea(pin) : ''),
    href:hidden ? '#routes' : discoveryPinHref(pin.id), glyph:'routes'};
}
// 100% lines and map sets that are at least 80% done, nearest to finished first.
function reminderNearlyDone(found, lines) {
  const near = lines.filter(line => !line.done && line.share >= completionNear), covered = new Set(near.flatMap(line => line.layers || []));
  return [...near.map(line => ({id:'line:'+line.id, kind:'line', brow:'Nearly done', title:line.label, share:line.share,
      note:completionNumber(line.value)+' of '+completionNumber(line.target)+' · '+completionNumber(line.target - line.value)+' to go · 100% line', href:line.link || '#app/progress', glyph:'progress'})),
    ...completionSets(found).filter(set => set.found < set.total && set.found / set.total >= completionNear && !(set.kind === 'layer' && covered.has(set.value)))
      .map(set => ({id:set.key, kind:'set', brow:'Nearly done', title:set.label, share:set.found / set.total,
        note:completionNumber(set.found)+' of '+completionNumber(set.total)+' ticked · '+completionNumber(set.total - set.found)+' to go · '+set.app.name, href:'#app/'+set.app.id+'/'+set.index, glyph:set.app.icon})),
  ].sort((a, b) => b.share - a.share);
}
// One suggestion a day: a map layer with unticked pins near where the map was last left. The layers are put in an
// order seeded by the date, so the lead is the same all day and needs no network.
// Before the map has been used there is no such position: the Reminders screen then offers one place to start, counted
// the same way from where the map opens, its middle (`start`). It names only pins the story setting shows, and it is not
// a reminder: the home strip, the badge and the count leave it out, so a new player's home screen is as it was.
function reminderLead(found, memory = mapMemory()?.view, start = false) {
  if (!memory || !validDiscoveryPoint(memory.x, memory.y)) return null;
  const today = reminderToday(), pins = completionPins(), byId = discoveryRecords().byId;
  const layers = [...new Set(phoneApps.flatMap(app => (app.sets || []).filter(set => set[0] === 'layer').map(set => set[1])))]
    .filter(layer => !(state.spoilers && reminderSpoilerLayers.includes(layer)))
    .sort((a, b) => reminderSeed(today+'|'+a) - reminderSeed(today+'|'+b));
  for (const layer of layers) {
    const count = (pins.layer.get(layer) || []).reduce((sum, id) => {
      const row = byId.get(id);
      return sum + (!found.has(id) && !discoveryHeld(row) && (!start || storyPinShown(row)) && Math.hypot(row.x - memory.x, row.y - memory.y) <= reminderRadius ? 1 : 0);
    }, 0);
    if (count && start) return {id:'start', kind:'start', brow:'A place to start', title:layer, note:completionNumber(count)+' near the middle of the map',
      href:'#discover/view/'+new URLSearchParams({x:String(memory.x), y:String(memory.y), z:'4', layer}), glyph:'pin'};
    if (count) return {id:'lead', kind:'lead', brow:'Today’s lead', title:layer, note:completionNumber(count)+' not ticked near your last map position',
      href:'#discover/view/'+new URLSearchParams({x:String(memory.x), y:String(memory.y), z:'4', layer}), glyph:'pin'};
  }
  return null;
}
function reminderDismissed() {
  const saved = shellPrefs().dismissed;
  return saved && saved.date === reminderToday() && Array.isArray(saved.ids) ? saved.ids : [];
}
// Worked out once per change: a save, a preference, the map position or the date.
let reminderCache = null;
function reminderData() {
  let memory = '';
  try { memory = localStorage.getItem(MAP_MEMORY_KEY) || ''; } catch { /* No device storage: no map position. */ }
  const today = reminderToday();
  if (reminderCache && reminderCache.state === state && reminderCache.today === today && reminderCache.memory === memory) return reminderCache.data;
  const found = completionFound(), lines = completionLines(found), dismissed = new Set(reminderDismissed());
  const gate = typeof storyReminder === 'function' ? storyReminder() : null; // app-story.js: the next point of no return
  const guide = reminderGuide(), trail = reminderRoute(found), lead = reminderLead(found), near = reminderNearlyDone(found, lines);
  const open = entry => entry && !dismissed.has(entry.id);
  const head = [gate, guide, trail].filter(open), tail = open(lead) ? [lead] : [];
  const items = [...head, ...near.filter(open).slice(0, Math.max(0, reminderLimit - head.length - tail.length)), ...tail];
  const start = memory || items.length ? null : reminderLead(found, hubWorldCentre(), true);
  const data = {items, start:open(start) ? start : null, dismissed:[gate, guide, trail, lead, start, ...near].filter(entry => entry && dismissed.has(entry.id)).length,
    guide:Boolean(guide), route:Boolean(trail), nearLines:lines.filter(line => !line.done && line.share >= completionNear).length};
  reminderCache = {state, today, memory, data};
  return data;
}
function reminderRow(entry) {
  return '<li data-reminder="'+esc(entry.id)+'"><a class="rem-row" href="'+esc(entry.href)+'"><span class="rem-icon" aria-hidden="true">'+phoneGlyph(entry.glyph)+'</span>' +
    '<span class="rem-copy"><small>'+esc(entry.brow)+'</small><strong>'+esc(entry.title)+'</strong><em>'+esc(entry.note)+'</em></span>'+phoneGlyph('chevron')+'</a>' +
    '<button type="button" class="rem-dismiss" data-rem-dismiss="'+esc(entry.id)+'" aria-label="'+esc('Dismiss for today: '+entry.brow+', '+entry.title)+'">'+phoneGlyph('close')+'<span>Dismiss</span></button></li>';
}
function reminderSetDismissed(ids) {
  setShellPref('dismissed', {date:reminderToday(), ids});
  refreshPhoneHome();
}
function renderReminders(app, focus) {
  const data = reminderData(), count = data.items.length;
  main.innerHTML = '<article class="hub rem" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div>' +
    '<div class="hub-progress"><strong>'+count+'</strong><span>'+(count === 1 ? 'reminder' : 'reminders')+' today</span></div></header>' +
    (count ? '<ol class="rem-list" aria-label="Reminders">'+data.items.map(reminderRow).join('')+'</ol>'
      : '<p class="rem-empty" tabindex="-1">No reminders right now. One appears when you are part-way through a guide, have an active route with stops left, or are close to finishing a map set or a 100% line.' +
        (data.start ? ' Until then, here is a place to start.' : '')+'</p>' +
        (data.start ? '<ol class="rem-list" aria-label="A place to start">'+reminderRow(data.start)+'</ol>' : '')) +
    (data.dismissed ? '<p class="rem-put-away"><span>'+data.dismissed+' dismissed for today.</span><button type="button" class="button ghost" data-rem-restore>Show again</button></p>' : '') +
    '<p class="hub-note">Reminders are worked out on this device from your saved progress, five at most. Today’s lead is one suggestion a day near where you last left the map; before you have used the map, a place to start is offered from its middle. ' +
    'A dismissed reminder stays away until tomorrow.</p></article>';
  const page = main.querySelector('.rem');
  page.addEventListener('click', event => {
    const dismiss = event.target.closest('[data-rem-dismiss]');
    if (dismiss) {
      const rows = [...page.querySelectorAll('[data-reminder]')], at = rows.indexOf(dismiss.closest('[data-reminder]'));
      reminderSetDismissed([...new Set([...reminderDismissed(), dismiss.dataset.remDismiss])]);
      phoneTap();
      renderReminders(app, rows[at + 1]?.dataset.reminder || rows[at - 1]?.dataset.reminder || '');
    } else if (event.target.closest('[data-rem-restore]')) {
      reminderSetDismissed([]);
      renderReminders(app, '');
    }
  });
  if (focus === undefined) return;
  // After a dismissal, focus moves to the neighbouring reminder, or to the message when none is left.
  // (`focus` is '' when the last one went: that must not be asked for its row.)
  const next = focus ? [...page.querySelectorAll('[data-reminder]')].find(row => row.dataset.reminder === focus) : null;
  (next?.querySelector('.rem-row') || page.querySelector('.rem-row') || page.querySelector('.rem-empty'))?.focus({preventScroll:true});
}
hubScreens.reminders = app => renderReminders(app);

// Phone home screen: one row above the app grid with the count and the first reminder. Empty when there is none.
function phoneReminderStrip() {
  const items = reminderData().items;
  if (!items.length) return '';
  return '<a class="phone-remind" href="#app/reminders" data-action="phone-launch" data-id="reminders" draggable="false"><span class="phone-remind-icon" aria-hidden="true">'+phoneGlyph('reminders')+'</span>' +
    '<span class="phone-remind-copy"><small>'+items.length+(items.length === 1 ? ' reminder' : ' reminders')+' · '+esc(items[0].brow)+'</small><strong>'+esc(items[0].title)+'</strong></span>'+phoneGlyph('chevron')+'</a>';
}
// Launcher badges: {mark, text} or null. `mark` is drawn on the icon (a number, the word New, or a ringed dot, so
// none depends on colour) and is hidden from screen readers; `text` is read after the app's name instead.
function phoneAppBadge(app) {
  const data = reminderData(), mark = (kind, content = '') => '<b class="phone-badge is-'+kind+'" aria-hidden="true">'+content+'</b>';
  const count = app.id === 'reminders' ? data.items.length : app.id === 'progress' ? data.nearLines : 0;
  if (count) return {mark:mark('count', count > 9 ? '9+' : count),
    text:count+(app.id === 'reminders' ? (count === 1 ? ' reminder' : ' reminders') : (count === 1 ? ' line' : ' lines')+' nearly done')};
  const opened = shellPrefs().opened;
  if (phoneNewApps.includes(app.id) && !(Array.isArray(opened) && opened.includes(app.id))) return {mark:mark('new', 'New'), text:'new'};
  if (app.id === 'guides' && data.guide) return {mark:mark('dot'), text:'guide in progress'};
  if (app.id === 'routes' && data.route) return {mark:mark('dot'), text:'route in progress'};
  return null;
}

// A save or a preference change makes the reminders stale (capture, so this runs before the phone redraws itself).
document.addEventListener('life-saved', () => { reminderCache = null; }, true);
window.addEventListener('leonida:prefs', () => { reminderCache = null; }, true);
document.addEventListener('life-saved', () => {
  milestoneCheck(true);
  completionRefresh();
});
// Fired after every screen is drawn. Records what is already finished the first time a save is seen, and marks a
// new app as opened once the player reaches it by any route.
window.addEventListener('leonida:shell', () => {
  milestoneRegion();
  milestoneCheck(false);
  if (route?.view !== 'app') return;
  const id = location.hash.slice(1).split('/')[1], opened = shellPrefs().opened, list = Array.isArray(opened) ? opened : [];
  if (phoneNewApps.includes(id) && !list.includes(id)) setShellPref('opened', [...list, id]);
});
