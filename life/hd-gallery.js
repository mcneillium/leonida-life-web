let hdIndex = 0;
let hdZoom = false;
const hdFile = (item, size) => 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/' + item.id + '-' + size + '.webp';
const hdDimensions = item => item.native?.dimensions || item.dimensions;
const hdSurveyPoint = item => item.gameXY && [(item.gameXY[0]+16384)/32,(16384-item.gameXY[1])/32];
const hdImagePath = item => '#hd/' + item.collection + '/' + encodeURIComponent(item.id);
const hdCounterpart = item => typeof landmarkCounterparts === 'undefined' ? null : landmarkCounterparts[item.id];
const hdCounterpartPath = item => hdImagePath(item) + '/counterpart';
const floridaPlaceFor = photo => floridaPlaces.find(place => place.id === photo.placeId);
const floridaPhotoFor = place => floridaPhotos.find(photo => photo.placeId === place.id);
function hdCollection(section) {
  if (section === 'maps') return fieldMapEditions;
  if (section === 'florida') return floridaPhotos.filter(photo => {
    const place = floridaPlaceFor(photo);
    return place && storyFloridaShown(place);
  });
  return hdPhotos.filter(item => item.collection === section && storyPhotoShown(item));
}
function hdRecord(key) {
  if (/^\d+$/.test(key)) return hdPhotos[Number(key)];
  return fieldMapEditions.find(item => item.id === key) || hdCollection('florida').find(item => item.id === key);
}
let hdSelection = [];
let hdFieldViewer;
let hdReturnFocus;

function hdImageFile(item, size) {
  if (item.collection === 'florida') return ASSETS+'florida/'+item.id+(size === 'thumb' ? '-thumb' : '')+'.webp';
  if(item.collection==='wallpapers')return ASSETS+'plates/'+item.plateId+(size==='thumb'?'-thumb':'')+'.webp';
  return item.collection === 'maps' ? mapEditionFile(item, size + '.webp') : hdFile(item, size);
}

