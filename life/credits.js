// Credits (#credits): the one page that names where things came from. The owner's rule of 8 December 2026 is that no
// other screen names an outside source or shows its address. Elsewhere the app says what kind of source it was ("a
// community guide", "guides disagree", "official"), which pictureKind() and the screens' own words do. The record of
// each table and picture is in DATA_SOURCES.md and ASSET_MANIFEST.json. review/check-credits.py checks both halves.
//
// A row is [name, address, what it gave, licence]. Every outside address in the data tables must belong to a row here.
const creditGroups = [
  ['Online and add-ons', [
    ['Rockstar Games Support · Editions','https://support.rockstargames.com/articles/4QfG4FmZCf5W1gS8jy4UVT/grand-theft-auto-vi-platform-editions-and-versions','Edition upgrade availability and purchase bonuses.'],
    ...onlineDirectory.packs.map(pack=>['Rockstar Games Support · '+pack.name,pack.source,'Where to check the requirements for story rewards.']),
    ...onlineFacts.rows.filter(row=>['playstation-one-player','xbox-single-player'].includes(row.id)).map(row=>[row.source,row.url,'Console store listing for GTA VI player support.'])
  ]],
  ['Showroom lighting and surfaces', [
    ['Poly Haven · Clean Asphalt', 'https://polyhaven.com/a/clean_asphalt', 'Clean Asphalt. Surface detail for Vice night.', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    ['Poly Haven · Wood Planks Grey', 'https://polyhaven.com/a/wood_planks_grey', 'Wood Planks Grey. Boardwalk detail for Keys sunset.', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    ['Poly Haven · Concrete Wall 007', 'https://polyhaven.com/a/concrete_wall_007', 'Concrete Wall 007. Floor detail for Studio.', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    ['Grzegorz Wronkowski · Poly Haven', 'https://polyhaven.com/a/pav_studio_03', 'PAV Studio 03. Adapted into a light map for reflections on vehicle paint and glass.', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ]],
  ['The game', [
    ['Rockstar Games', 'https://www.rockstargames.com/VI', 'The game itself. Official screenshots, artwork, wallpapers, the printed map, character and region profiles, trophy icons, radio and film credits, news posts and support notes. Artwork and printed maps of the earlier games.', 'Belongs to Rockstar Games and Take-Two Interactive'],
    ['Bibliothèque nationale de France', 'https://www.bnf.fr/sites/default/files/2026-12/DP%20-%20BNF%20x%20ROCKSTAR_WEB.pdf', 'Press dossier on the game’s production archive.'],
  ]],
  ['Maps and places', [
    ['GTA6Location.org', 'https://gta6location.org/discoveries/millport-musical-road/', 'Location of the reported musical road near Millport.'],
    ['GTAVillage', 'https://gtavillage.com/gta-6/guides/9850-i-297-musical-road-millport', 'Community account of the road markings on I-297.'],
    ['Open GTA 6 Map, by fbritoferreira and contributors', 'https://github.com/fbritoferreira/gta6', 'Map data, vector layers, pin symbols and coordinates. Records are grouped, joined and reworded. The map photos, district previews and Lens training views include in-game screenshots owned by Rockstar Games and Take-Two Interactive, excluded from the data licence.', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
    ['GTADB.ORG and contributors', 'https://map.gtadb.org', 'GTA VI Landmarks Data and GTA VI Map Tiles: the road map, landmark pictures, survey positions, satellite mosaic and terrain profiles, with map studies by Yanis and DuPz0r of the GTA VI Mapping Community. Adapted: tiles are grouped for zoom and previews are resized.', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
    ['MapHeist', 'https://mapheist.com/en/data/', 'Which Florida place each Leonida place resembles. Adapted.', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
    ['GTA 6 Map', 'https://www.gta6map.net/', 'Places compared with the map.'],
  ]],
  ['Records, figures and guides', [
    ['GTA Base', 'https://www.gtabase.com/', 'The reference library: records, guides, vehicle and weapon figures, real-life inspirations, photographs and spawn heatmaps. Also the trophy list, the 100% list, menu captures, portraits from the earlier games, and the pictures that Lens was trained on. Showroom cuts some vehicles out of their photographs.'],
    ['GTA Wiki', 'https://gta.wiki/', 'Vehicle photographs, some cut out for Showroom, and facts compared with other guides. Each picture and the person who added it are listed below.'],
    ['Fandom GTA Wiki and its contributors', 'https://gta.fandom.com/', 'A second source for checking trophies, voice credits, radio frequencies and mission chapters, and for the facts behind some groups and characters. Facts only, rewritten in our own words. Its pictures are not used.', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'],
    ['PowerPyx', 'https://www.powerpyx.com/', 'Walkthrough research: missions, strangers, collectibles, animals and the trophy roadmap.'],
    ['NiaDB / MeowDB', 'https://meowdb.com/gta6/clothes', 'Clothing and hairstyle captures, shop and salon menus, tuning ratings, cheats and missable items.'],
    ['Grind Coast', 'https://grindcoast.com/gta-6-vehicles-checklist', 'Vehicle drawings, vehicle places, controls and landmark hunts. The drawings are fan work: bodywork and trim are interpreted.'],
    ['GTA Wardrobe', 'https://gtawardrobe.com/', 'Clothing lists and shops.'],
    ['Threadline VI', 'https://threadlinevi.com/', 'Clothing lists.'],
    ['six.mics.dev', 'https://six.mics.dev/phone-pictures', 'Vehicle pictures from the in-game phone.'],
    ['Broughy', 'https://www.youtube.com/broughy', 'Top speeds and lap times for the vehicles of GTA V.'],
    ['yxssxn', 'https://gist.github.com/yxssxn/0b245b4e79b9432de4af72e7abecff92', 'Community playlists for the radio stations. They open on Spotify.'],
    ['Spotify', 'https://open.spotify.com/', 'Official station playlists.'],
  ]],
  ['The earlier games', [
    ['Grand Theft Wiki', 'https://www.grandtheftwiki.com/', 'Portraits, film frames and printed maps.'],
    ['iGrandTheftAuto', 'https://www.igrandtheftauto.com/', 'Menu captures from the first games.'],
    ['GTAVision', 'https://www.gtavision.com/', 'Printed maps of the GTA III trilogy.'],
    ['VideoGameManual', 'https://www.videogamemanual.com/ps1/maps.html', 'Scans of the maps that came in the box.'],
  ]],
  ['Software, type, sound and voice', [
    ['Barlow Condensed, by The Barlow Project Authors', 'https://github.com/google/fonts/tree/main/ofl/barlowcondensed', 'Typeface.', 'SIL Open Font License', 'life/assets/type/barlow-OFL.txt'],
    ['Inter, by The Inter Project Authors', 'https://github.com/google/fonts/tree/main/ofl/inter', 'Typeface.', 'SIL Open Font License', 'life/assets/type/inter-OFL.txt'],
    ['IBM Plex Mono, by IBM', 'https://github.com/google/fonts/tree/main/ofl/ibmplexmono', 'Typeface.', 'SIL Open Font License', 'life/assets/type/plex-OFL.txt'],
    ['Bungee, by The Bungee Project Authors', 'https://github.com/google/fonts/tree/main/ofl/bungee', 'Typeface.', 'SIL Open Font License', 'life/assets/type/bungee-OFL.txt'],
    ['Monoton, by Vernon Adams', 'https://github.com/google/fonts/tree/main/ofl/monoton', 'Typeface.', 'SIL Open Font License', 'life/assets/type/monoton-OFL.txt'],
    ['UnifrakturMaguntia, by j. ‘mach’ wust and Peter Wiegel', 'https://github.com/google/fonts/tree/main/ofl/unifrakturmaguntia', 'Typeface.', 'SIL Open Font License', 'life/assets/type/unifrakturmaguntia-OFL.txt'],
    ['Yellowtail, by Brian J. Bonislawsky / Astigmatic', 'https://github.com/google/fonts/tree/e77fdf0f4f6757f773feeea5603898e7d875dceb/apache/yellowtail', 'Typeface.', 'Apache 2.0', 'life/assets/yellowtail-LICENSE.txt'],
    ['Kenney', 'https://kenney.nl/assets/interface-sounds', 'Interface sounds.', 'CC0'],
    ['Nicolae Berbece and Paul Paun', 'https://thoseawesomeguys.com/prompts/', 'Controller button symbols.', 'CC0'],
    ['Lucide', 'https://lucide.dev/', 'Some map symbols.', 'ISC'],
    ['ElevenLabs', 'https://elevenlabs.io/', 'Julian Ross, The Radio Host, is the computer-generated library voice for Briefing and the cheat reader.'],
    ['Mirage by Cactus Compute', 'https://huggingface.co/Cactus-Compute/mirage', 'Starting visual filters for the small scene matcher in Lens. We adapted and retrained these filters on our reference views.', 'Apache 2.0', 'life/lens/LICENCES.txt'],
    ['DINOv2, by Meta', 'https://github.com/facebookresearch/dinov2', 'The network that Lens was trained from.', 'Apache 2.0', 'life/lens/LICENCES.txt'],
    ['ONNX Runtime, by Microsoft', 'https://github.com/microsoft/onnxruntime', 'Runs Lens on your device.', 'MIT', 'life/lens/LICENCES.txt'],
    ['Tesseract.js-core, by the Tesseract.js contributors', 'https://github.com/naptha/tesseract.js-core', 'The text reader for photographs in Lens.', 'Apache 2.0', 'life/lens/OCR-LICENCES.txt'],
    ['Tesseract English, by the Tesseract OCR contributors', 'https://github.com/tesseract-ocr/tessdata_fast', 'The English recognition model for reading objectives on your device.', 'Apache 2.0', 'life/lens/OCR-LICENCES.txt'],
    ['BiRefNet, by Zheng Peng and others', 'https://huggingface.co/ZhengPeng7/BiRefNet', 'Used while making Showroom, to cut vehicles out of their photographs. It is not in the app.', 'MIT'],
    ['Depth Anything V2 Small', 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf', 'Used while making Showroom, to estimate depth. It is not in the app.', 'Apache 2.0'],
    ['potion-base-8M, by the Minish Lab, made from bge-base-en-v1.5 by BAAI', 'https://huggingface.co/minishlab/potion-base-8M', 'The small language model that lets search match meaning on your device. Nothing you type is sent anywhere.', 'MIT', 'life/assets/search/LICENCES.txt'],
    ['Qwen2.5 0.5B Instruct', 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'Optional model that runs on your device, downloaded only if you ask for it.', 'Apache 2.0'],
    ['js-sha256, by Chen, Yi-Cyuan', 'https://github.com/emn178/js-sha256', 'Checks that download.', 'MIT', 'life/pocket/SHA256-LICENSE.txt'],
  ]],
];
// Read for one or a few facts each, and for comparing guides with one another. Nothing is copied from them.
const creditReading = [
  ['All Things How', 'https://allthings.how/'], ['Beebom', 'https://beebom.com/'], ['Conquest Capped', 'https://conquestcapped.com/'], ['Dexerto', 'https://www.dexerto.com/'],
  ['eGamers.io', 'https://egamers.io/'], ['FandomWire', 'https://fandomwire.com/'], ['Final Boss', 'https://finalboss.io/'], ['Framecourt', 'https://www.framecourt.com/'],
  ['Game Rant', 'https://gamerant.com/'], ['Gamer Blurb', 'https://gamerblurb.com/'], ['GameRiv', 'https://gameriv.com/'], ['games.gg', 'https://games.gg/'],
  ['GamesBeat', 'https://gamesbeat.com/'], ['GamesRadar+', 'https://www.gamesradar.com/'], ['Gaming ProMax', 'https://gamingpromax.com/'], ['Gamertag Mythras', 'https://gamertagmythras.com/'],
  ['grandsix.gg', 'https://grandsix.gg/'], ['GTA 6 Guide', 'https://gta6guide.help/'], ['GTA 6 Walk', 'https://www.gta6walk.com/'], ['GTA 6 Wiki', 'https://www.gta-6-wiki.com/'],
  ['GTA Addict', 'https://gtaaddict.com/'], ['GTA BOOM', 'https://www.gtaboom.com/'], ['GTA Boss', 'https://www.gtaboss.gg/'], ['GTA How To', 'https://gtahowto.com/'],
  ['GTA Sauce', 'https://gtasauce.com/'], ['GTA Series Videos', 'https://www.gtaseries.com/'], ['GTA Stash', 'https://gtastash.co.uk/'], ['GTA Town', 'https://gtatown.com/licence/data'],
  ['GTA Vice Guides', 'https://gtaviceguides.com/'], ['GTA6 Compass', 'https://gta6compass.wiki/'], ['GTA6Data', 'https://gta6data.org/'], ['gtadb.net', 'https://gtadb.net/'],
  ['Guru Gamer', 'https://gurugamer.com/'], ['How To Video Game', 'https://howtovideogame.com/'], ['Hundo', 'https://hundotracker.com/'], ['Inven Global', 'https://www.invenglobal.com/'],
  ['KeenGamer', 'https://www.keengamer.com/'], ['Kotaku', 'https://kotaku.com/'], ['Leonida Atlas, by lmdatech', 'https://github.com/lmdatech/gta6-leonida-atlas'], ['Leonidata', 'https://leonidata.com/'],
  ['Lootfinder', 'https://lootfinder.app/'], ['NoManPlay', 'https://github.com/NoManPlay/gta6-map'], ['Of Zen and Computing', 'https://www.ofzenandcomputing.com/'], ['OP.GG', 'https://op.gg/gta6'],
  ['OpenVI, by TheoBIET', 'https://github.com/TheoBIET/OpenVI'], ['PC Gamer', 'https://www.pcgamer.com/'], ['Player.One', 'https://www.player.one/'], ['PlayStation Store', 'https://store.playstation.com/'],
  ['Push Square', 'https://www.pushsquare.com/'], ['Red Bull', 'https://www.redbull.com/'], ['Rockstar Intel', 'https://rockstarintel.com/'], ['Roonby', 'https://roonby.com/'],
  ['Rosenberry Rooms', 'https://www.rosenberryrooms.com/'], ['SaveRift', 'https://github.com/SaveRift/SaveRift-Ecosystem'], ['The Droid Guy', 'https://thedroidguy.com/'], ['The Leonida', 'https://theleonida.com/'],
  ['T-Pose Gaming', 'https://tposegaming.com/'], ['VGC', 'https://www.videogameschronicle.com/'], ['VICE', 'https://www.vice.com/'], ['Vice Keys', 'https://getvicekeys.com/'],
  ['Viced.gg', 'https://viced.gg/'], ['ViceDex', 'https://vicedex.app/'], ['Windows Central', 'https://www.windowscentral.com/'], ['Xbox store', 'https://www.xbox.com/'],
  ['XboxPlay', 'https://xboxplay.games/'], ['xGarbett', 'https://www.youtube.com/shorts/vsPFEyMl5aw'],
];

// What a picture is, in words that name nobody. The tables keep who made it.
function pictureKind(author = '') {
  if (/illustration/i.test(author)) return 'Fan illustration';
  if (/trailer frame/i.test(author)) return 'Official trailer frame';
  if (/^NASA/.test(author)) return 'Photograph from orbit';
  if (/^Rockstar Games|^none$/.test(author)) return 'Official picture';
  if (/Mapping Community/.test(author)) return 'Community map study';
  return 'Community picture';
}
// A vehicle picture's label also says which version it shows, where the table has one ("Vapid Stanier '55").
function vehiclePictureLabel(photo) {
  const kept = String(photo[4]).split(' · ').filter((part, index, all) =>
    !/GTA (?:Base|Wiki|VI phone)|Rockstar Games|Grind Coast|Community atlas|illustration|trailer frame|screenshot detail|vehicle photograph/i.test(part) && all[index - 1] !== 'GTA Wiki');
  return [pictureKind(photo[4]), ...kept].join(' · ');
}

function renderCredits() {
  const link = (url, label) => '<a class="credit-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  const row = ([name, url, gave, licence, terms]) => '<li>'+link(url, name)+(gave ? '<p>'+esc(gave)+'</p>' : '') +
    (licence ? '<small>'+(terms ? link(terms, licence) : esc(licence))+'</small>' : '')+'</li>';
  const licenceText = (title, text) => '<details class="source-box"><summary>'+esc(title)+'</summary><pre class="reference-license">'+esc(text)+'</pre></details>';
  // Pictures whose licence asks for the person, the title or a link back, one by one.
  const florida = Object.values(landmarkCounterparts).map(pair => [pair.source, pair.title+', '+pair.city, pair.credit || pair.author, pair.licenseName, pair.license, [pair.referenceTitle, pair.reference]]);
  for (const photo of floridaPhotos) florida.push([photo.source, photo.sourceTitle, photo.author, photo.license, photo.licenseUrl]);
  const orbit = hdPhotos.find(photo => /^NASA/.test(photo.author));
  if (orbit) florida.push([orbit.source, orbit.title, orbit.author, 'Public domain']);
  const wildlife = wildlifeResearch.filter(item => item.photo?.observation).map(item => ['https://www.inaturalist.org/observations/'+item.photo.observation, item.name, item.photo.credit]);
  const wiki = new Map();
  for (const model of new Set([...vehicleModels, ...vehicleResearch.map(item => item[0])])) for (const photo of vehiclePhotoChoices(model))
    if (/^https:\/\/gta\.wiki\//.test(photo[5]) && !wiki.has(photo[5])) wiki.set(photo[5], [photo[5], decodeURIComponent(photo[5].split('/').pop().split('?')[0]).replace(/^File:/, '').replace(/\.\w+$/, ''),
      photo[4].split(' · ').filter(part => !/GTA Wiki|official|1967/.test(part)).join(', ') || 'Rockstar Games']);
  const earlier = new Map(), keep = (url, title) => { if (!earlier.has(url)) earlier.set(url, [url, title, '']); };
  legacyCityMapCredits(keep); legacyEarlyCredits(keep);
  for (const person of classicCast) keep(person.art.original, person.name+' · artwork');
  const listed = (title, note, rows) => '<details class="credit-pictures"><summary>'+esc(title)+' ('+rows.length+')</summary>'+(note ? '<p>'+esc(note)+'</p>' : '')+'<ul>' +
    rows.map(([url, name, who, licence, terms, also]) => '<li>'+link(url, name)+(who ? ' <span>'+esc(who)+'</span>' : '')+(licence ? ' <small>'+(terms ? link(terms, licence) : esc(licence))+'</small>' : '')+(also?.[1] ? ' <small>About the place: '+link(also[1], also[0])+'</small>' : '')+'</li>').join('')+'</ul></details>';
  main.innerHTML = '<div class="page-shell credits-page">' +
    pageHeading('STUDIO & SOURCES', 'Credits', 'Who made Leonida Life, and everyone whose work it uses.') +
    '<img class="credits-logo" src="'+ASSETS+'studio-signature.svg" alt="ELPABLO Studios"><h2>Created by ELPABLO Studios</h2>' +
    '<p class="unofficial-notice">Leonida Life is an unofficial fan companion by ELPABLO Studios. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive. None of the people and sites below are connected with it either.</p>' +
    '<p>'+menuLink('about', 'About ELPABLO Studios')+'</p>' +
    '<p>The interface, studio identity, companion symbols, colour presets, shopping illustrations and the music of the opening are studio work. Grand Theft Auto VI, its map, art, characters and music belong to Rockstar Games, Take-Two Interactive and their respective owners.</p>' +
    '<nav class="credit-jump" aria-label="Sections"><button type="button">Find a credit</button><button type="button">Pictures</button><button type="button">Licences</button></nav>'+
    '<label>Find a credit<input id="credit-query" type="search" maxlength="100" placeholder="A name or subject"></label><p id="credit-count" role="status"></p><div id="credit-list">' +
    creditGroups.map(([title, rows]) => '<section><h2>'+esc(title)+'</h2><ul>'+rows.map(row).join('')+'</ul></section>').join('') +
    '<section><h2>Also read</h2><p>Guides, press and player projects read for a fact or two, or to compare guides with one another.</p><ul class="credit-reading">'+creditReading.map(row).join('')+'</ul></section></div>' +
    '<h2 id="credit-pictures" tabindex="-1">Pictures, one by one</h2>' +
    listed('Photographs of Florida', 'The photographs were resized and converted for the app. Each copy keeps the licence of its original.', florida) +
    listed('Wildlife photographs, from iNaturalist', 'Real animals, not the game’s. All are CC0.', wildlife) +
    listed('Animal photographs in the library', 'Real animals, not the game’s. Reduced for the app, and some cropped. The reduced copies keep the licence of the original.', animalPhotos.credits) +
    listed('Vehicle pictures from the wiki', 'In-game images. The name is the person who added the picture.', [...wiki.values()]) +
    listed('Pictures and maps from the earlier games', 'The artwork belongs to Rockstar Games.', [...earlier.values()]) +
    '<h2 id="credit-notices" tabindex="-1">Licences and notices</h2>' +
    communityReference.notices.map((notice, index) => '<details class="source-box"><summary>'+esc(['Vehicle compendium · NotHGM', 'Chapter reminders and cheat requirements · HintAtlas', 'San Andreas cheat inputs · Th3ryks'][index]) +
      '</summary><p>'+link(repositoryURL(index), repositoryURL(index))+'</p><pre class="reference-license">'+esc(notice.license)+'</pre></details>').join('') +
    licenceText('Map licence and attribution', openMapData.license)+licenceText('Map symbol licence', openMapData.iconLicense) +
    '<p><a href="life/assets/reference-data-notices.txt">Bundled data and licence notices</a> · <a href="review/asset-provenance.json">Asset provenance</a> · <a href="#style" data-action="nav" data-id="style">Production style guide</a></p></div>';
  const search = main.querySelector('#credit-query'), count = main.querySelector('#credit-count'), items = [...main.querySelectorAll('#credit-list li')];
  const targets = [search, main.querySelector('#credit-pictures'), main.querySelector('#credit-notices')];
  main.querySelectorAll('.credit-jump button').forEach((button, i) => {
    button.onclick = () => {
      targets[i].focus({preventScroll:true});
      targets[i].scrollIntoView({block:'start'});
    };
  });
  search.oninput = () => {
    const words = normalise(search.value).split(' ').filter(Boolean);
    let shown = 0;
    for (const item of items) { const text = normalise(item.textContent+' '+item.querySelector('a').href); item.hidden = !words.every(word => text.includes(word)); shown += !item.hidden; }
    for (const section of main.querySelectorAll('#credit-list section')) section.hidden = !section.querySelector('li:not([hidden])');
    count.textContent = shown+(shown === 1 ? ' source' : ' sources');
  };
  search.oninput();
}
