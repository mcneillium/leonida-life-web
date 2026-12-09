/* Pause menu: the app's own menu, laid out as a rail of sections. It carries the Leonida Life wordmark,
   not the game's mark, and neutral control labels rather than console button symbols. */
const pauseSections = [
  ['Map','map','discover'],
  ['Replay character opening','intro','welcome'],
  ['Playthrough','game',[
    ['Guides','guides'],['My Session','session'],['Cheat codes','cheats'],['Routes','routes'],
    ['GTA Online','online'],['Friends','friends'],['Profiles','profiles'],['Radio','radio'],
    ['Regional atlas','atlas'],['Tonight in Leonida','tonight']]],
  ['Shops','store',[
    ['Browse','catalog'],['Clothes','catalog/group/Clothes'],['Hairstyles','catalog/group/Hairstyles'],
    ['Cars','garage'],['Character wardrobe','wardrobe'],['Reference library','catalog/gtabase']]],
  ['Help','help',[
    ['Ask Intel','assistant'],['Field encyclopedia','field'],['Leonida database','database'],
    ['The GTA legacy','legacy'],['Classic cheat book','classic-codes']]],
  ['Photo Studio','photo',[
    ['Rockstar photographs','hd/release'],['Map editions','hd/maps'],['Landmark photographs','hd/landmarks'],
    ['Match a screenshot','hd/match'],['Gallery','gallery'],['HD gallery','hd'],['Wallpapers','hd/wallpapers'],
    ['In-game pause menu','!pause'],['In-game Game menu','!game']]],
  ['About ELPABLO Studios','studio','about'],
  ['Settings','settings',[
    ['Colour scheme','@palette'],['Spoiler settings','@spoilers'],
    ['Sound settings','@sound'],['Voice studio','@narration'],['Install app','@install'],['Privacy','!privacy']]],
];
const pauseCaptures={
  pause:{src:'life/assets/gtabase/images/d08df24303b1cc565cee.webp',alt:'GTA VI pause menu',naturalWidth:832,naturalHeight:468},
  game:{src:'life/assets/gtabase/images/a4ab9aa62792cd60d80a.webp',alt:'GTA VI Game submenu',naturalWidth:832,naturalHeight:468},
};
const pausePaths={
  intro:'<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4z"/>',
  studio:'<path d="m12 2 3 6.4 7 .9-5.1 5 1.3 7-6.2-3.4-6.2 3.4 1.3-7L2 9.3l7-.9z"/>',
  map:'<path d="m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15"/>',
  game:'<path d="M4 3h14l3 3v15H3V3zm3 0v7h9V3M7 21v-7h10v7"/>',
  store:'<path d="M3 4h10l8 8-10 10-9-9z"/><circle cx="7.5" cy="8" r="1.3"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 3-3 3-3 6m0 2v.1"/>',
  photo:'<path d="M2 7h5l2-3h6l2 3h5v14H2z"/><circle cx="12" cy="13" r="4"/>',
  settings:'<path d="M4 2v7m0 5v8m8-20v12m0 5v3m8-20v3m0 5v12"/><circle cx="4" cy="11.5" r="2.5"/><circle cx="12" cy="16.5" r="2.5"/><circle cx="20" cy="7.5" r="2.5"/>',
};
const pauseGlyph=key=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+pausePaths[key]+'</svg>';
const pauseLink=(label,path,cls='pause-row')=>'<a class="'+cls+'" data-action="drawer-link" href="#'+esc(path)+'">'+esc(label)+'</a>';
let activatePauseController;
window.addEventListener('gamepadconnected',()=>activatePauseController?.());
function pauseMenuShell(){
  return '<div class="pause-rail"><div class="pause-sign" role="img" aria-label="Leonida Life"></div><div id="pause-list"></div>'+
    '<footer class="pause-credit">'+pauseLink('Credits','credits','')+'</footer></div>'+
    '<div class="pause-prompts" aria-label="Menu controls">'+pauseLink('Photo Studio','gallery','pause-photo-shortcut')+
    '<button type="button" data-pause-select>Select</button><button type="button" data-pause-back>Back</button></div>';
}
function mountPauseMenu(){
  const list=utilityDialog.querySelector('#pause-list');
  if(!list)return;
  const current=location.hash.slice(1);
  const match=pauseSections.find(([,key,links])=>typeof links==='string'?current.split('/')[0]===links:
    links.some(([,path])=>path===current || current.startsWith(path+'/')));
  let selected,branch,rootIndex=Math.max(0,pauseSections.indexOf(match));
  const rows=()=>Array.from(list.querySelectorAll('.pause-row'));
  function select(row,focus){
    if(!row)return;
    for(const item of rows())item.classList.toggle('is-selected',item===row);
    selected=row;if(focus)row.focus({preventScroll:true});
    row.scrollIntoView({block:'nearest'});
  }
  function show(group=''){
    branch=group;utilityDialog.dataset.pauseGroup=group;
    const section=pauseSections.find(s=>s[1]===group);
    const primary=()=>pauseSections.map(([title,key,dest])=>typeof dest==='string'?
      '<a class="pause-row" data-action="'+(dest==='welcome'?'studio-open':'drawer-link')+'" href="#'+dest+'">'+pauseGlyph(key)+esc(title)+'</a>':
      '<button type="button" class="pause-row" data-pause-group="'+key+'">'+pauseGlyph(key)+esc(title)+'</button>').join('');
    const sub=()=>section[2].map(([label,path])=>{
      if(path==='!privacy')return '<a class="pause-row" href="life/privacy.html">'+esc(label)+'</a>';
      if(path.startsWith('!'))return '<button type="button" class="pause-row" data-pause-capture="'+path.slice(1)+'">'+esc(label)+'</button>';
      if(path.startsWith('@'))return '<button type="button" class="pause-row" data-pause-utility="'+path.slice(1)+'">'+esc(label)+'</button>';
      return pauseLink(label,path);
    }).join('');
    list.innerHTML=(section?'<h3>'+esc(section[0])+'</h3>':'')+'<nav aria-label="'+(section?esc(section[0]):'Pause menu')+'">'+(section?sub():primary())+'</nav>';
    select(rows()[section?0:rootIndex],true);
  }
  // A group opened by a tap has a history entry of its own: leave it with Back, which then shows the first list.
  function back(){if(branch && history.state?.pauseGroup)history.back();else if(branch)show();else closeUtility();}
  const backButton=utilityDialog.querySelector('[data-pause-back]');
  backButton.onclick=back;
  utilityDialog.querySelector('[data-pause-select]').onclick=()=>selected?.click();
  list.onclick=event=>{
    const row=event.target.closest('.pause-row');if(!row)return;
    if(row.dataset.pauseGroup){rootIndex=rows().indexOf(row);cue('open');rememberPauseGroup(row.dataset.pauseGroup);show(row.dataset.pauseGroup);}
    else if(row.dataset.pauseCapture)openUtility('capture',pauseCaptures[row.dataset.pauseCapture]);
    else if(row.dataset.pauseUtility)openUtility(row.dataset.pauseUtility);
  };
  list.addEventListener('focusin',event=>{const row=event.target.closest('.pause-row');if(row && selected!==row)select(row,false);});
  list.onpointerover=event=>{const row=event.target.closest('.pause-row');if(event.pointerType==='mouse' && row && selected!==row)select(row,false);};
  function move(direction){
    const choices=rows(),i=choices.indexOf(selected);select(choices[(i+direction+choices.length)%choices.length],true);
  }
  utilityDialog.onkeydown=event=>{
    if(utilityKind!=='menu')return;
    if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();move(event.key==='ArrowDown'?1:-1);}
    else if(event.key==='ArrowLeft' || event.key==='Escape' && branch){event.preventDefault();back();}
    else if(event.key==='ArrowRight' && selected?.dataset.pauseGroup){event.preventDefault();selected.click();}
  };
  show();
  // Poll only while a standard controller is present and this menu is still mounted.
  let polling=false;
  function startPad(){
    if(polling || !navigator.getGamepads)return;
    let old=null;
    const tick=()=>{
      if(!list.isConnected || !utilityDialog.open){polling=false;return;}
      const pad=Array.from(navigator.getGamepads()).find(p=>p?.mapping==='standard');
      if(!pad){polling=false;return;}
      const held=[0,1,2,12,13].map(i=>Boolean(pad.buttons[i]?.pressed));
      if(old){
        const pressed=i=>held[i] && !old[i];
        if(pressed(0))selected?.click();
        else if(pressed(1))back();
        else if(pressed(2))utilityDialog.querySelector('.pause-photo-shortcut')?.click();
        else if(pressed(3))move(-1);
        else if(pressed(4))move(1);
      }
      old=held;requestAnimationFrame(tick);
    };
    polling=true;tick();
  }
  activatePauseController=()=>{if(list.isConnected && utilityDialog.open)try{startPad();}catch{/* Controller access is optional. */}};
  activatePauseController();
  utilityDialog.addEventListener('close',()=>{activatePauseController=null;},{once:true});
}
