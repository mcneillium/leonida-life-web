// Leonida Life: app-news.js
// News (#app/news): a dated list of Grand Theft Auto VI news from Rockstar Newswire, with Leonida Life's own
// updates mixed in. The rows are a checked table (life/news-data.js), not a live feed: the app has no server, and
// the list is refreshed by hand with each release. #app/news/<kind> opens with one kind chosen.
// Device preference, kept with shellPrefs(): newsSeen (the newest date shown on the last visit), so rows added
// since then carry a New mark. Nothing is added to the playthrough.

const newsKinds = [
  {id:'all', name:'All'},
  {id:'game', name:'Game'},
  {id:'music', name:'Music'},
  {id:'store', name:'Store'},
  {id:'app', name:'App'}
];
const newsKindName = {game:'The game', music:'Music', store:'Rockstar Store', app:'Leonida Life'};
const newsDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
const newsToday = () => {
  const now = new Date();
  return now.getFullYear()+'-'+String(now.getMonth() + 1).padStart(2, '0')+'-'+String(now.getDate()).padStart(2, '0');
};

function newsItem(row, seen, lead) {
  const fresh = seen && row.date > seen;
  return '<li class="news-item" data-kind="'+esc(row.kind)+'"><article aria-labelledby="news-'+esc(row.id)+'">' +
    (lead ? '<div class="news-cover"><img alt="" src="'+ASSETS+'phone-wallpapers/news-'+esc(row.kind)+'.webp">' : '') +
    '<p class="news-meta"><span class="news-kind">'+esc(newsKindName[row.kind] || row.kind)+'</span>' +
    '<time datetime="'+esc(row.date)+'">'+esc(newsDate(row.date))+'</time>' +
    (fresh ? '<span class="news-new">New</span>' : '')+'</p>' +
    '<h2 id="news-'+esc(row.id)+'">'+esc(row.title)+'</h2>'+(lead ? '</div>' : '')+'<p>'+esc(row.summary)+'</p>' +
    (row.id==='app-285'?'<div class="news-trail"><a href="#app/lens/place">'+phoneGlyph('lens')+'Open Places</a><a href="#assistant">'+phoneGlyph('dispatch')+'Ask Intel</a></div>':'')+
    (row.url ? '<p class="news-source"><span>Official</span>' +
      '<a class="news-out" href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer">Open the post<span class="sr-only">: '+esc(row.title)+'</span></a></p>' : '<p class="news-source">Leonida Life changelog'+(row.verified?' · Checked '+esc(newsDate(row.verified)):'')+(row.id === 'app-283' ? '<a class="news-out" href="#phone">Open Home</a>' : '')+'</p>') +
    '</article></li>';
}

hubScreens.news = (app, parts) => {
  const kind = newsKinds.some(item => item.id === parts[0]) ? parts[0] : 'all';
  const rows = newsFacts.rows.filter(row => kind === 'all' || row.kind === kind);
  const spoken = briefingList().find(item => item.kind === 'news');
  const today = newsToday(), current = main.querySelector('.hub.news');
  const seen = current?.dataset.seen ?? shellPrefs().newsSeen ?? '';
  const upcoming = rows.filter(row => row.due && row.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  if (!current) main.innerHTML = '<article class="hub news" data-seen="'+esc(seen)+'" style="'+appPaint(app)+'">' +
    '<header class="news-masthead"><h1>'+esc(app.name)+'</h1><p>Game posts checked <time datetime="'+newsFacts.checked+'">'+esc(newsDate(newsFacts.checked))+'</time></p></header>' +
    '<nav class="news-kinds" aria-label="Show news about">' +
    newsKinds.map(item => '<a data-kind="'+item.id+'" href="#app/news'+(item.id === 'all' ? '' : '/'+item.id)+'">'+esc(item.name)+'</a>').join('') +
    '</nav>' +
    '<p class="news-count" role="status"></p><div class="news-results"></div>' +
    '<div class="hub-links news-links">' +
    '<a class="hub-link" href="#radio"><span><strong>Radio stations</strong><small>The stations and their track lists</small></span>'+phoneGlyph('chevron')+'</a>' +
    '<a class="hub-link" href="#online"><span><strong>Online</strong><small>What is confirmed about online play and GTA+</small></span>'+phoneGlyph('chevron')+'</a>' +
    '</div>' +
    '<p class="hub-note">Leonida Life summarises official posts and updates this list with app releases. ' +
    outLink(newsFacts.more, 'The official news page', 'news-out')+' has everything as it is posted. Leonida Life is unofficial and not connected with Rockstar Games or Take-Two Interactive.</p></article>';
  const screen = current || main.querySelector('.hub.news');
  for (const link of screen.querySelectorAll('.news-kinds a')) {
    if (link.dataset.kind === kind) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (screen.querySelector('.news-kinds').contains(document.activeElement)) {
    screen.querySelector('.news-kinds [aria-current]').focus({preventScroll:true});
  }
  screen.querySelector('.news-count').textContent = rows.length+(rows.length === 1 ? ' story' : ' stories')+' · newest first';
  screen.querySelector('.news-results').innerHTML =
    (upcoming.length ? '<details class="news-soon"><summary>Coming up · '+esc(upcoming[0].dueText)+'</summary><ul>' +
      upcoming.map(row => '<li><strong>'+esc(row.dueText)+'</strong><span>'+esc(row.title)+'</span></li>').join('')+'</ul></details>' : '') +
    '<ol class="news-list">'+rows.map((row,i) => newsItem(row, seen, i === 0)).join('')+'</ol>' +
    (spoken ? '<a class="hub-link news-listen" href="#app/briefing/'+esc(spoken.id)+'"><span><strong>Listen to the '+esc(newsDate(briefingFacts.recorded))+' edition</strong><small>'+briefingClock(spoken.seconds)+', read by a computer-generated voice</small></span>'+phoneGlyph('briefing')+'</a>' : '');
  const newest = rows[0]?.date;
  if (kind === 'all' && newest && newest !== shellPrefs().newsSeen) setShellPref('newsSeen', newest);
};
