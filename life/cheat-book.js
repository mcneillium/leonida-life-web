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

function drawCheatBook(main,all,visible) {
  main.innerHTML='<section class="page-shell cheat-book">'+'<header><p class="kicker">Story mode</p><h1>Cheat codes</h1><p>Keep this open beside your controller. Read each row from left to right.</p></header>'+
    '<div class="cheat-filters"><label>Find a cheat<input type="search" placeholder="Money, weather, a vehicle…" maxlength="100"></label>'+
    '<label>Controller<select name="controller"><option value="ps5">PlayStation 5</option><option value="xbox">Xbox Series X|S</option></select></label>'+
    '<label>GTA VI code<select name="code"></select></label></div><div class="cheat-reader"></div>'+
    '<p><a class="button" href="#classic-codes">San Andreas cheat book · PlayStation and PC</a></p></section>';
  const page=main.querySelector('.cheat-book'), reader=page.querySelector('.cheat-reader');
  const search=page.querySelector('input'), controller=page.querySelector('[name=controller]'), list=page.querySelector('[name=code]');
  let revealed=false, step=0;
  function choose() {
    const previous=list.value;
    const rows=all.filter(row=>cheatMatches(row,search.value));
    list.innerHTML=rows.map(row=>'<option value="'+esc(row.id)+'">'+esc(row.title)+'</option>').join('');
    if(rows.some(row=>row.id===previous))list.value=previous;
    list.disabled=!rows.length; step=0;paint();
  }
  function paint() {
    const item=all.find(row=>row.id===list.value);
    if(!item){
      reader.innerHTML='<p role="status">No matching codes. Try "money", "wanted", "weapons", "spawn" or "filter".</p>';
      return;
    }
    const xbox=controller.value==='xbox', seq=item.sequence;
    const shown=revealed||visible(item);
    reader.innerHTML='<article><h2>'+esc(item.title)+'</h2><p>'+esc(cheatSummary(item,shown))+'</p>'+
      (shown||cheatSummary(item,false)===item.summary?'':'<p class="cheat-hidden">How this code is unlocked is hidden by your spoiler setting. <button class="button quiet" data-cheat="reveal">Show it for this visit</button></p>')+
      '<p>Open the phone with D-pad Up. Hold <kbd>'+(xbox?'LB':'L1')+'</kbd> and press <kbd>'+(xbox?'RB':'R1')+'</kbd>, then enter the sequence.</p>'+
      cheatSequence(seq,controller.value,step)+
      '<p class="cheat-progress" aria-live="polite">'+(step<seq.length?'Step '+(step+1)+' of '+seq.length+' · '+esc(seq[step]):'Sequence complete')+'</p>'+
      '<div class="cheat-actions"><button class="button" data-cheat="previous" '+(!step?'disabled':'')+'>Previous</button>'+
      '<button class="button primary" data-cheat="'+(step===seq.length?'restart':'next')+'">'+(step===seq.length?'Start again':'Next input')+'</button></div></article>';
  }
  page.addEventListener('click',event=>{
    const action=event.target.closest('[data-cheat]')?.dataset.cheat;if(!action)return;
    if(action==='reveal'){revealed=true;paint();reader.querySelector('h2')?.setAttribute('tabindex','-1');reader.querySelector('h2')?.focus({preventScroll:true});return;}
    step=action==='restart'?0:step+(action==='next'?1:-1);paint();
    const target=reader.querySelector('[data-cheat="'+action+'"]:not(:disabled)')||reader.querySelector('.primary');
    target?.focus({preventScroll:true});
  });
  // Not youConsole(): the instant preview of the hosted site has this file without app-you.js.
  controller.value=shellPrefs().platform==='xbox'?'xbox':'ps5';
  controller.onchange=()=>{setShellPref('platform',controller.value);setShellPref('consoleSet',true);paint();};
  search.oninput=choose; list.onchange=()=>{step=0;paint();}; page.addEventListener('storychange',paint); choose();
}
