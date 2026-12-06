/* Original Rockstar print maps. Images and edition provenance are recorded in Classic city posters.md. */
const classicTrilogyMapSource = 'https://www.rockstargames.com/newswire/article/89k8a554512311/download-high-res-maps-for-gta-trilogy-titles.html';
const classicStoriesMapSource = 'https://www.rockstargames.com/newswire/article/25o2411819oo5k/download-high-res-maps-for-liberty-city-stories-and-vice-city-st.html';
const classicCityPosters = [
  { id:'iii', city:'Liberty City', setting:2001, width:3200, height:2026,
    detail:'The illustrated “Welcome to Liberty City” map places the three islands between portraits of the cast and a key to the city’s services.' },
  { id:'vice', city:'Vice City', setting:1986, width:2036, height:3200,
    detail:'Follow the bridges between the mainland and the beach, then read the “Vice City Sights” panel below the street map.' },
  { id:'sa', city:'San Andreas', setting:1992, width:2580, height:3200,
    detail:'Trace the highways between Los Santos, San Fierro and Las Venturas. The full sheet includes the countryside, the street grid and the “San Andreas Sights” key.' },
  { id:'lcs', city:'Liberty City', setting:1998, width:2800, height:1790, stories:true,
    detail:'The 1998 Liberty City sheet uses a transit-style road layout. Its printed legend distinguishes roads, elevated rail and underground tunnels.' },
  { id:'vcs', city:'Vice City', setting:1984, width:1790, height:2800, stories:true,
    detail:'The Vice City Inquirer special supplement pairs a district map with a sightseeing key. Compare the coastline and road connections with the 1986 city.' }
];
const classicMapAsset = (poster, preview = false) =>
  'life/assets/legacy-city-maps/' + poster.id + (preview ? '-thumb.webp' : '.jpg');
const classicMapHash = poster => '#legacy/map/' + poster.id;
const classicMapGame = poster => legacyGames.find(game => game.id === poster.id);
function legacyCityMapCredits(add) {
  for (const poster of classicCityPosters) {
    const title = classicMapGame(poster).title + ' · original ' + poster.city + ' poster';
    add(poster.stories ? classicStoriesMapSource : classicTrilogyMapSource, title + ' · Rockstar Newswire');
    if (poster.stories) {
      add('https://media.rockstargames.com/rockstargames/img/global/news/upload/gta' + poster.id + 'map.jpg', title + ' · publisher JPEG');
    } else {
      add('https://www.gtavision.com/index.php?NewsID=652&section=news&site=detail', title + ' · GTAVision archive');
      const fileId = {iii:'GTAIII', vice:'GTAVC', sa:'GTASA'}[poster.id];
      add('https://www.grandtheftwiki.com/File:Map-' + fileId + '.jpg', title + ' · Grand Theft Wiki archive');
    }
  }
}

