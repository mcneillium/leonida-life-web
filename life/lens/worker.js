// Lens: the part that looks at pictures, kept off the page's own thread. life/app-lens.js joins this file to
// ort.wasm-core.min.js in one worker, so `ort` is already here. Nothing in this file makes a request to a server.
//
// Messages in:  {id, start:{wasm, model}}            the runtime and the network, as bytes
//               {id, look:{pixels, width, height, box, size, ratio}}   box is null for the whole picture
// Messages out: {id, ready} or {id, vector, places, took} or {id, error}
//
// lensResample follows Pillow's bilinear resize (a triangle filter that widens as the picture shrinks), because the index
// was made with Pillow in life/build-lens.py. Change one and the other has to change too.

const lensGrey = [124, 116, 104];
let lensSession = null;

function lensWeights(from, to, size, low, high) {
  const scale = (to - from) / size, reach = Math.max(1, scale), out = [];
  for (let i = 0; i < size; i++) {
    const centre = from + (i + .5) * scale, first = Math.max(low, Math.trunc(centre - reach + .5 - low) + low), last = Math.min(high, Math.trunc(centre + reach + .5 - low) + low);
    const weights = new Float32Array(Math.max(1, last - first));
    let sum = 0;
    for (let x = first; x < last; x++) sum += weights[x - first] = Math.max(0, 1 - Math.abs((x + .5 - centre) / reach));
    for (let k = 0; k < weights.length; k++) weights[k] = sum ? weights[k] / sum : 1;
    out.push([first, weights]);
  }
  return out;
}
// Part of the picture, [left, top, right, bottom] in pixels, stretched to size x size. What lies outside is plain grey.
function lensResample(pixels, width, height, [left, top, right, bottom], size) {
  const xs = lensWeights(left, right, size, Math.floor(Math.min(left, 0)), Math.ceil(Math.max(right, width)));
  const ys = lensWeights(top, bottom, size, Math.floor(Math.min(top, 0)), Math.ceil(Math.max(bottom, height)));
  const firstRow = ys[0][0], rows = ys[size - 1][0] + ys[size - 1][1].length - firstRow;
  const half = new Float32Array(rows * size * 3), out = new Float32Array(3 * size * size);
  for (let row = 0; row < rows; row++) {
    const y = row + firstRow, inside = y >= 0 && y < height;
    for (let i = 0; i < size; i++) {
      const [first, weights] = xs[i], at = (row * size + i) * 3;
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < weights.length; k++) {
        const x = first + k, w = weights[k];
        if (inside && x >= 0 && x < width) { const p = (y * width + x) * 4; r += pixels[p] * w; g += pixels[p + 1] * w; b += pixels[p + 2] * w; }
        else { r += lensGrey[0] * w; g += lensGrey[1] * w; b += lensGrey[2] * w; }
      }
      half[at] = r; half[at + 1] = g; half[at + 2] = b;
    }
  }
  for (let j = 0; j < size; j++) {
    const [first, weights] = ys[j];
    for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = 0; k < weights.length; k++) sum += half[((first - firstRow + k) * size + i) * 3 + c] * weights[k];
      out[(c * size + j) * size + i] = Math.round(sum);
    }
  }
  return out;
}
// The box the player sees, given a little room and no longer or taller than `ratio`, in pixels.
function lensFrame([x0, y0, x1, y1], width, height, ratio) {
  let w = (x1 - x0) * width * 1.12, h = (y1 - y0) * height * 1.12;
  const cx = (x0 + x1) / 2 * width, cy = (y0 + y1) / 2 * height;
  if (w / h > ratio) h = w / ratio;
  if (h / w > ratio) w = h / ratio;
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}

self.onmessage = async ({data}) => {
  const {id} = data;
  try {
    if (data.start) {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      const address = URL.createObjectURL(new Blob([data.start.wasm], {type:'application/wasm'}));
      ort.env.wasm.wasmPaths = {'ort-wasm-simd.wasm':address};
      lensSession = await ort.InferenceSession.create(new Uint8Array(data.start.model), {executionProviders:['wasm'], graphOptimizationLevel:'all'});
      URL.revokeObjectURL(address);
      self.postMessage({id, ready:true});
      return;
    }
    const {pixels, width, height, box, size, ratio} = data.look, began = performance.now();
    const input = lensResample(new Uint8ClampedArray(pixels), width, height, box ? lensFrame(box, width, height, ratio) : [0, 0, width, height], size);
    const result = await lensSession.run({x:new ort.Tensor('float32', input, [1, 3, size, size])});
    self.postMessage({id, vector:result.e.data, places:result.p.data, took:performance.now() - began, input:data.look.echo ? input : null});
  } catch (error) { self.postMessage({id, error:String(error?.message || error)}); }
};
