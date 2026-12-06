// Contacts and Feed: two launcher apps (#app/contacts and #app/feed), drawn through hubScreens.
// Contacts is the published cast in leonida-people.js. Feed is the photograph library (release-photos.js and the
// landmark photographs in field-imagery-data.js). Both only read tables the companion already holds: a button is left
// out when its target does not exist, nothing is written to the playthrough, and there are no numbers, message
// threads, likes or accounts. They are reference screens laid out as a list and a feed.

const peopleHubOpen = (app, cls) => '<article class="hub '+cls+'" style="--a:'+app.palette[0]+';--b:'+app.palette[1]+'">';
const peopleHubHero = app => '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>';

// Map pins that carry exactly this name. Pins in the layers the spoiler setting covers are left out while it is on.
let peoplePinNames = null;
function peopleNamedPins(name) {
  const rows = discoveryRecords().rows;
  if (peoplePinNames?.rows !== rows) {
    const byName = new Map();
    for (const row of rows) {
      const key = normalise(row.name);
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(row);
    }
    peoplePinNames = {rows, byName};
  }
  return (peoplePinNames.byName.get(normalise(name)) || []).filter(row => !(state.spoilers && discoverySpoilerLayers.has(discoveryLayer(row))));
}
// One pin opens that pin. Several pins of one name open the map's own search for it, so no position is chosen here.
function peopleMapHref(name) {
  const pins = name ? peopleNamedPins(name) : [];
  return pins.length === 1 ? discoveryPinHref(pins[0].id) : pins.length ? '#discover/search/'+encodeURIComponent(name) : '';
}

// Contacts ---------------------------------------------------------------------------------------------------------
const peopleSorted = () => [...leonidaPeople].sort((a, b) => a.name.localeCompare(b.name, 'en'));
const peopleLetter = person => person.name.charAt(0).toUpperCase();
const peopleFirstName = person => person.id === 'real-dimez' ? person.name : person.name.split(' ')[0];
const peopleCardHref = person => '#app/contacts/'+encodeURIComponent(person.id);
// The address the app was showing before this one (interface.js sets it after each render).
const peopleCameFrom = () => typeof renderedRouteHash === 'string' ? renderedRouteHash : '';

// The companion search, limited to guides, with the name filled in. Offered only when a guide or mission the spoiler
// setting shows holds the name as a whole word: the search itself also accepts near matches ("Raul" finds "Paul").
function peopleGuideHref(person) {
  const name = peopleFirstName(person), index = catalogIndex(), group = 'Guides & places';
  let ids = null;
  for (const word of finderTerms(catalogFold(name))) {
    const postings = index.terms.get(word) || [], next = new Set();
    for (let i = 0; i < postings.length; i += 2) if (!ids || ids.has(postings[i])) next.add(postings[i]);
    ids = next;
  }
  const found = [...(ids || [])].some(id => {
    const doc = index.docs[id];
    return doc.group === group && doc.path.startsWith('#guides/') && catalogVisible(doc);
  });
  return found ? '#catalog/group/'+encodeURIComponent(group)+'/'+encodeURIComponent(name) : '';
}
// A person's `place` is one of the six regions. The map pin of that name is preferred; the region's atlas page is the fallback.
function peoplePlace(person) {
  const region = person.place && regions.find(row => row.id === person.place);
  return region ? {title:region.title, href:peopleMapHref(region.title) || '#atlas/'+region.id} : null;
}
function peopleFace(person, size) {
  const photo = leonidaPeoplePhoto(person.photo);
  return '<span class="ppl-face" aria-hidden="true">'+(photo ? '<img data-thumb src="'+esc(hdImageFile(photo, 'thumb'))+'" width="'+size+'" height="'+size+'" alt="" loading="lazy" decoding="async">' : phoneGlyph('characters'))+'</span>';
}

