// Given only the selected rectangle. The caller closes this worker after each read,
// so the model's temporary files, text and picture go away together.
function objectiveGrey(pixels) {
  const grey = new Uint8Array(pixels.length / 4);
  let total = 0;
  for (let i = 0, j = 0; i < grey.length; i++, j += 4) {
    const value = (pixels[j] * 77 + pixels[j + 1] * 150 + pixels[j + 2] * 29) >> 8;
    grey[i] = value;
    total += value;
  }
  // Most TV captions are light on a dark background. The reader expects dark ink.
  if (total / grey.length < 145) for (let i = 0; i < grey.length; i++) grey[i] = 255 - grey[i];
  return grey;
}

// Fit by review/lens-eval/text.py on labelled guide frames and simulated TV crops.
// The lower band carries the objective on many screenshots, but speech can be longer
// and have higher recognition confidence. Never assume that layout in a manual crop.
const captionWeights = [-12.78349, 3.91977, -1.29472, 3.60177, 4.94965, 1.03633, -1.54757, 3.01506, -4.09839, 1.72378, -0.10892];
function captionFeatures(line, width, height) {
  const x = (line.x+line.right)/(2*width), y = (line.top+line.bottom)/(2*height);
  const text = line.words, n = text.length;
  return [1, line.confidence/100, Math.min(n,6)/6, Math.min(text.join('').length,22)/22,
    Math.max(0,1-4*Math.abs(.5-x)), Math.max(0,1-6*Math.abs(.9-y)),
    Math.max(0,1-3*Math.abs(.56-y)), Math.min(1,(line.bottom-line.top)/(.1*height)),
    Number(/[?:!]/.test(text.join(' '))), Number(/^[A-Z]/.test(text[0])), Number(line.band)];
}
async function readObjective({wasm, english, pixels, width, height, bottomPreset}) {
  const core = await TesseractCore({wasmBinary:wasm, printErr:() => {}});
  core.FS.writeFile('eng.traineddata', new Uint8Array(english));
  const api = new core.TessBaseAPI();
  if (api.Init(null, 'eng', 1)) throw Error('Reader unavailable');
  const rgb = new Uint8Array(pixels), grey = objectiveGrey(rgb);
  const buffer = core._malloc(grey.length);
  const candidates = [];
  const read = (mode, band=false) => {
    let w=width, h=height, left=0, top=0;
    if (band) {
      // The lower strip excludes subtitles above the prompt and the map at the edge.
      // Keep coloured highlights by reading the brightest channel against the outline.
      left=Math.round(width*.13);
      w=width-2*left;
      top=Math.floor(height*.76);
      h=height-top;
      const strip = new Uint8Array(w*h);
      for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
        const i=4*((y+top)*width+x+left);
        strip[y*w+x] = 255-Math.max(rgb[i],rgb[i+1],rgb[i+2]);
      }
      core.HEAPU8.set(strip,buffer);
    } else core.HEAPU8.set(grey,buffer);
    api.SetPageSegMode(mode);
    api.SetImage(buffer,w,h,1,w);
    api.SetSourceResolution(180);
    const lines = [];
    let line;
    for (const row of api.GetTSVText(0).split('\n')) {
      const fields = row.split('\t'), word = fields[11], confidence = Number(fields[10]);
      if (fields[0] !== '5') { line = null; continue; }
      if (confidence < 45 || !/[a-z0-9]/i.test(word)) continue;
      const x = left+Number(fields[6]), y = top+Number(fields[7]), high = Number(fields[9]);
      if (!line || x - line.right > 2 * Math.max(high, line.high)) {
        line = {words:[], score:0, high, x, top:y, bottom:y+high, band};
        lines.push(line);
      }
      line.right = x + Number(fields[8]);
      line.top = Math.min(line.top, y);
      line.bottom = Math.max(line.bottom, y+high);
      line.words.push(word);
      line.score += confidence;
    }
    for (const item of lines) {
      item.text = item.words.join(' ').slice(0,160);
      item.confidence = /[a-z]{3}/i.test(item.text) ? item.score / item.words.length : 0;
      if (item.confidence >= 45) {
        const features = captionFeatures(item,width,height);
        item.value = features.reduce((sum,v,i)=>sum+v*captionWeights[i],0);
        candidates.push(item);
      }
    }
    return lines.sort((a,b)=>b.score-a.score)[0] || {confidence:0,text:''};
  };
  let best=read(height>width/3 ? 11 : 6);
  if (best.confidence<75) {
    for (let i=0; i<grey.length; i++) grey[i] = grey[i]<70 ? 0 : 255;
    const contrast=read(11);
    if (contrast.confidence>best.confidence) best=contrast;
  }
  if (bottomPreset) read(6,true);
  core._free(buffer);
  api.End();
  core.destroy(api);
  const original = best.confidence>=60 ? best.text : '';
  if (!bottomPreset) return original;
  const first = candidates.reduce((best,item)=>best && best.value>=item.value ? best : item, null);
  return first && first.value>0 ? first.text : '';
}

self.onmessage = async ({data}) => {
  try { self.postMessage({words:await readObjective(data)}); }
  catch { self.postMessage({error:true}); }
};