function legacyCityMapCatalog(register) {
  register('Classic city maps', 'Maps', 'Rockstar’s original printed city maps', '#legacy/map', {}, 'GTA trilogy Stories classic posters cartography');
  for (const poster of classicCityPosters) {
    const game = classicMapGame(poster);
    register(poster.city + ' map · ' + game.short, 'Maps', game.year + ' release · ' + poster.setting + ' setting', classicMapHash(poster),
      {media:[classicMapAsset(poster,true), game.short + ' poster map']}, game.title + ' ' + poster.detail);
  }
}
function classicMapCard(poster) {
  const game = classicMapGame(poster);
  return '<a class="classic-map-card" href="' + classicMapHash(poster) + '" data-action="museum-link"><img src="' +
    classicMapAsset(poster,true) + '" alt="" loading="lazy"><span><small>' + esc(game.short) + ' · ' + game.year + ' release</small><strong>' +
    esc(poster.city) + ', ' + poster.setting + '</strong></span></a>';
}
function classicMapForRelease(game) {
  const poster = classicCityPosters.find(row => row.id === game.id);
  return poster ? '<section class="classic-map-release"><h2>Explore the original map</h2>' + classicMapCard(poster) + '</section>' : '';
}
function classicMapProfileLinks(person, game) {
  const appearances = classicCityPosters.filter(poster => person.games.includes(poster.id));
  if (!appearances.length) return '';
  return '<section class="cast-release-list"><h2>Maps from these appearances</h2><div>' +
    appearances.map(poster => castLink(classicMapHash(poster) + '/cast/' + person.id + (game ? '/' + game.id : ''),
      poster.city + ', ' + poster.setting + ' · ' + classicMapGame(poster).short, 'cast-release')).join('') + '</div></section>';
}
function classicPosterViewer(title, width, height, src, thumb) {
  return '<legacy-city-viewer data-thumb="' + esc(thumb) + '"><div class="classic-map-stage" tabindex="0" role="region" aria-label="' +
    esc(title) + '" aria-describedby="classic-map-help"><div class="classic-map-sheet"><img src="' + esc(src) +
    '" alt="' + esc(title) + '" draggable="false" width="' + width + '" height="' + height +
    '"></div></div><div class="classic-map-tools" role="group" aria-label="Map zoom"><button type="button" data-zoom="out" aria-label="Zoom out">−</button>' +
    '<output aria-label="Map zoom level"></output><button type="button" data-zoom="in" aria-label="Zoom in">+</button>' +
    '<button type="button" data-zoom="fit">Fit poster</button><button type="button" data-zoom="native">Actual size</button></div>' +
    '<p id="classic-map-help">Drag to pan and pinch to zoom. With the map focused, use the arrow keys to pan, + or − to zoom and Home to fit.</p></legacy-city-viewer>';
}
function renderLegacyCityMaps(id) {
  const poster = classicCityPosters.find(row => row.id === id);
  if (!poster) {
    main.innerHTML = '<article class="museum classic-map-room"><header class="cast-room-header"><div>' + kicker('The GTA legacy') +
      '<h1 tabindex="-1">Classic city maps</h1></div>' + castLink('#legacy/game/' + museumGame().id, 'Release archive →') +
      '</header>' + (id ? '<p>This poster is unavailable. Choose a map from the collection.</p>' : '') +
      '<div class="classic-map-grid">' + classicCityPosters.map(classicMapCard).join('') + '</div>' +
      castLink('#legacy/early/gta/maps','Explore the 1990s box maps →') + '</article>';
    return;
  }
  const game = classicMapGame(poster);
  const [, , , origin, personId, releaseId] = location.hash.slice(1).split('/');
  const person = origin === 'cast' && classicCast.find(p => p.id === personId && p.games.includes(poster.id));
  const release = person && legacyGames.find(g => g.id === releaseId && person.games.includes(g.id));
  const related = classicCityPosters.find(p => p.city === poster.city && p.id !== poster.id);
  main.innerHTML = '<article class="museum classic-map-room"><nav class="cast-breadcrumb" aria-label="Map archive">' +
    (person ? castLink(castProfileHash(person,release), '← ' + person.name) : castLink('#legacy/game/' + game.id, '← ' + game.short)) +
    castLink('#legacy/map','All classic maps') + '</nav><header class="cast-room-header"><div>' + kicker(game.short + ' · ' + game.year + ' release') +
    '<h1 tabindex="-1">' + esc(poster.city) + ', ' + poster.setting + '</h1></div></header><p class="classic-map-description">' + esc(poster.detail) +
    '</p>' + classicPosterViewer(game.short + ' original printed map of ' + poster.city,poster.width,poster.height,classicMapAsset(poster),classicMapAsset(poster,true)) +
    '<details class="classic-map-credit"><summary>Poster credits and edition</summary><p>Original map artwork © Rockstar Games. The publisher offered this poster for download and printing in its ' +
    (poster.stories ? '2013 Stories' : '2012 trilogy') + ' Newswire announcement. ' + (poster.stories ? 'This JPEG comes from Rockstar’s media server.' :
    'This JPEG was preserved by GTAVision and Grand Theft Wiki. Both copies match byte for byte.') + ' Image dimensions: ' + poster.width + ' × ' + poster.height + ' pixels.</p>' +
    '<a href="#credits" class="cast-text-link" data-action="museum-map-credits" data-id="' + poster.id + '">View this poster’s sources →</a>' +
    '</details><nav class="cast-turn" aria-label="Explore this edition">' +
    castLink('#legacy/cast/game/' + game.id,'Explore the ' + game.short + ' cast →') +
    (related ? castLink(classicMapHash(related), 'View ' + related.city + ' in ' + related.setting + ' →') : '') + '</nav></article>';
}

