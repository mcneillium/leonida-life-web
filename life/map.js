let atlas = null;
const mapChoice = () => findItem('region', state.map.region);
const visiblePlaces = () =>
  places.filter(
    (place) =>
      (!state.map.region || place.region === state.map.region) &&
      (state.map.category === 'All places' || place.category === state.map.category) &&
      normalise(place.title + ' ' + place.aliases.join(' ')).includes(normalise(state.map.query)),
  );

function mountAtlas() {
  const template = document.querySelector('#atlas-template');
  main.replaceChildren(template.content.cloneNode(true));
  const frame = main.firstElementChild;
  const viewport = frame.querySelector('.map-viewport');
  atlas = {
    frame,
    viewport,
    layer: frame.querySelector('.map-layer'),
    tiles: frame.querySelector('.map-tiles'),
    markers: frame.querySelector('.map-markers'),
    index: frame.querySelector('.atlas-index'),
    sheet: frame.querySelector('.map-sheet'),
    caption: frame.querySelector('.map-caption'),
    footer: frame.querySelector('.map-footer'),
    pointers: new Map(),
    tileNodes: new Map(),
    markerNodes: new Map(),
  };
  frame.querySelector('.map-controls').innerHTML =
    mapButton('zoom-in', '+', 'Zoom in') +
    mapButton('zoom-out', '−', 'Zoom out') +
    mapButton('fit', 'atlas', 'Fit map') +
    mapButton('recenter', 'recenter', 'Recenter selection');
  atlas.viewport.addEventListener('keydown', mapKeyboard);
  atlas.viewport.addEventListener('wheel', mapWheel, { passive: false });
  atlas.viewport.addEventListener('pointerdown', mapDown);
  atlas.viewport.addEventListener('pointermove', mapMove);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    atlas.viewport.addEventListener(event, mapUp);
  atlas.sheet.addEventListener('pointerdown', sheetDown);
  atlas.sheet.addEventListener('pointerup', sheetUp);
  atlas.sheet.addEventListener('pointercancel', () => {
    if (atlas) atlas.sheetStart = null;
  });
  atlas.resize = new ResizeObserver(() => {
    if (atlas?.frame === frame) paintMap();
  });
  atlas.resize.observe(viewport);
  renderAtlasPanels();
  paintMap();
}
function unmountAtlas() {
  atlas?.resize.disconnect();
  cancelCamera();
  atlas = null;
}
function fitScale() {
  return Math.min(atlas.viewport.clientWidth / MAP.width, atlas.viewport.clientHeight / MAP.height);
}
function mapGeometry() {
  const width = atlas.viewport.clientWidth;
  const height = atlas.viewport.clientHeight;
  const scale = fitScale() * state.map.z;
  return {
    width,
    height,
    scale,
    left: width / 2 - state.map.x * scale,
    top: height / 2 - state.map.y * scale,
  };
}
function project(point, geometry) {
  return [geometry.left + point[0] * geometry.scale, geometry.top + point[1] * geometry.scale];
}
function paintMap() {
  if (!atlas) return;
  const geometry = mapGeometry();
  if (!geometry.scale) return;
  atlas.layer.style.transform =
    'translate(' + geometry.left + 'px,' + geometry.top + 'px) scale(' + geometry.scale + ')';
  paintTiles(geometry);
  paintSurvey(geometry);
  paintTripLine();
  paintMarkers(geometry);
  const percent = Math.round(state.map.z * 100);
  if (atlas.lastPercent !== percent) {
    atlas.lastPercent = percent;
    atlas.footer.innerHTML = '<span>'+(atlas.surveyVisible?'STUDIO DISTRICT SURVEY · OCEAN BEACH':'PRINT MAP · ROCKSTAR GAMES')+'</span><span>' + percent + '%</span>';
  }
}
function paintTiles({ width, height, scale, left, top }) {
  const needed = new Set();
  if (scale > 0.20) {
    const half = scale <= 0.52;
    const size = MAP.tile;
    const firstColumn = Math.max(0, Math.floor(-left / (scale * size)));
    const firstRow = Math.max(0, Math.floor(-top / (scale * size)));
    const endColumn = Math.min(Math.ceil(MAP.width / size), Math.ceil((width - left) / (scale * size)));
    const endRow = Math.min(Math.ceil(MAP.height / size), Math.ceil((height - top) / (scale * size)));
    for (let row = firstRow; row < endRow; row++) {
      for (let column = firstColumn; column < endColumn; column++) {
        const filename = column + '-' + row;
        const key = (half ? 'half/' : 'full/') + filename;
        needed.add(key);
        if (atlas.tileNodes.has(key)) continue;
        const node = new Image();
        node.alt = '';
        node.decoding = 'async';
        node.style.left = column * size + 'px';
        node.style.top = row * size + 'px';
        node.width = Math.min(size, MAP.width - column * size);
        node.height = Math.min(size, MAP.height - row * size);
        node.addEventListener(
          'error',
          () => {
            node.hidden = true;
          },
          { once: true },
        );
        node.src = ASSETS + (half ? 'tiles-half/' : 'tiles/') + filename + '.webp';
        atlas.tileNodes.set(key, node);
        atlas.tiles.append(node);
      }
    }
  }
  for (const [key, node] of atlas.tileNodes) {
    if (needed.has(key)) continue;
    node.remove();
    atlas.tileNodes.delete(key);
  }
}
function markerRows(geometry) {
  const m = state.map;
  const pin = findItem('place', m.selected);
  const waypoint = byKey(state.active);
  const choices = visiblePlaces().filter((place) => place !== pin && place !== waypoint);
  if (m.z < 1.45 && !m.region && !m.query && m.category === 'All places') {
    return [
      ...regions.map((region) => ({ ...region, kind: 'region' })),
      ...[pin, waypoint === pin ? null : waypoint]
        .filter((item) => item?.type === 'place')
        .map((place) => ({ ...place, kind: 'place' })),
    ];
  }
  const groups = [];
  for (const place of choices) {
    const [x, y] = project(place.point, geometry);
    if (x < -50 || x > geometry.width + 50 || y < -45 || y > geometry.height + 45) continue;
    const group =
      m.z < 6 && groups.find((group) => Math.hypot(group.x - x, group.y - y) < (m.z < 3 ? 68 : 36));
    if (group) group.places.push(place);
    else groups.push({ x, y, places: [place] });
  }
  const rows = groups.map(({ places: items }) =>
    items.length === 1
      ? { ...items[0], kind: 'place' }
      : {
          id: items.map((item) => item.id).join(','),
          kind: 'cluster',
          point: [0, 1].map((axis) => items.reduce((sum, item) => sum + item.point[axis], 0) / items.length),
          count: items.length,
        },
  );
  for (const place of new Set([pin, waypoint]))
    if (place?.type === 'place') rows.push({ ...place, kind: 'place' });
  return rows;
}
function paintMarkers(geometry) {
  const visible = new Set();
  for (const row of markerRows(geometry)) {
    const [x, y] = project(row.point, geometry);
    if (x < -40 || x > geometry.width + 40 || y < -30 || y > geometry.height + 30) continue;
    const key = row.kind + '/' + row.id;
    const active = row.kind === 'place' && state.active === 'place/' + row.id;
    const selected = row.kind === 'place' && state.map.selected === row.id;
    const noted = row.kind === 'place' && Boolean(state.notes['place/' + row.id]);
    const named = row.kind === 'region' || active || selected || (state.map.z >= 3 && row.id === 'key-lento');
    const signature = [active, selected, noted, named].join();
    visible.add(key);
    let node = atlas.markerNodes.get(key);
    if (!node) {
      node = document.createElement('button');
      node.type = 'button';
      node.dataset.marker = key;
      atlas.markerNodes.set(key, node);
      atlas.markers.append(node);
    }
    if (node.dataset.signature !== signature) {
      node.dataset.signature = signature;
      node.className =
        'marker marker-' + row.kind + (active ? ' waypoint' : '') + (selected ? ' selected' : '');
      node.dataset.action = row.kind === 'region' ? 'explore' : row.kind === 'cluster' ? 'cluster' : 'place';
      node.dataset.id = row.id;
      node.setAttribute(
        'aria-label',
        row.kind === 'cluster'
          ? row.count + ' nearby places'
          : row.title + (active ? ', active waypoint' : '') + (noted ? ', personal note' : ''),
      );
      if (row.kind === 'place') node.setAttribute('aria-pressed', String(selected));
      node.innerHTML =
        '<span class="marker-symbol">' +
        (row.kind === 'cluster'
          ? row.count
          : icon(active ? 'waypoint' : row.kind === 'region' ? 'atlas' : 'place')) +
        '</span>' +
        (noted ? '<span class="note-dot"></span>' : '') +
        (named ? '<span class="pin-label">' + esc(row.title) + '</span>' : '');
    }
    node.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }
  for (const [key, node] of atlas.markerNodes) {
    if (visible.has(key)) continue;
    if (node === document.activeElement) atlas.viewport.focus({ preventScroll: true });
    node.remove();
    atlas.markerNodes.delete(key);
  }
}
function mapButton(action, glyph, label) {
  return (
    '<button type="button" class="map-button" data-action="' +
    action +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '">' +
    (glyph.length === 1 ? glyph : icon(glyph)) +
    '</button>'
  );
}
function setCamera(x, y, z) {
  state.map.x = clamp(x, 0, MAP.width);
  state.map.y = clamp(y, 0, MAP.height);
  state.map.z = clamp(z, 1, 52);
  paintMap();
}
let cameraFrame = 0;
function cancelCamera() {
  cancelAnimationFrame(cameraFrame);
  cameraFrame = 0;
}
function goCamera(x, y, z, animate = false) {
  cancelCamera();
  if (!atlas || reduced.matches || !animate) {
    setCamera(x, y, z);
    save();
    return;
  }
  const from = { ...state.map };
  const start = performance.now();
  function tick(now) {
    const t = clamp((now - start) / 590, 0, 1);
    const progress = 1 - (1 - t) ** 3;
    setCamera(
      from.x + (x - from.x) * progress,
      from.y + (y - from.y) * progress,
      from.z + (z - from.z) * progress,
    );
    if (t < 1) cameraFrame = requestAnimationFrame(tick);
    else {
      cameraFrame = 0;
      save();
    }
  }
  cameraFrame = requestAnimationFrame(tick);
}
function zoomMap(factor, point) {
  const geometry = mapGeometry();
  const [x, y] = point || [geometry.width / 2, geometry.height / 2];
  const zoom = clamp(state.map.z * factor, 1, 52);
  if (zoom === 1) return goCamera(MAP.width / 2, MAP.height / 2, 1);
  const newScale = fitScale() * zoom;
  const worldX = (x - geometry.left) / geometry.scale;
  const worldY = (y - geometry.top) / geometry.scale;
  goCamera(worldX - (x - geometry.width / 2) / newScale, worldY - (y - geometry.height / 2) / newScale, zoom);
}
function mapKeyboard(event) {
  if (event.target !== atlas.viewport) return;
  const moves = { ArrowLeft: [-74, 0], ArrowRight: [74, 0], ArrowUp: [0, -74], ArrowDown: [0, 74] };
  if (event.key === '+' || event.key === '=') zoomMap(1.3);
  else if (event.key === '-') zoomMap(1 / 1.3);
  else if (moves[event.key]) {
    const [dx, dy] = moves[event.key];
    const { scale } = mapGeometry();
    goCamera(state.map.x + dx / scale, state.map.y + dy / scale, state.map.z);
  } else return;
  event.preventDefault();
}
function mapWheel(event) {
  event.preventDefault();
  const bounds = atlas.viewport.getBoundingClientRect();
  zoomMap(event.deltaY < 0 ? 1.17 : 1 / 1.17, [event.clientX - bounds.left, event.clientY - bounds.top]);
}
function mapDown(event) {
  if (event.button !== 0 || event.target.closest('button')) return;
  cancelCamera();
  atlas.viewport.setPointerCapture(event.pointerId);
  atlas.pointers.set(event.pointerId, [event.clientX, event.clientY]);
  atlas.viewport.classList.add('dragging');
}
function mapMove(event) {
  if (!atlas.pointers.has(event.pointerId)) return;
  const previous = atlas.pointers.get(event.pointerId);
  const other = [...atlas.pointers].find(([id]) => id !== event.pointerId)?.[1];
  const next = [event.clientX, event.clientY];
  atlas.pointers.set(event.pointerId, next);
  const before = mapGeometry();
  if (other) {
    const distance = (point) => Math.hypot(point[0] - other[0], point[1] - other[1]);
    const zoom = clamp((state.map.z * distance(next)) / Math.max(1, distance(previous)), 1, 52);
    const bounds = atlas.viewport.getBoundingClientRect();
    const origin = [(previous[0] + other[0]) / 2 - bounds.left, (previous[1] + other[1]) / 2 - bounds.top];
    const end = [(next[0] + other[0]) / 2 - bounds.left, (next[1] + other[1]) / 2 - bounds.top];
    const scale = fitScale() * zoom;
    setCamera(
      (origin[0] - before.left) / before.scale - (end[0] - before.width / 2) / scale,
      (origin[1] - before.top) / before.scale - (end[1] - before.height / 2) / scale,
      zoom,
    );
  } else {
    setCamera(
      state.map.x - (next[0] - previous[0]) / before.scale,
      state.map.y - (next[1] - previous[1]) / before.scale,
      state.map.z,
    );
  }
}
function mapUp(event) {
  if (!atlas?.pointers.delete(event.pointerId)) return;
  if (!atlas.pointers.size) {
    atlas.viewport.classList.remove('dragging');
    save();
  }
}
const phoneLayout = () => matchMedia('(max-width: 820px)').matches;
function regionCamera(region, animate) {
  const z = phoneLayout() ? 3.35 : 3.05;
  const [x, y] = region?.point || [MAP.width / 2, MAP.height / 2];
  const offset = phoneLayout() && region ? 65 / (fitScale() * z) : 0;
  goCamera(x, y + offset, region ? z : 1, animate);
}
function fitSelection(place) {
  const { width, height, scale } = mapGeometry();
  const [px, py] = project(place.point, mapGeometry());
  const phone = phoneLayout();
  const room = phone
    ? atlas.sheet.offsetHeight + 77 + (document.body.classList.contains('has-mini') ? 58 : 0)
    : 82;
  const sheetTop = atlas.sheet.getBoundingClientRect().top - atlas.viewport.getBoundingClientRect().top;
  const right = width - (phone ? 70 : py > sheetTop - 25 ? atlas.sheet.offsetWidth + 66 : 85);
  const wantedX = clamp(px, 60, right);
  const wantedY = clamp(py, 118, Math.max(122, height - room));
  if (wantedX !== px || wantedY !== py) {
    goCamera(state.map.x + (px - wantedX) / scale, state.map.y + (py - wantedY) / scale, state.map.z, true);
  }
}
function clusterOpen(id) {
  const cluster = id
    .split(',')
    .map((id) => findItem('place', id))
    .filter(Boolean);
  if (state.map.z >= 5.3) {
    openUtility('cluster', cluster);
    return;
  }
  const midpoint = [0, 1].map(
    (axis) => cluster.reduce((sum, item) => sum + item.point[axis], 0) / cluster.length,
  );
  goCamera(midpoint[0], midpoint[1] + (phoneLayout() ? 250 : 0), Math.min(6, state.map.z * 1.75), true);
}
function sheetDown(event) {
  if (!event.target.closest('.sheet-grip')) return;
  atlas.sheetStart = event.clientY;
  event.target.setPointerCapture(event.pointerId);
}
function sheetUp(event) {
  if (atlas.sheetStart == null) return;
  const distance = event.clientY - atlas.sheetStart;
  atlas.sheetStart = null;
  if (Math.abs(distance) >= 30) setSheet(distance < 0 ? 'expanded' : 'peek');
}
function setSheet(sheet) {
  const previous = document.activeElement?.dataset.action;
  state.map.sheet = sheet;
  renderAtlasSheet();
  if (previous === 'sheet')
    atlas.sheet.querySelector('[data-action="sheet"]')?.focus({ preventScroll: true });
  const select = findItem('place', state.map.selected);
  if (select && sheet === 'expanded') fitSelection(select);
  save();
}
