let dispatchStyleNames;
const styleFollowupWords=new Set('a an and about already any are at available barber barbers both buy can cheapest checked collected color colors colour colours cost costs did do does edition editions exact exactly find for from get got hair haircut have how i in is it its jason lucia me much my of on own owned owns pay price prices purchase qualify recorded reported sale sell sells seller sellers shop shops shown store stores tell that the their them there these they this those to tried variant variants wear what where which who will with worth would'.split(' '));
function dispatchStyleNotes(question,context,prior,matchOnly=false){
  const words=normalise(question).split(' '),phrase=' '+words.join(' ')+' ';
  const hero=words.includes('jason')?'Jason':words.includes('lucia')?'Lucia':'';
  let items=[];
  if(!dispatchStyleNames){
    dispatchStyleNames=new Map();
    for(const item of styleById.values()){
      const key=normalise(item.name);
      if(!dispatchStyleNames.has(key))dispatchStyleNames.set(key,[]);
      dispatchStyleNames.get(key).push(item);
    }
  }
  const finds=[];
  for(let i=0;i<words.length;i++){
    for(let j=Math.min(words.length,i+9);j>i;j--){
      const key=words.slice(i,j).join(' ');
      if(key.length<4 || (!key.includes(' ') && !/\b(hair|clothes|clothing|wear|jacket|shoes|pants|hairstyle|barber)\b/i.test(question)))continue;
      const group=dispatchStyleNames.get(key);
      if(group){finds.push({length:j-i,group});break;}
    }
  }
  if(finds.length)items=finds.sort((a,b)=>b.length-a.length)[0].group;
  else if(words.every(w=>styleFollowupWords.has(w))){
    if(context?.kind==='style')items=[styleById.get(context.id)];
    else if(prior?.notes[0]?.styleId)items=prior.notes.map(n=>styleById.get(n.styleId)).filter(Boolean);
  }
  if(!items.length || matchOnly)return items;
  if(window.leonidaMoreTables)return [{title:items[0].name,styleId:items[0].id,sourceName:'Wardrobe',
    text:'Shopping details could not load. Open the wardrobe record to try again.',localPath:'#catalog/style/'+items[0].id}];
  const matchesHero=items.filter(item=>!hero || styleHeroes(item).includes(hero));
  if(!matchesHero.length)return [{title:items[0].name,text:'This wardrobe archive has no entry for '+items[0].name+' for '+hero+'.',sourceName:'Wardrobe',localPath:'#catalog/style/'+items[0].id,styleId:items[0].id}];
  const colours=matchesHero.filter(item=>item.variant && phrase.includes(' '+normalise(item.variant)+' '));
  const selected=(colours.length?colours:matchesHero).slice(0,3);
  return selected.map(item=>{
    const sellers=item.shops.filter(([, ,who])=>!hero || !who || normalise(who)===normalise(hero) || normalise(who)==='both');
    const offers=[...new Set(sellers.map(([shop,area,,price,,edition])=>[shop,area,price===undefined?styleBaseQuote(item):stylePrice(price),edition].filter(Boolean).join(' · ')))];
    const pins=styleShopTargets(item),branch=pins?.size===1?[...pins.values()][0]:null;
    let text=styleTitle(item)+' · '+styleCharacter(item)+'. '+(offers.length?'Reported sellers: '+offers.slice(0,4).join('; ')+(offers.length>4?' and '+(offers.length-4)+' more':'')+'.':
      styleQuote(item)+'. No retail seller is recorded for this version.')+(branch?' The seller has one mapped branch.':'');
    if(/\b(own|owned|got|tried|checked|collected)\b/i.test(question)){
      const owners=styleHeroes(item).filter(name=>!hero || name===hero);
      text=styleTitle(item)+' · Your checklist. '+owners.map(name=>name+' · '+(styleOwned(item,name)?'checked':'unchecked')).join('. ')+'.';
    }
    return {title:styleTitle(item),text,styleId:item.id,image:styleFile(item,hero),sourceName:styleImageLabel(item,hero),
      url:item.source,localPath:'#catalog/style/'+item.id,storePath:branch?discoveryPinHref(branch.id)+'/style/'+item.id:'',score:95};
  });
}
