// Lens (#app/lens) reads an English objective or suggests which vehicle of
// the game is in a TV photo. The two modes use separate networks downloaded on demand.
//
// Everything happens on the device. The picture is drawn to a canvas, the part inside the frame is measured by a small
// network in a worker (life/lens/worker.js), and the measurement is compared with one for every record in the index. No
// request carries any of it. The network, its runtime and the index are downloaded once, when the player asks for the
// first look, and kept in a cache of their own for use without a connection.
//
// Lens asks and the player answers. No figure about a vehicle is shown, and nothing can be ticked, until the player has
// said which one it is, because it is often wrong.
//
// Baseline before the 2.8 choice model. A critic who did not build it filmed 52 vehicles it had never seen, on a simulated television: on the first
// try from near the right record was on the screen for 25 of them, only wrong ones for 7, and the version was one tap further for
// 1; for 19 it said that it can't tell. In 30 tries from straight behind the right one was shown in 5 and only wrong ones in 8
// (docs/audits/NEXT_GEN_CRITIQUE_3.md, "Retest, round 3").
// Our own test does better, 121 of 167 (review/lens-eval/scan.py, the half that was not used to train it or to set its limits),
// probably because its pictures are clearer and more of them are from the front or side; of its 11 from straight behind none was right. Go by the
// critic's. When Lens was sure of one shape, the right record was among the pictures it asked with 83 times of 93 in our test and
// 46 of 52 in the critic's, all three ways of filming together. Nobody has measured it with a real phone and a real television.
//
// There are no percentages on this screen, because none of the numbers behind it is a probability. People are not in the
// index and never will be.

var lensPack = {"cache": "leonida-lens-c566a276", "groups": ["Vehicles"], "files": {"worker": ["life/lens/worker.js", 4613, "87c902d087e8b8aa01c631a9a266a12d98426f2dc5fb1ea40d46ee9e530e6553"], "engine": ["life/lens/engine-9f26054b7e.js", 57460, "9f26054b7e08ff6e04a4320232c846c7900a93ecd50ada560281b00bfc4d730c"], "index": ["life/lens/index-236a0d888c.dat", 182317, "236a0d888c15800dec58e665ddc8d50d800a5fb4e5e68d01ba0fbeea8ef9a3d7"], "runtime": ["life/lens/runtime-34a8b52534.dat", 2790686, "34a8b52534a72c7ec7d815cdfc7adb46b78a3c49cda027f91bae11e1bf156a67"], "model": ["life/lens/model-f1bcb687d1.dat", 19988176, "f1bcb687d1f4275d311e8265614272e06af9070e063c330ee5e073d995009a60"]}}; // written by life/build-lens.py
var lensMegabytes = () => Math.round(Object.values(lensPack.files).reduce((sum, [, bytes]) => sum + bytes, 0) / 1e6);
var lensLongestSide = 1600, lensMostPixels = 64e6;
// The picture on the first screen. It was chosen because Lens gets it right at the first question, and it is kept out of the index
// (DEMOS in life/build-lens.py), so that it is not compared with itself.
var lensExample = discoveryCaptureBase+'standout-vehicle-097.webp', lensExampleRatio = 3 / 2;
// Inside the Android app the files are part of the installation, so nothing is downloaded and nothing is stored twice.
var lensInstalled = () => !!window.LeonidaFiles;
var lensTouch = matchMedia('(pointer:coarse)');

var lensGlyphs = {
  next:'<path d="m9.500 5 7 7-7 7"/>',
  camera:'<path d="M4 8h3l1.800-2.500h6.400L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.300" r="3.600"/>',
  picture:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 17 5-5 3.500 3.500L15 13l5 4.500"/><circle cx="15.800" cy="9.200" r="1.300"/>',
  frame:'<path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4"/>',
  again:'<path d="M20 11a8 8 0 1 0-2.300 6M20 5v6h-6"/>'
};
var lensGlyph = key => '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">'+lensGlyphs[key]+'</svg>';

// What is on the screen. Kept for the visit, so that opening a record and coming back finds the same result. `talk` is the
// question being asked about the picture, see "The questions".
var lensOwner=STATE_KEY;
var lensNow = {phase:'empty', source:null, box:null, moved:false, places:null, talk:null, message:'', seen:null, scanned:false, job:0};
// A canvas of no size holds no picture.
var lensWipe = canvas => { if (canvas) canvas.width = canvas.height = 0; };
function lensNewPicture(source, phase, box = null) {
  if (lensReader) { lensReader.scene = null; lensReader.archive = null; lensReader.feedback = ''; }
  if (lensNow.source !== source) lensWipe(lensNow.source);
  Object.assign(lensNow, {phase, source, box, angle:null, vector:null, moved:false, places:null, talk:null, message:'', seen:null, scanned:false});
}

// ---- The network and the index ----------------------------------------------------------------------------------------

// lensGetting is there while the files are fetched and the network starts: {stop, part}. It belongs to no screen, so a
// download goes on when the player leaves, and stops only when the player says so.
var lensLoad = null, lensGetting = null, lensWorker = null, lensIndex = null, lensCalls = 0;
var lensWaiting = new Map();
var lensAwake = () => !!lensWorker && !lensGetting;
var lensSays = words => Object.assign(Error(words), {plain:true});   // an error the player may read

