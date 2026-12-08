let frameIndexPromise;
function loadFrameIndex(){
  if(!frameIndexPromise)frameIndexPromise=new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src=ASSETS+'frame-index.js';
    tag.onload=()=>{tag.remove();resolve(window.leonidaFrameSignatures);};
    tag.onerror=()=>{tag.remove();frameIndexPromise=null;reject(Error('The photo index could not load. Reconnect and retry.'));};
    document.head.append(tag);
  });
  return frameIndexPromise;
}
function validateFrameFile(file){
  if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP photograph.');
  if(file.size>30*1024*1024)throw Error('Choose a file under 30 MB.');
}
async function readFrameSample(file){
  validateFrameFile(file);
  const size=96,canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('This browser could not open the image reader.');
  let image,url;
  try{
    if(typeof createImageBitmap==='function'){
      image=await createImageBitmap(file,{resizeWidth:size,resizeHeight:size,resizeQuality:'high',imageOrientation:'from-image'});
    }else{
      image=new Image();url=URL.createObjectURL(file);image.src=url;await image.decode();
    }
    ctx.drawImage(image,0,0,size,size);
    const pixels=ctx.getImageData(0,0,size,size).data;
    const result=new Uint8Array(108);
    for(let y=0;y<6;y++)for(let x=0;x<6;x++){
      const sum=[0,0,0],side=size/6;
      for(let j=0;j<side;j++)for(let i=0;i<side;i++){
        const pos=4*((y*side+j)*size+x*side+i);
        for(let k=0;k<3;k++)sum[k]+=pixels[pos+k];
      }
      for(let k=0;k<3;k++)result[(y*6+x)*3+k]=Math.round(sum[k]/(side*side));
    }
    return result;
  }catch{throw Error('This photograph could not be decoded. Try saving a fresh JPEG or PNG.');}
  finally{image?.close?.();if(url)URL.revokeObjectURL(url);}
}
function frameSignature(rgb){
  const lum=[],mean=[0,0,0];
  for(let i=0;i<rgb.length;i+=3){
    lum.push(.299*rgb[i]+.587*rgb[i+1]+.114*rgb[i+2]);
    for(let k=0;k<3;k++)mean[k]+=rgb[i+k]/36;
  }
  const avg=lum.reduce((a,b)=>a+b)/36,delta=lum.map(n=>n-avg);
  const length=Math.hypot(...delta);
  return {rgb,mean,length,unit:delta.map(n=>n/(length||1))};
}
function frameDistance(a,b){
  if(Math.min(a.length,b.length)<36)return Infinity;
  let correlation=0,difference=0;
  for(let i=0;i<36;i++)correlation+=a.unit[i]*b.unit[i];
  for(let i=0;i<108;i++)difference+=Math.abs((a.rgb[i]-a.mean[i%3])-(b.rgb[i]-b.mean[i%3]));
  const colour=a.mean.reduce((n,v,i)=>n+Math.abs(v-b.mean[i]),0)/(3*255);
  return .65*(1-Math.min(1,correlation))+.25*difference/(108*100)+.1*colour;
}
const frameCornerNames=['Top left','Top right','Bottom right','Bottom left'];
function fullFrameCorners(){return [[0,0],[1,0],[1,1],[0,1]];}
function validFrameCorners(points){
  return points.length===4 && points.every(([x,y],i)=>{
    const [bx,by]=points[(i+1)%4], [cx,cy]=points[(i+2)%4];
    return x>=0 && x<=1 && y>=0 && y<=1 && (bx-x)*(cy-by)-(by-y)*(cx-bx)>.0001;
  });
}
async function frameCropSource(file){
  validateFrameFile(file);
  const image=new Image(),url=URL.createObjectURL(file);
  try{
    image.src=url;await image.decode();
    const scale=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
    const source=document.createElement('canvas');
    source.width=Math.max(1,Math.round(image.naturalWidth*scale));
    source.height=Math.max(1,Math.round(image.naturalHeight*scale));
    source.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0,source.width,source.height);
    return source;
  }finally{URL.revokeObjectURL(url);}
}
async function correctedFrameFile(source,points){
  if(!validFrameCorners(points))throw Error('Move the four corners around the screen in clockwise order.');
  // Project the unit square onto the selected quadrilateral. Sampling from the original
  // canvas leaves the selection outline and handles out of the comparison.
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=points;
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3;
  const dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
  const ax=x1-x0+g*x1,bx=x3-x0+h*x3,ay=y1-y0+g*y1,by=y3-y0+h*y3;
  const {width,height}=source;
  const pixels=source.getContext('2d').getImageData(0,0,width,height).data;
  const out=document.createElement('canvas'),side=288;
  out.width=out.height=side;
  const ctx=out.getContext('2d'),frame=ctx.createImageData(side,side);
  for(let row=0;row<side;row++){
    const v=(row+.5)/side;
    for(let col=0;col<side;col++){
      const u=(col+.5)/side,denom=g*u+h*v+1;
      const x=Math.max(0,Math.min(width-1,((ax*u+bx*v+x0)/denom)*width-.5));
      const y=Math.max(0,Math.min(height-1,((ay*u+by*v+y0)/denom)*height-.5));
      const left=Math.floor(x),top=Math.floor(y),fx=x-left,fy=y-top;
      const i=(top*width+left)*4,right=i+(left<width-1?4:0),down=top<height-1?4*width:0;
      const dest=(row*side+col)*4;
      for(let c=0;c<3;c++){
        const a=pixels[i+c]*(1-fx)+pixels[right+c]*fx;
        const b=pixels[i+down+c]*(1-fx)+pixels[right+down+c]*fx;
        frame.data[dest+c]=a*(1-fy)+b*fy;
      }
      frame.data[dest+3]=255;
    }
  }
  ctx.putImageData(frame,0,0);
  const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Could not read this screen selection.');
  return new File([blob],'screen-selection.png',{type:'image/png'});
}
let preparedFrameIndex;
async function matchCatalogueFrame(file){
  const sample=frameSignature(await readFrameSample(file));
  if(!preparedFrameIndex){
    const records=await loadFrameIndex();
    const photos=new Map(hdPhotos.map(p=>[p.id,p]));
    preparedFrameIndex=Object.entries(records).map(([key,encoded],offset)=>{
      const [kind,id]=key.split('/');
      const entry=kind==='pin'?discoveryRecords().byId.get(id):photos.get(id);
      const packed=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),variants=[];
      for(let i=0;i<packed.length;i+=108)variants.push(frameSignature(packed.subarray(i,i+108)));
      return {kind,entry,variants,offset};
    }).filter(r=>r.entry && (r.kind!=='pin' || r.entry.shot));
  }
  const matches=[];
  for(const {kind,entry,variants,offset} of preparedFrameIndex){
    if(kind==='pin'?!catalogVisible({data:{pin:entry}}):!storyPhotoShown(entry))continue;
    const score=Math.min(...variants.map(signature=>frameDistance(sample,signature)));
    if(score<.068)matches.push({kind,entry,score,offset});
  }
  matches.sort((a,b)=>a.score-b.score);
  return matches.filter(match=>match.score<=matches[0].score+.022);
}
function mountFrameSearch(){
  const panel=main.querySelector('.frame-search');
  const input=panel.querySelector('input'),status=panel.querySelector('.frame-status'),results=panel.querySelector('.frame-results');
  const tools=panel.querySelector('.frame-crop-tools'),editor=panel.querySelector('.frame-crop-editor');
  const toggle=panel.querySelector('.frame-crop-open'),stage=panel.querySelector('.frame-crop-stage');
  const canvas=stage.querySelector('canvas'),readout=panel.querySelector('.frame-crop-readout');
  const handles=[...stage.querySelectorAll('button')],submit=editor.querySelector('.frame-crop-compare');
  const original=panel.querySelector('.frame-crop-original');
  let request=0,file=null,source=null,loading=null,points=fullFrameCorners(),active=0,drag=null;
  function setEditor(open){
    editor.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'Close screen crop':'Crop to the TV screen';
  }
  function paint(){
    if(!source)return;
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.drawImage(source,0,0);
    // Two separate subpaths give the dark surround an even-odd cutout.
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.moveTo(points[0][0]*w,points[0][1]*h);
    for(const [x,y] of points.slice(1))ctx.lineTo(x*w,y*h);
    ctx.closePath();ctx.fillStyle='rgba(6,10,17,.58)';ctx.fill('evenodd');
    const valid=validFrameCorners(points);
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));
    ctx.closePath();ctx.strokeStyle=valid?'#80f3e0':'#ff976c';
    ctx.lineWidth=Math.max(2,2*w/Math.max(1,stage.clientWidth));ctx.stroke();
    handles.forEach((button,i)=>{
      button.style.left=points[i][0]*100+'%';button.style.top=points[i][1]*100+'%';
      button.setAttribute('aria-pressed',String(active===i));
    });
    const [x,y]=points[active];
    readout.textContent=valid?frameCornerNames[active]+' · '+Math.round(x*100)+'% from left, '+Math.round(y*100)+'% from top.':
      'The edges cross or the selection is too narrow. Place the corners clockwise.';
    submit.disabled=!valid;
  }
  function move(x,y){
    points[active]=[Math.min(1,Math.max(0,x)),Math.min(1,Math.max(0,y))];paint();
  }
  function position(event){
    const box=stage.getBoundingClientRect();
    return [(event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height];
  }
  handles.forEach((button,i)=>{
    button.onfocus=()=>{active=i;paint();};
    button.onclick=()=>{active=i;paint();};
    button.onkeydown=event=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      if(!delta)return;
      event.preventDefault();active=i;
      const step=event.shiftKey ? .025 : .005;
      move(points[i][0]+delta[0]*step,points[i][1]+delta[1]*step);
    };
  });
  stage.onpointerdown=event=>{
    if(!event.isPrimary || event.button!==0)return;
    const target=handles.indexOf(event.target.closest('button')),[x,y]=position(event);
    if(target>=0)active=target;else move(x,y);
    drag={id:event.pointerId,dx:points[active][0]-x,dy:points[active][1]-y};
    handles[active].focus({preventScroll:true});
    stage.setPointerCapture(event.pointerId);paint();
  };
  stage.onpointermove=event=>{
    if(drag?.id!==event.pointerId)return;
    const [x,y]=position(event);move(x+drag.dx,y+drag.dy);
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=()=>{drag=null;};
  toggle.onclick=async()=>{
    if(!editor.hidden){setEditor(false);return;}
    const selected=file;
    if(!selected)return;
    try{
      loading??=frameCropSource(selected);
      const decoded=await loading;
      if(file!==selected || !panel.isConnected)return;
      source=decoded;
      canvas.width=source.width;canvas.height=source.height;
      stage.style.setProperty('--frame-ratio',String(source.width/source.height));
      setEditor(true);paint();handles[active].focus({preventScroll:true});
    }catch{if(file===selected){loading=null;status.textContent='Could not open this photograph for cropping.';}}
  };
  editor.querySelector('.frame-crop-reset').onclick=()=>{points=fullFrameCorners();active=0;paint();handles[0].focus();};
  submit.onclick=()=>{if(validFrameCorners(points))compare(file,points.map(p=>[...p]));};
  original.onclick=()=>compare(file);
  async function compare(selected,corners){
    const current=++request;
    setEditor(false);
    status.textContent=corners?'Comparing the selected TV screen…':'Comparing your photograph…';results.replaceChildren();
    original.hidden=!corners;
    if(corners)status.focus({preventScroll:true});
    try{
      const matches=await matchCatalogueFrame(corners?await correctedFrameFile(source,corners):selected);
      if(current!==request || !panel.isConnected)return;
      tools.hidden=false;
      const prefix=corners?'Screen crop · ':'';
      if(!matches.length){status.textContent=prefix+'No close match in the photo archive. A different viewpoint may look too different to identify.';return;}
      status.textContent=prefix+(matches.length===1?'One matching archive frame.':matches.length+' possible archive frames. Compare the views below.');
      results.innerHTML=matches.slice(0,4).map(({kind,entry,offset})=>{
        const pin=kind==='pin',path=pin?discoveryPinHref(entry.id):hdImagePath(entry);
        const image=pin?discoveryCaptureBase+encodeURIComponent(entry.shot):hdImageFile(entry,'thumb');
        const title=pin?entry.name:entry.title;
        const sheet=Math.floor(offset/96),column=offset%8,row=Math.floor(offset%96/8);
        const preview='<div class="frame-reference-image" role="img" aria-label="'+esc(title)+'" style="background-image:url('+ASSETS+'frame-previews/'+sheet+'.webp);background-position:'+(column/7*100)+'% '+(row/11*100)+'%">'+
          (navigator.onLine?'<img src="'+esc(image)+'" alt="">':'')+'</div>';
        return '<article class="frame-result">'+preview+'<div><small>'+esc(pin?'Map capture · '+discoveryArea(entry):pictureKind(entry.author))+'</small><h2>'+esc(title)+'</h2>'+
          '<p>'+esc(pin?entry.type:entry.caption)+'</p>'+catalogAnchor(path,pin?'Open recorded map pin':'Inspect original','class="button"')+
          (pin?' '+pinPreviewButton(path,title):'')+'</div></article>';
      }).join('');
      for(const img of results.querySelectorAll('img'))img.onerror=()=>{img.hidden=true;};
    }catch(error){if(current===request && panel.isConnected)status.textContent=error.message;}
  }
  function selectFile(selected){
    if(!selected)return;
    file=selected;source=loading=null;points=fullFrameCorners();active=0;drag=null;
    tools.hidden=true;compare(selected);
  }
  input.onchange=()=>selectFile(input.files[0]);
  panel.ondragover=event=>event.preventDefault();
  panel.ondrop=event=>{event.preventDefault();selectFile(event.dataTransfer.files[0]);};
}
function renderFrameSearch(header){
  main.innerHTML=header+'<section class="frame-search"><h2>Find a frame</h2><p>Compare a screenshot with the game photographs and map captures in this archive. Your image stays on this device.</p>'+
    '<label class="frame-file">Choose a screenshot<input type="file" accept="image/jpeg,image/png,image/webp"><small>JPEG, PNG or WebP · up to 30 MB</small></label>'+
    '<output class="frame-status" tabindex="-1" role="status"></output><div class="frame-crop-tools" hidden>'+
    '<button type="button" class="button frame-crop-open" aria-controls="frame-crop-editor" aria-expanded="false">Crop to the TV screen</button> '+
    '<button type="button" class="button quiet frame-crop-original" hidden>Compare original</button></div>'+
    '<section class="frame-crop-editor" id="frame-crop-editor" hidden aria-label="TV screen corners"><h3>Screen corners</h3>'+
    '<p id="frame-crop-help">Drag each handle to a screen corner. You can also select a handle and tap its destination, or use the arrow keys. Hold Shift for a larger move.</p>'+
    '<div class="frame-crop-space"><div class="frame-crop-stage"><canvas role="img" aria-label="Your photograph with the selected screen outlined"></canvas>'+
    frameCornerNames.map((name,i)=>'<button type="button" class="frame-corner" aria-label="'+name+' corner" aria-describedby="frame-crop-help" aria-pressed="false"><span>'+(i+1)+'</span></button>').join('')+
    '</div></div><output class="frame-crop-readout" aria-live="polite"></output><div class="frame-crop-actions">'+
    '<button class="button quiet frame-crop-reset" type="button">Reset corners</button><button class="button primary frame-crop-compare" type="button">Compare screen crop</button></div></section>'+
    '<div class="frame-results"></div></section></div>';
  mountFrameSearch();
}
