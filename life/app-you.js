// For you (#app/you): what the app remembers about a player, and what it does with it.
//
// Kept in leonida.memory.v1 on this device and nowhere else: not in the playthrough, its export or a friend card.
//   {[STATE_KEY]: {off, likes:[topic], seen:[[key, times, last]], words:[query], not:[key]}}
// One entry for each playthrough, because several players can share a device. A key is 'base/<record id>' or an item of
// the handbook ('guide/<id>', 'mission/<id>'). Names are looked up when they are drawn, so the story setting decides every
// time: a record that was open in Chapter 4 is not named after the player goes back to Chapter 1.
// The console is shellPrefs().platform, shared with Cheats, Trophies and Second Screen; consoleSet says the player chose it.
const YOU_KEY = 'leonida.memory.v1';
const youSeenMost = 40, youWordsMost = 8, youNotMost = 200, youHalfLife = 14 * 864e5, youStay = 2500;
// Guides by what a player is after, the most useful first. The ids are records of the reference library (guide-chapters.json).
const youTopics = {
  start:{name:'Getting started', groups:[], apps:['settings'], guides:['eeec3106ce939fc0f082','1664b80adf113d79289b','446434075593a93e9bf5','0c6ab19fe73979456be2','657d9d59eb09e0f4d80d','a1c5b6edb8a449bfe82b','069da3254a9f5f7e8f8f','92572c7e517cb7528716']},
  money:{name:'Making money', glyph:'scores', groups:[], apps:['scores','businesses'], guides:['a5294be3c05e11a340f0','35738346c29fc74eb6c5','477deae4d80e21cc33e5','c2209fdb6c33a5a3003f','5ae21f596efeeb35c7e7','891ae29accdce3da8330','107cbe91ad4279c3fbf6','03d49617f6cb194073fb','13be4fdc829089904d95','dd271b5c367fb476485a']},
  cars:{name:'Cars and bikes', glyph:'vehicles', groups:['Vehicles'], apps:['vehicles','showroom','lens'], guides:['5a7b9b47e5ca434445e4','c9cbcb5e115d368092c4','9640e927b0777f77d4d8','336dbebb3cdd4f921f53','a26a9305e96976391812','e463f229e182830ee327','7bd21e78c1f6a8e30717','595363ec0799ab577b6c','e7769ac7d5749553ddc1']},
  weapons:{name:'Weapons and fights', glyph:'weapons', groups:['Weapons','Gangs'], apps:['weapons','heat'], guides:['9cd0e5907717d0597870','d5813e861903952826a9','a5db885389115f38cb84','352d05fc3bf906dbaccd','3c544b3da77ff49daa75','f73583361bc9130722c4','d6991b353caac897985a','580523d98b1ed3c021fd','7492dbc311e66c49a484']},
  story:{name:'The story', glyph:'missions', groups:['Missions','Characters','Strangers','Side Missions'], apps:['missions','story','characters','contacts'], guides:['6243a1c6f898346e5565','0a36b871a9af6d82b64e','b6946d8b223d58314fe3','6129f23bc7ea994208c5','eae45f540965a0c3831e','a170120b363c3717a9f8']},
  complete:{name:'100% and trophies', glyph:'progress', groups:[], apps:['progress','collectibles','trophies'], guides:['fb0425fd0a5cf32c35f1','c6277b41de2af9967f78','786223e040f8d1c39859','b8ee0f345e01c04efac0','2a8fe67deccf93d51ca4']},
  secrets:{name:'Secrets', glyph:'secrets', groups:[], apps:['secrets','eggs'], guides:['b3762aeb4542839e0393','ff955be4aa0cf4b99780','02e5db08b3f003b9fee6','b8ee0f345e01c04efac0','448369b56b9e2ced3916']},
  explore:{name:'Things to do', glyph:'activities', groups:['Properties','Activities'], apps:['activities','properties','routes','radio'], guides:['a1a5466df0a63ec90218','3e5274324560c28d6bb6','31e3ea96bbf08474c000','67e7dcedbab553e88b57','c2988487e3876052b540','d58ccb2e0b36828abad3','786223e040f8d1c39859']},
  nature:{name:'Animals and fishing', glyph:'wildlife', groups:['Animals'], apps:['wildlife'], guides:['769b056e05098111c221','b3762aeb4542839e0393','b8ee0f345e01c04efac0']},
  style:{name:'Clothes and looks', glyph:'wardrobe', groups:[], apps:['wardrobe'], guides:['f512c18cfdd1a0212ce0','b6207df5b625bb4a9c1d','2a8fe67deccf93d51ca4']},
};
const youChoices = Object.keys(youTopics).filter(id => id !== 'start');
// Guides for one console only are left out for the other.
const youConsoleOnly = {'8fc945e17890fb4536c9':'ps5', 'a2c157d3b42a7093142a':'xbox', 'ff789deedf04e2240641':'xbox'};

