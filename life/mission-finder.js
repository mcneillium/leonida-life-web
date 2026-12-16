// Find my place. Match only records open at the current story setting. No query, photo or
// inferred completion goes into the save, the URL or the player's search history.
const finderPath = '#app/story/find';
const finderTitles = new Map(intelData.missions.map(item => [normalise(gtaBaseById.get(item.id)?.[1]), item.id]));
const finderFiller = new Set('a an and at by do for from go how i im in into is it me my of on the this to up with where you your please need have mission objective help stuck'.split(' '));
const finderSynonyms = new Map([
  ['aircraft','plane'], ['aeroplane','plane'], ['airplane','plane'], ['seaplane','plane'],
  ['parcels','packages'], ['parcel','package'], ['retrieve','collect'], ['gather','collect'],
  ['automobile','car'], ['vehicle','car'], ['repair','fix'], ['police','cops'], ['evade','lose'],
  ['rescue','save'], ['searching','search'], ['looking','search'], ['locate','find'],
]);
function finderWords(text) {
  const tokens = normalise(text).split(' ').map(word => finderSynonyms.get(word) || word);
  return [...new Set(tokens.filter(word => word && !finderFiller.has(word)))];
}
const finderVectors = new Map();
function finderVisible(mission) {
  if (!mission || !storyAllows(mission.chapter) || !allowed(mission, state) || !storyTextOk(mission.title)) return false;
  const record = gtaBaseById.get(finderTitles.get(normalise(mission.title)));
  return !record || gtaBaseVisible(record);
}
function finderObjectives(mission) {
  return objectiveRows(mission).map((row, index) => ({...row, index})).filter(row => storyTextOk(row.label));
}
function finderVector(words, keep) {
  if (!meaningReady()) return null;
  const text = words.join(' ');
  if (finderVectors.has(text)) return finderVectors.get(text);
  const vector = meaningVector(text, meaningHeld);
  if (keep) finderVectors.set(text, vector);
  return vector;
}
// Small pairwise ranker. review/train-finder.py fits the weights on noisy objectives,
// withholding whole missions. Only public record features are cached, never player text.
const finderWeights = [.35376,.19846,.03736,.37791,.0325];
const finderRows = new Map();
function finderGrams(words) {
  const text = words.join(' ');
  const grams = new Set();
  for (let i=2; i<text.length; i++) grams.add(text.slice(i-2,i+1));
  return grams;
}
function finderRecords(mission) {
  if (!finderRows.has(mission)) finderRows.set(mission,
    [{label:mission.title,index:-1}, ...objectiveRows(mission).map((row,index) => ({...row,index}))].map(row => {
      const label = normalise(row.label), tokens = finderWords(label);
      return {row, label, tokens, grams:finderGrams(tokens)};
    }));
  return finderRows.get(mission).filter(record => storyTextOk(record.row.label));
}
function finderMatches(text, pool = missions.filter(finderVisible), weights = finderWeights, collect = null) {
  const plain = normalise(text), words = finderWords(plain).slice(0, 20);
  if (!words.length || plain.length < 2) return [];
  const vector = finderVector(words, false), matches = [], grams = finderGrams(words);
  for (const mission of pool) {
    let best = null;
    for (const {row,label,tokens,grams:otherGrams} of finderRecords(mission)) {
      if (!tokens.length) continue;
      const exact = label === plain, phrase = label.includes(plain);
      let hits = 0;
      for (const word of words) {
        if (tokens.includes(word)) hits++;
        else if (word.length >= 4 && tokens.some(token => token.startsWith(word) || meaningDistance(token, word, 1) === 1)) hits += .78;
      }
      const other = vector && finderVector(tokens, true);
      let similarity = 0;
      if (other) for (let i = 0; i < vector.length; i++) similarity += vector[i] * other[i];
      const coverage = hits / words.length;
      if (!phrase && coverage < .4 && (words.length < 2 || similarity < .72)) continue;
      let shared = 0, ordered = 0, last = -1;
      for (const gram of grams) if (otherGrams.has(gram)) shared++;
      for (const word of words) {
        const at = tokens.indexOf(word, last+1);
        if (at >= 0) { ordered++; last = at; }
      }
      const features = [coverage, Math.min(1, hits/tokens.length), Math.max(0,similarity),
        2*shared / Math.max(1, grams.size+otherGrams.size), ordered/words.length];
      if (collect) collect(mission, row, features);
      const score = (exact ? 2 : phrase ? .45 : 0) + features.reduce((sum,x,i) => sum+x*weights[i],0) + (row.index === -1 ? .06 : 0);
      if (!best || score > best.score) best = {mission, row, score, exact};
    }
    if (best) matches.push(best);
  }
  return matches.sort((a, b) => b.score - a.score || b.mission.chapter - a.mission.chapter);
}

