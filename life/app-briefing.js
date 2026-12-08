// Leonida Life: app-briefing.js
// Briefing (#app/briefing): short recorded pieces read by a computer-generated library voice. The recordings and
// their word-for-word transcripts are in briefing-data.js, written by build-briefing.py; every piece names the facts
// it is based on. Nothing is generated or requested while the app runs.
// "Play the briefing" plays the ident, the news, and a region that changes each day. A chapter piece says what the
// player is about to lose, so it plays only when asked for, and is listed only for a chapter the player has reached.
// #app/briefing/<id> opens with one piece ready to play (links from News and Chapters).
// Device preferences, kept with shellPrefs(): briefingRate (speed) and briefingHeard (ids played to the end).
// A recording is fetched whole (about 200 KB) and played from memory: seeking then works where the server cannot send
// part of a file, which is the case for files inside the Android app.
// The sound carries on when the player opens another screen, with a small player (briefingMini).

const briefingShow = {audio:null, id:'', loaded:'', queue:[], at:{}, pick:'', drag:false, frame:0, timer:0, files:new Map(), mini:null, away:false, place:''};
const briefingRates = [1, 1.25, 1.5];
const briefingRate = () => briefingRates.includes(shellPrefs().briefingRate) ? shellPrefs().briefingRate : 1;
const briefingHeard = () => { const list = shellPrefs().briefingHeard; return new Set(Array.isArray(list) ? list : []); };
const briefingById = id => briefingFacts.items.find(item => item.id === id);
const briefingClock = seconds => Math.floor(seconds / 60)+':'+String(Math.floor(seconds % 60)).padStart(2, '0');
// A news piece has an end date (item.until), set from the events it names. After that day it is not shown or played.
const briefingOld = (item, now = new Date()) => Boolean(item.until && now > new Date(item.until+'T23:59:59'));
const briefingOpen = item => !briefingOld(item) && (!item.chapter || storyAllows(item.chapter));
const briefingList = () => briefingFacts.items.filter(briefingOpen);

// What "Play the briefing" plays, in order.
function briefingOrder(now = new Date()) {
  const open = briefingList(), regions = open.filter(item => item.kind === 'region');
  const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
  return [...open.filter(item => item.kind === 'ident'), ...open.filter(item => item.kind === 'news' && !briefingOld(item, now)),
    ...(regions.length ? [regions[day % regions.length]] : [])];
}
const briefingSeconds = items => items.reduce((sum, item) => sum + item.seconds, 0);

