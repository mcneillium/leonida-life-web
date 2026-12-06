// Release/platform boundaries here follow the source images. London portraits come from the 1969 PC screen.
const earlyAsset = file => 'https://mcneillium.github.io/leonida-life-media/life/assets/legacy-early/' + file;
const earlyPath = (game,id = '',mode = '') => '#legacy/early/' + game + (id ? '/' + id : '') + (mode ? '/' + mode : '');
const earlyGames = ['gta','london69','london61','gta2'];
const earlyGame = id => legacyGames.find(g => g.id === id);
const earlyGameSource = id => 'https://www.rockstargames.com/games/' + ({gta:'gta',london69:'gtalondon',gta2:'gta2'}[id]);
const earlyPCSource = 'https://www.grandtheftwiki.com/Protagonists_in_GTA_1';
const earlyLondonSource = 'https://www.grandtheftwiki.com/Protagonists_in_GTA_London';
const earlyScansSource = 'https://www.videogamemanual.com/ps1/maps.html';
const earlyClaudeSource = 'https://www.rockstargames.com/newswire/article/51974aa3a99a59/grand-theft-auto-iii-your-questions-answered-part-one-claude-dar.html';
const earlyScreenSources = {gta:'62c4b1e51372aacfd16acaa7ed646c1c',london69:'9f6b1ab72648dfde7420a559d3a9cb52',gta2:'ac384326d2dc2bbdd6c79d83cc276d91'};
const earlyPeople = [
  ...['Bubba','Divine','Katie','Kivlov','Mikki','Travis','Troy','Ulrika'].map(name => ({name,game:'gta'})),
  ...['Wolfie Vilans','Winston Henry','Sid Vacant','Rodney Morash','Mick Casey','Maurice Caine','Johnny Hawthorn','Charles Jones'].map(name => ({name,game:'london69'})),
  {name:'Claude Speed',game:'gta2'}
].map(p => ({...p,id:p.name.toLowerCase().replaceAll(' ','-')}));
const earlyPaperMaps = [
  ['gta','liberty','Liberty City',3330,4800,'Grand Theft Auto [Liberty City map] (USA)'],
  ['gta','san-andreas','San Andreas',3360,4800,'Grand Theft Auto [San Andreas map] (USA)'],
  ['gta','vice','Vice City',3330,4800,'Grand Theft Auto [Vice City map] (USA)'],
  ['london69','london','London 1969',4825,6729,'Grand Theft Auto - Mission Pack 1 - London 1969 [map] (USA)'],
  ['gta2','downtown','Downtown and Residential Sectors',6599,4782,'Grand Theft Auto 2 [Downtown & Residential Sector map] (USA)'],
  ['gta2','industrial','Industrial Sector and poster',6750,4789,'Grand Theft Auto 2 [Industrial Sector map & poster] (USA)']
].map(([game,id,title,width,height,file]) => ({game,id,title,width,height,file}));
const earlyPortrait = p => earlyAsset(p.game === 'gta2' ? 'claude.jpg' : p.id + '.png');
const earlyRoster = id => earlyPeople.filter(p => p.game === (id === 'london61' ? 'london69' : id));
const earlyMenuSource = p => 'https://www.igrandtheftauto.com/' + (p.game === 'gta' ? 'gta/images/gta-character-' :
  'gtalondon1969/images/gtalondon69-character-') + p.id + '-menu';