async function lensStored() {
  if (lensIndex || lensInstalled()) return true;
  if (!('caches' in window)) return false;
  try {
    const cache = await caches.open(lensPack.cache);
    return (await Promise.all(Object.values(lensPack.files).map(([path]) => cache.match(path)))).every(Boolean);
  } catch { return false; }
}
async function lensFetch(path, how, signal, progress) {
  const dropped = error => error.name === 'AbortError' ? error : lensSays('The connection dropped. Reconnect and try again.');
  let response;
  try { response = await fetch(path, {signal, cache:how}); } catch (error) { throw dropped(error); }
  if (!response.ok) throw lensSays('Lens could not be downloaded. Try again in a moment.');
  const parts = [];
  try {
    if (response.body?.getReader) for (const reader = response.body.getReader();;) {
      const step = await reader.read();
      if (step.done) break;
      parts.push(step.value); progress(step.value.length);
    } else { parts.push(await response.arrayBuffer()); progress(parts[0].byteLength); }
  } catch (error) { throw dropped(error); }
  return new Blob(parts).arrayBuffer();
}
// Git may change the line ends of the two scripts, so they are measured, and run, without carriage returns.
var lensPlainEnds = (path, buffer) => path.endsWith('.js') ? new Uint8Array(buffer).filter(byte => byte !== 13).buffer : buffer;
// Whether a file is the one life/build-lens.py wrote. A page without HTTPS has no crypto.subtle; there only the length is checked.
async function lensRight(buffer, bytes, hash) {
  if (buffer.byteLength !== bytes) return false;
  return !crypto.subtle || [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(n => n.toString(16).padStart(2, '0')).join('') === hash;
}
// One file as bytes: from the cache, or from the site with its progress reported, and then kept. One that is not right is
// thrown away and fetched once more, past the browser's own cache.
async function lensFile([path, bytes, hash], cache, signal, progress) {
  let kept = null;
  try { kept = await (await cache?.match(path))?.arrayBuffer(); } catch { kept = new ArrayBuffer(0); }
  if (kept) {
    kept = lensPlainEnds(path, kept);
    if (await lensRight(kept, bytes, hash)) { progress(bytes); return kept; }
    try { await cache.delete(path); } catch { /* It is written over below. */ }
  }
  for (const how of ['no-cache', 'reload']) {
    let got = 0;
    const file = lensPlainEnds(path, await lensFetch(path, how, signal, count => { got += count; progress(count); }));
    if (await lensRight(file, bytes, hash)) {
      if (cache) try { await cache.put(path, new Response(file)); } catch { /* A full device still gets this visit's use. */ }
      return file;
    }
    progress(-got);
  }
  throw lensSays('Lens did not arrive in one piece. Try again later.');
}
var lensUnpack = buffer => new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

function lensAsk(message, transfer = []) {
  return new Promise((resolve, reject) => {
    const id = ++lensCalls;
    lensWaiting.set(id, {resolve, reject});
    lensWorker.postMessage({id, ...message}, transfer);
  });
}
function lensRelease(reason) {
  lensWorker?.terminate();
  lensWorker = null; lensLoad = null;
  for (const call of lensWaiting.values()) call.reject(Error(reason || 'Lens was closed.'));
  lensWaiting.clear();
}
function lensReady() {
  if (lensLoad) return lensLoad;
  const getting = lensGetting = {stop:new AbortController(), part:0}, {signal} = getting.stop;
  lensLoad = (async () => {
    if (typeof WebAssembly !== 'object' || typeof Worker !== 'function' || typeof DecompressionStream !== 'function') throw lensSays('This browser is too old to run Lens. Search by name below.');
    let cache = null;
    if (!lensInstalled() && 'caches' in window) try {
      cache = await caches.open(lensPack.cache);
      // Keep older, working packs available until a replacement has been verified.
    } catch { cache = null; }
    const total = Object.values(lensPack.files).reduce((sum, [, bytes]) => sum + bytes, 0);
    let done = 0;
    const take = name => lensFile(lensPack.files[name], cache, signal, count => { done += count; getting.part = Math.max(0, Math.min(1, done / total)); lensProgress(); });
    // Small files first: a broken connection is noticed before the long one.
    const worker = await take('worker'), engine = await take('engine'), index = await take('index'), wasm = await lensUnpack(await take('runtime')), model = await lensUnpack(await take('model'));
    signal.throwIfAborted?.();
    lensIndex = lensReadIndex(await lensUnpack(index));
    // One worker out of two files. A worker made from a blob starts without a connection and needs no second script.
    const address = URL.createObjectURL(new Blob([engine, '\n', worker], {type:'text/javascript'}));
    lensWorker = new Worker(address);
    lensWorker.onmessage = ({data}) => { const call = lensWaiting.get(data.id); lensWaiting.delete(data.id); if (data.error) call?.reject(lensSays('Lens could not read this picture on this device.')); else call?.resolve(data); };
    lensWorker.onerror = () => lensRelease('Lens could not start on this device.');
    await lensAsk({start:{wasm, model}}, [wasm, model]);
    URL.revokeObjectURL(address);
    lensGetting = null; lensNow.stored = true;
    lensScanList(); lensLeaving();
    if (!lensLive && ['empty', 'framed'].includes(lensNow.phase)) lensPaint();
  })().catch(error => {
    lensGetting = null; lensRelease();
    throw error.plain || error.name === 'AbortError' ? error : lensSays('Lens could not start on this device.');
  });
  return lensLoad;
}
// "14 of 23 MB", in whichever places on the screen show it.
var lensGot = () => Math.round((lensGetting?.part || 0) * lensMegabytes())+' of '+lensMegabytes()+' MB';
var lensFetching = () => !!lensGetting && !lensNow.stored && !lensInstalled();
function lensProgress() {
  lensPage()?.querySelectorAll('[data-lens-got]').forEach(line => { line.textContent = lensGot(); });
  lensPage()?.querySelectorAll('.lens-load progress').forEach(bar => { bar.value = lensGetting.part; });
  if (lensLive) lensShootText();
}
// The index: a line of facts as JSON, then one row of signed bytes for each picture a record is known by.
function lensReadIndex(buffer) {
  const length = new DataView(buffer).getUint32(0, true), facts = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  return {...facts, rows:new Int8Array(buffer, 4 + length)};
}
// The player's setting decides which records may be named.
var lensAllowed = id => { const row = gtaBaseById.get(id); return !!row && gtaBaseVisible(row); };

// Every record's closeness to the picture (its best row), grouped by body: variants of one car share one.
function lensRank(vector, places) {
  const {dim, rows, owner, records, body} = lensIndex, best = new Float32Array(records.length).fill(-1);
  for (let i = 0; i < owner.length; i++) {
    let sum = 0, size = 0;
    for (let k = 0, at = i * dim; k < dim; k++, at++) { sum += rows[at] * vector[k]; size += rows[at] * rows[at]; }
    best[owner[i]] = Math.max(best[owner[i]], sum / Math.sqrt(size || 1));
  }
  const bodies = new Map();
  records.forEach((id, i) => {
    const group = bodies.get(body[i]) || {body:body[i], score:-1, list:[]};
    group.list.push({id, score:best[i]}); group.score = Math.max(group.score, best[i]);
    bodies.set(body[i], group);
  });
  const order = [...bodies.values()].sort((a, b) => b.score - a.score);
  for (const group of order) lensArrange(group.list);
  if (places?.length && order.length >= 15) {
    let peak = 0, sum = 0;
    for (let i = 0; i < places.length; i += 5) { peak = Math.max(peak, places[i]); sum += places[i]; }
    order[0].offer = lensOfferChoices(order, peak, sum / (places.length / 5));
  }
  return order;
}
// A small logistic model for whether three suggestions are useful. It uses the whole-image detector,
// the gaps to other shapes and the number of variants. It can never make a match "sure".
// Fit on the development split only by review/lens-eval/vehicle-calibration.py.
// Across 804 held-out vehicle views the exact record was visible 511 times, up from 505. Wrong-only
// shape lists also rose from 67 to 72. On 302 negative views the app offered choices 35 times, down from 38.
var lensChoiceModel = {"weights":[-11.425458,8.060715,0.319165,7.148316,5.513589,0.235953,1.032791,3.163815,-2.251527],"cut":-0.65};
function lensOfferChoices(order, peak, mean) {
  const top = order[0].score;
  if (top < .45 || top >= .60) return top >= .60;
  const features = [top, top-order[1].score, top-order[3].score, top-order[14].score, Math.log(order[0].list.length),
    Math.log(order.slice(0, 10).reduce((n, group) => n + group.list.length, 0)), peak, mean];
  const {weights, cut} = lensChoiceModel;
  return features.reduce((score, value, i) => score + weights[i+1] * value, weights[0]) >= cut;
}
// The order in which the versions of a shape are shown: the closest first, except that the ordinary one, which most cars on the
// street are, comes first unless another is closer by more than lensOrdinary, and then second. The number was chosen on one half
// of the test pictures. On the other half, in the 149 simulated scans of clear pictures that got an answer, the first picture shown
// is the right record 103 times instead of 95 (review/lens-eval/scan.py).
var lensOrdinary = .06;
function lensArrange(list) {
  list.sort((a, b) => b.score - a.score);
  const at = list.findIndex(item => lensIndex.plain.includes(item.id));
  if (at > 0) { const place = list[0].score - list[at].score > lensOrdinary ? 1 : 0; list.splice(place, 0, ...list.splice(at, 1)); }
}

// ---- The questions ------------------------------------------------------------------------------------------------------
//
// The same for a scan and for a picture. A talk goes through these steps and ends with `pick`, the record the player chose:
//   one       a likely shape with one version: "Is it this?"
//   versions  a likely or chosen shape with several: "Which one?"
//   three     not sure: the three closest
//   more      the next closest six, and a search by name
//   none      nothing is close enough
//   hidden    what it looks like is kept back by the player's spoiler setting
// Records that setting hides are left out of `open` before anything is chosen from it, so no step can name or picture one.

// What may be said. The limits were chosen on one half of the test pictures and checked on the other.
function lensVerdict(order, limits) {
  const {sure, maybe} = limits, top = order[0], rule = sure[gtaBaseById.get(top.list[0].id)?.[4]], lead = top.score - order[1].score;
  const open = order.map(group => ({...group, list:group.list.filter(item => lensAllowed(item.id))})).filter(group => group.list.length);
  if (!open.length) return {say:'none', open};
  if (rule && top.score >= maybe && top.score >= rule[0] && lead >= rule[1]) return {say:open[0].body === top.body ? 'sure' : 'hidden', open};
  const offer = maybe === .5 && top.offer != null ? top.offer : top.score >= maybe;
  return {say:offer ? 'maybe' : 'none', open};
}
var lensMisses = 0;                                              // how many times running the answer was "I can't tell"
function lensBegin(order, limits) {
  lensMisses = lensVerdict(order, limits).say === 'none' ? lensMisses + 1 : 0;
  return lensFirstStep({order, limits});
}
// Opening the form shares no image, caption or catalogue ID. Its fragment stays in the
// browser until the player explicitly sends their choices from the studio's form.
function lensFeedbackLink(context) {
  if (!context) return '';
  const revision = context.startsWith('scene/') ? 'lf2' : 'lf1';
  return '<a class="lens-feedback" href="'+betaSignupURL+'/lens-feedback#'+revision+'/'+context+
    '" target="_blank" rel="noopener noreferrer">Rate this Lens result<span class="sr-only"> (opens the feedback form)</span></a>';
}
function lensVehicleFeedback(talk) {
  if (!talk || talk.say === 'hidden' || !talk.order?.length) return '';
  const band = Math.max(0, Math.min(9, Math.floor(talk.order[0].score * 10)));
  const kind = talk.say === 'sure' ? 'single' : talk.say === 'maybe' ? 'choices' : 'empty';
  return lensFeedbackLink('vehicle/'+kind+'/'+band);
}
var lensHiddenNow = () => [...lensIndex.records, ...lensIndex.also].filter(id => !lensAllowed(id)).join();
function lensFirstStep(talk) {
  const {say, open} = lensVerdict(talk.order, talk.limits);
  const step = say === 'sure' ? open[0].list.length > 1 ? 'versions' : 'one' : say === 'maybe' ? 'three' : say === 'none' && lensMisses > 1 ? 'more' : say;
  return Object.assign(talk, {say, step, body:open[0]?.body, from:'', past:[], pick:null, hidden:lensHiddenNow()});
}
function lensReply(talk, target) {
  const pick = target.closest('[data-lens-pick]'), reply = target.closest('[data-reply]')?.dataset.reply, {open} = lensVerdict(talk.order, talk.limits);
  const refuse = bodies => Object.assign(talk, {past:[...talk.past, ...bodies], step:'more', from:'', pick:null});
  if (pick) {
    const id = pick.dataset.lensPick, shape = open.find(group => group.list.some(item => item.id === id));
    // A shape with versions is asked about once more. A name the player searched for is already exact.
    if (['three', 'more'].includes(talk.step) && shape?.list.length > 1 && !pick.closest('.lens-found')) Object.assign(talk, {step:'versions', body:shape.body, from:talk.step});
    else talk.pick = id;
  }
  else if (reply === 'yes') talk.pick = open.find(group => group.body === talk.body).list[0].id;
  else if (reply === 'wrong' && talk.step !== 'one') talk.pick = null;               // from the card, back to the question
  else if (reply === 'none' && talk.step === 'three') refuse(open.slice(0, 3).map(group => group.body));
  else if (reply === 'none' && talk.from) Object.assign(talk, {step:talk.from, from:''});
  else refuse([talk.body]);
}

// ---- The picture --------------------------------------------------------------------------------------------------------

// Width and height from the first bytes of the file, so that a small file which unpacks to a vast picture is refused
// before the browser is asked to decode it.
async function lensFileSize(file) {
  const view = new DataView(await file.slice(0, 1 << 20).arrayBuffer()), word = at => view.getUint16(at), text = (at, n) => String.fromCharCode(...new Uint8Array(view.buffer, at, n));
  try {
    if (view.getUint32(0) === 0x89504e47) return [view.getUint32(16), view.getUint32(20)];
    if (text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
      const kind = text(12, 4);
      if (kind === 'VP8X') return [1 + (view.getUint32(24, true) & 0xffffff), 1 + (view.getUint32(26, true) >>> 8)].map(Number);
      if (kind === 'VP8 ') return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
      if (kind === 'VP8L') { const bits = view.getUint32(21, true); return [1 + (bits & 0x3fff), 1 + (bits >>> 14 & 0x3fff)]; }
    }
    if (word(0) === 0xffd8) for (let at = 2; at < view.byteLength - 9;) {
      if (view.getUint8(at) !== 0xff) { at++; continue; }
      const mark = view.getUint8(at + 1);
      if (mark === 0xff) { at++; continue; }
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return [word(at + 7), word(at + 5)];
      at += mark === 1 || mark >= 0xd0 && mark <= 0xd8 ? 2 : 2 + word(at + 2);
    }
  } catch { /* Too short to be a picture. */ }
  return null;
}
async function lensOpen(file) {
  validateFrameFile(file);
  const size = await lensFileSize(file);
  if (!size || !size[0] || !size[1]) throw Error('This is not a picture Lens can open. Try a JPEG, PNG or WebP.');
  if (size[0] * size[1] > lensMostPixels) throw Error('This picture is too large ('+Math.round(size[0] * size[1] / 1e6)+' megapixels). Lens takes up to '+lensMostPixels / 1e6+'.');
  let image, address;
  try {
    if (typeof createImageBitmap === 'function') image = await createImageBitmap(file, {imageOrientation:'from-image'});
    else { image = new Image(); address = URL.createObjectURL(file); image.src = address; await image.decode(); }
    const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height, scale = Math.min(1, lensLongestSide / Math.max(width, height));
    if (Math.min(width, height) < 32) throw 0;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#7c7468'; ctx.fillRect(0, 0, canvas.width, canvas.height); // under any see-through parts
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch { throw Error('This picture could not be opened. Try saving it again as a JPEG or PNG.'); }
  finally { image?.close?.(); if (address) URL.revokeObjectURL(address); }
}
var lensLook = box => {
  const {width, height} = lensNow.source, pixels = lensNow.source.getContext('2d').getImageData(0, 0, width, height).data.buffer;
  return lensAsk({look:{pixels, width, height, box, size:box ? lensIndex.size : lensIndex.find, ratio:lensIndex.ratio}}, [pixels]);
};
// The network also marks where it sees something: 5 numbers for each square of a grid, a strength and a box. The box is
// that of the strongest square, or of the square the player tapped, averaged with the squares that agree with it.
function lensBoxAt(places, point) {
  const count = places.length / 5, side = Math.sqrt(count), box = i => places.slice(i * 5 + 1, i * 5 + 5);
  let pick = 0;
  if (point) pick = Math.min(side - 1, Math.floor(point[1] * side)) * side + Math.min(side - 1, Math.floor(point[0] * side));
  else for (let i = 1; i < count; i++) if (places[i * 5] > places[pick * 5]) pick = i;
  const strength = places[pick * 5], mine = box(pick), area = b => (b[2] - b[0]) * (b[3] - b[1]), sum = [0, 0, 0, 0];
  let weight = 0;
  for (let i = 0; i < count; i++) {
    const b = box(i), cross = Math.max(0, Math.min(b[2], mine[2]) - Math.max(b[0], mine[0])) * Math.max(0, Math.min(b[3], mine[3]) - Math.max(b[1], mine[1]));
    if (cross / (area(b) + area(mine) - cross + 1e-6) <= .6) continue;
    weight += places[i * 5]; for (let k = 0; k < 4; k++) sum[k] += b[k] * places[i * 5];
  }
  return {strength, box:weight ? sum.map(n => n / weight) : [...mine]};
}
var lensMiddle = () => [.2, .2, .8, .8];
function lensTidyBox([x0, y0, x1, y1]) {
  const keep = (low, high, least = .06) => { low = Math.max(0, Math.min(1 - least, low)); return [low, Math.max(low + least, Math.min(1, high))]; };
  const [a, c] = keep(x0, x1), [b, d] = keep(y0, y1);
  return [a, b, c, d];
}

// ---- The screen ---------------------------------------------------------------------------------------------------------

var lensPage = () => main.querySelector('.lens');
var lensName = id => gtaBaseById.get(id)?.[1] || '';
var lensCover = id => { const cover = gtaBaseById.get(id)?.[5]; return cover && !gtaBaseHiddenPhotos.has(cover) ? gtaBasePhoto(cover, 'thumb') : ''; };
var lensThumb = id => lensCover(id) ? picture(lensCover(id), '', '', false) : '<span class="lens-blank">'+phoneGlyph('lens')+'</span>';
var lensCorners = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
var lensVehicle = id => intelData.vehicles.find(row => row.id === id);
function lensComparison(id) {
  const row = lensVehicle(id);
  const facts = row ? [row.make,row.year,row.cls,row.style,row.seats && row.seats+(row.seats===1?' seat':' seats')].filter(Boolean) : [];
  const clue = facts.length ? '<small class="lens-clues">'+esc([...new Set(facts)].join(' · '))+'</small>' : '';
  return '<figure class="lens-large">'+lensThumb(id)+'<figcaption>'+esc(lensName(id))+clue+'</figcaption></figure>';
}
function lensPins(id) {
  const row = gtaBaseById.get(id), group = row?.[4] === 'Weapons' ? /weapon/i : row?.[4] === 'Animals' ? /hunt|animal|wildlife|fish/i : /vehicle/i, name = normalise(row?.[1] || '');
  return discoveryRecords().rows.filter(pin => normalise(pin.name) === name && group.test(pin.type+' '+pin.id) && intelPinOk(pin));
}
// A record's fields, from the index, so that nothing is requested. The few vehicles Lens has no picture of are there too.
function lensFields(id) {
  let at = lensIndex.records.indexOf(id);
  if (at < 0 && lensIndex.also.includes(id)) at = lensIndex.records.length + lensIndex.also.indexOf(id);
  return Object.fromEntries(lensIndex.card.map((name, i) => [name, lensIndex.cards[at]?.[i] ?? null]));
}
function lensShortName(id) {
  const name = lensName(id), maker = lensFields(id).Manufacturer;
  return maker && name.startsWith(maker+' ') ? name.slice(maker.length + 1) : name;
}
// "a Lowline", "an Emerus", "an FCR 1000", "a Uranus".
var lensWithArticle = name => (/^([aio]|e(?!u)|u(?!ran|til|ni)|8|11\b|18)/i.test(name) || /^[FHLMNRSX][A-Z\d]/.test(name) ? 'an ' : 'a ')+name;

var lensChoice = (id, note = '') => '<button type="button" class="lens-choice" data-lens-pick="'+esc(id)+'">'+lensThumb(id)+'<span>'+esc(lensName(id))+(note ? '<small>'+esc(note)+'</small>' : '')+'</span></button>';
// Three shapes are in the catalogue only as special versions. The ordinary one looks the same and is another vehicle, so for
// these Lens says that it is the closest there is.
var lensLacksPlain = ({body}) => !lensIndex.records.some((id, i) => lensIndex.body[i] === body && lensIndex.plain.includes(id));
// What stands under a shape's picture. Its other versions are one tap further, so it says how many there are.
var lensUnder = (group, kind = '') => [lensLacksPlain(group) ? 'The closest we have' : kind, group.list.length > 1 ? group.list.length+' versions' : ''].filter(Boolean).join(', ');
var lensBest = group => lensChoice(group.list[0].id, lensUnder(group));
var lensCandidate = group => { const {id} = group.list[0], note = lensUnder(group, lensVehicle(id)?.cls); return '<button type="button" class="lens-choice" data-lens-pick="'+esc(id)+'">'+lensThumb(id)+'<span><b>'+esc(lensName(id))+'</b>'+(note ? '<small>'+esc(note)+'</small>' : '')+'</span></button>'; };
var lensSearchMarkup = () => '<div class="lens-search"><div class="lens-find"><label><span>Search by name or real car</span><input type="search" autocomplete="off" spellcheck="false" maxlength="60" placeholder="For example, Dominator or Mustang"></label><button type="button" class="lens-shut" hidden>Cancel</button></div>' +
  '<p class="lens-quiet lens-count" role="status"></p><div class="lens-row lens-found"></div></div>';
var lensNoneButton = '<button type="button" class="lens-no" data-reply="none">None of these</button>';
var lensMatchLink = '<a class="lens-link" href="#hd/match">Match a map photo or film frame</a>';
var lensOnly = 'This mode only recognises vehicles.';
// The question, or the card once the player has answered it. `live` is the scan's small panel; the picture route has more room.
// The buttons that answer stand in a foot of their own, which stays in view while the pictures scroll.
function lensTalkMarkup(talk, live) {
  if (talk.hidden !== lensHiddenNow()) lensFirstStep(talk);      // the spoiler setting was changed meanwhile
  if (talk.pick) return lensCardMarkup(talk.pick, live);
  const more = live ? '<div class="lens-after">'+lensAgain+(talk.say === 'hidden' ? '<button type="button" data-live="settings">'+phoneGlyph('settings')+'<span>Spoiler settings</span></button>' : lensAdjust)+'</div>' : '';
  const asked = (words, answers = '') => '<div class="lens-asked">'+words+'</div>'+(answers || more ? '<div class="lens-foot">'+answers+more+'</div>' : '');
  const {open} = lensVerdict(talk.order, talk.limits), group = open.find(item => item.body === talk.body), {step} = talk;
  const lacks = ['one', 'versions'].includes(step) && lensLacksPlain(group), no = '<p class="lens-quiet">The app has no record of the ordinary version.';
  if (step === 'one') return asked('<h2>'+(lacks ? 'The closest we have' : 'Is it this?')+'</h2>'+(lacks ? no+' Is it exactly this one?</p>' : '')+lensComparison(group.list[0].id),
    '<div class="lens-yesno"><button type="button" class="lens-main" data-reply="yes">Yes</button><button type="button" data-reply="no">No</button></div>');
  if (step === 'versions') {
    const plain = group.list.find(item => lensIndex.plain.includes(item.id));
    return asked('<h2>'+(lacks ? 'The closest we have. Which one?' : talk.from ? 'Which one?' : plain ? 'Looks like '+esc(lensWithArticle(lensShortName(plain.id)))+'. Which one?' : 'Looks like one of these. Which one?')+'</h2>' +
      (lacks ? no+'</p>' : '<p class="lens-quiet">'+group.list.length+' versions share this shape.</p>')+'<div class="lens-row">'+lensPersonalCars(group.list).map(item => lensChoice(item.id)).join('')+'</div>', lensNoneButton);
  }
  if (step === 'three') return asked('<h2>Could be one of these</h2><p class="lens-quiet">Pick the one you are looking at.</p><div class="lens-three'+(live ? ' lens-small' : '')+'">'+open.slice(0, 3).map(live ? lensBest : lensCandidate).join('')+'</div>', lensNoneButton);
  if (step === 'more') {
    const next = open.filter(item => !talk.past.includes(item.body)).slice(0, 6);
    return asked('<h2>Is it one of these?</h2><p class="lens-quiet">'+(talk.say === 'none' ? 'I can’t tell. '+lensOnly+' These are the closest, and they may all be wrong.' : 'The next closest.')+' You can also search.</p>' +
      lensSearchMarkup()+'<div class="lens-row">'+next.map(lensBest).join('')+'</div>');
  }
  if (step === 'hidden') return asked('<h2>Kept back</h2><p class="lens-quiet">'+(storyLevel() !== 'where' || state.chapter > 4 ? 'Your spoiler setting keeps this back. Lens can name it if you change the setting.' :
    storyChosen() ? 'This comes later in the story than you have told the app you are. If you are further on, tell it.' : 'This may be from later in the story. Tell the app how far you are, and Lens can name what you have reached.')+'</p>'+(live ? '' : action('spoilers', 'Spoiler settings', 'quiet')));
  return asked('<h2>I can’t tell</h2><p class="lens-quiet">'+lensOnly+' Try the front or the side, in daylight, with nobody in front.</p>'+lensSearchMarkup()+(live ? '' : lensMatchLink));
}

// ---- The search ---------------------------------------------------------------------------------------------------------
//
// Someone who knew the game's name would not be scanning. So a vehicle is also found by the real car that GTA Base says it is
// based on, its maker, its kind, what people call it, and with a slip of the finger. Only the catalogue and functions of files
// that are there from the start are used (life/catalog-search.js): Showroom and Intel may come later.

var lensCalled = {lambo:['lamborghini'], lambos:['lamborghini'], merc:['mercedes'], mercs:['mercedes'], beemer:['bmw'], beamer:['bmw'], bimmer:['bmw'], bwm:['bmw'], chevy:['chevy', 'chevrolet'], chevrolet:['chevy', 'chevrolet'],
  vette:['corvette'], stang:['mustang'], rari:['ferrari'], jag:['jaguar'], caddy:['caddy', 'cadillac'], lambretta:['scooter'], moped:['scooter'], vw:['vw', 'volkswagen'], volkswagen:['vw', 'volkswagen'], hog:['harley'], vic:['victoria'],
  cop:['police'], cops:['police'], cab:['cab', 'taxi'], chopper:['chopper', 'helicopter'], heli:['helicopter'], copter:['helicopter'], airplane:['plane'], aeroplane:['plane'], motorbike:['motorcycle'], motorbikes:['motorcycle'], atv:['quadbike'], jetski:['personalwatercraft'], gwagon:['gclass'],
  truck:['truck', 'pickup'], trucks:['truck', 'pickup'], lorry:['truck', 'hauler', 'phantom', 'packer', 'mule', 'biff'], firetruck:['pumper'], semi:['phantom', 'hauler', 'packer'], golfcart:['caddy'], privatejet:['planesjet'], rv:['motorhome'], rvs:['motorhome'], camper:['motorhome'], campervan:['motorhome'],
  bicycle:['cycles'], bicycles:['cycles'], pushbike:['cycles'], beetle:['bajabugs'],
  // The Dodo's library entry describes a light seaplane (own-words/vehicles-1.json).
  seaplane:['dodo'], floatplane:['dodo'], hatchback:['compact'], estate:['stationwagon'], saloon:['sedan']};
// What people write as two words.
var lensPairs = [[/\bjet skis?\b/g, 'jetski'], [/\bg ?wag[oe]ns?\b/g, 'gwagon'], [/\bfire ?(truck|engine)s?\b/g, 'firetruck'], [/\b(semi ?trucks?|semis?|big rigs?|18 wheelers?)\b/g, 'semi'], [/\bgolf ?(cart|buggy|buggie|kart)s?\b/g, 'golfcart'], [/\bprivate (jet|plane)s?\b/g, 'privatejet'], [/\bpick ups?\b/g, 'pickup'], [/\bmini coopers?\b/g, 'minicooper']];
var lensFiller = new Set(['a', 'an', 'the', 'car', 'cars', 'vehicle', 'vehicles', 'real']);
// Words that describe more often than they name. With "black suv" the one that has Black in its name comes first, then every other
// SUV. With "gold mustang", which is no vehicle's name, it is every Mustang.
var lensLoose = new Set('old new big small little fast classic vintage red white black blue green yellow orange pink purple grey gray silver gold golden brown my with of in on and or one that this some from gta'.split(' '));
// The beginnings a typed word may match: every word of the text with what follows it, so that "gtr" and "f150" find "GT-R" and "F-150".
var lensStarts = text => { const words = normalise(text).split(' ').filter(Boolean); return '|'+words.map((word, i) => words.slice(i, i + 4).join('')).join('|'); };
var lensBook = null;
// "gt r" and "f 150" are tried as one word first. If no vehicle has every word, those that have most of them are found (`part`).
function lensFind(query) {
  const typed = normalise(query).replace(/\b(sea|float) ?planes?\b/g, '$1plane'), joined = typed.replace(/\b([a-z]) (?=\w)/g, '$1').replace(/ (?=[a-z]\b)/g, '');
  let found = null;
  for (const every of [true, false]) for (const text of new Set([joined, typed])) if ((found = lensFindWords(text, every))?.length) {
    const rest = every ? lensFindWords(text, true, true).filter(row => !found.some(one => one.id === row.id)) : [];
    return Object.assign([...found, ...rest], {part:found.part, read:found.read, first:rest.length ? found.length : 0});
  }
  // A paint colour need not be part of a car's recorded name. Use the catalogue
  // body style for a "small red car" and make the partial match explicit.
  const details = typed.split(' ').filter(word => !lensFiller.has(word));
  if (/\bcars?\b/.test(typed) && details.length && details.every(word => lensLoose.has(word))) {
    const style = details.some(word => ['small', 'little'].includes(word)) ? 'compact' :
      details.includes('big') ? 'suv' : details.includes('fast') ? 'sports' : '';
    if (style) {
      const choices = lensFindWords(style, true).filter(row => !/boat|plane|helicopter|cycle/i.test(lensVehicle(row.id).cls));
      // Keep only the player's visible catalogue matches. Compare their own image
      // scores, so a hidden variant cannot move a visible model up the list.
      const talk = lensLive ? lensLive.talk : lensNow.talk;
      if (talk && choices.length > 1) {
        const scores = new Map(talk.order.flatMap(group => group.list.map(item => [item.id, item.score])));
        choices.sort((a, b) => (scores.get(b.id) ?? -1) - (scores.get(a.id) ?? -1));
        choices.visual = true;
      }
      return Object.assign(choices, {part:true, read:[]});
    }
  }
  return found;
}
// `kind`: without the words of lensLoose.
function lensFindWords(query, every, kind = false) {
  lensBook ||= intelData.vehicles.map(row => ({id:row.id, real:row.real || '', ordinary:!row.base, car:!/boat|plane|helicopter|cycle/i.test(row.cls), words:normalise([row.name, row.make, row.real, row.base, row.cls, row.style].filter(Boolean).join(' ')).split(' '),
    in:[[row.name, row.make], [row.real], [row.base, row.cls, row.style, row.set]].map(part => lensStarts(part.filter(Boolean).join(' ')))}));
  let typed = lensPairs.reduce((text, [pair, word]) => text.replace(pair, word), normalise(query)).split(' ').filter(Boolean);
  if (typed.some(word => !lensFiller.has(word))) typed = typed.filter(word => !lensFiller.has(word));
  if (typed.join('').length < 2) return null;
  // What the player's setting hides is taken out first, so nothing below can find it, count it or be put right by its name.
  // A "new car" is not a news helicopter.
  const cars = /\bcars?\b/.test(query) && typed.every(word => lensLoose.has(word));
  const book = lensBook.filter(row => lensAllowed(row.id) && (row.car || !cars)), where = (row, words) => Math.min(9, ...words.map(word => row.in.findIndex(part => part.includes('|'+word))).filter(at => at >= 0));
  let names = null;
  let asked = typed.map(word => {
    const known = Object.hasOwn(lensCalled, word), called = known ? lensCalled[word] : [word], many = book.filter(row => where(row, called) < 9).length;
    if (word.length < 4 || /\d/.test(word) || many || lensLoose.has(word)) return {word, words:called, many, short:!known && (word.length < 3 || /^\d+$/.test(word))};
    names ||= [...new Set(book.flatMap(row => row.words).concat(Object.keys(lensCalled).filter(name => !lensPairs.some(([, made]) => made === name))))].filter(name => name.length > 3 && !/\d/.test(name));
    // One wrong letter, also in a name that is still being typed; failing that, two in a long one.
    let near = names.filter(name => oneEdit(word, name)), guess = !near.length;
    if (!near.length && word.length > 5) near = names.filter(name => name.length > word.length && [-1, 0, 1].some(step => oneEdit(word, name.slice(0, word.length + step))));
    if (!near.length && word.length > 6) near = names.filter(name => name[0] === word[0] && withinTwoEdits(word, name));
    const words = near.flatMap(name => Object.hasOwn(lensCalled, name) ? lensCalled[name] : [name]);
    return {word, words, many:book.filter(row => where(row, words) < 9).length, near, guess};
  });
  if (kind) asked = asked.filter(one => !lensLoose.has(one.word));
  if (!every) {
    asked = asked.filter(one => one.many && !one.short && !lensLoose.has(one.word));
    if (asked.some(one => !one.guess)) asked = asked.filter(one => !one.guess);
  }
  // By the game's name first, then by the real car, then by kind. In each the ordinary versions first, and those of which the
  // real car is named first before those that only borrow from it. With part of the words, the rarer word counts for more.
  const rows = [];
  for (const row of book) {
    const places = asked.map(one => where(row, one.words)), hits = places.filter(at => at < 9);
    if (!hits.length || every && hits.length < places.length) continue;
    const early = Math.max(...asked.flatMap(one => one.words).map(word => row.in[1].indexOf('|'+word)));
    rows.push({id:row.id, hits:hits.length, rare:every ? 0 : Math.max(...asked.map((one, i) => places[i] < 9 ? 1 / one.many : 0)), at:Math.max(...hits), early:places.includes(1) ? early : 0, real:places.includes(1) ? row.real : '', ordinary:row.ordinary});
  }
  const most = Math.max(...rows.map(row => row.hits)), found = rows.filter(row => row.hits === most).sort((a, b) => b.rare - a.rare || a.at - b.at || b.ordinary - a.ordinary || a.early - b.early);
  return Object.assign(found, {part:!every, read:asked.filter(one => one.near)});
}
var lensFew = 12;
// While there is text in the box, the box and what it finds take the place of the rest: on a small screen all of the part that
// the keyboard leaves free.
function lensSearch(input, all = false) {
  const place = input.closest('.lens-search'), found = lensFind(input.value), on = !!input.value.trim(), shown = found ? all ? found : found.slice(0, lensFew) : [], count = place.querySelector('.lens-count');
  place.classList.toggle('is-finding', on); place.parentElement.classList.toggle('has-finding', on); place.querySelector('.lens-shut').hidden = !on;
  count.textContent = !found ? '' : !found.length ? 'Nothing by that name. Try a maker, a real car or a kind, such as pickup.' :
    (found.part ? 'Nothing fits every word. These are the closest. ' : found.first ? found.first+(found.first === 1 ? ' fits every word and comes first. ' : ' fit every word and come first. ') : '')+found.read.map(({word, near}) => 'Showing “'+near.slice(0, 2).join('” and “')+'” for “'+word+'”. ').join('') +
    (found.length === 1 ? '1 vehicle' : found.length+' vehicles')+(shown.length < found.length ? ', the first '+shown.length+' shown' : '')+'.'+
    (found.visual ? ' Closest to your picture first.' : '')+(shown.some(item => item.real) ? ' Real cars according to a community guide.' : '');
  place.querySelector('.lens-found').innerHTML = shown.map(item => lensChoice(item.id, item.real)).join('')+(shown.length < found?.length ? '<button type="button" class="lens-every">Show all '+found.length+'</button>' : '');
  if (!all) place.scrollTop = 0;
}
// The search's own buttons, the same in both places. True if the tap was on one of them.
function lensSearchTap(target) {
  const every = target.closest('.lens-every'), shut = target.closest('.lens-shut'), place = target.closest('.lens-search'), input = place?.querySelector('input');
  if (every) { lensSearch(input, true); place.querySelectorAll('.lens-choice')[lensFew]?.focus({preventScroll:true}); }
  if (shut) lensSearchShut(input);
  return !!(every || shut);
}
function lensSearchShut(input) {
  input.value = ''; lensSearch(input);
  const title = input.closest('.lens-panel, .lens-side').querySelector('h2');
  title.tabIndex = -1; title.focus({preventScroll:true});         // which also puts the keyboard away
}
// The part of the page that is in view. A phone's keyboard makes it smaller, in most browsers without making the page smaller.
function lensSeen() {
  const page = lensPage(), view = window.visualViewport, near = view && view.scale < 1.05;
  page?.style.setProperty('--seen-top', (near ? Math.max(0, view.offsetTop) : 0)+'px');
  page?.style.setProperty('--seen-high', near ? view.height+'px' : '100dvh');
}
for (const name of ['resize', 'scroll']) window.visualViewport?.addEventListener(name, lensSeen);

// ---- The card -----------------------------------------------------------------------------------------------------------

// Three pages at most: [title, rows, whether it holds a figure]. What is not recorded is left out. A picture cannot show
// whether this one is locked, alarmed, damaged or loaded, so nothing here claims to.
function lensPages(f) {
  const row = (label, value) => value ? [[label, esc(value)]] : [], bar = (label, key) => f[key] == null ? [] : [{label, value:Number(f[key])}];
  const sell = f['Sell Value (Stolen)'], cost = f['Can Be Registered'] === 'Yes' && f['Story Mode Price'];
  const value = [...row('Access', f.Access === 'Keyless (Key Cloner)' && 'Key cloner'), ...row('Tracker', f.Tracker), ...row('Sell value', sell && 'Varies; '+sell+' recorded'), ...row('Cost to register', f['Can Be Registered'] === 'No' ? 'Cannot be registered' : cost)];
  const speed = [...bar('Speed', 'Speed'), ...bar('Acceleration', 'Acceleration'), ...bar('Asphalt handling', 'Asphalt Handling'), ...bar('Off-road handling', 'Off-Road Handling'), ...bar('Strength', 'Strength'), ...row('Off-road rating', f.Rating)];
  const rest = [...row('Type', f['Vehicle Class']), ...row('Era', f.Era), ...row('Seats', f.Seats), ...row('Storage', f.Storage), ...row('Specialist', f.Specialist !== 'None' && f.Specialist)];
  return [['Value', value, !!(sell || cost)], ['Performance', speed, true], ['Details', rest, false]].filter(([, rows]) => rows.length);
}
var lensCardRow = row => Array.isArray(row) ? '<div><dt>'+row[0]+'</dt><dd>'+row[1]+'</dd></div>'
  : '<div class="lens-meter"><dt>'+row.label+'</dt><dd>'+row.value.toFixed(1)+'</dd><i aria-hidden="true" style="--n:'+Math.max(0, Math.min(10, row.value))+'"></i></div>';
function lensMapPlaces(pins) {
  if (!pins.length) return '';
  const link = (pin, label) => '<a data-lens-pin="'+esc(pin.id)+'" href="'+esc(discoveryPinHref(pin.id))+'">'+label+'</a>';
  if (pins.length === 1) return link(pins[0], phoneGlyph('pin')+'<span>On the map</span>');
  const places = pins.map((pin, index) => {
    const area = discoveryArea(pin), landmark = discoveryNearestLandmark(pin);
    let detail = '';
    if (landmark && intelPinOk(landmark)) {
      const dx = pin.x-landmark.x, dy = pin.y-landmark.y, distance = Math.hypot(dx,dy);
      const bearing = ['N','NE','E','SE','S','SW','W','NW'][discoveryHeading(dx,dy)];
      detail = distance < .02 ? 'At '+discoveryName(landmark)
        : 'About '+discoveryLength(distance)+' '+bearing+' of '+discoveryName(landmark);
    }
    const title = [area, 'Pin '+(index+1)].filter(Boolean).join(' · ');
    return '<li>'+link(pin, '<strong>'+esc(title)+'</strong>'+(detail ? '<small>'+esc(detail)+'</small>' : ''))+'</li>';
  });
  return '<details class="lens-map-places"><summary>'+pins.length+' map locations</summary><ol>'+places.join('')+'</ol></details>';
}

// Tag this particular Lens history entry so Back can return to the pin selected on its card.
// A live scan replaces its own history entry on leaving. Its return target is the entry before it.
function lensMapVisit() {
  const visit = Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-');
  history.replaceState({...history.state, lensMapVisit:visit}, '');
  return visit;
}
function lensRememberPin(event, link, talk, visit) {
  if (!link?.dataset.lensPin || !talk || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  talk.mapReturn = {visit:visit || lensMapVisit(), pin:link.dataset.lensPin};
}
function lensRestorePin(page) {
  const handoff = lensNow.talk?.mapReturn;
  if (!handoff || handoff.visit !== history.state?.lensMapVisit) return;
  const link = [...page.querySelectorAll('[data-lens-pin]')].find(el => el.dataset.lensPin === handoff.pin);
  if (!link) return;
  const places = link.closest('details');
  if (places) places.open = true;
  requestAnimationFrame(() => {
    if (link.isConnected) { link.focus({preventScroll:true}); link.scrollIntoView({block:'center', inline:'nearest'}); }
  });
}
function lensCardMarkup(id, live) {
  const fields = lensFields(id), pages = lensPages(fields), first = pages.findIndex(page => page[2]), pins = lensPins(id), entry = '#catalog/gtabase/'+esc(id);
  const room = phoneAppById.has('showroom') && lensVehicle(id) ? '#app/showroom/'+esc(id) : '';
  return '<div class="lens-card" role="group" aria-roledescription="card" aria-label="'+esc(lensName(id))+'" data-leaf="'+Math.max(0, first)+'" style="--rows:'+Math.max(1, ...pages.map(page => page[1].length))+'">' +
    (pages.length > 1 ? '<div class="lens-dots"><span class="lens-leaf" role="status"></span>'+'<i></i>'.repeat(pages.length)+'</div>' : '') +
    '<header><div><p>'+esc(fields.Manufacturer || 'Vehicle')+'</p><h2>'+esc(lensShortName(id))+'</h2></div>'+lensThumb(id)+'</header>' +
    (first < 0 ? '<p class="lens-nothing">No value or performance figures are recorded. '+(room ? '<a href="'+room+'">See it in Showroom</a>' : '<a href="'+entry+'">Open the full entry</a>')+'</p>' : '') +
    pages.map(([title, rows]) => '<dl aria-label="'+title+'">'+rows.map(lensCardRow).join('')+'</dl>').join('') +
    (pages.length > 1 ? '<button type="button" class="lens-turn"><span>Next page</span>'+lensGlyph('next')+'</button>' : '')+'</div>' +
    '<p class="lens-typical">Typical figures for this model, from a community guide. Scan it in the game for this exact car. Unofficial.</p>' +
    '<div class="lens-after"><button type="button" data-reply="wrong"><span>Not this one?</span></button>'+(live ? lensAgain : '') +
    (room ? '<a href="'+room+'">'+phoneGlyph('showroom')+'<span>Showroom</span></a>' : '') +
    (live && room ? '' : '<a href="'+entry+'">'+phoneGlyph('guides')+'<span>Full entry</span></a>') +
    lensMapPlaces(pins)+'</div>'+lensLocalChoice(id,live)+'<div class="lens-listed" data-vehicle="'+esc(id)+'"></div>';
}
function lensTurn(card, by) {
  const leaves = [...card?.querySelectorAll('dl') || []];
  if (!leaves.length) return;
  const at = card.dataset.leaf = (Number(card.dataset.leaf) + by + leaves.length) % leaves.length;
  leaves.forEach((leaf, i) => { leaf.hidden = i !== at; });
  card.querySelectorAll('.lens-dots i').forEach((dot, i) => dot.classList.toggle('is-on', i === at));
  const told = card.querySelector('.lens-leaf');
  if (told) told.textContent = leaves[at].getAttribute('aria-label')+', page '+(at + 1)+' of '+leaves.length;
}
// Which vehicles the game's scan list has, from Showroom's data: {record: model}. Until it is there the card says nothing about it.
var lensScans = null;
function lensScanList() {
  if (!lensScans) latePart('showroom').then(() => showroomIndex()).then(index => { lensScans = index.scans || null; lensTickText(); }, () => {});
}
function lensTickText() {
  const place = lensPage()?.querySelector(lensLive ? '.lens-live .lens-listed' : '.lens-side .lens-listed');
  if (!place || !lensScans) return;
  const model = lensScans[place.dataset.vehicle], on = state.vehicleScans.includes(model);
  if (!model) { place.innerHTML = '<p>Not on the scan list</p>'; return; }
  if (!place.firstChild) place.innerHTML = '<button type="button" class="lens-tick" data-model="'+esc(model)+'">'+phoneGlyph('check')+'<span></span></button>';
  place.firstChild.setAttribute('aria-pressed', String(on));
  place.querySelector('span').textContent = on ? 'Scanned, in this app’s list' : 'Mark as scanned in this app';
}
function lensTick({dataset:{model}}) {
  const before = state.vehicleScans;
  state.vehicleScans = before.includes(model) ? before.filter(id => id !== model) : [...before, model];
  if (!save()) { state.vehicleScans = before; notifyUser('Could not save the scan on this device.'); }
  lensTickText();
}
// The parts of the card that work the same in both places. True if the tap was on one of them.
function lensCardTap(target) {
  const turn = target.closest('.lens-turn'), tick = target.closest('.lens-tick');
  if (turn) lensTurn(turn.closest('.lens-card'), 1);
  if (tick) lensTick(tick);
  return !!(turn || tick);
}
function lensCardKeys(event, card) {
  if (!card || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault(); event.stopPropagation();
  lensTurn(card, event.key === 'ArrowRight' ? 1 : -1);
}
// A swipe across the card turns the page.
function lensWireSwipe(page) {
  let from = null;
  page.addEventListener('pointerdown', event => { const card = event.target.closest('.lens-card'); from = card && {card, x:event.clientX, y:event.clientY}; });
  page.addEventListener('pointerup', event => {
    if (!from) return;
    const {card, x, y} = from, dx = event.clientX - x, dy = event.clientY - y;
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.6 * Math.abs(dy)) lensTurn(card, dx < 0 ? 1 : -1);
  });
}

// ---- Read an objective -------------------------------------------------------------------------------------------------

// The English pack uses the same integrity checks and offline store as the vehicle
// network. Android ships both. No picture or recognised words enter either store.
var lensTextFiles = {
  worker:['life/lens/ocr-worker.js', 4728, '3dcd62f69d6a9f96ba4d75da7781d2467a8067a05405537ee0a2894af653b104'],
  core:['life/lens/ocr-core-9dbc713088.dat', 28180, '9dbc713088d9eeddab40f2758924a034ca0cb423787f297a08e59321e3f22a3f'],
  wasm:['life/lens/ocr-wasm-f57fde08c4.dat', 1057015, 'f57fde08c44cd45d9520a148290496d2b932600be2359af295803caaf8160766'],
  english:['life/lens/ocr-english-f22e6d9b28.dat', 1967599, 'f22e6d9b2804c62b69c5d2afd9007724469ded1c523f939be743bf829fcf9c6d']
};
var lensReader = null;
var lensSceneFile = ['life/lens/scenes-5f3425ba0b.dat',184949,'5f3425ba0bc35df88c4e629345fea8f1e733ba80be74037654a83fcae9b136d1'];
// Compare a full screenshot only on request. A close reference frame can help when the
// bottom line is dialogue. The crop, sample and distances stay out of saved data.
function lensSceneSample(source, box) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if(box){
    const [x,y,w,h]=box,sx=source.width/320,sy=source.height/180;
    ctx.drawImage(source,x*sx,y*sy,w*sx,h*sy,0,0,96,96);
  }else ctx.drawImage(source,0,0,96,96);
  const pixels = ctx.getImageData(0,0,96,96).data, rgb = new Float32Array(108);
  lensWipe(canvas);
  for (let y=0; y<96; y++) for (let x=0; x<96; x++) {
    const offset = ((y>>4)*6+(x>>4))*3;
    for (let c=0; c<3; c++) rgb[offset+c] += pixels[(y*96+x)*4+c]/256;
  }
  return frameSignature(rgb);
}
// The encoder trained by build-lens-scenes.py has four 3x3 stride-two convolutions
// and a 96-value projection. Keep this path independent of the vehicle runtime.
function lensSceneVector(source, model) {
  const canvas = document.createElement('canvas');
  canvas.width = 144; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source,0,0,144,96);
  const pixels = ctx.getImageData(0,0,144,96).data;
  lensWipe(canvas);
  let width = 48, height = 32, channels = 3;
  let values = new Float32Array(width*height*channels);
  const means = [0,0,0];
  for (let y=0; y<96; y++) for (let x=0; x<144; x++) {
    const at = (Math.floor(y/3)*width+Math.floor(x/3))*3;
    for (let c=0;c<3;c++) {
      const v = pixels[4*(y*144+x)+c]/(255*9);
      values[at+c] += v;
      means[c] += v/(width*height);
    }
  }
  let sum = 0;
  for (let i=0;i<values.length;i++) {
    values[i] -= means[i%3];
    sum += values[i]*values[i];
  }
  // Reject a blank frame before normalising low contrast.
  const variance = sum/values.length;
  if (variance < .00025) return null;
  const norm = Math.sqrt(variance+.0025);
  for (let i=0;i<values.length;i++) values[i] /= norm;
  for (const [bytes,scale,bias] of model) {
    const weights = Int8Array.from(atob(bytes),ch=>ch.charCodeAt(0));
    const out = scale.length;
    if (!bias.length) {
      const vector = new Float32Array(out);
      for (let k=0;k<out;k++) {
        let dot=0;
        for (let i=0;i<values.length;i++) dot += weights[k*values.length+i]*values[i];
        vector[k] = dot*scale[k];
      }
      const length = Math.hypot(...vector);
      return length ? vector.map(x=>x/length) : null;
    }
    const result = new Float32Array((width/2)*(height/2)*out);
    let pos = 0;
    for (let y=0;y<height;y+=2) for (let x=0;x<width;x+=2) {
      for (let k=0;k<out;k++) {
        let dot=0;
        for (let dy=y ? -1 : 0;dy<=1;dy++) {
          const first = x ? -1 : 0;
          let w = (9*k+(dy+1)*3+first+1)*channels;
          let i = ((y+dy)*width+x+first)*channels;
          const end = i+(2-first)*channels;
          while (i<end) dot += values[i++]*weights[w++];
        }
        result[pos++] = Math.max(0,dot*scale[k]+bias[k]);
      }
    }
    width/=2; height/=2; channels=out; values=result;
  }
  return null;
}

// Estimate the end of a dim display surround along one edge. Use the middle
// half of each scanline so bars on the other axis do not vote for this edge.
function lensScreenMargin(pixels, vertical, reverse) {
  const width = 96, height = 64;
  const length = vertical ? height : width, cross = vertical ? width : height;
  const max = Math.floor(length*.29);
  const colours = [], textures = [], steps = [];
  const lineOffset = line => (reverse ? length-1-line : line)*(vertical ? width : 1)*4;
  const stride = vertical ? 4 : width*4;
  const count = cross/2, start = (cross/4)*stride;
  for (let n=0; n<=max+2; n++) {
    const offset = lineOffset(n)+start, prev = n ? lineOffset(n-1)+start : offset;
    const means = [0,0,0];
    let difference=0, spread=0;
    for (let j=0; j<count; j++) {
      for (let c=0; c<3; c++) {
        const v = pixels[offset+j*stride+c];
        means[c] += v;
        difference += Math.abs(v-pixels[prev+j*stride+c]);
      }
    }
    for (let c=0; c<3; c++) means[c] /= count;
    for (let j=0; j<count; j++) for (let c=0; c<3; c++)
      spread += Math.abs(pixels[offset+j*stride+c]-means[c]);
    colours.push(means.map(v=>v/255));
    textures.push(spread/(765*count));
    steps.push(difference/(765*count));
  }
  // Logistic fit and acceptance threshold from review/lens-eval/train-margins.py.
  const weights = [-1.26511,118.21681,1.01724,-41.62918,-8.5032,-25.98106,-24.4155,-7.63373];
  let bestScore=4.5, margin=0;
  for (let n=3; n<=max; n++) {
    const mean=[0,0,0];
    let variation=0, delta=0;
    for (let i=0; i<n; i++) for (let c=0; c<3; c++) mean[c]+=colours[i][c]/n;
    for (let c=0; c<3; c++) {
      delta+=Math.abs(mean[c]-(colours[n][c]+colours[n+1][c])/2)/3;
      for (let i=0; i<n; i++) variation=Math.max(variation,Math.abs(colours[i][c]-mean[c]));
    }
    const features=[Math.min(steps[n],.13),Math.min((textures[n]+textures[n+1]+textures[n+2])/3,.10),
      Math.max(...textures.slice(0,n)), Math.min(delta,.15),variation,Math.max(...steps.slice(1,n)),
      (mean[0]+mean[1]+mean[2])/3];
    const score=features.reduce((sum,v,i)=>sum+v*weights[i+1],weights[0]);
    if (score>bestScore) { bestScore=score; margin=n; }
  }
  return margin/length;
}

function lensFramedScreen(source) {
  const canvas=document.createElement('canvas');
  canvas.width=96; canvas.height=64;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,0,0,96,64);
  const pixels=ctx.getImageData(0,0,96,64).data;
  let left=lensScreenMargin(pixels,false,false), right=lensScreenMargin(pixels,false,true);
  let top=lensScreenMargin(pixels,true,false), bottom=lensScreenMargin(pixels,true,true);
  if (!left || !right) left=right=0;
  if (!top || !bottom) top=bottom=0;
  if (!left && !top) { lensWipe(canvas); return null; }
  const w=source.naturalWidth || source.videoWidth || source.width;
  const h=source.naturalHeight || source.videoHeight || source.height;
  canvas.width=144; canvas.height=96;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,left*w,top*h,(1-left-right)*w,(1-top-bottom)*h,0,0,144,96);
  return canvas;
}