// Follow only explicit prerequisite links. Mission list position says nothing about unlocks.
function finderFollowing(mission) {
  return missions.filter(candidate => missionEvidence[candidate.source]?.priorSources?.includes(mission.source) &&
    finderVisible(candidate) && !storyMissionDone(candidate.title));
}
function finderTarget(mission, index = -1) {
  const guide = storyGuideOf(mission.title), rows = finderObjectives(mission);
  const ticks = state.missionObjectives[mission.id] || [];
  const objective = rows.find(row => row.index === index) || rows.find(row => !ticks.includes(row.key));
  const step = guide && readProgress(guide).first;
  const hint = objective?.label || (step && storyTextOk(step.title) ? step.title : '');
  const links = [{label:guide ? 'Walkthrough' : 'Mission details', href:pathFor('guides', guide || mission), primary:true}];
  const venue = missionEvidence[mission.source]?.start?.split('>').pop().trim().replaceAll('’', "'");
  const ids = [venuePins[venue], ...(guidePinStops[guide?.id] || []).map(([id]) => id),
    ...(guide?.encounter?.discoveryStops || []).map(stop => stop.id)];
  const pin = ids.map(id => discoveryRecords().byId.get(id)).find(row => row && storyPinShown(row) && !discoveryHeld(row));
  const area = findItem('place', mission.startArea);
  if (pin) links.push({label:(pin.id === venuePins[venue] ? 'Mission start' : 'Guide stop')+' · '+discoveryName(discoveryShown(pin)), href:discoveryPinHref(pin.id)});
  else if (area && storyTextOk(area.title)) links.push({label:'Starting area · '+area.title, href:pathFor('atlas', area, area.region)});
  return {hint, links, objective};
}

// Retrieve a hint from this mission only. A shared action ("drive", "go") alone isn't
// enough evidence. Keep the original guide wording, and leave the rest folded away.
function finderTip(mission, objective) {
  const guide = storyGuideOf(mission.title);
  if (!objective || !guide || !allowed(guide, state) || !finderVisible(mission)) return null;
  const words = finderWords(objective.label).filter(word => word.length > 2);
  const vector = finderVector(words, false);
  const steps = guide.steps.filter(step => step.body && storyTextOk(step.title) && storyTextOk(step.body));
  const rows = steps.map(step => {
    const tokens = finderWords(step.title+' '+step.body);
    const anchors = words.filter(word => word.length >= 4 && !/^(find|head|drive|ride|back|take|get|meet|follow|reach|leave|collect|return|way|enter|look|visit|search|walk|make|stop|wait|talk|through)$/.test(word) &&
      tokens.some(token => token.replace(/s$/, '') === word.replace(/s$/, '')));
    if (!anchors.length) return null;
    const other = vector && finderVector(tokens, true);
    let similarity = 0;
    if (other) for (let i=0; i<vector.length; i++) similarity += vector[i] * other[i];
    const overlap = words.filter(word => tokens.includes(word)).length / words.length;
    return {step, score:overlap * .5 + Math.max(0, similarity) * .35 + Math.min(2, anchors.length) * .15};
  }).filter(Boolean).sort((a,b) => b.score - a.score);
  const best = rows[0];
  return best && best.score >= .47 && (!rows[1] || best.score - rows[1].score >= .06) ? best.step : null;
}

