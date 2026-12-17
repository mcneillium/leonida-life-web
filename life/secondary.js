let guideFilter = 'All';
let guideSearch = '';
let dragKey = '';
let pendingImport = null;
let galleryIndex = 0;

function pageHeading(label, title, description, extra = '') {
  return (
    '<header class="page-heading"><div>' +
    kicker(label) +
    '<h1>' +
    esc(title) +
    '</h1><p>' +
    esc(description) +
    '</p></div>' +
    extra +
    '</header>'
  );
}
function onlineMenuLink() {
  return '<a class="online-menu-link" href="#online" data-action="drawer-link"'+
    (route?.view==='online'?' aria-current="page"':'')+'>'+icon('waypoint')+
    '<strong>Online</strong><span>What is confirmed</span></a>';
}

// The page's frame is the template in index.html (the instant-load shell shows it too); the sourced facts come from
// online-data.js. A row says whether it is official or a press report; the sources are on Credits.
function onlineDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
}
const onlineCount = bits => (bits||0).toString(2).split('1').length-1;
function onlineSession(plan) {
  const places=[...new Set(discoveryRows().map(p=>p.district).filter(d=>d && storyTextOk(d)))].sort();
  const select=(name,label,list,value)=>'<label>'+label+'<select name="'+name+'">'+list.map(([id,text])=>
    '<option value="'+esc(String(id))+'"'+(id===value?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
  const form='<form class="online-editor">'+
    select('district','District',places.map(d=>[d,d]),plan?.district || 'Vice Beach')+
    select('goal','Activity',Object.entries(onlineGoals),plan?.goal || 'tour')+
    select('minutes','Time',onlineTimes.map(t=>[t,t+' minutes']),plan?.minutes || 30)+
    select('players','Taking turns',[1,2,3,4].map(n=>[n,n===1?'Just me':n+' people']),plan?.players || 1)+
    '<button class="online-primary">'+(plan?'Replace session':'Build session')+'</button>'+
    '<p class="online-error" role="alert" tabindex="-1"></p></form>';
  const head='<h2 tabindex="-1">Story session</h2><p>Play solo or take turns on one console. Each person gets the same number of stops. No online lobby is created.</p>';
  if(!plan)return head+form;
  const {minutes,players,district,ids,done,goal}=plan;
  const rows=ids.map(id=>visionById(id));
  const safe=places.includes(district) && rows.every(p=>onlineEligible(p,goal) && p.district===district);
  const change='<details class="online-archive"'+(safe?'':' open')+'><summary>Edit session</summary>'+form+'</details>'+
    '<button type="button" data-online-clear>Clear session</button>';
  if(!safe)return head+'<p role="status">This session has unavailable stops. Check your chapter or choose a new plan.</p><a class="online-link" href="#app/story">Review Chapters</a>'+change;
  const trail={name:'Story · '+onlineGoals[goal],stops:ids};
  return head+'<section class="online-route"><div class="online-route-head"><span>'+esc(district)+' · '+minutes+' min</span>'+
    '<h3>'+onlineGoals[goal]+'</h3><span data-online-progress role="status">'+onlineCount(done)+' of '+ids.length+' stops</span></div>'+
    '<a class="online-primary" href="'+esc(discoveryTrailHash(trail))+'">View route on map</a></section>'+
    '<p>Times are a suggested budget including travel. The route uses straight lines. Session ticks leave your map finds unchanged.</p>'+
    '<div class="online-stops">'+rows.map((p,i)=>{
      const time=Math.floor(minutes*(i+1)/ids.length)-Math.floor(minutes*i/ids.length);
      return '<div><label><input type="checkbox" data-online-tick="'+i+'"'+(done & (1<<i)?' checked':'')+'><span><small>'+
        (players>1?'Player '+(i%players+1):'Stop '+(i+1))+' · '+time+' min</small><strong>'+esc(discoveryName(p))+'</strong></span></label>'+
        '<a class="online-link" href="'+esc(discoveryPinHref(p.id))+'" aria-label="Map for '+esc(discoveryName(p))+'">Map</a></div>';
    }).join('')+'</div>'+change;
}
function wireOnline(host,book,pack) {
  const session=!pack, progress=host.querySelector('[data-online-progress]');
  const ticks=[...host.querySelectorAll('[data-online-tick]')];
  const error=host.querySelector('.online-error');
  const saveLocal=(plan,checks,paint=false)=>{
    if(book.key!==onlineStorageKey() || !host.isConnected)return false;
    try {
      if(book.raw!==localStorage.getItem(book.key)) {
        renderOnline(true);notifyUser('This plan changed in another tab. Check the latest progress.');return false;
      }
      const raw=JSON.stringify({version:1,plan,checks});
      localStorage.setItem(book.key,raw);
      Object.assign(book,{plan,checks,raw});
    } catch {notifyUser('Could not save. Check device storage and try again.');return false;}
    if(paint){
      renderOnline();
      const title=main.querySelector('[data-session] h2');
      if(title){title.focus({preventScroll:true});title.scrollIntoView({block:'start'});}
    }
    return true;
  };
  const show=bits=>{
    ticks.forEach((t,i)=>t.checked=!!(bits & (1<<i)));
    progress.textContent=onlineCount(bits)+' of '+ticks.length+(session?' stops':' steps');
    if(pack)main.querySelector('.online-packs [aria-current] b').textContent=progress.textContent;
  };
  const tick=bits=>{
    if(saveLocal(session?{...book.plan,done:bits}:book.plan,session?book.checks:{...book.checks,[pack.id]:bits}))show(bits);
    else if(host.isConnected)show(session?book.plan.done:book.checks[pack.id]);
  };
  for(const box of ticks)box.onchange=()=>tick(ticks.reduce((bits,t,i)=>bits | (Number(t.checked)<<i),0));
  host.querySelector('[data-online-clear]')?.addEventListener('click',()=>{
    if(pack){
      const bits=book.checks[pack.id]||0;
      if(bits && saveLocal(book.plan,{...book.checks,[pack.id]:0})){
        const reset=book.raw;
        show(0);notifyUser('Bonus checklist cleared.',()=>{
          if(host.isConnected && book.raw===reset)tick(bits);
          else notifyUser('The checklist changed since then.');
        });
      }
      return;
    }
    const old=book.plan;
    if(saveLocal(null,book.checks,true))onlineUndoSession(old);
  });
  function onlineUndoSession(old) {
    const {raw,key}=book;
    notifyUser('Session updated.',()=>{
      if(key!==onlineStorageKey() || location.hash!=='#online/plans')return;
      const fresh=onlineRead();
      if(fresh.raw!==raw)return notifyUser('This session has changed since then.');
      const target=main.querySelector('[data-session]');
      if(!target)return;
      try{localStorage.setItem(key,JSON.stringify({version:1,checks:fresh.checks,plan:old}));}
      catch{return notifyUser('Could not restore the session.');}
      renderOnline(true);
    });
  }
  const form=host.querySelector('.online-editor');
  if(form)form.onsubmit=e=>{
    e.preventDefault();
    const {district,goal,minutes,players}=Object.fromEntries(new FormData(form));
    if(!onlineTimes.includes(+minutes) || ![1,2,3,4].includes(+players) || !Object.hasOwn(onlineGoals,goal))return;
    const plan=onlineRoute(district,goal,+minutes,+players);
    if(!plan) {
      if (state.spoilers && !discoveryRows().some(row=>onlineEligible(row,goal))) {
        error.innerHTML='No stops for this activity are visible in any district at your chapter. Choose another activity or <a href="#app/story">review Chapters</a>.';
      } else {
        error.textContent='Too few visible stops. Try a different district or activity, or fewer players.';
      }
      error.focus();return;
    }
    const old=book.plan;
    if(saveLocal(plan,book.checks,true) && old)onlineUndoSession(old);
  };
}
function renderOnline(switched=false) {
  const book=onlineRead();
  const sections = [['status','Online'],['addons','Add-ons'],['membership','GTA+'],['plans','Plans']];
  const [,name,packId] = location.hash.split('/');
  const section = sections.some(([key])=>key===name) ? name : 'status';
  const pack = section==='addons' && onlineDirectory.packs.find(item=>item.id===packId);
  const page=document.querySelector('#online-template').content.cloneNode(true);
  // The phone header is decorative. Its local preview also works in airplane mode.
  if (!packagedAndroid && !mobileNavigation.matches && navigator.onLine && !navigator.connection?.saveData)
    page.querySelector('.online-hero img').src='https://mcneillium.github.io/leonida-life-media/life/assets/hd/vice-city-26-screen.webp';
  main.replaceChildren(page);
  const slot = main.querySelector('[data-online-facts]');
  main.querySelector('.online-plan').hidden=section!=='plans';
  const nav = '<nav class="online-sections" aria-label="Online and add-ons">'+sections.map(([key,label])=>
    '<a href="'+(key==='status'?'#online':'#online/'+key)+'"'+(section===key?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
  const reviewed='<p class="online-checked">Checked '+esc(onlineDate(onlineDirectory.reviewed))+'</p>';
  const snapshot=onlineFacts.groups.filter(group=>section==='status'?group.id!=='membership':group.id===section).map(group=>{
    const rows=onlineFacts.rows.filter(row=>row.group===group.id);
    return '<section class="online-group"><h2>'+esc(group.title)+'</h2><p>'+esc(group.intro)+'</p><ul>'+rows.map(row=>{
      const hidden=row.id==='gta-plus-benefits' && state.spoilers && (storyChapter()<3 || !storyTextOk(row.summary));
      return '<li><span class="online-status" data-status="'+row.status+'">'+(row.status==='official'?'Official':'Press report')+'</span>'+
        '<h3>'+esc(row.title)+'</h3>'+(hidden?'<p>Some rewards are hidden by your chapter setting.</p><a href="#app/story">Review Chapters</a>':'<p>'+esc(row.summary)+'</p>')+
        (row.published?'<p class="online-source">Published '+esc(onlineDate(row.published))+'</p>':'')+'</li>';
    }).join('')+'</ul></section>';
  }).join('');
  let panel='';
  if(section==='status'){
    panel='<section class="online-lead"><p class="online-label">Multiplayer availability</p><h2>Single player</h2>'+
      '<p>'+esc(onlineDirectory.availability)+'</p>'+reviewed+'</section>'+
      '<a class="online-feature" href="#online/addons">'+phoneGlyph('story')+'<strong>Find your edition bonuses</strong>'+phoneGlyph('chevron')+'</a>'+
      '<a class="online-feature" href="#online/plans">'+phoneGlyph('routes')+'<strong>'+(book.plan?'Resume Story session':'Plan a Story session')+'</strong>'+phoneGlyph('chevron')+'</a>'+
      '<details class="online-archive"><summary>Launch information and earlier reports</summary>'+snapshot+'</details>';
  }else if(section==='addons'){
    panel='<section class="online-addons"><h2>Story add-ons</h2><p>Choose your pack to check how to claim a bonus. This guide cannot see your purchases.</p>'+
      '<div class="online-packs">'+onlineDirectory.packs.map(item=>
        '<a href="#online/addons/'+item.id+'"'+(item===pack?' aria-current="page"':'')+'><small>'+esc(item.type)+'</small><strong>'+esc(item.name)+'</strong><span>'+esc(item.summary)+'</span><b>'+onlineCount(book.checks[item.id])+' of 3 steps</b></a>').join('')+'</div>'+
      (pack?'<section class="online-lead" tabindex="-1"><p class="online-label">Claim a bonus</p><h3>'+esc(pack.name)+'</h3><p>'+esc(pack.guide)+'</p></section>'+
        '<section class="online-tracker"><h3>My checklist</h3><span role="status" data-online-progress>'+onlineCount(book.checks[pack.id])+' of 3 steps</span>'+
        onlineSteps.map((step,i)=>'<label><input type="checkbox" data-online-tick="'+i+'"'+(book.checks[pack.id] & (1<<i)?' checked':'')+'>'+esc(step)+'</label>').join('')+
        '<button type="button" data-online-clear>Reset checklist</button></section>':'')+
      '<p>Looking for story DLC? We have no confirmed expansion date to list.</p>'+reviewed+'</section>';
  }else if(section==='membership'){
    panel='<p class="online-checked">Membership information checked '+esc(onlineDate(onlineFacts.checked))+'. Check your console for current terms.</p>'+snapshot;
  }
  slot.innerHTML=nav+panel;
  if(section==='plans'||pack){
    const host=pack?slot.querySelector('.online-tracker'):main.querySelector('[data-session]');
    if(!pack)host.innerHTML=onlineSession(book.plan);
    host.insertAdjacentHTML('beforeend','<p class="online-checked">Progress stays on this device for this playthrough only.</p>');
    wireOnline(host,book,pack);
  }
  // The router restores focus and scroll after rendering, including on a cold deep link.
  if(switched || pack) requestAnimationFrame(()=>{
    if(!slot.isConnected)return;
    const active=pack?slot.querySelector('.online-lead'):slot.querySelector('.online-sections [aria-current]');
    active.focus({preventScroll:true});
    active.scrollIntoView({block:pack?'center':'nearest'});
  });
}

function resumeItem() {
  const guide = [
    state.lastGuide,
    ...Object.keys(state.repeats).reverse(),
    ...Object.keys(state.records).reverse(),
  ].map((id) => findItem('guide', id));
  return guide.find(
    (item) => allowed(item, state) && readProgress(item).done > 0 && readProgress(item).first,
  );
}
function resumeCard(guide) {
  const { done, total, first } = readProgress(guide);
  return (
    '<section class="resume-card">' +
    icon('guide') +
    '<div>' +
    kicker('PICK UP WHERE YOU LEFT OFF') +
    '<h2>' +
    esc(guide.title) +
    '</h2><p>' +
    esc(first?.title || 'Objective ' + (guide.steps.indexOf(first) + 1)) +
    ' · ' +
    esc(progressLabel(done, total)) +
    '</p></div>' +
    action('resume', 'Resume guide', 'primary', guide.id) +
    '</section>'
  );
}
function renderGuides() {
  main.innerHTML =
    '<div class="page-shell">' +
    pageHeading(
      'THE FIELD LIBRARY',
      'Guides',
      'Walkthroughs, unlock requirements and rewards, organised by chapter.',
      action('spoilers', storyLevelSummary(), '', '', 'chapter'),
    ) +
    '<a class="button primary" href="'+esc(baseGuidesPath)+'">'+icon('guide')+'How-to guides</a> ' +
    action('nav','Field encyclopedia','', 'field','guide') +
    '<details class="mission-field completion-directory"><summary>100% completion and collectibles</summary><ul>' +
    ['completion-story','completion-exploration','completion-discovery','sculpture-scans','playlist-posters'].map(id=>{
      const guide=findItem('guide',id);
      return '<li><a href="'+pathFor('guides',guide)+'">'+esc(guide.title)+'</a></li>';
    }).join('')+'</ul></details>' +
    chapterReminders() +
    '<div class="library-toolbar"><label class="search-box">' +
    icon('search') +
    '<input type="search" id="guide-search" aria-label="Search the companion" maxlength="120" placeholder="Try a car, shop, card or song…" value="' +
    esc(guideSearch) +
    '"></label><div class="pills" aria-label="Library views">' +
    ['All', 'Walkthroughs', 'Mission index', 'Side missions', 'Saved', 'Completed', 'Coverage']
      .map(
        (label) =>
          '<button class="pill" type="button" aria-pressed="' +
          (guideFilter === label) +
          '" data-action="guide-filter" data-id="' +
          esc(label) +
          '">' +
          esc(label) +
          '</button>',
      )
      .join('') +
    '</div></div><div id="library-results"></div></div>';
  renderGuideResults();
}
function resultRow(item, save = false) {
  const region = findItem('region', item.region);
  const meta = {
    guide: 'Walkthrough · ' + chapterName(item.chapter),
    mission: 'Mission briefing · ' + chapterName(item.chapter),
    place: 'Map place · ' + region?.title,
    region: 'Region · ' + item.district,
    station: 'Radio preview · ' + item.category,
    entry: item.category,
  }[item.type];
  const glyph = { guide: 'guide', mission: 'chapter', place: 'place', region: 'atlas', station: 'radio', entry:'guide' }[
    item.type
  ];
  const method = {
    guide: 'guide',
    mission: 'mission',
    place: 'locate',
    region: 'explore',
    station: 'find-station',
    entry: 'entry',
  }[item.type];
  return (
    '<article class="result-row"><button class="result-main" data-action="' +
    method +
    '" data-id="' +
    item.id +
    '"><span class="row-icon">' +
    icon(glyph) +
    '</span><span><small>' +
    esc(meta) +
    '</small><strong>' +
    esc(item.title) +
    '</strong></span><span class="result-arrow" aria-hidden="true">↗</span></button><div class="result-actions">' +
    (save && ['guide', 'mission'].includes(item.type)
      ? '<button class="icon-button" data-action="add" data-id="' +
        itemKey(item) +
        '" aria-label="' +
        (sessionStop(item) ? 'In My Session' : 'Add to session') +
        '">' +
        icon(sessionStop(item) ? 'complete' : 'bookmark') +
        '</button>'
      : '') +
    '</div></article>'
  );
}
function renderGuideResults() {
  const output = main.querySelector('#library-results');
  if (!output) return;
  if (normalise(guideSearch)) {
    if (catalogWait(output, renderGuideResults)) return;
    output.innerHTML = catalogGlobal(guideSearch, true);
    if (!baseComplete) {
      const query = guideSearch;
      baseLoad().then(ok => {
        if (ok && output.isConnected && query === guideSearch) output.innerHTML = catalogGlobal(query, true);
      });
    }
    return;
  }
  const visibleGuides = companionGuides.filter((guide) => allowed(guide, state));
  const visibleMissions = missions.filter((item) => allowed(item, state));
  if (guideFilter === 'Coverage') {
    const group = (labels, value) =>
      labels
        .map(
          (label) =>
            '<tr><th scope="row">' +
            esc(label) +
            '</th><td>' +
            visibleGuides.filter((item) => value(item) === label).length +
            '</td><td>' +
            visibleMissions.filter((item) => value(item) === label).length +
            '</td></tr>',
        )
        .join('');
    const activity = [...new Set([...visibleGuides, ...visibleMissions].map((item) => item.category))].sort();
    const chapters = [...new Set([...visibleGuides, ...visibleMissions].map((item) => item.chapter))]
      .sort((a, b) => (a ?? -1) - (b ?? -1))
      .map(chapterName);
    output.innerHTML =
      '<section class="coverage"><h2>Coverage</h2><p>Your spoiler settings show ' + visibleGuides.length + ' local checklists and ' + visibleMissions.length +
      ' indexed mission briefings. A mission with a local checklist appears in both columns.</p>' +
      '<table><thead><tr><th scope="col">Chapter</th><th scope="col">Checklists</th><th scope="col">Mission index</th></tr></thead><tbody>' +
      group(chapters, (item) => chapterName(item.chapter)) +
      '</tbody></table><table><thead><tr><th scope="col">Activity</th><th scope="col">Checklists</th><th scope="col">Mission index</th></tr></thead><tbody>' +
      group(activity, (item) => item.category) +
      '</tbody></table></section>';
    return;
  }
  if (guideFilter === 'Side missions') {
    const optionalMissions = visibleMissions.filter(m => ['Side mission','Strangers and Freaks'].includes(missionEvidence[m.source]?.kind));
    const linked = optionalMissions.map(m => allowed(findItem('guide',m.guide),state) ? findItem('guide',m.guide) : m);
    const rows = [...new Set([...visibleGuides.filter(g => g.encounter && g.category !== 'Story missions'), ...linked])];
    output.innerHTML = '<p class="result-count">' + rows.length + ' entries available at your chapter</p>' + rows.map(item => resultRow(item,true)).join('');
    return;
  }
  if (guideFilter === 'Mission index') {
    const chapters = [...new Set(visibleMissions.map((item) => item.chapter))];
    output.innerHTML =
      chapters
        .map((chapter) => {
          const group = visibleMissions.filter((item) => item.chapter === chapter);
          return (
            '<details class="chapter-group"><summary>' +
            esc(chapterName(chapter)) +
            ' <span>' +
            group.length +
            '</span></summary>' +
            group
              .map((item) =>
                resultRow(
                  allowed(findItem('guide', item.guide), state) ? findItem('guide', item.guide) : item,
                  true,
                ),
              )
              .join('') +
            '</details>'
          );
        })
        .join('') || emptyState('No chapters available', 'Change your spoiler settings to see more.');
    return;
  }
  const rows =
    guideFilter === 'Saved'
      ? visibleGuides.filter((item) => recordFor(item).saved)
      : guideFilter === 'Completed'
        ? visibleGuides.filter((item) => !readProgress(item).first)
        : visibleGuides;
  output.innerHTML =
    '<p class="result-count" role="status">' +
    rows.length +
    ' walkthroughs</p>' +
    (rows.length
      ? rows.map((item) => resultRow(item, true)).join('')
      : emptyState('Nothing here yet', 'Saved and completed walkthroughs will appear here.'));
}
function searchResults(matches, save = false) {
  return (
    '<p class="result-count" role="status">' +
    matches.length +
    ' ' +
    (matches.length === 1 ? 'result' : 'results') +
    '</p>' +
    (matches.length
      ? matches.map((item) => resultRow(item, save)).join('')
      : emptyState('No matches', 'Try a different title, region or station.'))
  );
}
function emptyState(title, description, extra = '') {
  return (
    '<div class="empty-state"><h2>' + esc(title) + '</h2><p>' + esc(description) + '</p>' + extra + '</div>'
  );
}
function addStop(item, options = {}) {
  if (!allowed(item, state)) return;
  let stop = sessionStop(item);
  if (!stop) {
    stop = { key: itemKey(item), done: false, note: '' };
    state.queue.push(stop);
    if (item.type === 'guide') updateRecord(item, { saved: true });
    if (!state.active && options.makeActive !== false) state.active = stop.key;
    save();
    refreshStopControls(item);
    if (!options.silent) {
      cue('done');
      notifyUser('Added to My Session.', () => removeStop(stop.key, false));
    }
  } else if (!options.silent) notifyUser('Already in My Session.');
  return stop;
}
function refreshStopControls(item) {
  if (route.view === 'session') renderSession();
  if (route.view === 'tonight') paintTonightSuggestions();
  if (route.view === 'guides') renderGuideResults();
  if (atlas) paintMap();
  const button = [...detailDialog.querySelectorAll('[data-action="add"]')].find(
    (button) => button.dataset.id === itemKey(item),
  );
  if (button) button.innerHTML = icon('session') + (sessionStop(item) ? 'In My Session' : 'Add to session');
}
function renderSession() {
  const previous = document.activeElement?.dataset;
  const visible = state.queue.filter((stop) => allowed(byKey(stop.key), state));
  const activeItem = byKey(visible.find((stop) => stop.key === state.active && !stop.done)?.key);
  const completed = visible.filter((stop) => stop.done).length;
  main.innerHTML =
    '<div class="page-shell session-page">' +
    pageHeading(
      'YOUR PLAY PLAN',
      'My Session',
      'Order your stops, take notes and pick up where you left off.',
      '<div class="session-tools">' + action('export', 'Export') + action('import', 'Import') + '</div>',
    ) +
    (activeItem?.type === 'guide' && readProgress(activeItem).first ? resumeCard(activeItem) : '') +
    sessionDoorways() +
    '<nav class="shop-browse" aria-label="My shopping collection"><a href="#catalog/owned/Clothes">My collected clothes</a><a href="#catalog/owned/Hairstyles">My tried hairstyles</a></nav>'+
    discoveryNotebook() +
    '<div class="section-line queue-heading"><h2>Session queue</h2><span class="kicker">' +
    completed +
    ' / ' +
    visible.length +
    ' DONE</span></div>' +
    (visible.length
      ? '<ol class="queue">' + visible.map(queueRow).join('') + '</ol>'
      : emptyState(
          'Your queue is empty',
          'Add a map place or guide to build your next session.',
          action('nav', 'Explore the atlas', 'primary', 'atlas', 'atlas'),
        )) +
    '<p class="fine session-foot">'+(account?'This playthrough saves to this device and syncs to your local account.':'Progress is saved in this browser. Export a copy to move it to another device.')+'</p></div>';
  if (previous?.action && previous?.id)
    [...main.querySelectorAll('[data-action]')]
      .find((el) => el.dataset.action === previous.action && el.dataset.id === previous.id)
      ?.focus({ preventScroll: true });
}
function queueRow(stop, index, visible) {
  const item = byKey(stop.key);
  const active = stop.key === state.active;
  const heading =
    item.type === 'guide'
      ? readProgress(item).first?.title || progressLabel(readProgress(item).done, item.steps.length)
      : findItem('region', item.region)?.title || chapterName(item.chapter);
  const method = {
    guide: 'resume',
    mission: 'mission',
    region: 'explore',
    place: 'locate',
    station: 'find-station',
    entry: 'entry',
  }[item.type];
  const openLabel = {
    guide: 'Resume',
    mission: 'Open reference',
    region: 'Explore',
    place: 'Show on map',
    station: 'Open station',
    entry: 'Open entry',
  }[item.type];
  return (
    '<li class="stop' +
    (active ? ' current' : '') +
    (stop.done ? ' done' : '') +
    '" data-stop="' +
    esc(stop.key) +
    '">' +
    '<div class="stop-number" draggable="true" aria-hidden="true">' +
    String(index + 1).padStart(2, '0') +
    '</div><div class="stop-main">' +
    kicker(
      stop.done
        ? 'DONE'
        : active
          ? 'ACTIVE STOP'
          : item.repeatable
            ? 'REPEATABLE ACTIVITY'
            : item.type.toUpperCase(),
    ) +
    '<h3>' +
    esc(item.title) +
    '</h3><p>' +
    esc(heading) +
    '</p><div class="stop-actions">' +
    action(method, openLabel, active ? 'primary' : '', item.id) +
    (!stop.done && !active ? action('active', 'Set active', '', stop.key, 'waypoint') : '') +
    action('done', stop.done ? 'Restore stop' : 'Mark done', '', stop.key, 'complete') +
    '</div>' +
    '<details class="stop-note"' +
    (stop.note ? ' open' : '') +
    '><summary>Personal note</summary><label class="note-field"><span class="sr-only">Note for ' +
    esc(item.title) +
    '</span><textarea maxlength="600" data-field="stop-note" data-id="' +
    esc(stop.key) +
    '" placeholder="Add a reminder…">' +
    esc(stop.note) +
    '</textarea></label></details></div>' +
    '<div class="stop-sort"><button class="icon-button" data-action="reorder" data-id="' +
    esc(stop.key) +
    '" data-direction="-1" aria-label="Move up" ' +
    (!index ? 'disabled' : '') +
    '>↑</button>' +
    '<button class="icon-button" data-action="reorder" data-id="' +
    esc(stop.key) +
    '" data-direction="1" aria-label="Move down" ' +
    (index === visible.length - 1 ? 'disabled' : '') +
    '>↓</button>' +
    '<button class="icon-button" data-action="remove" data-id="' +
    esc(stop.key) +
    '" aria-label="Remove stop">×</button></div></li>'
  );
}
function moveStop(key, targetKey) {
  if (!targetKey || targetKey === key) return;
  const from = state.queue.findIndex((stop) => stop.key === key);
  const to = state.queue.findIndex((stop) => stop.key === targetKey);
  if (from < 0 || to < 0) return;
  const [stop] = state.queue.splice(from, 1);
  state.queue.splice(to, 0, stop);
  save();
  renderSession();
  notifyUser('Moved stop.');
}
function removeStop(key, withUndo = true) {
  const index = state.queue.findIndex((stop) => stop.key === key);
  if (index < 0) return;
  const [stop] = state.queue.splice(index, 1);
  const wasActive = state.active === key;
  const item = byKey(key);
  if (wasActive) state.active = '';
  if (item.type === 'guide') updateRecord(item, { saved: false });
  save();
  refreshStopControls(item);
  if (withUndo)
    notifyUser('Removed stop.', () => {
      if (!sessionStop(item)) state.queue.splice(Math.min(index, state.queue.length), 0, stop);
      if (wasActive && !state.active) state.active = key;
      if (item.type === 'guide') updateRecord(item, { saved: true });
      save();
      refreshStopControls(item);
      notifyUser('Restored stop.');
    });
}
function doneStop(key) {
  const stop = state.queue.find((stop) => stop.key === key);
  if (!stop) return;
  const previousActive = state.active;
  stop.done = !stop.done;
  const journalBefore = state.journal.slice();
  let removed = 0;
  if (stop.done) {
    state.journal.push({id:crypto.randomUUID(),key,date:new Date().toISOString()});
    // The newest 5,000 rows, the most an import takes (SECFIX27-13). A save from before that limit loses its oldest
    // here, and the player is told (QA-B3-5); Undo below puts back the list as it was.
    removed = Math.max(0, state.journal.length - journalLimit);
    if (removed) state.journal.splice(0, removed);
  }
  else {
    const index=state.journal.findLastIndex(entry=>entry.key===key);
    if(index>=0)state.journal.splice(index,1);
  }
  if (stop.done && state.active === key) state.active = '';
  save();
  renderSession();
  cue('done');
  notifyUser((stop.done ? 'Marked stop done.' : 'Restored stop.') +
    (removed ? ' The oldest ' + removed.toLocaleString('en-GB') + (removed === 1 ? ' journal entry was' : ' journal entries were') + ' removed.' : ''), () => {
    stop.done = !stop.done;
    state.journal = journalBefore;
    if (previousActive === key && !state.active) state.active = key;
    save();
    renderSession();
  });
}
function exportPlan() {
  const blob = new Blob([JSON.stringify(sessionExport(), null, 2)], { type: 'application/json' });
  saveDocument(blob,'Leonida Life-session.json');
}
async function previewImport(input) {
  pendingImport = null;
  const output = utilityDialog.querySelector('#transfer-preview');
  const button = utilityDialog.querySelector('[data-action="apply-import"]');
  button.disabled = true;
  try {
    const file = input.files[0];
    if (!file) return;
    if (file.size > playthroughFileLimit) throw Error('Choose an export of 32 MiB or less.');
    const data = validateImport(JSON.parse(await file.text()));
    const count = [...Object.values(data.records), ...Object.values(data.repeats)].reduce(
      (sum, record) => sum + record.steps.length,
      0,
    );
    pendingImport = data;
    const lost = mergeRunsLost(data);
    // The counts on one line, then each thing the merge leaves out on a line of its own, as the playthrough preview does.
    output.textContent = [
      data.queue.length +
      (data.queue.length === 1 ? ' stop · ' : ' stops · ') +
      count +
      ' completed objectives · ' + discoveryFoundIds(data.discoveryFound).size + ' found locations · ' +
      Object.keys(data.notes).length +
      ' map notes · ' +
      Object.keys(data.archive).length +
      ' archive entries.',
      data.archiveLeftOut ? data.archiveLeftOut.toLocaleString('en-GB') + (data.archiveLeftOut === 1 ? ' archive entry is' : ' archive entries are') +
        ' larger than Leonida Life keeps and will be left out.' : '',
      ...trimmedText({ runs: data.runsLeftOut, future: data.runsFuture }),
      lost ? lost.toLocaleString('en-GB') + (lost === 1 ? ' run' : ' runs') +
        ' from this file will be left out: your own runs are kept, and an activity keeps at most 2,000.' : '',
      data.story.level && !storyChosen() ? 'Story setting in the file: ' + storyLevelText[data.story.level][0] + ', ' + storyPlaceText[data.story.at ?? 1] + '.' : '',
    ].filter(Boolean).join('\n');
    button.disabled = false;
  } catch (error) {
    output.textContent =
      error instanceof SyntaxError ? 'This file is not valid JSON. Your session was kept.' : error.message;
  }
}

const player = new Audio();
player.preload = 'none';
const cueFiles = { click: 'click_002', open: 'open_001', back: 'back_002', done: 'confirmation_001' };
let cuePlayer = null;
let radioPhase = 'idle';
let radioRequest = 0;
let radioTimer = 0;
let continuousRadio = false;
const currentStation = () => findItem('station', state.audio.station) || stations[0];
function firstRadio() {
  if (!window.leonidaWelcomeRadioPending) return;
  delete window.leonidaWelcomeRadioPending;
  if (state.audio.mute || !state.audio.radio || !shellPrefs().music || navigator.connection?.saveData || document.hidden || fullRadio || radioPhase !== 'idle') return;
  continuousRadio = true;
  stationToggle('flash-fm');
}
function nextRadioStation() {
  const next = stations[(stations.indexOf(currentStation()) + 1) % stations.length];
  stationToggle(next.id);
}
function pauseRadio() {
  if (!['loading','playing'].includes(radioPhase)) return;
  radioRequest++;
  clearTimeout(radioTimer);
  radioPhase = 'paused';
  player.pause();
  updateRadioUI();
}
function cue(name) {
  if (!state.audio.effects || state.audio.mute || !state.audio.cues) return;
  cuePlayer?.pause();
  cuePlayer = new Audio(KIT + 'interface-sounds/' + cueFiles[name] + '.ogg');
  cuePlayer.volume = state.audio.cues;
  cuePlayer.play().catch(() => {});
}
function updateVolume() {
  player.volume = state.audio.radio;
  player.muted = state.audio.mute;
  recording.volume = state.audio.radio;
  recording.muted = state.audio.mute;
  syncPlaylist();
  if (state.audio.mute) cuePlayer?.pause();
  save();
}
// Station previews are Rockstar Games' recordings, played as published (the owner's decision, 11 December 2026).
function stationToggle(id) {
  const station = findItem('station', id) || currentStation();
  const current = station.id === state.audio.station;
  if (current && ['loading', 'playing'].includes(radioPhase)) {
    pauseRadio();
    return;
  }
  if (fullRadio) stopFullRadio();
  if (typeof briefingShow!=="undefined" && briefingShow.id && briefingShow.loaded !== briefingShow.id) briefingClear();
  if (typeof intelReading!=="undefined" && (intelReading || intelListening)) {
    intelQuiet();
    if (route?.view === 'assistant') intelPaint();
  } else stopReading();
  const request = ++radioRequest;
  if (!current || !player.getAttribute('src') || radioPhase === 'error') {
    player.pause();
    state.audio.station = station.id;
    player.src = station.stream;
    save();
  }
  const credit = stationCredit(station);
  if (credit && dialTitle !== credit.title) {
    dialTitle = credit.title;
    const dial = document.querySelector('#station-dial');
    if (dial) { dial.value = dialTitle; dial.onchange(); }
  }
  radioPhase = 'loading';
  updateVolume();
  updateRadioUI();
  clearTimeout(radioTimer);
  radioTimer = setTimeout(() => failRadio(request), 9500);
  player
    .play()
    .then(() => {
      if (request !== radioRequest) return;
      clearTimeout(radioTimer);
      radioPhase = 'playing';
      updateRadioUI();
    })
    .catch(error => {
      if (request !== radioRequest) return;
      if (error.name === 'NotAllowedError') {
        clearTimeout(radioTimer);
        radioPhase = 'ready';
        updateRadioUI();
      } else failRadio(request);
    });
}
function failRadio(request) {
  if (request !== radioRequest) return;
  radioRequest++;
  clearTimeout(radioTimer);
  player.pause();
  radioPhase = 'error';
  updateRadioUI();
}
player.addEventListener('ended', () => {
  if (radioPhase !== 'playing') return;
  if (continuousRadio && !document.hidden && !state.audio.mute && state.audio.radio && !navigator.connection?.saveData) {
    nextRadioStation();
    return;
  }
  continuousRadio = false;
  radioPhase = 'idle';
  updateRadioUI();
});
player.addEventListener('error', () => {
  if (['loading', 'playing'].includes(radioPhase)) failRadio(radioRequest);
});
addEventListener('pagehide', () => {
  pauseRadio();
  cuePlayer?.pause();
});
document.addEventListener('visibilitychange', () => {
  if (continuousRadio && document.hidden) pauseRadio();
});
addEventListener('leonida:opening-replay', pauseRadio);
addEventListener('leonida:welcome-radio', firstRadio);
addEventListener('pageshow', () => updateRadioUI());
const stationStatus = () =>
  ({
    idle: 'Preview ready',
    ready: 'Tap play to listen',
    loading: 'Connecting…',
    playing: 'Playing preview',
    paused: 'Paused',
    error: 'Preview unavailable. Reconnect and select Retry preview.',
  })[radioPhase];
const stationAction = () =>
  ({
    idle: 'Play preview',
    ready: 'Play preview',
    loading: 'Cancel',
    playing: 'Pause',
    paused: 'Resume preview',
    error: 'Retry preview',
  })[radioPhase];
function renderRadio() {
  main.innerHTML='<div class="page-shell radio-page">'+pageHeading('LEONIDA AIRWAVES','Radio','Choose a preview or browse all stations and programmes.')+
    '<div class="air-presets" role="group" aria-label="Stations with previews">'+stations.map(station=>
      '<button type="button" data-preset="'+esc(station.id)+'">'+picture(station.art,'','',false)+'<span>'+esc(station.title)+'</span></button>').join('')+'</div>'+
    '<div class="air-dial"><label for="station-dial">Stations and programmes</label><select id="station-dial"></select></div><section id="station-panel"></section>'+
    '<p class="radio-source">The radio plays seven station previews. Use Next station to change the music.</p>'+broadcastTabs()+'</div>';
  mountRadioDirectory();
}
function updateRadioUI() {
  const mini = document.querySelector('#mini');
  const station = currentStation();
  const focused = mini.contains(document.activeElement) ? document.activeElement.dataset.action : '';
  const show = !fullRadio && radioPhase !== 'idle';
  mini.hidden = !show;
  document.body.classList.toggle('has-mini', show || !!fullRadio);
  if (show)
    mini.innerHTML =
      picture(station.art, '', '', false) +
      '<button class="mini-label" data-action="find-station" data-id="'+station.id+'" title="Open station in Radio"><strong>' +
      esc(station.title) +
      '</strong><small>' +
      esc(radioPhase === 'error' ? 'Preview unavailable' : stationStatus()) +
      '</small></button><button class="icon-button" data-action="tune" data-id="' +
      station.id +
      '" aria-label="' +
      esc(stationAction()) +
      '">' +
      icon(radioPhase === 'playing' || radioPhase === 'loading' ? 'pause' : 'play') +
      '</button><button type="button" class="icon-button" data-action="radio-next" aria-label="Next station" title="Next station">'+
      phoneGlyph('chevron')+'</button><button class="icon-button mute-button" data-action="mute" aria-label="' +
      (state.audio.mute ? 'Unmute' : 'Mute') +
      ' all audio" aria-pressed="' +
      Boolean(state.audio.mute) +
      '">' +
      icon('volume') +
      '</button>' +
      '<button type="button" class="icon-button" data-action="radio-dismiss" aria-label="Stop and close radio" title="Stop and close radio">×</button>';
  if (show && focused) mini.querySelector('[data-action="'+focused+'"]')?.focus({preventScroll:true});
  // A preview button on the Radio page or a station's record says what pressing it now does (Pause, Resume preview).
  for (const button of document.querySelectorAll(':is(main, #detail-dialog) [data-action="tune"][data-id]:not([data-id=""])')) {
    const live = button.dataset.id === station.id && radioPhase !== 'idle';
    button.innerHTML = icon(live && ['playing', 'loading'].includes(radioPhase) ? 'pause' : 'play') + esc(live ? stationAction() : 'Play preview');
  }
}
const gallery = [
  [ASSETS + 'vice-dusk.webp', 'Vice City at dusk', ASSETS + 'vice-dusk-small.webp'],
  [ASSETS + 'keys-flight.webp', 'Over the Leonida Keys'],
  ...regions.map((region) => [region.image, region.title + ' postcard', region.thumb]),
  [ASSETS + 'jason-duval.webp', 'Jason Duval'],
  [ASSETS + 'lucia-caminos.webp', 'Lucia Caminos'],
  [ASSETS + 'boobie-ike.webp', 'Boobie Ike'],
  [ASSETS + 'cal-hampton.webp', 'Cal Hampton'],
  [ASSETS + 'brian-heder.webp', 'Brian Heder'],
];
const featuredCount=gallery.length;
function renderGallery() {
  if(photoGroup!=='Featured'||photoQuery)return renderPhotoGallery();
  main.innerHTML =
    '<div class="page-shell">' +
    pageHeading('ROCKSTAR GAMES MEDIA', 'Gallery', 'Postcards, screenshots and character art.') +
    namedView('hd','Open HD gallery') +
    photoFilters() +
    '<div class="gallery-grid">' +
    gallery.slice(0,featuredCount)
      .map(
        ([image, title, thumb], index) =>
          '<button class="gallery-tile" data-action="lightbox" data-id="' +
          index +
          '">' +
          picture(thumb || image) +
          '<span>' +
          esc(title) +
          '</span></button>',
      )
      .join('') +
    '</div><div class="clip-grid">' +
    ['Jason Duval', 'Lucia Caminos']
      .map(
        (name) =>
          '<figure><img src="' +
          ASSETS +
          slug(name) +
          '.webp" alt=""><figcaption>' +
          esc(name) +
          ' · ' +
          outLink(VIDEO_SOURCE, 'character clip on Rockstar Games', '') +
          '</figcaption></figure>',
      )
      .join('') +
    '</div><p>' +
    namedView('hd', 'Trailers in the film room') +
    '</p></div>';
}
function renderStyleGuide() {
  main.innerHTML =
    '<div class="page-shell style-page">' +
    pageHeading(
      'ELPABLO Studios',
      'Production style guide',
      'Leonida Life components and their live states.',
    ) +
    '<div class="style-grid"><section><h2>Palette & type</h2><div class="palette">' +
    [['ink','Carbon'], ['panel','Gunmetal'], ['bone','Ivory'], ['muted','Alloy'], ['signal','Signal'], ['tide','Waypoint'], ['success','Complete'], ['focus','Focus']]
      .map(([token, label]) => '<div><i style="background:var(--ll-' + token + ')"></i>' + label + '</div>')
      .join('') +
    '</div><p class="sample-display">Condensed bold</p><p>Inter · Follow the route into the wetlands.</p><p class="mono">Monospace · GRID K8 · 01 / 04</p></section>' +
    '<section><h2>Postcard</h2>' +
    regionCard(findItem('region', keys)) +
    '</section>' +
    '<section><h2>Map symbols</h2><div class="symbol-list">' +
    [
      ['place', 'Named place'],
      ['waypoint', 'Active waypoint'],
      ['note', 'Personal note'],
      ['complete', 'Completed'],
      ['spoiler-lock', 'Chapter locked'],
      ['guide', 'Walkthrough'],
      ['radio', 'Radio preview'],
    ]
      .map(([glyph, label]) => '<span>' + icon(glyph) + esc(label) + '</span>')
      .join('') +
    '<span><b class="cluster-sample">3</b> Cluster</span></div><p>The aqua ring identifies the active waypoint. Selected places use signal orange.</p></section>' +
    '<section><h2>Search row & checklist</h2>' +
    resultRow(findItem('guide', 'return-check')) +
    '<ol class="steps"><li><label><input type="checkbox"><span><span class="step-title">Review the map</span>Find the first stop.</span></label></li><li><label><input type="checkbox" checked><span><span class="step-title">Save the guide</span>Stored in My Session.</span></label></li></ol></section>' +
    '<section><h2>Controls and states</h2><div class="style-controls">' +
    action('sample-toast', 'Show toast', 'primary') +
    action('sample-dialog', 'Open dialog', '') +
    '<button class="button" disabled>Disabled</button><button class="pill" aria-pressed="true">Selected</button><button class="button sample-pressed">Pressed</button>' +
    action('sample-sheet', 'Show bottom sheet', '', '', 'atlas') +
    '</div><p>Tab to see the focus ring. At narrow widths the map index becomes a draggable bottom sheet.</p>' +
    '<div class="locked-sample">' +
    icon('spoiler-lock') +
    ' Chapter locked</div>' +
    emptyState('No matches', 'Try a different title.') +
    '</section>' +
    '<section><h2>Radio and interface cues</h2><div class="style-mini">' +
    picture(currentStation().art) +
    '<span>' +
    esc(currentStation().title) +
    '<small>Radio preview</small></span>' +
    action('tune', 'Play preview', '', '', 'play') +
    '</div><p class="radio-status">Connecting…</p><p class="radio-status">Preview unavailable. Station credits.</p>' +
    '<table><thead><tr><th>Action</th><th>Kenney cue</th></tr></thead><tbody>' +
    Object.entries(cueFiles)
      .map(([name, file]) => '<tr><td>' + name + '</td><td class="mono">' + file + '.ogg</td></tr>')
      .join('') +
    '</tbody></table></section></div></div>';
}
// The "?" sheet. It lists only keys the app really answers to: the shell's (phone.js and the handler below), Search's
// (catalog-search.js) and the map's (discoveryKey() in discovery-map.js, map3dKey() in map-3d.js). A key added or taken
// away there changes this list too.
function keysPanel() {
  const mac = /mac|iphone|ipad/i.test(navigator.platform || ''), key = name => '<kbd>'+name+'</kbd>';
  const solid = typeof map3dSupported === 'function' && map3dSupported(); // no 3D keys where there is no 3D map
  const group = (title, rows) => '<h3>'+title+'</h3><dl class="keys-list">'+rows.filter(Boolean).map(([keys, what]) => '<div><dt>'+keys+'</dt><dd>'+what+'</dd></div>').join('')+'</dl>';
  return group('Anywhere', [[key(mac ? '⌘' : 'Ctrl')+' '+key('K'), 'Search everything'], [key('M'), 'Open the map'], [key('H'), 'Open the home screen'],
      phoneDesktop() ? [key('P'), 'Show or hide the phone'] : null, [key('Esc'), 'Close what is open'], [key('?'), 'Show or close this list']]) +
    group('Search', [[key('↓')+' '+key('↑'), 'Move through the results'], [key('Enter'), 'From the search box: open the answer, or the first result. On a result: open it'],
      [key('Home')+' '+key('End'), 'On a result: go to the first or the last']]) +
    group('Map', [[key('/'), 'Search the map'], ...(solid ? [[key('3'), 'Switch between the flat and 3D map'], [key('Q')+' '+key('E'), '3D: turn left or right'], [key('N'), '3D: face north']] : [])]) +
    group('Map, with the map itself in focus', [[key('←')+' '+key('↑')+' '+key('↓')+' '+key('→'), 'Move the map. Hold Shift to move further'], [key('+')+' '+key('−'), 'Zoom in or out'],
      [key('Home'), 'Fit every matching place'], [key('Enter'), 'Open what is at the centre'], solid ? [key('Page Up')+' '+key('Page Down'), '3D: tilt'] : null]);
}
// Keep the original input and its focus while the hosted search tools arrive.
function prepareHostedSearch(input) {
  const output=utilityDialog.querySelector('#global-results');
  const current=()=>input.isConnected && utilityDialog.open && utilityKind==='search';
  output.innerHTML='<p role="status">Opening search…</p>';
  window.leonidaLoadScreens().then(()=>{
    if (!current()) return;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    loadSearchLibrary(input);
  },()=>{
    if (!current()) return;
    output.innerHTML='<p role="alert">Search could not load. Check your connection.</p><button class="button" type="button">Retry search</button>';
    output.querySelector('button').onclick=()=>{
      input.focus();
      if(window.leonidaLoadScreens)prepareHostedSearch(input);
      else input.dispatchEvent(new Event('input',{bubbles:true}));
    };
  });
}
function loadSearchLibrary(input) {
  if (!navigator.connection?.saveData && !meaningReady()) meaningLoad();
  if (!baseComplete) baseLoad().then(ok => {
    if (!input.isConnected || !utilityDialog.open || utilityKind !== 'search') return;
    if (ok && input.value) input.dispatchEvent(new Event('input', {bubbles:true}));
    else if (!ok) notifyUser('Only the local English GTA VI library is available.');
  });
}
function openUtility(kind, data = null) {
  if (window.leonidaLoadScreens && !['search','apps','menu','sound','keys','install','qr','spoilers','capture'].includes(kind))
    return waitForScreens(()=>openUtility(kind,data));
  if (!utilityDialog.open) utilityInvoker = document.activeElement;
  utilityKind = kind;
  const titles = {
    palette:'Colour scheme',typeface:'Title font',narration:'Voice studio',
    menu: 'Pause menu',
    apps: data?.addHome ? 'Add app to Home' : 'All apps',
    regions: 'Pick a postcard',
    search: 'Search Leonida Life',
    spoilers: 'Spoiler settings',
    sound: 'Sound settings',
    cluster: 'Places in this area',
    import: 'Import a session',
    hd: 'HD gallery viewer',
    capture: data?.vehicleImage?'Vehicle image':'Gameplay photograph',
    lightbox: 'Gallery viewer',
    sample: 'Style preview',
    flag: 'Flag this answer',
    install: 'Install Leonida Life',
    keys: 'Keyboard shortcuts',
    qr: 'Scan to open Leonida Life',
  };
  const content = {
    flag: ()=>flagPanel(data),
    install: installationHelp,
    keys: keysPanel,
    // The same code as on the marketing pictures (release/marketing/make-qr.py): it opens https://leonidalife.app.
    qr: () => '<div class="qr-sheet"><img src="'+ASSETS+'qr-app.svg" width="260" height="260" alt="QR code that opens leonidalife.app">' +
      '<p><strong>leonidalife.app</strong></p><p>Point a phone camera at the code. Free, no account, no adverts.</p>' +
      '<p class="qr-note">Unofficial fan-made app by ELPABLO Studios. Not affiliated with Rockstar Games or Take-Two.</p></div>',
    palette:()=>appearancePanel('palette'),typeface:()=>appearancePanel('typeface'),narration:voicePanel,
    menu: pauseMenuShell,
    apps: () => phoneDrawerContent(data?.addHome),
    regions: () =>
      '<div class="postcard-grid picker-grid">' +
      regions.map(regionCard).join('') +
      '</div><p>' +
      action('all-regions', 'Fit all Leonida', '', '', 'atlas') +
      '</p>' +
      (mapChoice() ? '<div class="region-resources">' + regionResources(mapChoice()) + '</div>' : ''),
    search: () =>
      '<label class="search-box">' +
      icon('search') +
      '<input id="global-search" type="search" aria-label="Search or ask a question" maxlength="120" placeholder="Search or ask a question"></label>' +
      '<div id="global-results">' +
      (window.leonidaLoadScreens?'':youSearchStart()) +
      '</div>',
    spoilers: () =>
      '<div class="settings-list"><label class="settings-row"><span>Where you are</span><select data-field="chapter">' +
      (storyChosen() ? '' : '<option value="" selected disabled>Not said yet</option>') +
      storyPlaceText
        .map(
          (name, at) =>
            '<option value="' + at + '" ' + (storyChosen() && storyChapter() === at ? 'selected' : '') + '>' + name + '</option>',
        )
        .join('') +
      '</select></label><div data-story-ask>' + (storyEnding ? storySure() : '') + '</div>' +
      storyLevelChoice() +
      '<p>Revealing an individual entry keeps other chapters hidden.</p>' +
      action('clear-reveals', 'Clear individual reveals') +
      '</div>',
    sound: () =>
      '<div class="settings-list"><label class="settings-row"><span>Preview and recording volume</span><input type="range" min="0" max="1" step="0.01" data-field="radio" value="' +
      Math.min(1, Math.max(0, Number(state.audio.radio) || 0)) +
      '"></label>' +
      '<label class="settings-row"><span>Interface cue volume</span><input type="range" min="0" max="1" step="0.01" data-field="cues" value="' +
      Math.min(1, Math.max(0, Number(state.audio.cues) || 0)) +
      '"></label>' +
      '<label class="settings-row"><span>Interface sounds</span><input type="checkbox" data-field="effects" ' +
      (state.audio.effects ? 'checked' : '') +
      '></label>' +
      '<label class="settings-row"><span>Mute all audio</span><input type="checkbox" data-field="mute" ' +
      (state.audio.mute ? 'checked' : '') +
      '></label></div>',
    cluster: () => data.map((item) => resultRow(item)).join(''),
    import: () =>
      '<p>Preview then merge stops, checklist progress and notes by their stable IDs.</p><input type="file" accept="application/json,.json" data-field="import" aria-label="Choose session export">' +
      '<p id="transfer-preview" role="status"></p><button type="button" class="button primary" data-action="apply-import" disabled>Merge session</button>',
    hd: () => hdViewer(),
    capture: () => '<p>' + esc(data.alt) + ' · ' + data.naturalWidth + ' × ' + data.naturalHeight + '</p>' +
      '<label class="capture-scale"><input type="checkbox"> View actual pixels</label>' +
      '<div class="capture-viewport" tabindex="0" aria-label="Pan enlarged photograph"><img referrerpolicy="no-referrer" src="' + esc(data.src) + '" alt="' + esc(data.alt) + '"></div>',
    lightbox: () =>
      '<div id="lightbox-art"></div><div class="light-controls">' +
      action('light-prev', 'Previous') +
      '<span id="lightbox-label"></span>' +
      action('light-next', 'Next') +
      '</div><div id="official-formats" class="official-formats"></div>',
    sample: () =>
      data || '<p>Entrances use the panel transition and return focus to the opening control.</p>',
  }[kind];
  const restoreToast = toast.parentElement === utilityDialog;
  utilityDialog.dataset.utility = kind;
  utilityDialog.innerHTML =
    '<div class="dialog-top"><h2 id="utility-title">' +
    titles[kind] +
    '</h2>' +
    closeButton('close-utility') +
    '</div><div class="utility-body">' +
    content() +
    '</div>';
  if (restoreToast) utilityDialog.append(toast);
  if (!utilityDialog.open) utilityDialog.showModal();
  if (kind==='apps') rememberDrawer('apps');
  else if (kind==='menu' && mobileNavigation.matches && !drawerDrag?.opening) rememberDrawer();
  else if (kind==='search' && mobileNavigation.matches) rememberDrawer('search');
  else if (kind==='search' && !history.state?.searchList) history.replaceState({...(history.state || {linked:true}),searchList:Date.now()},'');
  else rememberSheet(kind);
  utilityDialog.scrollTop = 0;
  if (kind === 'menu') mountPauseMenu();
  else if (kind === 'apps') {
    wirePhoneDrawer(data?.addHome);
    // Keep the grid visible on touch devices until a player chooses to type.
    const first = matchMedia('(hover:hover) and (pointer:fine)').matches ? '[data-app-filter]' : '[data-action="close-utility"]';
    utilityDialog.querySelector(first).focus({preventScroll:true});
  }
  else if (kind === 'search') {
    const input = utilityDialog.querySelector('#global-search');
    if(window.leonidaLoadScreens)prepareHostedSearch(input);
    else loadSearchLibrary(input);
    // A player can widen a map search without typing the same name again.
    const mapQuery = route?.view === 'discover' && document.querySelector('#discovery-search')?.value.trim();
    if (mapQuery) {
      input.value = mapQuery.slice(0, input.maxLength);
      input.dispatchEvent(new Event('input', {bubbles:true}));
    }
    input.focus();
    input.select();
  }
  else utilityDialog.querySelector('[data-action="close-utility"]').focus({ preventScroll: true });
  if (kind === 'lightbox') updateLightbox();
  if (kind === 'hd') updateHdViewer();
  if (kind === 'capture') {
    const original = androidPhotoPack()?.[data.getAttribute?.('src') || data.src];
    if (original) {
      const img = utilityDialog.querySelector('.capture-viewport img');
      const caption = utilityDialog.querySelector('.utility-body > p');
      const load = () => upgradePhoto(img, original, () => utilityDialog.open);
      img.onload = () => { caption.textContent = data.alt+' · '+img.naturalWidth+' × '+img.naturalHeight; };
      if (!navigator.connection?.saveData) load();
      else utilityDialog.querySelector('.capture-scale input').addEventListener('change', load, {once:true});
    }
  }
  if (kind === 'narration') mountVoicePanel();
}
function updateLightbox() {
  const [image, title] = gallery[galleryIndex];
  utilityDialog.querySelector('#lightbox-art').innerHTML = picture(image, title, '', false);
  utilityDialog.querySelector('#lightbox-label').textContent = title;
  const media = photoArchive[galleryIndex-featuredCount];
  const originals = (media?.originals || []).filter(([,url]) => hdPhotos.some(item => item.original === url));
  utilityDialog.querySelector('#official-formats').innerHTML = '<span>Rockstar Games · gallery photograph</span>' +
    originals.map(([label,url])=>sourceLink(url,'View full resolution · '+label,'media')).join('');
}
function closeUtility() {
  if (!utilityDialog.open) return;
  cue('back');
  utilityDialog.close();
}
function changeSpoilers() {
  refreshPhoneHome(); // the strip may name a record that is now hidden
  shellTabTitle(); // the tab's title may name a record that is now hidden
  if (!window.leonidaLoadScreens) {
    briefingStory();
    resetDispatch();
    dispatchRefresh();
  }
  save();
  if (atlas) renderAtlasPanels();
  if (route.view === 'catalog') renderCatalog();
  if (route.view === 'guides') renderGuides();
  if (route.view === 'discover' && discoveryView) discoveryRefresh();
  if (route.view === 'routes')renderRouteBook();
  if (route.view === 'session') renderSession();
  if (detailDialog.open) renderDetail(route.detail);
  if (route.view === 'field') renderField();
  if (route.view === 'tonight') renderTonight();
  if (route.view === 'app') renderAppHub();
  if (route.view === 'settings') renderSettings();
  main.firstElementChild?.dispatchEvent(new Event('storychange')); // Cheats and Friends redraw only the part that follows the story
  // The place and the level move each other (finished shows everything), and Undo moves both: keep an open dialog true.
  if (utilityDialog.open && utilityKind === 'spoilers') {
    const place = utilityDialog.querySelector('[data-field="chapter"]');
    place.value = storyChosen() ? storyChapter() : '';
    utilityDialog.querySelector('[data-story-ask]').innerHTML = storyEnding ? storySure() : '';
    for (const box of utilityDialog.querySelectorAll('[data-story-level]')) box.checked = box.dataset.storyLevel === storyLevel();
  }
}

const clickActions = {
  'studio-open': () => {
    closeUtility();
    showLeonidaArrival(true);
  },
  'drawer-link': link => {
    closeUtility();
    state.intro=true;
    if (link.hash.includes('/')) navigate(link.hash);
    else nav(link.hash.slice(1));
  },
  'save-plate': async (button,id)=>{
    const plate=catalogPlates.find(p=>p.id===id);
    if(!plate) return;
    button.disabled=true;
    try {
      const master=wallpaperByPlate.get(plate.id);
      const response=await fetch(master?.file || catalogPlateFile(plate));
      if(!response.ok) throw new Error();
      await saveDocument(new Blob([await response.arrayBuffer()],{type:master?'image/jpeg':'image/webp'}),plate.id+(master?'.jpg':'.webp'));
    } catch { notifyUser('Image unavailable. Reconnect and try again.'); }
    finally { button.disabled=false; }
  },
  'discovery-search': link => {
    closeUtility();
    navigate(link.hash);
  },
  nav: (_, id) => {
    closeUtility();
    if(route?.view==='welcome' && id==='discover' && document.startViewTransition && !reduced.matches){
      const root=document.documentElement;
      if(root.classList.contains('entering-atlas')) return;
      root.classList.add('entering-atlas');
      const transition=document.startViewTransition(()=>{if(route?.view==='welcome')nav(id);});
      transition.finished.finally(()=>root.classList.remove('entering-atlas'));
      return;
    }
    nav(id);
  },
  'studio-replay': () => showLeonidaArrival(true),
  skip: () => leaveWelcome(),
  'skip-content': () => main.focus(),
  explore: (button, id) => {
    closeUtility();
    selectRegion(id, button);
  },
  regions: () => openUtility('regions'),
  'all-regions': () => {
    closeUtility();
    explorePlaces();
  },
  place: (button, id) => selectPlace(id, button),
  locate: (button, id) => {
    closeUtility();
    const place = findItem('place', id);
    if (
      atlas &&
      state.map.region === place.region &&
      !(state.map.query || state.map.category !== 'All places')
    )
      return selectPlace(id, button);
    navigate(pathFor('atlas', place, place.region), false, { regionReset: true });
  },
  guide: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('guide', id), invoker);
  },
  resume: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('guide', id), invoker, { resume: true });
  },
  mission: (button, id) => {
    const invoker = utilityDialog.open ? utilityInvoker : button;
    closeUtility();
    showDetail(findItem('mission', id), invoker);
  },
  'close-detail': () => closeDetail(),
  'close-utility': () => closeUtility(),
  menu: () => openUtility('menu'),
  search: button => {
    openUtility('search');
    const field = document.getElementById('global-search'), text = button?.dataset?.search;
    if (field && text && field.value !== text) { field.value = text; field.dispatchEvent(new Event('input', {bubbles:true})); }
  },
  spoilers: () => openUtility('spoilers'),
  sound: () => openUtility('sound'),
  reveal: (_, key) => {
    state.reveals = [...new Set([...state.reveals, key])];
    changeSpoilers();
  },
  'clear-reveals': () => {
    state.reveals = [];
    changeSpoilers();
    notifyUser('Cleared individual reveals.');
  },
  'zoom-in': () => zoomMap(1.32),
  'zoom-out': () => zoomMap(1 / 1.32),
  fit: () => goCamera(MAP.width / 2, MAP.height / 2, 1, true),
  recenter: () => {
    const active = byKey(state.active);
    const selection = findItem('place', state.map.selected) || (active?.type === 'place' ? active : null);
    if (!selection) return regionCamera(mapChoice(), true);
    const offset = phoneLayout() ? 105 / (fitScale() * state.map.z) : 0;
    goCamera(selection.point[0], selection.point[1] + offset, state.map.z, true);
  },
  cluster: (_, id) => clusterOpen(id),
  sheet: () => setSheet(state.map.sheet === 'expanded' ? 'peek' : 'expanded'),
  waypoint: (_, id) => {
    const place = findItem('place', id);
    const stop = addStop(place, { silent: true });
    stop.done = false;
    state.active = stop.key;
    save();
    renderAtlasSheet();
    setMapFilter();
    atlas.sheet.querySelector('[data-action="waypoint"]')?.focus({ preventScroll: true });
    notifyUser('Set active waypoint.');
  },
  add: (button, key) => {
    const inResults = route.view === 'guides' && !detailDialog.open && !utilityDialog.open;
    addStop(byKey(key));
    if (inResults)
      main
        .querySelector('[data-action="add"][data-id="' + CSS.escape(key) + '"]')
        ?.focus({ preventScroll: true });
  },
  active: (_, key) => {
    state.active = key;
    save();
    renderSession();
    notifyUser('Set active stop.');
  },
  done: (_, key) => doneStop(key),
  remove: (_, key) => removeStop(key),
  'restart-activity': (_, id) => {
    const guide = findItem('guide', id);
    if (!guide?.repeatable || readProgress(guide).first) return;
    const previous = structuredClone(recordFor(guide));
    const stop = sessionStop(guide);
    const previousDone = stop?.done;
    if (stop) stop.done = false;
    // The newest 2,000 runs, the most an import takes (SECFIX27-13). A save from before that limit loses its oldest
    // here, and the player is told (QA-B3-5); Undo puts back the list as it was.
    const runs = [...(previous.runs || []), new Date().toISOString()], removed = Math.max(0, runs.length - runLimit);
    updateRecord(guide, { steps: [], runs: runs.slice(removed) });
    save();
    renderDetail(guide, true);
    notifyUser('Started another run.' +
      (removed ? ' The oldest ' + removed.toLocaleString('en-GB') + (removed === 1 ? ' run' : ' runs') + ' of this activity ' + (removed === 1 ? 'was' : 'were') + ' removed.' : ''), () => {
      updateRecord(guide, { ...previous, runs: previous.runs || [] });
      if (stop) stop.done = previousDone;
      save();
      if (route.detail === guide) renderDetail(guide);
    });
  },
  reorder: (button, key) => {
    const visible = state.queue.filter((stop) => allowed(byKey(stop.key), state));
    moveStop(
      key,
      visible[visible.findIndex((stop) => stop.key === key) + Number(button.dataset.direction)]?.key,
    );
  },
  'guide-filter': (button, id) => {
    guideFilter = id;
    guideSearch = '';
    renderGuides();
    main.querySelector('[data-id="' + CSS.escape(id) + '"]')?.focus();
  },
  export: () => exportPlan(),
  import: () => openUtility('import'),
  'apply-import': () => {
    if (!pendingImport) return;
    try {
      mergeImport(pendingImport);
      pendingImport = null;
      closeUtility();
      renderSession();
      notifyUser('Merged session.');
    } catch (error) {
      utilityDialog.querySelector('#transfer-preview').textContent = storageErrorText(error);
    }
  },
  tune: (_, id) => stationToggle(id),
  'radio-next': nextRadioStation,
  'radio-dismiss': () => {
    radioRequest++;
    clearTimeout(radioTimer);
    player.pause();
    continuousRadio = false;
    radioPhase = 'idle';
    player.removeAttribute('src');
    player.load();
    updateRadioUI();
    (document.querySelector('#station-dial') || main).focus({preventScroll:true});
  },
  mute: () => {
    state.audio.mute = !state.audio.mute;
    updateVolume();
    updateRadioUI();
    document.querySelector('.mute-button')?.focus();
  },
  'find-station': (_, id) => {
    closeUtility();
    const station = findItem('station', id);
    if (station) {
      const credit = stationCredit(station);
      if (credit) dialTitle = credit.title;
    }
    if (route.view === 'radio') renderRadio();
    else nav('radio');
  },
  lightbox: (_, id) => {
    galleryIndex = Number(id);
    openUtility('lightbox');
  },
  'light-prev': () => {
    galleryIndex = (galleryIndex + gallery.length - 1) % gallery.length;
    updateLightbox();
  },
  'light-next': () => {
    galleryIndex = (galleryIndex + 1) % gallery.length;
    updateLightbox();
  },
  'sample-toast': () => notifyUser('Marked objective complete.', () => notifyUser('Restored objective.')),
  'sample-dialog': () => openUtility('sample'),
  'sample-sheet': () => {
    const place = findItem('place', 'key-lento');
    navigate(pathFor('atlas', null, place.region), false, { regionReset: true });
    selectPlace(place.id);
    setSheet('expanded');
  },
};
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  if (button instanceof HTMLAnchorElement) event.preventDefault();
  if (
    ![
      'tune',
      'skip',
      'guide',
      'mission',
      'resume',
      'explore',
      'place',
      'close-detail',
      'close-utility',
      'done',
    ].includes(button.dataset.action)
  )
    cue('click');
  clickActions[button.dataset.action]?.(button, button.dataset.id);
});
// The lasting "Not saved" line under a note box while the playthrough is full (QA-B3-6). A status, so it is read out.
function noteFull(input, full) {
  let line = input.nextElementSibling?.classList.contains('note-full') ? input.nextElementSibling : null;
  if (!full) { line?.remove(); return; }
  if (!line) {
    line = document.createElement('p');
    line.className = 'note-full';
    line.setAttribute('role', 'status');
    input.after(line);
  }
  line.textContent = playthroughFullText;
}
document.addEventListener('input', (event) => {
  const input = event.target;
  const field = input.dataset.field;
  if (input.id === 'guide-search') {
    guideSearch = input.value;
    renderGuideResults();
  }
  if (input.id === 'global-search') {
    if (window.leonidaLoadScreens) return;
    const output = utilityDialog.querySelector('#global-results');
    if (!normalise(input.value)) output.innerHTML = youSearchStart();
    else if (!catalogWait(output, () => {
      if (utilityDialog.open && input.isConnected) input.dispatchEvent(new Event('input', {bubbles:true}));
    })) output.innerHTML = catalogGlobal(input.value);
  }
  if (input.id === 'map-query' || input.id === 'sheet-query') {
    state.map.query = input.value;
    for (const other of atlas.frame.querySelectorAll('input[type="search"]'))
      if (other !== input) other.value = input.value;
    setMapFilter();
  }
  if (field === 'radio' || field === 'cues') {
    state.audio[field] = Number(input.value);
    updateVolume();
  }
  if (field === 'stop-note') {
    const stop = state.queue.find((stop) => stop.key === input.dataset.id);
    if (stop) {
      const before = stop.note;
      stop.note = input.value;
      // Full (QA-B3-6): the typed text stays in the box, the save keeps the note it had, and the reason stays beside it.
      if (!textFits(before, stop.note)) {
        stop.note = before;
        noteFull(input, true);
        return;
      }
      noteFull(input, false);
    }
    save();
  }
  if (field === 'place-note') {
    const before = state.notes[input.dataset.id];
    state.notes[input.dataset.id] = input.value;
    if (!textFits(before, input.value)) {
      if (before === undefined) delete state.notes[input.dataset.id];
      else state.notes[input.dataset.id] = before;
      noteFull(input, true);
      return;
    }
    noteFull(input, false);
    save();
    paintMap();
  }
});
document.addEventListener('change', (event) => {
  const control = event.target;
  switch (control.dataset.field) {
    case 'category':
      state.map.category = control.value;
      for (const item of atlas.frame.querySelectorAll('[data-field="category"]')) item.value = control.value;
      setMapFilter();
      break;
    case 'chapter':
      storyMoveTo(Number(control.value));
      if (storyEnding) utilityDialog.querySelector('[data-story-stay]')?.focus();
      break;
    case 'step':
      tickStep(control);
      break;
    case 'effects':
      state.audio.effects = control.checked;
      if (!control.checked) cuePlayer?.pause();
      updateVolume();
      cue('click');
      break;
    case 'mute':
      state.audio.mute = control.checked;
      updateVolume();
      updateRadioUI();
      break;
    case 'import':
      previewImport(control);
      break;
  }
});
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!detailDialog.open) openUtility('search');
  }
  if (event.key === 'Escape' && !event.defaultPrevented && utilityDialog.open) {
    event.preventDefault();
    closeUtility();
    return;
  }
  // "?" lists the shortcuts, and pressed again closes the list, unless something is being typed or another dialog is open.
  if (event.key === '?' && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.target.matches?.('input:not([type=checkbox],[type=radio],[type=range]),select,textarea,[contenteditable=true]')) {
    const listed = utilityDialog.open && utilityKind === 'keys';
    if (!listed && document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (listed) closeUtility(); else openUtility('keys');
    return;
  }
  if (event.key === 'Escape' && route.detail?.type === 'place') closeDetail();
  if (utilityDialog.open && utilityKind === 'hd' && ['ArrowLeft', 'ArrowRight'].includes(event.key) &&
      !(hdZoom && event.target.id === 'hd-stage')) {
    event.preventDefault();
    moveHd(event.key === 'ArrowLeft' ? -1 : 1);
  }
  if (utilityDialog.open && utilityKind === 'lightbox' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    clickActions[event.key === 'ArrowLeft' ? 'light-prev' : 'light-next']();
  }
});
document.addEventListener('dragstart', (event) => {
  const handle = event.target.closest('.stop-number');
  if (!handle) return;
  dragKey = handle.closest('[data-stop]').dataset.stop;
  event.dataTransfer.setData('text/plain', dragKey);
  event.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (event) => {
  if (dragKey && event.target.closest('[data-stop]')) event.preventDefault();
});
document.addEventListener('drop', (event) => {
  const row = event.target.closest('[data-stop]');
  if (dragKey && row) {
    event.preventDefault();
    moveStop(dragKey, row.dataset.stop);
    dragKey = '';
  }
});
document.addEventListener('dragend', () => {
  dragKey = '';
});
for (const dialog of [detailDialog, utilityDialog])
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      if (dialog === detailDialog) closeDetail();
      else closeUtility();
    }
  });
Object.assign(clickActions,editionActions,tripActions,phoneActions);
function registerReferenceScreens() {
  gallery.push(...photoArchive.map(p=>[p.file,p.title]));
  if (window.leonidaLoadScreens) indexMissionScenes();
  Object.assign(clickActions,museumActions,dispatchActions,flagActions,hdActions);
}
if (!window.leonidaLoadScreens) registerReferenceScreens();
function startCompanion() {
  initialise();
  initEdition();
  firstRadio();
  restoreMobileDrawer();
  if (!window.leonidaLoadScreens) setTimeout(lateFetchAll, 2500);
}
if (window.leonidaStartCompanion) window.leonidaStartCompanion(startCompanion);
else startCompanion();