// Find a display edge with support across much of the line. Compare the pixels
// immediately inside and outside it. A bright piece of furniture in the outer
// part of the photo therefore need not resemble the wall beside the screen.
function lensDisplayEdge(data, width, height, vertical, reverse) {
  const depth = vertical ? height : width, cross = vertical ? width : height;
  const step = (vertical ? width : 1) * (reverse ? -4 : 4);
  const difference = (a,b) => (Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2]))/3;
  let best = null, bestScore = 0;
  const sampleStart = Math.floor(cross*.27), sampleEnd = cross*.73;
  const minimumSupport = Math.ceil((sampleEnd-sampleStart)/3*.54);
  for (let tilt = -8; tilt <= 8; tilt++) {
    const slope = tilt/80;
    for (let middle = Math.ceil(depth*.055); middle <= depth*.32; middle++) {
      let score = 0, support = 0;
      for (let c = sampleStart; c < sampleEnd; c += 3) {
        const d = Math.round(middle + slope * (c-cross/2));
        if (d < 4 || d+3 >= depth) continue;
        const axis = reverse ? depth-1-d : d;
        const pos = 4*(vertical ? axis*width+c : c*width+axis);
        const across = difference(pos-2*step,pos+step);
        const outside = difference(pos-2*step,pos-4*step);
        if (across > outside+5) support++;
        score += Math.min(45,across) - Math.min(45,outside)*1.5;
      }
      if (score > bestScore && support >= minimumSupport) {
        bestScore = score;
        const direction = reverse ? -1 : 1;
        best = {offset:(reverse ? depth-1-middle : middle)-direction*slope*cross/2, slope:direction*slope};
      }
    }
  }
  return best;
}