function finderResume() {
  const candidates = missions.filter(finderVisible).filter(m => !storyMissionDone(m.title));
  const active = byKey(state.active);
  const recent = [active && missionForGuide(active), ...candidates.filter(m => m.guide && m.guide === state.lastGuide)];
  return recent.find(m => candidates.includes(m)) || candidates.find(m => state.missionObjectives[m.id]?.length ||
    (m.guide && state.records[m.guide]?.steps?.length));
}
function finderLink(mission, label, suffix = '') {
  return '<a class="find-row" href="'+finderPath+'/'+esc(mission.id)+suffix+'"><span><strong>'+esc(mission.title)+
    '</strong><small>'+esc(label)+'</small></span>'+phoneGlyph('chevron')+'</a>';
}
function finderPlan(mission, index) {
  const {hint, links, objective} = finderTarget(mission, index);
  const tip = finderTip(mission, objective);
  const scenes = scenesByMission.get(normalise(mission.title));
  const scene = objective && scenes?.find(([name]) => normalise(name.replace(/\band\b/gi, '&')) === normalise(objective.label.replace(/\band\b/gi, '&')));
  const image = scene && storyTextOk(scene[0]) ? '<img class="find-scene" src="'+esc(gtaBasePhoto(scene[1][0]))+'" alt="" decoding="async">' : '';
  const done = storyMissionDone(mission.title);
  const facts = missionEvidence[mission.source], requirement = facts?.requirement;
  const need = facts?.priorSources?.length > 1 && requirement && storyTextOk(requirement);
  return '<section class="find-plan"><p class="story-brow">'+esc(chapterName(mission.chapter))+' · '+(done ? 'Recorded as done' : 'Current mission')+
    '</p><h2>'+esc(mission.title)+'</h2>'+(hint ? '<p class="find-hint">'+esc(hint)+'</p>' : '')+image+
    (need ? '<p class="find-note">Check the requirements · '+esc(baseText(requirement))+'</p>' : '')+
    finderCoach(mission,objective,tip)+
    '<div class="find-actions"><a class="button primary" href="#assistant/step/'+mission.id+'/'+(objective?.index ?? -1)+'">Ask Intel about this step</a>'+
    links.map(link => '<a class="button ghost" href="'+esc(link.href)+'">'+esc(link.label)+'</a>').join('')+
    '</div><a class="find-after" href="'+finderPath+'/'+mission.id+'/after">I finished this · What comes next? '+phoneGlyph('chevron')+'</a></section>';
}
function finderBefore(chapter) {
  const gate = storyFacts.gates[chapter - 1];
  if (!gate || !storyAllows(chapter) || chapter !== storyChapter()) return '';
  const left = gate.before.filter(step => !storyTicked(step.id) && storyTextOk(step.text));
  const missed = storyMissables(chapter).filter(row => !storyTicked(row.id));
  return '<aside class="find-before"><p class="story-brow">Before you continue</p><h2>Chapter '+chapter+'</h2>'+
    (storyTextOk(gate.title) ? '<p>'+(storyLikely(gate) ? 'Possible point of no return' : 'Point of no return')+' · '+esc(gate.title)+'</p>' : '')+
    (left.length ? '<ul>'+left.map(step => '<li>'+esc(step.text)+'</li>').join('')+'</ul>' : '<p>'+esc(storyGateState(gate))+'</p>')+
    '<a class="find-after" href="#app/story">Review missables · '+missed.length+' unticked '+phoneGlyph('chevron')+'</a></aside>';
}
function finderResult(mission, part) {
  const after = part === 'after';
  const next = after ? finderFollowing(mission) : [];
  let body;
  if (after) {
    body = '<section class="find-plan"><p class="story-brow">After '+esc(mission.title)+'</p><h2>What’s next?</h2>'+
      (next.length ? '<p>These missions list this one as a requirement. Check the markers in your game for which are available.</p>'+
        next.map(m => finderLink(m, chapterName(m.chapter)+' · '+missionEvidence[m.source].kind)).join('') :
        '<p>No further unticked missions are linked here at your story setting. Check your chapter or choose another goal.</p>'+
        '<div class="find-actions"><a class="button ghost" href="#app/story">Chapters</a><a class="button ghost" href="#app/progress/todo">100% goals</a></div>')+'</section>';
  } else body = finderPlan(mission, Number(part ?? -1));
  return '<div class="find-grid">'+body+finderBefore(mission.chapter)+'</div>'+
    '<a class="find-after" href="'+finderPath+'">Choose a different mission</a>';
}

