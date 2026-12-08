const ASSETS = 'life/assets/';
const KIT = 'Studio-Kit/assets/';
const ART_SOURCE = 'https://www.rockstargames.com/VI/media/artwork-wallpapers';
const MUSIC_SOURCE = 'https://www.rockstargames.com/VI/music';
// Trailers, character clips and station previews are Rockstar's recordings. The app links to Rockstar's pages for them
// instead of storing or playing them (KNOWN_ISSUES.md, "Game marks").
const VIDEO_SOURCE = 'https://www.rockstargames.com/VI/media/videos';
const GAME = 'GTA VI';
const PLATFORMS = 'PlayStation 5 · Xbox Series X|S';
const MAP = { revision: 'rockstar-print-2026-11-crop1', width: 5379, height: 7504, tile: 768 };
const CHECKED = '2026-11-30';
const normalise = (word) =>
  String(word || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/\bgta[\s-]*6\b|\bgrand theft auto (vi|6)\b/g, 'gta vi')
    .replace(/['’‘]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const slug = (word) => normalise(word).replaceAll(' ', '-');
const chapterName = (chapter) =>
  chapter === null ? 'General' : chapter === 0 ? 'Prologue' : 'Chapter ' + chapter;
const gridCell = (x, y) =>
  'ABCDEFGHIJKLM'[
    [122, 236, 350, 464, 578, 692, 806, 920, 1034, 1148, 1262, 1376, 1499].findIndex((edge) => y < edge)
  ] +
  (1 + Math.floor((x - 37) / 114));
const posterPoint = (x, y) => [Math.round((x * 7900) / 1499 - 198), Math.round((y * 7900) / 1499 - 198)];

const regions = [
  [
    'vice-city',
    'Vice City',
    'Atlantic coast',
    '#f4a6cf',
    'Neon streets, waterfront towers and barrier islands. Start with the city on the bay.',
    796,
    756,
  ],
  [
    'leonida-keys',
    'Leonida Keys',
    'Southern islands',
    '#89e4e4',
    'Follow Route 1A through the islands and into the waters off Key Lento.',
    570,
    1238,
  ],
  [
    'port-gellhorn',
    'Port Gellhorn',
    'Gulf coast',
    '#ffbe95',
    'A Gulf-side port with old motels, backroads and racing country on its doorstep.',
    329,
    531,
  ],
  [
    'ambrosia',
    'Ambrosia',
    'Kelly County',
    '#ffc18b',
    'Sugar country and factory streets west of Lake Leonida.',
    606,
    536,
  ],
  [
    'grassrivers',
    'Grassrivers',
    'Mariana County',
    '#d0e5a1',
    'Wetlands that open onto the Gulf, with low islands and broad water around Watson Bay.',
    493,
    995,
  ],
  [
    'mount-kalaga-national-park',
    'Mount Kalaga National Park',
    'Lummox County',
    '#c1d8a3',
    'The northern high country. Follow the mountain roads between Grayson and Millport.',
    546,
    340,
  ],
].map(([id, title, district, accent, summary, x, y]) => ({
  id,
  title,
  district,
  accent,
  summary,
  point: posterPoint(x, y),
  type: 'region',
  chapter: null,
  image: ASSETS + id + '-card.webp',
  thumb: ASSETS + id + '-thumb.webp',
  source: ART_SOURCE,
}));
const keys = 'leonida-keys';
const POI_CATEGORIES = ['All places', 'Settlements', 'Landmarks', 'Airfields', 'Islands'];
const placeRows = [
  [
    'key-lento',
    'Key Lento',
    keys,
    'Settlements',
    624,
    1248,
    'A settlement on Route 1A in the southern islands. Use the island name to orient yourself on the in-game map.',
    'gone-fishing',
    'Official map label · Chapter 1 connection',
  ],
  [
    'southwind',
    'Southwind',
    keys,
    'Settlements',
    356,
    1280,
    'A settlement at the western end of Route 1A, just east of the air station.',
  ],
  [
    'mile-zero',
    'Mile Zero Air Station',
    keys,
    'Airfields',
    302,
    1301,
    'The runways at the western end of the Keys are drawn directly on the official poster.',
  ],
  [
    'goose-key',
    'Goose Key',
    keys,
    'Islands',
    307,
    1268,
    'The island at the western end of the Route 1A crossing.',
  ],
  [
    'maroon-key',
    'Maroon Key',
    keys,
    'Islands',
    492,
    1290,
    'The small island just north of the Route 1A crossing near Abisho Key.',
  ],
  [
    'abisho-key',
    'Abisho Key',
    keys,
    'Islands',
    502,
    1338,
    'The island along Route 1A between the Southwind crossing and Key Lento.',
  ],
  [
    'corsair-key',
    'Corsair Key',
    keys,
    'Islands',
    739,
    1108,
    'An island on the Atlantic side of the upper Route 1A approach.',
  ],
  [
    'vice-beach',
    'Vice Beach',
    'vice-city',
    'Settlements',
    930,
    732,
    'The Atlantic-facing beach district east of central Vice City.',
  ],
  [
    'vcia',
    'Vice City International Airport',
    'vice-city',
    'Airfields',
    621,
    849,
    'The poster marks the runway complex with the abbreviation VCIA.',
  ],
  [
    'starfish-island',
    'Starfish Island',
    'vice-city',
    'Islands',
    868,
    767,
    'One of the islands between Vice Beach and the mainland.',
  ],
  [
    'draper-island',
    'Draper Island',
    'port-gellhorn',
    'Islands',
    268,
    450,
    'An island immediately across Draper Bay from the port.',
  ],
  [
    'gellhorn-raceway',
    'Gellhorn Raceway',
    'port-gellhorn',
    'Landmarks',
    326,
    651,
    'The track complex southwest of the city on the official poster.',
  ],
  [
    'lake-leonida',
    'Lake Leonida',
    'ambrosia',
    'Landmarks',
    654,
    474,
    'The inland lake east of Ambrosia. This pin marks the named lake, not an access point.',
    'ambrosia-arrival',
  ],
  [
    'watson-bay',
    'Watson Bay',
    'grassrivers',
    'Settlements',
    472,
    1052,
    'A settlement on the coastal edge of the Grassrivers wetlands.',
    'grassrivers-wildlife',
  ],
  [
    'pelican-valley',
    'Pelican Valley',
    'grassrivers',
    'Landmarks',
    567,
    1099,
    'The named area southeast of Watson Bay. The mission source names the valley without pinpointing the camp on this poster.',
    'gone-fishing',
  ],
  [
    'grayson',
    'Grayson',
    'mount-kalaga-national-park',
    'Settlements',
    415,
    327,
    'A northern settlement west of Mount Kalaga.',
  ],
  [
    'millport',
    'Millport',
    'mount-kalaga-national-park',
    'Settlements',
    731,
    345,
    'A northern settlement east of Mount Kalaga.',
  ],
];
const places = placeRows.map(([id, title, region, category, x, y, summary, guide, caption]) => ({
  id,
  title,
  region,
  category,
  point: posterPoint(x, y),
  grid: gridCell(x, y),
  summary,
  guide,
  caption,
  type: 'place',
  chapter: null,
  source: ART_SOURCE,
  game: GAME,
  checked: CHECKED,
  revision: MAP.revision,
  aliases: id === 'vcia' ? ['VCIA', 'airport'] : [],
}));

// The shipped title-key inventory maps the old handbook records to frozen IDs.
const legacyKeyMap = {
  'GTA VI/Prologue · Lucia’s first mission': 'prologue',
  'GTA VI/Gone Fishing · Bring Donnie home': 'gone-fishing',
  'GTA VI/Make a manual save': 'manual-save',
  'GTA VI/Find your next mission': 'next-mission',
  'GTA VI/Set up BuckMe with Lucia': 'buckme',
  'GTA VI/Find an ATM and deposit cash': 'atm-cash',
  'GTA VI/Switch between Jason and Lucia': 'switch-characters',
  'GTA VI/Adjust subtitles and speaker names': 'subtitles',
  'GTA VI/Study wildlife with binoculars': 'study-wildlife',
  'GTA VI/Catch and grill fish with Cal': 'fish-with-cal',
  'GTA VI/Repair Jason’s Ganado': 'repair-ganado',
  'GTA VI/Pipework · Fix Mandy’s sink': 'pipework',
  'GTA VI/Run Shirley’s errand before Tourist Trap': 'shirleys-errand',
  'GTA VI/Bring groceries home for Lucia': 'groceries',
  'GTA VI/Send flowers to Jason’s house': 'flowers',
  'GTA VI/Buy Lucia’s engraved necklace': 'necklace',
  'GTA VI/Get the Chop · Visit the barber': 'get-the-chop',
  'GTA VI/Pick up Lucia’s clothes from Andy': 'lucias-clothes',
  'GTA VI/Grow your family savings': 'family-savings',
  'GTA VI/Clock Out · Give Lucia a lift': 'clock-out',
  'GTA VI/Building a Life · Assemble the coffee table': 'building-a-life',
  'GTA VI/Play Nurse · Check on Jason': 'play-nurse',
  'GTA VI/Reveal Port Gellhorn at the motel': 'reveal-gellhorn',
  'GTA VI/Just Moved In · Find all eight supplies': 'just-moved-in',
  'GTA VI/Put together Lucia’s new outfit': 'new-outfit',
  'GTA VI/Coffee Break · Unlock the partner menu': 'coffee-break',
  'GTA VI/Save enough to move to Vice City': 'prepare-vice-city',
  'GTA VI/Welcome to Vice City · Find the apartment': 'welcome-vice-city',
  'GTA VI/Get Your Wheels · Recover a personal car': 'get-your-wheels',
  'GTA VI/Start Yago’s street race series': 'yagos-races',
  'GTA VI/Transfer money to Lorena': 'lorena-transfer',
  'GTA VI/Finish Lorena’s second transfer': 'lorena-transfer-2',
  'GTA VI/Ocean Beach · Check in at the Y Hotel': 'ocean-beach',
  'GTA VI/Another Life · Comfort Tomás': 'another-life',
  'GTA VI/Pool Day · Finish the poolside conversation': 'pool-day',
  'GTA VI/Choose two cars from the dealership': 'dealership',
  'GTA VI/Lawyer Up · Meet Abe Gonzalez': 'lawyer-up',
  'GTA VI/Pay Abe’s Chapter 4 fee': 'abes-fee-4',
};
const regionByGuide = {
  'gone-fishing': keys,
  'study-wildlife': keys,
  'fish-with-cal': keys,
  'repair-ganado': keys,
  pipework: keys,
  'reveal-gellhorn': 'port-gellhorn',
  'welcome-vice-city': 'vice-city',
  'ocean-beach': 'vice-city',
};
const uncoupled = new Set(['study-wildlife', 'fish-with-cal']);
const chapterNumber = (chapter) => (chapter === 'Prologue' ? 0 : Number(chapter.replace('Chapter ', '')));
const missions = missionIndex.map((mission) => ({
  ...mission,
  chapter: chapterNumber(mission.chapter),
  category: 'Missions',
  game: GAME,
  type: 'mission',
  id: 'ch' + chapterNumber(mission.chapter) + '-' + slug(mission.title),
  spoiler: 'chapter',
  platform: PLATFORMS,
  prerequisite: null,
  checked: null,
}));
const goneFishingSteps = [
  [
    'Collect the floating packages',
    'Keep the plane in view. Pull alongside each package and slow down so Cal can reach it. Head for the wetlands when the route changes.',
  ],
  [
    'Watch the dock from the swamp',
    'Follow the pink route into the swamp. Select the binoculars at the lower right of the wheel, then zoom in on the meeting at the dock.',
  ],
  ['Free Donnie', 'Look for the large turbine to find the shack at the far end of camp. Go inside and untie Donnie. Check the optional cash stop before boarding the seaplane.'],
  [
    'Land at the marina and get Jason home',
    'Set down on the water at Brian’s marker and taxi to the dock. After meeting Brian, take Cal home by car. Then follow the new marker to Jason’s house and enter through the front door.',
  ],
];
const companionGuides = guides.map((guide) => {
  const id = legacyKeyMap[guide.mode + '/' + guide.title];
  const mission =
    id === 'prologue'
      ? missions.find((row) => row.chapter === 0)
      : missions.find((row) => row.source === guide.source);
  const region = regionByGuide[id] || null;
  const chapter = mission?.chapter ?? { 'manual-save': 1, 'switch-characters': 2 }[id] ?? null;
  return {
    ...guide,
    id,
    type: 'guide',
    game: GAME,
    platform: PLATFORMS,
    region,
    chapter,
    spoiler: chapter === null ? 'none' : 'chapter',
    missionId: uncoupled.has(id) ? null : mission?.id,
    prerequisite:
      id === 'gone-fishing'
        ? 'Finish the prologue. The mission starts automatically with Jason and Cal on the water in Mariana County.'
        : null,
    summary:
      id === 'gone-fishing' ? 'A simple pickup takes Jason and Cal from open water into the wetlands.' : '',
    checked: id === 'gone-fishing' ? CHECKED : null,
    aliases: id === 'gone-fishing' ? ['Gone Fishing', 'Key Lento', 'Bring Donnie home'] : [],
    optional:
      id === 'gone-fishing'
        ? 'On the way to the seaplane, check the red and white trailer for the cash Donnie calls out. Pick it up before you leave the camp.'
        : '',
    steps:
      id === 'gone-fishing'
        ? goneFishingSteps.map(([title, body], i) => ({ id: 'step-' + (i + 1), title, body }))
        : guide.steps.map((body, i) => ({ id: 'step-' + (i + 1), body })),
  };
});

const TIPS = 'research-gta-6-tips-tricks';
const addGuide = (id, title, category, chapter, summary, steps, settings = {}) => ({
  id,
  title,
  category,
  chapter,
  summary,
  type: 'guide',
  game: GAME,
  platform: PLATFORMS,
  steps: steps.map(([title, body], i) => ({ id: 'step-' + (i + 1), title, body })),
  checked: CHECKED,
  source: TIPS,
  spoiler: chapter === null ? 'none' : 'chapter',
  prerequisite: null,
  ...settings,
});
companionGuides.push(
  addGuide(
    'lab-fees',
    'Lab Fees',
    'Story missions',
    1,
    'Collect Brian’s rent in Key Lento and make the drop at his lockup.',
    [
      [
        'Open the shop',
        'Go to the pink mission marker in Key Lento and call Brian from the locked storefront.',
      ],
      [
        'Collect the payment',
        'Speak to the clerk, then use the keypad at the lab door. The clerk or the note inside the shop gives you the code.',
      ],
      [
        'Make the drop',
        'Call Brian again, head south to the lockup and leave the package in the stash. Check Jason’s mailbox later for the payout.',
      ],
    ],
    {
      region: keys,
      prerequisite: 'Finish Gone Fishing.',
      missionId: 'ch1-lab-fees',
      source: 'research-gta-6-lab-fees-collect-brians-rent-walkthrough',
    },
  ),
  addGuide(
    'return-check',
    'Return after a break',
    'Getting started',
    null,
    'A short checklist for finding your bearings without reading ahead.',
    [
      [
        'Check active objectives',
        'Open the game’s map and identify your next objective. If you use companion chapter filters, set them to match your save.',
      ],
      [
        'Check where you left off',
        'Open My Session and resume the first unfinished checklist step for your active stop.',
      ],
      [
        'Prepare the next stop',
        'Use the atlas for orientation. Confirm the actual marker and approach in the game before departing.',
      ],
    ],
    { source: 'research-gta-6-full-walkthrough-all-missions' },
  ),
  addGuide(
    'map-legend',
    'Read the map without guessing',
    'Exploration',
    null,
    'Use the print legend for roads and the in-game map for objective icons.',
    [
      [
        'Identify the road shield',
        'Use the legend in the top-left of Rockstar’s poster to tell a US route from a state or interstate route.',
      ],
      [
        'Find a visible anchor',
        'Match a named settlement or island against the in-game map. Confirm precise objectives there.',
      ],
    ],
    { source: ART_SOURCE, aliases: ['map symbols', 'legend', 'road shields'] },
  ),
  addGuide(
    'early-fence',
    'Sell your first bag to a fence',
    'Money',
    1,
    'Use an unlocked fence to turn eligible stolen goods into in-game cash.',
    [
      ['Unlock Brian’s fence', 'Finish Lab Fees to unlock Brian in southern Key Lento.'],
      ['Find the green icon', 'Check the in-game map for the fence and take your bag of goods there.'],
      [
        'Confirm the sale',
        'Check your cash after selling the goods. Keep this as a repeatable session stop if needed.',
      ],
    ],
    {
      region: keys,
      repeatable: true,
      prerequisite: 'Complete Lab Fees.',
      source: 'research-gta-6-all-fence-locations-how-to-fence-stolen-goods',
    },
  ),
  addGuide(
    'register-car',
    'Register and summon a personal vehicle',
    'Vehicles',
    2,
    'Once vehicle registration is available, check ownership before relying on a ride.',
    [
      [
        'Check your story progress',
        'Continue Chapter 2 until personal vehicle registration becomes available.',
      ],
      ['Confirm ownership', 'Use the available registration option on an eligible vehicle.'],
      [
        'Try calling the vehicle',
        'Open Scooter Bros on the in-game phone and check that the registered vehicle can be summoned.',
      ],
    ],
    { prerequisite: 'Unlock vehicle registration during Chapter 2.' },
  ),
  addGuide(
    'damage-settings',
    'Adjust vehicle and combat damage',
    'Controls',
    null,
    'Find the gameplay accessibility options while paused.',
    [
      ['Open gameplay settings', 'From the Settings menu, open Gameplay.'],
      [
        'Adjust the assistance you need',
        'Find Accessible Combat and Reduced Vehicle Damage. Confirm your choice before resuming.',
      ],
    ],
  ),
  addGuide(
    'flamingo-keys',
    'Spot the Key Lento flamingo collectible',
    'Collectibles',
    1,
    'Find one documented collectible from an in-game shop landmark.',
    [
      ['Find The Wonder Whale', 'Locate the clothing shop in Key Lento using the in-game map.'],
      [
        'Look south of the shop',
        'Check the front of the animal-decorated house for the collectible. The other flamingo decorations can look similar.',
      ],
      [
        'Record the pickup',
        'Mark this step after collecting it. The world map does not place a persistent completion marker for this pickup.',
      ],
    ],
    { region: keys, source: 'research-gta-6-all-cocaine-flamingo-locations' },
  ),
  addGuide(
    'chapter-5-reentry',
    'Chapter 5 re-entry',
    'Story missions',
    5,
    'Find your place in Chapter 5 and pick up the next objective.',
    [
      [
        'Check your active objective',
        'Open the in-game map and select the pink story book icon to see pending missions. Bird in the Hand begins automatically when Starting From Zero ends. If your save is further along, follow the objective already on screen.',
      ],
      [
        'Find the first objective',
        'If Bird in the Hand is active at the penthouse, change clothes at the wardrobe. Go downstairs and take the door near the lifts to reach the gym. Meeting Giorgio there advances the objective.',
      ],
      [
        'Pick up the handoff',
        'Taking Liberties starts automatically back at the penthouse after Bird in the Hand. Follow the marker to the room near the gym, then follow Giorgio to his office. The scene there completes the mission.',
      ],
    ],
    {
      region: 'vice-city',
      aliases: ['chapter 5 reentry', 'return to chapter 5'],
      prerequisite: 'Use a save that has reached Chapter 5. Its opening follows Starting From Zero.',
      planning: {
        title: 'Before the finale · Chapter 5 spoilers',
        items: [
          'After Honest Abe, check the map’s story list for Unfinished Business. It appears without a destination marker.',
          'Finish the Chapter 5 Pay Abe’s Fee task before meeting Abe at his office.',
          'At the Protective Custody confirmation, choose Postpone if you want more time in free roam. Continuing starts the last two missions in sequence.',
        ],
      },
      source: 'research-gta-6-bird-in-the-hand-walkthrough',
      sourceLabel: 'Bird in the Hand · PowerPyx',
      references: [
        ['Taking Liberties · PowerPyx', 'research-gta-6-taking-liberties-walkthrough'],
        [
          'Mission list and map icons · PowerPyx',
          'research-gta-6-full-walkthrough-all-missions',
        ],
        ['Unfinished Business · PowerPyx', 'research-gta-6-unfinished-business-walkthrough'],
        ['Final confirmation · PowerPyx', 'research-gta-6-protective-custody-walkthrough'],
      ],
    },
  ),
  addGuide(
    'grassrivers-wildlife',
    'Grassrivers wildlife checklist',
    'Exploration',
    1,
    'Repeat a short binoculars survey from the wetlands near Watson Bay.',
    [
      [
        'Choose a viewing spot',
        'Use Watson Bay as your atlas landmark. Head towards the wetlands north of town and choose a spot with a clear view of the water and its banks.',
      ],
      [
        'Study animals through binoculars',
        'Equip binoculars from the weapon wheel. Centre an animal, press D-pad Up to zoom in, then hold R1 on PS5 or RB on Xbox Series X|S to study it.',
      ],
      [
        'Check the species entry',
        'Open Progress → Animals to confirm any new entries. If you only found species you already knew, finish the survey and try another stretch of shoreline on your next outing.',
      ],
      [
        'Record the outing',
        'Write down any useful sightings or viewing spots in the My Session note. After all four objectives are checked, Start another run records the finished outing and gives you a fresh checklist.',
      ],
    ],
    {
      region: 'grassrivers',
      repeatable: true,
      aliases: ['grassrivers wildlife', 'watson bay binoculars', 'wetland survey'],
      prerequisite:
        'Bring binoculars and visit the Grassrivers in free roam. You use binoculars during Gone Fishing in Chapter 1.',
      source: 'research-gta-6-how-to-study-animals-scan-vehicles',
      sourceLabel: 'Binoculars and animal studies · PowerPyx',
      references: [
        ['Animals in the Progress menu · PowerPyx', 'research-gta-6-all-hunting-animals'],
        ['Chapter 1 binoculars · PowerPyx', 'research-gta-6-gone-fishing-walkthrough'],
        ['Official Leonida print map · Rockstar Games', ART_SOURCE],
      ],
    },
  ),
  addGuide(
    'ambrosia-arrival',
    'Ambrosia arrival',
    'Activities',
    null,
    'Get your bearings by Lake Leonida and find your first demolition race.',
    [
      [
        'Find Ambrosia from Route 35',
        'On the in-game map, look for Ambrosia in Kelly County, southwest of Lake Leonida. Route 35 passes through town. Use the lake as your landmark, then set an in-game waypoint for Ambrosia.',
      ],
      [
        'Reveal the raceway',
        'Head to the north side of town. As you approach Ambrosia Raceway, look for the blue racing marker on the game’s map. If needed, check the Racing category under Activities.',
      ],
      [
        'Open the second event',
        'Enter the first demolition race after checking the entry and vehicle rental fees. Play it through, then check the raceway listing for the second event. Completing the first race opens the next.',
      ],
    ],
    {
      region: 'ambrosia',
      aliases: ['ambrosia raceway', 'first visit to ambrosia', 'lake leonida racing'],
      prerequisite:
        'Visit Ambrosia in free roam and bring enough in-game money for entry and vehicle rental.',
      source: 'research-gta-6-all-unique-race-locations-racing-activities',
      sourceLabel: 'Ambrosia Raceway and race unlocks · PowerPyx',
      references: [['Official Leonida print map · Rockstar Games', ART_SOURCE]],
    },
  ),
);
for (const guide of companionGuides) {
  const mission = missions.find((row) => row.id === guide.missionId);
  if (mission) {
    mission.guide = guide.id;
    mission.region = guide.region;
  }
}

const stations = [
  ['circoloco-records', 'Circoloco Records', 'House & techno'],
  ['cocoteo-fm', 'Cocoteo FM', 'Modern Latin'],
  ['back-country-radio', 'Back Country Radio', 'Country'],
  ['afrobank-fm', 'AfroBank FM', 'Amapiano & African classics'],
  ['the-chamber', 'The Chamber', 'Metal'],
  ['flash-fm', 'Flash FM', 'Pop'],
  [
    'dirty-south-classics',
    'Dirty South Classics',
    'Southern hip-hop',
  ],
].map(([id, title, category]) => ({
  id,
  title,
  category,
  chapter: null,
  type: 'station',
  source: MUSIC_SOURCE,
  art: KIT + 'radio/' + id + '.webp',
  aliases: id === 'afrobank-fm' ? ['Afro Bank FM'] : [],
}));
const library = [...regions, ...places, ...companionGuides, ...missions, ...stations];
const findItem = (type, id) => library.find((item) => item.type === type && item.id === id);
const byKey = (key) => {
  const [type, id] = String(key).split('/');
  return findItem(type, id);
};
const itemKey = (item) => item.type + '/' + item.id;
const allowed = (item, state) =>
  item &&
  (!state.spoilers ||
    item.chapter === null ||
    item.chapter <= state.chapter ||
    state.reveals.includes(itemKey(item)));