// Rectify the detected quadrilateral on a small working image. Its pixels stay
// in memory and the source photo remains available for the text reader.
function lensStraightenDisplay(source) {
  const canvas = document.createElement('canvas'), width = 144, height = 96;
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source,0,0,width,height);
  const original = ctx.getImageData(0,0,width,height).data;
  const edges = [[false,false],[false,true],[true,false],[true,true]]
    .map(([vertical,reverse]) => lensDisplayEdge(original,width,height,vertical,reverse));
  if (edges.some(edge => !edge)) { lensWipe(canvas); return null; }
  const [left,right,top,bottom] = edges;
  function corner(side, end) {
    const x = (side.offset+side.slope*end.offset)/(1-side.slope*end.slope);
    return [x,end.offset+end.slope*x];
  }
  const [tl,tr,bl,br] = [corner(left,top),corner(right,top),corner(left,bottom),corner(right,bottom)];
  const output = ctx.createImageData(width,height);
  for (let y=0; y<height; y++) {
    const v=(y+.5)/height;
    const x0=tl[0]+(bl[0]-tl[0])*v, y0=tl[1]+(bl[1]-tl[1])*v;
    const x1=tr[0]+(br[0]-tr[0])*v, y1=tr[1]+(br[1]-tr[1])*v;
    for (let x=0; x<width; x++) {
      const u=(x+.5)/width;
      const sx=clamp(Math.round(x0+(x1-x0)*u),0,width-1), sy=clamp(Math.round(y0+(y1-y0)*u),0,height-1);
      const from=(sy*width+sx)*4, to=(y*width+x)*4;
      output.data[to]=original[from]; output.data[to+1]=original[from+1]; output.data[to+2]=original[from+2]; output.data[to+3]=255;
    }
  }
  ctx.putImageData(output,0,0);
  return canvas;
}

function lensCompareScene(source, index, exactOnly=false, cropped=false) {
  const sample = lensSceneSample(source), best = new Map(), learned = [];
  const query = exactOnly ? null : lensSceneVector(source,index.model);
  for (const mission of missions.filter(finderVisible)) {
    for (const [title, ids] of scenesByMission.get(normalise(mission.title)) || []) {
      if (!storyTextOk(title)) continue;
      for (const id of ids) {
        if (!Object.hasOwn(index,id)) continue;
        const data = Uint8Array.from(atob(index[id]), c=>c.charCodeAt(0));
        const distance = frameDistance(sample, frameSignature(data.subarray(0,108)));
        if (distance < .065 && (!best.has(mission) || distance < best.get(mission).distance))
          best.set(mission, {mission,title,distance});
        if (query) {
          const embedding = new Int8Array(data.buffer,108);
          let dot=0, norm=0;
          for (let j=0;j<query.length;j++) {
            dot+=query[j]*embedding[j];
            norm+=embedding[j]*embedding[j];
          }
          if (norm) learned.push({mission,title,score:dot/Math.sqrt(norm)});
        }
      }
    }
  }
  const [first,second] = [...best.values()].sort((a,b)=>a.distance-b.distance);
  const exact = first && (!second || second.distance-first.distance > .018) ? first : null;
  if (exactOnly) return exact;
  if (!query) return null;
  // Very close copies retain the colour comparison. When the two methods disagree
  // or competitors are too close, ask for text instead of proposing a mission.
  const [top,runner] = learned.sort((a,b)=>b.score-a.score).filter((item,i,all)=>
    !i || item.mission!==all[0].mission);
  if (!top || exact && exact.mission!==top.mission) return null;
  if (!cropped && exact && exact.distance < .018) return exact;
  const minimum = cropped ? Math.max(.86,index.limits[0]) : index.limits[0];
  const lead = cropped ? Math.max(.12,index.limits[1]) : index.limits[1];
  if (top.score < minimum) return undefined; // A weak full-frame match may have a display border.
  if (runner && top.score-runner.score < lead) return null;
  return top;
}

function lensNearestScene(source, index, exactOnly=false) {
  const direct=lensCompareScene(source,index,exactOnly);
  if (direct !== undefined || exactOnly) return direct;
  const screen=lensFramedScreen(source);
  if (screen) {
    let match;
    try { match=lensCompareScene(screen,index,false,true); }
    finally { lensWipe(screen); }
    if (match !== undefined) return match;
  }
  const display=lensStraightenDisplay(source);
  if (!display) return null;
  try {
    const match=lensCompareScene(display,index,false,true);
    return match && match.score >= .91 ? match : null;
  } finally { lensWipe(display); }
}
async function lensMatchScene() {
  if (!lensReader || lensReader.stop || !lensNow.source) return;
  if (!storyAllows(1)) {
    lensNow.message = 'Choose your chapter in Chapters to match mission photos.';
    lensPaint(true);
    return;
  }
  const job = ++lensNow.job, stop = lensReader.stop = new AbortController();
  const timer = setTimeout(()=>stop.abort(),15000);
  lensReader.scene = null;
  lensReader.archive = null;
  lensReader.feedback = '';
  lensNow.phase = 'busy';
  lensNow.message = '';
  lensPaint(true);
  try {
    let cache;
    if (!lensInstalled() && 'caches' in window) try { cache = await caches.open(lensPack.cache); } catch {}
    const data = await lensUnpack(await lensFile(lensSceneFile, cache, stop.signal, ()=>{}));
    if (job !== lensNow.job) return;
    lensReader.scene = lensNearestScene(lensNow.source, JSON.parse(new TextDecoder().decode(data)));
    lensReader.feedback = 'scene/'+(lensReader.scene ? 'match' : 'empty')+'/na';
    if (!lensReader.scene) lensNow.message = 'No close scene at your story setting. Try reading the words instead.';
  } catch {
    if (job === lensNow.job) lensNow.message = stop.signal.aborted ? 'Scene comparison stopped.' : 'Couldn’t load the scene index. Try reading the words.';
  } finally {
    clearTimeout(timer);
    if (job === lensNow.job) {
      lensReader.stop = null;
      lensNow.phase = 'framed';
      lensPaint(true);
      lensPage()?.querySelector('.lens-error,.lens-scene')?.scrollIntoView({block:'nearest'});
    }
  }
}
async function lensMatchArchive() {
  if (!lensReader || lensReader.stop || !lensNow.source) return;
  const job=++lensNow.job, reader=lensReader, stop=reader.stop=new AbortController();
  reader.archive=reader.scene=null;
  // The shared catalogue can keep loading for Photos. Cancel just this request immediately.
  const timeout=setTimeout(()=>stop.abort(),15000);
  stop.signal.addEventListener('abort',()=>{
    clearTimeout(timeout);
    if(job!==lensNow.job || reader!==lensReader)return;
    lensNow.job++;
    reader.stop=null;
    lensNow.phase='framed';
    lensNow.message='Archive comparison stopped.';
    lensPaint(true);
  },{once:true});
  reader.feedback=lensNow.message='';
  lensNow.phase='busy';
  lensPaint(true);
  try {
    const picture=await new Promise(resolve=>lensNow.source.toBlob(resolve,'image/png'));
    if(job!==lensNow.job || stop.signal.aborted)return;
    if(!picture)throw Error('No picture');
    const hits=await matchCatalogueFrame(picture);
    if(job!==lensNow.job || stop.signal.aborted)return;
    reader.archive=hits.slice(0,3);
    if(!hits.length)lensNow.message='No close archive match. Try a straighter picture or crop the TV screen in Photos.';
  } catch {
    if(job===lensNow.job)lensNow.message='Couldn’t compare this picture. Try again in Photos.';
  } finally {
    clearTimeout(timeout);
    if(job===lensNow.job && reader===lensReader){
      reader.stop=null;
      lensNow.phase='framed';
      lensPaint(true);
      lensPage()?.querySelector('.lens-error,.lens-scene')?.scrollIntoView({block:'nearest'});
    }
  }
}
function lensArchiveResults(hits) {
  if(!hits?.length)return '';
  const links=hits.map(hit=>{
    const {kind,entry}=hit;
    const info=hit.offset===undefined ? surveyHit(hit) : kind==='pin' ?
      storyPinShown(entry) && discoveryThumbOk(entry) && {title:entry.name,href:discoveryPinHref(entry.id)} :
      storyPhotoShown(entry) && {title:entry.title,href:hdImagePath(entry)};
    return info ? '<a class="lens-wide lens-main" href="'+esc(info.href)+'">'+esc((kind==='report'?'Reported · ':'')+info.title)+lensGlyph('next')+'</a>' : '';
  }).join('');
  return links ? '<div class="lens-scene" role="status"><p>Possible archive match</p>'+links+'</div>' : '';
}
function lensSceneResult(scene) {
  if (!scene || !finderVisible(scene.mission) || !storyTextOk(scene.title)) return '';
  const {mission,title} = scene;
  const clean = text=>normalise(text.replace(/\band\b/gi,'&'));
  const step = finderObjectives(mission).find(row=>clean(row.label)===clean(title));
  const href = step ? finderPath+'/'+mission.id+'/'+step.index : pathFor('guides',storyGuideOf(mission.title) || mission);
  return '<div class="lens-scene" role="status"><p>Possible scene · '+esc(mission.title)+'</p><strong>'+esc(title)+'</strong>'+
    '<a class="lens-wide lens-main" href="'+esc(href)+'">'+(step ? 'This is my objective' : 'Check the walkthrough')+lensGlyph('next')+'</a></div>';
}
var lensCaptionBox = [.05, .72, .95, .98], lensAimText = [.04, .38, .96, .62];
function lensMode(objective) {
  if (!!lensReader === objective) return;
  lensReader?.stop?.abort();
  lensNow.job++;
  lensNewPicture(null, 'empty');
  lensReader = objective ? {words:'', stop:null} : null;
}
function lensObjectiveFrame(source, camera = false) {
  lensReader.words = '';
  const wide = source.width / source.height;
  const box = camera ? lensAimText : wide > 3 ? [0, 0, 1, 1] : wide > 1.2 ? lensCaptionBox : lensAimText;
  lensNewPicture(source, 'framed', [...box]);
}
function lensObjectiveCrop() {
  const {source, box:[x0, y0, x1, y1]} = lensNow;
  const w = (x1 - x0) * source.width, h = (y1 - y0) * source.height;
  const scale = Math.min(3, 2048 / w, 1600 / h, Math.sqrt(1800000 / (w * h)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, source.width * x0, source.height * y0, w, h, 0, 0, canvas.width, canvas.height);
  const {width, height} = canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data.buffer;
  lensWipe(canvas);
  return {width, height, pixels};
}
async function lensReadCaption(signal) {
  if (!window.Worker || !window.WebAssembly || !window.DecompressionStream) {
    throw lensSays('This browser can’t read photos. Type the words below.');
  }
  let cache;
  if (!lensInstalled() && 'caches' in window) {
    try { cache = await caches.open(lensPack.cache); } catch { /* A read can work without storage. */ }
  }
  const take = key => lensFile(lensTextFiles[key], cache, signal, () => {});
  const worker = await take('worker');
  const [core, wasm, english] = await Promise.all(['core', 'wasm', 'english'].map(async key => lensUnpack(await take(key))));
  signal.throwIfAborted();
  const crop = lensObjectiveCrop();
  const url = URL.createObjectURL(new Blob([core, '\n', worker], {type:'text/javascript'}));
  let reader;
  try {
    reader = new Worker(url);
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {once:true});
      reader.onerror = () => reject(Error());
      reader.onmessage = ({data}) => data.error ? reject(Error()) : resolve(data.words);
      const bottomPreset = lensCaptionBox.every((value, i) => lensNow.box[i] === value);
      reader.postMessage({...crop, wasm, english, bottomPreset}, [crop.pixels, wasm, english]);
    });
  } finally {
    reader?.terminate();
    URL.revokeObjectURL(url);
  }
}
async function lensReadWords() {
  if (!lensReader || lensReader.stop || !lensNow.source) return;
  const job = ++lensNow.job, stop = lensReader.stop = new AbortController();
  const timer = setTimeout(() => stop.abort(Error('timeout')), 45000);
  lensNow.phase = 'busy';
  lensNow.message = '';
  lensReader.words = '';
  lensReader.feedback = '';
  lensPaint(true);
  try {
    const words = await lensReadCaption(stop.signal);
    if (job !== lensNow.job) return;
    lensReader.words = words;
    lensReader.feedback = 'objective/'+(words ? 'read' : 'empty')+'/na';
    if (!words) lensNow.message = 'No clear words. Move the frame closer to the text or type it below.';
  } catch (error) {
    if (job === lensNow.job && error.name !== 'AbortError') {
      lensNow.message = error.plain ? error.message : 'Couldn’t read this on your device. Try again or type the words below.';
    }
  } finally {
    clearTimeout(timer);
    stop.abort();
    if (job === lensNow.job) {
      lensReader.stop = null;
      lensNow.phase = 'framed';
      lensPaint(true);
      // On short phones the words are below the picture. Bring them into view
      // without opening the keyboard or making a decision for the player.
      const result = lensPage()?.querySelector('.lens-error, .lens-words');
      if (lensReader.words || lensNow.message) result?.scrollIntoView({block:'nearest'});
    }
  }
}
function lensModeButtons(place=false) {
  return '<nav class="lens-modes" aria-label="Lens mode">' +
    '<a href="#app/lens"'+(!place && !lensReader ? ' aria-current="page"' : '')+'>'+phoneGlyph('vehicles')+'Vehicles</a>' +
    '<a href="#app/lens/objective"'+(!place && lensReader ? ' aria-current="page"' : '')+'>'+phoneGlyph('guides')+'Mission objective</a>' +
    '<a href="#app/lens/place"'+(place ? ' aria-current="page"' : '')+'>'+phoneGlyph('pin')+'Places</a></nav>';
}

// A phone photo of a screen can be both rotated and skewed. Rectify the selected
// quadrilateral once from the original pixels, never from the scaled preview.
// Clockwise corners project a unit square onto the source image.
function lensRectify(source,points) {
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=points;
  const a=x1-x2,b=x3-x2,c=y1-y2,d=y3-y2,e=x0-x1+x2-x3,f=y0-y1+y2-y3;
  const det=a*d-b*c;
  if(Math.abs(det)<1e-5)return null;
  const g=(e*d-b*f)/det,h=(a*f-e*c)/det;
  const dx=x1-x0+g*x1,dy=y1-y0+g*y1,ex=x3-x0+h*x3,ey=y3-y0+h*y3;
  const w=source.width, height=source.height;
  const edge=(i,j)=>Math.hypot((points[i][0]-points[j][0])*w,(points[i][1]-points[j][1])*height);
  const width=Math.min(lensLongestSide,Math.round(Math.max(edge(0,1),edge(3,2))));
  const rows=Math.min(lensLongestSide,Math.round(Math.max(edge(0,3),edge(1,2))));
  if(Math.min(width,rows)<32)return null;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=rows;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const input=source.getContext('2d').getImageData(0,0,w,height).data;
  const out=ctx.createImageData(width,rows);
  for(let y=0,m=0;y<rows;y++){
    const t=(y+.5)/rows;
    for(let x=0;x<width;x++,m+=4){
      const s=(x+.5)/width,scale=1/(1+g*s+h*t);
      const px=clamp((x0+dx*s+ex*t)*scale*w-.5,0,w-1),py=clamp((y0+dy*s+ey*t)*scale*height-.5,0,height-1);
      const left=Math.floor(px),top=Math.floor(py),u=px-left,v=py-top;
      const p=(top*w+left)*4,q=left<w-1?p+4:p,stride=top<height-1?w*4:0;
      for(let ch=0;ch<3;ch++)out.data[m+ch]=
        (input[p+ch]*(1-u)+input[q+ch]*u)*(1-v)+(input[p+stride+ch]*(1-u)+input[q+stride+ch]*u)*v;
      out.data[m+3]=255;
    }
  }
  ctx.putImageData(out,0,0);
  return canvas;
}

// Offer capture advice only after a miss. These measurements never veto a match.
function lensCaptureTip(source) {
  const sample=document.createElement('canvas');
  sample.width=48;sample.height=32;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,48,32);
  const {data}=ctx.getImageData(0,0,48,32);
  lensWipe(sample);
  let sum=0,square=0;
  for(let i=0;i<data.length;i+=4){
    const grey=.299*data[i]+.587*data[i+1]+.114*data[i+2];
    sum+=grey;square+=grey*grey;
  }
  const mean=sum/(48*32);
  if(mean<18)return 'The picture looks dark. Check the camera and try a brighter view.';
  if(mean>236)return 'The picture looks bright. Avoid glare or lower the screen brightness.';
  if(square/(48*32)-mean*mean<64)return 'There’s little detail here. Include a building, sign or road.';
  return '';
}

function lensFrameEditor(host,source,apply,place=false) {
  const root=document.createElement('details');
  root.className='lens-correct';
  root.innerHTML='<summary>'+lensGlyph('frame')+'Adjust picture</summary>'+
    '<p class="lens-frame-tip"></p><p>Drag the corners to the edges of the screen. You can also select a corner and tap its new position or use the arrow keys.</p>'+
    '<div class="lens-trim"><canvas aria-label="Picture with adjustable corners" role="img"></canvas>'+
    lensCorners.map((name,i)=>'<button type="button" data-edge="'+i+'" aria-label="'+name+' corner"></button>').join('')+'</div>'+
    '<div class="lens-turns"><button type="button" data-rotate>'+lensGlyph('again')+'Rotate 90°</button><button type="button" data-reset>Reset</button></div>'+
    '<p class="lens-frame-error" role="alert"></p><button type="button" data-rectify>'+(place?'Compare adjusted picture':'Use adjusted picture')+'</button>';
  host.append(root);
  const canvas=root.querySelector('canvas'), handles=[...root.querySelectorAll('[data-edge]')];
  const error=root.querySelector('.lens-frame-error');
  let corners,rotation=0,active=0;
  const reset=()=>{corners=[[0,0],[1,0],[1,1],[0,1]];active=0;rotation=0;};
  const paint=()=>{
    const w=rotation%2?source.height:source.width,h=rotation%2?source.width:source.height;
    const scale=Math.min(1,760/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    canvas.parentElement.style.setProperty('--photo-aspect',String(w/h));
    const ctx=canvas.getContext('2d');
    ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/2);
    ctx.scale(scale,scale);ctx.drawImage(source,-source.width/2,-source.height/2);ctx.restore();
    ctx.beginPath();
    corners.forEach(([x,y],i)=>{
      const button=handles[i];
      button.style.left=x*100+'%';button.style.top=y*100+'%';
      button.setAttribute('aria-pressed',String(i===active));
      button.setAttribute('aria-label',lensCorners[i]+' corner, '+Math.round(x*100)+'% across, '+Math.round(y*100)+'% down');
      ctx.lineTo(x*canvas.width,y*canvas.height);
    });
    ctx.closePath();ctx.strokeStyle='#78ffdb';ctx.lineWidth=3;ctx.stroke();
    ctx.rect(0,0,canvas.width,canvas.height);ctx.fillStyle='#020b19ad';ctx.fill('evenodd');
  };
  const move=(x,y)=>{
    const next=corners.slice();
    next[active]=[clamp(x,0,1),clamp(y,0,1)];
    // Reject inverted, crossed or degenerate selections before sampling any pixels.
    if(next.some(([ax,ay],i)=>{
      const [bx,by]=next[(i+1)%4],[cx,cy]=next[(i+2)%4];
      return (bx-ax)*(cy-ay)-(by-ay)*(cx-ax)<.025 || Math.hypot(ax-bx,ay-by)<.12;
    })){error.textContent='Keep the corners apart and in order.';return;}
    corners=next;error.textContent='';paint();
  };
  const placeAt=event=>{
    const r=canvas.getBoundingClientRect();
    move((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);
  };
  reset();
  root.ontoggle=()=>{if(root.open && root.isConnected && source.width)paint();else lensWipe(canvas);};
  for(const [i,handle] of handles.entries()){
    handle.onpointerdown=e=>{if(e.button || !e.isPrimary)return;active=i;handle.setPointerCapture(e.pointerId);paint();};
    handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))placeAt(e);};
    handle.onclick=()=>{active=i;paint();};
    handle.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!delta)return;
      e.preventDefault();e.stopPropagation();active=i;
      move(corners[i][0]+delta[0]*.01,corners[i][1]+delta[1]*.01);
    };
  }
  canvas.onclick=placeAt;
  root.querySelector('[data-rotate]').onclick=()=>{
    rotation=(rotation+1)%4;
    corners=corners.map(([x,y])=>[1-y,x]);corners.unshift(corners.pop());
    active=(active+1)%4;error.textContent='';paint();
  };
  root.querySelector('[data-reset]').onclick=()=>{reset();error.textContent='';paint();};
  root.querySelector('[data-rectify]').onclick=()=>{
    if(!source.width || !root.isConnected)return;
    try{
      let points=corners;
      for(let i=0;i<rotation;i++)points=points.map(([x,y])=>[y,1-x]);
      const fixed=lensRectify(source,points);
      if(!fixed){error.textContent='Select a larger part of the picture.';return;}
      lensWipe(canvas);apply(fixed);
    }catch{error.textContent='Couldn’t adjust that picture. Try a smaller photo.';}
  };
  return root;
}
function lensObjectiveMarkup(error) {
  if (lensNow.phase === 'busy') return '<div class="lens-busy" role="status"><h2>Reading the frame</h2>' +
    '<button type="button" class="lens-wide" data-lens="cancel-text">Cancel</button></div>';
  const framed = !!lensNow.source;
  const actions = framed ? '<div class="lens-tools lens-crops" role="group" aria-label="Set frame">' +
    '<button type="button" data-lens="bottom">Bottom</button><button type="button" data-lens="middle">Middle</button>' +
    '<button type="button" data-lens="whole">Full picture</button></div>' +
    '<button type="button" class="lens-wide '+(lensReader.words ? '' : 'lens-main')+'" data-lens="look">'+lensGlyph('frame')+'<span>'+(lensReader.words ? 'Read again' : 'Read text')+'</span></button>' :
    '<div class="lens-start">'+(lensCanScan() ? '<button type="button" class="lens-scan lens-main" data-lens="live">'+lensGlyph('camera')+'Scan an objective</button>' : '')+lensChoose()+'</div>';
  const field = '<div class="lens-words"><label for="lens-words"><span>'+(lensReader.words ? 'Check the words before searching' : 'Or type the objective')+'</span>' +
    '<textarea id="lens-words" autocomplete="off" spellcheck="false" rows="2" maxlength="160" placeholder="Mission name or words on screen">'+esc(lensReader.words)+'</textarea></label>' +
    '<button type="button" class="lens-wide lens-main" data-lens="find"'+(lensReader.words.trim() ? '' : ' disabled')+'>Find my place'+lensGlyph('next')+'</button></div>';
  const matched=lensArchiveResults(lensReader.archive);
  const hint = matched ? 'Lens compared the whole picture. Open a result to check it.' : framed ? 'Match the whole picture, or frame one line of English text to read it.' : 'Choose a game screenshot or a photo of your TV. Read English text or match the whole scene.';
  const scene = framed ? '<div class="lens-scene-tools">'+(storyAllows(1) ?
    '<button type="button" class="lens-wide" data-lens="scene">Match scene</button><small>Uses the whole picture. Try a straight-on view with the game filling the frame.</small>' :
    '<button type="button" class="lens-wide" data-action="spoilers">Set your chapter to match scenes</button>')+'</div>' : '';
  return lensModeButtons()+'<h2>'+(matched ? 'Check the match' : framed ? 'Check your picture' : 'Read an objective')+'</h2><p class="lens-lede">'+hint+'</p>'+error+lensSceneResult(lensReader.scene)+matched+
    (framed ? '<button type="button" class="lens-wide" data-lens="archive">Match map or film frame</button>' : '')+
    actions+field+scene+lensFeedbackLink(lensReader.feedback)+(framed ? '<button type="button" class="lens-link" data-lens="new">New picture</button>' : '') +
    '<p class="lens-promise">Your picture stays on this device.'+(lensInstalled() ? '' : ' The first read downloads a 3.1 MB English reader.')+'</p>';
}
function lensReframe(box) {
  lensNow.box = [...box];
  lensPlace();
  lensMoved();
}

