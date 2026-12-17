// Leonida Life: app-showroom.js
// The Showroom (#app/showroom): the game's vehicles on a lit stage, with their ratings, and two or three side by side.
//   #app/showroom                        the first vehicle of the current list
//   #app/showroom/<record id>            one vehicle
//   #app/showroom/compare/<id>/<id>/...  two or three together
//
// Facts are intelData.vehicles (life/intel-data.js); a fact the source does not give is null and is shown as "Not recorded".
// Pictures come from life/assets/showroom, written by life/build-showroom.py: each is a real picture of the vehicle with
// its background taken away and an estimate of how far every part is from the camera. There is no 3D model. The stage
// bends the picture by that estimate, which is true for a small turn either way and stops there; vehicles with more
// than one picture can be walked round from picture to picture.
//
// The stage is WebGL2, drawn only while something moves. Without WebGL2, with reduced motion, or with the picture quality
// set to "Still", the same cut-out stands on a drawn backdrop and nothing moves. Device preferences, kept with
// shellPrefs(): showroomScene, showroomQuality, showroomTilt, and showroomTurned once the player has turned a vehicle. The
// playthrough's scan ticks are state.vehicleScans; places marked found on the map are state.discoveryFound.

var showroomRatings = [['speed', 'Speed'], ['accel', 'Acceleration'], ['road', 'Asphalt'], ['dirt', 'Off-road'], ['strength', 'Strength']];
var showroomScenes = [['night', 'Vice night'], ['sunset', 'Keys sunset'], ['studio', 'Studio']];
var showroomQualities = [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['still', 'Still (saves battery)']];
var showroomOrders = [['speed', 'Speed'], ['accel', 'Acceleration'], ['road', 'Asphalt handling'], ['dirt', 'Off-road handling'], ['strength', 'Strength'],
  ['average', 'Average of the five'], ['cheap', 'Cost to register, lowest first'], ['dear', 'Cost to register, highest first'], ['name', 'Name']];
var showroomCeilings = [2500, 5000, 10000, 15000, 20000, 30000, 50000];
// The order the pictures go round the vehicle, and what each is called. Numbers are the "view" of build-showroom.py.
var showroomRound = [6, 0, 3, 1, 4, 5, 2];
var showroomViewNames = ['Passenger side', 'Driver side', 'Rear', 'Front', 'Left side', 'Back', 'Right side'];
var showroomFolder = ASSETS+'showroom/';
// What the checks read: how many frames were drawn and how many graphics contexts are held.
var showroomLive = {frames:0, contexts:0, stage:null, page:null};
var showroomChoice = {query:'', cls:'', make:'', ceiling:0, rated:false, order:'speed'};
var showroomPicks = [], showroomIndexLoad = null;

var showroomScene = () => showroomScenes.some(([id]) => id === shellPrefs().showroomScene) ? shellPrefs().showroomScene : 'night';
var showroomQuality = () => showroomQualities.some(([id]) => id === shellPrefs().showroomQuality) ? shellPrefs().showroomQuality : 'auto';
var showroomMoney = value => '$'+value.toLocaleString('en-GB');

// ---- Facts ----------------------------------------------------------------------------------------------------------

var showroomAverage = row => showroomRatings.every(([key]) => row[key] !== null) ? showroomRatings.reduce((sum, [key]) => sum + row[key], 0) / showroomRatings.length : null;
// "price" is GTA Base's "Story Mode Price", which is what the game asks to register the vehicle and not a shop price. Every
// record that has one also says "Can Be Registered: Yes" (review/check-showroom.py), so the label follows the figure.
var showroomCost = known => known ? 'Cost to register' : 'Price';
var showroomAll = () => intelData.vehicles.filter(row => showroomHas(row.id));
var showroomKinds = row => (row.cls || '').split(', ').filter(Boolean);
// "Albany V-STR" is the V-STR by Albany; a standout such as "Big Cat Furia" keeps its whole name.
function showroomName(row) {
  const own = row.make && row.name.startsWith(row.make+' ');
  return {model:own ? row.name.slice(row.make.length + 1) : row.name, make:row.make || ''};
}
var showroomMeasure = (row, order) => order === 'average' ? showroomAverage(row) : order === 'cheap' || order === 'dear' ? row.price : row[order];
var showroomText = row => normalise([row.name, row.make, row.cls, row.real, row.base, row.set].filter(Boolean).join(' '));
// What each typed word stands for. A word found in no vehicle at all is taken as a slip of one letter ("bugati") and stands
// for the names within one letter of it; from six letters on, also for names that are still being typed.
var showroomTerms = (() => {
  let texts = null, names = null;
  return query => {
    const words = normalise(query).split(' ').filter(Boolean);
    if (!words.length) return [];
    texts ||= intelData.vehicles.map(showroomText);
    names ||= [...new Set(intelData.vehicles.flatMap(row => normalise([row.name, row.make, row.real, row.base].filter(Boolean).join(' ')).split(' ')))].filter(name => name.length > 3 && !/\d/.test(name));
    return words.map(word => {
      if (word.length < 4 || /\d/.test(word) || texts.some(text => text.includes(word))) return {word, near:null};
      const near = names.filter(name => oneEdit(word, name) || word.length > 5 && name.length > word.length && [-1, 0, 1].some(step => oneEdit(word, name.slice(0, word.length + step))));
      return {word, near};
    });
  };
})();
function showroomList(choice = showroomChoice) {
  const terms = showroomTerms(choice.query), fits = text => terms.every(({word, near}) => near ? near.some(name => (' '+text+' ').includes(' '+name+' ')) : text.includes(word));
  const rows = showroomAll().filter(row => (!choice.cls || showroomKinds(row).includes(choice.cls)) && (!choice.make || row.make === choice.make) &&
    (!choice.ceiling || row.price !== null && row.price <= choice.ceiling) && (!choice.rated || showroomAverage(row) !== null) &&
    (!terms.length || fits(showroomText(row))));
  const byName = (a, b) => a.name.localeCompare(b.name, 'en');
  if (choice.order === 'name') return rows.sort(byName);
  const up = choice.order === 'cheap' ? 1 : -1;
  return rows.map(row => [row, showroomMeasure(row, choice.order)])
    .sort(([a, x], [b, y]) => (x === null) - (y === null) || (x === null ? 0 : (x - y) * up) || (showroomAverage(b) || 0) - (showroomAverage(a) || 0) || byName(a, b)).map(([row]) => row);
}
// Pins that name the vehicle. The map and the records order the same words differently ("Karin '85 Futo" and "Karin Futo
// '85", "Declasse Vamos (1974)", a standout with or without its maker, "(Randy's request)"), so the words are compared and
// not their order; every word has to be there, so a "(wreck)" or a special paint never passes for the plain vehicle. The
// name is already on this screen, so a pin gives away only a place; intelPinOk (life/intel-engine.js) applies the
// player's spoiler level to it.
var showroomNameKey = text => [...new Set(normalise(text.replace(/\([^()]*request\)\s*$/i, '')).split(' ').map(word => word.replace(/^(?:19|20)(?=\d\d$)/, '')))].sort().join(' ');
// Pins that mean a vehicle but do not carry its exact name, each read by hand: pin id, what the map calls it, the vehicle. A
// pin whose name has changed since is no longer trusted. Wrecks, special paints and altered cars are left out on purpose, and
// so is anything that could be a second vehicle ("MTL Dumper": the Dump or the Pumper).
var showroomSpellings = {
  // Misspelt, or split in two, on the map.
  'standout-vehicle-050':['Benefactor Nightlight Schafer', 'Benefactor Nightlight Schafter'],
  'standout-vehicle-031':['Nagasaki Hung Carbos RS', 'Nagasaki Hung Carbon RS'],
  'standout-vehicle-071':['Camus Black Moth Kamacho', 'Canis Black Moth Kamacho'],
  'vehicle-spawn-232':["Vapid Garado '70", "Vapid Ganado '70"],
  'standout-vehicle-095':['Shyster Flower Child Woodland', 'Flower Child Woodland'],
  'vehicle-spawn-177':['Gagasaki Sea Sparrow', 'Nagasaki Sea Sparrow'],
  'vehicle-spawn-012':['Bombora S23 CS (Boat)', 'Bombora S23 CCS'],
  'vehicle-spawn-011':['HVY Waste Lander', 'HVY Wastelander'],
  // The year or mark is written on one side only, and the catalogue has one vehicle it can be.
  'vehicle-spawn-022':['Dinka Enduro', "Dinka Enduro '72"],
  'vehicle-spawn-062':['Dinka Enduro', "Dinka Enduro '72"],
  'vehicle-spawn-113':['Vapid Riata', "Vapid Riata '70"],
  'vehicle-spawn-097':['Principe Alvino', 'Principe Alvino V1'],
  'vehicle-spawn-158':['Albany Manana', "Albany Manana '77"],
  'vehicle-spawn-255':['Vapid Reclaimer', "Vapid Reclaimer '70"],
  'standout-vehicle-223':['Annis Venturas BLVD Elegy', "Annis Venturas BLVD Elegy '90"],
  'standout-vehicle-276':["Vapid Wyman's '67 Dominator Buggy", "Wyman's Dominator Buggy"],
  'standout-vehicle-086':['Maibatsu Penumbra FF (Paul Walker tribute)', 'Maibatsu Penumbra (Paul Walker Tribute)'],
  // The same name, with the maker on one side only.
  'standout-vehicle-108':['Gator Shack Bison', 'Bravado Gator Shack Bison'],
  'standout-vehicle-111':['Blazing Mallard', 'Lapwing Blazing Mallard'],
  'standout-vehicle-148':["Kyle's Mallard", "Lapwing Kyle's Mallard"],
  'standout-vehicle-129':['Gold Scarab Windsor', 'Buckingham Gold Scarab Windsor'],
  'standout-vehicle-097':['Bravado Swamp Blaster', 'Swamp Blaster'],
  'vehicle-spawn-166':['Bravado Swamp Blaster', 'Swamp Blaster'],
  'vehicle-spawn-001':['Mammatus', 'Lapwing Mammatus'],
  'vehicle-spawn-036':["Riata ('70)", "Vapid Riata '70"],
  'vehicle-spawn-063':['Sea Sparrow', 'Nagasaki Sea Sparrow'],
  'vehicle-spawn-194':['Sea Sparrow', 'Nagasaki Sea Sparrow'],
  'vehicle-spawn-126':['Stallion (1968)', "Classique Stallion '68"],
  'vehicle-spawn-178':['Infernus 1996', "Pegassi Infernus '96"],
  'vehicle-spawn-189':['coquette 1964', "Invetero Coquette '64"],
  'vehicle-request-018':["'67 Transgressor (Wyman's request)", "Sirius Transgressor '67"],
  // The same name, followed by what kind of vehicle it is or where it stands.
  'standout-vehicle-100':['Peacock Sovereign (motorcycle)', 'Peacock Sovereign'],
  'standout-vehicle-143':['Tormentor Street Blazer (ATV)', 'Tormentor Street Blazer'],
  'vehicle-spawn-014':['Maverick (helicopter)', 'Buckingham Maverick'],
  'vehicle-spawn-174':['Helicopter: Buckingham Maverick', 'Buckingham Maverick'],
  'vehicle-spawn-217':['Buckingham Maverick (helipad)', 'Buckingham Maverick'],
  'vehicle-spawn-015':['Buzzard (helicopter)', 'Bottcher Buzzard'],
  'vehicle-spawn-016':['Sea Sparrow (helicopter)', 'Nagasaki Sea Sparrow'],
  'vehicle-spawn-085':['Decker Crake (helicopter)', 'Decker Crake'],
  'vehicle-spawn-125':['Buckingham Swift (rooftop helipad)', 'Buckingham Swift'],
  'vehicle-spawn-147':['Buckingham SuperVolito (helicopter)', 'Buckingham SuperVolito'],
  'vehicle-spawn-150':['Nagasaki Tao (boat)', 'Nagasaki Tao'],
  'vehicle-spawn-163':['S23 CCS (riverboat)', 'Bombora S23 CCS'],
  'vehicle-spawn-130':['Declasse Akane (Hamlet)', 'Declasse Akane'],
  'vehicle-spawn-134':['Rental Bus (church)', 'Declasse Rental Bus'],
  'vehicle-spawn-144':["Maibatsu Penumbra (Shirley's)", 'Maibatsu Penumbra'],
  'vehicle-spawn-157':["Devanity '59 (garage)", "Albany DeVanity '59"],
  'vehicle-spawn-165':['Buckingham Jubilee (dealership)', 'Buckingham Jubilee'],
  'vehicle-spawn-169':['Bravado Gauntlet Hellfire (under the house)', 'Bravado Gauntlet Hellfire'],
  'vehicle-spawn-218':['Vapid Caracara 4x4 (garage)', 'Vapid Caracara 4x4'],
  'vehicle-spawn-219':["Übermacht Apoc (Mandy's house)", 'Übermacht Apoc'],
  'vehicle-spawn-223':["Dundreary '65 Chino (driveway)", "Dundreary Chino '65"],
  'vehicle-spawn-226':['Ascot Paragon (garage)', 'Ascot Paragon'],
  'vehicle-spawn-228':['Maibatsu Manchez (roof hatch)', 'Maibatsu Manchez'],
  'vehicle-spawn-229':['BMX (on the lawn)', 'Tuff BMX'],
  'vehicle-spawn-230':['Nagasaki Street Blazer (under the bridge)', 'Nagasaki Street Blazer'],
  'vehicle-spawn-233':["Vapid Slamvan '56 (on a trailer)", "Vapid Slamvan '56"],
  'vehicle-spawn-237':['Progen Emerus (parking lot)', 'Progen Emerus'],
};
// Every pin of a vehicle, and those of them the player's spoiler setting lets us link to.
var showroomEveryPin = (() => {
  let byName = null;
  return row => {
    if (!byName) {
      byName = new Map();
      const add = (key, pin) => byName.set(key, [...(byName.get(key) || []), pin]);
      for (const pin of discoveryRecords().rows) if (/^(standout-vehicle|vehicle-)/.test(pin.id)) add(showroomNameKey(pin.name), pin);
      for (const [id, [spelt, name]] of Object.entries(showroomSpellings)) { const pin = discoveryRecords().byId.get(id); if (pin?.name === spelt) add('='+name, pin); }
    }
    return [...new Set([...new Set([row.name, (row.make || '')+' '+row.name].map(showroomNameKey)), '='+row.name].flatMap(key => byName.get(key) || []))];
  };
})();
var showroomPins = row => showroomEveryPin(row).filter(intelPinOk);