function briefingPlayer() {
  if (briefingShow.audio) return briefingShow.audio;
  const audio = briefingShow.audio = new Audio();
  audio.preload = 'none';
  audio.addEventListener('play', briefingPaint);
  audio.addEventListener('pause', () => { if (briefingShow.loaded && !audio.ended) briefingShow.at[briefingShow.loaded] = audio.currentTime; briefingPaint(); });
  audio.addEventListener('ended', () => {
    const id = briefingShow.id;
    delete briefingShow.at[id];
    if (!briefingHeard().has(id)) setShellPref('briefingHeard', [...briefingHeard(), id]);
    const next = briefingShow.queue[briefingShow.queue.indexOf(id) + 1];
    if (next) briefingPlay(next); else briefingClear();
  });
  audio.addEventListener('error', () => {
    if (audio.getAttribute('src')) briefingFailed();
  });
  // The station player and a recording of the player's own take over when they start, and the other way round.
  for (const other of [typeof player === 'undefined' ? null : player, typeof recording === 'undefined' ? null : recording])
    other?.addEventListener?.('play', () => audio.pause());
  // navigate() changes the screen without a hashchange event, so the small player follows the screen itself.
  new MutationObserver(briefingPaint).observe(main, {childList:true});
  return audio;
}
// Nothing chosen any more: the panel goes back to offering the briefing and the small player goes away.
function briefingClear() {
  const audio = briefingShow.audio;
  audio?.pause();
  audio?.removeAttribute('src');
  Object.assign(briefingShow, {id:'', loaded:'', pick:'', queue:[], away:false});
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  briefingPaint();
}
// The story setting changed: a piece it no longer allows stops, and leaves the queue and the lock screen.
function briefingStory() {
  const open = id => briefingOpen(briefingById(id));
  if (briefingShow.id && !open(briefingShow.id)) briefingClear();
  else briefingShow.queue = briefingShow.queue.filter(open);
}
function briefingFailed() {
  // A file that cannot be played is not kept: the next press asks for it again.
  const audio = briefingShow.audio;
  briefingShow.queue = [];
  briefingShow.loaded = '';
  briefingShow.files.delete(briefingShow.id);
  audio?.pause();
  audio?.removeAttribute('src');
  briefingStatus(navigator.onLine ? 'This recording could not be played. The words are below.' : 'This recording needs a connection the first time. The words are below.');
  briefingPaint();
}
function briefingStatus(text) {
  const line = main.querySelector('.brief-status');
  if (line) line.textContent = text;
  else if (text && text !== 'Loading') notifyUser(text.replace('The words are below', 'The words are in Briefing'));
}
function briefingFile(item) {
  if (!briefingShow.files.has(item.id)) {
    const wait = fetch(ASSETS+'briefing/'+item.file).then(answer => { if (!answer.ok) throw Error('HTTP '+answer.status); return answer.blob(); })
      .then(blob => URL.createObjectURL(new Blob([blob], {type:'audio/mp4'})));
    wait.catch(() => briefingShow.files.delete(item.id));
    briefingShow.files.set(item.id, wait);
  }
  return briefingShow.files.get(item.id);
}
async function briefingPlay(id) {
  const item = briefingById(id), audio = briefingPlayer();
  if (!item || !briefingOpen(item)) return;
  if (typeof player !== 'undefined') player.pause();
  if (typeof recording !== 'undefined') recording.pause?.();
  if (typeof stopReading === 'function') stopReading();
  if (briefingShow.id !== id || !audio.getAttribute('src')) {
    // The pause event arrives late, when `id` is already the new piece, so the place is kept here under the old one.
    if (briefingShow.loaded && !audio.ended && audio.currentTime) briefingShow.at[briefingShow.loaded] = audio.currentTime;
    briefingShow.id = id;
    briefingShow.loaded = '';
    audio.pause();
    audio.removeAttribute('src');
    briefingStatus('Loading');
    briefingPaint();
    let file;
    try { file = await briefingFile(item); } catch {
      if (briefingShow.id === id) briefingFailed();
      return;
    }
    // Something else was chosen while this loaded, or the story setting now hides it.
    if (briefingShow.id !== id) return;
    audio.src = file;
    briefingShow.loaded = id;
    const from = briefingShow.at[id];
    if (from) audio.addEventListener('loadedmetadata', () => { audio.currentTime = from; }, {once:true});
  }
  audio.playbackRate = briefingRate();
  briefingStatus('');
  if (briefingLeft()) { briefingPaint(); return; } // left while it was loading: it waits for Play
  audio.play().catch(error => { if (error.name === 'NotAllowedError') briefingStatus('Press play again to start the sound.'); });
  if ('mediaSession' in navigator && typeof MediaMetadata === 'function') {
    navigator.mediaSession.metadata = new MediaMetadata({title:item.title, artist:'Leonida Life briefing', album:'Unofficial fan companion',
      artwork:[{src:'life/assets/app-512.png', sizes:'512x512', type:'image/png'}]});
    for (const [name, run] of [['play', () => audio.play()], ['pause', () => audio.pause()], ['nexttrack', () => briefingStep(1)], ['previoustrack', () => briefingStep(-1)]])
      try { navigator.mediaSession.setActionHandler(name, run); } catch { /* The control is optional. */ }
  }
  const next = briefingById(briefingShow.queue[briefingShow.queue.indexOf(id) + 1]);
  if (next && briefingOpen(next)) briefingFile(next).catch(() => {});
  briefingPaint();
}
function briefingStep(by) {
  const order = briefingShow.queue.length ? briefingShow.queue : briefingList().map(item => item.id);
  const next = order[order.indexOf(briefingShow.id) + by];
  if (next) briefingPlay(next);
}
function briefingToggle(id) {
  const audio = briefingPlayer();
  if (briefingShow.id === id && !audio.paused) audio.pause();
  else {
    // Chosen during the briefing: it plays now and the briefing carries on after it.
    const queue = briefingShow.queue;
    if (queue.length && !queue.includes(id)) queue.splice(queue.indexOf(briefingShow.id) + 1, 0, id);
    briefingPlay(id);
  }
}
const briefingNext = () => briefingById(briefingShow.queue[briefingShow.queue.indexOf(briefingShow.id) + 1]);
const briefingFront = () => briefingById(briefingShow.id) || briefingById(briefingShow.pick) || briefingOrder()[0];

