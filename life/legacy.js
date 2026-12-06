function museumGame() {
  return legacyGames.find((g) => g.id === state.legacy.current) || legacyGames[0];
}
function castForRelease(id) {
  return classicCast.filter(person => person.games.includes(id)).sort((a, b) => {
    const order = person => person.home === id ? (person.role.startsWith('Playable') ? 0 : 1) : 2;
    return order(a) - order(b);
  });
}
function castLink(hash, text, className = 'cast-text-link') {
  return '<a data-action="museum-link" class="' + className + '" href="' + esc(hash) + '">' + esc(text) + '</a>';
}
function castListHash(game) {
  return '#legacy/cast' + (game ? '/game/' + game.id : '');
}
function castProfileHash(person, game) {
  return '#legacy/cast/' + person.id + (game ? '/' + game.id : '');
}
function castTile(person, game, note) {
  const home = legacyGames.find(g => g.id === person.home);
  return '<a class="cast-tile" data-action="museum-link" href="' + castProfileHash(person,game) + '">' +
    '<img loading="lazy" decoding="async" src="' + esc(person.art.file) + '" alt="" width="' + person.art.width + '" height="' + person.art.height + '">' +
    '<span class="cast-tile-copy"><small>' + esc(note || home.short) + '</small><strong>' + esc(person.name) +
    '</strong></span></a>';
}
function museumCastShelf(game) {
  if (game.id === 'vi') return leonidaPeopleShelf();
  if (earlyGames.includes(game.id)) return earlyReleaseShelf(game);
  const cast = castForRelease(game.id);
  const sample = cast.length ? cast.slice(0,4) :
    ['tommy-vercetti','carl-johnson','niko-bellic','huang-lee'].map(id => classicCast.find(person => person.id === id));
  return '<section class="cast-shelf"><header><div>' +
    kicker(cast.length ? game.short : 'Across the series') + '<h2>' + (cast.length ? 'Meet the cast' : 'The classic cast') +
    '</h2></div>' + castLink(castListHash(cast.length ? game : null), cast.length ? 'Explore this cast →' : 'Browse all characters →') +
    '</header><div class="cast-grid">' + sample.map(person => castTile(person, cast.length ? game : null)).join('') + '</div></section>';
}
function castDirectory(game) {
  const releases = legacyGames.filter(g => earlyGames.includes(g.id) || classicCast.some(person => person.games.includes(g.id)));
  main.innerHTML = '<div class="museum cast-room"><header class="cast-room-header"><div>' + kicker('The GTA legacy') +
    '<h1 tabindex="-1">The classic cast</h1></div>' + castLink('#legacy/game/' + (game || museumGame()).id, 'Release archive →') +
    '</header><div class="cast-filters"><label>Find a character<input id="cast-search" type="search" placeholder="Name or nickname" autocomplete="off"></label>' +
    '<label>Release<select id="cast-release">' + choices([['','All releases'],...releases.map(g => [g.id, g.short])],game?.id || '') +
    '</select></label></div><p class="cast-count" id="cast-count" role="status"></p><div class="cast-grid" id="cast-results"></div></div>';
  filterClassicCast();
}
function filterClassicCast() {
  const game = legacyGames.find(g => g.id === document.querySelector('#cast-release').value);
  const query = normalise(document.querySelector('#cast-search').value);
  const rows = (game ? castForRelease(game.id) : classicCast).filter(person =>
    normalise([person.name, person.id.replaceAll('-',' '), ...(person.aliases || [])].join(' ')).includes(query));
  const early = (game ? earlyRoster(game.id) : earlyPeople).filter(person => normalise(person.name).includes(query));
  const count = rows.length + early.length;
  document.querySelector('#cast-count').textContent = count + (count === 1 ? ' character' : ' characters') +
    (game ? ' · ' + game.short : '');
  document.querySelector('#cast-results').innerHTML = count ? rows.map(person => castTile(person,game)).join('') + early.map(earlyCastTile).join('') :
    '<p>No characters match this name.</p>';
}
function renderCastProfile(person, game) {
  const home = legacyGames.find(g => g.id === person.home);
  const artworkGame = legacyGames.find(g => g.id === person.art.game);
  const roster = game ? castForRelease(game.id) : classicCast;
  const pos = roster.indexOf(person);
  const previous = roster[pos - 1], next = roster[pos + 1];
  main.innerHTML = '<article class="museum cast-room cast-profile"><nav class="cast-breadcrumb" aria-label="Character archive">' +
    castLink('#legacy/game/' + (game || home).id, (game || home).short) + '<span aria-hidden="true">/</span>' +
    castLink(castListHash(game), game ? 'Cast directory' : 'The classic cast') + '</nav>' +
    '<div class="cast-feature"><figure><img src="' + esc(person.art.file) + '" alt="' + esc(person.art.alt) +
    '" width="' + person.art.width + '" height="' + person.art.height + '"><figcaption>' + esc(artworkGame.short) +
    (person.art.kind === 'screenshot' ? ' screenshot' : ' artwork') + ' · Rockstar Games via GTA Base</figcaption></figure><div class="cast-dossier">' + kicker(home.short + ' · ' + home.year) +
    '<h1 tabindex="-1">' + esc(person.name) + '</h1><p class="cast-role">' + esc(person.role) + '</p><p>' + esc(person.bio) +
    '</p><a class="cast-text-link" href="#assistant/cast/' + person.id + '">Ask Dispatch about ' + esc(person.name) + ' →</a></div></div>' +
    '<section class="cast-release-list"><h2>Explore the releases</h2><div>' + person.games.map(id => {
      const release = legacyGames.find(g => g.id === id);
      return castLink('#legacy/game/' + id, release.short + ' · ' + release.year, 'cast-release');
    }).join('') + '</div></section>' + classicMapProfileLinks(person,game) +
    '<section class="cast-shelf"><header><h2>Connected characters</h2></header><div class="cast-grid">' +
    person.connections.map(connection => {
      const related = classicCast.find(p => p.id === connection.id);
      return castTile(related, game && related.games.includes(game.id) ? game : null, connection.label);
    }).join('') + '</div></section><nav class="cast-turn" aria-label="Browse characters">' +
    (previous ? castLink(castProfileHash(previous,game),'← ' + previous.name) : '') +
    (next ? castLink(castProfileHash(next,game), next.name + ' →') : '') + '</nav></article>';
}
const cityReturns = [
  { city: 'Liberty City', ids: ['gta', 'lcs', 'advance', 'iii', 'iv', 'lost', 'tony', 'ctw'] },
  { city: 'Vice City', ids: ['vcs', 'vice', 'vi'] },
  { city: 'Los Santos', ids: ['sa', 'v', 'online'] },
  { city: 'London', ids: ['london61', 'london69'] },
];
function museumConnections(game) {
  const group = cityReturns.find((row) => row.ids.includes(game.id));
  if (!group) return '';
  return (
    '<section class="city-return"><h2>Revisit ' +
    group.city +
    '</h2><div>' +
    group.ids
      .filter((id) => id !== game.id)
      .map((id) => {
        const other = legacyGames.find((g) => g.id === id);
        return action('museum-go', other.short + ' · ' + other.year, 'quiet', id);
      })
      .join('') +
    '</div></section>'
  );
}
function moveMuseum(id) {
  const game = legacyGames.find((g) => g.id === id);
  if (!game) return;
  state.legacy.current = id;
  save();
  if (location.hash.startsWith('#legacy/game/')) history.replaceState(history.state, '', '#legacy/game/'+id);
  renderLegacy();
  document.querySelector('#museum-title').focus({ preventScroll: true });
}
function renderLegacy() {
  const [, kind, id, context, mode] = location.hash.slice(1).split('/');
  if (kind === 'people') {
    renderLeonidaPeople(id,context);
    return;
  }
  if (kind === 'early') {
    renderEarlyArchive(id,context,mode);
    return;
  }
  if (kind === 'map') {
    renderLegacyCityMaps(id);
    return;
  }
  if (kind === 'cast') {
    const game = legacyGames.find(g => g.id === context);
    const person = classicCast.find(p => p.id === id);
    if (person) renderCastProfile(person, game && person.games.includes(game.id) ? game : null);
    else castDirectory(id === 'game' ? game : null);
    return;
  }
  if (kind === 'game' && legacyGames.some(game => game.id === id) && state.legacy.current !== id) {
    state.legacy.current = id;
    save();
  }
  const game = museumGame(),
    i = legacyGames.indexOf(game),
    seen = state.legacy.stamps.includes(game.id);
  const cover = classicCovers[game.id];
  const select = legacyGames.map((g) => [g.id, g.year + ' · ' + g.short]);
  main.innerHTML =
    '<div class="museum"><header class="museum-head"><div>' +
    kicker('ELPABLO Studios') +
    '<h1>The GTA legacy</h1></div><label>Jump to a release<select id="museum-select">' +
    choices(select, game.id) +
    '</select></label></header>' +
    '<nav class="cast-entry" aria-label="Legacy collections">' + castLink('#legacy/cast','Browse the classic cast →') +
    castLink('#legacy/map','Browse classic city maps →') + castLink('#legacy/people','GTA VI People & Places →') + '</nav>' +
    '<nav class="era-tabs" aria-label="Series eras">' +
    legacyEras
      .map(
        (e, n) =>
          '<button data-action="museum-go" data-id="' +
          legacyGames.find((g) => g.era === n).id +
          '" aria-pressed="' +
          (n === game.era) +
          '">' +
          e +
          '</button>',
      )
      .join('') +
    '</nav>' +
    '<article class="museum-exhibit era-' +
    game.era +
    '"><div class="museum-cover' + (cover ? ' cast-covered' : '') +
    '" style="background-image:linear-gradient(0deg,#171320 1%,transparent 72%),url(life/assets/legacy-' +
    game.era +
    '.webp)">' + (cover ? '<img class="cast-box" src="' + esc(cover.file) + '" alt="' + esc(game.title) +
      ' release cover" width="' + cover.width + '" height="' + cover.height + '">' : '') + '<span class="museum-year">' +
    game.year +
    '</span><div>' +
    kicker(legacyEras[game.era]) +
    '<h2 id="museum-title" tabindex="-1">' +
    esc(game.short) +
    '</h2><p>' +
    esc(game.setting) +
    '</p></div></div>' +
    '<div class="museum-story"><h3>' +
    esc(game.headline) +
    '</h3><p>' +
    esc(game.story) +
    '</p><p class="museum-cast">' +
    esc(game.people) +
    '</p>' +
    '</div></article>' + classicMapForRelease(game) + museumCastShelf(game) +
    '<div class="museum-challenge"><div>' +
    kicker('ON YOUR NEXT PLAYTHROUGH') +
    '<p>' +
    esc(game.challenge) +
    '</p></div>' +
    action('museum-stamp', seen ? 'Stamped ✓' : 'Stamp my passport', seen ? '' : 'primary', game.id) +
    '</div>' +
    '<div class="museum-controls">' +
    (i ? action('museum-go', '← Previous', '', legacyGames[i - 1].id) : '') +
    action('museum-ask', 'Ask about ' + game.short, '', game.id) +
    (i < legacyGames.length - 1
      ? action('museum-go', 'Next release →', 'primary', legacyGames[i + 1].id)
      : namedView('atlas', 'Explore Leonida', 'primary')) +
    '</div>' +
    (game.id==='sa'?'<section class="city-return"><h2>Cheats for San Andreas</h2><a href="#classic-codes">Browse keyboard and PlayStation inputs</a></section>':'') +
    museumConnections(game) +
    '<section class="passport"><div><h2>My passport</h2><span>' +
    state.legacy.stamps.length +
    ' / ' +
    legacyGames.length +
    ' stamped</span></div><ol>' +
    legacyGames
      .map(
        (g) =>
          '<li><button data-action="museum-go" data-id="' +
          g.id +
          '" aria-current="' +
          (g.id === game.id ? 'step' : 'false') +
          '"><small>' +
          g.year +
          (state.legacy.stamps.includes(g.id) ? ' ✓' : '') +
          '</small>' +
          esc(g.short) +
          '</button></li>',
      )
      .join('') +
    '</ol></section></div>';
}
const museumActions = {
  'museum-photo': link => navigate(link.hash,false,{hdImageEntry:true}),
  'early-source': link => {
    navigate('#credits');
    const search = main.querySelector('#credit-query');
    search.value = link.dataset.query;
    search.dispatchEvent(new Event('input'));
    search.focus();
    search.scrollIntoView({block:'center'});
  },
  'museum-map-credits': (_, id) => {
    const poster = classicCityPosters.find(row => row.id === id);
    if (!poster) return;
    navigate('#credits');
    const search = main.querySelector('#credit-query');
    search.value = classicMapGame(poster).title + ' · original ' + poster.city + ' poster';
    search.dispatchEvent(new Event('input'));
    search.focus();
    search.scrollIntoView({block:'center'});
  },
  'museum-link': (link) => {
    navigate(link.hash);
    main.querySelector('h1')?.focus({preventScroll: true});
    scrollTo(0,0);
  },
  'museum-go': (_, id) => moveMuseum(id),
  'museum-stamp': (_, id) => {
    const s = state.legacy.stamps;
    state.legacy.stamps = s.includes(id) ? s.filter((v) => v !== id) : [...s, id];
    save();
    renderLegacy();
    main.querySelector('[data-action="museum-stamp"]').focus({ preventScroll: true });
  },
  'museum-ask': (_, id) => {
    resetDispatch();
    dispatchGame = id;
    nav('assistant');
  },
};
document.addEventListener('change', (e) => {
  if (e.target.id === 'museum-select') moveMuseum(e.target.value);
  if (e.target.id === 'cast-release') {
    const game = legacyGames.find(g => g.id === e.target.value);
    const query = document.querySelector('#cast-search').value;
    navigate(castListHash(game));
    document.querySelector('#cast-search').value = query;
    filterClassicCast();
    document.querySelector('#cast-release').focus({preventScroll: true});
  }
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'cast-search') filterClassicCast();
});
