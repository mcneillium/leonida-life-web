let guideDraft = null,
  wardrobeCompare = '',
  fieldKind = 'All',
  fieldQuery = '',
  fieldLimit = 24,
  publicFinds = [],
  myTips = [];
const choices = (items, current) =>
  items
    .map(
      ([value, label]) =>
        '<option value="' +
        esc(value) +
        '" ' +
        (value === current ? 'selected' : '') +
        '>' +
        esc(label) +
        '</option>',
    )
    .join('');
const namedView = (view, label, style = '') => action('nav', label, style, view);
function pilotActions(place) {
  if (!['key-lento', 'vice-beach', shop.id].includes(place.id)) return '';
  const look = state.looks.find((l) => l.id === state.activeLook);
  const next = look?.pieces
    .map(wardrobeItem)
    .find((i) => !state.owned.includes(i.id) && locations[i.store].area.id === place.id);
  return (
    '<div class="field-inset">' +
    kicker(next ? look.character + ' · ' + look.name : 'KEYS TO VICE CITY') +
    (next
      ? '<strong>' +
        esc(next.title) +
        '</strong><p>' +
        esc(next.colour + ' · ' + locations[next.store].title + ' · ' + next.menu) +
        '</p>'
      : place.id === shop.id
        ? '<strong>Glass entrance · left of the display</strong><p>Swimwear is upstairs. Check the mannequin window as you approach.</p>'
        : '<strong>Plan a look for the coast</strong>') +
    action(
      'entry',
      place.id === 'key-lento' ? 'Barnacle Beauties' : 'De’Luge storefront',
      'quiet',
      place.id === 'key-lento' ? 'shop-barnacle' : 'shop-deluge',
    ) +
    (place.id === shop.id
      ? action('district-zoom', 'Zoom to street survey') + action('district-print', 'Show print map', 'quiet')
      : '') +
    namedView('wardrobe', 'Open wardrobe') +
    '</div>'
  );
}
function regionMapFiles(id) {
  const bounds = {
    'leonida-keys': [0, 4900, 5379, 7504],
    'vice-city': [2350, 2000, 5379, 5400],
    'port-gellhorn': [0, 1400, 2700, 4500],
    grassrivers: [0, 3450, 4050, 6250],
    ambrosia: [1250, 1000, 4450, 3600],
    'mount-kalaga-national-park': [300, 0, 5050, 2600],
  }[id];
  if (!bounds) return [];
  const files = [];
  for (let y = Math.floor(bounds[1] / 768); y < Math.ceil(bounds[3] / 768); y++)
    for (let x = Math.floor(bounds[0] / 768); x < Math.ceil(bounds[2] / 768); x++)
      for (const tier of ['tiles', 'tiles-half']) files.push(ASSETS + tier + '/' + x + '-' + y + '.webp');
  return files;
}
async function downloadPack(id) {
  const region = findItem('region', id);
  if(!region)return;
  const files=regionMapFiles(id);
  const worker=await offlineWorker();
  const channel = new MessageChannel();
  const result = new Promise((resolve, reject) => {
    channel.port1.onmessage = (e) => (e.data.ok ? resolve(e.data) : reject(Error(e.data.error)));
  });
  worker.postMessage({ type: 'region-pack', files }, [channel.port2]);
  try { await result; } finally { channel.port1.close(); }
  notifyUser(region.title + ' map saved for offline zoom.');
}
function regionalExtras(region) {
  return (
    '<div class="regional-extras">' +
    (region.id === 'vice-city' ? action('locate', 'De’Luge Swimwear', 'quiet', shop.id) : '') +
    publicFinds
      .filter((f) => f.region === region.id)
      .map((f) => '<p>' + esc(f.public_note) + '</p>')
      .join('') +
    action(
      'follow-region',
      state.followed.includes(region.id) ? 'Unfollow region' : 'Follow region',
      'quiet',
      region.id,
    ) +
    (canInstallWeb ? action('pack', 'Download regional map', 'quiet', region.id) : '') +
    '</div>'
  );
}
function paintSurvey({ scale }) {
  const node = atlas.frame.querySelector('.survey-layer');
  const show =
    scale > 0.42 &&
    state.map.survey !== false &&
    (!state.map.region || state.map.region === 'vice-city') &&
    Math.abs(state.map.x - 4742) < 850 &&
    Math.abs(state.map.y - 3737) < 650;
  if (node.dataset.visible === String(show)) return;
  node.dataset.visible = String(show);
  atlas.lastPercent = null;
  atlas.surveyVisible = show;
  // Three control points shared by the street reference and publisher poster.
  // The outline gives block-level uncertainty; the street view identifies the door.
  node.innerHTML = show
    ? '<img alt="" class="survey-art" src="' +
      ASSETS +
      'ocean-beach-survey.svg" style="position:absolute;left:4413px;top:3590px;width:534px;height:296px;max-width:none">'
    : '';
}
function districtCamera() {
  const z = phoneLayout() ? 32 : 29,
    scale = fitScale() * z;
  const frame = atlas.viewport.getBoundingClientRect(),
    sheet = atlas.sheet.getBoundingClientRect();
  const px = phoneLayout() ? frame.width * 0.5 : (frame.width - sheet.width) * 0.56;
  const py = phoneLayout() ? Math.max(118, (sheet.top - frame.top) * 0.55) : frame.height * 0.47;
  goCamera(
    shop.point[0] + (frame.width / 2 - px) / scale,
    shop.point[1] + (frame.height / 2 - py) / scale,
    z,
    true,
  );
}
function sessionDoorways() {
  const look = state.looks.find((l) => l.id === state.activeLook);
  return (
    '<div class="studio-strip">' +
    namedView('friends', 'Friends') +
    namedView('routes', 'Route book') +
    namedView('tonight', 'Tonight in Leonida') +
    '<a class="button" href="#app/second">Second Screen</a>' +
    namedView('wardrobe', look ? 'Resume ' + look.name : 'Build a look') +
    namedView('profiles', activeProfile()?.name || 'Profiles') +
    '</div>'
  );
}
function hero(eyebrow, title, summary, image) {
  return (
    '<header class="edition-hero"><img alt="" src="' +
    esc(image) +
    '"><div>' +
    kicker(eyebrow) +
    '<h1>' +
    esc(title) +
    '</h1><p>' +
    esc(summary) +
    '</p></div></header>'
  );
}
function newLook(character) {
  const pieces = [];
  const starter =
    character === 'Jason'
      ? ['Top', 'Bottom', 'Eyewear', 'Footwear', 'Hair']
      : ['Dress', 'Headwear', 'Eyewear', 'Footwear', 'Hair'];
  for (const slot of starter) {
    const item = garments.find((i) => i.character === character && i.slot === slot);
    if (item) pieces.push(item.id);
  }
  return {
    id: uid(),
    character,
    name: character === 'Jason' ? 'Ocean Beach linen' : 'Ocean Beach crochet',
    pieces,
  };
}
function draft() {
  if (!guideDraft)
    guideDraft = structuredClone(state.looks.find((l) => l.id === state.activeLook) || newLook('Jason'));
  return guideDraft;
}
const dollars = (n) => '$' + n.toLocaleString('en-US');
function renderWardrobe() {
  const look = draft(),
    items = garments.filter((g) => g.character === look.character);
  const selected = look.pieces.map(wardrobeItem).filter(Boolean);
  const missing = selected.filter((g) => !state.owned.includes(g.id));
  const other = state.looks.find((l) => l.id === wardrobeCompare);
  const wishlist = [...new Set(state.looks.flatMap((l) => l.pieces))].filter(
    (id) => !state.owned.includes(id),
  );
  main.innerHTML =
    '<div class="page-shell field-page">' +
    hero(
      'CHARACTER STUDIO',
      'The wardrobe',
      'Build a look in the Keys and Ocean Beach. Take the shopping list into the game.',
      ASSETS + (look.character === 'Jason' ? 'jason-duval' : 'lucia-caminos') + '.webp',
    ) +
    '<nav class="shop-browse" aria-label="Shopping catalog"><a href="#catalog/group/Clothes">Shop clothes</a><a href="#catalog/group/Hairstyles">Shop hairstyles</a></nav>'+
    '<div class="studio-layout"><section class="edition-panel"><div class="section-line"><h2>Fitting room</h2>' +
    action('new-look', 'New look', 'compact') +
    '</div><div class="form-grid"><label>Character<select id="look-character">' +
    choices(
      ['Jason', 'Lucia'].map((x) => [x, x]),
      look.character,
    ) +
    '</select></label><label>Look name<input id="look-name" maxlength="60" value="' +
    esc(look.name) +
    '"></label></div>' +
    [...new Set(items.map((g) => g.slot))]
      .map((slot) => {
        const rows = items.filter((g) => g.slot === slot),
          piece = selected.find((i) => i.slot === slot);
        return (
          '<div class="wardrobe-row"><label>' +
          esc(slot) +
          '<select data-slot="' +
          esc(slot) +
          '">' +
          choices(
            [['', 'Leave unchanged'], ...rows.map((g) => [g.id, g.title + ' · ' + g.colour])],
            piece?.id || '',
          ) +
          '</select></label>' +
          (piece
            ? '<label class="own-piece"><input type="checkbox" data-owned="' +
              piece.id +
              '" ' +
              (state.owned.includes(piece.id) ? 'checked' : '') +
              '>' +
              (slot === 'Hair' ? 'Applied' : 'Owned') +
              '</label><small>' +
              esc(locations[piece.store].title) +
              ' · ' +
              esc(piece.menu) +
              ' · ' +
              (piece.price === null ? 'Price unconfirmed' : dollars(piece.price)) +
              '</small>'
            : '') +
          '</div>'
        );
      })
      .join('') +
    '</section><aside class="edition-panel receipt">' +
    kicker('SHOPPING LIST') +
    '<h2>' +
    esc(look.name || 'Untitled look') +
    '</h2><p>' +
    missing.length +
    ' remaining · ' +
    dollars(missing.reduce((n, g) => n + (g.price || 0), 0)) +
    ' known subtotal' +
    (missing.some((g) => g.price === null) ? ' + unpriced items' : '') +
    '</p>' +
    [...new Set(missing.map((g) => g.store))]
      .map(
        (id) =>
          '<div class="receipt-store"><strong>' +
          esc(locations[id].title) +
          '</strong><ul>' +
          missing
            .filter((g) => g.store === id)
            .map((g) => '<li>' + esc(g.title) + ' <small>' + esc(g.colour) + '</small></li>')
            .join('') +
          '</ul>' +
          action('entry', 'Find this shop', 'quiet', 'shop-' + id) +
          '</div>',
      )
      .join('') +
    '<div class="studio-strip">' +
    action('save-look', 'Save look', 'primary') +
    action('queue-look', 'Plan shopping stops') +
    '</div><p class="fine">Prices observed in store menus can vary with discounts. Character portraits show the protagonist.</p>' +
    '</aside></div>' +
    shoppingMapDirectory() +
    '<section class="edition-panel"><h2>My looks</h2><p>My collection · ' +
    state.owned.length +
    ' owned or applied. My wishlist · ' +
    wishlist.length +
    ' missing pieces in saved looks.</p>' +
    (state.looks.length
      ? '<div class="studio-strip">' +
        state.looks.map((l) => action('load-look', l.name, '', l.id)).join('') +
        '</div><label>Compare with<select id="compare-look">' +
        choices(
          [
            ['', 'Choose a saved look'],
            ...state.looks.filter((l) => l.id !== look.id).map((l) => [l.id, l.name]),
          ],
          wardrobeCompare,
        ) +
        '</select></label>'
      : '<p>Save a look to reopen it or compare its pieces.</p>') +
    (other
      ? '<h3>' +
        esc(other.name) +
        '</h3><ul>' +
        other.pieces
          .map(wardrobeItem)
          .filter(Boolean)
          .map(
            (g) =>
              '<li>' +
              esc(g.slot + ' · ' + g.title + ' · ' + g.colour) +
              (look.pieces.includes(g.id) ? ' · shared' : '') +
              '</li>',
          )
          .join('') +
        '</ul>'
      : '') +
    '</section></div>';
}
function persistLook() {
  const look = structuredClone(draft());
  look.name = look.name.trim() || look.character + '’s look';
  const existing = state.looks.findIndex((l) => l.id === look.id);
  // An import takes at most lookLimit saved looks (profiles.js), so the app does not save more (SECFIX27-13).
  if (existing < 0 && state.looks.length >= lookLimit)
    throw Error('This playthrough has ' + lookLimit + ' saved looks, the most it keeps. Change one of them instead.');
  if (existing < 0) state.looks.push(look);
  else state.looks[existing] = look;
  state.activeLook = look.id;
  guideDraft = structuredClone(look);
  save();
  return look;
}
function fitPiece(piece) {
  const look = draft().character === piece.character ? draft() : newLook(piece.character);
  const blocked = new Set([piece.slot]);
  if (piece.slot === 'Dress') {
    blocked.add('Top');
    blocked.add('Bottom');
  }
  if (['Top', 'Bottom'].includes(piece.slot)) blocked.add('Dress');
  look.pieces = look.pieces.filter((id) => !blocked.has(wardrobeItem(id).slot));
  look.pieces.push(piece.id);
  guideDraft = look;
}
function queueLook() {
  const look = persistLook(),
    needed = look.pieces.map(wardrobeItem).filter((g) => !state.owned.includes(g.id));
  const stores = [...new Set(needed.map((g) => g.store))].sort(
    (a, b) => Number(locations[a].region !== keys) - Number(locations[b].region !== keys),
  );
  for (const store of stores) {
    const item = findItem('entry', 'shop-' + store),
      stop = addStop(item, { silent: true });
    stop.done = false;
  }
  state.goal = 'Finish a look';
  save();
  nav('session');
  notifyUser(needed.length ? 'Shopping stops added.' : 'Every piece is already owned.');
}
function broadcastTabs() {
  return (
    '<div class="studio-strip">' +
    ['Radio station', 'TV show', 'Official clip', 'Trailer']
      .map((k) =>
        action(
          'browse-kind',
          k === 'Radio station'
            ? 'Station directory'
            : k === 'TV show'
              ? 'Television'
              : k === 'Official clip'
                ? 'Clips'
                : 'Trailers',
          '',
          k,
        ),
      )
      .join('') +
    '</div>'
  );
}
function entryDetail(item) {
  const b = item.broadcast,
    store = locations[item.store],
    level = state.mysteries[item.id] || 0;
  const linked = state.looks.flatMap((l) => l.pieces.map(wardrobeItem).filter((g) => g.store === item.store));
  const body =
    (b?.file
      ? '<img class="source-image" src="' + esc(b.art) + '" alt=""><p>' + outLink(b.source || VIDEO_SOURCE, 'Watch on Rockstar Games') + '</p>'
      : '') +
    (b?.watch ? sourceLink(b.watch, 'Watch film', 'media') : '') +
    (item.garment
      ? '<div class="studio-strip">' +
        action('try-piece', 'Try in wardrobe', 'primary', item.garment) +
        action('entry', 'Where to buy', '', 'shop-' + wardrobeItem(item.garment).store) +
        '</div>'
      : '') +
    (item.preview ? action('tune', 'Play preview', 'primary', item.preview, 'play') : '') +
    (b?.hosts?.length ? '<h3>Microphone</h3><p>' + b.hosts.map(esc).join(' · ') + '</p>' : '') +
    (b?.tracks?.length
      ? '<details class="source-box"><summary>' +
        b.tracks.length +
        ' credited tracks</summary><ol>' +
        b.tracks.map((t) => '<li>' + esc(t[0]) + ' <small>' + esc(t[1]) + '</small></li>').join('') +
        '</ol></details>'
      : '') +
    (b?.cast?.length
      ? '<details class="source-box"><summary>Credited cast</summary><ul>' +
        b.cast.map((t) => '<li>' + esc(t.join(' · ')) + '</li>').join('') +
        '</ul></details>'
      : '') +
    (item.id==='vehicle-scan'?'<p><a href="#garage">Open my vehicle scan checklist</a></p>':'')+
    (item.instructions ? '<p>' + esc(item.instructions) + '</p>' : '') +
    (item.sequence ? cheatSequence(item.sequence,'ps5') + '<a href="#cheats">Open controller cheat book</a>' : '') +
    (item.tracker ? storyTracker() : '') +
    (store
      ? '<p><a class="atlas-crosslink" href="' + discoveryPinHref(store.discoveryPin) + '">Locate ' + esc(store.title) + ' on the discovery map</a></p><div class="studio-strip">' +
        action(
          'shop-map',
          store.area === shop ? 'Show storefront block' : 'Show island reference',
          'primary',
          store.area.id,
        ) +
        namedView('wardrobe', 'Open wardrobe') +
        '</div>' +
        '<details class="source-box"><summary>Surveyed inventory · ' +
        garments.filter((g) => g.store === item.store).length +
        ' variants</summary>' +
        garments
          .filter((g) => g.store === item.store)
          .map(
            (g) =>
              '<p>' +
              esc(g.character + ' · ' + g.title + ' · ' + g.colour) +
              ' ' +
              (g.price === null ? '' : dollars(g.price)) +
              ' ' +
              action('try-piece', 'Try in wardrobe', 'quiet', g.id) +
              '</p>',
          )
          .join('') +
        '</details>' +
        (linked.length
          ? '<h3>From your looks</h3>' +
            [...new Set(linked)]
              .map(
                (g) =>
                  '<label class="purchase"><input type="checkbox" data-purchase="' +
                  g.id +
                  '" ' +
                  (state.owned.includes(g.id) ? 'checked' : '') +
                  '>' +
                  esc(g.title + ' · ' + g.colour) +
                  '</label>',
              )
              .join('')
          : '')
      : '') +
    (item.mystery
      ? '<div class="field-inset">' +
        kicker(['HINT', 'NARROWED AREA', 'SOLUTION'][level] || 'HINT') +
        item.mystery
          .slice(0, level)
          .map((t) => '<p>' + esc(t) + '</p>')
          .join('') +
        (level && item.anchor ? action('shop-map', 'Show area on map', '', item.anchor) : '') +
        (level < 2 ? action('unseal', level ? 'Reveal solution' : 'Narrow the area', '', item.id) : '') +
        '</div>'
      : '');
  return (
    '<div class="dialog-top">' +
    kicker(item.category) +
    closeButton('close-detail') +
    '</div><div class="guide-body field-detail"><h2 id="detail-title">' +
    esc(item.title) +
    '</h2><p>' +
    esc(item.summary) +
    '</p>' +
    body +
    '<div class="studio-strip">' +
    action('add', sessionStop(item) ? 'In My Session' : 'Add to session', '', itemKey(item)) +
    action('favourite', state.favourites.includes(item.id) ? 'Remove favourite' : 'Favourite', '', item.id) +
    action('close-detail', atlas ? 'Back to map' : 'Back') +
    '</div><p class="fine">Checked ' +
    CHECKED +
    '</p>' +
    '</div>'
  );
}
function renderField() {
  const categories = [...new Set(collection.filter((i) => allowed(i, state)).map((i) => i.category))];
  main.innerHTML =
    '<div class="page-shell field-page">' +
    hero(
      'FIELD ENCYCLOPEDIA',
      'Inside Leonida',
      'Find a signal, follow a lead or look up a shop before you set out.',
      ASSETS + 'vice-dusk.webp',
    ) +
    '<p><a href="#database">Explore the Leonida database</a> · <a href="#garage">Vehicle compendium and scan checklist</a></p>' +
    '<div class="field-tools"><label>Search the encyclopedia<input type="search" id="field-query" placeholder="Show, song, shop or activity" value="' +
    esc(fieldQuery) +
    '"></label><label>Collection<select id="field-kind">' +
    choices(
      ['All', 'Favourites', ...categories].map((x) => [x, x]),
      fieldKind,
    ) +
    '</select></label></div><div id="field-results"></div>' +
    '<details class="edition-panel"><summary>Coverage and evidence</summary>' +
    coveragePanel() +
    '</details><section class="edition-panel"><h2>Discovery desk</h2>' +
    tipForm() +
    '</section></div>';
  renderFieldResults();
}
function renderFieldResults() {
  const q = normalise(fieldQuery),
    rows = collection.filter(
      (i) =>
        allowed(i, state) &&
        (fieldKind === 'All' ||
          (fieldKind === 'Favourites' ? state.favourites.includes(i.id) : i.category === fieldKind)) &&
        normalise([i.title, i.summary, ...i.aliases].join(' ')).includes(q),
    );
  const shelves =
    !q && fieldKind === 'All'
      ? [
          ['Shopping', 'vice-city-card.webp', 'Shop directory'],
          ['Mystery', 'grassrivers-card.webp', 'Follow a clue'],
          ['Radio station', 'flash-fm.webp', 'On the dial'],
        ]
      : [];
  const shelf = shelves.length
    ? '<div class="field-shelves">' +
      shelves
        .map(
          ([category, image, label]) =>
            '<button type="button" data-action="browse-kind" data-id="' +
            esc(category) +
            '">' +
            picture(ASSETS + image) +
            '<span>' +
            esc(label) +
            '</span></button>',
        )
        .join('') +
      '</div>'
    : '';
  document.querySelector('#field-results').innerHTML =
    shelf +
    (fieldKind === 'Shopping' && !q ? shoppingMapDirectory() : q ? discoverySearchLink(fieldQuery) : '') +
    '<p class="fine">' +
    rows.length +
    ' entries</p>' +
    rows
      .slice(0, fieldLimit)
      .map((i) => resultRow(i))
      .join('') +
    (rows.length > fieldLimit ? action('field-more', 'Show more entries') : '');
}
function coveragePanel() {
  return (
    '<dl class="counts">' +
    [
      ['Local walkthroughs', companionGuides.filter((i) => allowed(i, state)).length],
      ['Map labels', places.filter((p) => !p.precision).length],
      ['Storefront blocks', places.filter((p) => p.precision === 'block').length],
      ['Sampled store inventories', Object.keys(locations).length],
      ['Wardrobe variants', garments.length],
      ['Broadcast credit entries', broadcastCredits.filter((b) => !b.art).length],
      ['Local video clips', broadcastCredits.filter((b) => b.file).length],
      ['Bundled station previews', stations.length],
    ]
      .map(([l, n]) => '<div><dt>' + l + '</dt><dd>' + n + '</dd></div>')
      .join('') +
    '</dl>'
  );
}
document.addEventListener('click', event => {
  const preset = event.target.closest('[data-night-time]');
  const minutes = document.getElementById('night-minutes');
  if (!preset || !minutes) return;
  minutes.value = preset.dataset.nightTime;
  minutes.dispatchEvent(new Event('change', {bubbles:true}));
  main.querySelector('[data-night-time="'+preset.dataset.nightTime+'"]')?.focus({preventScroll:true});
});
function tonightSuggestions() {
  const look = state.looks.find((l) => l.id === state.activeLook);
  const candidates = state.queue
    .filter((s) => !s.done && allowed(byKey(s.key), state))
    .map((s) => byKey(s.key));
  if (state.goal === 'Finish a look' && look)
    for (const g of look.pieces.map(wardrobeItem).filter((i) => !state.owned.includes(i.id)))
      candidates.unshift(findItem('entry', 'shop-' + g.store));
  if (state.goal === 'Find a mystery')
    candidates.unshift(
      ...collection.filter((i) => i.mystery && allowed(i, state) && (state.mysteries[i.id] || 0) < 2),
    );
  if (state.goal === 'Explore')
    candidates.push(
      ...companionGuides.filter(
        (i) =>
          allowed(i, state) &&
          i.region === (state.map.region || state.identity.region || keys) &&
          readProgress(i).first,
      ),
    );
  let goalGuides;
  if (state.goal === 'Continue the story') {
    goalGuides = missions.filter(mission => missionEvidence[mission.source]?.kind === 'Story mission')
      .map(mission => findItem('guide', mission.guide));
  } else if (state.goal === 'Work towards 100%') {
    goalGuides = completionGroups.map(group => findItem('guide', group.guide));
  } else if (state.goal === 'Money') {
    goalGuides = companionGuides.filter(guide => /\b(?:cash|money|savings|income|earn|payouts?)\b/i.test(guide.title));
  }
  const pool = (goalGuides || candidates).filter(item => item && allowed(item, state) &&
    (!goalGuides || (readProgress(item).first && !sessionStop(item)?.done)));
  const limit = Math.max(1, Math.min(12, Math.floor((Number(state.minutes) || 30) / 15)));
  const list = [...new Set(pool)].slice(0, limit);
  return {list, focused:Boolean(goalGuides)};
}
function paintTonightSuggestions() {
  const {list, focused} = tonightSuggestions();
  const rows = document.getElementById('night-suggestions');
  if (!list.length) {
    rows.textContent = focused ? 'No unfinished guides for this goal at your current spoiler setting.' : 'No matching stops yet. Save a look or add a guide.';
    return;
  }
  if (!rows.children.length) rows.textContent = '';
  // Keep existing buttons attached when a custom budget commits on blur. The user may be tapping a stop at that moment.
  for (const [index, item] of list.entries()) {
    const key = itemKey(item);
    const saved = sessionStop(item);
    if (rows.children[index]?.dataset.nightKey !== key) {
      while (rows.children.length > index) rows.lastElementChild.remove();
      rows.insertAdjacentHTML('beforeend', '<div class="night-stop" data-night-key="'+esc(key)+'">'+resultRow(item)+
        '<small></small>'+action('add', 'Add stop', 'quiet', key)+'</div>');
    }
    const row = rows.children[index];
    row.querySelector(':scope > small').textContent = item.store ? 'A shop for your look or shopping queue.' : item.mystery ? 'An unfinished discovery.' :
      saved ? 'Saved in your session.' : focused ? 'Suggested for your goal.' : 'A guide in your selected region.';
    row.querySelector(':scope > [data-action=add]').textContent = saved ? 'In My Session' : 'Add stop';
  }
  while (rows.children.length > list.length) rows.lastElementChild.remove();
}
function renderTonight() {
  main.innerHTML =
    '<div class="page-shell field-page">' +
    hero(
      'MY SESSION',
      'Tonight in Leonida',
      'Choose a goal and how much time you have. Edit the stops in My Session.',
      ASSETS + 'keys-flight.webp',
    ) +
    '<section class="edition-panel"><div class="form-grid"><label>Goal<select id="night-goal">' +
    choices(
      ['Explore', 'Continue the story', 'Work towards 100%', 'Money', 'Finish a look', 'Find a mystery', 'My queue'].map((x) => [x, x]),
      state.goal,
    ) +
    '</select></label><label>Time budget (minutes)<input id="night-minutes" type="number" inputmode="numeric" min="5" max="180" step="1" value="'+esc(String(state.minutes))+'"></label></div>' +
    '<div class="studio-strip" role="group" aria-label="Time presets">'+[15, 30, 60].map(n =>
      '<button type="button" class="button'+(n === state.minutes ? ' primary' : '')+'" data-night-time="'+n+
      '" aria-pressed="'+(n === state.minutes)+'">'+n+' min</button>').join('')+'</div>'+
    '<p class="fine">Allow one suggestion per 15 minutes, with one for a shorter session. Travel and task times are unmeasured.</p>' +
    '<div id="night-suggestions"></div>' +
    namedView('session', 'Open My Session', 'primary') +
    '</section>' +
    '<section class="edition-panel"><h2>Field journal</h2>' +
    ([...state.journal]
      .reverse()
      .filter((j) => allowed(byKey(j.key), state))
      .map(
        (j) =>
          '<p><time>' +
          esc(new Date(j.date).toLocaleDateString('en-GB')) +
          '</time> · ' +
          esc(byKey(j.key).title) +
          '</p>',
      )
      .join('') || '<p>Finish a session stop to record your outing.</p>') +
    (state.followed.length
      ? '<h3>From your regions</h3>' +
        state.followed
          .map((id) => {
            const r = findItem('region', id);
            return r
              ? '<p>' +
                  esc(r.title) +
                  ' · ' +
                  places.filter((p) => p.region === id).length +
                  ' atlas places in the ' +
                  fieldRevisions.story +
                  ' edition.</p>'
              : '';
          })
          .join('')
      : '') +
    '</section></div>';
  paintTonightSuggestions();
}
function storyTracker() {
  const complete = milestones.filter(([label, max]) => (state.milestones[slug(label)] || 0) >= max).length;
  return (
    '<p><a class="button" href="#app/trophies" data-action="drawer-link">Open Trophies</a></p><p id="story-count">' +
    complete +
    ' of ' +
    milestones.length +
    ' requirements met</p><div class="story-grid">' +
    milestones
      .map(([label, max]) => {
        const id = slug(label);
        return (
          '<label>' +
          esc(label) +
          ' <small>target ' +
          max.toLocaleString('en-GB') +
          '</small><input type="number" min="0" max="' +
          max +
          '" data-count="' +
          id +
          '" value="' +
          (Number(state.milestones[id]) || 0) +
          '"></label>'
        );
      })
      .join('') +
    '</div>'
  );
}
function tipForm() {
  const publicList = publicFinds
    .map((f) => '<p>' + esc(findItem('region', f.region)?.title) + ' · ' + esc(f.public_note) + '</p>')
    .join('');
  if (!account)
    return (
      publicList +
      '<p>Sign in to send private evidence for studio review.</p>' +
      namedView('profiles', 'Open profiles')
    );
  return (
    publicList +
    '<form id="tip-form" class="field-form"><label>Discovery<input name="title" required maxlength="100"></label><label>Region<select name="region">' +
    choices(
      regions.map((r) => [r.id, r.title]),
      state.map.region,
    ) +
    '</select></label><div class="form-grid"><label>Platform<select name="platform"><option>PS5</option><option>Xbox Series X|S</option></select></label><label>Game build<input name="build" required maxlength="70"></label></div><label>Evidence and location<textarea name="evidence" minlength="5" maxlength="1500" required></textarea></label><button class="button primary">Send for review</button></form>' +
    myTips.map((t) => '<p>' + esc(t.title) + ' · ' + esc(t.status) + '</p>').join('')
  );
}
function renderProfiles() {
  const profile = activeProfile(),
    picks = roster();
  main.innerHTML =
    '<div class="page-shell field-page">' +
    hero(
      'PLAYER FILE',
      'Your playthroughs',
      'Keep a separate map, wardrobe and checklist for each story.',
      ASSETS + 'vice-dusk-small.webp',
    ) +
    '<nav class="shop-browse" aria-label="Shopping catalog"><a href="#catalog/group/Clothes">Shop clothes</a><a href="#catalog/group/Hairstyles">Shop hairstyles</a></nav>'+
    '<div class="studio-layout"><section class="edition-panel"><h2>' +
    esc(profile?.name || 'My story') +
    '</h2><label>Current playthrough<select id="select-profile">' +
    choices(
      picks.map((p) => [p.id, p.name]),
      profile?.id,
    ) +
    '</select></label><form id="profile-form" class="field-form"><label>New playthrough<input name="name" required maxlength="60" placeholder="Playthrough name"></label><button class="button">Create playthrough</button></form>' +
    '<div class="character-file">' +
    kicker('PRIVATE CHARACTER CARD') +
    '<label>Character card name<input id="card-name" maxlength="60" placeholder="Name your character" value="' +
    esc(state.identity.name) +
    '"></label><label>Home region<select id="card-region">' +
    choices(
      regions.map((r) => [r.id, r.title]),
      state.identity.region,
    ) +
    '</select></label><p>' +
    esc(state.looks.find((l) => l.id === state.activeLook)?.name || 'Choose a look in the wardrobe') +
    '</p></div>' +
    '<div class="studio-strip">' +
    namedView('wardrobe', 'My wardrobe') +
    namedView('tonight', 'Plan tonight') +
    '</div><h3>Transfer a playthrough</h3>' +
    action('export-profile', 'Export this playthrough') +
    '<label>Import a copy<input id="profile-file" type="file" accept=".json"></label><div id="profile-preview"></div></section>' +
    '<aside class="edition-panel"><h2>Account</h2>' +
    (account
      ? '<p>' +
        esc(account.email) +
        '</p><div class="studio-strip">' +
        action('sync', 'Sync now', 'primary') +
        action('signout', 'Sign out here') +
        action('adopt-guest', 'Copy guest playthrough') +
        '</div><details><summary>Delete account</summary><label>Confirm your email<input id="delete-confirm" type="email"></label>' +
        action('delete-account', 'Delete account and synced saves') +
        '</details>'
      : isHosted
        ? '<form class="field-form" id="auth-form"><label>Email address<input id="auth-email" type="email" required autocomplete="email" value="' +
          esc(verifyingEmail) +
          '"></label>' +
          (verifyingEmail
            ? '<label>Sign-in code<input id="auth-code" required autocomplete="one-time-code" inputmode="numeric"></label><label class="purchase"><input id="trusted" type="checkbox">Stay signed in on this device</label>'
            : '') +
          '<button class="button primary">' +
          (verifyingEmail ? 'Verify code' : 'Send sign-in code') +
          '</button></form>' +
          (verifyingEmail
            ? sourceLink('http://127.0.0.1:48763', 'Open local test inbox', 'inbox') +
              ' ' +
              action('reset-code', 'Change email')
            : '')
        : canInstallWeb || packagedAndroid ? '<p>This edition saves playthroughs on this device. Export a playthrough or route postcard to take it to another device.</p>' : '<p>Open <strong>Launch Leonida Life Studio.cmd</strong> for private accounts and sync. Transfer your current file save with Export this playthrough.</p>') +
    '<p class="fine" id="sync-status" role="status">' +
    esc(syncStatus) +
    '</p></aside></div></div>';
}
const editionActions = {
  'field-more': () => {
    fieldLimit += 24;
    renderFieldResults();
  },
  'try-piece': (_, id) => {
    fitPiece(wardrobeItem(id));
    if (route.view === 'wardrobe') {
      navigate('#wardrobe');
      renderWardrobe();
    } else nav('wardrobe');
  },
  entry: (btn, id) => {
    const target = utilityDialog.open ? utilityInvoker : btn;
    closeUtility();
    showDetail(findItem('entry', id), target);
  },
  'shop-map': (_, id) => {
    closeUtility();
    const place = findItem('place', id);
    navigate(pathFor('atlas', place, place.region), false, { regionReset: true });
    if (id === shop.id) districtCamera();
  },
  'district-zoom': () => {
    state.map.survey = true;
    districtCamera();
    renderAtlasSheet();
  },
  'district-print': () => {
    state.map.survey = false;
    paintMap();
    save();
    renderAtlasSheet();
  },
  'browse-kind': (_, id) => {
    fieldKind = id;
    fieldQuery = '';
    fieldLimit = 24;
    nav('field');
    if (route.view === 'field') renderField();
  },
  'new-look': () => {
    guideDraft = newLook(draft().character);
    wardrobeCompare = '';
    renderWardrobe();
  },
  'load-look': (_, id) => {
    guideDraft = structuredClone(state.looks.find((l) => l.id === id));
    state.activeLook = id;
    wardrobeCompare = '';
    save();
    renderWardrobe();
  },
  'save-look': () =>
    guarded(() => {
      persistLook();
      renderWardrobe();
      notifyUser('Look saved.');
    }),
  'queue-look': () => guarded(queueLook),
  unseal: (_, id) => {
    state.mysteries[id] = Math.min(2, (state.mysteries[id] || 0) + 1);
    save();
    renderDetail(findItem('entry', id));
  },
  favourite: (_, id) => {
    state.favourites = state.favourites.includes(id)
      ? state.favourites.filter((x) => x !== id)
      : [...state.favourites, id];
    save();
    renderDetail(findItem('entry', id));
    if (route.view === 'field') renderFieldResults();
  },
  sync: () => guarded(syncAccount, true),
  signout: () => guarded(() => leaveAccount(), true),
  'delete-account': () => guarded(() => leaveAccount(true), true),
  'reset-code': () => {
    verifyingEmail = '';
    renderProfiles();
  },
  // A guest save the import refuses, or one that does not fit, is said in the notice like any other refusal (SECFIX27-13).
  'adopt-guest': () =>
    guarded(() => {
      const ps = localJSON(accountKey('profiles', 'guest'), [defaultProfile]),
        selected = localStorage.getItem(accountKey('selected', 'guest'));
      const p = ps.find((x) => x.id === selected) || ps[0];
      try {
        newProfile(p.name + ' · guest copy', validatePlaythrough(localJSON(p.key, freshState())));
      } catch (error) {
        throw Error(error instanceof SyntaxError ? 'The guest playthrough could not be read.' : storageErrorText(error));
      }
    }),
  'export-profile': downloadProfile,
  // A file that does not fit in the browser's storage is refused by newProfile(), which leaves nothing behind; the
  // player is told why (SECFIX27-07).
  'apply-profile': () =>
    guarded(() => {
      if (!profileImport) return;
      try {
        newProfile(profileImport.name, profileImport.save);
      } catch (error) {
        throw Error(importProblem(storageErrorText(error)));
      }
    }),
  pack: (_, id) => guarded(() => downloadPack(id)),
  'follow-region': (_, id) => {
    state.followed = state.followed.includes(id)
      ? state.followed.filter((i) => i !== id)
      : [...state.followed, id];
    save();
    if (atlas) renderAtlasPanels();
    if (utilityDialog.open) openUtility('regions');
  },
};
// `account` is true only for the account's own actions: their errors also go beside "Account" (#sync-status), where any
// other error would read as an account problem (QA-B2-2).
async function guarded(task, account = false) {
  try {
    await task();
  } catch (err) {
    if (account) syncMessage(err.message);
    notifyUser(err.message);
  }
}
// Why a playthrough file was refused, said beside the import as well as in the notice, which goes after a few seconds
// (SECFIX27-07, QA-B2-3). Set as text, never as markup. Gives the text back for the notice.
function importProblem(text) {
  const said = document.querySelector('#profile-preview');
  if (said) {
    const line = said.querySelector('.profile-import-problem') || said.appendChild(document.createElement('p'));
    line.className = 'profile-import-problem';
    line.setAttribute('role', 'alert');
    line.textContent = text;
  }
  return text;
}
function initEdition() {
  const cachedOwner = isHosted ? localStorage.getItem('leonida-device-owner') : null;
  owner =
    cachedOwner &&
    (sessionStorage.getItem('leonida-unlocked-' + cachedOwner) ||
      localStorage.getItem('leonida-trusted-owner') === cachedOwner)
      ? cachedOwner
      : 'guest';
  document.addEventListener('life-saved', scheduleSync);
  if (isHosted) {
    const reconnect = () =>
      api('me')
        .then(async (user) => {
          if (user.uid) {
            if (owner === user.uid && activeProfile()?.key === STATE_KEY) {
              account = user;
              await syncAccount();
            } else await enterAccount(user);
          } else if (owner !== 'guest') {
            account = null;
            myTips = [];
            owner = 'guest';
            localStorage.removeItem('leonida-device-owner');
            localStorage.removeItem('leonida-trusted-owner');
            activateProfile(roster()[0]);
          }
          if (route.view === 'profiles') renderProfiles();
          publicFinds = await api('discoveries');
          if (account) myTips = await api('tips');
          if (route.view === 'field') renderField();
          if (atlas) renderAtlasPanels();
        })
        .catch(() => {
          syncMessage('Offline · device copy');
        });
    reconnect();
    addEventListener('online', () => (account ? scheduleSync() : reconnect()));
    addEventListener('storage', (event) => {
      if (event.key === 'leonida-device-owner' && event.newValue !== owner) location.reload();
    });
    addEventListener('focus', scheduleSync);
  }
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'field-query') {
    fieldQuery = e.target.value;
    fieldLimit = 24;
    renderFieldResults();
  }
  if (e.target.id === 'look-name') draft().name = e.target.value;
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'card-name' || el.id === 'card-region') {
    state.identity = {
      name: document.querySelector('#card-name').value.trim(),
      region: document.querySelector('#card-region').value,
    };
    save();
  }
  if (el.dataset.count) {
    state.milestones[el.dataset.count] = clamp(Math.floor(Number(el.value) || 0), 0, Number(el.max));
    el.value = state.milestones[el.dataset.count];
    save();
    document.querySelector('#story-count').textContent =
      milestones.filter(([label, max]) => (state.milestones[slug(label)] || 0) >= max).length +
      ' of ' +
      milestones.length +
      ' requirements met';
  }
  if (el.id === 'look-character') {
    guideDraft = newLook(el.value);
    wardrobeCompare = '';
    renderWardrobe();
    document.querySelector('#look-character').focus({ preventScroll: true });
  }
  if (el.dataset.slot) {
    const l = draft();
    if (el.value) fitPiece(wardrobeItem(el.value));
    else l.pieces = l.pieces.filter((id) => wardrobeItem(id).slot !== el.dataset.slot);
    renderWardrobe();
    main.querySelector('[data-slot="' + CSS.escape(el.dataset.slot) + '"]').focus({ preventScroll: true });
  }
  if (el.dataset.owned || el.dataset.purchase) {
    const id = el.dataset.owned || el.dataset.purchase,
      item = wardrobeItem(id);
    state.owned = state.owned.filter((x) => {
      const g = wardrobeItem(x);
      return (
        x !== id &&
        !(
          el.checked &&
          ['Hair', 'Facial hair'].includes(item.slot) &&
          g.slot === item.slot &&
          g.character === item.character
        )
      );
    });
    if (el.checked) state.owned.push(id);
    const shopping=garmentStyles.get(id);
    if(shopping) state.styleChecklist[styleProgressKey(shopping,item.character)]=el.checked;
    save();
    if (el.dataset.owned) {
      renderWardrobe();
      main.querySelector('[data-owned="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
    }
  }
  if (el.id === 'compare-look') {
    wardrobeCompare = el.value;
    renderWardrobe();
  }
  if (el.id === 'field-kind') {
    fieldKind = el.value;
    fieldLimit = 24;
    renderFieldResults();
  }
  if (el.id === 'select-profile') activateProfile(roster().find((p) => p.id === el.value));
  if (el.id === 'night-goal' || el.id === 'night-minutes') {
    const minutes = document.querySelector('#night-minutes');
    if (!minutes.value || !minutes.checkValidity()) {
      minutes.value = String(state.minutes);
      notifyUser('Choose a whole number from 5 to 180 minutes.');
      return;
    }
    const previous = {goal:state.goal, minutes:state.minutes};
    state.goal = document.querySelector('#night-goal').value;
    state.minutes = minutes.valueAsNumber;
    if (!save()) {
      Object.assign(state, previous);
      notifyUser('Could not save this plan on this device.');
    }
    minutes.value = String(state.minutes);
    document.getElementById('night-goal').value = state.goal;
    for (const preset of main.querySelectorAll('[data-night-time]')) {
      const selected = Number(preset.dataset.nightTime) === state.minutes;
      preset.classList.toggle('primary', selected);
      preset.setAttribute('aria-pressed', String(selected));
    }
    paintTonightSuggestions();
  }
  if (el.id === 'profile-file')
    guarded(async () => {
      profileImport = null;
      const out = document.querySelector('#profile-preview');
      out.textContent = '';
      const file = el.files[0];
      if (!file) return;
      try {
        if (file.size > playthroughFileLimit) throw Error('Choose an export of 32 MiB or less.');
        const p = JSON.parse(await file.text());
        if (!plain(p) || p.format !== 'leonida-playthrough' || p.version !== 1)
          throw Error('Choose a playthrough export. Session exports open in My Session.');
        profileImport = {
          name: String(p.name || 'Imported story').slice(0, 60),
          save: validatePlaythrough(p.save),
        };
      } catch (error) {
        throw Error(importProblem(error instanceof SyntaxError ? 'This file could not be read as a Leonida Life export. Nothing was imported.' : error.message));
      }
      out.innerHTML =
        '<p>' +
        esc(profileImport.name) +
        ' · ' +
        profileImport.save.queue.length +
        (profileImport.save.queue.length === 1 ? ' stop · ' : ' stops · ') +
        (profileImport.save.looks || []).length +
        ((profileImport.save.looks || []).length === 1 ? ' look</p>' : ' looks</p>') +
        trimmedText(lastTrimmed).map((line) => '<p>' + esc(line) + '</p>').join('') +
        (lastPruned ? '<p>' + lastPruned.toLocaleString('en-GB') + (lastPruned === 1 ? ' thing' : ' things') +
          ' this version no longer lists will be left out.</p>' : '') +
        action('apply-profile', 'Import as a new playthrough');
    });
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!['profile-form', 'auth-form', 'tip-form'].includes(f.id)) return;
  e.preventDefault();
  guarded(async () => {
    if (f.id === 'profile-form') return newProfile(new FormData(f).get('name'));
    const submit = f.querySelector('button');
    submit.disabled = true;
    try {
      if (f.id === 'auth-form') {
        const email = document.querySelector('#auth-email').value;
        if (!verifyingEmail) {
          await api('code', { email });
          verifyingEmail = email;
          renderProfiles();
          document.querySelector('#auth-code').focus();
        } else {
          const trusted = document.querySelector('#trusted').checked;
          const user = await api('verify', {
            email,
            code: document.querySelector('#auth-code').value,
            trusted,
          });
          verifyingEmail = '';
          if (trusted) localStorage.setItem('leonida-trusted-owner', user.uid);
          sessionStorage.setItem('leonida-unlocked-' + user.uid, '1');
          await enterAccount(user);
          myTips = await api('tips');
        }
      } else {
        await api('tips', { id: uid(), ...Object.fromEntries(new FormData(f)) });
        myTips = await api('tips');
        renderField();
        notifyUser('Sent privately for studio review.');
      }
    } finally {
      submit.disabled = false;
    }
  }, f.id === 'auth-form');
});
