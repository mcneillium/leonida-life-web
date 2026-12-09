/* Read only geometry and colours from our local atlas tiles. Drawing Path2D in
   world coordinates retains the original detail at any zoom and pixel density. */
const fieldGeometryCache = new Map();
let localFieldLoader;
function fieldTileText(name){
  if(location.protocol!=='file:')return fetch('life/assets/discovery/'+name+'.svg').then(response=>{
    if(!response.ok)throw Error('Tile unavailable');
    return response.text();
  });
  if(!localFieldLoader)localFieldLoader=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='life/assets/discovery/file-geometry.js';
    script.onload=resolve;script.onerror=reject;document.head.append(script);
  });
  return localFieldLoader.then(()=>window.leonidaFieldFiles[name]);
}
const fieldGameColours={
  '#10222c':'#45bfd0','#193440':'#69cdd3','#303c3a':'#b8ce97','#817863':'#f5dbaf',
  '#324a3e':'#94ba83','#41443f':'#ccc9c3','#515553':'#c3bdb9','#5d6059':'#b3aca9',
  '#717970':'#ebe7e0','#85877d':'#fff6e8','#aba48b':'#fff2d0','#dfaf73':'#f8d189','#bcaa9b':'#a49daf'
};
// Details are styled in CSS pixels after the camera transform. They remain
// legible on a phone without changing the mapped width of a road or building.
const fieldEdges={
  '#303c3a':['#719093','#68979e'], // shoreline
  '#5d6059':['#99998a','#918982'], // building footprints
  '#515553':['#737970','#a49d99'], // mapped pavement and runways
  '#324a3e':['#556e59','#79a06c']  // park boundaries
};
// The roads of a layer that touch the picture. A tile holds hundreds of roads, and stroking them all costs the same for a
// corner of the tile as for the whole of it. Whole lines are kept, so joins and dashes fall where they did.
function fieldLines(layer,g) {
  if(!g.w)return layer.path;
  layer.lines ||= layer.d.split('M').filter(Boolean).map(text=>{
    const line={d:'M'+text,x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity};
    for(const point of text.trim().split(/\s+/)){
      const [x,y]=point.split(',').map(Number);
      line.x0=Math.min(line.x0,x);line.x1=Math.max(line.x1,x);line.y0=Math.min(line.y0,y);line.y1=Math.max(line.y1,y);
    }
    return line;
  });
  const reach=layer.width+3/g.scale,x0=-g.left/g.scale-reach,y0=-g.top/g.scale-reach,x1=(g.w-g.left)/g.scale+reach,y1=(g.h-g.top)/g.scale+reach;
  const near=layer.lines.filter(line=>!(line.x1<x0 || line.x0>x1 || line.y1<y0 || line.y0>y1));
  if(near.length===layer.lines.length)return layer.path;
  const path=new Path2D();
  for(const line of near)path.addPath(line.path ||= new Path2D(line.d));
  return path;
}
// A tile that could not be had is not asked for again until the connection comes back. Says whether there was one.
function retryFieldTiles() {
  let failed=false;
  for(const [name,tile] of fieldGeometryCache)if(tile.failed){fieldGeometryCache.delete(name);failed=true;}
  return failed;
}
// The overview in the colours of the legend, at half its size: each pixel takes the nearest colour of the atlas.
function fieldGamePicture(overview) {
  const picture=document.createElement('canvas'),w=picture.width=overview.naturalWidth/2,h=picture.height=overview.naturalHeight/2;
  const c=picture.getContext('2d',{willReadFrequently:true});if(!c)return null;
  c.drawImage(overview,0,0,w,h);
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),inks=Object.entries(fieldGameColours).map(pair=>pair.map(rgb)),near=new Map();
  try {
    const pixels=c.getImageData(0,0,w,h),d=pixels.data;
    for(let i=0;i<d.length;i+=4) {
      const key=d[i]>>2<<12|d[i+1]>>2<<6|d[i+2]>>2;
      let ink=near.get(key);
      if(!ink) {
        let least=Infinity;
        for(const [from,to] of inks){const off=(from[0]-d[i])**2+(from[1]-d[i+1])**2+(from[2]-d[i+2])**2;if(off<least){least=off;ink=to;}}
        near.set(key,ink);
      }
      d[i]=ink[0];d[i+1]=ink[1];d[i+2]=ink[2];
    }
    c.putImageData(pixels,0,0);
  } catch {c.clearRect(0,0,w,h);} // opened from a file, the browser does not let a picture be read
  return picture;
}
function paintFieldTile(ctx,name,x,y,size,g,repaint,gameColours=false) {
  if(typeof Path2D!=='function')return false;
  let tile=fieldGeometryCache.get(name);
  if(!tile) {
    tile={layers:null,waiters:new Set()};fieldGeometryCache.set(name,tile);
    fieldTileText(name).then(text=>{
      const doc=new DOMParser().parseFromString(text,'image/svg+xml');
      if(doc.documentElement.localName!=='svg')throw Error('Invalid tile');
      tile.layers=Array.from(doc.querySelectorAll('path'),p=>({
        d:p.getAttribute('stroke') && p.getAttribute('d'),path:new Path2D(p.getAttribute('d')),fill:p.getAttribute('fill')||p.parentNode.getAttribute('fill'),
        rule:p.parentNode.getAttribute('fill-rule')||'nonzero',stroke:p.getAttribute('stroke'),
        width:Number(p.getAttribute('stroke-width'))||1,kind:p.getAttribute('data-kind')
      }));
    }).catch(()=>{tile.failed=true;}).finally(()=>{
      for(const fn of tile.waiters)fn();tile.waiters.clear();
    });
  }
  if(tile.failed)return false;
  if(!tile.layers){tile.waiters.add(repaint);return true;}
  ctx.save();ctx.translate(g.left,g.top);ctx.scale(g.scale,g.scale);
  ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();ctx.fillStyle=gameColours?fieldGameColours['#10222c']:'#10222c';ctx.fillRect(x,y,size,size);
  ctx.lineJoin='round';ctx.lineCap='round';
  const detail=g.scale>=8, pixel=1/g.scale;
  for(const layer of tile.layers){
    if(layer.fill && layer.fill!=='none'){
      ctx.fillStyle=(gameColours && fieldGameColours[layer.fill]) || layer.fill;ctx.fill(layer.path,layer.rule);
      const edge=fieldEdges[layer.fill];
      if(detail && edge){
        ctx.strokeStyle=edge[Number(gameColours)];ctx.lineWidth=pixel;ctx.stroke(layer.path);
      }
    }
    if(!layer.stroke || layer.stroke==='none')continue;
    if(layer.kind==='district'){
      if(g.scale>=2){
        ctx.setLineDash([3*pixel,5*pixel]);ctx.strokeStyle=gameColours?'#597b68':layer.stroke;
        ctx.lineWidth=pixel;ctx.stroke(layer.path);ctx.setLineDash([]);
      }
      continue;
    }
    const lines=fieldLines(layer,g);
    if(detail){
      ctx.strokeStyle=gameColours?'#887f75':'#293030';ctx.lineWidth=layer.width+1.6*pixel;ctx.stroke(lines);
    }
    ctx.strokeStyle=(gameColours && fieldGameColours[layer.stroke]) || layer.stroke;
    ctx.lineWidth=layer.width;ctx.stroke(lines);
    if(detail && layer.stroke==='#bcaa9b'){
      const tie=Math.max(.07,1.3*pixel);
      ctx.setLineDash([tie,Math.max(.17,3.5*pixel)]);ctx.lineCap='butt';
      ctx.lineWidth=layer.width+2*pixel;ctx.strokeStyle=gameColours?'#796f81':'#716760';
      ctx.stroke(lines);ctx.setLineDash([]);ctx.lineCap='round';
    }
  }
  ctx.restore();return true;
}
