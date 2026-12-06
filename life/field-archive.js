hdPhotos.push(...publisherScenes);

function renderPublisherScenes(header) {
  const regionNames = new Set(['Vice City','Leonida Keys','Grassrivers','Port Gellhorn','Ambrosia','Mount Kalaga']);
  const section = (title,items) => '<section><h2>'+title+'</h2><div class="hd-grid">'+hdTiles(items)+'</div></section>';
  main.innerHTML = header + section('Across Leonida',publisherScenes.filter(item=>regionNames.has(item.region))) +
    section('People and scenes',publisherScenes.filter(item=>!regionNames.has(item.region))) +
    '<section><h2>Rockstar motion artwork</h2><div class="scene-films">' + publisherSequences.map(item =>
      '<figure><video controls playsinline preload="none" aria-label="'+esc(item.title)+'" poster="'+esc(item.poster)+
      '" src="'+esc(item.file)+'"></video><figcaption>'+esc(item.title)+' · '+item.seconds+' s</figcaption></figure>').join('') +
    '</div></section><section><h2>From the production archive</h2>'+
    '<p>Rockstar donated development material from GTA VI to the Bibliothèque nationale de France. Its December 2026 press dossier describes a nearby display at mk2 Bibliothèque featuring a Vice City Manatees helmet, jersey and football alongside character clothing. The display runs from 3 to 30 December.</p>'+
    '<a class="button quiet" href="#credits" data-action="drawer-link">Production sources in Credits</a></section></div>';
  syncHdDetail('scenes');
}

function renderTrophyCabinet(header) {
  main.innerHTML=header+'<div class="hd-filters"><label>Find a trophy<input type="search" maxlength="100"></label>'+
    '<label>Trophy grade<select><option value="">All grades</option>'+
    [...new Set(trophyArchive.map(row=>row.tier))].map(tier=>'<option>'+esc(tier)+'</option>').join('')+
    '</select></label></div><p class="hd-result-count" role="status"></p><div class="trophy-cabinet"></div></div>';
  const list=main.querySelector('.trophy-cabinet'), query=main.querySelector('input'), grade=main.querySelector('select');
  const revealed=new Set(), focusId=location.hash.split('/')[2];
  function update() {
    const terms=normalise(query.value).split(' ').filter(Boolean);
    const rows=trophyArchive.filter(row=>{
      if(grade.value && row.tier!==grade.value)return false;
      const hidden=state.spoilers && row.hidden && !revealed.has(row.id);
      const searchable=normalise(hidden?'Hidden trophy '+row.tier:[row.title,row.requirement,row.tier].join(' '));
      return terms.every(word=>searchable.includes(word));
    });
    main.querySelector('.hd-result-count').textContent=rows.length+' shown · '+state.earnedTrophies.length+' of '+trophyArchive.length+' earned';
    list.innerHTML=rows.map(row=>{
      const hidden=state.spoilers && row.hidden && !revealed.has(row.id);
      const name=hidden?'Hidden trophy':row.title;
      return '<article id="award-'+esc(row.id)+'" tabindex="-1">'+(hidden?'<span class="trophy-mask" aria-hidden="true">?</span>':
        '<img loading="lazy" width="80" height="80" alt="" src="'+esc(row.file)+'">')+
        '<div><small>'+esc(row.tier)+(row.score===null?'':' · '+row.score+' G')+'</small><h3>'+esc(name)+'</h3>'+
        (hidden?'<button type="button" class="button quiet" data-reveal-award="'+esc(row.id)+'">Reveal trophy</button>':
        '<p>'+esc(row.requirement)+'</p><label><input type="checkbox" data-earned-award="'+esc(row.id)+'"'+
        (state.earnedTrophies.includes(row.id)?' checked':'')+'> Earned</label>')+'</div></article>';
    }).join('');
  }
  query.oninput=grade.onchange=update;
  list.onclick=event=>{
    const button=event.target.closest('[data-reveal-award]');
    if(button){revealed.add(button.dataset.revealAward);update();document.getElementById('award-'+button.dataset.revealAward)?.focus();}
  };
  list.onchange=event=>{
    const checkbox=event.target.closest('[data-earned-award]');
    if(!checkbox)return;
    const id=checkbox.dataset.earnedAward;
    state.earnedTrophies=state.earnedTrophies.filter(value=>value!==id);
    if(checkbox.checked)state.earnedTrophies.push(id);
    save();update();list.querySelector('[data-earned-award="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
  };
  update();
  if(focusId)document.getElementById('award-'+focusId)?.focus();
}
