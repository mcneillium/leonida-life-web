// Words a player might type for a code that are not in its title ("money" for "$250,000"). Groups only; no new facts.
const cheatWordGroups=[[/\$|money/i,'money cash dollars rich'],[/wanted|heat/i,'police cops wanted heat stars'],[/^spawn /i,'vehicle vehicles spawn car'],
  [/repair|nitrous/i,'vehicle car'],[/filter/i,'filter filters camera screen look visual'],[/ammo|reload|weapon|shotgun|explosive|exploding/i,'weapon weapons gun guns ammo'],
  [/armour|damage|parachute|focus/i,'health protection armor'],[/weather|time/i,'weather time clock world']];
const cheatSearchText=row=>normalise(row.title+' '+cheatWordGroups.filter(([test])=>test.test(row.title)).map(group=>group[1]).join(' '));
const cheatMatches=(row,query)=>{const text=cheatSearchText(row);return normalise(query).split(' ').filter(word=>word && word!=='cheat' && word!=='cheats' && word!=='code' && word!=='codes').every(word=>text.includes(word));};
// The sentence that says how a code is unlocked can give away story progress, so it is cut out while spoilers hide the row.
const cheatUnlockMark=' To unlock it: ', cheatUnlockEnd=' Save your game first.';
function cheatSummary(row,shown) {
  const from=row.summary.indexOf(cheatUnlockMark), to=row.summary.indexOf(cheatUnlockEnd);
  return shown || from<0 || to<from ? row.summary : row.summary.slice(0,from)+row.summary.slice(to);
}

// Where the guides disagree with HintAtlas's list, the note says what each has. Read on 8 December 2026 (DATA_SOURCES.md).
const cheatUnlockNotes={'Cycle weather':'Finish the main story, two guides say. A third says revealing the whole map instead.',
  '$250,000':'Finish the main story, two guides say. A third says making $250,000 from fenced goods instead.'};
function storyCheatNote(title,sequence,unlocks) {
  const arrows={Up:'↑',Right:'→',Down:'↓',Left:'←'};
  const evidence=unlocks.find(row=>row.d_pad===sequence.map(key=>arrows[key]).join(' '));
  const disputed=title==='Raise heat level' && evidence?.name==='Lower / Escape Heat Level';
  const unlock=evidence && !disputed?cheatUnlockMark+(cheatUnlockNotes[title] || evidence.unlock_requirement+' (from one community list).'):'';
  return (disputed?'Guides disagree on whether this sequence raises or lowers heat. Check its effect in Progress → Cheats.':
      'After finishing the story, open Progress → Cheats.'+unlock)+' Save your game first. Using a cheat suspends saving and achievements for the session.';
}

function cheatSequence(sequence,platform,active=-1) {
  const prefix=platform==='xbox'?'xbox':'ps5';
  return '<ol class="cheat-sequence" aria-label="Buttons in order">'+sequence.map((input,index)=>{
    const direction=input.toLowerCase();
    const file=direction==='down'?'up':direction;
    return '<li'+(index===active?' aria-current="step"':'')+'><small>'+String(index+1).padStart(2,'0')+'</small>'+
      '<img width="48" height="48" alt="" class="pad-'+direction+'" src="'+'life/assets/controller/'+prefix+'-'+file+'.webp">'+
      '<strong>'+esc(input)+'</strong></li>';
  }).join('')+'</ol>';
}

// The codes in groups a player would look under, by their titles only: the list has no fact about what a code does beyond
// its name, so a name that does not say goes under "More codes" and nothing is guessed.
const cheatGroups=[['Money and player',/\$|focus|armour|damage|parachute|drunk/i],['Wanted and heat',/wanted|heat/i],
  ['Weapons and explosives',/ammo|reload|weapon|shotgun|explosive|exploding/i],['Vehicles',/^spawn |repair|nitrous/i],['World',/weather|time/i],['Filters',/filter$/i]];
const cheatGroupOf=row=>(cheatGroups.find(([,test])=>test.test(row.title))||['More codes'])[0];
// Within a group: the codes that are not spawns first, in the list's own order, then the spawns from A to Z.
const cheatSpawn=row=>/^spawn /i.test(row.title), cheatSpawnName=row=>row.title.replace(/^spawn (a )?/i,'');
const cheatOrder=rows=>[...rows.filter(row=>!cheatSpawn(row)),...rows.filter(cheatSpawn).sort((a,b)=>cheatSpawnName(a).localeCompare(cheatSpawnName(b),'en'))];