const earlyTitleSource = 'https://www.igrandtheftauto.com/gtalondon1961/images/gtalondon61-main-menu';
const earlyFilmSource = 'https://www.grandtheftwiki.com/File:ClaudeSpeed-GTA2.jpg';
const earlyDossierSource = 'https://www.grandtheftwiki.com/File:GTA2Movie-GTA2-rapsheet.jpg';
const earlyMapAsset = (map,thumb = false) => earlyAsset('map-' + map.id + (thumb ? '-thumb.webp' : '.jpg'));
const earlyMapTitle = m => earlyGame(m.game).short + ' · ' + m.title + ' box map';
const earlyPersonTitle = p => p.name + ' · ' + (p.game === 'gta2' ? 'GTA 2 promotional film' : earlyGame(p.game).short + ' PC selection');
function earlyNamedPeople(question) {
  const q = ' ' + normalise(question) + ' ';
  return earlyPeople.filter(p => {
    const name = ' ' + normalise(p.name) + ' ', start = q.indexOf(name);
    if (start < 0) return false;
    if (p.name.includes(' ')) return true;
    // These eight have only a first name. Avoid matching the first word of a later character's full name.
    const after = q.slice(start + name.length).trim().split(' ')[0];
    return !after || /^(and|or|from|in|on|of|for|the|as|was|is|does|did|look|looks|appear|appearances|playable|portrait|character|menu|gta)$/.test(after);
  });
}
function earlyDispatchGameIds(question) {
  const matches = earlyNamedPeople(question);
  const london = /\blondon\s+(19)?61\b/i.test(question);
  return [...new Set(matches.map(p => london && p.game === 'london69' ? 'london61' : p.game))];
}
function earlyDispatchNotes(question,gameIds) {
  return earlyNamedPeople(question).flatMap(p => {
    const film = p.game === 'gta2';
    const london61 = p.game === 'london69' && gameIds.includes('london61');
    const compareClaude = film && gameIds.includes('iii') && /\b(same|surname|related|compare|difference|identity|last name)\b/i.test(question);
    if (!gameIds.includes(p.game) && !london61 && !compareClaude) return [];
    const text = film ? 'Scott Maslen plays Claude Speed in the live-action promotional film for GTA 2. The film shows a file bearing his full name. Rockstar leaves the surname of GTA III’s Claude unresolved.' :
      london61 ? p.name + ' is among the selectable players in London 1961 and London 1969. The preserved portrait and selection screen in this exhibit come from the 1969 mission pack.' :
      p.name + ' is one of eight selectable player identities in ' + earlyGame(p.game).title + ' on PC. The game’s selection screen shows the portrait beside the default name, which the player can change.';
    return [{title:p.name,text,sourceName:film ? 'GTA 2 promotional film' : 'PC character selection',score:98,earlyCast:true,
      url:compareClaude ? earlyClaudeSource : film ? earlyFilmSource : london61 ? earlyLondonSource : earlyMenuSource(p),
      localPath:earlyPath(p.game,p.id),image:earlyPortrait(p)}];
  });
}