// The wave is the recording's own loudness (item.peaks). The played part is drawn in the accent colour.
function briefingWave() {
  const canvas = main.querySelector('.brief-wave canvas'), item = briefingFront();
  if (!canvas || !item) return;
  const audio = briefingShow.audio, box = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(box.width * ratio), h = Math.round(box.height * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d'), step = 6 * ratio, bars = Math.floor(w / step), style = getComputedStyle(canvas);
  const done = briefingShow.loaded === item.id && audio.duration ? audio.currentTime / audio.duration : 0;
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < bars; i++) {
    const peak = item.peaks[Math.floor(i / bars * item.peaks.length)] / 99, tall = Math.max(3 * ratio, peak * h * .92);
    ctx.fillStyle = i / bars < done ? style.getPropertyValue('--a') : '#ffffff3d';
    ctx.beginPath(); ctx.roundRect(i * step, (h - tall) / 2, 3 * ratio, tall, 1.5 * ratio); ctx.fill();
  }
}
// The small player, for when another screen is opened while a piece plays. On a wide screen it is in the top bar's row
// beside Search (where "Update ready" also goes, above it); on a phone it is one more button in the bottom bar, so it
// covers nothing. Paused, it stays until the next screen; Briefing keeps the place either way.
const briefingPlace = () => location.hash.split('/').slice(0, location.hash.startsWith('#app/') ? 2 : 1).join('/');
function briefingMini(playing) {
  const here = Boolean(main.querySelector('.brief')), item = briefingById(briefingShow.id);
  if (playing || here) briefingShow.place = briefingPlace();
  briefingShow.away = !here && Boolean(item) && (playing || briefingShow.away && briefingShow.place === briefingPlace());
  if (!briefingShow.mini) {
    if (!briefingShow.away) return;
    const box = document.createElement('section'), tab = document.createElement('button');
    box.className = 'brief-mini';
    box.setAttribute('aria-label', 'Briefing player');
    box.innerHTML = '<button type="button" data-mini="play"></button><a href="#app/briefing"></a><button type="button" data-mini="stop" aria-label="Stop the briefing">×</button>';
    box.addEventListener('click', event => {
      const name = event.target.closest('[data-mini]')?.dataset.mini;
      if (name === 'play') briefingToggle(briefingShow.id);
      if (name === 'stop') { briefingClear(); main.focus?.({preventScroll:true}); }
    });
    tab.type = 'button';
    tab.className = 'brief-tab';
    tab.addEventListener('click', () => briefingToggle(briefingShow.id));
    document.body.append(box);
    document.querySelector('#phone-nav')?.append(tab);
    briefingShow.mini = {box, tab};
  }
  const {box, tab} = briefingShow.mini, button = box.firstChild;
  box.hidden = tab.hidden = !briefingShow.away;
  if (!briefingShow.away) return;
  const label = (playing ? 'Pause ' : 'Play ')+item.title;
  if (button.getAttribute('aria-label') === label) return;
  button.innerHTML = briefingMark(playing);
  tab.innerHTML = briefingMark(playing)+'<span>'+(playing ? 'Pause' : 'Play')+'</span>';
  for (const node of [button, tab]) node.setAttribute('aria-label', label);
  box.querySelector('a').textContent = item.title;
}
function briefingPaint() {
  const root = main.querySelector('.brief'), audio = briefingShow.audio, playing = Boolean(audio && !audio.paused && !audio.ended);
  briefingMini(playing);
  if (!root) return;
  const item = briefingFront(), next = briefingNext();
  root.dataset.playing = playing;
  root.querySelector('.brief-now').textContent = item ? item.title : '';
  const passed = briefingShow.loaded === item?.id ? audio.currentTime : briefingShow.at[item?.id] || 0;
  root.querySelector('.brief-time').textContent = item ? briefingClock(passed)+' / '+briefingClock(item.seconds) : '';
  const seek = root.querySelector('.brief-seek');
  if (item && !briefingShow.drag) { seek.max = item.seconds; seek.value = passed; }
  seek.setAttribute('aria-valuetext', briefingClock(passed)+' of '+briefingClock(item?.seconds || 0));
  root.querySelector('[data-brief=all] span').textContent = playing ? 'Pause' : briefingShow.id && passed ? 'Carry on' : briefingShow.pick || briefingWaits() ? 'Play' : 'Play the briefing';
  const skip = root.querySelector('[data-brief=next]');
  if (!next && skip === document.activeElement) root.querySelector('[data-brief=all]').focus();
  skip.hidden = !next;
  if (next) skip.setAttribute('aria-label', 'Next: '+next.title);
  for (const row of root.querySelectorAll('.brief-item')) {
    const on = row.dataset.id === briefingShow.id && playing;
    row.toggleAttribute('data-on', row.dataset.id === briefingShow.id);
    const button = row.querySelector('[data-brief=one]');
    button.setAttribute('aria-label', (on ? 'Pause ' : 'Play ')+briefingById(row.dataset.id).title);
    button.innerHTML = briefingMark(on);
  }
  briefingWave();
  // Both are cleared: a drag paints on every step, and each left-over timer would start a loop of its own.
  clearTimeout(briefingShow.timer); cancelAnimationFrame(briefingShow.frame);
  // One repaint a quarter of a second is enough for a clock and a wave, and lets the phone rest.
  if (playing && !document.hidden) briefingShow.timer = setTimeout(() => { briefingShow.frame = requestAnimationFrame(briefingPaint); }, 240);
}
const briefingMark = on => '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'+(on ? '<path d="M7 5h3.500v14H7zm6.500 0H17v14h-3.500z"/>' : '<path d="M8 5v14l11-7z"/>')+'</svg>';
const briefingKinds = [['news','News'],['chapter','Before you carry on'],['guide','Know how'],['region','Around the state']];