function renderContactList(app, missing) {
  const people = peopleSorted(), letters = [...new Set(people.map(peopleLetter))];
  const library = [['Character catalogue', 'Reference entries for the recorded cast', gtaBaseGroup('Characters')],
    ['Strangers', 'Side characters and their requests', gtaBaseGroup('Strangers')]].filter(([, , hash]) => hubLibraryCount(hash));
  main.innerHTML = peopleHubOpen(app, 'ppl') + peopleHubHero(app) +
    (missing ? '<p class="ppl-missing" role="status">That contact is not in this list.</p>' : '') +
    '<nav class="ppl-jump" aria-label="Jump to a letter">'+letters.map(letter =>
      '<button type="button" data-ppl-jump="'+esc(letter)+'" aria-label="Names starting with '+esc(letter)+'">'+esc(letter)+'</button>').join('')+'</nav>' +
    letters.map(letter => '<section class="ppl-group" aria-labelledby="ppl-letter-'+esc(letter)+'"><h2 id="ppl-letter-'+esc(letter)+'" tabindex="-1">'+esc(letter)+'</h2><ul>' +
      people.filter(person => peopleLetter(person) === letter).map(person =>
        '<li><a class="ppl-row" href="'+peopleCardHref(person)+'" data-ppl-row="'+esc(person.id)+'">'+peopleFace(person, 56) +
        '<span class="ppl-row-text"><strong>'+esc(person.name)+'</strong><small>'+esc(person.role)+'</small></span>'+phoneGlyph('chevron')+'</a></li>').join('') +
      '</ul></section>').join('') +
    '<p class="hub-note">'+people.length+' people, each introduced by Rockstar Games on its own Grand Theft Auto VI pages. Names, roles and profiles come from those pages.</p>' +
    (library.length ? '<section class="ppl-library" aria-labelledby="ppl-library-title"><h2 id="ppl-library-title">The fuller character library</h2><div class="hub-links">' +
      library.map(([title, note, hash]) => '<a class="hub-link" href="'+esc(hash)+'"><span><strong>'+esc(title)+'</strong><small>'+esc(note)+'</small><em>'+esc(hubLibraryCount(hash))+'</em></span>'+phoneGlyph('chevron')+'</a>').join('') +
      '</div><p class="hub-note">Those entries follow your spoiler setting, so story characters stay hidden until you allow them. They are kept out of this list for the same reason.</p></section>' : '') +
    '</article>';
  const page = main.querySelector('.ppl');
  page.addEventListener('click', event => {
    const letter = event.target.closest('[data-ppl-jump]')?.dataset.pplJump;
    if (!letter) return;
    const heading = page.querySelector('#ppl-letter-'+CSS.escape(letter));
    heading.scrollIntoView({behavior:reduced.matches ? 'auto' : 'smooth', block:'start'});
    heading.focus({preventScroll:true});
  });
  // Back from a card lands on the row it was opened from.
  const row = people.map(person => peopleCameFrom() === peopleCardHref(person) && page.querySelector('[data-ppl-row="'+CSS.escape(person.id)+'"]')).find(Boolean);
  if (row) requestAnimationFrame(() => { if (!row.isConnected) return; row.focus({preventScroll:true}); row.scrollIntoView({block:'nearest'}); });
}

function renderContactCard(app, person) {
  const photo = leonidaPeoplePhoto(person.photo), place = peoplePlace(person), guides = peopleGuideHref(person);
  const first = peopleFirstName(person);
  const button = (hash, label, glyph, cls, attrs) => '<a class="button '+cls+'" href="'+esc(hash)+'"'+(attrs || '')+'>'+phoneGlyph(glyph)+'<span>'+esc(label)+'</span></a>';
  main.innerHTML = peopleHubOpen(app, 'ppl ppl-card') +
    '<a class="hub-up" href="#app/contacts">'+phoneGlyph('back')+esc(app.name)+'</a>' +
    '<div class="ppl-card-top">' +
    (photo ? '<figure class="ppl-portrait"><a data-action="museum-photo" href="'+esc(hdImagePath(photo))+'" aria-label="Open the photograph of '+esc(person.name)+' in the viewer">' +
      '<img src="'+esc(hdImageFile(photo, 'screen'))+'" width="'+photo.sizes.screen[0]+'" height="'+photo.sizes.screen[1]+'" alt="'+esc(photo.caption)+'" decoding="async"></a>' +
      '<figcaption>'+esc(photo.caption)+' '+esc(photo.author)+'.</figcaption></figure>' : '') +
    '<div class="ppl-about"><p class="hub-brow">'+esc(person.role)+'</p><h1 tabindex="-1">'+esc(person.name)+'</h1><p class="ppl-bio">'+esc(person.bio)+'</p>' +
    '<p class="ppl-source">Profile from '+outLink(leonidaPeopleSource+person.source, 'Rockstar Games’ page for '+first, '')+'. Leonida Life is unofficial.</p></div></div>' +
    '<nav class="ppl-actions" aria-label="More about '+esc(person.name)+'">' +
    button(leonidaPeoplePath(person), 'Profile', 'characters', '') +
    (guides ? button(guides, 'Missions and guides', 'missions', 'ghost', ' aria-label="Search missions and guides for '+esc(first)+'"') : '') +
    (place ? button(place.href, place.title+' on the map', 'pin', 'ghost') : '') +
    button('#assistant/people/'+encodeURIComponent(person.id), 'Ask Dispatch', 'dispatch', 'ghost', ' aria-label="Ask Dispatch about '+esc(first)+'"') +
    '</nav></article>';
  main.querySelector('.ppl-card h1').focus({preventScroll:true});
}

hubScreens.contacts = (app, parts) => {
  let id = '';
  try { id = decodeURIComponent(parts[0] || ''); } catch { id = parts[0]; }
  const person = id && leonidaPeople.find(row => row.id === id);
  if (person) renderContactCard(app, person);
  else renderContactList(app, Boolean(id));
};

// Feed -------------------------------------------------------------------------------------------------------------
const feedStep = 12;
// Rockstar's screenshots, and the landmark photographs whose survey position the map already records.
const feedCollections = ['release', 'landmarks'];
const feedView = {day:0, order:[], shown:feedStep, mapOnly:false, opened:''};