function storyFindFromLens(text) {
  navigate(finderPath);
  const field = main.querySelector('#find-objective');
  if (field) {
    field.value = String(text).trim().slice(0, field.maxLength);
    field.dispatchEvent(new Event('input'));
  }
}
// Retain the editable text only while visiting the finder, including Back from a candidate.
let finderDraft = null;
function renderMissionFinder(app, parts) {
  const mission = parts[0] && findItem('mission', parts[0]);
  const chosen = finderVisible(mission), resume = !chosen && finderResume();
  if (!main.querySelector('.finder') || finderDraft?.profile !== STATE_KEY) finderDraft = {profile:STATE_KEY, text:''};
  const previous = finderDraft.text;
  const top = '<article class="hub story finder" style="'+appPaint(app)+'"><header class="story-head"><a class="story-brow" href="#app/story">Chapters</a><h1>Find my place</h1></header>';
  const end = '<p class="hub-note">Suggestions come from community guides and your ticks on this device. Looking up a mission leaves your progress alone.</p></article>';
  if (chosen) {
    main.innerHTML = top+finderResult(mission, parts[1])+end;
    return;
  }
  const pool = missions.filter(finderVisible);
  main.innerHTML = top+
    '<div class="find-search"><label for="find-objective">Mission name or words from your screen</label>'+
    '<div><input type="search" id="find-objective" autocomplete="off" maxlength="160" placeholder="Type an objective…" value="'+esc(previous)+'">'+
    '<a href="#app/lens/objective">'+phoneGlyph('lens')+' Scan</a></div></div>'+
    (!pool.length ? '<p class="find-note">'+(storyLevel() !== 'where' ? 'Your spoiler setting hides mission names. Choose “Up to where I am” below to match objectives in your chapter.' :
      'Choose your chapter to see missions. Later chapters stay hidden.')+'</p>'+storySpine(storyChosen() ? storyChapter() : null)+
      (storyEnding ? storySure() : '')+(storyLevel() !== 'where' ? storyLevelChoice() : '') :
      '<div class="find-actions"><a class="button ghost" href="#app/story">'+esc(storyWhere())+' · Change</a>'+
      '<a class="button ghost" href="#app/progress/todo">100% goals</a></div>')+
    '<div id="find-matches"></div>'+end;
  const input = main.querySelector('#find-objective'), box = main.querySelector('#find-matches');
  input.addEventListener('input', () => { finderDraft.text = input.value; });
  if (!pool.length) return;
  function draw() {
    const text = input.value.trim();
    if (text) {
      const hits = finderMatches(text, pool).slice(0, 8);
      box.innerHTML = '<p role="status" class="find-note">'+(hits.length ? 'Choose the mission that matches your screen.' :
        'No clear match. Try a few distinctive words or check your chapter.')+'</p>'+
        hits.map(({mission:m, row}) => finderLink(m, chapterName(m.chapter)+(row.index >= 0 ? ' · '+row.label : ''), '/'+row.index)).join('');
      return;
    }
    const chapters = [...new Set(pool.map(m => m.chapter))].reverse();
    box.innerHTML = (resume ? '<p class="story-brow">From your progress</p>'+finderLink(resume, 'Resume mission') : '')+
      '<h2>Last mission you finished</h2>'+chapters.map(chapter =>
        '<details'+(chapter === storyChapter() ? ' open' : '')+'><summary>'+esc(chapterName(chapter))+'</summary>'+
        pool.filter(m => m.chapter === chapter).map(m => finderLink(m, storyMissionDone(m.title) ? 'Recorded as done' : missionEvidence[m.source]?.kind || 'Mission', '/after')).join('')+'</details>').join('');
  }
  input.addEventListener('input', draw);
  draw();
  if (!meaningReady() && !navigator.connection?.saveData) meaningLoad().then(ok => {
    if (ok && input.isConnected && input.value.trim()) draw();
  });
}

function finderCoach(mission,objective,tip) {
  if(!objective || !finderVisible(mission))return '';
  const rows=finderObjectives(mission), at=rows.findIndex(r=>r.key===objective.key);
  if(at<0)return '';
  const done=new Set(state.missionObjectives[mission.id] || []);
  const earlier=rows.slice(0,at).filter(r=>!done.has(r.key)).at(-1);
  const prior=earlier?'<p>Check the previous unticked objective · '+esc(earlier.label)+'</p>':'';
  const detail=tip?'<details class="find-tip"><summary>Show a hint</summary><p>'+esc(tip.body)+'</p></details>':'';
  const nudge=tip?.title && normalise(tip.title)!==normalise(objective.label)?'<p>'+esc(tip.title)+'</p>':'';
  const next=rows.slice(at+1).find(r=>!done.has(r.key));
  return '<section class="vision-coach"><strong>Mission Coach</strong><p>Objective '+(at+1)+' of '+rows.length+
    (done.has(objective.key)?' · Ticked':' · In progress')+'</p>'+
    (nudge || prior?'<details><summary>Give me a nudge</summary>'+prior+nudge+'</details>':'')+
    detail+(next?'<details><summary>Preview the next unticked step</summary><p>'+esc(next.label)+'</p><a href="'+
      finderPath+'/'+encodeURIComponent(mission.id)+'/'+next.index+'">Focus on this step</a></details>':'')+'</section>';
}