// ---- The picture route --------------------------------------------------------------------------------------------------

// While the files come in with nothing waiting for them: how far it is, and the way to stop it.
var lensLoadMarkup = () => '<div class="lens-load"><p>Getting Lens ready, <span data-lens-got>'+lensGot()+'</span>. It carries on if you leave this screen.</p><progress max="1" value="'+lensGetting.part+'" aria-label="Download"></progress><button type="button" data-lens="stop">Stop</button></div>';
var lensChoose = (also = '') => '<label class="lens-choose'+also+'">'+lensGlyph('picture')+'<span>Choose a picture</span><input type="file" accept="image/jpeg,image/png,image/webp" data-lens-file></label>';
function lensSideMarkup() {
  const {phase, message} = lensNow, first = !lensInstalled() && !lensNow.stored;
  const promise = lensFetching() ? lensLoadMarkup() : '<p class="lens-promise">'+(first ? 'The first look downloads Lens once, '+lensMegabytes()+' MB. What you show it never leaves this device.' : lensInstalled() && lensCanScan() ? 'The camera looks at your TV. Pictures stay on this phone.' : 'Works without a connection. What you show it never leaves this device.')+'</p>';
  const error = message ? '<p class="lens-error" role="alert">'+esc(message)+'</p>' : '';
  if (lensReader) return lensObjectiveMarkup(error);
  if (phase === 'empty') {
    // On a phone or tablet the camera leads. A computer's camera faces the player, so there it is the small button.
    const scan = lensCanScan(), point = scan && lensTouch.matches;
    const choose = lensChoose(point ? '' : ' lens-main');
    const take = lensInstalled() ? '' : '<label class="lens-take">'+lensGlyph('camera')+'<span>Take a photo</span><input type="file" accept="image/*" capture="environment" data-lens-file></label>';
    const live = scan ? '<button type="button" class="lens-scan'+(point ? ' lens-main' : '')+'" data-lens="live">'+phoneGlyph('lens')+'<span>'+(point ? 'Scan your TV' : 'Scan your TV with a camera')+'</span></button>' : '';
    return lensModeButtons()+'<div class="lens-top"><p class="lens-say">Beta</p><h2>What am I looking at?</h2></div><p class="lens-lede">'+(point ? 'Point your camera at a vehicle on the TV and Lens suggests what it might be.' : 'Give Lens a screenshot of a vehicle, or a photo of your TV, and it suggests what it might be.')+' It often can’t tell. Best from the front or side, in daylight.</p>'+error +
      '<div class="lens-start">'+(point ? live+choose+take : choose+'<p class="lens-keys">Or paste one with <kbd>Ctrl</kbd> <kbd>V</kbd>, or drop it here.</p>'+take+live)+'</div>'+promise+
      '<button type="button" class="lens-link" data-lens="example">Try an example picture</button>'+lensMatchLink;
  }
  if (phase === 'busy') return '<div class="lens-busy" role="status"><h2 data-lens-step>'+esc(lensNow.step || 'Looking')+'</h2>'+(lensFetching() ? '<div class="lens-load"><progress max="1" value="'+lensGetting.part+'" aria-label="Download"></progress><p data-lens-got>'+lensGot()+'</p><button type="button" data-lens="stop">Cancel</button></div>' : '')+'</div>';
  const again = '<button type="button" class="lens-main lens-wide" data-lens="look" data-lens-again'+(lensNow.moved ? '' : ' hidden')+'>'+lensGlyph('again')+'Look again</button>';
  const tools = '<div class="lens-tools">'+(lensNow.scanned ? '<button type="button" data-lens="live">'+lensGlyph('again')+'Scan again</button>' : '')+'<button type="button" data-lens="new">'+lensGlyph('picture')+'New picture</button></div>';
  if (phase === 'framed') return '<h2>Frame one vehicle</h2><p class="lens-lede">Drag the frame round it, or tap it.</p>'+error+'<button type="button" class="lens-main lens-wide" data-lens="look">'+(first && !lensGetting ? 'Download Lens and identify ('+lensMegabytes()+' MB)' : 'Identify')+'</button>'+tools+promise+(message ? lensSearchMarkup() : '');
  const talk = lensTalkMarkup(lensNow.talk, false)+lensVehicleFeedback(lensNow.talk);
  const angle=lensNow.angle ? '<p class="lens-quiet">Comparing two angles. New picture starts over.</p>' :
    lensNow.vector ? '<label class="lens-angle lens-wide">'+lensGlyph('picture')+'<span>Add another angle of this vehicle</span><input type="file" accept="image/jpeg,image/png,image/webp" data-angle></label>' : '';
  return error+again+tools+'<div class="lens-result">'+(lensNow.talk.pick ? '' : '<figure class="lens-own"><canvas class="lens-mine" width="480" height="270" role="img" aria-label="Your picture"></canvas><figcaption>Yours</figcaption></figure>')+talk+'</div>'+angle;
}

// Puts lensNow on the screen. The finder is kept and changed in place; the side is written afresh.
function lensPaint(focus = false) {
  const page = lensPage();
  if (!page) return;
  const {phase, source:canvas} = lensNow, shown = page.querySelector('.lens-picture');
  page.dataset.phase = phase;
  page.querySelector('.lens-side').innerHTML = lensSideMarkup();
  if(canvas && (phase==='framed' || phase==='done' && !lensNow.talk?.pick)){
    const side=page.querySelector('.lens-side');
    const edit=lensFrameEditor(side,canvas,fixed=>{
      ++lensNow.job;
      if(lensReader)lensObjectiveFrame(fixed);
      else {
        const angle=lensNow.angle;
        lensNewPicture(fixed,'framed',lensMiddle());
        lensNow.angle=angle;
      }
      lensPaint(true);
      page.querySelector('.lens-finder').scrollIntoView({block:'start'});
    });
    side.querySelector(lensReader?'.lens-lede':'.lens-tools')?.after(edit);
  }
  page.dataset.found = String(phase === 'done' && !['none', 'hidden'].includes(lensNow.talk.say));
  if (shown.lensFrom !== canvas) {
    shown.width = canvas?.width || 1; shown.height = canvas?.height || 1; shown.lensFrom = canvas;
    if (canvas) shown.getContext('2d').drawImage(canvas, 0, 0);
  }
  page.querySelector('.lens-plate').style.setProperty('--ratio', canvas ? canvas.width / canvas.height : lensExampleRatio);
  lensPlace();
  lensTurn(page.querySelector('.lens-side .lens-card'), 0); lensTickText();
  const mine = page.querySelector('.lens-mine');
  if (mine && canvas && lensNow.seen) {
    const [x0, y0, x1, y1] = lensNow.seen, ctx = mine.getContext('2d'), w = (x1 - x0) * canvas.width * 1.08, h = (y1 - y0) * canvas.height * 1.08, scale = Math.min(mine.width / w, mine.height / h);
    // Centred on the frame, but moved inwards where that would show the edge of the picture.
    const inside = (middle, whole, view) => view >= whole ? whole / 2 : clamp(middle, view / 2, whole - view / 2);
    const cx = inside((x0 + x1) / 2 * canvas.width, canvas.width, mine.width / scale), cy = inside((y0 + y1) / 2 * canvas.height, canvas.height, mine.height / scale);
    ctx.fillStyle = '#17131f'; ctx.fillRect(0, 0, mine.width, mine.height); ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(scale, 0, 0, scale, mine.width / 2 - cx * scale, mine.height / 2 - cy * scale);
    ctx.drawImage(canvas, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (focus) { const title = page.querySelector('.lens-side h2'); if (title) { title.tabIndex = -1; title.focus({preventScroll:true}); } }
}
function lensPlace() {
  const frame = lensPage()?.querySelector('.lens-frame');
  if (!frame || !lensNow.box) return;
  for (const [side, value] of [['left', lensNow.box[0]], ['top', lensNow.box[1]], ['right', 1 - lensNow.box[2]], ['bottom', 1 - lensNow.box[3]]]) frame.style[side] = value * 100+'%';
}
function lensMoved() {
  lensNow.moved = true;
  if (lensReader?.feedback?.startsWith('objective/')) {
    lensReader.feedback = '';
    lensPage()?.querySelector('.lens-feedback')?.remove();
  }
  if (lensReader?.words) {
    lensReader.words = '';
    const input = lensPage()?.querySelector('#lens-words');
    if (input) {
      input.value = '';
      input.parentElement.querySelector('span').textContent = 'Or type the objective';
      lensPage().querySelector('[data-lens=find]').disabled = true;
      lensPage().querySelector('[data-lens=look]').classList.add('lens-main');
      lensPage().querySelector('[data-lens=look] span').textContent = 'Read text';
    }
  }
  const again = lensPage()?.querySelector('[data-lens-again]');
  if (again) again.hidden = false;
}

// ---- What the player does -----------------------------------------------------------------------------------------------

async function lensTake(file,angle=null) {
  if (lensReader?.stop) { lensReader.stop.abort(); lensReader.stop = null; }
  const job = ++lensNow.job;
  try {
    const source = await lensOpen(file);
    if (job !== lensNow.job) { lensWipe(source); return; }
    if (lensReader) { lensObjectiveFrame(source); lensPaint(true); return; }
    lensNewPicture(source, 'framed', lensMiddle());
    lensNow.angle=angle;
    lensNow.stored = await lensStored();
    if (job !== lensNow.job) return;
    // Once Lens is on the device there is nothing to agree to, so it looks straight away.
    if (lensNow.stored) lensRun(); else lensPaint(true);
  } catch (error) {
    if (job !== lensNow.job) return;
    if (!lensNow.source) lensNow.phase = 'empty';
    else if (lensNow.phase === 'busy') lensNow.phase = lensNow.talk ? 'done' : 'framed';
    lensNow.message = error.message; lensPaint();
  }
}
// A picture that is pasted or dropped. Over the live view it takes the camera's place, so the camera is let go first.
function lensGive(file) {
  if (!file) return;
  if (lensLive) lensCloseLive(true);
  lensTake(file);
}
async function lensRun() {
  if (lensReader) return lensReadWords();
  const job = ++lensNow.job, current = () => job === lensNow.job, ready = lensAwake() ? null : lensReady();
  Object.assign(lensNow, {phase:'busy', message:'', step:!ready ? 'Looking' : lensFetching() ? 'Downloading Lens' : 'Waking Lens up'});
  lensPaint(true);
  const step = text => { lensNow.step = text; const line = lensPage()?.querySelector('[data-lens-step]'); if (line && current()) line.textContent = text; };
  try {
    await ready;
    if (!current()) return;
    const load = lensPage()?.querySelector('.lens-busy .lens-load');
    if (load) load.hidden = true;
    if (!lensNow.places) {
      step('Finding it');
      const whole = await lensLook(null);
      if (!current()) return;
      lensNow.places = whole.places;
      const found = lensBoxAt(whole.places);
      if (!lensNow.moved && found.strength >= lensIndex.limits.place) { lensNow.box = lensTidyBox(found.box); lensPlace(); }
    }
    step('Comparing');
    const box = [...lensNow.box], look = await lensLook(box);
    if (!current()) return;
    Object.assign(lensNow, {phase:'done', vector:look.vector, talk:lensBegin(lensRank(lensFuse(look.vector,lensNow.angle), lensNow.places), lensIndex.limits), seen:box, moved:false});
    lensPaint(true); lensShowResult();
  } catch (error) {
    if (!current()) return;
    Object.assign(lensNow, {phase:lensNow.talk ? 'done' : 'framed', message:error.name === 'AbortError' ? '' : error.message});
    lensPaint(true);
  }
}
function lensShowResult() {
  const side = lensPage()?.querySelector('.lens-side');
  if (side && getComputedStyle(side).overflowY === 'visible') side.querySelector('.lens-result').scrollIntoView({behavior:reduced.matches ? 'auto' : 'smooth'});
  else if (side) { side.scrollTop = 0; scrollTo(0, 0); }
}
var lensActs = {
  scene:lensMatchScene,
  archive:lensMatchArchive,
  live:() => { if (lensNow.scanned) lensActs.new(); lensOpenLive(); },
  bottom:() => lensReframe(lensCaptionBox),
  middle:() => lensReframe(lensAimText),
  whole:() => lensReframe([0, 0, 1, 1]),
  'cancel-text':() => lensReader?.stop?.abort(),
  find:() => {
    const words = lensReader.words.trim();
    if (words) storyFindFromLens(words);
  },
  example:async () => {
    const job = ++lensNow.job;
    try {
      const blob = await (await fetch(lensExample)).blob();
      if (job === lensNow.job) lensTake(new File([blob], 'example.webp', {type:'image/webp'}));
    } catch { if (job === lensNow.job) { lensNow.message = 'The example could not be loaded. Choose a picture of your own.'; lensPaint(); } }
  },
  look:() => lensRun(),
  stop:() => { lensGetting?.stop.abort(); },
  new:() => {
    lensNow.job++;
    if (lensReader) lensReader.words = '';
    lensNewPicture(null, 'empty');
    lensPaint(true);
  }
};

function lensWire(page) {
  const plate = page.querySelector('.lens-plate'), frame = page.querySelector('.lens-frame');
  const usable = () => lensNow.phase === 'framed' || lensNow.phase === 'done';
  const point = event => { const area = plate.getBoundingClientRect(); return [(event.clientX - area.left) / area.width, (event.clientY - area.top) / area.height]; };
  page.addEventListener('click', event => {
    const act = event.target.closest('[data-lens]'), pick = event.target.closest('[data-lens-pick]');
    lensRememberPin(event, event.target.closest('[data-lens-pin]'), lensNow.talk);
    if (act) lensActs[act.dataset.lens]?.();
    else if (lensCardTap(event.target) || lensSearchTap(event.target)) return;
    else if (pick && !lensNow.talk) navigate('#catalog/gtabase/'+pick.dataset.lensPick);
    else if (pick || event.target.closest('[data-reply]')) { lensReply(lensNow.talk, event.target); lensPaint(true); lensShowResult(); }
  });
  page.addEventListener('change', event => {
    if(event.target.matches('[data-angle]')){
      const photo=event.target.files[0];if(photo && lensNow.vector)lensTake(photo,lensNow.vector);
      return;
    }
    if (!event.target.matches('[data-lens-file]')) return;
    const file = event.target.files[0];
    event.target.value = '';
    lensGive(file);
  });
  page.addEventListener('input', event => {
    if (event.target.matches('.lens-find input')) lensSearch(event.target);
    if (event.target.id === 'lens-words') {
      lensReader.words = event.target.value;
      page.querySelector('[data-lens=find]').disabled = !lensReader.words.trim();
    }
  });
  page.addEventListener('keydown', event => lensCardKeys(event, event.target.closest('.lens-card')));
  lensWireSwipe(page);
  // Moving the frame and its corners.
  let held = null;
  plate.addEventListener('pointerdown', event => {
    if (event.button || !usable()) return;
    const grip = event.target.closest('.lens-grip'), [x, y] = point(event);
    held = {grip:grip ? Number(grip.dataset.corner) : -1, inside:!!event.target.closest('.lens-frame'), x, y, box:[...lensNow.box], far:false};
    plate.setPointerCapture(event.pointerId);
    grip?.focus({preventScroll:true});
    event.preventDefault();
  });
  plate.addEventListener('pointermove', event => {
    if (!held) return;
    const [x, y] = point(event), dx = x - held.x, dy = y - held.y, area = plate.getBoundingClientRect();
    if (Math.hypot(dx * area.width, dy * area.height) > 5) held.far = true;
    if (!held.far) return;
    if (held.grip >= 0) lensStretch(held.grip, dx, dy, held.box);
    else if (held.inside) lensShift(dx, dy, held.box);
    else lensNow.box = lensTidyBox([Math.min(held.x, x), Math.min(held.y, y), Math.max(held.x, x), Math.max(held.y, y)]); // a new frame drawn on the picture
    lensMoved(); lensPlace();
  });
  const let_go = event => {
    if (!held) return;
    if (event.type === 'pointerup' && !held.far && held.grip < 0) { // a tap: frame whatever is there
      const spot = [held.x, held.y].map(n => Math.max(0, Math.min(.999, n))), found = lensNow.places && lensBoxAt(lensNow.places, spot), [x0, y0, x1, y1] = lensNow.box;
      lensNow.box = lensTidyBox(found && found.strength > .05 ? found.box : [spot[0] - (x1 - x0) / 2, spot[1] - (y1 - y0) / 2, spot[0] + (x1 - x0) / 2, spot[1] + (y1 - y0) / 2]);
      lensMoved(); lensPlace();
      if (lensNow.phase === 'done') { held = null; lensRun(); return; }
    }
    held = null;
  };
  plate.addEventListener('pointerup', let_go);
  plate.addEventListener('pointercancel', let_go);
  plate.addEventListener('keydown', event => {
    const move = {ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1]}[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    const far = event.shiftKey ? .05 : .01, dx = move[0] * far, dy = move[1] * far, grip = event.target.closest('.lens-grip');
    if (usable() && grip) lensStretch(Number(grip.dataset.corner), dx, dy, lensNow.box);
    else if (usable() && event.target === frame) lensShift(dx, dy, lensNow.box);
    else return;
    event.preventDefault(); event.stopPropagation();
    lensMoved(); lensPlace();
  });
  frame.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target === frame && usable()) lensRun(); });
  // Dropping a picture. The live view is inside this page, so a drop on that arrives here too.
  let over = 0;
  const carries = event => [...event.dataTransfer?.types || []].includes('Files');
  page.addEventListener('dragenter', event => { if (carries(event)) { event.preventDefault(); over++; page.classList.add('is-over'); } });
  page.addEventListener('dragover', event => { if (carries(event)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } });
  page.addEventListener('dragleave', () => { if (--over <= 0) { over = 0; page.classList.remove('is-over'); } });
  page.addEventListener('drop', event => {
    if (!carries(event)) return;
    event.preventDefault(); over = 0; page.classList.remove('is-over');
    lensGive(event.dataTransfer.files[0]);
  });
}
// One listener for as long as the app runs. One for each opening would keep that opening's page, and the pictures on it.
document.addEventListener('paste', event => {
  const file = lensPage() && event.clipboardData?.files[0];
  if (file) { event.preventDefault(); lensGive(file); }
});
function lensShift(dx, dy, [x0, y0, x1, y1]) {
  dx = Math.max(-x0, Math.min(1 - x1, dx)); dy = Math.max(-y0, Math.min(1 - y1, dy));
  lensNow.box = [x0 + dx, y0 + dy, x1 + dx, y1 + dy];
}
function lensStretch(corner, dx, dy, box) { // corners clockwise from the top left
  const next = [...box], least = .06, left = corner === 0 || corner === 3, top = corner < 2;
  if (left) next[0] = Math.max(0, Math.min(box[2] - least, box[0] + dx)); else next[2] = Math.min(1, Math.max(box[0] + least, box[2] + dx));
  if (top) next[1] = Math.max(0, Math.min(box[3] - least, box[1] + dy)); else next[3] = Math.min(1, Math.max(box[1] + least, box[3] + dy));
  lensNow.box = next;
}

