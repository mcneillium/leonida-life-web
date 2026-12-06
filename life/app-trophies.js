// Leonida Life: app-trophies.js
// Trophies (#app/trophies): the game's 55 trophies and achievements as a checklist, for PlayStation or Xbox.
// #app/trophies/<filter> opens with one filter chosen; #app/trophies/<trophy id> opens the list at that trophy.
// It replaced the trophy cabinet that sat in Photos; #hd/trophies and #hd/trophies/<id> still lead here.
// The list is trophyArchive (life/field-archive-data.js). Ticks are state.earnedTrophies, part of the playthrough
// since 1.x, so they are in every export. Hidden trophies stay masked while the spoiler setting is on, until the
// player reveals one, reveals all, or ticks it; what was revealed belongs to one playthrough and never carries into
// another. Device preferences, kept with shellPrefs(): platform ('ps5' or 'xbox', shared with Second Screen) and
// trophyReveal ({[STATE_KEY]: true} where every hidden trophy is shown).

const trophyFilters = [['all', 'All'], ['todo', 'To do'], ['earned', 'Earned'], ['story', 'Story'], ['collectible', 'Collectibles'],
  ['activity', 'Activities'], ['challenge', 'Challenges'], ['misc', 'Other']];
const trophyKindName = {story:'Story', collectible:'Collectibles', activity:'Activities', challenge:'Challenges', misc:'Other'};
// Our own grouping of the list, by trophy id. The game does not group them; anything not named here is 'misc'.
const trophyKinds = {
  story:['just-like-paradise', 'paradise-lost', 't-s-ass-drug-money', 'vice-city-baby', 'top-of-the-world-ma', 'you-gotta-know-when-to-get-off',
    'trust', 'break-the-bank', 'family-matters', 'dwnfall', 'hi-jacked', 'snow-storm'],
  collectible:['cunning-stunts', 'positive-mental-attitude', 'don-t-touch-my-deck', 'you-wainker', 'whip-it-good', 'the-goodtime-state'],
  activity:['master-of-none', 'the-shootist', 'top-fun', 'earn-cash-not-kudos', 'baited-my-tackle', 'stick-fiddler', 'road-to-rehabilitation',
    'this-was-no-boat-accident', 'the-lone-rider', 'strangers-freaks', 'supply-demand', 'spin-on-this', 'fair-game', 'maximum-withdrawal',
    'a-classic-blitz-play', 'pest-control'],
  challenge:['a-long-road', 'one-last-thing', 'hot-together', 'retail-therapy', 'gunslinger', 'sneakthief', 'dime-on-the-dollar', 'treat-yo-self',
    'little-boxes', 'on-the-spot']
};
const trophyKindOf = new Map(Object.entries(trophyKinds).flatMap(([kind, ids]) => ids.map(id => [id, kind])));
const trophyKind = row => trophyKindOf.get(row.id) || 'misc';
// The award for earning all the others: the Platinum on PlayStation, a 0 Gamerscore achievement on Xbox.
const trophyPlatinum = trophyArchive.find(row => row.tier === 'Platinum');

const trophyPlatform = () => shellPrefs().platform === 'xbox' ? 'xbox' : 'ps';
// Reveals are kept per playthrough: the single reveals for this visit, "reveal all" until it is turned off.
let trophyRevealedKey = '';
const trophyRevealedIds = new Set();
function trophyRevealed() {
  if (trophyRevealedKey !== STATE_KEY) { trophyRevealedIds.clear(); trophyRevealedKey = STATE_KEY; }
  return trophyRevealedIds;
}
function trophyRevealBook() {
  const book = shellPrefs().trophyReveal;
  return book && typeof book === 'object' && !Array.isArray(book) ? book : {};
}
const trophyRevealAll = () => trophyRevealBook()[STATE_KEY] === true;
// What counts as earned: what the player ticked. The Platinum is never ticked by hand: it is earned when, and only
// when, every other trophy is. (A Platinum ticked in the old cabinet stays in the save and is not counted alone.)
function trophyEarned() {
  const earned = new Set(state.earnedTrophies);
  if (trophyPlatinum) {
    earned.delete(trophyPlatinum.id);
    if (trophyArchive.every(row => row === trophyPlatinum || earned.has(row.id))) earned.add(trophyPlatinum.id);
  }
  return earned;
}
const trophyMasked = (row, earned) => state.spoilers && row.hidden && !earned.has(row.id) && !trophyRevealAll() && !trophyRevealed().has(row.id);
// A masked row is named by its place in the list, so its real id (which spells out its title) is not in the page.
const trophyKey = (row, masked) => masked ? 'n'+trophyArchive.indexOf(row) : row.id;
const trophyFromKey = key => /^n\d+$/.test(key) ? trophyArchive[Number(key.slice(1))] : trophyArchive.find(row => row.id === key);
const trophyFind = (row, masked) => normalise(masked ? 'hidden secret '+row.tier : row.title+' '+row.requirement+' '+row.tier+' '+trophyKindName[trophyKind(row)]+(row.hidden ? ' hidden secret' : ''));

