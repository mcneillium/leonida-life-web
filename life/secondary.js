let guideFilter = 'All';
let guideSearch = '';
let dragKey = '';
let pendingImport = null;
let galleryIndex = 0;

function pageHeading(label, title, description, extra = '') {
  return (
    '<header class="page-heading"><div>' +
    kicker(label) +
    '<h1>' +
    esc(title) +
    '</h1><p>' +
    esc(description) +
    '</p></div>' +
    extra +
    '</header>'
  );
}
function onlineMenuLink() {
  return '<a class="online-menu-link" href="#online" data-action="drawer-link"'+
    (route?.view==='online'?' aria-current="page"':'')+'>'+icon('waypoint')+
    '<strong>Online</strong><span>What is confirmed</span></a>';
}

// The page's frame is the template in index.html (the instant-load shell shows it too); the sourced facts come from
// online-data.js. A row shows its source as a credit that opens the address, like the credits page.
function onlineDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
}
function renderOnline() {
  main.replaceChildren(document.querySelector('#online-template').content.cloneNode(true));
  const slot = main.querySelector('[data-online-facts]');
  if (!slot || typeof onlineFacts === 'undefined') return;
  slot.innerHTML = '<p class="online-checked">Checked against its sources on '+esc(onlineDate(onlineFacts.checked))+'.</p>' +
    onlineFacts.groups.map(group => {
      const rows = onlineFacts.rows.filter(row => row.group === group.id);
      if (!rows.length) return '';
      return '<section class="online-group" aria-labelledby="online-'+group.id+'"><h2 id="online-'+group.id+'">'+esc(group.title)+'</h2>' +
        '<p>'+esc(group.intro)+'</p><ul>'+rows.map(row =>
          '<li><span class="online-status" data-status="'+row.status+'">'+(row.status === 'official' ? 'Official' : 'Press report')+'</span>' +
          '<h3>'+esc(row.title)+'</h3><p>'+esc(row.summary)+'</p>' +
          '<p class="online-source">Source: '+sourceLink(row.url, row.source, 'credits') +
          (row.published ? ' · '+esc(onlineDate(row.published)) : '')+'</p></li>').join('')+'</ul></section>';
    }).join('');
}

