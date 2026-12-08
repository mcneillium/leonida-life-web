const CREDIT_SOURCE = 'https://www.rockstargames.com/VI/credits';
const clothesSource = 'https://meowdb.com/gta6/clothes';
const salonSource = 'https://gtaviceguides.com/guides/gta-6-get-the-chop-haircut/';
const shopSource = 'https://allthings.how/gta-6-where-to-buy-bikini/';
const hairLucia = 'https://op.gg/gta6/appearance/hairstyles';
const shop = {
  id: 'deluge-ocean-beach',
  type: 'place',
  title: 'De’Luge Swimwear',
  region: 'vice-city',
  category: 'Shops',
  point: [4742, 3737],
  grid: 'G8',
  revision: MAP.revision,
  chapter: null,
  aliases: ['deluge', 'ocean beach clothing shop', 'bikini'],
  summary:
    'One block inland in Ocean Beach. Look for the DE’LUGE lettering and the glass door at the left end of the mannequin window.',
  caption:
    'Storefront block · aligned from the park and adjacent street junctions. Use the glass door on arrival.',
  source: shopSource,
  game: GAME,
  checked: CHECKED,
  precision: 'block',
};
places.push(shop);
library.push(shop);
POI_CATEGORIES.push('Shops');
// Positions read in the cropped native poster, at the printed label centres.
const surveyLabels = [
  ['Shoeless Keys', keys, 'Islands', 3294, 5786],
  ['Gambit Bay', keys, 'Landmarks', 3030, 6014],
  ['Cottonmouth Lake', keys, 'Landmarks', 2742, 5859],
  ['Ocean Beach', 'vice-city', 'Settlements', 4778, 3930],
  ['Decor District', 'vice-city', 'Settlements', 3986, 3224],
  ['Washington Island', 'vice-city', 'Islands', 4588, 3222],
  ['Casanova Island', 'vice-city', 'Islands', 4396, 3542],
  ['Oldby Island', 'vice-city', 'Islands', 4632, 3418],
  ['Penmarch Isle', 'vice-city', 'Islands', 4406, 3298],
  ['Wild Hog Airfield', 'port-gellhorn', 'Airfields', 1338, 2774],
  ['Wild Hog Point', 'port-gellhorn', 'Landmarks', 1220, 2870],
  ['Draper Bay', 'port-gellhorn', 'Landmarks', 1264, 2520],
  ['Bobcat Key', 'grassrivers', 'Islands', 1698, 4870],
  ['Henry J Edwards Airport', 'grassrivers', 'Airfields', 1904, 4994],
  ['Big Pine', 'grassrivers', 'Settlements', 2070, 4720],
  ['Breakwater Quarry', 'grassrivers', 'Landmarks', 2290, 4406],
  ['Ambrosia Raceway Park', 'ambrosia', 'Landmarks', 2920, 2224],
  ['North Kelly County', 'ambrosia', 'Landmarks', 2638, 2012],
  ['Mount Kalaga National Park', 'mount-kalaga-national-park', 'Landmarks', 2672, 1590],
];
for (const [title, region, category, x, y] of surveyLabels) {
  const place = {
    type: 'place',
    id: slug(title),
    title,
    region,
    category,
    point: [x, y],
    grid: gridCell(((x + 198) * 1499) / 7900, ((y + 198) * 1499) / 7900),
    chapter: null,
    game: GAME,
    checked: CHECKED,
    revision: MAP.revision,
    source: ART_SOURCE,
    aliases: [],
    summary:
      'Use the printed ' + title + ' label to orient yourself in ' + findItem('region', region).title + '.',
  };
  places.push(place);
  library.push(place);
}
const locations = {
  deluge: {
    discoveryPin: 'clothing-061',
    title: 'De’Luge Swimwear',
    area: shop,
    source: shopSource,
    region: 'vice-city',
    directions:
      'Ocean Beach, near Atlantic Court. Enter through the glass door beside the mannequin window. Follow the green swimwear arrow upstairs for the bikini racks.',
  },
  barnacle: {
    discoveryPin: 'haircut-004',
    title: 'Barnacle Beauties',
    area: findItem('place', 'key-lento'),
    source: salonSource,
    region: keys,
    directions:
      'In southern Key Lento, find the turquoise frontage with the mermaid sign. Approach the barber’s chair.',
  },
  kahuna: {
    discoveryPin: 'clothing-046',
    title: 'Key Lento Kahuna',
    area: findItem('place', 'key-lento'),
    source: clothesSource,
    region: keys,
    directions:
      'Select the souvenir and swimwear category on the in-game Style map in Key Lento. Check the footwear rack.',
  },
};
const garments = [];
function variant(character, slot, title, colour, price, store, menu, source = clothesSource) {
  const id = slug([character, store, title, colour].join(' '));
  if (garments.some((piece) => piece.id === id)) return;
  garments.push({ id, character, slot, title, colour, price, store, menu, source });
}
variant('Jason', 'Top', 'De’Luge Resort Shirt', 'White Viscose', 337, 'deluge', 'Cuban Shirts');
variant('Jason', 'Top', 'De’Luge Resort Shirt', 'Russet Viscose', 345, 'deluge', 'Cuban Shirts');
variant('Jason', 'Top', 'Crochet Tank', 'Royal Blue', 274, 'deluge', 'Tank Tops');
variant('Jason', 'Bottom', 'Drawstring Chinos', 'Black Linen', 445, 'deluge', 'Pants');
variant('Jason', 'Bottom', 'Mid Thigh Swim Shorts', 'Orange Ombré', 320, 'deluge', 'Swim Shorts');
variant('Jason', 'Eyewear', 'Rectangle Aviators', 'Black & Brown', 290, 'deluge', 'Eyewear');
variant('Jason', 'Footwear', 'Skinny Thong Flip Flops', 'White', 10, 'kahuna', 'Flip Flops');
variant('Jason', 'Hair', 'Long Slick Back', 'Current colour', 63, 'barnacle', 'Hairstyle', salonSource);
variant('Jason', 'Hair', 'Straight Quiff', 'Current colour', 46, 'barnacle', 'Hairstyle', salonSource);
variant('Lucia', 'Dress', 'Scoop Neck Side Slit Dress', 'Light Blue Crochet', 530, 'deluge', 'Dresses');
variant('Lucia', 'Dress', 'Cutout Strappy Maxi Dress', 'Coral', 585, 'deluge', 'Dresses');
variant('Lucia', 'Dress', 'Cutout Strappy Maxi Dress', 'Deep Green', 585, 'deluge', 'Dresses');
variant('Lucia', 'Headwear', 'Wide Brim Sun Hat', 'Light Brown Straw', 290, 'deluge', 'Headwear');
variant('Lucia', 'Eyewear', 'Round Rimless Shades', 'Gold & Brown', 285, 'deluge', 'Eyewear');
variant(
  'Lucia',
  'Footwear',
  'Skinny Thong Flip Flops',
  'Black Glitter',
  94,
  'deluge',
  'Flip Flops',
  shopSource,
);
variant('Lucia', 'Hair', '90s Beachy Waves', 'Current colour', 90, 'barnacle', 'Hairstyle', hairLucia);
const collection = [];
function entry(id, title, category, summary, source, extra = {}) {
  const item = {
    id,
    title,
    type: 'entry',
    category,
    summary,
    source,
    chapter: null,
    aliases: [],
    checked: CHECKED,
    ...extra,
  };
  collection.push(item);
  library.push(item);
  return item;
}
for (const [id, s] of Object.entries(locations))
  entry('shop-' + id, s.title, 'Shopping', s.directions, s.source, { region: s.region, store: id });
