// Leonida Life: app-second.js
// Second Screen (#app/second): one thing in large type for a phone propped beside the TV.
// The player turns the page by hand; nothing here talks to the console. The three sources are read from
// the existing tables: guide steps (companionGuides and the saved step records), the stops of the active
// map itinerary (state.discoveryTrails) and the cheat book (the same rows and spoiler filter as #cheats).
// Device preferences, kept with shellPrefs(): secondSleep (minutes without a tap before the screen may
// sleep again) and secondLast (the source and position last shown). Nothing is added to the playthrough.

const secondScreen = {open:false, lock:null, asking:false, wake:'idle', deadline:0, timer:0, observer:null, reader:null};
const secondSleepChoices = [15, 30, 60];
const secondSleepMinutes = () => secondSleepChoices.includes(shellPrefs().secondSleep) ? shellPrefs().secondSleep : 30;
const secondPad = () => shellPrefs().platform === 'xbox' ? 'xbox' : 'ps5';
const secondPadName = pad => pad === 'xbox' ? 'Xbox Series X|S' : 'PlayStation 5';

// Keeping the screen awake. This holds its own wake lock and leaves the Settings one (phoneWakeLock) alone.
function secondWakeState() {
  const s = secondScreen;
  if (!('wakeLock' in navigator)) return {text:'This browser cannot keep the screen awake', tone:'off'};
  if (s.lock) return {text:'Staying awake', tone:'on'};
  if (typeof phoneShell !== 'undefined' && phoneShell.wake) return {text:'Staying awake (switched on in Settings)', tone:'on'};
  if (s.wake === 'expired') return {text:'Screen can sleep again', tone:'off', action:'Keep awake'};
  if (s.wake === 'refused') return {text:'This device is not keeping the screen awake', tone:'off', action:'Try again'};
  return {text:'Asking to stay awake…', tone:'off'};
}
function secondWakePaint() {
  const info = secondWakeState();
  for (const node of main.querySelectorAll('[data-second-wake]')) {
    const text = node.dataset.secondWake === 'short' && info.action ? '' : info.text;
    if (node.textContent !== text) node.textContent = text;
    node.dataset.tone = info.tone;
  }
  for (const box of main.querySelectorAll('.second-sleep')) {
    const label = box.querySelector('span'), button = box.querySelector('button');
    if (label.textContent !== (info.action ? info.text : '')) label.textContent = info.action ? info.text : '';
    button.textContent = info.action || '';
    box.hidden = !info.action;
  }
}
async function secondWakeOn() {
  const s = secondScreen;
  if ('wakeLock' in navigator && s.open && !s.lock && !s.asking && s.wake !== 'expired' && !document.hidden) {
    s.asking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      // The player may have left, or the time may have run out, while the browser was deciding.
      if (!s.open || s.wake === 'expired') lock.release().catch(() => {});
      else {
        s.lock = lock;
        s.wake = 'idle';
        lock.addEventListener('release', () => {
          if (s.lock !== lock) return;
          s.lock = null;
          // The browser took it back: when the tab is hidden it is asked for again on return.
          if (s.open && !document.hidden && s.wake === 'idle') s.wake = 'refused';
          secondWakePaint();
        });
      }
    } catch { s.lock = null; if (s.wake === 'idle') s.wake = 'refused'; /* Refused, for example in battery saver. */ }
    s.asking = false;
  }
  secondWakePaint();
}
function secondWakeOff() {
  const lock = secondScreen.lock;
  secondScreen.lock = null;
  if (lock) lock.release().catch(() => {});
}
// The countdown runs from the player's last Back or Next.
function secondCountdown() {
  const s = secondScreen, wait = secondSleepMinutes() * 60000;
  clearTimeout(s.timer);
  s.deadline = Date.now() + wait;
  s.timer = setTimeout(secondExpire, wait);
}
function secondExpire() {
  const s = secondScreen;
  if (!s.open) return;
  clearTimeout(s.timer);
  s.wake = 'expired';
  secondWakeOff();
  secondWakePaint();
}
function secondActive(retry = false) {
  const s = secondScreen;
  if (!s.open) return;
  if (s.wake === 'expired' || retry) s.wake = 'idle';
  secondCountdown();
  if (!s.lock && s.wake === 'idle') secondWakeOn();
}
function secondVisible() {
  const s = secondScreen;
  if (!s.open || document.hidden) return;
  if (s.wake !== 'expired' && Date.now() >= s.deadline) return secondExpire();
  if (s.wake === 'refused') s.wake = 'idle';
  secondWakeOn();
}
// Leaving: a link or the Back button changes the hash; navigate() redraws #main without an event.
function secondWatch() {
  if (!/^#app\/second(\/|$)/.test(location.hash) || !main.querySelector('.second')) secondClose();
}
function secondOpen() {
  const s = secondScreen;
  if (!s.open) {
    s.open = true;
    s.wake = 'idle';
    addEventListener('hashchange', secondWatch);
    addEventListener('popstate', secondWatch);
    document.addEventListener('visibilitychange', secondVisible);
    s.observer = new MutationObserver(secondWatch);
    s.observer.observe(main, {childList:true});
    secondCountdown();
    secondWakeOn();
  } else secondActive();
}
function secondClose() {
  const s = secondScreen;
  if (!s.open) return;
  s.open = false;
  s.wake = 'idle';
  clearTimeout(s.timer);
  secondWakeOff();
  secondReaderEnd();
  s.observer?.disconnect();
  s.observer = null;
  removeEventListener('hashchange', secondWatch);
  removeEventListener('popstate', secondWatch);
  document.removeEventListener('visibilitychange', secondVisible);
}
function secondReaderEnd() {
  secondScreen.reader?.end();
  secondScreen.reader = null;
}

// Sources.
const secondGuideById = id => companionGuides.find(guide => guide.id === id) || findItem('guide', id);
const secondGuideOk = guide => !!guide && guide.type === 'guide' && guide.steps?.length > 0 && allowed(guide, state);
// The guide the player is on: the active stop of My Session when it is a guide, then the guide last ticked.
function secondCurrentGuides() {
  const [type, id] = String(state.active || '').split('/');
  return [...new Set([type === 'guide' ? secondGuideById(id) : null, secondGuideById(state.lastGuide)])].filter(secondGuideOk);
}
function secondGuideNote(guide) {
  const {done, total, first} = readProgress(guide);
  return (guide.category ? guide.category+' · ' : '')+(first ? done+' of '+total+' steps done' : 'All '+total+' steps done');
}
const secondStops = trail => readableStops(trail);
// Historical indexed links count visible source rows. Keep those addresses while paging between distinct places.
function secondRoutePositions(trail) {
  const visible=fieldVisibleStops(trail), stops=readableStops(trail,visible);
  const indexAt=n=>Number.isInteger(n) && visible[n-1] ? stops.findIndex(pin=>discoveryPlaceKey(pin.id)===discoveryPlaceKey(visible[n-1].id)) : -1;
  return {stops,indexAt,position:pin=>visible.indexOf(pin)+1};
}
// The same rows and the same spoiler filter as the cheat book at #cheats.
const secondCodes = () => collection.filter(row => row.sequence); // codes are never hidden; only how each is unlocked is (cheat-book.js)

function secondRemember(value) {
  if (JSON.stringify(shellPrefs().secondLast) !== JSON.stringify(value)) setShellPref('secondLast', value);
}
function secondResumeLink() {
  const last = shellPrefs().secondLast;
  if (!Array.isArray(last)) return null;
  const [source, id, n] = last;
  if (source === 'guide') {
    const guide = secondGuideById(id);
    if (secondGuideOk(guide) && Number.isInteger(n) && guide.steps[n - 1]) return [guide.title, 'Guide · step '+n+' of '+guide.steps.length, secondHash('guide', guide.id, n)];
  } else if (source === 'route') {
    const trail = activeDiscoveryTrail();
    if (trail?.id === id) {
      const {stops,indexAt}=secondRoutePositions(trail), i=indexAt(n);
      if (i>=0) return [discoveryName(stops[i]), trail.name+' · stop '+(i+1)+' of '+stops.length, secondHash('route', n)];
    }
  } else if (source === 'cheats') {
    const code = secondCodes().find(row => row.id === id);
    if (code) return [code.title, 'Cheat · '+secondPadName(secondPad())+' buttons', secondHash('cheats', code.id)];
  }
  return null;
}

// Chooser pages. They use the hub look of the other apps.
const secondLink = ([title, note, hash]) =>
  '<a class="hub-link" href="'+esc(hash)+'"><span><strong>'+esc(title)+'</strong>'+(note ? '<small>'+esc(note)+'</small>' : '')+'</span>'+phoneGlyph('chevron')+'</a>';
function secondMenu(app, inner) {
  main.innerHTML = '<article class="hub second second-menu" style="'+appPaint(app)+'">'+inner+'</article>';
  secondWakePaint();
}
const secondMenuHead = (app, title, text, up = ['#app/second', app.name]) =>
  '<header class="second-head"><a class="hub-up" href="'+esc(up[0])+'">'+phoneGlyph('back')+esc(up[1])+'</a><h1>'+esc(title)+'</h1>'+(text ? '<p>'+esc(text)+'</p>' : '')+'</header>';
function secondNotice(app, title, text, links) {
  secondMenu(app, secondMenuHead(app, title, text)+'<section class="hub-links" aria-label="Where to go">'+links.map(secondLink).join('')+'</section>');
}

function secondHome(app) {
  const resume = secondResumeLink(), guide = secondCurrentGuides()[0], trail = activeDiscoveryTrail(), codes = secondCodes(), minutes = secondSleepMinutes();
  const stops = trail ? secondStops(trail) : [];
  const session=visionTrail(journeyCurrent());
  const sources = [
    ...(session ? [['Resume Intel route', session.name+' / stop '+visionTrip.position+' of '+session.stops.length, secondHash('vision',visionTrip.position)]] : []),
    ['Guide steps', guide ? guide.title+' · '+readProgress(guide).done+' of '+guide.steps.length+' steps done' : 'Pick a guide and read it one step at a time', secondHash('guide')],
    ['Route stops', trail ? trail.name+' · '+(stops.length === 1 ? '1 stop' : stops.length+' stops') : 'No itinerary is selected on the map', secondHash('route')],
    ['Cheats', codes.length ? codes.length+' codes · '+secondPadName(secondPad())+' buttons' : 'Hidden by your spoiler settings', secondHash('cheats')],
  ];
  secondMenu(app, '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>' +
    (resume ? '<section class="second-set" aria-labelledby="second-resume"><h2 id="second-resume">Where you were</h2><div class="hub-links">'+secondLink(resume)+'</div></section>' : '') +
    '<section class="second-set" aria-labelledby="second-show"><h2 id="second-show">Show</h2><div class="hub-links">'+sources.map(secondLink).join('')+'</div></section>' +
    '<section class="second-set second-awake" aria-labelledby="second-awake"><h2 id="second-awake">Keep the screen awake</h2>' +
    '<p class="second-wake-line" role="status" data-second-wake="short"></p>' +
    ('wakeLock' in navigator ? '<fieldset class="second-times"><legend>Let the screen sleep after</legend>'+secondSleepChoices.map(choice =>
      '<label><input type="radio" name="second-sleep" value="'+choice+'"'+(choice === minutes ? ' checked' : '')+'><span>'+choice+' minutes</span></label>').join('') +
      '</fieldset><p class="hub-note">Counted from your last Back or Next. Applies while Second Screen is open.</p>' : '') +
    '<div class="second-sleep" role="status" hidden><span></span><button type="button" data-second="wake"></button></div></section>' +
    '<p class="hub-note">Second Screen does not connect to your console. Turn the page yourself with Back and Next, a swipe, or the arrow keys and Space on a keyboard.</p>');
  const page = main.querySelector('.second-menu');
  page.addEventListener('change', event => {
    if (event.target.name !== 'second-sleep') return;
    setShellPref('secondSleep', Number(event.target.value));
    secondActive(true);
  });
  page.addEventListener('click', event => { if (event.target.closest('[data-second="wake"]')) secondActive(true); });
}

function secondGuidePicker(app) {
  const current = secondCurrentGuides(), all = companionGuides.filter(secondGuideOk);
  const started = all.filter(guide => !current.includes(guide) && readProgress(guide).done > 0 && readProgress(guide).first);
  const shown = new Set([...current, ...started.slice(0, 8)]);
  const row = guide => secondLink([guide.title, secondGuideNote(guide), secondHash('guide', guide.id)]);
  secondMenu(app, secondMenuHead(app, 'Guide steps', 'One step at a time, in large type.') +
    (current.length ? '<section class="second-set" aria-labelledby="second-current"><h2 id="second-current">Your current guide</h2><div class="hub-links">'+current.map(row).join('')+'</div></section>' : '') +
    (started.length ? '<section class="second-set" aria-labelledby="second-started"><h2 id="second-started">In progress</h2><div class="hub-links">'+started.slice(0, 8).map(row).join('')+'</div>' +
      (started.length > 8 ? '<p class="hub-note">'+(started.length - 8)+' more in progress. Use the search below to find them.</p>' : '')+'</section>' : '') +
    '<section class="second-set" aria-labelledby="second-pick"><h2 id="second-pick">Pick a guide</h2>' +
    '<label class="hub-search">'+phoneGlyph('search')+'<input type="search" maxlength="80" placeholder="Find a guide…" aria-label="Find a guide"></label>' +
    '<div class="hub-links second-found"></div><p class="sr-only" role="status"></p>' +
    '<p class="second-more"><a class="button ghost" href="#guides">All guides</a></p></section>');
  const input = main.querySelector('.hub-search input'), list = main.querySelector('.second-found'), count = list.nextElementSibling;
  const draw = () => {
    const query = normalise(input.value);
    const rows = query ? all.filter(guide => normalise(guide.title).includes(query)) : all.filter(guide => !shown.has(guide) && readProgress(guide).first);
    list.innerHTML = rows.slice(0, 8).map(row).join('') || '<p class="hub-note">'+(query ? 'No guide matches that. Your spoiler settings may hide it.' : 'Every guide your spoiler settings show is listed above.')+'</p>';
    if (query) count.textContent = rows.length ? Math.min(rows.length, 8)+(rows.length > 8 ? ' of '+rows.length : '')+' matching guides shown' : '';
  };
  input.addEventListener('input', draw);
  draw();
}

function secondCheatPicker(app) {
  const codes = secondCodes(), pad = secondPad();
  if (!codes.length) return secondNotice(app, 'Cheats', 'Your spoiler settings hide the story codes. Change the spoiler setting, or open the cheat book and show them for one visit.',
    [['Cheat book', 'Every code, with the full notes', '#cheats'], ['Settings', 'Spoilers are under Game', '#settings']]);
  secondMenu(app, secondMenuHead(app, 'Cheats', 'One code at a time, with its buttons in large type.') +
    '<fieldset class="second-times"><legend>Controller</legend>'+['ps5', 'xbox'].map(key =>
      '<label><input type="radio" name="second-pad" value="'+key+'"'+(key === pad ? ' checked' : '')+'><span>'+esc(secondPadName(key))+'</span></label>').join('')+'</fieldset>' +
    '<section class="second-set" aria-labelledby="second-codes"><h2 id="second-codes">Pick a code</h2>' +
    '<label class="hub-search">'+phoneGlyph('search')+'<input type="search" maxlength="80" placeholder="Money, weather, a vehicle…" aria-label="Find a cheat"></label>' +
    '<div class="hub-links second-found"></div><p class="sr-only" role="status"></p></section>');
  const input = main.querySelector('.hub-search input'), list = main.querySelector('.second-found'), count = list.nextElementSibling;
  const draw = () => {
    const query = normalise(input.value), rows = codes.filter(code => cheatMatches(code, input.value));
    list.innerHTML = rows.map(code => secondLink([code.title, code.sequence.length+' buttons', secondHash('cheats', code.id)])).join('') || '<p class="hub-note">No code matches that.</p>';
    if (query) count.textContent = rows.length ? rows.length+' matching codes' : '';
  };
  input.addEventListener('input', draw);
  main.querySelector('.second-menu').addEventListener('change', event => { if (event.target.name === 'second-pad') { setShellPref('platform', event.target.value); setShellPref('consoleSet', true); } });
  draw();
}

// The reader: one item, Back and Next. `view` supplies the items and how one is drawn and spoken.
function secondFit(stage) {
  const card = stage.querySelector('.second-card');
  if (!card) return;
  // The largest size that fits: start big and step down. A long word is never split while a smaller size would hold it.
  const over = () => card.scrollHeight > card.clientHeight + 1 || card.scrollWidth > card.clientWidth + 1;
  let scale = 1.6;
  card.classList.remove('is-tight');
  stage.style.setProperty('--second-scale', String(scale));
  while (scale > .46 && over()) {
    scale = Math.round((scale - .06) * 100) / 100;
    stage.style.setProperty('--second-scale', String(scale));
  }
  if (card.scrollWidth > card.clientWidth + 1) card.classList.add('is-tight');
  // Still too long at the smallest size: the card scrolls up and down, so it has to be reachable by keyboard.
  if (card.scrollHeight > card.clientHeight + 1) card.tabIndex = 0; else card.removeAttribute('tabindex');
}
// Only a local English voice may receive a place name. Never use the system default online voice.
function secondNarrator(stage,read) {
  const synth=window.speechSynthesis;
  let utterance=null;
  const button=()=>stage.querySelector('[data-second=listen]');
  const pause=()=>stage.querySelector('[data-second=pause]');
  const voice=()=>synth?.getVoices().find(v=>v.localService===true && /^en(?:-|_|$)/i.test(v.lang));
  function ready(){
    if(!button())return;
    const show=!!(window.SpeechSynthesisUtterance && voice());
    if(button().hidden===show){button().hidden=!show;secondFit(stage);}
  }
  function stop(){
    if(utterance){utterance=null;synth.cancel();}
    if(pause()){pause().hidden=true;pause().textContent='Pause';}
  }
  function action(key){
    if(key==='pause' && utterance) {
      if(synth.paused){synth.resume();pause().textContent='Pause';}
      else{synth.pause();pause().textContent='Continue';}
      return;
    }
    const local=voice();
    if(!local || !button() || document.hidden)return;
    stop();
    const line=new SpeechSynthesisUtterance(read());
    line.voice=local;line.lang=local.lang;line.rate=.94;
    utterance=line;
    button().textContent='Repeat';pause().hidden=false;
    line.onend=line.onerror=event=>{
      if(utterance!==line)return;
      utterance=null;pause().hidden=true;pause().textContent='Pause';
      if(event.type==='error')notifyUser('This device could not read the stop aloud.');
      secondFit(stage);
    };
    if(synth.paused)synth.resume();
    synth.speak(line);secondFit(stage);
  }
  synth?.addEventListener?.('voiceschanged',ready);
  document.addEventListener('visibilitychange',stop);
  window.addEventListener('pagehide',stop);
  return {stop,ready,action,end(){
    stop();synth?.removeEventListener?.('voiceschanged',ready);
    document.removeEventListener('visibilitychange',stop);window.removeEventListener('pagehide',stop);
  }};
}
function secondReader(view) {
  const total = view.items.length, unit = view.unit;
  let index = Math.min(Math.max(view.index, 0), total - 1);
  main.innerHTML = '<article class="second second-stage" data-source="'+view.source+'">' +
    '<header class="second-top"><a class="second-exit" href="#app/second">'+phoneGlyph('back')+'<span>Exit</span></a>' +
    '<p class="second-kicker">'+esc(view.kicker)+'</p><p class="second-wake" data-second-wake="short"></p></header>' +
    '<section class="second-card" aria-labelledby="second-count"></section>' +
    '<div class="second-sleep" role="status" hidden><span></span><button type="button" data-second="wake"></button></div>' +
    '<button type="button" class="second-turn second-back" data-second="back">'+phoneGlyph('back')+'<span>Back</span></button>' +
    '<button type="button" class="second-turn second-next" data-second="next"><span>Next</span>'+phoneGlyph('chevron')+'</button>' +
    '<p class="sr-only" role="status" aria-live="polite" data-second-live></p></article>';
  const stage = main.querySelector('.second-stage'), card = stage.querySelector('.second-card'), live = stage.querySelector('[data-second-live]');
  const back = stage.querySelector('.second-back'), next = stage.querySelector('.second-next');
  const narrator=view.journey?secondNarrator(stage,()=>unit+' '+(index+1)+' of '+total+'. '+view.say(view.items[index])):null;
  const paint = (announce, note = '') => {
    narrator?.stop();
    const item = view.items[index], place = unit+' '+(index + 1)+' of '+total, flag = view.flag?.(item, index) || '';
    card.innerHTML = '<div class="second-place"><h1 id="second-count" class="second-count">'+place+'</h1>'+(flag ? '<span class="second-flag">'+esc(flag)+'</span>' : '') +
      '<span class="second-meter" aria-hidden="true"><i style="width:'+((index + 1) / total * 100).toFixed(1)+'%"></i></span></div>' +
      '<div class="second-text">'+view.card(item, index)+'</div>';
    narrator?.ready();
    card.scrollTop = 0;
    back.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === total - 1));
    back.setAttribute('aria-label', index ? 'Back to '+unit.toLowerCase()+' '+index+' of '+total : 'Back. This is the first '+unit.toLowerCase());
    next.setAttribute('aria-label', index < total - 1 ? 'Next, '+unit.toLowerCase()+' '+(index + 2)+' of '+total : 'Next. This is the last '+unit.toLowerCase());
    const hash = view.hash(item, index);
    if (location.hash !== hash) history.replaceState(history.state, '', hash);
    if(view.last) secondRemember(view.last(item, index));
    secondFit(stage);
    if (!announce) return;
    live.textContent = [note, place+(flag ? ', '+flag.toLowerCase() : ''), view.say(item, index)].filter(Boolean).join('. ');
    if (!reduced.matches) { card.classList.remove('is-turning'); void card.offsetWidth; card.classList.add('is-turning'); }
  };
  const move = (step, note) => {
    secondActive();
    if (index + step < 0 || index + step >= total) return false;
    index += step;
    phoneTap();
    paint(true, note);
    return true;
  };
  stage.addEventListener('click', event => {
    const button = event.target.closest('[data-second]'), action = button?.dataset.second;
    if (!action) return;
    if (action === 'listen'||action === 'pause')narrator?.action(action);
    else if (action === 'back') move(-1);
    else if (action === 'next') move(1);
    else if (action === 'wake') secondActive(true);
    else {
      secondActive();
      const result = view.act?.(action, view.items[index], index);
      if (!result) return;
      if (!(result.step && move(result.step, result.note))) paint(true, result.note);
      card.querySelector('[data-second="'+action+'"]')?.focus({preventScroll:true});
    }
  });
  const keys = event => {
    if (!stage.isConnected || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    const target = event.target instanceof Element ? event.target : document.body;
    if (target.matches('input,select,textarea,[contenteditable=true]') || target.closest('#phone-device')) return;
    // Space on a focused button or link presses that control, as usual.
    const step = event.key === 'ArrowRight' || event.key === 'PageDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'PageUp' ? -1 :
      event.key === ' ' && !target.closest('button,a,summary') ? (event.shiftKey ? -1 : 1) : 0;
    if (!step) return;
    event.preventDefault();
    move(step);
  };
  let from = null;
  stage.addEventListener('touchstart', event => { from = event.touches.length === 1 ? [event.touches[0].clientX, event.touches[0].clientY] : null; }, {passive:true});
  stage.addEventListener('touchcancel', () => { from = null; }, {passive:true});
  stage.addEventListener('touchend', event => {
    if (!from) return;
    const dx = event.changedTouches[0].clientX - from[0], dy = event.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) move(dx < 0 ? 1 : -1);
  }, {passive:true});
  document.addEventListener('keydown', keys);
  const sizes = new ResizeObserver(() => secondFit(stage));
  sizes.observe(stage);
  secondScreen.reader = {end:() => { narrator?.end();document.removeEventListener('keydown', keys); sizes.disconnect(); }};
  paint(false);
  secondWakePaint();
  document.fonts?.ready.then(() => { if (stage.isConnected) secondFit(stage); });
}

