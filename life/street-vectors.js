let streetLoad=null;
let streetGrid=null;
const streetDim='rgba(14,22,28,.62)';
// True once the lines are here. The first call starts the download.
function streetReady(){
  if(typeof streetNetwork==='undefined'){
    if(!streetLoad){
      streetLoad=document.createElement('script');
      streetLoad.src=ASSETS+'discovery/street-network.js';
      streetLoad.onload=discoveryPaintSoon;
      streetLoad.onerror=()=>{const hint=document.querySelector('#street-legend');if(hint)hint.textContent='Street geometry unavailable. The daylight map is still available.';};
      document.head.append(streetLoad);
    }
    return false;
  }
  if(!streetGrid){
    streetGrid=new Map();
    for(const [kind,coords] of streetNetwork){
      const path=new Path2D();let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      for(let i=0;i<coords.length;i+=2){
        const x=coords[i]/100,y=coords[i+1]/100;
        if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      const segment={kind,path};
      for(let x=Math.floor(x0/32);x<=Math.floor(x1/32);x++)for(let y=Math.floor(y0/32);y<=Math.floor(y1/32);y++){
        const cell=x+','+y;if(!streetGrid.has(cell))streetGrid.set(cell,[]);
        streetGrid.get(cell).push(segment);
      }
    }
  }
  return true;
}
function streetDetail(ctx,g,dim=true){
  if(!streetReady())return;
  const visible=new Set();
  // Two pixels more than the picture, for the width of a line that runs just outside it.
  for(let x=Math.floor((-g.left-2)/g.scale/32);x<=Math.floor((g.w-g.left+2)/g.scale/32);x++)
    for(let y=Math.floor((-g.top-2)/g.scale/32);y<=Math.floor((g.h-g.top+2)/g.scale/32);y++)
      for(const s of streetGrid.get(x+','+y)||[])visible.add(s);
  ctx.save();if(dim){ctx.fillStyle=streetDim;ctx.fillRect(0,0,g.w,g.h);}
  ctx.translate(g.left,g.top);ctx.scale(g.scale,g.scale);ctx.lineCap='round';ctx.lineJoin='round';
  for(const [kind,ink,width,min] of [['minor','#a7b8a6',.9,4],['street','#f2e8d4',1.2,2],['main','#9de0de',1.65,1],['highway','#ffc16f',2.3,0],['rail','#ffb8cc',1.6,2]]){
    if(g.scale<min)continue;
    ctx.strokeStyle=ink;ctx.lineWidth=width/g.scale;ctx.setLineDash(kind==='rail'?[5/g.scale,3/g.scale]:[]);
    ctx.beginPath();
    const combined=new Path2D();
    for(const s of visible)if(s.kind===kind)combined.addPath(s.path);
    ctx.stroke(combined);
  }
  ctx.restore();
}
// The flat map keeps the drawn lines as pictures (drawGroundBoards).
function drawStreetBoards(ctx,g,view,time){
  if(!streetReady())return;
  ctx.fillStyle=streetDim;ctx.fillRect(0,0,g.w,g.h);
  const cells=[[0,0],[1,0],[0,1],[1,1]],scale=1.875;
  drawGroundBoards(ctx,g,view,'street',{
    has:(x,y)=>cells.some(([i,j])=>streetGrid.has((x/32+i)+','+(y/32+j))),
    ready:()=>'ready',paint:(c,at)=>streetDetail(c,at,false),
    // The main roads of the whole island, one row of tiles at a time.
    island:()=>{
      const picture=document.createElement('canvas');
      picture.width=discoveryWorld.w*scale;picture.height=discoveryWorld.h*scale;
      return picture.getContext('2d',{willReadFrequently:true}) && picture;
    },
    strips:discoveryWorld.h/discoveryData.tile,
    strip:(picture,n)=>{
      const c=picture.getContext('2d'),w=picture.width,h=discoveryData.tile*scale,top=(n-1)*h;
      c.save();c.translate(0,top);c.beginPath();c.rect(0,0,w,h);c.clip();
      streetDetail(c,{scale,left:-discoveryWorld.x*scale,top:-discoveryWorld.y*scale-top,w,h},false);
      c.restore();c.getImageData(0,0,1,1); // draws it now; otherwise all strips wait for the first use
    }
  },discoveryPaintSoon,time);
}