function resumeItem() {
  const guide = [
    state.lastGuide,
    ...Object.keys(state.repeats).reverse(),
    ...Object.keys(state.records).reverse(),
  ].map((id) => findItem('guide', id));
  return guide.find(
    (item) => allowed(item, state) && readProgress(item).done > 0 && readProgress(item).first,
  );
}
function resumeCard(guide) {
  const { done, total, first } = readProgress(guide);
  return (
    '<section class="resume-card">' +
    icon('guide') +
    '<div>' +
    kicker('PICK UP WHERE YOU LEFT OFF') +
    '<h2>' +
    esc(guide.title) +
    '</h2><p>' +
    esc(first?.title || 'Objective ' + (guide.steps.indexOf(first) + 1)) +
    ' · ' +
    esc(progressLabel(done, total)) +
    '</p></div>' +
    action('resume', 'Resume guide', 'primary', guide.id) +
    '</section>'
  );
}
function renderGuides() {
  main.innerHTML =
    '<div class="page-shell">' +
    pageHeading(
      'THE FIELD LIBRARY',
      'Guides',
      'Walkthroughs, unlock requirements and rewards, organised by chapter.',
      action('spoilers', chapterName(state.chapter), '', '', 'chapter'),
    ) +
    action('nav','Field encyclopedia','', 'field','guide') +
    '<details class="mission-field completion-directory"><summary>100% completion and collectibles</summary><ul>' +
    ['completion-story','completion-exploration','completion-discovery','sculpture-scans','playlist-posters'].map(id=>{
      const guide=findItem('guide',id);
      return '<li><a href="'+pathFor('guides',guide)+'">'+esc(guide.title)+'</a></li>';
    }).join('')+'</ul></details>' +
    chapterReminders() +
    '<div class="library-toolbar"><label class="search-box">' +
    icon('search') +
    '<input type="search" id="guide-search" aria-label="Search the companion" maxlength="120" placeholder="Try a car, shop, card or song…" value="' +
    esc(guideSearch) +
    '"></label><div class="pills" aria-label="Library views">' +
    ['All', 'Walkthroughs', 'Mission index', 'Side missions', 'Saved', 'Completed', 'Coverage']
      .map(
        (label) =>
          '<button class="pill" type="button" aria-pressed="' +
          (guideFilter === label) +
          '" data-action="guide-filter" data-id="' +
          esc(label) +
          '">' +
          esc(label) +
          '</button>',
      )
      .join('') +
    '</div></div><div id="library-results"></div></div>';
  renderGuideResults();
}
function resultRow(item, save = false) {
  const region = findItem('region', item.region);
  const meta = {
    guide: 'Walkthrough · ' + chapterName(item.chapter),
    mission: 'Mission briefing · ' + chapterName(item.chapter),
    place: 'Map place · ' + region?.title,
    region: 'Region · ' + item.district,
    station: 'Radio preview · ' + item.category,
    entry: item.category,
  }[item.type];
  const glyph = { guide: 'guide', mission: 'chapter', place: 'place', region: 'atlas', station: 'radio', entry:'guide' }[
    item.type
  ];
  const method = {
    guide: 'guide',
    mission: 'mission',
    place: 'locate',
    region: 'explore',
    station: 'find-station',
    entry: 'entry',
  }[item.type];
  return (
    '<article class="result-row"><button class="result-main" data-action="' +
    method +
    '" data-id="' +
    item.id +
    '"><span class="row-icon">' +
    icon(glyph) +
    '</span><span><small>' +
    esc(meta) +
    '</small><strong>' +
    esc(item.title) +
    '</strong></span><span class="result-arrow" aria-hidden="true">↗</span></button><div class="result-actions">' +
    (save && ['guide', 'mission'].includes(item.type)
      ? '<button class="icon-button" data-action="add" data-id="' +
        itemKey(item) +
        '" aria-label="' +
        (sessionStop(item) ? 'In My Session' : 'Add to session') +
        '">' +
        icon(sessionStop(item) ? 'complete' : 'bookmark') +
        '</button>'
      : '') +
    '</div></article>'
  );
}
function renderGuideResults() {
  const output = main.querySelector('#library-results');
  if (!output) return;
  if (normalise(guideSearch)) {
    output.innerHTML = catalogGlobal(guideSearch, true);
    return;
  }
  const visibleGuides = companionGuides.filter((guide) => allowed(guide, state));
  const visibleMissions = missions.filter((item) => allowed(item, state));
  if (guideFilter === 'Coverage') {
    const group = (labels, value) =>
      labels
        .map(
          (label) =>
            '<tr><th scope="row">' +
            esc(label) +
            '</th><td>' +
            visibleGuides.filter((item) => value(item) === label).length +
            '</td><td>' +
            visibleMissions.filter((item) => value(item) === label).length +
            '</td></tr>',
        )
        .join('');
    const activity = [...new Set([...visibleGuides, ...visibleMissions].map((item) => item.category))].sort();
    const chapters = [...new Set([...visibleGuides, ...visibleMissions].map((item) => item.chapter))]
      .sort((a, b) => (a ?? -1) - (b ?? -1))
      .map(chapterName);
    output.innerHTML =
      '<section class="coverage"><h2>Coverage</h2><p>Your spoiler settings show ' + visibleGuides.length + ' local checklists and ' + visibleMissions.length +
      ' indexed mission briefings. A mission with a local checklist appears in both columns.</p>' +
      '<table><thead><tr><th scope="col">Chapter</th><th scope="col">Checklists</th><th scope="col">Mission index</th></tr></thead><tbody>' +
      group(chapters, (item) => chapterName(item.chapter)) +
      '</tbody></table><table><thead><tr><th scope="col">Activity</th><th scope="col">Checklists</th><th scope="col">Mission index</th></tr></thead><tbody>' +
      group(activity, (item) => item.category) +
      '</tbody></table></section>';
    return;
  }
  if (guideFilter === 'Side missions') {
    const optionalMissions = visibleMissions.filter(m => ['Side mission','Strangers and Freaks'].includes(missionEvidence[m.source]?.kind));
    const linked = optionalMissions.map(m => allowed(findItem('guide',m.guide),state) ? findItem('guide',m.guide) : m);
    const rows = [...new Set([...visibleGuides.filter(g => g.encounter && g.category !== 'Story missions'), ...linked])];
    output.innerHTML = '<p class="result-count">' + rows.length + ' entries available at your chapter</p>' + rows.map(item => resultRow(item,true)).join('');
    return;
  }
  if (guideFilter === 'Mission index') {
    const chapters = [...new Set(visibleMissions.map((item) => item.chapter))];
    output.innerHTML =
      chapters
        .map((chapter) => {
          const group = visibleMissions.filter((item) => item.chapter === chapter);
          return (
            '<details class="chapter-group"><summary>' +
            esc(chapterName(chapter)) +
            ' <span>' +
            group.length +
            '</span></summary>' +
            group
              .map((item) =>
                resultRow(
                  allowed(findItem('guide', item.guide), state) ? findItem('guide', item.guide) : item,
                  true,
                ),
              )
              .join('') +
            '</details>'
          );
        })
        .join('') || emptyState('No chapters available', 'Change your spoiler settings to see more.');
    return;
  }
  const rows =
    guideFilter === 'Saved'
      ? visibleGuides.filter((item) => recordFor(item).saved)
      : guideFilter === 'Completed'
        ? visibleGuides.filter((item) => !readProgress(item).first)
        : visibleGuides;
  output.innerHTML =
    '<p class="result-count" role="status">' +
    rows.length +
    ' walkthroughs</p>' +
    (rows.length
      ? rows.map((item) => resultRow(item, true)).join('')
      : emptyState('Nothing here yet', 'Saved and completed walkthroughs will appear here.'));
}
function searchResults(matches, save = false) {
  return (
    '<p class="result-count" role="status">' +
    matches.length +
    ' ' +
    (matches.length === 1 ? 'result' : 'results') +
    '</p>' +
    (matches.length
      ? matches.map((item) => resultRow(item, save)).join('')
      : emptyState('No matches', 'Try a different title, region or station.'))
  );
}
function emptyState(title, description, extra = '') {
  return (
    '<div class="empty-state"><h2>' + esc(title) + '</h2><p>' + esc(description) + '</p>' + extra + '</div>'
  );
}
function addStop(item, options = {}) {
  if (!allowed(item, state)) return;
  let stop = sessionStop(item);
  if (!stop) {
    stop = { key: itemKey(item), done: false, note: '' };
    state.queue.push(stop);
    if (item.type === 'guide') updateRecord(item, { saved: true });
    if (!state.active && options.makeActive !== false) state.active = stop.key;
    save();
    refreshStopControls(item);
    if (!options.silent) {
      cue('done');
      notifyUser('Added to My Session.', () => removeStop(stop.key, false));
    }
  } else if (!options.silent) notifyUser('Already in My Session.');
  return stop;
}
function refreshStopControls(item) {
  if (route.view === 'session') renderSession();
  if (route.view === 'guides') renderGuideResults();
  if (atlas) paintMap();
  const button = [...detailDialog.querySelectorAll('[data-action="add"]')].find(
    (button) => button.dataset.id === itemKey(item),
  );
  if (button) button.innerHTML = icon('session') + (sessionStop(item) ? 'In My Session' : 'Add to session');
}
function renderSession() {
  const previous = document.activeElement?.dataset;
  const visible = state.queue.filter((stop) => allowed(byKey(stop.key), state));
  const activeItem = byKey(visible.find((stop) => stop.key === state.active && !stop.done)?.key);
  const completed = visible.filter((stop) => stop.done).length;
  main.innerHTML =
    '<div class="page-shell session-page">' +
    pageHeading(
      'YOUR PLAY PLAN',
      'My Session',
      'Order your stops, take notes and pick up where you left off.',
      '<div class="session-tools">' + action('export', 'Export') + action('import', 'Import') + '</div>',
    ) +
    (activeItem?.type === 'guide' && readProgress(activeItem).first ? resumeCard(activeItem) : '') +
    sessionDoorways() +
    '<nav class="shop-browse" aria-label="My shopping collection"><a href="#catalog/owned/Clothes">My collected clothes</a><a href="#catalog/owned/Hairstyles">My tried hairstyles</a></nav>'+
    discoveryNotebook() +
    '<div class="section-line queue-heading"><h2>Session queue</h2><span class="kicker">' +
    completed +
    ' / ' +
    visible.length +
    ' DONE</span></div>' +
    (visible.length
      ? '<ol class="queue">' + visible.map(queueRow).join('') + '</ol>'
      : emptyState(
          'Your queue is empty',
          'Add a map place or guide to build your next session.',
          action('nav', 'Explore the atlas', 'primary', 'atlas', 'atlas'),
        )) +
    '<p class="fine session-foot">'+(account?'This playthrough saves to this device and syncs to your local account.':'Progress is saved in this browser. Export a copy to move it to another device.')+'</p></div>';
  if (previous?.action && previous?.id)
    [...main.querySelectorAll('[data-action]')]
      .find((el) => el.dataset.action === previous.action && el.dataset.id === previous.id)
      ?.focus({ preventScroll: true });
}
function queueRow(stop, index, visible) {
  const item = byKey(stop.key);
  const active = stop.key === state.active;
  const heading =
    item.type === 'guide'
      ? readProgress(item).first?.title || progressLabel(readProgress(item).done, item.steps.length)
      : findItem('region', item.region)?.title || chapterName(item.chapter);
  const method = {
    guide: 'resume',
    mission: 'mission',
    region: 'explore',
    place: 'locate',
    station: 'find-station',
    entry: 'entry',
  }[item.type];
  const openLabel = {
    guide: 'Resume',
    mission: 'Open reference',
    region: 'Explore',
    place: 'Show on map',
    station: 'Open station',
    entry: 'Open entry',
  }[item.type];
  return (
    '<li class="stop' +
    (active ? ' current' : '') +
    (stop.done ? ' done' : '') +
    '" data-stop="' +
    esc(stop.key) +
    '">' +
    '<div class="stop-number" draggable="true" aria-hidden="true">' +
    String(index + 1).padStart(2, '0') +
    '</div><div class="stop-main">' +
    kicker(
      stop.done
        ? 'DONE'
        : active
          ? 'ACTIVE STOP'
          : item.repeatable
            ? 'REPEATABLE ACTIVITY'
            : item.type.toUpperCase(),
    ) +
    '<h3>' +
    esc(item.title) +
    '</h3><p>' +
    esc(heading) +
    '</p><div class="stop-actions">' +
    action(method, openLabel, active ? 'primary' : '', item.id) +
    (!stop.done && !active ? action('active', 'Set active', '', stop.key, 'waypoint') : '') +
    action('done', stop.done ? 'Restore stop' : 'Mark done', '', stop.key, 'complete') +
    '</div>' +
    '<details class="stop-note"' +
    (stop.note ? ' open' : '') +
    '><summary>Personal note</summary><label class="note-field"><span class="sr-only">Note for ' +
    esc(item.title) +
    '</span><textarea maxlength="600" data-field="stop-note" data-id="' +
    esc(stop.key) +
    '" placeholder="Add a reminder…">' +
    esc(stop.note) +
    '</textarea></label></details></div>' +
    '<div class="stop-sort"><button class="icon-button" data-action="reorder" data-id="' +
    esc(stop.key) +
    '" data-direction="-1" aria-label="Move up" ' +
    (!index ? 'disabled' : '') +
    '>↑</button>' +
    '<button class="icon-button" data-action="reorder" data-id="' +
    esc(stop.key) +
    '" data-direction="1" aria-label="Move down" ' +
    (index === visible.length - 1 ? 'disabled' : '') +
    '>↓</button>' +
    '<button class="icon-button" data-action="remove" data-id="' +
    esc(stop.key) +
    '" aria-label="Remove stop">×</button></div></li>'
  );
}
function moveStop(key, targetKey) {
  if (!targetKey || targetKey === key) return;
  const from = state.queue.findIndex((stop) => stop.key === key);
  const to = state.queue.findIndex((stop) => stop.key === targetKey);
  if (from < 0 || to < 0) return;
  const [stop] = state.queue.splice(from, 1);
  state.queue.splice(to, 0, stop);
  save();
  renderSession();
  notifyUser('Moved stop.');
}
function removeStop(key, withUndo = true) {
  const index = state.queue.findIndex((stop) => stop.key === key);
  if (index < 0) return;
  const [stop] = state.queue.splice(index, 1);
  const wasActive = state.active === key;
  const item = byKey(key);
  if (wasActive) state.active = '';
  if (item.type === 'guide') updateRecord(item, { saved: false });
  save();
  refreshStopControls(item);
  if (withUndo)
    notifyUser('Removed stop.', () => {
      if (!sessionStop(item)) state.queue.splice(Math.min(index, state.queue.length), 0, stop);
      if (wasActive && !state.active) state.active = key;
      if (item.type === 'guide') updateRecord(item, { saved: true });
      save();
      refreshStopControls(item);
      notifyUser('Restored stop.');
    });
}
function doneStop(key) {
  const stop = state.queue.find((stop) => stop.key === key);
  if (!stop) return;
  const previousActive = state.active;
  stop.done = !stop.done;
  const journalBefore = state.journal.slice();
  if (stop.done) state.journal.push({id:crypto.randomUUID(),key,date:new Date().toISOString()});
  else {
    const index=state.journal.findLastIndex(entry=>entry.key===key);
    if(index>=0)state.journal.splice(index,1);
  }
  if (stop.done && state.active === key) state.active = '';
  save();
  renderSession();
  cue('done');
  notifyUser(stop.done ? 'Marked stop done.' : 'Restored stop.', () => {
    stop.done = !stop.done;
    state.journal = journalBefore;
    if (previousActive === key && !state.active) state.active = key;
    save();
    renderSession();
  });
}
function exportPlan() {
  const blob = new Blob([JSON.stringify(sessionExport(), null, 2)], { type: 'application/json' });
  saveDocument(blob,'Leonida Life-session.json');
}
async function previewImport(input) {
  pendingImport = null;
  const output = utilityDialog.querySelector('#transfer-preview');
  const button = utilityDialog.querySelector('[data-action="apply-import"]');
  button.disabled = true;
  try {
    const file = input.files[0];
    if (!file) return;
    if (file.size > playthroughFileLimit) throw Error('Choose an export of 32 MiB or less.');
    const data = validateImport(JSON.parse(await file.text()));
    const count = [...Object.values(data.records), ...Object.values(data.repeats)].reduce(
      (sum, record) => sum + record.steps.length,
      0,
    );
    pendingImport = data;
    output.textContent =
      data.queue.length +
      ' stops · ' +
      count +
      ' completed objectives · ' + data.discoveryFound.length + ' found locations · ' +
      Object.keys(data.notes).length +
      ' map notes · ' +
      Object.keys(data.archive).length +
      ' archive entries.';
    button.disabled = false;
  } catch (error) {
    output.textContent =
      error instanceof SyntaxError ? 'This file is not valid JSON. Your session was kept.' : error.message;
  }
}