// A step is ticked with the same record functions the guide page uses (recordFor, updateRecord, save in tickStep),
// so the guide page, My Session and the progress totals all read the same thing.
function secondTick(guide, step, done) {
  const store = guide.repeatable ? state.repeats : state.records, had = Object.prototype.hasOwnProperty.call(store, guide.id), prior = store[guide.id], lastGuide = state.lastGuide;
  const steps = recordFor(guide).steps;
  updateRecord(guide, {steps:done ? [...new Set([...steps, step.id])] : steps.filter(id => id !== step.id)});
  state.lastGuide = guide.id;
  if (save()) { cue(done ? 'done' : 'click'); return true; }
  if (had) store[guide.id] = prior; else delete store[guide.id];
  state.lastGuide = lastGuide;
  return false;
}
function secondGuide(app, id, position) {
  const guide = secondGuideById(id);
  if (!guide || guide.type !== 'guide' || !guide.steps?.length) return secondGuidePicker(app);
  if (!allowed(guide, state)) return secondNotice(app, 'Guide hidden', 'This guide is beyond the chapter chosen in your spoiler settings.', [['Guide steps', 'Pick another guide', secondHash('guide')], ['Settings', 'Spoilers are under Game', '#settings']]);
  const asked = Number(position), first = readProgress(guide).first, last = guide.steps.length - 1;
  const ticked = step => recordFor(guide).steps.includes(step.id);
  secondReader({source:'guide', unit:'Step', kicker:guide.title, items:guide.steps,
    index:Number.isInteger(asked) && guide.steps[asked - 1] ? asked - 1 : first ? guide.steps.indexOf(first) : 0,
    hash:(step, i) => secondHash('guide', guide.id, i + 1),
    last:(step, i) => ['guide', guide.id, i + 1],
    flag:step => ticked(step) ? 'Done' : '',
    say:step => [step.title, step.body].filter(Boolean).join('. '),
    card:(step, i) => (step.title ? '<p class="second-main">'+esc(step.title)+'</p><p class="second-body">'+esc(step.body)+'</p>' : '<p class="second-main second-long">'+esc(step.body)+'</p>') +
      '<p class="second-actions"><button type="button" class="second-chip'+(ticked(step) ? ' is-done' : '')+'" data-second="tick">'+phoneGlyph('check') +
      '<span>'+(ticked(step) ? 'Done. Untick this step' : i < last ? 'Mark done and next' : 'Mark done')+'</span></button></p>',
    act:(action, step, i) => {
      if (action !== 'tick') return null;
      const done = !ticked(step);
      if (!secondTick(guide, step, done)) return {note:'Could not save this on this device'};
      phoneTap(12);
      return {step:done && i < last ? 1 : 0, note:done ? 'Marked done' : 'Unticked'};
    }});
}
function secondRoute(app, position, vision=false) {
  const trail = vision ? visionTrail(journeyCurrent()) : activeDiscoveryTrail();
  if(vision && !trail)return secondNotice(app, 'Plan expired', 'Open Intel to plan another trip for this playthrough.', [['Intel', 'Choose a starting point', '#app/lens/place']]);
  const links = [['Route book', 'Saved routes and itineraries', '#routes'], ['Map', 'Choose a pin and select Add to itinerary', '#discover']];
  if (!trail) return secondNotice(app, 'No active route', 'No itinerary is selected on the map. Build one from map pins, or pick one under My itineraries, then come back here.', links);
  const {stops,indexAt,position:sourcePosition} = secondRoutePositions(trail);
  let found = discoveryFinds();
  if (!stops.length) return secondNotice(app, trail.name, trail.stops.length ? 'Your spoiler settings hide the stops on this itinerary.' : 'This itinerary has no stops yet. Choose a map pin and select Add to itinerary.', links);
  // A numeric history position can refer to another stop after the reader returns from an edit.
  const mark=vision && history.state?.journeyStop;
  if(mark && mark.created!==visionTrip.created)
    return secondNotice(app,'Journey changed','Open your current journey to continue.',[['Current journey','Review stops','#assistant/journey']]);
  const restored=mark && stops.find(pin=>pin.id===mark.id);
  const asked = indexAt(mark?(restored?sourcePosition(restored):visionTrip.position):Number(position)), unfound = stops.findIndex(pin => !found.has(pin.id));
  secondReader({source:'route', journey:vision, unit:'Stop', kicker:trail.name, items:stops,
    index:asked>=0 ? asked : Math.max(unfound, 0),
    hash:pin => {
      if(vision){
        history.replaceState({...history.state,journeyStop:{created:visionTrip.created,id:pin.id}},'');
        visionTrip.position=sourcePosition(pin);visionTrip.started=true;journeyKeep(visionTrip);
      }
      return secondHash(vision?'vision':'route',sourcePosition(pin));
    },
    last:vision?null:pin => ['route', trail.id, sourcePosition(pin)],
    flag:pin => found.has(pin.id) ? 'Found' : '',
    say:pin => [discoveryName(pin), discoveryType(pin), discoveryArea(pin)].filter(Boolean).join('. '),
    card:pin => (vision?'<div class="second-scene" aria-hidden="true" style="--sx:'+((pin.x-discoveryWorld.x)/discoveryWorld.w*100)+'%;--sy:'+((pin.y-discoveryWorld.y)/discoveryWorld.h*100)+'%">'+discoveryThumb(pin,'second-photo')+'</div>':'')+
      '<p class="second-main">'+esc(discoveryName(pin))+'</p><p class="second-sub">'+esc([discoveryType(pin), discoveryArea(pin)].filter(Boolean).join(' · ') || 'Leonida')+'</p>' +
      (discoveryShown(pin).description ? '<p class="second-body">'+esc(discoveryShown(pin).description)+'</p>' : '') +
      '<p class="second-actions"><button type="button" class="second-chip" data-second="found" aria-pressed="'+found.has(pin.id)+'">'+phoneGlyph('check')+
      '<span>'+(found.has(pin.id) ? 'Undo find' : 'Mark as found')+'</span></button>'+
      '<a class="second-chip" href="'+esc(discoveryPinHref(pin.id))+'">'+phoneGlyph('pin')+'<span>Show on map</span></a>' +
      (vision?'<a class="second-chip" href="#assistant/journey">Edit journey</a>'+
        '<button class="second-chip" type="button" data-second="listen" hidden>Read aloud</button>'+
        '<button class="second-chip" type="button" data-second="pause" hidden>Pause</button>':'')+'</p>' +
      (vision && stops.every(row=>found.has(row.id))?'<p class="second-sub" role="status">Journey complete · All '+stops.length+' stops found</p>':''),
    act:(action, pin) => {
      if (action !== 'found') return;
      const next = !found.has(pin.id);
      if (!discoverySetFound(pin.id, next)) return;
      found = discoveryFinds();
      return {step:0, note:next ? 'Location found' : 'Find undone'};
    }});
}
function secondCheat(app, id) {
  const codes = secondCodes(), index = codes.findIndex(row => row.id === id);
  if (index < 0) return secondCheatPicker(app);
  secondReader({source:'cheats', unit:'Code', kicker:'Cheats', items:codes, index,
    hash:code => secondHash('cheats', code.id),
    last:code => ['cheats', code.id],
    say:code => code.title+'. '+code.sequence.join(', '),
    card:code => {
      const pad = secondPad(), xbox = pad === 'xbox';
      return '<p class="second-main">'+esc(code.title)+'</p>' +
        '<p class="second-sub">Open the phone with D-pad Up. Hold '+(xbox ? 'LB' : 'L1')+' and press '+(xbox ? 'RB' : 'R1')+', then enter:</p>' +
        '<div class="second-pad" style="--n:'+code.sequence.length+';--half:'+Math.ceil(code.sequence.length / 2)+'">'+cheatSequence(code.sequence, pad)+'</div>' +
        '<p class="second-body second-fine">'+esc(cheatSummary(code, allowed(code, state)))+'</p>' +
        '<p class="second-actions"><button type="button" class="second-chip" data-second="pad"><span>Switch to '+(xbox ? 'PlayStation' : 'Xbox')+' buttons</span></button>' +
        '<a class="second-chip" href="'+esc(secondHash('cheats'))+'"><span>All codes</span></a></p>';
    },
    act:action => {
      if (action !== 'pad') return null;
      setShellPref('platform', secondPad() === 'xbox' ? 'ps5' : 'xbox'); setShellPref('consoleSet', true);
      return {step:0, note:secondPadName(secondPad())+' buttons'};
    }});
}

hubScreens.second = (app, parts) => {
  const [source, first, second] = parts.map(part => { try { return decodeURIComponent(part); } catch { return part; } });
  secondReaderEnd();
  secondOpen();
  if (source === 'guide') return first ? secondGuide(app, first, second) : secondGuidePicker(app);
  if (source === 'route' || source === 'vision') return secondRoute(app, first, source==='vision');
  if (source === 'cheats') return first ? secondCheat(app, first) : secondCheatPicker(app);
  secondHome(app);
};
