// Central registry for the in-game phone. Every launcher icon, dock entry, hub screen
// and "Apps" search result is drawn from this table; add an app here and nowhere else.
//
// Fields: id, name, icon (key in phoneGlyphs), route (hash the app opens), description,
// category, palette [from, to], keywords (search), and optional:
//   hub      open the generated hub screen (#app/<id>) built from `links` and `sets`
//   links    [title, note, hash] rows that open existing sections of the companion
//   sets     map-backed collections: ['layer', <map layer>] or ['type', <pin type>, <label>]
//   action   click action to run instead of following the route
//   flag     short label shown on the icon (for example Preview)
//   page     launcher page (1, 2 or 3)
//   screen   the app draws its own screen at #app/<id> through hubScreens[id] (set `hub:true` as well)
// Shown in Settings. Keep in step with versionName in android/build.gradle and the CHANGELOG entry.
const leonidaVersion = '2.2.0 beta';
const phoneGlyphs = {
  map:'<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14m6-12v14"/>',
  vehicles:'<path d="m3 13 2-5.500A2 2 0 0 1 6.900 6h10.200A2 2 0 0 1 19 7.500L21 13v5h-3v-2H6v2H3zm0 0h18"/><path d="M7 14.500h.010M17 14.500h.010"/>',
  weapons:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
  cheats:'<path d="M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.600 1.500L15.500 14h-7l-.900 1.500A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5zm0 2.500v3M5.500 12h3"/><path d="M16 11h.010M18 13h.010"/>',
  eggs:'<path d="M12 3c3.500 0 6.500 5 6.500 9.500a6.500 6.500 0 0 1-13 0C5.500 8 8.500 3 12 3z"/><path d="m6 12.500 2.500 2 3.500-3 3.500 3 2.500-2"/>',
  secrets:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-6 0 2 2"/>',
  collectibles:'<path d="M6 3h12l4 6-10 12L2 9zM2 9h20M9 3 7 9l5 12 5-12-2-6"/>',
  missions:'<path d="M5 21V4h11l-2 4 2 4H5"/>',
  characters:'<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.600a3.500 3.500 0 0 1 0 6.800m2 3.100a6.500 6.500 0 0 1 3.500 5.500"/>',
  properties:'<path d="m3 11 9-8 9 8M5 9.500V21h14V9.500M10 21v-6h4v6"/>',
  businesses:'<path d="m3 9 1.500-5h15L21 9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v9h14v-9M9 21v-5h6v5"/>',
  activities:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.600 5.600c3 2.500 3 10.300 0 12.800M18.400 5.600c-3 2.500-3 10.300 0 12.800"/>',
  radio:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="m7 8 9-5"/><circle cx="8.500" cy="14" r="2.500"/><path d="M14 12h4m-4 4h4"/>',
  guides:'<path d="M4 4.500A2.500 2.500 0 0 1 6.500 2H20v15H6.500A2.500 2.500 0 0 0 4 19.500zm0 15A2.500 2.500 0 0 0 6.500 22H20v-5M8 6.500h8m-8 4h5"/>',
  search:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5.500 5.500"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.900 4.900 7 7m10 10 2.100 2.100M4.900 19.100 7 17m10-10 2.100-2.100"/>',
  scores:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 10v4m12-4v4"/>',
  wildlife:'<circle cx="6" cy="10" r="2"/><circle cx="10" cy="5.500" r="2"/><circle cx="14" cy="5.500" r="2"/><circle cx="18" cy="10" r="2"/><path d="M12 11c-3 0-5.500 3-5.500 5.500 0 2 1.500 3 3 3 1 0 1.500-.500 2.500-.500s1.500.500 2.500.500c1.500 0 3-1 3-3 0-2.500-2.500-5.500-5.500-5.500z"/>',
  wardrobe:'<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  saved:'<path d="M6 3h12v18l-6-4.500L6 21z"/>',
  routes:'<circle cx="6" cy="18" r="2.500"/><circle cx="18" cy="6" r="2.500"/><path d="M8.500 18H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500"/>',
  dispatch:'<path d="M4 5h16v11H9l-5 4zm4 4h8m-8 3.500h5"/>',
  photos:'<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13.500" r="3.500"/>',
  trophies:'<path d="M8 3h8v6a4 4 0 0 1-8 0zm0 2H4v1a4 4 0 0 0 4 4m8-5h4v1a4 4 0 0 1-4 4m-4 3v4m-4 4h8"/>',
  tonight:'<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>',
  field:'<circle cx="12" cy="12" r="9"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  database:'<ellipse cx="12" cy="5.500" rx="8" ry="3"/><path d="M4 5.500v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6m-16 6v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6"/>',
  legacy:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  friends:'<path d="M12 20s-7-4.300-7-9.500A3.500 3.500 0 0 1 12 8a3.500 3.500 0 0 1 7 2.500c0 5.200-7 9.500-7 9.500z"/>',
  online:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18m0-18c-3 3-3 15 0 18"/>',
  classic:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.500" cy="11.500" r="2"/><circle cx="15.500" cy="11.500" r="2"/><path d="M8.500 13.500h7M7 19l1.500-2.500h7L17 19"/>',
  about:'<path d="m12 3 2.700 5.700 6.300.800-4.600 4.400 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.500l6.300-.800z"/>',
  home:'<rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500"/>',
  back:'<path d="m14.500 5-7 7 7 7"/>',
  phone:'<rect x="6.500" y="2.500" width="11" height="19" rx="2.500"/><path d="M10.500 18.500h3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  pin:'<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0 1 13 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zm-9 9.500 9 5 9-5M3 17l9 5 9-5"/>',
  filter:'<path d="M4 6h16M7 12h10m-7 6h4"/>',
  expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  contract:'<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  plus:'<path d="M12 5v14m-7-7h14"/>',
  minus:'<path d="M5 12h14"/>',
  fit:'<path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4"/><circle cx="12" cy="12" r="2.500"/>',
  share:'<path d="M12 15V3m0 0L8 7m4-4 4 4M5 12v8h14v-8"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9.500v.100"/>',
  more:'<path d="M5 12h.010M12 12h.010M19 12h.010"/>',
  music:'<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>',
  signal:'<path d="M3 20h2v-4H3zm5 0h2v-7H8zm5 0h2V9h-2zm5 0h2V4h-2z" fill="currentColor" stroke="none"/>',
  progress:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 9 9h-9z" fill="currentColor" stroke="none"/><path d="m8.500 13.500 2.500 2.500 4.500-5"/>',
  reminders:'<path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4S6 15 6 10zm4 9.500a2 2 0 0 0 4 0"/>',
  heat:'<path d="M12 3 4 6v5.500c0 4.500 3.200 8 8 9.500 4.800-1.500 8-5 8-9.500V6z"/><path d="M12 8v4.500m0 3v.100"/>',
  contacts:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M2.500 7.500h3m-3 4.500h3m-3 4.500h3"/><circle cx="12.500" cy="10" r="2.500"/><path d="M8.500 17a4 4 0 0 1 8 0"/>',
  feed:'<rect x="4" y="3" width="16" height="11" rx="2"/><path d="m4 11 4-3.500 3.500 3 3-2.500L20 12M4 17.500h16M4 21h10"/>',
  second:'<rect x="2" y="4" width="14" height="10" rx="1.500"/><path d="M6 18h6m-3-4v4"/><rect x="17.500" y="9" width="5" height="11" rx="1.200"/>',
  beta:'<rect x="6" y="2.500" width="12" height="19" rx="2.500"/><path d="M12 7v7m-3-3 3 3 3-3M10 18.500h4"/>',
  news:'<path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-4 0M7.500 9h6M7.500 12.500h6M7.500 16h3.500"/>',
  offline:'<path d="M3 20h2v-4H3zm5 0h2v-7H8z" fill="currentColor" stroke="none"/><path d="m14 10 6 6m0-6-6 6"/>',
};
const phoneGlyph = (key, cls='') =>
  '<svg class="glyph '+cls+'" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">'+(phoneGlyphs[key] || '')+'</svg>';

