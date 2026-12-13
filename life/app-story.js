// Chapters (#app/story): where the player is in the story, what the next point of no return takes away, and what can
// still be missed. The facts are storyFacts in story-data.js; what may be shown is decided by storyAllows() and the
// level in state.js. Also here: the level and position controls the spoiler settings use, and the one-time question on
// the home screen.
// Saved in the playthrough: state.story (level, at, ticks). Saved on the device: storyAsked in leonida.shell.v1, true
// once the question has been answered or put away. Nothing leaves the device.

const storyLevelText = {
  strict:['Hide the story', 'No missions, people or strangers. Weapons that only a mission gives are hidden too.'],
  where:['Up to where I am', 'The story up to and including your chapter, and nothing after it.'],
  gameplay:['Gameplay only', 'Everything about vehicles, weapons, places and activities. No missions or people.'],
  all:['Show everything', 'Every chapter, endings included.'],
};
const storyPlaceText = ['Not started', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4', 'Chapter 5', 'Finished the story'];
const storyWhere = () => storyChosen() ? storyPlaceText[storyChapter()] : 'Not said yet';
const storyLevelSummary = () => storyLevelText[storyLevel()][0]+(storyLevel() === 'where' ? ' · '+storyWhere() : '');

// Chapters opened by hand for this visit only: leaving the screen seals them again. Nothing is stored.
const storyPeek = new Set();
// "Finished" has been pressed and not yet confirmed. Saying so takes the spoiler protection off, so it is asked twice.
let storyEnding = false;
const storyMustAsk = at => at === 6 && storyLevel() === 'where' && !(storyChosen() && storyChapter() === 6);
const storySure = () => '<div class="story-sure" role="group" aria-label="Finished the story?"><p><strong>Finished the story?</strong> <span>This shows everything, endings included.</span></p>' +
  '<div><button type="button" data-story-end>Yes, show it all</button><button type="button" data-story-stay>Go back</button></div></div>';
const storyOpen = chapter => storyPeek.has(chapter) || storyAllows(chapter);
// "Show everything" on the home screen's question has been pressed and not yet confirmed. It sits beside "Not now", so a
// slip of the finger must not show the story: it is asked twice, like "Finished".
let storyRevealing = false;
const storyRevealSure = () => '<div class="story-sure" role="group" aria-label="Show everything?"><p><strong>Show everything?</strong> <span>Every chapter, endings included.</span></p>' +
  '<div><button type="button" data-story-reveal>Yes, show it all</button><button type="button" data-story-keep>Go back</button></div></div>';

// Changing the place or the level. Both can be undone from the message.
function storyChange(change, message) {
  const before = {story:state.story, chapter:state.chapter, spoilers:state.spoilers}, asked = shellPrefs().storyAsked === true;
  setShellPref('storyAsked', true);
  change();
  storyPeek.clear();
  storyEnding = false;
  changeSpoilers();
  refreshPhoneHome();
  // Undo also brings the question back if this was its answer.
  notifyUser(message(), () => { Object.assign(state, before); setShellPref('storyAsked', asked); changeSpoilers(); refreshPhoneHome(); });
  if (main.querySelector('.finder')) toast.classList.add('is-top');
}
// A place given by the player. "Finished" has nothing left to spoil, so it shows everything, once it has been confirmed;
// stepping back from it returns to "Up to where I am". Any other level is kept.
function storyMoveTo(at, sure = false) {
  if (storyMustAsk(at) && !sure) { storyEnding = true; changeSpoilers(); refreshPhoneHome(); return; }
  storyChange(() => {
    const level = storyLevel(), wasDone = storyChapter() === 6;
    setStory(at === 6 && level === 'where' ? 'all' : level === 'all' && wasDone && at < 6 ? 'where' : level, at);
  }, () => at === 6 ? 'Story finished. Nothing is hidden now.' : at ? storyPlaceText[at]+' set.' : 'Set to not started.');
}
function storySetLevel(level) {
  storyChange(() => setStory(level), () => storyLevelText[level][0]+' is on.');
}
const storyLevelChoice = () => '<fieldset class="story-levels"><legend>What the app may show</legend>'+storyLevels.map(level =>
  '<label><input type="radio" name="story-level" data-story-level="'+level+'"'+(storyLevel() === level ? ' checked' : '')+'><span><strong>'+storyLevelText[level][0]+'</strong><small>'+storyLevelText[level][1]+'</small></span></label>').join('')+'</fieldset>';

// Where a row leads: the walkthrough, the GTA Base record and the pin, each only if it exists and may be shown.
const storyCloses = row => gtaBaseById.get(row.untilMission)?.[1] || '';
const storyGuideOf = title => {
  const mission = title && missions.find(item => normalise(item.title) === normalise(title)), guide = mission && findItem('guide', mission.guide);
  return guide && allowed(guide, state) ? guide : null;
};
// A walkthrough is called one only when it says how to get this row: it is the row's own mission, or the data says so
// (walk). The mission that merely shuts the row is named as that, so nobody starts it by following the wrong link.
function storyLinks(row) {
  const own = storyGuideOf(row.mission || row.title) || row.walk && (storyGuideOf(gtaBaseById.get(row.recordId)?.[1]) || storyGuideOf(storyCloses(row))), shuts = own ? null : storyGuideOf(storyCloses(row));
  const record = gtaBaseById.get(row.recordId || row.missionId), pins = peopleNamedPins(row.title), about = '<span class="sr-only">: '+esc(row.title)+'</span>';
  return (own || shuts ? '<a href="'+esc(pathFor('guides', own || shuts))+'">'+(own ? 'Walkthrough' : 'Closing mission')+about+'</a>' : '') +
    (record && gtaBaseVisible(record) ? '<a href="#catalog/gtabase/'+record[0]+'">Details'+about+'</a>' : '') +
    (pins.length === 1 ? '<a href="'+esc(discoveryPinHref(pins[0].id))+'">Map'+about+'</a>' : '');
}
function storySources(row) {
  const count = new Set(row.source.map(url => new URL(url).hostname)).size, said = row.agreement === 'sources disagree' ? 'Guides disagree' : row.agreement === 'one source' ? 'One guide says so' : count+' guides agree';
  return '<p class="story-src" data-said="'+esc(row.agreement)+'">'+said+'<span class="sr-only"> on '+esc(row.title)+'</span></p>';
}
// Finished in the player's own walkthrough ticks, objectives or session. Not ticked is not the same as not done.
function storyMissionDone(title) {
  const mission = missions.find(item => normalise(item.title) === normalise(title));
  if (!mission) return false;
  const rows = objectiveRows(mission), ticks = new Set(state.missionObjectives[mission.id] || []), guide = mission.guide && findItem('guide', mission.guide);
  return rows.length > 0 && rows.every(row => ticks.has(row.key)) || guide?.steps.length > 0 && readProgress(guide).done === guide.steps.length ||
    state.queue.some(stop => stop.key === itemKey(mission) && stop.done);
}
const storyTicked = id => state.story.ticks.includes(id);
// A step on a gate's list and the row it is about are one thing to the player, so one tick does both. A row with two
// steps (the motel's cards and its magazines) is ticked when both are.
const storySteps = new Map(storyFacts.gates.flatMap(gate => gate.before.filter(step => step.row).map(step => [step.id, step.row])));
function storyTickedWith(ticks, id, on) {
  const next = new Set(ticks), row = storySteps.get(id) || id, steps = [...storySteps].filter(([, of]) => of === row).map(([step]) => step);
  for (const one of id === row ? [row, ...steps] : [id]) if (on) next.add(one); else next.delete(one);
  if (id !== row) { if (steps.every(step => next.has(step))) next.add(row); else next.delete(row); }
  return [...next];
}
const storyMain = chapter => missions.filter(item => item.chapter === chapter && missionEvidence[item.source]?.kind === 'Story mission');

const storyBox = (id, label) => '<label class="story-tick"><input type="checkbox" data-story-tick="'+id+'"'+(storyTicked(id) ? ' checked' : '')+' aria-label="'+esc(label)+'"><span aria-hidden="true">'+phoneGlyph('check')+'</span></label>';
const storyKind = {mission:'Side job or scene', weapon:'Weapon', item:'Item', choice:'Choice'};

// The line through the story: Start, five chapters, End, with a bar where each chapter shuts behind you. It is also the
// control that says where the player is.
function storySpine(at) {
  const main = at >= 1 && at <= 5 ? storyMain(at) : [], done = main.filter(item => storyMissionDone(item.title)).length;
  const label = ['Start', '1', '2', '3', '4', '5', 'End'];
  return '<div class="story-spine" role="group" aria-label="How far you are in the story" style="--done:'+(main.length ? (done / main.length).toFixed(3) : 0)+'">' +
    storyPlaceText.map((name, stop) => '<button type="button" data-story-at="'+stop+'"'+(stop === at ? ' aria-current="step"' : '')+' aria-label="'+name+'"' +
      ' class="'+(at === null ? '' : stop < at ? 'is-past' : stop === at ? 'is-here' : 'is-later')+(stop >= 1 && stop <= 5 ? ' has-gate' : '')+'"><i aria-hidden="true">'+label[stop]+'</i></button>').join('')+'</div>' +
    (done ? '<p class="story-done">'+done+(done === 1 ? ' main mission' : ' main missions')+' ticked in your walkthroughs</p>' : '');
}
// Guides do not agree that every gate is one; a disputed gate is called likely wherever it is named.
const storyLikely = gate => gate.agreement !== 'sources agree';
const storyGateCount = gate => gate.before.filter(step => storyTicked(step.id)).length;
const storyGateState = gate => {
  const done = storyGateCount(gate), all = gate.before.length;
  return done === all ? 'All done. Carry on when you like.' : done+' of '+all+' done';
};
// The recording says what is lost, so it is offered beside that list and folded away with it.
const storyListen = chapter => typeof briefingById === 'function' && briefingById('chapter-'+chapter) && storyAllows(chapter)
  ? '<p class="story-acts"><a href="#app/briefing/chapter-'+chapter+'">Listen<span class="sr-only"> to the Chapter '+chapter+' briefing</span></a></p>' : '';
// What happens is folded away: a player at the start of a chapter sees the deadline and what to do, and no more. Somebody
// who has chosen "Show everything" has nothing to unfold.
const storyFull = () => storyLevel() === 'all';
function storyGate(gate, inner = false) {
  const id = 'story-title-'+gate.id, head = inner ? 'h3' : 'h2', sub = inner ? 'h4' : 'h3';
  return '<section class="story-gate'+(inner ? ' is-inner' : '')+'" aria-labelledby="'+id+'" data-gate="'+gate.id+'"><div class="story-gate-what"><p class="story-brow">'+(storyLikely(gate) ? 'Likely point' : inner ? 'Point' : 'Next point')+' of no return</p>' +
    '<'+head+' class="story-gate-title" id="'+id+'">'+esc(gate.title)+'</'+head+'><p class="story-sum">'+esc(gate.summary)+'</p>' +
    '<details class="story-lose"'+(storyFull() ? ' open' : '')+'><summary>What you lose</summary><ul class="story-loses">'+gate.loses.map(text => '<li>'+esc(text)+'</li>').join('')+'</ul>' +
    '<'+sub+' class="story-keep">You keep</'+sub+'><ul class="story-keeps">'+gate.keeps.map(text => '<li>'+esc(text)+'</li>').join('')+'</ul>'+storyListen(gate.chapter)+'</details>' +
    '<div class="story-acts">'+storyLinks({...gate, title:gate.mission})+storySources(gate)+'</div></div>' +
    '<div class="story-before"><div class="story-before-head"><'+sub+' class="story-before-title">Before you go</'+sub+'><p data-story-count="'+gate.id+'" role="status">'+storyGateState(gate)+'</p></div><ol>' +
    gate.before.map(step => {
      const row = step.link && gtaBaseById.get(step.link.split('/').pop()), open = row && gtaBaseVisible(row);
      return '<li>'+storyBox(step.id, step.text)+'<div><p>'+esc(step.text)+'</p>'+(step.source ? storySources({...step, title:step.text}) : '')+'</div>'+(open ? '<a href="'+esc(step.link)+'">How<span class="sr-only">: '+esc(step.text)+'</span></a>' : '')+'</li>';
    }).join('')+'</ol><p class="story-replay">'+esc(storyFacts.replay.text)+'</p></div></section>';
}
// One missable. `past` is for a chapter already left: the row then says whether it is gone.
function storyRow(row, past) {
  const got = storyTicked(row.id) || row.kind === 'mission' && storyMissionDone(row.title), shut = !got && !past && storyCloses(row) && storyMissionDone(storyCloses(row));
  const tag = got ? '' : past ? row.after === 'maybe' ? 'May still be there' : 'Gone' : shut ? 'Its mission is ticked as done' : '';
  return '<li class="story-row'+(got ? ' is-got' : past && row.after !== 'maybe' || shut ? ' is-gone' : '')+'">'+storyBox(row.id, 'Got it: '+row.title) +
    '<div><h4>'+esc(row.title)+'</h4><p>'+esc(row.note)+'</p>'+(row.more ? '<p class="story-more">'+esc(row.more)+'</p>' : '')+'</div><div class="story-acts"><span>'+storyKind[row.kind]+'</span>'+(tag ? '<b>'+tag+'</b>' : '')+storyLinks(row)+storySources(row)+'</div></li>';
}
const storyMissables = chapter => storyFacts.missables.filter(row => row.chapter === chapter);
// Grouped by what closes them, in the order the story reaches it.
function storyDeadlines(chapter, past = false) {
  const groups = [];
  for (const row of storyMissables(chapter)) {
    if (groups.at(-1)?.until !== row.until) groups.push({until:row.until, rows:[]});
    groups.at(-1).rows.push(row);
  }
  return '<ol class="story-line">'+groups.map(group => '<li><h3><small>'+(past ? 'Closed by' : 'Last chance')+'</small>'+esc(group.until)+'</h3><ul>'+group.rows.map(row => storyRow(row, past)).join('')+'</ul></li>').join('')+'</ol>';
}
// One button for a whole list: what happens, and what it costs to miss a row (`more` in the data).
const storyMoreButton = chapter => storyMissables(chapter).some(row => row.more) ? '<button type="button" class="button ghost story-more-go" data-story-more aria-expanded="'+storyFull()+'">'+(storyFull() ? 'Hide details' : 'Show details')+'</button>' : '';
const storyFold = () => storyFull() ? ' is-full' : '';
const storyTally = chapter => {
  const rows = storyMissables(chapter);
  return rows.filter(row => storyTicked(row.id)).length+' of '+rows.length+' ticked';
};
const storyName = chapter => storyOpen(chapter) ? storyFacts.chapters[chapter - 1].name : '';
const storyCounts = chapter => {
  const n = storyMissables(chapter).length;
  return (n === 1 ? '1 thing' : n+' things')+' to catch, 1 '+(storyLikely(storyFacts.gates[chapter - 1]) ? 'likely ' : '')+'point of no return';
};
const storySealed = chapter => '<li class="story-seal"><span class="story-num" aria-hidden="true">'+chapter+'</span><p><strong>Chapter '+chapter+'</strong><small>'+storyCounts(chapter)+'</small></p>' +
  '<button type="button" class="button ghost" data-story-peek="'+chapter+'">Show for this visit<span class="sr-only">: Chapter '+chapter+'</span></button></li>';
const storyHide = chapter => storyPeek.has(chapter) ? '<button type="button" class="button ghost" data-story-seal="'+chapter+'">Hide again<span class="sr-only">: Chapter '+chapter+'</span></button>' : '';
function storyChapterBlock(chapter, past, open) {
  return '<li><details class="story-chapter'+(past ? ' is-full' : storyFold())+'" data-chapter="'+chapter+'"'+(open ? ' open' : '')+'><summary><span class="story-num" aria-hidden="true">'+chapter+'</span><span><strong>Chapter '+chapter+'</strong><small>'+esc(storyName(chapter))+'</small></span>' +
    '<em data-story-tally="'+chapter+'">'+storyTally(chapter)+'</em></summary>' +
    (past ? '<p class="story-said">This chapter is behind you. What is marked Gone only comes back by loading a save made before it.</p>'+(storyPeek.has(chapter) ? '<p class="story-tools">'+storyHide(chapter)+'</p>' : '')
      : storyGate(storyFacts.gates[chapter - 1], true)+'<p class="story-tools">'+storyMoreButton(chapter)+storyHide(chapter)+'</p>')+storyDeadlines(chapter, past)+'</details></li>';
}

function renderStory(app, parts) {
  if (!main.querySelector('.hub.story')) { storyPeek.clear(); storyEnding = false; } // arriving from another screen is a new visit
  if (parts?.[0] === 'find') return renderMissionFinder(app, parts.slice(1));
  const chosen = storyChosen(), at = chosen ? storyChapter() : null, playing = at >= 1 && at <= 5, want = Number(parts?.[0]);
  const left = playing ? storyMissables(at).filter(row => !storyTicked(row.id)).length : 0;
  const head = at === null ? 'How far are you?' : at === 0 ? 'Not started' : at === 6 ? 'Story finished' : 'Chapter '+at;
  const sub = at === null ? 'Pick your place on the line. The app then shows what you can still miss, and keeps everything after it out of sight.'
    : at === 0 ? 'Move along the line when Chapter 1 begins.' : at === 6 ? 'No points of no return left.' : storyName(at);
  let body = '';
  if (playing && storyOpen(at)) {
    body = storyGate(storyFacts.gates[at - 1]) + '<section class="story-open'+storyFold()+'" aria-labelledby="story-open-title"><h2 id="story-open-title">Still open in this chapter</h2>' +
      '<p class="story-said"><span data-story-left>'+(left ? left+' left to tick' : 'All ticked')+'</span>, in the order the story closes them. Details say what happens.</p><p class="story-tools">'+storyMoreButton(at)+storyHide(at)+'</p>'+storyDeadlines(at)+'</section>';
  } else if (playing) {
    body = '<section class="story-gate is-sealed" aria-labelledby="story-gate-title"><div class="story-gate-what"><p class="story-brow">Point of no return</p><h2 id="story-gate-title">'+(storyLikely(storyFacts.gates[at - 1]) ? 'Guides differ on this chapter' : 'This chapter has one')+'</h2>' +
      '<p class="story-sum">There are '+storyFacts.gates[at - 1].before.length+' things worth doing before it ends and '+storyMissables(at).length+' that can be missed on the way. Your setting, '+storyLevelText[storyLevel()][0]+', keeps them covered.</p>' +
      '<button type="button" class="button" data-story-peek="'+at+'">Show Chapter '+at+' for this visit</button></div>' +
      '<div class="story-before"><h3>Safe either way</h3><p class="story-sum">Make a manual save in its own slot before a mission that sounds like a big one.</p><p class="story-replay">'+esc(storyFacts.replay.text)+'</p></div></section>';
  } else if (at === 0) {
    body = '<section class="story-gate is-sealed" aria-labelledby="story-gate-title"><div class="story-gate-what"><p class="story-brow">Worth knowing before you start</p><h2 id="story-gate-title">Every chapter shuts behind you</h2>' +
      '<p class="story-sum">'+esc(storyFacts.replay.text)+' Keep one save from each chapter.</p></div></section>';
  } else if (at === 6) {
    body = '<section class="story-gate is-sealed" aria-labelledby="story-gate-title"><div class="story-gate-what"><p class="story-brow">After the story</p><h2 id="story-gate-title">100% is still open</h2>' +
      '<p class="story-sum">'+esc(storyFacts.hundred.text)+'</p><div class="story-acts"><a href="#app/progress">Open the 100% checklist</a></div></div></section>';
  }
  const list = [1, 2, 3, 4, 5], past = at === null ? [] : list.filter(n => n < at), later = list.filter(n => at === null || n > at);
  const block = (n, isPast) => storyOpen(n) && at !== null || storyPeek.has(n) ? storyChapterBlock(n, isPast, n === want || storyPeek.has(n)) : storySealed(n);
  main.innerHTML = '<article class="hub story" style="'+appPaint(app)+'"><header class="story-head"><p class="story-brow">'+esc(app.name)+'</p><h1>'+esc(head)+'</h1>'+(sub ? '<p>'+esc(sub)+'</p>' : '')+'</header>'+storySpine(at)+(storyEnding ? storySure() : '')+
    '<a class="find-entry" href="#app/story/find">'+phoneGlyph('search')+'<span><strong>Find my place</strong><small>Look up an objective or your last mission</small></span>'+phoneGlyph('chevron')+'</a>'+body +
    (past.length ? '<section class="story-rest" aria-labelledby="story-past"><h2 id="story-past">Behind you</h2><ol>'+past.map(n => block(n, true)).join('')+'</ol></section>' : '') +
    (later.length ? '<section class="story-rest" aria-labelledby="story-later"><h2 id="story-later">'+(at === null ? 'Sealed for now' : 'Still to come')+'</h2><ol>'+later.map(n => block(n, false)).join('')+'</ol></section>' : '') +
    '<section class="story-set" id="story-setting">'+storyLevelChoice()+'</section>' +
    '<p class="hub-note">Put together on '+newsDate(storyFacts.checked)+' from published guides, compared with each other. Each row says whether they agree. '+esc(at === 6 ? '' : storyFacts.hundred.text+' ')+'Leonida Life has not tested these in the game. '+esc(storyFacts.stuck.text)+' '+outLink(storyFacts.stuck.source[0], 'Rockstar Support', 'story-out')+'</p></article>';
}
hubScreens.story = renderStory;

// Controls, wherever they are drawn: the Chapters screen, the spoiler settings and the home screen.
document.addEventListener('click', event => {
  const place = event.target.closest('[data-story-at]'), peek = event.target.closest('[data-story-peek]'), seal = event.target.closest('[data-story-seal]'), more = event.target.closest('[data-story-more]');
  const sure = event.target.closest('[data-story-end]'), stay = event.target.closest('[data-story-stay]');
  if (place || sure || stay) {
    const at = place ? Number(place.dataset.storyAt) : 6, host = event.target.closest('.phone-home, dialog') || main, home = host.matches('.phone-home'), dialog = host.matches('dialog');
    if (place && !storyEnding && storyChosen() && at === storyChapter()) return;
    phoneTap();
    storyEnding = false;
    if (stay) { changeSpoilers(); refreshPhoneHome(); } else storyMoveTo(at, Boolean(sure));
    // The button pressed has been redrawn or is gone: keep the keyboard where it was. When "Finished" is being asked
    // about, the way back has it, so a second press changes nothing.
    const scope = home ? document.querySelector('.phone-home') : host;
    (storyEnding ? scope.querySelector('[data-story-stay]') : home ? scope.querySelector(stay ? '[data-story-at="6"]' : '.phone-searchbar') : scope.querySelector(dialog ? '[data-field="chapter"]' : '.story-spine [data-story-at="'+at+'"]'))?.focus({preventScroll:true});
  } else if (more) {
    const full = more.closest('.story-open, .story-chapter').classList.toggle('is-full');
    more.setAttribute('aria-expanded', String(full));
    more.textContent = full ? 'Hide details' : 'Show details';
  } else if (seal) {
    const chapter = Number(seal.dataset.storySeal);
    storyPeek.delete(chapter);
    renderStory(phoneAppById.get('story'));
    main.querySelector('[data-story-peek="'+chapter+'"]')?.focus();
  } else if (event.target.closest('[data-story-all], [data-story-reveal], [data-story-keep]')) {
    const all = event.target.closest('[data-story-all]'), reveal = event.target.closest('[data-story-reveal]');
    phoneTap();
    storyRevealing = Boolean(all);
    if (reveal) storySetLevel('all'); else refreshPhoneHome();
    const home = document.querySelector('.phone-home');
    home?.querySelector(all ? '[data-story-keep]' : reveal ? '.phone-searchbar' : '[data-story-all]')?.focus({preventScroll:true});
  } else if (event.target.closest('[data-story-skip]')) {
    setShellPref('storyAsked', true);
    refreshPhoneHome();
    document.querySelector('.phone-home .phone-searchbar')?.focus({preventScroll:true});
    notifyUser('You can set this later in Chapters.');
  } else if (peek) {
    const chapter = Number(peek.dataset.storyPeek);
    storyPeek.add(chapter);
    renderStory(phoneAppById.get('story'));
    const shown = main.querySelector('.story-chapter[data-chapter="'+chapter+'"] summary') || main.querySelector('.story-gate .story-tick input');
    shown?.focus();
  }
});
document.addEventListener('change', event => {
  const {storyLevel:level, storyTick:id} = event.target.dataset;
  if (level) {
    const dialog = event.target.closest('dialog');
    storySetLevel(level);
    (dialog || main).querySelector('[data-story-level="'+level+'"]')?.focus({preventScroll:true});
  }
  if (!id) return;
  const before = state.story, on = event.target.checked;
  state.story = {...before, ticks:storyTickedWith(before.ticks, id, on)};
  if (!save()) { state.story = before; event.target.checked = !on; notifyUser('Could not save this on this device.'); return; }
  phoneTap(12);
  for (const box of main.querySelectorAll('[data-story-tick]')) box.checked = storyTicked(box.dataset.storyTick);
  for (const gate of storyFacts.gates) for (const count of main.querySelectorAll('[data-story-count="'+gate.id+'"]')) count.textContent = storyGateState(gate);
  const missable = storyFacts.missables.find(item => item.id === id || item.id === storySteps.get(id));
  if (!missable) return;
  const row = main.querySelector('.story-row [data-story-tick="'+missable.id+'"]')?.closest('.story-row');
  if (row) {
    const past = Boolean(row.closest('.story-chapter')) && missable.chapter < storyChapter(), fresh = document.createElement('template');
    fresh.innerHTML = storyRow(missable, past);
    row.replaceWith(fresh.content);
    main.querySelector('[data-story-tick="'+id+'"]')?.focus({preventScroll:true});
  }
  const tally = main.querySelector('[data-story-tally="'+missable.chapter+'"]'), open = main.querySelector('[data-story-left]');
  if (tally) tally.textContent = storyTally(missable.chapter);
  if (open && missable.chapter === storyChapter()) {
    const left = storyMissables(missable.chapter).filter(item => !storyTicked(item.id)).length;
    open.textContent = left ? left+' left to tick' : 'All ticked';
  }
});

// The question on the home screen, once. It takes the place of the greeting, of the map card, or a little of both
// (app-story.css), so the app grid keeps its size. Where seven answers of 44px and a close button clear of them do not
// fit, it is one link to Chapters. Anybody who has already chosen a chapter or a level is not asked.
const storyAsking = () => !storyChosen() && shellPrefs().storyAsked !== true;
const storyAskCard = () => '<section class="phone-story'+(storyEnding || storyRevealing ? ' is-ending' : '')+'" aria-label="Story progress"><h2>'+phoneGlyph('story')+'<span>Your chapter<small>Spoilers stay hidden</small></span></h2>' +
  '<button type="button" class="phone-story-all" data-story-all><span>Show everything</span></button>' +
  '<a class="phone-story-go" href="#app/story" data-action="phone-launch" data-id="story" draggable="false">'+phoneGlyph('story')+'<span><strong>Choose your chapter</strong><small>Keep later guides hidden</small></span></a>' +
  '<button type="button" class="phone-story-skip" data-story-skip aria-label="Not now">'+phoneGlyph('close')+'</button>'+(storyEnding ? storySure() : storyRevealing ? storyRevealSure() : '') +
  '<div class="phone-story-row">'+storyPlaceText.map((name, at) => '<button type="button" data-story-at="'+at+'" aria-label="'+name+'">'+(at === 0 ? 'Not started' : at === 6 ? 'Finished' : at)+'</button>').join('')+'</div></section>';
// For the reminder list and the home strip (app-progress.js): the next gate, while its list is not finished.
function storyReminder() {
  const at = storyChosen() ? storyChapter() : 0, gate = storyFacts.gates[at - 1];
  if (!gate || !storyAllows(at) || state.story.at === null && state.chapter === 1) return null;
  // Read on the home screen by anybody looking, so it names nothing from the story.
  const left = gate.before.length - storyGateCount(gate);
  return left ? {id:'gate:'+gate.id, kind:'gate', brow:'Chapters', title:left+(left === 1 ? ' thing' : ' things')+' to do before Chapter '+at+' ends', note:'Open the checklist', href:'#app/story', glyph:'story'} : null;
}