const player = new Audio();
player.preload = 'none';
const cueFiles = { click: 'click_002', open: 'open_001', back: 'back_002', done: 'confirmation_001' };
let cuePlayer = null;
let radioPhase = 'idle';
let radioRequest = 0;
let radioTimer = 0;
const searchHint = () =>
  '<p class="fine">Try Key Lento, ' +
  (allowed(findItem('guide', 'gone-fishing'), state) ? 'Gone Fishing or ' : 'or ') +
  'Flash FM.</p>';
const currentStation = () => findItem('station', state.audio.station) || stations[0];
function cue(name) {
  if (!state.audio.effects || state.audio.mute || !state.audio.cues) return;
  cuePlayer?.pause();
  cuePlayer = new Audio(KIT + 'interface-sounds/' + cueFiles[name] + '.ogg');
  cuePlayer.volume = state.audio.cues;
  cuePlayer.play().catch(() => {});
}
function updateVolume() {
  player.volume = state.audio.radio;
  player.muted = state.audio.mute;
  recording.volume = state.audio.radio;
  recording.muted = state.audio.mute;
  syncPlaylist();
  if (state.audio.mute) cuePlayer?.pause();
  save();
}
// Station previews are Rockstar Games' recordings. They play on Rockstar's music page, not in the app.
function stationToggle(id) {
  const station = findItem('station', id) || currentStation();
  if (['loading', 'playing'].includes(radioPhase)) {
    radioRequest++;
    clearTimeout(radioTimer);
    radioPhase = 'paused';
    player.pause();
    updateRadioUI();
    return;
  }
  state.audio.station = station.id;
  save();
  window.open(MUSIC_SOURCE, '_blank', 'noopener');
}
function failRadio(request) {
  if (request !== radioRequest) return;
  radioRequest++;
  clearTimeout(radioTimer);
  player.pause();
  radioPhase = 'error';
  updateRadioUI();
}
player.addEventListener('ended', () => {
  radioPhase = 'idle';
  updateRadioUI();
});
player.addEventListener('error', () => {
  if (['loading', 'playing'].includes(radioPhase)) failRadio(radioRequest);
});
addEventListener('pagehide', () => {
  player.pause();
  cuePlayer?.pause();
  if (['loading', 'playing'].includes(radioPhase)) radioPhase = 'paused';
});
addEventListener('pageshow', () => updateRadioUI());
const stationStatus = () =>
  ({
    idle: 'Preview ready',
    loading: 'Connecting…',
    playing: 'Playing preview',
    paused: 'Paused',
    error: 'Preview unavailable. Reconnect and select Retry preview.',
  })[radioPhase];
const stationAction = () =>
  ({
    idle: 'Play preview',
    loading: 'Cancel',
    playing: 'Pause',
    paused: 'Resume preview',
    error: 'Retry preview',
  })[radioPhase];