const gtaBaseGroup = group => '#catalog/gtabase?'+new URLSearchParams({lang:'en',game:'GTA VI',group});

// Screens that an app draws for itself. A later file sets hubScreens[id] = (app, parts) => { ... }, where parts is the
// rest of the hash after #app/<id>/. renderAppHub() in phone-apps.js calls it in place of the generated hub.
const hubScreens = {};

const phoneApps = [
  {id:'map',name:'Map',icon:'map',route:'#discover',category:'Explore',palette:['#22c1a9','#0c6478'],page:1,
    description:'The interactive map of Leonida with every tracked location.',keywords:'atlas pins locations leonida vice city navigate world'},
  {id:'vehicles',name:'Vehicles',icon:'vehicles',route:'#app/vehicles',hub:true,category:'Reference',palette:['#ff8a4c','#c2321f'],page:1,
    description:'Cars, bikes, boats and aircraft, plus where the standout ones are parked.',keywords:'cars garage bikes boats planes helicopters standout mod shop pay n spray',
    links:[['Garage','Photographed cars with studies and where to find them','#garage'],['Vehicle catalogue','Reference entries for every recorded vehicle',gtaBaseGroup('Vehicles')]],
    sets:[['layer','Standout vehicles'],['type','Mod shop','Mod shops'],['type',"Pay 'n' Spray","Pay 'n' Spray"],['type','Car wash','Car washes'],['type','Vehicle rental','Vehicle rentals'],['type','Garage','Garages'],['type','Gas station','Gas stations'],['type','EV charger','EV chargers'],['type','Parking Garage','Parking garages'],['type','Car Dealership','Car dealerships'],['type','Car Meet','Car meets']]},
  {id:'weapons',name:'Weapons',icon:'weapons',route:'#app/weapons',hub:true,category:'Reference',palette:['#8d99a6','#2c3440'],page:1,
    description:'The weapon catalogue, pickups on the map, Ammu-Nation and ranges.',keywords:'guns ammu-nation ammunition pickups shooting range melee rifles pistols',
    links:[['Weapon catalogue','Reference entries for every recorded weapon',gtaBaseGroup('Weapons')]],
    sets:[['layer','Weapon pickups'],['type','Ammu-Nation','Ammu-Nation stores'],['layer','Shooting ranges'],['type','Armor Spawn','Body armour']]},
  {id:'cheats',name:'Cheats',icon:'cheats',route:'#cheats',category:'Reference',palette:['#b46bff','#5a1fb8'],page:1,
    description:'Controller cheat codes for PlayStation and Xbox, ready to read off.',keywords:'codes controller inputs playstation xbox ps5 dpad'},
  {id:'eggs',name:'Easter Eggs',icon:'eggs',route:'#app/eggs',hub:true,category:'Explore',palette:['#ffd15c','#e0782a'],page:1,
    description:'Community-reported Easter eggs with clues and map positions.',keywords:'easter egg hidden reference nod secrets mystery',
    sets:[['layer','Easter eggs']]},
  {id:'secrets',name:'Secrets',icon:'secrets',route:'#app/secrets',hub:true,category:'Explore',palette:['#43d6c2','#1a5f8c'],page:1,
    description:'Treasure, dive sites, meteorites, bottles and other hidden finds.',keywords:'treasure underwater dive meteorite message bottle kenton hidden mystery',
    sets:[['layer','Treasures'],['layer','Underwater discoveries'],['layer','Meteorites'],['layer','Messages in a bottle'],['layer','Kenton sets'],['type','Shipwreck','Shipwrecks'],['type','Vice City Portal','Vice City portals']]},
  {id:'collectibles',name:'Collectibles',icon:'collectibles',route:'#app/collectibles',hub:true,category:'Explore',palette:['#ff6fa8','#b01f6a'],page:1,
    description:'Every tracked collectible set. Tick them off as you find them.',keywords:'hidden packages cards flamingos magazines murals street art playlists book swaps waink collect checklist 100%',
    sets:[['layer','Hidden packages'],['layer','Collectible cards'],['layer','Cocaine flamingos'],['layer','Magazines, books and comics'],['layer','WAiNK scans'],['layer','Ahol Street Art'],['layer','1010 murals'],['layer','Unique playlists'],['layer','Book swaps'],['type','Luxury Watch','Luxury watches'],['type','Scoop Container','Scoop containers'],['type','Yellow Loot Box','Yellow loot boxes'],['type','Doubloon','Doubloons'],['type','Clothing Pickups','Clothing pickups']]},
  {id:'missions',name:'Missions',icon:'missions',route:'#app/missions',hub:true,category:'Story',palette:['#ffb347','#d4502a'],page:1,
    description:'Walkthroughs, the mission catalogue, strangers and random events.',keywords:'story walkthrough chapters strangers freaks random events objectives gold',
    links:[['Mission walkthroughs','Step-by-step guides with spoiler control','#guides'],['Mission catalogue','Reference entries for every recorded mission',gtaBaseGroup('Missions')],['Strangers','Side characters who hand out work',gtaBaseGroup('Strangers')]],
    sets:[['layer','Random events'],['layer','Gang operations']]},
  {id:'characters',name:'Characters',icon:'characters',route:'#app/characters',hub:true,category:'Story',palette:['#6fb8ff','#2a4fc2'],page:1,
    description:'The cast of Leonida, from Jason and Lucia to the strangers you meet.',keywords:'cast people jason lucia boobie cal raul brian dre quan real dimez protagonists strangers',
    links:[['Character catalogue','Reference entries for the recorded cast',gtaBaseGroup('Characters')],['Strangers','Side characters and their requests',gtaBaseGroup('Strangers')],['Character wardrobe','Outfits and looks for Jason and Lucia','#wardrobe'],['The classic cast','Protagonists across the series','#legacy/cast']]},
  {id:'properties',name:'Properties',icon:'properties',route:'#app/properties',hub:true,category:'Explore',palette:['#7fdc8a','#1f8a5a'],page:1,
    description:'Safehouses, garages and hotels, with the property catalogue.',keywords:'safehouse garage hotel home apartment storage real estate',
    links:[['Property catalogue','Reference entries for recorded properties',gtaBaseGroup('Properties')]],
    sets:[['type','Safehouse','Safehouses'],['type','Garage','Garages'],['layer','Hotels']]},
  {id:'businesses',name:'Businesses',icon:'businesses',route:'#app/businesses',hub:true,category:'Explore',palette:['#f5c542','#b8791a'],page:1,
    description:'Shops, services, food, bars and clubs across the state.',keywords:'shops stores clothes hair tattoo electronics food bars clubs nightclub atm gas',
    links:[['Shop catalogue','Clothes, hairstyles and items with prices where recorded','#catalog']],
    sets:[['type','Clothes shop','Clothes shops'],['type','Shoe shop','Shoe shops'],['type','Hair salon','Hair salons'],['type','Tattoo parlour','Tattoo parlours'],['type','Electronics','Electronics stores'],['type','Nightclub','Nightclubs'],['type','Bar','Bars'],['type','Food and drink','Restaurants'],['type','Café and takeout','Cafés and takeout'],['type','Street food','Street food'],['type','Convenience store','Convenience stores'],['type','Liquor store','Liquor stores'],['type','ATM','ATMs'],['type','Phone Store','Phone stores']]},
  {id:'activities',name:'Activities',icon:'activities',route:'#app/activities',hub:true,category:'Explore',palette:['#5ee0ff','#1b74c9'],page:1,
    description:'Races, stunts, sports and pastimes with their map positions.',keywords:'races stunt jumps base jump golf gym basketball fishing hunting pool arcade drone meditation',
    sets:[['layer','Races'],['layer','Stunts and stunt jumps'],['layer','Drone time trials'],['layer','BASE jumps and parachuting'],['layer','Under the bridge'],['layer','Knife flights'],['layer','Basketball hoops'],['layer','Video games, pool and mini golf'],['layer','Fishing spots'],['layer','Hunting'],['layer','Meditation spots'],['type','Gym','Gyms'],['type','Golf','Golf courses']]},
  {id:'radio',name:'Radio',icon:'radio',route:'#radio',category:'Media',palette:['#ff5f8f','#7a1fd0'],page:1,
    description:'The station directory with hosts, genres and track lists.',keywords:'stations music tracks songs dj playlist'},
  {id:'guides',name:'Guides',icon:'guides',route:'#guides',category:'Story',palette:['#ffe08a','#c98a1e'],page:1,
    description:'Walkthroughs and how-to guides with progress tracking.',keywords:'walkthrough help how to completion checklist tips'},
  {id:'search',name:'Search',icon:'search',route:'#phone',action:'search',category:'System',palette:['#4a505c','#15171d'],page:1,
    description:'Search every guide, place, vehicle, item and station.',keywords:'find look up'},
  {id:'settings',name:'Settings',icon:'settings',route:'#settings',category:'System',palette:['#9aa5b1','#454e5a'],page:1,
    description:'Sound, opening, wallpaper, spoilers, install and profiles.',keywords:'preferences options music volume wallpaper profile account sync install privacy spoilers'},

  {id:'scores',name:'Scores',icon:'scores',route:'#app/scores',hub:true,category:'Explore',palette:['#7be08a','#187a4a'],page:2,
    description:'Stores, safes, banks and other places to make money.',keywords:'robbery heist stick up bank vault safe atm smash grab fence payday crime money',
    sets:[['layer','Stores to stick up'],['layer','Safes'],['layer','Towable ATMs'],["layer","Smash 'n' Grabs"],['layer','Banks and vaults'],['layer','Payday loans'],['type','Fence','Fences']]},
  {id:'wildlife',name:'Wildlife',icon:'wildlife',route:gtaBaseGroup('Animals'),category:'Reference',palette:['#b6d96a','#4f7a1f'],page:2,
    description:'Reference entries for the animals of Leonida.',keywords:'animals fauna birds fish alligator hunting'},
  {id:'wardrobe',name:'Wardrobe',icon:'wardrobe',route:'#wardrobe',category:'Reference',palette:['#ff9ecb','#9a3fd1'],page:2,
    description:'Outfits and looks for Jason and Lucia.',keywords:'clothes outfits style looks hair tattoos'},
  {id:'saved',name:'My Session',icon:'saved',route:'#session',category:'Personal',palette:['#ffcf70','#d9722b'],page:2,
    description:'Your saved guides, progress and notes for this playthrough.',keywords:'saved bookmarks favourites progress notes playthrough'},
  {id:'routes',name:'Routes',icon:'routes',route:'#routes',category:'Personal',palette:['#74e3c9','#1c7f8f'],page:2,
    description:'Plan multi-stop runs and keep them for later.',keywords:'itinerary trail plan stops route book'},
  {id:'dispatch',name:'Dispatch',icon:'dispatch',route:'#assistant',category:'Reference',palette:['#8fd0ff','#2e63c9'],page:2,
    description:'Ask a question and get answers from the companion library.',keywords:'ask assistant help question answers'},
  {id:'photos',name:'Photos',icon:'photos',route:'#hd',category:'Media',palette:['#ffd9a0','#e0603a'],page:2,
    description:'Rockstar Games screenshots and artwork, wallpapers and map editions.',keywords:'gallery screenshots artwork wallpapers pictures images'},
  {id:'trophies',name:'Trophies',icon:'trophies',route:'#app/trophies',hub:true,screen:true,category:'Reference',palette:['#ffe27a','#c7901a'],page:2,
    description:'All 55 trophies and achievements as a checklist for PlayStation or Xbox, with hidden ones kept hidden until you say.',keywords:'trophies trophy cabinet achievements achievement platinum gamerscore gold silver bronze hidden secret requirements psn xbox playstation ps5 completion'},
  {id:'tonight',name:'Tonight',icon:'tonight',route:'#tonight',category:'Personal',palette:['#8b7bff','#2a1f8f'],page:2,
    description:'A short plan for your next session in Leonida.',keywords:'plan session suggestions evening'},
  {id:'field',name:'Field Guide',icon:'field',route:'#field',category:'Reference',palette:['#f0b86a','#8a5a1f'],page:2,
    description:'The field encyclopedia of Leonida.',keywords:'encyclopedia lore world notes'},
  {id:'database',name:'Database',icon:'database',route:'#database',category:'Reference',palette:['#9fe0e0','#2b7a8a'],page:2,
    description:'Research notes on vehicles, wildlife and more.',keywords:'research data tables records'},
  {id:'legacy',name:'Legacy',icon:'legacy',route:'#legacy',category:'Media',palette:['#e0a0ff','#6a2a9a'],page:2,
    description:'The earlier games, their maps and their casts.',keywords:'history series gta iii vice city san andreas iv v'},
  {id:'classic',name:'Classic Codes',icon:'classic',route:'#classic-codes',category:'Reference',palette:['#ff9d6e','#a03a2a'],page:2,
    description:'Cheat books from the earlier games.',keywords:'old cheats classic codes gta iii vice city san andreas'},
  {id:'friends',name:'Friends',icon:'friends',route:'#friends',category:'Personal',palette:['#ff8f9f','#c22a5a'],page:2,
    description:'Share a progress card with a friend. Optional.',keywords:'share progress card compare social'},
  {id:'online',name:'Online',icon:'online',route:'#online',category:'Story',palette:['#7af0c0','#147a6a'],page:2,flag:'Preview',
    description:'What is confirmed so far about online play and GTA+ in GTA VI.',keywords:'gta online multiplayer preview gta+ membership'},
  {id:'about',name:'About',icon:'about',route:'#about',category:'System',palette:['#ffc9a0','#c2562a'],page:2,
    description:'Who made Leonida Life, sources and credits.',keywords:'credits studio elpablo sources licence'},
  {id:'progress',name:'100%',icon:'progress',route:'#app/progress',hub:true,screen:true,category:'Personal',palette:['#ffd76a','#d9862b'],page:3,
    description:'An estimate of your 100% completion, line by line, with links to what is left.',keywords:'completion percent progress checklist targets hundred'},
  {id:'reminders',name:'Reminders',icon:'reminders',route:'#app/reminders',hub:true,screen:true,category:'Personal',palette:['#ff9f6e','#c2413a'],page:3,
    description:'Where you stopped: your guide step, your next route stop and sets you have nearly finished.',keywords:'resume pick up next step todo lead today'},
  {id:'heat',name:'Heat',icon:'heat',route:'#app/heat',hub:true,screen:true,category:'Reference',palette:['#7fb2ff','#3443b8'],page:3,
    description:'What the police know about you and how to clear it, with the nearest place to do it.',keywords:'wanted level stars police cops escape lose respray disguise'},
  {id:'contacts',name:'Contacts',icon:'contacts',route:'#app/contacts',hub:true,screen:true,category:'Story',palette:['#8fe3a8','#1f8a5c'],page:3,
    description:'The people of Leonida as a contact list.',keywords:'cast characters people jason lucia who'},
  {id:'feed',name:'Feed',icon:'feed',route:'#app/feed',hub:true,screen:true,category:'Media',palette:['#ff9ad5','#b23a8f'],page:3,
    description:'Photographs of Leonida, one after another, with the ones you can find on the map.',keywords:'photos pictures scroll screenshots places'},
  {id:'second',name:'Second Screen',icon:'second',route:'#app/second',hub:true,screen:true,category:'Personal',palette:['#b9c2cf','#3d4756'],page:3,
    description:'One thing in large type for a phone propped beside the TV: a guide step, a route stop or a cheat.',keywords:'big text prop stand tv landscape awake step'},
  {id:'news',name:'News',icon:'news',route:'#app/news',hub:true,screen:true,category:'Media',palette:['#ffb36b','#c2412f'],page:3,
    description:'Grand Theft Auto VI news from Rockstar Newswire, newest first, with what is coming up and Leonida Life’s own updates.',keywords:'news newswire announcements updates album score store rockstar latest'},
];
// The Android beta sign-up is for people who do not have the Android app yet, so the app itself never lists it.
if (location.hostname !== 'appassets.androidplatform.net') phoneApps.push(
  {id:'beta',name:'Android Beta',icon:'beta',route:'#app/beta',hub:true,screen:true,category:'System',palette:['#a8f08a','#2c8a4a'],page:3,
    description:'Get Leonida Life on your Android phone from Google Play before everyone else.',keywords:'android beta tester play store download install phone app join'});