// The comparison, worked out once so the bars, the marks and the words cannot disagree.
function showroomCompare(rows) {
  const lines = [...showroomRatings.map(([key, label]) => ({key, label, values:rows.map(row => row[key]), top:10, best:'high', show:value => value.toFixed(1)})),
    {key:'price', label:showroomCost(rows.some(row => row.price !== null)), values:rows.map(row => row.price), best:'low', show:showroomMoney}];
  for (const line of lines) {
    const known = line.values.filter(value => value !== null);
    line.top ||= Math.max(1, ...known);
    const best = line.best === 'high' ? Math.max(...known) : Math.min(...known);
    // Nothing wins against an unknown, and a tie has no winner.
    line.winners = known.length === rows.length && new Set(known).size > 1 ? line.values.map(value => value === best) : line.values.map(() => false);
    line.level = known.length === rows.length && new Set(known).size === 1;
  }
  return lines;
}
var showroomJoin = words => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ')+' and '+words.at(-1);
function showroomWords(rows, lines) {
  const names = rows.map(row => showroomName(row).model), out = [];
  const label = line => ({speed:'speed', accel:'acceleration', road:'asphalt handling', dirt:'off-road handling', strength:'strength'})[line.key];
  const ratings = lines.filter(line => line.key !== 'price'), price = lines.at(-1);
  rows.forEach((row, i) => {
    const won = ratings.filter(line => line.winners[i] && line.winners.filter(Boolean).length === 1);
    if (!won.length) return;
    const gaps = won.map(line => [line, line.values[i] - Math.max(...line.values.filter((_, j) => j !== i))]).sort((a, b) => b[1] - a[1]);
    out.push(names[i]+' leads on '+showroomJoin(won.map(label))+(won.length === 1 ? ', by '+gaps[0][1].toFixed(1) : '. Its widest lead is '+label(gaps[0][0])+', by '+gaps[0][1].toFixed(1))+'.');
  });
  const shared = ratings.filter(line => line.winners.filter(Boolean).length > 1);
  for (const line of shared) out.push(showroomJoin(names.filter((_, i) => line.winners[i]))+' share the lead on '+label(line)+'.');
  const level = ratings.filter(line => line.level);
  if (level.length) out.push('Nothing between them on '+showroomJoin(level.map(label))+'.');
  const unrated = rows.filter(row => showroomAverage(row) === null);
  if (unrated.length) out.push('No ratings are recorded for '+showroomJoin(unrated.map(row => showroomName(row).model))+', so no line has a winner.');
  const at = price.winners.indexOf(true);
  if (at >= 0 && price.winners.filter(Boolean).length === 1) out.push(names[at]+' is the '+(rows.length > 2 ? 'cheapest' : 'cheaper')+' to register, by '+showroomMoney(Math.min(...price.values.filter((_, i) => i !== at)) - price.values[at])+'.');
  else if (price.level) out.push('They cost the same to register.');
  else if (price.values.some(value => value === null)) out.push('No cost to register is recorded for '+showroomJoin(names.filter((_, i) => price.values[i] === null))+'.');
  return out;
}

// ---- Pictures -------------------------------------------------------------------------------------------------------

function showroomIndex() {
  showroomIndexLoad ||= fetch(showroomFolder+'index.json').then(response => { if (!response.ok) throw Error('Unavailable'); return response.json(); })
    .catch(error => { showroomIndexLoad = null; throw error; });
  return showroomIndexLoad;
}
// A vehicle's pictures in walking order, with the one it is first shown with marked.
function showroomViews(index, id) {
  const rows = (index?.vehicles[id] || []).map((row, i) => ({key:row[0], width:row[1], height:row[2], kind:row[3], ground:row[4], slope:row[5], relief:row[6], view:row[7], credit:index.credits[row[8]], first:i === 0}));
  return rows.sort((a, b) => showroomRound.indexOf(a.view) - showroomRound.indexOf(b.view));
}
async function showroomBitmap(url) {
  if (typeof createImageBitmap === 'function') {
    const response = await fetch(url);
    if (!response.ok) throw Error('Unavailable');
    const blob = await response.blob();
    try { return await createImageBitmap(blob, {premultiplyAlpha:'none', colorSpaceConversion:'none'}); } catch { /* Older browsers refuse the options: use an image. */ }
  }
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// ---- The stage ------------------------------------------------------------------------------------------------------

// World: one unit is the width of the vehicle's picture. The floor is flat and seen from slightly above: a point further
// back by z stands K * z higher on the screen. EYE is how far away the camera is.
var showroomShared = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float EYE = 4.2, K = .092;
const float PI = 3.14159265;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
vec3 film(vec3 c){ c = max(c, 0.); return pow((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), vec3(1. / 2.2)); }
`;
var showroomPlainVertex = `#version 300 es
in vec2 at; out vec2 uv; void main(){ uv = at; gl_Position = vec4(at * 2. - 1., 0., 1.); }`;

// Three sets, drawn from scratch in this shader: nothing in them is copied from the game.
var showroomSetShader = showroomShared+`
in vec2 uv; out vec4 colour;
uniform vec2 size, origin; uniform float unit, turn; uniform int scene; uniform float detail, reach;

uniform sampler2D paving;
uniform bool hasPaving;
vec3 surfaceDetail(vec2 q){
  return hasPaving ? texture(paving,q).rgb - .5 : vec3(0.);
}
// A point of the floor behind the screen point p, or z = 1 above the far edge.
vec3 floorAt(vec2 p){ float z = p.y * EYE / (p.y - K * EYE); return vec3(p.x * (EYE - z) / EYE, z, step(p.y, K * EYE - .004)); }
float segment(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float ring(vec2 q, float r, float w){ float d = abs(length(q) - r), e = fwidth(length(q)) + 1e-4; return 1. - smoothstep(w, w + e * 1.5, d); }

vec3 tube(float d, float r, vec3 tint){
  float core = 1. - smoothstep(r * .5, r, d);
  return tint * (pow(r / (d + r), 1.7) * 1.5 + exp(-d * 13.) * .020) + mix(tint, vec3(1.), .55) * core * 2.4; }

// Vice night: a gallery of neon gateways over a wet floor.
vec3 night(vec2 p){
  vec3 pink = vec3(1., .045, .30), teal = vec3(.01, .62, .80), violet = vec3(.30, .07, 1.);
  float horizon = K * EYE;
  vec2 heart = p - vec2(turn * -1.2, horizon + .02);
  // The far end of the gallery: haze that hides where floor and wall meet.
  vec3 haze = vec3(.018, .0035, .026) * exp(-dot(heart, heart * vec2(1., 3.)) * 2.4) + vec3(.10, .010, .085) * exp(-length(heart * vec2(1., 1.7)) * 6.5);
  vec3 c = vec3(.0075, .005, .018) + haze;
  vec3 f = floorAt(p);
  float wet = 0., rip = 0.;
  if (f.z > .5) {
    vec2 q = f.xy;
    float near = 1. - smoothstep(1.5, 9., -q.y);
    wet = smoothstep(.36, .60, fbm(q * 1.5 + 3.1));
    rip = ((noise(q * vec2(24., 9.)) - .5) * .018 + (noise(q * vec2(7., 3.)) - .5) * .020) * near;
    vec3 detailMap = surfaceDetail(q * 1.65);
    wet = clamp(wet - detailMap.b * .34, 0., 1.);
    rip += detailMap.g * .012 * near;
    float grain = mix(.5, fbm(q * 13.) + detailMap.r * .65, near);
    vec3 ground = vec3(.010, .007, .019) * (.4 + grain) + haze * mix(.25, .6, wet) * .5;
    ground += (pink * exp(-abs(q.x + 1.1) * 1.7) + teal * exp(-abs(q.x - 1.1) * 1.7)) * .035 * (.25 + grain);
    c = mix(ground, c, smoothstep(.10, .0, horizon - p.y));
  }
  for (int i = 0; i < 6; i++) {
    float z = .75 + float(i) * 1.5, s = EYE / (EYE + z), base = K * z * s;
    float shift = turn * (-.35 - z * .33) * s;
    float w = .98 * s, h = .84 * s, r = .0085 * s;
    vec3 left = i % 2 == 0 ? pink : violet, right = i % 2 == 0 ? teal : violet, top = i % 2 == 0 ? violet : pink;
    float dim = exp(-float(i) * .16);
    vec2 m = p - vec2(shift, base);
    if (f.z < .5 || p.y > base) {
      c += (tube(segment(m, vec2(-w, .02), vec2(-w, h)), r, left) + tube(segment(m, vec2(w, .02), vec2(w, h)), r, right)
        + tube(segment(m, vec2(-w + .06 * s, h + .03 * s), vec2(w - .06 * s, h + .03 * s)), r, top)) * dim;
    } else if (detail > 0.) {
      // The same gateway in the floor: upside down, broken up by the water, softer the further it is from its foot.
      float away = base - p.y;
      vec2 t = vec2(m.x + rip * (1. + away * 6.), -m.y);
      float soft = r + away * .05;
      float shine = mix(.10, .62, wet) * dim;
      float dl = segment(t, vec2(-w, .02), vec2(-w, h)), dr = segment(t, vec2(w, .02), vec2(w, h)), dt = abs(t.y - h) + max(0., abs(t.x) - w);
      c += (left * pow(soft / (dl + soft), 2.) + right * pow(soft / (dr + soft), 2.) + top * .5 * pow(soft / (dt + soft), 2.)) * shine;
    }
  }
  if (f.z > .5) {
    float d = abs(length(f.xy) - .80), e = fwidth(length(f.xy)) + 1e-4;
    vec3 tint = mix(pink, teal, smoothstep(-.6, .6, f.x));
    c += tint * ((1. - smoothstep(.003, .003 + e * 1.5, d)) * 1.1 + exp(-d * 22.) * .07) * smoothstep(2.5, 1.2, length(f.xy));
  }
  return c;
}

// Keys sunset: a stone terrace over the sea.
vec3 dusk(float y){
  vec3 c = mix(vec3(1.12, .40, .085), vec3(.86, .17, .085), smoothstep(0., .13, y));
  c = mix(c, vec3(.42, .062, .16), smoothstep(.08, .30, y));
  c = mix(c, vec3(.17, .050, .20), smoothstep(.24, .70, y));
  return mix(c, vec3(.030, .018, .090), smoothstep(.55, 1.5, y));
}
float palm(vec2 p, float h, float lean){
  float t = clamp(p.y / h, 0., 1.), x = lean * t * t;
  float d = max(abs(p.x - x) - mix(.017, .009, t) * h, max(-p.y, p.y - h));
  vec2 c = p - vec2(lean, h);
  if (dot(c, c) > h * h * .3) return d;
  for (int i = 0; i < 11; i++) {
    float a = float(i) / 11. * PI * 2. + .2, reach = h * (.40 + .07 * sin(float(i) * 2.7 + h * 30.));
    vec2 dir = vec2(cos(a), .25 + sin(a) * .55);
    // Each frond rises and then falls under its own weight; leaflets hang from it.
    float along = clamp(c.x / (dir.x * reach + sign(dir.x) * 1e-3), 0., 1.);
    float y = reach * (dir.y * along - (.50 + .25 * abs(dir.x)) * along * along);
    float below = y - c.y, hang = h * .085 * sin(PI * min(1., along + .12)) * (.62 + .38 * sin(c.x / h * 210.));
    float f = max(-below - h * .006, below - hang);
    f = max(f, abs(c.x - dir.x * reach * along) - h * .002);
    d = min(d, f);
  }
  return d;
}
vec3 sky(vec2 p, float horizon, vec2 sun){
  float y = p.y - horizon;
  vec3 c = dusk(max(y, 0.));
  float d = length(p - sun);
  c += vec3(1.3, .42, .07) * exp(-d * 5.) * .50;
  float bands = fbm(vec2(p.x * 1.15 + 4., y * 7.5) + fbm(p * 2.2) * .6);
  float cloud = smoothstep(.47, .74, bands) * smoothstep(.02, .16, y) * smoothstep(1.15, .35, y);
  c = mix(c, mix(vec3(1.25, .30, .20), vec3(.24, .065, .19), smoothstep(.05, .42, y)), cloud * .72);
  c = mix(c, mix(vec3(2.1, .62, .12), vec3(3.4, 1.9, .62), smoothstep(-.09, .09, p.y - sun.y)), 1. - smoothstep(.086, .0885, d));
  return c;
}
vec3 sunset(vec2 p){
  float horizon = K * EYE, edge = K * reach * EYE / (EYE + reach);
  vec2 far = p + vec2(turn * 1.7, 0.), sun = vec2(.30, horizon + .082);
  vec3 c;
  if (p.y > horizon) {
    c = sky(far, horizon, sun);
    float unit_ = .8 / unit;
    // Low keys along the horizon, then palms nearer the terrace.
    float land = horizon + (.010 + .030 * fbm(vec2(far.x * 5.2 + 9., 1.))) * smoothstep(.20, .52, abs(far.x - sun.x)) - .003;
    c = mix(c, vec3(.085, .024, .060), smoothstep(land + unit_, land - unit_, p.y));
  } else if (p.y > edge) {
    float down = horizon - p.y, deep = down / (horizon - edge);
    // Waves in the sea's own plane, so they flatten towards the horizon.
    float out_ = 1. / (.035 + deep);
    float wave = noise(vec2(far.x * out_ * 5.5, out_ * 11.)) * .6 + noise(vec2(far.x * out_ * 13., out_ * 27. + 5.)) * .4;
    wave = mix(wave, .5, smoothstep(.10, .0, deep));
    vec3 up = dusk(.03 + deep * .46 + wave * .1);
    c = up * mix(.62, .26, deep);
    float path = exp(-abs(far.x - sun.x) * (7. - 4. * deep));
    c += vec3(2.2, .86, .26) * path * (smoothstep(.50, .78, wave) * .9 + .16);
  } else {
    vec3 f = floorAt(p);
    vec2 q = f.xy;
    float joint = 0.;
    vec2 cell = abs(fract(q * vec2(.9, .9) + vec2(.5, .15)) - .5), e = fwidth(q * .9) + 1e-4;
    joint = max(1. - smoothstep(.003, .003 + e.x, .5 - cell.x), 1. - smoothstep(.003, .003 + e.y, .5 - cell.y));
    float stone = fbm(q * 11.), damp = smoothstep(.30, .72, fbm(q * 1.4 + 8.));
    float away = edge - p.y;
    vec2 m = vec2(far.x + (noise(q * vec2(16., 6.)) - .5) * .05, 2. * edge - p.y);
    vec3 mirror = dusk(max(.0, (m.y - edge) * 1.15 + .02));
    mirror += vec3(1.6, .6, .16) * exp(-abs(m.x - sun.x) * 3.4) * exp(-away * 1.9) * .75;
    c = vec3(.070, .036, .050) * (.55 + stone * .6);
    c += mirror * mix(.13, .34, damp) * exp(-away * .75);
    vec3 timber = surfaceDetail(q * vec2(.78,1.16));
    c *= 1. + timber.r * .43 + timber.g * .18 - timber.b * .12 - joint * (hasPaving ? .12 : .5);
    c += vec3(1.1, .40, .16) * exp(-abs(p.y - edge) * 260.) * .5;
    float r = ring(q, .86, .0035);
    c += vec3(1.2, .55, .22) * r * .55;
  }
  if (detail > 0.) {
    vec2 near = p + vec2(turn * 1.15, 0.);
    float d = min(palm(near - vec2(-.60, edge - .01), .40, .05), palm(near - vec2(.56, edge - .01), .33, -.04));
    d = min(d, palm(near - vec2(.70, edge - .01), .43, -.06));
    d = min(d, palm(near - vec2(-.86, edge - .01), .33, -.04));
    d = min(d, palm(near - vec2(1.16, edge - .01), .38, .05));
    d = min(d, palm(near - vec2(-1.34, edge - .01), .42, .06));
    if (p.y > edge - .012) c = mix(vec3(.030, .010, .034), c, smoothstep(-.0015, .0025, d));
  }
  return c * .86;
}

// Studio: a curved grey backdrop under one large soft light.
vec3 studio(vec2 p){
  float bend = K * 2.6 * EYE / (EYE + 2.6);
  vec3 f = floorAt(vec2(p.x, min(p.y, bend)));
  vec2 q = f.xy;
  float pool = exp(-dot(q * vec2(.50, .42), q * vec2(.50, .42)));
  vec3 ground = mix(vec3(.018, .019, .022), vec3(.30, .30, .31), pool);
  vec2 w = (p + vec2(turn * .9, 0.) - vec2(0., bend + .32)) * vec2(.58, .80);
  vec3 wall = mix(vec3(.013, .014, .017), vec3(.155, .158, .168), exp(-dot(w, w) * 2.2));
  float k = smoothstep(bend - .20, bend + .16, p.y);
  vec3 c = mix(ground, wall, k);
  if (p.y < bend) {
    c *= 1. - ring(q, .86, .0028) * .42;
    c += vec3(.10) * ring(q, .866, .0012);
    vec3 concrete = surfaceDetail(q * .85);
    c *= .97 + .06 * noise(q * 60.) + concrete.r * .18 + concrete.g * .15 - concrete.b * .08;
  }
  return c;
}
void main(){
  vec2 p = (uv * size - origin) / unit;
  vec3 c = scene == 0 ? night(p) : scene == 1 ? sunset(p) : studio(p);
  vec2 v = uv - .5;
  c *= 1. - dot(v, v) * .55;
  colour = vec4(film(c) + (hash(gl_FragCoord.xy + .5) - .5) / 160., 1.);
}`;
var showroomCopyShader = `#version 300 es
precision mediump float; in vec2 uv; out vec4 colour; uniform sampler2D picture; void main(){ colour = texture(picture, uv); }`;

// One vertex shader for the vehicle (part 0), its reflection (1) and its shadow (2).
var showroomCarVertex = showroomShared+`
in vec2 at; out vec2 uv; out float high; out vec2 spot;
uniform sampler2D relief; uniform vec4 shape; // height, ground, slope, depth: in picture widths
uniform vec3 pose;                            // sine and cosine of the turn, tilt
uniform vec2 size, place; uniform float scale; uniform vec4 panels; uniform int part;
float depthAt(vec2 p){ vec2 half_ = .5 / vec2(textureSize(relief, 0)); return textureLod(relief, vec2(p.x, clamp(p.y * panels.x, half_.y, panels.x - half_.y * 2.)), 0.).r; }
void main(){
  uv = at;
  float x, z, h;
  if (part == 2) {
    float y = at.y * (shape.x + .18);
    x = at.x * 1.36 - .18 - .5;
    float d = shape.z > .02 ? clamp((y - shape.y) / shape.z, -.9, 2.2) : .5;
    z = (d - .5) * shape.w; h = 0.;
  } else {
    float d = depthAt(at);
    x = at.x - .5; z = (d - .5) * shape.w;
    h = shape.y + shape.z * d - at.y * shape.x;
  }
  high = h;
  float p = EYE / (EYE - z), k = shape.z > .02 ? shape.z / shape.w : 0.;
  x /= p; h /= p;
  float x2 = x * pose.y + z * pose.x, z2 = z * pose.y - x * pose.x, p2 = EYE / (EYE - z2);
  // Facing the camera this gives the photograph back exactly. The camera's height is only an estimate, so what a turn adds is
  // held to a low camera: too much of it would stand the vehicle on a slope.
  float y2 = (part == 1 ? -h : h) * p2 - k * z - min(k, .13) * (z2 - z) - pose.z * z2;
  vec2 at_ = place + vec2(x2 * p2, y2) * scale;
  spot = at_;
  gl_Position = vec4(at_ / size * 2. - 1., -z2 * .3, 1.);
}`;
var showroomCarShader = showroomShared+`
in vec2 uv; in float high; in vec2 spot; out vec4 colour;
uniform sampler2D picture, relief, studioLight; uniform bool hasStudioLight;
uniform vec4 panels, shape; uniform vec3 pose; uniform vec2 texel;
uniform int part, scene, water; uniform float fade, sweep, crisp, solid, time_, scale, shine;
// The slopes are stored small: a wide soft read keeps the picture's compression out of the light.
float panel(float n, vec2 p);
vec2 slopes(vec2 p){ vec2 e = vec2(.011, .011 / shape.x), s = vec2(0.);
  for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0.) : i == 1 ? vec2(1., .4) : i == 2 ? vec2(-.4, 1.) : i == 3 ? vec2(-1., -.4) : vec2(.4, -1.); s += vec2(panel(1., p + o * e), panel(2., p + o * e)); }
  return s * .4 - 1.; }