function legacyEarlyCredits(add) {
  for (const p of earlyPeople) {
    const title = earlyPersonTitle(p);
    if (p.game === 'gta2') {
      add(earlyFilmSource,title + ' · preserved film still');
      add(earlyDossierSource,title + ' · on-screen file');
      add(earlyClaudeSource,title + ' · Rockstar interview on the name Claude');
    } else {
      add(earlyMenuSource(p),title + ' · iGrandTheftAuto game capture');
      add(p.game === 'gta' ? earlyPCSource : earlyLondonSource,title + ' · platform roster');
      if (p.game === 'gta') add('https://www.grandtheftwiki.com/File:' + p.name + '-GTA1.png',title + ' · native portrait');
    }
  }
  for (const map of earlyPaperMaps) {
    add(earlyScansSource,earlyMapTitle(map) + ' · VideoGameManual scan catalogue');
    add('https://www.videogamemanual.com/ps1/' + encodeURIComponent(map.file) + '.jpg',earlyMapTitle(map) + ' · original scan');
  }
  for (const [id,hash] of Object.entries(earlyScreenSources)) {
    const title = earlyGame(id).short + ' · publisher screen';
    add(earlyGameSource(id),title + ' · Rockstar game page');
    add('https://media-rockstargames-com.akamaized.net/mfe-r19/prod/__common/img/' + hash + '.jpg',title + ' · Rockstar JPEG');
  }
  add(earlyTitleSource,'London 1961 · PC title screen');
}
function legacyEarlyCatalog(register) {
  register('The overhead years','App destinations','PC player selection, box maps and GTA 2 film stills',earlyPath('gta'),{},'early legacy original portraits');
  for (const p of earlyPeople) register(p.name,'Classic cast',earlyPersonTitle(p),earlyPath(p.game,p.id),
    {media:[earlyPortrait(p),p.name]},(p.game === 'gta2' ? 'Scott Maslen actor film Claude Speed' : 'selectable character PC protagonist') + ' ' + earlyGame(p.game).title);
  for (const map of earlyPaperMaps) register(earlyMapTitle(map),'Maps','US PlayStation package scan',earlyPath(map.game,'map-' + map.id),
    {media:[earlyMapAsset(map,true), map.title]},'1990s paper map printed sector edition ' + earlyGame(map.game).title);
  for (const id of Object.keys(earlyScreenSources)) register(earlyGame(id).short + ' publisher screenshot','Photo collections','Rockstar Games original game gallery',
    earlyPath(id,'screen'),{media:[earlyAsset(id + '-screen.jpg'),'Official gameplay screenshot']},'overhead early era ' + earlyGame(id).title);
  register('London 1961 title screen','Photo collections','PC mission pack',earlyPath('london61','title'),{media:[earlyAsset('london61.webp'),'London 1961 main menu']},'overhead early London');
}
function earlySourceButton(title) {
  return '<a class="cast-text-link" href="#credits" data-action="early-source" data-query="' + esc(title) + '">View source credits →</a>';
}
function earlyCastTile(p) {
  return '<a class="cast-tile early-cast-tile" data-action="museum-link" href="' + earlyPath(p.game,p.id) + '">' +
    '<img loading="lazy" src="' + earlyPortrait(p) + '" alt=""><span class="cast-tile-copy"><small>' +
    esc(earlyGame(p.game).short) + (p.game === 'gta2' ? ' · promotional film' : ' · PC') + '</small><strong>' + esc(p.name) + '</strong></span></a>';
}
function earlyReleaseShelf(game) {
  const roster = earlyRoster(game.id);
  return '<section class="cast-shelf"><header><div>' + kicker('The overhead years') + '<h2>' +
    (game.id === 'gta2' ? 'From game to film' : 'At the character select screen') + '</h2></div>' +
    castLink(earlyPath(game.id),'Explore the ' + game.short + ' exhibit →') + '</header><div class="cast-grid">' +
    roster.slice(0,4).map(earlyCastTile).join('') + '</div></section>';
}
function earlyMapShelf(game) {
  const maps = earlyPaperMaps.filter(m => m.game === game.id);
  return '<section class="classic-map-release"><h2>In the PlayStation box</h2><div class="classic-map-grid">' +
    maps.map(map => '<a class="classic-map-card" data-action="museum-link" href="' + earlyPath(game.id,'map-' + map.id) + '"><img alt="" src="' +
      earlyMapAsset(map,true) + '"><span><small>US PlayStation · printed map</small><strong>' + esc(map.title) +
      '</strong></span></a>').join('') + '</div></section>';
}
function earlyMedia(game) {
  const london = game.id === 'london61';
  const title = london ? 'London 1961 · PC title screen' : game.short + ' · publisher screen';
  return '<figure class="early-screen"><img class="early-pixels" src="' + earlyAsset(london ? 'london61.webp' : game.id + '-screen.jpg') +
    '" alt="' + esc(london ? 'London 1961 PC title screen with Play and Options' : game.short + ' in-game screenshot from Rockstar’s gallery') + '"><figcaption>' +
    esc(london ? 'The 1961 mission pack’s PC main menu. Capture preserved by iGrandTheftAuto.' :
      'Rockstar Games · first screenshot in the publisher’s ' + game.short + ' gallery. Original ' + (game.id === 'gta' ? '320 × 200' : '320 × 240') + ' pixels.') +
    '</figcaption></figure>' + earlySourceButton(title);
}
function earlyPersonPanel(p,menu) {
  const film = p.game === 'gta2', london = p.game === 'london69';
  const source = menu ? earlyAsset(film ? 'rapsheet.jpg' : p.id + '-menu.webp') : earlyPortrait(p);
  const caption = film ? (menu ? 'The film’s on-screen file for Claude Speed. Frame preserved by Grand Theft Wiki.' :
    'Scott Maslen as Claude Speed in the promotional film. Still preserved by Grand Theft Wiki.') :
    (menu ? 'Uncropped 640 × 480 PC selection screen preserved by iGrandTheftAuto.' : london ?
      '102 × 141 portrait cropped from the matching London 1969 PC menu capture.' : '80 × 120 original portrait preserved by Grand Theft Wiki.');
  return '<section class="early-person"><figure class="early-screen ' + (!menu && !film ? 'early-portrait' : '') + '"><img src="' + source +
    '" class="' + (film ? '' : 'early-pixels') + '" alt="' + esc(menu ? p.name + (film ? ' film dossier' : ' selected in the PC game menu') : p.name + (film ? ' in the GTA 2 film' : ' selection portrait')) +
    '"><figcaption>' + caption + '</figcaption></figure><div>' + kicker(film ? '1999 promotional film' : 'PC player selection') +
    '<h2>' + esc(p.name) + '</h2><div class="early-switch" aria-label="Image view">' +
    earlyNav(earlyPath(p.game,p.id),film ? 'Film portrait' : 'Portrait',!menu) +
    earlyNav(earlyPath(p.game,p.id,'menu'),film ? 'On-screen file' : 'Selection screen',menu) + '</div><p>' +
    (film ? 'The file on screen identifies Claude Speed. Rockstar has left the surname of GTA III’s Claude open.' :
      london ? 'London’s selector pairs a yellow-and-black portrait with a default full name. The original screen also shows the rename and reset controls.' :
      'The PC release offers eight illustrated player identities. Select the menu view to see the name as it appeared in the game.') +
    '</p><a class="button quiet" href="#assistant/early/' + p.id + '">Ask Dispatch about ' + esc(p.name) + '</a><p>' + earlySourceButton(earlyPersonTitle(p)) + '</p>' +
    (film ? '<p>' + castLink('#legacy/cast/claude/iii','GTA III’s Claude →') + '</p>' : '') + '</div></section>';
}
function earlyNav(path,name,selected) {
  return '<a data-action="museum-link" href="' + esc(path) + '"' + (selected ? ' aria-current="page"' : '') + '>' + esc(name) + '</a>';
}
function renderEarlyArchive(id,entry,mode) {
  const game = earlyGame(earlyGames.includes(id) ? id : 'gta');
  const roster = earlyRoster(game.id), london61 = game.id === 'london61';
  const person = roster.find(p => p.game === game.id && p.id === entry) || (!entry && !london61 ? roster[0] : null);
  const map = earlyPaperMaps.find(m => m.game === game.id && entry === 'map-' + m.id);
  const title = map ? map.title : game.short;
  const maps = earlyPaperMaps.some(m => m.game === game.id);
  const active = map || entry === 'maps' ? 'maps' : entry === 'screen' || london61 ? 'screen' : 'people';
  let content;
  if (map) {
    content = '<p>US PlayStation box map · ' + map.width + ' × ' + map.height + ' scan from VideoGameManual.</p>' +
      classicPosterViewer(map.title + ' printed map', map.width,map.height,earlyMapAsset(map),earlyMapAsset(map,true)) + earlySourceButton(earlyMapTitle(map));
  } else if (entry === 'maps' && maps) content = earlyMapShelf(game);
  else if (entry === 'screen' || (london61 && (!entry || entry === 'title'))) {
    content = earlyMedia(game) + (london61 ? '<p>Both London mission packs use the same eight names. The preserved selection screens in this collection come from London 1969.</p>' +
      castLink(earlyPath('london69'),'Explore the London 1969 selection screens →') : '');
  } else if (person) {
    content = earlyPersonPanel(person,mode === 'menu') + (roster.length > 1 ? '<nav class="early-roster" aria-label="Choose a player">' +
      roster.map(p => '<a data-action="museum-link" href="' + earlyPath(game.id,p.id,mode === 'menu' ? 'menu' : '') +
        '"' + (p.id === person.id ? ' aria-current="page"' : '') + '><img src="' + earlyPortrait(p) + '" alt=""><span>' + esc(p.name) + '</span></a>').join('') + '</nav>' : '');
  } else content = '<p>This exhibit item is unavailable.</p>' + castLink(earlyPath(game.id),'Open the release exhibit →');
  main.innerHTML = '<article class="museum early-archive"><nav class="cast-breadcrumb" aria-label="Exhibit links">' +
    castLink('#legacy/game/' + game.id,'← ' + game.short + ' release') + castLink('#legacy/cast','Cast directory') +
    '</nav><header class="cast-room-header"><div>' + kicker('The overhead years · ' + game.year + ' release') + '<h1 tabindex="-1">' + esc(title) +
    '</h1></div></header><nav class="early-release-nav" aria-label="Early releases">' +
    earlyGames.map(key => earlyNav(earlyPath(key),earlyGame(key).short,key === game.id)).join('') +
    '</nav><nav class="early-sections" aria-label="Exhibit sections">' +
    (!london61 ? earlyNav(earlyPath(game.id),game.id === 'gta2' ? 'Promotional film' : 'Player portraits',active === 'people') : '') +
    earlyNav(earlyPath(game.id,london61 ? 'title' : 'screen'),london61 ? 'PC title screen' : 'Publisher screenshot',active === 'screen') +
    (maps ? earlyNav(earlyPath(game.id,'maps'),'Box maps',active === 'maps') : '') + '</nav>' + content + '</article>';
}