const phoneAppById = new Map(phoneApps.map(app => [app.id, app]));

// Which app owns a view, so the app bar can show the right name and icon.
const phoneViewOwners = {discover:'map',atlas:'map',garage:'vehicles',cheats:'cheats',radio:'radio',guides:'guides',settings:'settings',
  profiles:'settings',wardrobe:'wardrobe',session:'saved',routes:'routes',assistant:'dispatch',hd:'photos',gallery:'photos',tonight:'tonight',
  field:'field',database:'database',legacy:'legacy','classic-codes':'classic',friends:'friends',online:'online',about:'about',credits:'about',style:'about'};
function phoneAppForRoute() {
  const hash = location.hash;
  if (route?.view === 'app') return phoneAppById.get(hash.split('/')[1]) || null;
  if (route?.view === 'catalog') {
    const group = hash.includes('?') ? new URLSearchParams(hash.split('?')[1]).get('group') : '';
    const owner = {Vehicles:'vehicles',Weapons:'weapons',Missions:'missions',Characters:'characters',Strangers:'characters',Properties:'properties',Animals:'wildlife'}[group];
    return owner ? phoneAppById.get(owner) : {id:'catalog',name:'Catalogue',icon:'businesses',palette:['#f5c542','#b8791a'],route:'#catalog'};
  }
  return phoneAppById.get(phoneViewOwners[route?.view]) || null;
}