function hdTiles(items) {
  return items
    .map(item => {
      const place = item.collection === 'florida' ? floridaPlaceFor(item) : null;
      return '<button class="hd-tile" data-action="hd-open" data-id="' +
        (item.collection === 'maps' || item.collection === 'florida' ? item.id : hdPhotos.indexOf(item)) +
        '">' +
        picture(hdImageFile(item, 'thumb'), '', '', true, '(max-width: 600px) 48vw, 260px') +
        '<span><small>' +
        esc(item.region) +
        '</small><strong>' +
        esc(item.title) +
        '</strong>' +
        (place ? '<span class="hd-game-place">In Leonida · '+esc(place.name)+'</span>' : '') +
        (item.collection ? '<em>' + hdDimensions(item).join(' × ') + (hdCounterpart(item) ? ' · Florida comparison' : '') + '</em>' : '') +
        '</span></button>';
    })
    .join('');
}
function renderHdGallery() {
  const maps = fieldMapEditions;
  const requested = location.hash.split('/')[1];
  const section = ['maps', 'landmarks','florida','release','wallpapers','field','films','match','scenes','trophies'].includes(requested) ? requested : 'studio';
  const collections = [
    ['studio', 'Featured'], ['field','Field reports'], ['films','Film stills'],
    ['scenes','Only in Leonida'], ['florida','Real Florida'], ['release','Official photographs'],
    ['landmarks', 'Landmark photographs'], ['maps', 'Map editions'], ['wallpapers','Wallpapers']
  ];
  const galleryLink = ([id, name]) => '<a href="#hd/' + id + '" data-action="drawer-link"' +
    (id === section ? ' aria-current="page"' : '') + '>' +
    (id === 'match' ? phoneGlyph('lens') : '') + esc(name) + '</a>';
  const tabs = '<div class="hd-directory"><nav class="hd-collections" aria-label="Image collections">' +
    '<button type="button" aria-expanded="false" aria-controls="hd-albums">'+phoneGlyph('list')+'Collections</button>'+
    galleryLink(['match','Match a screenshot'])+'<div class="hd-rail" id="hd-albums">'+
    collections.map(galleryLink).join('')+'</div></nav></div>';
  const header = '<div class="page-shell hd-page'+(section === 'florida' ? ' hd-florida' : '')+'">' + pageHeading('FIELD PHOTOGRAPHY & CARTOGRAPHY', 'Leonida in HD',
    section === 'field' ? 'Explore player sightings. Reported points are separate from your completion checklist.' :
    section === 'films' ? 'Browse selected stills from five official films. Match a screenshot to find its time in a film.' :
    section === 'scenes' ? 'Open an official scene at its original size or play an animation from the GTA VI website.' :
    section === 'maps' ? 'Inspect the road network, compare mapping editions and explore a satellite mosaic at its original scale.' :
    section === 'florida' ? 'Explore real Florida through the places players recognise in Leonida.' :
    section === 'landmarks' ? 'Find a place by its sign, frontage or surroundings, then open the same position in the Field Atlas.' :
    section === 'release' ? 'Explore official location, character and edition photographs and zoom into each full-resolution frame.' :
    section === 'wallpapers' ? 'Choose the original artwork composed for your phone or desktop.' : section==='match'?'Identify a saved frame and open its catalogue record.':
    'Tour the six regions in official photographs, wallpaper artwork and films.') + tabs;
  requestAnimationFrame(() => {
    const nav = main.querySelector('.hd-collections');
    if (!nav) return;
    const toggle = nav.querySelector('button'), rail = nav.querySelector('.hd-rail');
    function reveal() {
      const active=rail.querySelector('[aria-current]');
      if (!active) return;
      if (rail.scrollWidth>rail.clientWidth)
        rail.scrollLeft+=active.getBoundingClientRect().left-rail.getBoundingClientRect().left-(rail.clientWidth-active.offsetWidth)/2;
      if (nav.scrollHeight>nav.clientHeight)
        nav.scrollTop+=active.getBoundingClientRect().top-nav.getBoundingClientRect().top-(nav.clientHeight-active.offsetHeight)/2;
    }
    toggle.onclick=()=>{
      toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
      reveal();
    };
    nav.onkeydown=e=>{
      if(e.key==='Escape' && toggle.offsetWidth && toggle.getAttribute('aria-expanded')==='true'){
        e.preventDefault();
        toggle.click();
        toggle.focus();
      }
    };
    reveal();
  });
  if(section==='field' || section==='films'){renderSurvey(header,section);return;}
  if(section==='match'){if(utilityKind==='hd' && utilityDialog.open)closeUtility();renderFrameSearch(header);return;}
  if(section==='scenes'){renderPublisherScenes(header);return;}
  // The trophy cabinet became the Trophies app in 2.1; its old links still work.
  if(section==='trophies'){if(utilityKind==='hd' && utilityDialog.open)closeUtility();const award=location.hash.split('/')[2];queueMicrotask(()=>navigate('#app/trophies'+(award?'/'+award:''),true));return;}
  if (section === 'maps') {
    main.innerHTML = header + '<div class="hd-grid hd-map-grid">' + hdTiles(maps) + '</div>' +
      '<p class="hd-return"><a class="button" href="#discover">Open Field Atlas</a></p></div>';
    syncHdDetail(section);
    return;
  }
  if (section === 'landmarks' || section === 'release' || section==='wallpapers' || section === 'florida') {
    const landmark = section === 'landmarks', wallpapers=section==='wallpapers', florida = section === 'florida';
    const records = hdCollection(section);
    const group = item => landmark ? item.region : item.series || item.region;
    const release = section === 'release';
    const groupOptions = [...new Set(records.map(group))].sort().map(name => '<option>'+esc(name)+'</option>').join('');
    const subjects = release ? [...new Set(records.filter(item => item.series === 'Screenshots').map(item => item.region))].sort() : [];
    main.innerHTML = header + '<div class="hd-filters"><label>' + (landmark?'Find a landmark':wallpapers?'Find a wallpaper':'Find a photograph') +
      '<input type="search" maxlength="100" placeholder="' + (florida?'Florida or Leonida':landmark?'Name, area or Florida counterpart':'Title, subject or series') + '"></label>' +
      '<label>' + (landmark || florida?'Area':wallpapers?'Format':'Subject or series') + '<select><option value="">' + (landmark || florida?'All areas':wallpapers?'All formats':'All photographs') + '</option>' +
      (release ? '<optgroup label="Subjects">'+subjects.map(name=>'<option value="subject:'+esc(name)+'">'+esc(name)+'</option>').join('')+
        '</optgroup><optgroup label="Series">'+groupOptions+'</optgroup>' : groupOptions) +
      '</select></label>' + (landmark ? '<label class="hd-counterpart-filter"><input type="checkbox">With real-world counterpart</label>' : '') +
      '</div><div class="hd-results-bar"><p class="hd-result-count" role="status"></p>'+
      '<button class="hd-reset" type="button" hidden>Clear filters</button></div><div class="hd-grid"></div></div>';
    const query = main.querySelector('.hd-filters input'), region = main.querySelector('.hd-filters select');
    const paired = main.querySelector('.hd-counterpart-filter input');
    const reset = main.querySelector('.hd-reset');
    reset.onclick=()=>{
      query.value=region.value='';
      if(paired)paired.checked=false;
      filter();
      query.focus();
    };
    const saved = history.state?.hdFilters;
    if (saved?.section === section) {
      query.value = saved.query || ''; region.value = saved.region || '';
      if (paired) paired.checked = !!saved.paired;
    }
    function filter() {
      const terms = normalise(query.value).split(/\s+/).filter(Boolean);
      reset.hidden=!(query.value || region.value || paired?.checked);
      const results = records.filter(item => {
        const pair = hdCounterpart(item);
        const searchable = [item.title, item.series, item.region, item.caption, item.surveyName, pair?.title, pair?.city];
        if (florida) searchable.push(floridaPlaceFor(item).name);
        const matchesGroup = !region.value || group(item) === region.value || (release && 'subject:'+item.region === region.value);
        return matchesGroup && (!paired?.checked || pair) &&
          terms.every(term => normalise(searchable.join(' ')).includes(term));
      });
      main.querySelector('.hd-grid').innerHTML = hdTiles(results);
      const noun=wallpapers?'wallpaper':'photograph';
      main.querySelector('.hd-result-count').textContent = results.length ? results.length+' '+noun+(results.length===1?'':'s') : 'No '+noun+'s match. Try another search.';
      history.replaceState({...history.state, hdFilters:{section, query:query.value, region:region.value, paired:!!paired?.checked}}, '');
    }
    query.addEventListener('input', filter);
    region.addEventListener('change', filter);
    paired?.addEventListener('change', filter);
    filter();
    syncHdDetail(section);
    return;
  }
  const films = broadcastCredits.filter(row => row.watch && row.art);
  main.innerHTML = header +
    '<div class="hd-grid">' +
    hdTiles(hdPhotos.slice(0, 6)) +
    '</div>' +
    '<section><h2>Rooftop wallpapers</h2><p>Separate frames are available for wide screens and phones.</p><div class="hd-grid hd-pair">' +
    hdTiles(hdPhotos.slice(6, 8)) +
    '</div></section>' +
    '<section class="hd-orbit"><div><h2>Florida from space</h2><p>A real-world reference from NASA’s astronaut photography collection. Follow the light along the coast from Miami towards the Keys.</p></div>' +
    hdTiles(hdPhotos.slice(8, 9)) +
    '</section>' +
    '<section><h2>Film room</h2><p>Official trailers open on the game’s website.</p><div class="hd-links">' +
    films.map(row => sourceLink(row.watch,row.title, 'media')).join('') +
    '</div></section>' +
    catalogAnchor('#catalog/group/Wallpapers','Browse wallpapers','class="button"') + ' ' + namedView('gallery', 'All gallery collections') +
    '</div>';
  syncHdDetail('studio');
}
function syncHdDetail(section) {
  const [, , id, ...extra] = location.hash.slice(1).split('/');
  const records = hdCollection(section);
  const record = records.find(row => row.id === id);
  const compare = !!(record && extra.length === 1 && extra[0] === 'counterpart' && hdCounterpart(record));
  const item = (!extra.length || compare) && record;
  if (!item) {
    if (utilityDialog.open && utilityDialog.dataset.utility === 'hd') closeUtility();
    if (hdReturnFocus?.collection === section) {
      const current = hdReturnFocus;
      hdReturnFocus = null;
      requestAnimationFrame(() => [...main.querySelectorAll('.hd-tile')].find(tile => hdRecord(tile.dataset.id) === current)?.focus({preventScroll:true}));
    }
    if (id) {
      const note = document.createElement('p');
      note.setAttribute('role', 'status');
      note.textContent = 'This image link could not be matched to the collection.';
      main.querySelector('.hd-collections').after(note);
    }
    return;
  }
  // A link from a Florida record keeps that record immediately behind the photo on Back.
  if (section !== 'florida' && !history.state?.hdImageEntry) {
    // Direct entry and links from Dispatch both get a collection to return to on Back.
    history.replaceState({...history.state, hdImageEntry:false}, '', '#hd/' + section);
    history.pushState({...history.state, hdImageEntry:true}, '', hdImagePath(item));
  }
  if (compare && !history.state?.hdCounterpartEntry) {
    history.pushState({...history.state, hdCounterpartEntry:true}, '', hdCounterpartPath(item));
  }
  if (utilityDialog.open && utilityDialog.dataset.utility === 'hd' && hdSelection[hdIndex] === item) {
    const details = utilityDialog.querySelector('.hd-counterpart');
    if (details && details.open !== compare) details.open = compare;
    return;
  }
  const visible = [...main.querySelectorAll('.hd-tile')].map(tile => hdRecord(tile.dataset.id));
  hdSelection = visible.includes(item) ? visible : records;
  hdIndex = hdSelection.indexOf(item);
  hdZoom = false;
  openUtility('hd');
}
function hdViewer() {
  if (hdSelection[hdIndex]?.collection) {
    return '<div class="hd-field-view"><p id="hd-stage-help" class="sr-only">Use the arrow keys to pan, plus and minus to zoom, and Home to fit. Pan controls are available after zooming.</p>' +
      '<div id="hd-stage" tabindex="0" role="region" aria-describedby="hd-stage-help hd-position"><div class="hd-plane"></div></div>' +
      '<div class="hd-toolrow"><div class="hd-scale-tools"><button type="button" class="button" data-scale="out" aria-label="Zoom out">−</button>' +
      '<output class="hd-scale" aria-label="Image scale"></output><button type="button" class="button" data-scale="in" aria-label="Zoom in">+</button>' +
      '<button type="button" class="button" data-scale="fit">Fit</button><button type="button" class="button" data-scale="native">Actual pixels</button></div>' +
      '<div class="hd-controls">' + action('hd-prev','Previous') + action('hd-next','Next') + '</div></div>' +
      '<details class="hd-pan-tools" hidden><summary>Pan image</summary><div role="group" aria-label="Pan image">' +
      [['up','↑'],['left','←'],['right','→'],['down','↓']].map(([name,icon]) =>
        '<button type="button" class="button" data-pan="'+name+'" aria-label="Pan '+name+'">'+icon+'</button>').join('') +
      '</div></details><span id="hd-position" class="sr-only"></span><span class="hd-pan-announcement sr-only" role="status"></span>' +
      '<div class="hd-caption"></div><p class="hd-image-status" role="status"></p></div>';
  }
  return (
    '<div id="hd-stage" tabindex="0" aria-label="Photo detail"></div><div class="hd-caption" aria-live="polite"></div><div class="hd-controls">' +
    action('hd-prev', 'Previous') +
    action('hd-zoom', 'Inspect detail') +
    action('hd-next', 'Next') +
    '</div>'
  );
}
function updateHdViewer() {
  hdFieldViewer?.destroy();
  hdFieldViewer = null;
  const item = hdSelection[hdIndex];
  if (item.collection) {
    hdFieldViewer = mountFieldImage(item);
    return;
  }
  const stage = utilityDialog.querySelector('#hd-stage');
  const zoom = utilityDialog.querySelector('[data-action="hd-zoom"]');
  stage.classList.toggle('zoomed', hdZoom);
  const image = new Image();
  image.alt = item.caption;
  const packaged = androidPhotoPack();
  if (!hdZoom && !packaged) {
    image.sizes = '(max-width: 750px) 92vw, (max-width: 1160px) 94vw, 1120px';
    image.srcset = ['screen', 'detail']
      .map((key) => hdFile(item, key) + ' ' + item.sizes[key][0] + 'w')
      .join(', ');
  } else if (hdZoom) {
    image.style.width = item.sizes.detail[0] + 'px';
  }
  image.onerror = () => {
    if (!image.isConnected) return;
    const preview = new Image();
    preview.alt = item.caption;
    preview.onerror = () => {
      if (preview.isConnected)
        utilityDialog.querySelector('.hd-image-status').textContent = 'Image unavailable. Reconnect to try again.';
    };
    stage.replaceChildren(preview);
    preview.src = hdFile(item, 'thumb');
    stage.classList.remove('zoomed');
    zoom.textContent = 'Retry HD image';
    zoom.setAttribute('aria-pressed', 'false');
    hdZoom = false;
    utilityDialog.querySelector('.hd-image-status').textContent =
      'HD image unavailable. Showing the small preview.';
  };
  stage.replaceChildren(image);
  image.src = hdFile(item, packaged ? 'thumb' : hdZoom ? 'detail' : 'screen');
  stage.scrollTop = stage.scrollLeft = 0;
  zoom.textContent = hdZoom ? 'Fit image' : 'Inspect detail';
  zoom.setAttribute('aria-pressed', String(hdZoom));
  utilityDialog.querySelector('.hd-caption').innerHTML =
    kicker(item.region) +
    '<h3>' +
    esc(item.title) +
    '</h3><p>' +
    esc(item.caption) +
    '</p><p class="fine">' +
    esc(pictureKind(item.author)) +
    '</p><p class="hd-image-status" role="status"></p><div class="hd-links">' +
    sourceLink(item.original, 'View full resolution · ' + item.dimensions.join(' × '), 'media') +
    '</div>';
  if (packaged && (hdZoom || !navigator.connection?.saveData)) {
    upgradePhoto(image, hdFile(item, hdZoom ? 'detail' : 'screen'), () => utilityDialog.open, () => {
      utilityDialog.querySelector('.hd-image-status').textContent = 'HD unavailable. Showing the saved preview.';
      zoom.textContent = 'Retry HD image';
      zoom.setAttribute('aria-pressed', 'false');
      hdZoom = false;
      stage.classList.remove('zoomed');
    });
  }
}
function moveHd(step) {
  hdIndex = (hdIndex + step + hdSelection.length) % hdSelection.length;
  if (hdSelection[hdIndex].collection === 'florida' || (history.state?.hdImageEntry && hdSelection[hdIndex].collection))
    history.replaceState(history.state, '', hdImagePath(hdSelection[hdIndex]));
  hdZoom = false;
  updateHdViewer();
}