// ---- The live view ------------------------------------------------------------------------------------------------------
//
// Point the camera at the television, hold Scan, answer the question, read the card. The camera is started only by the
// player's tap on a button for it. Frames are drawn to canvases in memory, measured by the same worker as a chosen picture,
// and wiped, except one that goes to the ordinary screen with its answer (lensKeep). Nothing is recorded, stored or
// sent. The camera is let go when the picture is frozen, whenever a panel opens, on Back, when the screen changes, when the page or
// the app is hidden and when it is closed.
//
// Steps: open (the browser may be asking), get (first use: the download, with the camera off), wait (camera on, Lens not yet
// awake), aim, hold, work, then ask (a question) and card; or trouble, or paused.

// The one switch for the live view. The Android app says itself whether it can answer a camera request and whether the phone
// has a camera. Versions before 2.4 cannot, and do not have the method. Being installed (lensInstalled) is another matter: it
// also means that the files are in the package.
var lensCanScan = () => !lensInstalled() || typeof LeonidaFiles.canScan === 'function' && LeonidaFiles.canScan() === true;
var lensHold = 900, lensFrames = 8, lensMost = 2;             // milliseconds of holding, frames taken meanwhile, most of them read
var lensRest = [.2, .2, .8, .8];                               // where the brackets rest, as fractions of the part that is read
var lensLive = null, lensReturn = false, lensOpening = false, lensLeft = false;

var lensLiveMarkup = () => '<dialog class="lens-live" data-step="open" aria-label="Scan your TV"><div class="lens-view"><video playsinline muted aria-hidden="true"></video><canvas class="lens-still" width="0" height="0" role="img" aria-label="The picture that was scanned" hidden></canvas>' +
  '<div class="lens-aim" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>' +
  '<p class="lens-note" role="status"></p><section class="lens-sheet" hidden></section>' +
  '<div class="lens-prompts"><button type="button" class="lens-shoot" data-live="scan" aria-disabled="true"><span class="lens-ring" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><circle class="lens-fill" cx="24" cy="24" r="21" pathLength="1"/></svg></span><span class="lens-shoot-text"></span></button>' +
  '<button type="button" data-live="back">'+phoneGlyph('back')+'<span>Back</span></button></div></dialog>';

function lensStopCamera(live = lensLive) {
  for (const track of live?.stream?.getTracks() || []) track.stop();
  if (live) { live.stream = null; live.video.srcObject = null; }
}
// The frames of the last scan. One that is handed to "Frame it by hand" has been taken out first.
function lensWipeFrames(live) {
  live.frames.forEach(lensWipe); live.frames = [];
  lensWipe(live.still); live.still.hidden = true;
}
// Every way out ends here: Back, Escape, another screen, a link on the card.
function lensCloseLive(back = false) {
  const live = lensLive;
  if (!live) return;
  lensLive = null;
  lensStopCamera(live);
  live.gone.disconnect();
  clearInterval(live.taking);
  lensWipeFrames(live);
  if (live.page.open) live.page.close();
  live.page.remove();
  if (!back || location.hash !== '#app/lens/scan') return;
  lensReturn = true;
  if (live.pushed) history.back(); else navigate('#app/lens', true);
}
var lensTell = text => { const note = lensLive?.page.querySelector('.lens-note'); if (note && note.textContent !== text) note.textContent = text; };
function lensStep(step) {
  lensLive.step = step; lensLive.page.dataset.step = step;
  lensLive.page.querySelector('.lens-shoot').setAttribute('aria-disabled', String(step !== 'aim'));
  lensShootText();
}
// The download's progress is in the button that it holds up.
function lensShootText() {
  const {page, step} = lensLive, early = ['open', 'get', 'wait'].includes(step), line = page.querySelector('.lens-shoot-text');
  const text = !early ? (lensReader ? 'Capture text' : 'Hold to scan') : lensFetching() ? 'Getting ready, '+lensGot() : 'Getting ready';
  if (line.textContent !== text) line.textContent = text;
  page.style.setProperty('--got', early && lensFetching() ? lensGetting.part : 0);
}

// A reload, or the browser's Forward, can lead to the address of a scan that is over. It is left for the step before it, which is
// Lens, or given Lens's own address if the player came here in another way.
function lensNoScan() {
  if (location.hash !== '#app/lens/scan') { lensLeft = false; return; }
  if (lensOpening || lensReturn || lensLeft) return;
  if (history.state?.lensScan) { lensLeft = true; history.back(); } else history.replaceState(history.state, '', '#app/lens');
}
function lensOpenLive() {
  if (!lensCanScan() || lensLive) return;
  // An address of its own, so that the phone's Back leaves the camera and not the app. Opening that address does not open the camera.
  const from = location.hash, pushed = from !== '#app/lens/scan', mapVisit = lensMapVisit();
  lensOpening = true; navigate('#app/lens/scan', false, {lensScan:true}); lensOpening = false;
  lensPage().insertAdjacentHTML('beforeend', lensLiveMarkup());
  const page = lensPage().querySelector('.lens-live'), live = lensLive = {page, video:page.querySelector('video'), still:page.querySelector('.lens-still'), from, pushed, mapVisit, undo:false, stream:null, size:null, box:null, asked:0, asking:-1, away:0, late:false, black:false, taking:0, frames:[], talk:null};
  // navigate() changes the address without an event, so the screen itself is watched.
  live.gone = new MutationObserver(() => { if (!page.isConnected) lensCloseLive(); });
  live.gone.observe(main, {childList:true, subtree:true});
  page.showModal();
  lensWireLive(live);
  lensSetOut();
}
// The way to a running camera, from every button that leads there. With Lens on the device, camera and network start side by
// side. Without it the download comes first, with the camera off: there would be nothing to scan with.
async function lensSetOut() {
  const live = lensLive, turn = ++live.asked;
  live.box = null; lensWipeFrames(live);
  if (lensReader || lensAwake()) { lensStartCamera(); return; }
  lensStep('open');
  lensNow.stored ||= await lensStored();
  if (lensLive !== live || live.asked !== turn) return;
  const ready = lensReady();
  if (lensNow.stored) lensStartCamera(); else lensShowTips();
  try {
    await ready;
    if (lensLive !== live) return;
    if (live.step === 'get') lensStartCamera(); else lensAimed();
  } catch (error) {
    if (lensLive === live) lensTrouble(error.message);
    else if (!lensLive && lensNow.phase !== 'busy') { if (error.name !== 'AbortError') lensNow.message = error.message; lensPaint(); }
  }
}
function lensShowTips() {
  lensTell('');
  lensSheet('<figure class="lens-like"><img src="'+lensExample+'" alt="A swamp buggy seen from the side, with brackets round it"><div class="lens-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></div></figure>' +
    '<div class="lens-wait"><h2>Getting Lens ready</h2><p>This happens once. The camera starts when it is done.</p><ul class="lens-tips"><li>Show it the front or the side.</li><li>Daylight works best, with nobody in front.</li><li>Fill the brackets with one vehicle.</li></ul></div>', 'get');
}
async function lensStartCamera() {
  const live = lensLive, turn = ++live.asked;
  if (document.hidden) { lensPaused(); return; }
  lensStep('open');
  lensTell('Waiting for the camera');
  live.page.querySelector('.lens-sheet').hidden = true;
  live.page.querySelector('.lens-aim').classList.remove('is-found');
  const spare = stream => stream.getTracks().forEach(track => track.stop());
  Object.assign(live, {asking:turn, away:0, late:false});
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(Error(), {name:'Unavailable'});
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}, width:{ideal:1920}, height:{ideal:1080}, resizeMode:{ideal:'none'}}, audio:false});
    // Whatever happened while the browser was asking has raised live.asked: an error, a hidden page, another start. Back has ended `live`.
    const here = lensLive === live && live.asked === turn;
    if (here) live.asking = -1;
    if (!here || document.hidden) { spare(stream); if (here && live.away) live.late = true; else if (here) lensPaused(); return; }
    live.stream = stream; live.video.srcObject = stream;
    // Pulled out, or taken away in the browser's own settings.
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (lensLive === live && live.stream === stream) { lensStopCamera(); lensTrouble('The camera stopped.'); } });
    await live.video.play();
    if (lensLive !== live || live.stream !== stream) return;
    live.size = [live.video.videoWidth, live.video.videoHeight];
    live.page.querySelector('.lens-view').style.transform = '';
    lensStep('wait');
    lensAimed();
  } catch (error) {
    if (lensLive !== live || live.asked !== turn) return;
    live.asking = -1;
    lensStopCamera();
    // Android stops asking after two refusals, so in the app these words are the only way back.
    lensTrouble({NotAllowedError:'The camera was not allowed. You can change that in '+(lensInstalled() ? 'the phone’s Settings: Apps, Leonida Life, Permissions, Camera.' : 'the browser’s settings for this site.'), SecurityError:'The camera was not allowed here.', NotFoundError:'No camera was found on this device.',
      OverconstrainedError:'No camera was found on this device.', NotReadableError:'The camera is in use by another app.', Unavailable:'This browser cannot use the camera on this page.'}[error.name] || 'The camera could not be started.');
  }
}
// No panel needs the camera, so opening one lets it go, and turns away one that the browser is still asking about.
var lensSheet = (markup, step) => {
  const sheet = lensLive.page.querySelector('.lens-sheet');
  lensLive.asked++; lensStopCamera();
  lensStep(step); sheet.innerHTML = markup; sheet.hidden = false; sheet.scrollTop = 0;
  const title = sheet.querySelector('h2');
  if (title) { title.tabIndex = -1; title.focus({preventScroll:true}); }
  // On a phone held upright the sheet covers the lower part, so the frozen picture moves up until the vehicle is in sight.
  const view = lensLive.page.querySelector('.lens-view'), {box, size} = lensLive;
  view.style.transform = '';
  if (box && size && !lensLive.still.hidden && innerHeight > innerWidth && sheet.offsetWidth === innerWidth) {
    const part = lensPart(lensLive), middle = part.top + (box[1] + box[3]) / 2 * part.high * part.scale;
    view.style.transform = 'translateY('+-Math.round(Math.max(0, middle - sheet.offsetTop / 2 - 14))+'px)';
  }
};
function lensTrouble(words) {
  lensTell(''); lensWipeFrames(lensLive);
  lensSheet('<div class="lens-panel"><h2>No scan</h2><p role="alert">'+esc(words)+'</p><div class="lens-after"><button type="button" class="lens-main" data-live="again">'+lensGlyph('again')+'<span>Try again</span></button>'+lensChoose()+'</div></div>', 'trouble');
}
function lensPaused() {
  lensTell(''); lensWipeFrames(lensLive);
  lensSheet('<div class="lens-panel"><h2>Camera off</h2><p>It is let go whenever you leave '+(lensInstalled() ? 'the app' : 'this page')+'.</p><div class="lens-after"><button type="button" class="lens-main" data-live="again">'+lensGlyph('camera')+'<span>Turn it on</span></button>'+lensChoose()+'</div></div>', 'paused');
}

// The part of the camera's picture that is read: the largest 4:3 in the middle of what the player can see.
function lensPart(live) {
  const [w, h] = live.size, area = live.page.querySelector('.lens-view'), width = area.offsetWidth, height = area.offsetHeight, scale = Math.max(width / w, height / h);
  const seenW = Math.min(w, width / scale), seenH = Math.min(h, height / scale), wide = Math.min(seenW, seenH * 4 / 3), high = wide * 3 / 4;
  return {x:(w - wide) / 2, y:(h - high) / 2, wide, high, left:(width - wide * scale) / 2, top:(height - high * scale) / 2, scale};
}
function lensGrab(live, width) {
  const part = lensPart(live), canvas = document.createElement('canvas');
  canvas.width = Math.round(Math.min(width, part.wide)); canvas.height = Math.round(canvas.width * 3 / 4);
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(live.video, part.x, part.y, part.wide, part.high, 0, 0, canvas.width, canvas.height);
  return canvas;
}
// The four brackets: at rest in the middle, or round what was found. They stay white until there is an answer: that something
// is there says nothing about whether Lens knows it.
function lensAimAt(live, box) {
  const part = lensPart(live), aim = live.page.querySelector('.lens-aim'), [x0, y0, x1, y1] = box || (lensReader ? lensAimText : lensRest), wide = part.wide * part.scale, high = part.high * part.scale;
  aim.style.left = part.left + x0 * wide+'px'; aim.style.top = part.top + y0 * high+'px'; aim.style.width = (x1 - x0) * wide+'px'; aim.style.height = (y1 - y0) * high+'px';
  aim.classList.toggle('is-on', !!box);
}
// Every point is black, or as good as: something covers the camera, or the phone's privacy switch is on, which gives black
// frames and no error.
function lensBlack(canvas) {
  const small = document.createElement('canvas');
  small.width = 64; small.height = 48;
  const ctx = small.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(canvas, 0, 0, 64, 48);
  const {data} = ctx.getImageData(0, 0, 64, 48);
  lensWipe(small);
  return data.every((value, i) => i % 4 === 3 || value < 9);
}
var lensBlackTip = () => 'The camera’s picture is black. Check that nothing covers it'+(lensTouch.matches ? ' and that camera access is on in the phone’s quick settings.' : ' and that it is switched on.');
var lensAimTip = () => lensLive.black ? lensBlackTip() : 'Point at the front or side of a vehicle'+(lensTouch.matches && innerHeight > innerWidth ? '. Turn the phone sideways for a larger picture.' : '');
var lensRead = (canvas, box) => {
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.buffer;
  return lensAsk({look:{pixels, width:canvas.width, height:canvas.height, box, size:box ? lensIndex.size : lensIndex.find, ratio:lensIndex.ratio}}, [pixels]);
};
// Where the thing is, with a preference for the middle, where the player points.
function lensFindNear(places) {
  const count = places.length / 5, side = Math.sqrt(count);
  let best = 0, most = -1;
  for (let i = 0; i < count; i++) {
    const x = (i % side + .5) / side - .5, y = (Math.floor(i / side) + .5) / side - .5, worth = places[i * 5] * Math.exp(-3 * (x * x + y * y));
    if (worth > most) { most = worth; best = i; }
  }
  return lensBoxAt(places, [(best % side + .5) / side, (Math.floor(best / side) + .5) / side]);
}
// Camera and network are both there: the brackets start to follow what they find.
async function lensAimed() {
  const live = lensLive;
  if (lensReader && live.stream && live.step === 'wait') {
    lensStep('aim');
    lensTell('Centre the words in the frame');
    lensAimAt(live, null);
    live.page.querySelector('.lens-shoot').focus({preventScroll:true});
    return;
  }
  if (!lensAwake() || !live.stream || live.step !== 'wait') return;
  live.black = false;
  lensStep('aim'); lensTell(lensAimTip());
  lensAimAt(live, null);
  let dark = 0;                                                  // since when it has been black
  if (!live.page.contains(document.activeElement) || document.activeElement === live.page || document.activeElement.matches('[data-live=back]')) live.page.querySelector('.lens-shoot').focus({preventScroll:true});
  const stream = live.stream, current = () => lensLive === live && live.stream === stream && live.step === 'aim';
  while (current()) {
    const began = performance.now();
    try {
      const frame = lensGrab(live, 448), look = lensRead(frame, null);
      dark = lensBlack(frame) ? dark || began : 0;
      lensWipe(frame);
      const black = !!dark && began - dark > 1000;               // a camera may begin with a few black frames
      if (black !== live.black) { live.black = black; lensTell(lensAimTip()); }
      const {places} = await look;
      if (!current()) return;
      const found = lensFindNear(places);
      lensAimAt(live, live.box = found.strength >= lensIndex.limits.place ? lensTidyBox(found.box) : null);
    } catch (error) { if (current()) lensTrouble(error.message); return; }
    await new Promise(next => setTimeout(next, Math.max(200, performance.now() - began))); // at rest for at least half of the time
  }
}
// How sharp a frame is. Measured on a small copy, where the screen's own pixels no longer count.
function lensSharpness(canvas) {
  const w = 270, h = 202, small = document.createElement('canvas');
  small.width = w; small.height = h;
  const ctx = small.getContext('2d', {willReadFrequently:true});
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(canvas, 0, 0, w, h);
  const {data} = ctx.getImageData(0, 0, w, h), grey = new Float32Array(w * h);
  lensWipe(small);
  let sum = 0, square = 0, edge = 0, edges = 0;
  for (let i = 0; i < grey.length; i++) { grey[i] = .299 * data[i * 4] + .587 * data[i * 4 + 1] + .114 * data[i * 4 + 2]; sum += grey[i]; square += grey[i] * grey[i]; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, d = grey[i - 1] + grey[i + 1] + grey[i - w] + grey[i + w] - 4 * grey[i]; edge += d; edges += d * d; }
  const n = grey.length, inner = (w - 2) * (h - 2);
  return (edges / inner - (edge / inner) ** 2) / (square / n - (sum / n) ** 2 + 30);
}
// Pressing starts it and it runs to the end, held or not, so a tap, Enter and Space do the same as holding.
function lensScan() {
  const live = lensLive;
  if (live?.step !== 'aim') return;
  if (lensReader) {
    const frame = lensGrab(live, lensLongestSide);
    if (lensBlack(frame)) { lensWipe(frame); lensTell(lensBlackTip()); return; }
    lensNow.job++;
    lensObjectiveFrame(frame, true);
    lensCloseLive(true);
    return;
  }
  lensStep('hold'); lensTell('Hold still');
  const frames = [], began = performance.now(), {still} = live;
  let best = -1, place = null;
  const take = () => {
    const canvas = lensGrab(live, 1080), sharp = lensSharpness(canvas);
    frames.push({canvas, sharp}); live.frames.push(canvas);
    if (sharp > best) { best = sharp; [still.width, still.height] = live.size; still.getContext('2d').drawImage(live.video, 0, 0); }   // the one that will stand still
    // Half way, the sharpest so far is searched for the vehicle, so that this is done or nearly done when the hold ends.
    if (frames.length === lensFrames / 2) { place = lensRead(frames.reduce((a, b) => b.sharp > a.sharp ? b : a).canvas, null); place.catch(() => {}); }
  };
  live.began = began;
  take();
  live.taking = setInterval(() => {
    if (lensLive !== live || live.step !== 'hold') { clearInterval(live.taking); return; }
    if (frames.length < lensFrames && performance.now() - began >= frames.length * lensHold / lensFrames) take();
    if (performance.now() - began < lensHold) return;
    clearInterval(live.taking);
    phoneTap(30);
    frames.sort((a, b) => b.sharp - a.sharp);
    lensJudge(live, frames.map(frame => frame.canvas), place);
  }, 30);
}
async function lensJudge(live, frames, place) {
  // The sharpest frame stands still, and the camera is let go.
  live.frames = frames; live.still.hidden = false;
  lensStep('work'); lensTell('Comparing');
  lensStopCamera(live);
  if (frames.every(lensBlack)) { lensTrouble(lensBlackTip()); return; }
  const current = () => lensLive === live && live.step === 'work' && live.frames === frames;
  try {
    const {places} = await (place || lensRead(frames[0], null)), found = lensFindNear(places);
    if (!current()) return;
    const box = found.strength >= lensIndex.limits.place ? lensTidyBox(found.box) : [.15, .15, .85, .85];
    lensAimAt(live, live.box = box);
    // The sharpest frame may settle it. If not, the next sharpest is added, which evens out what moire and glare did to one.
    const sum = new Float32Array(lensIndex.dim), limits = lensIndex.limits.scan;
    let order;
    for (const frame of frames.slice(0, lensMost)) {
      const {vector} = await lensRead(frame, box);
      if (!current()) return;
      for (let i = 0; i < sum.length; i++) sum[i] += vector[i];
      const size = Math.hypot(...sum);
      order = lensRank(sum.map(n => n / size), places);
      if (['sure', 'hidden'].includes(lensVerdict(order, limits).say)) break;
    }
    frames.splice(1).forEach(lensWipe);                          // the first stays for "Frame it by hand"
    Object.assign(live, {talk:lensBegin(order, limits), took:performance.now() - live.began});
    lensShowTalk();
  } catch (error) { if (current()) lensTrouble(error.message); }
}
var lensAgain = '<button type="button" data-live="again">'+lensGlyph('again')+'<span>Scan again</span></button>';
var lensAdjust = '<button type="button" data-live="adjust">'+lensGlyph('frame')+'<span>Frame it by hand</span></button>';
function lensShowTalk() {
  const {talk, page} = lensLive, markup = lensTalkMarkup(talk, true)+lensVehicleFeedback(talk), lost = ['none', 'hidden'].includes(talk.say);
  page.querySelector('.lens-aim').classList.toggle('is-found', !lost);
  lensTell('');
  if (talk.pick) lensSheet(markup, 'card');
  else lensSheet('<div class="lens-panel" data-ask="'+talk.step+'">'+markup+'</div>', 'ask');
  lensTurn(page.querySelector('.lens-card'), 0); lensTickText();
}
var lensLiveActs = {
  scan:() => lensScan(),
  back:event => { lensStepOut(); if (!lensLive) lensOneTap(event); },
  again:() => lensSetOut(),
  // The ordinary screen, with the frozen frame in it.
  adjust:() => {
    lensNow.job++;
    lensNewPicture(lensLive.frames.shift(), 'framed', [...lensLive.box || lensMiddle()]);
    lensCloseLive(true);
  },
  // The setting is changed over the ordinary screen. The scan goes with it, and is asked about again if it may now be named.
  settings:() => {
    const {pushed} = lensLive, open = () => openUtility('spoilers');
    lensKeep();
    if (pushed) addEventListener('popstate', () => setTimeout(open), {once:true});
    lensCloseLive(true);
    if (!pushed) open();
  }
};
// The scan and its answer move to the ordinary screen, in memory like a chosen picture, until the next scan or picture.
function lensKeep() {
  const {talk, box, frames} = lensLive;
  lensNow.job++;
  lensNewPicture(frames.shift(), 'done', [...box || lensMiddle()]);
  Object.assign(lensNow, {talk, seen:[...lensNow.box], scanned:true});
}
// A link on the card takes the live view's place in the history, so that Back from there finds the answer.
function lensFollow(event, link) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault(); event.stopPropagation();
  const {pushed} = lensLive;
  lensRememberPin(event, link, lensLive.talk, lensLive.mapVisit);
  lensKeep(); navigate(link.getAttribute('href'), pushed);
}
// Back is tapped twice by many. The second tap would press what has come to lie under the finger, so for a moment that spot is dead.
function lensOneTap({clientX, clientY}) {
  const stop = event => { if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < 40) { event.preventDefault(); event.stopImmediatePropagation(); } };
  addEventListener('click', stop, true);
  setTimeout(() => removeEventListener('click', stop, true), 400);
}
// Out of the search first, then out of the live view.
function lensStepOut() {
  const typed = lensLive.page.querySelector('.is-finding input');
  if (typed) lensSearchShut(typed); else lensCloseLive(true);
}
// The browser's Back, and the Android app's, is a step in the history that has been taken when the app is asked to draw the screen
// it leads to. If the search was open, only that is closed, the step is taken forward again, and neither draws anything. True then.
function lensStepBack() {
  const live = lensLive, {hash} = location;
  if (live?.undo && hash === '#app/lens/scan') { live.undo = false; return true; }
  if (!live?.pushed || hash !== live.from || !live.page.querySelector('.is-finding')) return false;
  lensStepOut(); live.undo = true; history.forward();
  return true;
}
function lensWireLive(live) {
  const {page} = live, shoot = page.querySelector('.lens-shoot');
  shoot.addEventListener('pointerdown', event => { if (!event.button) { shoot.setPointerCapture?.(event.pointerId); lensScan(); } });
  shoot.addEventListener('contextmenu', event => event.preventDefault());   // a long press on a phone
  page.addEventListener('click', event => {
    const act = event.target.closest('[data-live]'), link = event.target.closest('a');
    if (link?.classList.contains('lens-feedback')) { event.stopPropagation(); return; }
    if (link) { lensFollow(event, link); return; }
    event.stopPropagation();
    if (act) lensLiveActs[act.dataset.live]?.(event);
    else if (lensCardTap(event.target) || lensSearchTap(event.target)) return;
    else if (event.target.closest('[data-lens-pick], [data-reply]')) { lensReply(live.talk, event.target); lensShowTalk(); }
  });
  // Escape is taken here, before the browser makes a `cancel` of it. Some phones' Back arrives as `cancel`. The browser lets a page
  // refuse that only so often and then closes the dialog itself, so `close` ends the live view whatever caused it. After the
  // ordinary ways out lensLive is already another, or none, and there is nothing left to do.
  // A file picker that is closed without a picture sends a `cancel` too, which is no way out of here.
  page.addEventListener('cancel', event => { if (event.target !== page) return; event.preventDefault(); if (lensLive === live) lensStepOut(); });
  page.addEventListener('close', () => { if (lensLive === live) lensCloseLive(true); });
  page.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); if (!event.repeat) lensStepOut(); return; }
    if (event.target.closest('input')) return;
    if (live.step === 'card') lensCardKeys(event, page.querySelector('.lens-card'));
    if (live.step === 'aim' && event.key === ' ' && !event.target.closest('button')) { event.preventDefault(); lensScan(); }
  });
  // A phone that is turned while the camera runs gives a picture of another shape.
  live.video.addEventListener('resize', () => {
    if (lensLive !== live || !live.stream || !live.video.videoWidth) return;
    live.size = [live.video.videoWidth, live.video.videoHeight];
    if (live.step === 'aim') lensAimAt(live, live.box = null);
  });
}
// The phone's own question lies over the app, and on some phones the app counts as hidden for a moment as it comes or goes.
// That alone must not turn the camera away, so in the app a question that is open waits to see how long it lasts. No camera
// runs meanwhile: one that is allowed while the page is hidden is let go, and started again if the player is back at once.
var lensBlink = 1500;
document.addEventListener('visibilitychange', () => {
  if (!lensLive) return;
  if (!document.hidden) {
    const {away, late} = lensLive;
    Object.assign(lensLive, {away:0, late:false});
    if (away && lensLive.step === 'open') { if (performance.now() - away > lensBlink) lensPaused(); else if (late) lensStartCamera(); }
    return;
  }
  if (lensInstalled() && lensLive.step === 'open' && lensLive.asking === lensLive.asked) { lensLive.away ||= performance.now(); return; }
  if (['open', 'wait', 'aim', 'hold'].includes(lensLive.step)) lensPaused(); else lensStopCamera();
});
window.addEventListener('pagehide', () => lensCloseLive());
// The spoiler settings give the focus back to the button that opened them. If that is gone, or was in the live view, it goes to
// what Lens now says.
utilityDialog.addEventListener('close', () => {
  if (!utilityDialog.open && utilityKind === 'spoilers' && lensReader && lensNow.phase === 'framed') {
    // The chapter confirmation would otherwise cover the editable objective.
    if (!toast.hidden) toast.classList.add('is-top');
    lensPage()?.querySelector('.lens-scene-tools button')?.focus();
    return;
  }
  if (utilityDialog.open || utilityKind !== 'spoilers' || lensNow.phase !== 'done' || utilityInvoker?.isConnected && utilityInvoker !== document.body && utilityInvoker !== main) return;
  const at = lensPage()?.querySelector('.lens-side [data-action=spoilers]') || lensPage()?.querySelector('.lens-side h2');
  if (at?.matches('h2')) at.tabIndex = -1;
  at?.focus({preventScroll:true});
});
window.addEventListener('resize', () => {
  if (!lensLive?.size) return;
  lensAimAt(lensLive, lensLive.box);
  if (lensLive.step === 'aim') lensTell(lensAimTip());
});