let youVisit = null; // the whole book, when storage refuses to keep it
function youBook() {
  if (youVisit) return youVisit;
  try { const book = JSON.parse(localStorage.getItem(YOU_KEY) || '{}'); return book && typeof book === 'object' && !Array.isArray(book) ? book : {}; } catch { return {}; }
}
// What is stored may be damaged or from a later version: only what has the right shape is used.
function youMemory() {
  const row = youBook()[STATE_KEY], saved = row && typeof row === 'object' ? row : {}, list = value => Array.isArray(value) ? value : [];
  return {vision:visionVotes(saved.vision), off:saved.off === true, likes:list(saved.likes).filter(id => youChoices.includes(id)),
    seen:list(saved.seen).filter(entry => Array.isArray(entry) && typeof entry[0] === 'string' && entry[1] > 0 && Number.isFinite(entry[2])).slice(0, youSeenMost),
    words:list(saved.words).filter(word => typeof word === 'string' && word).slice(0, youWordsMost), not:list(saved.not).filter(key => typeof key === 'string').slice(0, youNotMost)};
}
function youKeep(change) {
  const book = {...youBook(), [STATE_KEY]:{...youMemory(), ...change}};
  try { localStorage.setItem(YOU_KEY, JSON.stringify(book)); youVisit = null; } catch { youVisit = book; }
  youWeights = null;
}
// The console and the map's last search go too: "everything" has to mean that.
function youForget() { visionClearLikes(); youKeep({seen:[], words:[], not:[], likes:[], vision:[]}); setShellPref('platform', 'ps5'); setShellPref('consoleSet', false); forgetMapSearch(); searchLists.clear(); }
const youConsole = () => shellPrefs().platform === 'xbox' ? 'xbox' : 'ps5';
const youConsoleChosen = () => shellPrefs().consoleSet === true || shellPrefs().platform === 'xbox';

// The Home shortcut uses the current playthrough's existing local memory and honours its off switch.
function youFrequentApp(excluded) {
  const memory = youMemory();
  const eligible = id => phoneAppById.has(id) && !excluded.has(id);
  if (!memory.off) {
    const ranked = memory.seen.filter(([key]) => key.startsWith('app/') && eligible(key.slice(4)))
      .sort((a,b) => b[1] - a[1] || b[2] - a[2]);
    if (ranked.length) return ranked[0][0].slice(4);
  }
  return ['missions','story','progress','collectibles','trophies','routes','vehicles','radio','cheats','activities'].find(eligible);
}