function briefingRow(item, heard) {
  const inApp = item.sources.filter(source => source.url.startsWith('#')); // the outside ones are on Credits
  return '<li class="brief-item" data-id="'+esc(item.id)+'"><div class="brief-head"><button type="button" class="brief-play" data-brief="one" data-id="'+esc(item.id)+'"></button>' +
    '<span><strong>'+esc(item.title)+'</strong><small>'+briefingClock(item.seconds)+(heard.has(item.id) ? ' · heard' : '')+'</small></span></div>' +
    '<details><summary>Read it</summary><p>'+esc(item.text).replace(/\n+/g, '</p><p>')+'</p>' +
    (inApp.length ? '<p class="brief-src">More in '+inApp.map(source => '<a href="'+esc(source.url)+'">'+esc(source.label)+'</a>').join(' and ')+'.</p>' : '')+'</details></li>';
}
hubScreens.briefing = (app, parts) => {
  const open = briefingList(), order = briefingOrder(), heard = briefingHeard(), later = briefingFacts.items.filter(item => item.chapter && !briefingOpen(item)).length;
  const asked = open.find(item => item.id === parts?.[0]), mine = open.find(item => item.chapter && item.chapter === storyChapter());
  briefingShow.pick = asked?.id || '';
  // A link to one piece replaces another that is only paused; one that is playing is left alone.
  if (asked && briefingShow.id && briefingShow.id !== asked.id && briefingShow.audio?.paused) {
    if (briefingShow.loaded) briefingShow.at[briefingShow.loaded] = briefingShow.audio.currentTime;
    briefingClear();
    briefingShow.pick = asked.id;
  }
  const date = new Date(briefingFacts.recorded+'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
  main.innerHTML = '<article class="hub brief" style="'+appPaint(app)+'" data-playing="false">' +
    '<header class="brief-air"><p class="brief-live"><i></i>Leonida Life briefing</p><h1 class="brief-now"></h1>' +
    '<div class="brief-wave"><canvas aria-hidden="true"></canvas><input class="brief-seek" type="range" min="0" max="1" step="1" value="0" aria-label="Place in the recording"></div>' +
    '<div class="brief-controls"><button type="button" class="brief-main" data-brief="all">'+phoneGlyph('briefing')+'<span>Play the briefing</span></button>' +
    '<button type="button" class="brief-rate brief-next" data-brief="next" hidden>Next</button>' +
    '<button type="button" class="brief-rate" data-brief="rate" aria-label="Speed">'+briefingRate()+'×</button><span class="brief-time"></span></div>' +
    '<p class="brief-status" role="status"></p>' +
    '<p class="brief-plan">The briefing is '+Math.max(1, Math.round(briefingSeconds(order) / 60))+' min: '+order.filter(item => item.kind !== 'ident').map(item => esc(item.title)).join(', ')+'.' +
    (mine ? ' It leaves out “'+esc(mine.title)+'”, which says what you are about to lose. Play that one below when you want it.' : '')+'</p></header>' +
    briefingKinds.map(([kind, title]) => {
      const items = open.filter(item => item.kind === kind);
      return items.length ? '<section class="brief-set"><h2>'+title+'</h2><ul>'+items.map(item => briefingRow(item, heard)).join('')+'</ul></section>' : '';
    }).join('') +
    (later ? '<p class="hub-note">'+(['strict', 'gameplay'].includes(storyLevel()) ? 'Your spoiler setting hides '+later+(later === 1 ? ' chapter piece. ' : ' chapter pieces. ') :
      later === 1 ? '1 piece is about a later chapter and stays off the list until you get there. ' : later+' pieces are about later chapters and stay off the list until you get there. ')+action('spoilers', 'Spoiler settings', 'quiet')+'</p>' : '') +
    '<p class="hub-note">The presenter is a computer-generated voice, not an actor or a character from the game. Recorded on '+esc(date)+'. Unofficial: not connected with Rockstar Games or Take-Two Interactive.</p></article>';
  const root = main.querySelector('.brief');
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-brief]');
    if (!button) return;
    const audio = briefingPlayer();
    if (button.dataset.brief === 'one') briefingToggle(button.dataset.id);
    else if (button.dataset.brief === 'next') briefingStep(1);
    else if (button.dataset.brief === 'rate') {
      const next = briefingRates[(briefingRates.indexOf(briefingRate()) + 1) % briefingRates.length];
      setShellPref('briefingRate', next); audio.playbackRate = next; button.textContent = next+'×';
      button.setAttribute('aria-label', 'Speed '+next+' times');
    } else if (!audio.paused) audio.pause();
    else if (briefingShow.id && briefingShow.at[briefingShow.id] || briefingWaits()) briefingPlay(briefingShow.id);
    else if (briefingShow.pick) briefingPlay(briefingShow.pick);
    else { briefingShow.queue = order.map(item => item.id); if (order[0]) briefingPlay(order[0].id); }
  });
  const seek = root.querySelector('.brief-seek');
  seek.addEventListener('pointerdown', () => { briefingShow.drag = true; });
  for (const end of ['pointerup', 'pointercancel', 'change']) seek.addEventListener(end, () => { briefingShow.drag = false; });
  seek.addEventListener('input', event => {
    const id = briefingFront()?.id, audio = briefingPlayer(), to = Number(event.target.value);
    if (!id) return;
    briefingShow.at[id] = to;
    if (briefingShow.id === id && audio.duration) audio.currentTime = Math.min(to, audio.duration - .1); else briefingPlay(id);
    briefingPaint();
  });
  briefingPaint();
  document.fonts?.ready.then(briefingWave);
};
addEventListener('resize', () => { if (main.querySelector('.brief')) briefingWave(); });
// A piece that is loaded but did not start, because the app was left or the browser wanted another press.
const briefingWaits = () => Boolean(briefingShow.id) && briefingShow.loaded === briefingShow.id;
// In the Android app a piece stops when the app is left: nothing on the lock screen there could stop it. A browser shows
// its own controls for a tab that plays, so there it carries on.
const briefingLeft = () => packagedAndroid && document.hidden;
document.addEventListener('visibilitychange', () => { if (briefingLeft()) briefingShow.audio?.pause(); else if (!document.hidden) briefingPaint(); });