float panel(float n, vec2 p){ float top = n < .5 ? 0. : n < 1.5 ? panels.x : n < 2.5 ? panels.x * 2. : panels.x * 3., tall = n < 2.5 ? panels.x : panels.y;
  float e = 1. / float(textureSize(relief, 0).y); return texture(relief, vec2(p.x, top + clamp(p.y * tall, e, tall - e))).r; }
// What the paint would mirror in each set: r points from the surface, y up.
vec3 around(vec3 r){
  if (scene == 0) {
    float over = smoothstep(.10, .0, abs(r.y - .62 - r.x * .06)) + .55 * smoothstep(.07, .0, abs(r.y - .86));
    vec3 c = mix(vec3(1.5, .10, .55), vec3(.05, 1.15, 1.35), smoothstep(-.45, .5, r.x)) * over * 1.25;
    c += vec3(1.6, .08, .52) * smoothstep(.16, .0, abs(r.x + .74)) * smoothstep(-.35, .1, r.y);
    c += vec3(.04, 1.1, 1.3) * smoothstep(.16, .0, abs(r.x - .74)) * smoothstep(-.35, .1, r.y);
    return c + vec3(.10, .02, .16) * smoothstep(-.3, .3, r.y);
  }
  if (scene == 1) {
    vec3 sun = normalize(vec3(-.72, .22, -.15));
    vec3 c = mix(vec3(1.25, .42, .16), vec3(.20, .07, .28), smoothstep(.02, .75, r.y)) * smoothstep(-.08, .10, r.y);
    return c + vec3(3.2, 1.5, .5) * pow(max(dot(r, sun), 0.), 18.);
  }
  if (hasStudioLight) {
    vec2 coord = vec2(.5 + atan(r.x, r.z + .00001) / 6.2831853, acos(clamp(r.y, -1., 1.)) / 3.1415927);
    float lamp = textureLod(studioLight, coord, .65).r;
    float fill = textureLod(studioLight, coord, 2.6).r;
    return vec3(.91, .96, 1.) * (1.85 * lamp * lamp + .26 * fill * fill) + .02;
  }
  float box = smoothstep(.40, .52, r.y) * (1. - smoothstep(.85, .97, r.y)) * (1. - smoothstep(.70, .85, abs(r.x)));
  return vec3(1.25) * box + vec3(.55) * smoothstep(.13, .05, abs(abs(r.x) - .80)) * smoothstep(-.2, .0, r.y) + .03;
}
void main(){
  if (part == 2) {
    float s = panel(3., uv) * fade;
    colour = vec4(0., 0., 0., min(.94, s * 1.25));
    return;
  }
  vec2 p = uv;
  if (part == 1) p += vec2(noise(spot / scale * vec2(60., 190.)) - .5, noise(spot / scale * vec2(40., 120.) + 9.) - .5) * (water == 1 ? .016 : .0065) * clamp(high * 5., .12, 1.);
  vec4 t = texture(picture, p, part == 1 ? clamp(high * 9., .4, 3.2) : -.35);
  if (t.a < (solid > .5 ? .62 : .012)) discard;
  vec3 c = t.rgb;
  if (crisp > 0. && part == 0) {
    vec3 near = texture(picture, p + vec2(texel.x, 0.)).rgb + texture(picture, p - vec2(texel.x, 0.)).rgb + texture(picture, p + vec2(0., texel.y)).rgb + texture(picture, p - vec2(0., texel.y)).rgb;
    c = clamp(c + (c - near * .25) * crisp, 0., 1.);
  }
  // The photographs were taken under violet light. Greys (rubber, chrome, glass) lose that tint; painted colours keep theirs.
  float most = max(c.r, max(c.g, c.b)), tint = (most - min(c.r, min(c.g, c.b))) / max(most, .001);
  c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(1.02, 1., 1.02), .8 * smoothstep(.42, .16, tint) * smoothstep(.0, .04, min(c.r, c.b) - c.g));
  c = pow(c, vec3(2.2)) * vec3(1.03, 1.05, .96);
  vec2 s = slopes(p) * .82;
  vec3 n = normalize(vec3(s.x, -s.y, sqrt(max(.04, 1. - dot(s, s)))));
  n = vec3(n.x * pose.y + n.z * pose.x, n.y, n.z * pose.y - n.x * pose.x);
  n = normalize(vec3(n.x, n.y - pose.z * n.z, n.z + pose.z * n.y));
  vec3 r = vec3(2. * n.z * n.x, 2. * n.z * n.y, 2. * n.z * n.z - 1.);
  float rim = pow(1. - clamp(n.z, 0., 1.), 3.), up = n.y * .5 + .5;
  vec3 light;
  if (scene == 0) light = mix(vec3(.30, .20, .40), vec3(.78, .74, .96), up) + vec3(1.25, .14, .50) * pow(max(dot(n, normalize(vec3(-.90, .12, .30))), 0.), 2.2) * .95 + vec3(.06, .66, .84) * pow(max(dot(n, normalize(vec3(.92, .16, .30))), 0.), 2.2) * .75;
  else if (scene == 1) light = mix(vec3(.26, .12, .16), vec3(.66, .46, .62), up) + vec3(1.75, .78, .34) * pow(max(dot(n, normalize(vec3(-.74, .30, .52))), 0.), 1.2) * .92;
  else light = mix(vec3(.34), vec3(1.16), up * up * .6 + up * .4);
  vec3 lit = c * light;
  // Bright paint and glass mirror more than rubber, which the photograph shows as nearly black.
  float gloss = mix(.35, 1., smoothstep(.004, .10, dot(c, vec3(.33))));
  lit += around(r) * (.035 + .16 * rim) * gloss * shine;
  // The light that passes over a vehicle as it arrives.
  float band = (p.x + n.x * .16 - p.y * .18) - sweep;
  lit += (c * 2.6 + .34) * exp(-band * band * 130.) * step(-.5, sweep) * smoothstep(1.35, .9, sweep) * (.4 + .6 * gloss);
  if (part == 0) {
    lit *= mix(.55, 1., smoothstep(-.02, .10, high));
    float a = solid > .5 ? 1. : t.a;
    colour = vec4(film(lit) + (hash(gl_FragCoord.xy) - .5) / 200., a * fade);
  } else {
    float keep = (water == 1 ? .50 : scene == 2 ? .20 : .46) * exp(-max(high, 0.) * (scene == 2 ? 9. : 7.)) * smoothstep(.34, .10, high);
    colour = vec4(film(lit * .8), t.a * keep * fade);
  }
}`;

// Levels of work: pixels per CSS pixel, size of the set's own picture, whether it follows the turn, mesh, reflection.
var showroomLevels = {
  low:{ratio:1, set:.5, follow:false, mesh:[56, 36], mirror:false, detail:0, crisp:0},
  medium:{ratio:1.5, set:.6, follow:true, mesh:[96, 60], mirror:true, detail:1, crisp:.2},
  high:{ratio:2, set:1, follow:true, mesh:[192, 112], mirror:true, detail:1, crisp:.3},
};
var showroomTurnLimit = .27;

function showroomStage(host, hooks) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, depth:true, powerPreference:'high-performance', failIfMajorPerformanceCaveat:false});
  if (!gl) return null;
  showroomLive.contexts++;
  host.prepend(canvas);
  let closed = false, lost = false, queued = 0, last = 0, slow = 0, timed = 0;
  let kit = null, setDirty = true, region = null, actors = [], leaving = [], scene = showroomScene();
  let wanted = showroomQuality(), level = wanted === 'auto' ? showroomAutoLevel() : wanted;
  if (wanted === 'auto' && typeof phoneShell !== 'undefined' && phoneShell.battery && !phoneShell.battery.charging && phoneShell.battery.level < .2) level = 'low';
  const pose = {turn:0, aim:0, speed:0, tilt:0, tiltAim:0, held:false, setTurn:9};
  const textures = new Map();

  function program(vertex, fragment) {
    const made = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
      made['log'+type] = shader;
    }
    gl.bindAttribLocation(made, 0, 'at');
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw Error('Showroom shader: '+[gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(type => gl.getShaderInfoLog(made['log'+type])).join(' ')+gl.getProgramInfoLog(made));
    }
    const places = {};
    return {made, at:name => places[name] ??= gl.getUniformLocation(made, name)};
  }
  function build() {
    const quad = gl.createVertexArray(), corners = gl.createBuffer();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    kit = {quad, set:program(showroomPlainVertex, showroomSetShader), copy:program(showroomPlainVertex, showroomCopyShader), car:program(showroomCarVertex, showroomCarShader),
      mesh:null, meshLevel:'', setTexture:gl.createTexture(), setFrame:gl.createFramebuffer(), setSize:''};
    kit.floors = new Map();
    kit.probe = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, kit.probe);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    setDirty = true;
  }
  async function surface(target, index) {
    target.floors.set(index,null);
    let bitmap;
    try {
      bitmap=await showroomBitmap(surveyRoot+'floor'+index+'.webp');
      if (closed || lost || kit!==target) return;
      const tile=upload(bitmap,true);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      target.floors.set(index,tile);
      setDirty=true;
      wake();
    } catch { /* The shader retains its procedural surface. */ }
    finally { bitmap?.close?.(); }
  }
  async function illuminate(target) {
    target.requested = true;
    try {
      const response = await fetch(ASSETS+'studio-light.dat');
      if (!response.ok) return;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (closed || lost || kit !== target || bytes.length !== 128 * 64) return;
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, target.probe);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 128, 64, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      target.ready = true;
      wake();
    } catch { /* The procedural softboxes work without the probe. */ }
  }
  function mesh() {
    if (kit.meshLevel === level) return kit.mesh;
    if (kit.mesh) { gl.deleteVertexArray(kit.mesh.array); gl.deleteBuffer(kit.mesh.points); gl.deleteBuffer(kit.mesh.order); }
    const [across, down] = showroomLevels[level].mesh, points = new Float32Array((across + 1) * (down + 1) * 2), order = new Uint16Array(across * down * 6);
    for (let y = 0, i = 0; y <= down; y++) for (let x = 0; x <= across; x++) { points[i++] = x / across; points[i++] = y / down; }
    for (let y = 0, i = 0; y < down; y++) for (let x = 0; x < across; x++) {
      const a = y * (across + 1) + x, b = a + across + 1;
      order.set([a, b, a + 1, a + 1, b, b + 1], i); i += 6;
    }
    const array = gl.createVertexArray(), pointBuffer = gl.createBuffer(), orderBuffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, orderBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    kit.meshLevel = level;
    return kit.mesh = {array, points:pointBuffer, order:orderBuffer, count:order.length};
  }
  function upload(source, smooth) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (smooth) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }
  // The pictures of one view. At most eight stay on the graphics card; the one used longest ago goes first.
  async function load(view) {
    const kept = textures.get(view.key);
    if (kept) { textures.delete(view.key); textures.set(view.key, kept); return kept; }
    const [colour, relief] = await Promise.all([showroomBitmap(showroomFolder+view.key+'.webp'), showroomBitmap(showroomFolder+view.key+'-r.webp')]);
    if (closed || lost) { colour.close?.(); relief.close?.(); throw Error('Closed'); }
    if (textures.has(view.key)) { colour.close?.(); relief.close?.(); return textures.get(view.key); }
    const tall = Math.max(8, Math.round(320 * view.height / view.width)), all = relief.height;
    const made = {colour:upload(colour, true), relief:upload(relief, false), panels:[tall / all, (all - tall * 3) / all], texel:[1 / colour.width, 1 / colour.height]};
    colour.close?.(); relief.close?.();
    textures.set(view.key, made);
    const busy = new Set([...actors, ...leaving].map(actor => actor.view.key));
    for (const [key, old] of textures) if (textures.size > 8 && key !== view.key && !busy.has(key)) { gl.deleteTexture(old.colour); gl.deleteTexture(old.relief); textures.delete(key); }
    return made;
  }

  // Where each vehicle stands. One fills the space it is given; two or three share the floor. Each place is: middle, as a
  // share of the width; lowest point, as a share of the height; size, as a share of the width.
  function arrange() {
    if (!region) return;
    const {x, y, width, height} = region, wide = width / Math.max(1, height), tall = actor => actor.view.height / actor.view.width;
    if (actors.length < 2) {
      for (const actor of actors) {
        // Tall things (a motorbike) are limited by height, long ones by width. A small picture is not blown up past its worth.
        actor.scale = Math.min(width * .90, height * .84 / (tall(actor) * (actor.view.kind === 2 ? 1.5 : 1)), Math.max(620, actor.view.width * 1.7));
        actor.x = x + width / 2;
        actor.y = y + height / 2 + Math.min(actor.scale * tall(actor) * .5, height * .45);
        // The picture is drawn raised by its slope (see drawCar), most for a view from behind: keep its top below the name.
        const lift = actor.view.slope * .42 * actor.scale + (actor.view.kind === 2 ? height * .10 : 0);
        actor.y += Math.max(0, Math.min(y - (actor.y - lift - actor.scale * tall(actor)), y + height - (actor.y - lift)));
      }
      region.unit = Math.max(300, width * .52, Math.min(width * .9, 980));
      region.foot = actors.length ? actors[0].y - actors[0].scale * actors[0].view.slope * .35 : y + height * .8;
      return;
    }
    const places = actors.length === 2 ? wide > 1.2 ? [[.265, .80, .47], [.735, .80, .47]] : [[.40, .50, .68], [.58, .95, .78]]
      : wide > 2 || height < 260 ? [[.175, .82, .32], [.5, .80, .32], [.825, .82, .32]] : [[.26, .52, .46], [.74, .52, .46], [.5, .95, .56]];
    const row = places.every(place => place[1] > .7), room = row ? .74 : .43;
    actors.forEach((actor, i) => {
      const [across, down, share] = places[i];
      // A picture taller than it is wide is a bike: about half as long as a car.
      actor.scale = Math.min(width * share * (tall(actor) > .9 ? .56 : 1), height * room / tall(actor), 760);
      actor.x = x + width * across;
      actor.y = y + height * down;
    });
    // The floor has to reach as far back as the vehicle furthest away.
    const front = Math.max(...actors.map(actor => actor.y)), back = Math.min(...actors.map(actor => actor.y));
    region.unit = Math.max(300, width * .60, (front - back) * 3.6);
    region.reach = row ? 2.3 : 9;   // how far back the terrace goes
    region.foot = row ? (front + back) / 2 - 14 : front - (front - back) * .25;
  }
  function fit() {
    const box = host.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, showroomLevels[level].ratio);
    const width = Math.max(1, Math.round(box.width * ratio)), height = Math.max(1, Math.round(box.height * ratio));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; setDirty = true; }
    const before = region && [region.unit, region.foot, region.x, region.width].join();
    region = hooks.region(box);
    arrange();
    if (before !== [region.unit, region.foot, region.x, region.width].join()) setDirty = true;
    return ratio;
  }

  function drawSet(ratio) {
    const work = showroomLevels[level], turn = work.follow ? pose.turn : 0;
    if (setDirty || Math.abs(turn - pose.setTurn) > .0004) {
      const width = Math.max(1, Math.round(canvas.width * work.set)), height = Math.max(1, Math.round(canvas.height * work.set));
      gl.bindTexture(gl.TEXTURE_2D, kit.setTexture);
      if (kit.setSize !== width+'x'+height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
        gl.bindFramebuffer(gl.FRAMEBUFFER, kit.setFrame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kit.setTexture, 0);
        kit.setSize = width+'x'+height;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.setFrame);
      gl.viewport(0, 0, width, height);
      gl.useProgram(kit.set.made);
      const px = ratio * width / canvas.width;
      gl.uniform2f(kit.set.at('size'), width, height);
      gl.uniform2f(kit.set.at('origin'), (region.x + region.width / 2) * px, height - region.foot * px);
      gl.uniform1f(kit.set.at('unit'), region.unit * px);
      gl.uniform1f(kit.set.at('turn'), turn * .34);
      gl.uniform1f(kit.set.at('detail'), work.detail);
      gl.uniform1f(kit.set.at('reach'), region.reach || 2.3);
      const index=showroomScenes.findIndex(([id]) => id === scene);
      if (level!=='low' && !kit.floors.has(index)) surface(kit,index);
      const tile=level!=='low' && kit.floors.get(index);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,tile || kit.probe);
      gl.uniform1i(kit.set.at('paving'),3);
      gl.uniform1i(kit.set.at('hasPaving'),tile ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(kit.set.at('scene'),index);
      gl.bindVertexArray(kit.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      pose.setTurn = turn;
      setDirty = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(kit.copy.made);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, kit.setTexture);
    gl.bindVertexArray(kit.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function drawCar(actor, ratio) {
    const {view, pictures} = actor, work = showroomLevels[level], car = kit.car, shape = mesh();
    const turn = pose.turn + actor.extraTurn;
    gl.useProgram(car.made);
    if (scene === 'studio' && level !== 'low' && !kit.requested) illuminate(kit);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, kit.probe);
    gl.uniform1i(car.at('studioLight'), 2);
    gl.uniform1i(car.at('hasStudioLight'), kit.ready && level !== 'low' ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pictures.relief);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pictures.colour);
    gl.uniform1i(car.at('picture'), 0);
    gl.uniform1i(car.at('relief'), 1);
    gl.uniform4f(car.at('shape'), view.height / view.width, view.ground, view.slope, view.relief);
    gl.uniform3f(car.at('pose'), Math.sin(turn), Math.cos(turn), pose.tilt);
    gl.uniform2f(car.at('size'), canvas.width, canvas.height);
    // The floor under the middle of the vehicle is the point that is placed.
    gl.uniform2f(car.at('place'), (actor.x + actor.slide) * ratio, canvas.height - (actor.y - view.slope * .42 * actor.scale - (view.kind === 2 ? region.height * .10 : 0)) * ratio);
    gl.uniform1f(car.at('scale'), actor.scale * ratio);
    gl.uniform4f(car.at('panels'), pictures.panels[0], pictures.panels[1], 0, 0);
    gl.uniform2f(car.at('texel'), ...pictures.texel);
    gl.uniform1i(car.at('scene'), showroomScenes.findIndex(([id]) => id === scene));
    gl.uniform1i(car.at('water'), view.kind === 1 ? 1 : 0);
    gl.uniform1f(car.at('fade'), actor.alpha);
    gl.uniform1f(car.at('sweep'), actor.sweep);
    gl.uniform1f(car.at('shine'), view.view > 2 ? .8 : 1);
    gl.uniform1f(car.at('crisp'), work.crisp);
    gl.bindVertexArray(shape.array);
    const pass = (part, solid) => {
      gl.uniform1i(car.at('part'), part);
      gl.uniform1f(car.at('solid'), solid);
      gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
    };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (view.kind === 0) { gl.disable(gl.DEPTH_TEST); pass(2, 0); }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if (work.mirror && view.kind !== 2) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthMask(true); pass(1, 0); }
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // First the parts that are certainly vehicle, so a soft edge never hides what is behind it; then the soft edges.
    if (actor.alpha > .995) pass(0, 1);
    if (actor.alpha > .995) gl.depthMask(false);
    pass(0, 0);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
  }

  const ease = t => 1 - Math.pow(1 - t, 3);
  // Moves everything on by one step. Returns whether anything is still moving.
  function step(now, gap) {
    let moving = pose.held;
    if (!pose.held && Math.abs(pose.speed) > .002) { pose.aim += pose.speed * gap; pose.speed *= Math.exp(-gap * 5.5); moving = true; }
    if (!pose.held) pose.aim = Math.max(-showroomTurnLimit, Math.min(showroomTurnLimit, pose.aim));
    for (const [value, aim] of [['turn', 'aim'], ['tilt', 'tiltAim']]) {
      const off = pose[aim] - pose[value];
      if (Math.abs(off) > .0005) { pose[value] += off * (1 - Math.exp(-gap * 15)); moving = true; } else pose[value] = pose[aim];
    }
    for (const actor of actors) {
      const age = (now - actor.born) / 1000;
      const t = Math.max(0, Math.min(1, age / actor.enter));
      actor.alpha = Math.min(1, t * 2.4);
      actor.extraTurn = actor.fromTurn * (1 - ease(t));
      actor.slide = actor.fromSlide * (1 - ease(t));
      actor.sweep = age < .68 && actor.shine ? -.35 + age / .68 * 1.75 : -9;
      if (t < 1 || age < .68 && actor.shine) moving = true;
    }
    leaving = leaving.filter(actor => {
      const t = (now - actor.left) / actor.exit;
      actor.alpha = Math.max(0, 1 - t);
      actor.extraTurn = actor.toTurn * t;
      actor.slide = actor.toSlide * t * t;
      actor.sweep = -9;
      if (t < 1) moving = true;
      return t < 1;
    });
    return moving;
  }
  function frame(now) {
    queued = 0;
    if (closed || lost || document.hidden) { last = 0; return; }
    const gap = last ? Math.min(.05, (now - last) / 1000) : .016;
    if (last) pace(now - last);
    last = now;
    const moving = step(now, gap), ratio = fit();
    drawSet(ratio);
    for (const actor of [...leaving, ...actors].sort((a, b) => a.y - b.y)) if (actor.alpha > .004) drawCar(actor, ratio);
    showroomLive.frames++;
    hooks.turned?.(pose.turn);
    if (moving) wake(); else last = 0;
  }
  function wake() { if (!queued && !closed && !lost && !document.hidden) queued = requestAnimationFrame(frame); }
  // Automatic quality: eight slow frames out of the last dozen or so moves one level down, and stays there.
  function pace(took) {
    if (wanted !== 'auto' || level === 'low') return;
    timed++;
    slow = took > 24 ? slow + 1 : Math.max(0, slow - .5);
    if (timed > 6 && slow >= 8) { level = level === 'high' ? 'medium' : 'low'; slow = 0; timed = 0; setDirty = true; hooks.level?.(level); }
  }

  async function show(views, how = 'arrive', direction = 1) {
    const ticket = show.ticket = (show.ticket || 0) + 1;
    // A new vehicle faces the front. Said now and not once its pictures are here, so a turn made while they load is kept.
    if (how !== 'still') { pose.aim = 0; pose.speed = 0; }
    const pictures = await Promise.all(views.map(view => view ? load(view).catch(() => null) : null));
    if (closed || lost || ticket !== show.ticket) return null;
    const now = performance.now(), walk = how === 'walk';
    for (const actor of actors) leaving.push({...actor, left:now, exit:walk ? 240 : 170, toTurn:walk ? direction * .24 : 0, toSlide:walk ? 0 : direction * -60});
    if (walk) pose.turn = 0;
    actors = views.map((view, i) => ({view, pictures:pictures[i]})).filter(actor => actor.pictures).map((actor, i) => ({...actor, born:now + (walk ? 60 : 40 + i * 90), enter:walk ? .38 : .56,
      fromTurn:walk ? -direction * .26 : direction * .24, fromSlide:walk ? 0 : direction * 70, shine:!walk, alpha:0, extraTurn:0, slide:0, sweep:-9, x:0, y:0, scale:1}));
    setDirty = true;
    wake();
    // How many pictures did not come; null above means something else was asked for meanwhile.
    return views.filter(Boolean).length - actors.length;
  }
  const onLost = event => { event.preventDefault(); lost = true; cancelAnimationFrame(queued); queued = 0; };
  const onRestored = () => {
    if (closed) return;
    lost = false;
    textures.clear();
    try { build(); } catch { hooks.broken?.(); return; }
    actors = []; leaving = [];
    hooks.restored();
  };
  const onVisible = () => { if (!document.hidden) wake(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  document.addEventListener('visibilitychange', onVisible);
  const watcher = new ResizeObserver(() => wake());
  watcher.observe(host);
  const close = () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(queued);
    watcher.disconnect();
    document.removeEventListener('visibilitychange', onVisible);
    textures.clear();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
    canvas.width = canvas.height = 1;
    showroomLive.contexts--;
    if (showroomLive.stage === api) showroomLive.stage = null;
  };
  const api = {
    canvas, show, wake, close, load:view => load(view).catch(() => null),
    get level() { return level; }, get moving() { return Boolean(queued); }, get turn() { return pose.aim; }, get held() { return textures.size; },
    grip(on) { pose.held = on; if (on) pose.speed = 0; wake(); },
    // While held the turn may go a little past its limit, more and more stiffly; the caller reads how far.
    turnTo(value, tilt) {
      const over = Math.abs(value) - showroomTurnLimit;
      pose.aim = over > 0 && pose.held ? Math.sign(value) * (showroomTurnLimit + over * .25) : Math.max(-showroomTurnLimit, Math.min(showroomTurnLimit, value));
      if (tilt !== undefined) pose.tiltAim = Math.max(-.05, Math.min(.07, tilt));
      wake();
    },
    fling(speed) { pose.speed = Math.max(-2, Math.min(2, speed)); wake(); },
    scene(next) { scene = next; setDirty = true; wake(); },
    reshape() { setDirty = true; wake(); },
  };
  try { build(); } catch (error) { console.warn(error.message); close(); return null; }
  showroomLive.stage = api;
  return api;
}

// ---- The screen -----------------------------------------------------------------------------------------------------

var showroomIcons = {
  turn:'<svg viewBox="0 0 24 24" class="glyph" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8 3 12l4 4m10-8 4 4-4 4M3 12h18"/></svg>',
  tune:'<svg viewBox="0 0 24 24" class="glyph" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/></svg>',
  versus:'<svg viewBox="0 0 24 24" class="glyph" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v16M4 8h5M2.500 12.500H9M5 17h4m6-13v16m0-12h6.500M15 12.500h4m-4 4.500h5"/></svg>',
  lamp:'<svg viewBox="0 0 24 24" class="glyph" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8l2.500 8h-13zM12 11v6m-4 4h8M5.500 15 4 17m14.500-2 1.500 2"/></svg>',
};
var showroomUnknown = '<span class="show-unknown">Not recorded</span>';

function showroomBar(value, top, tone = '') {
  return '<span class="show-bar'+(value === null ? ' is-unknown' : '')+'"'+(tone ? ' data-tone="'+tone+'"' : '')+' aria-hidden="true"><i style="--v:'+(value === null ? 0 : Math.max(0, Math.min(1, value / top))).toFixed(4)+'"></i></span>';
}
function showroomFacts(row, index) {
  const pins = showroomPins(row), found = pins.filter(pin => (state.discoveryFound || []).includes(pin.id)).length, scan = index?.scans[row.id], picked = showroomPicks.includes(row.id), rated = showroomAverage(row) !== null;
  // Two pins in one district are told apart by a number; some pins have no district.
  const areas = pins.map(pin => discoveryArea(pin) || 'Place'), places = areas.map((area, i) => (nth => nth > 1 || area === 'Place' ? area+' '+nth : area)(areas.slice(0, i + 1).filter(other => other === area).length));
  const fact = (label, text, wide) => '<div'+(wide ? ' class="is-wide"' : '')+'><dt>'+label+'</dt><dd>'+(text ?? showroomUnknown)+'</dd></div>';
  return '<section class="show-ratings" aria-label="Ratings out of 10"><h2>Ratings <small>'+(rated ? 'out of 10' : 'none recorded')+'</small></h2><dl>' +
    showroomRatings.map(([key, label]) => '<div data-rating="'+key+'"><dt>'+label+'</dt><dd>'+(row[key] === null ? showroomUnknown : '<b>'+row[key].toFixed(1)+'</b>')+'</dd>'+showroomBar(row[key], 10)+'</div>').join('')+'</dl></section>' +
    '<dl class="show-facts">' +
    fact(showroomCost(row.price !== null), row.price === null ? null : '<b>'+showroomMoney(row.price)+'</b>') + fact('Seats', row.seats === null ? null : '<b>'+row.seats+'</b>') + fact('Drive', row.drive ? '<b>'+esc(row.drive)+'</b>' : null) +
    fact('Inspired by, according to a community guide', row.real ? esc(row.real) : null, true) +
    (row.set ? fact('Standout set', esc(row.set), true) : '') +
    (found ? fact('Marked found on the map', pins.length > 1 ? found+' of its '+pins.length+' places' : 'Yes', true) : '') +
    (pins.length > 1 ? fact('Also on the map', '<span class="show-places">'+pins.map((pin, i) => i ? '<a href="'+esc(discoveryPinHref(pin.id))+'">'+phoneGlyph('pin')+esc(places[i])+'</a>' : '').join('')+'</span>', true) : '') +
    (pins.length ? '' : fact('On the map', '<span class="show-unknown">'+(showroomEveryPin(row).length ? 'Hidden by your spoiler setting' : 'No pin under this name')+'</span>', true))+'</dl>' +
    '<div class="show-actions">' +
    '<button type="button" class="show-act is-main" data-show="pick" aria-pressed="'+picked+'">'+showroomIcons.versus+'<span>'+(picked ? 'In comparison' : 'Add to comparison')+'</span></button>' +
    (pins.length ? '<a class="show-act" href="'+esc(discoveryPinHref(pins[0].id))+'">'+phoneGlyph('pin')+'<span>Find on map</span></a>' : '') +
    (scan ? '<button type="button" class="show-act" data-show="scan" data-model="'+esc(scan)+'" aria-pressed="'+state.vehicleScans.includes(scan)+'">'+phoneGlyph('check')+'<span>'+(state.vehicleScans.includes(scan) ? 'Scanned' : 'Mark as scanned')+'</span></button>' : '') +
    '<a class="show-act" href="#catalog/gtabase/'+row.id+'">'+phoneGlyph('guides')+'<span>Full record</span></a></div>' +
    (scan ? '<p class="show-scan">A scan is made in the game, with the WAiNK app. Tick it here to keep count.<a href="#field/entry/vehicle-scan">How to scan a vehicle</a></p>' : '');
}
function showroomVersus(rows) {
  const lines = showroomCompare(rows), tones = ['a', 'b', 'c'], names = rows.map(row => showroomName(row).model);
  const plain = [['Seats', 'seats'], ['Drive', 'drive'], ['Class', 'cls'], ['Inspired by', 'real']];
  return '<div class="show-versus"><h2>Ratings <small>out of 10</small></h2>' +
    lines.map(line => '<section class="show-line" data-line="'+line.key+'"><h3>'+line.label+(line.key === 'price' ? ' <small>lowest wins</small>' : '')+'</h3><ul>' +
      line.values.map((value, i) => '<li data-tone="'+tones[i]+'"'+(line.winners[i] ? ' class="is-best"' : '')+'><span>'+esc(names[i])+'<i class="sr-only">: </i></span>'+showroomBar(value, line.top, tones[i]) +
        '<b>'+(value === null ? showroomUnknown : line.show(value))+'</b>'+(line.winners[i] ? '<em>Best</em>' : '')+'</li>').join('')+'</ul></section>').join('') +
    '<section class="show-words"><h2>In words</h2>'+showroomWords(rows, lines).map(text => '<p>'+esc(text)+'</p>').join('')+'</section>' +
    '<table class="show-table"><caption class="sr-only">Other facts</caption><thead><tr><td></td>'+names.map((name, i) => '<th scope="col" data-tone="'+tones[i]+'">'+esc(name)+'</th>').join('')+'</tr></thead><tbody>' +
    plain.map(([label, key]) => '<tr><th scope="row">'+label+'</th>'+rows.map(row => '<td>'+(row[key] === null ? showroomUnknown : esc(String(row[key])))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}

function showroomClose() {
  const page = showroomLive.page;
  if (!page) return;
  showroomLive.page = null;
  page.over.abort();
  page.watch.disconnect();
  page.stage?.close();
}

function showroomAutoLevel() {
  if (typeof qualityTier === 'function') return ['low','low','medium','high','high'][qualityTier()] || 'medium';
  return matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) < 6 ? 'medium' : 'high';
}

// A purpose-built model. No game geometry, coordinates or factual record are involved.
// Faces carry separate daytime and evening material colours. The fallback shares the geometry.
function pavilionMesh(study='pier') {
  const faces = [];
  const plaster=['f8deb1','8183b9'], white=['eee4ce','a5b5d7'], mint=['43bcae','2395a0'],
    brass=['efac68','f49958'], rail=['225767','324881'], glass=['337c92','18264b'],
    rose=['ed7370','ff699d'], aqua=['bcfff1','51ffe6'], beam=['793f41','402855'],
    wood=['dd9866','7e5874'], dark=['184453','192045'];
  const rgb = (colour,light) => [0,2,4].map(i=>Math.min(1,parseInt(colour.slice(i,i+2),16)*light/255));
  function face(a,b,c,d,material,light=1) {
    faces.push({v:d?[a,b,c,d]:[a,b,c],day:rgb(material[0],light),night:rgb(material[1],light)});
  }
  function box(x,y,z,w,h,d,mat) {
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
    face([a,y,e],[b,y,e],[b,t,e],[a,t,e],mat,.93);
    face([a,y,c],[b,y,c],[b,t,c],[a,t,c],mat,.69);
    face([a,y,c],[a,y,e],[a,t,e],[a,t,c],mat,.8);
    face([b,y,c],[b,y,e],[b,t,e],[b,t,c],mat,.63);
    face([a,t,c],[b,t,c],[b,t,e],[a,t,e],mat,1.02);
  }
  // Tapered rings and elliptical drum segments, lit by their surface direction.
  function ring(x,y,z,r,R,h,m,n=28,stretch=1){
    const step=2*Math.PI/n;
    function point(i,top){
      const radius=top?R:r;
      return [x+Math.cos(i*step)*radius,y+(top?h:0),z+Math.sin(i*step)*radius*stretch];
    }
    for(let i=0;i<n;i++){
      const paint=typeof m==='function'?m(i):m;
      face(point(i,0),point(i+1,0),point(i+1,1),point(i,1),paint,.83+.21*Math.sin((i+.5)*step-.55));
      if(R)face(point(i,1),point(i+1,1),[x,y+h,z],null,paint,1.04);
    }
  }
  if(study==='beacon'){
    const stone=['807b70','263957'],coral=['d74938','ce4466'],lamp=['ffe987','fff69f'];
    ring(0,-.56,0,4.3,3.8,.84,stone,18,.76);
    for(let k=0;k<29;k++){
      const a=k*2.4,d=3.97+Math.cos(k*3.2)*.34;
      ring(Math.cos(a)*d,-.54,Math.sin(a)*d*.77,.48+.27*Math.sin(k),.23,.64+.21*Math.cos(k*3.7),k%2?stone:rail,6);
    }
    ring(0,.28,0,3.83,3.72,.13,plaster,32,.76);
    // White and coral taper, alternating slit windows, railed lantern and copper roof.
    for(let j=0;j<6;j++){
      const r=1.14-j*.085;
      ring(-1.2,.41+j*.63,0,r,r-.085,.63,j%2?white:coral);
      if(j%2)box(-1.2,.49+j*.63,r-.05,.2,.31,.12,glass);
    }
    ring(-1.2,4.19,0,.76,1.02,.25,rail);
    ring(-1.2,4.44,0,1.06,1.06,.11,white);
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      box(-1.2+.97*Math.cos(a),4.55,.97*Math.sin(a),.045,.33,.045,rail);
    }
    ring(-1.2,4.55,0,.64,.64,.8,i=>i%3?lamp:rail,24);
    ring(-1.2,5.35,0,.85,.17,.48,mint);
    ring(-1.2,5.83,0,.09,.04,.38,brass,10);
    box(-1.2,.41,1.075,.46,.81,.14,rail);
    box(1.26,.41,-.55,2.64,1.12,1.78,white);
    for(const s of [-1,1]){
      face([-.27,1.47,-.55+s*1.14],[2.78,1.47,-.55+s*1.14],[2.78,2.24,-.55],[-.27,2.24,-.55],coral,s>0?1:.68);
      const x=1.26+s*1.32;
      face([x,1.53,-1.44],[x,1.53,.34],[x,2.24,-.55],null,plaster);
      box(x,.7,-.55,.06,.54,.7,lamp);
    }
    for(const x of [.44,1.26,2.08])box(x,.62,.37,.48,.68,.09,glass);
    box(2.14,1.67,-.86,.32,.8,.31,beam);
    for(let i=0;i<15;i++)box(.48,.35-i*.026,1.36+i*.235,1.42,.1,.22,wood);
    for(let k=0;k<4;k++)for(const side of [-1,1])box(.48+side*.72,-.52,1.5+k*1.05,.13,1.04-k*.06,.14,beam);
    return faces;
  }
  if(study==='tide'){
    // Tidal concert hall. A pleated shell roof covers a glazed oval on a stepped pier.
    for(let j=0;j<4;j++)ring(0,-.52+j*.27,0,5.17-.24*j,5.16-.24*j,.27,j%2?white:mint,48,.71);
    ring(0,.56,0,3.72,3.72,1.95,i=>i%6===0?brass:glass,48,.69);
    for(let j=0;j<48;j++){
      const a=j*Math.PI/24;
      box(Math.cos(a)*3.74,.56,Math.sin(a)*2.57,.07,2.02,.07,white);
    }
    ring(0,2.5,0,3.84,4.12,.26,rail,48,.69);
    ring(0,2.76,0,4.14,4.14,.09,aqua,48,.69);
    function sail(i,t){
      const a=i*Math.PI/48,fold=Math.sin(4*a),r=4.18-3.38*t;
      const y=2.85+Math.sin(t*Math.PI*.76)*1.45+fold*fold*(1-t)*1.6+(i%2?.085:0);
      return [Math.cos(a)*r,y,Math.sin(a)*r*.69];
    }
    for(let k=0;k<96;k++){
      const paint=k%24<2?brass:k%24<6?mint:white;
      for(let i=0;i<6;i++){
        const a=sail(k,i/6),b=sail(k+1,i/6),c=sail(k+1,(i+1)/6),d=sail(k,(i+1)/6);
        face(a,b,c,null,paint,k%2?.8:1);face(a,c,d,null,paint,k%2?.84:1.03);
      }
      face(sail(k,0),sail(k+1,0),[sail(k+1,0)[0],2.84,sail(k+1,0)[2]],[sail(k,0)[0],2.84,sail(k,0)[2]],k%3?glass:aqua,.78);
    }
    ring(0,3.75,0,.87,.49,.66,mint,32,.69);
    ring(0,4.41,0,.52,.44,.13,aqua,32,.69);
    for(let j=0;j<7;j++)box(0,.49-j*.09,2.79+j*.27,3.1+j*.12,.12,.28,plaster);
    for(const s of [-1,1])for(let j=0;j<6;j++){
      const x=s*(2+j*.35),z=2.39-j*.24;
      box(x,.55,z,.12,.8,.12,rail);box(x,1.35,z,.15,.26,.15,aqua);
    }
    return faces;
  }
  // Deck, fenders, timber pier and landing steps.
  box(0,-.48,0,9.6,.53,7.3,dark);
  box(0,-.14,0,9.68,.26,7.4,plaster);
  for(let i=-9;i<=9;i++)box(i*.5,.12,0,.485,.035,7.25,wood);
  for(const side of [-1,1])for(let i=-4;i<=4;i+=2)box(i,-.53,3.64*side,.16,.88,.19,beam);
  for(let i=0;i<5;i++)box(.2,-.06*i,3.8+i*.22,2,.15,.23,plaster);
  // Striped chamfered fascia, two glazed storeys and a roof terrace.
  for(let k=0;k<2;k++){
    const y=.16+k*1.74, w=6.38-k*1.48, x=-.36+k*.38, z=-.45-k*.36, d=3.8-k*.8;
    box(x,y,z,w,1.48,d,glass);
    for(const side of [-1,1]){
      for(let i=-3;i<=3;i++){
        const u=x+w*i/6;
        box(u,y,z+side*d/2,.075,1.48,.1,white);
        if(i<3 && (i+side+k)%3===0)box(u+w/12,y+.19,z+side*(d/2+.012),w/6-.1,1.04,.016,['6ebec3','ffd599']);
      }
      for(let i=-2;i<=2;i++)box(x+side*w/2,y,z+d*i/4,.1,1.48,.07,brass);
      box(x,y+1.23,z+side*(d/2+.02),w,.07,.06,white);
    }
    box(x,y+1.45,z,w+.95,.28,d+.94,white);
    box(x,y+1.53,z,w+.99,.08,d+.98,k?rose:mint);
    box(x,y+1.68,z,w+1,.03,d+1,k?rose:aqua);
    for(const side of [-1,1]) {
      for(let j=-4;j<=4;j++) box(x+j*w/8,y+1.73,z+side*(d/2+.35),.032,.36,.032,rail);
      box(x,y+2.07,z+side*(d/2+.35),w+.04,.035,.048,white);
    }
  }
  // Vertical fins, illuminated trim and an open slatted canopy.
  box(-1.88,.16,1.14,1.04,4.42,.85,plaster);
  for(let i=0;i<3;i++)box(-2.17+i*.29,.16,1.6,.14,4.73-i*.21,.18,i===1?rose:mint);
  for(const x of [-1.24,1.88])for(const z of [-1.71,.22])box(x,3.64,z,.09,1.01,.09,white);
  box(.32,3.642,-.74,3.28,.017,2.19,['cbad8d','626698']);
  for(let i=0;i<10;i++)box(-1.14+i*.31,3.66,-.74,.158,.007,2.17,['ddc7a7','696c9f']);
  for(let i=0;i<13;i++)box(-1.48+i*.3,4.65,-.74,.175,.09,2.57,brass);
  // Shaded benches, tiled planters, shade umbrellas and two staggered palms.
  for(const side of [-1,1]){
    const x=side*2.46,z=side*2.66;
    box(x,.16,z,1.57,.27,.48,plaster);
    box(x,.43,z,1.54,.13,.45,rose);
    box(x,.16,z-.5,.048,1.46,.048,white);
    for(let i=0;i<10;i++){
      const edge=j=>[x+1.09*Math.cos(j*Math.PI/5),1.27,z-.5+.93*Math.sin(j*Math.PI/5)];
      face([x,1.69,z-.5],edge(i),edge(i+1),null,i%2?rose:white);
    }
    const a=side*3.99,b=-side*1.11, h=side===1?4.17:5.02;
    box(a,.16,b,1.05,.43,1.05,plaster);
    box(a,.59,b,.93,.04,.93,['327961','165258']);
    for(let j=0;j<11;j++)box(a+side*j*.026,.63+j*h/11,b,.17,h/11,.17,j%2?wood:beam);
    for(let i=0;i<11;i++){
      const angle=i*2.4, x=a+side*.26, y=h+.63, reach=i%2?1.19:1.56;
      const leaf=(r,lift,s)=>[x+r*Math.cos(angle)-s*Math.sin(angle),y+lift,b+r*Math.sin(angle)+s*Math.cos(angle)];
      const tip=leaf(reach,i%2?-.54:-.85,0), ridge=leaf(reach*.48,i%2?.26:.02,0);
      for(const edge of [-1,1]){
        const mid=leaf(reach*.58,i%2?.09:-.15,edge*.23);
        face([x,y,b],mid,ridge,null,['2d8966','286471'],edge===1?1:.78);
        face(mid,ridge,tip,null,['52ae78','297779'],edge===1?1:.8);
      }
    }
  }
  return faces;
}

// Orthographic orbit. A depth buffer keeps railings, glazing and palm fronds correctly occluded.
function pavilionStage(canvas,faces) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)return null;
  const program=gl.createProgram(), buffer=gl.createBuffer();
  function shader(type,source){
    const part=gl.createShader(type);
    gl.shaderSource(part,'#version 300 es\n'+source);
    gl.compileShader(part);gl.attachShader(program,part);gl.deleteShader(part);
  }
  shader(gl.VERTEX_SHADER,`
    in vec3 point, sun, moon;
    uniform vec2 turn, tilt, fit;
    uniform float night,reflection;
    out vec3 shade;
    void main(){
      float x=dot(point.xz,vec2(turn.x,-turn.y)), z=dot(point.xz,turn.yx), y=point.y-2.15;
      y=mix(y,-y-5.36,reflection);
      gl_Position=vec4(vec2(x,y*tilt.x-z*tilt.y)*fit,-(z*tilt.x+y*tilt.y)*.08,1.);
      shade=mix(sun,moon,night);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    in vec3 shade;
    out vec4 colour;
    uniform float reflection;
    void main(){
      float ripples=.12+.07*sin(gl_FragCoord.y*.9+sin(gl_FragCoord.x*.028));
      colour=vec4(shade,mix(1.,ripples,reflection));
    }`);
  gl.linkProgram(program);
  const close=()=>{gl.deleteProgram(program);gl.deleteBuffer(buffer);gl.getExtension('WEBGL_lose_context')?.loseContext();};
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){close();return null;}
  const data=[];
  for(const {v,day,night} of faces)for(const i of v.length===3?[0,1,2]:[0,1,2,0,2,3])data.push(...v[i],...day,...night);
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  ['point','sun','moon'].forEach((name,i)=>{
    const at=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,3,gl.FLOAT,false,36,i*12);
  });
  const uniform=name=>gl.getUniformLocation(program,name);
  const turn=uniform('turn'),tilt=uniform('tilt'),fit=uniform('fit'),night=uniform('night'),reflection=uniform('reflection');
  return {close,draw(angle,pitch,scale,dark){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(turn,Math.cos(angle),Math.sin(angle));
    gl.uniform2f(tilt,Math.cos(pitch),Math.sin(pitch));
    gl.uniform2f(fit,scale*2/canvas.width,scale*2/canvas.height);
    gl.uniform1f(night,Number(dark));
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(reflection,1);gl.drawArrays(gl.TRIANGLES,0,data.length/9);
    gl.disable(gl.BLEND);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1f(reflection,0);
    gl.drawArrays(gl.TRIANGLES,0,data.length/9);
  }};
}

// Fixed view for battery saving, disabled WebGL and lost contexts. No remote poster required.
function pavilionStill(canvas,faces,scale,dark) {
  const ctx=canvas.getContext('2d');
  if(!ctx)return false;
  const project=([x,y,z])=>{
    const depth=x*.5+z*.866;
    return [canvas.width/2+(x*.866-z*.5)*scale,canvas.height/2+((2.15-y)*.94+depth*.342)*scale,depth*.94+y*.342];
  };
  // Face sorting alone puts parts of the long deck through its planks and through the windows.
  // A small software depth buffer costs at most 4 MB and is released after this one picture.
  const {width:w,height:h}=canvas, image=ctx.createImageData(w,h), depth=new Float32Array(w*h).fill(-Infinity);
  function triangle([x,y,z],[u,v,r],[a,b,c],rgb){
    const left=Math.max(0,Math.floor(Math.min(x,u,a))),right=Math.min(w,Math.ceil(Math.max(x,u,a)));
    const top=Math.max(0,Math.floor(Math.min(y,v,b))),bottom=Math.min(h,Math.ceil(Math.max(y,v,b)));
    const det=(v-b)*(x-a)+(a-u)*(y-b);
    if(Math.abs(det)<.00001)return;
    for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const p=((v-b)*(i+.5-a)+(a-u)*(j+.5-b))/det;
      const q=((b-y)*(i+.5-a)+(x-a)*(j+.5-b))/det;
      if(p<0||q<0||p+q>1)continue;
      const k=j*w+i,distance=z*p+r*q+c*(1-p-q);
      if(distance<=depth[k])continue;
      depth[k]=distance;
      image.data.set(rgb,k*4);
    }
  }
  for(const f of faces){
    const [a,b,c,d]=f.v.map(project),rgb=[...(dark?f.night:f.day).map(v=>Math.round(v*255)),255];
    triangle(a,b,c,rgb);
    if(d)triangle(a,c,d,rgb);
  }
  ctx.putImageData(image,0,0);
  return true;
}

function showroomPavilion(previous,selection) {
  const studies=[
    ['pier','Coastal pavilion','A waterfront pavilion with two glazed floors, a rooftop canopy and twin palms.'],
    ['beacon','Coral beacon','A striped lighthouse above a rocky breakwater, with a cottage and landing pier.'],
    ['tide','Tidal hall','A fluted shell roof and glazed oval concert hall above a stepped pier.']
  ];
  const [study,title,description]=studies.find(([id])=>id===selection)||studies[0];
  const back='#app/showroom'+(showroomHas(previous)?'/'+esc(previous):'');
  const button=(id,label,visible)=>'<button type="button" data-pavilion="'+id+'" aria-label="'+label+'">'+visible+'</button>';
  main.innerHTML='<article class="pavilion" data-light="day"><section class="pavilion-stage">'+
    '<div class="pavilion-sea" aria-hidden="true"></div><div class="pavilion-art" role="img" aria-label="'+esc(description)+'"><canvas></canvas></div>'+
    '<a href="'+back+'">'+phoneGlyph('back')+' Vehicles</a><span class="pavilion-bearing" aria-hidden="true"></span></section>'+
    '<section class="pavilion-panel"><small>3D studio</small><h1>'+title+'</h1>'+
    '<nav aria-label="Architectural studies">'+studies.map(([key,name])=>'<a href="#app/showroom/pavilion/'+(showroomHas(previous)?esc(previous):'all')+'/'+key+'"'+(key===study?' aria-current="page"':'')+'>'+name+'</a>').join('')+'</nav>'+
    '<p>Original architectural study. This fictional building is separate from the game map.</p>'+
    '<div class="pavilion-light" role="group" aria-label="Lighting">'+button('day','Daylight','Daylight')+button('night','Night','Night')+'</div>'+
    '<div class="pavilion-tools" role="group" aria-label="View controls">'+button('left','Turn left','↶')+button('right','Turn right','↷')+
    button('out','Zoom out','−')+button('in','Zoom in','+')+button('reset','Reset view','Reset')+'</div>'+
    '<p class="pavilion-hint"></p><span class="sr-only" role="status"></span></section></article>';
  const page=main.querySelector('.pavilion'),art=page.querySelector('.pavilion-art'),tools=page.querySelector('.pavilion-tools');
  const hint=page.querySelector('.pavilion-hint'), bearing=page.querySelector('.pavilion-bearing');
  const over=new AbortController(),on=(node,name,act)=>node.addEventListener(name,act,{signal:over.signal});
  const live=showroomLive.page={over,watch:null,stage:null,ready:Promise.resolve()};
  live.watch=new MutationObserver(()=>{if(!page.isConnected && showroomLive.page===live)showroomClose();});
  live.watch.observe(main,{childList:true});
  const faces=pavilionMesh(study),quality=showroomQuality(),level=quality==='auto'?showroomAutoLevel():quality;
  let canvas=art.querySelector('canvas'),angle=30,pitch=20,zoom=1,dark=false,frame=0,drag=null;
  if(level!=='still')try {live.stage=pavilionStage(canvas,faces);} catch {live.stage=null;}
  function still(){
    const old=live.stage;live.stage=null;drag=null;
    const poster=document.createElement('canvas');
    canvas.replaceWith(poster);canvas=poster;
    old?.close();tools.hidden=true;bearing.hidden=true;art.removeAttribute('tabindex');
    art.classList.remove('can-turn');
    hint.textContent=level==='still'?'Still view is selected in Showroom picture quality.':'3D is unavailable here. Showing a fixed illustration.';
    draw();
  }
  function draw(){
    if(!page.isConnected)return;
    const w=art.clientWidth,h=art.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio||1,showroomLevels[level]?.ratio||1.5,Math.sqrt((live.stage?3500000:1000000)/(w*h)));
    if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
    if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
    const scale=Math.min(canvas.width/13.65,canvas.height/10.35)*(study==='beacon'?.91:1);
    if(live.stage)live.stage.draw(angle*Math.PI/180,pitch*Math.PI/180,scale*zoom,dark);
    else if(!pavilionStill(canvas,faces,scale,dark))hint.textContent='Illustration unavailable. '+description;
    const value=Math.round(angle)%360+'° · '+Math.round(zoom*100)+'%';
    bearing.textContent=value;
    if(!drag)page.querySelector('[role=status]').textContent=live.stage?value:'';
  }
  function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});}
  function change(nextAngle,nextPitch,nextZoom){
    if(!live.stage)return;
    angle=(nextAngle%360+360)%360;pitch=Math.max(6,Math.min(56,nextPitch));zoom=Math.max(.7,Math.min(1.85,nextZoom));queue();
  }
  function light(night){
    dark=night;page.dataset.light=dark?'night':'day';
    for(const b of page.querySelectorAll('.pavilion-light button'))b.setAttribute('aria-pressed',String(b.dataset.pavilion===page.dataset.light));
    queue();
  }
  on(page,'click',e=>{
    const id=e.target.closest('[data-pavilion]')?.dataset.pavilion;
    if(id==='day'||id==='night')light(id==='night');
    if(id==='left'||id==='right')change(angle+(id==='left'?-30:30),pitch,zoom);
    if(id==='out'||id==='in')change(angle,pitch,zoom+(id==='out'?-.15:.15));
    if(id==='reset')change(30,20,1);
  });
  if(live.stage){
    art.tabIndex=0;art.classList.add('can-turn');art.setAttribute('aria-describedby','pavilion-help');
    hint.id='pavilion-help';hint.textContent='Drag or use arrow keys to turn and tilt. Use + and − to zoom.';
    on(canvas,'webglcontextlost',()=>{if(live.stage)still();});
    on(art,'pointerdown',e=>{
      if(!live.stage||!e.isPrimary||e.button!==0)return;
      art.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,pitch};
    });
    on(art,'pointermove',e=>{
      if(e.pointerId!==drag?.id)return;
      change(drag.angle-(e.clientX-drag.x)*250/art.clientWidth,drag.pitch+(e.clientY-drag.y)*80/art.clientHeight,zoom);
    });
    on(art,'lostpointercapture',()=>{drag=null;queue();});
    on(art,'keydown',e=>{
      if(!live.stage||e.altKey||e.metaKey||e.ctrlKey)return;
      const turn={ArrowLeft:-15,ArrowRight:15}[e.key],tilt={ArrowUp:5,ArrowDown:-5}[e.key],by={'+':.15,'=':.15,'-':-.15}[e.key];
      if(!turn&&!tilt&&!by)return;
      e.preventDefault();change(angle+(turn||0),pitch+(tilt||0),zoom+(by||0));
    });
  } else still();
  const size=new ResizeObserver(queue);size.observe(art);
  over.signal.addEventListener('abort',()=>{size.disconnect();cancelAnimationFrame(frame);});
  light(false);
}

hubScreens.showroom = (app, parts) => {
  showroomClose();
  if (parts[0] === 'pavilion') return showroomPavilion(parts[1],parts[2]);
  const comparing = parts[0] === 'compare';
  const asked = [...new Set((comparing ? parts.slice(1) : parts.slice(0, 1)).filter(Boolean))];
  let ids = asked.filter(showroomHas).slice(0, 3), missing = asked.filter(id => !showroomHas(id)).length, named = Boolean(asked.length);
  if (comparing) { if (ids.length) showroomPicks = [...ids]; }
  let list = showroomList();
  // A link to a vehicle the last search or filter leaves out, or to none at all, starts with the whole row.
  if (!comparing && (missing || ids.length && !list.some(row => row.id === ids[0]))) { Object.assign(showroomChoice, {query:'', cls:'', make:'', ceiling:0, rated:false}); list = showroomList(); }
  if (!ids.length && !comparing) ids = [(list[0] || showroomAll()[0]).id];

  const classes = [...new Set(showroomAll().flatMap(showroomKinds))].sort(), makes = [...new Set(showroomAll().map(row => row.make).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en'));
  const option = (value, text, chosen) => '<option value="'+esc(String(value))+'"'+(String(value) === String(chosen) ? ' selected' : '')+'>'+esc(text)+'</option>';
  const scene = showroomScene();
  main.innerHTML = '<article class="show" data-mode="'+(comparing ? 'versus' : 'one')+'" data-scene="'+scene+'" style="'+appPaint(app)+'">' +
    '<div class="show-stage"><div class="show-still" hidden></div><div class="show-plain" hidden></div>' +
      '<div class="show-grip" tabindex="0" role="slider" aria-label="Turn the vehicle" aria-valuemin="-15" aria-valuemax="15" aria-valuenow="0"></div></div>' +
    '<header class="show-title"></header>' +
    '<div class="show-under"><p class="show-tip"></p><div class="show-views" role="group" aria-label="Picture of the vehicle" hidden></div></div>' +
    '<details class="show-set"><summary aria-label="Stage and picture quality">'+showroomIcons.lamp+'</summary><div class="show-pop">' +
      '<fieldset><legend>Stage</legend><div class="show-scenes">'+showroomScenes.map(([id, name]) => '<label data-scene-swatch="'+id+'"><input type="radio" name="show-scene" value="'+id+'"'+(id === scene ? ' checked' : '')+'><i></i><span>'+name+'</span></label>').join('')+'</div></fieldset>' +
      '<label class="show-field">Picture quality<select name="quality">'+showroomQualities.map(([id, name]) => option(id, name, showroomQuality())).join('')+'</select></label>' +
      ('DeviceOrientationEvent' in window && matchMedia('(pointer:coarse)').matches ? '<label class="show-tick"><input type="checkbox" name="tilt"'+(shellPrefs().showroomTilt === true ? ' checked' : '')+'> Turn by tilting the device</label>' : '') +
      '<p class="show-note" data-show-level></p></div></details>' +
    '<section class="show-data" tabindex="-1" aria-label="'+(comparing ? 'Comparison' : 'Facts')+'"></section>' +
    '<div class="show-dock'+(comparing && ids.length < 2 ? ' is-open' : '')+'"><div class="show-tools">' +
      '<button type="button" class="show-round" data-show="prev" aria-label="'+(comparing ? 'Earlier vehicles in the row' : 'Previous vehicle')+'">'+phoneGlyph('back')+'</button>' +
      '<button type="button" class="show-round" data-show="next" aria-label="'+(comparing ? 'Later vehicles in the row' : 'Next vehicle')+'">'+phoneGlyph('chevron')+'</button>' +
      '<p class="show-count" role="status"></p>' +
      '<label class="show-search">'+phoneGlyph('search')+'<input type="search" maxlength="60" placeholder="Name, maker or real car" aria-label="Search vehicles" value="'+esc(showroomChoice.query)+'"></label>' +
      '<details class="show-filter"><summary>'+showroomIcons.tune+'<span>Filter and order</span><b hidden></b></summary><div class="show-pop">' +
        '<label class="show-field">Cost to register up to<select name="ceiling">'+option(0, 'Any cost, or none recorded', showroomChoice.ceiling)+showroomCeilings.map(price => option(price, showroomMoney(price), showroomChoice.ceiling)).join('')+'</select></label>' +
        '<label class="show-field">Order by<select name="order">'+showroomOrders.map(([id, name]) => option(id, name, showroomChoice.order)).join('')+'</select></label>' +
        '<label class="show-field">Class<select name="cls">'+option('', 'All classes', showroomChoice.cls)+classes.map(name => option(name, name, showroomChoice.cls)).join('')+'</select></label>' +
        '<label class="show-field">Maker<select name="make">'+option('', 'All makers', showroomChoice.make)+makes.map(name => option(name, name, showroomChoice.make)).join('')+'</select></label>' +
        '<label class="show-tick"><input type="checkbox" name="rated"'+(showroomChoice.rated ? ' checked' : '')+'> Only vehicles with ratings</label>' +
        '<p class="show-note">Vehicles without the figure you order by come last.</p>' +
        '<div class="show-finish"><button type="button" class="show-act" data-show="clear">Clear filters</button><button type="button" class="show-act is-main" data-show="finish"></button></div></div></details>' +
      '<button type="button" class="show-round show-browse" data-show="browse" aria-expanded="'+(comparing && ids.length < 2)+'" aria-label="Show the row of vehicles">'+phoneGlyph('vehicles')+'</button>' +
      '<a class="show-act is-main show-go" data-show-go hidden></a></div>' +
    '<div class="show-none" hidden><p></p><button type="button" class="show-act" data-show="clear">Clear</button></div>' +
    '<div class="show-strip" role="listbox" tabindex="0" aria-label="Vehicles" aria-orientation="horizontal"><div class="show-rail"></div></div></div>' +
    '<dialog class="show-swap" aria-labelledby="show-swap-title"></dialog>' +
    '</article>';

  const page = main.querySelector('.show'), part = name => page.querySelector('.show-'+name);
  const grip = part('grip'), strip = part('strip'), rail = part('rail'), still = part('still'), plain = part('plain'), viewsBox = part('views'), data = part('data'), title = part('title');
  const over = new AbortController(), on = (node, type, act, options) => node.addEventListener(type, act, {signal:over.signal, ...options});
  const live = showroomLive.page = {over, watch:null, stage:null};
  // The screen is gone when another takes its place in #main: let go of the graphics card and the listeners.
  live.watch = new MutationObserver(() => { if (!page.isConnected && showroomLive.page === live) showroomClose(); });
  live.watch.observe(main, {childList:true});

  // The browser tab names what is on the stage. The shell writes "Showroom" there whenever it redraws its bar, so watch it.
  function paintTab() {
    if (showroomLive.page !== live || !page.isConnected || !location.hash.startsWith('#app/showroom')) return;
    const about = comparing ? ids.length > 1 ? showroomJoin(ids.map(id => showroomName(showroomById.get(id)).model)) : 'Compare vehicles' : missing ? 'Vehicle not found' : named ? current().name : '';
    const want = (about ? about+' · ' : '')+'Showroom · Leonida Life';
    if (document.title !== want) document.title = want;
  }
  const tab = new MutationObserver(paintTab);
  tab.observe(document.querySelector('title'), {childList:true, characterData:true, subtree:true});
  over.signal.addEventListener('abort', () => tab.disconnect());

  let index = null, rounds = [], round = 0, offline = false, lacking = 0, due = 1, again, lent = null;
  const current = () => showroomById.get(ids[0]);
  const calm = () => reduced.matches || showroomQuality() === 'still';

  // The part of the stage the interface leaves free, for placing the vehicle.
  function region(box) {
    const of = node => { const r = node.getBoundingClientRect(); return {left:r.left - box.left, right:r.right - box.left, top:r.top - box.top, bottom:r.bottom - box.top, height:r.height}; };
    const side = of(data), dock = of(part('dock')), head = of(title), over_ = side.top < box.height * .6 && side.left > box.width * .3;
    const right = over_ ? side.left - 12 : box.width, left = Math.max(0, over_ ? Math.min(of(title).left - 24, box.width * .2) : 0);
    const under = of(part('under')), floor = under.height && under.top > box.height * .4 ? under.top : box.height * .95;
    const bottom = Math.min(floor, dock.top > box.height * .4 && dock.top < box.height ? dock.top : box.height);
    const top = Math.min(box.height * .48, Math.max(0, comparing && !over_ ? 8 : head.top + head.height * (over_ ? .94 : .92)));
    return {x:left, y:top, width:Math.max(80, right - left), height:Math.max(80, bottom - top)};
  }

  function paintTitle() {
    paintTab();
    const lost = !missing ? '' : '<p class="show-missing" role="alert">'+(comparing ? (missing > 1 ? missing+' vehicles' : 'One vehicle')+' in this link could not be found.' : 'The vehicle in this link could not be found. This is the first in the row.')+'</p>';
    if (comparing) {
      title.innerHTML = '<p class="show-brow">Comparison</p><h1>'+(ids.length ? ids.map((id, i) => '<span data-tone="'+'abc'[i]+'">'+esc(showroomName(showroomById.get(id)).model) +
        '<button type="button" data-show="drop" data-id="'+id+'" aria-label="Take '+esc(showroomById.get(id).name)+' out of the comparison">'+phoneGlyph('close')+'</button></span>').join('') : 'Pick two vehicles')+'</h1>'+lost;
      return;
    }
    const row = current(), name = showroomName(row);
    title.innerHTML = '<p class="show-brow">'+[name.make, row.cls].filter(Boolean).map(esc).join('<i></i>')+(row.year ? '<i></i>'+row.year : '')+'</p><h1'+(name.model.length > 18 ? ' class="is-long"' : '')+'>'+esc(name.model)+'</h1>' +
      (row.base ? '<p class="show-base">A version of the '+esc(row.base)+'</p>' : '')+lost;
  }
  function paintData() {
    data.innerHTML = !comparing ? showroomFacts(current(), index) : ids.length > 1 ? showroomVersus(ids.map(id => showroomById.get(id)))
      : '<div class="show-versus"><p class="show-empty">Choose '+(ids.length ? 'another vehicle' : 'two or three vehicles')+' from the row below to see them side by side.</p></div>';
    if (!comparing) data.insertAdjacentHTML('afterbegin', '<a class="show-study" href="#app/showroom/pavilion/'+esc(current().id)+'">'+phoneGlyph('showroom')+'<span>3D studio · Coastal pavilion</span>'+phoneGlyph('chevron')+'</a>');
    data.innerHTML += '<details class="show-sources"><summary>Image and data sources</summary><p class="show-credit">'+showroomCredit()+'</p></details>';
    data.scrollTop = 0;
    paintTight();
  }
  // On wide screens the facts scroll when they are long; the actions then stay in sight at the panel's foot.
  function paintTight() { data.classList.toggle('is-tight', !comparing && data.scrollHeight > data.clientHeight + 2); }
  function showroomCredit() {
    // Who made each picture is on Credits. Here it says what kind of picture it is; the drawings are fan work.
    const drawing = credit => credit[0] === 'Grind Coast', view = rounds[round], about = [];
    if (comparing) {
      const drawn = ids.map(id => [esc(showroomName(showroomById.get(id)).model), showroomViews(index, id).find(item => item.first)]).filter(([, item]) => item && drawing(item.credit)).map(([name]) => name);
      about.push(drawn.length ? 'Pictures are from the game, except a fan illustration of '+drawn.join(' and ')+', with bodywork and trim interpreted.' : 'Pictures are from the game.');
    } else if (view || gtaBaseById.get(ids[0])?.[5]) about.push(view && drawing(view.credit) ? 'Fan illustration: bodywork and trim are interpreted.' : 'Picture from the game.');
    about.push('Figures are a community guide’s.');
    if (comparing) about.push('Vehicles are not shown to the same scale.');
    if (comparing || view && view.view < 3) about.push('Cut out of the photograph'+(live.stage ? '; depth is estimated, so it turns only a little.' : '.'));
    if (!comparing && rounds.length > 1) about.push('Paint and trim can differ between pictures.');
    return about.join(' ')+' Unofficial.';
  }
  // Beside the vehicle, at every size: what it is, and until it has been turned once, that it turns.
  function paintTip() {
    const shown = comparing ? ids.some(id => showroomViews(index, id).length) : rounds[round], turns = live.stage && shown && !lacking, drawn = !comparing && rounds[round]?.view > 2;
    const what = comparing ? 'Photos' : drawn ? 'Fan drawing' : 'Photo';
    part('tip').innerHTML = !shown ? '' : (turns && shellPrefs().showroomTurned !== true ? '<b>'+showroomIcons.turn+'Drag to turn</b>' : '')+'<span>'+what+(turns ? ' with estimated depth' : '')+', not the game’s '+(comparing ? 'models' : 'model')+'</span>';
    if (lacking && comparing) part('tip').innerHTML = '<b role="status">'+showroomLack()+'</b>'+showroomAgain;
    part('tip').hidden = lacking ? !comparing : !shown;
    const credit = data.querySelector('.show-credit');
    if (credit) credit.innerHTML = showroomCredit();
  }
  function turned() { if (shellPrefs().showroomTurned !== true) { setShellPref('showroomTurned', true); paintTip(); } }
  function paintViews() {
    viewsBox.hidden = comparing || rounds.length < 2;
    viewsBox.innerHTML = viewsBox.hidden ? '' : rounds.map((view, i) => '<button type="button" data-show="view" data-view="'+i+'" aria-pressed="'+(i === round)+'">'+showroomViewNames[view.view]+(view.view > 2 ? ' <small>drawn</small>' : '')+'</button>').join('');
  }

  // ---- what stands on the stage ----
  function paintPlain(row, view) {
    // No cut-out: the plain photograph in a frame, or a plain statement that there is none.
    const cover = gtaBaseById.get(row.id)?.[5];
    plain.hidden = Boolean(view) || comparing;
    plain.innerHTML = plain.hidden ? '' : cover ? '<figure>'+picture(gtaBasePhoto(cover), row.name, '', false)+'</figure>' : offline ? '' : '<p>'+phoneGlyph('vehicles')+'No photograph of this vehicle is recorded yet.</p>';
    const img = plain.querySelector('img');
    const original = img && androidPhotoPack()?.[img.getAttribute('src')];
    if (original && !navigator.connection?.saveData) upgradePhoto(img, original, () => !plain.hidden);
    if (offline && !plain.hidden && !cover) paintLack(1);
  }
  // The pictures of what is on the stage did not come, whether it is the moving stage, the still one or a photograph in
  // its frame. One vehicle: said in its place. A comparison: said under it, as the others may be there. They are asked for
  // again when the connection returns, or with the button.
  const showroomAgain = '<button type="button" data-show="again">Try again</button>';
  const showroomLack = () => lacking < due ? 'Not every picture could be loaded.' : (comparing ? 'The pictures' : 'The picture')+(navigator.onLine ? ' could not be loaded. Check your connection.' : comparing ? ' need a connection.' : ' needs a connection.');
  function paintLack(count) {
    lacking = count;
    const held = document.activeElement === grip || lent && document.activeElement === lent;
    grip.hidden = !live.stage || lacking >= due;
    if (!comparing) {
      still.innerHTML = '';
      plain.hidden = false;
      plain.innerHTML = '<div class="show-lack"><p role="status">'+phoneGlyph('vehicles')+showroomLack()+'</p>'+showroomAgain+'</div>';
    }
    paintTip();
    if (held) page.querySelector('[data-show=again]').focus({preventScroll:true});
  }
  // The still picture and the framed photograph use the same free part of the stage.
  function placeStill() {
    const stage = part('stage'), free = region(stage.getBoundingClientRect());
    for (const [name, value] of [['--x', free.x], ['--y', free.y], ['--w', free.width], ['--h', free.height]]) stage.style.setProperty(name, Math.round(value)+'px');
  }
  function paintStill(views) {
    still.hidden = Boolean(live.stage);
    if (still.hidden) { still.innerHTML = ''; return; }
    still.innerHTML = '<div class="show-line-up" data-count="'+views.length+'">'+views.map(view => view ? '<div class="show-cut" data-kind="'+view.kind+'" style="--w-px:'+view.width+';--h-px:'+view.height+'">' +
      '<img src="'+showroomFolder+view.key+'.webp" alt="" width="'+view.width+'" height="'+view.height+'"><img class="is-mirror" src="'+showroomFolder+view.key+'.webp" alt="" aria-hidden="true"></div>' : '').join('')+'</div>';
    grip.hidden = true;
  }
  function makeStage() {
    live.stage?.close();
    live.stage = calm() ? null : showroomStage(part('stage'), {region, turned:paintTurn, level:paintLevel, restored:() => present('still'), broken:() => { live.stage?.close(); live.stage = null; present('still'); }});
    grip.hidden = !live.stage;
    page.dataset.stage = live.stage ? 'live' : 'still';
    paintLevel();
  }
  function paintLevel() {
    const note = page.querySelector('[data-show-level]');
    note.textContent = !live.stage ? (reduced.matches ? 'Your device asks for less motion, so the stage is still.' : showroomQuality() === 'still' ? 'The stage is a still picture.' : 'This browser cannot draw the moving stage, so it is a still picture.')
      : showroomQuality() === 'auto' ? 'Running at '+live.stage.level+' quality. Nothing is drawn while the vehicle is still.' : 'Nothing is drawn while the vehicle is still.';
  }
  let spoken = null;
  function paintTurn(turn) {
    const degrees = Math.round(turn * 180 / Math.PI);
    if (degrees === spoken) return;
    spoken = degrees;
    grip.setAttribute('aria-valuenow', String(Math.max(-15, Math.min(15, degrees))));
    grip.setAttribute('aria-valuetext', (rounds[round] && !comparing ? showroomViewNames[rounds[round].view]+', ' : '')+(degrees ? Math.abs(degrees)+' degrees '+(degrees > 0 ? 'right' : 'left') : 'straight on'));
  }
  function present(how = 'arrive', direction = 1) {
    const views = comparing ? ids.map(id => showroomViews(index, id).find(view => view.first) || null) : [rounds[round] || null];
    // Try again goes away with the message: the focus moves on, and comes back if the pictures fail again (paintLack).
    const pressed = document.activeElement?.dataset.show === 'again';
    lacking = 0;
    due = views.filter(Boolean).length || ids.length;
    grip.hidden = !live.stage;
    lent = pressed ? live.stage ? grip : data : null; // neither does anything on Enter, so a second press is harmless
    lent?.focus({preventScroll:true});
    paintTip();
    if (comparing) { plain.hidden = true; if (offline && ids.length) paintLack(ids.length); } else paintPlain(current(), index || offline ? rounds[round] : true);
    placeStill();
    paintStill(views);
    live.stage?.show(views, how, direction).then(count => { if (count && showroomLive.page === live) paintLack(count); });
  }
  function open(id, direction = 1, moveStrip = true) {
    ids = [id]; missing = 0; named = true;
    rounds = showroomViews(index, id);
    round = Math.max(0, rounds.findIndex(view => view.first));
    history.replaceState(history.state, '', '#app/showroom/'+id);
    paintTitle(); paintViews(); paintData(); paintGo();
    present('arrive', direction);
    paintStrip(moveStrip);
    // Have the neighbours ready, so the next one arrives at once.
    const at = list.findIndex(row => row.id === id);
    if (index) clearTimeout(open.later), open.later = setTimeout(() => {
      if (showroomLive.page !== live) return;
      for (const row of [list[at + 1], list[at - 1]]) { const view = row && showroomViews(index, row.id).find(item => item.first); if (view && live.stage) live.stage.load(view); }
    }, 900);
  }
  function walk(to, direction) {
    if (to === round || !rounds[to]) return;
    round = to;
    paintViews();
    present('walk', direction);
  }
  function move(by) {
    if (!list.length) return;
    const at = list.findIndex(row => row.id === ids[0]);
    open(list[(Math.max(0, at) + by + list.length) % list.length].id, Math.sign(by) || 1);
  }

  // ---- the row of vehicles: only what is in sight is in the page ----
  let cell = 148;
  const chosen = row => comparing ? ids.includes(row.id) : row.id === ids[0];
  function paintStrip(follow) {
    cell = parseFloat(getComputedStyle(strip).getPropertyValue('--cell')) || 148;
    rail.style.width = list.length * cell+'px';
    const at = list.findIndex(chosen);
    if (follow && at >= 0) strip.scrollTo({left:at * cell - (strip.clientWidth - cell) / 2, behavior:follow === 'jump' || reduced.matches ? 'instant' : 'smooth'});
    fillStrip(true);
    part('count').innerHTML = comparing ? '<b>'+ids.length+'</b> of 3 chosen' : list.length ? '<b>'+(at + 1 || '–')+'</b> of '+list.length+(showroomTerms(showroomChoice.query).some(term => term.near) ? ', closest spelling' : '') : '<b>0</b> found';
    const none = part('none'), filters = ['cls', 'make', 'ceiling', 'rated'].some(key => showroomChoice[key]), query = showroomChoice.query.trim();
    none.hidden = list.length > 0;
    strip.hidden = !list.length;
    page.classList.toggle('is-none', !list.length);
    none.querySelector('p').textContent = list.length ? '' : 'No vehicle matches'+(query ? ' “'+query+'”' : '')+(filters ? query ? ' with these filters.' : ' these filters.' : '.');
    strip.setAttribute('aria-activedescendant', at >= 0 ? 'show-item-'+list[at].id : '');
  }
  let filled = '';
  function fillStrip(force) {
    const from = Math.max(0, Math.floor(strip.scrollLeft / cell) - 3), to = Math.min(list.length, Math.ceil((strip.scrollLeft + strip.clientWidth) / cell) + 3);
    if (!force && filled === from+'-'+to) return;
    filled = from+'-'+to;
    const keep = list.findIndex(chosen), shown = Array.from({length:Math.max(0, to - from)}, (_, i) => from + i);
    if (keep >= 0 && !shown.includes(keep)) shown.push(keep);
    rail.innerHTML = shown.map(i => {
      const row = list[i], view = showroomViews(index, row.id).find(item => item.first), measure = showroomChoice.order === 'name' ? null : showroomMeasure(row, showroomChoice.order);
      const figure = showroomChoice.order === 'name' ? '' : measure === null ? '–' : ['cheap', 'dear'].includes(showroomChoice.order) ? showroomMoney(measure) : measure.toFixed(1);
      return '<div role="option" id="show-item-'+row.id+'" data-id="'+row.id+'"'+(comparing && chosen(row) ? ' data-tone="'+'abc'[ids.indexOf(row.id)]+'"' : '')+' aria-selected="'+chosen(row)+'" aria-posinset="'+(i + 1)+'" aria-setsize="'+list.length+'" style="left:'+i * cell+'px">' +
        (view ? '<img src="'+showroomFolder+view.key+'-t.webp" alt="" loading="lazy" draggable="false">' : '<i>'+phoneGlyph('vehicles')+'</i>')+'<span>'+esc(showroomName(row).model)+'</span>'+(figure ? '<b>'+figure+'</b>' : '')+'</div>';
    }).join('');
  }
  function paintGo() {
    const go = page.querySelector('[data-show-go]');
    go.hidden = comparing ? false : !showroomPicks.length;
    const say = text => { go.innerHTML = showroomIcons.versus+'<span>'+text+'</span>'; };
    if (comparing) { say('Done'); go.href = '#app/showroom/'+(ids[0] || ''); return; }
    say(showroomPicks.length > 1 ? 'Compare '+showroomPicks.length : 'Compare with…');
    go.href = '#app/showroom/compare/'+showroomPicks.join('/');
  }
  function paintFilter() {
    const count = ['cls', 'make', 'ceiling', 'rated'].filter(key => showroomChoice[key]).length, badge = page.querySelector('.show-filter summary b');
    badge.hidden = !count;
    badge.textContent = count;
    page.querySelector('[data-show=finish]').textContent = list.length ? 'Show '+list.length+(list.length > 1 ? ' vehicles' : ' vehicle') : 'None found';
  }
  // A new order, filter or search brings its first result to the stage. Taking them all away asks for nothing new, so the
  // vehicle on the stage stays.
  function refilter(first = true) {
    list = showroomList();
    paintFilter();
    strip.scrollLeft = 0;
    if (!comparing && list.length && (first ? list[0].id !== ids[0] : !list.some(row => row.id === ids[0]))) open(list[0].id, 1, 'jump');
    else paintStrip('jump');
  }
  // Three is the most that can be compared: ask which one makes way.
  const swap = part('swap');
  function askSwap(id) {
    const name = other => esc(showroomName(showroomById.get(other)).model);
    swap.dataset.id = id;
    swap.innerHTML = '<h2 id="show-swap-title">Three at most</h2><p>Which one should '+name(id)+' replace?</p>' +
      (comparing ? ids : showroomPicks).map((other, i) => '<button type="button" class="show-act" data-show="swap" data-id="'+other+'" data-tone="'+'abc'[i]+'">'+name(other)+'</button>').join('') +
      '<button type="button" class="show-act is-main" data-show="keep">Keep these three</button>';
    swap.showModal();
  }
  function paintPick() {
    const button = data.querySelector('[data-show=pick]'), on_ = showroomPicks.includes(ids[0]);
    if (button) { button.setAttribute('aria-pressed', String(on_)); button.querySelector('span').textContent = on_ ? 'In comparison' : 'Add to comparison'; }
    paintGo();
    // On phones the comparison button takes the end of the row: keep the vehicle in sight beside it.
    paintStrip('jump');
  }
  function toggleCompared(id, instead) {
    if (!ids.includes(id) && ids.length > 2 && !instead) { askSwap(id); return; }
    ids = instead ? ids.map(other => other === instead ? id : other) : ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id];
    showroomPicks = [...ids];
    missing = 0;
    history.replaceState(history.state, '', '#app/showroom/compare'+ids.map(other => '/'+other).join(''));
    paintTitle(); paintData(); paintStrip(false); paintGo();
    present('arrive');
  }

  // ---- hands ----
  on(page, 'click', event => {
    const item = event.target.closest('[role=option]');
    if (item && !strip.dataset.dragged) { if (comparing) toggleCompared(item.dataset.id); else if (item.dataset.id !== ids[0]) open(item.dataset.id, list.findIndex(row => row.id === item.dataset.id) < list.findIndex(row => row.id === ids[0]) ? -1 : 1); return; }
    const button = event.target.closest('[data-show]');
    if (!button) return;
    const act = button.dataset.show;
    if (act === 'prev' || act === 'next') { if (comparing) strip.scrollBy({left:(act === 'next' ? .8 : -.8) * strip.clientWidth, behavior:reduced.matches ? 'instant' : 'smooth'}); else move(act === 'next' ? 1 : -1); }
    else if (act === 'again') again();
    else if (act === 'view') walk(Number(button.dataset.view), Number(button.dataset.view) > round ? -1 : 1);
    else if (act === 'browse') { button.setAttribute('aria-expanded', String(part('dock').classList.toggle('is-open'))); paintStrip('jump'); }
    else if (act === 'drop') { toggleCompared(button.dataset.id); title.querySelector('button')?.focus(); }
    else if (act === 'pick') {
      if (!showroomPicks.includes(ids[0]) && showroomPicks.length > 2) { askSwap(ids[0]); return; }
      showroomPicks = showroomPicks.includes(ids[0]) ? showroomPicks.filter(id => id !== ids[0]) : [...showroomPicks, ids[0]];
      paintPick();
    } else if (act === 'keep') swap.close();
    else if (act === 'swap') {
      swap.close();
      if (comparing) toggleCompared(swap.dataset.id, button.dataset.id);
      else { showroomPicks = showroomPicks.map(id => id === button.dataset.id ? swap.dataset.id : id); paintPick(); }
    } else if (act === 'scan') {
      const model = button.dataset.model, before = state.vehicleScans;
      state.vehicleScans = before.includes(model) ? before.filter(id => id !== model) : [...before, model];
      if (!save()) { state.vehicleScans = before; notifyUser('Could not save the scan on this device.'); }
      const done = state.vehicleScans.includes(model);
      button.setAttribute('aria-pressed', String(done));
      button.querySelector('span').textContent = done ? 'Scanned' : 'Mark as scanned';
    } else if (act === 'finish') {
      const pop = button.closest('details');
      pop.open = false;
      pop.querySelector('summary').focus({preventScroll:true});
    } else if (act === 'clear') {
      Object.assign(showroomChoice, {query:'', cls:'', make:'', ceiling:0, rated:false});
      part('search').querySelector('input').value = '';
      for (const field of page.querySelectorAll('.show-filter select, .show-filter input')) if (field.name === 'rated') field.checked = false; else if (field.name !== 'order') field.value = field.name === 'ceiling' ? '0' : '';
      refilter(false);
      // The button in the empty row has gone with it: hand the focus on.
      if (button.closest('.show-none')) (strip.checkVisibility?.() === false ? part('browse') : strip).focus({preventScroll:true});
    }
  });
  on(page, 'change', event => {
    const field = event.target;
    if (field.name === 'show-scene') { setShellPref('showroomScene', field.value); page.dataset.scene = field.value; live.stage?.scene(field.value); }
    else if (field.name === 'quality') { setShellPref('showroomQuality', field.value); makeStage(); present('still'); }
    else if (field.name === 'tilt') tilting(field.checked, true);
    else if (['cls', 'make', 'order'].includes(field.name)) { showroomChoice[field.name] = field.value; refilter(); }
    else if (field.name === 'ceiling') { showroomChoice.ceiling = Number(field.value); refilter(); }
    else if (field.name === 'rated') { showroomChoice.rated = field.checked; refilter(); }
  });
  let typing = 0;
  on(part('search').querySelector('input'), 'input', event => { showroomChoice.query = event.target.value; clearTimeout(typing); typing = setTimeout(() => { if (showroomLive.page === live) refilter(Boolean(showroomChoice.query.trim())); }, 140); });
  on(strip, 'scroll', () => fillStrip(false), {passive:true});
  on(strip, 'wheel', event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) { event.preventDefault(); strip.scrollLeft += event.deltaY; } }, {passive:false});
  // One pop-up at a time; a press elsewhere or Escape closes it.
  const pops = [...page.querySelectorAll('details')];
  for (const pop of pops) on(pop, 'toggle', () => { if (pop.open) for (const other of pops) if (other !== pop) other.open = false; });
  on(document, 'pointerdown', event => { for (const pop of pops) if (pop.open && !pop.contains(event.target)) pop.open = false; });

  // Turning. Any drag, slow or quick, turns the vehicle and, held past the end, steps to the next picture round it. It never
  // changes the vehicle: the arrows, the row and the keys do that.
  let drag = null;
  on(grip, 'pointerdown', event => {
    if (event.button || !live.stage) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, from:live.stage.turn, at:event.timeStamp, last:event.clientX, lastAt:event.timeStamp, speed:0, stepped:false};
    grip.setPointerCapture(event.pointerId);
    live.stage.grip(true);
    page.classList.add('is-held');
  });
  on(grip, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const width = Math.max(260, Math.min(760, grip.clientWidth)), gap = Math.max(1, event.timeStamp - drag.lastAt);
    drag.speed = drag.speed * .6 + (event.clientX - drag.last) / gap * .4;
    drag.last = event.clientX; drag.lastAt = event.timeStamp;
    const turn = drag.from + (event.clientX - drag.x) / width * 1.15;
    live.stage.turnTo(turn, (event.clientY - drag.y) / 2400);
    const past = Math.abs(turn) - showroomTurnLimit;
    if (!comparing && rounds.length > 1 && past > .16 && event.timeStamp - drag.at > 260) {
      const way = Math.sign(turn), to = round - way;
      if (rounds[to]) { walk(to, way); drag.x = event.clientX; drag.from = -way * .05; drag.at = event.timeStamp; drag.stepped = true; }
    }
  });
  const release = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const moved = Math.abs(event.clientX - drag.x) > 12 || drag.stepped;
    page.classList.remove('is-held');
    live.stage?.grip(false);
    if (event.type === 'pointerup') live.stage?.fling(drag.speed * 1.3);
    live.stage?.turnTo(live.stage.turn, 0);
    drag = null;
    if (moved && event.type === 'pointerup') turned();
  };
  on(grip, 'pointerup', release);
  on(grip, 'pointercancel', release);

  // Tilting the device turns the vehicle, if the player asked for it. Only a real change of angle draws anything.
  let tiltOff = null, flat = null;
  async function tilting(want, asked) {
    tiltOff?.abort(); tiltOff = null; flat = null;
    if (want && asked && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { want = await DeviceOrientationEvent.requestPermission() === 'granted'; } catch { want = false; }
      const box = page.querySelector('[name=tilt]');
      if (box) box.checked = want;
    }
    if (asked) setShellPref('showroomTilt', want);
    if (!want || !live.stage || showroomLive.page !== live) return;
    tiltOff = new AbortController();
    over.signal.addEventListener('abort', () => tiltOff?.abort());
    let shown = null;
    window.addEventListener('deviceorientation', event => {
      const angle = (screen.orientation?.angle || 0) % 180 ? event.beta : event.gamma;
      if (angle === null || drag || !live.stage) return;
      flat ??= angle;
      flat += (angle - flat) * .004;
      const turn = Math.max(-showroomTurnLimit, Math.min(showroomTurnLimit, (angle - flat) / 70));
      if (shown !== null && Math.abs(turn - shown) < .008) return;
      shown = turn;
      live.stage.turnTo(turn);
      if (Math.abs(turn) > .05) turned();
    }, {signal:tiltOff.signal});
  }

  on(document, 'keydown', event => {
    if (event.key === 'Escape') { const pop = pops.find(other => other.open); if (pop) { pop.open = false; pop.querySelector('summary').focus(); event.stopPropagation(); } return; }
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input,select,textarea,dialog,[role=dialog],#phone-device')) return;
    const way = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!way && !['Home', 'End', 'Enter', ' '].includes(event.key)) return;
    if (event.target === grip || event.shiftKey && way) {
      if (!way || !live.stage) return;
      event.preventDefault();
      const turn = live.stage.turn + way * .07;
      if (Math.abs(turn) > showroomTurnLimit + .01 && !comparing && rounds[round - way]) walk(round - way, way); else live.stage.turnTo(turn);
      turned();
      return;
    }
    if (comparing) {
      // In a comparison the arrows move a marker along the row, and Enter puts that vehicle in or takes it out.
      if (event.target !== strip) return;
      event.preventDefault();
      const marked = list.findIndex(row => strip.getAttribute('aria-activedescendant') === 'show-item-'+row.id);
      if (event.key === 'Enter' || event.key === ' ') { if (list[marked]) { toggleCompared(list[marked].id); strip.setAttribute('aria-activedescendant', 'show-item-'+list[marked].id); mark(marked); } return; }
      mark(event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : Math.max(0, Math.min(list.length - 1, marked + way)));
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || !way && event.target !== strip) return;
    event.preventDefault();
    if (way) move(way); else if (list.length) open(list[event.key === 'Home' ? 0 : list.length - 1].id, event.key === 'Home' ? -1 : 1);
  });
  function mark(at) {
    if (!list[at]) return;
    strip.scrollLeft = at * cell - (strip.clientWidth - cell) / 2;
    fillStrip(true);
    for (const node of rail.children) node.classList.toggle('is-marked', node.dataset.id === list[at].id);
    strip.setAttribute('aria-activedescendant', 'show-item-'+list[at].id);
  }
  // On wide screens the phone can open beside the facts, which then move over: give the stage its new free space.
  const aside = new ResizeObserver(() => { if (showroomLive.page !== live) return; paintTight(); placeStill(); live.stage?.reshape(); });
  for (const node of [data, part('dock'), part('under')]) aside.observe(node);
  over.signal.addEventListener('abort', () => aside.disconnect());
  on(reduced, 'change', () => { makeStage(); present('still'); });
  on(window, 'resize', () => { placeStill(); paintStrip('jump'); live.stage?.reshape(); });

  paintTitle(); paintViews(); paintData(); paintGo(); paintFilter();
  makeStage();
  paintStrip('jump');
  live.stage?.wake();
  if (shellPrefs().showroomTilt === true) tilting(true, false);
  const fill = () => showroomIndex().then(found => { index = found; offline = false; }, () => { offline = true; }).then(() => {
    if (showroomLive.page !== live) return;
    if (comparing) { paintData(); present('arrive'); paintStrip('jump'); }
    else {
      rounds = showroomViews(index, ids[0]);
      round = Math.max(0, rounds.findIndex(view => view.first));
      paintViews(); paintData(); present('arrive'); paintStrip('jump');
    }
  });
  live.ready = fill();
  again = () => { if (!index) fill(); else if (lacking) present('still'); };
  on(window, 'online', () => again());
  for (const box of [still, plain]) on(box, 'error', event => { if (!event.target.matches('.is-mirror')) paintLack(lacking + 1); }, {capture:true});
  live.open = open;
};