function mountCounterpart(item, tools, on) {
  const pair = hdCounterpart(item);
  if (!pair) return;
  const field = tools.closest('.hd-field-view');
  const details = document.createElement('details');
  details.className = 'hd-counterpart';
  const views = [
    {label:'GTA VI', title:item.title, caption:item.caption, credit:pictureKind(item.author), dimensions:hdDimensions(item),
      preview:hdImageFile(item,'screen'), original:'https://mcneillium.github.io/leonida-life-media/life/assets/hd/' + item.id + '-original.jpg'},
    {label:'Florida', title:pair.title, caption:pair.caption, credit:'Photograph of the real place',
      dimensions:pair.dimensions, preview:'https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/' + item.id + '-screen.webp',
      original:'https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/' + item.id + '-original.jpg'},
  ];
  details.innerHTML = '<summary>Real-world counterpart <span>' + esc(pair.title) + '</span></summary>' +
    '<div class="hd-counterpart-body"><p>' + esc(pair.comparison) + '</p><div class="hd-counterpart-grid">' +
    views.map((view, index) => '<figure><figcaption><small>' + esc(view.label) + '</small><strong>' + esc(view.title) +
      '</strong></figcaption><div class="hd-counterpart-frame" role="region" aria-label="' + esc(view.title) +
      ' photograph" tabindex="0"><img alt="' + esc(view.caption) + '"></div><p class="fine">' + esc(view.credit) +
      ' · ' + view.dimensions.join(' × ') + ' px</p><button type="button" class="button" data-inspect="' + index +
      '" aria-pressed="false">Inspect ' + esc(view.label) + ' pixels</button></figure>').join('') +
    '</div><p class="fine">' + esc(pair.city) + ' · survey position ' + pair.realXY.map(number => number.toFixed(5)).join(', ') +
    '. The photographer and licence are on <a href="#credits" data-action="drawer-link">Credits</a>.</p><p role="status"></p></div>';
  tools.after(details);
  const frames = [...details.querySelectorAll('.hd-counterpart-frame')];
  const buttons = [...details.querySelectorAll('[data-inspect]')];
  const status = details.querySelector('[role="status"]');
  let tilePlane;
  const tiles = new Map();
  function drawTiles() {
    if (!tilePlane?.isConnected) return;
    const frame = frames[1], [width,height] = pair.dimensions, edge = pair.tileSize;
    const left = frame.scrollLeft, top = frame.scrollTop, visible = new Set();
    for (let y = Math.floor(top / edge); y < Math.ceil(Math.min(height, top + frame.clientHeight) / edge); y++)
      for (let x = Math.floor(left / edge); x < Math.ceil(Math.min(width, left + frame.clientWidth) / edge); x++) {
        const key = x + '-' + y;
        visible.add(key);
        if (tiles.has(key)) continue;
        const tile = new Image();
        tile.alt = '';
        const overlap = pair.tileOverlap, w = Math.min(edge,width-x*edge), h = Math.min(edge,height-y*edge);
        const l = x ? overlap : 0, t = y ? overlap : 0;
        const r = Math.min(overlap,width-x*edge-w), b = Math.min(overlap,height-y*edge-h);
        Object.assign(tile.style, {left:x*edge-l+'px',top:y*edge-t+'px',width:w+l+r+'px',height:h+t+b+'px',
          clipPath:'inset(' + [t,r,b,l].map(value => value+'px').join(' ') + ')'});
        tile.onerror = () => { if (tile.isConnected) status.textContent = 'A detail tile is unavailable. The preview remains visible.'; };
        tile.src = 'https://mcneillium.github.io/leonida-life-media/life/assets/counterparts/' + item.id + '/' + key + '.jpg';
        tilePlane.append(tile); tiles.set(key,tile);
      }
    for (const [key,tile] of tiles) if (!visible.has(key)) { tile.remove(); tiles.delete(key); }
  }
  if (pair.tileSize) {
    on(frames[1], 'scroll', drawTiles);
    on(window, 'resize', drawTiles);
  }
  function show(index, native) {
    const frame = frames[index], image = frame.querySelector('img'), view = views[index];
    frame.classList.toggle('native', native);
    if (index === 1 && pair.tileSize) {
      tilePlane?.remove(); tiles.clear(); tilePlane = null;
      image.src = view.preview;
      image.classList.toggle('tile-base',native);
      if (native) {
        tilePlane = document.createElement('div');
        tilePlane.className = 'hd-counterpart-tiles';
        tilePlane.style.width = view.dimensions[0] + 'px';
        tilePlane.style.height = view.dimensions[1] + 'px';
        image.style.width = tilePlane.style.width;
        image.style.height = tilePlane.style.height;
        frame.append(tilePlane);
      } else {
        image.style.removeProperty('width'); image.style.removeProperty('height');
      }
    } else {
      image.src = native ? view.original : view.preview;
    }
    buttons[index].setAttribute('aria-pressed', String(native));
    buttons[index].textContent = (native ? 'Fit ' : 'Inspect ') + view.label + (native ? ' photograph' : ' pixels');
    frame.scrollTo(0,0);
    if (tilePlane) drawTiles();
    if (native) frame.focus({preventScroll:true});
  }
  for (const [index, frame] of frames.entries()) {
    const [width, height] = views[index].dimensions;
    frame.style.setProperty('--hd-counterpart-aspect', width + ' / ' + height);
    let drag;
    on(frame,'pointerdown',event => {
      if (event.pointerType !== 'mouse' || event.button || !frame.classList.contains('native')) return;
      event.preventDefault();
      frame.focus({preventScroll:true});
      frame.setPointerCapture(event.pointerId);
      drag = {x:event.clientX,y:event.clientY,left:frame.scrollLeft,top:frame.scrollTop};
    });
    on(frame,'pointermove',event => {
      if (drag) frame.scrollTo(drag.left+drag.x-event.clientX, drag.top+drag.y-event.clientY);
    });
    on(frame,'lostpointercapture',() => { drag = null; });
    on(frame,'keydown',event => {
      if (event.ctrlKey || event.metaKey || event.altKey) { event.stopPropagation(); return; }
      if (!frame.classList.contains('native')) return;
      const delta = {ArrowLeft:[-80,0], ArrowRight:[80,0], ArrowUp:[0,-80], ArrowDown:[0,80]}[event.key];
      if (!delta) return;
      event.preventDefault(); event.stopPropagation();
      frame.scrollBy(...delta);
    });
    on(frame.querySelector('img'), 'error', () => {
      status.textContent = views[index].label + ' image unavailable at this size on this device.';
      if (frame.classList.contains('native')) show(index, false);
    });
    on(buttons[index], 'click', () => {
      const native = !frame.classList.contains('native');
      status.textContent = native ? views[index].label + ' at actual pixels. Drag, scroll or use the arrow keys to explore.' : '';
      show(index, native);
    });
  }
  on(details, 'toggle', () => {
    field.classList.toggle('is-comparing', details.open);
    if (details.open) {
      frames.forEach((frame,index) => { if (!frame.querySelector('img').hasAttribute('src')) show(index,false); });
      if (location.hash === hdImagePath(item))
        history.pushState({...history.state, hdCounterpartEntry:true}, '', hdCounterpartPath(item));
    } else if (location.hash === hdCounterpartPath(item) && history.state?.hdCounterpartEntry) {
      history.back();
    }
  });
  details.open = location.hash === hdCounterpartPath(item);
}