class ClassicCityViewer extends HTMLElement {
  connectedCallback() {
    // InnerHTML creates the element before its children in some browser paths.
    queueMicrotask(() => { if (this.isConnected && !this.events) this.mount(); });
  }
  disconnectedCallback() {
    this.events?.abort();
    this.observer?.disconnect();
    this.events = null;
  }
  mount() {
    this.stage = this.querySelector('.classic-map-stage');
    this.sheet = this.querySelector('.classic-map-sheet');
    this.photo = this.sheet.querySelector('img');
    this.poster = {width:Number(this.photo.getAttribute('width')),height:Number(this.photo.getAttribute('height'))};
    this.events = new AbortController();
    const on = (target, type, handler, options = {}) => target.addEventListener(type, handler, {signal:this.events.signal, ...options});
    this.pointers = new Map();
    this.scale = 0;
    this.resize();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.stage);
    on(this, 'click', event => {
      const command = event.target.closest('button[data-zoom]')?.dataset.zoom;
      if (command) this.zoom(command);
    });
    on(this.stage, 'keydown', event => {
      const command = {'+':'in','=':'in','-':'out','Home':'fit','1':'native'}[event.key];
      const move = {ArrowLeft:[-72,0],ArrowRight:[72,0],ArrowUp:[0,-72],ArrowDown:[0,72]}[event.key];
      if (command || move) {
        event.preventDefault();
        if (command) this.zoom(command);
        if (move) this.stage.scrollBy(...move);
      }
    });
    on(this.stage, 'dblclick', event => this.zoom(this.scale >= 1 ? 'fit' : 'native', event));
    on(this.stage, 'wheel', event => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.setScale(this.scale * Math.exp(-Math.max(-70, Math.min(70, event.deltaY)) * .01), event, event);
    }, {passive:false});
    on(this.stage, 'pointerdown', event => {
      if (event.button !== 0 || this.pointers.size >= 2) return;
      event.preventDefault();
      this.stage.focus({preventScroll:true});
      this.pointers.set(event.pointerId, {clientX:event.clientX, clientY:event.clientY});
      this.stage.setPointerCapture(event.pointerId);
    });
    on(this.stage, 'pointermove', event => {
      const before = this.pointers.get(event.pointerId);
      if (!before) return;
      const other = [...this.pointers.entries()].find(entry => entry[0] !== event.pointerId)?.[1];
      if (other) {
        const distance = p => Math.hypot(p.clientX-other.clientX, p.clientY-other.clientY);
        const mid = p => ({clientX:(p.clientX+other.clientX)/2, clientY:(p.clientY+other.clientY)/2});
        const previous = distance(before);
        if (previous > 0) this.setScale(this.scale * distance(event) / previous, mid(before), mid(event));
      } else this.stage.scrollBy(before.clientX-event.clientX, before.clientY-event.clientY);
      this.pointers.set(event.pointerId, {clientX:event.clientX,clientY:event.clientY});
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) on(this.stage, event, e => this.pointers.delete(e.pointerId));
    const failed = () => {
      for (const button of this.querySelectorAll('button')) button.disabled = true;
      this.querySelector('#classic-map-help').textContent = 'The full-resolution poster could not load. Reopen it when a connection is available.';
      this.photo.alt = 'Preview · ' + this.photo.alt;
      this.photo.src = this.dataset.thumb;
      this.dataset.preview = 'true';
      this.zoom('fit');
    };
    on(this.photo,'error',failed,{once:true});
    if (this.photo.complete && !this.photo.naturalWidth) failed();
  }
  resize() {
    const oldFit = this.fit;
    this.fit = Math.min(1, this.stage.clientWidth/this.poster.width, this.stage.clientHeight/this.poster.height);
    if (this.fit) this.setScale(!this.scale || this.scale === oldFit ? this.fit : this.scale);
  }
  zoom(command, at) {
    const scales = {in:this.scale * 1.6, out:this.scale / 1.6, fit:this.fit, native:1};
    this.setScale(scales[command], at, at);
  }
  setScale(value, from, to) {
    const stage = this.stage, box = stage.getBoundingClientRect();
    from ||= {clientX:box.left + stage.clientWidth/2, clientY:box.top + stage.clientHeight/2};
    to ||= from;
    const old = this.photo.getBoundingClientRect();
    const fx = old.width && this.scale ? (from.clientX-old.left)/old.width : .5;
    const fy = old.height && this.scale ? (from.clientY-old.top)/old.height : .5;
    this.scale = Math.max(this.fit, Math.min(this.dataset.preview ? this.fit : 1, value));
    const width = Math.round(this.poster.width*this.scale), height = Math.round(this.poster.height*this.scale);
    this.sheet.style.width = Math.max(stage.clientWidth,width) + 'px';
    this.sheet.style.height = Math.max(stage.clientHeight,height) + 'px';
    this.photo.style.width = width + 'px';
    this.photo.style.height = height + 'px';
    const now = this.photo.getBoundingClientRect();
    stage.scrollLeft += now.left + fx*width - to.clientX;
    stage.scrollTop += now.top + fy*height - to.clientY;
    this.querySelector('output').value = Math.round(this.scale*100) + '%';
    for (const button of this.querySelectorAll('button')) {
      const smaller = ['out','fit'].includes(button.dataset.zoom);
      button.disabled = !!this.dataset.preview || (smaller ? this.scale <= this.fit : this.scale >= 1);
    }
  }
}
customElements.define('legacy-city-viewer', ClassicCityViewer);
