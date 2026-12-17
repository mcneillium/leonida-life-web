// Shared by Lens, Intel, Second Screen and For you. Journey progress is separate from saved itineraries.
let visionTrip = null, visionSequence = 0;
const visionKey = () => [STATE_KEY,state.spoilers,storyChosen(),storyLevel(),storyChapter()].join('|');
function visionPin(pin) {
  return !!pin && pin.confidence !== 'unverified' && !discoveryLater(pin) && storyPinShown(pin) &&
    intelPinOk(pin) && [discoveryName(pin),discoveryType(pin),discoveryArea(pin)].every(text=>storyTextOk(text));
}
const visionById = id => {
  const pin=discoveryRecords().byId.get(id);
  return visionPin(pin) ? pin : null;
};
const visionDistance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const visionKinds = [
  ['complete',/card|collect|magazine|stunt|jump|package/],['nature',/fish|animal|wildlife|nature/],
  ['secrets',/secret|egg|mural|streetart|mystery|meteorite|safe$/],['cars',/car|garage|vehicle|auto|gas|fuel/],
  ['style',/clothes|fashion|barber|tattoo/],['explore',/landmark|food|shop|store|bridge|park|sport|named|activity/]
];
const visionTopic = p => visionKinds.find(([,re])=>re.test(p.kind+' '+p.id+' '+normalise(discoveryType(p))))?.[0] || 'explore';
const visionTopics = visionKinds.map(([id])=>id);
function visionVotes(value) {
  return Array.isArray(value) ? value.filter(r=>Array.isArray(r) && r.length===4 &&
    ['place','car','stop'].includes(r[0]) && ['yes','near','no'].includes(r[1]) &&
    r.slice(2).every(id=>typeof id==='string' && /^[a-z0-9_-]{0,80}$/i.test(id))).slice(-60) : [];
}
// Online logistic preference model. Replay the bounded window to support forget and switching profiles.
function visionModel(memory) {
  const weights=Object.fromEntries(visionTopics.map(t=>[t,memory.likes?.includes(t) ? .72 : 0]));
  if(!memory.off) for(const [kind,answer,topic] of memory.vision) {
    if(kind!=='stop' || !visionTopics.includes(topic)) continue;
    weights[topic]+=.65*((answer==='yes'?1:0)-1/(1+Math.exp(-weights[topic])));
  }
  return weights;
}
function visionVote(kind,answer,id,correct='') {
  const memory=youMemory();
  if(memory.off || !visionVotes([[kind,answer,id,correct]]).length) return false;
  const history=memory.vision;
  if(correct && history.at(-1)?.slice(0,3).join() === [kind,answer,id].join() && !history.at(-1)[3])history.pop();
  youKeep({vision:[...history,[kind,answer,id,correct]].slice(-60)});
  return true;
}
function visionClearLikes() {
  if(visionTrip)visionTrip.liked=[];
  for(const turn of dispatchTurns)if(turn.result?.vision)turn.result.vision.liked=[];
}
function visionDNA(memory) {
  const order=Object.entries(visionModel(memory)).sort((a,b)=>b[1]-a[1]).filter(([,w])=>w>0);
  const votes=memory.off?[]:memory.vision;
  return '<div class="vision-dna">'+(memory.off?'Learning is off. Routes still use your chosen interests and map progress.':
    '<p>'+(order.length?'Your routes favour '+order.slice(0,3).map(([id])=>esc(youTopics[id].name)).join(' · ')+'.':'Choose More like this or Fewer like this to shape future journeys.')+'</p>'+
    '<p>Uses your selected interests and up to 60 choices on this device. Lens remembers ratings and corrections by record ID only. No photos are saved.</p>'+
    (votes.length?'<p>'+votes.length+' choices saved. <button class="button ghost" data-vision-reset>Clear choices</button></p>':''))+'</div>';
}
function visionRank(origin,skip=[],district='') {
  const found=discoveryFinds(), model=visionModel(youMemory()), excluded=new Set([origin.id,...skip].map(discoveryPlaceKey));
  const pool=discoveryRows().filter(p=>!found.has(p.id) && !found.has(discoveryPlaceKey(p.id)) && p.kind!=='weapon' && !excluded.has(discoveryPlaceKey(p.id)) &&
    (district?p.district===district:visionDistance(origin,p)<=48) && visionDistance(origin,p)>.1 && visionPin(p));
  return uniqueDiscoveryPlaces(pool).map(pin=>{
    const distance=visionDistance(pin,origin), topic=visionTopic(pin);
    return {pin,topic,distance,score:Math.log1p(distance)-.6*model[topic]};
  }).sort((a,b)=>a.score-b.score || a.pin.id.localeCompare(b.pin.id));
}
// Exact shortest open path over our small shortlist. No road or traffic information is inferred.
function visionOrder(start,rows,end=null) {
  let length=Infinity, best=[];
  function visit(last,left,order,distance) {
    if(distance>=length)return;
    if(!left.length) {
      const total=distance+(end?visionDistance(last,end.pin):0);
      if(total<length){best=end?[...order,end]:order;length=total;}
      return;
    }
    left.forEach((r,i)=>visit(r.pin,left.filter((_,j)=>i!==j),[...order,r],distance+visionDistance(last,r.pin)));
  }
  visit(start,rows,[],0);
  return {rows:best,length};
}
function visionTrail(trip) {
  if(!trip || trip.key!==visionKey() || !visionById(trip.origin) || !trip.ids.length || !trip.ids.every(visionById))return null;
  return {name:'Intel · '+trip.minutes+' min',stops:trip.ids.slice()};
}
function visionQuestion(question,context,previous=null,allowRetry=true) {
  if(context?.kind!=='pin')return null;
  const pin=visionById(context.id);
  if(!pin)return null;
  const follow=previous?.origin===pin.id && visionTrail(previous);
  const phrase=normalise(question);
  const constraints=journeyConstraints(phrase,pin),finish=constraints.finish;
  const words=constraints.words
    .replace(/\bwhat (?:havent i|have i not) found\b/g,'unfound')
    .replace(/\b(?:no spoilers|spoiler free|avoid spoilers)\b/g,'avoid story spoilers').trim();
  const revise=follow && (Boolean(finish || constraints.district) && !words || /^(?:make (?:it|that)|only |same (?:but|route)|focus on |(?:photos|nature|vehicles|cars|collectibles|variety) instead|just |change (?:it )?to )/.test(words));
  const time=words.match(/\b(\d+)\s*min(?:ute)?s?\b/);
  const plan=/\b(?:what (?:have i |did i |am i )?(?:missed|miss|missing)|unfound|unmarked|nearby discoveries|explore nearby|plan my time|what can i do (?:nearby|here))\b/.test(words);
  const where=/^where am i(?: now)?$/.test(words);
  const timed=time && /^(?:(?:i|ive|we|weve) (?:only )?(?:have|got) |plan (?:a )?|give me |what can (?:i|we) do (?:here |nearby )?in )?\d+\s*min(?:ute)?s?\b/.test(words);
  const retryIntent=()=>{
    const retry=allowRetry && journeyIntent(question,!!follow);
    return retry?visionQuestion(retry,context,previous,false):null;
  };
  if(!where && !plan && !timed && !revise && !(follow && finish))return retryIntent();
  if((words.match(/\b\d+\s*min(?:ute)?s?\b/g)||[]).length>1 ||
     (words.match(/\b(?:collectibles?|collectables?|vehicles?|cars?|nature|wildlife|photos?|variety)\b/g)||[]).length>1 ||
     /(?:^|\s)-\d|\d[.,-]\d/.test(question))
    return {intent:'vision',known:true,engine:'intel',notes:[],items:[],links:[],
      headline:'Choose one time in whole minutes and one focus for this journey.',chips:['I have 10 minutes','I have 20 minutes for photos']};
  const goal=words.match(/\b(collectibles?|collectables?|vehicles?|cars?|nature|wildlife|photos?|variety)\b/)?.[1];
  const focus=revise && !goal?previous.goal:/^collect/.test(goal)?'complete':/^(car|vehicle)/.test(goal)?'cars':/^(wildlife|nature)/.test(goal)?'nature':/^photo/.test(goal)?'photos':'variety';
  const extra=(revise?words.replace(/\b(?:same but|same route(?: but)?|instead|make it|make that|change it to|change to|just)\b/g,' '):words).replace(/\b(?:collectibles?|collectables?|cars?|vehicles?|nature|wildlife|photos?|variety|focus on|with|only|prioritise|show me|look for|hunt for|avoid story spoilers)\b/g,' ').replace(/\b(?:where am i|what (?:have i |did i |am i )?(?:missed|miss|missing)|what can (?:i|we) do|unfound|unmarked|nearby discoveries|explore nearby|plan my time|give me|plan a|plan|now|here|around here|nearby|from here|stops|places|please|route|i|ive|we|weve|only|got|have|in|for|and|\d+\s*min(?:ute)?s?)\b/g,' ').trim();
  if(extra)return retryIntent() || {intent:'vision',known:true,engine:'intel',notes:[],items:[],chips:[],
    headline:'This plan starts at '+discoveryName(pin)+'. Choose a starting point for the new area or ask for a time here.',
    links:[{label:'Choose a starting point',href:'#app/lens/place'}]};
  const minutes=time?Number(time[1]):revise||finish && follow?previous.minutes:20;
  const district=constraints.district || (revise && previous.district) || '';
  const destination=finish || (revise && previous.finish) || '';
  const trip=where || minutes<5 || minutes>120?null:visionPlan(pin,minutes,revise?previous.skip.slice():[],focus,destination,district);
  const headline=where?'Your starting point is '+discoveryName(pin)+' · '+discoveryArea(pin)+'.':
    !trip?'Choose between 5 and 120 minutes.':trip.ids.length?
    (district?'Explore '+district+' from ':'Explore near ')+discoveryName(pin)+'.':
    trip.finish?'I couldn’t find a matching route ending at '+journeyEnds[trip.finish]+'. Try a different starting point or goal.':
    'No matching stops nearby. Try another goal or starting point.';
  return {intent:'vision',known:true,engine:'intel',notes:[],items:[],headline,vision:trip,links:[{label:'Starting point',href:discoveryPinHref(pin.id)}],
    chips:trip?.ids.length?['Make it 10 minutes','Make it 30 minutes','Only collectibles','Only photos'].filter(x=>normalise(x)!==words):
      ['What have I missed nearby?','I have 10 minutes','I have 30 minutes']};
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-vision-reset')){visionClearLikes();youKeep({vision:[]});youRedraw('[data-you-on]');}
  if(button.closest('.vision-route'))visionRouteAction(button);
});

