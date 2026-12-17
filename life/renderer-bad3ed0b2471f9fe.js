(()=>{
const map3dLens = `
uniform vec4 uRot;    // cos and sin of the bearing, cos and sin of the tilt
uniform vec4 uLens;   // focal length, distance to the place looked at, centre of the picture in pixels
uniform vec4 uView;   // picture size in pixels, the place looked at
vec4 lens(vec3 p) {
  vec2 d = p.xy - uView.zw;
  float r = d.x * uRot.x + d.y * uRot.y, u = d.x * uRot.y - d.y * uRot.x;
  float s = u * uRot.z + p.z * uRot.w, w = uLens.y + u * uRot.w - p.z * uRot.z;
  return vec4((uLens.z * w + uLens.x * r) * 2. / uView.x - w, w - (uLens.w * w - uLens.x * s) * 2. / uView.y, w - uLens.y * .04, w);
}`;
const map3dLight = `
uniform vec4 uRot, uLens, uView;
uniform vec3 uZenith, uHorizon, uGlow, uSun, uOcean;
uniform vec4 uAir;     // tilt 0 to 1, haze on, water detail on, stars
uniform vec4 uWave;    // two wave lengths, their mix, the clock
uniform vec4 uDrift;   // where the place looked at falls within each wave
uniform sampler2D uNoise;
vec3 sky(vec3 d) {
  float e = max(d.z, 0.), side = max(dot(normalize(d.xy + 1e-5), normalize(uSun.xy)), 0.);
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-e * 4.2));
  return c + uGlow * (pow(side, 6.) * .55 + pow(side, 40.) * .35) * exp(-e * 7.);
}
vec3 hazed(vec3 c, vec2 d, float w) {
  // d is measured from the place looked at; the air is judged from the camera's own foot.
  vec2 fwd = vec2(uRot.y, -uRot.x), away = d + fwd * uLens.y * uRot.w;
  float far = max(w / uLens.y - 1.25, 0.);
  float h = (1. - exp(-pow(far * mix(.16, .27, uAir.y), 1.35))) * uAir.x;
  return mix(c, sky(vec3(away, 0.)), h);
}
vec3 water(vec3 base, vec2 d, float drop, float amount) {
  if (uAir.x <= 0. || amount <= 0.) return base;
  vec2 fwd = vec2(uRot.y, -uRot.x);
  vec3 eye = normalize(vec3(-fwd * uLens.y * uRot.w - d, uLens.y * uRot.z + drop));
  vec3 n = vec3(0., 0., 1.);
  float sparkle = 0.;
  if (uAir.z > 0.) {
    vec2 a = texture(uNoise, d / uWave.x + uDrift.xy + uWave.w * vec2(.031, .017)).xy + texture(uNoise, d.yx / uWave.x * 1.7 + uDrift.yx * 1.7 - uWave.w * vec2(.023, .041)).xy - 1.;
    vec2 b = texture(uNoise, d / uWave.y + uDrift.zw + uWave.w * vec2(.031, .017)).xy + texture(uNoise, d.yx / uWave.y * 1.7 + uDrift.wz * 1.7 - uWave.w * vec2(.023, .041)).xy - 1.;
    n = normalize(vec3(mix(a, b, uWave.z) * .34, 1.));
    sparkle = 1.;
  }
  vec3 r = reflect(-eye, n); r.z = abs(r.z);
  float grazing = pow(1. - clamp(dot(eye, n), 0., 1.), 4.);
  vec3 c = mix(base, sky(r), clamp(.05 + .62 * grazing, 0., .8));
  c *= 1. + (n.x * .5 - n.y * .7) * .55 * sparkle;
  float shine = max(dot(r, uSun), 0.);
  c += uGlow * (pow(shine, 90.) * .9 * sparkle + pow(shine, 9.) * .16);
  return mix(base, c, amount * uAir.x);
}`;
const map3dShaders = {
sky:[`void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`,
map3dLight+`
uniform float uRatio, uDrop; uniform vec3 uOpen;
out vec4 ink;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 at = vec2(gl_FragCoord.x / uRatio, uView.y - gl_FragCoord.y / uRatio);
  float a = (at.x - uLens.z) / uLens.x, c = (uLens.w - at.y) / uLens.x;
  vec2 fwd = vec2(uRot.y, -uRot.x), right = uRot.xy;
  vec3 ray = vec3(fwd * (uRot.w + c * uRot.z) + right * a, c * uRot.w - uRot.z);
  vec3 dir = normalize(ray);
  if (dir.z > -.0015) {
    vec3 s = sky(dir);
    float sun = dot(dir, uSun);
    s += uGlow * (smoothstep(.9993, .9997, sun) * .9 + pow(max(sun, 0.), 260.) * .4);
    if (uAir.w > 0.) {
      vec2 cell = vec2(atan(dir.x, dir.y) * 95., dir.z * 110.), id = floor(cell);
      float star = step(.965, hash(id)) * smoothstep(.32, .0, length(fract(cell) - .5)) * smoothstep(.02, .16, dir.z);
      s += vec3(.8, .86, 1.) * star * uAir.w * (.4 + .6 * hash(id + 7.));
    }
    ink = vec4(s, 1.);
    return;
  }
  float t = (uLens.y * uRot.z + uDrop) / -ray.z;
  vec2 d = ray.xy * t - fwd * uLens.y * uRot.w;
  ink = vec4(hazed(water(uOpen, d, uDrop, 1.), d, t), 1.);
}`],
tile:[map3dLens+`
uniform vec4 uBox, uCrop;    // corner, size and height; corner and size in the picture
out vec2 vUv, vD; out float vW;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 p = vec3(uBox.xy + q * uBox.z, uBox.w);
  vUv = uCrop.xy + q * uCrop.z; vD = p.xy - uView.zw;
  gl_Position = lens(p); vW = gl_Position.w;
}`,map3dLight+`
uniform sampler2D uTex;
uniform vec4 uGain;    // colour of the light, how strongly bright ink glows
uniform vec4 uShade;   // colour the shadows lean to, contrast
uniform vec4 uWet;     // is this the water sheet, how unlike the open sea ink has to be to count as printed over it, and how far pale ground is toned down under white roads
uniform float uDrop;
in vec2 vUv, vD; in float vW;
out vec4 ink;
void main() {
  vec3 raw = texture(uTex, vUv).rgb, c = raw;
  float light = dot(c, vec3(.3, .59, .11));
  vec3 lit = c * uGain.rgb * pow(max(light, .02), uWet.x > 0. ? 0. : uWet.w);
  lit = mix(lit, lit * lit * (3. - 2. * lit), uShade.a);
  lit += uShade.rgb * (1. - light) * .5;
  lit += uGlow * pow(light, 1.6) * uGain.a;
  c = mix(c, lit, uAir.x);
  if (uWet.x > 0.) c = water(c, vD, uDrop, 1. - smoothstep(uWet.y, uWet.z, distance(raw, uOcean)));
  ink = vec4(hazed(c, vD, vW), 1.);
}`],
edge:[map3dLens+`
layout(location=0) in vec2 aFrom; layout(location=1) in vec2 aTo; layout(location=2) in vec2 aPivot;
uniform int uPart; uniform vec3 uMove, uGrid; uniform float uDrop;
out vec2 vD; out float vW, vUp, vLit;
uniform vec3 uSunV;
void main() {
  vec3 p;
  vec2 from = aFrom * uGrid.z + uGrid.xy, to = aTo * uGrid.z + uGrid.xy;
  int i = gl_VertexID % 6;
  vUp = 1.; vLit = 0.;
  if (uPart == 0) p = vec3(i == 1 ? from : i == 2 ? to : aPivot * uGrid.z + uGrid.xy, 0.) + uMove;
  else if (uPart == 1) {
    vUp = i == 0 || i == 1 || i == 3 ? 1. : 0.;
    p = vec3(i == 0 || i == 2 || i == 5 ? from : to, (vUp - 1.) * uDrop);
  } else p = vec3(i == 1 ? to : from, 0.);
  vec2 e = normalize(to - from + 1e-6);
  vLit = max(dot(vec2(e.y, -e.x), normalize(uSunV.xy)), 0.);
  vD = p.xy - uView.zw;
  gl_Position = lens(p); vW = gl_Position.w;
  if (uPart == 2 && i > 1) gl_Position = vec4(2., 2., 2., 1.);
}`,map3dLight+`
uniform int uPart; uniform vec3 uBank, uRim; uniform float uFade;
in vec2 vD; in float vW, vUp, vLit;
out vec4 ink;
void main() {
  if (uPart == 0) { ink = vec4(0.); return; }
  if (uPart == 1) { ink = vec4(hazed(uBank * (.42 + .75 * vLit) * mix(.55, 1.1, vUp), vD, vW), 1.); return; }
  float a = uFade * clamp(1.9 - .5 * vW / uLens.y, 0., 1.) * (.38 + .62 * vLit);
  ink = vec4(hazed(uRim, vD, vW) * a, a);
}`],
block:[map3dLens+`
layout(location=0) in vec2 aAt; layout(location=1) in vec4 aSide;   // hundredths of a unit from uCorner; the wall's outward side, top or foot, roof
uniform vec4 uRise; uniform vec3 uSunV; uniform vec2 uCorner;
out vec2 vD; out float vW, vUp, vLit, vRoof, vAlong;
void main() {
  vec3 p = vec3(aAt * .01 + uCorner + aSide.z * uRise.w * uRise.yz, aSide.z * (1. - uRise.w) * uRise.x);
  vUp = aSide.z; vRoof = aSide.w;
  vAlong = dot(aAt * .01, vec2(-aSide.y, aSide.x) / 127.);
  vLit = max(dot(aSide.xy / 127., normalize(uSunV.xy)), 0.);
  if (uRise.w < 0.) {
    // Sweep a folded profile along the traced wall. Pull both ends back so
    // adjoining faces keep separate returns, even around an inside corner.
    vec2 along = normalize(aSide.zw - aSide.xy), normal = vec2(along.y, -along.x);
    vec2 edge = gl_VertexID % 2 == 0 ? aSide.xy + along * 2. : aSide.zw - along * 2.;
    p = vec3(edge * .01 + uCorner + normal * aAt.x * uRise.x, aAt.y * uRise.x);
    vRoof = -1.; vUp = aAt.y; vAlong = aAt.x;
    vLit = max(dot(normal, normalize(uSunV.xy)), 0.);
  }
  vD = p.xy - uView.zw; gl_Position = lens(p); vW = gl_Position.w;
}`,map3dLight+`
uniform vec4 uRise; uniform vec3 uRoof, uWall; uniform float uLamps;
in vec2 vD; in float vW, vUp, vLit, vRoof, vAlong;
out vec4 ink;
void main() {
  if (uRise.w > 0.) { ink = vec4(0.); return; }
  // Decorative bays follow each wall in model space. Fade out before they can shimmer at a distance.
  vec2 bay = vec2(vAlong * 9., vUp * 3.);
  vec2 footprint = fwidth(bay);
  float detail = 1. - smoothstep(.14, .48, max(footprint.x, footprint.y));
  vec3 c = uRoof * (.86 + .001 * vRoof + .12 * uLamps);
  if (vRoof < 0.) {
    bool upper = vUp > .6;
    vec3 enamel = upper ? vec3(.44,.91,.86) : vec3(1.,.49,.4);
    float rim = smoothstep(.075, .118, vAlong);
    c = mix(uRoof, enamel, .54) * (.45 + .48 * vLit + .36 * rim);
    c += enamel * rim * (.22 + .86 * uLamps);
  } else if (vRoof < .5) {
    c = uWall * (.52 + .76 * vLit) * mix(.48, 1., vUp);
    if (detail > .0) {
      vec2 pane = 1. - smoothstep(vec2(.22,.14), vec2(.39,.34), abs(fract(bay) - .5));
      float warm = step(.69, fract(dot(floor(bay), vec2(.38197, .71828)))) * uLamps;
      c = mix(c, mix(c * .44, vec3(1., .71, .38), warm), detail * pane.x * pane.y * .82);
      c += detail * smoothstep(.89, .98, vUp) * uRoof * .38;
    }
  }
  ink = vec4(hazed(c, vD, vW), 1.);
}`],
wash:[map3dLens+`
uniform vec4 uBox;
out vec2 vD; out float vW;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 p = vec3(uBox.xy + q * uBox.z, uBox.w);
  vD = p.xy - uView.zw; gl_Position = lens(p); vW = gl_Position.w;
}`,map3dLight+`
uniform vec4 uInk;
in vec2 vD; in float vW;
out vec4 ink;
void main() { float a = uInk.a * exp(-max(vW / uLens.y - 1.6, 0.) * .4); ink = vec4(uInk.rgb * a, a); }`],
ribbon:[map3dLens+`
layout(location=0) in vec2 aFrom; layout(location=1) in vec2 aTo; layout(location=2) in vec2 aRun;   // length before this step and how many pixels a unit is
uniform float uWide;
out vec2 vAt, vD; out float vLen, vW, vRun;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1., along = aTo - aFrom;
  float len = max(length(along), 1e-5); along /= len;
  vec2 p = (aFrom + aTo) * .5 + along * q.x * (len * .5 + uWide) + vec2(-along.y, along.x) * q.y * uWide;
  vAt = vec2(q.x * (len * .5 + uWide), q.y * uWide); vLen = len * .5; vRun = aRun.x + len * .5;
  vD = p - uView.zw; gl_Position = lens(vec3(p, 0.)); vW = gl_Position.w;
}`,map3dLight+`
uniform float uWide; uniform vec3 uInkA, uInkB;
in vec2 vAt, vD; in float vLen, vW, vRun;
out vec4 ink;
void main() {
  float side = length(vec2(max(abs(vAt.x) - vLen, 0.), vAt.y)) / uWide, aa = fwidth(side) + .02;
  // Keep an opaque core on foreshortened routes. The blend spans one pixel across the edge.
  float body = 1. - smoothstep(max(.38, .62 - aa * .5), .62 + aa * .5, side), edge = 1. - smoothstep(1. - aa * 1.5, 1., side);
  // Arrow heads every few widths, pointing the way of travel.
  float beat = fract((vRun + vAt.x - abs(vAt.y) * .9) / (uWide * 7.)), head = smoothstep(.0, .06, beat) * (1. - smoothstep(.3, .36, beat));
  vec3 c = mix(mix(uInkA, uInkB, .5 + .5 * sin(vRun / (uWide * 40.))), vec3(1.), head * .75);
  float a = max(body, edge * .6);
  ink = vec4(mix(vec3(.05, .03, .07), hazed(c, vD, vW), body) * a, a);
}`],
sprite:[`
layout(location=0) in vec4 aBox; layout(location=1) in vec4 aCrop; layout(location=2) in vec4 aTint; layout(location=3) in float aAdd;
uniform vec2 uSize;
out vec2 vUv; out vec4 vTint; out float vAdd;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = (aBox.xy + q * aBox.zw) / uSize * 2. - 1.;
  vUv = mix(aCrop.xy, aCrop.zw, q); vTint = aTint; vAdd = aAdd;
  gl_Position = vec4(p.x, -p.y, 0., 1.);
}`,`
uniform sampler2D uTex;
in vec2 vUv; in vec4 vTint; in float vAdd;
out vec4 ink;
void main() { vec4 c = texture(uTex, vUv); ink = vec4(c.rgb * vTint.rgb, c.a) * vTint.a; ink.a *= 1. - vAdd; }`]
};
function map3dProgram(gl,name) {
const [vertex,fragment] = map3dShaders[name],program = gl.createProgram();
for (const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
const shader = gl.createShader(type);
gl.shaderSource(shader,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+text);
gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(name+': '+gl.getShaderInfoLog(shader));
}
gl.linkProgram(program);
if (!gl.getProgramParameter(program,gl.LINK_STATUS) && !gl.isContextLost()) throw Error(name+': '+gl.getProgramInfoLog(program));
const at = {};
for (let i = gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS) - 1;i >= 0;i--) {const {name:key} = gl.getActiveUniform(program,i);at[key] = gl.getUniformLocation(program,key);}
return {program,at};
}
function map3dCreate(view) {
const canvas = document.createElement('canvas');
canvas.id = 'map3d-canvas';canvas.setAttribute('aria-hidden','true');
map3d.step = map3dStartStep();map3d.pace = null;map3d.raised = map3d.smooth = 0;
const gl = canvas.getContext('webgl2',{alpha:false,depth:true,stencil:true,antialias:map3d.step > 1,powerPreference:'high-performance',preserveDrawingBuffer:false});
if (!gl) {map3d.supported = false;throw Error('No WebGL2 context');}
view.canvas.after(canvas);
canvas.addEventListener('webglcontextlost',event => {
event.preventDefault();
if (map3d.canvas !== canvas) return;
map3dForget();
map3d.settle = null;
if (discoveryView && (map3d.want || map3d.on)) {map3d.want = map3d.busy = false;map3dLeave(false,'The 3D view stopped, so the map is back in 2D.');}
});
Object.assign(map3d,{canvas,gl,tiles:new Map(),loading:0,uploads:[],bytes:0,dirty:false,style:'',treeKey:null,atlas:null,extra:0,
sharpExt:gl.getExtension('EXT_texture_filter_anisotropic'),programs:Object.fromEntries(Object.keys(map3dShaders).map(name => [name,map3dProgram(gl,name)]))});
map3d.empty = gl.createVertexArray();
map3d.noise = map3dNoise(gl);
map3d.spriteVao = gl.createVertexArray();map3d.spriteBuffer = gl.createBuffer();map3d.spriteData = new Float32Array(13 * 2048);
gl.bindVertexArray(map3d.spriteVao);gl.bindBuffer(gl.ARRAY_BUFFER,map3d.spriteBuffer);
for (const [slot,size,offset] of [[0,4,0],[1,4,16],[2,4,32],[3,1,48]]) {gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,size,gl.FLOAT,false,52,offset);gl.vertexAttribDivisor(slot,1);}
map3d.ribbonVao = gl.createVertexArray();map3d.ribbonBuffer = gl.createBuffer();
gl.bindVertexArray(map3d.ribbonVao);gl.bindBuffer(gl.ARRAY_BUFFER,map3d.ribbonBuffer);
for (const slot of [0,1,2]) {gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,2,gl.FLOAT,false,24,slot * 8);gl.vertexAttribDivisor(slot,1);}
gl.bindVertexArray(null);
gl.depthMask(false);
map3d.blocks = null;
}
function map3dNoise(gl) {
const n = 128,waves = [],slopes = new Float32Array(n * n * 2),pixels = new Uint8Array(n * n * 4);
let seed = 7;
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (let i = 0;i < 22;i++) {const fx = Math.round((random() - .5) * 18),fy = Math.round((random() - .5) * 18);waves.push([fx,fy,random() * 6.283,1 / Math.max(1.5,Math.hypot(fx,fy))]);}
let top = 0;
for (let y = 0;y < n;y++) for (let x = 0;x < n;x++) {
let sx = 0,sy = 0;
for (const [fx,fy,phase,height] of waves) {const s = Math.cos((x * fx + y * fy) * 2 * Math.PI / n + phase) * height;sx += s * fx;sy += s * fy;}
const at = (y * n + x) * 2;
slopes[at] = sx;slopes[at + 1] = sy;top = Math.max(top,Math.abs(sx),Math.abs(sy));
}
for (let i = 0;i < n * n;i++) {pixels[i * 4] = 127.5 + slopes[i * 2] / top * 127;pixels[i * 4 + 1] = 127.5 + slopes[i * 2 + 1] / top * 127;pixels[i * 4 + 3] = 255;}
const texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D,texture);
gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,n,n,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
gl.generateMipmap(gl.TEXTURE_2D);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
return texture;
}
function map3dEdges(gl) {
const {land,districts} = map3d.ground,groups = [land,...districts.map(d => d.rings)],ranges = [];
const total = groups.reduce((sum,rings) => sum + rings.reduce((n,ring) => n + ring.length / 2,0),0);
let low = Infinity,high = -Infinity;
for (const rings of groups) for (const ring of rings) for (const value of ring) {low = Math.min(low,value);high = Math.max(high,value);}
const start = Math.floor(low),whole = total > 0 && (high - start) * 100 < 65535;
const grid = whole ? [start,start,.01]:[0,0,1],put = whole ? value => Math.round((value - start) * 100):value => value;
const data = whole ? new Uint16Array(total * 36):new Float32Array(total * 36),size = data.BYTES_PER_ELEMENT;
let at = 0;
for (const rings of groups) {
const first = at;
for (const ring of rings) {
let x0 = Infinity,y0 = Infinity,x1 = -Infinity,y1 = -Infinity;
for (let i = 0;i < ring.length;i += 2) {x0 = Math.min(x0,ring[i]);x1 = Math.max(x1,ring[i]);y0 = Math.min(y0,ring[i + 1]);y1 = Math.max(y1,ring[i + 1]);}
for (let i = 0;i < ring.length;i += 2) {
const j = (i + 2) % ring.length,step = [ring[i],ring[i + 1],ring[j],ring[j + 1],(x0 + x1) / 2,(y0 + y1) / 2].map(put);
for (let corner = 0;corner < 6;corner++) data.set(step,(at * 6 + corner) * 6);
at++;
}
}
ranges.push([first,at - first]);
}
const buffer = gl.createBuffer(),vaos = ranges.map(([first]) => {
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
for (const slot of [0,1,2]) {gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,2,whole ? gl.UNSIGNED_SHORT:gl.FLOAT,false,6 * size,(first * 36 + slot * 2) * size);}
return vao;
});
gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.bindVertexArray(null);
return {grid,land:{vao:vaos[0],count:ranges[0][1] * 6},districts:districts.map((d,i) => ({name:d.name,vao:vaos[i + 1],count:ranges[i + 1][1] * 6}))};
}
let map3dBlockLoad = null;
const map3dBlockCorner = [192,192];
const map3dBlockMost = {blocks:20000,points:4096,corners:1200000};
function map3dBlockOk(block) {
if (!Array.isArray(block)) return false;
const [steps,roof,rings] = block,points = Array.isArray(steps) ? steps.length / 2:0;
if (!Number.isInteger(points) || points < 3 || points > map3dBlockMost.points || !steps.every(Number.isInteger)) return false;
if (!Array.isArray(roof) || !roof.length || roof.length % 3 || roof.length > points * 9 || !roof.every(i => Number.isInteger(i) && i >= 0 && i < points)) return false;
if (rings === undefined) return true;
if (!Array.isArray(rings) || !rings.length || rings.length > points / 3) return false;
let sum = 0;
for (const count of rings) {if (!Number.isInteger(count) || count < 3 || count > points) return false;sum += count;}
return sum === points;
}
function map3dBlockData() {
return map3dBlockLoad ||= fetch(ASSETS+'discovery/blocks.json').then(response => {if (!response.ok) throw Error('Blocks unavailable');return response.json();}).then(data => {
if (!Array.isArray(data?.blocks) || data.blocks.length > map3dBlockMost.blocks) throw Error('Blocks unreadable');
const blocks = data.blocks.filter(map3dBlockOk);
let corners = 0;
for (const [steps,roof] of blocks) corners += steps.length * 3 + roof.length;
if (!blocks.length || corners > map3dBlockMost.corners) throw Error('Blocks unreadable');
const bytes = new ArrayBuffer(corners * 8),place = new Uint16Array(bytes),side = new Int8Array(bytes),xs = [],ys = [];
let at = 0;
const put = (x,y,nx,ny,up,roof) => {place[at * 4] = x;place[at * 4 + 1] = y;side[at * 8 + 4] = nx;side[at * 8 + 5] = ny;side[at * 8 + 6] = up;side[at * 8 + 7] = roof;at++;};
for (const [steps,roof,rings] of blocks) {
let x = -map3dBlockCorner[0] * 100,y = -map3dBlockCorner[1] * 100;
xs.length = ys.length = 0;
for (let i = 0;i < steps.length;i += 2) {xs.push(x += steps[i]);ys.push(y += steps[i + 1]);}
const shade = 1 + Math.abs(xs[0] * 31 + ys[0]) % 126;
for (const i of roof) put(xs[i],ys[i],0,0,1,shade);
let first = 0;
for (const count of rings || [xs.length]) {
for (let i = 0;i < count;i++) {
const a = first + i,b = first + (i + 1) % count,dx = xs[b] - xs[a],dy = ys[b] - ys[a],len = Math.hypot(dx,dy) || 1,nx = Math.round(dy / len * 127),ny = Math.round(-dx / len * 127);
put(xs[a],ys[a],nx,ny,0,0);put(xs[b],ys[b],nx,ny,0,0);put(xs[a],ys[a],nx,ny,1,0);
put(xs[b],ys[b],nx,ny,0,0);put(xs[b],ys[b],nx,ny,1,0);put(xs[a],ys[a],nx,ny,1,0);
}
first += count;
}
}
return {bytes,corners,count:blocks.length};
}).catch(error => {map3dBlockLoad = null;throw error;});
}
function map3dBlocksWanted() {
const gl = map3d.gl;
if (!gl || map3d.blocks || map3d.blocksAsked === gl) return;
map3d.blocksAsked = gl;
map3dBlockData().then(({bytes,corners,count}) => {
if (map3d.gl !== gl || gl.isContextLost()) return;
const vao = gl.createVertexArray(),buffer = gl.createBuffer();
gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.UNSIGNED_SHORT,false,8,0);
gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.BYTE,false,8,4);
gl.bindVertexArray(null);
map3d.blocks = {vao,corners,count,bytes};
discoveryPaintSoon();
},() => {if (map3d.blocksAsked === gl) map3d.blocksAsked = null;});
}
function map3dBlockRise(cam,lean) {
const t = clamp(Math.log(discoveryView.zoom / map3dBlock.from) / Math.log(map3dBlock.whole / map3dBlock.from),0,1);
return t * t * (3 - 2 * t) * lean;
}
function map3dFronts(gl,blocks,cam,at,high) {
if (!blocks.trim) {
const grid = new Map(),xy = new Uint16Array(blocks.bytes),side = new Int8Array(blocks.bytes);
for (let i = 0;i < blocks.corners;) {
if (side[i * 8 + 7]) {i += 3;continue;}
const j = i * 4,x = xy[j],y = xy[j+1],u = xy[j+4],v = xy[j+5];
i += 6;
if ((u-x)**2 + (v-y)**2 < 18**2) continue;
const key = Math.floor((x+u)/800) + Math.floor((y+v)/800)*256;
if (!grid.has(key)) grid.set(key,[]);
grid.get(key).push(x,y,u,v);
}
const profile = [[0,.29],[.2,.29],[.2,.35],[-.004,.39],[-.004,.87],[.09,.9],[.09,.93],[.14,.93],[.14,.98],[0,1]];
const vao = gl.createVertexArray(),edges = gl.createBuffer(),limit = 1536;
gl.bindVertexArray(vao);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(profile.flatMap(p=>[...p,...p])),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
gl.bindBuffer(gl.ARRAY_BUFFER,edges);gl.bufferData(gl.ARRAY_BUFFER,limit * 8,gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.UNSIGNED_SHORT,false,8,0);gl.vertexAttribDivisor(1,1);
blocks.trim = {grid,vao,edges,batch:new Uint16Array(limit * 4),points:profile.length * 2};
}
const trim = blocks.trim,cx = Math.floor((cam.x-map3dBlockCorner[0])/4),cy = Math.floor((cam.y-map3dBlockCorner[1])/4);
const key = cx + cy*256;
if (trim.key !== key) {
trim.key = key;
let used = 0;
for (let r=0;r<=4;r++) for (let x=-r;x<=r;x++) for (let y=-r;y<=r;y++) {
if (Math.max(Math.abs(x),Math.abs(y)) !== r || used === trim.batch.length) continue;
const cell = trim.grid.get(key+x+y*256);
if (!cell) continue;
const n = Math.min(cell.length,trim.batch.length-used);
trim.batch.set(n===cell.length ? cell:cell.slice(0,n),used);used += n;
}
trim.count = used/4;
gl.bindBuffer(gl.ARRAY_BUFFER,trim.edges);
if (used) gl.bufferSubData(gl.ARRAY_BUFFER,0,trim.batch,0,used);
}
if (!trim.count) return;
gl.bindVertexArray(trim.vao);
gl.uniform4f(at.uRise,high,0,0,-1);
gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,trim.points,trim.count);
}
function map3dBlockPass(gl,cam,light) {
const blocks = map3d.blocks,rise = blocks ? map3dBlockRise(cam,light.lean):0,{mood} = light;
map3d.blocksShown = rise > .02;
if (!map3d.blocksShown) return;
const high = map3dBlock.high * rise,len = Math.hypot(mood.sun[0],mood.sun[1]) || 1,reach = high * map3dBlock.reach;
const at = map3dUse(gl,'block',cam,light);
gl.uniform1f(at.uLamps,mood.lamps);
gl.uniform2fv(at.uCorner,map3dBlockCorner);gl.uniform3fv(at.uRoof,mood.roof);gl.uniform3fv(at.uWall,mood.wall);
gl.bindVertexArray(blocks.vao);
if (light.grade.cast && mood.cast) {
gl.uniform4f(at.uRise,high,-mood.sun[0] / len * reach,-mood.sun[1] / len * reach,1);
gl.enable(gl.STENCIL_TEST);gl.stencilMask(4);gl.stencilFunc(gl.ALWAYS,4,4);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false);
gl.drawArrays(gl.TRIANGLES,0,blocks.corners);
gl.colorMask(true,true,true,true);
light.wash([.01,.02,.06,mood.cast * rise],4,4,0);
gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);
map3dUse(gl,'block',cam,light);
gl.bindVertexArray(blocks.vao);
}
gl.uniform4f(at.uRise,high,0,0,0);
gl.depthMask(true);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
gl.drawArrays(gl.TRIANGLES,0,blocks.corners);
if (map3d.fronts && cam.scale * high > 5) map3dFronts(gl,blocks,cam,at,high);
gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
}
const map3dTop = style => fieldVectorStyle(style) ? 6:style === 'gtadb-day' ? 4:5;
const map3dRoot = -2;
const map3dTileKey = (style,z,x,y) => style+'/'+z+'/'+x+'/'+y;
function map3dTileExists(style,z,x,y) {
if (style === 'day' || style === 'night' || style === 'street') {const [x0,y0,x1,y1] = openMapData.bounds[style === 'night' ? 'night':'day'][z];return x >= x0 && y >= y0 && x <= x1 && y <= y1;}
const size = 256 / 2 ** z,w = discoveryWorld;
return (x + 1) * size > w.x && x * size < w.x + w.w && (y + 1) * size > w.y && y * size < w.y + w.h;
}
async function map3dPicture(url,signal) {
const response = await fetch(url,{signal});
if (!response.ok) throw Error('Tile '+response.status);
return createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
}
function map3dBoard(z,x,y) {
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 1024;
const ctx = canvas.getContext('2d',{alpha:false}),fine = map3d.ratio >= 1.5 ? 2:1,scale = 4 * 2 ** z / fine,size = 256 / 2 ** z;
ctx.imageSmoothingQuality = 'high';
ctx.scale(fine,fine);
return {canvas,ctx,size,g:{scale,left:-x * size * scale,top:-y * size * scale,w:1024 / fine,h:1024 / fine}};
}
const map3dUsable = image => image?.complete && image.naturalWidth > 0;
function map3dDrawField(job,until) {
const {board,z} = job,{ctx,g} = board,w = discoveryWorld;
if (!job.cells) {
const overview = discoveryImage('overview.webp'),base = map3dUsable(overview) ? overview:window.leonidaAtlasOverview;
if (!base?.naturalWidth) return null;
ctx.fillStyle = fieldStyles[job.tile.style]?.inks['#10222c'] || '#10222c';ctx.fillRect(0,0,g.w,g.h);
ctx.drawImage(fieldStylePicture(base,job.tile.style),g.left + w.x * g.scale,g.top + w.y * g.scale,w.w * g.scale,w.h * g.scale);
job.cells = [];
const step = discoveryData.tile,x0 = job.x * board.size,y0 = job.y * board.size;
if (z >= 0) for (let x = Math.floor(x0 / step) * step;x < x0 + board.size;x += step) for (let y = Math.floor(y0 / step) * step;y < y0 + board.size;y += step)
if (discoveryTileSet.has(x+'-'+y)) job.cells.push([x,y]);
}
let waiting = false;
while (job.cells.length) {
const left = [];
for (const [x,y] of job.cells) {
if (performance.now() > until) {left.push([x,y]);continue;}
const name = x+'-'+y,drawn = paintFieldTile(ctx,name,x,y,discoveryData.tile,g,discoveryPaintSoon,false,job.tile.style);
if (drawn && !fieldGeometryCache.get(name)?.layers) {left.push([x,y]);waiting = true;}
}
const stuck = left.length === job.cells.length;
job.cells = left;
if (stuck || performance.now() > until) break;
}
job.waiting = waiting;
return job.cells.length ? null:board.canvas;
}
let map3dRoadSea = '';
async function map3dDrawRoads(tile,signal) {
const edition = fieldMapEditions.find(item => item.id === 'gtadb-day'),{canvas,ctx,g,size} = map3dBoard(tile.z,tile.x,tile.y),parts = [];
const unit = 2 ** edition.sourceLevel,[ox,oy] = edition.tileOrigin,jpg = 256 / unit,x0 = tile.x * size,y0 = tile.y * size;
parts.push([mapEditionFile(edition,'screen.webp'),ox * jpg,oy * jpg,edition.dimensions[0] / unit,edition.dimensions[1] / unit]);
const grid = (step,left,top,across,down,file) => {
for (let x = Math.max(0,Math.floor((x0 - left) / step));x < Math.min(across,(x0 + size - left) / step);x++)
for (let y = Math.max(0,Math.floor((y0 - top) / step));y < Math.min(down,(y0 + size - top) / step);y++) parts.push([mapEditionFile(edition,file(x,y)),left + x * step,top + y * step,step,step]);
};
if (tile.z > 0) grid(jpg,ox * jpg,oy * jpg,edition.dimensions[0] / 256,edition.dimensions[1] / 256,(x,y) => x+'-'+y+'.jpg');
if (tile.z > 2) {
const fine = edition.native,step = fine.tileSize / 2 ** fine.sourceLevel,left = fine.tileOrigin[0] * 256 / 2 ** fine.sourceLevel,top = fine.tileOrigin[1] * 256 / 2 ** fine.sourceLevel;
grid(step,left,top,Math.ceil(fine.dimensions[0] / fine.tileSize),Math.ceil(fine.dimensions[1] / fine.tileSize),(x,y) => 'native/'+x+'-'+y+'.webp');
}
const pictures = await Promise.allSettled(parts.map(([url]) => map3dPicture(url,signal)));
if (pictures[0].status !== 'fulfilled' && tile.z <= 0) throw Error('Road map unavailable');
if (pictures[0].status === 'fulfilled') map3dRoadSea ||= 'rgb('+map3dSea(pictures[0].value,2,2).map(value => Math.round(value * 255)).join()+')';
ctx.fillStyle = map3dRoadSea || '#10222c';ctx.fillRect(0,0,g.w,g.h);
pictures.forEach((result,i) => {
if (result.status !== 'fulfilled') return;
const [,x,y,w,h] = parts[i],picture = result.value,native = parts[i][0].includes('/native/');
ctx.drawImage(picture,g.left + x * g.scale,g.top + y * g.scale,(native ? picture.width / 64:w) * g.scale + .3,(native ? picture.height / 64:h) * g.scale + .3);
picture.close();
});
return canvas;
}
async function map3dDrawStreets(tile,signal) {
const picture = await map3dPicture(map3dRaster('day',tile),signal),{canvas,ctx,g} = map3dBoard(tile.z,tile.x,tile.y);
ctx.drawImage(picture,0,0,g.w,g.h);picture.close();
streetDetail(ctx,g);
return canvas;
}
const map3dRaster = (style,tile) => ASSETS+'discovery/raster/'+style+'/'+tile.z+'/'+[tile.z,tile.y,tile.x].join(',')+'.webp';
function map3dRequest(tile) {
tile.state = 'loading';tile.abort = new AbortController();map3d.loading++;
const gl = map3d.gl,signal = tile.abort.signal;
const load = tile.style === 'gtadb-day' ? map3dDrawRoads(tile,signal):tile.style === 'street' ? map3dDrawStreets(tile,signal):map3dPicture(map3dRaster(tile.style,tile),signal);
load.then(picture => {
if (map3d.gl !== gl) {picture.close?.();return;}
map3d.loading--;tile.state = 'here';map3d.uploads.push({tile,picture});discoveryPaintSoon();
},() => {
if (map3d.gl !== gl) return;
map3d.loading--;tile.state = '';tile.failed = !signal.aborted;
if (tile.failed) discoveryPaintSoon();
});
}
function map3dSharpness() {
const gl = map3d.gl,ext = map3d.sharpExt;
if (!ext) return;
const most = Math.min(map3dGrades[map3d.step].sharp,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
for (const tile of map3d.tiles.values()) if (tile.texture) {gl.bindTexture(gl.TEXTURE_2D,tile.texture);gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,most);}
}
function map3dUpload(tile,picture) {
const gl = map3d.gl,size = picture.width,ext = map3d.sharpExt;
tile.texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D,tile.texture);
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(size)) + 1,gl.RGBA8,size,picture.height);
gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,picture);
gl.generateMipmap(gl.TEXTURE_2D);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
if (ext) gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(map3dGrades[map3d.step].sharp,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
tile.bytes = size * picture.height * 4 * 4 / 3;map3d.bytes += tile.bytes;
if (tile.z === map3dRoot) tile.sea = map3dSea(picture);
tile.state = 'ready';tile.used = map3d.frames;
picture.close?.();
}
function map3dSea(picture,x = 214,y = 780) {
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 1;
const ctx = canvas.getContext('2d',{willReadFrequently:true});
ctx.drawImage(picture,x,y,6,6,0,0,1,1);
return [...ctx.getImageData(0,0,1,1).data.slice(0,3)].map(value => value / 255);
}
function map3dTile(style,z,x,y) {
const key = map3dTileKey(style,z,x,y);
let tile = map3d.tiles.get(key);
if (!tile) {tile = {key,style,z,x,y,state:'',used:0};map3d.tiles.set(key,tile);}
return tile;
}
async function map3dReady(view) {
const style = view.theme,gl = map3d.gl;
await Promise.all([map3dGroundData(),map3dFirst(style),document.fonts?.load('700 20px "Barlow Condensed"').catch(() => {})]);
if (map3d.gl === gl && gl && !map3d.edges) map3d.edges = map3dEdges(gl);
if (map3d.gl === gl && gl) map3dBlocksWanted();
}
function map3dFirst(style) {
const tile = map3dTile(style,map3dRoot,0,0),gl = map3d.gl;
return new Promise((resolve,reject) => {
const started = performance.now();
const look = () => {
if (map3d.gl !== gl) {resolve();return;}
if (tile.state === 'ready') {resolve();return;}
if (tile.failed || performance.now() - started > 15000) {reject(Error('First tile'));return;}
map3dWork([tile],performance.now() + 12);
setTimeout(look,16);
};
look();
});
}
function map3dWork(wanted,until) {
let sent = 0;
while (map3d.uploads.length && (!sent || performance.now() < until)) {const {tile,picture} = map3d.uploads.shift();map3dUpload(tile,picture);sent++;}
for (const tile of wanted) {
if (tile.state || tile.failed) continue;
if (fieldVectorStyle(tile.style)) continue;
if (tile.style === 'street' && typeof streetNetwork === 'undefined') {streetDetail(null,{});break;}
if (map3d.loading >= 6) break;
map3dRequest(tile);
}
if (map3d.job && (map3d.job.gl !== map3d.gl || (!wanted.includes(map3d.job.tile) && map3d.job.tile.z !== map3dRoot))) {map3d.job.tile.state = '';map3d.job = null;}
if (!map3d.job) {
const tile = wanted.find(item => fieldVectorStyle(item.style) && !item.state && !item.failed);
if (tile) {tile.state = 'drawing';map3d.job = {gl:map3d.gl,tile,z:tile.z,x:tile.x,y:tile.y,board:map3dBoard(tile.z,tile.x,tile.y),cells:null};}
}
if (map3d.job && (!sent || performance.now() < until)) {
const picture = map3dDrawField(map3d.job,Math.max(until,performance.now() + 2));
if (picture) {const {tile} = map3d.job;map3d.job = null;map3dUpload(tile,picture);sent++;}
}
return sent > 0 || map3d.uploads.length > 0 || (!!map3d.job && !map3d.job.waiting && !!map3d.job.cells);
}
function map3dGroundTiles(cam,style,detail) {
const out = [],top = map3dTop(style),eye = {x:cam.x - cam.sinb * cam.d * cam.sinp,y:cam.y + cam.cosb * cam.d * cam.sinp,z:cam.d * cam.cosp};
const visit = (z,x,y) => {
if (out.length > 90) return;
const size = 256 / 2 ** z,x0 = x * size,y0 = y * size;
if (!map3dTileExists(style,z,x,y)) return;
let left = 0,right = 0,above = 0,below = 0,near = 0;
for (let i = 0;i < 4;i++) {
const dx = x0 + (i & 1) * size - cam.x,dy = y0 + (i >> 1) * size - cam.y,r = dx * cam.cosb + dy * cam.sinb,u = dx * cam.sinb - dy * cam.cosb,w = cam.d + u * cam.sinp;
const sx = cam.cx * w + cam.f * r,sy = cam.cy * w - cam.f * u * cam.cosp;
if (sx < 0) left++;if (sx > cam.w * w) right++;if (sy < 0) above++;if (sy > cam.h * w + cam.f * cam.drop * 2) below++;if (w < cam.d * .02) near++;
}
if (left === 4 || right === 4 || above === 4 || below === 4 || near === 4) return;
const gap = Math.hypot(Math.max(x0 - eye.x,0,eye.x - x0 - size),Math.max(y0 - eye.y,0,eye.y - y0 - size),eye.z);
if (z < top && cam.f / gap * map3d.ratio * detail > 4.6 * 2 ** z) {for (let i = 0;i < 4;i++) visit(z + 1,x * 2 + (i & 1),y * 2 + (i >> 1));return;}
out.push({z,x,y,x0,y0,size,gap});
};
visit(map3dRoot,0,0);
return out;
}
function map3dResolve(list,style) {
const wanted = new Map(),draws = [];
for (const leaf of list) {
const own = map3dTile(style,leaf.z,leaf.x,leaf.y);
let held = null;
for (let up = 0;leaf.z - up >= map3dRoot;up++) {
const tile = map3d.tiles.get(map3dTileKey(style,leaf.z - up,leaf.x >> up,leaf.y >> up));
if (tile) tile.used = map3d.frames;
if (tile?.state === 'ready') {held = {tile,up};break;}
}
if (held) draws.push({leaf,...held});
if (own.state !== 'ready') {
if (!held || held.up > 2) {const up = Math.min(2,leaf.z - map3dRoot),tile = map3dTile(style,leaf.z - up,leaf.x >> up,leaf.y >> up);tile.used = map3d.frames;wanted.set(tile,leaf.gap - 1e5);}
wanted.set(own,leaf.gap + (leaf.z > 2 ? 1:0));
}
}
return {draws,wanted:[...wanted].sort((a,b) => a[1] - b[1]).map(([tile]) => tile)};
}
function map3dEvict(budget,wanted) {
for (const tile of map3d.tiles.values()) if (tile.state === 'loading' && !wanted.includes(tile) && tile.used < map3d.frames - 2 && tile.z !== map3dRoot) tile.abort.abort();
if (map3d.tiles.size > 700) for (const [key,tile] of map3d.tiles) if (!tile.state && tile.used < map3d.frames - 2) map3d.tiles.delete(key);
if (map3d.bytes <= budget) return;
const old = [...map3d.tiles.values()].filter(tile => tile.state === 'ready' && tile.used < map3d.frames && !(tile.z === map3dRoot && tile.style === map3d.style)).sort((a,b) => a.used - b.used || b.z - a.z);
for (const tile of old) {
if (map3d.bytes <= budget) break;
map3d.gl.deleteTexture(tile.texture);map3d.bytes -= tile.bytes;map3d.tiles.delete(tile.key);
}
}
function map3dTree(rows,found) {
let nodes = [];
const spots = new Map();
for (const row of rows) {
const key = Math.round(row.x * 16)+','+Math.round(row.y * 16);
const spot = spots.get(key);
if (spot) {spot.rows.push(row);spot.n++;spot.done += found.has(row.id);}
else spots.set(key,{x:row.x,y:row.y,n:1,done:+found.has(row.id),reach:0,rows:[row],kids:null,gap:0});
}
nodes = [...spots.values()];
for (let gap = .125;gap < 300 && nodes.length > 1;gap *= 2) {
const cells = new Map(),key = (x,y) => Math.floor(x / gap) * 65536 + Math.floor(y / gap);
for (const node of nodes) {const k = key(node.x,node.y),cell = cells.get(k);if (cell) cell.push(node);else cells.set(k,[node]);node.taken = false;}
const next = [];
for (const node of nodes) {
if (node.taken) continue;
node.taken = true;
const near = [node],home = key(node.x,node.y);
for (let i = -1;i <= 1;i++) for (let j = -1;j <= 1;j++) for (const other of cells.get(home + i * 65536 + j) || [])
if (!other.taken && (other.x - node.x) ** 2 + (other.y - node.y) ** 2 < gap * gap) {other.taken = true;near.push(other);}
if (near.length === 1) {next.push(node);continue;}
const n = near.reduce((sum,item) => sum + item.n,0),x = near.reduce((sum,item) => sum + item.x * item.n,0) / n,y = near.reduce((sum,item) => sum + item.y * item.n,0) / n;
next.push({x,y,n,done:near.reduce((sum,item) => sum + item.done,0),reach:Math.max(...near.map(item => Math.hypot(item.x - x,item.y - y) + item.reach)),rows:null,kids:near,gap});
}
nodes = next;
}
return nodes;
}
const map3dNodeRows = node => node.rows || (node.rows = node.kids.flatMap(map3dNodeRows));
function map3dGroups(cam,nodes) {
const out = [],room = 44 + 20 * cam.sinp;
const visit = node => {
const [sx,sy,depth] = map3dProject(cam,node.x,node.y),unit = cam.f / Math.max(depth,cam.d * .05);
const inside = depth > cam.d * .06,spread = node.reach * unit * 1.6 + 70;
if (depth + node.reach < cam.d * .06 || depth - node.reach > cam.d * 6.5) return;
if (inside && depth > node.reach * 1.5 && (sx < -spread || sx > cam.w + spread || sy < -spread || sy > cam.h + spread)) return;
const squeeze = 1 - .5 * clamp((depth / cam.d - 1.6) / 1.5,0,1) * cam.sinp;
if (node.kids && (!inside || node.gap * unit * squeeze > room)) {for (const kid of node.kids) visit(kid);return;}
if (inside && sx > -40 && sx < cam.w + 40 && sy > -20 && sy < cam.h + 90) out.push({node,sx,sy,depth});
};
for (const node of nodes) visit(node);
return out.sort((a,b) => b.depth - a.depth);
}
const map3dSheet = 2048;
function map3dSpriteReset() {
const gl = map3d.gl;
if (map3d.atlas) gl.deleteTexture(map3d.atlas.texture);
const texture = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D,texture);
gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,map3dSheet,map3dSheet);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
map3d.atlas = {texture,at:new Map(),x:1,y:1,row:0,full:false,canvas:document.createElement('canvas')};
map3d.atlas.ctx = map3d.atlas.canvas.getContext('2d',{willReadFrequently:true});
}
function map3dSprite(key,w,h,draw,scale = Math.max(1,map3d.ratio)) {
const atlas = map3d.atlas,known = atlas.at.get(key);
if (known) return known;
const pw = Math.ceil(w * scale),ph = Math.ceil(h * scale),gl = map3d.gl;
if (atlas.x + pw + 2 > map3dSheet) {atlas.x = 1;atlas.y += atlas.row + 2;atlas.row = 0;}
if (atlas.y + ph + 2 > map3dSheet) {atlas.full = true;return null;}
atlas.canvas.width = pw;atlas.canvas.height = ph;
atlas.ctx.setTransform(scale,0,0,scale,0,0);
draw(atlas.ctx,w,h);
gl.bindTexture(gl.TEXTURE_2D,atlas.texture);
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
gl.texSubImage2D(gl.TEXTURE_2D,0,atlas.x,atlas.y,gl.RGBA,gl.UNSIGNED_BYTE,atlas.canvas);
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
const sprite = {w,h,u0:atlas.x / map3dSheet,v0:atlas.y / map3dSheet,u1:(atlas.x + pw) / map3dSheet,v1:(atlas.y + ph) / map3dSheet};
atlas.x += pw + 2;atlas.row = Math.max(atlas.row,ph);
atlas.at.set(key,sprite);
return sprite;
}
const map3dWhite = [1,1,1];
function map3dPut(sprite,x,y,w,h,tint = map3dWhite,alpha = 1,add = 0) {
if (!sprite || alpha <= .01) return;
if ((map3d.spriteCount + 1) * 13 > map3d.spriteData.length) {const more = new Float32Array(map3d.spriteData.length * 2);more.set(map3d.spriteData);map3d.spriteData = more;}
const d = map3d.spriteData;
let i = map3d.spriteCount++ * 13;
d[i++] = x;d[i++] = y;d[i++] = w;d[i++] = h;d[i++] = sprite.u0;d[i++] = sprite.v0;d[i++] = sprite.u1;d[i++] = sprite.v1;
d[i++] = tint[0];d[i++] = tint[1];d[i++] = tint[2];d[i++] = alpha;d[i] = add;
}
const map3dDot = () => map3dSprite('solid',8,8,ctx => {ctx.fillStyle = '#fff';ctx.fillRect(0,0,8,8);});
const map3dGlowSprite = () => map3dSprite('glow',96,96,ctx => {
const g = ctx.createRadialGradient(48,48,0,48,48,48);
for (const [at,a] of [[0,1],[.18,.62],[.42,.22],[.72,.05],[1,0]]) g.addColorStop(at,'rgba(255,255,255,'+a+')');
ctx.fillStyle = g;ctx.fillRect(0,0,96,96);
},1);
const map3dBeamSprite = () => map3dSprite('beam',64,256,ctx => {
const image = ctx.createImageData(64,256);
for (let y = 0;y < 256;y++) for (let x = 0;x < 64;x++) {
const s = Math.abs(x - 31.5) / 32,a = (Math.exp(-s * s * 60) * .9 + Math.exp(-s * s * 7) * .3) * (y / 255) ** 1.5 * (1 - s),i = (y * 64 + x) * 4;
image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;image.data[i + 3] = Math.min(1,a) * 255;
}
ctx.putImageData(image,0,0);
},1);
const map3dRingSprite = () => map3dSprite('ring',72,72,ctx => {
ctx.lineWidth = 3;ctx.strokeStyle = '#fff';ctx.beginPath();ctx.arc(36,36,29,0,7);ctx.stroke();
ctx.lineWidth = 1.2;ctx.globalAlpha = .6;ctx.beginPath();ctx.arc(36,36,34,0,7);ctx.stroke();
});
const map3dGroupInks = {Collectibles:'#ffbf52',Activities:'#4fe3d2',Crime:'#ff6479',Places:'#ffe0bd',Other:'#c9a0ff'};
const map3dInkHex = row => map3dGroupInks[discoveryData.kinds[row.kind]?.[1]] || '#ffbf52';
const map3dInks = new Map();
function map3dInk(row) {
if (!map3dInks.has(row.kind)) map3dInks.set(row.kind,map3dHex(map3dInkHex(row)));
return map3dInks.get(row.kind);
}
function map3dPin(row,done) {
const held = discoveryHeld(row),paint = held ? map3dGroupInks.Other:map3dInkHex(row);
const key = row.id.replace(/-\d+$/,''),image = !held && discoveryIconNames.has(key) ? discoveryImage('icons/pins/'+key+'.webp'):null,ready = map3dUsable(image);
return map3dSprite('pin:'+(ready ? key:'plain:'+paint)+(done ? ':done':''),42,48,ctx => {
if (ready) {
if (done) ctx.filter = 'saturate(.25) brightness(.72)';
ctx.drawImage(image,0,0,42,48);
ctx.filter = 'none';
} else {
const tint = done ? '#acabb8':paint;
ctx.fillStyle = tint;ctx.strokeStyle = '#150f20';ctx.lineWidth = 2.5;
ctx.beginPath();ctx.moveTo(21,45);ctx.bezierCurveTo(18,39,7,31,7,21);
ctx.arc(21,21,14,Math.PI,2 * Math.PI);ctx.bezierCurveTo(35,31,24,39,21,45);ctx.closePath();ctx.fill();ctx.stroke();
ctx.fillStyle = '#191729';ctx.beginPath();ctx.arc(21,21,11,0,7);ctx.fill();
ctx.fillStyle = tint;
if (paint === map3dGroupInks.Places) {
ctx.fillRect(14,20,4,7);ctx.fillRect(19,14,4,13);ctx.fillRect(24,18,4,9);
} else {ctx.beginPath();ctx.arc(21,21,5,0,7);ctx.fill();}
}
if (done) {
ctx.fillStyle = '#8ff0cf';ctx.strokeStyle = '#10231f';ctx.lineWidth = 2;ctx.beginPath();ctx.arc(34,9,7,0,7);ctx.fill();ctx.stroke();
ctx.lineWidth = 2.2;ctx.lineCap = 'round';ctx.lineJoin = 'round';ctx.beginPath();ctx.moveTo(30.800,9.200);ctx.lineTo(33.200,11.600);ctx.lineTo(37.400,6.800);ctx.stroke();
}
});
}
function map3dCount(n,done) {
const text = n > 999 ? Math.floor(n / 1000)+'k+':String(n),share = done === n ? 12:Math.min(11,Math.ceil(done / n * 12)),size = n > 99 ? 44:n > 9 ? 38:33;
return map3dSprite('count:'+text+':'+share+':'+size,size,size,ctx => {
const c = size / 2,r = c - 3.500,g = ctx.createLinearGradient(0,0,size,size);
g.addColorStop(0,'#ff7ab0');g.addColorStop(1,'#ffb86b');
ctx.fillStyle = '#17101fF2';ctx.beginPath();ctx.arc(c,c,c - 1,0,7);ctx.fill();
ctx.lineWidth = 3;ctx.strokeStyle = g;ctx.beginPath();ctx.arc(c,c,r,0,7);ctx.stroke();
if (share) {ctx.strokeStyle = '#7df0d0';ctx.beginPath();ctx.arc(c,c,r,-Math.PI / 2,-Math.PI / 2 + share / 12 * Math.PI * 2);ctx.stroke();}
ctx.fillStyle = '#fff6ea';ctx.textAlign = 'center';ctx.textBaseline = 'middle';
ctx.font = '700 '+(n > 99 ? 14:14.500)+'px Inter,system-ui,sans-serif';ctx.fillText(text,c,c + .800);
});
}
const map3dStop = n => map3dSprite('stop:'+n,30,30,ctx => {
ctx.fillStyle = '#ffb477';ctx.strokeStyle = '#1b1220';ctx.lineWidth = 2.5;ctx.beginPath();ctx.arc(15,15,12.5,0,7);ctx.fill();ctx.stroke();
ctx.fillStyle = '#1b1220';ctx.font = '800 13px Inter,system-ui,sans-serif';ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.fillText(String(n),15,15.800);
});
let map3dRuler = null;
function map3dText(kind,text,more = '') {
const fonts = {district:'700 21px "Barlow Condensed",Impact,sans-serif',route:'700 11px Inter,system-ui,sans-serif',place:'600 12.500px Inter,system-ui,sans-serif',mark:'700 13px Inter,system-ui,sans-serif'};
const font = fonts[kind],known = map3d.atlas.at.get(kind+':'+text+more);
if (known) return known;
map3dRuler ||= document.createElement('canvas').getContext('2d');
map3dRuler.font = font;map3dRuler.letterSpacing = kind === 'district' ? '3px':'0px';
let width = map3dRuler.measureText(text).width;
if (more) {map3dRuler.font = '600 12px Inter,system-ui,sans-serif';map3dRuler.letterSpacing = '0px';width = Math.max(width,map3dRuler.measureText(more).width);}
return map3dSprite(kind+':'+text+more,Math.ceil(width) + 14,(kind === 'district' ? 32:22) + (more ? 15:0),(ctx,w,h) => {
const y = more ? 16:h / 2;
ctx.font = font;ctx.letterSpacing = kind === 'district' ? '3px':'0px';ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.lineJoin = 'round';
if (kind === 'route') {ctx.fillStyle = '#1b2a30ee';ctx.strokeStyle = '#e5c690';ctx.lineWidth = 1.2;ctx.beginPath();ctx.roundRect(2,2.500,w - 4,h - 5,4);ctx.fill();ctx.stroke();ctx.fillStyle = '#ffdfab';ctx.fillText(text,w / 2,y + .500);return;}
ctx.strokeStyle = '#120c19';ctx.lineWidth = kind === 'district' ? 5:3.500;ctx.globalAlpha = .86;ctx.strokeText(text,w / 2,y);ctx.globalAlpha = 1;
ctx.fillStyle = kind === 'district' ? '#fff3e2':kind === 'mark' ? '#a8ffe6':'#e9efe6';ctx.fillText(text,w / 2,y);
if (more) {ctx.font = '600 12px Inter,system-ui,sans-serif';ctx.letterSpacing = '0px';ctx.lineWidth = 3.500;ctx.strokeText(more,w / 2,y + 20);ctx.fillStyle = '#a5f5dd';ctx.fillText(more,w / 2,y + 20);}
});
}
function map3dCard(row) {
map3d.cards ||= new Map();
let image = map3d.cards.get(row.id);
if (discoveryThumbOk(row) && !image) {
image = new Image();image.decoding = 'async';
image.onload = () => {if (map3dLive()) discoveryPaintSoon();};
image.src = discoveryCaptureBase+encodeURIComponent(row.shot);
map3d.cards.set(row.id,image);
if (map3d.cards.size > 24) map3d.cards.delete(map3d.cards.keys().next().value);
}
const photo = discoveryThumbOk(row) && map3dUsable(image),w = photo ? 168:0,font = '700 13px Inter,system-ui,sans-serif';
map3dRuler ||= document.createElement('canvas').getContext('2d');
map3dRuler.font = font;map3dRuler.letterSpacing = '0px';
let name = discoveryName(row);
const most = photo ? w - 20:220;
while (name.length > 4 && map3dRuler.measureText(name).width > most) name = name.slice(0,-2).trimEnd().replace(/…?$/,'')+'…';
const width = photo ? w:Math.ceil(map3dRuler.measureText(name).width) + 24,height = photo ? 128:30;
return map3dSprite('card:'+row.id+(discoveryLater(row) ? ':later':'')+(photo ? ':photo':''),width,height,ctx => {
ctx.fillStyle = '#17101f';ctx.beginPath();ctx.roundRect(0,0,width,height,photo ? 12:10);ctx.fill();
if (photo) {
ctx.save();ctx.beginPath();ctx.roundRect(3,3,width - 6,98,[10,10,4,4]);ctx.clip();
const s = Math.max((width - 6) / image.naturalWidth,98 / image.naturalHeight),iw = image.naturalWidth * s,ih = image.naturalHeight * s;
ctx.imageSmoothingQuality = 'high';ctx.drawImage(image,width / 2 - iw / 2,52 - ih / 2,iw,ih);ctx.restore();
}
const edge = ctx.createLinearGradient(0,0,width,height);
edge.addColorStop(0,'#ff7ab0');edge.addColorStop(1,'#ffb86b');
ctx.strokeStyle = edge;ctx.lineWidth = 2;ctx.beginPath();ctx.roundRect(1,1,width - 2,height - 2,photo ? 12:10);ctx.stroke();
ctx.font = font;ctx.fillStyle = '#fff6ea';ctx.textAlign = 'center';ctx.textBaseline = 'middle';ctx.fillText(name,width / 2,photo ? 114.500:15.500);
});
}
const map3dMoods = {
dusk:{zenith:'#0d1626',horizon:'#6c7c92',glow:'#ffe2bd',az:-50,el:14,gain:[1.36,1.36,1.38,.05],shade:[.0,.0,.03,.08],tone:0,bank:'#8d897c',rim:'#ece6d6',rimFade:.8,wet:[.16,.34],stars:.12,beam:'#ffb27a',dim:1,lamps:.18,roof:'#beb7a3',wall:'#8f8672',cast:.38},
field:{zenith:'#0b1020',horizon:'#8a4560',glow:'#ff9a62',az:-26,el:3,gain:[1.5,1.42,1.36,.10],shade:[.02,.0,.05,.10],tone:0,bank:'#b98a6c',rim:'#ffd0a0',rimFade:.85,wet:[.16,.34],stars:.35,beam:'#ffb27a',dim:1,lamps:.35,roof:'#b09a86',wall:'#c08a66',cast:.4},
night:{zenith:'#04060f',horizon:'#371a52',glow:'#d63c9c',az:-26,el:2,gain:[.95,.92,1.2,.8],shade:[.02,.0,.06,.0],tone:.25,bank:'#4a3d74',rim:'#b9a0ff',rimFade:.8,wet:[.12,.26],stars:1,beam:'#ff86c8',dim:1,lamps:1,roof:'#33285e',wall:'#6d54b8',cast:.3},
afterglow:{zenith:'#070818',horizon:'#8a3a5e',glow:'#ff8a5c',az:-26,el:2,gain:[1.02,.92,1.14,.7],shade:[.05,.0,.06,.0],tone:.25,bank:'#5a3d6c',rim:'#ffb9a0',rimFade:.85,wet:[.12,.26],stars:.45,beam:'#ff9a8a',dim:1,lamps:.85,roof:'#3b2a5a',wall:'#a0527a',cast:.3},
day:{zenith:'#2c7fc8',horizon:'#cfe7f3',glow:'#fff0c8',az:130,el:42,gain:[.97,.97,.95,0],shade:[.0,.0,.02,.10],tone:.7,bank:'#c9a877',rim:'#fffdf2',rimFade:.8,wet:[.45,.75],stars:0,beam:'#ff5d9a',dim:.9,lamps:0,roof:'#f4f0f8',wall:'#c9bcd9',cast:.3},
sunset:{zenith:'#45307c',horizon:'#f08a66',glow:'#ffb866',az:-26,el:4,gain:[1.02,.78,.66,0],shade:[.12,.02,.20,.10],tone:2.6,bank:'#9a5a44',rim:'#ffe2ae',rimFade:1,wet:[.45,.75],stars:.15,beam:'#fff0c0',dim:.95,lamps:.45,roof:'#f0c2a4',wall:'#e79a6a',cast:.4},
};
function map3dMood(style) {
const late = map3d.sunset,name = style === 'night' || style === 'neon' ? late ? 'afterglow':'night':style === 'field' || style === 'street' ? late ? 'field':'dusk':late ? 'sunset':'day',m = map3dMoods[name];
if (!m.sun) {
const az = m.az * map3dTurn,el = m.el * map3dTurn;
for (const key of ['zenith','horizon','glow','bank','rim','beam','roof','wall']) m[key] = map3dHex(m[key]);
m.sun = [Math.sin(az) * Math.cos(el),-Math.cos(az) * Math.cos(el),Math.sin(el)];
}
return m;
}
function map3dPaint() {
if (!map3dLive() || !map3d.gl) return false;
const v = discoveryView,gl = map3d.gl,cam = map3dCamera();
if (!cam || gl.isContextLost()) return !cam;
const now = performance.now(),grade = map3dGrades[map3d.step];
const ratio = Math.min(window.devicePixelRatio || 1,grade.ratio,Math.sqrt(grade.pixels / Math.max(1,cam.w * cam.h)));
const width = Math.max(1,Math.round(cam.w * ratio)),height = Math.max(1,Math.round(cam.h * ratio));
if (map3d.canvas.width !== width || map3d.canvas.height !== height) {map3d.canvas.width = width;map3d.canvas.height = height;}
if (!map3d.atlas || Math.abs((map3d.ratio || 0) - ratio) > .01 || map3d.atlas.full) {map3d.ratio = ratio;map3dSpriteReset();}
map3d.frames++;
const pose = [cam.x,cam.y,cam.d,map3d.pitch,map3d.bearing].join(),moved = pose !== map3d.pose,since = now - (map3d.last || 0);
if (moved && since < 120) map3d.clock += since / 1000;
map3d.pose = pose;map3d.last = now;
if (moved) map3dPaceWatch(now);
if (v.theme !== map3d.style) {
const first = map3dTile(v.theme,map3dRoot,0,0);
if (first.state === 'ready' || !map3d.style) {map3d.style = v.theme;map3d.extra = 0;}
}
const style = map3d.style,budget = grade.bytes,list = map3dGroundTiles(cam,style,grade.detail * .5 ** map3d.extra);
const {draws,wanted} = map3dResolve(list,style);
if (v.theme !== style) wanted.unshift(map3dTile(v.theme,map3dRoot,0,0));
const more = map3dWork(wanted,now + (moved ? 5:12));
map3dEvict(budget,wanted);
if (map3d.bytes > budget * 1.15 && map3d.extra < 2) map3d.extra += .25;
const mood = map3dMood(style),root = map3d.tiles.get(map3dTileKey(style,map3dRoot,0,0)),sea = root?.sea || map3dHex('#10222c');
const light = {mood,sea,draws,grade,ratio,style};
map3dGroundPass(gl,cam,light);
map3dBlockPass(gl,cam,light);
map3dStanding(gl,cam,mood,style);
gl.bindVertexArray(null);
if (map3d.canvas.dataset.frame !== 'yes') map3d.canvas.dataset.frame = 'yes';
if (more || v.theme !== map3d.style && map3dTile(v.theme,map3dRoot,0,0).state === 'ready') discoveryPaintSoon();
map3dNotes(cam);
return true;
}
function map3dPaceWatch(drawn) {
if (map3d.quality !== 'auto' || document.hidden) {map3d.pace = null;return;}
const pace = map3d.pace ||= {skip:6,gaps:[],waiting:false};
if (pace.waiting) return;
pace.waiting = true;
requestAnimationFrame(() => {if (map3d.pace === pace && map3d.gl) {pace.waiting = false;map3dPaceCheck(pace,performance.now() - drawn);}});
}
function map3dPaceCheck(pace,gap) {
if (pace.skip > 0) {pace.skip -= gap > 250 ? 3:1;return;}
pace.gaps.push(gap);
const count = pace.gaps.length;
if (count < 30 && (count < 4 || pace.gaps.reduce((sum,one) => sum + one,0) < 2000)) return;
const middle = pace.gaps.sort((a,b) => a - b)[(count - 1) >> 1],crawl = middle > 250;
pace.gaps = [];
map3d.smooth = middle < 18.5 ? (map3d.smooth || 0) + 1:0;
if (crawl && map3d.step === 0) map3dOfferFlat();
const to = crawl ? 0:middle > 26 && map3d.step > 0 ? map3d.step - 1:map3d.smooth > 5 && map3d.step < map3dStartStep() && map3d.raised < 2 ? map3d.step + 1:map3d.step;
if (to === map3d.step) return;
if (to > map3d.step) map3d.raised++;
map3d.step = to;map3d.smooth = 0;map3d.pace = null;
map3dSharpness();
}
function map3dOfferFlat() {
if (map3d.offered || !map3d.want || map3d.tour || !map3dLive()) return;
map3d.offered = true;
notifyUser('3D is slow on this device. The flat map is quicker.',() => {if (map3d.want) map3dLeave(false);},'Use the flat map',12000);
map3d.flatAction=toast.querySelector('button').onclick;
}
function map3dUse(gl,name,cam,light) {
const {program,at} = map3d.programs[name],{mood,sea,grade,style} = light;
gl.useProgram(program);
gl.uniform4f(at.uRot,cam.cosb,cam.sinb,cam.cosp,cam.sinp);
gl.uniform4f(at.uLens,cam.f,cam.d,cam.cx,cam.cy);
gl.uniform4f(at.uView,cam.w,cam.h,cam.x,cam.y);
if (at.uZenith) {gl.uniform3fv(at.uZenith,mood.zenith);gl.uniform3fv(at.uHorizon,mood.horizon);}
if (at.uGlow) gl.uniform3fv(at.uGlow,mood.glow);
if (at.uSun) gl.uniform3fv(at.uSun,mood.sun);
if (at.uSunV) gl.uniform3fv(at.uSunV,mood.sun);
if (at.uOcean) gl.uniform3fv(at.uOcean,sea);
if (at.uAir) gl.uniform4f(at.uAir,light.lean,grade.haze,grade.water,mood.stars);
if (at.uNoise) {
const size = Math.log2(cam.d * .34),low = 2 ** Math.floor(size),high = low * 2,wrap = (value,by) => {const n = value / by;return n - Math.floor(n);};
gl.uniform4f(at.uWave,low,high,size - Math.floor(size),map3d.clock % 1000);
gl.uniform4f(at.uDrift,wrap(cam.x,low * 10) * 10,wrap(cam.y,low * 10) * 10,wrap(cam.x,high * 10) * 10,wrap(cam.y,high * 10) * 10);
gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,map3d.noise);gl.uniform1i(at.uNoise,1);gl.activeTexture(gl.TEXTURE0);
}
if (at.uOpen) gl.uniform3fv(at.uOpen,map3dSeaLight(sea,mood,light.lean));
if (at.uDrop) gl.uniform1f(at.uDrop,cam.drop);
if (at.uRatio) gl.uniform1f(at.uRatio,light.ratio);
return at;
}
function map3dSeaLight(sea,mood,lean) {
const light = sea[0] * .3 + sea[1] * .59 + sea[2] * .11;
return sea.map((c,i) => {
let lit = c * mood.gain[i];
lit = map3dMix(lit,lit * lit * (3 - 2 * lit),mood.shade[3]) + mood.shade[i] * (1 - light) * .5 + mood.glow[i] * light ** 1.6 * mood.gain[3];
return map3dMix(c,lit,lean);
});
}
function map3dGroundPass(gl,cam,light) {
const {mood,draws} = light,land = map3d.edges?.land;
light.lean = Math.min(1,map3d.pitch / (22 * map3dTurn));light.lean *= light.lean * (3 - 2 * light.lean);
gl.viewport(0,0,map3d.canvas.width,map3d.canvas.height);
gl.disable(gl.BLEND);gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);
gl.bindVertexArray(map3d.empty);
map3dUse(gl,'sky',cam,light);
gl.drawArrays(gl.TRIANGLES,0,3);
const sheet = wet => {
const at = map3dUse(gl,'tile',cam,light);
gl.uniform4fv(at.uGain,mood.gain);gl.uniform4fv(at.uShade,mood.shade);
gl.uniform4f(at.uWet,wet ? 1:0,mood.wet[0],mood.wet[1],mood.tone);gl.uniform1i(at.uTex,0);
gl.bindVertexArray(map3d.empty);
for (const {leaf,tile,up} of draws) {
const part = 1 / 2 ** up;
gl.bindTexture(gl.TEXTURE_2D,tile.texture);
gl.uniform4f(at.uBox,leaf.x0,leaf.y0,leaf.size,wet ? -cam.drop:0);
gl.uniform4f(at.uCrop,(leaf.x - tile.x * 2 ** up) * part,(leaf.y - tile.y * 2 ** up) * part,part,0);
gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
}
};
sheet(true);
const fan = (edge,bit,move) => {
const at = map3dUse(gl,'edge',cam,light);
gl.uniform1i(at.uPart,0);gl.uniform3fv(at.uMove,move);gl.uniform3fv(at.uGrid,map3d.edges.grid);
gl.enable(gl.STENCIL_TEST);gl.stencilMask(bit);gl.stencilFunc(gl.ALWAYS,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.INVERT);gl.colorMask(false,false,false,false);
gl.bindVertexArray(edge.vao);gl.drawArrays(gl.TRIANGLES,0,edge.count);
gl.colorMask(true,true,true,true);
};
const wash = (ink,bits,clear,z) => {
const at = map3dUse(gl,'wash',cam,light);
gl.uniform4f(at.uBox,0,0,1024,z);gl.uniform4fv(at.uInk,ink);
gl.stencilMask(clear);gl.stencilFunc(gl.EQUAL,bits,bits);gl.stencilOp(gl.KEEP,gl.KEEP,gl.ZERO);
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
gl.bindVertexArray(map3d.empty);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.BLEND);
};
light.fan = fan;light.wash = wash;
if (!land || cam.sinp < .01 || !cam.edge) return map3dOverlays(gl,cam,light);
if (light.grade.water) {
const reach = cam.drop * 1.5,len = Math.hypot(mood.sun[0],mood.sun[1]);
fan(land,4,[-mood.sun[0] / len * reach,-mood.sun[1] / len * reach,-cam.drop]);
wash([.01,.02,.06,.42 * light.lean * cam.edge],4,4,-cam.drop);
gl.disable(gl.STENCIL_TEST);
}
const edge = part => {
const at = map3dUse(gl,'edge',cam,light);
gl.uniform1i(at.uPart,part);gl.uniform3fv(at.uGrid,map3d.edges.grid);gl.uniform3fv(at.uBank,mood.bank);gl.uniform3fv(at.uRim,mood.rim);gl.uniform1f(at.uFade,mood.rimFade * light.lean * cam.edge);
gl.bindVertexArray(land.vao);
};
gl.disable(gl.STENCIL_TEST);
edge(1);gl.drawArrays(gl.TRIANGLES,0,land.count);
fan(land,1,[0,0,0]);
light.landed = true;
gl.stencilMask(0);gl.stencilFunc(gl.EQUAL,1,1);
sheet(false);
gl.disable(gl.STENCIL_TEST);
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
edge(2);gl.drawArrays(gl.LINES,0,land.count);
gl.disable(gl.BLEND);
map3dOverlays(gl,cam,light);
}
function map3dOverlays(gl,cam,light) {
const v = discoveryView,shares = v.shade && map3d.edges && mapExploration();
if (shares) {
for (const district of map3d.edges.districts) {
const entry = shares.find(item => item.name === district.name);
if (!entry) continue;
light.fan(district,2,[0,0,0]);
light.wash([...mapShadeInk(entry.found / entry.total).map(c => c / 255),.46],light.landed ? 3:2,2,0);
}
gl.disable(gl.STENCIL_TEST);
}
const trail = discoveryTrailRows(v);
if (trail.line.length < 2) return;
const data = new Float32Array((trail.line.length - 1) * 6);
let run = 0;
for (let i = 1;i < trail.line.length;i++) {const a = trail.line[i - 1],b = trail.line[i];data.set([a.x,a.y,b.x,b.y,run,0],(i - 1) * 6);run += Math.hypot(b.x - a.x,b.y - a.y);}
const at = map3dUse(gl,'ribbon',cam,light);
gl.uniform1f(at.uWide,5.5 / cam.scale);gl.uniform3f(at.uInkA,1,.55,.30);gl.uniform3f(at.uInkB,1,.36,.62);
gl.bindVertexArray(map3d.ribbonVao);gl.bindBuffer(gl.ARRAY_BUFFER,map3d.ribbonBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,trail.line.length - 1);
gl.disable(gl.BLEND);
}
function map3dStanding(gl,cam,mood) {
const v = discoveryView,trail = discoveryTrailRows(v),tour = map3d.tour,star = tour ? tour.rows[tour.index]:v.active;
const peer = discoveryPlacePeer(v,star);
map3d.spriteCount = 0;
if (map3d.treeKey?.matches !== v.matches || map3d.treeKey.star !== star || map3d.treeKey.trail !== trail.key || map3d.treeKey.found !== v.found) {
map3d.treeKey = {matches:v.matches,star,trail:trail.key,found:v.found};
map3d.tree = map3dTree(v.matches.filter(row => row !== star && row !== peer && !trail.set.has(row)),v.found);
}
const lean = Math.min(1,cam.sinp / .5),stemOf = size => (10 + 20 * size) * lean,near = clamp(.74 + .09 * Math.log2(v.zoom),.74,1),sizeOf = depth => clamp((cam.d / depth) ** .62,.5,1.28) * near;
const airOf = depth => clamp(1.35 - .25 * depth / cam.d * cam.sinp - .1,.0,1),hits = [],boxes = [];
const thinOf = depth => clamp(1.9 - .75 * depth / cam.d,.3,1);
const solid = map3dDot(),glow = map3dGlowSprite(),dark = [.04,.02,.07];
const foot = (x,y,size,ink,air) => {
map3dPut(glow,x - 15 * size,y - 15 * size * Math.max(.35,cam.cosp),30 * size,30 * size * Math.max(.35,cam.cosp),dark,.55 * air * lean);
if (mood.lamps) map3dPut(glow,x - 22 * size,y - 22 * size * Math.max(.4,cam.cosp),44 * size,44 * size * Math.max(.4,cam.cosp),ink,.55 * mood.lamps * air * lean,1);
};
const stem = (x,y,high,ink,air) => {if (high < 2) return;map3dPut(solid,x - 1.75,y - high,3.5,high,dark,.75 * air);map3dPut(solid,x - .75,y - high,1.5,high,ink,air);};
const countInk = [1,.62,.58],names = map3dDistricts(cam,v,star,lean);
const anchor = star && map3dProject(cam,star.x,star.y);
let order = 0;
for (const {node,sx,sy,depth} of map3dGroups(cam,map3d.tree)) {
const size = sizeOf(depth),air = airOf(depth);
if (air < .08) continue;
const high = stemOf(size),one = node.n === 1,row = one ? node.rows[0]:null,done = node.done === node.n,ink = one ? map3dInk(row):countInk,seen = air * (done ? .62:1);
foot(sx,sy,size,ink,seen);
stem(sx,sy,high,ink,seen * thinOf(depth) * .6);
const sprite = one ? map3dPin(row,done):map3dCount(node.n,node.done);
if (!sprite) continue;
const w = sprite.w * size * (one ? .86:.92),h = sprite.h * size * (one ? .86:.92),y = one ? sy - high - h + 1:sy - high - h * .86;
const behindStar = anchor && anchor[2] > cam.d * .06 && Math.abs(sx - anchor[0]) < w / 2 + 18 && y < anchor[1] + 14 && y + h > anchor[1] - 60 * lean - 16;
const under = behindStar ? .08:names.some(({box}) => sx - w / 2 < box[2] && sx + w / 2 > box[0] && y < box[3] && y + h > box[1]) ? .3:1;
if (mood.lamps && !done) map3dPut(glow,sx - w * 1.05,y + h / 2 - w * 1.05,w * 2.1,w * 2.1,ink,.30 * mood.lamps * seen * under,1);
map3dPut(sprite,sx - w / 2,y,w,h,map3dWhite,seen * under);
if (air > .25) hits.push({px:sx,py:y + h / 2,rx:w / 2,ry:h / 2,ax:sx,ay:sy,x:node.x,y:node.y,get rows() {return map3dNodeRows(node);},depth,order:-(++order)});
if (one && row === map3d.hover) map3d.hoverAt = {sx,top:y,size};
}
const heads = hits.map(hit => [hit.px - hit.rx,hit.py - hit.ry,hit.px + hit.rx,hit.py + hit.ry]);
if (anchor) {const [sx,sy] = anchor;heads.push([sx - 36,sy - 60 * lean - 14,sx + 36,sy + 16]);}
for (const {label,box,air} of names) {map3dPut(label,box[0],box[1],box[2] - box[0],box[3] - box[1],map3dWhite,air);boxes.push(box);}
map3dNames(cam,v,star,boxes,heads);
trail.rows.forEach((row,i) => {
if (row === star || row === peer) return;
const [sx,sy,depth] = map3dProject(cam,row.x,row.y);
if (depth < cam.d * .06 || sx < -30 || sx > cam.w + 30 || sy < -10 || sy > cam.h + 80) return;
const size = sizeOf(depth),air = Math.max(.5,airOf(depth)),high = stemOf(size),sprite = map3dStop(i + 1),ink = [1,.7,.47];
if (!sprite) return;
const w = sprite.w * size,y = sy - high - w * .9;
foot(sx,sy,size,ink,air);stem(sx,sy,high,ink,air);
map3dPut(sprite,sx - w / 2,y,w,w,map3dWhite,v.found.has(row.id) ? air * .6:air);
hits.push({px:sx,py:y + w / 2,rx:w / 2,ry:w / 2,ax:sx,ay:sy,x:row.x,y:row.y,rows:[row],depth,order:-1e4 - i});
});
if (trail.start) {
const [sx,sy,depth] = map3dProject(cam,trail.start.x,trail.start.y),label = depth > cam.d * .06 && map3dText('mark','Start'),ink = [1,.7,.47];
if (label) {foot(sx,sy,.8,ink,1);map3dPut(solid,sx - 5,sy - 5 * Math.max(.5,cam.cosp),10,10 * Math.max(.5,cam.cosp),[1,.95,.89]);map3dPut(label,sx - label.w / 2,sy + 5,label.w,label.h);}
}
for (const [key,point] of Object.entries(state.atlasMarks || {})) {
if (legendRows.get(key)?.[2] !== 'mark' || !point || !validDiscoveryPoint(point.x,point.y)) continue;
const [sx,sy,depth] = map3dProject(cam,point.x,point.y),label = depth > cam.d * .06 && map3dText('mark',legendRows.get(key)[0]);
if (!label) continue;
foot(sx,sy,1,[.45,.94,.8],1);stem(sx,sy,26 * lean,[.45,.94,.8],1);
map3dPut(label,sx - label.w / 2,sy - 26 * lean - label.h,label.w,label.h);
}
if (v.point) {
const [sx,sy,depth] = map3dProject(cam,v.point.x,v.point.y),ring = map3dRingSprite(),mint = [.54,.95,.86];
if (depth > cam.d * .06 && ring) {map3dPut(ring,sx - 24,sy - 24 * cam.cosp,48,48 * cam.cosp,mint);map3dPut(solid,sx - 1.5,sy - 44 * lean,3,44 * lean,mint);map3dPut(glow,sx - 14,sy - 44 * lean - 14,28,28,mint,1);}
}
if (star) map3dStar(cam,v,star,trail,mood,hits,{solid,glow,dark,foot,stem,lean});
if (map3d.hover && map3d.hover !== star && map3d.hoverAt && v.matches.includes(map3d.hover)) {
const {sx,top,size} = map3d.hoverAt,card = map3dCard(map3d.hover);
if (card) {const k = .84 * Math.max(.9,Math.min(1,size)),w = card.w * k,h = card.h * k,x = clamp(sx - w / 2,6,cam.w - w - 6),y = top - h - 6 < 6 ? top + 54 * size:top - h - 6;map3dPut(card,x,y,w,h);}
}
map3d.hoverAt = null;
v.hits = hits;
const {program,at} = map3d.programs.sprite;
gl.useProgram(program);gl.uniform2f(at.uSize,cam.w,cam.h);gl.uniform1i(at.uTex,0);
gl.bindTexture(gl.TEXTURE_2D,map3d.atlas.texture);gl.bindVertexArray(map3d.spriteVao);gl.bindBuffer(gl.ARRAY_BUFFER,map3d.spriteBuffer);
gl.bufferData(gl.ARRAY_BUFFER,map3d.spriteData.subarray(0,map3d.spriteCount * 13),gl.DYNAMIC_DRAW);
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,map3d.spriteCount);
gl.disable(gl.BLEND);
if (map3d.atlas.full) discoveryPaintSoon();
}
function map3dStar(cam,v,row,trail,mood,hits,{solid,glow,dark,lean}) {
const [sx,sy,depth] = map3dProject(cam,row.x,row.y);
if (depth < cam.d * .06 || sx < -90 || sx > cam.w + 90 || sy < -20 || sy > cam.h + 180) return;
const size = clamp((cam.d / depth) ** .5,.7,1.2),ring = map3dRingSprite(),beam = map3dBeamSprite(),tall = Math.max(cam.h * .62,280) * size * lean,flat = Math.max(.3,cam.cosp);
map3dPut(glow,sx - 70 * size,sy - 70 * size * flat,140 * size,140 * size * flat,mood.beam,.8 * mood.dim,1);
if (!mood.lamps) map3dPut(beam,sx - 30 * size,sy - tall,60 * size,tall,mood.beam,.85 * lean);
map3dPut(beam,sx - 34 * size,sy - tall,68 * size,tall,mood.beam,.95 * lean,1);
map3dPut(ring,sx - 34 * size,sy - 34 * size * flat,68 * size,68 * size * flat,dark,.6);map3dPut(ring,sx - 32 * size,sy - 32 * size * flat,64 * size,64 * size * flat);
const peer = discoveryPlacePeer(v,row),stop = trail.rows.findIndex(item => item === row || item === peer);
const done = v.found.has(row.id),sprite = stop < 0 ? map3dPin(row,done):map3dStop(stop + 1),high = 30 * size * lean;
if (!sprite) return;
const w = sprite.w * size * 1.08,h = sprite.h * size * 1.08,y = sy - high - h + 1;
map3dPut(solid,sx - 2,sy - high,4,high,dark,.8);map3dPut(solid,sx - 1,sy - high,2,high);
map3dPut(sprite,sx - w / 2,y,w,h);
hits.unshift({px:sx,py:y + h / 2,rx:w / 2,ry:h / 2,ax:sx,ay:sy,x:row.x,y:row.y,rows:[row],depth,order:-2e4});
const card = map3dCard(row);
if (!card) return;
const head = document.body.dataset.mapChrome === 'hidden' ? 8:phoneDesktop() ? 64:124,left = cam.cx - cam.fw / 2 + 6,right = cam.cx + cam.fw / 2 - 6;
const k = cam.fh < 420 ? .72:1,cw = card.w * k,ch = card.h * k;
if (y - ch - 6 > head) {map3dPut(card,clamp(sx - cw / 2,left,Math.max(left,right - cw)),y - ch - 6,cw,ch);return;}
const x = sx - w / 2 - 8 - cw > left ? sx - w / 2 - 8 - cw:sx + w / 2 + 8;
map3dPut(card,Math.min(x,right - cw),Math.max(head,y + h / 2 - ch / 2),cw,ch);
}
function map3dWhere(x,y) {
for (const district of map3d.ground?.districts || []) {
const box = district.box ||= district.rings.reduce((b,ring) => {for (let i = 0;i < ring.length;i += 2) b = [Math.min(b[0],ring[i]),Math.min(b[1],ring[i + 1]),Math.max(b[2],ring[i]),Math.max(b[3],ring[i + 1])];return b;},[Infinity,Infinity,-Infinity,-Infinity]);
if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
let inside = false;
for (const ring of district.rings) for (let i = 0,j = ring.length - 2;i < ring.length;j = i,i += 2)
if (ring[i + 1] > y !== ring[j + 1] > y && x < (ring[j] - ring[i]) * (y - ring[i + 1]) / (ring[j + 1] - ring[i + 1]) + ring[i]) inside = !inside;
if (inside) return district.name;
}
return '';
}
function map3dDistricts(cam,v,star,lean) {
const shares = v.shade && mapExploration(),narrow = cam.w < 600,small = narrow || cam.h < 420,taken = mapButtonBoxes(),out = [],reach = 5;
const chosen = star && map3dProject(cam,star.x,star.y);
for (const [name,x,y] of discoveryData.districts) {
const [sx,sy,depth] = map3dProject(cam,x,y);
if (depth < cam.d * .1 || depth > cam.d * reach || sx < 0 || sx > cam.w || sy < 0 || sy > cam.h) continue;
const air = clamp((reach - depth / cam.d) * 1.6,0,1),entry = shares && shares.find(item => item.name === name);
const label = air >= .3 && map3dText('district',name.toUpperCase(),entry ? mapShareText(entry):'');
if (!label) continue;
const full = clamp((cam.d / depth) ** .45,.66,1.15) * (small ? .8:1);
for (const size of [full,full * .86,full * .74]) {
if (size < .56) break;
const w = label.w * size,h = label.h * size,box = [sx - w / 2,sy - h / 2,sx + w / 2,sy + h / 2];
if (narrow && box[2] > cam.w - 60 || taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
if (out.some(({box:b}) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
if (chosen && box[0] < chosen[0] + 36 && box[2] > chosen[0] - 36 && box[1] < chosen[1] + 16 && box[3] > chosen[1] - 60 * lean - 14) continue;
let clear = true;
for (let px = box[0] + 3;clear && px < box[2] - 3;px += 3) {const spot = map3dGround(cam,px,sy,1e9),where = spot && map3dWhere(spot.x,spot.y);clear = !where || where === name;}
if (!clear) continue;
out.push({name,label,box,air});
break;
}
}
return out;
}
function map3dNames(cam,v,star,boxes,heads) {
boxes.push(...mapButtonBoxes());
const put = (kind,text,x,y,reach) => {
const [sx,sy,depth] = map3dProject(cam,x,y);
if (depth < cam.d * .1 || depth > cam.d * reach || sx < 0 || sx > cam.w || sy < 0 || sy > cam.h) return;
const size = clamp((cam.d / depth) ** .4,.8,1.08),air = clamp((reach - depth / cam.d) * 1.6,0,1);
if (air < .3) return;
const guess = text.length * 4 * size;
if (boxes.some(b => sx - guess < b[2] && sx + guess > b[0] && sy - 8 < b[3] && sy + 8 > b[1])) return;
const label = map3dText(kind,text);
if (!label) return;
const w = label.w * size,h = label.h * size,top = kind === 'place' ? sy + 3:sy - h / 2,box = [sx - w / 2 + 3,top + 3,sx + w / 2 - 3,top + h - 3];
const on = b => Math.max(0,Math.min(box[2],b[2]) - Math.max(box[0],b[0])) * Math.max(0,Math.min(box[3],b[3]) - Math.max(box[1],b[1]));
if (box[0] < 0 || box[2] > cam.w || box[1] < 0 || box[3] > cam.h ||
boxes.some(b => on(b) > 0) || heads.reduce((sum,b) => sum + on(b),0) > 12) return;
boxes.push(box);
map3dPut(label,sx - w / 2,top,w,h,map3dWhite,air);
};
if (v.zoom > 3) for (const [name,x,y] of discoveryData.routes) put('route',name,x,y,2.6);
if (v.zoom < 9) return;
const cells = discoveryRecords().landmarkCells,near = [],reach = 1.9,range = Math.ceil(Math.max(cam.w,cam.h) / cam.scale * 1.6 / 32) + 1,cx = Math.floor(cam.x / 32),cy = Math.floor(cam.y / 32);
for (let x = cx - range;x <= cx + range;x++) for (let y = cy - range;y <= cy + range;y++) for (const place of cells.get(x+','+y) || []) {
if (place === star || discoveryHeld(place)) continue;
const [sx,sy,depth] = map3dProject(cam,place.x,place.y);
if (depth > cam.d * .1 && depth < cam.d * reach && sx > 0 && sx < cam.w && sy > 0 && sy < cam.h) near.push([Math.hypot(place.x - cam.x,place.y - cam.y),place]);
}
near.sort((a,b) => a[0] - b[0]);
for (const [,place] of near.slice(0,60)) put('place',discoveryName(place),place.x,place.y,reach);
}
function map3dNotes(cam) {
discoveryNotes(cam.scale,row => {const [sx,sy,depth] = map3dProject(cam,row.x,row.y);return depth > cam.d * .06 && depth < cam.d * 4 && sx >= 0 && sx <= cam.w && sy >= 0 && sy <= cam.h;});
}
Object.assign(window,{map3dCreate,map3dReady,map3dPaint,map3dBlocksWanted,map3dSharpness,map3dSpriteReset});
})();