function trophySummary(platform, earned) {
  const done = trophyArchive.filter(row => earned.has(row.id));
  const share = done.length / trophyArchive.length;
  const detail = platform === 'xbox'
    ? done.reduce((sum, row) => sum + (row.score || 0), 0).toLocaleString('en-GB')+' of '+trophyArchive.reduce((sum, row) => sum + (row.score || 0), 0).toLocaleString('en-GB')+' Gamerscore'
    : ['Platinum', 'Gold', 'Silver', 'Bronze'].map(tier => done.filter(row => row.tier === tier).length+' of '+trophyArchive.filter(row => row.tier === tier).length+' '+tier).join(' · ');
  return '<p class="trophy-count"><strong>'+done.length+'</strong> of '+trophyArchive.length+' '+(platform === 'xbox' ? 'achievements' : 'trophies')+' earned</p>' +
    '<div class="trophy-meter" role="img" aria-label="'+Math.round(share * 100)+' percent earned"><i style="width:'+(share * 100).toFixed(1)+'%"></i></div>' +
    '<p class="trophy-detail">'+esc(detail)+'</p>';
}

function trophyItem(row, platform, earned) {
  const done = earned.has(row.id), masked = trophyMasked(row, earned), platinum = row === trophyPlatinum, key = esc(trophyKey(row, masked));
  const worth = platform === 'xbox' ? (row.score || 0)+' G' : row.tier;
  const name = masked ? (platform === 'xbox' ? 'Secret achievement' : 'Hidden trophy') : row.title;
  return '<li class="trophy-item'+(done ? ' is-earned' : '')+'" data-grade="'+esc(row.tier.toLowerCase())+'" data-trophy="'+key+'">' +
    (masked ? '<span class="trophy-art trophy-mask" aria-hidden="true">?</span>' : '<img class="trophy-art" loading="lazy" width="64" height="64" alt="" src="'+esc(row.file)+'">') +
    '<div class="trophy-main">' +
    '<p class="trophy-meta"><span class="trophy-worth">'+esc(worth)+'</span><span>'+esc(trophyKindName[trophyKind(row)])+'</span>'+(row.hidden ? '<span>Hidden</span>' : '')+'</p>' +
    '<h2 id="trophy-'+key+'" tabindex="-1">'+esc(name)+'</h2>' +
    '<p>'+(masked ? 'Revealing it may spoil part of the story.' : esc(row.requirement))+'</p>' +
    (platinum ? '<p class="trophy-small">'+(platform === 'xbox' ? 'On Xbox this is reported as a 0 Gamerscore achievement for earning all the others. It is ticked for you when the other 54 are.' : 'It is ticked for you when the other 54 are.')+'</p>' : '') +
    (row.id === 'a-long-road' && !masked ? '<p class="trophy-small"><a href="#app/progress">See your 100% estimate</a></p>' : '') +
    '</div>' +
    // Each button is named by its own words and its trophy's heading, so a list of buttons can be told apart.
    (masked ? '<button type="button" class="trophy-button" id="trophy-act-'+key+'" data-trophy-reveal="'+key+'" aria-labelledby="trophy-act-'+key+' trophy-'+key+'">Reveal</button>'
      : platinum ? '<span class="trophy-state">'+(done ? 'Earned' : 'Locked')+'</span>'
      : '<button type="button" class="trophy-button" id="trophy-act-'+key+'" data-trophy-toggle="'+key+'" aria-pressed="'+done+'" aria-labelledby="trophy-act-'+key+' trophy-'+key+'">'+phoneGlyph('check')+'<span>'+(done ? 'Earned' : 'Mark earned')+'</span></button>') +
    '</li>';
}