// What a key stands for now, or null when the story setting hides it or it is gone.
function youEntry(key) {
  const [type, id] = key.split('/');
  if (type === 'base') {
    const row = gtaBaseById.get(id);
    return row && gtaBaseVisible(row) ? {key, title:row[1], kind:libraryKind(row), href:'#catalog/gtabase/'+id, photo:row[5] ? gtaBasePhoto(row[5], 'thumb') : ''} : null;
  }
  const item = byKey(key);
  return item && allowed(item, state) ? {key, title:item.title, kind:{guide:'Guide', mission:'Mission', place:'Place'}[type] || 'Guide', href:pathFor(type === 'place' ? 'atlas' : 'guides', item), photo:''} : null;
}
const youTopicOfRow = row => Object.keys(youTopics).find(id => youTopics[id].guides.includes(row[0])) || Object.keys(youTopics).find(id => youTopics[id].groups.includes(row[4])) || '';
const youTopicOf = key => {
  const [type, id] = key.split('/');
  if (type === 'app') return Object.keys(youTopics).find(topic => youTopics[topic].apps.includes(id)) || '';
  if (type === 'base') { const row = gtaBaseById.get(id); return row ? youTopicOfRow(row) : ''; }
  return type === 'mission' ? 'story' : '';
};

// How much each topic matters to this player: 3 for one they chose, and more for what they keep opening. An opening counts
// half as much after a fortnight, so the list follows what somebody does now.
let youWeights = null; // [playthrough, weights, what was opened]
function youInterest() {
  if (youWeights?.[0] === STATE_KEY) return youWeights[1];
  const {likes, seen, off} = youMemory(), now = Date.now(), times = {}, weight = Object.fromEntries(Object.keys(youTopics).map(id => [id, likes.includes(id) ? 3 : 0]));
  if (!off) {
    const opened = {};
    for (const [key, count, last] of seen) { const topic = youTopicOf(key); if (!topic) continue; times[topic] = (times[topic] || 0) + count; opened[topic] = (opened[topic] || 0) + Math.min(count, 6) * 2 ** (-Math.max(0, now - last) / youHalfLife); }
    for (const [topic, count] of Object.entries(opened)) weight[topic] += Math.log2(1 + count);
  }
  youWeights = [STATE_KEY, weight, {times, pages:new Set(off ? [] : seen.map(entry => entry[0])), any:!off || likes.length > 0}];
  return weight;
}
// For Search: 0 to 1, to settle near-equal results. Something opened before comes first, then what the player is into.
function memoryBoost(doc) {
  const row = doc.data?.base, weight = youInterest(), {pages, any} = youWeights[2]; // read once, not for every result
  if (!row || !any) return 0;
  const most = Math.max(3, ...Object.values(weight)), topic = youTopicOfRow(row);
  return Math.min(1, (topic ? weight[topic] / most * .6 : 0) + (pages.has('base/'+row[0]) ? .4 : 0));
}

// Whether the player has had this page open, for the mark on a search result.
function youOpened(doc) {
  youInterest();
  const {base, item} = doc.data, {pages} = youWeights[2];
  return base ? pages.has('base/'+base[0]) : !!item && pages.has(itemKey(item));
}