function mountFieldImage(item) {
  const stage = utilityDialog.querySelector('#hd-stage');
  const plane = stage.querySelector('.hd-plane');
  const caption = utilityDialog.querySelector('.hd-caption');
  const tools = utilityDialog.querySelector('.hd-toolrow');
  const panTools = utilityDialog.querySelector('.hd-pan-tools'), positionLabel = utilityDialog.querySelector('#hd-position');
  const readerStatus = utilityDialog.querySelector('.hd-pan-announcement');
  readerStatus.textContent = item.title + (hdSelection.length > 1 ? '. Image ' + (hdIndex + 1) + ' of ' + hdSelection.length + '.' : '.');
  stage.setAttribute('aria-label', item.title + ' image explorer');
  panTools.open = false;
  const status = utilityDialog.querySelector('.hd-image-status');
  const isMap = item.collection === 'maps';
  const floridaPlace = item.collection === 'florida' ? floridaPlaceFor(item) : null;
  const [width, height] = item.dimensions;
  const nativeScale = item.native ? 2 ** (item.native.sourceLevel - item.sourceLevel) : 1;
  utilityDialog.querySelector('#utility-title').textContent = isMap ? 'Map editions' :
    floridaPlace ? 'Real Florida' : item.collection === 'release' ? 'Official photographs' : item.collection==='wallpapers'?'Official wallpapers':'Landmark photographs';
  stage.classList.toggle('landscape-photo', !isMap && width >= height);
  stage.style.setProperty('--hd-preview-aspect', width + ' / ' + height);
  const abort = new AbortController();
  const on = (node, event, handler, options = {}) => node.addEventListener(event, handler, {...options, signal:abort.signal});
  let centreX = width / 2, centreY = height / 2, scale = 0, fitting = true, frame = 0;
  let original = null, unavailable = false;
  const tiles = new Map(), pointers = new Map();
  const limit = (value, a, b) => Math.min(Math.max(value, a), b);
  const fit = () => Math.min(stage.clientWidth / width, stage.clientHeight / height, 1);
  const point = event => {
    const rect = stage.getBoundingClientRect();
    return {x:event.clientX - rect.left - rect.width / 2, y:event.clientY - rect.top - rect.height / 2};
  };
  const preview = new Image();
  preview.className = 'hd-plane-preview';
  preview.alt = item.caption;
  preview.draggable = false;
  plane.replaceChildren(preview);
  stage.querySelector('.hd-compare-window')?.remove();
  utilityDialog.querySelector('.hd-compare-tools')?.remove();
  utilityDialog.querySelector('.hd-counterpart')?.remove();
  tools.closest('.hd-field-view').classList.remove('is-comparing');
  let comparison = null;
  status.textContent = '';
  tools.querySelectorAll('[data-action]').forEach(button => {button.disabled = hdSelection.length < 2;});
  const position = hdSurveyPoint(item);
  const mapLink = position && validDiscoveryPoint(...position) ? '<a href="#discover/point/' +
    position.map(discoveryNumber).join('/') + '" data-action="drawer-link">Show in Field Atlas</a>' : '';
  const sceneRegion=item.collection==='scenes' && regions.find(r=>r.title===item.region || (item.region==='Mount Kalaga' && r.id==='mount-kalaga-national-park'));
  const pin = floridaPlace?.pin && discoveryRecords().byId.get(floridaPlace.pin);
  const floridaMap = pin && storyPinShown(pin) && !(state.spoilers && pin.kind === 'safehouse')
    ? '<a href="'+esc(discoveryPinHref(pin.id))+'" data-action="drawer-link">Show on game map</a>' : '';
  const links = floridaPlace
    ? '<a href="#catalog/florida/'+esc(floridaPlace.id)+'" data-action="drawer-link">In Leonida · '+esc(floridaPlace.name)+'</a>'+floridaMap
    : mapLink + (sceneRegion?'<a href="#atlas/'+sceneRegion.id+'" data-action="drawer-link">Open region in the atlas</a>':'') +
      '<a href="#assistant/image/'+encodeURIComponent(item.id)+'" data-action="drawer-link">Ask Intel about this image</a>' +
      (isMap ? '' : item.collection==='wallpapers'?wallpaperActions(item):sourceLink(item.original, 'View original photograph', 'media'));
  caption.innerHTML = kicker(item.region) + '<h3>' + esc(item.title) + '</h3><p>' + esc(item.caption) +
    '</p><p class="fine">' + (floridaPlace ? 'Real Florida photograph' : esc(pictureKind(item.author))) + ' · ' + hdDimensions(item).join(' × ') + ' px</p>' +
    '<div class="hd-links">' + links + '</div>';
  const resolution=caption.querySelector('.fine');
  let detailButton;
  const removeDetailButton=()=>{
    if(detailButton && detailButton===document.activeElement)stage.focus({preventScroll:true});
    detailButton?.remove();
  };
  const sourceKind=floridaPlace?'Real Florida photograph':pictureKind(item.author);
  const showSize=image=>{
    if(isMap || !image.naturalWidth || abort.signal.aborted)return;
    if(image===original)removeDetailButton();
    const label=image===original?'Original':image.naturalWidth>=1600?'HD':'Preview';
    resolution.textContent=sourceKind+' · '+label+' · '+image.naturalWidth+' × '+image.naturalHeight+' px';
  };
  on(preview,'load',()=>showSize(original?.isConnected?original:preview));
  const wallpaper = hdPhoneWallpapers.find(([id]) => item.id === 'rsg-release-' + id);
  if (wallpaper && storyPhotoShown(item)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button ghost';
    button.textContent = 'Use as phone wallpaper';
    on(button, 'click', () => {
      setShellPref('wallpaper', wallpaper[0]);
      notifyUser('Phone wallpaper set to ' + wallpaper[1] + '.');
    });
    caption.querySelector('.hd-links').append(button);
  }
  mountCounterpart(item, tools, on);

  function error(message) {
    if (!stage.isConnected || abort.signal.aborted) return;
    unavailable = true;
    if (status.querySelector('button')) return;
    status.textContent = message + ' ';
    const retry = document.createElement('button');
    retry.type = 'button'; retry.className = 'button'; retry.textContent = 'Retry image';
    retry.onclick = () => { if (hdSelection[hdIndex] === item) updateHdViewer(); };
    status.append(retry);
  }
  preview.onerror = () => {
    if (preview.dataset.fallback) { error('Image unavailable on this device.'); return; }
    preview.dataset.fallback = 'true';
    preview.src = hdImageFile(item, 'thumb');
    error('Full preview unavailable. Showing the small preview when available.');
  };
  const detail = item.detailFile ? ASSETS+item.detailFile[0] : item.sizes?.detail && hdFile(item,'detail');
  const screen = hdImageFile(item, 'screen');
  const packaged = androidPhotoPack();
  if (packaged && !isMap && item.collection !== 'wallpapers') {
    // Real Florida and selected press photos have device previews at their usual
    // path. The other gallery records have their own packaged thumbnail.
    preview.src = floridaPlace ? screen : packaged[detail] ? detail : hdImageFile(item, 'thumb');
    const full = packaged[screen] || packaged[detail] || screen;
    if (full !== preview.getAttribute('src')) {
      const download = () => {
        status.replaceChildren();
        upgradePhoto(preview, full, () => !abort.signal.aborted && utilityDialog.open,
          () => offer('Retry image', 'HD unavailable. Showing the saved preview. '));
      };
      const offer = (label, message) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'button'; button.textContent = label;
        on(button, 'click', download);
        status.replaceChildren(message, button);
      };
      if (navigator.connection?.saveData) offer('Load HD photo', '');
      else download();
    }
  } else {
    preview.src = screen;
    if (detail && !isMap && detail!==screen) {
      const load=async()=>{
        if(abort.signal.aborted || original?.isConnected || button.hasAttribute('aria-disabled'))return;
        button.setAttribute('aria-disabled','true');button.textContent='Loading HD photo…';
        let failed=false;
        await upgradePhoto(preview,detail,()=>!abort.signal.aborted && !original?.isConnected,()=>{failed=true;});
        if(!failed || original?.isConnected || abort.signal.aborted){removeDetailButton();return;}
        button.textContent='Retry HD photo';button.removeAttribute('aria-disabled');
        caption.querySelector('.hd-links').append(button);
      };
      const button=document.createElement('button');
      button.type='button';button.className='button ghost';button.textContent='Load HD photo';
      detailButton=button;
      on(button,'click',load);
      if(!navigator.connection?.saveData && stage.clientWidth*devicePixelRatio>item.sizes.screen[0])load();
      else caption.querySelector('.hd-links').append(button);
    }
  }

  function updateTiles(edition, layer, cache, left, top, shownWidth, shownHeight) {
    const needed = new Set();
    const pixelScale = scale * Math.min(devicePixelRatio || 1, 2);
    const layers = [];
    if (pixelScale * edition.dimensions[0] > edition.sizes.screen[0]) layers.push(edition);
    if (edition.native && pixelScale > 1) layers.push(edition.native);
    for (const source of layers) {
      const fine = source !== edition;
      const factor = fine ? 2 ** (source.sourceLevel - edition.sourceLevel) : 1;
      const offsetX = fine ? (source.tileOrigin[0] / factor - edition.tileOrigin[0]) * 256 : 0;
      const offsetY = fine ? (source.tileOrigin[1] / factor - edition.tileOrigin[1]) * 256 : 0;
      const [w,h] = source.dimensions;
      const tile = source.tileSize, edge = tile * scale / factor;
      const x0 = left + offsetX * scale, y0 = top + offsetY * scale;
      const startX = Math.max(0, Math.floor(-x0 / edge)), startY = Math.max(0, Math.floor(-y0 / edge));
      const stopX = Math.min(Math.ceil(w / tile), Math.ceil((shownWidth - x0) / edge));
      const stopY = Math.min(Math.ceil(h / tile), Math.ceil((shownHeight - y0) / edge));
      for (let y = startY; y < stopY; y++) for (let x = startX; x < stopX; x++) {
        const key = (fine ? 'native/' : '') + x + '-' + y;
        needed.add(key);
        if (cache.has(key)) continue;
        const tileImage = new Image();
        tileImage.className = 'hd-map-tile';
        tileImage.alt = ''; tileImage.draggable = false;
        Object.assign(tileImage.style, {left: offsetX + x * tile / factor + 'px', top: offsetY + y * tile / factor + 'px',
          zIndex:fine?'2':'1', width:Math.min(tile, w - x * tile) / factor + 'px', height:Math.min(tile, h - y * tile) / factor + 'px'});
        tileImage.onerror = () => {
          if (cache.get(key) !== tileImage) return;
          tileImage.hidden = true;
          error('Some detailed map tiles are unavailable. The overview remains visible.');
        };
        cache.set(key, tileImage); layer.append(tileImage);
        tileImage.src = mapEditionFile(edition, key + '.' + source.tileFormat);
      }
    }
    for (const [key, node] of cache) if (!needed.has(key)) { node.remove(); cache.delete(key); }
  }
  function paint() {
    frame = 0;
    if (!stage.isConnected || abort.signal.aborted) return;
    const viewWidth = stage.clientWidth, viewHeight = stage.clientHeight;
    if (!viewWidth || !viewHeight) return;
    const base = fit();
    scale = fitting ? base : limit(scale, base, nativeScale);
    const halfW = Math.min(width / 2, viewWidth / (2 * scale)), halfH = Math.min(height / 2, viewHeight / (2 * scale));
    centreX = limit(centreX, halfW, width - halfW);
    centreY = limit(centreY, halfH, height - halfH);
    const left = viewWidth / 2 - centreX * scale, top = viewHeight / 2 - centreY * scale;
    Object.assign(plane.style, {width: width + 'px', height: height + 'px',
      transform:'translate(' + left + 'px,' + top + 'px) scale(' + scale + ')'});
    hdZoom = scale > base + .0001;
    stage.classList.toggle('is-pannable', hdZoom);
    const percent = scale / nativeScale * 100;
    const scaleText = (percent < 10 ? Number(percent.toFixed(1)) : Math.round(percent)) + '%';
    const scaleLabel = tools.querySelector('.hd-scale');
    if (scaleLabel.textContent !== scaleText) scaleLabel.textContent = scaleText;
    panTools.hidden = !hdZoom;
    const positionText = hdZoom ? 'View centre ' + Number((centreX / width * 100).toFixed(1)) + '% from the left, ' +
      Number((centreY / height * 100).toFixed(1)) + '% from the top.' : 'Full image in view.';
    if (positionLabel.textContent !== positionText) positionLabel.textContent = positionText;
    tools.querySelector('[data-scale="out"]').disabled = !hdZoom;
    tools.querySelector('[data-scale="in"]').disabled = scale >= nativeScale - .0001;
    tools.querySelector('[data-scale="fit"]').setAttribute('aria-pressed', String(!hdZoom));
    tools.querySelector('[data-scale="native"]').setAttribute('aria-pressed', String(scale >= nativeScale - .0001));
    if (isMap) {
      if (!comparison || comparison.percent < 100)
        updateTiles(item, plane, tiles, left, top, viewWidth, viewHeight);
      if (comparison) {
        const other = comparison.item;
        // Both editions use the source's 256-pixel tiles and the same registered coordinate grid.
        const x = left + (other.tileOrigin[0] - item.tileOrigin[0]) * item.tileSize * scale;
        const y = top + (other.tileOrigin[1] - item.tileOrigin[1]) * item.tileSize * scale;
        comparison.plane.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
        if (comparison.window.clientWidth)
          updateTiles(other, comparison.plane, comparison.tiles, x, y, comparison.window.clientWidth, viewHeight);
      }
    }
    else if (!floridaPlace && !original && hdZoom && !unavailable &&
        (scale >= nativeScale || scale * width * Math.min(devicePixelRatio || 1, 2) > (preview.naturalWidth || item.sizes?.screen?.[0] || 0))) {
      original = new Image();
      original.className = 'hd-plane-original'; original.alt = ''; original.draggable = false;
      original.onload = () => { if (!abort.signal.aborted) {plane.append(original);showSize(original);} };
      original.onerror = () => error('Original photograph unavailable. The preview remains visible.');
      original.src = item.file || 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/' + item.id + '-original.jpg';
    }
  }
  function repaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function zoom(next, from = {x:0, y:0}, to = from) {
    const previous = scale || fit();
    scale = limit(next, fit(), nativeScale);
    fitting = scale <= fit() + .0001;
    centreX += from.x / previous - to.x / scale;
    centreY += from.y / previous - to.y / scale;
    repaint();
  }
  if (item.tileOrigin) {
    const block = document.createElement('div');
    block.className = 'hd-compare-tools';
    const otherMaps = fieldMapEditions.filter(other => other !== item && other.sourceLevel === item.sourceLevel && other.tileOrigin);
    block.innerHTML = '<label>Compare with<select><option value="">Single map</option>' +
      otherMaps.map(other => '<option value="' + esc(other.id) + '">' + esc(other.title) + '</option>').join('') +
      '</select></label><label class="hd-divider" hidden><span>Comparison divider <b aria-hidden="true">50%</b></span>' +
      '<input type="range" min="0" max="100" value="50"><span class="hd-divider-legend" aria-hidden="true"></span></label>';
    tools.after(block);
    const choice = block.querySelector('select'), divider = block.querySelector('.hd-divider'), range = divider.querySelector('input');
    on(block, 'keydown', event => { if (event.key.startsWith('Arrow')) event.stopPropagation(); });
    on(choice, 'change', () => {
      comparison?.window.remove();
      comparison?.tiles.clear();
      comparison = null;
      const other = otherMaps.find(map => map.id === choice.value);
      divider.hidden = !other;
      if (other) {
        const window = document.createElement('div'), layer = document.createElement('div'), img = new Image();
        window.className = 'hd-compare-window';
        layer.className = 'hd-plane';
        layer.style.width = other.dimensions[0] + 'px'; layer.style.height = other.dimensions[1] + 'px';
        img.className = 'hd-plane-preview'; img.alt = other.title + ' comparison layer';
        img.onerror = () => error('The comparison overview is unavailable.');
        img.src = hdImageFile(other, 'screen');
        layer.append(img); window.append(layer); stage.append(window);
        comparison = {item:other, window, plane:layer, tiles:new Map(), percent:Number(range.value)};
        window.style.width = range.value + '%';
        range.setAttribute('aria-label','Comparison divider. ' + other.title + ' on the left, ' + item.title + ' on the right.');
        range.setAttribute('aria-valuetext', range.value + '% ' + other.title);
        divider.querySelector('.hd-divider-legend').textContent = other.title + ' left · ' + item.title + ' right';
      }
      repaint();
    });
    on(range, 'input', () => {
      if (!comparison) return;
      comparison.percent = Number(range.value);
      comparison.window.style.width = range.value + '%';
      divider.querySelector('b').textContent = range.value+'%';
      range.setAttribute('aria-valuetext', range.value + '% ' + comparison.item.title);
      repaint();
    });
  }
  on(tools, 'click', event => {
    const command = event.target.closest('[data-scale]')?.dataset.scale;
    if (!command) return;
    const next = {in:scale * 2, out:scale / 2, native:nativeScale, fit:fit()}[command];
    zoom(next);
    if (!event.detail && (command === 'native' || command === 'fit' || next >= nativeScale || next <= fit()))
      stage.focus({preventScroll:true});
  });
  const panSteps = {up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
  function pan(direction) {
    const [x,y] = panSteps[direction];
    centreX += x * Math.min(stage.clientWidth / 2, 180) / scale;
    centreY += y * Math.min(stage.clientHeight / 2, 180) / scale;
    repaint();
    requestAnimationFrame(() => {
      if (!abort.signal.aborted) readerStatus.textContent = positionLabel.textContent;
    });
  }
  on(panTools, 'click', event => {
    const direction = event.target.closest('[data-pan]')?.dataset.pan;
    if (direction) pan(direction);
  });
  on(stage, 'keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) { event.stopPropagation(); return; }
    const direction = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'}[event.key];
    if (direction) { if (hdZoom) pan(direction); }
    else if (event.key === '+' || event.key === '=') zoom(scale * 2);
    else if (event.key === '-') zoom(scale / 2);
    else if (event.key === 'Home') zoom(fit());
    else return;
    event.preventDefault(); event.stopPropagation();
  });
  on(stage, 'wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    if (event.deltaY) { event.preventDefault(); zoom(scale * Math.exp(-Math.sign(event.deltaY) * .21), point(event)); }
  }, {passive:false});
  on(stage, 'dblclick', event => zoom(hdZoom ? fit() : nativeScale, point(event)));
  on(stage, 'pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, point(event));
    stage.focus({preventScroll:true});
  });
  on(stage, 'pointermove', event => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const after = point(event);
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const fromDistance = Math.hypot(before.x-other.x, before.y-other.y);
      const toDistance = Math.hypot(after.x-other.x, after.y-other.y);
      zoom(scale * toDistance / Math.max(1, fromDistance),
        {x:(before.x+other.x)/2,y:(before.y+other.y)/2}, {x:(after.x+other.x)/2,y:(after.y+other.y)/2});
    } else if (hdZoom) {
      centreX -= (after.x-before.x)/scale; centreY -= (after.y-before.y)/scale; repaint();
    }
    pointers.set(event.pointerId, after);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) on(stage, type, event => pointers.delete(event.pointerId));
  const observer = new ResizeObserver(repaint);
  observer.observe(stage);
  function destroy() {
    abort.abort(); observer.disconnect(); cancelAnimationFrame(frame);
    for (const node of tiles.values()) node.onerror = null;
    if (original) original.onload = original.onerror = null;
    preview.onerror = null;
  }
  on(utilityDialog, 'close', () => {
    if (utilityDialog.open) return;
    destroy(); hdFieldViewer = null;
    if ((location.hash === hdImagePath(item) || location.hash === hdCounterpartPath(item)) && history.state?.hdImageEntry) {
      hdReturnFocus = item;
      history.back();
    } else if (floridaPlace && location.hash === hdImagePath(item)) {
      hdReturnFocus = item;
      navigate('#hd/florida', true);
    } else if (route?.view === 'hd') {
      const card = [...main.querySelectorAll('.hd-tile')].find(tile => hdRecord(tile.dataset.id) === item);
      card?.focus({preventScroll:true});
    }
  });
  paint();
  return {destroy};
}
const hdActions = {
  'hd-open': (button, id) => {
    const selected = hdRecord(id);
    if (!selected) return;
    const grid = button.closest('.hd-page');
    hdSelection = grid ? [...grid.querySelectorAll('[data-action="hd-open"]')].map(tile => hdRecord(tile.dataset.id)) :
      hdCollection(selected.collection);
    hdIndex = hdSelection.indexOf(selected);
    hdZoom = false;
    if (grid && selected.collection)
      history.pushState({...history.state, hdImageEntry:true}, '', hdImagePath(selected));
    openUtility('hd');
  },
  'hd-prev': () => moveHd(-1),
  'hd-next': () => moveHd(1),
  'hd-zoom': () => {
    hdZoom = !hdZoom;
    updateHdViewer();
  },
};
