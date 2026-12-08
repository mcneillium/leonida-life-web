/* Menu names and ordering follow the supplied console photographs. Pin filters use local atlas records. */
const pinTypes=(...types)=>row=>types.includes(row.type);
const shopStyle=pattern=>row=>row.type==='Clothes shop' && pattern.test(row.description+' '+row.name);
const placeName=pattern=>row=>pattern.test(row.name);
const diveSite=row=>row.type==='Treasure' && /dive site|shipwreck|sunken|underwater/i.test(row.name+' '+row.description);
const legendGroups=[
  ['Personal','arrow',[
    ['Lucia','arrow','mark'],["Lucia’s Vehicle",'standout-vehicle','mark'],["Jason’s Vehicle",'standout-vehicle','mark'],
    ['Y Hotel','safehouse',row=>row.id==='safehouse-005'],['Big House Storage Inc','garage',row=>/^Big House Storage Inc\.?$/i.test(row.name)],
    ['Marker','star','mark'],['Garages','garage',pinTypes('Garage')],['Cash Deposits','atm',row=>/cash deposit/i.test(row.name)]]],
  ['Places','map',[
    ['Safehouses','safehouse',pinTypes('Safehouse')],['Landmarks','landmark',pinTypes('Landmark')],['Bus Stops','bus-stop',pinTypes('Bus stop')]]],
  ['Money','safe',[
    ['ATMs','atm',pinTypes('ATM')],['Banks','bank',pinTypes('Bank')],['Safes','safe',pinTypes('Safe')]]],
  ['Activities','gym',[
    ['Gyms','gym',pinTypes('Gym')],['Golf','golf',pinTypes('Golf','Mini golf')],['Races','race',pinTypes('Race')]]],
  ['Exploration','search',[
    ['Meditate Around Leonida','meditation',pinTypes('Meditation spot')],['Find Cars for Wyman','vehicle-request',pinTypes('Wyman Car')],
    ['Search the Dive Sites','treasure',diveSite],
    ['Stunt Spots'],['Stunt Jumps','stunt-jump',pinTypes('Stunt jump')],['Base Jumps','base-jump',pinTypes('BASE jump')],
    ['Collectors'],['Kenton','fence',placeName(/^Kenton$/i)],['Pawn Shops','fence',row=>['Pawn shop','Ammu-Nation'].includes(row.type)&&/pawn/i.test(row.name)],
    ['Points of Interest'],['Basketball Hoops','basketball',pinTypes('Basketball hoop')],['WAiNK Locations','waink-landmark',row=>/^waink /i.test(row.type)],
    ['Underwater Discoveries','treasure',row=>/underwater|submerged|sunken wreck/i.test(row.name+' '+row.description)]]],
  ['Vehicles','standout-vehicle',[
    ['Standout Vehicles','standout-vehicle',pinTypes('Standout vehicle')],['Mod Shops','pay-n-spray',pinTypes('Mod shop')],['Car Washes','car-wash',pinTypes('Car wash')]]],
  ['Weapons','weapon-spawn',[
    ['Ammu-Nation','ammu-nation',pinTypes('Ammu-Nation')],['Weapon Pickups','weapon-spawn',pinTypes('Weapon pickup')],['Shooting Ranges','shooting-range',pinTypes('Shooting range')]]],
  ['Style','clothing',[
    ['Casual & Street','clothing',shopStyle(/Style: (Casual|Streetwear)|streetwear store/i)],['Sportswear','clothing',shopStyle(/Style: Sportswear/i)],
    ['Formal','clothing',shopStyle(/Style: Formal/i)],['Souvenir & Swimwear','clothing',shopStyle(/souvenir|swimwear/i)],['Thrift','clothing',shopStyle(/thrift/i)],
    ['Footwear','footwear',pinTypes('Shoe shop')],['Hair & Beauty','haircut',pinTypes('Hair salon')],['Tattoos','tattoo',pinTypes('Tattoo parlour')],['Electronics','electronics',pinTypes('Electronics')]]],
  ['Food & Drink','food',[
    ['Convenience Stores','convenience-store',pinTypes('Convenience store')],
    ['Fast Food','burger',row=>row.type==='Food and drink' && /fast[- ]food|burger chain|Burger Shot|Cluckin. Bell/i.test(row.name+' '+row.description)],
    ['Cafes & Takeout','food',pinTypes('Café and takeout','Cafe Takeout')],['Liquor Stores','liquor-store',pinTypes('Liquor store')],
    ['Bars','bar',pinTypes('Bar')],['Street Food','street-food',pinTypes('Street food')]]]
];
const legendSymbols={arrow:'➤',star:'★',meditation:'◉'};
const legendDrawings={
  burger:'M3 11c.3-9 17.7-9 18 0H3zm0 4h18M4 19h16',
  food:'M4 2v8m3-8v8m3-8v8M4 8q0 5 3 5t3-5M7 13v9M19 2q-5 4-5 12h5m0-12v20',
  map:'m2 4 7-2 6 3 7-2v16l-7 2-6-3-7 2zM9 2v16m6-13v16',
  search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0zm-1 5 7 7'
};
function legendIcon(key){
  if(legendDrawings[key])return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+legendDrawings[key]+'"/></svg>';
  if(legendSymbols[key])return '<i aria-hidden="true" class="legend-symbol '+key+'">'+legendSymbols[key]+'</i>';
  return '<img alt="" src="life/assets/discovery/icons/pins/'+key+'.webp">';
}
const legendRows=new Map(legendGroups.flatMap(([group,,rows])=>rows.filter(r=>r.length>1).map(row=>[group+'/'+row[0],row])));
function validAtlasMarks(marks){
  return plain(marks) && Object.entries(marks).every(([key,point])=>
    legendRows.get(key)?.[2]==='mark' && plain(point) && validDiscoveryPoint(point.x,point.y));
}
function legendMatch(key,row){
  const test=legendRows.get(key)?.[2];
  return typeof test==='function' && test(row);
}
// Is this row in the menu? Not while its label names somebody from later, nor, for a row that is one home, while that home is held.
function legendOpen([label,,test]){
  if(!storyTextOk(label,storyPinReach()))return false;
  return typeof test!=='function' || !discoveryLaterPins().held.size || discoveryRecords().rows.some(row=>!discoveryHeld(row) && test(row)) || !discoveryRecords().rows.some(test);
}
function mountAtlasLegend(view){
  const stage=view.canvas.parentElement, anchor=document.createComment('Map viewport');
  stage.before(anchor);
  const toggle=document.createElement('button');toggle.type='button';toggle.className='legend-launch';
  toggle.textContent='Map legend';toggle.setAttribute('aria-haspopup','dialog');stage.append(toggle);
  const dialog=document.createElement('dialog');dialog.className='atlas-legend';dialog.setAttribute('aria-label','Field Atlas map legend');
  dialog.innerHTML='<section class="legend-panel"><header><h2></h2><button type="button" data-l="hide" aria-label="Show map">›</button></header><div class="legend-browser"><nav aria-label="Map categories"></nav><div class="legend-rows"></div></div></section><div class="legend-world"></div><div class="legend-commands"><button type="button" data-l="categories">Categories</button><button type="button" data-l="voice">Voice briefing</button><button type="button" data-l="centre">Recenter</button><button type="button" data-l="close">Close legend</button></div>';
  view.page.append(dialog);
  const list=dialog.querySelector('.legend-rows'),nav=dialog.querySelector('nav'),heading=dialog.querySelector('h2');
  let group=0,sub='',limit=35;
  const current=()=>legendGroups[group];
  const keyFor=label=>current()[0]+'/'+label;
  const activeMark=()=>state.atlasMarks?.[sub];
  const actionable=(action,text)=>'<button type="button" data-l="'+action+'">'+esc(text)+'</button>';
  function drawNav(){
    nav.innerHTML=legendGroups.map(([name,glyph],i)=>'<button type="button" data-group="'+i+'" aria-label="'+esc(name)+'" title="'+esc(name)+'" aria-pressed="'+(group===i)+'">'+legendIcon(glyph)+'</button>').join('');
  }
  function draw(){
    const [name,,rows]=current();heading.textContent=sub?legendRows.get(sub)[0]:name;
    dialog.dataset.category=name;
    if(!sub){
      list.innerHTML=rows.filter(legendOpen).map(([label,icon])=>icon?'<button type="button" data-row="'+esc(label)+'" aria-pressed="'+(view.legend===keyFor(label))+'">'+legendIcon(icon)+'<span>'+esc(label)+'</span><b aria-hidden="true">›</b></button>':'<h3>'+esc(label)+'</h3>').join('');
    }else{
      const row=legendRows.get(sub);
      let content=actionable('back','‹ '+name);
      if(row[2]==='mark'){
        const mark=activeMark();
        content+='<p>'+ (mark?'Saved on this playthrough.':'Pan the map until the crosshair is over the position you want to save.')+'</p>'+actionable('save',mark?'Update to map centre':'Save map centre');
        if(mark)content+=actionable('locate','Go to saved position')+actionable('forget','Remove saved position');
      }else{
        content+='<p role="status">'+(view.matches.length?view.matches.length.toLocaleString()+' mapped locations':'No exact pin in this atlas edition.')+'</p>';
        content+=view.matches.slice(0,limit).map(r=>'<button type="button" data-pin-id="'+esc(r.id)+'">'+legendIcon(row[1])+'<span>'+esc(discoveryName(r))+'<small>'+esc(discoveryArea(r))+'</small></span><b aria-hidden="true">›</b></button>').join('');
        if(limit<view.matches.length)content+=actionable('more','More locations');
      }
      list.innerHTML=content;
    }
    dialog.classList.toggle('marking',!!sub && legendRows.get(sub)[2]==='mark');
  }
  function close(){
    if(!dialog.open)return;
    anchor.after(stage);dialog.close();toggle.focus({preventScroll:true});discoveryPaintSoon();
  }
  function open(){
    if(view.legend && legendRows.has(view.legend))group=legendGroups.findIndex(g=>g[0]===view.legend.split('/')[0]);
    sub='';dialog.classList.remove('map-only');drawNav();draw();
    dialog.querySelector('.legend-world').append(stage);dialog.showModal();nav.querySelector('[aria-pressed=true]').focus();
    discoveryPaintSoon();
  }
  view.legendDialog=dialog;view.closeLegend=close;
  toggle.onclick=open;
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(sub&&!dialog.classList.contains('map-only')){sub='';draw();list.querySelector('button')?.focus();}else close();});
  dialog.onclick=e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.hasAttribute('data-group')){group=Number(btn.dataset.group);sub='';drawNav();draw();nav.children[group].focus();list.scrollTop=0;return;}
    if(btn.dataset.row){
      sub=keyFor(btn.dataset.row);limit=35;
      if(legendRows.get(sub)[2]!=='mark'){
        view.legend=sub;view.query='';view.layer='';view.district='';view.hide=false;view.photosOnly=false;
        discoveryFilterChanged();if(view.matches.length)discoveryFit(view.matches);
      }
      draw();list.scrollTop=0;list.querySelector('button')?.focus();return;
    }
    if(btn.dataset.pinId){const pin=view.source.byId.get(btn.dataset.pinId);close();discoverySelect(pin);return;}
    switch(btn.dataset.l){
      case 'close':close();break;
      case 'hide':dialog.classList.add('map-only');dialog.querySelector('[data-l=categories]').focus();break;
      case 'categories':dialog.classList.remove('map-only');nav.children[group].focus();break;
      case 'back':sub='';draw();list.querySelector('[aria-pressed=true]')?.focus();break;
      case 'more':limit+=35;draw();list.querySelectorAll('[data-pin-id]')[limit-35]?.focus();break;
      case 'voice':close();openUtility('narration');break;
      case 'centre':discoveryFit(view.matches);break;
      case 'save':
        const previous=state.atlasMarks;
        state.atlasMarks={...previous,[sub]:{x:view.x,y:view.y}};
        if(!save()){state.atlasMarks=previous;list.querySelector('p').textContent='This position could not be saved on this device.';break;}
        draw();list.querySelector('[data-l=locate]').focus();discoveryPaintSoon();break;
      case 'forget':{
        const previous=state.atlasMarks,{[sub]:removed,...rest}=previous || {};
        state.atlasMarks=rest;
        if(!save()){state.atlasMarks=previous;list.querySelector('p').textContent='This position could not be removed on this device.';break;}
        draw();list.querySelector('[data-l=save]').focus();discoveryPaintSoon();break;
      }
      case 'locate':{
        const pos=activeMark();if(pos && validDiscoveryPoint(pos.x,pos.y)){view.x=pos.x;view.y=pos.y;view.zoom=Math.max(view.zoom,13);discoveryCameraChanged();}break;
      }
    }
  };
}