function drawCheatBook(main,all,visible) {
  main.innerHTML='<section class="page-shell cheat-book">'+'<header><p class="kicker">Story mode</p><h1>Cheat codes</h1><p>Keep this open beside your controller. Read each row from left to right.</p></header>'+
    '<div class="cheat-filters"><label>Find a cheat<input type="search" placeholder="Money, weather, a vehicle…" maxlength="100"></label>'+
    '<label>Controller<select name="controller"><option value="ps5">PlayStation 5</option><option value="xbox">Xbox Series X|S</option></select></label></div>'+
    '<div class="cheat-layout"><nav class="cheat-list" aria-label="GTA VI codes"></nav><div class="cheat-reader"></div></div>'+
    '<p><a class="button" href="#classic-codes">San Andreas cheat book · PlayStation and PC</a></p></section>';
  const page=main.querySelector('.cheat-book'), reader=page.querySelector('.cheat-reader');
  const search=page.querySelector('input'), controller=page.querySelector('[name=controller]'), list=page.querySelector('.cheat-list');
  const names=[...cheatGroups.map(group=>group[0]),'More codes'];
  let revealed=false, step=0, current=all[0]?.id||'';
  const open=new Set([all[0]?cheatGroupOf(all[0]):'']);
  const chip=row=>'<button type="button" data-code="'+esc(row.id)+'" aria-pressed="'+(row.id===current)+'">'+esc(row.title)+'</button>';
  // With something typed the matches are one flat list; with nothing typed the codes are in their groups, opened by their
  // headings, one at a time so the list stays short on a phone. The code being read keeps its place if it still matches, as the old dropdown did.
  function choose() {
    const rows=all.filter(row=>cheatMatches(row,search.value));
    if(!rows.some(row=>row.id===current)){current=rows[0]?.id||'';step=0;}
    if(search.value.trim()) list.innerHTML=rows.length?'<p class="cheat-count" role="status">'+rows.length+(rows.length===1?' code matches':' codes match')+'</p><div class="cheat-chips">'+rows.map(chip).join('')+'</div>':'';
    else {
      const reading=all.find(row=>row.id===current);if(reading){open.clear();open.add(cheatGroupOf(reading));}
      list.innerHTML=names.map((name,index)=>{
      const inside=cheatOrder(rows.filter(row=>cheatGroupOf(row)===name));
      return inside.length?'<section class="cheat-group"><h2><button type="button" data-group="'+esc(name)+'" aria-expanded="'+open.has(name)+'" aria-controls="cheat-group-'+index+'">'+
        '<span>'+esc(name)+'</span><small>'+inside.length+'</small></button></h2><div class="cheat-chips" id="cheat-group-'+index+'"'+(open.has(name)?'':' hidden')+'>'+inside.map(chip).join('')+'</div></section>':'';
      }).join('');
    }
    paint();
  }
  function paint() {
    const item=all.find(row=>row.id===current);
    for(const button of list.querySelectorAll('[data-code]'))button.setAttribute('aria-pressed',String(button.dataset.code===current));
    if(!item){
      reader.innerHTML='<p role="status">No matching codes. Try "money", "wanted", "weapons", "spawn" or "filter".</p>';
      return;
    }
    const xbox=controller.value==='xbox', seq=item.sequence;
    const shown=revealed||visible(item);
    reader.innerHTML='<article><p class="cheat-back"><button type="button" class="button quiet" data-cheat="list">All codes</button></p><h2>'+esc(item.title)+'</h2><p>'+esc(cheatSummary(item,shown))+'</p>'+
      (shown||cheatSummary(item,false)===item.summary?'':'<p class="cheat-hidden">How this code is unlocked is hidden by your spoiler setting. <button class="button quiet" data-cheat="reveal">Show it for this visit</button></p>')+
      '<p>Open the phone with D-pad Up. Hold <kbd>'+(xbox?'LB':'L1')+'</kbd> and press <kbd>'+(xbox?'RB':'R1')+'</kbd>, then enter the sequence.</p>'+
      cheatSequence(seq,controller.value,step)+
      '<p class="cheat-progress" aria-live="polite">'+(step<seq.length?'Step '+(step+1)+' of '+seq.length+' · '+esc(seq[step]):'Sequence complete')+'</p>'+
      '<div class="cheat-actions"><button class="button" data-cheat="previous" '+(!step?'disabled':'')+'>Previous</button>'+
      '<button class="button primary" data-cheat="'+(step===seq.length?'restart':'next')+'">'+(step===seq.length?'Start again':'Next input')+'</button></div></article>';
  }
  page.addEventListener('click',event=>{
    const group=event.target.closest('[data-group]'), code=event.target.closest('[data-code]');
    if(group){
      const name=group.dataset.group, shown=!open.has(name);
      open.clear();if(shown)open.add(name);
      for(const other of list.querySelectorAll('[data-group]')){
        const on=other===group&&shown;
        other.setAttribute('aria-expanded',String(on));list.querySelector('#'+other.getAttribute('aria-controls')).hidden=!on;
      }
      // Closing the group above can move this heading out of sight on a phone.
      const at=group.getBoundingClientRect();if(at.top<0||at.bottom>innerHeight)group.scrollIntoView({block:'nearest'});
      return;
    }
    if(code){
      current=code.dataset.code;step=0;paint();
      // On a phone the code is below the list: bring it up and put the reader there. Side by side, the list keeps focus.
      const box=reader.getBoundingClientRect();
      if(box.top>innerHeight*.6||box.top<0){
        const title=reader.querySelector('h2');title?.setAttribute('tabindex','-1');title?.focus({preventScroll:true});
        reader.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      }
      return;
    }
    const action=event.target.closest('[data-cheat]')?.dataset.cheat;if(!action)return;
    if(action==='list'){
      // Back to the code that was chosen, in its group or among the matches.
      const chosen=list.querySelector('[data-code][aria-pressed=true]')||list.querySelector('button')||search;
      chosen.focus({preventScroll:true});chosen.scrollIntoView({block:'center'});return;
    }
    if(action==='reveal'){revealed=true;paint();reader.querySelector('h2')?.setAttribute('tabindex','-1');reader.querySelector('h2')?.focus({preventScroll:true});return;}
    step=action==='restart'?0:step+(action==='next'?1:-1);paint();
    const target=reader.querySelector('[data-cheat="'+action+'"]:not(:disabled)')||reader.querySelector('.primary');
    target?.focus({preventScroll:true});
  });
  // Not youConsole(): the instant preview of the hosted site has this file without app-you.js.
  controller.value=shellPrefs().platform==='xbox'?'xbox':'ps5';
  controller.onchange=()=>{setShellPref('platform',controller.value);setShellPref('consoleSet',true);paint();};
  search.oninput=choose; page.addEventListener('storychange',paint); choose();
}
