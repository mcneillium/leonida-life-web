// Suggestions use existing pins and the same shareable itinerary that Field Atlas can save.
const dispatchRouteIntent = /\b(itinerary|tour|route)\b/i;
const dispatchRouteTopics = [
  ['Food & drink',/\b(food|drink|restaurants?|cafes?|diners?|bars?|nightclubs?|eating)\b/i,['food']],
  ['Shopping',/\b(shop\w*|stores?|boutiques?|clothes|clothing)\b/i,['shop','store']],
  ['Street art',/\b(murals?|graffiti|street art)\b/i,['mural','streetart']],
  ['Fishing',/\bfish(?:ing)?\b/i,['fishing']],
  ['Stunt spots',/\b(stunts?|jumps?)\b/i,['stunt','basejump']],
  ['Bridges',/\bbridges?\b/i,['bridge']],
  ['Basketball',/\b(basketball|hoops?)\b/i,['hoop']],
  ['Playing cards',/\bcards?\b/i,['card']],
  ['Landmarks',/\b(landmarks?|sightseeing|named places?|photo walk)\b/i,[]],
];
function dispatchItinerary(question,context){
  if(!dispatchRouteIntent.test(question) || !/\b(plan|make|build|create|give|suggest|organize|plot|take|stops?|tour)\b/i.test(question))return null;
  const source=discoveryRecords();
  const info=text=>[{title:'Field Atlas itineraries',sourceName:'Field Atlas',text,localPath:'#discover',routeHelp:true}];
  const focus=context?.kind==='pin'?source.byId.get(context.id):null;
  const phrase=' '+normalise(question)+' ';
  const types=dispatchRouteTopics.filter(([,pattern])=>pattern.test(question));
  if(types.length!==1)return info('Choose one kind of stop per itinerary. Try “Plan a three-stop food tour in Vice City” or “Plan a street art tour in Vice Beach”.');
  const [topic,,kinds]=types[0];
  // Avoid substituting a nightclub for a specifically requested restaurant or café.
  const subtypes=[
    [/\b(restaurants?|diners?)\b/i,/\b(restaurant|diner|pizzeria|pizza|eatery|fast food)\b/i],
    [/\bcafes?\b/i,/\b(cafe|coffee)\b/i],[/\bbars?\b/i,/\b(bar|pub)\b/i],
    [/\bnightclubs?\b/i,/\b(nightclub|night club)\b/i],
    [/\b(clothes|clothing|boutiques?)\b/i,/\b(clothing|clothes|boutique|apparel|fashion|swimwear|outfitter)\b/i]
  ];
  const subtypesAsked=subtypes.filter(([pattern])=>pattern.test(normalise(question)));
  const placeNames=new Set(source.rows.flatMap(p=>[p.district,...p.area.split(',').map(s=>s.trim())]).filter(Boolean));
  const area=[...placeNames].sort((a,b)=>b.length-a.length).find(name=>phrase.includes(' '+normalise(name)+' '));
  const where=area || (focus?discoveryArea(focus):'');
  if(!where)return info('Which part of Leonida should the route cover? Include a district such as Vice City, Ambrosia or Port Gellhorn, or ask from an open map pin.');
  const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  const requested=normalise(question).match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:stop|stops|places?|restaurants?|shops?|bridges?|murals?|landmarks?)\b/);
  const count=requested?(numbers[requested[1]] ?? Number(requested[1])):3;
  if(count<1 || count>10)return info('Choose between 1 and 10 stops for a suggested route.');
  const found=discoveryFinds();
  const matchArea=p=>!area || [p.district,...p.area.split(',')].some(s=>normalise(s)===normalise(area));
  const pins=uniqueDiscoveryPlaces((kinds.length?source.rows:source.landmarks).filter(p=>
    (!kinds.length || kinds.includes(p.kind)) && discoveryPlaceKey(p.id)!==discoveryPlaceKey(focus?.id) && !found.has(p.id) &&
    (!subtypesAsked.length || subtypesAsked.some(([,pattern])=>pattern.test(normalise((shown=>[shown.name,shown.type,shown.description,shown.service])(discoveryShown(p)).join(' '))))) &&
    p.confidence!=='unverified' && matchArea(p) && !discoveryLater(p) && catalogVisible({data:{pin:p}})));
  if(!pins.length)return info('No unmarked '+topic.toLowerCase()+' pins matched '+where+' with your current visibility settings.');
  const center=discoveryData.districts.find(([name])=>area && normalise(name)===normalise(area));
  let cursor=focus || (center?{x:center[1],y:center[2]}:
    {x:pins.reduce((sum,p)=>sum+p.x,0)/pins.length,y:pins.reduce((sum,p)=>sum+p.y,0)/pins.length});
  const stops=[];
  for(let i=0;i<count && pins.length;i++){
    pins.sort((a,b)=>Math.hypot(a.x-cursor.x,a.y-cursor.y)-Math.hypot(b.x-cursor.x,b.y-cursor.y) || a.id.localeCompare(b.id));
    cursor=pins.shift();stops.push(cursor);
  }
  const name=(topic+' · '+(area || focus.name)).slice(0,64).trim();
  const trail={name,stops:stops.map(p=>p.id)};
  const text=stops.map((p,i)=>(i+1)+'. '+p.name).join('\n')+
    '\nField Atlas links unmarked stops by straight-line proximity.'+(stops.length<count?' Only '+stops.length+' matched.':'');
  return [{title:name,text,localPath:discoveryTrailHash(trail),itinerary:trail,sourceName:'Field Atlas'},
    ...stops.map(p=>dispatchPinNote(p))];
}