function trophyList(filter, earned) {
  return trophyArchive.filter(row => filter === 'all' || (filter === 'todo' ? !earned.has(row.id) : filter === 'earned' ? earned.has(row.id) : trophyKind(row) === filter));
}
const trophyEmpty = filter => '<li class="trophy-empty">'+(filter === 'earned' ? 'Nothing ticked yet. Tick a trophy when it pops in the game.' : filter === 'todo' ? 'Every one is ticked. Nothing left to do.' : 'Nothing in this group.')+'</li>';

// What was typed in Find, carried across a change of filter (a link, so the screen is drawn afresh).
let trophyFindKept = '';

hubScreens.trophies = (app, parts, keep) => {
  const filter = trophyFilters.some(([id]) => id === parts[0]) ? parts[0] : 'all';
  const platform = trophyPlatform(), earned = trophyEarned(), rows = trophyList(filter, earned);
  const target = filter === 'all' ? trophyArchive.find(row => row.id === parts[0]) : null;
  const hiddenLeft = trophyArchive.some(row => trophyMasked(row, earned));
  const unit = platform === 'xbox' ? 'achievements' : 'trophies';
  const find = keep?.find ?? trophyFindKept;
  trophyFindKept = '';
  main.innerHTML = '<article class="hub trophies" style="--a:'+app.palette[0]+';--b:'+app.palette[1]+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p>' +
    '<h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>' +
    '<div class="trophy-platform" role="group" aria-label="Your console">' +
      [['ps', 'PlayStation'], ['xbox', 'Xbox']].map(([id, name]) => '<button type="button" data-trophy-platform="'+id+'" aria-pressed="'+(id === platform)+'">'+name+'</button>').join('') +
    '</div>' +
    '<section class="trophy-summary" aria-label="Your progress">'+trophySummary(platform, earned)+'</section>' +
    '<nav class="trophy-filters" aria-label="Show">' +
      trophyFilters.map(([id, name]) => '<a href="#app/trophies'+(id === 'all' ? '' : '/'+id)+'"'+(id === filter ? ' aria-current="page"' : '')+'>'+name+'</a>').join('') +
    '</nav>' +
    '<label class="hub-search trophy-find">'+phoneGlyph('search')+'<input type="search" maxlength="80" placeholder="Name or what it asks for" aria-label="Find '+(platform === 'xbox' ? 'an achievement' : 'a trophy')+'" value="'+esc(find)+'"></label>' +
    '<p class="trophy-tools"><span role="status" data-trophy-status></span>' +
      (state.spoilers && trophyRevealAll() ? '<button type="button" class="trophy-link" data-trophy-all="hide">Hide hidden '+unit+' again</button>'
        : hiddenLeft ? '<button type="button" class="trophy-link" data-trophy-all="show">Reveal all hidden '+unit+'</button>' : '')+'</p>' +
    '<ol class="trophy-list">'+(rows.map(row => trophyItem(row, platform, earned)).join('') || trophyEmpty(filter))+'</ol>' +
    '<p class="trophy-empty" data-trophy-none hidden>Nothing matches that. Hidden '+unit+' are found by "hidden" until you reveal them.</p>' +
    '<div class="hub-links">' +
    '<a class="hub-link" href="#app/progress"><span><strong>100%</strong><small>A Long Road needs 100%. See what is left, line by line</small></span>'+phoneGlyph('chevron')+'</a>' +
    '<a class="hub-link" href="#app/collectibles"><span><strong>Collectibles</strong><small>Tick off each set and see it on the map</small></span>'+phoneGlyph('chevron')+'</a>' +
    '</div>' +
    '<p class="hub-note">The list is the one published by GTA Base. Names, descriptions and grades agree with GTA Wiki and PowerPyx as read on 6 December 2026; ' +
    'Gamerscore is the figure five of six guides give. None of it has been checked against PlayStation or Xbox themselves. Icons are Rockstar Games’ award artwork, credited in About. ' +
    'Ticks are saved with this playthrough on your device; nothing is read from a console account. ' +
    'Leonida Life is unofficial and not connected with Rockstar Games, Take-Two Interactive, Sony or Microsoft.</p></article>';

  const page = main.querySelector('.trophies'), input = page.querySelector('.trophy-find input');
  const items = [...page.querySelectorAll('.trophy-item')], status = page.querySelector('[data-trophy-status]'), none = page.querySelector('[data-trophy-none]');
  const texts = rows.map(row => trophyFind(row, trophyMasked(row, earned)));
  // The find box hides rows in place, so typing never redraws the list or loses the cursor.
  const sift = () => {
    const words = normalise(input.value).split(' ').filter(Boolean);
    let shown = 0;
    items.forEach((item, index) => { const match = words.every(word => texts[index].includes(word)); item.hidden = !match; if (match) shown++; });
    none.hidden = !items.length || shown > 0;
    status.textContent = shown+' shown';
  };
  input.addEventListener('input', sift);
  sift();

  page.addEventListener('click', event => {
    if (event.target.closest('.trophy-filters a')) trophyFindKept = input.value;
    const button = event.target.closest('button');
    if (!button || !page.contains(button)) return;
    const data = button.dataset, row = trophyFromKey(data.trophyReveal || data.trophyToggle || '');
    // Where the focus goes if this row leaves the list (ticked under "To do", unticked under "Earned").
    const here = items.indexOf(button.closest('.trophy-item'));
    const after = items.findIndex((item, index) => index > here && !item.hidden), before = items.slice(0, Math.max(here, 0)).map(item => !item.hidden).lastIndexOf(true);
    const neighbour = here < 0 ? null : rows[after] || rows[before];
    if (data.trophyPlatform) setShellPref('platform', data.trophyPlatform === 'xbox' ? 'xbox' : 'ps5');
    else if (data.trophyAll) { setShellPref('trophyReveal', {...trophyRevealBook(), [STATE_KEY]:data.trophyAll === 'show'}); if (data.trophyAll === 'hide') trophyRevealed().clear(); }
    else if (data.trophyReveal && row) trophyRevealed().add(row.id);
    else if (data.trophyToggle && row && row !== trophyPlatinum) {
      const had = state.earnedTrophies.includes(row.id);
      state.earnedTrophies = state.earnedTrophies.filter(value => value !== row.id);
      if (!had) state.earnedTrophies.push(row.id);
      save();
    } else return;
    // Draw again and put the focus back where it was, so keyboard and screen-reader users keep their place.
    const key = data.trophyPlatform ? '[data-trophy-platform="'+data.trophyPlatform+'"]' : data.trophyAll ? '[data-trophy-all]' : '';
    const top = scrollY;
    hubScreens.trophies(app, parts, {find:input.value});
    scrollTo(0, top);
    const seat = candidate => { const item = candidate && main.querySelector('[data-trophy="'+CSS.escape(trophyKey(candidate, trophyMasked(candidate, trophyEarned())))+'"]'); return item && !item.hidden && (item.querySelector('button') || item.querySelector('h2')); };
    const next = row ? seat(row) || seat(neighbour) : key ? main.querySelector(key) : null;
    if (next) next.focus({preventScroll:Boolean(seat(row))}); else main.querySelector('.trophy-filters [aria-current]')?.focus();
  });
  // Opened from a search result or an old #hd/trophies/<id> link: bring that trophy into view once the router has
  // finished (it moves the focus to the page when the view changes). A masked one stays masked.
  if (target && !keep) setTimeout(() => {
    const heading = document.getElementById('trophy-'+trophyKey(target, trophyMasked(target, earned)));
    heading?.scrollIntoView({block:'center'});
    heading?.focus({preventScroll:true});
  }, 0);
};