for (const row of broadcastCredits) {
  const matched = stations.find((s) => row.title.toUpperCase().startsWith(s.title.toUpperCase()));
  entry(
    'air-' + slug(row.title),
    row.title,
    row.kind,
    row.kind === 'TV show'
      ? 'Use a watchable television, choose Watch and browse the channels.'
      : row.kind === 'Radio station'
        ? 'Tune in on the in-game radio dial.'
        : row.kind === 'Radio programme'
          ? 'A separately credited radio programme.'
          : 'Rockstar Games official video.',
    row.source || CREDIT_SOURCE,
    { broadcast: row, preview: matched?.id, aliases: (row.tracks || []).flat().concat(row.hosts || []) },
  );
}
entry(
  'ocean-beach-trail',
  'A trail in Vice Beach',
  'Mystery',
  'Look closely at street-level details on your next walk through Vice Beach.',
  'https://www.pcgamer.com/games/grand-theft-auto/gta-6-truffade-thrax-andrew-node-no-flusher/',
  {
    region: 'vice-city',
    mystery: [
      'Look for recurring graffiti around Vice Beach.',
      'Use the WAiNK It app to scan the ten toilet graffiti stamps. One is on the pavement east of Shorefront bank, south of Easy Electronics. Follow the messages that arrive after the set.',
    ],
  },
);
entry(
  'autosave-fix',
  'Autosave did not update',
  'Patch note',
  'Rockstar documented an autosave correction for PS5 and Xbox Series X|S on 23 November 2026. Install the launch updates and check the timestamp on a new save before ending play.',
  'https://support.rockstargames.com/articles/sN5pEdFYZdlvijKXd6xpJ/grand-theft-auto-vi-launch-updates-ps5-xbox-series-x-or-s',
);
entry(
  'progress-database',
  'What counts towards 100%?',
  'Game systems',
  'Open the in-game Progress Database and check the requirements for each category. Completing story requirements and collecting every listed item are separate goals.',
  'research-gta-6-collectible-guide-progress-database',
);
const wardrobeItem = (id) => garments.find((g) => g.id === id);
const milestones = [
  ['Story finished', 1],
  ['Optional tasks', 100],
  ['Gang operations', 39],
  ['Bank jobs', 22],
  ['Payday loan jobs', 7],
  ['Smash ’n’ grabs', 34],
  ['Stick ups', 50],
  ['Narcotics fenced ($)', 100000],
  ['Jewellery fenced ($)', 100000],
  ['Marked bills fenced ($)', 250000],
  ['Vaults hit', 8],
  ['Vehicles fenced ($)', 200000],
  ['Kenton sets', 5],
  ['Collectible card sets', 15],
  ['WAiNK location scans', 100],
  ['Underwater discoveries', 33],
  ['Magazines, books and comics', 30],
  ['Meditation spots', 15],
  ['Cocaine flamingos', 100],
  ['Unique playlists', 2],
  ['Discovered styles', 70],
  ['Unique race wins', 30],
  ['Race challenge golds', 10],
  ['Shooting range golds', 42],
  ['Video games played', 4],
  ['Pool opponents beaten', 5],
  ['Mini golf locations', 2],
  ['Basketball hoops', 90],
  ['Drone time trials', 42],
  ['Stunts', 300],
  ['Challenges', 70],
  ['Bret’s target decks', 15],
  ['Base model vehicles scanned', 200],
  ['Standard issue weapons', 50],
  ['Animals studied', 100],
];
entry(
  'story-tracker',
  'Story 100% checklist',
  'Game systems',
  'Copy the counters from Progress → Stats → 100% Completion after the story. Each counter below is one requirement. Your completed-requirements total is independent of the percentage displayed by the game.',
  'research-gta-6-100-completion-checklist-guide',
  { chapter: 5, tracker: true },
);
entry(
  'vehicle-scan',
  'Scan a base model vehicle',
  'Vehicles',
  'Hold D-pad Up to bring out the WAiNK app. Aim at the vehicle and scan with R1 on PS5 or RB on Xbox. Check Progress → Vehicles for the registered model. Boats and aircraft count.',
  'research-gta-6-how-to-study-animals-scan-vehicles',
);
entry(
  'field-study',
  'Record an animal study',
  'Wildlife',
  'Equip binoculars, press D-pad Up to look through them, then hold R1 on PS5 or RB on Xbox to study the animal. Check Progress → Animals after the scan.',
  'research-gta-6-how-to-study-animals-scan-vehicles',
  { region: 'grassrivers' },
);
entry(
  'race-entry',
  'Race entry fees',
  'Economy',
  'Check the entry and vehicle rental costs before joining. Winning pays out, and a distinct race win can count towards the completion checklist.',
  'research-gta-6-all-unique-race-locations-racing-activities',
  { region: 'ambrosia' },
);
entry(
  'safehouse-tv',
  'Watch television at home',
  'Activities',
  'Approach a usable TV, select Watch, then browse the channels. WEAZEL and Visit Leonida have been observed on PS5. Open Broadcasts for the credited productions.',
  'https://howtovideogame.com/gta-6-tv-shows/',
);
const fieldRevisions = { story: '2026-11-30', online: null };
const menuSlots = {
  'Cuban Shirts': 'Top',
  'Tank Tops': 'Top',
  Eyewear: 'Eyewear',
  Pants: 'Bottom',
  Shorts: 'Bottom',
  Shirts: 'Top',
  'Swim Shorts': 'Bottom',
  Headwear: 'Headwear',
  Dresses: 'Dress',
  'T-Shirts': 'Top',
  Skirts: 'Bottom',
  'Bikini Tops': 'Top',
  'Bikini Bottoms': 'Bottom',
  Sarongs: 'Bottom',
  Sandals: 'Footwear',
  'Flip Flops': 'Footwear',
  Jewelry: 'Jewellery',
};
for (const [character, menu, title, variants] of oceanBeachStock)
  for (const [colour, price] of variants)
    variant(character, menuSlots[menu], title, colour, price, 'deluge', menu);