function renderRadio() {
  main.innerHTML='<div class="page-shell radio-page">'+pageHeading('LEONIDA AIRWAVES','Radio','23 stations across Leonida.')+
    '<div class="air-dial"><label for="station-dial">Tune to a station</label><select id="station-dial"></select></div><section id="station-panel"></section>'+
    '<p class="radio-source">Station previews are Rockstar Games’ recordings. '+outLink(MUSIC_SOURCE,'Hear them on Rockstar Games’ music page','')+'.</p>'+broadcastTabs()+'</div>';
  mountRadioDirectory();
}
function updateRadioUI() {
  const mini = document.querySelector('#mini');
  const station = currentStation();
  const show = !fullRadio && radioPhase !== 'idle';
  mini.hidden = !show;
  document.body.classList.toggle('has-mini', show || !!fullRadio);
  if (show)
    mini.innerHTML =
      picture(station.art, '', '', false) +
      '<button class="mini-label" data-action="nav" data-id="radio"><strong>' +
      esc(station.title) +
      '</strong><small>' +
      esc(radioPhase === 'error' ? 'Preview unavailable' : stationStatus()) +
      '</small></button><button class="icon-button" data-action="tune" data-id="' +
      station.id +
      '" aria-label="' +
      esc(stationAction()) +
      '">' +
      icon(radioPhase === 'playing' || radioPhase === 'loading' ? 'pause' : 'play') +
      '</button><button class="icon-button mute-button" data-action="mute" aria-label="' +
      (state.audio.mute ? 'Unmute' : 'Mute') +
      ' all audio" aria-pressed="' +
      state.audio.mute +
      '">' +
      icon('volume') +
      '</button>' +
      (radioPhase === 'paused' || radioPhase === 'error' ? closeButton('radio-dismiss').replace('aria-label="Close"', 'aria-label="Close the radio bar"') : '');
}
const gallery = [
  [ASSETS + 'vice-dusk.webp', 'Vice City at dusk', ASSETS + 'vice-dusk-small.webp'],
  [ASSETS + 'keys-flight.webp', 'Over the Leonida Keys'],
  ...regions.map((region) => [region.image, region.title + ' postcard', region.thumb]),
  [ASSETS + 'jason-duval.webp', 'Jason Duval'],
  [ASSETS + 'lucia-caminos.webp', 'Lucia Caminos'],
  [ASSETS + 'boobie-ike.webp', 'Boobie Ike'],
  [ASSETS + 'cal-hampton.webp', 'Cal Hampton'],
  [ASSETS + 'brian-heder.webp', 'Brian Heder'],
];
const featuredCount=gallery.length;
gallery.push(...photoArchive.map(p=>[p.file,p.title]));
function renderGallery() {
  if(photoGroup!=='Featured'||photoQuery)return renderPhotoGallery();
  main.innerHTML =
    '<div class="page-shell">' +
    pageHeading('ROCKSTAR GAMES MEDIA', 'Gallery', 'Postcards, screenshots and character art.') +
    namedView('hd','Open HD gallery') +
    photoFilters() +
    '<div class="gallery-grid">' +
    gallery.slice(0,featuredCount)
      .map(
        ([image, title, thumb], index) =>
          '<button class="gallery-tile" data-action="lightbox" data-id="' +
          index +
          '">' +
          picture(thumb || image) +
          '<span>' +
          esc(title) +
          '</span></button>',
      )
      .join('') +
    '</div><div class="clip-grid">' +
    ['Jason Duval', 'Lucia Caminos']
      .map(
        (name) =>
          '<figure><img src="' +
          ASSETS +
          slug(name) +
          '.webp" alt=""><figcaption>' +
          esc(name) +
          ' · ' +
          outLink(VIDEO_SOURCE, 'character clip on Rockstar Games', '') +
          '</figcaption></figure>',
      )
      .join('') +
    '</div><p>' +
    namedView('hd', 'Trailers in the film room') +
    '</p></div>';
}
function renderCredits() {
  const credit = (url, label) => sourceLink(url, label, 'credits');
  main.innerHTML =
    '<div class="page-shell credits-page">' +
    pageHeading('STUDIO & SOURCES', 'Credits', 'Independent Grand Theft Auto VI player companion.') +
    '<img class="credits-logo" src="' +
    ASSETS +
    'studio-signature.svg" alt="ELPABLO Studios"><h2>Created by ELPABLO Studios</h2>' +
    '<p class="unofficial-notice">Leonida Life is an unofficial fan companion by ELPABLO Studios. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive.</p>' +
    menuLink('about','About ELPABLO Studios') +
    '<p>Leonida Life’s interface, studio identity and companion glyphs are studio work. Grand Theft Auto VI, the map, game art and music assets belong to Rockstar Games / Take-Two and their respective rightsholders.</p>' +
    '<ul><li>Character opening photographs by Rockstar Games. The opening’s music is an original score generated by the app.</li><li>' +
    credit(ART_SOURCE, 'Rockstar artwork and print map') +
    '</li><li>' + communityCredit(credit) +
    '</li><li>' + credit(discoverySource,'Open GTA 6 Map · fbritoferreira and contributors') + ' · ' +
    credit('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0') + '. Adapted map records, day and night artwork, vector layers, pin symbols and coordinates. Individual location references are listed below.' +
    '</li><li>'+credit('https://map.gtadb.org','GTA VI Landmarks Data and GTA VI Map Tiles · GTADB.ORG and contributors')+' · '+credit('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'. ELPABLO Studios grouped the road tiles for zoom, resized previews and linked photographs to survey positions. <a href="life/assets/map-editions/LICENSE-DATA.txt">Data licence</a>.'+
    '</li><li>' + credit('https://github.com/google/fonts/tree/e77fdf0f4f6757f773feeea5603898e7d875dceb/apache/yellowtail','Yellowtail · Brian J. Bonislawsky / Astigmatic') + ' · <a href="life/assets/yellowtail-LICENSE.txt">Apache 2.0 licence</a>' +
    '</li><li>' +
    credit('https://www.rockstargames.com/VI/media/screenshots', 'Rockstar screenshots') +
    '</li><li>' +
    credit(MUSIC_SOURCE, 'Rockstar music and station previews') +
    '</li><li>GTA Base · '+credit('https://www.gtabase.com/','gtabase.com')+' · Game reference entries, guides and catalogue images. '+catalogAnchor('#catalog/gtabase','Browse the local collection')+' · '+
      credit('https://www.gtabase.com/gta-6/articles/gta-plus-in-gta-6-free-month-benefits','Pause menu capture')+' · '+
      credit('https://www.gtabase.com/gta-6/articles/how-to-save-your-game-in-gta-6','Game menu capture')+
    '</li><li>NiaDB / MeowDB · '+credit('https://meowdb.com/gta6/clothes','Clothing captures and shop menus')+' · '+
    credit('https://meowdb.com/gta6/barbers','Hairstyle captures and salon menus')+
    '</li><li>' +
    credit('https://kenney.nl/assets/interface-sounds', 'Kenney Interface Sounds · CC0') +
    '</li><li>' +
    credit(
      'https://github.com/google/fonts/tree/main/ofl',
      'Barlow Condensed, Inter and IBM Plex Mono · SIL OFL',
    ) +
    '</li><li><a href="review/asset-provenance.json">Local asset provenance ↗</a></li><li><a href="#style" data-action="nav" data-id="style">Production style guide ↗</a></li></ul>' +
    '<h2>Appearance and narration</h2><p>Game-inspired colour presets by ELPABLO Studios. Studio shopping illustrations are approximate. Voice performances in the original trailers are from Rockstar Games. Script narration uses the selected narrator.</p><p>Additional typefaces licensed under the SIL Open Font License: <a href="life/assets/type/bungee-OFL.txt">Bungee</a>, <a href="life/assets/type/monoton-OFL.txt">Monoton</a> and <a href="life/assets/type/unifrakturmaguntia-OFL.txt">UnifrakturMaguntia</a>.</p>' +
    communityCredits() + '<p>GTA 6 hash database · NotHGM and contributors. <a href="life/assets/reference-data-notices.txt">Bundled data and licence notices</a></p>' +
    '<p>The Ocean Beach street survey and entrance illustration interpret the official print map and a storefront observation.</p>'+credit(shopSource,'Ocean Beach storefront evidence')+
    '<h2>Source catalogue</h2><p>Find the research behind a guide, map record, wardrobe entry or photograph. Story credits follow your spoiler settings.</p>' +
    '<label>Find a credit<input id="credit-query" type="search" maxlength="100" placeholder="Title or publisher"></label><p id="credit-count" role="status"></p><ul id="credit-list"></ul><button class="button" id="credit-more" type="button">Show more credits</button></div>';
  const records = new Map();
  function add(source, title) {
    if (!source || !title || !(source.startsWith('https://') || source.startsWith('research-gta-6-'))) return;
    if (!records.has(source)) records.set(source, new Set());
    records.get(source).add(title);
  }
  add('https://www.gtabase.com/','GTA Base · gtabase.com · Game reference and image library');
  for (const item of library.filter(item => allowed(item, state))) {
    add(item.source, item.title);
    for (const [title, url] of item.references || []) add(url, title);
  }
  for (const game of legacyGames) add(game.source, game.title);
  legacyCityMapCredits(add);
  leonidaPeopleCredits(add);
  legacyEarlyCredits(add);
  for(const [url,title] of fieldSourceDirectory)add(url,title);
  for(const clip of publisherSequences){
    add(clip.source,'Rockstar Games · GTA VI website motion artwork');
    add(clip.original,'Rockstar Games · '+clip.title+' · original animation, reformatted for video playback');
  }
  for(const trophy of trophyArchive){
    add(trophy.source,'GTA Base · Trophies · award requirements, grades and Gamerscore');
    if(!state.spoilers || !trophy.hidden)add(trophy.original,'Rockstar Games via GTA Base · '+trophy.title+' · award icon');
  }
  for(const pair of Object.values(landmarkCounterparts)){
    add(pair.source,pair.title+' · photographed by '+pair.author+' · '+pair.licenseName);
    add(pair.original,pair.title+' · original photograph');
    add(pair.master,pair.title+' · archival master');
    add(pair.license,pair.title+' · Florida photo licence');
    add(pair.reference,pair.title+' · '+pair.referenceTitle);
    add(pair.surveySource,pair.title+' · GTADB location survey');
  }
  for (const [id,cover] of Object.entries(classicCovers))add(cover.original,(legacyGames.find(game=>game.id===id)?.title || id)+' · Rockstar cover');
  for (const map of fieldMapEditions){
    add(map.source,map.title+' · '+map.author);
    add(map.original,map.title+' · map master');
  }
  for (const photo of hdPhotos) {
    add(photo.source, photo.title);
    add(photo.original, photo.title + ' · full resolution');
  }
  for (const row of broadcastCredits) add(row.watch, row.title);
  for (const row of catalogPlates) add(row.source, row.title);
  for (const study of carStudies) add('https://grindcoast.com/gta-6-vehicles/'+study.id,study.name+' · Grind Coast illustrations');
  add('https://grindcoast.com/gta-6-vehicles-checklist','Vehicle profile illustrations · Grind Coast');
  for (const control of consoleShortcuts) {
    add(controlSources.grind,control.title+' · Grind Coast research');
    for(const key of control.sources) add(controlSources[key],control.title+' · console input');
  }
  add('https://thoseawesomeguys.com/prompts/','Controller prompts · Nicolae Berbece and Paul Paun · CC0');
  for (const place of floridaPlaces) add('https://mapheist.com/en/case/'+place.id+'/',place.name+' · Florida counterpart');
  add('https://www.flickr.com/photos/southbeachcars/53633246122/','Kaseya Center · Florida photograph by Phillip Pessar · CC BY 2.0');
  for (const [title, url] of cardSets) add(url, title);
  for (const person of classicCast){
    add(person.source,person.name+' · character profile');
    add(person.art.original,person.name+' · Rockstar Games artwork via GTA Base');
    add(person.art.gallery,person.name+' · artwork gallery');
  }
  add('https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF','Qwen2.5 0.5B Instruct · optional on-device model · Apache 2.0');
  add('https://github.com/emn178/js-sha256','js-sha256 · Chen, Yi-Cyuan · MIT · used for on-device download verification');
  for (const item of styleById.values()) {
    add(item.source, item.name);
    add(item.photoSource, item.name);
    for (const [shop,,,, url] of item.shops) add(url, shop + ' · ' + item.name);
  }
  for (const row of discoveryRecords().rows) {
    if (!state.spoilers || publicDiscoveryKinds.has(row.kind)) for (const url of row.sources) add(url, row.name);
  }
  for (const row of wildlifeResearch) {
    add(row.source, row.name);
    if (row.photo?.observation) add('https://www.inaturalist.org/observations/'+row.photo.observation, row.name+' · '+row.photo.credit+' · '+row.photo.license);
  }
  const photographedModels = new Set([...vehicleModels,...vehicleResearch.map(row=>row[0])]);
  for(const model of photographedModels){
    for(const photo of vehiclePhotoChoices(model))add(photo[5],model+' · '+photo[4]);
  }
  add('https://meowdb.com/gta6/vehicles','Vehicle records and tuning ratings');
  add('https://meowdb.com/gta6/clothes','NiaDB / MeowDB · Clothing captures and shop menus');
  add('https://meowdb.com/gta6/barbers','NiaDB / MeowDB · Hairstyle captures and salon menus');
  add(clothesSource,'Clothing menus'); add(salonSource,'Salon survey'); add(hairLucia,'Lucia’s salon options');
  const rows = [...records].map(([source, names]) => {
    const url = source.startsWith('https://') ? source : '';
    const publisher = url ? new URL(url).hostname : 'PowerPyx';
    const titles = [...names];
    return {url, publisher, titles, query:normalise([publisher,source,...titles].join(' '))};
  });
  const search = main.querySelector('#credit-query'), list = main.querySelector('#credit-list'), more = main.querySelector('#credit-more');
  let limit = 20;
  function update() {
    const query = normalise(search.value);
    const matches = rows.filter(row => row.query.includes(query));
    main.querySelector('#credit-count').textContent = matches.length + (matches.length === 1 ? ' source' : ' sources');
    list.innerHTML = matches.slice(0,limit).map(({url,publisher,titles}) => {
      const title = (query && titles.find(value => normalise(value).includes(query))) || titles[0];
      return '<li>'+(url ? credit(url,title) : esc(title))+' <small>'+esc(publisher)+'</small></li>';
    }).join('');
    more.hidden = matches.length <= limit;
  }
  search.oninput = () => { limit = 20; update(); };
  more.onclick = () => { limit += 20; update(); };
  update();
}
function renderStyleGuide() {
  main.innerHTML =
    '<div class="page-shell style-page">' +
    pageHeading(
      'ELPABLO Studios',
      'Production style guide',
      'Leonida Life components and their live states.',
    ) +
    '<div class="style-grid"><section><h2>Palette & type</h2><div class="palette">' +
    [['ink','Carbon'], ['panel','Gunmetal'], ['bone','Ivory'], ['muted','Alloy'], ['signal','Signal'], ['tide','Waypoint'], ['success','Complete'], ['focus','Focus']]
      .map(([token, label]) => '<div><i style="background:var(--ll-' + token + ')"></i>' + label + '</div>')
      .join('') +
    '</div><p class="sample-display">Barlow Condensed Bold</p><p>Inter · Follow the route into the wetlands.</p><p class="mono">IBM Plex Mono · GRID K8 · 01 / 04</p></section>' +
    '<section><h2>Postcard</h2>' +
    regionCard(findItem('region', keys)) +
    '</section>' +
    '<section><h2>Map symbols</h2><div class="symbol-list">' +
    [
      ['place', 'Named place'],
      ['waypoint', 'Active waypoint'],
      ['note', 'Personal note'],
      ['complete', 'Completed'],
      ['spoiler-lock', 'Chapter locked'],
      ['guide', 'Walkthrough'],
      ['radio', 'Radio preview'],
    ]
      .map(([glyph, label]) => '<span>' + icon(glyph) + esc(label) + '</span>')
      .join('') +
    '<span><b class="cluster-sample">3</b> Cluster</span></div><p>The aqua ring identifies the active waypoint. Selected places use signal orange.</p></section>' +
    '<section><h2>Search row & checklist</h2>' +
    resultRow(findItem('guide', 'return-check')) +
    '<ol class="steps"><li><label><input type="checkbox"><span><span class="step-title">Review the map</span>Find the first stop.</span></label></li><li><label><input type="checkbox" checked><span><span class="step-title">Save the guide</span>Stored in My Session.</span></label></li></ol></section>' +
    '<section><h2>Controls and states</h2><div class="style-controls">' +
    action('sample-toast', 'Show toast', 'primary') +
    action('sample-dialog', 'Open dialog', '') +
    '<button class="button" disabled>Disabled</button><button class="pill" aria-pressed="true">Selected</button><button class="button sample-pressed">Pressed</button>' +
    action('sample-sheet', 'Show bottom sheet', '', '', 'atlas') +
    '</div><p>Tab to see the focus ring. At narrow widths the map index becomes a draggable bottom sheet.</p>' +
    '<div class="locked-sample">' +
    icon('spoiler-lock') +
    ' Chapter locked</div>' +
    emptyState('No matches', 'Try a different title.') +
    '</section>' +
    '<section><h2>Radio and interface cues</h2><div class="style-mini">' +
    picture(currentStation().art) +
    '<span>' +
    esc(currentStation().title) +
    '<small>Radio preview</small></span>' +
    outLink(MUSIC_SOURCE, 'Hear previews on Rockstar Games') +
    '</div><p class="radio-status">Connecting…</p><p class="radio-status">Preview unavailable. Station credits.</p>' +
    '<table><thead><tr><th>Action</th><th>Kenney cue</th></tr></thead><tbody>' +
    Object.entries(cueFiles)
      .map(([name, file]) => '<tr><td>' + name + '</td><td class="mono">' + file + '.ogg</td></tr>')
      .join('') +
    '</tbody></table></section></div></div>';
}
function openUtility(kind, data = null) {
  if (!utilityDialog.open) utilityInvoker = document.activeElement;
  utilityKind = kind;
  const titles = {
    palette:'Colour scheme',typeface:'Title font',narration:'Voice studio',
    menu: 'Pause menu',
    regions: 'Pick a postcard',
    search: 'Search Leonida Life',
    spoilers: 'Spoiler settings',
    sound: 'Sound settings',
    cluster: 'Places in this area',
    import: 'Import a session',
    hd: 'HD gallery viewer',
    capture: data?.vehicleImage?'Vehicle image':'Gameplay photograph',
    lightbox: 'Gallery viewer',
    sample: 'Style preview',
    flag: 'Flag this answer',
    install: 'Install Leonida Life',
  };
  const content = {
    flag: ()=>flagPanel(data),
    install: installationHelp,
    palette:()=>appearancePanel('palette'),typeface:()=>appearancePanel('typeface'),narration:voicePanel,
    menu: pauseMenuShell,
    regions: () =>
      '<div class="postcard-grid picker-grid">' +
      regions.map(regionCard).join('') +
      '</div><p>' +
      action('all-regions', 'Fit all Leonida', '', '', 'atlas') +
      '</p>' +
      (mapChoice() ? '<div class="region-resources">' + regionResources(mapChoice()) + '</div>' : ''),
    search: () =>
      '<label class="search-box">' +
      icon('search') +
      '<input id="global-search" type="search" aria-label="Search guides, places, missions and stations" maxlength="120" placeholder="Try a car, shop, card or song…"></label>' +
      '<div id="global-results">' +
      searchHint() +
      '</div>',
    spoilers: () =>
      '<div class="settings-list"><label class="settings-row"><span>Current chapter</span><select data-field="chapter">' +
      [0, 1, 2, 3, 4, 5]
        .map(
          (chapter) =>
            '<option value="' +
            chapter +
            '" ' +
            (state.chapter === chapter ? 'selected' : '') +
            '>' +
            chapterName(chapter) +
            '</option>',
        )
        .join('') +
      '</select></label>' +
      '<label class="settings-row"><span>Hide later chapters</span><input type="checkbox" data-field="spoilers" ' +
      (state.spoilers ? 'checked' : '') +
      '></label>' +
      '<p>Revealing an individual entry keeps other chapters hidden.</p>' +
      action('clear-reveals', 'Clear individual reveals') +
      '</div>',
    sound: () =>
      '<div class="settings-list"><label class="settings-row"><span>Preview and recording volume</span><input type="range" min="0" max="1" step="0.01" data-field="radio" value="' +
      Math.min(1, Math.max(0, Number(state.audio.radio) || 0)) +
      '"></label>' +
      '<label class="settings-row"><span>Interface cue volume</span><input type="range" min="0" max="1" step="0.01" data-field="cues" value="' +
      Math.min(1, Math.max(0, Number(state.audio.cues) || 0)) +
      '"></label>' +
      '<label class="settings-row"><span>Interface sounds</span><input type="checkbox" data-field="effects" ' +
      (state.audio.effects ? 'checked' : '') +
      '></label>' +
      '<label class="settings-row"><span>Mute all audio</span><input type="checkbox" data-field="mute" ' +
      (state.audio.mute ? 'checked' : '') +
      '></label></div>',
    cluster: () => data.map((item) => resultRow(item)).join(''),
    import: () =>
      '<p>Preview then merge stops, checklist progress and notes by their stable IDs.</p><input type="file" accept="application/json,.json" data-field="import" aria-label="Choose session export">' +
      '<p id="transfer-preview" role="status"></p><button type="button" class="button primary" data-action="apply-import" disabled>Merge session</button>',
    hd: hdViewer,
    capture: () => '<p>' + esc(data.alt) + ' · ' + data.naturalWidth + ' × ' + data.naturalHeight + '</p>' +
      '<label class="capture-scale"><input type="checkbox"> View actual pixels</label>' +
      '<div class="capture-viewport" tabindex="0" aria-label="Pan enlarged photograph"><img referrerpolicy="no-referrer" src="' + esc(data.src) + '" alt="' + esc(data.alt) + '"></div>',
    lightbox: () =>
      '<div id="lightbox-art"></div><div class="light-controls">' +
      action('light-prev', 'Previous') +
      '<span id="lightbox-label"></span>' +
      action('light-next', 'Next') +
      '</div><div id="official-formats" class="official-formats"></div>',
    sample: () =>
      data || '<p>Entrances use the panel transition and return focus to the opening control.</p>',
  }[kind];
  const restoreToast = toast.parentElement === utilityDialog;
  utilityDialog.dataset.utility = kind;
  utilityDialog.innerHTML =
    '<div class="dialog-top"><h2 id="utility-title">' +
    titles[kind] +
    '</h2>' +
    closeButton('close-utility') +
    '</div><div class="utility-body">' +
    content() +
    '</div>';
  if (restoreToast) utilityDialog.append(toast);
  if (!utilityDialog.open) utilityDialog.showModal();
  if (kind==='menu' && mobileNavigation.matches && !drawerDrag?.opening) rememberDrawer();
  else if (kind==='search' && mobileNavigation.matches) rememberDrawer('search');
  utilityDialog.scrollTop = 0;
  if (kind === 'menu') mountPauseMenu();
  else if (kind === 'search') utilityDialog.querySelector('input').focus();
  else utilityDialog.querySelector('[data-action="close-utility"]').focus({ preventScroll: true });
  if (kind === 'lightbox') updateLightbox();
  if (kind === 'hd') updateHdViewer();
  if (kind === 'narration') mountVoicePanel();
}
function updateLightbox() {
  const [image, title] = gallery[galleryIndex];
  utilityDialog.querySelector('#lightbox-art').innerHTML = picture(image, title, '', false);
  utilityDialog.querySelector('#lightbox-label').textContent = title;
  const media = photoArchive[galleryIndex-featuredCount];
  const originals = (media?.originals || []).filter(([,url]) => hdPhotos.some(item => item.original === url));
  utilityDialog.querySelector('#official-formats').innerHTML = '<span>Rockstar Games · gallery photograph</span>' +
    originals.map(([label,url])=>sourceLink(url,'View full resolution · '+label,'media')).join('');
}
function closeUtility() {
  if (!utilityDialog.open) return;
  cue('back');
  utilityDialog.close();
}
function changeSpoilers() {
  resetDispatch();
  dispatchRefresh();
  save();
  if (atlas) renderAtlasPanels();
  if (route.view === 'catalog') renderCatalog();
  if (route.view === 'guides') renderGuides();
  if (route.view === 'discover' && discoveryView) discoveryDetails();
  if (route.view === 'routes')renderRouteBook();
  if (route.view === 'session') renderSession();
  if (detailDialog.open) renderDetail(route.detail);
  if (route.view === 'field') renderField();
  if (route.view === 'tonight') renderTonight();
}

const clickActions = {
  'studio-open': () => {
    closeUtility();
    showLeonidaArrival(true);
  },
  'drawer-link': link => {
    closeUtility();
    state.intro=true;
    if (link.hash.includes('/')) navigate(link.hash);
    else nav(link.hash.slice(1));
  },
  'save-plate': async (button,id)=>{
    const plate=catalogPlates.find(p=>p.id===id);
    if(!plate) return;
    button.disabled=true;
    try {
      const master=wallpaperByPlate.get(plate.id);
      const response=await fetch(master?.file || catalogPlateFile(plate));
      if(!response.ok) throw new Error();
      await saveDocument(new Blob([await response.arrayBuffer()],{type:master?'image/jpeg':'image/webp'}),plate.id+(master?'.jpg':'.webp'));
    } catch { notifyUser('Image unavailable. Reconnect and try again.'); }
    finally { button.disabled=false; }
  },
  'discovery-search': link => {
    closeUtility();
    navigate(link.hash);
  },
  nav: (_, id) => {
    closeUtility();
    if(route?.view==='welcome' && id==='discover' && document.startViewTransition && !reduced.matches){
      const root=document.documentElement;
      if(root.classList.contains('entering-atlas')) return;
      root.classList.add('entering-atlas');
      const transition=document.startViewTransition(()=>{if(route?.view==='welcome')nav(id);});
      transition.finished.finally(()=>root.classList.remove('entering-atlas'));
      return;
    }
    nav(id);
  },
  'studio-replay': () => showLeonidaArrival(true),
  skip: () => leaveWelcome(),
  'skip-content': () => main.focus(),
  explore: (button, id) => {
    closeUtility();
    selectRegion(id, button);
  },
  regions: () => openUtility('regions'),
  'all-regions': () => {
    closeUtility();
    explorePlaces();
  },
  place: (button, id) => selectPlace(id, button),
  locate: (button, id) => {
    closeUtility();
    const place = findItem('place', id);
    if (
      atlas &&
      state.map.region === place.region &&
      !(state.map.query || state.map.category !== 'All places')
    )
      return selectPlace(id, button);
    navigate(pathFor('atlas', place, place.region), false, { regionReset: true });
  },
  guide: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('guide', id), invoker);
  },
  resume: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('guide', id), invoker, { resume: true });
  },
  mission: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('mission', id), invoker);
  },
  'close-detail': () => closeDetail(),
  'close-utility': () => closeUtility(),
  menu: () => openUtility('menu'),
  search: () => openUtility('search'),
  spoilers: () => openUtility('spoilers'),
  sound: () => openUtility('sound'),
  reveal: (_, key) => {
    state.reveals = [...new Set([...state.reveals, key])];
    changeSpoilers();
  },
  'clear-reveals': () => {
    state.reveals = [];
    changeSpoilers();
    notifyUser('Cleared individual reveals.');
  },
  'zoom-in': () => zoomMap(1.32),
  'zoom-out': () => zoomMap(1 / 1.32),
  fit: () => goCamera(MAP.width / 2, MAP.height / 2, 1, true),
  recenter: () => {
    const active = byKey(state.active);
    const selection = findItem('place', state.map.selected) || (active?.type === 'place' ? active : null);
    if (!selection) return regionCamera(mapChoice(), true);
    const offset = phoneLayout() ? 105 / (fitScale() * state.map.z) : 0;
    goCamera(selection.point[0], selection.point[1] + offset, state.map.z, true);
  },
  cluster: (_, id) => clusterOpen(id),
  sheet: () => setSheet(state.map.sheet === 'expanded' ? 'peek' : 'expanded'),
  waypoint: (_, id) => {
    const place = findItem('place', id);
    const stop = addStop(place, { silent: true });
    stop.done = false;
    state.active = stop.key;
    save();
    renderAtlasSheet();
    setMapFilter();
    atlas.sheet.querySelector('[data-action="waypoint"]')?.focus({ preventScroll: true });
    notifyUser('Set active waypoint.');
  },
  add: (button, key) => {
    const inResults = route.view === 'guides' && !detailDialog.open && !utilityDialog.open;
    addStop(byKey(key));
    if (inResults)
      main
        .querySelector('[data-action="add"][data-id="' + CSS.escape(key) + '"]')
        ?.focus({ preventScroll: true });
  },
  active: (_, key) => {
    state.active = key;
    save();
    renderSession();
    notifyUser('Set active stop.');
  },
  done: (_, key) => doneStop(key),
  remove: (_, key) => removeStop(key),
  'restart-activity': (_, id) => {
    const guide = findItem('guide', id);
    if (!guide?.repeatable || readProgress(guide).first) return;
    const previous = structuredClone(recordFor(guide));
    const stop = sessionStop(guide);
    const previousDone = stop?.done;
    if (stop) stop.done = false;
    updateRecord(guide, { steps: [], runs: [...(previous.runs || []), new Date().toISOString()] });
    save();
    renderDetail(guide, true);
    notifyUser('Started another run.', () => {
      updateRecord(guide, { ...previous, runs: previous.runs || [] });
      if (stop) stop.done = previousDone;
      save();
      if (route.detail === guide) renderDetail(guide);
    });
  },
  reorder: (button, key) => {
    const visible = state.queue.filter((stop) => allowed(byKey(stop.key), state));
    moveStop(
      key,
      visible[visible.findIndex((stop) => stop.key === key) + Number(button.dataset.direction)]?.key,
    );
  },
  'guide-filter': (button, id) => {
    guideFilter = id;
    guideSearch = '';
    renderGuides();
    main.querySelector('[data-id="' + CSS.escape(id) + '"]')?.focus();
  },
  export: () => exportPlan(),
  import: () => openUtility('import'),
  'apply-import': () => {
    if (!pendingImport) return;
    try {
      mergeImport(pendingImport);
      pendingImport = null;
      closeUtility();
      renderSession();
      notifyUser('Merged session.');
    } catch (error) {
      utilityDialog.querySelector('#transfer-preview').textContent = error.message;
    }
  },
  tune: (_, id) => stationToggle(id),
  'radio-dismiss': () => {
    radioRequest++;
    clearTimeout(radioTimer);
    player.pause();
    radioPhase = 'idle';
    updateRadioUI();
  },
  mute: () => {
    state.audio.mute = !state.audio.mute;
    updateVolume();
    updateRadioUI();
    document.querySelector('.mute-button')?.focus();
  },
  'find-station': (_, id) => {
    closeUtility();
    const station = findItem('station', id);
    if (station) {
      const title = station.title.toUpperCase();
      const credit = radioCredits.find(row => row.title === title || row.title.startsWith(title + ' '));
      if (credit) dialTitle = credit.title;
    }
    if (route.view === 'radio') renderRadio();
    else nav('radio');
  },
  lightbox: (_, id) => {
    galleryIndex = Number(id);
    openUtility('lightbox');
  },
  'light-prev': () => {
    galleryIndex = (galleryIndex + gallery.length - 1) % gallery.length;
    updateLightbox();
  },
  'light-next': () => {
    galleryIndex = (galleryIndex + 1) % gallery.length;
    updateLightbox();
  },
  'sample-toast': () => notifyUser('Marked objective complete.', () => notifyUser('Restored objective.')),
  'sample-dialog': () => openUtility('sample'),
  'sample-sheet': () => {
    const place = findItem('place', 'key-lento');
    navigate(pathFor('atlas', null, place.region), false, { regionReset: true });
    selectPlace(place.id);
    setSheet('expanded');
  },
};
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  if (button instanceof HTMLAnchorElement) event.preventDefault();
  if (
    ![
      'tune',
      'skip',
      'guide',
      'mission',
      'resume',
      'explore',
      'place',
      'close-detail',
      'close-utility',
      'done',
    ].includes(button.dataset.action)
  )
    cue('click');
  clickActions[button.dataset.action]?.(button, button.dataset.id);
});
document.addEventListener('input', (event) => {
  const input = event.target;
  const field = input.dataset.field;
  if (input.id === 'guide-search') {
    guideSearch = input.value;
    renderGuideResults();
  }
  if (input.id === 'global-search')
    utilityDialog.querySelector('#global-results').innerHTML = normalise(input.value)
      ? catalogGlobal(input.value)
      : searchHint();
  if (input.id === 'map-query' || input.id === 'sheet-query') {
    state.map.query = input.value;
    for (const other of atlas.frame.querySelectorAll('input[type="search"]'))
      if (other !== input) other.value = input.value;
    setMapFilter();
  }
  if (field === 'radio' || field === 'cues') {
    state.audio[field] = Number(input.value);
    updateVolume();
  }
  if (field === 'stop-note') {
    const stop = state.queue.find((stop) => stop.key === input.dataset.id);
    if (stop) stop.note = input.value;
    save();
  }
  if (field === 'place-note') {
    state.notes[input.dataset.id] = input.value;
    save();
    paintMap();
  }
});
document.addEventListener('change', (event) => {
  const control = event.target;
  switch (control.dataset.field) {
    case 'category':
      state.map.category = control.value;
      for (const item of atlas.frame.querySelectorAll('[data-field="category"]')) item.value = control.value;
      setMapFilter();
      break;
    case 'chapter':
      state.chapter = Number(control.value);
      changeSpoilers();
      break;
    case 'spoilers':
      state.spoilers = control.checked;
      changeSpoilers();
      break;
    case 'step':
      tickStep(control);
      break;
    case 'effects':
      state.audio.effects = control.checked;
      if (!control.checked) cuePlayer?.pause();
      updateVolume();
      cue('click');
      break;
    case 'mute':
      state.audio.mute = control.checked;
      updateVolume();
      updateRadioUI();
      break;
    case 'import':
      previewImport(control);
      break;
  }
});
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!detailDialog.open) openUtility('search');
  }
  if (event.key === 'Escape' && !event.defaultPrevented && utilityDialog.open) {
    event.preventDefault();
    closeUtility();
    return;
  }
  if (event.key === 'Escape' && route.detail?.type === 'place') closeDetail();
  if (utilityDialog.open && utilityKind === 'hd' && ['ArrowLeft', 'ArrowRight'].includes(event.key) &&
      !(hdZoom && event.target.id === 'hd-stage')) {
    event.preventDefault();
    moveHd(event.key === 'ArrowLeft' ? -1 : 1);
  }
  if (utilityDialog.open && utilityKind === 'lightbox' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    clickActions[event.key === 'ArrowLeft' ? 'light-prev' : 'light-next']();
  }
});
document.addEventListener('dragstart', (event) => {
  const handle = event.target.closest('.stop-number');
  if (!handle) return;
  dragKey = handle.closest('[data-stop]').dataset.stop;
  event.dataTransfer.setData('text/plain', dragKey);
  event.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (event) => {
  if (dragKey && event.target.closest('[data-stop]')) event.preventDefault();
});
document.addEventListener('drop', (event) => {
  const row = event.target.closest('[data-stop]');
  if (dragKey && row) {
    event.preventDefault();
    moveStop(dragKey, row.dataset.stop);
    dragKey = '';
  }
});
document.addEventListener('dragend', () => {
  dragKey = '';
});
for (const dialog of [detailDialog, utilityDialog])
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      if (dialog === detailDialog) closeDetail();
      else closeUtility();
    }
  });
Object.assign(clickActions,editionActions,tripActions,museumActions,dispatchActions,flagActions,hdActions,phoneActions);
function startCompanion() {
  initialise();
  initEdition();
  restoreMobileDrawer();
}
if (window.leonidaStartCompanion) window.leonidaStartCompanion(startCompanion);
else startCompanion();