// A screen counts as opened after it has been up for a moment, so passing through is not remembered.
let youTimer = 0;
function youNote() {
  clearTimeout(youTimer);
  const hash = location.hash, id = hash.match(/^#catalog\/gtabase\/([0-9a-f]{20})/)?.[1], app = phoneAppForRoute();
  const key = id ? 'base/'+id : ['guide', 'mission'].includes(route?.detail?.type) ? itemKey(route.detail) : app && phoneAppById.has(app.id) ? 'app/'+app.id : '';
  if (!key || youMemory().off) return;
  youTimer = setTimeout(() => {
    const memory = youMemory();
    if (location.hash !== hash || document.hidden || memory.off || !key.startsWith('app/') && !youEntry(key)) return;
    const times = memory.seen.find(entry => entry[0] === key)?.[1] || 0;
    youKeep({seen:[[key, times + 1, Date.now()], ...memory.seen.filter(entry => entry[0] !== key)].slice(0, youSeenMost)});
  }, youStay);
}
// A search is remembered when it led somewhere, not while it is being typed.
function youSearched(text) {
  const words = String(text).replace(/\s+/g, ' ').trim().slice(0, 120), memory = youMemory();
  if (memory.off || normalise(words).length < 2) return;
  youKeep({words:[words, ...memory.words.filter(word => normalise(word) !== normalise(words))].slice(0, youWordsMost)});
}
document.addEventListener('click', event => {
  const field = document.getElementById('global-search');
  if (field && normalise(field.value) && event.target.closest?.('#global-results a[href], #global-results .result-main')) youSearched(field.value);
}, true);

const youRecent = (most = 6) => youMemory().seen.map(entry => entry[0].startsWith('app/') ? null : youEntry(entry[0])).filter(Boolean).slice(0, most);
// Guides this player has not opened, taken in turn from the topics that matter most. Each says why it is there.
function youSuggestions(most = 6) {
  const memory = youMemory(), weight = youInterest(), seen = new Set([...memory.seen.map(entry => entry[0]), ...memory.not]), other = {ps5:'xbox', xbox:'ps5'}[youConsole()];
  const early = !storyChosen() || storyChapter() <= 1;
  const order = Object.keys(youTopics).map(id => [id, weight[id] + (id === 'start' && early ? 2 : 0)]).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  if (!order.length) order.push('explore', 'money');
  const why = id => memory.likes.includes(id) ? 'You chose '+youTopics[id].name : id === 'start' ? 'Useful early on' : youWeights[2].times[id] > 2 ? 'You often look at '+youTopics[id].name : weight[id] ? 'Like what you opened' : 'Worth a look';
  const rows = order.map(id => youTopics[id].guides.filter(guide => !seen.has('base/'+guide) && youConsoleOnly[guide] !== other).map(guide => youEntry('base/'+guide)).filter(Boolean).map(entry => ({...entry, why:why(id)})));
  const out = [], taken = new Set();
  for (let turn = 0; out.length < most && rows.some(list => list.length > turn); turn++) for (const list of rows) {
    const entry = list[turn];
    if (entry && !taken.has(entry.key) && out.length < most) { taken.add(entry.key); out.push(entry); }
  }
  return out;
}

// The home screen's one strip, when there is no reminder: what was open last, or an invitation that goes once it is used.
function youStrip() {
  const memory = youMemory(), last = memory.off ? null : youRecent(1)[0], fresh = !memory.likes.length && !youConsoleChosen();
  const [brow, title, href] = last ? ['Pick up again', last.title, last.href] : fresh ? ['For you', 'Tell the app what you are into', '#app/you'] : ['For you', 'Guides picked for you', '#app/you'];
  return '<a class="phone-remind is-you" href="'+esc(href)+'" draggable="false"><span class="phone-remind-icon" aria-hidden="true">'+phoneGlyph('you')+'</span><span class="phone-remind-copy"><small>'+brow+'</small><strong>'+esc(title)+'</strong></span>'+phoneGlyph('chevron')+'</a>';
}
// Search before anything is typed: what was searched for and opened, then ideas that suit this player.
function youSearchStart() {
  const memory = youMemory(), words = memory.off ? [] : memory.words.filter(word => storyTextOk(word)), recent = memory.off ? [] : youRecent(3), ideas = youSuggestions(recent.length ? 3 : 4);
  const row = entry => '<li><a class="you-row" data-action="discovery-search" href="'+esc(entry.href)+'">'+youPicture(entry)+'<span><strong>'+esc(entry.title)+'</strong><small>'+esc(entry.why || entry.kind)+'</small></span></a></li>';
  return (words.length ? '<section class="you-start"><header><h3>Recent searches</h3><button type="button" class="you-text" data-you="words">Clear</button></header><p class="you-words">'+words.map(word => '<button type="button" data-you-word="'+esc(word)+'">'+phoneGlyph('search')+'<span>'+esc(word)+'</span></button>').join('')+'</p></section>' : '') +
    (recent.length ? '<section class="you-start"><h3>Opened lately</h3><ul>'+recent.map(row).join('')+'</ul></section>' : '') +
    '<section class="you-start"><h3>'+(youMemory().likes.length || recent.length ? 'You might like' : 'Good places to start')+'</h3><ul>'+ideas.map(row).join('')+'</ul></section>' +
    '<p class="fine">Search a name, or ask in your own words: “how do I lose the police”.</p>';
}
const youPicture = entry => entry.photo ? picture(entry.photo, '', 'you-photo') : '<span class="you-photo" aria-hidden="true">'+phoneGlyph(entry.kind === 'Mission' ? 'missions' : 'guides')+'</span>';

function renderYou(app) {
  if (!baseComplete && youMemory().seen.some(([key]) => key.startsWith('base/') && !gtaBaseById.get(key.slice(5))))
    return baseWait(() => renderYou(app));
  const memory = youMemory(), recent = memory.off ? [] : youRecent(), ideas = youSuggestions(), reminders = reminderData().items.slice(0, 2), consoleNow = youConsoleChosen() ? youConsole() : '';
  const card = (entry, put) => '<li><a class="you-row" href="'+esc(entry.href)+'">'+youPicture(entry)+'<span><strong>'+esc(entry.title)+'</strong><small>'+esc(entry.why || entry.kind)+'</small></span></a>' +
    (put ? '<button type="button" class="you-put" data-you-not="'+esc(entry.key)+'" aria-label="'+esc('Do not suggest '+entry.title)+'">'+phoneGlyph('close')+'</button>' : '')+'</li>';
  const block = (id, title, body) => '<section class="you-block" aria-labelledby="you-'+id+'"><h2 id="you-'+id+'">'+title+'</h2>'+body+'</section>';
  main.innerHTML = '<article class="hub you" style="'+appPaint(app)+'"><header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p><h1>For you</h1><p>Tell the app how you play and it puts the right things first.</p></div></header>' +
    block('setup', 'How you play',
      '<div class="you-line"><span id="you-console">Your console</span><div class="you-chips" role="group" aria-labelledby="you-console">'+[['ps5', 'PlayStation 5'], ['xbox', 'Xbox Series X|S']].map(([id, name]) => '<button type="button" data-you-console="'+id+'" aria-pressed="'+(consoleNow === id)+'">'+name+'</button>').join('')+'</div></div>' +
      '<div class="you-line"><span>The story</span><div class="you-chips"><button type="button" data-preferences="spoilers" aria-label="Change where you are in the story">'+(storyLevel() === 'where' && !storyChosen() ? 'Say where you are' : esc(storyLevelSummary()))+'</button></div></div>' +
      '<div class="you-line"><span id="you-likes">What you are into</span><div class="you-chips" role="group" aria-labelledby="you-likes">'+youChoices.map(id => '<button type="button" data-you-like="'+id+'" aria-pressed="'+memory.likes.includes(id)+'">'+phoneGlyph(youTopics[id].glyph)+esc(youTopics[id].name)+'</button>').join('')+'</div></div>') +
    (recent.length ? block('recent', 'Pick up again', '<ul class="you-list">'+recent.map(entry => card(entry)).join('')+'</ul>') : '') +
    block('ideas', 'Suggested for you', ideas.length ? '<ul class="you-list">'+ideas.map(entry => card(entry, true)).join('')+'</ul>' : '<p class="you-empty">You have opened everything we would suggest for now. Choose another interest, or look through <a href="'+baseGuidesPath+'">all the guides</a>.</p>') +
    (reminders.length ? block('reminders', 'Do not forget', '<ul class="you-list">'+reminders.map(entry => card({href:entry.href, title:entry.title, kind:entry.brow+' · '+entry.note, photo:''})).join('')+'</ul><p><a class="button ghost" href="#app/reminders">All reminders</a></p>') : '') +
    block('dna', 'Player DNA', visionDNA(memory)) +
    block('memory', 'What the app remembers',
      '<div class="set-row"><span><strong>Remember what I open and search for</strong><small>Used for this page, the home screen and the order of search results.</small></span><label class="set-switch"><input type="checkbox" role="switch" data-you-on'+(memory.off ? '' : ' checked')+' aria-label="Remember what I open and search for"><i aria-hidden="true"></i></label></div>' +
      '<p class="you-kept">'+(memory.off ? 'Off. Your console and interests are still used.' : 'Now: '+youCount(memory.seen.filter(entry => !entry[0].startsWith('app/')).length, 'page')+', '+youCount(memory.seen.filter(entry => entry[0].startsWith('app/')).length, 'app')+', '+youCount(memory.words.length, 'search', 'searches')+' and '+youCount(memory.likes.length, 'interest')+'.')+' It stays on this device and is never sent anywhere. Each playthrough has its own; only the console is shared.</p>' +
      '<p><button type="button" class="button ghost" data-you="forget">Forget everything</button></p>') + '</article>';
  main.querySelector('.you').addEventListener('click', youClick);
  main.querySelector('[data-you-on]').addEventListener('change', event => {
    youKeep(event.target.checked ? {off:false} : {off:true, seen:[], words:[], vision:[]});
    if (!event.target.checked) { visionClearLikes(); forgetMapSearch(); searchLists.clear(); }
    notifyUser(event.target.checked ? 'The app remembers from now on.' : 'Off. What was remembered has been deleted.');
    youRedraw('[data-you-on]');
  });
}
const youCount = (count, one, many = one+'s') => count+' '+(count === 1 ? one : many);
// Drawn again in place, with the focus where it was.
function youRedraw(focus) {
  const at = scrollY;
  renderYou(phoneAppById.get('you'));
  scrollTo(0, at);
  (main.querySelector(focus) || main.querySelector('#you-ideas'))?.focus({preventScroll:true});
  refreshPhoneHome();
}
function youClick(event) {
  const data = event.target.closest('button')?.dataset;
  if (!data) return;
  if (data.youConsole) { setShellPref('platform', data.youConsole); setShellPref('consoleSet', true); youRedraw('[data-you-console="'+data.youConsole+'"]'); }
  else if (data.youLike) { const {likes} = youMemory(); youKeep({likes:likes.includes(data.youLike) ? likes.filter(id => id !== data.youLike) : [...likes, data.youLike]}); youRedraw('[data-you-like="'+data.youLike+'"]'); }
  else if (data.youNot) {
    const rows = [...main.querySelectorAll('[data-you-not]')], next = rows[rows.findIndex(node => node.dataset.youNot === data.youNot) + 1]?.dataset.youNot;
    youKeep({not:[data.youNot, ...youMemory().not].slice(0, youNotMost)});
    youRedraw(next ? '[data-you-not="'+next+'"]' : '[data-you-not]');
  } else if (data.you === 'forget') { youForget(); notifyUser('Forgotten. Your progress and story place are unchanged.'); youRedraw('[data-you-on]'); }
}
// Recent searches in the search box.
document.addEventListener('click', event => {
  const word = event.target.closest?.('[data-you-word]'), clear = event.target.closest?.('#global-results [data-you=words]'), field = document.getElementById('global-search');
  if (!field || !word && !clear) return;
  if (clear) { youKeep({words:[]}); searchLists.clear(); document.getElementById('global-results').innerHTML = youSearchStart(); }
  else { field.value = word.dataset.youWord; field.dispatchEvent(new Event('input', {bubbles:true})); }
  field.focus();
});
hubScreens.you = renderYou;
// A playthrough that is removed from the device takes its memory with it (profiles.js).
function youDrop(key) {
  const {[key]:gone, ...rest} = youBook();
  if (gone) try { localStorage.setItem(YOU_KEY, JSON.stringify(rest)); } catch { /* Storage is off: nothing was kept. */ }
}