entry(
  'corsair-message',
  'A message in the Keys',
  'Mystery',
  'A small public building in the Keys has something worth scanning.',
  'https://www.windowscentral.com/gaming/how-to-start-and-complete-the-final-flush-hidden-side-mission-in-gta-6-and-get-a-permanent-stamina-increase',
  {
    region: keys,
    chapter: 1,
    anchor: 'corsair-key',
    mystery: [
      'Check the men’s restroom on Corsair Key. Inspect the poster on the wall.',
      'Scan its QR code and reply TRUTH. Follow the message pin to Frank’s Waffles, meet Dr. Merle and follow him. At the treatment plant, turn the three indicators green and tilt the right stick to open the stairs. Finishing grants a stamina increase.',
    ],
  },
);
entry(
  'gellhorn-photograph',
  'A photograph near the sound',
  'Mystery',
  'Compare the coast in your phone photographs with the Port Gellhorn shoreline.',
  'https://www.pcgamer.com/games/grand-theft-auto/gta-6-missing-persons-locations/',
  {
    region: 'port-gellhorn',
    chapter: 2,
    anchor: 'wild-hog-point',
    mystery: [
      'Start at Wild Hog Point. Look southeast of the hangar for a U-shaped inlet opening to Borrachero Sound.',
      'Match the view from the tree in the Creepy Photo. Search the submerged car for Donald Miller, then call the Kelly County tip line. The source covers the other photographs and the final meeting.',
    ],
  },
);
entry(
  'night-road',
  'A car after dark',
  'Mystery',
  'An unexpected encounter can begin on a quiet road in Kelly County at night.',
  'https://www.pcgamer.com/games/grand-theft-auto-6/gta-6-alien-ufo-location/',
  {
    mystery: [
      'Watch the roadside near woodland. Players reported different starting points, including east of Port Gellhorn and north of Capri.',
      'Investigate the abandoned vehicle and follow the encounter into the woods. When asked to fetch the car, return to the spot where you originally found it. The source follows the subsequent UFO encounters.',
    ],
  },
);
for (const [title, sequence, verified] of storyCodes) {
  if (title.toLowerCase().includes('tuff bmx')) continue;
  entry(
    'code-' + slug(title),
    title,
    'Story cheat',
    storyCheatNote(title,sequence,communityReference.unlocks),
    'https://vicedex.app/gta-6-cheats/',
    {
      chapter: 5,
      sequence,
      instructions:
        'PS5 and Xbox Series X|S · Open the phone with D-pad Up. Hold L1 and press R1 (LB then RB while held on Xbox). Enter ' +
        sequence.join(' → ') +
        '. Retail-input check published ' +
        verified +
        '.',
    },
  );
}
entry(
  'tuff-bmx',
  'Spawn a Tuff BMX',
  'Story cheat',
  'After finishing the story, open Progress → Cheats.' + cheatUnlockMark + 'complete five fitness challenges (from community reports).' + cheatUnlockEnd + ' Using a cheat suspends saving and achievements for the session.',
  'https://vicedex.app/gta-6-bmx-cheat/',
  {
    chapter: 5,
    sequence: ['Left', 'Up', 'Right', 'Down', 'Left', 'Left', 'Up', 'Right'],
    instructions:
      'PS5 and Xbox Series X|S · Open the phone with D-pad Up. Hold L1 and press R1 (LB then RB while held on Xbox). Enter Left → Up → Right → Down → Left → Left → Up → Right. Look for the bike beside your character. Retail-input check published 29 Nov 2026.',
  },
);
for (const [title, price] of [
  ['Caesar Cut', 34],
  ['Buzz Cut', 35],
  ['Crew Cut', 38],
  ['Messy Fringe Side Swept', 52],
  ['Straight Side Part', 55],
  ['Wavy Slick Back', 66],
  ['Shaggy Side Fringe', null],
])
  variant('Jason', 'Hair', title, 'Current colour', price, 'barnacle', 'Hairstyle', salonSource);
for (const [title, price] of [
  ['5 O’Clock Shadow', 15],
  ['Smart Stubble', 18],
  ['Light Growth', 23],
  ['Medium Growth', 27],
  ['Heavy Growth', 30],
  ['Chevron Mustache', 31],
  ['Untrimmed Growth', null],
])
  variant(
    'Jason',
    'Facial hair',
    title,
    'Current colour',
    price,
    'barnacle',
    'Facial Hair Style',
    salonSource,
  );
for (const piece of garments) {
  const seller = locations[piece.store],
    service = ['Hair', 'Facial hair'].includes(piece.slot);
  entry(
    'style-' + piece.id,
    piece.title + ' · ' + piece.colour,
    service ? 'Hair and grooming' : 'Wardrobe',
    piece.character +
      ' · ' +
      seller.title +
      ' · ' +
      piece.menu +
      '. ' +
      (piece.price === null
        ? 'Price unavailable for this observation.'
        : 'Observed price $' + piece.price.toLocaleString('en-US') + '.'),
    piece.source,
    { region: seller.region, garment: piece.id, aliases: [piece.character, piece.menu, piece.slot] },
  );
}
