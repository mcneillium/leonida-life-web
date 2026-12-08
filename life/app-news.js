// Leonida Life: app-news.js
// News (#app/news): a dated list of Grand Theft Auto VI news from Rockstar Newswire, with Leonida Life's own
// updates mixed in. The rows are a checked table (life/news-data.js), not a live feed: the app has no server, and
// the list is refreshed by hand with each release. #app/news/<kind> opens with one kind chosen.
// Device preference, kept with shellPrefs(): newsSeen (the newest date shown on the last visit), so rows added
// since then carry a New mark. Nothing is added to the playthrough.

const newsKinds = [
  {id:'all', name:'All'},
  {id:'game', name:'The game'},
  {id:'music', name:'Music'},
  {id:'store', name:'Store'},
  {id:'app', name:'App updates'}
];
const newsKindName = {game:'The game', music:'Music', store:'Rockstar Store', app:'Leonida Life'};
const newsDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
const newsToday = () => {
  const now = new Date();
  return now.getFullYear()+'-'+String(now.getMonth() + 1).padStart(2, '0')+'-'+String(now.getDate()).padStart(2, '0');
};

function newsItem(row, seen) {
  const fresh = seen && row.date > seen;
  return '<li class="news-item" data-kind="'+esc(row.kind)+'"><article aria-labelledby="news-'+esc(row.id)+'">' +
    '<p class="news-meta"><span class="news-kind">'+esc(newsKindName[row.kind] || row.kind)+'</span>' +
    '<time datetime="'+esc(row.date)+'">'+esc(newsDate(row.date))+'</time>' +
    (fresh ? '<span class="news-new">New</span>' : '')+'</p>' +
    '<h3 id="news-'+esc(row.id)+'">'+esc(row.title)+'</h3><p>'+esc(row.summary)+'</p>' +
    (row.url ? '<p class="news-source"><span>Official</span>' +
      '<a class="news-out" href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer">Open the post<span class="sr-only">: '+esc(row.title)+'</span></a></p>' : '<p class="news-source">From the Leonida Life changelog</p>') +
    '</article></li>';
}

hubScreens.news = (app, parts) => {
  const kind = newsKinds.some(item => item.id === parts[0]) ? parts[0] : 'all';
  const rows = newsFacts.rows.filter(row => kind === 'all' || row.kind === kind);
  const spoken = briefingList().find(item => item.kind === 'news');
  const today = newsToday(), seen = shellPrefs().newsSeen;
  const upcoming = newsFacts.rows.filter(row => row.due && row.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  main.innerHTML = '<article class="hub news" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">'+esc(app.category)+'</p>' +
    '<h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>' +
    (spoken ? '<a class="hub-link news-listen" href="#app/briefing/'+esc(spoken.id)+'"><span><strong>Listen to the news</strong><small>'+briefingClock(spoken.seconds)+', read by a computer-generated voice</small></span>'+phoneGlyph('briefing')+'</a>' : '') +
    (upcoming.length ? '<section class="news-soon" aria-labelledby="news-soon-title"><h2 id="news-soon-title">Coming up</h2><ul>' +
      upcoming.map(row => '<li><strong>'+esc(row.dueText)+'</strong><span>'+esc(row.title)+'</span></li>').join('')+'</ul></section>' : '') +
    '<nav class="news-kinds" aria-label="Show news about">' +
    newsKinds.map(item => '<a href="#app/news'+(item.id === 'all' ? '' : '/'+item.id)+'"'+(item.id === kind ? ' aria-current="page"' : '')+'>'+esc(item.name)+'</a>').join('') +
    '</nav>' +
    '<p class="news-count" role="status">'+rows.length+(rows.length === 1 ? ' story' : ' stories')+' · checked on '+esc(newsDate(newsFacts.checked))+'</p>' +
    '<ol class="news-list">'+rows.map(row => newsItem(row, seen)).join('')+'</ol>' +
    '<div class="hub-links news-links">' +
    '<a class="hub-link" href="#radio"><span><strong>Radio stations</strong><small>The stations and their track lists</small></span>'+phoneGlyph('chevron')+'</a>' +
    '<a class="hub-link" href="#online"><span><strong>Online</strong><small>What is confirmed about online play and GTA+</small></span>'+phoneGlyph('chevron')+'</a>' +
    '</div>' +
    '<p class="hub-note">Summaries are written by Leonida Life from official posts, each read on the date shown above. This is not a live feed: the list is updated with each release of the app. ' +
    outLink(newsFacts.more, 'The official news page', 'news-out')+' has everything as it is posted. Leonida Life is unofficial and not connected with Rockstar Games or Take-Two Interactive.</p></article>';
  const newest = newsFacts.rows.reduce((top, row) => row.date > top ? row.date : top, '');
  if (newest && seen !== newest) setShellPref('newsSeen', newest);
};