// The network holds a fair amount of memory, so it goes a minute after the player leaves and starts again from the cache.
// navigate() makes no event, so the screen is watched.
var lensLeave = 0;
function lensProfileFresh() {
  if(lensPlaceReturn && lensPlaceReturn.key!==visionKey())lensPlaceReturn=null;
  if(lensOwner===STATE_KEY)return;
  lensOwner=STATE_KEY;
  ++lensNow.job;
  lensReader?.stop?.abort();
  lensReader=null;
  lensNewPicture(null,'empty');
  lensMisses=0;
  if(lensLive)lensCloseLive();
}
function lensLeaving() {
  lensProfileFresh();
  lensPlaceAway();
  clearTimeout(lensLeave);
  if (lensReader && !lensPage()) lensMode(false);
  if (lensAwake() && !lensPage()) lensLeave = setTimeout(() => { if (!lensPage()) lensRelease(); }, 60000);
}
new MutationObserver(lensLeaving).observe(main, {childList:true});

hubScreens.lens = (app, parts = []) => {
  lensProfileFresh();
  if (lensStepBack()) return;
  lensNoScan();
  if(parts[0]==='place')return lensPlaces(app);
  if (!lensOpening) lensMode(parts[0] === 'objective');
  main.innerHTML = '<article class="lens'+(lensReader ? ' lens-objective' : '')+'" style="'+appPaint(app)+'"><h1 class="sr-only">Lens</h1>' +
    '<section class="lens-finder" aria-label="Your picture"><div class="lens-plate"><canvas class="lens-picture" width="16" height="9" role="img" aria-label="The picture you gave Lens"></canvas>' +
    '<div class="lens-shade"><div class="lens-frame" tabindex="0" role="group" aria-label="Frame. Arrow keys move it, Enter '+(lensReader ? 'reads the words' : 'identifies what is inside')+'.">'+lensCorners.map((name, i) => '<button type="button" class="lens-grip" data-corner="'+i+'" aria-label="'+name+' of the frame. Arrow keys resize it."></button>').join('')+'<span class="lens-sweep"></span></div></div>' +
    '<div class="lens-idle"><img src="'+lensExample+'" alt="A swamp buggy parked by a shed, in the game"><div class="lens-mark" aria-hidden="true"><i></i><i></i><i></i><i></i>'+(lensReader ? '<span>Line up the text here</span>' : '')+'</div></div></div></section><section class="lens-side"></section></article>';
  lensPage().querySelector('.lens-idle img').addEventListener('error', event => event.target.closest('.lens-idle').classList.add('is-bare'));
  lensWire(lensPage()); lensSeen();
  lensPaint();
  lensRestorePin(lensPage());
  if (lensReturn) { lensReturn = false; requestAnimationFrame(() => (lensPage()?.querySelector('.lens-scan') || lensPage()?.querySelector('.lens-side button'))?.focus({preventScroll:true})); }
  if (!lensReader) lensStored().then(stored => { if (!lensReader && stored !== lensNow.stored) { lensNow.stored = stored; if (['empty', 'framed'].includes(lensNow.phase)) lensPaint(); } });
};

