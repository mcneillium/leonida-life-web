let streetLoad=null;
let streetGrid=null;
function streetDetail(ctx,g){
  if(typeof streetNetwork==='undefined'){
    if(!streetLoad){
      streetLoad=document.createElement('script');
      streetLoad.src=ASSETS+'discovery/street-network.js';
      streetLoad.onload=discoveryPaintSoon;
      streetLoad.onerror=()=>{const hint=document.querySelector('#street-legend');if(hint)hint.textContent='Street geometry unavailable. The daylight map is still available.';};
      document.head.append(streetLoad);
    }
    return;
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
  const visible=new Set();
  for(let x=Math.floor(-g.left/g.scale/32);x<=Math.floor((g.w-g.left)/g.scale/32);x++)
    for(let y=Math.floor(-g.top/g.scale/32);y<=Math.floor((g.h-g.top)/g.scale/32);y++)
      for(const s of streetGrid.get(x+','+y)||[])visible.add(s);
  ctx.save();ctx.fillStyle='rgba(14,22,28,.62)';ctx.fillRect(0,0,g.w,g.h);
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
