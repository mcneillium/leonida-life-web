// Hub screens for registry apps (#app/<id>) and the Settings app (#settings).
// Hubs are generated from the registry: links open existing sections, and sets are
// collections of real map pins with found tracking. Nothing here invents data.
const hubWorldCentre = () => ({x:discoveryWorld.x + discoveryWorld.w / 2, y:discoveryWorld.y + discoveryWorld.h / 2});
function hubSetRows([kind, value]) {
  const rows = discoveryRows();
  return kind === 'layer' ? rows.filter(row => discoveryLayer(row) === value) : rows.filter(row => row.type === value);
}
function hubSetMapHash([kind, value]) {
  if (kind === 'type') return '#discover/search/'+encodeURIComponent(value);
  const {x, y} = hubWorldCentre();
  return '#discover/view/'+new URLSearchParams({x:String(x), y:String(y), z:'1', layer:value});
}
function hubSets(app) {
  const found = discoveryFinds();
  return (app.sets || []).map((set, index) => {
    const rows = uniqueDiscoveryPlaces(hubSetRows(set));
    return {index, set, label:set[2] || set[1], rows, found:rows.filter(row => found.has(row.id)).length};
  }).filter(entry => entry.rows.length);
}
// Sets an app lists that the map data has no pin for at all (not ones the story setting is holding back): the hub names
// them instead of leaving them out without a word, and points to the 100% screen where the game counts them. A name the
// story setting holds back is not written: the note then says only that there is one more.
function hubAbsentSets(app) {
  const rows = discoveryRecords().rows;
  return (app.sets || []).filter(([kind, value]) => !rows.some(row => kind === 'layer' ? discoveryLayer(row) === value : row.type === value)).map(set => set[2] || set[1]);
}
function hubAbsentNote(app) {
  const absent = hubAbsentSets(app), named = absent.filter(label => storyTextOk(label)), held = absent.length - named.length;
  if (!absent.length) return '';
  const counted = named.filter(label => milestones.some(([line]) => line === label));
  const list = [...named.map(esc), ...(held ? [(held === 1 ? 'one' : held)+(named.length ? ' more' : '')+(held === 1 ? ' set' : ' sets')+' named later in the story'] : [])];
  return '<p class="hub-note hub-absent">Not on the map yet: '+list.join(', ')+'. No positions are recorded for '+(absent.length === 1 ? 'this set' : 'these sets')+'.' +
    (counted.length ? ' You can still keep count of '+counted.map(esc).join(', ')+' on the <a href="#app/progress">100% screen</a>.' : '')+'</p>';
}
const hubMeter = (found, total) => '<span class="phone-meter" role="img" aria-label="'+found+' of '+total+' found"><i style="width:'+(total ? Math.max(found ? 2 : 0, found / total * 100) : 0).toFixed(1)+'%"></i></span>';
const hubLibraryCount = hash => {
  if (!hash.startsWith('#catalog/gtabase?') || typeof gtaBaseRows === 'undefined') return '';
  const group = new URLSearchParams(hash.split('?')[1]).get('group');
  const rows = gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && row[4] === group);
  const visible = rows.filter(gtaBaseVisible).length;
  return !rows.length ? '' : visible < rows.length ? (visible ? visible.toLocaleString('en-GB')+' of '+rows.length.toLocaleString('en-GB')+' · rest hidden by spoiler setting' : rows.length.toLocaleString('en-GB')+' hidden by spoiler setting') : visible.toLocaleString('en-GB')+' entries';
};
// The first few pictures of a reference library, under its link on the hub. Only records the spoiler setting shows.
const hubLibraryCovers = hash => {
  if (!hash.startsWith('#catalog/gtabase?') || typeof gtaBaseRows === 'undefined') return '';
  const group = new URLSearchParams(hash.split('?')[1]).get('group');
  const rows = gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && row[4] === group && row[5] && gtaBaseVisible(row)).slice(0, 5);
  return rows.length < 3 ? '' : '<span class="hub-covers" aria-hidden="true">'+rows.map(row =>
    '<img data-thumb src="'+esc(gtaBasePhoto(row[5],'thumb'))+'" alt="" loading="lazy" decoding="async">').join('')+'</span>';
};
// The first few location captures of a map set, under its row on the hub. Spoiler layers show none (discoveryThumbOk).
const hubSetCovers = entry => {
  const rows = entry.rows.filter(discoveryThumbOk).slice(0, 5);
  return rows.length < 3 ? '' : '<span class="hub-covers" aria-hidden="true">'+rows.map(row => discoveryThumb(row, 'hub-cover')).join('')+'</span>';
};
// Doors from a reference app to the app that does more with the same records. Shown first; left out if the app is not there.
const hubDoors = {
  vehicles:[['Showroom', 'Compare performance, registration costs and seating', '#app/showroom', 'showroom']],
  missions:[['What can I miss?', 'Chapters: what closes, when, and what to do before it', '#app/story', 'story'],
    ['Second Screen', 'Follow one guide step at a time while you play', '#app/second/guide', 'second']],
};
const hubLinks = app => [...(hubDoors[app.id] || []).filter(door => phoneAppById.has(door[3])), ...(app.links || [])];
let hubListState = {key:'', query:'', district:'', limit:60, hideFound:false};