// North-up Field Atlas crops. Compare local contrast at multiple scales using a summed-area table.
// Search the bundled overview only. This is deliberately independent of GPS and of the game's HUD.
let visionAtlas;
function visionIntegral(image,width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,0,0,width,height);
  const rgba=ctx.getImageData(0,0,width,height).data, stride=width+1;
  const sums=new Float64Array(stride*(height+1));
  for(let y=1,i=0;y<=height;y++) {
    let sum=0;
    for(let x=1;x<=width;x++,i+=4){
      sum+=(rgba[i]+2*rgba[i+1]+rgba[i+2])/4;
      sums[y*stride+x]=sums[(y-1)*stride+x]+sum;
    }
  }
  canvas.width=0;
  return {sums,stride};
}
function visionPatch({sums,stride},left,top,w,h,n,values) {
  let sum=0,squared=0;
  for(let y=0,k=0;y<n;y++) {
    const a=top+Math.round(y*h/n), b=top+Math.round((y+1)*h/n);
    for(let x=0;x<n;x++,k++) {
      const c=left+Math.round(x*w/n), d=left+Math.round((x+1)*w/n);
      const v=values[k]=(sums[b*stride+d]+sums[a*stride+c]-sums[a*stride+d]-sums[b*stride+c])/((b-a)*(d-c));
      sum+=v;squared+=v*v;
    }
  }
  return Math.sqrt(Math.max(0,squared-sum*sum/(n*n)));
}
async function visionLocate(source) {
  const W=336,H=480,ratio=source.width/source.height;
  if(ratio<.55 || ratio>1.85)return null;
  if(!visionAtlas) {
    const img=new Image();img.src=ASSETS+'discovery/overview.webp';await img.decode();
    visionAtlas=visionIntegral(img,W,H);
  }
  const sample=visionIntegral(source,128,128);
  function scorer(n) {
    const template=new Float32Array(n*n), patch=new Float32Array(n*n);
    const length=visionPatch(sample,0,0,128,128,n,template);
    if(length<n*4)return null;
    const mean=template.reduce((a,b)=>a+b)/template.length;
    for(let k=0;k<template.length;k++)template[k]=(template[k]-mean)/length;
    return (x,y,w,h)=>{
      const size=visionPatch(visionAtlas,x,y,w,h,n,patch);
      if(size<n*3)return -1;
      let dot=0;
      for(let k=0;k<patch.length;k++)dot+=patch[k]*template[k];
      return dot/size;
    };
  }
  const score=scorer(8), precise=scorer(16);
  if(!score || !precise)return null;
  const candidates=[];
  for(let w=32;w<=224;w=Math.round(w*1.12)) {
    const h=Math.round(w/ratio), step=Math.max(2,Math.round(w/16));
    if(h<24 || h>260)continue;
    for(let y=0;y<=H-h;y+=step)for(let x=0;x<=W-w;x+=step) {
      const s=score(x,y,w,h);
      if(s>.57)candidates.push({x,y,w,h,s});
    }
  }
  const best=[];
  for(const r of candidates.sort((a,b)=>b.s-a.s).slice(0,40)){
    let winner={s:-1};
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++) {
      const w=Math.round(r.w*(1+k*.032)),h=Math.round(w/ratio);
      const x=r.x+Math.round((r.w-w)/2+i*r.w/48),y=r.y+Math.round((r.h-h)/2+j*r.w/48);
      if(x<0 || y<0 || x+w>W || y+h>H)continue;
      const s=precise(x,y,w,h);
      if(s>winner.s)winner={s,x:x+w/2,y:y+h/2,w};
    }
    if(winner.s>0)best.push(winner);
  }
  const first=best.sort((a,b)=>b.s-a.s)[0];
  if(!first)return null;
  const other=best.find(r=>visionDistance(first,r)>first.w*.16);
  return {x:discoveryWorld.x+first.x/W*discoveryWorld.w,y:discoveryWorld.y+first.y/H*discoveryWorld.h,
    score:first.s,margin:first.s-(other?.s || .55)};
}
function visionAcceptMap(match) {
  // Ridge logistic fit, see review/lens-eval/atlas-crops.py. Require log odds >= 2.2.
  return match && -5.321+31.508*(match.score-.8)+20.903*match.margin>=2.2;
}

// Route concrete services through the typed search before the older generic "near this pin" answer.
// The selected pin fills a missing origin only. A named district or a different landmark takes precedence.
async function visionService(question,anchor,prior) {
  const words=normalise(question);
  if(!/\b(?:nearest|closest|near|nearby|around|within|from here|find|where|show|looking for|what about|how about)\b/.test(words))return null;
  await latePart('intel');
  const result=await intelAnswer(question,{prior:prior?.query?.type==='pins'?prior:null});
  const query=result?.query;
  if(query?.type==='pin' && query.pending?.pins) {
    return query.originChoices?.includes(anchor.id)?intelGuard(intelFromPin(query.pending,anchor)):result;
  }
  if(query?.type!=='pins' || !query.pins || query.count)return null;
  if(query.awaitingOrigin && query.place?.anchorId===anchor.id)return intelGuard(intelFromPin(query,anchor));
  if(query.place || query.withinArea || query.near && !query.awaitingOrigin && /\b(?:map centre|map center)\b/.test(words))return result;
  if(/\b(?:near|from|at|in|to|by|around) (?!here\b|this (?:pin|place|spot)\b|me\b|us\b)/.test(words) && !query.awaitingOrigin)return result;
  return intelGuard(intelFromPin(query,anchor));
}