// The same order all day and a new one tomorrow: a small seeded generator fed by the local date.
function feedOrder() {
  const now = new Date(), day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  if (feedView.day === day && feedView.order.length) return feedView.order;
  let seed = day >>> 0;
  const random = () => {
    seed = seed + 0x6D2B79F5 >>> 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const list = hdPhotos.filter(photo => feedCollections.includes(photo.collection));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  feedView.day = day; feedView.order = list; feedView.shown = feedStep;
  return list;
}
// Where a picture can be found, from data the map already has. A landmark photograph carries its own survey position
// (the link the photo viewer offers). Otherwise the subject Rockstar names is looked up among the map pins by exact
// name. Pictures with neither get no map link.
function feedPlace(photo) {
  const point = hdSurveyPoint(photo);
  if (point && validDiscoveryPoint(...point)) return {href:'#discover/point/'+point.map(discoveryNumber).join('/'), label:'Show on map'};
  const href = peopleMapHref(photo.region);
  return href ? {href, label:photo.region+' on the map'} : null;
}
const feedLicence = photo => /creativecommons\.org\/licenses\/by\/4\.0/.test(photo.license || '') ? ' · CC BY 4.0' : '';
function feedPost(photo) {
  const place = feedPlace(photo), [width, height] = photo.sizes.screen;
  const where = photo.title.startsWith(photo.region) ? photo.region : photo.title+' · '+photo.region;
  const open = ' data-action="museum-photo" data-feed-open="'+esc(photo.id)+'" href="'+esc(hdImagePath(photo))+'"';
  return '<li><article class="feed-post">' +
    '<a class="feed-pic" tabindex="-1"'+open+' aria-label="Open '+esc(photo.title)+' in the photo viewer">' +
    '<img data-thumb src="'+esc(hdImageFile(photo, 'screen'))+'" width="'+width+'" height="'+height+'" alt="'+esc(photo.caption)+'" loading="lazy" decoding="async"></a>' +
    '<div class="feed-text"><p class="feed-where">'+esc(where)+'</p><p class="feed-caption">'+esc(photo.caption)+'</p>' +
    '<p class="feed-credit">'+esc(photo.author)+feedLicence(photo)+'</p></div>' +
    '<div class="feed-actions"><a class="button ghost"'+open+' aria-label="Open '+esc(photo.title)+' in the photo viewer">'+phoneGlyph('expand')+'<span>Open picture</span></a>' +
    (place ? '<a class="button ghost" href="'+esc(place.href)+'">'+phoneGlyph('pin')+'<span>'+esc(place.label)+'</span></a>' : '') +
    '</div></article></li>';
}

hubScreens.feed = app => {
  const order = feedOrder();
  main.innerHTML = peopleHubOpen(app, 'feed') + peopleHubHero(app) +
    '<div class="feed-tools" role="group" aria-label="Which pictures to show">' +
    '<button type="button" data-feed-filter="all">All pictures</button><button type="button" data-feed-filter="map">On the map</button></div>' +
    '<p class="feed-count" role="status"></p><ol class="feed-list"></ol>' +
    '<p class="feed-more"><button type="button" class="button" data-feed-more></button></p>' +
    '<p class="hub-note">Screenshots are by Rockstar Games. Landmark photographs come from GTADB.ORG and its contributors under CC BY 4.0. ' +
    'A map link appears only where the map already records the place, and the order is reshuffled once a day. Leonida Life is unofficial.</p></article>';
  const page = main.querySelector('.feed'), list = page.querySelector('.feed-list'), more = page.querySelector('[data-feed-more]');
  const picked = () => feedView.mapOnly ? order.filter(feedPlace) : order;
  const draw = from => {
    const photos = picked(), shown = Math.min(feedView.shown, photos.length);
    if (!from) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', photos.slice(from, shown).map(feedPost).join(''));
    page.querySelector('.feed-count').textContent = photos.length ? 'Showing '+shown+' of '+photos.length+' pictures.' : 'No pictures to show.';
    more.parentNode.hidden = shown >= photos.length;
    more.textContent = 'Show more ('+(photos.length - shown)+' left)';
    for (const button of page.querySelectorAll('[data-feed-filter]')) button.setAttribute('aria-pressed', String((button.dataset.feedFilter === 'map') === feedView.mapOnly));
  };
  draw(0);
  page.addEventListener('click', event => {
    const opened = event.target.closest('[data-feed-open]'), filter = event.target.closest('[data-feed-filter]');
    if (opened) feedView.opened = opened.dataset.feedOpen;
    else if (filter) {
      feedView.mapOnly = filter.dataset.feedFilter === 'map';
      feedView.shown = feedStep;
      draw(0);
    } else if (event.target.closest('[data-feed-more]')) {
      const from = feedView.shown;
      feedView.shown += feedStep;
      draw(from);
      list.children[from]?.querySelector('.button')?.focus({preventScroll:true});
    }
  });
  // Closing the viewer comes back here: put the focus on the picture that was opened.
  const back = feedView.opened && peopleCameFrom().startsWith('#hd/') && list.querySelector('.button[data-feed-open="'+CSS.escape(feedView.opened)+'"]');
  feedView.opened = '';
  if (back) requestAnimationFrame(() => { if (back.isConnected) back.focus({preventScroll:true}); });
};
