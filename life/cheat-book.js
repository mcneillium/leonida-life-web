function storyCheatNote(title,sequence,unlocks) {
  const arrows={Up:'↑',Right:'→',Down:'↓',Left:'←'};
  const evidence=unlocks.find(row=>row.d_pad===sequence.map(key=>arrows[key]).join(' '));
  const disputed=title==='Raise heat level' && evidence?.name==='Lower / Escape Heat Level';
  const unlock=evidence && !disputed?' HintAtlas lists this unlock requirement. '+evidence.unlock_requirement+'.':'';
  return (disputed?'Sources disagree on whether this sequence raises or lowers heat. Check its effect in Progress → Cheats.':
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
    const rows=all.filter(row=>(revealed||visible(row)) && normalise(row.title).includes(normalise(search.value)));
    list.innerHTML=rows.map(row=>'<option value="'+esc(row.id)+'">'+esc(row.title)+'</option>').join('');
    if(rows.some(row=>row.id===previous))list.value=previous;
    list.disabled=!rows.length; step=0;paint();
  }
  function paint() {
    const item=all.find(row=>row.id===list.value);
    if(!item){
      reader.innerHTML=!revealed && all.some(row=>!visible(row))?
        '<p>Your spoiler settings hide Chapter 5 codes.</p><button class="button" data-cheat="reveal">Show story codes for this visit</button>':
        '<p role="status">No matching codes. Try a different search.</p>';
      return;
    }
    const xbox=controller.value==='xbox', seq=item.sequence;
    reader.innerHTML='<article><h2>'+esc(item.title)+'</h2><p>'+esc(item.summary)+'</p>'+
      '<p>Open the phone with D-pad Up. Hold <kbd>'+(xbox?'LB':'L1')+'</kbd> and press <kbd>'+(xbox?'RB':'R1')+'</kbd>, then enter the sequence.</p>'+
      cheatSequence(seq,controller.value,step)+
      '<p class="cheat-progress" aria-live="polite">'+(step<seq.length?'Step '+(step+1)+' of '+seq.length+' · '+esc(seq[step]):'Sequence complete')+'</p>'+
      '<div class="cheat-actions"><button class="button" data-cheat="previous" '+(!step?'disabled':'')+'>Previous</button>'+
      '<button class="button primary" data-cheat="'+(step===seq.length?'restart':'next')+'">'+(step===seq.length?'Start again':'Next input')+'</button></div></article>';
  }
  page.addEventListener('click',event=>{
    const action=event.target.closest('[data-cheat]')?.dataset.cheat;if(!action)return;
    if(action==='reveal'){revealed=true;choose();return;}
    step=action==='restart'?0:step+(action==='next'?1:-1);paint();
    const target=reader.querySelector('[data-cheat="'+action+'"]:not(:disabled)')||reader.querySelector('.primary');
    target?.focus({preventScroll:true});
  });
  search.oninput=choose; list.onchange=()=>{step=0;paint();}; controller.onchange=paint; choose();
}