function renderAppHub() {
  const [, id, setIndex] = location.hash.slice(1).split('/');
  const app = phoneAppById.get(id);
  if (!app || !app.hub) { navigate(phoneDesktop() ? '#discover' : '#phone', true); return; }
  if (lateMissing(app.id)) return lateScreen(app.id, app);
  if (hubScreens[app.id]) return hubScreens[app.id](app, location.hash.slice(1).split('/').slice(2));
  const sets = hubSets(app);
  const picked = setIndex !== undefined ? sets.find(entry => String(entry.index) === setIndex) : null;
  if (picked) return renderHubList(app, picked);
  const places = uniqueDiscoveryPlaces(sets.flatMap(entry => entry.rows)), visited = discoveryFinds();
  const total = places.length, found = places.reduce((n, row) => n + Number(visited.has(row.id)), 0);
  const mapProgress = total ? '<div class="hub-progress"><strong>'+found.toLocaleString('en-GB')+'<small> / '+total.toLocaleString('en-GB')+'</small></strong><span>map locations found</span>'+hubMeter(found, total)+'</div>' : '';
  const mixed = id === 'missions' || id === 'vehicles';
  const links = hubLinks(app);
  main.innerHTML = '<article class="hub hub-catalog" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div>' +
    (mixed ? '<a class="hub-scan" href="#app/lens'+(id === 'missions' ? '/objective' : '')+'">'+phoneGlyph('lens')+
      (id === 'missions' ? 'Read an objective' : 'Identify a vehicle')+'</a>' : mapProgress) + '</header>' +
    (links.length ? '<section class="hub-links" aria-label="Sections">'+links.map(([title, note, hash]) =>
      '<a class="hub-link" href="'+esc(hash)+'"><span><strong>'+esc(title)+'</strong><small>'+esc(note)+'</small>'+(hubLibraryCount(hash) ? '<em>'+esc(hubLibraryCount(hash))+'</em>' : '')+hubLibraryCovers(hash)+'</span>'+phoneGlyph('chevron')+'</a>').join('')+'</section>' : '') +
    (sets.length ? '<section class="hub-sets" aria-labelledby="hub-sets-title"><h2 id="hub-sets-title">On the map</h2>'+(mixed ? mapProgress : '')+'<ul>'+sets.map(entry =>
      '<li><a class="hub-set" href="#app/'+app.id+'/'+entry.index+'"><span class="hub-set-name"><strong>'+esc(entry.label)+'</strong><small>'+entry.found+' of '+entry.rows.length.toLocaleString('en-GB')+' found</small>'+hubMeter(entry.found, entry.rows.length)+hubSetCovers(entry)+'</span></a>' +
      '<a class="hub-map" href="'+esc(hubSetMapHash(entry.set))+'" aria-label="Show '+esc(entry.label)+' on the map">'+phoneGlyph('pin')+'<span>Map</span></a></li>').join('')+'</ul>' +
      '<p class="hub-note">Positions are community-reported and credited in the map. Check individual reports in game.</p></section>' : '') +
    hubAbsentNote(app) +
    (!sets.length && !links.length ? '<p class="hub-note">Nothing is recorded for this app in the current edition.</p>' : '') + '</article>';
  // Reuse one of the visible, story-filtered covers rather than fetching a separate hero.
  const cover = main.querySelector('.hub-covers img');
  if (cover) {
    cover.className = 'hub-lead';
    cover.alt = '';
    cover.loading = 'eager';
    main.querySelector('.hub-hero').prepend(cover);
  }
}
function renderHubList(app, entry) {
  const key = app.id+'/'+entry.index;
  if (hubListState.key !== key) hubListState = {key, query:'', district:'', limit:60, hideFound:false};
  const districts = [...new Set(entry.rows.map(row => row.district).filter(Boolean))].sort();
  main.innerHTML = '<article class="hub hub-list" style="'+appPaint(app)+'">' +
    '<header class="hub-list-head"><a class="hub-up" href="#app/'+app.id+'">'+phoneGlyph('back')+esc(app.name)+'</a><h1>'+esc(entry.label)+'</h1>' +
    '<div class="hub-list-progress"></div>' +
    '<div class="hub-list-tools"><label class="hub-search">'+phoneGlyph('search')+'<input type="search" maxlength="80" placeholder="Filter this list…" aria-label="Filter '+esc(entry.label)+'" value="'+esc(hubListState.query)+'"></label>' +
    (districts.length > 1 ? '<select aria-label="District"><option value="">All districts</option>'+districts.map(d => '<option'+(d === hubListState.district ? ' selected' : '')+'>'+esc(d)+'</option>').join('')+'</select>' : '') +
    '<label class="hub-toggle"><input type="checkbox"'+(hubListState.hideFound ? ' checked' : '')+'> Hide found</label>' +
    '<a class="button hub-show" href="'+esc(hubSetMapHash(entry.set))+'">'+phoneGlyph('pin')+'Show all on map</a></div></header>' +
    discoveryHiddenNote(entry.rows, row => entry.set[0] === 'layer' ? discoveryLayer(row) === entry.set[1] : row.type === entry.set[1])+'<ol class="hub-rows"></ol><p class="hub-note">Positions are community-reported. Check individual reports in game.</p></article>';
  const list = main.querySelector('.hub-rows'), progress = main.querySelector('.hub-list-progress');
  const draw = () => {
    const found = discoveryFinds(), query = normalise(hubListState.query);
    const scope = entry.rows.filter(row => (!query || discoveryWords(row).includes(query)) && (!hubListState.district || row.district === hubListState.district));
    const rows = hubListState.hideFound ? scope.filter(row => !found.has(row.id)) : scope;
    const done = scope.filter(row => found.has(row.id)).length;
    progress.innerHTML = '<strong>'+done+' of '+scope.length.toLocaleString('en-GB')+' found'+(query?' in results':hubListState.district?' in '+esc(hubListState.district):'')+'</strong>'+hubMeter(done, scope.length);
    list.innerHTML = rows.slice(0, hubListState.limit).map(row =>
      '<li'+(found.has(row.id) ? ' class="is-found"' : '')+'><label class="hub-check"><input type="checkbox" data-hub-found="'+esc(row.id)+'"'+(found.has(row.id) ? ' checked' : '')+' aria-label="Found: '+esc(discoveryName(row))+'"><span aria-hidden="true">'+phoneGlyph('check')+'</span></label>' +
      '<a class="hub-row" href="'+discoveryPinHref(row.id)+'">'+discoveryThumb(row,'hub-thumb')+'<strong>'+esc(discoveryName(row))+'</strong><small>'+esc([discoveryType(row) !== entry.label ? discoveryType(row) : '', discoveryArea(row)].filter(Boolean).join(' · ') || 'Leonida')+'</small></a>' +
      '<a class="hub-map" href="'+discoveryPinHref(row.id)+'" aria-label="Show '+esc(discoveryName(row))+' on the map">'+phoneGlyph('pin')+'</a></li>').join('') +
      (rows.length > hubListState.limit ? '<li class="hub-more"><button type="button" class="button" data-hub-more>Show more ('+(rows.length - hubListState.limit).toLocaleString('en-GB')+' left)</button></li>' : '') +
      (rows.length ? '' : '<li class="hub-empty">No matches in this list.</li>');
  };
  draw();
  main.querySelector('.hub-search input').addEventListener('input', event => { hubListState.query = event.target.value; hubListState.limit = 60; draw(); });
  main.querySelector('.hub-list-tools select')?.addEventListener('change', event => { hubListState.district = event.target.value; hubListState.limit = 60; draw(); });
  main.querySelector('.hub-toggle input').addEventListener('change', event => { hubListState.hideFound = event.target.checked; draw(); });
  list.addEventListener('click', event => {
    if (event.target.closest('[data-hub-more]')) { hubListState.limit += 60; draw(); }
  });
  list.addEventListener('change', event => {
    const id = event.target.dataset.hubFound;
    if (!id) return;
    if (discoverySetFound(id, event.target.checked)) phoneTap(12);
    const focus = id;
    draw();
    list.querySelector('[data-hub-found="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
  });
}

// Settings. Device preferences live in shellPrefs; playthrough settings keep their existing dialogs.
function renderSettings() {
  const prefs = shellPrefs(), dock = phoneDock();
  const row = (title, note, control) => '<div class="set-row"><span><strong>'+title+'</strong>'+(note ? '<small>'+note+'</small>' : '')+'</span>'+control+'</div>';
  const toggle = (key, on, label) => '<label class="set-switch"><input type="checkbox" role="switch" data-shell-pref="'+key+'"'+(on ? ' checked' : '')+' aria-label="'+label+'"><i aria-hidden="true"></i></label>';
  const open = (label, attrs) => '<button type="button" class="button ghost" '+attrs+'>'+label+'</button>';
  const profile = typeof activeProfile === 'function' ? activeProfile()?.name || '' : '';
  main.innerHTML = '<article class="hub settings" style="--a:#9aa5b1;--b:#454e5a"><header class="hub-hero"><span class="hub-icon">'+phoneGlyph('settings')+'</span><div><p class="hub-brow">System</p><h1>Settings</h1><p>Everything here is saved on this device. No account is needed.</p></div></header>' +
    '<section class="set-group" aria-labelledby="set-opening"><h2 id="set-opening">Opening and music</h2>' +
    row('Play the opening on launch', 'The character and location sequence shown when the app starts.', toggle('intro', prefs.intro, 'Play the opening on launch')) +
    row('Opening music', 'An original score generated on your device. Starts with the opening where the browser allows it.', toggle('music', prefs.music, 'Opening music')) +
    row('Music volume', '', '<input type="range" min="0" max="1" step="0.05" value="'+(Math.min(1, Math.max(0, Number(prefs.musicVolume) || 0)))+'" data-shell-range="musicVolume" aria-label="Opening music volume">') +
    row('Replay the opening', '', open('Play now', 'data-action="studio-replay"')) +
    row('Interface sounds and radio', 'Volume for taps, cues and station previews.', open('Sound settings', 'data-preferences="sound"')) + '</section>' +
    '<section class="set-group" aria-labelledby="set-phone"><h2 id="set-phone">Phone</h2>' +
    '<div class="set-row set-stack"><span><strong>Appearance</strong><small>Choose how Home, All apps and navigation look. Automatic follows your device.</small></span>'+
    '<div class="set-coast" role="radiogroup" aria-label="Appearance">'+phoneAppearances.map(([id,name])=>
      '<button type="button" role="radio" data-shell-appearance="'+id+'" aria-checked="'+(phoneAppearance()===id)+'" tabindex="'+(phoneAppearance()===id ? 0 : -1)+'"><i aria-hidden="true"></i>'+name+'</button>').join('')+'</div></div>'+
    row('Classic pages', 'Show apps on swipeable Home pages in your saved order. Turn off for the All apps drawer.', toggle('classicPages', classicPhonePages(), 'Classic pages')) +
    '<div class="set-row set-stack"><span><strong>Wallpaper</strong></span><div class="set-walls" role="radiogroup" aria-label="Wallpaper">'+phoneWallpapers.map(([id, name]) =>
      '<button type="button" role="radio" aria-checked="'+(phoneWallpaper() === id)+'" tabindex="'+(phoneWallpaper() === id ? 0 : -1)+'" data-wallpaper="'+id+'" data-shell-wall="'+id+'"><i aria-hidden="true" style="background-image:'+phoneWallpaperImage(id, true)+'"></i><span>'+esc(name)+'</span></button>').join('')+'</div></div>' +
    '<div class="set-row set-stack"><span><strong>Dock</strong><small>Choose up to four apps to keep at the bottom of the home screen.</small></span><div class="set-dock">'+phoneApps.map(app =>
      '<label><input type="checkbox" data-shell-dock="'+app.id+'"'+(dock.includes(app.id) ? ' checked' : '')+'><span>'+esc(app.name)+'</span></label>').join('')+'</div></div>' +
    '<div class="set-row set-stack"><span><strong>Icon shape</strong><small>The outline of every app icon, here and across the app.</small></span><div class="set-shapes" role="radiogroup" aria-label="Icon shape">'+phoneIconShapes.map(([id, name]) =>
      '<button type="button" role="radio" aria-checked="'+(phoneIconShape() === id)+'" tabindex="'+(phoneIconShape() === id ? 0 : -1)+'" data-shell-shape="'+id+'"><i class="shell-chip" data-icon-shape="'+id+'" aria-hidden="true">'+phoneGlyph('settings')+'</i><span>'+esc(name)+'</span></button>').join('')+'</div></div>' +
    '<details class="set-order"><summary>Reorder apps on Classic pages</summary><div>'+
    '<label>App<select data-order-app></select></label><label>Move to<select data-order-pos></select></label>'+
    '<button type="button" class="button" data-order-move>Move app</button>'+
    '<button type="button" class="button ghost" data-order-reset>Restore default order</button>'+
    '<small role="status" data-order-status></small></div></details>' +
    row('Show app names', 'Show a caption on every Classic pages icon.', toggle('appNames', prefs.appNames === true, 'Show app names')) +
    ('vibrate' in navigator || phoneHapticBridge() ? row('Haptic feedback', 'A short vibration on taps, where the device supports it.', toggle('haptics', prefs.haptics, 'Haptic feedback')) : '') +
    ('wakeLock' in navigator ? row('Keep the screen awake', 'Handy while the phone sits beside your controller.', toggle('wake', prefs.wake, 'Keep the screen awake')) : '') +
    row('Colour scheme', '', open('Choose', 'data-preferences="palette"')) + '</section>' +
    deviceSettings()+
    '<section class="set-group" aria-labelledby="set-game"><h2 id="set-game">Game</h2>' +
    row('Story spoilers', 'Now: '+storyLevelSummary()+'.', open('Spoiler settings', 'data-preferences="spoilers"')) +
    row('For you', 'Your console, your interests and what the app remembers.', '<a class="button ghost" href="#app/you" aria-label="Open For you">Open</a>') +
    row('Voice studio', 'Optional narration for guides.', open('Open', 'data-preferences="narration"')) +
    row('Pause menu', 'The full menu of every section.', open('Open', 'data-action="menu"')) + '</section>' +
    '<section class="set-group" aria-labelledby="set-profile"><h2 id="set-profile">Profiles and sharing</h2>' +
    row(profile ? 'Playthrough: '+esc(profile) : 'Playing as a guest', 'No sign-in needed. Progress is stored on this device. Profiles are optional and let several players share one device.', '<a class="button ghost" href="#profiles">Manage profiles</a>') +
    row('Friends', 'Share a progress card with a friend. Optional.', '<a class="button ghost" href="#friends">Open</a>') +
    row('Back up or move progress', 'Export or import this playthrough as a file.', '<a class="button ghost" href="#session">My Session</a>') + '</section>' +
    '<section class="set-group" aria-labelledby="set-app"><h2 id="set-app">App</h2>' +
    // The Android app is already installed: the row is left out there, as the legacy Install button is (route-book.js).
    (packagedAndroid ? '' : row('Install Leonida Life', 'Add it to your home screen and use saved content offline.', open('Install', 'data-preferences="install"'))) +
    // Only where there is likely to be a keyboard: a mouse or trackpad, not a touch screen alone.
    (matchMedia('(hover: hover) and (pointer: fine)').matches ? row('Keyboard shortcuts', 'Press ? anywhere to see them.', open('Show', 'data-preferences="keys"')) : '') +
    row('Share Leonida Life', '', open('Share', 'data-shell-share')) +
    row('Show a QR code', 'A friend can scan it to open Leonida Life.', open('Show', 'data-preferences="qr"')) +
    row('Privacy', '', '<a class="button ghost" href="life/privacy.html">Read</a>') +
    row('Credits', 'Sources and licences.', '<a class="button ghost" href="#credits" aria-label="Open Credits">Open</a>') +
    row('About', '', '<a class="button ghost" href="#about" aria-label="Open About">Open</a>') +
    row('Version', 'Leonida Life '+leonidaVersion+'. Saved data from earlier versions carries over.', '') +
    '<p class="hub-note">Leonida Life is an unofficial fan companion by ELPABLO Studios. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive. Grand Theft Auto and related marks belong to their owners.</p></section></article>';
  const page = main.querySelector('.settings');
  wireDeviceSettings(page);
  wireSettingsFinder(page);
  const which = page.querySelector('[data-order-app]'), where = page.querySelector('[data-order-pos]');
  const drawOrder = selected => {
    const ids = phoneGridOrder();
    which.replaceChildren(...ids.map(id => new Option(phoneAppById.get(id).name,id)));
    where.replaceChildren(...ids.map((id,i) => new Option('Page '+(1+Math.floor(i/16))+' · '+(1+i%16)+' · '+phoneAppById.get(id).name,String(i))));
    if (ids.includes(selected)) which.value = selected;
    where.selectedIndex = which.selectedIndex;
  };
  drawOrder();
  which.onchange = () => { where.selectedIndex = which.selectedIndex; };
  page.querySelector('.set-order').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const reset = button.hasAttribute('data-order-reset'), id = which.value;
    const order = phoneGridOrder().filter(value => value !== id);
    order.splice(where.selectedIndex,0,id);
    setShellPref('gridOrder',reset ? [] : order);
    drawOrder(id);
    page.querySelector('[data-order-status]').textContent = reset ? 'Default order restored.' :
      phoneAppById.get(id).name+' moved to page '+(1+Math.floor(which.selectedIndex/16))+', position '+(1+which.selectedIndex%16)+'.';
  });
  page.addEventListener('change', event => {
    const target = event.target;
    if (target.dataset.shellPref) {
      setShellPref(target.dataset.shellPref, target.checked);
      if (target.dataset.shellPref === 'music' && !target.checked) leonidaScore.stop(.3);
    } else if (target.dataset.shellDock) {
      const picked = [...page.querySelectorAll('[data-shell-dock]:checked')].map(box => box.dataset.shellDock);
      if (picked.length > 4) { target.checked = false; notifyUser('The dock holds four apps. Remove one first.'); return; }
      if (!picked.length) { target.checked = true; notifyUser('Keep at least one app in the dock.'); return; }
      const homePins = phonePinLayout().home.map(id => picked.includes(id) ? null : id);
      setShellPrefs({dock:picked, dockEdited:true, homePins}, 'dock');
    }
  });
  page.addEventListener('input', event => {
    if (event.target.dataset.shellRange !== 'musicVolume') return;
    const volume = Number(event.target.value);
    setShellPref('musicVolume', volume);
    leonidaScore.setVolume(volume);
  });
  // Arrow keys step through a group of choices (wallpaper, icon shape), as they do through radio buttons, and Tab stops
  // once at each group, on the choice that is on (the others carry tabindex -1).
  page.addEventListener('keydown', event => {
    const radio = event.target.closest?.('[role=radio]'), step = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[event.key];
    if (!radio || !step || event.ctrlKey || event.metaKey || event.altKey) return;
    const group = [...radio.closest('[role=radiogroup]').querySelectorAll('[role=radio]')];
    const next = group[(group.indexOf(radio) + step + group.length) % group.length];
    event.preventDefault();
    next.focus();
    next.click();
  });
  page.addEventListener('click', async event => {
    const appearance = event.target.closest('[data-shell-appearance]');
    if (appearance) {
      setShellPref('appearance',appearance.dataset.shellAppearance);
      for (const button of page.querySelectorAll('[data-shell-appearance]')) {
        button.setAttribute('aria-checked',String(button===appearance));
        button.tabIndex = button===appearance ? 0 : -1;
      }
      return;
    }
    const shape = event.target.closest('[data-shell-shape]');
    if (shape) {
      setShellPref('iconShape', shape.dataset.shellShape);
      for (const button of page.querySelectorAll('[data-shell-shape]')) { button.setAttribute('aria-checked', String(button === shape)); button.tabIndex = button === shape ? 0 : -1; }
      return;
    }
    const wall = event.target.closest('[data-shell-wall]');
    if (wall) {
      setShellPref('wallpaper', wall.dataset.shellWall);
      for (const button of page.querySelectorAll('[data-shell-wall]')) { button.setAttribute('aria-checked', String(button === wall)); button.tabIndex = button === wall ? 0 : -1; }
      return;
    }
    if (!event.target.closest('[data-shell-share]')) return;
    // The packaged Android app and the local server have private addresses: share the public site instead.
    const url = discoveryShareURL('');
    try {
      if (navigator.share) await navigator.share({title:'Leonida Life', text:'An unofficial GTA VI companion with an interactive map of Leonida.', url});
      else { await navigator.clipboard.writeText(url); notifyUser('Link copied.'); }
    } catch (error) { if (error?.name !== 'AbortError') notifyUser('Sharing is not available here.'); }
  });
}