// A photo can be adjusted while Places is open. Never keep a camera frame
// or pass an image into the return link, local memory or player profile.
var lensPlaceSession=null, lensPlaceReturn=null;
function lensPlaceDiscard(s) {
  if(!s)return;
  lensWipe(s.photo);s.photo=null;
  lensWipe(s.editor?.querySelector('canvas'));
  s.editor?.remove();s.editor=null;
  s.page.querySelector('[data-orient]').hidden=true;
}
function lensPlaceEnd(session=lensPlaceSession) {
  if(!session)return;
  ++session.run;
  clearTimeout(session.next);
  clearTimeout(session.expire);
  session.cover?.disconnect();
  session.video.srcObject?.getTracks().forEach(track=>track.stop());
  session.video.srcObject=null;
  session.video.hidden=session.stop.hidden=true;
  session.start.disabled=false;
}
function lensPlaceAway() {
  const s=lensPlaceSession;
  if(!s)return;
  if(!s.page.isConnected || document.hidden || s.key!==visionKey() || document.querySelector('dialog[open]')){
    lensPlaceEnd(s);
    lensPlaceDiscard(s);
    s.status.textContent='Paused. Start again when you’re ready.';
    if(!s.page.isConnected || s.key!==visionKey())lensPlaceSession=null;
  }
}
document.addEventListener('visibilitychange',lensPlaceAway);
window.addEventListener('pagehide',()=>{lensPlaceEnd();lensPlaceDiscard(lensPlaceSession);});
function lensPlaceList(session,pins,label) {
  const {results,status}=session;
  status.textContent=label;
  session.ids=pins.map(p=>p.id);
  results.innerHTML=pins.map(p=>'<div class="vision-pick"><a href="#assistant/pin/'+encodeURIComponent(p.id)+'"><strong>'+
    esc(discoveryName(p))+'</strong><small>'+esc(discoveryArea(p) || discoveryType(p))+
    (pins.some(other=>other!==p && discoveryName(other)===discoveryName(p) && discoveryArea(other)===discoveryArea(p))?' &middot; '+esc(discoveryNumber(p.x)+', '+discoveryNumber(p.y)):'')+'</small><span>Use in Intel →</span></a>'+
    '<a href="'+esc(discoveryPinHref(p.id))+'">Map</a></div>').join('');
  if(pins.length)requestAnimationFrame(()=>{
    if(!results.isConnected)return;
    const input=session.page.querySelector('#vision-name');
    if(document.activeElement!==input)status.scrollIntoView({block:'center'});
    else if(results.firstElementChild?.getBoundingClientRect().bottom>(window.visualViewport?.height || innerHeight)-90)
      input.scrollIntoView({block:'center',behavior:'instant'});
  });
  if(pins.length && session.guess && !youMemory().off)results.insertAdjacentHTML('beforeend',
    '<div class="vision-votes"><span>How was the first match?</span><button data-rating="yes">Correct</button>'+
    '<button data-rating="near">Close</button><button data-rating="no">Wrong</button><small>Ratings stay on this device.</small></div>');
}
function lensAtlasPins(match) {
  if(!visionAcceptMap(match))return [];
  return uniqueDiscoveryPlaces(discoveryRows().filter(p=>visionDistance(p,match)<7 && visionPin(p))
    .sort((a,b)=>visionDistance(a,match)-visionDistance(b,match))).slice(0,3);
}
// A distinct region must not pass independently or erode the accepted margin.
// Reuse the original gate without changing the normal north-up comparison.
function lensAtlasWinner(matches) {
  const [best,...others]=matches.slice().sort((a,b)=>b.score-a.score);
  if(!visionAcceptMap(best))return null;
  const rival=others.find(m=>visionDistance(m,best)>4);
  if(!rival)return best;
  if(others.some(m=>visionDistance(m,best)>4 && visionAcceptMap(m)))return null;
  const margin=Math.min(best.margin,best.score-rival.score);
  return visionAcceptMap({...best,margin})?{...best,margin}:null;
}
async function lensAtlasTurns(source,current=()=>true) {
  const canvas=document.createElement('canvas'),matches=[];
  try{
    for(let turn=0;turn<4;turn++){
      // Yield between passes for Back, a new picture or a change of mode.
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!current())return null;
      if(turn){
        canvas.width=turn%2?source.height:source.width;
        canvas.height=turn%2?source.width:source.height;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.translate(canvas.width/2,canvas.height/2);
        ctx.rotate(turn*Math.PI/2);
        ctx.drawImage(source,-source.width/2,-source.height/2);
      }
      const match=await visionLocate(turn?canvas:source);
      if(match)matches.push({...match,turn});
    }
    return current()?lensAtlasWinner(matches):null;
  }finally{lensWipe(canvas);}
}
// A small second opinion for the same recorded view under different lighting.
// The fit uses disjoint districts and the colour signatures already on the device.
// Reproduce with review/lens-eval/place-light.py --fit. Never create a new candidate.
var lensLightModel = {"w":[4.935225,-10.816849,-22.471789,-0.064763,-0.123218],"cut":3.7};
function lensLightScore(sample,reference) {
  const x=sample.rgb,y=reference.rgb;
  let shape=0,chroma=0,total=0,worst=0;
  for(let i=0;i<36;i++)shape+=sample.unit[i]*reference.unit[i];
  for(let c=0;c<3;c++) {
    let xx=0,xy=0,yy=0;
    for(let i=c;i<108;i+=3){
      const a=x[i]-sample.mean[c],b=y[i]-reference.mean[c];
      xx+=a*a;xy+=a*b;yy+=b*b;
    }
    const gain=xy/Math.max(1,yy);
    if(gain<.38 || gain>1.8)return -Infinity;
    chroma+=xy/Math.sqrt(Math.max(1,xx*yy));
    for(let i=c;i<108;i+=3){
      const diff=Math.abs(x[i]-sample.mean[c]-gain*(y[i]-reference.mean[c]));
      // A brightness change should explain every patch down to a small
      // allowance for the two 8-bit resizes, including at object edges.
      if(diff>3)return -Infinity;
      total+=diff;worst=Math.max(worst,diff);
    }
  }
  const w=lensLightModel.w;
  return w[0]+w[1]*(1-shape)+w[2]*(1-chroma/3)+w[3]*total/108+w[4]*worst;
}
// Screen reflections produce a smooth colour slope across an otherwise unchanged
// scene. Refit with review/lens-eval/place-glare.py --fit. Only examine the
// reference that passed the same uniqueness and visibility checks as dim scenes.
var lensGlareModel = {"w":[7.200049,-0.221379,-0.769624,0.191983,-6.773715,-2.423034,0.079687],"cut":5.0};
function lensGlarePlane(signature) {
  const dx=[0,0,0],dy=[0,0,0],rgb=new Float64Array(108);
  // The squared offsets on either axis of the centred 6 x 6 grid sum to 105.
  for(let i=0;i<108;i++){
    const cell=Math.floor(i/3), value=signature.rgb[i]/105;
    dx[i%3]+=value*(cell%6-2.5);
    dy[i%3]+=value*(Math.floor(cell/6)-2.5);
  }
  for(let i=0;i<108;i++){
    const cell=Math.floor(i/3), c=i%3;
    rgb[i]=signature.rgb[i]-signature.mean[c]-dx[c]*(cell%6-2.5)-dy[c]*(Math.floor(cell/6)-2.5);
  }
  return {dx,dy,rgb};
}
// The direct matcher needs a second check for lookalike scenes. The
// quantised survey uses wider allowances. Refit with place-verifier.py.
var lensDetailModel = [{"w":[0.120563,0.159493,0.155369,0.171091,12.30729,1.481093],"cut":10.9},{"w":[0.0,0.264363,0.257973,0.0,5.913818,4.309186],"cut":13.5}];
function lensGlareScore(sample,reference) {return lensColourScore(sample,reference,null);}
function lensColourScore(sample,reference,detail) {
  const x=lensGlarePlane(sample),y=lensGlarePlane(reference);
  const grey=(a,i=0)=>.299*a[i]+.587*a[i+1]+.114*a[i+2];
  const gains=[],errors=new Float64Array(108);
  let total=0,peak=0,energy=0,squared=0,luma=0,slope=0;
  for(let c=0;c<3;c++){
    // Fit exposure and colour desaturation jointly, with a penalty on mixing.
    let yy=0,tt=160,yt=0,xy=0,xt=0;
    for(let i=c;i<108;i+=3){
      const a=x.rgb[i],b=y.rgb[i],t=grey(y.rgb,i-c)-b;
      yy+=b*b;tt+=t*t;yt+=b*t;xy+=a*b;xt+=a*t;energy+=a*a;
    }
    const mix=Math.min(.46,Math.max(-.22,(xt*yy-xy*yt)/Math.max(1,yy*tt-yt*yt)));
    const gain=Math.min(1.63,Math.max(.37,(xy-mix*yt)/Math.max(1,yy)));
    gains.push(gain);
    const tilt=axis=>x[axis][c]-gain*y[axis][c]-mix*(grey(y[axis])-y[axis][c]);
    slope=Math.max(slope,Math.hypot(tilt('dx'),tilt('dy')));
    for(let i=c;i<108;i+=3){
      const diff=x.rgb[i]-gain*y.rgb[i]-mix*(grey(y.rgb,i-c)-y.rgb[i]);
      if(!detail && Math.abs(diff)>4.2)return -Infinity;
      errors[i]=diff;total+=Math.abs(diff);squared+=diff*diff;
      peak=Math.max(peak,Math.abs(diff));
    }
  }
  if(detail){
    let high=0,colour=0;
    for(let i=0;i<108;i+=3){
      const light=grey(errors,i);
      high=Math.max(high,Math.abs(light));
      for(let c=0;c<3;c++)colour=Math.max(colour,Math.abs(errors[i+c]-light));
    }
    const features=[Math.sqrt(squared/108),peak,high,colour,Math.sqrt(squared/Math.max(108,energy)),
      Math.max(...gains)-Math.min(...gains)];
    return detail===true ? features : features.reduce((sum,value,i)=>sum+detail.w[i]*value,0);
  }
  for(let i=0;i<108;i+=3)luma+=Math.abs(grey(errors,i));
  const w=lensGlareModel.w;
  return w[0]+w[1]*total/108+w[2]*peak+w[3]*luma/36+w[4]*squared/Math.max(1,energy)+
    w[5]*(Math.max(...gains)-Math.min(...gains))+w[6]*slope;
}
function lensLightCandidate(source,hits) {
  const top=hits[0];
  if(top?.kind!=='pin' || !Number.isInteger(top.offset) || top.score<=.029 || top.score>=.068 ||
      hits.some(hit=>hit.entry!==top.entry && hit.score<top.score+.012) ||
      !discoveryThumbOk(top.entry) || !visionPin(top.entry))return null;
  const row=preparedFrameIndex?.find(r=>r.offset===top.offset && r.entry===top.entry);
  if(!row)return null;
  // A single screenshot can illustrate several different pins. Check the full
  // local catalogue before accepting even if one of the pins is story-hidden.
  const records=window.leonidaFrameSignatures, id='pin/'+top.entry.id;
  if(!records?.[id])return null;
  for(const key in records)if(key!==id && records[key]===records[id])return null;
  const sample=lensSceneSample(source);
  if(sample.length<50)return null;
  const best=row.variants.reduce((a,b)=>frameDistance(sample,a)<=frameDistance(sample,b)?a:b);
  if(lensLightScore(sample,best)>=lensLightModel.cut)return top.entry;
  if(lensGlareScore(sample,best)>=lensGlareModel.cut)return top.entry;
  // Resolve only a unique, visible full-frame proposal. Both crops must
  // agree under the stricter threshold to rescue a previously declined match.
  if(best!==row.variants[0] || row.variants.length<2 || hits.length!==1)return null;
  return lensViewScore(lensViews(source,sample),row.variants)<=lensViewModel.cut?top.entry:null;
}
// Several pins can share a picture, sometimes across both editions of the
// photo index. Group their uncropped signatures at the common 4-bit precision.
// Keep only catalogue references. Never cache the player's sample or story choices.
var lensSharedImages;
async function lensSharedReferences() {
  const bytes=await surveyIndex?.catch(()=>null) || null;
  if(lensSharedImages?.bytes===bytes)return lensSharedImages.groups;
  const seen=new Map(),groups=new Map();
  function register(id,code) {
    if(!seen.has(code)){seen.set(code,id);return;}
    const first=seen.get(code);
    if(!groups.has(first))groups.set(first,[first]);
    groups.get(first).push(id);
    groups.set(id,groups.get(first));
  }
  for(const [key,str] of Object.entries(window.leonidaFrameSignatures || {})){
    if(!key.startsWith('pin/'))continue;
    const raw=atob(str.slice(0,144));
    register(key.slice(4),raw);
    let code='';
    for(let i=0;i<108;i+=2)code+=String.fromCharCode((raw.charCodeAt(i)&240)|(raw.charCodeAt(i+1)>>4));
    if(!seen.has(code))seen.set(code,key.slice(4));
  }
  if(bytes){
    let start=bytes.length-54*surveyData.pins.length;
    for(const id of surveyData.pins){
      const code=String.fromCharCode(...bytes.subarray(start,start+54));
      const sibling=seen.get(code);
      // A coarse match cannot distinguish itself from a higher precision
      // counterpart, while the latter can still resolve a different scene.
      if(sibling && window.leonidaFrameSignatures?.['pin/'+sibling])groups.set(id,[id,sibling]);
      else register(id,code);
      start+=54;
    }
  }
  lensSharedImages={bytes,groups};
  return groups;
}
// Check only matches already visible to the player. An unrecognised
// reference format cannot supply a new place. Nothing here retains a photo.
async function lensDirectPlaces(picture,hits) {
  const offers=hits.filter(hit=>hit.kind==='pin' && hit.score<=.029 &&
    hit.score<=hits[0].score+(hits[0].kind==='pin' ? .009 : .002) &&
    discoveryThumbOk(hit.entry) && visionPin(hit.entry));
  if(!offers.length)return [];
  const sample=lensSceneSample(picture),pins=[];
  for(const hit of offers){
    const packed=!Number.isInteger(hit.offset);
    let best;
    if(packed){
      // Survey pin signatures are the final 54-byte rows in the verified pack.
      const n=surveyData.pins.indexOf(hit.entry.id);
      if(n<0)continue;
      const bytes=await surveyLoad(),start=bytes.length-54*(surveyData.pins.length-n);
      const rgb=new Uint8Array(108);
      for(let i=0;i<54;i++){
        const v=bytes[start+i];
        rgb[2*i]=(v&240)+8;rgb[2*i+1]=(v&15)*16+8;
      }
      best=frameSignature(rgb);
    }else{
      const row=preparedFrameIndex.find(r=>r.offset===hit.offset && r.entry===hit.entry);
      if(!row)continue;
      best=row.variants.reduce((a,b)=>frameDistance(sample,a)<=frameDistance(sample,b)?a:b);
    }
    const model=lensDetailModel[packed?1:0];
    if(lensColourScore(sample,best,model)<=model.cut)pins.push(hit.entry);
  }
  if(!pins.length)return [];
  // Keep genuine, visible alternatives. A shared reference alone should never
  // imply one location by default when the other choices are unavailable.
  const shared=await lensSharedReferences();
  return pins.filter(pin=>!shared.has(pin.id) || shared.get(pin.id).every(id=>pins.some(p=>discoveryPlaceKey(p.id)===discoveryPlaceKey(id))));
}
// All atlas dimensions share the full view and an 84% centre crop. Square
// crops have different geometry in portrait and landscape and are not used.
// Refit with review/lens-eval/place-multiview.py using separate districts.
var lensViewModel = {"w":[0.105376,0.034881,0.041262,0.042615,3.814241,0.0,0.168463,0.054602,0.059729,0.083842,5.733161,0.310424],"cut":2.9,"veto":8.3};
function lensViewScore(views,variants,model=lensViewModel) {
  const a=lensColourScore(views[0],variants[0],true),b=lensColourScore(views[1],variants[1],true);
  let score=0;
  for(let i=0;i<6;i++)score+=model.w[i]*(a[i]+b[i])/2+model.w[i+6]*Math.max(a[i],b[i]);
  return score;
}
function lensViews(source,sample) {
  return [sample,lensSceneSample(source,[25,14,269,151])];
}
// Only judge existing proposals with an aligned full frame. Cropped pictures
// and four-bit survey rows have no comparable second measurement.
function lensCheckViews(source,pins) {
  let views;
  return pins.filter(pin=>{
    const row=preparedFrameIndex?.find(r=>r.kind==='pin' && r.entry===pin);
    if(!row || row.variants.length<2)return true;
    views??=lensViews(source,lensSceneSample(source));
    const d=frameDistance(views[0],row.variants[0]);
    if(row.variants.some(v=>frameDistance(views[0],v)<d))return true;
    return lensViewScore(views,row.variants)<=lensViewModel.veto;
  });
}
// When the normal shortlist is empty, check for a dim or unevenly lit screen.
// Learned from simulated camera views with review/lens-eval/place-camera.py.
// Cache only the reference shapes, never the player's camera samples.
var lensCameraModel = {"w":[0.08473,0.02357,0.022469,0.052581,4.157653,0.0,0.204636,0.060697,0.060139,0.105602,6.309073,0.0],"cut":4.0};
var lensCameraShapes=new WeakMap();
function lensCameraShape(signature) {
  const {rgb}=lensGlarePlane(signature),shape=new Float32Array(36);
  for(let i=0;i<36;i++)shape[i]=.299*rgb[3*i]+.587*rgb[3*i+1]+.114*rgb[3*i+2];
  const length=Math.hypot(...shape);
  if(length<20)return null;
  for(let i=0;i<36;i++)shape[i]/=length;
  return shape;
}
async function lensCameraCandidate(source) {
  const sample=lensSceneSample(source),shape=lensCameraShape(sample);
  if(!shape || !preparedFrameIndex)return [];
  function cosine(x,y){
    let sum=0;
    if(x && y)for(let i=0;i<36;i++)sum+=x[i]*y[i];
    return sum;
  }
  let top=0,next=0,best;
  for(const row of preparedFrameIndex){
    if(row.kind!=='pin' || row.variants.length<2)continue;
    if(!lensCameraShapes.has(row))lensCameraShapes.set(row,lensCameraShape(row.variants[0]));
    const value=cosine(shape,lensCameraShapes.get(row));
    if(value>top){next=top;top=value;best=row;}
    else if(value>next)next=value;
  }
  if(top<.99 || top-next<.035)return [];
  const pin=best.entry;
  if(!storyPinShown(pin) || !discoveryThumbOk(pin) || !visionPin(pin))return [];
  const views=lensViews(source,sample);
  if(cosine(lensCameraShape(views[1]),lensCameraShape(best.variants[1]))<.99 ||
      lensViewScore(views,best.variants,lensCameraModel)>lensCameraModel.cut)return [];
  return (await lensSharedReferences()).has(pin.id)?[]:[pin];
}
async function lensPlaceMatch(source,map) {
  if(map)return lensAtlasPins(await visionLocate(source));
  const crop=lensFramedScreen(source);
  let retry;
  try {
    for(const picture of [source,crop].filter(Boolean)){
      const file=await new Promise(resolve=>picture.toBlob(resolve,'image/png'));
      const hits=await matchCatalogueFrame(file);
      if(picture===source)retry=hits;
      if(!hits.length || hits[0].score>.029)continue;
      const pins=lensCheckViews(picture,await lensDirectPlaces(picture,hits));
      if(pins.length)return lensPersonalPlaces(uniqueDiscoveryPlaces(pins)).slice(0,3);
    }
    if(retry?.length===0)return lensCameraCandidate(source);
    const candidate=retry && lensLightCandidate(source,retry);
    return candidate?lensCheckViews(source,[candidate]):[];
  } finally {lensWipe(crop);}
}
function lensPlaces(app) {
  lensPlaceEnd();
  lensPlaceDiscard(lensPlaceSession);
  main.innerHTML='<article class="vision-page" style="'+appPaint(app)+'"><div class="vision-wrap">'+
    '<div class="vision-intro">'+lensModeButtons(true)+'<p class="vision-kicker">Lens · Places</p><h1>Where am I?</h1>'+
    '<p>Confirm a place to ask Intel what’s nearby or plan a route.</p>'+
    '<div class="vision-scope" aria-hidden="true">'+phoneGlyph('pin')+'</div></div>'+
    '<section aria-label="Find a place"><div class="vision-choice"><button aria-pressed="true" data-view="scene">Scene</button>'+
    '<button aria-pressed="false" data-view="map">Map crop</button></div><p class="vision-note"></p>'+
    '<video autoplay muted playsinline hidden></video><div class="vision-controls">'+
    '<button data-live>Scan live</button><button data-end hidden>Stop</button><button data-open>Choose photo</button>'+
    '<input type="file" accept="image/jpeg,image/png,image/webp" hidden></div>'+
    '<small>Camera and photos stay on this device. No GPS.</small>'+
    '<button type="button" data-orient hidden>Check all four orientations</button><div class="vision-adjust"></div>'+
    '<label for="vision-name">Or enter a landmark</label><input id="vision-name" type="search" maxlength="100" autocomplete="off" placeholder="Try Ocean View Hotel">'+
    '<p class="vision-status" tabindex="-1" role="status"></p><div class="vision-results"></div></section></div></article>';
  const page=main.querySelector('.vision-page'), get=q=>page.querySelector(q);
  const s=lensPlaceSession={page,key:visionKey(),run:0,video:get('video'),start:get('[data-live]'),stop:get('[data-end]'),
    results:get('.vision-results'),status:get('[role=status]'),map:false};
  const input=get('#vision-name'),file=get('[type=file]');
  const valid=run=>s.run===run && s===lensPlaceSession && page.isConnected && s.key===visionKey();
  const clear=()=>{lensPlaceEnd(s);lensPlaceDiscard(s);s.results.replaceChildren();s.status.textContent='';s.guess='';s.correcting='';input.value='';};
  const mode=map=>{
    clear();s.map=map;
    page.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',(button.dataset.view==='map')===map));
    get('.vision-note').textContent=map?'Use the Field Atlas overview with north at the top. Include roads and coastline. Game radar isn’t supported.':
      'Frame a familiar view straight on. For a TV photo, adjust the corners to remove the border.';
    s.start.hidden=map || !lensCanScan() || !navigator.mediaDevices?.getUserMedia;
  };
  const restored=lensPlaceReturn;
  lensPlaceReturn=null;
  mode(!!restored?.map);
  if(restored && restored.key===s.key) {
    const pins=restored.ids.map(visionById).filter(Boolean);
    if(restored.guess && pins[0]?.id===restored.guess)s.guess=restored.guess;
    if(pins.length)lensPlaceList(s,pins,'Choose your starting point.');
  }
  get('[data-view=map]').onclick=()=>mode(true);
  get('[data-view=scene]').onclick=()=>mode(false);
  input.oninput=()=>{
    lensPlaceEnd(s);lensPlaceDiscard(s);s.guess='';
    const query=normalise(input.value);
    const pins=query.length<2?[]:uniqueDiscoveryPlaces(discoveryRows().filter(p=>normalise(p.name).includes(query) && visionPin(p))
      .sort((a,b)=>Number(normalise(b.name)===query)-Number(normalise(a.name)===query))).slice(0,5);
    lensPlaceList(s,pins,pins.length?'Choose your starting point.':query.length<2?'Type two or more letters.':'No visible place matches. Try a shorter name.');
    if(s.correcting && !youMemory().off)for(const link of s.results.querySelectorAll('a[href^="#assistant"]')){
      const button=document.createElement('button');
      button.dataset.correct=decodeURIComponent(link.hash.split('/').pop());button.textContent='Save correction';
      link.parentNode.after(button);
    }
  };
  s.results.onclick=event=>{
    if(event.target.closest('a[href^="#discover/"]') && valid(s.run))
      lensPlaceReturn={key:s.key,ids:s.ids,map:s.map,guess:s.guess};
    const button=event.target.closest('button');
    if(!button || !valid(s.run) || youMemory().off)return;
    if(button.dataset.correct && s.correcting && visionById(button.dataset.correct)){
      visionVote('place',s.correcting.rating,s.correcting.id,button.dataset.correct);
      s.correcting=null;s.results.querySelectorAll('[data-correct]').forEach(b=>b.remove());
      s.status.textContent='Correction saved on this device.';
    } else if(button.dataset.rating && s.guess){
      const rating=button.dataset.rating;
      if(rating==='yes') {
        visionVote('place',rating,s.guess);button.parentElement.textContent='Saved on this device.';
      } else {
        s.correcting={id:s.guess,rating};
        visionVote('place',rating,s.guess);
        s.results.replaceChildren();input.focus();s.status.textContent='Rating saved. Enter the right landmark to add a correction.';
      }
    }
  };
  const show=(pins,map)=>{
    lensPlaceEnd(s);
    s.guess=pins[0]?.id;
    lensPlaceList(s,pins,pins.length?(map?'Estimated centre. Choose a nearby pin.':'Possible photo match. Confirm your starting point.'):
      map?'No reliable map match. Try a larger north-up overview crop or enter a landmark.':'No close photo found. Try a different view or enter a landmark.');
  };
  get('[data-open]').onclick=()=>{clear();file.value='';file.click();};
  const compare=async (photo,turns=false)=>{
    clear();const run=s.run;
    s.status.textContent=turns?'Checking all four orientations on this device…':'Comparing on this device…';
    let canvas;
    try {
      canvas=photo instanceof HTMLCanvasElement?photo:await lensOpen(photo);
      if(!valid(run))return;
      const match=turns?await lensAtlasTurns(canvas,()=>valid(run)):null;
      const pins=turns?lensAtlasPins(match):await lensPlaceMatch(canvas,s.map);
      if(!valid(run))return;
      show(pins,s.map);
      s.photo=canvas;canvas=null;
      get('[data-orient]').hidden=!s.map || turns;
      if(turns && pins.length)s.status.textContent='Estimated centre. '+(match.turn?'Turned '+match.turn*90+'° clockwise. ':'North was already at the top. ')+'Choose a nearby pin.';
      s.editor=lensFrameEditor(get('.vision-adjust'),s.photo,compare,true);
      if(!pins.length){
        s.editor.querySelector('.lens-frame-tip').textContent=lensCaptureTip(s.photo) ||
          (turns?'No clear match in four directions. Try a wider crop with more roads.':
          s.map?'No map match. Check all four orientations or turn north to the top.':'No match yet. Remove the TV border or try another angle.');
        s.editor.open=true;
        s.status.textContent='No confident match. Adjust the picture above, try a new view or enter a landmark.';
        requestAnimationFrame(()=>{
          if(!s.editor?.open || !s.page.isConnected || document.activeElement===input)return;
          const focus=s.map && !turns?get('[data-orient]'):s.editor.querySelector('summary');
          focus.focus({preventScroll:true});focus.scrollIntoView({block:'start'});
        });
      }else if(photo instanceof HTMLCanvasElement && document.activeElement!==input){
        s.status.focus({preventScroll:true});
      }
    } catch {if(valid(run))s.status.textContent='Couldn’t compare that photo. Choose a clear JPEG, PNG or WebP, or enter a landmark.';}
    finally {lensWipe(canvas);}
  };
  get('[data-orient]').onclick=()=>{
    if(!s.map || !s.photo || !valid(s.run))return;
    const photo=s.photo;s.photo=null;
    compare(photo,true);
  };
  file.onchange=()=>{
    const photo=file.files[0];file.value='';
    if(photo)compare(photo);
  };
  s.stop.onclick=()=>{clear();s.status.textContent='Camera stopped.';};
  s.start.onclick=async()=>{
    clear();const run=s.run;
    s.start.disabled=true;s.stop.hidden=false;
    s.cover=new MutationObserver(lensPlaceAway);
    s.cover.observe(document.body,{attributes:true,attributeFilter:['open'],subtree:true,childList:true});
    s.status.textContent='Waiting for the camera…';
    s.expire=setTimeout(()=>{if(valid(run))show([],false);},30000);
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});
      if(!valid(run) || document.hidden){stream.getTracks().forEach(track=>track.stop());return;}
      s.video.srcObject=stream;s.video.hidden=false;
      await s.video.play();
      let previous='';
      const sample=async()=>{
        if(!valid(run))return;
        const canvas=document.createElement('canvas');
        try {
          canvas.width=640;canvas.height=Math.round(640*s.video.videoHeight/s.video.videoWidth);
          canvas.getContext('2d').drawImage(s.video,0,0,canvas.width,canvas.height);
          const pins=await lensPlaceMatch(canvas,false);
          if(!valid(run))return;
          if(pins.length && previous===pins[0].id){show(pins,false);return;}
          previous=pins[0]?.id;
          const tip=previous?'Hold still to confirm…':lensCaptureTip(canvas) || 'Looking for a recorded view. Keep the screen in frame.';
          if(s.status.textContent!==tip)s.status.textContent=tip;
          s.next=setTimeout(sample,900);
        } catch {if(valid(run))show([],false);}
        finally {lensWipe(canvas);}
      };
      await sample();
    } catch {
      if(valid(run)){lensPlaceEnd(s);s.status.textContent='Camera unavailable. Choose a photo or enter a landmark.';}
    }
  };
}

function lensFuse(vector,angle) {
  if(!angle || angle.length!==vector.length)return vector;
  const sum=Float32Array.from(vector,(n,i)=>n+angle[i]), size=Math.hypot(...sum);
  return size>1e-5?sum.map(n=>n/size):vector;
}
// Corrections can reorder visible alternatives, never manufacture a match or raise its confidence.
function lensPreference(kind,first,ids) {
  const memory=youMemory();
  if(!first || memory.off || ids.length<2)return ids;
  const counts=new Map(ids.map(id=>[id,0]));
  for(const [type,rating,guess,correct] of memory.vision){
    if(kind!==type || guess!==first)continue;
    const chosen=correct || (rating==='yes'?guess:'');
    if(counts.has(chosen))counts.set(chosen,counts.get(chosen)+1);
  }
  return ids.slice().sort((a,b)=>counts.get(b)-counts.get(a));
}
function lensPersonalPlaces(pins) {
  const ids=lensPreference('place',pins[0]?.id,pins.map(p=>p.id));
  return ids.map(id=>pins.find(p=>p.id===id));
}
function lensPersonalCars(rows) {
  const ids=lensPreference('car',rows[0]?.id,rows.map(p=>p.id));
  return ids.map(id=>rows.find(p=>p.id===id));
}
function lensLocalChoice(id,live) {
  const talk=live?lensLive?.talk:lensNow.talk;
  if(!talk?.order || youMemory().off || !lensAllowed(id))return '';
  const first=lensVerdict(talk.order,talk.limits).open[0]?.list[0]?.id;
  if(!first || !['sure','maybe'].includes(talk.say))return '';
  return '<button class="lens-wide" type="button" data-learn-car="'+esc(id)+'" data-guess="'+esc(first)+'">'+
    (first===id?'Remember this match':'Remember this correction')+' on this device</button>';
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-learn-car]');
  if(!button)return;
  const {learnCar:id,guess}=button.dataset;
  if(lensAllowed(id) && lensAllowed(guess) && visionVote('car',id===guess?'yes':'no',guess,id)){
    button.disabled=true;button.textContent='Saved in For you';
  }
},true);
