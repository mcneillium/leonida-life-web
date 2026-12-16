// Intel: a question in, a structured answer out. Local classifiers help identify what is being asked
// and looks it up in the app's own tables (intel-data.js, the map pins, trophies, cheats, heat facts, the 100% lines and
// the player's save). The screen is in dispatch.js, the answer card above the search results in catalog-search.js.
//
//   intelAnswer(question, {prior})     what the screen and the evaluation call: the engine, then the older lookup
//   intelEngine(question, prior)       the engine alone, at once; null when the question is not one it can read
//   intelAnswerMarkup(answer, options) the answer as HTML
//
// Two rules keep it honest. A question is answered only when every word in it was understood (`left` is empty); a word it
// does not know may change what was asked. And `known:false` is said plainly, with the closest real thing beside it.
// Measured by review/intel-eval/run.py; the method is in docs/SEARCH_EVALUATION.md, section 10.
//
// Names at the top level are var, not const or let: when a damaged copy stops between two of them it still runs, and a const
// would then refuse the whole copy that late-parts.js fetches next.

var intelMoney = value => '$'+value.toLocaleString('en-US');
var intelNumber = value => value.toLocaleString('en-GB');
var intelPlural = (count, one, many = one+'s') => intelNumber(count)+' '+(count === 1 ? one : many);

// ---------------------------------------------------------------- measures

// What can be ranked. `best` is the number that wins a comparison; `max` is the top of the source's scale.
var intelMeasures = {
  vehicles: {
    // GTA Base also gives one figure up to 1,000 with no scale or method (the fastest car has 292, an SUV 814). It is not used.
    mean:{label:'Average rating', short:'average', best:'max', max:10, say:'the average of the source’s five ratings, out of 10'},
    speed:{label:'Speed', short:'speed', best:'max', max:10, say:'the source’s speed rating, out of 10'},
    accel:{label:'Acceleration', short:'acceleration', best:'max', max:10, say:'the source’s acceleration rating, out of 10'},
    road:{label:'Handling on road', short:'handling', best:'max', max:10, say:'the source’s on-road handling rating, out of 10'},
    dirt:{label:'Handling off road', short:'off road', best:'max', max:10, say:'the source’s off-road handling rating, out of 10'},
    strength:{label:'Strength', short:'strength', best:'max', max:10, say:'the source’s strength rating, out of 10'},
    price:{label:'Cost to register', short:'to register', best:'min', money:true, say:'what it costs to register'},
    sell:{label:'Usually sells for', short:'sells for', best:'max', money:true, say:'what it usually sells for'},
    seats:{label:'Seats', short:'seats', best:null, say:'the number of seats'},
    mass:{label:'Weight', short:'weight', best:null, unit:' kg', say:'the listed weight'},
    year:{label:'Model year', short:'year', best:null, plain:true, say:'the model year'},
  },
  weapons: {
    overall:{label:'Overall rating', short:'rating', best:'max', max:10, say:'the source’s overall rating, out of 10'},
    damage:{label:'Damage', short:'damage', best:'max', max:10, say:'the source’s damage rating, out of 10'},
    accuracy:{label:'Accuracy', short:'accuracy', best:'max', max:10, say:'the source’s accuracy rating, out of 10'},
    handling:{label:'Handling', short:'handling', best:'max', max:10, say:'the source’s handling rating, out of 10'},
    range:{label:'Range', short:'range', best:'max', max:10, say:'the source’s range rating, out of 10'},
    ammo:{label:'Magazine', short:'rounds', best:'max', say:'the number of rounds in the magazine'},
    price:{label:'Price', short:'price', best:'min', money:true, say:'the listed price'},
  },
};
var intelShow = (table, key, value) => {
  const measure = intelMeasures[table][key];
  return value === null || value === undefined ? 'Not listed' : measure.money ? intelMoney(value) : measure.plain ? String(value) : intelNumber(value)+(measure.unit || '');
};

// Words for a measure: [vehicles key, weapons key, degree, direction]. Degree: 0 a noun, 1 plain, 2 "-er", 3 "-est".
// Direction 1 puts the highest first.
var intelMeasureWords = (() => {
  const out = new Map(), add = (text, entry) => text.split('|').forEach(word => out.set(word, entry));
  add('speed|top speed|max speed|speeds', ['speed', null, 0, 1]); add('fast|quick|speedy|rapid', ['speed', null, 1, 1]);
  add('faster|quicker', ['speed', null, 2, 1]); add('fastest|quickest|speediest', ['speed', null, 3, 1]);
  add('slow', ['speed', null, 1, -1]); add('slower', ['speed', null, 2, -1]); add('slowest', ['speed', null, 3, -1]);
  add('acceleration|accelerate|accelerates|accelerating|accel|pickup speed', ['accel', null, 0, 1]);
  add('accelerates fastest|accelerates the fastest|accelerates quickest|accelerates the quickest|fastest accelerating|quickest accelerating', ['accel', null, 3, 1]);
  add('accelerates slowest|accelerates the slowest|slowest accelerating', ['accel', null, 3, -1]);
  add('handling|handle|handles|cornering|corners|corner|grip|on road handling|road handling', ['road', 'handling', 0, 1]);
  add('off road|offroad|off roading|offroading|off road handling|offroad handling|dirt|in mud|mud|rough terrain|off roader|off roaders', ['dirt', null, 0, 1]);
  add('strength|durability|toughness', ['strength', 'damage', 0, 1]); add('strong|tough|durable|sturdy', ['strength', 'damage', 1, 1]);
  add('stronger|tougher', ['strength', 'damage', 2, 1]); add('strongest|toughest|most durable|sturdiest', ['strength', 'damage', 3, 1]);
  add('weak', ['strength', 'damage', 1, -1]); add('weaker', ['strength', 'damage', 2, -1]); add('weakest', ['strength', 'damage', 3, -1]);
  add('price|prices|cost|costs|priced|how much|how much is|how much are|how much does', ['price', 'price', 0, -1]);
  add('registration fee|registration cost|cost to register', ['price', null, 0, -1]);
  add('expensive|pricey|pricy|dear|costly', ['price', 'price', 1, 1]); add('more expensive|pricier|dearer', ['price', 'price', 2, 1]); add('most expensive|priciest|dearest|costliest', ['price', 'price', 3, 1]);
  add('cheap|affordable|budget|inexpensive|low cost', ['price', 'price', 1, -1]); add('cheaper|less expensive', ['price', 'price', 2, -1]); add('cheapest|least expensive|lowest priced', ['price', 'price', 3, -1]);
  add('heavy', ['mass', null, 1, 1]); add('heavier', ['mass', null, 2, 1]); add('heaviest', ['mass', null, 3, 1]);
  add('light|lightweight', ['mass', null, 1, -1]); add('lighter', ['mass', null, 2, -1]); add('lightest', ['mass', null, 3, -1]); add('weight|weigh|weighs|mass', ['mass', null, 0, 1]);
  add('old', ['year', null, 1, -1]); add('older', ['year', null, 2, -1]); add('oldest', ['year', null, 3, -1]); add('newer', ['year', null, 2, 1]); add('newest', ['year', null, 3, 1]); add('model year|what year|which year', ['year', null, 0, 1]);
  add('seats|seat|seating|passengers|passenger seats|how many people|people fit', ['seats', null, 0, 1]);
  add('sell for|sells for|selling price|resale|resale value|sell price|worth', ['sell', null, 0, 1]);
  add('damage|stopping power|firepower|fire power|dmg|hit the hardest|hits the hardest|hits hardest|power', [null, 'damage', 0, 1]); add('powerful|hard hitting|deadly', [null, 'damage', 1, 1]); add('more powerful|deadlier', [null, 'damage', 2, 1]);
  add('most powerful|hardest hitting|deadliest', [null, 'damage', 3, 1]);
  add('accuracy|precision', [null, 'accuracy', 0, 1]); add('accurate|precise', [null, 'accuracy', 1, 1]); add('more accurate', [null, 'accuracy', 2, 1]); add('most accurate|most precise', [null, 'accuracy', 3, 1]); add('least accurate', [null, 'accuracy', 3, -1]);
  add('range|reach', [null, 'range', 0, 1]); add('long range|long distance', [null, 'range', 1, 1]);
  add('ammo|mag|clip|mag size|magazine size|clip size|magazine capacity|ammo capacity|capacity|rounds|bullets|magazine', [null, 'ammo', 0, 1]);
  return out;
})();
// "best" on its own means the source's overall rating; beside a measure it only gives the direction.
var intelBestWords = new Map([...'best|top|greatest|highest rated|top rated|strongest overall'.split('|').map(w => [w, [3, 1]]), ...'good|great|decent|nice|solid|highly rated|rated|rating|ratings|overall'.split('|').map(w => [w, [1, 1]]), ['better', [2, 1]], ['worse', [2, -1]], ['worst', [3, -1]], ['bad', [1, -1]]]);
var intelHigh = new Set('most|highest|biggest|largest|max|maximum|longest|high|higher|more|big|bigger|large|long|longer'.split('|')), intelLow = new Set('least|lowest|smallest|minimum|shortest|low|lower|poorest|poor|less|small'.split('|'));
// Asked for, and in no table: better to say so than to rank by something else.
var intelNoData = [
  [/\b(mph|kph|km h|kmh|miles per hour|kilomet\w+ per hour)\b/, 'a top speed in miles or kilometres per hour', 'speed'],
  [/\b(0 60|0 to 60|0 100|0 to 100|zero to sixty|quarter mile time|lap times?)\b/, 'timed runs', 'accel'],
  [/\b(fuel|mpg|economy|mileage|tank size|petrol use|gas use)\b/, 'fuel use', null],
  [/\b(horsepower|horse power|bhp|hp|torque|engine size|top gear)\b/, 'engine power', 'speed'],
  [/\b(fire rate|rate of fire|rpm|dps|reload|recoil|time to kill|ttk|headshot)\b/, 'fire rate, reload time or recoil', 'damage'],
];

// ---------------------------------------------------------------- kinds of vehicle and weapon

var intelCarClasses = ['Coupes', 'Sedans', 'Muscle', 'Sports', 'Super', 'SUVs', 'Off-Road'];
var intelGunClasses = ['Handguns', 'SMG', 'Shotguns', 'Assault Rifles', 'Sniper Rifles', 'Tactical Rifles', 'LMG', 'Launchers'];
var intelKinds = (() => {
  const out = new Map();
  const add = (words, table, label, test, read = '') => { const kind = {table, label, test, read}; words.split('|').forEach(word => out.set(word, kind)); };
  const cls = (...names) => row => names.some(name => row.cls === name || row.cls.startsWith(name+','));
  const style = (...names) => row => names.includes(row.style);
  add('car|cars|whip|whips|automobile', 'vehicles', 'cars', row => intelCarClasses.includes(row.cls) && row.style !== 'Quad Bike', 'Cars here are coupes, sedans, muscle, sports, super, SUVs and off-roaders.');
  add('vehicle|vehicles|ride|rides', 'vehicles', 'vehicles', () => true);
  add('supercar|supercars|super car|super cars|super|hypercar|hypercars|hyper car', 'vehicles', 'super cars', cls('Super'));
  add('sports car|sports cars|sport car|sport cars|sports', 'vehicles', 'sports cars', cls('Sports'));
  add('muscle car|muscle cars|muscle', 'vehicles', 'muscle cars', cls('Muscle')); add('coupe|coupes', 'vehicles', 'coupes', cls('Coupes'));
  add('sedan|sedans|saloon|saloons', 'vehicles', 'sedans', cls('Sedans')); add('suv|suvs', 'vehicles', 'SUVs', cls('SUVs'));
  add('pickup|pickups|pick up truck|pick up trucks|pickup truck|pickup trucks|pick ups', 'vehicles', 'pickups', cls('Pickups'));
  add('truck|trucks', 'vehicles', 'pickups', cls('Pickups'), 'I read “truck” as a pickup.');
  add('lorry|lorries|big rig|big rigs|semi|semis|semi truck|semi trucks|commercial vehicles|commercial trucks', 'vehicles', 'commercial trucks', cls('Commercial'));
  add('van|vans', 'vehicles', 'vans', cls('Vans')); add('minivan|minivans', 'vehicles', 'minivans', style('Minivan'));
  add('motorbike|motorbikes|motorcycle|motorcycles|bike|bikes|motor bike|motor bikes', 'vehicles', 'motorcycles', row => row.cls.startsWith('Motorcycles'));
  add('dirt bike|dirt bikes|dirtbike|dirtbikes|motocross bike|motocross bikes', 'vehicles', 'dirt bikes', style('Dirt Bike')); add('chopper bike|choppers|chopper', 'vehicles', 'choppers', style('Chopper'));
  add('scooter|scooters|moped|mopeds', 'vehicles', 'scooters', style('Scooter')); add('superbike|superbikes|super bike|super bikes', 'vehicles', 'superbikes', style('Superbike'));
  add('sports bike|sports bikes|sport bike|sport bikes', 'vehicles', 'sports bikes', style('Sports Bike')); add('quad|quads|quad bike|quad bikes|atv|atvs', 'vehicles', 'quad bikes', style('Quad Bike'));
  add('bicycle|bicycles|push bike|push bikes|pushbike|cycle|cycles|bmx', 'vehicles', 'bicycles', cls('Cycles'));
  add('boat|boats|watercraft', 'vehicles', 'boats', row => row.cls.startsWith('Boats')); add('speedboat|speedboats|speed boat|speed boats', 'vehicles', 'speedboats', style('Speedboat', 'Powerboat'));
  add('yacht|yachts', 'vehicles', 'yachts', style('Yacht')); add('jet ski|jet skis|jetski|jetskis', 'vehicles', 'jet skis', style('Personal Watercraft')); add('airboat|airboats', 'vehicles', 'airboats', row => /Airboat/.test(row.name));
  add('plane|planes|aeroplane|aeroplanes|airplane|airplanes|aircraft', 'vehicles', 'planes', row => row.cls.startsWith('Planes')); add('jet|jets|private jet|private jets', 'vehicles', 'jets', style('Jet'));
  add('helicopter|helicopters|heli|helis|helicopter|whirlybird', 'vehicles', 'helicopters', row => row.cls.startsWith('Helicopters'));
  add('convertible|convertibles|cabriolet|soft top', 'vehicles', 'convertibles', style('Convertible')); add('luxury car|luxury cars|luxury vehicles|luxury', 'vehicles', 'luxury vehicles', style('Luxury'));
  add('station wagon|station wagons|wagon|wagons|estate car|estate cars', 'vehicles', 'station wagons', style('Station Wagon')); add('motorhome|motorhomes|camper|campers|camper van|rv|rvs', 'vehicles', 'motorhomes', style('Motorhome'));
  add('compact|compacts|compact car|compact cars|hatchback|hatchbacks', 'vehicles', 'compacts', style('Compact'));
  add('emergency vehicle|emergency vehicles', 'vehicles', 'emergency vehicles', row => /Emergency/.test(row.cls));
  add('police car|police cars|cop car|cop cars|police vehicle|police vehicles|police cruiser|police cruisers', 'vehicles', 'police vehicles', row => /Emergency/.test(row.cls) && /police|sheriff|patrol|interceptor|trooper/i.test(row.name+' '+(row.real || '')) && !/^(Boats|Helicopters)/.test(row.cls)); add('military vehicle|military vehicles|army vehicles', 'vehicles', 'military vehicles', row => /Military/.test(row.cls));
  add('weapon|weapons', 'weapons', 'weapons', () => true); add('gun|guns|firearm|firearms', 'weapons', 'guns', cls(...intelGunClasses));
  add('pistol|pistols|handgun|handguns|hand gun|hand guns|sidearm|sidearms', 'weapons', 'handguns', cls('Handguns'));
  add('revolver|revolvers', 'weapons', 'handguns', cls('Handguns'), 'I read “revolver” as a handgun, so these are all the handguns.');
  add('smg|smgs|submachine gun|submachine guns|sub machine gun|sub machine guns|machine pistol', 'weapons', 'SMGs', cls('SMG'));
  add('shotgun|shotguns|shotty|shottys', 'weapons', 'shotguns', cls('Shotguns')); add('assault rifle|assault rifles|ar|ars|assault weapon', 'weapons', 'assault rifles', cls('Assault Rifles'));
  add('sniper|snipers|sniper rifle|sniper rifles', 'weapons', 'sniper rifles', cls('Sniper Rifles')); add('tactical rifle|tactical rifles|marksman rifle|marksman rifles|dmr', 'weapons', 'tactical rifles', cls('Tactical Rifles'));
  add('rifle|rifles', 'weapons', 'rifles', cls('Assault Rifles', 'Sniper Rifles', 'Tactical Rifles'), 'Rifles here are assault, sniper and tactical rifles.');
  add('lmg|lmgs|machine gun|machine guns|light machine gun|light machine guns|heavy machine gun', 'weapons', 'light machine guns', cls('LMG'));
  add('launcher|launchers|rocket launcher|rocket launchers|grenade launcher|grenade launchers|rpg|rpgs|bazooka', 'weapons', 'launchers', cls('Launchers'));
  add('melee|melee weapon|melee weapons|knife|knives|blade|blades', 'weapons', 'melee weapons', cls('Melee')); add('throwable|throwables|grenade|grenades|explosive|explosives|thrown weapons', 'weapons', 'throwables', cls('Throwable'));
  return out;
})();
var intelDrives = new Map([...'awd|all wheel drive|4wd|four wheel drive|4x4|4x4s|4 wheel drive'.split('|').map(w => [w, 'AWD']), ...'rwd|rear wheel drive'.split('|').map(w => [w, 'RWD']), ...'fwd|front wheel drive'.split('|').map(w => [w, 'FWD'])]);

// ---------------------------------------------------------------- places and pins

var intelCollectLayers = ['Hidden packages', 'Collectible cards', 'Cocaine flamingos', 'Magazines, books and comics', 'WAiNK scans', 'Ahol Street Art', '1010 murals', 'Unique playlists', 'Book swaps'], intelCollectTypes = ['Luxury Watch', 'Doubloon'];
// Player's words for what the map calls something else: [words, pin types, layers, name in an answer].
var intelPinWords = [
  ['pawnbroker|pawnbrokers|pawn counter', ['Pawn shop'], [], 'pawnbrokers'],
  ['pay n spray|pay and spray|paynspray|pay n sprays|pay and sprays|respray|respray shop|spray shop|paint shop|respray my car|spray my car|paint my car', ["Pay 'n' Spray"], [], 'Pay ’n’ Spray shops'],
  ['ammu nation|ammunation|ammu nations|ammunations|gun shop|gun shops|gun store|gun stores|weapon shop|weapon shops|weapons shop|weapon store|weapons store|buy guns|buy a gun|buy weapons|buy a weapon|buy ammo|sells guns', ['Ammu-Nation'], [], 'Ammu-Nation shops'],
  ['clothes shop|clothes shops|clothing shop|clothing shops|clothes store|clothes stores|clothing store|clothing stores|clothes|clothing|buy clothes|new outfit|outfits', ['Clothes shop'], [], 'clothes shops'],
  ['change clothes|change my clothes|change outfit|change my outfit|change outfits|get changed', ['Clothes shop', 'Safehouse'], [], 'places to change clothes'],
  ['hair salon|hair salons|salon|salons|barber|barbers|barber shop|barber shops|barbershop|haircut|haircuts|hairdresser|hairdressers|hair cut|get a haircut|get a hair cut|cut my hair|change my hair|change hair', ['Hair salon'], [], 'hair salons'],
  ['tattoo|tattoos|tattoo shop|tattoo shops|tattoo parlour|tattoo parlours|tattoo parlor|tattoo parlors|tattoo studio|tattoo place|get a tattoo', ['Tattoo parlour'], [], 'tattoo parlours'],
  ['gas station|gas stations|petrol station|petrol stations|filling station|garage for petrol|gas|petrol|fill up|refuel', ['Gas station'], [], 'gas stations'],
  ['ev charger|ev chargers|charger|chargers|charging station|charging stations|charging point|charging points|charge my car', ['EV charger'], [], 'EV chargers'],
  ['atm|atms|cash machine|cash machines|cashpoint|cashpoints|deposit cash|deposit money|deposit my money|bank my cash', ['ATM'], [], 'ATMs'],
  ['towable atm|towable atms', ['Towable ATM'], [], 'towable ATMs'],
  ['hospital|hospitals|er|emergency room', ['Hospital'], [], 'hospitals'], ['police station|police stations|cop shop|police department|police stations', ['Police station'], [], 'police stations'], ['fire station|fire stations|fire house', ['Fire station'], [], 'fire stations'],
  ['bank|banks', ['Bank'], [], 'banks'], ['convenience store|convenience stores|corner shop|corner shops|corner store|grocery store|grocery stores|24 7', ['Convenience store'], [], 'convenience stores'], ['liquor store|liquor stores|off licence|off license|bottle shop', ['Liquor store'], [], 'liquor stores'],
  ['stores to stick up|stick ups|stick up|stores to rob|shops to rob|rob a store|rob stores|rob a shop|rob shops|store robberies|store robbery|holdups|hold ups', [], ['Stores to stick up'], 'stores to stick up'],
  ['electronics|electronics shop|electronics store|electronics stores|electronics shops', ['Electronics'], [], 'electronics shops'], ['phone store|phone shop|phone stores', ['Phone Store'], [], 'phone stores'],
  ['airport|airports', ['Airport'], [], 'airports'], ['helipad|helipads|heliport', ['Helipad', 'helipad'], [], 'helipads'], ['marina|marinas', ['Marina'], [], 'marinas'], ['ferry|ferries', ['Ferry'], [], 'ferries'],
  ['bus stop|bus stops|bus', ['Bus stop', 'Bus Stop'], [], 'bus stops'], ['station|stations|train station|train stations|metro|metro station|metro stations|subway', ['Station'], [], 'stations'],
  ['golf|golf course|golf courses|play golf', ['Golf'], [], 'golf courses'], ['mini golf|minigolf|crazy golf', ['Mini golf'], [], 'mini golf courses'], ['gym|gyms|work out|workout|lift weights', ['Gym'], [], 'gyms'], ['cinema|cinemas|movie theater|movie theatre', ['Cinema'], [], 'cinemas'],
  ['bar|bars|pub|pubs|get a drink', ['Bar'], [], 'bars'], ['nightclub|nightclubs|night club|night clubs|club|clubs', ['Nightclub'], [], 'nightclubs'], ['cafe|cafes|coffee|coffee shop|coffee shops|takeout|takeaway|take out|fast food', ['Café and takeout', 'Cafe Takeout'], [], 'cafés and takeouts'],
  ['street food|food stand|food stands|food truck|food trucks|hot dog|hot dogs|hot dog stand', ['Street food'], [], 'street food stands'], ['food|restaurant|restaurants|somewhere to eat|place to eat|places to eat|eat|get food|diner|diners', ['Food and drink', 'Café and takeout', 'Cafe Takeout', 'Street food'], [], 'places to eat'],
  ['fence|fences', ['Fence'], [], 'fences'], ['pawn shop|pawn shops|pawnshop|pawnshops|pawn store|pawn stores', ['Pawn shop'], ["Smash 'n' Grabs"], 'pawn shops and jewelry stores'], ['payday loan|payday loans|payday lender|payday lenders', [], ['Payday loans'], 'payday loans'], ['smash n grab|smash n grabs|smash and grab|smash and grabs', [], ["Smash 'n' Grabs"], 'smash ’n’ grabs'],
  ['mod shop|mod shops|mod garage|car mod shop|custom shop|customs|tuning shop|upgrade my car|upgrade a car|mod my car|modify my car|modify cars|customise my car|customize my car|customise cars|customize cars', ['Mod shop'], [], 'mod shops'],
  ['car wash|car washes|wash my car', ['Car wash'], [], 'car washes'], ['car dealership|car dealerships|car dealer|car dealers|dealership|dealerships|showroom|buy a car|buy cars', ['Car Dealership'], [], 'car dealerships'], ['vehicle rental|vehicle rentals|rent a car|car rental|car hire|hire a car|rentals', ['Vehicle rental'], [], 'vehicle rentals'],
  ['parking garage|parking garages|car park|car parks|multi storey', ['Parking Garage'], [], 'parking garages'], ['garage|garages', ['Garage'], [], 'garages'], ['car meet|car meets', ['Car Meet'], [], 'car meets'],
  ['safehouse|safehouses|safe house|safe houses', ['Safehouse'], [], 'safehouses'], ['hotel|hotels|motel|motels', [], ['Hotels'], 'hotels'], ['shoe shop|shoe shops|shoes|shoe store|shoe stores|trainers|sneakers', ['Shoe shop'], [], 'shoe shops'], ['comic shop|comic shops|comics shop|comic book store', ['Comics'], [], 'comic shops'],
  ['hidden package|hidden packages|packages', ['Hidden package'], [], 'hidden packages'], ['easter egg|easter eggs|easteregg|eastereggs|references', [], ['Easter eggs'], 'Easter eggs'], ['treasure|treasures|treasure chest|treasure chests|buried treasure', ['Treasure'], [], 'treasures'],
  ['safe|safes|safes to crack', ['Safe'], [], 'safes'], ['meteorite|meteorites|meteor|meteors', ['Meteorite'], [], 'meteorites'], ['collectible card|collectible cards|collectable card|collectable cards|trading card|trading cards|card|cards', [], ['Collectible cards'], 'collectible cards'],
  ['cocaine flamingo|cocaine flamingos|flamingo|flamingos|flamingoes|cocaine flamingoes|pink flamingos', [], ['Cocaine flamingos'], 'cocaine flamingos'], ['magazines|books|comics|comic books|reading material|magazines books and comics', [], ['Magazines, books and comics'], 'magazines, books and comics'], ['style magazine|style magazines', ['Style Magazine'], [], 'style magazines'],
  ['book swap|book swaps', ['Book swap'], [], 'book swaps'], ['waink|waink scan|waink scans|wainks', [], ['WAiNK scans'], 'WAiNK scans'], ['sculpture|sculptures|waink sculpture|waink sculptures|statues', ['WAiNK sculpture'], [], 'WAiNK sculptures'],
  ['street art|ahol|ahol street art|graffiti', [], ['Ahol Street Art'], 'Ahol street art'], ['mural|murals|1010 mural|1010 murals', [], ['1010 murals'], '1010 murals'], ['playlist|playlists|unique playlist|unique playlists', [], ['Unique playlists'], 'unique playlists'],
  ['message in a bottle|messages in a bottle|bottle message|bottle messages|messages in bottles', [], ['Messages in a bottle'], 'messages in a bottle'], ['luxury watch|luxury watches|watch|watches', ['Luxury Watch'], [], 'luxury watches'], ['doubloon|doubloons|gold coins', ['Doubloon'], [], 'doubloons'],
  ['loot box|loot boxes|yellow loot box|yellow loot boxes', ['Yellow Loot Box'], [], 'yellow loot boxes'], ['scoop container|scoop containers', ['Scoop Container'], [], 'Scoop containers'], ['clothing pickup|clothing pickups|clothes pickups', ['Clothing Pickups'], [], 'clothing pickups'],
  ['shipwreck|shipwrecks|ship wreck|ship wrecks|wrecks', ['Shipwreck'], [], 'shipwrecks'], ['underwater discovery|underwater discoveries', [], ['Underwater discoveries'], 'underwater discoveries'],
  ['weapon pickup|weapon pickups|free weapons|free guns|weapon spawns|weapon locations|gun locations', ['Weapon pickup', 'Unique Weapon'], [], 'weapon pickups'], ['unique weapon|unique weapons|legendary weapon|legendary weapons|special weapons', ['Unique Weapon'], [], 'unique weapons'], ['body armor|body armour|armor|armour|armour spawns', ['Armor Spawn'], [], 'armour'],
  ['standout|standouts|standout vehicle|standout vehicles|standout car|standout cars|rare cars|rare vehicles', [], ['Standout vehicles'], 'standout vehicles'], ['wyman car|wyman cars|wymans cars|cars for wyman|wyman wrecks', ['Wyman Car'], [], 'cars for Wyman'],
  ['race|races|street race|street races', ['Race'], [], 'races'], ['drone race|drone races|drone time trial|drone time trials|drone trials|drones', ['Drone race'], [], 'drone time trials'], ['stunt jump|stunt jumps|stunts|jumps|ramps', ['Stunt jump'], [], 'stunt jumps'],
  ['base jump|base jumps|base jumping', ['BASE jump'], [], 'BASE jumps'], ['parachute jump|parachute jumps|parachuting|skydiving|skydive', ['Parachuting'], [], 'parachute jumps'], ['knife flight|knife flights', ['Knife flight'], [], 'knife flights'], ['under the bridge|under bridge flights|bridges to fly under|under the bridges', ['Under the bridge'], [], 'bridges to fly under'],
  ['basketball|basketball hoop|basketball hoops|hoops|basketball court|basketball courts', ['Basketball hoop'], [], 'basketball hoops'], ['fishing|fishing spot|fishing spots|go fishing|places to fish|fish', ['Fishing spot'], [], 'fishing spots'], ['hunting|hunting spots|hunting grounds|go hunting|hunt', ['Hunting'], [], 'hunting grounds'],
  ['shooting range|shooting ranges|gun range|gun ranges|firing range', ['Shooting range'], [], 'shooting ranges'], ['arcade|arcades|arcade games|arcade game|arcade machine|arcade machines|video games', ['Arcade'], [], 'arcades'], ['pool|pool table|pool tables|play pool', ['Pool'], [], 'pool tables'],
  ['meditation|meditation spot|meditation spots|meditate', ['Meditation spot'], [], 'meditation spots'], ['vice city portal|vice city portals|portal|portals', ['Vice City Portal'], [], 'Vice City portals'], ['kitty litter lab|kitty litter labs|drug labs', ['Kitty Litter Lab'], [], 'Kitty Litter labs'],
  ['gang operation|gang operations|gang compound|gang compounds|gang hideout|gang hideouts', [], ['Gang operations'], 'gang operations'], ['random event|random events|random encounter|random encounters', [], ['Random events'], 'random events'],
  ['landmark|landmarks|sights', ['Landmark'], [], 'landmarks'], ['vault|vaults|bank vaults', [], ['Banks and vaults'], 'banks and vaults'], ['shop|shops|store|stores', [], ['Shops and services'], 'shops and services'],
  ['collectible|collectibles|collectable|collectables|things to collect|stuff to collect', intelCollectTypes, intelCollectLayers, 'collectibles'],
  ['secret|secrets|hidden thing|hidden things|hidden stuff|hidden items|hidden item|hidden', ['Treasure', 'Hidden package'], ['Easter eggs', 'Underwater discoveries'], 'hidden things'],
];
var intelService = new Set(['Shops and services', 'Food, bars and clubs', 'Police, hospitals and government', 'Transport', 'Fences and Pay n Spray', 'Banks and vaults', 'Hotels', 'Safehouses', 'Leisure and sport']);

// ---------------------------------------------------------------- the index, built once on the first question

var intelIndexMade = null;
function intelIndex() {
  if (intelIndexMade) return intelIndexMade;
  const names = new Map(), words = new Map(), makes = new Map(), real = new Map(), realWords = new Set(), people = new Map(), guides = new Map(), fieldMissions = new Map();
  const addName = (phrase, entry, weight) => {
    if (phrase.length < 2 || /^\d{1,3}$/.test(phrase)) return;
    if (!names.has(phrase)) names.set(phrase, []);
    const list = names.get(phrase), had = list.find(other => other.row === entry.row);
    if (!had) list.push({...entry, weight}); else had.weight = Math.max(had.weight, weight);
  };
  const addWords = (phrase, tag) => phrase.split(' ').forEach(word => { if (!words.has(word)) words.set(word, new Set()); words.get(word).add(tag); });
  for (const row of intelData.vehicles) { const five = [row.speed, row.accel, row.road, row.dirt, row.strength]; row.mean = five.includes(null) || five.includes(undefined) ? null : Math.round(five.reduce((sum, value) => sum + value, 0) * 2) / 10; }
  for (const table of ['vehicles', 'weapons']) for (const row of intelData[table]) {
    const full = normalise(row.name), make = normalise(row.make || ''), entry = {table, row}, plain = row.base ? 0 : 3;
    const model = make && full.startsWith(make+' ') ? full.slice(make.length + 1) : full, year = model.match(/^(.+) (\d\d)$/);
    addName(full, entry, 10 + plain); addName(model, entry, 5 + plain); addWords(full, table);
    addName(model.replace(/(\w) (?=\d)/g, '$1'), entry, 5 + plain); addName(model.replaceAll(' ', ''), entry, 5 + plain);
    if (year) { addName(year[1], entry, 4 + plain); addName(make+' '+year[1], entry, 6 + plain); addName(year[2]+' '+full.replace(/ \d\d$/, ''), entry, 9 + plain); addName(year[2]+' '+year[1], entry, 5 + plain); }
    if (model.startsWith('the ')) addName(model.slice(4), entry, 5 + plain);
    if (row.base) { // "Banshee" also finds the DriveShaft Banshee, after the Banshee itself
      const base = normalise(row.base).replace(/ \d\d$/, ''); if (full.endsWith(base)) addName(base, entry, 2);
    }
    if (make) { if (!makes.has(make)) makes.set(make, {label:row.make, tables:new Set()}); makes.get(make).tables.add(table); addWords(make, table); }
    if (row.real) for (const part of normalise(row.real).split(' ')) realWords.add(part);
    if (row.real) real.set(row, ' '+normalise(row.real)+' ');
  }
  for (const item of missions) if (item.guide) { guides.set(normalise(item.title), item.guide); fieldMissions.set(normalise(item.title), item); }
  const seen = new Set();
  const addMission = (row, guide) => {
    const name = normalise(row.name), entry = {table:'missions', row:{...row, chapter:row.chapter ?? 0, guide}};
    seen.add(name); addName(name, entry, 10); addWords(name, 'missions'); if (name.startsWith('the ')) addName(name.slice(4), entry, 9);
    for (const person of [row.giver, row.lead, row.cast].filter(Boolean).join(', ').replace(/[“”"]/g, '').split(/, /)) for (const word of normalise(person).split(' ')) people.set(word, (people.get(word) || 0) + 1);
    return entry.row;
  };
  const allMissions = intelData.missions.map(row => addMission(row, guides.get(normalise(row.name)) || ''));
  for (const item of missions) if (!seen.has(normalise(item.title))) {
    const facts = missionEvidence[item.source] || {};
    addMission({id:'library:'+item.id, name:item.title, chapter:item.chapter, number:null, type:null, giver:facts.giver || null, lead:facts.character || null, cast:null, reward:facts.reward || null, extra:true}, item.guide || '');
  }
  for (const row of trophyArchive) { addName(normalise(row.title), {table:'trophies', row}, 10); addWords(normalise(row.title), 'trophies'); }
  const pinWords = new Map(), places = new Map();
  const types = new Map(), layers = new Set(), districts = new Map();
  for (const row of discoveryRecords().rows) {
    types.set(row.type, discoveryLayer(row)); layers.add(discoveryLayer(row));
    if (row.district) { const d = districts.get(row.district) || [0, 0, 0]; districts.set(row.district, [d[0] + row.x, d[1] + row.y, d[2] + 1]); }
    for (const part of (row.area || '').split(',')) { const name = part.trim(), key = normalise(name); if (key && !/^(leonida|prison)$/.test(key) && !places.has(key)) places.set(key, {label:name, area:name}); }
  }
  for (const [name, [x, y, n]] of districts) places.set(normalise(name), {label:name, district:name, x:x / n, y:y / n});
  for (const row of discoveryRecords().rows) if (row.type === 'City / Town' && !places.has(normalise(row.name))) places.set(normalise(row.name), {label:row.name, x:row.x, y:row.y, anchorId:row.id, point:true});
  for (const word of ['beach', 'the beach', 'beaches']) places.set(word, {...places.get('vice beach'), read:'I read “the beach” as Vice Beach.'});
  for (const [from, to] of [['gellhorn', 'port gellhorn'], ['vice', 'vice city'], ['the city', 'vice city'], ['south beach', '']]) if (to && places.has(to)) places.set(from, places.get(to));
  for (const name of ['the keys', 'leonida keys', 'the leonida keys']) places.set(name, {label:'the Leonida Keys', x:430, y:700, south:645, also:true}); // everything on the map south of the mainland
  const home = discoveryRecords().rows.find(row => row.id === 'safehouse-001');
  if (home) for (const name of ['jasons house', 'jasons place', 'the first house', 'the first safehouse', 'first house', 'starting house', 'the starting house']) places.set(name, {label:'Jason’s house', x:home.x, y:home.y, anchorId:home.id, point:true, also:true});
  const addPin = (phrase, pin) => { if (phrase && !pinWords.has(phrase)) pinWords.set(phrase, pin); };
  for (const [phrases, t, l, label] of intelPinWords) for (const phrase of phrases.split('|')) addPin(phrase, {types:t, layers:l, label});
  for (const [type, layer] of types) if (!['Named place', 'City / Town'].includes(type)) {
    const name = normalise(type), pin = {types:[type], layers:[], label:type, layer}; addPin(name, pin); addPin(name+'s', pin);
  }
  const phrases = new Set([...intelMeasureWords.keys(), ...intelBestWords.keys(), ...intelKinds.keys(), ...intelDrives.keys(), ...makes.keys(), ...pinWords.keys(), ...places.keys()]);
  const vocabulary = new Set(intelStop); for (const phrase of phrases) for (const word of phrase.split(' ')) vocabulary.add(word);
  for (const word of [...words.keys(), ...people.keys(), ...intelCues, ...intelHigh, ...intelLow]) vocabulary.add(word);
  for (const word of realWords) if (word.length > 3) vocabulary.add(word);
  // Words of clothing, people, stations and named places are spelt as meant: "jacket" is not a slip for another word.
  const spelt = new Set(); for (const name of [...styleItems.concat(meowStyleItems).map(styleTitle), ...leonidaPeople.map(person => person.name), ...intelShelf().map(item => item.title), ...discoveryRecords().rows.map(row => row.name)]) for (const word of normalise(name).split(' ')) if (word.length > 4) spelt.add(word);
  for (const text of [...gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI').map(row => row[1]), ...storyCodes.map(code => code[0]), ...library.map(item => item.title), ...intelSame.flat(), ...intelWeak]) for (const word of normalise(text).split(' ')) if (word.length > 4) spelt.add(word);
  const sets = [...new Set(intelData.vehicles.map(row => row.set).filter(Boolean))].map(label => ({label, key:normalise(label)})).sort((a, b) => b.key.length - a.key.length);
  return intelIndexMade = {sets, spelt, names, words, makes, real, realWords, people, pinWords, places, vocabulary, missions:allMissions, guides, byId:new Map([...intelData.vehicles, ...intelData.weapons].map(row => [row.id, row]))};
}
var intelShelf = () => library.filter(item => item.type === 'station' || item.type === 'guide' && !item.missionId);
var intelTableOf = row => 'damage' in row ? 'weapons' : 'vehicles';
var intelAllowed = row => { const base = gtaBaseById.get(row.id); return !base || gtaBaseVisible(base); };
// A mission may be named when the story setting lets its chapter through. Before the player has chosen, that is the
// chapter the Guides app opens with.
var intelMissionOk = row => storyAllows(row.chapter) || !storyChosen() && row.chapter <= state.chapter;
// Free text from a guide. storyTextOk() is the rule; before a choice it would refuse Chapter 1 too, so the same test is
// made here against everything after Chapter 1.
// Titles are written every way ("That's Where The Money Is"), so those of three words or more are also compared as plain
// words, without capitals or full stops. So are the tools and services that later chapters hand out.
var intelLaterKept = new Map();
function intelLaterWords(limit) {
  if (!intelLaterKept.has(limit)) {
    const early = new Set(), late = new Set(Object.entries(storyLaterThings).flatMap(([chapter, names]) => chapter > limit ? names.map(normalise) : []));
    for (const row of gtaBaseRows) if (row[2] === 'en' && row[3] === 'GTA VI' && ['Missions', 'Strangers', 'Side Missions'].includes(row[4])) {
      const chapter = storyRecordChapter(row[0]), title = normalise(row[1].replace(/\s*\(.*\)/, ''));
      if (chapter !== null && title.split(' ').length > 2) (chapter > limit ? late : early).add(title);
    }
    const list = [...late].filter(name => !early.has(name));
    intelLaterKept.set(limit, list.length ? RegExp(' (?:'+list.map(storyEscape).join('|')+')s? ') : /(?!)/);
  }
  return intelLaterKept.get(limit);
}
// What the story does with the two leads is not told ahead of time, even where nothing is named.
var intelAhead = /\b(long time|long while|a while|not|never|no longer|until)\b[^.]{0,40}\b(play|playing|control) (as )?(him|her|jason|lucia)\b|\b(play|playing) as (him|her|jason|lucia) again\b/i;
// "Once that option unlocks in the story": not there yet.
var intelNotYet = /\bonce (that|this|the) (option|service|feature) (is|unlocks|opens|becomes)\b|\b(quite |very )?late (in|into) the (story|game)\b/i;
// For "Show everything" only, whatever the chapter: that there are several endings, what decides them, that the two can split up, and their child.
var intelEnds = /\bendings?\b|\btwo years (later|on)\b|\b(failed escape|no surrender|takes the fall)\b|\bm[eé]ndez['’]?s deal\b|\btom[aá]s\b|\bher (baby )?son\b|\b(their|couple['’]s|lucia( and jason)?['’]s|jason( and lucia)?['’]s|baby) (baby |young |little )?(son|child|kid|baby|boy)\b|(?<!\bradio )\bbreak(s|ing)?[- ]up\b|\b(jason|lucia)\b[^.]*\b(a|her|his) (baby |young |little )?(son|child|baby)\b|\b(couple|jason and lucia|the two|they)\b[^.]{0,40}\bsplit(s|ting)? up\b/i;
var intelEarly = text => !(state.spoilers && intelEnds.test(text)) && !intelLaterWords(storyChosen() ? Math.max(0, storyReach()) : 1).test(' '+normalise(storyPlain(text))+' ') && (storyAllows(5) || !intelAhead.test(storyPlain(text)));
var intelTextOk = text => !state.spoilers || intelEarly(text) && (storyChosen() ? storyTextOk(text) : !storyEndWords.test(text) && !storyLaterPattern(1)?.test(storyPlain(text)) && ![...storyPlain(text).matchAll(storyChapterWord)].some(hit => Math.max(Number(hit[1]), Number(hit[2] || 0)) > 1));

// Words that add nothing to a question, and words that say what kind of question it is.
var intelStop = new Set(('a an the of in on at to for from with within is are was be do does did can could should would i im ive id me my we you your yours it its this that these those there here theres what whats which who whos how where wheres ' +
  'game games gta vi 6 grand theft auto leonida please pls plz tell show give get got list find finding found need looks want wanna looking look search any some one ones have has had and or so just ok okay hey hi hello if go going know ' +
  'about info information stats stat details detail data thing things really actually currently ever all every per by as use using buy buying own available exist exists out then now today like kind type sort sorts types kinds make makes made called named name names u r ur whered gimme lemme dude bro mate').split(' '));
var intelCues = 'missions mission quest quests chapter given gives giver gave walkthrough walkthru guide complete finish beat start playing featuring involving reward rewards pay pays payout money earn missable optional side main mandatory compare versus difference between underwater nearest closest nearby near around cheat cheats trophy trophies achievement achievements platinum police wanted stars based inspired real life than under over below above less seater seaters chapter first second last both them unlock requirement requirements long many count total'.split(' ');

// One letter missing, extra, wrong or swapped; two in a long word.
function intelDistance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before = null, previous = Array.from({length:b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const line = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let cost = Math.min(previous[j] + 1, line[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (before && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2] + 1);
      line.push(cost); if (cost < low) low = cost;
    }
    if (low > limit) return limit + 1;
    before = previous; previous = line;
  }
  return previous[b.length];
}
var intelFixes = new Map();
var intelEnglish = null; // ordinary words, known once the passages are read: "chance" is not a slip for "change"
function intelFix(word) {
  const {vocabulary, spelt} = intelIndex();
  if (vocabulary.has(word) || spelt.has(word) || word.length < 5 || /\d/.test(word)) return word;
  if (!intelFixes.has(word)) {
    let best = [], low = word.length >= 9 ? 3 : 2;
    for (const other of vocabulary) {
      if (other.length < 4 || other[0] !== word[0] && other[1] !== word[0] && other[0] !== word[1]) continue;
      const away = intelDistance(word, other, low - 1 || 1);
      if (away < low) { low = away; best = [other]; } else if (away === low && best.length) best.push(other);
    }
    // Two equally close words of different meaning: leave it alone. A plural beside its singular is one meaning.
    const longer = best.filter(other => other.startsWith(word)); if (longer.length === 1) best = longer; // "fastes" is fastest, not faster
    const stems = new Set(best.map(other => other.replace(/e?s$/, '')));
    intelFixes.set(word, stems.size === 1 && !(intelEnglish?.has(word) && intelStem(best[0]) !== intelStem(word)) ? best[0] : word);
  }
  return intelFixes.get(word);
}

// ---------------------------------------------------------------- reading the question

var intelNumberWords = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10};
var intelAmount = (digits, unit = '') => Number(digits.replace(/,/g, '')) * (/^(k|grand|thousand)/.test(unit) ? 1000 : /^m/.test(unit) ? 1e6 : 1);

function intelRead(question) {
  const read = {said:question, limits:[], seats:null, seatsMin:null, chapter:null, measures:[], best:null, high:false, low:false, kinds:[], drive:'', make:'', set:'', entities:[], than:null, real:'', pins:null, place:null, near:'', left:[], fixed:[], notes:[]};
  let text = ' '+String(question).replace(/<[^>]*>/g, ' ').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ')+' ';
  text=text.replace(/\b(?:can reach|can hit|reaches|achieves|gets) (?:the )?(?=(?:highest|lowest|greatest|top|max) (?:top )?speed\b)/g,'')
    .replace(/\b(?:highest|greatest|maximum) top speed\b/g,'highest speed')
    .replace(/\b(?:based (?:off(?: of)?|upon)|modelled (?:after|on)|modeled (?:after|on)|inspired by)\b/g,'based on')
    .replace(/\b(?:resembles?|resembling|looks? similar to|reminds? (?:me|you) of)\b/g,'looks like')
    .replace(/\b(?:goes|travels|moves|runs|drives) (?:the )?(fastest|slowest)\b/g,'$1')
    .replace(/\bget (?:my|our|your) hands on\b/g,'get')
    .replace(/\b(?:if (?:i am|i'm|we are) looking for|out of all)\b/g,' ')
    .replace(/\b(?:handl(?:e|es|ing)|grip|cornering) (?:the |on |in |over )*(?:dirt|mud|rough terrain|off[- ]road)\b/g,'off road handling')
    .replace(/\b(?:handl(?:e|es|ing)|grip|cornering) (?:on |the )*(?:pavement|asphalt|tarmac|paved roads?)\b/g,'road handling')
    .replace(/\b(cheapest|priciest|most expensive|least expensive) to register\b/g,'$1')
    .replace(/\bin (?:the |your )?(?:car|vehicle|weapon) (?:list|catalogue|catalog|lineup|roster)\b/g,' ')
    .replace(/\b(speed|acceleration|handling|damage|accuracy|range) rating\b/g,'$1');
  const amount = '[$£€]?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k|grand|thousand|m|mil|million)?\\b(?:\\s?(?:dollars|bucks|usd|cash))?(?!\\s?(?:seat|people|passenger))';
  const limit = (pattern, use) => { text = text.replace(RegExp('\\b'+pattern, 'g'), (all, ...found) => use(...found) === false ? all : ' '); };
  const under = '(?:up to|max(?:imum)?(?: of)?|within|no more than|at most|not over|budget(?: of)?|cap(?: of| it at)?|limit(?: of| it to)?)', over = '(?:at least|min(?:imum)?(?: of)?|starting at|upwards of)';
  // A number with no money sign and no measure beside it is a price when it is too big for a rating.
  const take = (op, digits, unit) => {
    const value = intelAmount(digits, unit); if (!Number.isFinite(value)) return false;
    read.limits.push({op, value, big:!!unit || value > 100});
  };
  const years = (low, high) => { read.years = [Number(low), Number(high)]; return ' '; };
  const quantity = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
  const capacity = (pattern, driver = 0) => {
    text = text.replace(new RegExp('\\b'+pattern+'\\b', 'g'), (_, n) => {
      read.seatsMin = (intelNumberWords[n] || Number(n)) + driver;
      return ' seater ';
    });
  };
  capacity('(?:at least|minimum of|room for|space for|enough room for) '+quantity+' (?:seats?|people|occupants?)');
  capacity('(?:seat|fit|carry) (?:at least )?'+quantity+' (?:people|occupants?)');
  capacity('(?:me|myself|the driver) (?:and|plus) '+quantity+' (?:friends?|passengers?|others?)', 1);
  capacity(quantity+'\\s*\\+\\s*seats?');
  text = text.replace(/\b(?:between|from) (19[3-9]\d|20[0-2]\d) (?:and|to|-) (19[3-9]\d|20[0-2]\d)\b(?! ?(?:dollars|bucks))/g, (all, low, high) => years(low, high))
    .replace(/(?:\b(?:from|in|of) (?:the )?)?(?:\b(19[3-9]|20[0-2])0|'?\b([3-9])0)'?s\b/g, (all, long, short) => years((long || '19'+short)+'0', (long || '19'+short)+'9'))
    .replace(/\b(?:from|made in|built in) (19[3-9]\d|20[0-2]\d)\b/g, (all, year) => years(year, year));
  limit('(?:between|from) '+amount+' (?:and|to|-) '+amount, (a, au, b, bu) => { take('min', a, au || (bu && intelAmount(a) < 1000 ? bu : '')); take('max', b, bu); });
  limit(under+' '+amount, (a, unit) => take('max', a, unit)); limit(over+' '+amount, (a, unit) => take('min', a, unit));
  limit('(?:under|below|less than|cheaper than|lower than|beneath) '+amount, (a, unit) => take('below', a, unit));
  limit('(?:over|above|more than|higher than|greater than) '+amount, (a, unit) => take('above', a, unit));
  limit('(?:for|with|i have|ive got|i\'ve got|around|about) ?(?=[$£€]|\\d[\\d,.]*\\s?(?:k|grand|thousand)\\b)'+amount, (a, unit) => take('max', a, unit));
  text = text.replace(/ (?=[$£€])[$£€]\s?(\d[\d,]*)\s?(k|grand)?(?: or less| max| budget)? /g, (all, a, unit) => { take('max', a, unit); return ' '; });
  text = text.replace(/\ball (?:of )?(?:the )?\d+\b/g, ' all ');
  text = text.replace(/\b(?:(\d+)|(one|two|three|four|five|six|seven|eight|ten)) ?-?(?:\+ ?)?(?:seaters?|seats?|person|people|passengers?)\b/g, (all, digit, word) => { read.seats = Number(digit) || intelNumberWords[word]; return ' seater '; });
  text = text.replace(/\b(?:seats|fits|carr(?:y|ies)|holds?) (?:(\d+)|(one|two|three|four|five|six|seven|eight|ten))\b(?: people)?/g, (all, digit, word) => { read.seats = Number(digit) || intelNumberWords[word]; return ' seater '; });
  text = text.replace(/\b(?:chapter|chap|ch) ?\.?(?:([0-9])|(one|two|three|four|five))\b/g, (all, digit, word) => { read.chapter = digit ? Number(digit) : intelNumberWords[word]; return ' '; });
  text = text.replace(/\b(first|second|third|fourth|fifth|final|last|this|current|my) chapter\b/g, (all, word) => { read.chapter = {first:1, second:2, third:3, fourth:4, fifth:5, final:5, last:5}[word] || Math.max(1, storyChapter()); return ' '; });
  text = text.replace(/\b(?:top )?(\d{1,2}) (?=(?:\w+ )?(?:best|worst|most|least|\w{3,}est)\b)/g, (all, digits) => { read.count = Number(digits); return ' '; }).replace(/\btop (\d{1,2})\b/g, (all, digits) => { read.count = Number(digits); return ' best '; });
  read.clean = normalise(text);
  const {names, makes, places, pinWords, vocabulary, realWords} = intelIndex();
  const tokens = read.clean.split(' ').filter(Boolean).slice(0, 40).map(word => { const fixed = intelFix(word); if (fixed !== word) read.fixed.push([word, fixed]); return fixed; });
  read.tokens = tokens; read.text = tokens.join(' ');
  const pinSigns = /\b(near|nearest|closest|nearby|around|where|wheres|find|on the map|in|underwater|how many|locations?)\b/.test(read.text);
  for (let at = 0; at < tokens.length;) {
    let hit = 0;
    for (let size = Math.min(7, tokens.length - at); size > 0 && !hit; size--) {
      const phrase = tokens.slice(at, at + size).join(' ');
      if (size === 1 && intelStop.has(phrase)) { hit = 1; break; }
      const entity = names.get(phrase), measure = intelMeasureWords.get(phrase), kind = intelKinds.get(phrase), pin = pinWords.get(phrase), place = places.get(phrase);
      // A name of several words is a name. A single word is one only when it has no everyday meaning here.
      if (entity && (size > 1 && !kind && !place && !(pin && pin.layers.length + pin.types.length && entity.every(e => e.table !== 'missions'))) ) { read.entities.push({phrase, list:entity, at}); hit = size; break; }
      if (measure || intelBestWords.has(phrase)) {
        // "magazine" and "range" belong to guns; on their own they are something on the map.
        if (measure) read.measures.push({word:phrase, v:measure[0], w:measure[1], degree:measure[2], way:measure[3], at});
        else { const [degree, way] = intelBestWords.get(phrase); read.best = read.best && read.best.degree >= degree ? read.best : {degree, way, at}; }
        hit = size; break;
      }
      if (kind) { read.kinds.push({...kind, phrase, at, pin}); hit = size; break; }
      if (intelDrives.has(phrase)) { read.drive = intelDrives.get(phrase); hit = size; break; }
      if (place && !(pin && !pinSigns)) { if (!read.place) { read.place = place; read.placeAt = at; } else if (!read.place.district && place.district) read.place = {...read.place, inside:place.district}; else if (read.place.district && place.area && !place.district) read.place = {...place, inside:read.place.district}; hit = size; break; }
      if (pin) { read.pins = read.pins && read.pins.label !== pin.label ? read.pins : pin; read.pinAt = at; hit = size; break; }
      if (makes.has(phrase)) { read.make = makes.get(phrase).label; read.makeTables = makes.get(phrase).tables; hit = size; break; }
      if (entity) { read.entities.push({phrase, list:entity, at}); hit = size; break; }
      if (size === 1) {
        if (intelHigh.has(phrase)) { read.high = true; hit = 1; } else if (intelLow.has(phrase)) { read.low = true; hit = 1; }
        else if (/^(nearest|closest)$/.test(phrase)) { read.near = 'me'; hit = 1; } else if (/^(near|nearby|around|close|beside)$/.test(phrase)) { read.near = read.near || 'near'; hit = 1; }
        else if (/^(underwater|undersea|sea|ocean)$/.test(phrase)) { read.underwater = true; hit = 1; } else if (phrase === 'under' && tokens[at + 1] === 'water') { read.underwater = true; hit = 2; }
        else if (phrase === 'seater' || phrase === 'seaters') hit = 1;
      }
    }
    if (!hit) { read.left.push(tokens[at]); hit = 1; }
    at += hit;
  }
  if (/\b(near me|near us|near here|around me|around here|by me|close to me|nearby|closest to me|to me|my location)\b/.test(read.clean)) read.near = 'me';
  if (read.near === 'near' && !read.place) read.near = 'me?';
  // "mustang" is a pistol here and a Ford everywhere else; the real-life reading is tried when the words fit a real name.
  const reals = read.left.length && !/\breal estate\b|\bdive\b/.test(read.clean) && intelReal(tokens, read.left);
  if (reals) {
    const inside = entry => entry.at >= reals.at && entry.at < reals.at + reals.words.length;
    read.real = reals.phrase; read.left = read.left.filter(word => !reals.words.includes(word));
    read.entities = read.entities.filter(entry => !inside(entry)); read.measures = read.measures.filter(entry => !inside(entry)); read.kinds = read.kinds.filter(entry => !inside(entry));
    if (read.best && inside(read.best)) read.best = null;
    if (read.pins && inside({at:read.pinAt})) read.pins = null;
    if (read.place && inside({at:read.placeAt})) read.place = null;
  }
  // A name given in part or out of order: "Andrew Node's Truffade Thrax", "Duke Arms 556".
  const strange = read.left.filter(word => !intelQuestionWords.has(word) && vocabulary.has(word) && !intelCues.includes(word) || /^\d+$/.test(word));
  if (!read.real && strange.length < 5 && strange.some(word => !intelWeak.has(word))) { // "will" is in a boat's name, and in half of all questions
    const about = [...strange, ...normalise(read.make || '').split(' ').filter(Boolean), ...read.entities.flatMap(entity => entity.phrase.split(' '))], hits = [];
    const lone = new Set(about).size === 1 && about[0].length > 3 && !intelRealWeak.has(about[0]) && !read.kinds.length && !read.best && !read.pins && !read.place && !/^(how (do|can|to)|can|who|why)\b|^where (do|can|could|should) (i|you|we|u) \w+$|^where to \w+$/.test(read.clean) && about[0] !== 'save'; // "rhino": one word that only one model has; not "where can i save"
    if ((new Set(about).size > 1 || lone) && about.some(word => !/^\d+$/.test(word))) for (const table of ['vehicles', 'weapons']) for (const row of intelData[table]) {
      const words = normalise(row.name).split(' '); if (about.every(word => words.includes(word))) hits.push({table, row, weight:20 - words.length + (row.base ? 0 : 3)});
    }
    if (hits.length && (!lone || new Set(hits.map(hit => normalise(hit.row.base || hit.row.name.replace(hit.row.make || ' ', '')))).size === 1)) { read.entities = [{phrase:about.join(' '), list:hits, at:0}]; read.left = read.left.filter(word => !strange.includes(word)); read.make = ''; }
  }
  // "Retro standout vehicles": the sets that GTA Base sorts standout vehicles into.
  for (const set of intelIndex().sets) if ((' '+read.text+' ').replace(' '+set.key.replace(/s$/, '')+' ', ' '+set.key+' ').includes(' '+set.key+' ') && (read.pins?.label === 'standout vehicles' || /\bset\b/.test(read.text) || /^(donks|lowriders|hot rods)$/.test(set.key) && !read.entities.length || read.kinds.some(kind => kind.table === 'vehicles' && !set.key.includes(kind.phrase)))) {
    const words = set.key.split(' ').flatMap(word => [word, word.replace(/s$/, '')]); read.set = set.label; read.left = read.left.filter(word => !words.includes(word) && word !== 'set'); read.real = words.some(word => read.real.split(' ').includes(word)) ? '' : read.real;
    if (read.pins?.label === 'standout vehicles') { read.pins = null; read.left = read.left.filter(word => !/^locations?$/.test(word)); }
    if (!read.kinds.length) read.kinds = [{...intelKinds.get('vehicles'), phrase:'vehicles', at:0}];
    read.kinds = read.kinds.filter(kind => !words.includes(kind.phrase)); if (!read.kinds.length) read.kinds = [{...intelKinds.get('vehicles'), phrase:'vehicles', at:0}];
    break;
  }
  read.unsure = read.left.filter(word => !intelQuestionWords.has(word));
  return read;
}
var intelQuestionWords = new Set('compare versus vs difference differences between than mission missions'.split(' '));
// The longest run of words found together in what a record is based on. Words that are only a number or a style are not a name.
var intelRealWeak = new Set('model series class gen generation first second third fourth fifth sixth new design front rear style form variant edition police super sport sports custom concept present turbo short barrel boat bike truck van coupe convertible cabriolet pickup yachts shotgun used popular royal international city miami beach ocean eagle fast bay arms range road king iron bell general bear bird yellow parked drive lines coral sea horizon top gun cat based inspired side double'.split(' '));
function intelReal(tokens, left) {
  const {real, realWords, vocabulary} = intelIndex();
  for (let size = Math.min(4, tokens.length); size > 0; size--) for (let at = 0; at + size <= tokens.length; at++) {
    const words = tokens.slice(at, at + size);
    if (!words.some(word => left.includes(word)) || !words.every(word => realWords.has(word)) || words.every(word => intelRealWeak.has(word) || intelStop.has(word) || word.length < 3 && size === 1 || /^\d{1,2}$/.test(word))) continue;
    if (intelStop.has(words[0]) || intelStop.has(words.at(-1))) continue;
    const phrase = words.join(' '); let count = 0;
    for (const text of real.values()) if (text.includes(' '+phrase+' ')) count++;
    if (count) return {phrase, words, count, at};
  }
  return null;
}

// Match a complete real vehicle description before a short model code can
// be mistaken for a number, rating or another kind of catalogue item.
function intelVehicleInspiration(plain) {
  const request=plain.match(/^(?:is there|does (?:gta vi|the game|it) have|what (?:does|is)|which (?:cars?|vehicles?) (?:look like|resemble|are based on)|what (?:cars?|vehicles?) (?:look like|are based on)|show me|what is the (?:gta |in game )?(?:version|equivalent) of) (?:the |a |an )?(.{4,60}?)(?: called| look like| based on)?(?: in (?:gta(?: vi)?|the game|this game|it|game))?$/);
  if (!request || /\bbased on$/.test(plain)) return null;
  const name=request[1], parts=name.split(' ');
  if (parts.length<2 || parts.length>6 || !parts.some(w=>w.length>=3 && !intelRealWeak.has(w) && !intelStop.has(w)) ||
      !parts.some(w=>/^(?:[a-z]{1,3}|\d+[a-z]*|[a-z]+\d+\w*)$/.test(w))) return null;
  const index=intelIndex();
  if (index.names.has(name) || index.pinWords.has(name) || index.places.has(name)) return null;
  const forms=[name,name.replace(/([a-z])(\d)/g,'$1 $2'),name.replace(/(\b[a-z]{1,3}) (\d)/g,'$1$2')];
  const match=forms.find(f=>intelData.vehicles.some(row=>index.real.get(row)?.includes(' '+f+' ')));
  if (!match || !intelData.vehicles.some(row=>intelAllowed(row) && index.real.get(row)?.includes(' '+match+' '))) return null;
  return intelRankAnswer({table:'vehicles',real:match,sort:{key:'mean',way:1,asked:false},
    filters:[{label:'based on “'+match+'”',test:row=>index.real.get(row)?.includes(' '+match+' ')}]});
}

// ---------------------------------------------------------------- building answers

var intelPhoto = id => { const photo = gtaBaseById.get(id)?.[5]; return photo ? gtaBasePhoto(photo, 'thumb') : ''; };
var intelSource = {vehicles:'Vehicle figures are a community guide’s ratings, not game files.', weapons:'Weapon figures are a community guide’s ratings, not game files.'};
var intelCastClosed = () => ({...intelHiddenAnswer('At this story setting I do not say who is or is not in the game, whoever you ask about.'), cast:true});
var intelStoryLink = {label:'Change story setting', href:'#app/story/setting'}; // dispatch.js brings the control into view
var intelAnswerOf = (intent, fields) => ({intent, known:true, hiddenAll:false, engine:'intel', headline:'', notes:[], items:[], links:[], chips:[], ...fields});
var intelUnknown = (headline, fields = {}) => intelAnswerOf('unknown', {known:false, headline, ...fields});
var intelHiddenAnswer = (headline = 'Your story setting hides the answer to that.') => intelAnswerOf('hidden', {hiddenAll:true, headline, links:[intelStoryLink]});

function intelRecordItem(row, key) {
  const table = intelTableOf(row), measure = key && intelMeasures[table][key];
  const pins = intelRecordPins(row);
  return {id:row.id, title:row.name, table, sub:[row.cls, row.year && row.year > 1900 ? row.year : ''].filter(Boolean).join(' · '), photo:intelPhoto(row.id), href:'#catalog/gtabase/'+row.id,
    value:measure ? intelShow(table, key, row[key]) : '', unit:measure ? (row[key] === null ? '' : measure.short) : '', bar:measure?.max && row[key] !== null ? row[key] / measure.max : null,
    side:key !== 'price' && row.price !== null ? intelMoney(row.price)+(table === 'vehicles' ? ' to register' : '') : '', map:pins.length ? discoveryPinHref(pins[0].id) : ''};
}
// Pins that carry a record's name: standout cars, spawns and weapon pickups.
var intelPinsByName = null;
function intelRecordPins(row) {
  if (!intelPinsByName) {
    intelPinsByName = new Map();
    for (const pin of discoveryRecords().rows) { const key = normalise(pin.name); if (!intelPinsByName.has(key)) intelPinsByName.set(key, []); intelPinsByName.get(key).push(pin); }
  }
  const make = normalise(row.make || ''), full = normalise(row.name), list = intelPinsByName.get(full) || (make && full.startsWith(make+' ') && intelPinsByName.get(full.slice(make.length + 1))) || [];
  return list.filter(pin => /vehicle|weapon/i.test(pin.type) && intelPinOk(pin));
}
var intelPinNames = name => { intelRecordPins({name:'', make:''}); return (intelPinsByName.get(name) || []).filter(intelPinOk); };

// --- vehicles and weapons: ranking and lists

var intelShowroom = () => phoneAppById.has('showroom');
function intelRankAnswer(query) {
  const {table, sort, filters = []} = query, rows = intelData[table], measure = intelMeasures[table][sort.key];
  const notes = [...(query.notes || [])], kind = query.kind;
  let list = rows.filter(row => (!kind || kind.test(row)) && filters.every(filter => filter.test(row)));
  const label = kind?.label || table;
  if (!list.length) {
    const asked = [label, ...filters.map(filter => filter.label)].join(', ');
    const near = rows.filter(row => (!kind || kind.test(row)) && row[sort.key] !== null && filters.every(filter => filter.price || filter.test(row))).sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9)).filter(intelAllowed).slice(0, 3);
    return intelUnknown('I could not find anything that matches: '+asked+'.', {intent:'rank', query, notes:near.length ? ['Closest on record:'] : [], items:[], closest:near.map(row => intelRecordItem(row, 'price'))});
  }
  const hidden = list.filter(row => !intelAllowed(row)).length; list = list.filter(intelAllowed);
  if (!list.length) return intelHiddenAnswer();
  // "cheap" or "fast" beside another measure keeps the cheapest or fastest third of what is asked about.
  for (const extra of query.thirds || []) {
    const values = list.map(row => row[extra.key]).filter(value => value !== null).sort((a, b) => extra.way * (b - a)), edge = values[Math.max(0, Math.ceil(values.length / 3) - 1)];
    if (edge === undefined) continue;
    list = list.filter(row => row[extra.key] !== null && extra.way * (row[extra.key] - edge) >= 0);
    notes.push('“'+extra.word+'” here means '+(extra.way < 0 ? 'up to ' : 'at least ')+intelShow(table, extra.key, edge)+(intelMeasures[table][extra.key].money ? '' : ' for '+intelMeasures[table][extra.key].short)+', a third of them.');
  }
  const rated = list.filter(row => row[sort.key] !== null);
  if (!rated.length && sort.asked) return intelUnknown('The records have no '+measure.short+(measure.money ? '' : ' figures')+' for '+label+', so I cannot rank them.', {intent:'rank', query, notes:[intelPlural(list.length, 'entry', 'entries')+' to look through:'], closest:list.slice(0, 4).map(row => intelRecordItem(row, ''))});
  const ordered = (rated.length ? rated : list).slice().sort((a, b) => sort.way * ((b[sort.key] ?? 0) - (a[sort.key] ?? 0)) || (b.mean ?? b.overall ?? 0) - (a.mean ?? a.overall ?? 0) || a.name.localeCompare(b.name));
  if (!rated.length) ordered.sort((a, b) => a.name.localeCompare(b.name));
  const first = ordered[0], ties = rated.filter(row => row[sort.key] === first[sort.key]).length, scope = [label, ...filters.map(filter => filter.label)].join(', ');
  const single = sort.asked && rated.length;
  const headline = single
    ? first.name+(ties > 1 ? ' and '+(ties === 2 ? ordered[1].name : intelNumber(ties - 1)+' others')+' share first place: ' : ': ')+(measure.money ? intelShow(table, sort.key, first[sort.key]) : measure.short+' '+intelShow(table, sort.key, first[sort.key]))+'.'
    : intelPlural(list.length, 'match', 'matches')+' for '+scope+'.';
  if (single) notes.unshift((sort.vague ? 'You did not say best at what, so this is ranked by ' : 'Ranked by ')+measure.say+', '+(sort.way > 0 ? 'highest' : 'lowest')+' first: '+scope+'.');
  else if (rated.length) notes.unshift('In order of '+measure.say+'.');
  if (single && rated.length < list.length) notes.push(intelPlural(list.length - rated.length, 'other has', 'others have')+' no '+(measure.money ? 'price' : 'figure')+' on record and '+(list.length - rated.length === 1 ? 'is' : 'are')+' left out.');
  if (hidden) notes.push(intelPlural(hidden, 'entry is', 'entries are')+' hidden by your story setting.');
  if (kind?.read) notes.push(kind.read);
  if (query.real) notes.push('The real-life names are a community guide’s reading of the design, not something the game says.');
  const items = ordered.slice(0, query.show || 5).map(row => intelRecordItem(row, rated.length ? sort.key : ''));
  if (query.real) ordered.slice(0, items.length).forEach((row, i) => { items[i].sub = row.real; });
  const other = table === 'vehicles' ? [['speed', 'the fastest'], ['price', 'the cheapest'], ['road', 'the best handling'], ['dirt', 'the best off road']] : [['damage', 'the most damage'], ['price', 'the cheapest'], ['accuracy', 'the most accurate']];
  const links = [...(table === 'vehicles' && intelShowroom() ? [{label:'See '+(single ? 'the winner' : 'the first')+' in Showroom', href:'#app/showroom/'+first.id, primary:true}] : [{label:'Open '+first.name, href:items[0].href, primary:true}])];
  return intelAnswerOf(single ? 'rank' : 'list', {headline, notes, items, links, total:ordered.length, query:{...query, type:'rank'}, source:intelSource[table], hidden,
    chips:[...(single && !sort.vague ? ['Where is it?'] : []), ...other.filter(([key]) => key !== sort.key && list.some(row => row[key] !== null)).slice(0, sort.vague ? 4 : 2).map(([, text]) => 'And '+text+'?'), ...(items.length > 1 ? ['Compare the first two'] : [])]});
}

// --- one record

var intelFieldText = (row, key) => {
  const table = intelTableOf(row), measure = intelMeasures[table][key], value = row[key];
  if (value === null || value === undefined) return 'There is no '+(measure.money ? (key === 'sell' ? 'selling price' : table === 'vehicles' ? 'cost to register' : 'price') : measure.short+' figure')+' on record for the '+row.name+'.';
  if (key === 'price') return 'The '+row.name+' costs '+intelMoney(value)+(table === 'vehicles' ? ' to register. Cars are not bought in GTA VI: you steal one, then pay to register it.' : '.');
  if (key === 'sell') return 'The '+row.name+' usually sells for about '+intelMoney(value)+'.';
  if (key === 'seats') return 'The '+row.name+' has '+intelPlural(value, 'seat')+'.';
  if (key === 'year') return 'The '+row.name+' is listed as a '+value+' model.';
  if (key === 'mass') return 'The '+row.name+' weighs '+intelShow(table, key, value)+'.';
  if (key === 'ammo') return 'The '+row.name+' holds '+intelPlural(value, 'round')+'.';
  const others = intelData[table].filter(other => other.cls === row.cls && other[key] !== null), place = others.filter(other => other[key] > value).length + 1;
  return 'The '+row.name+' scores '+intelNumber(value)+(measure.max === 10 ? ' out of 10' : '')+' for '+measure.label.toLowerCase()+(others.length > 2 ? ', number '+place+' of '+others.length+' in '+row.cls : '')+'.';
};
function intelItemAnswer(list, keys = [], mode = '') {
  const seen = list.filter(entry => intelAllowed(entry.row)).sort((a, b) => b.weight - a.weight);
  if (!seen.length) return intelHiddenAnswer();
  const row = seen[0].row, table = intelTableOf(row), others = seen.slice(1, 5).map(entry => entry.row), item = intelRecordItem(row, '');
  const shown = keys.filter(key => intelMeasures[table][key]), notes = [];
  item.facts = Object.keys(intelMeasures[table]).filter(key => !['sell', 'mass', 'year'].includes(key) && row[key] !== null).map(key => ({key, label:intelMeasures[table][key].label, value:intelShow(table, key, row[key]), bar:intelMeasures[table][key].max ? row[key] / intelMeasures[table][key].max : null, hot:shown.includes(key)}));
  let headline = shown.length ? shown.map(key => intelFieldText(row, key)).join(' ') : '';
  if (mode === 'real') headline = row.real ? 'One community guide reads the '+row.name+' as based on: '+row.real+'.' : 'I could not find what the '+row.name+' is based on.';
  if (mode === 'make') headline = row.make ? 'The '+row.name+' is made by '+row.make+'.' : 'I could not find who makes the '+row.name+'.';
  if (mode === 'class') headline = 'The '+row.name+' is listed under '+row.cls+(row.style ? ', style '+row.style : '')+'.';
  if (mode === 'drive') headline = row.drive ? 'The '+row.name+' is '+{AWD:'all-wheel', RWD:'rear-wheel', FWD:'front-wheel'}[row.drive]+' drive ('+row.drive+').' : 'I could not find which wheels drive the '+row.name+'.';
  const pins = intelRecordPins(row);
  if (mode === 'where' && pins.length) {
    const spot = pin => discoveryArea(pin) || intelNearTown(pin), areas = [...new Set(pins.map(spot).filter(Boolean))];
    const view = {x:String(Math.round(hubWorldCentre().x * 10) / 10), y:String(Math.round(hubWorldCentre().y * 10) / 10), z:'1', q:pins[0].name};
    return intelAnswerOf('item', {headline:'The '+row.name+' is marked '+(pins.length > 1 ? 'at '+pins.length+' spots' : areas.length ? areas[0].startsWith('near ') ? areas[0] : 'in '+areas[0] : 'on the map')+(pins.length > 1 && areas.length ? ': '+areas.slice(0, 3).join('; ')+(areas.length > 3 ? ' and '+(areas.length - 3)+' more' : '') : '')+'.', notes:['Pins are community reports.'+(table === 'vehicles' ? ' A vehicle is not there every time.' : '')], first:true, total:pins.length,
      items:pins.slice(0, 5).map(pin => ({...intelPinItem(pin, null), title:spot(pin).replace(/^near/, 'Near') || 'On the map', sub:discoveryShown(pin).description || pin.type})),
      links:[{label:pins.length > 1 ? 'Show all '+pins.length+' on map' : 'Show on map', href:pins.length > 1 ? '#discover/view/'+new URLSearchParams(view) : discoveryPinHref(pins[0].id), primary:true}, {label:'Open record', href:item.href}], query:{type:'item', table, id:row.id, ids:[row.id], keys:[], mode}, chips:['How much is it?', ...(table === 'vehicles' ? ['How fast is it?'] : ['How much damage does it do?'])]});
  }
  if (mode === 'where') {
    headline = 'I could not find a map pin for the '+row.name+'.';
    if (row.price !== null) notes.push(table === 'vehicles' ? 'Once you have one, it costs '+intelMoney(row.price)+' to register.' : 'It is listed at '+intelMoney(row.price)+'.');
  }
  if (!headline) headline = row.name+': '+[row.cls, row.price !== null ? intelMoney(row.price)+(table === 'vehicles' ? ' to register' : '') : table === 'vehicles' ? 'no cost to register listed' : 'no price listed', (row.mean ?? row.overall ?? null) !== null ? (table === 'vehicles' ? 'average rating ' : 'rated ')+intelNumber(row.mean ?? row.overall)+' out of 10' : 'no rating listed'].join(', ')+'.';
  if (row.real && mode !== 'real') notes.push('Based on: '+row.real+' (a community guide’s reading).');
  if (row.missable) notes.push('A community guide marks this weapon as missable.');
  const links = [...(pins.length ? [{label:'Show on map', href:discoveryPinHref(pins[0].id)}] : []), ...(mode === 'where' && table === 'weapons' ? [{label:'Gun shops on map', href:intelPinView({types:['Ammu-Nation'], layers:[]}, null, null)}] : []), {label:'Open record', href:item.href, primary:true}, ...(table === 'vehicles' && intelShowroom() ? [{label:'See in Showroom', href:'#app/showroom/'+row.id}] : [])];
  return intelAnswerOf('item', {headline, notes, items:[item], links, others:others.map(other => ({id:other.id, title:other.name, href:'#catalog/gtabase/'+other.id})), query:{type:'item', table, id:row.id, keys:shown, mode}, where:mode === 'where' && !pins.length ? row.id : '',
    source:intelSource[table], chips:['Where can I find it?', ...(row.price !== null ? ['Show me better '+(table === 'vehicles' ? 'vehicles' : 'weapons')+' under '+intelMoney(row.price)] : [])]});
}

// A short ranking request can also sound like a request for a map facility.
// Resolve the class before scoring the wording. The model chooses a column,
// while the catalogue supplies every value, tie and story visibility check.
var intelRankFieldModel = {"names":["accel","seats","speed","road","dirt","lightest","heaviest","cheapest","-"],"dim":768,"scale":[0.00869242,0.00570648,0.01124138,0.00790793,0.00960728,0.00687884,0.00538355,0.00692094,0.00531305],"bias":[0.25196601,0.01838968,0.03686953,0.09312794,0.1372833,-0.04757042,0.02146747,0.12731735,0.24032801],"weights":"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","min":0.46,"gap":0.12,"terms":["a accelerates acceleration among away best builds choose class fastest first for from gains gets getting give going hardest has highest in is launch line mark me most moving off on pickup pulls punch quickest quickly rapid rating rest speed standstill start strongest takes the these to top up what when which who wins with zero","a aboard along around biggest can capacity carries carry choose class count crew fit fits for friends greatest group has hauling highest holds i largest looking me most my need number occupants of offers party passenger passengers people pick room roomiest seating seats show space take takes taking that the to transport want what which whole with","a at best class clocks fastest full goes greatest has highest in is line maximum on rating reaches speed straight that the top what which wins with","asphalt best by class cornering corners for grip handles handling has highest on paved pavement rank rates road roads score scores streets takes tarmac the turns what which","a among an best class dirt for gets gravel greatest grip grips handles handling has highest i in mud need off offroad on one rated road rough score terrain the trail trails unpaved what which","class has is least lightest listed lowest mass on pick scales smallest the weighs weight what which with","a by class for greatest has heaviest highest is listed mass most on overall scales that the weighs weight what which with","a affordable by cheapest class cost costs fee for has in is least lowest most my name pick price put register registration smallest the to what which with"]}; // fitted by review/intel-eval/train-location.py
function intelRankFrameFits(frame, field, terms) {
  const cues = {
    accel:/\b(accel\w*|standstill|launch|off the (?:line|mark)|gets? (?:moving|going|up to speed)|gains? speed|builds? up speed|pulls? away)\b/,
    seats:/\b(people|seats?|seating|passengers?|occupants?|group|crew|party|friends|riders|crowd)\b/,
    speed:/\b(speed|fastest|flat out)\b/,
    road:/\b(handling|grip|corners?|cornering)\b/,
    dirt:/\b(dirt|offroad|off road|mud|unpaved|gravel)\b/,
    lightest:/\b(lightest|weigh\w*|mass)\b/,
    heaviest:/\b(heaviest|weigh\w*|mass)\b/,
    cheapest:/\b(cheapest|cheaper|affordable|price|fee|cost\w*|register|registration)\b/
  };
  const filler = /^(a|an|the|for|which|what|is|it|has|with|can|i|want|please|me|show|tell|you|could|would|do|of|all|one|give|gives|bring|brings|should)$/;
  const allowed = new Set(terms.split(' '));
  return cues[field].test(frame) && frame.split(' ').every(word => allowed.has(word) || filler.test(word) || cues[field].test(word));
}
function intelClassRanking(question, plain) {
  if (!/\b(most|least|largest|biggest|smallest|greatest|highest|lowest|best|fastest|quickest|strongest|lightest|heaviest|cheapest|top)\b/.test(plain)) return null;
  // Isolate only constraints that can be represented by the catalogue.
  // Keep every other modifier in the frame so it can veto the prediction.
  const filters = [];
  let frameText = question.replace(/\b(?:that costs? |with a registration fee )?((?:under|below|at most|up to|at least|over|above)\s+(?:\$\s*\d[\d,]*(?:\.\d+)?\s*(?:k|grand|thousand)?|\d[\d,]*(?:\.\d+)?\s*(?:k|grand|thousand|dollars|bucks)))\b(?: to register)?/gi, (match, clause) => {
    const parsed = intelRead(clause);
    if (parsed.limits.length !== 1) return match;
    filters.push(...intelFilters(parsed, 'vehicles'));
    return ' ';
  });
  const quantity = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
  const minimum = new RegExp('\\b(?:(?:seats?|fits?|holds?|carries|room for) at least '+quantity+'(?: (?:seats?|people|passengers?))?|at least '+quantity+' (?:seats?|people|passengers?))\\b', 'gi');
  const exact = new RegExp('\\b'+quantity+'[- ]seat(?:s|er)?\\b', 'gi');
  const seats = (count, min) => {
    const value = intelNumberWords[count.toLowerCase()] || Number(count);
    if (!Number.isSafeInteger(value) || value < 1) return count;
    filters.push(...intelFilters({measures:[],limits:[],seatsMin:min ? value : null,seats:min ? null : value}, 'vehicles'));
    return ' ';
  };
  frameText = frameText.replace(minimum, (_, prefix, suffix) => seats(prefix || suffix, true)).replace(exact, (_, count) => seats(count, false));
  plain = intelPlainWords(frameText).replace(/\b(?:in (?:the|your) (?:records|catalogue)|on (?:the|its) spec sheet)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const kinds = intelGeoLex(plain, intelKinds);
  if (kinds.length !== 1 || kinds[0].value.table !== 'vehicles') return null;
  const {i, n, value:kind} = kinds[0], words = plain.split(' ');
  words.splice(i, n, 'class');
  const frame = words.join(' '), field = intelGeoClass(frame, intelRankFieldModel);
  if (!field) return null;
  if (!intelRankFrameFits(frame, field, intelRankFieldModel.terms[intelRankFieldModel.names.indexOf(field)])) return null;
  const column = {lightest:'mass', heaviest:'mass', cheapest:'price'}[field] || field;
  const way = field === 'lightest' || field === 'cheapest' ? -1 : 1;
  intelIndex(); // Populate the average ratings used to order ties, including on a cold start.
  return intelRankAnswer({table:'vehicles', kind, filters, sort:{key:column, way, asked:true}});
}

// Match the complete subject against catalogue aliases. Different model years
// can share a short name, so use it only when one base record wins outright.
var intelSpecFields = new Map(Object.entries({'model year':'year', weight:'mass', mass:'mass', drivetrain:'drive', 'drive type':'drive',
  'registration fee':'price', 'registration cost':'price', 'resale price':'sell', 'resale value':'sell'}));
function intelNamedSpec(question, plain) {
  const wording = plain.replace(/^(?:please |can you |could you )?(?:tell me |show me )?/, '');
  let key = 'year';
  let name = wording.match(/^(?:what|which) (?:model )?year (?:is|was) (?:the )?(.+?)(?: from| built| made| manufactured)?$/)?.[1]
    || wording.match(/^when was (?:the )?(.+) (?:built|made|manufactured)$/)?.[1];
  if (!name) {
    const about = wording.match(/^(?:what is |what was )?(?:the )?(?:listed )?(.{4,18}?) (?:of|for|on) (?:the )?(.+)$/);
    const owned = String(question).match(/^(?:what(?:['’]s| is)|show me|tell me) (?:the )?(.+?)['’]s (?:listed )?([a-z ]+?)[?!.\s]*$/i);
    if (about && intelSpecFields.has(about[1])) {
      key = intelSpecFields.get(about[1]);
      name = about[2];
    } else if (owned && intelSpecFields.has(normalise(owned[2]))) {
      key = intelSpecFields.get(normalise(owned[2]));
      name = normalise(owned[1]);
    }
  }
  if (!name) return null;
  const names = intelIndex().names;
  let entries = names.get(name)?.filter(entry => entry.table === 'vehicles');
  if (!entries?.length) {
    const suffix = intelGeoLex(name, intelKinds).find(hit => hit.i > 0 && name.endsWith(' '+hit.phrase));
    if (suffix?.value.table === 'vehicles') {
      const model = name.slice(0, -suffix.phrase.length - 1);
      entries = names.get(model)?.filter(entry => entry.table === 'vehicles' && suffix.value.test(entry.row));
    }
  }
  if (!entries?.length) return null;
  const best = Math.max(...entries.map(entry => entry.weight));
  const winners = entries.filter(entry => entry.weight === best);
  if (winners.length !== 1) return intelUnknown('Several vehicles match that name. Include the make or model variant.', {checked:true});
  if (!intelAllowed(winners[0].row)) return intelHiddenAnswer();
  const item = intelItemAnswer(winners, key === 'drive' ? [] : [key], key === 'drive' ? 'drive' : '');
  return winners[0].row[key] == null || winners[0].row[key] === '' ? {...item, known:false, checked:true} : item;
}

// --- two or more records side by side

function intelCompareAnswer(rows, key = '') {
  rows = rows.slice(0, 3);
  const tables = new Set(rows.map(intelTableOf));
  if (tables.size > 1) return intelAnswerOf('compare', {headline:'Those are different kinds of thing: a vehicle and a weapon cannot be compared.', items:rows.map(row => intelRecordItem(row, 'price')), query:{type:'compare', ids:rows.map(row => row.id)}});
  if (!rows.every(intelAllowed)) return intelHiddenAnswer();
  const table = [...tables][0], lines = [];
  for (const [name, measure] of Object.entries(intelMeasures[table])) {
    if (['sell', 'year'].includes(name)) continue;
    const values = rows.map(row => row[name]), listed = values.filter(value => value !== null);
    if (!listed.length) continue;
    const best = measure.best && listed.length > 1 && new Set(listed).size > 1 ? Math[measure.best](...listed) : null;
    lines.push({key:name, label:measure.label, values:values.map(value => intelShow(table, name, value)), bars:measure.max ? values.map(value => value === null ? null : value / measure.max) : null, win:best === null ? null : values.flatMap((value, i) => value === best ? [i] : [])});
  }
  const wins = rows.map((_, i) => lines.filter(line => line.win?.length === 1 && line.win[0] === i).length), top = Math.max(...wins), ahead = wins.filter(count => count === top).length === 1 ? wins.indexOf(top) : -1;
  const line = key && lines.find(entry => entry.key === key), scored = lines.filter(entry => entry.win).length;
  let headline;
  if (key && !line) headline = 'I could not find the '+intelMeasures[table][key].short+' of either.';
  else if (line?.win) headline = line.win.map(i => rows[i].name).join(' and ')+(key === 'price' ? (line.win.length > 1 ? ' are the cheapest, at ' : ' is cheaper, at ') : (line.win.length > 1 ? ' lead' : ' wins')+' on '+intelMeasures[table][key].short+', ')+line.values.map((value, i) => [value, i]).sort((a, b) => line.win.includes(b[1]) - line.win.includes(a[1])).map(([value]) => value).join(' against ')+'.';
  else if (line && rows.some(row=>row[key]==null)) headline='I do not have '+line.label.toLowerCase()+' figures for every entry in this comparison.';
  else if (line && !intelMeasures[table][key].best && new Set(rows.map(row=>row[key])).size>1) headline=rows.map((r,i)=>r.name+' · '+line.values[i]).join(', ')+'.';
  else if (line) headline = 'They are level on '+intelMeasures[table][key].short+', as far as the records go.';
  else headline = !scored ? 'I could not find figures to tell them apart by.' : ahead < 0 ? 'It is even: each wins '+top+' of '+scored+' figures.' : rows[ahead].name+' wins '+top+' of '+scored+' figures.';
  if (key === 'price' && line?.win?.length === 1 && rows.length === 2 && rows.every(row => row.price !== null)) headline = rows[line.win[0]].name+' costs '+intelMoney(rows[line.win[0]].price)+(table === 'vehicles' ? ' to register, ' : ', ')+intelMoney(Math.abs(rows[0].price - rows[1].price))+' less than '+rows[1 - line.win[0]].name+' at '+intelMoney(rows[1 - line.win[0]].price)+'.';
  return intelAnswerOf('compare', {headline, items:rows.map(row => intelRecordItem(row, '')), table:{ids:rows.map(row => row.id), names:rows.map(row => row.name), rows:lines}, source:intelSource[table], links:table === 'vehicles' && intelShowroom() ? [{label:'Side by side in Showroom', href:'#app/showroom/compare/'+rows.map(row => row.id).join('/'), primary:true}] : [], query:{type:'compare', table, ids:rows.map(row => row.id)},
    chips:table === 'vehicles' ? ['Which is faster?', 'Which is cheaper?'] : ['Which does more damage?', 'Which is cheaper?']});
}

// --- map pins

// These fixed-size features are shared by runtime and the offline training tool.
// The lexical half works before the optional meaning model arrives or with Data Saver.
function intelGeoFeatures(text, semantic = true) {
  const words = normalise(text).split(' ').filter(Boolean), bins = new Float32Array(512);
  function add(s,weight) {
    let h=2166136261;
    for (let i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619);
    bins[h&511] += (h & 512 ? -weight : weight);
  }
  for (let i=0;i<words.length;i++) {
    const word=words[i]; add(word,2);
    if (i) add(words[i-1]+' '+word,.7);
    const pad='^'+word+'$';
    for (let j=0;j+3<=pad.length;j++) add(pad.slice(j,j+3),.5);
  }
  const norm=Math.hypot(...bins)||1;
  const vector=semantic && meaningReady() && meaningVector(words.join(' '),meaningHeld);
  return [bins.map(x=>x/norm),vector||[]];
}
var intelGeoModel = {"names":["gas station","ev charger","atm","hospital","hair salon","tattoo shop","clothes shop","car wash","mod shop","pay n spray","parking garage","car rental","car dealership","hotel","gym","cinema","golf","marina","helipad","airport","bus stop","ferry","train station","police station","fire station","convenience store","nightclub","cafe","street food","bar","book swap","safehouse","shoe shop","comic shop","mini golf","hidden package","doubloon","message in a bottle","luxury watch","meteorite","mural","sculpture","collectible card","magazines","street art","electronics","gun shop","pawnbroker","change clothes","stunt jump","-"],"dim":768,"scale":[0.00672081,0.0067665,0.00999418,0.00867519,0.00747248,0.00816065,0.00424512,0.00530859,0.00552652,0.00788601,0.00765148,0.00786856,0.00563793,0.00538141,0.00708771,0.00693879,0.00460817,0.00838139,0.00669539,0.00527632,0.01277148,0.01092996,0.00592449,0.00664913,0.00967909,0.00461253,0.0041029,0.00762407,0.00850385,0.00653799,0.00408054,0.00666898,0.00597874,0.00545976,0.00473173,0.00706799,0.00449064,0.00515171,0.00469943,0.00677827,0.00477473,0.00707469,0.00873672,0.00576111,0.0079904,0.0044814,0.00387792,0.00380665,0.00371118,0.00447874,0.00675523],"bias":[0.03723434,0.00508539,0.01879776,0.03948691,0.01336869,0.01489706,-0.00774031,0.00115506,0.03761458,0.01355643,0.01991362,0.01694189,0.01031169,0.00960574,0.03334198,0.01985466,0.01599337,0.02540405,0.0115462,0.02002822,0.00477139,0.01915213,0.02639667,0.00814944,0.00830575,0.02201589,0.05688521,0.00863273,0.03321637,0.02320734,0.02185808,0.02576392,0.00802073,0.00644196,0.01604738,0.01885799,0.04040245,0.01328393,0.02786635,0.03992553,0.03235037,0.03151294,-0.00239734,-0.00075807,0.02773168,0.02351278,0.03049371,0.01043667,0.01101378,0.01601427,0.0308856],"weights":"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","min":0.38,"gap":0.06,"support":["empty fill fuel gas gasoline more petrol pull pump running tank top with","almost battery bay charge charger charging electric ev flat plug recharge","access account atm bank banknotes bills cash cashpoint deposit dispenser machine money terminal use wall withdraw withdrawal","attention department emergency er facility hospital medical treatment ward","barber barbers chair changed cut done fade hair haircut hairdo hairstyle restyle salon someplace style styling switch trim trimmed","arm art artist body character ink inked needle studio tattoo","clothes clothing jacket outfit outlet purchase shirt shirts shoes shopping shops trousers wear","carwash clean dirt dirty drive exterior grime rinse road scrub soap through wash","customisation customise engine fit garage install mod modifications modify parts performance tune tuning upgrades","alter bodywork booth change coat colour job paint pay recolour repaint respray spray","covered garage level multi multistorey park parking public structure","borrow hire office rent rental temporary wheels","auto cars dealer dealers dealership lot purchase sales showroom used","accommodation bed book check guest hotel lodging motel night overnight reception room rooms stay","equipment exercise fitness gym hit indoors lift room strength train training weight weights work","big cinema film house movie movies screen screening seats theatre tickets watch","ball club course eighteen fairways golf golfing green hit holes play tee","berth berths boat boats bring dock fasten leave marina moor mooring moorings sailboat secure slips yacht","chopper heli helicopter helipad land landing pad rotorcraft site touch","aeroplane air airfield airliner airport flight land plane runway terminal","board boarding bus pickup public wait","board boat crossing dock ferry landing terminal","board depot metro platform rail railway subway train","cop department desk headquarters house local office police precinct","base brigade crews department depot engine fire firefighter firehouse hall","convenience corner general groceries grocery market mini snacks","club clubbing dance dancing disco dj entrance floor night nightclub nightlife venue","caf cafe cappuccino coffee coffeehouse espresso grab latte takeaway","cart dog food hot hotdog kiosk mobile snack stall stand street truck vendor wagon","bar beer cocktail drink drinks grab hole local order pint pub tap watering","book books box exchange little novel share swap trade trading","base home house houses playable player return safe safehouse","boots boutique footwear pair sale sandals sells shoe shoes shopping sneaker trainers","book browse comic comics graphic novel novels read superhero","course crazy golf green holes little mini miniature minigolf play putt putting","cargo collectable concealed hidden hunt package packages parcel parcels pickup secret stashed track","coin coins currency doubloon doubloons gather gold hunting old pirate ship sunken treasure wreck","ashore bottle bottled floating glass letter letters message messages note shore washed with","designer end expensive fancy high luxury timepiece timepieces watch watches wristwatch","asteroid fallen fragment fragments hunt meteor meteorite meteorites piece pieces rock space","artwork large mural murals painted painting sides sized wall walls","artwork dimensional garden outdoor public sculpture sculptures statue three track","card cards collection fill gather hunting sports trading","collection issue issues magazine magazines periodicals pickups","art artist artwork graffiti outdoor street urban works","consumer electronic electronics equipment gadget gadgets goods tech","ammo ammunition armoury bullets dealer firearms gun guns handgun pistol purchase restock rounds shooting supplies weapon weapons","business dealer pawn pawnbroker pawnbrokers pawnbroking pawnshop premises storefront","change clothes outfit shirt swap switch wardrobe wearing","hit jump launch motorbike ramp ramps stunt"]}; // fitted by review/intel-eval/train-location.py
var intelTurnModel = {"names":["count","left","done","nearest","everywhere","resetfound","more","-"],"dim":768,"scale":[0.0062306,0.00401594,0.00342585,0.00326285,0.00510238,0.00555139,0.00641075,0.00431508],"bias":[0.07783497,0.06878899,0.11903371,0.10234332,0.22956249,0.08248145,0.13482668,0.13838996],"weights":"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","min":0.54,"gap":0.24}; // fitted by review/intel-eval/train-location.py
var intelServiceModel = {"names":["gas station","ev charger","atm","hospital","hair salon","tattoo shop","clothes shop","car wash","mod shop","pay n spray","parking garage","-"],"dim":768,"scale":[0.00821863,0.00870831,0.00808546,0.00752733,0.0143398,0.00940744,0.00669433,0.00869227,0.00906305,0.00715624,0.0102277,0.00713411],"bias":[0.08482643,0.0190441,0.07535523,0.09410092,0.08428923,0.06506838,0.11394076,0.03119984,0.07673671,0.05800216,0.01856074,0.23614756],"weights":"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","min":0.38,"gap":0.24,"terms":["a almost at before bike boat bone buy car diesel driving dry empty fill find for forecourt fuel full fumes gas gasoline gauge get gone in is low map more motor motorbike my nearly need needs of off on out petrol pickup place premium pull pump pumps put refill refuel regular ride running some sports station stations stop tank the this to top truck unleaded up van warning with","a almost an battery bay bike car charge charger chargers charging dying electric ev find flat for in into is juice low motor my needs off on out plug point points port post power public rapid recharge recharging ride run running socket spot station stations suv the this top truck up van vehicle","a access account an atm automatic bank banknotes bills bucks card cash cashpoint cashpoints debit deposit dispenser dollars draw few find for from get hole in machine money my notes of out pull some spending take teller terminal the to use using wall with withdraw withdrawal","a accident aid an and assistance at attention building care center centre clinic closest department doctor e emergency entrance er facility for get health help hospital hospitals injury medical nearest room see services treated treatment unit urgent ward","a and back bangs barber barbers barbershop beard book buzz chair change changed clean colour cut different done dye fade for fresh fringe get hair haircut hairdo hairdresser hairdressers hairstyle have head look moustache my need new restyle salon shape shaping shave shop shops short shorten sides snip someone someplace stop style styled styling stylist switch the to trim trimmed up visit","a add arm arms art artist artists back body character chest do done for fresh get have ink inked leg me my needle new on parlor parlour shop shops shoulder skin sleeve some studio tattoo tattooist tattoos to","a an apparel boutique buy buying cap clothes clothing coat dress fashion find for fresh gear hat hoodie hoodies jacket jackets jeans leather new of outfit outfits outlet pair pants pick purchase retailer sale sell selling shirt shirts shoes shop shopping shops shorts some something store stores suit t threads to trousers up wardrobe wear","a an and bike car carwash clean cleaned cleaning dirt dirty down drive dust exterior for from get give grime hose motor mud muddy my needs of off outside remove ride rinse road salt scrub service soap sports station suv the this through truck van vehicle wash washed washing","a add an better bike brakes car cars custom customisation customise customization customize do engine exhaust fit fitted for garage get have install installation installed mod modding modification modifications modified modify mods motor muscle my new parts performance ride shop spoiler sports supercar suspension suv the this to truck tune tuner tuning turbo turbocharger up upgrade upgrades vehicle wheels","a alter an and auto bike black body bodywork booth car change coat color colour different find for fresh garage get give job motor my n new of on paint paintwork pay recolour red repaint respray resprayed respraying ride shade shop spray suv the truck van vehicle","a bike building car cover covered deck decks entrance facility for garage in indoor indoors leave level lot lots motor multi multistorey my park parking place public ramp ride safe sheltered someplace somewhere spaces storey story structure the this to truck under undercover underground van vehicle"],"support":["almost before boat bone diesel driving dry empty fill forecourt fuel full fumes gas gasoline gauge gone low more motorbike nearly needs petrol pickup premium pull pump pumps refill refuel regular running sports station stations tank top unleaded warning with","almost battery bay charge charger chargers charging dying electric ev flat juice low needs plug points port post power public rapid recharge recharging run running socket station stations top","access account atm automatic bank banknotes bills bucks card cash cashpoint cashpoints debit deposit dispenser dollars draw few hole machine money notes pull spending teller terminal use wall with withdraw withdrawal","accident aid assistance attention building care clinic department doctor emergency entrance er facility health hospital hospitals injury medical room services treated treatment unit urgent ward","back bangs barber barbers barbershop beard book buzz chair change changed clean colour cut done dye fade fringe hair haircut hairdo hairdresser hairdressers hairstyle head moustache restyle salon shape shaping shave shops short shorten sides snip someplace style styled styling stylist switch trim trimmed","add arm arms art artist artists back body character chest done ink inked leg needle parlor parlour shops shoulder skin sleeve studio tattoo tattooist tattoos","apparel boutique buying cap clothes clothing coat dress fashion gear hat hoodie hoodies jacket jackets jeans leather outfit outfits outlet pair pants pick purchase retailer sale sell selling shirt shirts shoes shopping shops shorts store stores suit threads trousers wardrobe wear","carwash clean cleaned cleaning dirt dirty drive dust exterior grime hose mud muddy needs outside remove rinse road salt scrub service soap sports station through wash washed washing","add better brakes cars custom customisation customise customization customize engine exhaust fit fitted garage install installation installed mod modding modification modifications modified modify mods muscle parts performance spoiler sports supercar suspension tune tuner tuning turbo turbocharger upgrade upgrades wheels","alter auto black body bodywork booth change coat color colour garage job paint paintwork pay recolour red repaint respray resprayed respraying shade spray","building cover covered deck decks entrance facility garage indoor indoors leave level lot lots multi multistorey park parking public ramp safe sheltered someplace spaces storey story structure under undercover underground"]}; // fitted by review/intel-eval/train-location.py
var intelGeoDecoded = new WeakMap();
var intelRelationModel = {"names":["district","origin","category","-"],"dim":768,"scale":[0.00433744,0.00490733,0.00358342,0.00569142],"bias":[0.28973773,0.06957833,0.22811189,0.35010321],"weights":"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","min":0.54,"gap":0.06,"vocab":"I a about across actually again all am and another any anything are area around arrived as assuming at away back begin beside boundary but by can carry category change check close closest consider different distance district districtname do does drop entrance except far filter find fine for from further gates get go has have heading how if ignore in inside instead into is it just keep kind landmarkname least let lets like limit list look looking make many matches me meant measure measured move moved my near nearby nearest need neighbourhood next no not now of off one ones only order origin out outside over parked place places please point position pretend proximity put radius rank rather redo reference relative repeat replace request restart restrict results right run same say scratch search searching see servicename setting short show sorry sort standing start starting stick suppose switch take than that the then there these thing this those time to too try turn up us use vicinity walk walking want we well were what where which wise with within would"}; // fitted by review/intel-eval/train-location.py
var intelOriginTurnModel = {"names":["district","origin","category","-"],"dim":768,"scale":[0.00733497,0.01126544,0.00656539,0.00812274],"bias":[0.24392355,0.02242684,0.35861524,0.3505559],"weights":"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","min":0.65,"gap":0.36,"vocab":"I a about across actually again all am and another any anything are area around arrived as assume assuming at away back base be begin beside boundary but by calculate can car carry category centre change character check close closest consider count counting depart departing departure different distance distances district districtname do does drop entrance everything except far filter find fine for from further gates get go got has have head headed heading how i if ignore im in inside instead into is it just keep kind landmarkname least leave leaving let lets like limit list location look looking make many mark marker matches me meant measure measured move moved my near nearby nearest need neighbourhood new next no not now of off on one ones only order origin our out outside outwards over parked place places please point position pretend previous proximity pulled put question radius rank rather redo reference relative repeat replace request rerun reset restart restrict results right run same say scratch search searching see servicename set setting short show sorry sort spot standing start starting stick still stopped suppose switch take taking than that the then there these thing this those time to today too treat try turn up us use usual vicinity walk walking want was we well were what where which will wise with within work would yet you"}; // fitted by review/intel-eval/train-location.py
function intelGeoClass(text,model=intelGeoModel) {
  if (!model || !text || text.length>180) return null;
  const {names,dim,scale,bias,weights,min,gap}=model;
  const [lex,vec]=intelGeoFeatures(text);
  if(!intelGeoDecoded.has(model)) intelGeoDecoded.set(model,Int8Array.from(atob(weights),c=>c.charCodeAt(0)));
  const intelGeoWeights=intelGeoDecoded.get(model);
  let best=-Infinity,runner=-Infinity,which=-1;
  for (let k=0;k<names.length;k++) {
    let dot=0,off=k*dim;
    for (let i=0;i<lex.length;i++) dot+=intelGeoWeights[off+i]*lex[i];
    for (let i=0;i<vec.length;i++) dot+=intelGeoWeights[off+lex.length+i]*vec[i];
    const score=bias[k]+scale[k]*dot;
    if (score>best) {runner=best;best=score;which=k;} else runner=Math.max(runner,score);
  }
  if(best<min || best-runner<gap || names[which]==='-')return null;
  if(model.support) {
    const stem=w=>w.length>4?w.replace(/(?:ing|es|s)$/,''):w;
    const words=normalise(text).split(' ').map(stem);
    const matches=model.support[which].split(' ').filter(w=>words.some(t=>t===stem(w) || t.length>=4 && w.length>=4 && (t.startsWith(w)||w.startsWith(t))));
    if(!matches.length || matches.every(w=>/^(?:base|public|space|wall|high|large|small|point|course|area|little|old|new|building|store|map|return|player|home|goods|location|machine|collectible|switch|change|another|find|look|place|visit|buy)$/.test(w)))return null;
  }
  return names[which];
}

// Resolve names and constraints separately from the service classifier. A place
// supplied by the player is never silently replaced with the phone's position.
function intelGeoLex(text, table, max=8) {
  const w=text.split(' '), hits=[];
  for(let i=0;i<w.length;i++) for(let n=Math.min(max,w.length-i); n>0; n--) {
    const phrase=w.slice(i,i+n).join(' ');
    if(table.has(phrase)) {hits.push({phrase,value:table.get(phrase),i,n});i+=n-1;break;}
  }
  return hits;
}
function intelGeoNames() {
  if(!intelPinsByName)intelRecordPins({name:'',make:''});
  return intelPinsByName;
}
var intelGeoNoise = new Set(('a an the at as on in of to for near please me us i im am ive we my you your our is are was can could would should do does has have where wheres whats which what '+
  'show find give tell point take get go look looking some any there thereabouts around nearby close by nearest closest nearest location locations located '+
  's whereabout whereabouts map mapped marker markers marked pin pins place places spot spots somewhere need want like know trying help directions '+
  'from and but about how instead just only ones one those these them that this else different again another now same then than next still already only '+
  'district area part region neighbourhood neighborhood town city county within inside over out here exactly actually roughly right currently '+
  'see visit stop stops list count many number total left remaining havent yet ticked unticked visited unvisited found unfound collected all centre center not shelter shelters '+
  'onward anywhere round down up across got possible point way waypoints waypoint game leonida gta vi').split(' '));
var intelGeoFollowCue=/^(?:and|but|actually|instead|same|still|only|just|now|then|also|what about|how about|any in|what if|switch to|try|make (?:that|it)|other|another)\b|\b(?:there instead|in that (?:area|district)|around there|those|these|of them|that list|as before|instead|same area|same district|from there)\b/;
var intelGeoByMe=/\b(?:near me|near us|nearby|around (?:me|here|us)|close to me|nearest|closest|my map|map cent(?:er|re)|my marker|my position|my location)\b/;
var intelGeoUnavailable=/\b(?:in real life|real world|irl|google maps|my gps|gps coordinates|latitude|longitude|in real time|live traffic|driving time|minutes|miles|kilometres|kilometers|opening (?:time|hours)|open (?:now|today|tonight)|how (?:long|much)|what time|how fast|costs?|prices?|cheapest|rewards?|unlocks?|cheats?|troph(?:y|ies)|controls?|fastest|best rated|mission|chapters?|real money|in real|online|who owns|why|sell stolen|directions from my house)\b/;
function intelGeoNamedAnswer(rows,prior,pending=null,offset=0,resolveSingle=true) {
  const open=rows.filter(p=>intelPinOk(p) && intelTextOk(p.name));
  if(!open.length) return intelHiddenAnswer();
  if (pending && open.length===1 && resolveSingle) return intelFromPin(pending,open[0]);
  const start=Math.min(offset,Math.floor((open.length-1)/5)*5);
  const items=open.slice(start,start+5).map(p=>intelPinItem(p,null)), p=open[0],area=discoveryArea(p);
  const chips=open.length>1?['The first one','The second one']:['What is nearby?'];
  const notes=['Pins are community reports.'];
  if (pending && open.length>1) {
    notes.push('Choose by area, list position or compass direction.');
    const xs=open.map(row=>row.x), ys=open.map(row=>row.y);
    const west=Math.min(...xs), east=Math.max(...xs), north=Math.min(...ys), south=Math.max(...ys);
    for (const [i,item] of items.entries()) {
      const row=open[start+i], direction=[];
      if (north!==south && row.y===north) direction.push('northernmost');
      if (north!==south && row.y===south) direction.push('southernmost');
      if (west!==east && row.x===west) direction.push('westernmost');
      if (west!==east && row.x===east) direction.push('easternmost');
      item.sub=[item.sub,...direction].filter(Boolean).join(' · ');
    }
    if (items.length===1) chips.splice(1,1);
    if (start || open.length>items.length) notes.push('Showing '+(start+1)+'–'+(start+items.length)+' of '+open.length+' starting pins.');
    if (start+5<open.length) chips.push('More starting pins');
    if (start) chips.push('Previous starting pins');
  }
  return intelAnswerOf('pin',{headline:pending?'Which pin should I measure from?':items[0].title+(open.length>1?' has '+open.length+' map pins.':area?' is in '+area+'.':' is marked on the map.'),
    items,notes,total:open.length,
    links:pending && open.length>1 ? [] : [{label:'Show on map',href:items[0].href,primary:true}],
    query:{type:'pin',id:pending||open.length>1?null:p.id,previousPins:prior?.type==='pins'?prior:null,pending,
      ...(pending ? {originChoices:open.map(row=>row.id),originOffset:start} : {})},chips});
}
// Keep courtesy outside the factual question. Leave the player's original wording on screen.
function intelRequestText(question) {
  return String(question||'').trim().replace(/^(?:hey[, ]+|hi[, ]+|please[, ]+|quick question[,: ]+|just curious[, ]+|i(?: was|['’]m) wondering (?:if you (?:know|could tell me) )?|(?:could|can|would) you (?:please )?(?:tell me|let me know|remind me|help me (?:figure out|find out)) |(?:do you (?:happen to )?know|any idea) (?=(?:where|what|which|how|when|who|if)\b))+/i,'').replace(/[, ]+(?:please|thanks|thank you)[?!. ]*$/i,'').trim();
}
var intelVehicleModel = {"names":["budget","seating","ordering","-"],"dim":768,"scale":[0.00716043,0.00934079,0.00761071,0.00849534],"bias":[0.2199734,0.21652857,0.23519845,0.31221265],"weights":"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","min":0.54,"gap":0.24}; // fitted by review/intel-eval/train-location.py
function intelRefineVehicles(question, query) {
  if (query?.type !== 'rank' || query.table !== 'vehicles' || !query.sort) return null;
  // Accept a short refinement only when every word belongs to a vehicle filter.
  // This lets a new question about a place or another topic start its own turn.
  const text = question.toLowerCase().replace(/[’']/g, '').replace(/[,?!.](?!\d)/g, '').trim();
  const words = text.replace(/\$|\d[\d,.]*\s*(?:k|m|grand|thousand|million)?\b|\+/g, ' ').split(/[\s-]+/).filter(Boolean);
  const allowed = /^(?:and|or|but|now|then|what|how|about|if|that|those|these|them|they|it|instead|same|list|options?|one|ones|only|just|show|keep|filter|limit|set|change|raise|lower|drop|increase|reduce|sort|order|rank|by|first|to|for|the|a|an|at|as|with|of|my|i|me|we|need|have|can|ive|got|no|not|more|less|than|under|over|above|below|within|up|budget|cap|maximum|max|minimum|min|most|least|dollars|bucks|registration|price|cost|cheapest|fastest|slowest|cheaper|speed|seat|seats|seaters?|room|space|enough|fit|fits|carry|people|person|passengers?|friends?|driver|plus|others?|two|three|four|five|six|seven|eight|nine|ten|please)$/;
  const amountPattern = /(?:\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k|grand|thousand|m|million)?\b|\b(\d[\d,]*(?:\.\d+)?)\s*(k|grand|thousand|million|dollars|bucks)\b)/gi;
  const amounts = [...text.matchAll(amountPattern)];
  const quantity = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi;
  const frame = text.replace(amountPattern, 'amount').replace(quantity, 'count');
  const action = intelGeoClass(normalise(frame), intelVehicleModel);
  if (!action && words.some(word => !allowed.test(word))) return null;
  if (/\b(?:where|who|why|when|earn|win|repair|insurance|apartment|property|house|hospital|mission|weapon|hotel|gun|garage|parking|fine|ticket)\b/.test(text)) return null;
  const read = intelRead(question);
  if (read.place || read.pins || read.entities.length || read.kinds.some(k => k.table !== 'vehicles' || k.label !== 'vehicles' && k.label !== 'cars')) return null;
  if (action === 'budget' && amounts.length === 1 && !read.limits.length) {
    const [, a, au, b, bu] = amounts[0];
    read.limits.push({op:'max', value:intelAmount(a || b, au || bu), big:true});
  }
  if (action === 'seating' && !read.seats && !read.seatsMin) {
    const counts = [...text.matchAll(quantity)];
    if (counts.length === 1 && /\b(?:us|people|occupants|group|party|passengers?|friends?|seats?)\b/.test(text)) {
      const word = counts[0][1];
      read.seatsMin = (intelNumberWords[word] || Number(word)) + (/\b(?:with|plus) \w+ (?:friends?|passengers?)\b/.test(text) ? 1 : 0);
    }
  }
  const next = intelFilters(read, 'vehicles', query.sort);
  let ordering = (action === 'ordering' || /\b(?:cheapest|fastest|slowest|sort|order|rank)\b/.test(text)) && intelSort(read, 'vehicles');
  if (action === 'ordering' && !ordering?.key && /\b(?:price|cost|fee)\b/.test(text)) ordering = {key:'price',way:-1,asked:true};
  if (!next.length && !ordering?.key) return null;
  const keep = (query.filters || []).filter(old => !next.some(filter => old.field === filter.field && old.side === filter.side));
  return intelRankAnswer({...query, filters:[...keep, ...next], sort:ordering?.key ? ordering : query.sort});
}
function intelVehicleTurn(question,previous) {
  if (previous && !previous.hiddenAll && !intelOtherGame.test(normalise(question))) {
    const refined = intelRefineVehicles(question, previous.query);
    if (refined) return refined;
  }
  if(!['rank','list','compare','item'].includes(previous?.intent) || previous.hiddenAll || !previous.items?.length)return null;
  const ordinals={first:0,second:1,third:2,fourth:3,fifth:4,last:previous.items.length-1};
  const positions = ['first','second','third','fourth','fifth'];
  const text=normalise(question.toLowerCase()
    .replace(/\b(?:number|option|result|pick|position)\s+(one|two|three|four|five)\b/g, (_, n) => positions[intelNumberWords[n]-1])
    .replace(/\brunner[ -]up\b/g,'second')
    .replace(/\b(?:one|car|option) (?:at|on) the (top|bottom)\b/g, (_, edge) => edge === 'top' ? 'first' : 'last')
    .replace(/(?:#|(?:number|option|result|position|pick|rank)\s+)([1-5])\b|\b([1-5])(?:st|nd|rd|th)\b/g, (_, a, b) => positions[Number(a || b)-1])
    .replace(/\b(?:top|first) (?:two|2)\b/g,'first and second')
    .replace(/\b(?:last|bottom) (?:two|2)\b/g, () => previous.items.length > 1 && previous.items.length <= 5 ? positions[previous.items.length-2]+' and last' : 'last two'));
  if(text.length>130 || !/\b(?:first|second|third|fourth|fifth|last)\b/.test(text))return null;
  let rest=text,indices=[];
  rest=rest.replace(/\b(first|second|third|fourth|fifth|last)\b/g,(_,word)=>{indices.push(ordinals[word]);return ' ';});
  if(!indices.length || indices.length>2 || new Set(indices).size!==indices.length)return null;
  const displayed=previous.items.map(item=>intelIndex().byId.get(item.id));
  if(!displayed.every(r=>r && intelTableOf(r)==='vehicles'))return null;
  if(rest.trim().split(/\s+/).some(w=>w && !/^(?:a|an|the|and|or|vs|versus|compare|difference|between|with|to|against|how|does|do|they|it|much|is|are|cost|costs|price|registration|fee|register|cheaper|expensive|fast|speed|faster|quickest|seats|seat|many|people|fit|carry|have|has|which|of|those|ones|one|car|vehicle|result|option|pick|entry|on|in|your|list|where|find|can|i|get|tell|me|about|show|details|what|whats|please)$/.test(w)))return null;
  const selected=indices.map(i=>displayed[i]);
  if(selected.some(r=>!r))return intelUnknown('That result is outside the list I just showed.',{query:previous.query});
  if(!selected.every(intelAllowed))return intelHiddenAnswer();
  const key=/\b(?:price|costs?|registration|fee|register|cheaper|expensive|how much)\b/.test(text)?'price':/\b(?:speed|fast|faster|quickest)\b/.test(text)?'speed':/\b(?:seats?|people|fit|carry)\b/.test(text)?'seats':'';
  if(indices.length===2)return intelCompareAnswer(selected,key);
  return intelItemAnswer([{row:selected[0],weight:1}],key?[key]:[],/\b(?:where|find|get)\b/.test(text)?'where':'');
}
// A conservative typo match for a *whole* place or pin name. Equally near
// alternatives stay unresolved. Short common words must match exactly.
function intelGeoSpelling(term,table) {
  if(term.length<5 || term.length>65) return null;
  const tokens=term.split(' ');let answer=null;
  for(const [key,value] of table) {
    if(Math.abs(key.length-term.length)>1 || key[0]!==term[0])continue;
    const parts=key.split(' ');
    if(parts.length!==tokens.length)continue;
    let changed=0;
    if(!parts.every((p,i)=>p===tokens[i] || ++changed===1 && p.length>=5 && intelDistance(p,tokens[i],1)<=1))continue;
    if(answer && answer.key!==key)return null;
    answer={key,value};
  }
  return answer;
}
// Replace names with their roles before evaluating the relation between them.
// Overlapping words inside a landmark belong to its name, including district
// names and words such as "station". Coordinates always come from a real row.
var intelReplacementModel = {"names":["firstDistrict","lastDistrict","-"],"dim":768,"scale":[0.01472843,0.0131326,0.01036092],"bias":[0.5496973,-0.05660183,0.28091689],"weights":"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","min":0.8,"gap":0.24,"vocab":"I about across am and away before behind but change choose districtname drop for forget from give in instead into is it keep leave left look make me meant move not now of out over place please rather replace replaces results right scratch search searching show stop switch than that the this time to trade try use want was where with wrong"}; // fitted by review/intel-eval/train-location.py
var intelLandmarkAliases, intelRelationVocabulary;
var intelRelationModifiers = new Set(('lets also back swap rather heading headed redo repeat elsewhere over list results '+
  'filter narrow restrict focus check district districts neighborhood neighbourhood town city point based leave leaving '+
  'depart departing located stood walk walking shortest away nearer stationed currently previous before exactly searching yet ah oh alright okay centre center middle').split(' '));
function intelLandmarkTerms() {
  if (intelLandmarkAliases) return intelLandmarkAliases;
  const terms = new Map();
  for (const [name, rows] of intelGeoNames()) {
    if (!name || name.length < 3) continue;
    const aliases = new Set([name, name.replace(/^the /, ''),
      name.replace(/\binternational\b/g, 'intl'), name.replace(/\bsaint\b/g, 'st')]);
    const short = name.replace(/ (?:international airport|railway station|train station|shopping mall|medical cent(?:er|re)|visitor cent(?:er|re)|entrance sign|billboard|sign)$/, '');
    if (short.split(' ').length >= 2) aliases.add(short);
    if (rows.some(row => /^(?:Airport|Landmark|Named place|Hospital)$/.test(row.type))) {
      const parts = name.split(' ').filter(w => !['the','of','and','at'].includes(w));
      if (parts.length >= 3 && parts.length <= 6 && parts.every(w=>/^[a-z]{2,}$/.test(w))) {
        aliases.add(parts.map(w=>w[0]).join(''));
      }
    }
    for (const alias of aliases) {
      const existing = terms.get(alias);
      terms.set(alias, existing ? existing.concat(rows) : rows);
    }
  }
  // A full published name wins over a shortened name of another pin.
  for (const [name, rows] of intelGeoNames()) terms.set(name, rows);
  intelLandmarkAliases = terms;
  return terms;
}
function intelFromPin(query, pin) {
  if (!intelPinOk(pin) || !intelTextOk(pin.name)) return intelHiddenAnswer();
  return intelPinsAnswer({...query,type:'pins',exactPoint:true,near:'',awaitingOrigin:false,offset:0,
    place:{point:true,x:pin.x,y:pin.y,label:discoveryName(pin),anchorId:pin.id}});
}
function intelCorrectionFrame(text) {
  // Keep cue order on each side of the two mentions. Bagging two identical
  // place tokens otherwise makes opposite corrections look nearly identical.
  const aliases = {was:'former',earlier:'former',before:'former',previous:'former',old:'former',
    now:'current',currently:'current',today:'current',wrong:'wrong',meant:'choose',
    use:'choose',pick:'choose',select:'choose',want:'choose',try:'choose',keep:'choose',
    scratch:'drop',forget:'drop',left:'leave',into:'to',towards:'to',swap:'replace'};
  let mentions=0;
  const content=normalise(text).split(' ').flatMap(word=>{
    if (word==='districtname') return [++mentions===1?'firstplace':'secondplace'];
    if (aliases[word]) return [aliases[word]];
    return /^(?:not|rather|instead|than|of|drop|leave|out|from|to|with|for|over|choose|right|switch|change|replace|replaces|both|between|either|or|compare|distance|route|drive|travel|far|long|bigger|nearer)$/.test(word)?[word]:[];
  });
  return mentions===2 ? content.join(' ') : 'unresolved mention';
}
// Both kinds of map correction have the same ordering: "X, not Y" chooses
// the first mention, "replace X with Y" the second. Never decide between
// alternatives the player merely compared.
function intelReplacement(frame) {
  if (/\b(?:either|both|between|as well as|or|compare)\b/.test(frame)) return -1;
  if (/\bdistrictname (?:rather than|instead of|in place of|not) districtname\b/.test(frame) ||
      /\b(?:to districtname from|(?:swap|put) in districtname for) districtname\b/.test(frame)) return 0;
  if (/\b(?:from|out of|drop|leave) districtname (?:out |and |over |across )*(?:to|into|try|use) districtname\b/.test(frame) ||
      /\b(?:replace districtname with|(?:trade|exchange|swap) districtname for) districtname\b/.test(frame)) return 1;
  const kind=intelGeoClass(intelCorrectionFrame(frame),intelReplacementModel);
  return kind==='firstDistrict' ? 0 : kind==='lastDistrict' ? 1 : -1;
}
// Keep the district/category model for ordinary searches. The specialised fit
// only decides whether a known landmark replaces the origin of an existing list.
var intelOriginVocabulary;
function intelMovedOrigin(text,query) {
  if (!query?.pins || !/\b(?:setting|set off|set out|leaving|depart\w*|parked|pulled|arrived|heading|head out|distances?|base|relative|start\w*|from|standing|outside|stopped|moved|over at|got to|(?:my|our) (?:new )?(?:marker|position|location)|as (?:my |our |the )?reference)\b/.test(text)) return null;
  const hits=intelGeoLex(text,intelLandmarkTerms(),12);
  if (hits.length!==1 || hits[0].n<2 || intelIndex().pinWords.has(hits[0].phrase)) return null;
  const words=text.split(' '), hit=hits[0];
  words.splice(hit.i,hit.n,'landmarkname');
  const frame=words.join(' ');
  if (intelGeoUnavailable.test(frame) || /\b(?:not|never|except|between|either|or|both|why|who|when|route|directions|before|after|which|how far|what is the distance|where is|avoid|drive|north|south|east|west)\b/.test(frame)) return null;
  if (!intelOriginVocabulary) intelOriginVocabulary=new Set(intelOriginTurnModel.vocab.toLowerCase().split(' '));
  if (words.some(w=>!intelGeoNoise.has(w) && !intelOriginVocabulary.has(w))) return null;
  if (intelGeoClass(frame,intelOriginTurnModel)!=='origin') return null;
  const withinArea=query.withinArea || (query.place?.point ? null : query.place);
  const pending={...query,withinArea,place:null,near:'',offset:0};
  return hit.value.length===1 ? intelFromPin(pending,hit.value[0]) : intelGeoNamedAnswer(hit.value,null,pending);
}
function intelMapRelation(plain, previous) {
  const index = intelIndex();
  const last = previous?.query;
  const old = last?.type === 'pins' ? last : last?.previousPins;
  const words = plain.split(' ');
  if (words.length > 36 || previous?.hiddenAll) return null;
  // A distance to the landmark itself is a new subject, even after a list.
  const distance=plain.match(/^how far (?:am i|are we|is it) from (?:the )?(.+?)$/)?.[1];
  if (distance) {
    const rows=intelLandmarkTerms().get(distance);
    if (!rows || index.pinWords.has(distance)) return intelLost(plain);
    const answer=intelGeoNamedAnswer(rows), from=nearestOrigin();
    if (answer.hiddenAll || !answer.query?.id) return answer;
    if (!from) return {...answer,known:false,notes:['Move the map centre to your position to measure the distance.',...answer.notes]};
    const pin=discoveryRecords().byId.get(answer.query.id);
    return {...answer,items:[intelPinItem(pin,from)],notes:['Straight-line distance from your map centre.',...answer.notes]};
  }
  if (last?.pending && last.originChoices?.length) {
    // The district identifies the starting pin. The requested service may be
    // in a different district, so leave its search boundary in pending.
    const choices=last.originChoices.map(id=>discoveryRecords().byId.get(id))
      .filter(row=>row && intelPinOk(row) && intelTextOk(row.name));
    if (!choices.length) return intelHiddenAnswer();
    if (/^(?:more|previous) starting pins$/.test(plain)) {
      const step=plain.startsWith('more')?5:-5;
      return intelGeoNamedAnswer(choices,null,last.pending,Math.max(0,(last.originOffset||0)+step));
    }
    const number=plain.match(/^(?:(?:use|choose|pick|take|the) )*(number|option|pin|result|choice) ([1-9]\d{0,3})(?: please)?$/);
    if (number) {
      const index=Number(number[2])-1;
      const chosenId=number[1]==='pin' ? last.originChoices[index] : previous.items?.[index]?.id;
      const row=choices.find(pin=>pin.id===chosenId);
      return row ? intelFromPin(last.pending,row) : intelGeoNamedAnswer(choices,null,last.pending,last.originOffset);
    }
    const compass=plain.match(/^(?:(?:use|pick|choose|take|start from|the|one|pin|that|is|furthest|farthest|further|farther|to) )*(north|south|east|west)(?:ern)?(?:most)?(?: (?:one|pin|location|of those|please|instead))*$/);
    if (compass) {
      const dir=compass[1], axis=dir==='north'||dir==='south'?'y':'x';
      const values=choices.map(r=>r[axis]);
      const extreme=dir==='north'||dir==='west'?Math.min(...values):Math.max(...values);
      const selected=choices.filter(r=>r[axis]===extreme);
      if (selected.length===1) return intelFromPin(last.pending,selected[0]);
      const answer=intelGeoNamedAnswer(selected,null,last.pending);
      return {...answer,headline:'These starting pins are equally far '+dir+'. Which one do you mean?'};
    }
    const reply=plain.replace(/^(?:(?:yes|no|actually|sorry|please|use|choose|take|from|in|over|the|one|at|i meant|i mean) )+/,'')
      .replace(/ (?:one|branch|location|district|instead|please)$/,'');
    let area=index.places.get(reply);
    const mentioned=intelGeoLex(plain,index.places);
    if (!area && mentioned.length && mentioned.length<=2) {
      const frame=words.slice();
      for (const hit of mentioned.slice().reverse()) frame.splice(hit.i,hit.n,'districtname');
      // A noun describing a new service starts a new search. Only resolve
      // a district as a choice if the rest refers to the starting pin.
      if (frame.every(w=>intelGeoNoise.has(w) || /^(?:districtname|im|mean|meant|choose|chose|pick|picked|select|selected|use|using|branch|location|starting|start|origin|landmark|building|address|nearer|over|rather|located|specifically|by|sorry|yes|no|its|itself|thats)$/.test(w))) {
        const side=mentioned.length===1?0:intelReplacement(frame.join(' '));
        if (side>=0) area=mentioned[side].value;
      }
    }
    if (area && !area.point && intelTextOk(area.label)) {
      const matches=choices.filter(row=>row.district===area.label ||
        (row.area||'').split(',').some(name=>normalise(name)===normalise(area.label)));
      if (matches.length===1) return intelFromPin(last.pending,matches[0]);
      if (!matches.length) return {...intelGeoNamedAnswer(choices,null,last.pending,0,false),known:false,
        headline:'None of those starting pins is in '+area.label+'. Which marked location did you mean?'};
      return intelGeoNamedAnswer(matches,null,last.pending);
    }
  }
  if (last?.awaitingOrigin && old) {
    const withinArea=old.withinArea || (old.place && !old.place.point ? old.place : null);
    const query={...old,type:'pins',withinArea,exactPoint:true,includeOrigin:old.includeOrigin!==false};
    const name = plain.replace(/^(?:i meant |sorry |actually |use |measure from |from |start at |starting at |i am |im |standing |at |by |outside |the )+/,'').replace(/ (?:instead|please)$/,'');
    const centre = name.match(/^(?:(?:estimated |district |map )*cent(?:re|er) of (.+)|(.+?) (?:district )?cent(?:re|er))$/);
    const district = index.places.get(centre ? centre[1] || centre[2] : name.replace(/^in /,''));
    if (district?.district && intelTextOk(district.label)) {
      if (!centre) return intelAskOrigin(query, district);
      return intelPinsAnswer({...query,near:'',awaitingOrigin:false,offset:0,
        place:{point:true,x:district.x,y:district.y,estimatedArea:district.label,label:'the estimated centre of '+district.label,
          read:'The district centre is estimated from its map pins.'}});
    }
    const rows = intelLandmarkTerms().get(name);
    if (rows && !index.pinWords.has(name)) {
      if (rows.length > 1) return intelGeoNamedAnswer(rows,null,query);
      return intelFromPin(query,rows[0]);
    }
    if (centre || /^(?:i am |im )?(?:standing |starting )?(?:at |outside )/.test(plain) &&
        !/\b(?:where|find|which|what|show|need|nearest|closest|start over)\b/.test(plain))
      return intelAskOrigin(query, null, true);
  }
  // A complete starting-point instruction carries the existing result filters.
  // Resolve the entire name so that a longer, unknown landmark cannot match
  // a familiar place hidden inside it.
  const priorSearch=last?.pending || old;
  if (priorSearch?.pins || priorSearch?.exactPoint) {
    const originWord='(?:starting (?:point|location|landmark|position|spot)|start(?:ing place)?|origin|anchor|reference point|point of departure|departure (?:point|spot)|search cent(?:re|er))';
    const role='(?:(?:the|my|our|a|new|different) )*'+originWord;
    const subject=plain.replace(/^(?:(?:actually|sorry|please|now|same search|this time|instead|can you|could you|would you|lets) )+/, '')
      .replace(/ (?:so )?(?:what|which)(?: (?:one|of (?:them|those|these)))? (?:is|would be) (?:the )?(?:nearest|closest)(?: to (?:me|us|there|that))?(?: now| please)?$/,'')
      .replace(/(?: (?:instead|now|please|this time|for me|again))+$/,'');
    const name=subject.match(new RegExp('^(?:make|let) (.+?) (?:(?:be|as) )?'+role+'$'))?.[1]
      || subject.match(/^(?:start|restart|begin|centre|center|base|focus|repeat|try|redo|rerun|recalculate|run|measure|do|calculate|work out|work (?:that|it|those) out)(?: (?:my|our|this|that|it|those|these|the|same|again|new|search|list|results|distances|distance|question|calculation|everything|thing|ones|starting))* (?:from|at|on|around|relative to) (.+)$/)?.[1]
      || subject.match(/^(?:assume |say |what if )?(?:i am|im|we are|my character is|my marker is|my location is) (?:now |right |currently |standing |parked |over )*(?:at|beside|by|outside|near) (.+)$/)?.[1]
      || subject.match(/^(?:(?:i|we) (?:am |are |have |just |will be |would be )*|im |ive )?(?:set off|set out|leave|leaving|depart|departing|pull(?:ed)? up|parked|arrived|start(?:ing)?) (?:from|outside|at|beside|by) (.+)$/)?.[1]
      || subject.match(new RegExp('^(?:run|redo|try|repeat) (?:that|it|the search) with (.+?) as '+role+'$'))?.[1]
      || subject.match(/^(?:go by|use|measure from) (?:my|our|the) (?:departure|starting point|position|location) (?:at|from) (.+)$/)?.[1]
      || subject.match(new RegExp('^(?:(?:move|switch|change|set) '+role+' to|'+role+' is|(?:(?:recalculate|recompute|rerun|redo|run|measure)(?: (?:it|that|the search|again))?|start over|start measuring) from) (.+)$'))?.[1]
      || subject.match(new RegExp('^(?:use|take|choose|pick|set|adopt|make|select|mark|put) (.+?) as '+role+'$'))?.[1]
      || subject.match(new RegExp('^(.+?) is '+role+'$'))?.[1];
    if (name) {
      const rows=intelLandmarkTerms().get(name) || intelLandmarkTerms().get(name.replace(/^the /,''));
      const withinArea=priorSearch.withinArea || (priorSearch.place?.point ? null : priorSearch.place);
      const pending={...priorSearch,withinArea,place:null,near:'',offset:0};
      if (rows && !index.pinWords.has(name)) return rows.length===1 ? intelFromPin(pending,rows[0]) : intelGeoNamedAnswer(rows,null,pending);
      if (!index.places.has(name) && !intelGeoUnavailable.test(name) && !/\b(?:instead of|rather than|between|with|or)\b/.test(name)) {
        return intelAskOrigin(pending, null, true);
      }
    }
    const moved=intelMovedOrigin(plain,priorSearch);
    if (moved) return moved;
  }
  if (last?.awaitingService && last.id) {
    const subject = plain.replace(/^(?:an? |the |i meant |actually |look for |find )+/,'').replace(/ (?:please|instead)$/,'');
    const pins = index.pinWords.get(subject);
    const pin = discoveryRecords().byId.get(last.id);
    if (pins && pin) {
      return intelFromPin({pins,includeOrigin:true},pin);
    }
  }
  const proximity = /\b(?:close(?:st|r)?|near(?:est|by|er)?|distance|proximity|vicinity|beside|around|from|starting|stood|standing|outside|next to|by|reference point)\b/.test(plain);
  if (!old?.pins && !proximity && !/\b(?:in|within|across|over in|district|area)\b/.test(plain)) return null;
  const slots = [];
  function addSlot(hit, role) {
    const end = hit.i + hit.n;
    if (!slots.some(s => s.i < end && hit.i < s.i + s.n)) slots.push({...hit, role});
  }
  const keepingOrigin = /\b(?:same (?:origin|starting point|reference point)|keep (?:the |my |that )?(?:origin|starting point))\b/.test(plain);
  const changingArea = old?.pins && (keepingOrigin || /\b(?:switch|change|move|instead|rather than|same search|restrict|limit|filter)\b/.test(plain) &&
    !/\b(?:near(?:est|er|by)?|close(?:st|r)?|distance|start|starting|outside|standing|measure|origin)\b/.test(plain)) &&
    intelGeoLex(plain,index.places).length>0;
  const correctingOrigin=old?.exactPoint && /\b(?:replace|instead|rather than|switch|change|meant)\b/.test(plain);
  if (proximity || correctingOrigin) {
    for (const hit of intelGeoLex(plain, intelLandmarkTerms(), 12)) {
      const lead = words.slice(Math.max(0,hit.i-4),hit.i).join(' ');
      if (changingArea && index.places.has(hit.phrase)) continue;
      const namesOrigin = /\b(?:at|from|near|by|beside|outside|opposite|close to|closest to|nearest to|next to)(?: the)?$/.test(lead);
      if (index.places.has(hit.phrase) && /\b(?:in|within|across|search|district of|filter to|(?:centre|center|middle) of)(?: the)?$/.test(lead)) continue;
      if (index.pinWords.has(hit.phrase) || (index.places.has(hit.phrase) &&
          !/\b(?:nearest|closest|distance|starting|from|outside|standing)\b/.test(plain))) continue;
      if (hit.n === 1 && (!namesOrigin || index.places.has(hit.phrase) || intelGeoNoise.has(hit.phrase) ||
          !hit.value.some(row => ['Airport','Hospital','Named place','Landmark'].includes(row.type)))) continue;
      addSlot(hit, 'landmarkname');
    }
  }
  const areas = intelGeoLex(plain, index.places);
  if (!areas.length && old?.pins) {
    const phrase = plain.match(/\b(?:switch to|try|look in|over in|for|in|what about|how about) (.+?)(?: instead| please| now| this time)?$/)?.[1];
    const match = phrase && intelGeoSpelling(phrase, index.places);
    if (match) {
      const start = (' '+plain+' ').lastIndexOf(' '+phrase+' ');
      const pos = plain.slice(0,start).trim().split(' ').filter(Boolean).length;
      areas.push({i:pos,n:phrase.split(' ').length,value:{...match.value,read:'I read the area as '+match.value.label+'.'}});
    }
  }
  if (proximity && !slots.some(s => s.role === 'landmarkname')) {
    const phrase = plain.match(/\b(?:starting (?:at|from)|standing (?:at|outside)|from|outside|next to|closest to|nearest to|beside|near) (?:the )?(.+?)(?= (?:which|what|where|find|show|is there|give me)\b|$)/)?.[1]?.replace(/ (?:please|instead)$/,'');
    if (phrase?.split(' ').length >= 2 && !index.places.has(phrase) && !index.pinWords.has(phrase)) {
      const match = intelGeoSpelling(phrase, intelGeoNames());
      if (match) {
        const start = (' '+plain+' ').indexOf(' '+phrase+' ');
        const pos = plain.slice(0,start).trim().split(' ').filter(Boolean).length;
        addSlot({i:pos,n:phrase.split(' ').length,value:match.value},'landmarkname');
      }
    }
  }
  let referenceArea;
  for (const hit of areas) {
    const lead=words.slice(Math.max(0,hit.i-4),hit.i).join(' ');
    const byArea = !changingArea && proximity && /\b(?:from|at|beside|outside|nearest to|closest to|close to|to|(?:centre|center|middle) of)(?: the)?$/.test(lead) &&
      Number.isFinite(hit.value.x) && Number.isFinite(hit.value.y) && !slots.some(s=>s.role==='landmarkname');
    if (byArea) {
      referenceArea=hit.value;
      addSlot(hit,'landmarkname');
    } else addSlot(hit,'districtname');
  }
  for (const hit of intelGeoLex(plain, index.pinWords)) addSlot(hit, 'servicename');
  // Infer a service expressed as an activity only inside a recognised geographic
  // request. Keep every other word in the frame so unknown qualifiers survive.
  if (!slots.some(s => s.role === 'servicename') && slots.length && intelGeoModel?.support) {
    const uncovered = words.map((w,i) => slots.some(s => s.i <= i && i < s.i+s.n) ? '' : w);
    const target = uncovered.filter(w => w && !intelGeoNoise.has(w) &&
      !/^(?:standing|outside|starting|leave|distance|shortest|currently|point|sort|walk)$/.test(w)).join(' ');
    // With two boundaries and a previous list, "trade X for Y" changes the
    // district. A transition verb alone does not change ATMs into book swaps.
    const correctingDistrict=old?.pins && slots.filter(s=>s.role==='districtname').length===2;
    const key = !correctingDistrict && intelGeoClass(target);
    if (key) {
      const support = intelGeoModel.support[intelGeoModel.names.indexOf(key)].split(' ');
      const supported = w => w.length >= 3 && support.some(t =>
        t === w || t.length >= 4 && (w.startsWith(t) || t.startsWith(w)));
      const positions = uncovered.flatMap((w,i) => supported(w) ? [i] : []);
      if (positions.length) {
        const first = positions[0], end = positions.at(-1);
        const continuous = uncovered.slice(first,end+1).every(w => w && (supported(w) || intelGeoNoise.has(w)));
        if (continuous) addSlot({i:first,n:end-first+1,value:index.pinWords.get(key)}, 'servicename');
      }
    }
  }
  const service = slots.filter(s => s.role === 'servicename');
  const regions = slots.filter(s => s.role === 'districtname');
  const origins = slots.filter(s => s.role === 'landmarkname');
  if (!origins.length && !regions.length && (old?.pins || service.length)) {
    const trailing = plain.match(/\b(?:nearest|closest)\b.*?\b(?:to|from)\s+(?:the )?(.+?)$/);
    const leading = plain.match(/^(?:starting (?:at|from)|standing (?:at|outside)|from|outside) (?:the )?(.+?) (?=which|where|find|show|what)/);
    const unknown = (leading || trailing)?.[1]?.replace(/ (?:instead|please)$/,'');
    if (unknown && !/^(?:me|here|there|my |the map|that |this |it\b|those\b)/.test(unknown) &&
        !index.places.has(unknown) && !intelLandmarkTerms().has(unknown)) {
      const begin = plain.split(' ').length - unknown.split(' ').length;
      const outside = leading ? service.find(s=>s.i>=leading[0].trim().split(' ').length) : service.find(s=>s.i<begin);
      const wanted = outside?.value || old?.pins;
      if (wanted) {
        const referring=old?.pins && (!outside || /\b(?:those|these|of them|from the list)\b/.test(plain));
        const withinArea=referring ? old.withinArea || (old.place && !old.place.point ? old.place : null) : null;
        return intelAskOrigin({...(referring ? old : {}),place:null,pins:wanted,withinArea,
          includeOrigin:(!referring || old.includeOrigin!==false) && !/\b(?:another|other|different)\b/.test(plain)}, null, true);
      }
    }
  }
  if (origins.length > 2 || regions.length > 2 || new Set(service.map(s=>s.value.label)).size > 1) return null;
  if (!origins.length && !regions.length && !(old?.pins && service.length)) return null;
  const tokens = words.slice();
  for (const slot of slots.sort((a,b)=>b.i-a.i)) tokens.splice(slot.i,slot.n,slot.role);
  const frame = tokens.join(' ');
  // An explicit edit to a district can omit both the service and 'in'.
  // Only consume a complete edit. Keep the original point when narrowing its list.
  if(old?.pins && !origins.length && !service.length && regions.length && regions.length<=2) {
    const change=frame.replace(/^(?:(?:please|actually|now|instead|ok|sorry|can you|could you|would you|this time) )+/,'')
      .replace(/(?: (?:please|now|instead|this time|after all|for me))+$/,'')
      .replace(/^(?:(?:do|ask|run|repeat|try|check) )?(?:the )?same (?:request|thing|question|search|results|list|query|type of place|service)(?: again| but| only| over)* (?:for|in|around|within|inside|across) /,'search in ')
      .replace(/^same search /,'');
    const single=/^(?:make (?:it|that|the district)|switch(?: over)? to|change (?:it |that |the district )?to|(?:search|try|check|look|use|show|repeat|redo|rerun|run)(?: (?:the search|the same search|it|those|that|again))?(?: over)?(?: in| for)?|same (?:request|thing|search) (?:but |only )?(?:in|for)|move (?:the search|it) to) districtname$/;
    const edit=/^(?:forget|drop|skip|remove|leave|ignore|scratch) districtname(?: and)? (?:look|find|search|check|use|try|show|switch|move)(?: (?:in|to|for))? districtname$/;
    const current=old.withinArea || (!old.place?.point && old.place);
    const target=regions.length===1 && single.test(change) ? regions[0].value :
      regions.length===2 && edit.test(change) && current?.label===regions[0].value.label ? regions[1].value : null;
    if(target && !target.point && intelTextOk(target.label)){
      const scope=old.place?.point ? {withinArea:target} : {place:target,withinArea:null};
      return intelPinsAnswer({...old,...scope,offset:0});
    }
  }
  // Test the remaining words: a direction or "Drive" in a landmark name is
  // part of the origin, while a requested bearing or driving time is a constraint.
  if (intelGeoUnavailable.test(frame) || intelOtherGame.test(frame) ||
      /\b(?:north|south|east|west|radius|ticked|unvisited|unchecked|remaining|collected|how many|total|next five|hours|closed|wheelchair|accessible|cheap|free|minutes|driv\w*|walk time|owns?|gps|why|history|weather|ratings?|price|distance between)\b/.test(frame)) return null;
  // An unrecognised qualifier could be an opening time, another origin, a
  // requested amenity or a new subject. Leave it to the full question engine.
  if (!intelRelationModel?.vocab) return null;
  if (!intelRelationVocabulary) intelRelationVocabulary = new Set((intelRelationModel.vocab+' '+(intelReplacementModel?.vocab||'')).split(' '));
  const extra = tokens.filter(t => t !== 'anything' && !(regions.length===2 && /^(?:trade|exchange|swap|put)$/.test(t)) && !intelGeoNoise.has(t) && !intelRelationVocabulary.has(t) && !intelRelationModifiers.has(t));
  if (extra.length) {
    if (origins.length === 1 && /\b(?:nearest|closest|nearby|starting from|beside|next to)\b/.test(frame)) {
      const candidates=referenceArea?[]:origins[0].value;
      if(candidates.length===1 && intelPinOk(candidates[0]) && intelTextOk(candidates[0].name)) {
        return intelUnknown('I could not match the full request. Which type of place would you like to find near '+discoveryName(candidates[0])+'?',
          {query:{type:'pin',id:candidates[0].id,awaitingService:true}});
      }
      return intelUnknown('Which marked starting point and type of place should I use?');
    }
    return null;
  }
  const kind = intelGeoClass(frame, intelRelationModel);
  const pins = service[0]?.value || old?.pins;
  if (origins.length===2) {
    // Correcting the origin of an existing search is distinct from asking for
    // directions or the distance between two landmarks.
    if (!old?.exactPoint || !old.place?.anchorId || regions.length || !/\b(?:instead|replace|rather than|not|switch|change|meant)\b/.test(frame) ||
        /\b(?:route|directions|journey|trip|between|how far)\b/.test(frame)) return null;
    const correction=frame.replaceAll('landmarkname','districtname');
    const side=intelReplacement(correction);
    const ordered=origins.slice().sort((a,b)=>a.i-b.i);
    if (side<0 || ordered.some(hit=>!Array.isArray(hit.value)) ||
        !ordered[1-side].value.some(pin=>pin.id===old.place.anchorId)) return null;
    const selected=ordered[side].value, query={...old,pins,offset:0};
    return selected.length===1 ? intelFromPin(query,selected[0]) : intelGeoNamedAnswer(selected,null,query);
  }
  const anyPlace = origins.length === 1 && /\b(?:what|anything|places|things|spots)\b/.test(frame) &&
    /\b(?:near|nearby|close|around|nearest|closest)\b/.test(frame);
  if (origins.length) {
    const originChange = old?.pins && !service.length && (old.exactPoint || old.near || old.awaitingOrigin ||
      /\b(?:from|starting|start|outside|standing|my position|my location|origin)\b/.test(frame));
    if ((!pins && !anyPlace) || (!originChange && kind !== 'origin' && !/\b(?:nearest|closest|close|by distance|next to|beside|near|nearby|vicinity|proximity)\b/.test(frame))) {
      // The name has already matched a real origin. Reinterpreting its words as
      // a service in the general parser could send the player to another place.
      if (!referenceArea && origins[0].value.length === 1) {
        const origin = origins[0].value[0];
        if (!intelPinOk(origin) || !intelTextOk(origin.name)) return intelHiddenAnswer();
        return intelUnknown('Which type of place should I look for near '+discoveryName(origin)+'?',
          {query:{type:'pin',id:origin.id,awaitingService:true}});
      }
      return intelUnknown('Which type of place should I measure from that map location?');
    }
    if (regions.length > 1) return null;
    const refiningList = old?.pins && (!service.length || /\b(?:those|these|from the list|of them)\b/.test(frame));
    const priorArea = old?.withinArea || (old?.place && !old.place.point ? old.place : null);
    const withinArea = regions[0]?.value || (refiningList ? priorArea : null);
    if (withinArea && (!intelTextOk(withinArea.label) || withinArea.point)) return null;
    const keepTicks = old?.pins && pins?.label === old.pins.label;
    const query = {type:'pins', pins, withinArea, exactPoint:true, foundMode:keepTicks ? old.foundMode : '',
      includeOrigin:!!pins && !/\b(?:another|other|different|next closest)\b/.test(frame)};
    if(referenceArea) {
      if (!intelTextOk(referenceArea.label)) return intelHiddenAnswer();
      const centre={...referenceArea,point:true,label:referenceArea.point?referenceArea.label:'the map centre of '+referenceArea.label};
      if(!referenceArea.point) { centre.estimatedArea=referenceArea.label; centre.read='The area centre is estimated from its map pins.'; }
      return intelPinsAnswer({...query,place:centre});
    }
    const matches = origins[0].value;
    if (matches.length > 1) return intelGeoNamedAnswer(matches, null, query);
    return intelFromPin(query,matches[0]);
  }
  if (!pins) return null;
  if (!old?.pins && (!regions.length || !service.length)) return null;
  let area = regions[0]?.value;
  if (regions.length === 2) {
    const ordered = regions.slice().sort((a,b)=>a.i-b.i);
    if (/\b(?:either|both|between|as well as|or)\b/.test(frame)) {
      return intelUnknown('Which single district should I search?',{query:{type:'pins',pins,foundMode:old?.foundMode}});
    }
    const side=intelReplacement(frame);
    if (side<0) return null;
    area=ordered[side].value;
  }
  if (area && !area.point && intelTextOk(area.label) && (regions.length===2 || kind === 'district' || frame === 'districtname' ||
      /\b(?:in|within|inside|around|to|over in|only|try|check|about|for) districtname\b/.test(frame))) {
    if (old?.exactPoint && old.place?.point && (keepingOrigin ||
        /\b(?:restrict|limit|filter|those|these|only|results|matches)\b/.test(frame))) {
      return intelPinsAnswer({...old, pins, withinArea:area, offset:0});
    }
    const near = /\b(?:nearest|closest|near me|my (?:map|marker|position))\b/.test(frame) ? 'me' : '';
    return intelPinsAnswer({type:'pins', pins, place:area, near, foundMode:old?.foundMode, count:old?.count});
  }
  if (old?.pins && service.length && !area && kind === 'category' && /\b(?:there|same|instead|switch|about|now|again|district|area|also)\b/.test(frame)) {
    return intelPinsAnswer({...old, pins, offset:0});
  }
  return null;
}
// Keep the activity, including the object of verbs like 'wash' or 'charge'.
// The service fitter uses this same transform in addition to full utterances.
var intelServiceFiller = new Set(('someone somebody anyone who they will locate else public local few some new fresh '+
  'store shops shop towards toward pretty really nearly down almost last drop little bit very enough '+
  'another blue black white green red yellow silver pink orange purple grey gray gold dark light '+
  'id lets hi hey right over back today much').split(' '));
function intelServiceWords(plain) {
  return plain.replace(/\b(?:sports?|muscle|luxury|compact|racing|classic|family|custom) (cars?|trucks?|vans?|bikes?)\b/g,'$1')
    .replace(/\b(?:sedan|coupe|pickup|convertible|hatchback|supercar|motorcycle)s?\b/g,'vehicle')
    .replace(/\b(?:needs|needing)\b/g,'need')
    .split(' ').filter(w=>w && !intelGeoNoise.has(w) && !intelServiceFiller.has(w));
}
// Parse the outside of a request separately from the activity. Directional
// cues must survive even if the words describing the task change.
function intelMapWording(plain) {
  let request=plain.replace(/^(?:(?:hi|hey|please|pls|plz|can you|could you|would you|will you|would you mind|could you please) )+/,'')
    .replace(/(?: (?:pls|plz|please|thanks|thank you|asap|for me|if possible))+$/,'')
    .replace(/\b(?:near|around|close to|from|by|next to|to) (?:where (?:i am|i m|im|we are)(?: at| standing| parked| now| right now)?|(?:my|our|the) (?:current |present )?(?:position|location|map marker|map centre|map center|spot|marker|character))\b/g,'near me')
    .replace(/\b(?:in my vicinity|not far from here|close to here|in the vicinity of me|right around here|near here|here nearby|near me right now|nearby right now)\b/g,'nearby')
    .replace(/\bright here$/,'nearby').trim();
  if (intelGeoByMe.test(request)) request=request
    .replace(/^(?:quick|quickly|urgent|urgently) | (?:quick|quickly|fast|urgent|urgently|right now)$/g,'')
    .replace(/\b(?:that|which) (?:i|we) (?:can|could) (?:use|do|try|visit|go to|reach)$/,'').trim();
  return request;
}
function intelServiceFrame(plain) {
  return intelMapWording(plain)
    .replace(/^(?:mark|highlight|put|drop a pin (?:on|for|at)|point out|map|pin)(?: me)? /,'show ')
    .replace(/^(?:is there )?any chance of /,'any ')
    .replace(/^(?:i|we) could (?:really )?(?:do with|use) /,'i need ')
    .replace(/\b(?:my|our) (?:fuel |gas |petrol )?tanks? (?:is )?(?=(?:almost |nearly |pretty much )?(?:empty|dry|low)\b)/,'my tank is ')
    .replace(/^(?:i am |im |we are |were |i m )?(?:running|driving|riding) on fumes\b/,'low on fuel')
    .replace(/\b(?:that |where )?(?:i|we) (?:could|can) (?:pull|stop|drive|walk|go) (?:in|into|at|to)(?: please)?$/,'')
    .replace(/\b(?:any(?:where| (?:place|spots?|places|one))? |what is |something )?close(?: to (?:here|me|us))?(?: please)?$/,'nearby')
    .replace(/\bwhere (?:can|should|do|could) (?:i|we) (?:go|head)(?: for (?:this|that|it))?(?: please)?$/,'')
    .replace(/\s+/g,' ').trim();
}
// A request can describe the work to be done without naming a category.
// Resolve only complete, single-purpose requests. Preserve other place and
// comparison questions for the full parser, including any unsupported detail.
function intelServiceRequest(plain, scoped=false) {
  if (!intelServiceModel || plain.length>150) return null;
  if (/\b(?:do|does|did|will|when|time|how late)\b.*\bclose(?: (?:today|tonight|early|late|please))?$/.test(plain)) return null;
  plain=intelServiceFrame(plain);
  if (intelGeoUnavailable.test(plain) ||
      /\b(?:no|not|never|except|without|instead|rather|avoid|or|both|between|compared?|remaining|unvisited|already|found|count|many|most|best|free|rating|which chapter|open|closed|time|now open|gps|real|life|ticked|unticked|collected|unfound|found|missing|left|north|south|east|west|owner|owns|phone|stolen|what is|how (?:do|can|to)|can i use|does (?:it|my)|can i sell|change (?:my )?clothes|change (?:my )?outfit)\b|\d/.test(plain)) return null;
  const ask=/^(?:(?:please|hey|can you|could you|would you|help me) )*(?:where|wheres|whereabouts|is there|are there|any|anywhere|somewhere|(?:can|could) (?:(?:i|we) (?:find|get to|reach)|someone|somebody|anyone)|(?:i|we) (?:need|want|would like|could use|could really use|am looking for|are looking for)|want|need|find|locate|take me|show|pin|mark|point me|looking for|nearest|closest|who (?:can|will|do i visit)|which (?:place|shop|store|garage)|give me|looking to)\b/;
  const shortage=/\b(?:out of|down to|almost|empty|last|low on|running low|flat|nearly)\b/.test(plain) &&
    /\b(?:fuel|gasoline|gas|petrol|tank|diesel|battery|charge)\b/.test(plain);
  const need=/^(?:my|our|this|the) (?:\w+ ){1,3}needs? (?:a |an |some )?/.test(plain);
  if(!ask.test(plain) && !shortage && !need && !intelGeoByMe.test(plain))return null;
  const index=intelIndex();
  // Resolve a complete trailing name first. Only a grounded activity may
  // supply the category, and an unknown name must never become statewide.
  const scope=!scoped && plain.match(/^(.+?) (in|within|inside|near|by|beside|next to|close to|closest to|nearest to|from) (?:the )?(.+?)(?: please)?$/);
  if (scope && !/^(?:here|us|me|my marker|my area|town|area)$/.test(scope[3])) {
    const district=/^(?:in|within|inside)$/.test(scope[2]) && index.places.get(scope[3]);
    const matches=!district && !index.pinWords.has(scope[3]) && !index.places.has(scope[3]) &&
      (intelLandmarkTerms().get(scope[3]) || intelLandmarkTerms().get('the '+scope[3]));
    if (district || matches) {
      const pins=intelServiceRequest(scope[1],true)?.query?.pins;
      if (!pins) return null;
      if (district) {
        if (district.point || !intelTextOk(district.label)) return null;
        return intelPinsAnswer({type:'pins',pins,place:district,near:intelGeoByMe.test(scope[1])?'me':''});
      }
      if (/^(?:in|within|inside)$/.test(scope[2])) return null;
      const pending={type:'pins',pins,exactPoint:true,offset:0};
      return matches.length===1 ? intelFromPin(pending,matches[0]) : intelGeoNamedAnswer(matches,null,pending);
    }
  }
  // Remove only self-references and generic context here. Named and unknown
  // geographic constraints must go through the normal origin and district path.
  const subject=plain.replace(/\bplug in\b/g,'plug').replace(/\b(?:on (?:this |the |my )?map|in (?:the |this )?game|in town|in the area|in my area|around here|round here|near (?:me|us|here)|from here|close by|to my marker|nearby)\b/g,' ')
    .replace(/\b(?:hole in (?:the )?wall|cash from (?:a |the )?(?:machine|atm))\b/g,'cash machine')
    .replace(/\s+/g,' ').trim();
  if (/\b(?:in|near|beside|around|from|across|within|past|outside|next to|by|at|beyond|between|toward|towards)\b/.test(subject) ||
      intelGeoLex(subject,index.places).length)return null;
  const words=intelServiceWords(subject);
  if (!words.length || words.length>12) return null;
  // A generic object alone (a vehicle, a card or a machine) is not a service.
  const cashRequest=/\b(?:money|bills|notes|cash|funds)\b/.test(subject) &&
    /\b(?:take|get|draw|pull)\b.*\bout\b/.test(subject);
  if (!cashRequest && !words.some(w=>!/^(?:car|truck|van|bike|suv|vehicle|ride|motorbike|garage|drive|shop|store|station|building|machine|buy|use|change|install|fit|card|money|notes|wall|gear|cover|level|service|services|someone|sell|fix|clean|lot|off|under|with|it|part|parts)s?$/.test(w))) return null;
  // A name with a qualifier outside the predicted category belongs to the
  // landmark resolver. The complete-word check below also covers short names.
  const named=intelGeoLex(subject,intelGeoNames()).some(h=>h.n>1 && !index.pinWords.has(h.phrase));
  if(named && !/\b(?:indoor|underground|covered|multi ?storey|multi ?story)\b/.test(subject))return null;
  const key=intelGeoClass(words.join(' '),intelServiceModel) || intelGeoClass(subject,intelServiceModel);
  if(!key)return null;
  // Bank branches have their own map category. A bank reference on its
  // own is insufficient evidence that the player needs a cash machine.
  if (key==='atm' && /\bbanks?\b/.test(subject) && !cashRequest &&
      !/\b(?:withdraw\w*|atm|cashpoint|machine|teller|cash|banknotes?)\b/.test(subject)) return null;
  if(key==='ev charger' && /\bbatter(?:y|ies)\b/.test(subject) &&
      !/\b(?:flat|low|empty|electric|ev|plug|recharg\w*|charg\w*)\b/.test(subject))return null;
  const terms=intelServiceModel.terms[intelServiceModel.names.indexOf(key)].split(' ');
  if(words.some(w=>!terms.includes(w) && !terms.some(t=>t.length>=3 && (w===t+'s'||w===t+'ed'||w===t+'ing'))))return null;
  const pins=index.pinWords.get(key);
  if(!pins)return null;
  if(scoped)return {query:{pins}};
  const near=intelGeoByMe.test(plain) || /\b(?:from here|round here|in town|local|by me|close by|in (?:the|my) area|near here)\b/.test(plain);
  return intelPinsAnswer({type:'pins',pins,place:null,near:near?'me':''});
}

function intelGeoTurn(question,previous) {
  const raw=String(question||''), radius=raw.match(/\b(?:within|in a radius of|no more than)\s+(\d+(?:\.\d+)?|one|two|three|four|five|ten)\s*(km|kilomet(?:er|re)s?|m|met(?:er|re)s?|miles?)\b(?:\s+(?:away\s+)?(?:of|from))?/i);
  const radiusM=radius && (Number(radius[1])||intelNumberWords[radius[1].toLowerCase()])*(/^k/i.test(radius[2])?1000:/^mi/i.test(radius[2])?1609.344:1);
  if(radius && !(radiusM>0 && radiusM<=100000))return intelUnknown('Choose a distance above zero and up to 100 km on the game map.');
  let plain=intelMapWording(normalise(radius ? raw.replace(radius[0],'near') : raw))
    .replace(/\b(?:in|on|for) (?:gta|grand theft auto) (?:6|vi|six)\b|\bin (?:the|this) game\b/g,' ')
    .replace(/\b(?:near|close to|by|around|from|to) (?:where (?:i am|im|we are)(?: standing)?|(?:my|our) (?:(?:current )?(?:position|location)|character|map marker|marker)|the player)\b/g,'near me')
    .replace(/\b(?:closest|nearest) (?:my (?:current location|current position|map marker)|me)\b/g,'nearest to me')
    .replace(/\b(?:near my spot|around here|over my way|close by|anywhere close|not far from (?:here|me)|in my (?:area|vicinity))\b/g,'nearby')
    .replace(/^i could do with /,'i need ')
    .replace(/^where(?:abouts)? (?:can|could|should|would) (?:i|we) go (?:if (?:i|we) (?:need|want) to|to) /,'where can i ')
    .replace(/\b(?:grab|hop on|jump on) (?:a |the )?(bus|train|ferry)\b/g,'catch a $1')
    .replace(/\s+/g,' ').trim();
  if(!plain || plain.length>260 || intelOtherGame.test(plain) || /\b(?:gta (?:vii|[1-9])|online)\b/.test(plain))return null;
  const availability=plain.match(/^does (.+?) (?:have|contain) (?:any |an? |some )?(.+)$/);
  if (availability && intelIndex().places.has(availability[1]) && intelIndex().pinWords.has(availability[2])) {
    plain='show '+availability[2]+' in '+availability[1];
  }
  const last=previous?.query, mapTurn=last?.type==='pin'||last?.type==='pins', follow=mapTurn && intelGeoFollowCue.test(plain);
  const old=last?.type==='pins'?last:last?.previousPins;
  const signal=/\b(?:where|wheres|whereabouts|find|locate|located|location|locations|map|pin|pins|around|nearest|closest|near|nearby|directions|somewhere|anywhere|within|in|by|(?:north|south|east|west) of|looking for|head to|take me|show me|point me|i need|i want|how many|are there)\b/.test(plain);
  const activity=/^(?:any (?:spots|places) to|anywhere to|i would like to|somewhere to)\b/.test(plain);
  if(!signal && !activity && !follow && !mapTurn && !/\b(?:from|starting|outside|standing|closest)\b/.test(plain))return null;
  // A request for a vehicle's measured performance is not a request for a
  // transport facility, even when it starts with "where can I find".
  if (/\b(?:speed rating|top speed|highest speed|acceleration|off road handling|registration fee|magazine capacity|damage rating)\b/.test(plain)) return null;
  if(/\b(?:real life|real world|irl|actual gps|phone gps)\b/.test(plain) && /\b(?:nearest|closest|directions to|near me|my location|nearby)\b/.test(plain))
    return intelUnknown('I can only locate places on the game map. I do not know your physical location.');
  if(!radius) {
    const relation = intelMapRelation(plain, previous);
    if(relation) return relation;
  }
  if(intelGeoUnavailable.test(plain))return null;
  if(/\b(?:how many|number of)\b/.test(plain) && /\b(?:have to|need to|required|for (?:completion|100)|to (?:complete|finish|unlock))\b/.test(plain))return null;
  if(/\b(?:sell|trade in|fence)\s+(?:my |a |the |stolen |some )*(?:cars?|vehicles?|goods|loot|valuables)\b/.test(plain))return null;
  if(/\b(?:mph|kph|kmh|acceleration|horsepower|top speed|model year|damage rating|seats?|cost to register|in dollars|in years|in seconds)\b/.test(plain))return null;
  if(/^(?:what (?:does|is)|how does|is (?:it|this)|can i use)\b/.test(plain) && !/\b(?:near|nearby|nearest|closest|around|map|pin|district|beside|north|south|east|west|there to (?:see|do))\b/.test(plain))return null;
  if(mapTurn && !previous.hiddenAll && previous.items?.length) {
    const nth=plain.match(/^(?:(?:where(?:s| is)|show(?: me)?|open|directions to|tell me (?:more )?about|take me to|what about|how about|zoom (?:in )?on) )?(?:the |your )?(first|second|third|fourth|fifth|last|1st|2nd|3rd|4th|5th)(?: (?:one|pin|result|place|option|stop))?(?: (?:on (?:the )?map|instead|located|please))?$/);
    if(nth) {
      const ix=({first:0,second:1,third:2,fourth:3,fifth:4,last:previous.items.length-1})[nth[1]]??parseInt(nth[1])-1;
      const row=discoveryRecords().byId.get(previous.items[ix]?.id);
      if(row && last.pending)return intelFromPin(last.pending,row);
      return row?intelGeoNamedAnswer([row],old):intelUnknown('That list has only '+previous.items.length+' visible results.',{query:last});
    }
  }
  const index=intelIndex();
  const about=mapTurn && /\b(?:there|that (?:spot|place|one|area|landmark|building|pin)|near (?:that|it)|around it|from it)\b/.test(plain);
  const trimmed=plain.replace(/^(?:(?:hey |please )?(?:can|could|would) you )?(?:(?:please|tell me|show me|take me to|point me (?:towards?|to)|give me directions to|where exactly is|whereabouts is|wheres|where is|where can i find|where do i find|how (?:can|do) i get to|locate|find|pin|mark|navigate to|directions to|the location of|is there) )+/,'')
    .replace(/ (?:on (?:the |my )?map|is located|can be found|located|please|exactly|map location|location)$/,'').replace(/^where (.+) is$/,'$1').replace(/^the /,'');
  const names=intelGeoNames();let named=names.get(trimmed)||names.get('the '+trimmed);
  // Resolve a full multi-word sign or landmark name inside a short navigation request.
  // A surrounding question about a service, price or person must keep its own subject.
  if(!named && signal && plain.split(' ').length<=24) {
    const matches=intelGeoLex(plain,names).filter(h=>h.n>=2 && !index.pinWords.has(h.phrase) && !index.places.has(h.phrase));
    if(matches.length===1) {
      const h=matches[0],ws=plain.split(' '),outside=[...ws.slice(0,h.i),...ws.slice(h.i+h.n)];
      if(outside.length && outside.every(w=>/^(?:please|could|would|can|you|we|i|me|my|put|place|pin|point|to|at|where|wheres|exactly|is|located|locate|find|the|on|in|game|map|for|show|open|directions|take|there|how|do|get|mark|which|district|area|neighborhood|neighbourhood|does|belong|sit|sits|tell)$/.test(w)))
        return intelGeoNamedAnswer(h.value);
    }
  }
  if(!named && !index.names.has(trimmed) && !index.pinWords.has(trimmed) && !index.places.has(trimmed) && /^(?:where|wheres|whereabouts|locate|directions to|take me to)\b/.test(plain) && trimmed!==plain && !/\b(?:in|near|around|from|closest|nearest|can|could|which|should|my|how)\b/.test(trimmed))
    named=intelGeoSpelling(trimmed,names)?.value;
  if(signal && named && !index.pinWords.has(trimmed) && !index.places.has(trimmed) && (!index.names.has(trimmed) || named.some(p=>/^(Named place|Landmark|City \/ Town)$/.test(p.type))))return intelGeoNamedAnswer(named);
  // A terse catalogue title followed by "location" goes through existing record
  // lookup. A single category word inside the title cannot settle its meaning.
  if(!mapTurn && /^(?:[a-z0-9]+ ){1,5}(?:locations?|map pin)$/.test(plain))return null;
  // Pin names may contain a category or district. Resolve "near <named pin>" as
  // an origin before classifying what the player wants to find.
  let anchor=null,rest=plain,regionCentre=null;
  const direction=plain.match(/\b(north|south|east|west)(?:ward)? of (?:the )?(.+?)(?: please)?$/);
  const relative=direction ? [direction[0],direction[2]] : plain.match(/\b(?:near(?:est to)?|closest to|beside|by|around|close to|starting (?:at|from)|from|next to)\s+(?:the )?(.+?)(?: on the map| please)?$/);
  if(direction)relative.index=direction.index;
  if(relative && index.places.has(relative[1]) && (radius || direction || /\b(?:nearest|closest)\b/.test(plain))) {
    const area=index.places.get(relative[1]);
    if(intelTextOk(area.label) && Number.isFinite(area.x) && Number.isFinite(area.y)) {
      regionCentre={...area,label:area.point?area.label:'the map centre of '+area.label,point:true,district:'',area:'',estimatedArea:area.point?'':area.label,read:area.point?'':'The area centre is estimated from its map pins.'};
      rest=plain.slice(0,relative.index);
    }
  }
  if(relative && !index.places.has(relative[1]) && !index.pinWords.has(relative[1])) {
    const match=names.get(relative[1])||names.get('the '+relative[1]);
    if(match && match.length===1) {
      if(!intelPinOk(match[0]) || !intelTextOk(match[0].name))return intelHiddenAnswer();
      anchor=match[0];rest=plain.slice(0,relative.index);
    } else if(match && match.length>1) {
      const before=plain.slice(0,relative.index);
      const wanted=intelGeoLex(before,index.pinWords).at(-1)?.value || index.pinWords.get(intelGeoClass(before));
      if(wanted)return intelGeoNamedAnswer(match,null,{pins:wanted,radiusM:radiusM||0,bearing:direction?.[1]||''});
    }
  }
  if(!anchor && about && last?.type==='pin') {
    const p=discoveryRecords().byId.get(last.id);
    if(p && intelPinOk(p))anchor=p;
  }
  const mapBearing=direction && /^(?:me|here|my (?:map |map's )?(?:marker|location|position|centre|center))$/.test(direction[2]);
  if(mapBearing)rest=plain.slice(0,direction.index);
  if(direction && !anchor && !regionCentre && !mapBearing)return intelUnknown('I need a single marked place or your map centre to measure that direction.');
  // The action model can refine a displayed list, but cannot start a new topic,
  // change a save, or assign a category to an unrelated question.
  const explicitAct=old?.pins && (/^(?:(?:search|check|try|show|across|for|in|on) )?(?:the )?(?:whole map|entire map|all districts|statewide|anywhere)(?: instead| please)?$/.test(plain)?'everywhere':
    /^(?:(?:please |can you )?(?:show|give|list) (?:me )?)?(?:more|other|next (?:few|five|page|set))(?: (?:results|options|pins|from that list|of those|please|of results))*$/.test(plain)?'more':null);
  const act=explicitAct || (old?.pins && !previous?.hiddenAll && plain.split(' ').length<=16 &&
    !/\b(?:who|why|when|price|time|best|fastest|car|mission|how do i|save|delete|mark as|mark them)\b/.test(plain) &&
    (intelGeoFollowCue.test(plain)||/\b(?:those|these|them|those|results|count|many|least|closest|nearest|distance|sort|show|filter|list|region|whole map|ticks?|visited|checked|marked|done|more|unchecked)\b/.test(plain))
    ? intelGeoClass(plain,intelTurnModel):null);
  let localPlaces=intelGeoLex(rest,index.places);
  if(!localPlaces.length) {
    const region=rest.match(/\b(?:in|within|near|around|across) (?:the )?(.+?)(?: area| district| instead| please)?$/)?.[1];
    const fix=region && intelGeoSpelling(region,index.places);
    if(fix)localPlaces=[{phrase:region,value:{...fix.value,read:'I read the area as '+fix.value.label+'.'}}];
  }
  // Two distinct place qualifiers can be nested in the original parser. Do
  // not collapse them to one or silently accept an unrelated second place.
  if(localPlaces.length>1)return null;
  let place=localPlaces[0]?.value;
  if(place && !intelTextOk(place.label))return intelHiddenAnswer();
  if(place) rest=(' '+rest+' ').replace(' '+localPlaces[0].phrase+' ',' ').trim();
  let hits=intelGeoLex(rest,index.pinWords);
  if (!hits.length && (signal || place)) {
    const subject=rest.split(' ').filter(word=>!intelGeoNoise.has(word)).join(' ');
    if (subject && subject.split(' ').length <= 4 && !index.names.has(subject) && !names.has(subject)) {
      const fix=intelGeoSpelling(subject,index.pinWords);
      if (fix && (' '+rest+' ').includes(' '+subject+' ')) {
        rest=(' '+rest+' ').replace(' '+subject+' ',' '+fix.key+' ').trim();
        hits=intelGeoLex(rest,index.pinWords);
      }
    }
  }
  const specific=hits.filter(h=>!['store','stores','shop','shops','station','stations'].includes(h.phrase));
  const chosen=specific.length?specific:hits;
  const seeking=rest.match(/\b(?:hunting for|look for|looking for|browse|shop for|pick up|collect)\s+(.+)$/);
  const sought=seeking && intelGeoClass(seeking[1]);
  const soughtPins=sought && index.pinWords.get(sought);
  const mixed=new Set(chosen.map(h=>h.value.label)).size>1;
  const readTail=()=>intelGeoClass(rest.split(' ').filter(w=>!intelGeoNoise.has(w)).join(' '));
  const resolved=mixed && (sought || readTail()), resolvedPins=resolved && index.pinWords.get(resolved);
  if(mixed && (!resolvedPins || !chosen.some(h=>h.value.label===resolvedPins.label)))return null;
  let pins=resolvedPins||chosen[0]?.value;
  let leftover=' '+rest+' ';
  for(const hit of hits)leftover=leftover.replace(' '+hit.phrase+' ',' ');
  let tail=leftover.trim().split(/\s+/).filter(t=>t && !intelGeoNoise.has(t));
  const personal=!!(old && /\b(?:remaining|unvisited|unticked|unfound|(?:not|havent|already) (?:yet )?(?:found|visited|collected|ticked))\b/.test(plain));
  const nearest=!!radius||!!mapBearing||intelGeoByMe.test(plain)||act==='nearest', counting=/\b(?:how many|count|total|number of)\b/.test(plain)||act==='count';
  const refinement=mapTurn && (follow || about || personal || nearest || counting || act || /^in\b/.test(plain) || !!place && !tail.length);
  // Unknown named areas and unsupported constraints must not become state-wide results.
  const qualifier=leftover.trim().replace(/\s+/g,' ').match(/\b(?:in|within|outside|near|around|beside|from)\s+(?!(?:me|here|there|my|the game|the map|that area|that district|that list|the list|this area|us|a machine|an atm)\b)(.+)$/);
  // "Coins from a ship" describes the collectible. Check the learned category
  // vocabulary before treating an indefinite noun as an unresolved location.
  const descriptive = sought && qualifier && /^from (?:a|an) /.test(qualifier[0]) &&
    qualifier[1].split(' ').every(word=>intelGeoNoise.has(word) ||
      intelGeoModel.support[intelGeoModel.names.indexOf(sought)].split(' ').includes(word));
  // A container can be part of the collectible description. Require the
  // model to agree and the entire phrase to end at the container noun.
  const container=qualifier && /^in (?:an? |the )?(?:glass )?bottles?$/.test(qualifier[0]) &&
    /\b(?:letters?|notes?|messages?)\b/.test(rest) && readTail()==='message in a bottle';
  const unknownArea=!place && !anchor && qualifier && !descriptive && !container && tail.length;
  if(unknownArea && (pins || refinement)) {
    const wanted=pins||old?.pins;
    return intelUnknown('I could not match that area to the game map. Which district or marked place do you mean?',{
      query:wanted?{type:'pins',pins:wanted,awaitingOrigin:nearest}:null,links:[{label:'Open the map',href:'#discover'}]});
  }
  // A noisy request with an exact noun may ask something other than a location.
  if(pins && tail.length && !tail.every(w=>/^(closest|walking|distance|nearest|couple|few|recommend|recommendations|spots|markers|options|need|ones|nearer|further|farther|buy|new|public|outdoor)$/.test(w))) {
    const key=sought || resolved || readTail(), reading=index.pinWords.get(key);
    if(!reading || !(soughtPins || chosen.some(h=>h.value.label===reading.label)))return null;
    const terms=(intelGeoModel?.support?.[intelGeoModel.names.indexOf(key)]||'').split(' ');
    if(tail.some(w=>!intelGeoNoise.has(w) && !/^(?:collect|buy|browse|away|public|outdoor|look|hunting|illustrated|new|catch|board)$/.test(w) && !terms.some(t=>t.length>=3 && (w.startsWith(t)||t.startsWith(w)))))return null;
    pins=reading;
  }
  if(!pins && !explicitAct && tail.length && (!act || !/^(?:show|give|which|how many|only|just|sort|count|include|exclude|hide|remove|next|keep|list|any more|are there more)\b/.test(plain)) && (signal || activity || follow)) {
    // A definite name can have a location in a guide without a pin of its own.
    if(!refinement && !nearest && !place && /^(?:where (?:exactly )?is|wheres|whereabouts is|locate) (?:the |that |this )/.test(plain))return null;
    let key=intelGeoClass(tail.join(' '));
    if (!key) {
      // Some short subjects lose their meaning without the action ("get a
      // trim"). Score the complete request with its geographical slots removed.
      // Require support for every remaining content word before using this path.
      const full=intelGeoClass(rest);
      const evidence=full && intelGeoModel.support[intelGeoModel.names.indexOf(full)].split(' ');
      if (evidence && tail.every(w=>evidence.includes(w) || ['fresh','new','another'].includes(w))) key=full;
    }
    if(key) pins=index.pinWords.get(key);
  }
  if(unknownArea && pins)return intelUnknown('Which district or marked place should I use? I could not match that area to the game map.',{query:{type:'pins',pins,awaitingOrigin:nearest}});
  if(!pins && refinement && (!tail.length || personal || act || counting && /\b(?:those|them|these)\b/.test(plain))) pins=old?.pins;
  if(!pins && !anchor)return null;
  if(!signal && !activity && !refinement)return null;
  if(!place && !anchor && refinement && act!=='everywhere' && !/\b(?:anywhere|whole map|all districts|across leonida)\b/.test(plain))place=old?.place;
  if(anchor)place={point:true,x:anchor.x,y:anchor.y,label:discoveryName(anchor),anchorId:anchor.id};
  if(regionCentre)place=regionCentre;
  if((radius || refinement && old?.radiusM) && place && !place.point && Number.isFinite(place.x) && Number.isFinite(place.y)) {
    regionCentre=place={label:'the map centre of '+place.label,estimatedArea:place.label,x:place.x,y:place.y,point:true,read:'The area centre is estimated from its map pins.'};
  }
  // Regular pin questions retain all the established count and named-guide rules.
  // Only use this route for new readings or a genuine conversation refinement.
  if(!anchor && !refinement && !place && hits.length && !nearest && !tail.length && !mixed)return null;
  if(!pins && anchor && !about)return null;
  const foundMode=act==='resetfound'||/\b(?:both|regardless of|ignore my (?:ticks|progress))\b/.test(plain) && /\b(?:ticks|progress|visited|found|checked)\b/.test(plain)?'':/\b(?:not (?:yet )?(?:found|visited|collected|ticked)|unfound|unticked|unvisited|havent|remaining|still missing|left to)\b/.test(plain)?'left':
    /\b(?:already (?:found|visited|collected|ticked)|only (?:found|visited|collected|ticked))\b/.test(plain)?'done':
    /\b(?:include all|all of them|show all)\b/.test(plain)?'':['left','done'].includes(act)?act:refinement?old?.foundMode:'';
  return intelPinsAnswer({type:'pins',pins,place:place||null,near:anchor||regionCentre?'':nearest && (!localPlaces.length || /\b(?:to me|near me|my map|my marker)\b/.test(plain))?'me':refinement && !localPlaces.length && act!=='everywhere'?old?.near||'':'',
    mine:!!foundMode,count:counting,foundMode,radiusM:radiusM || (refinement && act!=='everywhere'?old?.radiusM:0),bearing:direction?.[1] || (refinement && !localPlaces.length && !anchor?old?.bearing:''),
    offset:act==='more'&&!chosen.length&&!localPlaces.length?(old?.offset||0)+5:0,exactPoint:!!anchor || !!place?.anchorId || !!regionCentre || !!(refinement && place?.point && old?.exactPoint)});
}

// A pin outside any named district is placed by the nearest town.
function intelNearTown(pin) {
  const towns = discoveryRecords().rows.filter(row => row.type === 'City / Town' && row !== pin).map(row => ({row, away:Math.hypot(row.x - pin.x, row.y - pin.y)})).sort((a, b) => a.away - b.away);
  return towns.length && towns[0].away < 60 ? 'near '+towns[0].row.name : '';
}
function intelPinItem(pin, from) {
  const away = from ? discoveryDirections(from, pin) : '', type = discoveryType(pin);
  return {id:pin.id, title:intelPinOk(pin) ? discoveryName(pin) : discoveryLayer(pin), table:'pins', sub:[pin.name === type || /Named place/.test(type) ? '' : type, discoveryArea(pin)].filter(Boolean).join(' · '), value:away, photo:discoveryThumbOk(pin) ? discoveryCaptureBase+encodeURIComponent(pin.shot) : '',
    href:discoveryPinHref(pin.id), done:state.discoveryFound.includes(pin.id) || state.discoveryFound.includes(discoveryPlacePairs.get(pin.id) || discoveryPlaceAliases.get(pin.id))};
}
// The map with one kind of pin on it. A place that is not a district is part of the search words instead.
function intelPinView(part, place, centre) {
  const at = centre || (place?.x ? place : null) || hubWorldCentre(), view = {x:String(Math.round(at.x * 10) / 10), y:String(Math.round(at.y * 10) / 10), z:centre || place?.x ? '4' : '1'};
  if (part.layers[0]) view.layer = part.layers[0]; else if (part.types[0]) view.q = part.types[0]+(place && !place.district && !place.point ? ' '+place.label : '');
  if (part.layers[0] && place && !place.district && !place.point) view.q = place.label;
  if (place?.district) view.district = place.district;
  return '#discover/view/'+new URLSearchParams(view);
}
// One button for one kind of pin. An answer that covers several kinds has a button for each of the three largest.
function intelPinsLinks(query, rows, centre) {
  const {pins, place} = query, label = part => { const word = intelPinWords.find(([, types, layers]) => types.length + layers.length === 1 && (types[0] || layers[0]) === (part.types[0] || part.layers[0])); return word ? word[3] : part.types[0] || part.layers[0]; };
  if (pins?.label === 'collectibles') return [{label:'Show all on map', href:intelPinView({types:[], layers:[discoveryCollectibles]}, place, centre), primary:true}];
  const seen = new Set(), parts = (pins ? [...pins.types.map(type => ({types:[type], layers:[], rows:rows.filter(row => row.type === type)})), ...pins.layers.map(layer => ({types:[], layers:[layer], rows:rows.filter(row => discoveryLayer(row) === layer)}))] : [])
    .filter(part => { const key = normalise(part.types[0] || part.layers[0]), fresh = !seen.has(key); seen.add(key); return fresh && part.rows.length; }).sort((a, b) => b.rows.length - a.rows.length);
  if (!parts.length) return [{label:'Open the map there', href:intelPinView({types:[], layers:[]}, place, centre), primary:true}];
  if (parts.length === 1) return [{label:'Show all on map', href:intelPinView(parts[0], place, centre), primary:true}];
  return parts.slice(0, 3).map((part, i) => ({label:(text => text[0].toUpperCase()+text.slice(1))(label(part))+' on map', href:intelPinView(part, place, centre), primary:i === 0}));
}
// Districts with the most of them, as places to ask about.
var intelAreas = rows => { const count = new Map(); for (const row of rows) if (row.district) count.set(row.district, (count.get(row.district) || 0) + 1); return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name); };
var intelPinsCount = (n, label) => intelPlural(n, 'pin')+' for '+(/^[A-Z][a-z ]+$/.test(label) ? label.toLowerCase() : label); // pins, not things: one thing can have several
var intelNoTotal = 'I could not find the game’s own total.';
function intelAskOrigin(query, district=null, unmatched=false) {
  const area=query.withinArea || (query.place && !query.place.point ? query.place : null);
  const labels=district ? [district.label] : area?.district ? [area.label] : intelAreas(discoveryRows().filter(intelPinOk));
  const chips=labels.filter(name=>intelTextOk(name) && intelIndex().places.get(normalise(name))?.district)
    .slice(0,4).map(name=>'From the centre of '+name);
  const subject=query.pins?.label || 'marked places';
  return intelAnswerOf('place',{known:!unmatched,
    headline:unmatched?'I could not match that starting point. Where should I measure from?':'Where should I measure from?',
    detail:'For '+subject+(area?' in '+area.label:'')+', type a named map landmark'+(chips.length?' or choose an estimated district centre.':'.'),
    notes:['To use the map in this app, move it to your starting point and ask again.'],
    links:[{label:'Open the map',href:'#discover',primary:true}],chips,
    query:{...query,type:'pins',near:'',awaitingOrigin:true}});
}
function intelPinsAnswer(query) {
  const {pins, place, near, count} = query, notes = [], found = discoveryFinds();
  if (place?.anchorId) {
    const pin=discoveryRecords().byId.get(place.anchorId);
    if(!pin || !intelPinOk(pin) || !intelTextOk(pin.name))return intelHiddenAnswer();
  }
  let from = null;
  if (near) {
    from = nearestOrigin();
    if (!from) return intelAskOrigin(query);
    notes.push('Measured from the centre of your map, in a straight line. Move the map to where you are in the game first.');
  } else if (place?.point) from = place;
  const spoiler = state.spoilers && pins && pins.layers.some(layer => intelNoPin.has(layer)) && !pins.types.length && pins.layers.every(layer => intelNoPin.has(layer));
  const area = query.withinArea || place;
  const inPlace = row => !area || area.point || (area.south ? row.y > area.south : area.district ? row.district === area.district || normalise(row.area).includes(normalise(area.district)) : normalise(row.area).includes(normalise(area.area)) && (!area.inside || row.district === area.inside || !row.district));
  // Counted as the map counts them: every pin it draws, under the type it shows. Only those the story setting lets through are named.
  const onSide=row=>!query.bearing || from && (query.bearing==='north'?row.y<from.y:query.bearing==='south'?row.y>from.y:query.bearing==='west'?row.x<from.x:row.x>from.x);
  const inRadius=row=>!query.radiusM || from && Math.hypot(row.x-from.x,row.y-from.y)*32<=query.radiusM;
  const matching = discoveryRows().filter(row => (pins ? pins.types.includes(discoveryType(row)) || pins.layers.includes(discoveryLayer(row)) : !['City / Town'].includes(row.type) && discoveryLayer(row) !== 'Other') && inPlace(row) && onSide(row) && inRadius(row) && row.id !== 'fence-011'); // Pete: not confirmed as a fence
  const every = uniqueDiscoveryPlaces(matching);
  let rows = spoiler ? [] : uniqueDiscoveryPlaces(matching.filter(intelPinOk));
  const label = pins?.label || 'things', counted = count && !place && !near && label;
  if (!rows.length && every.length) return pins && !near && !place?.point
    ? {...intelHiddenAnswer('The map has '+intelPinsCount(every.length, label)+(place ? ' in '+place.label : '')+'. Your story setting hides their names.'), counted, links:[...intelPinsLinks(query, every, null), intelStoryLink], query:{...query, type:'pins'}}
    : {...intelHiddenAnswer('Your story setting hides the names of '+label+(place ? ' in '+place.label : '')+'.'), query:{...query, type:'pins'}};
  if (!rows.length && (query.bearing || query.radiusM || query.withinArea)) return intelAnswerOf('pins',{headline:'No visible matching pins '+(query.withinArea?'in '+query.withinArea.label:query.bearing?query.bearing+' of '+(place?.label||'your map centre'):'inside that search radius')+'.',items:[],total:0,
    notes:['Pins are community reports.'],query:{...query,type:'pins'},links:[{label:'Open the map',href:'#discover'}]});
  if (!rows.length) {
    const all = pins ? discoveryRecords().rows.filter(row => (pins.types.includes(row.type) || pins.layers.includes(discoveryLayer(row))) && intelPinOk(row)) : [];
    const close = place?.x ? all.map(row => [Math.hypot(row.x - place.x, row.y - place.y), row]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, row]) => intelPinItem(row, place)) : [];
    return intelUnknown('I could not find a pin for '+(/^[A-Z][a-z ]+$/.test(label) ? label.toLowerCase() : label)+(place ? ' in '+place.label : '')+'.', {intent:'place', query:{...query, type:'pins'}, notes:close.length ? ['Closest to it:'] : [], closest:close});
  }
  const total = every.length, ticked = every.filter(row => found.has(row.id)).length, held = every.length - rows.length, left = rows.filter(row => !found.has(row.id)), collect = !rows.every(row => intelService.has(discoveryLayer(row)));
  if (query.foundMode) {
    rows=rows.filter(row=>query.foundMode==='done'?found.has(row.id):!found.has(row.id));
    if (!rows.length) return intelAnswerOf('pins',{headline:query.foundMode==='done'?'You have no visible pins ticked in this selection.':'No visible unticked pins remain in this selection.',
      total:0,items:[],query:{...query,type:'pins'},links:[{label:'Open the map',href:'#discover'}]});
  } else if (collect && left.length && !query.exactPoint) rows = left;
  if (query.exactPoint && place?.anchorId && !query.includeOrigin) rows=rows.filter(row=>discoveryPlaceKey(row.id)!==discoveryPlaceKey(place.anchorId));
  if (from) { const away = new Map(rows.map(row => [row, Math.hypot(row.x - from.x, row.y - from.y)])); rows = rows.slice().sort((a, b) => away.get(a) - away.get(b)); if (place?.point && (!query.exactPoint || !pins)) rows = rows.filter(row => away.get(row) < 60); if (near && !pins) rows = rows.filter(row => away.get(row) < 25); }
  else if (place?.district && place.x) rows = rows.slice().sort((a, b) => Math.hypot(a.x - place.x, a.y - place.y) - Math.hypot(b.x - place.x, b.y - place.y));
  else rows = rows.slice().sort((a, b) => discoveryThumbOk(b) - discoveryThumbOk(a));
  if (!rows.length) return intelUnknown('I could not find a pin close to '+(place?.label || 'there')+'.', {intent:'place', query:{...query, type:'pins'}, links:[{label:'Open the map', href:'#discover', primary:true}]});
  const where = place && !place.point ? ' in '+place.label : place ? ' near '+place.label : '';
  const offset=query.offset||0;
  if(offset>=rows.length)return intelAnswerOf('pins',{headline:'That was the end of the list.',query:{...query,type:'pins',offset:Math.max(0,offset-5)},total:rows.length,
    notes:['Try another district or change the type of place.'],links:[{label:'Open the map',href:'#discover'}]});
  const items = rows.slice(offset, offset+5).map(row => intelPinItem(row, from && !place?.point ? from : place?.point ? place : null));
  // Give otherwise identical district results a visible point of reference.
  // Do not use the unfiltered landmark index for player-facing text.
  if (pins && place?.district && !count && !from && items.length>1) {
    const duplicates=items.filter(item=>items.some(o=>o!==item && o.title===item.title && o.sub===item.sub));
    if (duplicates.length) {
      const landmarks=discoveryRows().filter(r=>r.type==='Named place' && r.district===place.district && intelPinOk(r) && intelTextOk(r.name));
      for (const item of duplicates) {
        const pin=discoveryRecords().byId.get(item.id);
        let ref=null, best=10; // About 320 m on the game map.
        for (const r of landmarks) {
          const d=Math.hypot(pin.x-r.x,pin.y-r.y);
          if (d<best && r.name!==item.title) {best=d;ref=r;}
        }
        if (ref) item.sub+=' · '+(best<.02?'At ':discoveryDirections(ref,pin)+' from ')+ref.name;
      }
    }
  }
  const headline = offset ? 'Showing pins '+(offset+1)+' to '+(offset+items.length)+' of '+rows.length+where+'.' :
    query.foundMode ? intelPlural(rows.length,query.foundMode==='done'?'ticked pin':'unticked pin')+where+'.' :
    query.exactPoint && pins && query.withinArea ? 'In '+query.withinArea.label+', the closest match to '+place.label+' is '+items[0].title+'.' :
    query.exactPoint && pins ? 'Closest to '+place.label+' on the map is '+items[0].title+'.' :
    near && pins && !count ? 'Nearest: '+items[0].title+(items[0].value ? ', '+items[0].value : '')+'.' : near && !pins ? 'Around the centre of your map: '+intelPlural(rows.length, 'marked place')+' within reach.'
    : 'The map has '+intelPinsCount(place?.point ? rows.length : total, label)+where+'.'+(collect && (query.mine || ticked) ? ' You have ticked '+intelNumber(ticked)+(query.mine ? ', so '+intelNumber(total - ticked)+' to go' : '')+'.' : '');
  if (place?.read) notes.push(place.read);
  if (query.withinArea) notes.push('Only pins in '+query.withinArea.label+' are included.');
  if (query.exactPoint) notes.push('Ordered by straight-line distance from this point on the map.');
  if (query.bearing) notes.push('Showing only pins '+query.bearing+' of '+(place?.label || 'your map centre')+'.');
  if (query.radiusM) notes.push('Within about '+discoveryLength(query.radiusM/32)+' of '+(place?.label||'your map centre')+' in a straight line.');
  const line = count && pins ? completionLines().find(entry => entry.layers?.some(layer => pins.layers.includes(layer)) || normalise(entry.label) === normalise(label)) : null;
  if (pins?.types.includes('Pawn shop')) notes.push('No guide I have read says pawn shops buy stolen goods.');
  if (line) notes.push('100% asks for '+intelNumber(line.target)+'.'+(line.note && ' '+line.note));
  if (pins && held) notes.push('Your story setting hides the '+(held === 1 ? 'name' : 'names')+' of '+intelNumber(held)+' of them.');
  notes.push('Pins are community reports'+(count && state.spoilers && !storyAllows(5) ? ', and your story setting may hide some.' : '.'), ...(counted && !line ? [intelNoTotal] : []));
  if(query.bearing || query.radiusM || query.offset || query.foundMode || query.exactPoint) return intelAnswerOf('pins',{headline,notes,items,total:rows.length,counted,
    links:[{label:'Open first result on map',href:items[0].href,primary:true}],query:{...query,type:'pins'},
    chips:[...(rows.length>offset+5?['Show more from that list']:[]),...(items.length>1?['Show the second one']:[])]});
  return intelAnswerOf('pins', {headline, notes, items, total:rows.length, counted, links:rows.length > 1 ? intelPinsLinks(query, rows, near ? from : null) : [{label:'Show on map', href:discoveryPinHref(rows[0].id), primary:true}], query:{...query, type:'pins'},
    chips:[...(place || near ? [] : intelAreas(rows).slice(0, 3)).map(name => 'What about '+name+'?'), ...(place && nearestOrigin() && !near ? ['Which is nearest to me?'] : []), ...(place ? intelAreas(every.length > 5 ? discoveryRows().filter(row => pins && (pins.types.includes(row.type) || pins.layers.includes(discoveryLayer(row))) && intelPinOk(row)) : []).filter(name => name !== place.district).slice(0, 2).map(name => 'What about '+name+'?') : [])]});
}

// --- missions

function intelMissionItem(row) {
  const visible = !row.extra && gtaBaseVisible(gtaBaseById.get(row.id) || []);
  return {id:row.id, title:row.name, table:'missions', sub:[row.chapter ? 'Chapter '+row.chapter : 'Prologue', row.giver ? 'given by '+row.giver : '', row.lead ? 'play as '+(/Jason/.test(row.lead) && /Lucia/.test(row.lead) ? 'both' : row.lead.split(' ')[0]) : ''].filter(Boolean).join(' · '),
    value:/^\$/.test(row.reward || '') ? row.reward.match(/^\$[\d,]+(?:–\$[\d,]+)?/)[0] : '', unit:/^\$/.test(row.reward || '') ? 'pays' : '', photo:visible ? intelPhoto(row.id) : '', href:row.guide ? '#guides/guide/'+row.guide : visible ? '#catalog/gtabase/'+row.id : '#guides'};
}
function intelMissionAnswer(entry, mode, words = []) {
  const row = entry.row;
  if (!intelMissionOk(row)) return intelHiddenAnswer();
  const fact = typeof storyFacts !== 'undefined' && storyFacts.missables.find(entry => entry.kind === 'mission' && entry.recordId === row.id);
  const item = intelMissionItem(row), guide = row.guide && findItem('guide', row.guide), notes = [];
  let detail = '';
  // What a mission gives besides cash, from its own evidence row ("Jason’s House in Key Lento").
  if (mode === 'pay') { const other = row.guide && missionEvidence[missions.find(mission => mission.guide === row.guide)?.source]?.reward || ''; if (other && !/^(none|no direct|\$)/i.test(other) && intelTextOk(other)) detail = 'It also gives: '+other.replace(/[.;]$/, '')+'.'; }
  let headline = row.name+' is '+(row.type === 'Mandatory Mission' ? 'a main mission' : /Missable/.test(row.type || '') ? 'an optional mission you can miss' : row.type ? 'an optional mission' : 'a mission')+' in '+(row.chapter ? 'Chapter '+row.chapter : 'the prologue')+'.', known = true;
  if (mode === 'pay') headline = row.reward ? (/^\$|^Up to/.test(row.reward) ? row.name+' pays '+row.reward.replace(/^Up/, 'up')+'.' : 'The reward on record for '+row.name+' is: '+row.reward+'.') : 'I could not find a reward for '+row.name+'.';
  else if (mode === 'giver') headline = row.giver ? row.name+' is given by '+row.giver+'.' : 'I could not find who gives '+row.name+'.';
  else if (mode === 'lead') headline = row.lead ? 'You play '+row.name+' as '+(/Jason/.test(row.lead) && /Lucia/.test(row.lead) ? 'Jason and Lucia' : row.lead)+'.' : 'I could not find who you play as in '+row.name+'.';
  else if (mode === 'chapter') headline = row.name+' is in '+(row.chapter ? 'Chapter '+row.chapter : 'the prologue')+'.';
  else if (mode === 'miss' && fact) {
    headline = fact.agreement === 'sources agree' ? 'Yes. Guides agree that '+row.name+' can be missed.' : fact.agreement === 'one source' ? 'One guide says '+row.name+' can be missed.' : row.name+' is down as something you can miss, but guides do not agree about it.';
    if (storyAllows(row.chapter)) notes.push('Last chance: '+fact.until+'. '+fact.note);
    notes.push(intelGuidesNote());
  } else if (mode === 'miss') headline = /Missable/.test(row.type || '') ? 'Yes. A community guide lists '+row.name+' as missable.' : 'I could not find whether '+row.name+' can be missed. It is not marked as missable in the app.';
  else if (guide && allowed(guide, state)) {
    const step = words.length && guide.steps?.filter(s => intelTextOk(s.title+' '+s.body)).map(s => [words.filter(word => intelHas(normalise([s.title, s.body].join(' ')), word)).length, s]).sort((a, b) => b[0] - a[0])[0];
    if (words.length && (!step || step[0] < Math.ceil(words.length * .6))) { known = false; headline = 'I could not work that out, but the app has a walkthrough of '+row.name+'.'; const first = guide.steps?.[0]; if (first && intelTextOk(first.title+' '+first.body)) notes.push('It starts with: '+(first.title ? first.title+'. ' : '')+first.body); }
    else if (words.length) headline = step[1].title+': '+step[1].body;
    else { const about = [guide.summary, guide.steps?.[0]?.body].find(text => text && intelTextOk(text)); if (about) headline = row.name+': '+about; if (guide.steps?.length) notes.push(intelPlural(guide.steps.length, 'step')+' in the walkthrough.'+(guide.steps[0].title ? ' It starts with: '+guide.steps[0].title+'.' : '')); }
  } else if (words.length) return null;
  if (guide?.prerequisite && !mode) notes.push('Before it: '+guide.prerequisite);
  return intelAnswerOf('mission', {known, headline, detail, notes:notes.filter(intelTextOk), items:known ? [item] : [], closest:known ? [] : [item], links:[{label:row.guide ? 'Open walkthrough' : 'Open missions', href:item.href, primary:true}], query:{type:'mission', name:row.name}, chips:['What does it pay?', 'Who gives it?']});
}
var intelHas = (text, word) => (' '+text+' ').includes(' '+word) ;

function intelMissionsAnswer(query) {
  const all = intelIndex().missions, has = (text, person) => (' '+normalise(text || '')+' ').includes(' '+person+' ');
  const list = all.filter(row => (query.chapter === null || query.chapter === undefined || row.chapter === query.chapter) && (!query.giver || has(row.giver, query.giver)) && (!query.who || (has(row.lead, query.who) || has(row.cast, query.who) || has(row.giver, query.who) && !/^(jason|lucia)$/.test(query.who))) && (!query.lead || has(row.lead, query.lead)) &&
    (!query.kind || (query.kind === 'miss' ? /Missable/ : query.kind === 'side' ? /Optional/ : /Mandatory/).test(row.type || '')) && (!query.pays || intelTopPay(row) > 0));
  const what = (query.kind === 'miss' ? 'missable missions' : query.kind === 'side' ? 'optional missions' : query.kind === 'main' ? 'main missions' : 'missions')+(query.giver ? ' given by '+query.giverLabel : query.who || query.lead ? ' with '+query.whoLabel : '')+(query.chapter ? ' in Chapter '+query.chapter : query.chapter === 0 ? ' in the prologue' : '');
  if (!list.length) return query.chapter > 5 ? intelUnknown('The story has five chapters in the records, so there is no Chapter '+query.chapter+'.', {links:[{label:'Open missions', href:'#guides', primary:true}]}) : intelUnknown('I could not find any '+what+'.', {links:[{label:'Open missions', href:'#guides', primary:true}]});
  const open = list.filter(intelMissionOk), hidden = list.length - open.length;
  if (!open.length) return intelHiddenAnswer();
  // Which later chapter somebody turns up in is story too, so a count of what is hidden is given only for whole lists.
  const notes = hidden && (query.giver || query.who || query.lead || query.pays) ? [(query.pays && !query.giver && !query.who && !query.lead ? intelPlural(hidden, 'more is', 'more are') : 'There may be more')+' hidden by your story setting.'] : [];
  if (query.kind === 'miss') notes.push('These are the ones one community guide marks as missable. Chapters also has what other guides report.');
  if (query.pays) open.sort((a, b) => intelTopPay(b) - intelTopPay(a));
  const items = open.slice(0, query.full ? 40 : 6).map(intelMissionItem);
  return intelAnswerOf('missions', {headline:query.pays ? (hidden ? 'Of the missions your setting shows, ' : '')+open[0].name+' pays the most: '+open[0].reward+'.' : (list.length === all.length ? 'The app lists ' : '')+intelPlural(hidden && !query.giver && !query.who && !query.lead ? list.length : open.length, what.replace(/^(missable |optional |main )?missions/, '$1mission'), what)+'.'+(hidden && !query.giver && !query.who && !query.lead ? ' Your story setting shows '+intelNumber(open.length)+'.' : ''), notes, items, total:open.length, hidden, links:[query.kind === 'miss' ? {label:'Open Chapters', href:'#app/story', primary:true} : {label:'Open missions', href:'#guides', primary:true}, ...(hidden ? [intelStoryLink] : [])], query:{...query, type:'missions'}, chips:query.kind === 'miss' ? [] : ['Which of them can I miss?']});
}
var intelTopPay = row => Math.max(0, ...[...(row.reward || '').matchAll(/\$([\d,]+)(?! [\w ]*limit)/g)].map(hit => Number(hit[1].replace(/,/g, ''))));
var intelGuidesNote = () => 'From community guides, checked '+intelDay(storyFacts.checked)+'. Not tested in the game by this app.';
var intelAgreed = row => row.agreement === 'sources disagree' ? 'Guides do not agree on this one ('+row.source.length+' guides).' : row.agreement === 'one source' ? 'Only one guide says so.' : row.source.length+' guides agree.';
var intelFactAnswer = (intent, headline, note = intelGuidesNote(), link = {label:'Open Chapters', href:'#app/story', primary:true}) => intelAnswerOf(intent, {headline, notes:[note], links:[link], query:{type:intent}});
function intelMissablesAnswer(chapter, kind = '') {
  const now = chapter ?? Math.max(1, storyChapter());
  if (typeof storyFacts === 'undefined') return intelMissionsAnswer({kind:'miss', chapter:now});
  if (!storyAllows(now)) return storyChosen() ? intelHiddenAnswer() : intelAnswerOf('missables', {headline:'Tell the app which chapter you are in and it can list what you could miss there.', notes:['Nothing from the story is named until then.'], links:[{label:'Open Chapters', href:'#app/story', primary:true}]});
  const rows = storyFacts.missables.filter(row => row.chapter === now && (!kind || row.kind === kind)), gate = storyFacts.gates.find(row => row.chapter === now);
  const unsure = rows.filter(row => row.agreement === 'sources disagree').length;
  if (!rows.length && !gate) return intelUnknown('I could not find anything to miss in Chapter '+now+'.', {links:[{label:'Open Chapters', href:'#app/story', primary:true}]});
  const items = rows.map(row => ({id:row.id, title:row.title, table:'story', sub:'Until: '+row.until, note:row.note+(row.agreement === 'sources agree' ? '' : row.agreement === 'one source' ? ' (One guide says so.)' : ' (Guides do not agree.)'), photo:row.recordId ? intelPhoto(row.recordId) : '', href:'#app/story', done:state.story?.ticks?.includes(row.id)}));
  return intelAnswerOf('missables', {headline:!rows.length ? 'I could not find '+(kind ? 'a '+kind : 'anything')+' to miss in Chapter '+now+'.' : 'You can miss '+intelPlural(rows.length, kind ? {weapon:'weapon', mission:'mission', item:'item', choice:'choice'}[kind] : 'thing')+' in Chapter '+now+'.', notes:[...(gate ? [(gate.agreement === 'sources agree' ? 'Point' : 'Likely point')+' of no return: '+gate.title+'. '+gate.summary] : []), ...(unsure ? ['Guides do not agree on '+(unsure === rows.length ? 'any of these' : unsure+' of these')+'.'] : []), storyFacts.hundred.text, intelGuidesNote()],
    items:items.sort((a, b) => !!a.done - !!b.done).slice(0, 6), total:rows.length, links:[{label:'Open Chapters', href:'#app/story', primary:true}], query:{type:'missables', chapter:now}, chips:gate ? ['When is the point of no return?'] : []});
}
// "Shirley's rum mission disappeared", "didn't pick up Donnie's revolver": one thing on the list of what can be missed.
var intelMissedAsk = /\b(miss|missed|missing|disappear\w*|gone|vanish\w*|forgot|skipped|too late|last chance|still (get|do|find|go|play|start)|did ?nt (get|pick|do|take|find|finish|grab|buy)|did not (get|pick|do|take|find|finish|grab|buy)|never (got|did|picked|took|found)|not there|isnt there)\b/;
var intelMissedFill = /^(miss|missed|missing|missable|disappear\w*|gone|vanish\w*|forgot|skipped|late|last|chance|pick|picked|finish|finished|grab|grabbed|took|missions?|quest|jobs?|side|screwed|screw|permanently|forever|anymore|longer|start|started|play|did|didnt|isnt|cant|session|scene|thing|later|back|reload|save)$/;
function intelMissedAnswer(plain) {
  if (typeof storyFacts === 'undefined' || !intelMissedAsk.test(plain)) return null;
  const words = [...new Set(plain.split(' ').filter(word => word.length > 2 && !intelWeak.has(word) && !intelMissedFill.test(word)).map(intelStem))]; if (!words.length) return null;
  const has = (text, word) => intelFlat(text).trim().split(' ').some(other => { const stem = intelStem(other); return stem === word || stem+'s' === word || word.length > 5 && (stem.startsWith(word.slice(0, -2)) || word.startsWith(stem) && stem.length > 5); });
  const hits = storyFacts.missables.filter(row => storyAllows(row.chapter)).map(row => { const body = row.title+' '+row.note+(row.kind === 'weapon' ? ' gun weapon revolver pistol rifle shotgun' : ''), name = words.filter(word => has(row.title, word)).length; return {row, name, all:words.every(word => has(body, word)), rank:name + words.filter(word => has(body, word)).length / 10}; }).filter(hit => hit.all && hit.name && (words.length > 1 || hit.row.title.split(' ').length < 4)).sort((a, b) => b.rank - a.rank);
  if (!hits.length || hits[1]?.rank === hits[0].rank) return null;
  const row = hits[0].row;
  return intelAnswerOf('missables', {headline:/^Not known/.test(row.until) ? row.title+' can be missed. I could not find until when.' : row.title+' can be missed. The last chance is: '+row.until.replace(/\.$/, '')+', in Chapter '+row.chapter+'.', detail:row.note, notes:[intelAgreed(row), storyFacts.replay.text, intelGuidesNote()], links:[{label:'Open Chapters', href:'#app/story', primary:true}], query:{type:'missables', chapter:row.chapter}});
}
function intelGateAnswer(chapter, part = '') {
  const now = chapter ?? Math.max(1, storyChapter());
  if (typeof storyFacts === 'undefined') return null;
  if (!storyAllows(now)) return intelMissablesAnswer(now);
  const gate = storyFacts.gates.find(row => row.chapter === now); if (!gate) return null;
  if (part) return intelAnswerOf('gate', {headline:(part === 'loses' ? 'When Chapter '+now+' ends you lose: ' : 'After Chapter '+now+' you keep: ')+gate[part].join('; ')+'.', detail:part === 'loses' ? 'You keep: '+gate.keeps.join('; ')+'.' : 'You lose: '+gate.loses.join('; ')+'.', notes:[intelAgreed(gate), intelGuidesNote()], links:[{label:'Open Chapters', href:'#app/story', primary:true}], query:{type:'gate'}, chips:['When is the point of no return?']});
  return intelAnswerOf('gate', {headline:(gate.agreement === 'sources agree' ? 'Chapter '+now+' closes at: ' : 'Chapter '+now+' probably closes at: ')+gate.title+'.', detail:gate.summary, notes:[...(intelTextOk(gate.loses.join('; ')) ? ['You lose: '+gate.loses.join('; ')+'.', 'You keep: '+gate.keeps.join('; ')+'.'] : []), intelAgreed(gate), storyFacts.replay.text, intelGuidesNote()], items:gate.before.map(step => ({id:step.id, title:step.text, table:'story', href:step.link && gtaBaseVisible(gtaBaseById.get(step.link.split('/').pop()) || []) ? step.link : '#app/story', sub:'Before you start it', done:state.story?.ticks?.includes(step.id)})), links:[{label:'Open Chapters', href:'#app/story', primary:true}], query:{type:'gate'}, chips:['What can I miss in this chapter?']});
}

// How-to guides that are not missions: saving, switching, registering a car. Every word asked has to be in the title,
// the other names or the steps' titles, and at least one in the title itself.
var intelGuideSame = {car:'vehicle', cars:'vehicle', quicksave:'save', saving:'save', swap:'switch', swapping:'switch', switching:'switch', call:'summon', captions:'subtitles', bug:'glitch', bugged:'glitch', bugs:'glitch', glitched:'glitch', fishing:'fish', catching:'catch', animals:'wildlife', animal:'wildlife'};
function intelGuideAnswer(plain) {
  const words = [...new Set(plain.split(' ').filter(word => word.length > 1 && !intelStop.has(word) && !/^(how|between|into|while|when|yourself|over|playing|play|characters?|protagonists?|manually|properly|way|best|work|works|does)$/.test(word)).map(word => intelGuideSame[word] || word))];
  if (!words.length) return null;
  const stem = word => word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word; let best = null;
  for (const guide of library) {
    if (guide.type !== 'guide' || guide.missionId || /^(completion-|enc-|cards-)/.test(guide.id) || !guide.steps?.length) continue;
    const title = normalise(guide.title), all = title+' '+normalise((guide.aliases || []).concat(guide.steps.map(step => step.title)).join(' '));
    if (!words.every(word => intelHas(all, stem(word))) || !words.some(word => intelHas(title, stem(word)))) continue;
    const names = title.split(' ').filter(word => word.length > 2 && !intelStop.has(word)), score = names.filter(name => words.some(word => name.startsWith(stem(word)))).length / Math.max(1, names.length);
    if (score < .6) continue;
    if (!best || score > best.score) best = {guide, score};
  }
  if (!best) return null;
  const {guide} = best, href = '#guides/guide/'+guide.id;
  if (!allowed(guide, state)) return intelHiddenAnswer('Your story setting hides the guide for that.');
  return intelAnswerOf('guide', {headline:guide.title+'.', notes:[guide.summary, guide.prerequisite].filter(Boolean).filter(intelTextOk), items:guide.steps.filter(step => intelTextOk(step.title+' '+(step.body || ''))).slice(0, 6).map((step, i) => ({id:step.id, title:(i + 1)+'. '+(step.title || step.body), table:'step', note:step.title ? step.body : '', href})), total:guide.steps.length, links:[{label:'Open guide', href, primary:true}], query:{type:'guide', id:guide.id}});
}

// --- cheats, heat, trophies, progress

var intelArrow = {Up:'↑', Down:'↓', Left:'←', Right:'→'};
// The codes as the Cheats app lists them, and any that its list leaves out.
var intelCheatRows = null;
function intelCheats() {
  if (!intelCheatRows) {
    // One row for each code: the same buttons in the same game are the same code, whatever it is called. The library's entry has the fuller record, so it comes first.
    const rows = new Map(), add = row => { const key = (row.game || 'vi')+' '+row.sequence.join(' '), held = rows.get(key); if (!held || !held.source && row.source) rows.set(key, row); };
    library.filter(row => row.sequence).forEach(add);
    for (const [title, sequence] of storyCodes) add({id:'code-'+slug(title), title, sequence, summary:storyCheatNote(title, sequence, communityReference.unlocks)});
    intelCheatRows = [...rows.values()];
  }
  return intelCheatRows;
}
// What players call an effect, and the titles that have it. An empty test is an effect no code on the list has.
var intelCheatEffects = [
  [/\b(money|cash|rich|dollars?|250k|250 ?000|millionaire)\b/, /250,000/, 'money'], [/\b(tank|tanks)\b/, /rhino/i, 'a tank'], [/\b(infinite|unlimited|endless|never ending|never run out)( of)?( \w+)? (ammo|ammunition|bullets?|rounds)\b/, /infinite ammo/i, 'infinite ammo'], [/\b(max|full|refill|more|fill)( my)? (ammo|ammunition|bullets?)\b/, /max ammo/i, 'full ammo'], [/\b(ammo|ammunition|bullets?)\b/, /ammo/i, 'ammo'],
  [/\b(reload|reloads|reloading)\b/, /no reload/i, 'no reloading'], [/\b(fighter jet|fighter jets|jet|jets)\b/, /lazer/i, 'a jet'], [/\b(planes?|aeroplane|airplane|aircraft)\b/, /lazer|mallard/i, 'a plane'], [/\b(helicopters?|chopper|helis?)\b/, /sea sparrow/i, 'a helicopter'], [/\b(rocket launcher|rpg|bazooka|launcher)\b/, /h-at/i, 'a launcher'],
  [/\b(boats?|speedboat)\b/, /speeder|airboat/i, 'a boat'], [/\b(dirt bike|dirtbike)\b/, /sanchez/i, 'a dirt bike'], [/\b(motorbikes?|motorcycles?)\b/, /carbon|sanchez|bobber/i, 'a motorcycle'], [/\b(bicycles?|push bike|bmx)\b/, /bmx/i, 'a bicycle'], [/\b(bikes?)\b/, /bmx|carbon|sanchez|bobber/i, 'a bike'], [/\b(supercars?|super car)\b/, /thrax|emerus/i, 'a super car'], [/\b(fast car|sports car|cars?|vehicles?)\b(?=.*\bspawn)|\bspawn\w*\b.*\b(cars?|vehicles?)\b/, /^spawn/i, 'a vehicle'],
  [/\b(fix|mend|repair)\b/, /repair/i, 'repairing a vehicle'], [/\b(golf cart|golf buggy|caddy)\b/, /golfer/i, 'a golf cart'], [/\b(fire ?truck|fire engine)\b/, /pumper/i, 'a fire engine'], [/\b(bulldozer|digger)\b/, /bulldozer/i, 'a bulldozer'], [/\b(armou?r|vest)\b/, /body armour/i, 'body armour'], [/\b(nos|nitro|nitrous)\b/, /nitrous/i, 'nitrous'],
  [/\b(sky ?div\w*|parachutes?)\b/, /parachute/i, 'a parachute'], [/\b(rain|sunny|snow|storm|weather|hurricane)\b/, /weather/i, 'the weather'], [/\b(night|day ?time|time)\b/, /time/i, 'the time of day'], [/\b(slow ?mo(tion)?|focus|bullet time)\b/, /focus/i, 'Focus'], [/\b(drunk)\b/, /drunk/i, 'being drunk'],
  [/\b(lower|remove|lose|clear|no|drop|reduce|get rid of|never)\b.*\b(wanted|stars?|police|heat)\b/, null, 'lowering the wanted level', /wanted|heat/i], [/\b(stars?|wanted|police)\b/, /wanted level/i, 'the wanted level'], [/\b(filters?)\b/, /filter/i, 'a filter'], [/\b(explosive|exploding|explosions?)\b/, /explo/i, 'explosions'], [/\b(fire|burning|incendiary) (bullets?|ammo|rounds)\b/, /incendiary/i, 'incendiary ammo'],
  [/\b(god ?mode|invincib\w+|immortal\w*|invulnerab\w+|cant die|never die)\b/, null, 'being invincible', /armour|fall damage/i], [/\b(super ?jump|jump higher|high jump)\b/, null, 'a super jump'], [/\b(fly|flying|superman)\b/, null, 'flying', /lazer|parachute|sea sparrow/i], [/\b(invisib\w+)\b/, null, 'being invisible'], [/\b(moon gravity|low gravity|gravity|zero g)\b/, null, 'gravity'],
  [/\b(heal|full health|health|refill health)\b/, null, 'health', /armour/i], [/\b(run faster|fast run|super speed|super run)\b/, null, 'running faster'], [/\b(all (the )?(weapons|guns)|weapons? (pack|set))\b/, null, 'every weapon at once', /ammo|h-at/i], [/\b(jet ?pack)\b/, null, 'a jetpack', /parachute/i], [/\b(riot|pedestrians? riot|chaos mode)\b/, null, 'a riot'], [/\b(sky ?fall)\b/, null, 'a skyfall', /parachute/i],
];
var intelCheatSay = 'Cheats open after you finish the story, under Progress → Cheats. A few codes, such as Unlimited Focus and Attack Force, need nothing more. Most need a task of their own done as well.';
var intelCheatEnter = 'To enter one, open the phone with D-pad Up, hold L1 and press R1 (LB, then RB on Xbox), then enter the buttons in order.';
var intelCheatFill = new Set('cheat cheats code codes button buttons combo combination sequence input ps5 ps xbox series playstation console spawn spawns spawning spawned list enter type activate unlock requirement requirements full number phone press mode effect trick tricks hack hacks story main everyone everybody myself character turn makes big little called'.split(' '));
function intelCheatAnswer(read) {
  const rows = intelCheats(), plain = intelPlainWords(read.limits.length ? read.said : read.clean), links = [{label:'Open Cheats', href:'#cheats', primary:true}], words = [...new Set(plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word) && !intelCheatFill.has(word)))];
  const show = (hits, note) => intelAnswerOf('cheat', {headline:hits[0].title+': '+hits[0].sequence.join(', ')+'.', notes:[cheatSummary(hits[0], !state.spoilers || storyAllows(5)), ...(note ? [note] : [])], items:hits.slice(0, 5).map(intelCheatItem), total:hits.length, links, query:{type:'cheat'}});
  const about = (headline, notes) => intelAnswerOf('cheat', {headline, notes, links, query:{type:'cheat'}});
  // 1. A code by its own name or by what it does.
  const hits = words.length ? rows.filter(row => { const title = intelFlat(row.title); return words.every(word => title.includes(' '+word+' ') || title.includes(' '+word.replace(/s$/, '')+' ')); }) : [];
  if (hits.length) return show(hits);
  // 2. About cheats in general: the note that stands on every code.
  if (/\b(save|saves|saving|saved|autosave|trophy|trophies|achievements?|platinum|gamerscore|progress)\b/.test(plain)) return about('Using a cheat stops saving and trophies or achievements for that session.', ['Save your game first.', intelCheatSay]);
  const effect = intelCheatEffects.find(([pattern]) => pattern.test(plain));
  if (effect && effect[1]) { const found = rows.filter(row => effect[1].test(row.title)); if (found.length) return show(found); }
  if (effect) { const close = rows.filter(row => effect[3]?.test(row.title)); return intelUnknown('None of the '+rows.length+' codes on the app’s list is for '+effect[2]+'.', {intent:'cheat', checked:true, links, closest:close.slice(0, 3).map(intelCheatItem), notes:[...(close.length ? ['The nearest codes do something else:'] : [])]}); }
  if (/\bhow many\b|\bnumber of\b/.test(plain)) return about('The app lists '+rows.length+' cheat codes, with their buttons.', [intelCheatSay]);
  if (/\b(why|when|not|working|work|yet|unlock\w*|locked|available|enable|activate|turn|enter|type|use|put|input|early|start|beginning|before|how|where|allowed|open)\b/.test(plain) && words.every(word => /^(why|working|yet|locked|available|enable|early|start|beginning|before|allowed|open|finish|finishing|beat|beating|story|playthrough|first|chapter|put|broken|right|away|disabled)$/.test(word))) return about(/\b(enter|type|put|input|turn|activate|enable|use)\b/.test(plain) && /\bhow\b/.test(plain) ? intelCheatEnter : intelCheatSay, [/\bhow\b/.test(plain) && /\b(enter|type|put|input|turn|activate|enable|use)\b/.test(plain) ? intelCheatSay : intelCheatEnter, 'Using a cheat stops saving and trophies for that session. Save first.']);
  if (!words.length) return intelAnswerOf('cheat', {headline:'The app lists '+rows.length+' cheat codes for PS5 and Xbox Series X|S, with their buttons.', notes:[intelCheatSay, 'Using one stops saving and trophies for that session.'], links, items:rows.slice(0, 5).map(intelCheatItem), total:rows.length});
  const near = rows.map(row => [words.filter(word => word.length > 3 && intelFlat(row.title).includes(' '+intelStem(word))).length, row]).filter(([n]) => n).sort((x, y) => y[0] - x[0]);
  return intelUnknown('I could not match that to a code.', {intent:'cheat', checked:true, links, closest:near.slice(0, 3).map(([, row]) => intelCheatItem(row)), notes:near.length ? ['Codes with a word in common:'] : ['Open Cheats to look through all '+rows.length+'.']});
}
var intelCheatItem = row => ({id:row.id, title:row.title, table:'cheats', sub:row.sequence.map(key => intelArrow[key] || key).join(' '), href:'#cheats'});

var intelHeatWords = /^(cops?|police|feds|law|pigs|swat|sheriff|wanted|stars?|heat|levels?|los(e|ing)|escap(e|ing)|evad(e|ing)|rid|shak(e|ing)|hid(e|ing)|avoid|clear|reduc(e|ing)|lower|drop|remov(e|ing)|outrun|away|chas(e|ing)|stop|max|maximum|highest|explain|system|knows?|recogni[sz](e|es|ed|ing)|remember|looking|faster|quick|quickly|fast|rating|meter|bar|cars?|vehicles?|rides?|plates?|bikes?|face|looks?|appearance|hair|clothes|clothing|outfits?|wearing|partner|cameras?|cctv|recorded|driving|drive|cloud|total|icons?|symbols?|under|\d|five|six)$/;
function intelHeatAnswer(text) {
  const links = [{label:'Open Heat', href:'#app/heat', primary:true}], known = heatFacts.known, pick = id => known.find(row => row.id === id);
  const part = /\b(car|vehicle|ride|plate|bike)\b/.test(text) ? pick('vehicle') : /\b(face|look|appearance|hair|mask|recogni[sz]e me)\b/.test(text) ? pick('appearance') : /\b(clothes|clothing|outfit|wearing|dressed)\b/.test(text) ? pick('outfit') : /\b(partner|together)\b/.test(text) ? pick('partner') : /\bcloud\b/.test(text) ? pick('cloud') : /\b(camera|cameras|cctv|footage|recorded)\b/.test(text) ? pick('cctv') : /\b(weapon|gun)\b/.test(text) ? pick('weapon') : null;
  const note = 'From community guides, checked '+intelDay(heatFacts.checked)+'.';
  if (part) {
    const near = part.near[0] && nearestOrigin() && nearestPins(part.near[0][0], nearestOrigin())[0];
    return intelAnswerOf('heat', {headline:part.means+' '+part.clear[0]+(part.clear[1] ? ' Or: '+part.clear[1] : ''), notes:[note], links:[...links, ...(near ? [{label:'Nearest '+part.near[0][1], href:discoveryPinHref(near.row.id)}] : [])], items:near ? [intelPinItem(near.row, nearestOrigin())] : [], query:{type:'heat'}});
  }
  const lost = heatFacts.states.find(row => row.id === 'pursuit'), heat = heatFacts.states.find(row => row.id === 'heat');
  if (/\b(how many|max|maximum|highest|most)\b/.test(text)) return intelAnswerOf('heat', {headline:heatFacts.intro, notes:[note], links, query:{type:'heat'}});
  if (/\b(what|explain|mean|means|work|works)\b/.test(text) && !/\b(lose|escape|get rid|hide|shake|evade|clear)\b/.test(text)) return intelAnswerOf('heat', {headline:/\bheat\b/.test(text) ? heat.means+' '+heat.helps : heatFacts.intro, notes:[note], links, query:{type:'heat'}});
  return intelAnswerOf('heat', {headline:lost.helps, notes:['Then clear what they know about you: '+known.filter(row => ['appearance', 'vehicle', 'outfit'].includes(row.id)).map(row => row.name.toLowerCase()).join(', ')+'.', note], links, query:{type:'heat'}, chips:['They know my car', 'They know my face', 'They know my clothes']});
}
var intelTrophyItem = row => ({id:row.id, title:row.title, table:'trophies', sub:row.requirement, value:row.tier, photo:row.file, href:'#app/trophies/'+row.id, done:state.earnedTrophies?.includes(row.id)});
// Some trophies say what to do, and some have a joke for a description.
var intelTrophyDo = /^(Complete|Attain|Try|Earn|Win|Beat|Meditate|Hunt|WAiNK|Lose|Rob|Discover|Take|Make|Explore|Smash|Follow|Bowl|Spend|Purchase|Register|Enjoy)\b/;
function intelTrophyAnswer(read, entry) {
  const links = [{label:'Open Trophies', href:'#app/trophies', primary:true}], open = row => !state.spoilers || !row.hidden;
  if (entry) {
    if (!open(entry.row)) return intelHiddenAnswer('That is a hidden trophy, and your story setting keeps those closed.');
    const row = entry.row, how = /\b(how|tips?|help|guide|get|earn|unlock|stuck|pop|trick)\b/.test(intelPlainWords(read.said));
    if (how && !intelTrophyDo.test(row.requirement)) return intelUnknown('I could not find how to get '+row.title.replace(/[.!…]$/, '')+'. The trophy’s own line is only: “'+row.requirement+'”', {checked:true, links:[{label:'Open trophy', href:'#app/trophies/'+row.id, primary:true}], query:{type:'trophy'}});
    return intelAnswerOf('trophy', {headline:row.title+': '+row.requirement, notes:[row.tier+(row.score ? ', '+row.score+' gamerscore' : '')+'.'], items:[intelTrophyItem(row)], links:[{label:'Open trophy', href:'#app/trophies/'+row.id, primary:true}], query:{type:'trophy'}});
  }
  const rows = trophyArchive, text = read.text;
  if (/\bplatinum\b/.test(text)) { const top = rows.find(row => row.tier === 'Platinum'); return intelAnswerOf('trophy', {headline:'The platinum is '+top.title+' You get it for earning every other trophy: '+(rows.length - 1)+' of them.', notes:['You have ticked '+(state.earnedTrophies?.length || 0)+' of '+rows.length+'.'], items:[intelTrophyItem(top)], links, query:{type:'trophy'}}); }
  const words = [...new Set(text.split(' ').filter(word => !intelStop.has(word) && !/^(trophy|trophies|achievement|achievements|unlock|earn|many|hidden|secret|total|missable|easiest|hardest|left)$/.test(word)))];
  if (/\b(easiest|hardest|rarest|missable)\b/.test(text)) return intelUnknown('I could not find that about the trophies.', {links});
  if (!words.length) return intelAnswerOf('trophy', {headline:'There are '+rows.length+' trophies. You have ticked '+(state.earnedTrophies?.length || 0)+'.', notes:state.spoilers ? ['Hidden trophies stay closed with your story setting.'] : [], items:rows.filter(row => open(row) && !state.earnedTrophies?.includes(row.id)).slice(0, 4).map(intelTrophyItem), links, query:{type:'trophy'}});
  const hits = rows.filter(row => words.every(word => intelHas(normalise(row.title+' '+row.requirement), word.replace(/(ing|s)$/, '')))), seen = hits.filter(open);
  if (seen.length) return intelAnswerOf('trophy', {headline:seen[0].title+': '+seen[0].requirement, items:seen.slice(0, 4).map(intelTrophyItem), links, query:{type:'trophy'}});
  if (/\bcounts?\b/.test(text)) return null;
  return hits.length ? intelHiddenAnswer('That may be a hidden trophy, and your story setting keeps those closed.') : intelUnknown('I could not find a trophy that matches that.', {links});
}

// Intent examples use the same on-device embeddings as the library. A near tie is
// left to the ordinary record lookup, as are questions about a named subject.
var intelIntentExamples = {
  stuck:['i am lost in the story','i forgot where i was','help me find my place','i have no idea where to go','which mission am i on','i am stuck what do i do','i came back after a break'],
  next:['what do i do next','what should i play tonight','resume my last mission','continue where i left off','carry on with my game'],
  missing:['what am i missing for completion','which goals are nearly finished','what is left for 100 percent','what do i still need to finish','what am i closest to completing'],
  prep:['what should i do before moving on','anything i should finish before leaving this chapter','what can i still miss here','am i ready for the next chapter'],
};
var intelIntentVectors;
function intelPersonalIntent(plain) {
  if (/^(?:i )?(?:dont|cant|cannot) (?:remember|recall) (?:where i (?:was|left off|got to)|my last mission)$/.test(plain)) return 'stuck';
  if (/^(?:what|whats|what else|how much) (?:is |do i have )?left (?:for me )?(?:to (?:do|finish|complete)|for 100(?: percent)?)$/.test(plain)) return 'missing';
  if (/^(?:help |please )?(?:im |i am |i feel )?(?:completely |totally |really |so )?(?:stuck|lost|lost in the story|lost my place|stuck on a mission|find my place|where do i go|what mission am i on)(?: please| now| next| help)?$/.test(plain)) return 'stuck';
  if (/^(?:what|whats|where|how) (?:should i |do i |can i |is |to )?(?:do |go |play )?next$|^where did i leave off$/.test(plain)) return 'next';
  if (/^(?:what|anything|what should i do|what do i need to do|what should i finish) before (?:i |the )?(?:move on|moving on|carry on|continue|next chapter|leave this chapter)$/.test(plain)) return 'prep';
  if (!meaningReady() || !/\b(i|im|my|me|am|we)\b/.test(plain) || plain.split(' ').length < 3 ||
      !/\b(leave|left|forgot|chapter|stuck|lost|break|back|carry|continue|resume|nearly|closest|completion|finish|next|progress|tonight)\b/.test(plain) ||
      /\d/.test(plain.replace(/\b100\b/g, ''))) return '';
  const held = meaningHeld;
  intelIntentVectors ||= Object.entries(intelIntentExamples).map(([intent, phrases]) =>
    [intent, phrases.map(phrase => meaningVector(phrase, held)).filter(Boolean)]);
  const query = meaningVector(plain, held);
  if (!query) return '';
  const scores = intelIntentVectors.map(([intent, examples]) => {
    const score = Math.max(...examples.map(vector => {
      let sum = 0;
      for (let i = 0; i < vector.length; i++) sum += query[i] * vector[i];
      return sum;
    }));
    return {intent, score};
  }).sort((a,b) => b.score - a.score);
  return scores[0].score >= .84 && scores[0].score - scores[1].score >= .065 ? scores[0].intent : '';
}
function intelFindMission(plain, prior) {
  const find = {label:'Find my place', href:finderPath, primary:true};
  const scan = {label:'Scan objective', href:'#app/lens/objective'};
  const ask = () => intelAnswerOf('stuck', {
    headline:storyAllows(1) ? 'Which mission did you finish, or what does the objective on your screen say?' :
      'Open Find my place to set your progress, or scan the words on your screen.',
    links:[find, scan], query:{type:'finder'}, chips:['What am I missing?', 'How far am I?'],
  });
  const after = plain.match(/^(?:i |ive |i have )?(?:(?:just )?(?:beat|finished|completed|cleared|done)|(?:what|whats|which mission)(?: comes| do i do| is)?(?: next)? after) (.+?)(?: what(?:s| do i do) next)?$/);
  const clue = plain.match(/^(?:(?:im|i am) stuck (?:on|at|in)|(?:my |the )?(?:objective|screen) (?:is|says|reads)|which mission (?:is|says)|help me with (?:the )?mission) (.+)$/);
  const last = prior?.query?.type === 'finder' && prior.query;
  const follow = last?.id && /^(what now|whats next|what comes next|after that|and then|what do i do next|where is it|show me on the map|where do i go|next step|give me a hint|hint|how do i do that|help with this step)$/.test(plain);
  const intent = intelPersonalIntent(plain);
  if (intent === 'missing') return intelPlayerAnswer('missing');
  if (intent === 'prep') {
    const chapter = storyChapter(), gate = storyFacts.gates[chapter - 1];
    const links = [{label:'Chapter checklist', href:'#app/story', primary:true}];
    if (!gate || !storyAllows(chapter)) return intelAnswerOf('next', {headline:'Choose your current chapter to check what you could miss.', links});
    const todo = gate.before.filter(step => !storyTicked(step.id) && storyTextOk(step.text));
    return intelAnswerOf('next', {headline:storyGateState(gate), detail:todo[0]?.text || '',
      items:todo.slice(1, 5).map(step => ({title:step.text})), links,
      notes:['From your Chapter '+chapter+' checklist and community guides.'], chips:['What can I miss in this chapter?']});
  }
  const findNext = Boolean(after || follow && /next|then|after|now/.test(plain) && plain !== 'next step');
  const question = /^(?:how|can|could|what|when|where|which|why|who|does|is|do|are|tell me|show me)\b/.test(plain);
  const query = after?.[1] || clue?.[1] || (last && !last.id && !intent && !question ? plain : '');
  if (!query && !follow && !['stuck','next'].includes(intent)) return null;
  const hits = query ? finderMatches(query) : [];
  const hit = hits[0], close = hits.filter(other => hit.score - other.score < .09);
  if (query && (!hit || hit.score < .56 || findNext && hit.row.index >= 0)) return last && !clue && !after ? null : ask();
  if (last && !clue && !after && !intent && !follow && !hit?.exact && hit?.score < .77) return null;
  if (close.length > 1) return intelAnswerOf('stuck', {headline:'Which of these missions are you playing?',
    items:close.slice(0, 4).map(({mission, row}) => ({title:mission.title, sub:row.label, table:'missions', href:finderPath+'/'+mission.id+'/'+row.index})),
    links:[find], query:{type:'finder'}});
  const mission = follow ? findItem('mission', last.id) : hit?.mission || finderResume();
  if (!finderVisible(mission)) return intent === 'next' ? intelPlayerAnswer('next') : ask();
  const href = finderPath+'/'+mission.id;
  const notes = ['From the mission guides and your ticks on this device.'];
  if (findNext) {
    const candidates = finderFollowing(mission);
    return intelAnswerOf('next', {headline:candidates.length ? 'After '+mission.title+', check your map for these possible missions.' :
      'I found no further unticked missions linked to '+mission.title+' at this story setting.',
      items:candidates.map(m => ({title:m.title, sub:chapterName(m.chapter), table:'missions', href:finderPath+'/'+m.id})),
      links:[{label:'Check preparation', href:href+'/after', primary:true}, {label:'Chapters', href:'#app/story'}], notes,
      query:{type:'player'}, chips:['What should I do before moving on?']});
  }
  let index = hit?.row.index ?? (follow ? last.index : -1);
  if (follow && plain === 'next step') {
    const current = finderTarget(mission, index).objective;
    const next = current && finderObjectives(mission).find(row => row.index > current.index);
    if (!next) return intelAnswerOf('next', {headline:'That is the last objective I can show for this mission.', links:[{label:'Review the mission', href, primary:true}], notes, query:last, chips:['What comes next?']});
    index = next.index;
  }
  return intelMissionStep(mission, index, follow && /hint|how do i do that|help with/.test(plain));
}
function intelMissionStep(mission, index, explain) {
  const {hint, links, objective} = finderTarget(mission, index);
  const tip = finderTip(mission, objective), href = finderPath+'/'+mission.id;
  const notes = ['From the mission guides and your ticks on this device.'];
  const detail = explain ? tip?.body || 'I can’t match a specific hint to this step. Open the walkthrough for the full sequence.' : hint;
  return intelAnswerOf('next', {headline:mission.title+(explain && objective ? ' · '+objective.label : ''), detail:detail || 'Open the mission to review your progress.',
    links:[...links, {label:'Check preparation', href:href+'/'+index}], notes,
    query:{type:'finder', id:mission.id, index}, chips:[...(tip && !explain ? ['Give me a hint'] : []), 'Next step', 'What comes next?', 'What should I do before moving on?']});
}

function intelPlayerAnswer(mode) {
  const lines = completionLines(), estimate = completionEstimate(), percent = completionPercent(estimate.percent), open = {label:'Open 100%', href:'#app/progress', primary:true};
  const lineItem = line => ({id:line.id, title:line.label, table:'lines', sub:line.note, value:intelNumber(line.value)+' / '+intelNumber(line.target), bar:line.share, href:line.link || '#app/progress', done:line.done});
  if (mode === 'next') {
    const reminders = reminderData(), step = dispatchNextStep(), has = step.localPath !== '#guides';
    const items = reminders.items.slice(0, 4).map(row => ({id:row.id, title:row.title, table:'next', sub:row.brow, note:row.note, bar:row.share ?? null, href:row.href}));
    if (has) items.unshift({id:'step', title:step.title, table:'next', sub:'Next unchecked step', note:step.text, href:step.localPath});
    const worth = lines.filter(line => !line.done).sort((a, b) => b.share - a.share || b.weight - a.weight).slice(0, items.length ? 1 : 3);
    const links = [{label:'Find my place', href:finderPath, primary:!items.length}, {label:'Reminders', href:'#app/reminders'}];
    if (items.length) links.unshift({label:'Open it', href:items[0].href, primary:true});
    return intelAnswerOf('next', {headline:has ? step.text : items.length ? 'Next up · '+items[0].title : worth.length ?
      'Open Find my place and choose your last mission to see what comes next. Or try one of these 100% goals.' : 'All your 100% goals are complete.',
      notes:['From your ticks, guides and routes on this device.'], items:[...items, ...worth.map(lineItem)].slice(0, 5),
      links, query:{type:'player'}, chips:['I’m stuck', 'What am I missing?', 'How far am I?']});
  }
  if (mode === 'far') return intelAnswerOf('progress', {headline:'About '+percent+'% by what you have ticked here.', notes:['An estimate from this app’s ticks. The game’s own progress menu has the real figure.'], items:estimate.groups.map(group => ({id:group.name, title:group.name, table:'lines', sub:group.done+' of '+group.total+' goals done', value:completionPercent(group.earned)+'%', unit:'of '+group.weight+'%', bar:group.earned / group.weight, href:'#app/progress'})), links:[open], query:{type:'player'}, chips:['What am I missing?', 'What should I do next?']});
  const missing = lines.filter(line => !line.done).sort((a, b) => b.share - a.share || b.weight - a.weight);
  if (mode === 'missing' && missing.length) open.href = '#app/progress/todo';
  if (mode === 'hundred') return intelAnswerOf('hundred', {headline:'100% has '+lines.length+' goals. Finishing the story is worth '+lines[0].weight+'%, '+estimate.groups.map((group, i) => i === 0 ? 'jobs and tasks '+(group.weight - lines[0].weight)+'%' : group.name.toLowerCase()+' '+group.weight+'%').join(', ')+'.', notes:['You are at about '+percent+'% by what you have ticked here.'], items:missing.slice(0, 5).map(lineItem), total:missing.length, links:[open], query:{type:'player'}, chips:['What am I missing?', 'What can I miss in this chapter?']});
  return intelAnswerOf('missing', {headline:missing.length ? intelNumber(missing.length)+' of '+lines.length+' goals still open for 100%. '+(missing[0].share ? 'Closest to done: ' : 'The biggest: ')+missing[0].label+'.' : 'Every 100% goal is ticked.', notes:['From what you have ticked in this app.'], items:missing.slice(0, 5).map(lineItem), total:missing.length, links:[open], query:{type:'player'}, chips:['What should I do next?', 'How do I get 100%?']});
}

// ---------------------------------------------------------------- from the reading to an answer

var intelOtherGame = /\b(?:gta|grand theft auto|auto) ?(?:1|2|3|4|5|i|ii|iii|iv|v|online|advance|san andreas|vice city stories|liberty city|chinatown)\b|\bsan andreas\b(?! (?:ufo|photo))|\bliberty city stories\b|\bvice city stories\b|\bchinatown wars\b|\blost and damned\b|\bgay tony\b/;
// Which of the words for a measure is the one to rank by, and which way round.
function intelSort(read, table) {
  const key = table === 'vehicles' ? 'v' : 'w', overall = table === 'vehicles' ? 'mean' : 'overall';
  const list = read.measures.filter(entry => entry[key] && !(entry.degree === 2 && read.than)), bad = read.measures.filter(entry => !entry[key]);
  if (bad.length && !list.length) return {missing:bad[0]};
  if (bad.length) return {missing:bad[0]};
  if (!list.length) return read.best && !(read.best.degree === 2 && read.than) ? {key:overall, way:read.best.way, asked:true, vague:true} : null;
  const main = list.find(entry => entry.degree === 3) || list.find(entry => entry[key] !== 'price') || list[0];
  let way = main.way;
  if (main.degree < 3) {
    const bestWay = read.best?.degree !== 2 ? read.best?.way : 0;
    if (main[key] === 'price' && main.degree === 0) way = read.high ? 1 : read.low || bestWay ? -1 : way;
    else if (main.degree === 0) way = read.low || bestWay === -1 ? -1 : 1;
    else if (read.low && /^(least|less)$/.test(read.tokens[main.at - 1] || '')) way = -way;
  }
  return {key:main[key], way, asked:true, others:list.filter(entry => entry !== main && entry[key] !== main[key])};
}
function intelFilters(read, table, sort) {
  const filters = [], key = table === 'vehicles' ? 'v' : 'w', fields = read.measures.filter(entry => entry[key] && entry[key] !== 'price');
  for (const {op, value, big} of read.limits) {
    const field = big ? 'price' : fields[0]?.[key] || 'price', say = intelShow(table, field, value), noun = field === 'price' ? '' : intelMeasures[table][field].short+' ';
    const bounds = {max:['up to ', n => n <= value], min:['from ', n => n >= value], below:['under ', n => n < value], above:['over ', n => n > value]};
    const [prefix, within] = bounds[op];
    filters.push({field, side:op === 'max' || op === 'below' ? 'upper' : 'lower', price:field === 'price', label:noun+prefix+say, test:row => row[field] != null && within(row[field])});
  }
  if (read.seatsMin) filters.push({field:'seats', label:'at least '+intelPlural(read.seatsMin, 'seat'), test:row => row.seats >= read.seatsMin});
  else if (read.seats) filters.push({field:'seats', label:intelPlural(read.seats, 'seat'), test:row => row.seats === read.seats});
  if (read.years && table === 'vehicles') filters.push({label:'model year '+(read.years[0] === read.years[1] ? read.years[0] : read.years[0]+' to '+read.years[1]), test:row => row.year >= read.years[0] && row.year <= read.years[1]});
  if (read.drive) filters.push({label:read.drive, test:row => row.drive === read.drive});
  if (read.make) filters.push({label:read.make, test:row => row.make === read.make});
  if (read.set) filters.push({label:'the '+read.set+' set', test:row => row.set === read.set});
  if (read.than) {
    const other = read.than.row, field = read.than.key;
    filters.push({label:(read.than.way > 0 ? 'above ' : 'below ')+'the '+other.name+' ('+intelShow(table, field, other[field])+(field === 'price' ? '' : ' '+intelMeasures[table][field].short)+')', test:row => row[field] !== null && other[field] !== null && read.than.way * (row[field] - other[field]) > 0});
  }
  return filters;
}
var intelRows = read => read.entities.filter(entity => entity.list.some(entry => ['vehicles', 'weapons'].includes(entry.table)))
  .map(entity => ({...entity, list:entity.list.filter(entry => ['vehicles', 'weapons'].includes(entry.table)).sort((a, b) => b.weight - a.weight)}));

function intelEngine(question, prior = null) {
  if (typeof intelData === 'undefined' || typeof discoveryRecords !== 'function') return null;
  const plain = normalise(String(question).replace(/<[^>]*>/g, ' '));
  if (!plain || plain.length < 2 || plain.split(' ').length > 40) return null;
  if (intelOtherGame.test(plain)) return null;
  const personal = intelFindMission(plain, prior);
  if (personal) return personal;
  // After a ranking "it" is the one in first place, and the answer names it.
  if (prior?.query?.type === 'rank' && prior.items?.length && /\b(it|its|that one|this one|the (first|top|winning) one|that (car|gun|bike|weapon|vehicle|boat|plane|truck|pistol|rifle|shotgun))\b/.test(plain) && intelIndex().byId.has(prior.items[0].id)) prior = {...prior, query:{type:'item', table:prior.query.table, id:prior.items[0].id, ids:prior.items.map(item => item.id), keys:[], mode:''}};
  const held = prior?.query?.type === 'item' && intelIndex().byId.get(prior.query.id);
  if (held) question = String(question).replace(/\bthan (it|that|this|that one|this one)\b/i, () => 'than the '+held.name); // "what is better than it"
  question = String(question).replace(/\b(ppl|lambos?|mercs?|beamers?|bimmers?|vettes?|helis?|g ?-?wag[oe]ns?|unlimited|trophys|achie?vments?)\b/gi, word => ({trophy:'trophies', achievment:'trophies', achivment:'trophies', ppl:'people', lambo:'lamborghini', merc:'mercedes', beamer:'bmw', bimmer:'bmw', vette:'corvette', heli:'helicopter', unlimited:'infinite'})[word.toLowerCase().replace(/s$/, '')] || 'g class').replace(/ n (?=where|how|what|when|who|the)\b/gi, ' and ').replace(/\bhow much (?=damage|range|speed|power|accuracy)\b/i, 'what ');
  if (/^(is|does)\b/.test(plain) && /\b(?:[arf]wd|4wd|4x4|wheel drive) or not$/.test(plain))
    question = String(question).replace(/\bor not[?!.\s]*$/i, '');
  const read = intelRead(question), {text, clean} = read, answer = intelDecide(read, plain, prior?.query ? prior : null);
  if (answer && read.fixed.length && answer.known && !answer.hiddenAll) { const used = read.fixed.filter(([, to]) => !read.left.includes(to)); if (used.length) answer.notes.push('Read '+used.map(([from, to]) => '“'+from+'” as “'+to+'”').join(', ')+'.'); }
  return answer;
}

function intelDecide(read, plain, prior) {
  const {text, clean, left} = read, rows = intelRows(read), q = prior?.query;
  const missionEntity = read.entities.find(entity => entity.list.some(entry => entry.table === 'missions')), trophyEntity = read.entities.find(entity => entity.list.some(entry => entry.table === 'trophies'));
  const only = words => left.every(word => words.has(word));

  // 1. Things on the screen already: "show them on the map", "compare those two".
  if (q) {
    if (/\b(on|open|to) (the )?(map|atlas)\b/.test(plain) && !rows.length && !read.pins && !read.place) {
      const link = prior.links?.find(entry => /^#discover/.test(entry.href)), maps = prior.items.filter(item => item.map);
      if (link) return intelAnswerOf('map', {headline:'Here they are on the map.', items:prior.items, links:[{...link, primary:true}], query:q});
      if (maps.length) return intelAnswerOf('map', {headline:intelPlural(maps.length, 'of them has', 'of them have')+' a pin on the map.', notes:['Pins are community reports.'], items:maps, links:[{label:'Show '+maps[0].title+' on the map', href:maps[0].map, primary:true}], query:q});
      return intelUnknown('I could not find a pin for any of those.', {query:q, links:[{label:'Open the map', href:'#discover', primary:true}]});
    }
    const ids = (q.ids || (q.type === 'item' ? [q.id] : prior.items.map(item => item.id))).map(id => intelIndex().byId.get(id)).filter(Boolean);
    if (/\b(compare|versus|vs|difference|side by side)\b/.test(plain) && rows.length < 2 && ids.length) {
      const picked = rows.length ? [ids[0], rows[0].list[0].row] : ids.slice(0, /\b(three|all)\b/.test(plain) ? 3 : 2);
      if (picked.length > 1 && left.every(word => /^(compare|versus|vs|difference|side|first|second|two|three|top|both|them|between|against|together|other|last)$/.test(word))) return intelCompareAnswer(picked, '');
    }
    if (q.type === 'compare' && !rows.length && !read.kinds.length && !read.pins && !read.place && /^(and )?(where|wheres|how (do|can) i (get|find))\b/.test(plain) && /\b(it|them|that|those|one|both)\b/.test(plain)) return intelUnknown('Which one? Pick a name.', {intent:'which', query:q, chips:ids.map(row => 'Where can I find the '+row.name+'?')});
    if (q.type === 'compare' && !rows.length && !read.kinds.length && (read.measures.length || read.best) && only(new Set('them they their theirs these those two both between more each'.split(' ')))) { const sort = intelSort(read, q.table); if (sort?.key) return intelCompareAnswer(q.ids.map(id => intelIndex().byId.get(id)), sort.vague ? '' : sort.key); }
  }

  if (/\b((best|better|worst|good|nicest|coolest) looking|prettiest|ugliest|sexiest|most beautiful|cutest)\b/.test(plain) && (read.kinds.length || rows.length)) return intelUnknown('Looks are a matter of taste, so I will not pick one.', {checked:true, links:[{label:'Open Showroom', href:'#app/showroom', primary:true}]});

  // 2. The player's own game.
  if (/^(what|whats)( should| can| do| could| shall)? ?(i|we)? ?(do )?(next|now)\b|\bwhat (should|shall|can|could) (i|we) (do|play)( next| now| first| today)?$|\b(next|unchecked|unfinished) (step|thing|task|objective|guide)\b|\bwhat now$|\b(im|i am) bored\b|\bresume my\b|\bwhere (did i leave|was i)\b|\bwhats next\b/.test(plain) && !rows.length && !read.kinds.length && !read.place && left.every(word => /^(am|have|next|now|should|shall|could|play|playing|today|tonight|first|bored|resume|unchecked|unfinished|steps?|things?|tasks?|guide|objective|leave|left|off|was|were|start|something|anything|game|whats|what|after|else|missions?|story|lost|idea)$/.test(word))) return intelPlayerAnswer('next');
  if (/\b(what|whats|anything) (am i|are we|have i|is|s)? ?(missing|missed|left|remaining|outstanding)\b|\bleft to do\b|\bhavent i (done|found|finished)\b|\bwhat (else )?(do|have) i (still )?(need|have) to (do|finish)\b|\bstill (need|have) to\b/.test(plain) && !read.pins && !/chapter/.test(plain) && !read.kinds.length && left.every(word => /^(am|have|has|had|missing|missed|left|remaining|outstanding|still|need|havent|done|finished|finish|found|anything|everything|100|percent|completion|complete|completing|game|yet|what|whats|things?|stuff|else|collect|after|story|full)$/.test(word))) return intelPlayerAnswer('missing');
  if (/\b(100|hundred) ?(percent|complet\w+)?\b/.test(plain) && /\b(get|need|reach|take|takes|do|count|counts|requirements?|checklist|complet\w+|percent|for|100)\b/.test(plain) && left.every(word => /^(100|hundred|percent|completion|complete|completing|completionist|need|needed|reach|take|takes|required|requirements?|requires?|checklist|count|counts|towards?|toward|achieve|long|full|what|does|game|getting|percentage)$/.test(word)) && !rows.length && !read.pins) return /\bhow long\b/.test(plain) ? intelUnknown('I could not find how long 100% takes.', {links:[{label:'Open 100%', href:'#app/progress', primary:true}]}) : intelPlayerAnswer('hundred');
  if (/\bhow (far|close|much)\b.*\b(am i|have i|i am|ive|done|completed|through)\b|\bmy (progress|completion|percentage|percent|stats)\b|\bwhat (percent|percentage)\b|\bhow (am i|im) doing\b/.test(plain) && !rows.length && !read.pins && !read.kinds.length && left.every(word => /^(am|have|ive|progress|completion|percentage|percent|stats|statistics|far|close|much|done|complete|completed|finished|through|game|story|100|whats|what|doing|total|overall|current|show|into|along|played|now)$/.test(word))) return intelPlayerAnswer('far');

  // 3. Story: what can be missed, the points of no return, how it ends.
  const missable = /\b(missables?|miss|missed|miss out|permanently lose|lose forever)\b/.test(plain), missed = !q && intelMissedAnswer(intelPlainWords(read.said)); if (missed) return missed;
  if (typeof storyFacts !== 'undefined') {
    const only = list => left.every(word => list.test(word)) && !rows.length && !read.pins && !read.place;
    if (/\b(replay|replaying|redo|redoing|chapter select|mission select|(play|do) (a |the |old |past |previous |my )?(missions?|chapters?|story|it) (again|over)|restart (a |the |my )?(missions?|chapters?|story)|(go|going|get) back to (a |an |the )?(chapters?|previous|earlier|old|past|last|first|second|third|fourth|fifth|missions?))\b/.test(plain) && (missionEntity || only(/^(replay|replaying|replayed|replayable|redo|redoing|missions?|chapters?|select|selection|selector|play|again|over|old|past|previous|earlier|completed|finished|failed|restart|restarting|story|back|going|go|possible|way|allowed|able|once|after|done|main|heists?|already|last|first|any|there|game|gta|option|menu|later|it|of|gold|medals?)$/))) return intelFactAnswer('replay', storyFacts.replay.text);
    if (/\bmissions?\b/.test(plain) && /\b(wont|will not|doesnt|does not|not|cant|cannot|isnt|stuck|blocked|glitched|bugged|broken)\b.*|\b(stuck|blocked|glitched|bugged|broken)\b/.test(plain) && only(/^(missions?|wont|will|doesnt|does|not|cant|cannot|isnt|stuck|blocked|glitched|bugged|broken|start|starting|begin|trigger|triggering|appear|appearing|show|showing|up|load|loading|work|working|story|next|main|my|progress|marker|icon|map|available|missing|why|no|new|are|there|any|on|in|is)$/) && /\b(start|starting|begin|trigger|triggering|appear|appearing|show|showing|load|loading|work|working|stuck|blocked|glitched|bugged|broken|available)\b/.test(plain)) return intelFactAnswer('stuck', storyFacts.stuck.text, 'Official advice, checked '+intelDay(storyFacts.checked)+'.', {label:'Open glitch help', href:'#guides/guide/glitch-help', primary:true});
    if (/\b(miss|missing|missed|missables?|skip|skipped|skipping)\b/.test(plain) && /\b(100|hundred)\b/.test(plain) && only(/^(miss|missing|missed|missables?|skip|skipped|skipping|100|hundred|percent|completion|complete|block|blocks|stop|stops|still|get|if|lock|locked|out|affect|affects|something|anything|things?|stuff|items?|missions?|side|optional|count|counts|towards?|need|needed|ruin|ruins|any|of|the|prevent|prevents|possible|reach|game|after)$/)) return intelFactAnswer('missables', storyFacts.hundred.text.replace('nothing here', 'nothing on the app’s list of things to miss'));
  }
  if (/\b(what|which)\b.*\b(happens?|lose|missing|do)\b.*\b(at|by|after) (the )?end of (the )?chapter\b|\b(what|things)\b.*\bbefore (starting |i start |going to |moving to )?chapter [2-5]\b/.test(plain)) { const gate = intelGateAnswer(/\bbefore\b/.test(plain) && read.chapter ? read.chapter - 1 : read.chapter); if (gate) return gate; }
  if (/\bchapter\b/.test(plain) && /\b(what|which|do|does|will|anything|everything|stuff|things)\b.*\b(lose|lost|keep|kept|carry|carries|transfer|transfers|reset|resets|gone)\b/.test(plain) && read.chapter && !read.entities.length) { const gate = intelGateAnswer(read.chapter - (/\b(to|into|in|start|starts|begins?)\b[^.]*\bchapter\b/.test(plain) && !/\b(end|ends|ending|after|finish\w*|over|done)\b/.test(plain) ? 1 : 0), /\b(lose|lost|reset|resets|gone)\b/.test(plain) ? 'loses' : 'keeps'); if (gate) return gate; }
  if (/\b(point|points) of no return\b|\bno (going|turning) back\b|\bbefore (i )?(finish|finishing|end|ending|leave|leaving|complete|completing|the end of)\b.*\bchapter\b|\b(what|things).*\bbefore (the )?(end|next) (of )?(the )?(chapter)?\b/.test(plain)) { const gate = intelGateAnswer(read.chapter); if (gate) return gate; }
  if (missable && !missionEntity && !rows.length) {
    if (/\b(missions?|quests?|jobs)\b/.test(plain) && left.every(word => /^(missables?|miss|missed|missions?|quests?|jobs|still|optional|side|permanently|easily)$/.test(word))) return intelMissionsAnswer({kind:'miss', chapter:read.chapter});
    if (left.every(word => /^(missables?|miss|missed|still|permanently|easily|lose|forever|items?|stuff|anything|something|chapter|easy|before|off|choices?|choice|be|careful|not|dont)$/.test(word)) && !read.pins && !read.place) return intelMissablesAnswer(read.chapter, read.kinds.some(kind => kind.table === 'weapons') ? 'weapon' : /\bitems?\b/.test(plain) ? 'item' : /\bchoices?\b/.test(plain) ? 'choice' : '');
  }
  // Who lives and who does not: the same words for everybody until the whole story is open.
  if (state.spoilers && /\b(jason|lucia|they|couple|relationship)\b.*\b(breaks? up|split up|splits up|separate|stay together|leaves? (jason|lucia|him|her|each other))\b/.test(plain) && !/\b(i|we|my|cops?|police|chase)\b/.test(plain)) return intelHiddenAnswer('What becomes of people in the story is hidden by your story setting.');
  if (state.spoilers && (/^(so )?(does|do|did|will|is|are|can|who|which|when|how|what)\b.*\b(die|dies|died|dead|killed|death|survives?|alive|betrays?|betrayed)\b/.test(plain) && !/\b(i|you|we|my|your|me)\b/.test(plain) && (/^(so )?who\b|\b(everyone|anyone|someone|he|she|they|main character|protagonists?)\b/.test(plain) || [...intelNames(), ...classicCast.flatMap(person => [person.name, ...(person.aliases || []), ...person.name.split(' ')])].some(name => normalise(name).length > 1 && (' '+plain+' ').includes(' '+normalise(name)+' '))))) return intelHiddenAnswer('What becomes of people in the story is hidden by your story setting.');
  if (/\b(how|what|does|when|where|many)\b.*\b(story|game|gta)\b.*\b(end|ends|ending|endings|finish|finishes)\b|\b(best|good|bad|true|all|secret|different|multiple) endings?\b|^(the )?(endings?|final mission|last mission|finale|the end)$|\b(final|last) mission\b|\bendings?\b|\bfinale\b/.test(plain)) {
    if (!storyAllows(5)) return intelHiddenAnswer('How the story ends is hidden by your story setting.');
    if (/\b(before|prepare|preparing|ready for)\b/.test(plain)) { const gate = intelGateAnswer(5); if (gate) return gate; }
    const last = intelIndex().missions.filter(row => row.chapter === 5 && !row.extra).sort((a, b) => a.number - b.number);
    if (/^(the |whats |what is |which is |name )?(the )?(final|last) mission( called)?$/.test(plain)) return intelMissionAnswer({row:last.at(-1)}, 'chapter');
    return state.spoilers ? intelHiddenAnswer('How the story ends is hidden by your story setting.') : null; // the guides say how it ends
  }

  if (/^(hi|hello|hey|yo|help|help me|what can (you|i) (do|ask)( you)?|what do you (do|know)|how does this work|who are you|what are you|thanks|thank you|cheers)$/.test(plain)) return intelAnswerOf('help', {headline:/^(thanks|thank you|cheers)$/.test(plain) ? 'You’re welcome.' : 'Ask about a vehicle, a weapon, a mission, a place on the map, a cheat, the police or your own progress.', notes:['Answers come from the records in this app. If they do not cover something, I say so.'], chips:intelSuggestions().slice(0, 4).map(entry => entry.text)});

  // 4. Cheats, the police, trophies, and how the game's own menus work.
  const full = intelPlainWords(read.said || plain), safe = intelSafeAnswer(full, read) || intelStatusAnswer(full); if (safe) return safe;
  if (/\bspawn (me )?(an? |the )/.test(plain) && /^(how|can|i want|code|is there)\b/.test(plain)) return intelCheatAnswer(read);
  if (/^(how|where do i|what is the way|can (i|you|we))\b/.test(plain) && !missionEntity && !rows.length && !/\b(many|much|cheats?)\b/.test(plain)) { const guide = intelGuideAnswer(plain); if (guide) return guide; }
  if (/\b(glitch\w*|bug|bugs|bugged|crash|crashes|crashing|softlock\w*|not working|doesnt work|not starting|wont start|wont load|not appearing|not showing|stuck)\b/.test(plain) && !missionEntity && !rows.length) return intelUnknown('I cannot tell what went wrong in your game.', {intent:'stuck', notes:['The app keeps a list of known glitches and what has helped other players.'], links:[{label:'Glitches and stuck objectives', href:'#guides/guide/glitch-help', primary:true}]});
  if (/\bhow many chapters\b/.test(plain) && left.every(word => /^(many|chapters?)$/.test(word))) return intelAnswerOf('count', {headline:'The story has five chapters after the prologue.', links:[{label:'Open Chapters', href:'#app/story', primary:true}]});
  if (/\bhow many (radio )?stations\b/.test(plain) && /\bradio\b/.test(plain) && left.every(word => /^(many|radio)$/.test(word))) return intelAnswerOf('count', {headline:'The game’s music credits name '+intelMusic().stations.filter(one => one.kind === 'Radio station').length+' radio stations.', links:[{label:'Open Radio', href:'#radio', primary:true}]});
  if (/\b(protagonists?|main characters?|playable characters?|who (do|can|am|are) (you|i|we) (play|playing)( as)?)\b/.test(plain) && left.every(word => /^(protagonists?|main|characters?|playable|play|playing|am)$/.test(word))) return {...intelAnswerOf('lookup', {engine:'lookup', headline:'You play as Jason Duval and Lucia Caminos.'}), lookup:leonidaPeople.filter(person => /^(Jason|Lucia)/.test(person.name)).map(dispatchLeonidaNote)};
  // Two leads is how the game was sold, so it is no secret. When the player can change between them is.
  if (/\b(play|playing|switch|switching|swap|swapping|change|changing|control)\b/.test(plain) && /\b(jason|lucia|both|characters?|protagonists?|woman|girl|female|man|male)\b/.test(plain) && left.every(word => /^(play|playing|switch|switching|swap|swapping|change|changing|control|jason|lucia|both|characters?|protagonists?|woman|girl|female|man|male|main|between|freely|anytime|whenever|as|time|them|can|free|roam|from|two|able|either|back|another|other|when|does)$/.test(word))) {
    const change = /\b(switch|switching|swap|swapping|change|changing)\b/.test(plain), guide = change && findItem('guide', 'switch-characters');
    if (!change && !/\bwhen\b/.test(plain)) return intelAnswerOf('leads', {headline:(/^(can|do|does|is|are|will)\b/.test(plain) ? 'Yes. ' : '')+'You play as both Jason Duval and Lucia Caminos.', links:[{label:'Open Characters', href:'#app/characters', primary:true}], query:{type:'leads'}, chips:['How do I switch characters?']});
    if (state.spoilers && !(guide && allowed(guide, state))) return intelAnswerOf('leads', {headline:'You play as both Jason and Lucia. When you can change between them freely is further into the story than your setting shows.', links:[intelStoryLink], query:{type:'leads'}});
  }
  if (!/\bcheat(s|ed|ing)? on (?!ps|xbox|playstation|console|series|my|the|a\b)/.test(plain) && /\b(cheats?|cheat codes?|button (combos?|combinations?|sequences?))\b/.test(plain) || /\bcodes?\b/.test(plain) && !/\b(safe|safes|door|doors|garage|garages|vault|gate|keypad|locker|bunker|laptop|computer|room|bank|redeem|dlc|discount|promo|qr)\b/.test(plain)) return intelCheatAnswer(read);
  if (trophyEntity && /\b(trophy|achievement)\b/.test(plain)) return intelTrophyAnswer(read, trophyEntity.list.find(entry => entry.table === 'trophies'));
  if (/\b(trophy|trophies|achievement|achievements|platinum|plat)\b/.test(text)) return intelTrophyAnswer(read);
  if (trophyEntity && trophyEntity.phrase.includes(' ') && !missionEntity && !rows.length && left.every(word => intelWeak.has(word) || /^(tips?|tricks?|pop|pops|popping|popped|wont|didnt|doesnt|isnt|stuck|guide|unlock|earn|glitched|bugged|working)$/.test(word) || intelHas(normalise(trophyEntity.list.find(entry => entry.table === 'trophies').row.requirement), word.replace(/s$/, '')))) return intelTrophyAnswer(read, trophyEntity.list.find(entry => entry.table === 'trophies'));
  if (trophyEntity && left.every(word => /^(tips?|tricks?|pop|pops|wont|didnt|doesnt|stuck|guide|unlock|earn)$/.test(word)) && !missionEntity && !rows.length) return intelTrophyAnswer(read, trophyEntity.list.find(entry => entry.table === 'trophies'));
  const police = /\b(cops?|police|feds|five o|5 0|law|wanted|stars?|heat|pigs|swat|sheriff)\b/.test(plain), knows = /\b(they|cops?|police|feds) (know|knows|recogni[sz]e[sd]?|have|got|saw|seen|remember|are looking for)\b/.test(plain) && /\b(my|me|our|the)\b/.test(plain);
  if (!(/\b(6|six) ?(wanted )?stars?\b/.test(plain) && /\b(lose|losing|escap\w*|evad\w*|rid|shake|hide|hiding|clear|lower|drop|remove|outrun|away|surviv\w*)\b/.test(plain)) && (police && /\b(lose|losing|escape|escaping|evade|evading|rid|shake|hide|hiding|avoid|clear|reduce|lower|drop|remove|off my|outrun|away|chasing|chase|stop|work|works|levels?|many|max|maximum|mean|means|explain|get wanted|how|what)\b/.test(plain) || knows || /^(wanted|wanted level|wanted levels|heat|stars|heat level|police)$/.test(plain)) && !read.pins?.types.includes('Police station') && (!rows.length || /\bwanted\b/.test(plain)) && !missionEntity && !/\b(scanner|radio|uniform|outfit for|helicopter|badge|station|officers? names?)\b/.test(plain) && !read.kinds.some(kind => kind.label !== 'cars' && kind.label !== 'vehicles' && kind.table !== 'weapons') && intelPlainWords(plain).split(' ').every(word => word.length < 2 || intelWeak.has(word) || intelHeatWords.test(word))) return intelHeatAnswer(plain);

  // 5. Questions the records cannot answer whatever the vehicle or gun.
  const lacking = intelNoData.find(([pattern]) => pattern.test(plain));
  if (lacking && (rows.length || read.kinds.length || read.measures.length) && !read.pins) {
    const row = rows[0]?.list[0].row, table = row ? intelTableOf(row) : read.kinds[0]?.table || 'vehicles', key = lacking[2] && intelMeasures[table][lacking[2]] ? lacking[2] : '';
    return intelUnknown('I could not find '+lacking[1]+(row ? ' for the '+row.name : '')+'.', {notes:row && key && row[key] !== null && intelAllowed(row) ? ['What they do give: '+intelFieldText(row, key)] : [], closest:row && intelAllowed(row) ? [intelRecordItem(row, key)] : [], query:row ? {type:'item', table, id:row.id, keys:[], mode:''} : null});
  }

  // 6. Missions.
  const asksMission = /\b(missions?|quests?)\b/.test(text), missionWords = /^(missions?|quests?|do|complete|completing|finish|finishing|beat|pass|start|starting|begin|walkthrough|walkthru|guide|help|stuck|steps?|pay|pays|paid|payout|reward|rewards|money|earn|worth|give|gives|given|giver|gave|who|lead|play|playing|plays|character|chapter|stranger|strangers|side|optional|missable|main|story|is|can|through|long|when|unlock|task|much|cash|many|job)$/;
  if (missionEntity && !(rows.length && rows[0].phrase.length >= missionEntity.phrase.length)) {
    const entry = missionEntity.list.find(one => one.table === 'missions'), size = missionEntity.phrase.split(' ').length, single = size === 1;
    // Every word outside the title that is not about missions in general is looked for in the walkthrough.
    const outside = read.tokens.filter((word, i) => i < missionEntity.at || i >= missionEntity.at + size), clues = outside.filter(word => !intelStop.has(word) && !missionWords.test(word) && !missable), whole = !outside.some(word => !intelStop.has(word));
    if (whole || !single || asksMission || !clues.length && /\b(walkthrough|walkthru|complete|finish|beat|pay|pays|reward)\b/.test(text)) {
      const mode = /\b(pay|pays|paid|payout|reward|rewards|money|earn|worth|cash|how much|(i|you) get for)\b/.test(text) ? 'pay' : /\bwho\b.*\b(gives?|given|giver|gave|starts?)\b|\b(giver|given by)\b/.test(text) ? 'giver' : /\bwho\b.*\bplay|\bplay as\b/.test(text) ? 'lead' : /\b(what|which) chapter\b/.test(plain) ? 'chapter' : missable ? 'miss' : '';
      if (mode && clues.length && mode !== 'miss') { const answer = intelMissionAnswer(entry, '', clues); return answer && answer.hiddenAll ? answer : answer && {...answer, known:false, headline:'I know '+entry.row.name+', but not “'+clues.join(' ')+'”.'}; }
      return intelMissionAnswer(entry, mode, clues);
    }
  }
  if (asksMission || /\b(given|gives?) by\b/.test(text)) {
    const {people} = intelIndex(), names = read.tokens.filter(word => people.has(word) && word.length > 2 && !/^(the|de|key|west|delight|grant)$/.test(word) && !intelStop.has(word)), rest = left.filter(word => !missionWords.test(word) && !people.has(word) && !/^(featuring|involving|from|as|mandatory|available|highest|paying|most|best)$/.test(word));
    const label = names.map(word => word[0].toUpperCase()+word.slice(1)).join(' ');
    const kind = missable ? 'miss' : /\b(side|optional)\b/.test(text) ? 'side' : /\b(main|mandatory|story)\b/.test(text) ? 'main' : '', pays = /\b(pay|pays|paying|money|reward|rewards|earn|cash)\b/.test(text);
    if (!rest.length && !read.place && !read.pins && !missionEntity) {
      const person = names.length ? (/\b(given by|from|for|by|gives?|give)\b/.test(clean) ? {giver:names.at(-1)} : /^(jason|lucia)$/.test(names[0]) ? {lead:names[0]} : {who:names.at(-1)}) : {};
      if (names.length || read.chapter !== null || kind || pays || /\b(how many|list|all|every)\b/.test(plain) || read.tokens.every(word => intelStop.has(word) || /^missions?$/.test(word))) return intelMissionsAnswer({chapter:read.chapter, kind, pays, ...person, giverLabel:label, whoLabel:label});
    }
    if (rest.length) return intelUnknown('I could not find a mission that matches that.', {links:[{label:'Open missions', href:'#guides', primary:true}]});
  }
  if (read.chapter !== null && !left.length && !rows.length && !read.pins && !read.kinds.length && read.tokens.length < 4) return intelMissionsAnswer({chapter:read.chapter});

  // 7. Side by side.
  const versus = /\b(v|vs|versus|compare|compared|comparison|difference|between|better|or|against|and)\b/.test(clean) || read.measures.some(entry => entry.degree === 2);
  const comparing = left.filter(word => !/^(v|vs|versus|compare|compared|comparison|differences?|between|against|wins?|winner|both|two|should|choose|pick|side|than)$/.test(word));
  if (rows.length >= 2 && versus && !read.kinds.some(kind => kind.phrase && read.limits.length)) {
    if (comparing.length) return intelUnknown('I do not know “'+comparing.join(' ')+'”, so I cannot compare them.', {closest:rows.slice(0, 2).map(entity => intelRecordItem(entity.list[0].row, 'price')).filter(item => intelAllowed({id:item.id}))});
    const table = rows[0].list[0].table, sort = intelSort({...read, than:null}, table);
    return intelCompareAnswer(rows.map(entity => entity.list[0].row), sort?.key && !sort.vague ? sort.key : '');
  }
  if (rows.length === 1 && comparing.length && /\b(vs|versus|compare|difference)\b/.test(clean)) return intelUnknown('I do not know “'+comparing.join(' ')+'”, so there is nothing to compare the '+rows[0].list[0].row.name+' with.', {closest:[intelRecordItem(rows[0].list[0].row, 'price')]});

  // 8. "faster than a Banshee": the named record is a limit.
  const than = read.measures.find(entry => entry.degree === 2) || read.best?.degree === 2 && {best:true, way:read.best.way};
  if (/\bthan\b/.test(clean) && rows.length === 1 && than) {
    const row = rows[0].list[0].row, table = intelTableOf(row), key = than.best ? (table === 'vehicles' ? 'mean' : 'overall') : than[table === 'vehicles' ? 'v' : 'w'];
    if (!key) return intelUnknown('I could not find that for '+table+'.');
    if (row[key] === null) return intelUnknown('There is no '+intelMeasures[table][key].short+' on record for the '+row.name+' to measure others against.', {closest:[intelRecordItem(row, '')]});
    read.than = {row, key, way:than.way, vague:!!than.best};
  }
  const unread = left.filter(word => !(word === 'than' && read.than) && !(/^(register|registering|registration)$/.test(word) && /\b(cheap\w*|price\w*|costs?|expensive)\b/.test(plain))); // the price of a car is what it costs to register

  // 9. One vehicle or weapon.
  if (rows.length && !read.than && !read.kinds.some(kind => kind.at < rows[0].at && read.best)) {
    const list = rows[0].list, row = list[0].row, table = intelTableOf(row), selling = table === 'vehicles' && /\b(sell|selling|sold)\b/.test(plain) && /\b(what|how much|price|for)\b/.test(plain), keys = selling ? ['sell'] : [...new Set(read.measures.map(entry => entry[table === 'vehicles' ? 'v' : 'w']).filter(Boolean))];
    const around = (' '+plain+' ').replace(' '+rows[0].phrase+' ', ' ').trim(), mode = (plain => /\b(based on|inspired by|inspiration|real life|irl|real car|real world|real gun|real version|modelled on|modeled on)\b/.test(plain) ? 'real' : /\b(where|location|locations|spawn|spawns|find|get|obtain|steal|found)\b/.test(plain) && !keys.length ? 'where' : /\b(who makes|manufacturer|maker|brand)\b/.test(plain) ? 'make' : /\b(what class|which class|what type|what kind|class)\b/.test(plain) ? 'class' : read.drive || /\bdrive ?train\b|\bwheel drive\b/.test(plain) ? 'drive' : '')(around); // "Class Act Comet" does not ask for a class
    const rest = unread.filter(word => !(selling && /^(sell|selling|sold)$/.test(word)) && !/^(based|inspired|inspiration|life|irl|real|world|version|modelled|modeled|location|locations|spawn|spawns|obtain|steal|located|manufacturer|maker|brand|class|drivetrain|wheel|drive|many|much|map|score|scores|near|me|big|does|hold|holds|fit)$/.test(word));
    if (rest.length || rows.length > 1 || read.place || read.measures.length && !keys.length && read.measures.every(entry => entry.word !== 'how much')) return intelUnknown(rest.length ? 'I know the '+row.name+', but not “'+rest.join(' ')+'”.' : 'I could not find that about the '+row.name+'.', {part:rest.length > 0, weak:!rows[0].phrase.includes(' '), closest:intelAllowed(row) ? [intelRecordItem(row, '')] : [], query:{type:'item', table, id:row.id, keys:[], mode:''}});
    const side = read.kinds.find(kind => kind.test && kind.table === table && !['vehicles', 'cars', 'weapons', 'guns'].includes(kind.label));
    const capacity = read.seatsMin || read.seats;
    if (/^(is|are|does|do|has|have|can|will)\b/.test(plain) && intelAllowed(row) && (capacity || read.drive || side)) {
      const said = capacity ? [row.seats != null, read.seatsMin ? row.seats >= capacity : row.seats === capacity, intelFieldText(row, 'seats')] : read.drive ? [!!row.drive, row.drive === read.drive, intelItemAnswer(list, [], 'drive').headline] : [!!row.cls, side.test(row), intelItemAnswer(list, [], 'class').headline];
      const answer = intelItemAnswer(list, capacity ? ['seats'] : [], ''); return {...answer, yes:true, headline:(said[0] ? said[1] ? 'Yes. ' : 'No. ' : '')+said[2]};
    }
    if (q?.type === 'item' && !keys.length && !mode && !read.best && /^(and|what about|how about|or)\b/.test(plain)) return intelItemAnswer(list, q.keys, q.mode);
    return intelItemAnswer(list, keys.length ? keys : read.best ? [table === 'vehicles' ? 'mean' : 'overall'] : [], mode);
  }

  // 10. Follow-ups that change one part of the last question.
  const asked = {measure:read.measures.length || read.best, limits:read.limits.length || read.years || read.seatsMin || read.seats || read.drive || read.make, kind:read.kinds[0], pins:read.pins || read.underwater, place:read.place || read.near};
  const joins = /^(and|what about|how about|or|but|ok|now|only|just|with|in|near|under|over|below|which|whats|show me)\b/.test(plain);
  const pinKind = read.kinds.find(kind => kind.pin), follow = new Set('them they their theirs those these instead same other others one ones more option options that its first top buy'.split(' '));
  if (q && !(read.than && q.type === 'item') && unread.every(word => follow.has(word)) && !read.real) {
    if (q.type === 'item' && !asked.kind && !asked.pins && !asked.place) {
      const row = intelIndex().byId.get(q.id), table = q.table, side = table === 'vehicles' ? 'v' : 'w', keys = [...new Set(read.measures.map(entry => entry[side]).filter(Boolean))], entry = [{row, weight:1}];
      if (/\b(where|find|get|location|spawn)\b/.test(plain) && !keys.length) return intelItemAnswer(entry, [], 'where');
      if (keys.length && !read.measures.some(m => m.degree === 3) && !read.limits.length) return intelItemAnswer(entry, keys);
      if (read.measures.length && !keys.length) return intelUnknown('I could not find that for the '+row.name+'.', {query:q, closest:[intelRecordItem(row, '')]});
    }
    if (q.type === 'rank' && !asked.pins && !asked.place && (asked.measure || asked.limits || asked.kind)) {
      const table = asked.kind?.table || q.table, next = {...q, notes:[]}, sameTable = table === q.table;
      const sort = intelSort(read, table);
      if (sort?.missing) return intelUnknown('I could not find '+sort.missing.word+' for '+table+'.', {query:q});
      if (asked.kind) { if (asked.measure && !joins) return intelRankFrom(read); next.kind = asked.kind; if (!sameTable) { next.table = table; next.filters = []; next.sort = {key:table === 'vehicles' ? 'mean' : 'overall', way:1, asked:true, vague:true}; } next.real = ''; next.thirds = []; }
      if (sort) { next.sort = sort; next.thirds = []; }
      const filters = intelFilters(read, table, sort);
      if (filters.length) next.filters = [...(next.filters || []).filter(old => !(old.price && filters.some(one => one.price))), ...filters];
      if (!next.sort.asked && (read.best || read.measures.length)) next.sort.asked = true;
      return intelRankAnswer(next);
    }
    if (q.type === 'pins' && (asked.pins || asked.place || pinKind) && !asked.measure && !asked.limits && (joins || !asked.pins)) return intelPinsAnswer({...q, pins:read.pins || q.pins, place:read.near === 'me' && !read.place ? null : read.place || q.place, near:read.near === 'me' || /nearest|closest/.test(plain) ? 'me' : read.place ? '' : q.near, count:false});
    if (q.type === 'missions' && missable) return intelMissionsAnswer({...q, kind:'miss'});
    if (q.type === 'missions' && read.chapter !== null) return intelMissionsAnswer({...q, chapter:read.chapter});
    if (q.type === 'mission' && !asked.kind && !asked.pins) {
      const entry = intelIndex().names.get(normalise(q.name))?.find(one => one.table === 'missions');
      const mode = /\b(pay|pays|reward|how much|worth)\b/.test(plain) ? 'pay' : /\bwho\b/.test(plain) ? 'giver' : ''; if (entry && mode) return intelMissionAnswer(entry, mode);
    }
  }
  if (q?.type === 'mission' && /\b(what does it pay|who gives it|how much does it pay|what does it give|reward)\b/.test(plain)) return intelMissionAnswer(intelIndex().names.get(normalise(q.name)).find(one => one.table === 'missions'), /who/.test(plain) ? 'giver' : 'pay');
  if (q?.type === 'missions' && missable) return intelMissionsAnswer({...q, kind:'miss'});

  // 11. Places. A word that is both a kind of vehicle and a pin ("garage") is a pin when the question is about where.
  const placeWords = /^(on|map|located|location|locations|many|total|count|somewhere|anywhere|place|places|spots?|marked|left|deposit|cash|change|fix|within|inside|closest|water|under|things?|stuff|hidden|interesting|cool|fun|visit|see|nearest|area|district|town|city|island|far|way|directions|here|me|am|happening|everything|something|anything|them|still|find|collect|are|pieces?|items?|missing|missed|found|havent|collected|remaining|have)$/;
  const unplaced = unread.filter(word => !placeWords.test(word)), count = /\b(how many|number of|total)\b/.test(plain);
  let pins = read.pins;
  if (/\b(can|do|does|could|to|should) (i |you |we )?(store|fish|club|park|shop|bank)\b|\bhow many (fish|\w+ can (i|you|we))\b/.test(plain)) return null; // a verb, not a place
  if (read.underwater) pins = !pins || /hidden things|collectibles/.test(pins.label) ? {types:['Shipwreck'], layers:['Underwater discoveries'], label:'underwater finds'} : pins;
  if (!unplaced.length && !read.entities.length && !read.real && !read.limits.length && !read.seats && !read.make && !read.drive && (pins || read.near && !read.kinds.length || read.place && !read.kinds.length)) {
    const measured = read.measures.filter(entry => !/^(how much)$/.test(entry.word));
    if (!measured.length && (!read.kinds.length || pins && read.kinds.every(kind => /^(vehicles?|cars?|weapons?|guns?|rides?)$/.test(kind.phrase)))) {
      if (pins) return intelPinsAnswer({pins, mine:/\b(i|ive|havent|missing|missed|left|remaining|still)\b/.test(plain) && /\b(found|missing|missed|left|remaining|collected|havent)\b/.test(plain), place:read.place, near:/^me/.test(read.near) && !read.place ? 'me' : '', count, notes:[]});
      if (read.near && !read.place) return intelPinsAnswer({pins:null, place:null, near:'me'});
      if (read.place && /\b(what|whats|things|stuff|anything|show|see|visit|cool|interesting|do)\b/.test(plain)) return intelPinsAnswer({pins:{types:intelCollectTypes.concat('Landmark', 'Treasure'), layers:['Easter eggs'], label:'sights, Easter eggs and treasures'}, place:read.place, near:''});
      if (read.place && !read.place.also && !/\b(how|many|who|when|why)\b/.test(plain)) return intelPlaceAnswer(read.place);
    }
  }

  if (/^(where|wheres)\b|\b(locations?|spawns?|spots?)$/.test(plain) && read.kinds.length === 1 && read.kinds[0].table === 'vehicles' && !rows.length && !asked.measure && !asked.limits && !asked.pins && unread.every(word => /^(steal|find|spawns?|are|get|located|locations?|spots?)$/.test(word)) && !['cars', 'vehicles'].includes(read.kinds[0].label)) {
    const word = read.kinds[0].phrase.split(' ').at(-1).replace(/s$/, ''), spots = discoveryRecords().rows.filter(pin => (discoveryLayer(pin) === 'Standout vehicles' || /helipad/i.test(pin.type) && word === 'helicopter') && (intelHas(normalise(pin.name), word) || /helipad/i.test(pin.type)) && intelPinOk(pin)).sort((a, b) => /helipad/i.test(a.type) - /helipad/i.test(b.type) || !discoveryArea(a) - !discoveryArea(b));
    if (spots.length && word.length > 2) return intelAnswerOf('pins', {headline:'The map has '+intelPlural(spots.length, 'spot')+' for '+read.kinds[0].label+', '+(spots.some(pin => /helipad/i.test(pin.type)) ? 'helipads included.' : 'starting with '+spots[0].name+'.'), notes:['Pins are community reports. A vehicle is not there every time.'], items:spots.slice(0, 6).map(pin => intelPinItem(pin, null)), total:spots.length, links:[{label:'Show on map', href:discoveryPinHref(spots[0].id), primary:true}], query:{type:'pin', id:spots[0].id}});
  }

  if (/\b(free|for nothing|pick ?up|lying|without (paying|buying))\b/.test(plain) && read.kinds.length === 1 && read.kinds[0].table === 'weapons' && !rows.length && !asked.measure && !asked.limits && !asked.pins && unread.every(word => /^(free|steal|find|get|nothing|pick|pickup|up|lying|around|anywhere|location|locations|without|paying|buying|spawn|grab)$/.test(word))) {
    const word = read.kinds[0].phrase.replace(/s$/, ''), spots = discoveryRecords().rows.filter(pin => discoveryLayer(pin) === 'Weapon pickups' && intelHas(normalise(pin.name), word) && intelPinOk(pin)).sort((a, b) => !discoveryArea(a) - !discoveryArea(b));
    if (spots.length) return intelAnswerOf('pins', {headline:'The map has '+intelPlural(spots.length, 'spot')+' where a '+word+' can be picked up.', notes:['Pins are community reports.'], items:spots.slice(0, 6).map(pin => intelPinItem(pin, null)), total:spots.length, links:[{label:'Show on map', href:discoveryPinHref(spots[0].id), primary:true}], query:{type:'pin', id:spots[0].id}});
  }

  // 12. A place or pin by its own name.
  const named = plain.match(/^(?:(?:do you know )?(?:wheres|where)(?: is| are| can i find| do i find| do you find| to find| do i get to)?|find|locate|show me|directions to|how do (?:i|you) get to|take me to|go to|whats|what is)? ?(?:the )?(.+?)(?: located| at| on the map| in (?:gta|the game).*)?$/)?.[1]?.replace(/^(state )?(prison|jail|penitentiary)$/, 'leonida penitentiary').replace(/^(military|army|air|airforce|air force) base$/, 'mile zero air station');
  if (named && state.spoilers && !asked.measure && !asked.limits && (named.includes(' ') || /\b(where|wheres|locate)\b/.test(plain))) { intelRecordPins({name:'', make:''}); if (intelPinsByName.get(named)?.length && !intelPinNames(named).length) return {...intelHiddenAnswer(), pinName:named}; }
  if (named && !asked.measure && !asked.limits) {
    let spots = intelPinNames(named).concat(intelPinNames('the '+named)), part = '';
    if (!spots.length && /^(where|wheres|find|locate|how do (i|you) get to|directions|take me)\b/.test(plain) && named.length > 2 && !rows.length && !read.kinds.length && !asked.pins && !intelWeak.has(named)) { // "where is the zoo": the one landmark with that in its name
      const holds = discoveryRecords().rows.filter(pin => /^(Landmark|Named place)$/.test(pin.type) && (' '+normalise(pin.name)+' ').includes(' '+named+' ')), names = new Set(holds.map(pin => normalise(pin.name)));
      if (names.size === 1) { spots = holds.filter(intelPinOk); part = named; if (!spots.length) return intelHiddenAnswer(); }
    }
    if (spots.length && (named.includes(' ') || /\b(where|wheres|find|locate|directions|get to|go to)\b/.test(plain) || plain === named)) {
      const items = spots.slice(0, 5).map(pin => intelPinItem(pin, null));
      return intelAnswerOf('pin', {headline:spots[0].name+(spots.length > 1 ? ' has '+spots.length+' pins' : ' is '+(discoveryArea(spots[0]) ? 'in '+discoveryArea(spots[0]) : intelNearTown(spots[0]) || 'on the map'))+'.', notes:[...(discoveryShown(spots[0]).description && intelTextOk(spots[0].description) ? [spots[0].description] : []), ...(part ? ['Read “'+part+'” as '+spots[0].name+'.'] : []), 'Pins are community reports.'], items, total:spots.length, links:[{label:'Show on map', href:discoveryPinHref(spots[0].id), primary:true}], query:{type:'pin', id:spots[0].id}});
    }
  }

  // 13. Ranking and lists. Every word has to be accounted for.
  if ((read.kinds.length || read.real || read.make || asked.measure || asked.limits) && (asked.pins || asked.place || missionEntity)) {
    return read.kinds.length && !left.length ? intelUnknown('I could not find '+read.kinds[0].label+' by place.', {links:[{label:'Open the map', href:'#discover', primary:true}]}) : null;
  }
  if (read.kinds.length || read.real || read.make || asked.measure || asked.limits) {
    const counting = count && read.kinds.length && !asked.measure;
    const rest = unread.filter(word => !/^(many|total|count|than|based|inspired|life|irl|real|version|equivalent|lookalike|replica|brand|seater|money|cash|dollars|value|option|options|choice|possible|can|does|with|around|there|world|that|which|anything|something|everything|cars?|else|for|i|brands?|map|drivable|driveable|different|them)$/.test(word) || word === 'value' || word === 'for');
    if (!read.kinds.length && !read.real && !read.make && !read.limits.length && /\b(money|cash|rich|dollars)\b/.test(plain)) return null; // "get money fast" is not about a vehicle
    if (rest.length) {
      if (read.real && /\b(vs|versus|compare|or)\b/.test(clean)) return intelUnknown('Those are real-life names, and each covers several vehicles here. Ask about one of them, or name two vehicles from the game to compare.');
      if (read.real && /\b(based|inspired|real|irl|modell?ed|lookalike|like an?)\b/.test(plain)) { const table = [...intelIndex().real.keys()].filter(row => intelIndex().real.get(row).includes(' '+read.real+' ') && intelAllowed(row)); return intelUnknown('I could not find anything based on “'+[...read.tokens].filter(word => !intelStop.has(word)).join(' ')+'”.', {notes:table.length ? ['These are based on something with “'+read.real+'” in the name:'] : [], closest:table.slice(0, 3).map(row => ({...intelRecordItem(row, 'price'), sub:row.real}))}); }
      if (read.kinds.length || read.make) return intelUnknown('I could not find “'+rest.slice(0, 5).join(' ')+'”.', {soft:true, notes:['I can rank '+(read.kinds[0]?.label || 'them')+' by price, speed, handling, strength and rating, for example.'].map(line => read.kinds[0]?.table === 'weapons' ? 'I can rank '+read.kinds[0].label+' by price, damage, accuracy, range, handling and magazine.' : line)});
      return null;
    }
    const answer = intelRankFrom(read, counting); if (answer) return answer;
  }
  // 14. Nothing here reads it. A plain "where is X" that no table knows is answered as unknown by the caller.
  return null;
}
function intelRankFrom(read, counting = false) {
  let kinds = read.kinds.slice(), kind = kinds[0], notes = [], table = kind?.table;
  const makeTable = read.makeTables && (read.makeTables.has('vehicles') ? 'vehicles' : 'weapons'), realTable = read.real && ([...intelIndex().real].some(([row, text]) => intelTableOf(row) === 'vehicles' && text.includes(' '+read.real+' ')) ? 'vehicles' : 'weapons');
  if (kinds.length > 1) { // "luxury SUVs", "4 seater convertible cars": all of them, the general word last
    const same = kinds.filter(one => one.table === kind.table); if (same.length < kinds.length) return null;
    const narrow = same.filter(one => !['vehicles', 'cars', 'weapons', 'guns'].includes(one.label)), used = narrow.length ? narrow : same.slice(0, 1);
    const joined = /\b(or|and)\b/.test(read.clean) && used.length > 1;
    kind = used.length === 1 ? used[0] : {table:kind.table, label:used.map(one => one.label).join(joined ? ' and ' : ', '), test:row => used[joined ? 'some' : 'every'](one => one.test(row)), read:''};
  }
  const onlyWeapon = read.measures.some(entry => entry.w && !entry.v), onlyVehicle = read.measures.some(entry => entry.v && !entry.w) || read.seatsMin || read.seats || read.drive;
  table = table || realTable || makeTable || read.than && intelTableOf(read.than.row) || (onlyWeapon && !onlyVehicle ? 'weapons' : onlyVehicle && !onlyWeapon ? 'vehicles' : null);
  if (!table) return null;
  const sort = intelSort(read, table);
  if (sort?.missing) return intelUnknown('I could not find '+sort.missing.word+' for '+(kind?.label || table)+'.', {notes:[table === 'vehicles' ? 'For vehicles they rate speed, acceleration, handling and strength.' : 'For weapons they rate damage, accuracy, range and handling.']});
  if (sort?.key === 'dirt' && !read.best && !read.high && (!kind || ['cars', 'vehicles'].includes(kind.label)) && table === 'vehicles') { kind = {table, label:'off-road vehicles', test:row => row.cls === 'Off-Road', read:'“Off-road” here is the class the records call Off-Road.'}; }
  const filters = intelFilters(read, table, sort);
  if (read.than?.vague) notes.push('You did not say better at what, so this uses the '+(table === 'vehicles' ? 'average of the five ratings' : 'overall rating')+'.');
  if (read.real) filters.push({label:'based on “'+read.real+'”', test:row => (intelIndex().real.get(row) || '').includes(' '+read.real+' ')});
  const fallback = {key:read.than ? read.than.key : table === 'vehicles' ? 'mean' : 'overall', way:read.than?.key === 'price' ? -1 : 1, asked:false};
  if (read.than && !sort) fallback.way = read.than.way;
  const thirds = (sort?.others || []).filter(entry => entry.degree === 1 || entry.degree === 0 && read.best).map(entry => ({key:entry[table === 'vehicles' ? 'v' : 'w'], way:entry.way, word:entry.word})).filter(entry => !(entry.key === 'price' && read.limits.some(limit => limit.big)));
  if (counting) { const rows = intelData[table].filter(row => (!kind || kind.test(row)) && filters.every(filter => filter.test(row))); return intelAnswerOf('count', {headline:'The records list '+intelNumber(rows.length)+' '+[kind?.label || table, ...filters.map(filter => filter.label)].join(', ')+'.', notes:['That counts variants and special editions as well as base models.'], items:rows.filter(intelAllowed).sort((a, b) => (b.mean ?? b.overall ?? 0) - (a.mean ?? a.overall ?? 0)).slice(0, 4).map(row => intelRecordItem(row, '')), total:rows.length, query:{type:'rank', table, kind, filters, sort:fallback}, source:intelSource[table]}); }
  return intelRankAnswer({table, kind:kind && kind.test ? kind : null, filters, sort:sort || fallback, thirds, notes, real:read.real, show:read.count > 1 ? Math.min(read.count, 10) : 0});
}
function intelPlaceAnswer(place) {
  const href = place.district ? '#discover/district/'+encodeURIComponent(place.district) : place.point ? '#discover/point/'+discoveryNumber(place.x)+'/'+discoveryNumber(place.y) : '#discover/search/'+encodeURIComponent(place.label);
  const rows = discoveryRecords().rows.filter(row => intelPinOk(row) && (place.district ? row.district === place.district : normalise(row.area).includes(normalise(place.label))));
  return intelAnswerOf('place', {headline:place.label+' is on the map'+(rows.length ? ', with '+intelPlural(rows.length, 'pin') : '')+'.', notes:['Pins are community reports.', ...(place.read ? [place.read] : [])], items:rows.filter(row => ['Landmark', 'Easter Egg'].includes(row.type)).slice(0, 4).map(row => intelPinItem(row, null)), links:[{label:'Open '+place.label+' on the map', href, primary:true}], query:{type:'pins', pins:null, place, near:''}, chips:['Collectibles in '+place.label, 'Easter eggs in '+place.label]});
}

// ---------------------------------------------------------------- passages: how-to questions

// Guides answer what no table holds: how to, can I, why, what happens if. The text is in assets/intel/passages.dat
// (build-intel-passages.py), fetched the first time a question needs it; the app's own tables are added to it here. There is
// no index: the words asked about are looked for in the text itself, which takes a few milliseconds.
//
// A passage is an answer only if it covers the question's words (the rare ones count most) and says the kind of thing that
// was asked for. What is shown is the guide's own sentences, cut short, with the guide's name. Otherwise Intel says that it
// could not work the question out.
var intelSlang = {u:'you', ur:'your', r:'are', wat:'what', wot:'what', wut:'what', ppl:'people', w:'with', til:'until', till:'until', wheres:'where is', whats:'what is', whos:'who is', hows:'how is', whens:'when is', theres:'there is', arent:'are not', isnt:'is not', dont:'do not', doesnt:'does not', didnt:'did not', cant:'can not', cannot:'can not', couldnt:'could not', wont:'will not', havent:'have not', im:'i am', ive:'i have', ill:'i will', youre:'you are', its:'it is',
  gonna:'going to', wanna:'want to', gotta:'have to', tho:'', pls:'', plz:'', tf:'', wtf:'', bro:'', bruh:'', lol:'', lmao:'', ngl:'', hasnt:'has not', wasnt:'was not', wouldnt:'would not', cuz:'because', bc:'because', coz:'because', thru:'through', yall:'you', b4:'before', hrs:'hours', mins:'minutes', pic:'photo', pics:'photos', vid:'video', vids:'videos', hp:'health', irl:'real life', mc:'main character', gf:'girlfriend', bf:'boyfriend', smth:'something', abt:'about', n:'and', da:'the', dem:'them', heli:'helicopter', whip:'car', cops:'police', cop:'police', popo:'police', feds:'police', lambo:'lamborghini', merc:'mercedes', beamer:'bmw', bimmer:'bmw', vette:'corvette', rolls:'rolls royce',
  // slips the spelling rule cannot put right
  invinsible:'invincible', invincable:'invincible', snipr:'sniper', dissapear:'disappear', dissapears:'disappears', dissapeared:'disappeared', disapeared:'disappeared', granade:'grenade', granades:'grenades', suppresor:'suppressor', supressor:'suppressor', pistle:'pistol', wepon:'weapon', wepons:'weapons', weponds:'weapons', jewelery:'jewelry', jewlery:'jewelry'};
var intelPlus = text => String(text).replace(/\bgta ?(?:\+|plus\b)/gi, 'gtaplus');
var intelPlainWords = question => normalise(intelPlus(question).replace(/<[^>]*>/g, ' ')).split(' ').map(word => intelSlang[word] ?? word).join(' ').replace(/\s+/g, ' ').trim();

// Words that mean the same in a question and in a guide. Each line is one idea; a question word that is on a line also finds
// the others. Stems: "gambl" finds gamble, gambled and gambling.
var intelSame = `police cop officer law sheriff|escape evade shake outrun lose|car vehicle automobile|gun weapon firearm|buy purchase bought buyable|sell sold sale resell|money cash buckme dollar|home house safehouse apartment property|
clothes clothing outfit wardrobe dress|delete destroy erase wipe remov rid|video footage record cctv|camera cctv footage security|arrest bust jail caught|die dead died death kill wasted|gambl bet poker blackjack roulette slots|jewelry jewellery jewel|minimap radar|
coop multiplayer together friend mate split-screen co-op|price cost fee|actor actress voice performer portray voiced|repair fix mend renovat renovation|respray spray paint|sleep bed nap|wait skip time|heal health medkit zombix|swim dive diving underwater|fly pilot flying|
hunt hunting|live spawn habitat|fuel gas petrol refuel|electric ev charg recharg|relationship romance love marry|quick fast quickly rapid quickest fastest|rob robbery stickup burgle burglar|heist bank robbery|steal stole stolen theft thief hotwir carjack|trophy achievement|begin beginning beginner early start|best good top|
big size large square|bigfoot sasquatch skunk|song track music|gym workout exercise lift muscle fit|shower freshen wash|eat food hunger hungry restaurant|hair haircut barber beard salon|storm hurricane weather rain|alien ufo|tattoo ink|boot trunk|map atlas|
earn make made|deposit stash bank savings|hog boar pig|gator alligator|steer autopilot self-driving|upgrade mod modify custom customi|register registration|retrieve recover return refill restore regain|impound impounded tow|switch swap|drop dump|jewelry necklace watch loot|fence fences|invest stock shares|drug weed cocaine narcotic|
prostitut hooker|stripclub strip dancer|picture photo photograph selfie|flip roll over|disguise mask|hide hidden stealth|knock takedown|silencer suppressor|scope sight attachment|bulletproof armor armour vest|bicycle bike cycle|motorbike motorcycle|boat watercraft|plane aircraft jet|helicopter chopper|
trailer mobile|hour time long length|length long hours|dlc expansion update|disc physical|cheat code|hostage civilian|beat defeat kill win|find locate location where|unlock access open|quit leave exit|controller controls button press|camera first-person view|pc computer steam|edition ultimate|microtransaction real-money|crew gang|raise increase improve boost build upgrade|stronger strength fitness muscle gym|lap private|jail prison penitentiary|weight bodyweight|wear wore worn put|hurricane storm|sneak stealth crouch|underwater scuba dive|settings options|handgun pistol|story campaign|chapters chapter`.replace(/\n/g, '').split('|').map(line => line.split(' ').map(word => word.replace(/-/g, ' ')));
var intelStem = word => word.length === 4 && /[^aious]s$/.test(word) ? word.slice(0, 3) : word.length < 5 || /\d|ss$/.test(word) ? word : word.replace(/(?:ies)$/, 'y').replace(/(?:ings?|ed|es|s|e)$/, '').replace(/([bdgmnprt])\1$/, '$1');
var intelShortSuffix = '(?:[bdgmnprt]?(?:s|es|ed|ing))?'; // "tow" is not "tower"
var intelSuffix = '(?:[bdgmnprt]?(?:e|es|s|ed|d|ing|ings|er|ers|y|ies|ion|ions|able))?';
var intelWeak = new Set((' a an the of in on at to for from with within is are was were be been being am do does did done can could should would will shall may might must i me my mine we us our you your yours he him his she her hers it its they them their this that these those there here what which who whom whose how where when why not no yes or and but if so than then as by about into out up off over again just only even also too very really actually ' +
  'game games gta vi 6 grand theft auto leonida please tell show give get gets got getting go goes going went have has had want need know let lets like thing things stuff way ways some any every all one ones something anything someone anyone player players people ever still now today yet already possible able use using used work works working happen happens happened mean means meant best good better easy easily easiest much many lot lots kind type sort put take takes took see look looking find finding come comes coming came say says said think help new make makes next through because until while during after before without most max maximum certain current currently instead real exist exists located').split(' '));

var intelPassagesLoad = null, intelPassagesHeld = null, intelPassagesFailed = false, intelFacts = {}, intelPages = new Map(); // the list once its file has been read
// Resolves to the searchable passages; a file that cannot be fetched (offline, never opened before) leaves the app's own tables.
function intelPassages() {
  return intelPassagesLoad ||= fetch(ASSETS+'intel/passages.dat').then(response => {
    if (!response.ok) throw Error('Unavailable');
    // offline.js keeps the file when it passes through. On a first visit the worker may not be there yet: ask once more when it is.
    const worker = canInstallWeb && !offlineShellOff && navigator.serviceWorker;
    if (worker && !worker.controller) worker.addEventListener('controllerchange', () => fetch(ASSETS+'intel/passages.dat').then(again => again.arrayBuffer()).catch(() => {}), {once:true});
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }).then(data => {
    const list = intelPassageList(data), seen = new Map(); intelPassagesFailed = false; intelFacts = data.facts || {}; intelWritten = data.answers || intelWritten;
    for (const p of list) for (const word of new Set((p.t+p.h+p.b).split(' '))) if (word.length > 4) seen.set(word, (seen.get(word) || 0) + 1);
    intelEnglish = new Set((data.words || '').split(' ')); for (const [word, n] of seen) if (n > 1) intelEnglish.add(word);
    intelFixes.clear();
    return intelPassagesHeld = list;
  }, () => { intelPassagesLoad = null; intelPassagesFailed = true; return intelPassageList({checked:'', docs:[]}); });
}
var intelDay = date => /^\d{4}-\d\d-\d\d$/.test(date || '') ? new Date(date+'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'}) : String(date || '');
var intelFlat = text => ' '+normalise(intelPlus(text))+' ';
var intelSentences = text => text.replace(/\b(vs|Mr|Mrs|Dr|St|No)\. /g, '$1.\u0002').replace(/([.!?]["”’)]?)\s+(?=["“(]?[A-Z0-9$])/g, '$1\u0001').replace(/\u0002/g, ' ').split('\u0001').filter(Boolean);

// The words a title or heading is about: "How to Deposit Money in GTA 6" is about depositing money.
var intelTopic = text => intelFlat(text).trim().split(' ').filter(word => word.length > 1 && !intelWeak.has(word));
// The headings the page of one thing has. A page in those groups with others is a guide to the group ("Vehicles: how they work").
var intelPageHeads = new Set(['', 'How to start', 'Walkthrough', 'Choices', 'Good to know', 'Rewards', 'Where to find it', 'Where', 'How to get it']);
var intelTasks = new Set(['Missions', 'Strangers', 'Strangers Missions']), intelThings = new Set(['Vehicles', 'Weapons']);
function intelPassageList(data) {
  const list = [], pages = intelPages = new Map();
  const dates = new Map(Object.entries(data.dated || {}).flatMap(([date, ids]) => ids.map(id => [id, date]))); // records taken in on another day than the rest
  const add = (doc, heading, lines) => {
    for (let at = 0; at < lines.length;) { // a long section is searched in parts of about 900 characters
      const part = []; let size = 0;
      while (at < lines.length && (size < 900 || /^[-#|] /.test(lines[at]) && size < 2400)) { part.push(lines[at]); size += lines[at].length; at++; }
      list.push({doc, heading, lines:part, t:doc.flat, h:intelFlat(heading), b:intelFlat(part.join(' ')), tw:intelTopic(doc.title), hw:intelTopic(heading)});
    }
  };
  for (const [id, title, group, before, fields, sections, chapter] of data.docs) {
    const doc = {id, title, group, before, chapter, sections, date:dates.get(id) || data.checked, source:'a community guide', flat:intelFlat(title+(group === 'Animals' ? ' animal wildlife hunt hunting' : '')), whole:[title, ...fields.flat(), ...sections.flat(2)].join(' ')};
    doc.index = ['Animals', 'Characters', 'Gangs', 'Properties', 'Radio Stations', 'Vehicles', 'Weapons', 'Strangers Missions'].includes(group) && !fields.length && sections.some(([heading]) => !intelPageHeads.has(heading));
    pages.set(id, doc);
    if (intelThings.has(group) && !doc.index) continue; // one car or gun answers only a question that names it (intelPageAnswer)
    if (fields.length) add(doc, '', fields.map(([label, value]) => label+': '+value));
    for (const [heading, lines] of sections) if (!intelTasks.has(group) || heading === 'Choices' || !intelPageHeads.has(heading)) add(doc, heading, lines); // the steps of a mission answer only a question that names it
  }
  for (const own of intelOwnDocs()) add({flat:intelFlat(own.title+' '+(own.words || '')), whole:'', before:0, ...own}, own.heading || '', own.lines.filter(Boolean));
  return list;
}
// The app's own tables as passages. Each keeps its own rule for when it may be shown (`open`) and its own page.
function intelOwnDocs() {
  const out = [], always = () => true, guides = 'community guides', kind = row => row.status === 'press' ? 'a press report' : 'official information';
  const heat = (row, words = '') => out.push({group:'own', title:'Heat and wanted level', words:'police cops stars wanted heat '+words, heading:row.name, lines:[row.look, row.means, row.helps, ...(row.clear || [])], href:'#app/heat', label:'Open Heat', date:heatFacts.checked, source:guides, open:always});
  heatFacts.states.forEach(row => heat(row)); heatFacts.known.forEach(row => heat(row, 'they know recognise'));
  for (const tip of heatFacts.tips) out.push({group:'own', title:'Heat and wanted level', words:'police cops busted arrested wasted', lines:[tip.text], href:'#app/heat', label:'Open Heat', date:heatFacts.checked, source:guides, open:always});
  for (const row of onlineFacts.rows) out.push({group:'own', title:row.title, words:'online multiplayer release platform', lines:[row.title+(/[.!?]$/.test(row.title) ? '' : '.'), row.summary], href:'#online', label:'Open Online', date:row.published || onlineFacts.checked, source:kind(row), open:always});
  for (const row of newsFacts.rows) if (row.kind !== 'app') out.push({group:'own', title:row.title, words:'news', lines:[row.title+'.', row.summary], href:'#app/news', label:'Open News', date:row.date, source:kind(row), open:always});
  if (typeof storyFacts !== 'undefined') {
    for (const gate of storyFacts.gates) {
      const open = () => storyAllows(gate.chapter), base = {group:'own', title:'Chapter '+gate.chapter, words:'story point of no return end', href:'#app/story', label:'Open Chapters', date:storyFacts.checked, source:guides, open, chapter:gate.chapter};
      out.push({...base, heading:'What you lose after Chapter '+gate.chapter, lines:['You lose: '+gate.loses.join('; ')+'.', 'You keep: '+gate.keeps.join('; ')+'.']});
      out.push({...base, heading:'Before you finish Chapter '+gate.chapter+': '+gate.title, lines:[gate.summary, ...gate.before.map(step => '- '+step.text)]});
    }
    for (const row of storyFacts.missables) out.push({group:'own', title:row.title, words:'missable miss later gone', lines:[row.title+': the last chance is '+row.until+'.', row.note, row.agreement === 'sources agree' ? '' : row.agreement === 'one source' ? 'Only one guide says so.' : 'Guides do not agree on this one.'], href:'#app/story', label:'Open Chapters', date:storyFacts.checked, source:guides, open:() => storyAllows(row.chapter), chapter:row.chapter});
    out.push({group:'own', title:'100% completion', words:'missable miss block stop', lines:[storyFacts.hundred.text.replace('nothing here', 'nothing on the app’s list of things to miss')], href:'#app/story', label:'Open Chapters', date:storyFacts.checked, source:guides, open:always});
    out.push({group:'own', title:'Mission replay and chapter select', lines:[storyFacts.replay.text], href:'#app/story', label:'Open Chapters', date:storyFacts.checked, source:guides, open:always});
  }
  for (const guide of library) if (guide.type === 'guide' && !guide.missionId && guide.steps?.length && !/^(completion-|enc-|cards-)/.test(guide.id)) out.push({group:'own', title:guide.title, words:(guide.aliases || []).join(' '), lines:[guide.summary, ...guide.steps.map(step => '# '+[step.title, step.body].filter(Boolean).join(': '))].filter(Boolean), href:'#guides/guide/'+guide.id, label:'Open guide', date:guide.checked || '', source:'the app’s guide', open:() => allowed(guide, state)});
  for (const place of regions) out.push({group:'own', title:place.title, words:'region area town place what is', lines:[place.title+': '+place.summary, 'It is in '+place.district+'.'], href:'#atlas/'+place.id, label:'Open atlas', date:'', source:'the regional atlas', open:always});
  return out;
}

// What was asked for, from the first words. The answer has to have something of that kind in it.
function intelAsks(plain) {
  if (/\bwhere( at| to)?$/.test(plain)) return 'where';
  if (/^(and |but |so )?(what|which) (day|date|year|month|time|chapter)\b/.test(plain)) return 'when';
  if (/^(and |but |so )?(where|which (place|area|city|town|region|shop|store))\b|\blocations?\b|\bhow (do|can|to) (i |you |we )?get to\b/.test(plain)) return 'where';
  if (/^(and |but |so )?(who|whose|which (character|person|actor))\b/.test(plain)) return 'who';
  if (/^(and |but |so )?when\b|\brelease date\b|\buntil when\b|\bhow (soon|long until|late)\b|^until\b/.test(plain)) return 'when';
  if (/^(and |but |so )?what is the (most|max|maximum|least|minimum|highest|limit|size)\b|\b(download|install|file|map) size\b|\bmax(imum)? (amount|cash|money)\b/.test(plain)) return 'amount';
  if (/\bhow (much|many|long|big|far|large|old|tall)\b|\bprice\b|\bcost\b|\bwhat (percent|percentage|size|number)\b/.test(plain)) return 'amount';
  if (/^(and |but |so )?(can|could|may|do|does|did|is|are|am|was|will|would|should|has|have)\b/.test(plain)) return 'able';
  if (/^(and |but |so )?why\b/.test(plain)) return 'why';
  if (/\bhow\b/.test(plain)) return 'how';
  return 'what';
}
var intelProper = /[a-z,;:(] ["“]?[A-Z][a-z’']+|^[^.]{0,60}\b[A-Z][a-z]+ [A-Z][a-z]+/;
// "How many cars": a number and then cars, not any number in a sentence that has cars in it.
var intelManyOf = (plain, text) => { const noun = plain.match(/\bhow many (\w+(?: \w+)?)/)[1].split(' ').filter(word => !intelWeak.has(word)).at(-1) || plain.match(/\bhow many (\w+)/)[1]; return RegExp(' (?:\\d[\\d ]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|no|unlimited)(?: \\w+){0,3}?(?='+intelConcept(noun).any.source.replace(/\(\?= \)$/, '')+' )').test(intelFlat(text)); };
var intelSays = {
  where:text => !/^(?!Location|Region|Area|Habitat|Where)[A-Z][\w -]{2,24}: /.test(text) && /\b(in|at|near|on|inside|behind|beside|from|north|south|east|west|under|to|around|across|along)\b/i.test(text) && intelProper.test(text),
  who:text => intelProper.test(text),
  when:text => /\b(chapters?|missions?|after|before|until|once|day|date|20\d\d|january|february|march|april|june|july|august|september|october|november|december|announced|morning|night|hours?)\b/i.test(text),
  amount:(text, plain) => /\bhow long\b/.test(plain) ? /\b(hours?|minutes?|days?|seconds?)\b/i.test(text) && /\d/.test(text)
    : /\b(download|install|file|storage|disk|gb)\b/.test(plain) ? /\d ?(GB|TB)\b/.test(text)
    : /\b(how (big|large|far|tall)|size)\b/.test(plain) ? /\d+ ?(km|miles?|metres?|meters?|m|feet|ft|square|times|acres|GB)\b|\b(twice|half|double) (the|as)\b|\b(bigger|larger) than\b/i.test(text)
    : /\b(price|cost|costs|fee|pay|how much (is|are|does|do|to|for))\b/.test(plain) ? /[$€£]\d|\bfree\b|\d%/i.test(text)
    : /\b(cash|money|dollars)\b/.test(plain) ? /[$]\d/.test(text)
    : /\bhow many \w{3}/.test(plain) ? intelManyOf(plain, text)
    : /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|no|free|none|unlimited|twice|half)\b/i.test(text),
  able:text => /\b(can|can['’]t|cannot|could|able|unable|allow\w*|lets?|no|not|never|only|yes|won['’]t|don['’]t|doesn['’]t|isn['’]t|aren['’]t|there (is|are|will)|there['’]s|option\w*|every|any|optional|impossible|needs?|must|stops?|if|when|before|after|draws?|makes?|helps?|last|chance|recogni[sz]\w*)\b/i.test(text),
  how:text => /\b(you|your|you['’]ll|press|hold|select|go|head|open|visit|use|by|to|choose|buy|wear|put|take|find|start|complete|finish|reach|talk|call|tap|pick|keep|drive|stand|approach)\b/i.test(text),
  why:text => /\b(because|since|so|if|until|once|means?|due|when|after|reason|only|not|cannot|can['’]t)\b/i.test(text),
};
// Sentences that lead up to an answer, talk about another game, or guess, are not the answer.
var intelLeadIn = /^spoiler (warning|alert)|\bspoilers? ahead\b|\b(this|our|the following|these|in-depth|dedicated) ([\w%]+ ){0,5}(guides?|article|page|list)\b|\bhere(['’]s| is| are)\b|\bwe(['’]ll|['’]ve|['’]re| will| have| are| can| know)\b|\bread on\b|\bif you(['’]re| are)? (wondering|want|need|looking)\b|\bfor reference\b|\bthese are the\b|\bis one of the (many )?\w+ (featured|available|in)\b|\byou might (be|have)\b|^that(['’]s| is) (pretty much |about )?(all|everything|it)\b|\beverything you need to know\b|\bas you can see\b|\b(pictures?|images?|screenshots?) (above|below)\b|\ball that remains\b|\bworth knowing\b|\bas mentioned\b|: see (how|our|the|where)\b/i;
var intelElseGame = /\b(GTA ?(5|V|4|IV|3|III|Online)|RDR ?2|Red Dead|San Andreas (had|let|has|was)|GTA:? (San Andreas|Vice City)|previous (GTA|games?|titles?|entries)|in the trailers?)\b/;
var intelGuess = /\b(necessarily|suggests?|suggesting|expected to|speculat\w*|rumou?r\w*|(?:is|are|will|most) likely|presumably|hints? (at|that)|seems? (to|like)|it appears|we (think|believe|expect)|often be|game mechanics)\b/i;

var intelConceptKept = new Map();
function intelConcept(word) {
  if (!intelConceptKept.has(word)) {
    const stem = word === 'based' ? word : intelStem(word), alts = new Set([stem, word]);
    for (const line of intelSame) if (line.some(other => other === word || intelStem(other) === stem)) line.forEach(other => alts.add(other.includes(' ') ? other : intelStem(other)));
    const any = list => RegExp(' (?!players? )'+(/^track(s|ers?)?$/.test(word) ? '' : '(?!trackers? )')+'(?:'+list.map(alt => alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')+(alt.length > 3 && !/\d/.test(alt) ? intelSuffix : alt.length > 2 && !/\d/.test(alt) ? intelShortSuffix : '')).join('|')+')(?= )', 'g');
    intelConceptKept.set(word, {word, own:any([stem]), any:any([...alts]), df:-1});
  }
  return intelConceptKept.get(word);
}
// A word that no passage has, and that is one slip away from a single word they do have: "aligator".
var intelPassageVocabulary = null;
function intelPassageWord(word, list) {
  if (intelPassageVocabulary?.list !== list) { const seen = new Map(); for (const p of list) for (const text of [p.t, p.h, p.b]) for (const one of text.split(' ')) if (one.length > 4 && !/\d/.test(one)) seen.set(one, (seen.get(one) || 0) + 1); intelPassageVocabulary = {list, seen}; }
  if (intelIndex().spelt.has(word)) return '';
  const close = [...intelPassageVocabulary.seen].filter(([other, n]) => n > 1 && Math.abs(other.length - word.length) < 2 && other[0] === word[0] && intelDistance(word, other, 1) < 2).map(([other]) => other);
  return new Set(close.map(intelStem)).size === 1 ? close[0] : '';
}
// The words that carry the question, each with how rare it is in the passages.
function intelConcepts(plain, list) {
  const words = [...new Set(plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word)))].slice(0, 12);
  const measure = concept => { if (concept.df < 0 || concept.size !== list.length) { concept.size = list.length; concept.df = list.reduce((n, p) => n + (p.t.search(concept.any) >= 0 || p.h.search(concept.any) >= 0 || p.b.search(concept.any) >= 0 ? 1 : 0), 0); } return concept; };
  return words.map(word => {
    let concept = measure(intelConcept(word));
    if (!concept.df && word.length > 5) { const right = intelPassageWord(word, list); if (right) concept = measure(intelConcept(right)); }
    return {...concept, idf:Math.log(1 + (list.length - concept.df + .5) / (concept.df + .5))};
  });
}
var intelCount = (text, pattern) => { pattern.lastIndex = 0; let n = 0; while (n < 6 && pattern.test(text)) n++; pattern.lastIndex = 0; return n; };
function intelRankPassages(plain, list) {
  const asked = intelAsks(plain), concepts = intelConcepts(plain, list), total = concepts.reduce((sum, c) => sum + c.idf, 0), verb = intelVerb(plain);
  if (!concepts.length) return {concepts, total, ranked:[]};
  const ranked = [], chapter = plain.match(/\bchapter (\d|one|two|three|four|five)\b/)?.[1], numbers = chapter && [chapter, ['', 'one', 'two', 'three', 'four', 'five'].indexOf(chapter) > 0 ? String(['', 'one', 'two', 'three', 'four', 'five'].indexOf(chapter)) : chapter];
  for (const p of list) {
    // A question about Chapter 1 is not answered from what is said about Chapter 4.
    if (chapter && (p.doc.chapter !== undefined ? !numbers.includes(String(p.doc.chapter)) : !numbers.some(one => (p.t+p.h+p.b).includes(' chapter '+one+' ')))) continue;
    let score = 0, covered = 0, inside = 0, topic = 0;
    for (const c of concepts) {
      const body = intelCount(p.b, c.any), own = body && intelCount(p.b, c.own), head = intelCount(p.h, c.any) > 0, title = intelCount(p.t, c.any) > 0;
      if (!body && !head && !title) continue;
      covered += c.idf; if (body || head) inside += c.idf; if (head || title) topic += c.idf * (intelCount(p.h, c.own) || intelCount(p.t, c.own) ? 1 : .8);
      score += c.idf * ((own ? .9 * own / (own + 1.2) : 0) + .9 * body / (body + 1.2) + (head ? .9 : 0) + (title ? .8 : 0));
    }
    if (covered / total < .5 || !inside) continue;
    // The other way round: how much of the title, or of the heading, the question is about.
    const about = Math.max(...[p.tw, p.hw].map(words => words.length ? words.filter(word => concepts.some(c => intelCount(' '+word+' ', c.any))).length / words.length : 0));
    // Headed: the heading (or the title, over an opening without one) asks the same thing about the same words.
    const asks = intelAsksOf(p, asked, plain), head = intelSameVerb(verb, p.heading || p.doc.title) ? intelHeadKind(p.heading || p.doc.title, asks) : -1, under = (p.heading ? head > 0 && asks === 'how' && verb && intelCount(p.h, intelConcept(verb).any) ? p.h+p.t : p.h : p.t), kept = concepts.reduce((sum, c) => sum + (intelCount(under, c.any) ? c.idf : 0), 0) / total;
    ranked.push({p, asks, headed:head > 0 && kept >= .8 && p.doc.group !== 'own', score:(head > 0 && kept >= .8 ? 1.2 : head < 0 && asks !== 'what' ? .85 : 1) * score * (covered / total) * (inside / total) ** .5 * (.75 + .5 * about) * (p.doc.group === 'own' ? 1.12 : p.doc.before ? .8 : 1), cover:covered / total, inside:inside / total, topic:topic / total, about});
  }
  return {concepts, total, ranked:ranked.sort((a, b) => b.score - a.score).slice(0, 30)};
}

// Does a heading ask what the player asks? "How to Save" and "Can You Rob Houses?" do; "Why You Should Save" does not say how.
var intelHeadOf = {how:/^(how (to|do|can)|steps?\b|complet\w+|finding|fix|repair|remov\w+|reach\w*|unlock\w*|get\w*|increas\w+|catch\w*|beat\w*|start\w*)\b/i, able:/^(can|could|do|does|is|are|will|should)\b/i, amount:/^how (many|much|long|big|large)\b|\b(size|price|prices|cost|length)\b/i, why:/^why\b/i, where:/^(where|finding|how to (find|get to|reach))\b|\blocations?\b/i, when:/^(when|what chapter)\b|\b(release|unlock\w*)\b/i, who:/^who\b/i, what:/^(what|which)\b|\b(explained|details)\b/i};
var intelHeadKind = (heading, asks) => !heading ? 0 : intelHeadOf[asks]?.test(heading) ? 1 : Object.entries(intelHeadOf).some(([kind, pattern]) => kind !== asks && pattern.test(heading)) ? -1 : 0;
// A sentence that leans on the one before it cannot stand alone.
var intelJoin = /^(However|Instead|Moreover|Nonetheless|Hence|Therefore|Additionally|Still|Also|Similarly|Otherwise|Alternatively|Now|So|But|Unfortunately|Fortunately|Do note that|Note that|Keep in mind that|Also, keep in mind that|Of course),? (?=\w)/;
var intelPlainly = text => { const cut = text.replace(intelJoin, '').replace(intelJoin, ''); return cut === text ? text : cut[0].toUpperCase()+cut.slice(1); };
var intelLeansOn = /^(another\b|once (that|this|it|you do|done|here|there|inside|at)\b|once you have (that|this|it)\b|(these|this|those|that|it|they|he|she|them|then|afterwards?)\b|doing so|to (do|get|find|use|reach) (so|it|them|this|that)\b|(while|although|though|since|because|as|if) (these|this|those|that|it|they|he|she|them)\b|such an?\b|good news|interact with it|after (that|this)|from (there|that|here)|(as an|for) example|tip:|either way)/i;
var intelLeans = {test:text => intelLeansOn.test(intelPlainly(text)) || /^[^.]{0,60}\bthis (type|kind|sort) of\b/i.test(text)};
// "How to Break Into Bank Vaults" has the bank and the money of "how do I put money in the bank", and is about something else.
var intelVerb = plain => plain.match(/\bhow (?:do|can|could|would|should|to|does) (?:(?:i|you|we|one|jason|lucia) )?(?:still |even |actually )?(\w+)/)?.[1] || '';
var intelSameVerb = (verb, heading) => { const other = heading.match(/^how to (\w+)/i)?.[1]; return !verb || !other || /^(get|do|use|make|find|go|have|be|see|play|work|complete)$/.test(verb) || intelCount(intelFlat(heading), intelConcept(verb).any) > 0; };
// A question of bare words ("dexters apartment") is read the way the title of the section answers.
var intelAsksOf = (p, asks, plain) => asks !== 'what' || /\b(what|which)\b/.test(plain) ? asks : /^(where|how to (find|get to|reach))\b|\blocations?\b/i.test(p.heading || p.doc.title) || /^how to find\b/i.test(p.doc.title) ? 'where' : /^how to\b/i.test(p.heading || p.doc.title) ? 'how' : asks;
var intelWarns = /\bnote that\b|\bwon['’]t be\b|\bnot be enough\b|^(once|after|when) you [^,]+, you(['’]ll| will)\b|^you lose\b|\bmost efficiently\b/i;
var intelTells = /^(press|hold|go|head|open|visit|use|choose|buy|take|select|talk|stand|approach|drive|pick|find|equip|keep|put|wear|call|get|start|complete|finish|steal|follow|simply|look|reach|wait|stay|crouch|tap|enter|leave|make|bring|dial)\b|^(to|if you|in order to) [^,]{3,90}, \w|\byou(['’]ll)? (will )?(need|have to|must|just|can|simply)\b|\bby \w+ing\b|\b(press|hold|select|visit|head to|go to)\b/i;

// A record about one animal, home or person: its name goes in front of the sentence that is shown.
var intelTitled = doc => !doc.index && !['Articles', 'Guides', 'Map Locations', 'own'].includes(doc.group) && !/\b(Guide|List|GTA 6)\b/.test(doc.title);
// The sentences of a passage that answer: the one with most of the question's words, and what follows it. Under a heading
// that asks the same question, the answer is where the section starts.
function intelPassageText(hit, concepts, asks, plain) {
  const {p} = hit, flat = p.h+p.t, rows = [], headed = hit.headed;
  p.lines.forEach((line, at) => { const mark = /^[-#|] /.test(line) ? line[0] : ''; (mark ? [line.slice(2)] : intelSentences(line)).forEach((text, n) => rows.push({text, at, n, mark})); });
  if (/\b(get|unlock|obtain|buy|find|use|reach|start|open)\b/.test(plain)) rows.forEach((row, i) => { if (row.n && !row.mark && rows[i - 1].text.length < 200 && /^to (get|unlock|obtain|buy|find|use|reach|start|open) (it|one|them|this|that)\b/i.test(row.text)) { row.text = rows[i - 1].text+' '+row.text; row.told = true; } });
  const total = concepts.reduce((sum, c) => sum + c.idf, 0);
  rows.forEach((row, i) => {
    const text = intelFlat(row.text);
    row.hit = concepts.reduce((sum, c) => sum + (intelCount(text, c.own) ? c.idf : intelCount(text, c.any) ? c.idf * .8 : intelCount(flat, c.any) ? c.idf * .5 : 0), 0) / total;
    const listed = row.text.endsWith(':') && !!rows[i + 1]?.mark && ['where', 'how', 'what', 'who'].includes(asks);
    row.lead = intelLeadIn.test(row.text) && !listed;
    // "Animal species: Panther" answers a question about the species and no other.
    const label = p.doc.group !== 'own' && row.text.match(/^([A-Z][\w /()-]{2,30}): /)?.[1]; row.other = !!label && row.text.length < 90 && !concepts.some(c => intelCount(intelFlat(label), c.any)) && !(asks === 'where' && /location|region|area|habitat|where|place/i.test(label)) && !(asks === 'amount' && /price|cost|size|number|reward|time/i.test(label));
    row.kind = (listed || !intelSays[asks] || intelSays[asks](row.text, plain) || asks === 'able' && /^(is|are|does|do|was)\b(?! (i|we|you|there)\b)/.test(plain) && row.hit >= .97) && !row.text.endsWith('?') && !(intelElseGame.test(row.text) && !/\b(gta (v|5|online)|red dead|san andreas)\b/.test(plain)) && !intelGuess.test(row.text) && !row.lead && !row.other;
    row.rank = row.hit + (row.kind ? .2 : -.2) - i * .006 + (listed && asks === 'how' ? .08 : 0) + (asks === 'how' && /^(press|hold|go|head|open|visit|use|choose|buy|take|select|talk|stand|approach|drive|to )\b|\byou (need|have|must|just|can|simply)\b/i.test(row.text) ? .08 : 0) + (asks === 'amount' && /[$]\d/.test(row.text) && /\b(much|price|cost|cash|money)\b/.test(plain) ? .12 : 0) - (row.text.length < 25 ? .05 : 0) + (asks === 'able' && /\byou (can|can['’]t|cannot)\b|\bthere(['’]s| is| are) (no|currently)\b/i.test(row.text) ? .15 : 0);
  });
  const verb = intelVerb(plain), gets = /\bhow (do|can|to) (i |you |we )?(get|obtain|find|buy|unlock)\b/.test(plain), titled = intelTitled(p.doc), unlocks = /\bhow (do|can|to|did) (i |you |we )?(unlock|open up|get access to)\b/.test(plain);
  for (const row of rows) {
    // The sentence has to stand by itself, say how when asked how, and not start where the question ends ("once you have it").
    const alone = !intelLeans.test(row.text) || titled || headed && row === rows[0] || row.n > 0 && !row.mark && !/^[^.]{0,60}\bthis (type|kind|sort) of\b/i.test(row.text);
    const tells = asks !== 'how' || p.doc.group === 'own' || row.mark || row.text.endsWith(':') && (rows[rows.indexOf(row) + 1]?.mark === '#' || /\b(to|by|need|follow|steps?|instructions)\b/i.test(row.text)) || /[,;] (then |and )?(unlock|enter|press|hold|go|head|take|use|open|visit|complete|finish|buy|get|steal)\b/.test(row.text) || intelTells.test(row.text) || /\byou (?!have\b(?! the)|had|are|were|will\b)\w+/i.test(row.text) || verb && intelCount(intelFlat(row.text), intelConcept(verb).own) > 0;
    const before = !/^you have now\b|\bnewly (acquired|unlocked|bought)\b/i.test(row.text) && !(/\bwhat (do|will|would|can) (i|you|we) (get|earn|win|unlock)\b|\brewards?\b/.test(plain) && !/\b(rewards?|unlocks?|gives?|get|gets|earns?|receives?|win|wins|worth|trophy|trophies|pays?|bonus\w*|credits?)\b|\$\d/i.test(row.text)) && !(gets && /^(once|after|when|now that) you( have|['’]ve| get| own)\b/i.test(row.text)) && !(/^what (happens|will happen)\b/.test(plain) && p.heading !== 'Choices' && !/\b(lose|loses|lost|gone|keep|will|you['’]ll|costs?|becomes?|leaves?|moves?|stops?|arrest\w*|respawn\w*|wakes?|impound\w*|if|when)\b/i.test(row.text));
    row.fit = alone && tells && before && (row.mark !== '#' && !row.text.endsWith(':') || intelSameVerb(verb, p.heading) || verb.length > 3 && /\b(press|hold|select|choose)\b/i.test(row.text) && intelCount(intelFlat(row.text), intelConcept(verb).own) > 0);
    if (unlocks && /\b(complet\w+|finish\w*|after|once)\b.*\b(unlocks?|opens? up)\b/i.test(row.text) && !/\byou(['’]ve| have) (already )?unlocked\b/i.test(row.text)) { row.fit = true; row.rank += .9; }
    if (!row.fit) row.rank -= .5;
    if (p.doc.group === 'Characters' && titled && asks === 'where' && !row.at && !row.mark) row.rank += .5; // who it is and where, before what happens later
    if (asks === 'how' && /^((do |also,? )?(note|keep in mind|be aware|remember) |there might|don['’]t forget)/i.test(row.text)) row.rank -= .25; // a warning beside the answer
    if (intelLeans.test(row.text) && !(headed && row === rows[0])) row.rank -= row.n ? .12 : .25;
    if (asks === 'how' && !row.mark && !intelTells.test(row.text)) row.rank -= .3;
    // A warning, or what follows once it is done, is not how to do it.
    if (asks === 'how' && !row.mark && intelWarns.test(row.text)) row.rank -= .35;
    // "Changing your clothes can be as simple as …" is about doing it; "you can request registered vehicles" is about having done it.
    if (asks === 'how' && verb.length > 3 && !row.mark) { const first = intelFlat(row.text).trim().split(' '), can = row.text.match(/\byou (?:can|could|will|may|must|need to|have to|should) (?:\w+ly )?(?!be|have|do|get|find|go|just|also|need)(\w+)/i)?.[1]; if (/ing$/.test(first[0]) && intelStem(first[0]) === intelStem(verb)) row.rank += .2; else if (new RegExp('\\bun'+intelStem(verb), 'i').test(row.text) || can && !intelCount(intelFlat(can), intelConcept(verb).any) && new RegExp('\\b(un)?'+intelStem(verb)+'\\w*ed\\b', 'i').test(row.text)) { row.rank -= .3; row.past = true; } }
  }
  if (headed) { // the first line that can be an answer
    const list = rows.findIndex((row, i) => !row.mark && row.text.endsWith(':') && rows[i + 1] && (asks === 'how' && (rows[i + 1].mark === '#' || /\b(press|hold|tap)\b/i.test(rows[i + 1].text)) ? true : (['where', 'who', 'how'].includes(asks) || asks === 'what' && /^(what|which) (is |are )?(in|all|can|are|included)\b/.test(plain)) && rows[i + 1].mark && concepts.some(c => intelCount(intelFlat(row.text), c.own))));
    const says = (row, i) => !row.text.endsWith('?') && !row.past && !(asks === 'how' && intelWarns.test(row.text)) && !(i && intelLeans.test(row.text)) && !row.lead && !row.other && !intelGuess.test(row.text) && !intelElseGame.test(row.text) && (asks === 'how' ? intelTells.test(row.text) || row.mark === '#' : asks === 'amount' ? intelSays.amount(row.text, /\bhow (many|long)\b/.test(plain) ? 'how' : plain) || /\d/.test(row.text) : asks === 'where' ? /\b(located|situated|found|sits|head(ing)? (over |down |up )?to|go to|visit|near|north|south|east|west|corner|buy|sold)\b[^.]* ["“]?[A-Z]/.test(row.text) : asks === 'when' || asks === 'who' ? intelSays[asks](row.text, plain) : i < 2);
    const own = row => concepts.some(c => intelCount(intelFlat(row.text), c.any)), near = rows.findIndex((row, i) => i < 8 && asks === 'how' && own(row) && says(row, i)), at = list >= 0 && list < 8 ? list : near >= 0 ? near : rows.findIndex(says);
    if (at >= 0 && at < 8) { rows[at].rank += 2; rows[at].kind = true; rows[at].hit = Math.max(rows[at].hit, .9); }
  }
  const best = rows.slice().sort((a, b) => b.rank - a.rank)[0];
  return {rows, best};
}
var intelPlot = /\b(pregnan\w*|baby|their (child|son|daughter)|betray\w*|dies|is killed|was killed|death of|murder(ed|s)? by|break(s|ing)? up|sacrific\w*|takes the fall|get married|wedding|both endings?|hot together)\b/i;
// Older characters who may turn up: that they do is story, so no passage says it below "Show everything".
var intelOldNames = [...classicCast.flatMap(person => [person.name.replace(/ [“"].*?[”"]/, ''), ...(person.aliases || [])]).filter(name => / /.test(name) && !/^(The|Little) |^(Eight|8) /.test(name)), 'Niko', 'Bellic', 'Vercetti', 'Valentina'];
var intelOldCast = new RegExp('\\b('+intelOldNames.join('|')+')\\b'), intelReturns = /\b(returning|former|past|old|previous) (characters?|protagonists?)\b|\bcharacters? (could |may |might )?returns?\b|\bcameos?\b/i;
// What opens later, though a guide may speak of it as if it were there.
var intelOpens = [[2, /\b(buy\w*|bought|purchas\w*)\b[^.]*\bgarages?\b|\bpawn shops\b|\bregister(ing)? (it|them|an?|your|the|stolen) /i], [3, /\b(rob\w*|hit\w*|target\w*|heists?)\b[^.]*\b(banks?|payday loans?|jewel\w+ stores?)\b|\bbank (jobs?|robber\w+|heists?)\b|\bstreet rac(es?|ing)\b|\b(sell|sold|regist\w+|cash|sale)\b[^.]*\bpay ['’]?n['’]? spray|\bpay ['’]?n['’]? spray[^.]*\b(sell|sold|regist\w+|cash|sale)\b/i]];
// A sentence that says when something opens, or that limits the one before it. If it cannot be shown, neither can the rest.
var intelGate = /\bunlock\w*|\bchapters? [1-5]\b|\b(available|opens?|possible|until|only|not|can['’]t|cannot)\b[^.]{0,40}\b(after|once|when|until|from|if|unless|yet|later)\b|^(but|however|although|though|unless|except|only|until|that said)\b/i;
var intelWhole = (text, size) => { const short = intelShort(text, size); return intelGate.test(text) && !intelGate.test(short) || intelGate.test(text.slice(Math.max(0, short.length - 1))) ? text : short; };
// May this text be shown? A guide is read as its own page shows it: only when that page is open, and line by line. Until the player
// has said where they are, that is with nothing from the story (storyTextOk at reach 0); any other article then has to be free
// of everything after Chapter 1 as a whole.
// A record whose own page is closed answers nothing, and a person's role is for "Show everything" only.
var intelAheadOf = texts => intelOpens.some(([chapter, words]) => !storyAllows(chapter) && texts.some(text => words.test(text))) || texts.some(text => storyRoleLine.test(text) || intelOldCast.test(text) || intelReturns.test(text));
var intelLineOpen = texts => !intelAheadOf(texts) && texts.every(text => intelTextOk(text) && !intelPlot.test(text));
var intelDocOpen = new Map(), intelStoryGroups = new Set(['Characters', 'Strangers', 'Strangers Missions', 'Missions', 'Side Missions', 'Properties']);
// The pages of the last missions are told ending by ending.
var intelEndsPage = doc => state.spoilers && doc.group !== 'own' && /\bendings\b|\bending (called|needs)\b|\b(good|bad|best) ending\b/i.test(doc.whole || '');
function intelPassageOpen(doc, texts) {
  if (!state.spoilers) return true;
  // A side mission without a chapter is an activity (fishing, pool, the gym): its page waits, but nothing in it belongs to the story.
  // A gang or group, and the page that lists them all, wait like a person does: Intel quotes it only when the library shows it.
  if (doc.group === 'Gangs' && !gtaBaseVisible(gtaBaseById.get(doc.id))) return false;
  if (intelStoryGroups.has(doc.group) && !(doc.group === 'Side Missions' && storyRecordChapter(doc.id) === null) && !gtaBaseVisible(gtaBaseById.get(doc.id)) || doc.chapter && !storyAllows(doc.chapter)) return false;
  if (intelAheadOf(texts)) return false;
  if (storyGuideGroups.has(doc.group) && !gtaBaseVisible(gtaBaseById.get(doc.id)) || intelEndsPage(doc)) return false;
  if (doc.open) return doc.open() && texts.every(text => intelTextOk(text));
  if (!storyChosen()) {
    if (storyGuideGroups.has(doc.group)) { if (!texts.every(text => storyTextOk(text))) return false; }
    else { if (!intelDocOpen.has(doc)) intelDocOpen.set(doc, intelTextOk(doc.whole) && !intelPlot.test(doc.whole)); if (!intelDocOpen.get(doc)) return false; }
  }
  return texts.every(text => intelTextOk(text) && !intelPlot.test(text));
}

// ---------------------------------------------------------------- the library's page of one mission, animal, place, car or gun

// The pages have the same headings everywhere (life/own_words.py), so a question that names one is answered from the section it
// asks for: "How to start", the first steps of the "Walkthrough", "Choices", "Rewards", "Where to find it".
var intelPageFill = /^(missions?|quests?|jobs?|tasks?|strangers?|freaks?|side|optional|main|story|do|doing|complete|completing|finish|finishing|beat|beating|pass|start|starts|started|starting|begin|begins|trigger|unlock|unlocks|unlocked|open|opens|walkthrough|walkthru|guide|help|stuck|steps?|tips?|find|spawn|spawns|live|lives|located|location|locations|spot|spots|animal|wildlife|garage|safehouse|home|house|property|buy|obtain|access|where|choices?|choose|options?|decisions?|outcomes?|pay|pays|paid|payout|rewards?|money|earn|worth|gives?|cash|full|explain|play|playing)$/;
var intelPageTitles = null;
function intelPageNamed(plain) {
  if (intelPageTitles?.pages !== intelPages) intelPageTitles = {pages:intelPages, list:[...intelPages.values()].filter(doc => !doc.index && (intelTasks.has(doc.group) || ['Animals', 'Properties'].includes(doc.group))).map(doc => [intelFlat(doc.title.replace(/\s*\(.*\)/, '')), doc]).filter(([title]) => title.trim().length > 3).sort((a, b) => b[0].length - a[0].length || b[1].sections.length - a[1].sections.length)};
  const said = intelFlat(plain), found = intelPageTitles.list.filter(([title]) => said.includes(title));
  return found.length ? {doc:(found.find(([title, doc]) => title === found[0][0] && gtaBaseVisible(gtaBaseById.get(doc.id))) || found[0])[1], title:found[0][0].trim()} : null;
}
// "Where are panthers": the page is called Leonida Panther. Every kind with that name, without the one-off animals.
function intelAnimalHome(plain) {
  const words = intelTopic(plain.replace(/\b(?:wild )?(?:hog|pig)s?\b/, 'wild boar')).filter(word => !intelPageFill.test(word) && !/^(hunt|hunting|hunted|wild|best|place|see|shoot|kill)$/.test(word)), last = words.at(-1); if (!last) return null;
  const found = [...intelPages.values()].filter(doc => doc.group === 'Animals' && !doc.index).map(doc => [intelFlat(doc.title.replace(/\s*\(.*\)/, '')), doc]).filter(([title]) => intelCount(' '+title.trim().split(' ').at(-1)+' ', intelConcept(last).own) && words.every(word => intelCount(title, intelConcept(word).own))).sort((a, b) => a[0].length - b[0].length);
  const odd = /\b(unique|mutated|albino)\b/, kinds = found.filter(([title]) => odd.test(plain) || !odd.test(title)).map(([, doc]) => ({doc, text:intelPageWhere(doc.id)?.text})).filter(kind => kind.text);
  if (!kinds.length || kinds.length > 6) return null;
  const [{doc, text}] = kinds, notes = [intelPageNote(doc)];
  return kinds.length < 2 ? intelAnswerOf('passage', {headline:doc.title+': '+intelSentences(text)[0], detail:intelSentences(text).slice(1).join(' '), doc:doc.id, notes, links:intelPageLink(doc)})
    : intelAnswerOf('passage', {headline:/^(is|are) there/.test(plain) ? 'Yes. The library has '+kinds.length+' kinds:' : 'That could be any of these '+kinds.length+':', doc:doc.id, items:kinds.map(kind => ({id:kind.doc.id, title:kind.doc.title+': '+intelShort(kind.text, 200), table:'step', href:''})), total:kinds.length, notes, links:[]});
}
var intelPageLines = (doc, heading) => doc?.sections.find(([head]) => head.toLowerCase() === heading.toLowerCase())?.[1] || [];
// Each line by itself. A mission may be told about when its chapter may; before the player has chosen, that is the chapter the Guides app opens with.
function intelPageShows(doc, text) {
  if (!state.spoilers || !intelTasks.has(doc.group)) return intelPassageOpen(doc, [text]);
  if (intelEndsPage(doc)) return false;
  const chapter = storyRecordChapter(doc.id) ?? intelIndex().missions.find(row => row.id === doc.id)?.chapter ?? null;
  return (chapter === null ? gtaBaseVisible(gtaBaseById.get(doc.id)) : intelMissionOk({chapter})) && intelLineOpen([text]);
}
var intelLineText = line => line.replace(/^[-#|] /, ''), intelDot = text => /[.!?:”]$/.test(text) ? text : text+'.';
var intelPageNote = doc => 'From '+doc.source+', collected '+intelDay(doc.date)+'. Not tested in the game by this app.';
var intelPageLink = (doc, label = 'Open record') => gtaBaseVisible(gtaBaseById.get(doc.id)) ? [{label, href:'#catalog/gtabase/'+doc.id, primary:true}] : [];
// "Where to find it", as far as the story setting lets it be told. Null: the page does not say.
function intelPageWhere(id) {
  const doc = intelPages.get(id), lines = doc ? [...intelPageLines(doc, 'How to get it'), ...intelPageLines(doc, 'Where to find it')].filter(line => !/^\| /.test(line)).map(intelLineText) : [];
  return lines.length ? {doc, text:lines.every(line => intelPageShows(doc, line)) ? lines.map(intelDot).join(' ') : ''} : null;
}
// "Where is Tyrone": who he is and where he works, as his page opens.
async function intelPersonAnswer(plain) {
  await intelPassages();
  const name = plain.match(/^(?:and |so )?where (?:is|are|can i find|do i find|to find|can i meet|do i meet) (.+?)(?: in (?:gta vi|gta 6|the game))?$/)?.[1], doc = name && ([...intelPages.values()].find(one => one.group === 'Characters' && !one.index && normalise(one.title) === name) || name && (list => list.length === 1 ? list[0] : null)([...intelPages.values()].filter(one => one.group === 'Characters' && !one.index && normalise(one.title).startsWith(name+' ')))), said = doc?.sections[0]?.[0] === '' ? intelSentences(doc.sections[0][1][0]) : [];
  return said.length && said.slice(0, 2).every(text => intelPassageOpen(doc, [doc.title, text])) ? intelAnswerOf('passage', {headline:(intelFlat(said[0]).includes(intelFlat(doc.title).trimEnd()) ? '' : doc.title+': ')+said[0], detail:said[1] || '', doc:doc.id, notes:[intelPageNote(doc)], links:intelPageLink(doc)}) : null;
}
async function intelPageAnswer(question, plain, asks) {
  if (asks === 'who' || asks === 'why') return null;
  await intelPassages();
  const named = intelPageNamed(plain); if (!named) return null;
  if (new RegExp('\\b(after|before|following) (the )?(mission )?'+named.title).test(intelFlat(plain))) return null; // what comes next is not on its page
  const {doc, title} = named, task = intelTasks.has(doc.group), rest = intelFlat(plain).replace(' '+title+' ', ' ').trim().split(' ').filter(Boolean), clues = rest.filter(word => word.length > 1 && !intelWeak.has(word) && !intelPageFill.test(word));
  if (!task) {
    const getting = asks === 'where' || asks === 'how' && doc.group === 'Properties' && /\b(get|unlock|buy|obtain|find)\b/.test(plain);
    if (!getting || clues.length) return null;
    const where = intelPageWhere(doc.id); if (!where) return null;
    if (!where.text) return null; // the map has a rule of its own for places
    const [first, ...more] = intelSentences(where.text), bare = !/^\S+ (the |an? )?\S+ \S+/.test(first);
    return intelAnswerOf('passage', {headline:doc.title+': '+(bare && more.length ? first+' '+more.shift() : first), detail:more.join(' '), doc:doc.id, notes:[intelPageNote(doc)], links:intelPageLink(doc)});
  }
  const about = /\b(missions?|quests?|walkthrough|walkthru|start|starts|begin|begins|beat|complete|finish|pass|unlock|trigger|do)\b/.test(rest.join(' '));
  if ((asks === 'where' || rest.some(word => ['region', 'area', 'district', 'part'].includes(word))) && !about && [...intelIndex().places?.keys?.() || []].includes(title)) return null; // Ocean Beach is a mission and a place
  if (!title.includes(' ') && !about && (asks !== 'what' || clues.length || intelIndex().people.has(title))) return null;
  const pays = /\b(pay|pays|paid|payout|rewards?|money|earn|worth|cash|how much|(i|you) get (for|from)|gives?)\b/.test(rest.join(' ')), picks = /\b(choices?|choose|options?|decisions?|outcomes?)\b/.test(rest.join(' ')), open = text => intelPageShows(doc, text);
  if (asks === 'able' || asks === 'amount' && !pays || asks === 'when' && clues.length) return null;
  if (!open(doc.title)) return intelHiddenAnswer();
  const entry = intelIndex().missions.find(row => row.id === doc.id) || intelIndex().missions.find(row => normalise(row.name) === normalise(doc.title)), guide = entry?.guide ? [{label:'Open walkthrough', href:'#guides/guide/'+entry.guide}] : [], links = [...intelPageLink(doc, 'Open the mission'), ...guide];
  if (links.length) links[0] = {...links[0], primary:true};
  const step = (line, i) => ({id:doc.id+i, title:intelShort(intelLineText(line), 260), table:'step', href:''}), say = fields => intelAnswerOf('mission', {doc:doc.id, notes:[intelPageNote(doc)], links, query:entry ? {type:'mission', name:entry.name} : null, chips:entry ? ['What does it pay?', 'Who gives it?'] : [], ...fields});
  const shown = heading => intelPageLines(doc, heading).filter(line => open(intelLineText(line)));
  if (clues.length) { // something inside the mission: the line that has every word asked about
    const verb = intelVerb(plain), needed = clues.filter(word => word !== verb), concepts = [...new Set(needed.length ? needed : clues)].map(intelConcept), lines = doc.sections.filter(([head]) => head && head !== 'Rewards').flatMap(([, list]) => list).map(intelLineText).filter(line => concepts.every(c => intelCount(intelFlat(line), c.any)) && (!intelSays[asks] || intelSays[asks](line, plain)) && open(line));
    const best = lines.sort((a, b) => concepts.reduce((n, c) => n + intelCount(intelFlat(b), c.own) - intelCount(intelFlat(a), c.own), 0))[0];
    return best ? say({headline:doc.title+': '+intelShort(best, 420)}) : null;
  }
  if (pays) {
    const got = shown('Rewards').map(intelLineText), known = entry && intelMissionAnswer({row:entry}, 'pay'); if (!got.length) return null;
    return known?.known && entry.reward ? {...known, detail:got.length > 1 || !/\$/.test(got[0]) ? 'What you get: '+got.join('; ').replace(/\.$/, '')+'.' : known.detail} : say({headline:doc.title+(got.length > 1 ? ' gives: '+got.join('; ') : ': '+got[0]).replace(/\.$/, '')+'.'});
  }
  if (picks) { const list = shown('Choices'); return list.length ? say({headline:'The choices in '+doc.title+':', items:list.map(step), total:list.length}) : null; }
  const opening = !rest.some(word => intelPageFill.test(word) && !/^(missions?|quests?|explain|story|side|strangers?)$/.test(word)) && shown('').map(intelLineText)[0], known = opening && entry && intelMissionAnswer({row:entry}, '');
  if (opening) return known?.known ? {...known, headline:doc.title+': '+opening, notes:[...shown('How to start').map(line => 'How to start: '+intelLineText(line)).slice(0, 1), intelPageNote(doc)], links} : say({headline:doc.title+': '+opening, detail:shown('How to start').map(intelLineText).join(' ')});
  const start = intelPageLines(doc, 'How to start').map(intelLineText), steps = intelPageLines(doc, 'Walkthrough').filter(line => /^# /.test(line)), shut = steps.findIndex(line => !open(intelLineText(line))), told = shut < 0 ? steps : steps.slice(0, shut);
  if (!start.length || !start.every(open)) { if (!told.length || asks === 'where' || asks === 'when') return null; }
  else if (asks === 'where' || asks === 'when') return say({headline:doc.title+': '+start.join(' ')});
  const began = start.length && start.every(open) ? start.join(' ') : '';
  return say({headline:doc.title+(began ? ': '+began : ', the first steps:'), items:began && intelTroubled.test(plain) ? [] : told.slice(0, 3).map(step), total:steps.length});
}
var intelShort = (text, size) => { if (text.length <= size) return text; const cut = text.slice(0, size), at = Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf('; '), size * .6 < cut.lastIndexOf(', ') ? cut.lastIndexOf(', ') : 0) || cut.lastIndexOf(' '); return cut.slice(0, at).replace(/[,;:]$/, '')+(/[.!?]$/.test(cut.slice(0, at)) ? '' : ' …'); };

// Two words that mean one: "put money in" is deposit, "get my health back" is recover.
var intelIdioms = plain => plain.replace(/\b(?:take|get) (?:(?:the|a|my) )?(tracker) off(?: of)?\b/, 'remove $1 from').replace(/\baligator/g, 'alligator').replace(/^(?:the )?((?:\w+ ){1,3})button$/, 'how to $1').trim().replace(/^(?:what|which) (?:is |are )?(?:the )?(?:buttons?|keys?|controls?) (?:(?:do|should) (?:i|you) (?:press|use|hold|push|hit) |do (?:i|you) |is it |is )?(?:to |for )?/, 'how to ').replace(/\bgo under ?water\b/, 'dive').replace(/\b(?:get|jump|climb|hop|bail|step|roll) (?:out of|off) (?:(?:a|the|my|your|this|moving) )*(?:car|vehicle|truck|bike|motorcycle|boat)\b/, 'exit vehicle').replace(/\bown (an? |any |my |the )?(?=(?:\w+ )?(?:cars?|helicopters?|planes?|boats?|bikes?|motorcycles?|jets?|trucks?|vehicles?)\b)/, 'register $1').replace(/^what (?:comes|do (?:i|you) get|does (?:it|that) come) (?:with|in) /, 'what is included in ').replace(/\b(my|your|their) own\b/g, '$1').replace(/^how much (is|does|for) (the game|it|gta vi|gta 6|gta)( cost)?$|^(price|cost) of (the game|gta vi|gta 6)$/, 'how much is the standard edition').replace(/\bhow many (gb|gigs?|gigabytes?)\b.*|\bhow much (storage|space|memory|hard drive|disk|ssd)\b.*/, 'how big is the download').replace(/\b(fix|repair) (?:(?:my|a|the|your) )?(?:broken|damaged|smashed|wrecked|busted)(?: up| down)? /, 'repair ').replace(/\b(?:put|pay) (?:(?:some|my|the|your|all) )*(money|cash) (?:in|into|on)\b/, 'deposit $1 in').replace(/\bget (?:(?:my|your|the|some) )*(\w+) back\b/, 'recover $1').replace(/\b(?:recover|regain|restore|refill|get|regenerate) (?:(?:my|your|the|some|more) )*health\b/, 'heal');
// How many words apart two ideas are in a sentence.
var intelClose = (text, [one, two]) => { const places = concept => { const out = []; intelFlat(text).trim().split(' ').forEach((word, i) => { if (intelCount(' '+word+' ', concept.any)) out.push(i); }); return out; }, a = places(one), b = places(two); return Math.min(...a.flatMap(i => b.map(j => Math.abs(i - j))), 99); };
// Has the answer got what was asked for in it? Each line is a kind of question and what its answer cannot do without.
var intelButton = /\b(L[123]|R[123]|LB|RB|LT|RT|Cross|Circle|Square|Triangle|D-?pad|Options|Touch ?pad|(Left|Right|LEFT|RIGHT) stick|UP|DOWN|LEFT|RIGHT|CIRCLE|SQUARE|TRIANGLE|CROSS|[XAYB] \/ [XAYB]|(press|hold|tap) (the )?[XAYB])\b/;
var intelButtonAsk = /\b(what|which|wat) (button|buttons|key|keys|control|controls)\b|\b(button|buttons|controls?) (to|for|do|is)\b|^(?:the )?(?:\w+ ){1,3}button$/;
var intelTroubled = /\b(disappear\w*|vanish\w*|greyed?|grayed?|glitch\w*|bugged|broken|stuck|screwed)\b|\b(but|and|still) (it |its |they |he |she |i )?(is |are |has |have |do |does |did |will |can )*(not|nothing|wont|gone)\b|\b(will|does|do|did|has|have|is|are) not (come|work|start|open|pop|show|appear|go|let|paid|payed|pay|there|on)\b/;
function intelSuits(plain, asks, concepts, best, headline, shown, hit) {
  const all = shown.join(' '), flat = intelFlat(best.text), near = (pattern, c, gap) => { const words = flat.trim().split(' '); return words.some((word, i) => pattern.test(word) && words.some((other, j) => Math.abs(i - j) <= gap && intelCount(' '+other+' ', c.any))); };
  if (intelButtonAsk.test(plain) && !intelButton.test(all)) return false;
  if (/\bsteal\b/.test(plain) && !/\bback\b/.test(plain) && /\bsteal (\w+ ){1,4}back\b/i.test(headline)) return false;
  if (/\bswim\b/.test(plain) && !/\bsw[aiu]m/i.test(all)) return false;
  if (/\bsongs?\b/.test(plain) && !/\bsongs?\b|["“]/i.test(all)) return false;
  // "Unlock": by doing what. A line for those who have it already does not say.
  if (/\bhow (do|can|to|did|does) (i |you |we )?(unlock|get access to|open up)\b/.test(plain) && (/\b(already|once you(['’]ve| have)|if you(['’]ve| have)) (\w+ )?(unlocked|got|have)\b/i.test(best.text) || !/\b(unlock\w*|opens? up|available|access|complet\w+|finish\w*|rewards?|buy|gives?|installed)\b/i.test(headline+' '+(shown.length > 2 ? all : '')))) return false;
  const opened = /\bunlock\b/.test(plain) && best.text.match(/\bunlock(?:s|ed|ing)? (?:the |an? |your |his |her )?((?:[\w'’-]+ ?){1,4})/i)?.[1];
  if (opened && !concepts.some(c => !/^(unlock|access|open)/.test(c.word) && intelCount(intelFlat(opened), c.any))) return false;
  // "Where do I get one": somewhere it is sold, found or given, not somewhere it is used.
  const getting = plain.match(/\b(?:where|how) (?:do|can|to|could|did) (?:i |you |we )?(?:get|buy|find|obtain|pick up) (?!to\b|into\b|in\b|out\b|rid\b|back\b|past\b|on\b|off\b|up\b)/), rare = concepts.slice().sort((a, b) => b.idf - a.idf)[0];
  if (getting && asks !== 'how' && !hit.headed && !intelTitled(hit.p.doc) && hit.p.doc.group !== 'own' && !near(/^(buy|buys|bought|sold|sells?|purchas\w*|found|find|located|gives?|gave|given|rewards?|rewarded|obtain\w*|pick|picked|collect\w*|available|spawns?|stocks?|get)$/, rare, 6)) return false;
  if (getting && near(/^(use|using)$/, rare, 3) && !/\b(buy|sold|sells?|found|located|gives?|given|reward\w*|available|obtain\w*|pick|win|get (it|one|them))\b/i.test(all)) return false;
  if (getting && asks === 'how' && !/\b(buy\w*|bought|sold|sells?|purchas\w*|unlock\w*|gets?|found|find|reward\w*|earn\w*|win|complet\w*|finish\w*|gives?|given|gift|collect\w*|pick|steal|stealing|call|install\w*|visit|head|go|talk|reach|enter|comes?|add\w*|adopt\w*|caught|catch)\b/i.test(all)) return false;
  if (/\bhow (do|can|to) (i |you |we )?open\b/.test(plain) && /\b(the|an?) open \w+/i.test(best.text) && !/\bopen(s|ed|ing)? (it|them|the|a|up|with)\b|\bto open\b/i.test(best.text)) return false;
  // "When": something that has a time in it. "How many are there": not how many a goal needs.
  if (asks === 'when' && !/til /.test(plain) && (/^once you(['’]ve| have) the\b/i.test(best.text) || / (go|travel|drive|get|visit|leave|explore) (back )?(to )?(the )?(vice|port|keys|grass|amb|mount|leon)/.test(plain) || !concepts.every(c => intelCount(intelFlat(headline+' '+shown[1]), c.any)) || best.hit < .9 && !/\b(when|unlock)\b/i.test(hit.p.heading) || !/\b(chapters?|after|once|when|until|unlock\w*|before|during|at (night|dawn|any)|[ap]\.?m|later|early|soon|20\d\d|\d\d:\d\d|hours?|minutes?|days|first|missions?|start|end|every|november|december)\b/i.test(headline+' '+all))) return false;
  if (/\bhow many\b.*\b(are there|exist|in the game|in total)\b/.test(plain) && /\b(needs?|needed|required?)\b/i.test(headline)) return false;
  // "Yet": a line that says when. "Where do I sell": not where to buy.
  if (/vault/i.test(headline) && !/vault|bank/.test(plain) || / yet$/.test(plain) && !intelGate.test(headline+' '+shown[1]) || / (i|you|we|to) sell /.test(plain) && /\b(can|to|you) buy\b/i.test(headline)) return false;
  if (best.mark === '-' && /^do (i|you|we) (need|have) /.test(plain)) return false; // one line of a checklist is not a yes
  // "Which ones count": the ones that do.
  if (/^(which|what) .*\bcounts?\b/.test(plain) && !/\bcounts?\b/i.test(headline)) return false;
  // "How do I skip it": a line that only says one can.
  const verb = intelVerb(plain);
  if (asks === 'how' && verb.length > 3 && !hit.headed && best.mark !== '#') {
    const parts = best.text.split(/[,;:] (?:and |or |then )?/), own = parts.find(part => intelCount(intelFlat(part), intelConcept(verb).own));
    if (own && parts.length > 1 && !/\b(by|press|hold|using|use|with|at|from|through|via|select|choose|visit|go|head|call|talk|open|menu|button|prompt|need|must|have to|once|after|inside|into|near)\b/i.test(own) && /\bto \w+/.test(parts[0]) && !intelCount(intelFlat(parts[0]), intelConcept(verb).own)) return false;
  }
  // An animal or a person: "said to have killed several people" is not how to kill it.
  if (asks === 'how' && intelTitled(hit.p.doc) && !best.mark && !intelTells.test(best.text) && !/\bshould\b|\b(unlock|enter|complete|finish|buy|steal|win|reward\w*|gift|gives?)\b/i.test(best.text)) return false;
  // Trouble: a line that does not speak of it is no help.
  if (intelTroubled.test(plain) && hit.p.doc.group !== 'own' && !/\b(disappears?|no longer|gone|missable|can['’]t|cannot|won['’]t|isn['’]t|doesn['’]t|not|unless|until|fix|if (it|your?|the))\b/i.test(headline)) return false;
  return true;
}
var intelNamesKept = null;
// The groups we added (police forces, agencies, teams) are named with ordinary words and places, so they give no names here;
// nor do the words of an added person's name that are a word, an animal or a place ("do the police…", "the national park").
var intelNotNames = /^(Aunt|Dodo|Fresh|Park|Tee)$/;
var intelNames = () => intelNamesKept ||= [...new Set(gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && ['Characters', 'Gangs'].includes(row[4]) && !libraryOverviews.has(row[1]) && !(row[4] === 'Gangs' && Object.hasOwn(gtaBaseKinds, row[0]))).flatMap(row => row[1].split(' ')).map(word => word.replace(/[^\p{L}’'-]/gu, '')).filter(word => word.length > 2 && /^\p{Lu}/u.test(word) && !/^(The|Mr|Mrs|Real|Big|Old|Vice|City|Gang|Boys|Girl)$/.test(word) && !intelNotNames.test(word)))];
// A guide of ours opens with the answer to its own title, or to a part of it ("Casinos and gambling"). A question about just that
// ("how do i beat the pretender") is answered by the opening, and by the steps if they come next. `whole`: the whole title was asked.
function intelGuideNamed(plain, asks, concepts) {
  const verb = intelVerb(plain), verbs = verb ? [intelConcept(verb), ...(/^(get|find)$/.test(verb) ? [intelConcept('buy')] : [])] : [], inside = (word, list) => list.some(c => intelCount(' '+word+' ', c.any));
  concepts = concepts.filter(c => !/^(early|easily|now|yet|quick|quickly)$/.test(c.word)); if (!concepts.length) return null;
  const found = [];
  for (const doc of intelPages.values()) {
    if (intelTitled(doc) || doc.sections[0]?.[0] !== '' || !intelSameVerb(verb, doc.title)) continue;
    doc.parts ||= [doc.title, doc.title.split(': ')[0], ...doc.title.split(/: |, | and /)].map(intelTopic); doc.first ||= intelFlat(intelSentences(doc.sections[0][1][0])[0]);
    const all = doc.parts[0]; if (concepts.length === 1 && !intelCount(intelFlat(doc.title), concepts[0].own)) continue;
    const top = /\bbest\b/.test(plain) && /^best\b/i.test(doc.title);
    if (!concepts.some(c => all.some(word => inside(word, [c]))) || !concepts.every(c => all.some(word => inside(word, [c])) || c.df >= 0 && intelCount(doc.first, c.own))) continue;
    doc.parts.forEach((words, i) => {
      const share = words.filter(word => inside(word, concepts) || inside(word, verbs)).length / (words.length || 1);
      if (!words.length || i > 1 && asks === 'how' && !/^how /i.test(doc.title) && !concepts.every(c => intelCount(doc.first, c.any)) || share < (i ? 1 : top ? .5 : /^how /i.test(doc.title) && !/^(find|lose|stop)$/.test(verb) ? concepts.length > 1 && concepts.every(c => all.some(word => inside(word, [c]))) ? .4 : .5 : 1) || words.length === 1 && (i < 1 || !/: |, | and /.test(doc.title)) && !/^how /i.test(doc.title) && doc.title.split(' ').length > 3) return;
      found.push({doc, whole:!i && share === 1, rate:(top ? .2 : 0) + (i ? i === 1 ? .9 : .8 : share) - (doc.index ? .05 : 0) + .01 * concepts.filter(c => intelCount(intelFlat(doc.title), c.own)).length});
    });
  }
  return found.sort((x, y) => y.rate - x.rate)[0] || null;
}
// "How do i crouch": the line of a table of controls that has that action, in words.
var intelPress = (button, xbox) => (/^(hold|press|tap)/i.test(button) ? button[0].toLowerCase()+button.slice(1) : /stick$/i.test(button) ? 'use the '+button.toLowerCase() : 'press '+button)+(xbox ? ' on '+xbox : '');
var intelControlRow = /^\| ([^;]+); PS5: ([^;]+); Xbox: ([^;]+)$/;
// The console to answer for: the one the question names, else the player's own. Both when neither is known.
function intelPad(question) {
  const xbox = /\bxbox\b|\bseries [xs]\b/.test(question), ps = /\bps ?5\b|\bplaystation\b/.test(question);
  return xbox !== ps ? xbox ? 'xbox' : 'ps5' : xbox || !youConsoleChosen() ? '' : youConsole();
}
function intelControl(plain, asks, question = plain) {
  const pad = intelPad(question);
  const all = question.match(/\bcontrols?\b.*\b(?:for|of|in|on) (?:an? |the |my )?(\w+)|\b(\w+) controls$/), about = all && intelTopic(all[1] || all[2] || '')[0];
  if (about) for (const doc of intelPages.values()) for (const [heading, lines] of /\bcontrols\b/i.test(doc.title) ? doc.sections : []) if (intelCount(intelFlat(heading), intelConcept(about).own)) {
    const rows = lines.map(line => line.match(intelControlRow)).filter(Boolean); if (rows.length < 3 || !intelPassageOpen(doc, [doc.title, heading, ...rows.map(row => row[1])])) continue;
    return intelAnswerOf('passage', {headline:'The default controls for '+heading.toLowerCase()+':', doc:doc.id, items:rows.slice(0, 8).map((row, i) => ({id:doc.id+i, title:row[1]+': '+(pad ? row[pad === 'xbox' ? 3 : 2] : row[2]+' on PS5, '+row[3]+' on Xbox'), table:'step', href:''})), total:rows.length, notes:[intelPageNote(doc)], links:intelPageLink(doc, 'Open the guide'), query:null});
  }
  if (asks !== 'how' && !intelButtonAsk.test(plain) || intelTroubled.test(plain) || /\b(run|jump|climb|shoot|turn|pull|knock|drive|go) (over|out|off|down|into|through|up)\b|\b(better|faster|well)\b/.test(plain)) return null;
  const riding = /\b(car|cars|vehicle|truck|bike|motorcycle|driving|drive by)\b/.test(plain), walking = /\bon foot\b/.test(plain), said = plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word)), kept = said.filter(word => !/^(turn|switch|buttons?|keys?|controls?|press|hold|open|car|vehicle|foot|controller|pad|ps5|xbox|playstation|my)$/.test(word)), concepts = (kept.length ? kept : said).map(intelConcept), every = said.map(intelConcept), found = [];
  if (!concepts.length) return null;
  for (const doc of intelPages.values()) for (const [heading, lines] of /\bcontrols\b/i.test(doc.title) ? doc.sections : []) for (const line of lines) {
    const cells = line.match(intelControlRow); if (!cells || riding && !/cars/i.test(heading) && !/\(.*(vehicles?|driving)\b/i.test(cells[1]) || walking && (/cars|planes|bicycles|swimming|parachute/i.test(heading) || /\((?!.*on foot)/i.test(cells[1]))) continue;
    const name = cells[1].replace(/ ?\(.*?\)/g, '').split(':')[0], words = intelTopic(name.replace(/ or \w+/, ''));
    if (words.length && concepts.every(c => intelCount(intelFlat(name), c.own))) found.push({doc, heading, line, name, cells, share:words.filter(word => every.some(c => intelCount(' '+word+' ', c.own))).length / words.length});
  }
  const best = found.slice().sort((x, y) => y.share - x.share)[0]; if (!best || best.share <= .5 || best.share < 1 && found.some(one => one.share === best.share && one.name !== best.name)) return null;
  const {doc, heading, line, name, cells} = best; if (!intelPassageOpen(doc, [doc.title, intelLineText(line)])) return null;
  return intelAnswerOf('passage', {headline:name+': '+(cells[2] === cells[3] ? intelPress(cells[2])+' on both consoles' : pad ? pad === 'xbox' ? intelPress(cells[3], 'Xbox') : intelPress(cells[2], 'PS5') : intelPress(cells[2], 'PS5')+', or '+intelPress(cells[3], 'Xbox'))+'.', detail:'These are the default controls'+(/^(everywhere|aiming|melee)$/i.test(heading) ? '' : ' ('+heading.toLowerCase()+')')+'. Settings has other schemes.', doc:doc.id, notes:[intelPageNote(doc)], links:intelPageLink(doc, 'Open the guide'), query:null});
}
// Null: the opening does not say what was asked. False: the story setting keeps it.
function intelGuideOpening(doc, asks, plain) {
  const said = intelSentences(doc.sections[0][1].filter(line => !/^[-#|] /.test(line))[0] || ''), [, next] = doc.sections;
  if (asks === 'where' && /^how to (?!find|get|buy|reach|meet|unlock)/i.test(doc.title) && !(' '+plain+' ').includes(' '+doc.title.split(' ')[2].toLowerCase()+' ')) return null;
  if (!said.length || ['where', 'who', 'when', 'amount', 'why'].includes(asks) && !intelSays[asks](said[0], plain) || intelButtonAsk.test(plain) && !intelButton.test(said.join(' ')) || intelTroubled.test(plain)) return null;
  if (!intelPassageOpen(doc, [doc.title, ...said])) return false;
  const steps = asks === 'how' && next && (/^# /.test(next[1][0]) || intelTopic(doc.title).some(word => intelCount(intelFlat(next[0]), intelConcept(word).any))) ? next[1].filter(line => /^# /.test(line)).map(intelLineText) : [], shown = steps.every(step => intelPassageOpen(doc, [step])) ? steps : [], link = intelPageLink(doc, 'Open the guide');
  return intelAnswerOf('passage', {headline:said.length > 1 && said[0].length < 60 ? said.slice(0, 2).join(' ') : said[0], detail:said.slice(said[0].length < 60 ? 2 : 1).join(' '), doc:doc.id, items:shown.slice(0, 8).map((text, i) => ({id:doc.id+i, title:intelShort(text, 220), table:'step', href:''})), total:shown.length,
    notes:[intelPageNote(doc), ...(doc.before ? [intelBefore] : [])], links:link, query:null});
}
var intelBefore = 'It rests on what was known before the game came out.';
var intelPassageLimits = {cover:.8, row:.55, topic:.5, about:.5, said:.93};
async function intelPassageAnswer(question, limits = intelPassageLimits) {
  const said = intelPlainWords(question), button = intelButtonAsk.test(said), plain = intelIdioms(said), list = await intelPassages(), {concepts, total, ranked} = intelRankPassages(plain, list);
  let closed = false, held = false; const kind = intelAsks(plain);
  const trophy = /^(which|what|who)\b.*\bcounts?\b/.test(said) && trophyArchive.find(row => intelTopic(row.title).length > 1 && intelTopic(row.title).every(word => said.split(' ').includes(word)) && (!state.spoilers || !row.hidden));
  if (trophy) {
    const name = intelTopic(trophy.title), docs = [...new Set(list.filter(p => intelTitled(p.doc) && p.doc.group !== 'own').filter(p => p.lines.some(line => intelSentences(line).some(text => /\bcounts? towards?\b/i.test(text) && !/\b(not|n['’]t)\b/.test(text) && name.every(word => intelFlat(text).includes(' '+word+' ')) && intelPassageOpen(p.doc, [p.doc.title, text])))).map(p => p.doc))].filter(doc => gtaBaseVisible(gtaBaseById.get(doc.id)));
    if (docs.length > 1) return intelAnswerOf('passage', {headline:'These records say that they count towards '+trophy.title+': '+docs.map(doc => doc.title).join(', ')+'.', detail:trophy.title+': '+trophy.requirement, notes:['Others may count too: only these records say so. From a community guide, collected '+intelDay(docs[0].date)+'. Not tested in the game by this app.'], links:[{label:'Open trophy', href:'#app/trophies/'+trophy.id, primary:true}]});
  }
  if (/\b(best|ways?|quick\w*|fast\w*|easiest|tips|things to do|what (can|should) (i|we|you) do)\b/.test(plain) && concepts.length) {
    const doc = [...new Set(ranked.map(hit => hit.p.doc))].find(doc => /\b(\d+ (best|ways|essential|weapons)|best things|best ways|methods)\b/i.test(doc.title) && concepts.some(c => intelCount(doc.flat, c.any)) && concepts.every(c => intelCount(doc.flat, c.any) || c.idf < 3.2 && /\b(start|beginning|early|fast|quick\w*)\b/.test(c.word)));
    const heads = doc ? [...new Set(list.filter(p => p.doc === doc).map(p => p.heading))].filter(text => text && !/GTA 6|\?$|\b(bottom line|tips|conclusion|faq|consider)\b/i.test(text)) : [], seen = heads.filter(text => intelPassageOpen(doc, [doc.title, text, ...list.filter(p => p.doc === doc && p.heading === text).flatMap(p => p.lines)]));
    closed = heads.length > 3 && seen.length < 3 && seen.length < heads.length;
    if (seen.length > 2) return intelAnswerOf('passage', {headline:'A community guide picks these: '+seen.slice(0, 3).join('; ')+(seen.length > 3 ? '; and '+(seen.length - 3)+' more.' : '.'), items:seen.map((text, i) => ({id:doc.id+i, title:text, table:'step', href:''})), total:seen.length, doc:doc.id, notes:['From '+doc.source+', collected '+intelDay(doc.date)+'. Not tested in the game by this app.'], links:gtaBaseVisible(gtaBaseById.get(doc.id)) ? [{label:'Open the guide', href:'#catalog/gtabase/'+doc.id, primary:true}] : []});
  }
  const animal = (kind === 'where' || /^(is|are) there (an? |any )?\w+( \w+)?( in the game| in it)?$/.test(plain)) && intelAnimalHome(plain.replace(/ in (the game|it)$/, '')); if (animal) return animal;
  const guide = intelGuideNamed(plain, kind, concepts), pressed = !guide?.whole && intelControl(button ? plain.replace(/^how to /, 'how do i ') : plain, kind, said); if (pressed) return pressed;
  if (guide) { const told = intelGuideOpening(guide.doc, kind, plain); if (told) return told; closed = told === false; }
  let near = [];
  if (!/\b(patch|updates?|updated|fix\w*|bugs?|bugged|glitch\w*|crash\w*|broken|stuck|work\w*)\b/.test(plain)) ranked.splice(0, ranked.length, ...ranked.filter(hit => hit.asks !== 'how' || !/\b(patch notes|update)\b/i.test(hit.p.doc.title))); // what a patch repaired is not a way to do it
  if (!/\b(cheats?|codes?)\b/.test(plain)) { const open = ranked.filter(({p}) => !/\bcheats?\b/i.test(p.heading+' '+p.doc.title)); if (open.length < ranked.length) ranked.splice(0, ranked.length, ...(open[0]?.score > ranked[0].score * .7 ? open : [])); } // "your ammo never runs out" is said of a cheat, not of the game
  // The best section is the one with the best sentence in it, not only the one with the words most often.
  const read = ranked.slice(0, 12).filter(hit => hit.score >= ranked[0].score * .45).map(hit => ({...hit, ...intelPassageText(hit, concepts, hit.asks, plain)})).map(hit => ({...hit, order:(.75 + .25 * concepts.reduce((sum, c) => sum + (intelCount(intelFlat(hit.best.text)+hit.p.h+hit.p.t, c.own) ? c.idf : 0), 0) / total) * hit.score * (.5 + .5 * hit.best.hit) * (hit.best.kind ? 1 : .8) * (hit.asks !== 'how' || hit.best.mark || intelTells.test(hit.best.text) && !intelWarns.test(hit.best.text) ? 1 : .8)})).sort((a, b) => b.order - a.order);
  for (const hit of read) {
    if (read[0].order * (held ? .85 : .45) > hit.order) break;
    const {p, rows, best, asks} = hit, named = !p.doc.index && !['Articles', 'Guides', 'Map Locations', 'own', 'Activities'].includes(p.doc.group);
    // About what was asked: the title or heading has the question's main words; a single word needs little else there.
    const about = concepts.length === 1 ? concepts[0].idf >= 2 && hit.topic >= .8 && (hit.about >= limits.about || named && hit.topic >= .99 && (asks === 'where' || asks === 'who' || ['Animals', 'Characters'].includes(p.doc.group)) || p.doc.group === 'own' && best.hit >= .97 && (hit.about > 0 || !/^#guides/.test(p.doc.href))) && !(named && asks === 'able' && hit.about < .9 && !/^(is|are) (there|the)\b/.test(plain)) : hit.topic >= limits.topic || best.hit >= limits.said || concepts.length > 2 && hit.topic > .15 && best.hit >= .75 && hit.score >= (asks === 'how' && best.mark === '#' && intelButton.test(best.text) && intelVerb(plain).length > 3 && intelCount(intelFlat(best.text), intelConcept(intelVerb(plain)).own) ? 1.1 : 1.25) * total;
    const placed = asks !== 'where' || p.doc.group !== 'Animals' || /^Where to find/i.test(p.heading) || /\b(found|seen|spotted) (in|off|around|near|across)\b/.test(best.text);
    // Of two words one can be there by chance: both in the sentence, or a heading about both.
    const sure = concepts.length !== 2 || (best.hit >= .97 || best.hit >= .9 && hit.topic > .15) && intelClose(best.text, concepts) <= (hit.topic > .15 ? 9 : 5) && (asks !== 'able' || !/^(can|could|do|does|will|am) (i|you|we)\b/.test(plain) || /\b(can|can['’]t|cannot|able|unable|allow\w*|lets?|no|not|never|only|yes|option\w*|won['’]t|doesn['’]t|don['’]t)\b/i.test(best.text)) || hit.about >= .5 && hit.topic + hit.about >= 1.15;
    const cell = best.mark === '|' && asks === 'how' && !hit.headed ? intelTopic(best.text.split(/;|: /)[0]) : [], celled = cell.filter(word => concepts.some(c => intelCount(' '+word+' ', c.any))).length >= cell.length * .6;
    const common = concepts.length > 1 && total < 5.5 && !hit.headed && hit.topic < .8 && p.doc.group !== 'own' || concepts.length > 1 && total < 10 && hit.topic < .15 && !(asks === 'how' && best.hit >= .99 && /\b(press|hold)\b/i.test(best.text) && concepts.length === 2 && intelClose(best.text, concepts) < 5);
    // Who: somebody the question has not named. How, under a heading about one special case ("How to Start The Final Flush"): not the general answer.
    const someone = asks !== 'who' || intelNames().some(name => !(' '+plain+' ').includes(' '+name.toLowerCase()) && new RegExp('\\b'+name+'\\b').test(best.text)), special = asks === 'how' && hit.headed && (hit.about <= .5 && hit.score < 10 || hit.about < .8 && !best.mark && !best.text.endsWith(':') && !concepts.some(c => intelCount(intelFlat(best.text), c.any)));
    const lives = asks !== 'where' || hit.headed || p.doc.group === 'Animals' || concepts.length !== 2 || intelClose(best.text, concepts) < 7;
    const bare = !hit.headed && best.text.endsWith(':') && !concepts.some(c => intelCount(intelFlat(best.text), c.any)); // "The process involves the following steps:"
    const keys = best.mark === '|' && /; PS5: .+; Xbox: /.test(best.text) && asks !== 'how' && !button; // a button is no place and no reason
    const own = concepts.length === 1 && concepts[0].df > 0 && !intelCount(intelFlat(p.heading+' '+best.text), concepts[0].own) && list.some(q => intelCount(q.b || intelFlat(q.lines.join(' ')), concepts[0].own)); // "tow" is also "impound", but other lines say tow
    const apart = best.mark && concepts.length > 2 && hit.topic < .15 && !intelSentences(best.text).some(text => concepts.every(c => intelCount(intelFlat(text), c.any))); // three words in three sentences of one line
    const thing = ['Vehicles', 'Weapons', 'Animals'].includes(p.doc.group) && asks === 'how' && !p.doc.index && !intelTopic(p.doc.title).some(word => concepts.some(c => intelCount(' '+word+' ', c.own))); // how to get one gun is not how to open a safe
    const there = plain.match(/^(?:is|are) there (?:an?|any|the)? ?(?:\w+ )*?(\w{3,}?)s?$/), absent = there && concepts.length === 1 && !RegExp('\\b(?:(?:an?|the|one|by|every) (?:[~w-]+ )?'.replace('~', '\\')+there[1]+'|'+there[1]+'e?s)\\b', 'i').test(p.heading+' '+best.text); // "a train", not "keep training"
    const loose = asks === 'where' && !hit.headed && best.hit < .85 && hit.topic < .6 || asks === 'able' && best.mark === '|' && best.hit < .9 || intelTasks.has(p.doc.group) && best.hit < .75 && !hit.headed || best.hit <= .5 && !hit.headed;
    const half = concepts.length === 2 && hit.cover < .9 && asks === 'how' && p.doc.group !== 'own'; // "photograph wildlife" is not any photograph
    const good = !half && !own && !apart && !thing && !absent && !loose && !keys && sure && celled && !common && !bare && !(concepts.length === 1 && hit.score < 7 && p.doc.group !== 'own') && someone && !special && lives && best.fit && hit.cover >= limits.cover && best.hit >= (hit.topic >= .95 && hit.about >= .6 ? limits.row - .1 : limits.row) && best.kind && about && placed;
    const cue = intelTopic(best.text.split(/[;:]/)[0]), pressed = button && hit.cover >= limits.cover && best.mark && intelButton.test(best.text) && cue.length && cue.every(word => concepts.some(c => intelCount(' '+word+' ', c.any)));
    const told = best.told && best.fit && best.kind && best.hit >= .97 && hit.cover >= .97; // "It needs the app. To get it, you need to …"
    if (!good && !pressed && !told) { if (hit.cover >= .6 && intelPassageOpen(p.doc, [p.doc.title, p.heading])) near.push(hit); continue; }
    if (best.mark && asks !== 'how' && !p.doc.index && p.doc.sections?.[0]?.[0] === '' && p.heading && !hit.headed) { // a step from the middle of a page, when its opening has said it
      const first = p.doc.sections[0][1].flatMap(intelSentences).find(text => concepts.every(c => intelCount(intelFlat(text), c.any)) && (!intelSays[asks] || intelSays[asks](text, plain)));
      if (first && !intelLeans.test(first) && intelPassageOpen(p.doc, [p.doc.title, first])) return intelAnswerOf('passage', {headline:first, doc:p.doc.id, notes:[intelPageNote(p.doc), ...(p.doc.before ? [intelBefore] : [])], links:intelPageLink(p.doc, 'Open the guide'), query:null});
    }
    const doc = p.doc, group = rows.filter(row => row.at === best.at), after = rows.filter(row => row.at > best.at);
    if (!best.mark && best.n && intelLeans.test(best.text) && !hit.headed) { const start = group[best.n - 1]; if (start && !start.mark && !intelLeans.test(start.text) && start.text.length < 200 && !start.text.endsWith('?')) { start.kind = true; best.text = start.text+' '+best.text; } }
    let headline = intelPlainly(best.text), detail = best.mark ? '' : (doc.group === 'own' ? rows.filter(row => !row.mark && (row.at > best.at || row.at === best.at && row.n > best.n)) : group.slice(best.n + 1, best.n + (asks === 'how' || asks === 'able' ? 3 : 2))).map(row => row.text).join(' '), steps = [];
    if (asks === 'how' && !detail && !best.mark && !headline.endsWith(':') && after[0] && !after[0].mark) detail = rows.filter(row => row.at === after[0].at).slice(0, 2).map(row => row.text).join(' ');
    // A line that announces a list is followed by the list; a step is shown with the steps around it.
    const listFrom = best.mark && best.mark !== '|' ? rows.findIndex(row => row.mark === best.mark) : after.length && after[0].mark && (headline.endsWith(':') || detail.endsWith(':') || asks === 'how' && after[0].mark === '#') ? rows.indexOf(after[0]) : -1;
    const said = [p.heading, rows[listFrom - 1]?.text || ''].join(' '), step = best.mark === '#' && !hit.headed && concepts.reduce((sum, c) => sum + (intelCount(intelFlat(said), c.any) ? c.idf : 0), 0) / total < .5;
    if (listFrom >= 0 && !step && !pressed) { const mark = rows[listFrom].mark; for (let i = listFrom; i < rows.length && rows[i].mark === mark; i++) steps.push(rows[i].text); }
    if (best.mark && steps.length) { const lead = rows[listFrom - 1]; if (best.mark === '#' && (lead || p.heading)) { headline = lead?.text.endsWith(':') && !intelLeans.test(lead.text) ? lead.text : p.heading ? p.heading.replace(/:?$/, ':') : lead.text; } else steps = steps.filter(text => text !== best.text); }
    if (asks === 'how' && !best.mark && !steps.length && !headline.endsWith(':') && doc.group !== 'own' && !intelTells.test(detail) && !/^interact/i.test(detail)) { // what follows only sets the scene: the next sentence that says what to do, if it is in this paragraph or the next
      const next = rows.slice(rows.indexOf(best) + 1).find(row => !row.mark && row.at <= best.at + 1 && intelTells.test(row.text) && !intelWarns.test(row.text) && row.text.length < 260 && !/:$|\b(guides?|website|article|image|attached|below|above|options)\b|^(so|and|but|you can)\b|\b(this|that|these) (mission|activity|one|way|step)\b/i.test(row.text) && (row.at === best.at + 1 && !row.n || !intelLeans.test(row.text) && !/\b(this|that|these|those|them)\b/i.test(row.text)));
      if (next) detail = next.text;
    }
    if (best.n === 0 && !best.mark && headline.length < 45 && group[1]) { headline += ' '+group[1].text; detail = group.slice(2, 4).map(row => row.text).join(' '); } // "There are eight."
    const rare = concepts.slice().sort((a, b) => b.idf - a.idf)[0], rowsOf = rows.filter(row => row.mark === '|' && intelCount(intelFlat(row.text), rare.own));
    if (best.mark === '|' && hit.headed && rowsOf.length === 1) { headline = rowsOf[0].text.replace('; ', ': '); steps = []; }
    else if (steps.length && hit.headed && headline.endsWith(':') && p.heading && !concepts.some(c => intelCount(intelFlat(headline), c.own))) headline = p.heading.replace(/:?$/, ':'); // "Here's how it works:"
    else if (best.mark === '|' && hit.headed && steps.length === 0 && rows.filter(row => row.mark === '|').length > 2) { steps = rows.filter(row => row.mark === '|').map(row => row.text); headline = p.heading.replace(/:?$/, ':'); }
    else if (best.mark === '|') headline = headline.replace(/^Name: /, '').replace(/; What it means: /, ': ').replace(/^([^;:]+); (?:When: |Date: )?/, '$1: ');
    if (asks === 'where' && /^The best spots? (is|are) /.test(detail)) { [headline, detail] = [intelSentences(detail)[0], '']; }
    if (p.heading && (/^\w+ (it|them|this|that) (and|to|,)/i.test(headline) || /\bup here\b/.test(headline)) && !/\?$/.test(p.heading)) headline = p.heading.replace(/[:.].*$/, '')+'. '+headline; // "Win it and you get …": win what
    if (/\binside (gives|is|are|has|brings)\b/.test(headline) && !intelTitled(doc) && !/^how /i.test(doc.title)) headline = doc.title+': '+headline; // inside what
    if (/^(rewards?|what you (get|win))$/i.test(p.heading) && best.mark && !intelTitled(doc)) headline = (/^how to /i.test(doc.title) ? doc.title.replace(/^how to (\w)/i, (all, letter) => letter.toUpperCase()) : doc.title)+' gives you: '+headline;
    const name = intelTitled(doc), label = /^[A-Z][\w /()-]{2,30}: /.test(headline);
    if (name && !intelFlat(headline).includes(intelFlat(doc.title).trimEnd())) headline = doc.title+(label ? ', ' : ': ')+headline.replace(/^([A-Z])(?=[a-z])/, letter => label ? letter.toLowerCase() : letter);
    if (!best.mark) for (const row of group.slice(best.n + 1, best.n + 4)) if (intelGate.test(row.text) && !(headline+' '+detail).includes(row.text)) detail = (detail+' '+row.text).trim();
    if (doc.group === 'own' && p.heading+doc.title && (/\b(it|them|they|these|those)\b/i.test(headline) && !intelCount(intelFlat(headline), rare.own) || !concepts.some(c => intelCount(intelFlat(headline), c.any)))) headline = (p.heading || doc.title)+': '+headline; // "Do them before …": do what
    headline = intelWhole(headline.replace(/^[a-z]/, letter => letter.toUpperCase()).replace(/;$/, '.'), 300); detail = intelWhole(detail, 320);
    const shown = [doc.group === 'own' ? '' : doc.title, headline, detail, ...steps];
    if (!intelSuits(button ? said : plain, asks, concepts, best, headline, shown.slice(1), hit)) { if (intelPassageOpen(doc, [doc.title, p.heading])) near.push(hit); continue; }
    if (asks === 'amount' && /\bhow many\b/.test(plain) && !/\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|none|unlimited)\b/i.test(headline.replace(/(GTA|Chapter) \d/g, ''))) continue;
    // A chapter in the first sentence under a heading holds for the whole section.
    if (!intelPassageOpen(doc, [doc.title, headline, storyGuideGroups.has(doc.group) && p.heading || '', p.heading && intelSentences(list.find(q => q.doc === doc && q.heading === p.heading).lines[0])[0].match(/Chapter [2-5]/)?.[0] || '']) || !storyAllows(5) && state.spoilers && intelNotYet.test(headline+' '+detail)) { if (!intelStoryGroups.has(doc.group) || storyRecordChapter(doc.id) !== null || gtaBaseVisible(gtaBaseById.get(doc.id))) held = closed = true; continue; } // a closed record with no chapter is not "further into the story"
    const shut = text => !intelPassageOpen(doc, [text]);
    if (state.spoilers && (best.mark === '#' && steps.some(shut) || [detail, ...(named ? group.map(row => row.text) : list.filter(q => q.doc === doc && q.heading === p.heading).flatMap(q => q.lines))].flatMap(intelSentences).some(text => intelGate.test(text) && shut(text)))) { held = closed = true; continue; }
    if (shut(detail)) { if (detail.endsWith(':')) steps = []; detail = ''; }
    steps = steps.filter(text => !shut(text));
    const row = gtaBaseById.get(doc.id), href = doc.href || (row && gtaBaseVisible(row) ? '#catalog/gtabase/'+doc.id : '');
    return intelAnswerOf('passage', {headline, detail, score:hit.score, cover:hit.cover, sentence:best.hit, items:steps.slice(0, 8).map((text, i) => ({id:(doc.id || 'own')+i, title:intelShort(text, 220), table:'step', href:''})), total:steps.length,
      doc:doc.id, notes:['From '+doc.source+(doc.date ? ', '+(doc.group === 'own' ? '' : 'collected ')+intelDay(doc.date) : '')+'. Not tested in the game by this app.', ...(doc.before ? [intelBefore] : []), ...(doc.group === 'Side Missions' && storyRecordChapter(doc.id) === null ? [intelWrittenAnswer(intelPlainWords('when can i do '+doc.title))?.headline || 'I could not find when it opens, so it may not be there from the start.'] : [])],
      links:href ? [{label:doc.label || (name ? 'Open record' : 'Open the guide'), href, primary:true}] : [], query:null});
  }
  if (closed) return {...intelHiddenAnswer('Your story setting hides the closest thing I found. It may not be what you need.'), intent:'closed'};
  return {intent:'near', known:false, near, concepts};
}

// --- short answers written for a player who is stuck (intel-answers.json, which comes with the passages and says how 'ask' is read)
var intelWritten = {rows:[]};
var intelAlts = text => new RegExp('\\b(?:'+text.trim().replace(/\*/g, '\\w*')+')\\b', 'g');
function intelWrittenAnswer(plain, matchedId = '') {
  plain = plain.replace(/\bit is\b/g, 'its');
  const has = (text, words) => text.search(intelAlts(words)) >= 0, spare = intelWritten.also;
  const open = ([chapter, , until]) => chapter < 0 ? state.spoilers && !storyAllows(-chapter) : !state.spoilers || (!chapter || storyAllows(chapter)) && !(until && storyAllows(until));
  const matches = entry => entry.ask.some(way => {
    const groups = way.split(';'); if (!groups.every(group => has(plain, group))) return false;
    return intelTopic(groups.reduce((text, group) => text.replace(intelAlts(group), ' '), plain)).every(word => has(word, (spare+' '+(entry.also || '')).trim().replace(/ +/g, '|')));
  });
  const row = intelWritten.rows.find(entry => !(entry.not && has(plain, entry.not))
    && entry.say.some(line => line[0] >= 0 || open(line)) && (matchedId ? entry.id === matchedId : matches(entry)));
  if (!row) return null;
  const say = row.say.find(open); if (!say) return {...intelHiddenAnswer(row.shut), intent:'closed'};
  const records = row.from.map(id => gtaBaseById.get(id)).filter(entry => entry && gtaBaseVisible(entry));
  return intelAnswerOf('written', {headline:say[1], detail:row.more.filter(open).map(line => line[1]).join(' '), written:row.id, count:row.count, notes:['From '+row.by+', checked '+intelDay(intelWritten.checked)+'. Not tested in the game by this app.'],
    links:[...(row.link ? [{label:row.link[0], href:row.link[1], primary:true}] : []), ...records.slice(0, 1).map(entry => ({label:'Open the guide', href:'#catalog/gtabase/'+entry[0], primary:!row.link}))], query:null});
}

// Short player phrasings for existing, sourced guide answers. No facts are stored in this index.
// review/intel-eval/train-recovery.py fits the feature weights with one phrase held out at a time.
var intelRecoverySeeds = {
  'save': ['manual save disabled', 'save option greyed out', 'saving progress blocked', 'cant save game'],
  'save-how': ['save progress manually', 'create manual save', 'save my game now', 'write a save file'],
  'save-load': ['load earlier save', 'restore previous progress', 'reload old save file', 'go back to previous save'],
  'save-slots': ['number of save slots', 'how many saves allowed', 'manual save limit', 'maximum save files'],
  'autosave': ['save progress automatically', 'when does autosave happen', 'automatic saves after missions', 'game saves itself'],
  'sleep-where': ['find a bed to sleep', 'where to rest overnight', 'sleep at safehouse', 'get some sleep'],
  'call-taxi': ['call a taxi', 'order a cab', 'hail a taxi', 'book a cab ride'],
  'fast-travel': ['fast travel', 'skip the journey', 'teleport across map', 'skip cab ride'],
  'auto-drive': ['car drives itself', 'turn on auto drive', 'enable autopilot', 'automatic driving'],
  'flip-car': ['car upside down', 'vehicle rolled over', 'flip car back upright', 'car stuck on roof'],
  'fuel': ['car runs out of fuel', 'refill gas tank', 'vehicle needs petrol', 'refuel car'],
  'car-impound': ['police towed car', 'recover impounded vehicle', 'get car from impound', 'find impound lot'],
  'repair-car': ['repair damaged vehicle', 'fix broken car', 'car repair shop', 'fix wrecked vehicle'],
  'mod-car': ['customise my car', 'upgrade vehicle', 'modify car parts', 'find car mod shop'],
  'car-colour': ['change car colour', 'repaint vehicle', 'respray my car', 'new paint job for car'],
  'store-car': ['keep stolen car', 'store vehicle at home', 'park car permanently', 'save a stolen vehicle'],
  'buy-house': ['buy a house', 'purchase property', 'own an apartment', 'buy a safehouse'],
  'open-trunk': ['open car boot', 'access vehicle trunk', 'open trunk button', 'get into car boot'],
  'look-behind': ['look behind while driving', 'rear view button', 'see behind car', 'check rear view'],
  'horn': ['honk car horn', 'beep horn button', 'sound vehicle horn', 'toot car horn'],
  'radio-how': ['switch radio stations', 'change car radio', 'select another station', 'radio controls while driving'],
  'music-walking': ['listen to music on foot', 'radio while walking', 'wear headphones', 'play music outside car'],
  'photo-mode': ['activate photo mode', 'open photo studio', 'take pictures', 'enter photography mode'],
  'selfie': ['take a selfie', 'switch to front camera', 'photograph myself', 'turn selfie camera on'],
  'subtitles': ['enable subtitles', 'turn captions on', 'display dialogue text', 'subtitles for all conversations'],
  'first-person': ['switch to first person', 'play in first person view', 'first person camera mode', 'enable first person perspective'],
  'motion-blur': ['disable motion blur', 'reduce blurry movement', 'turn off motion blur', 'lower blur strength'],
  'frame-rate': ['console frame rate', 'frames per second', 'fps cap', 'frame rate locked'],
  'difficulty': ['lower difficulty', 'switch to easy mode', 'change difficulty level', 'hard mode setting'],
  'story-length': ['hours to finish story', 'main campaign length', 'how long to beat game', 'time to complete story'],
  'day-length': ['how long is one day', 'day night cycle length', 'duration of game day', 'real hours per day'],
  'download-size': ['disk space required', 'download size', 'free storage needed', 'installation size'],
  'game-price': ['how much does game cost', 'price of standard edition', 'cost of ultimate edition', 'game retail price'],
  'after-story': ['free roam after credits', 'keep playing after story', 'explore after ending', 'continue after finishing campaign'],
  'waypoint': ['set gps destination', 'mark route on map', 'add a waypoint', 'set navigation target'],
  'open-map': ['open the map', 'bring up world map', 'map button', 'show map controls']
};
var intelRecoveryWeights = [-7.39597, 7.13614, -2.95057, 14.03036, -1.27876, -0.8257, -1.78287];
var intelRecoveryIndex;

function intelRecoveryWords(text) {
  const filler = /^(a|an|the|i|im|me|my|we|you|your|it|is|am|are|do|does|did|to|for|if|of|in|at|from|with|can|could|would|should|how|what|when|where|why|which|there|this|that|and|has|have|any|way|please|help|need|want|know|some|just|really|able|trying|tried|game|gta|vi|whats|somebody|anyone|somewhere|supposed|tell|possible|looks|much|needed|every|here|somehow)$/;
  return [...new Set(normalise(text).split(' ').filter(word => word && !filler.test(word)))];
}

function intelRecoveryCandidates(question, omit = '') {
  if (!meaningReady()) return [];
  const words = intelRecoveryWords(question);
  if (words.length < 2 || words.length > 8) return [];
  const vector = meaningVector(words.join(' '), meaningHeld);
  if (!vector) return [];
  intelRecoveryIndex ||= Object.entries(intelRecoverySeeds).map(([id, phrases]) => ({
    id, examples:phrases.map(text => {
      const tokens = intelRecoveryWords(text);
      return {text, tokens, embedding:meaningVector(tokens.join(' '), meaningHeld)};
    })
  }));
  const candidates = [];
  for (const {id, examples} of intelRecoveryIndex) {
    let cosine = 0, best = 0, precision = 0;
    const exact = new Set(), similar = new Set();
    for (const {text, tokens, embedding} of examples) {
      if (text === omit) continue;
      if (embedding) {
        let dot = 0;
        for (let j = 0; j < vector.length; j++) dot += vector[j] * embedding[j];
        cosine = Math.max(cosine, dot);
      }
      let count = 0;
      for (const word of words) {
        if (tokens.includes(word)) exact.add(word);
        else if (word.length < 4 || !tokens.some(token => token.length >= 4 && meaningDistance(word, token, 1) <= 1)) continue;
        similar.add(word);
        count++;
      }
      best = Math.max(best, count);
      precision = Math.max(precision, count / tokens.length);
    }
    candidates.push({id, overlap:similar.size, features:[1, cosine, exact.size / words.length,
      similar.size / words.length, best / words.length, precision, Math.min(3, similar.size)]});
  }
  return candidates;
}

function intelRecoveryAnswer(question) {
  if (!intelRecoveryWeights || !intelWritten.rows.length || question.length > 140) return null;
  const plain = intelPlainWords(question);
  if (intelOtherGame.test(plain) || /\b(online|app|real life|modding|cheats?|gta [0-9]+)\b|\d/.test(plain)) return null;
  let first = -Infinity, second = -Infinity, best;
  for (const candidate of intelRecoveryCandidates(question)) {
    const score = candidate.features.reduce((sum, value, i) => sum + value * intelRecoveryWeights[i], 0);
    if (score > first) {
      second = first;
      first = score;
      best = candidate;
    } else second = Math.max(second, score);
  }
  // Require two matching words, a minimum logit and a clear lead over the next topic.
  if (!best || best.overlap < 2 || first < 2 || first - second < 2) return null;
  const answer = intelWrittenAnswer(plain, best.id);
  if (!answer || answer.hiddenAll) return null;
  return {...answer, recovered:true, notes:['This is the closest guide answer I found.', ...answer.notes]};
}

// ---------------------------------------------------------------- answers from the smaller tables

// --- questions about the app itself: what its Settings screen says, with the way there
var intelAppRows = [
  [/\b(back ?up|export|import|transfer|sync)\b.*\b(progress|checklist|ticks|playthrough|data|app|phone|device)\b|\b(move|copy|keep|use|open|get|have|see|lose)\b.*\b(progress|checklist|ticks|playthrough|data|app|this)\b.*\b(new|another|other|different|two|my) (phones?|devices?|tablet|computer|pc|laptop)\b/, 'You can export this playthrough as a file and import it on another device.', [['Open My Session', '#session']]],
  [/\b(app|site|you)\b.*\b(track|tracks|tracking|spy|spying|collects?|stores?|sells?|shares?|sends?)\b.*\b(me|my|data|information|info)\b|\bmy (personal )?(data|information)\b|\bprivacy\b|\bpersonal (data|information)\b/, 'Your progress is stored on this device, and no sign-in is needed. The privacy policy sets out what each part of the app does.', [['Read the privacy policy', 'life/privacy.html']]],
  [/\b(spoilers?|story setting)\b.*\b(off|on|hide|show|stop|avoid|change|setting|settings|free|turn|how)\b|\b(off|on|hide|show|stop|avoid|change|turn|without|any|no)\b.*\bspoilers\b|^spoilers$/, 'You choose how much of the story the app shows.', [['Change story setting', '#app/story/setting']]],
  [/\b(?:are|is) (?:you|this|it) (?:an? )?(?:un)?official\b|\b(official|rockstar|made|makes|created|built|developed|endorsed)\b.*\bapp\b|\bapp\b.*\b(official|rockstar|made by|created by)\b/, 'This is an unofficial fan companion by ELPABLO Studios. It is not affiliated with, or endorsed by, Rockstar Games or Take-Two Interactive.', [['About', '#about'], ['Credits', '#credits']]],
  [/\b(profiles?|accounts?|second player|sign in|sign up|log in|login|register)\b.*\b(app|add|make|second|another|new|need|switch|change)\b.*|\b(add|make|create|switch|change|need|second|another|new)\b.*\b(profiles?|accounts?)\b/, 'No sign-in is needed. Profiles are optional and let several players share one device.', [['Manage profiles', '#profiles']]],
  [/\bare you (an? )?(real |human|person|ai|bot|robot|chat ?bot|chatgpt)\b|\bis (this|it) (an? )?(ai|chat ?bot|bot)\b/, 'No. I look things up in the app’s own records. I am not an AI chat.', [['Open Settings', '#settings']]],
];
function intelAppAnswer(plain) {
  if (/^(?:(?:where|how) (?:do|can|could|would) i |where (?:is|are) |can you |please )?(?:(?:open|show|see|view|check|find|track|list|access|look up|pull up)(?: me)? )?(?:(?:the|my|all|a|full|list of|game) )*(?:trophies|achievements|trophy list|achievement list)(?: (?:list|progress|in the app|in this app|please))?$/.test(plain))
    return intelTrophyAnswer({text:'trophies'});
  const about = /\b(this|the|your) (app|site|website|companion)\b/.test(plain), own = /\bcriminal\b|\bbuckme\b|\bbank\b|\bsavings\b|\bchapters?\b|\bmoney\b|\bcash\b|\bsocial club\b|\bcar\b|\bcars\b|\bvehicles?\b|\bgta online\b/.test(plain), hit = !own && intelAppRows.find(([pattern]) => pattern.test(plain));
  if (hit) return intelAnswerOf('app', {headline:hit[1], links:hit[2].map(([label, href], i) => ({label, href, primary:!i}))});
  return about && !/\b(phone|wink|waink|buckme|rydeme|in game|fitness|contacts|news|map|trophies|cheats?)\b/.test(plain) ? intelUnknown('I could not work that out. Settings and About say more about this app.', {links:[{label:'Open Settings', href:'#settings', primary:true}, {label:'About', href:'#about'}, {label:'Credits', href:'#credits'}]}) : null;
}

// --- what is said about online play, platforms and GTA+ (online-data.js)
var intelStatusRows = [
  ['gta-plus-price-us', /\b(gtaplus)\b.*\b(price|cost|costs|much|month|monthly|subscription)\b|\b(price|cost|much|month|subscription)\b.*\bgtaplus\b/],
  ['gta-plus-free-month', /\bgtaplus\b.*\b(free|redeem|trial|claim)\b|\bfree\b.*\bgtaplus\b/], ['gta-plus-benefits', /\bgtaplus\b/],
  ['gta-online-v-continues', /\bonline\b.*\b(shut\w*|clos\w*|ending|dead|over|support\w*|continue|servers?)\b|\b(shut\w*|still)\b.*\bonline\b/],
  ['platforms', /\b(pc|steam|epic|switch|nintendo|ps4|playstation 4|xbox one|last gen|mac|steam deck|laptop|platforms?|consoles?)\b/],
  ['xbox-single-player', /\b(co op|coop|split screen|splitscreen|multi ?player|two players?|2 players?|with (my |a |me and my )?(friends?|mates?|buddy|buddies|brother|sister|son|wife|girlfriend|boyfriend)|(me and|my) (my )?(friends?|mates?|buddy|brother|sister|wife|girlfriend|boyfriend)\b.*\bplay|play (it )?together)\b/],
  ['playstation-one-player', /\b(offline|internet|wifi|connection)\b/], ['not-announced', /\b(online)\b/],
  ['released-single-player', /\b(release date|released?|come out|came out|coming out|launch(ed)?|launch date)\b/],
];
var intelStatusFill = new Set('online mode multiplayer multi player players play playing gtaplus plus price cost costs month monthly subscription release releases released date day launch launched launching out come came coming version versions port platform platforms console consoles pc steam epic switch nintendo ps4 ps5 xbox series mac laptop deck last gen free redeem claim trial benefits benefit perks include includes included member membership worth shut shutting shutdown closing close ending dead support supported continue servers server co op coop split screen splitscreen two 2 friend friends mate mates buddy buddies brother sister son wife girlfriend boyfriend together offline internet wifi connection need required always year month single confirmed announced yet soon available s x 1 one own separate story playstation 4 us uk getting bonus bonuses running run down up closed servers'.split(' '));
function intelStatusAnswer(plain) {
  const words = plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word)), hit = intelStatusRows.find(([, pattern]) => pattern.test(plain));
  const timing = /\b(?:when|date|month|year|day|how soon|how long until|eta)\b/.test(plain)
    && /\b(?:launch\w*|releas\w*|com(?:e|es|ing)|arriv\w*|port|version|eta)\b/.test(plain);
  if (!hit || !words.every(word => intelStatusFill.has(word) || timing && /^(?:eta|comes|arrive|arrives|arrival|until|long)$/.test(word)) || hit[0] === 'released-single-player' && /\b(after|before|comes|next|guide)\b/.test(plain)) return null;
  const row = id => onlineFacts.rows.find(entry => entry.id === id), link = {label:'Open Online', href:'#online', primary:true};
  const from = entry => (entry.status === 'press' ? 'From a press report' : 'From official information')+(entry.published ? ', '+intelDay(entry.published) : '')+'. Checked '+intelDay(onlineFacts.checked)+'.';
  const say = (headline, detail, entry) => intelAnswerOf('status', {headline, detail, notes:[from(entry)], links:[link]});
  const main = row('released-single-player');
  if (hit[0] === 'platforms') {
    const named = plain.match(/\b(pc|steam|epic|switch|nintendo|ps4|playstation 4|xbox one|last gen|mac|steam deck|laptop)\b/)?.[0], label = {pc:'PC', steam:'PC', epic:'PC', laptop:'PC', 'steam deck':'PC', mac:'Mac', switch:'Switch', nintendo:'Switch', ps4:'PS4', 'playstation 4':'PS4', 'xbox one':'Xbox One', 'last gen':'the last generation'}[named];
    if (label && timing)
      return intelUnknown('The app has no confirmed GTA VI release date for '+label+'.', {checked:true, detail:main.title+'.', notes:[from(label === 'PC' ? row('news-from-rockstar') : main)], links:[link]});
    return say(label ? 'Not on '+label+'. GTA VI is out on PS5 and Xbox Series X|S.' : 'GTA VI is out on PS5 and Xbox Series X|S.', label === 'PC' ? row('news-from-rockstar').summary : main.title+'.', label === 'PC' ? row('news-from-rockstar') : main);
  }
  if (hit[0] === 'released-single-player') return say('GTA VI came out on 19 November 2026, on PS5 and Xbox Series X|S.', '', main);
  if (hit[0] === 'xbox-single-player') return say('No. GTA VI is a game for one player, with no co-op or split screen.', row('playstation-one-player').summary, row('playstation-one-player'));
  if (hit[0] === 'playstation-one-player') return say('The official store page lists offline play.', row('playstation-one-player').summary, row('playstation-one-player'));
  const entry = row(hit[0]); return say(entry.title+(/[.!?]$/.test(entry.title) ? '' : '.'), entry.summary, entry);
}

// --- codes for safes and doors, from the notes on the map's pins
var intelCodeIn = /(?:\b(?:code|pin)\b(?: is| was|:)?(?: one of)?:? *\(?|\bcode \()(\d[\d-]{2,8}(?:, \d{3,8})*)|\((\d{3,8})\)/i;
var intelCodePins = () => discoveryRecords().rows.filter(pin => /\b(code|pin|password)\b/i.test(pin.description || '') && intelCodeIn.test(pin.description) && !/\bQR\b/.test(pin.description));
function intelSafeAnswer(plain, read) {
  if (!/\b(codes?|combinations?|combo|password|passcode)\b/.test(plain) || /\bcheats?\b/.test(plain)) return null;
  const about = /\b(safes?|doors?|vaults?|keypads?|lockers?|bunkers?|gates?|hatch|rooms?|garages?|banks?|labs?|office|pawn|warehouse)\b/.test(plain);
  const words = plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word) && !/^(codes?|combinations?|combo|password|passcode|list|open|crack|unlock|safes?|number)$/.test(word));
  if (!about && (!words.length || /^(enter|type|input|activate|use|put)$/.test(words.join('')))) return null;
  const all = intelCodePins(), match = all.filter(pin => { const text = intelFlat([pin.name, pin.type, pin.district, pin.area, pin.description].join(' ')); return words.every(word => text.includes(' '+word+' ') || word.length > 3 && text.includes(' '+intelStem(word))) && (!/\bsafes?\b/.test(plain) || /\bsafe\b|security box/i.test(pin.name+' '+pin.description)); });
  if (!match.length) return null;
  const open = match.filter(pin => intelPinOk(pin) && !discoveryTextLater(pin) && intelTextOk(pin.name+' '+pin.description)); if (!open.length) return intelHiddenAnswer();
  const code = pin => { const hit = pin.description.match(intelCodeIn); return hit[1] || hit[2]; }, one = open.length === 1 || words.length && intelFlat(open[0].name).includes(' '+words.join(' ')+' ');
  open.sort((a, b) => code(a).length - code(b).length || a.name.localeCompare(b.name));
  const item = pin => ({...intelPinItem(pin, null), value:code(pin).includes(',') ? 'One of '+code(pin).split(',').length : code(pin), note:code(pin).includes(',') ? pin.description : ''}), pin = open[0];
  return intelAnswerOf('safe', {headline:one && open.length < 3 ? (code(pin).includes(',') ? pin.name+': one of '+code(pin)+'.' : code(pin)+' opens '+pin.name.replace(/ \(code \d+\)/, '')+(discoveryArea(pin) ? ', '+discoveryArea(pin) : '')+'.') : 'The map has '+open.length+' codes for safes and doors'+(words.length ? ' that match' : '')+'.', detail:open.length < 3 ? pin.description : '', figure:open.length === 1 && !code(pin).includes(',') ? code(pin) : '',
    notes:['Codes are community reports.', ...(match.length > open.length ? [intelPlural(match.length - open.length, 'more is', 'more are')+' hidden by your story setting.'] : [])], items:open.slice(0, 8).map(item), total:open.length, links:[{label:'Show on map', href:discoveryPinHref(pin.id), primary:true}], query:{type:'pin', id:pin.id}});
}

// --- the radio: songs, artists, hosts and kinds of music
var intelMusicKept = null;
function intelMusic() {
  if (intelMusicKept) return intelMusicKept;
  const songs = new Map(), artists = new Map(), stations = [], put = (map, key, value) => { if (!key) return; if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  const small = {fm:'FM', vcia:'VCIA', wktt:'WKTT', 'on-u':'On-U', 'v-rock':'V-Rock'};
  for (const row of broadcastCredits) {
    if (!/^Radio/.test(row.kind)) continue;
    const title = row.title.toLowerCase().split(' ').map(word => small[word] || word[0].toUpperCase()+word.slice(1)).join(' '), station = {title, row, kind:row.kind, key:normalise(title), short:normalise(title).replace(/^(the|radio) | (radio|fm|\d+ \d|records radio)$/g, '')};
    stations.push(station);
    for (const [song, artist] of row.tracks || []) { const entry = {station, song, artist}; put(songs, normalise(song), entry); put(songs, normalise(song.replace(/\s*\(.*\)/, '')), entry); for (const name of [artist, ...artist.split(/,| ft\.? | feat\.? | & | and | x | with /i)]) put(artists, normalise(name), entry); }
  }
  return intelMusicKept = {songs, artists, stations};
}
var intelMusicWords = /\b(radio|radios|stations?|songs?|tracks?|plays|playing|music|djs?|hosts?|hosted|hosting|listen|fm|artists?|bands?|album|soundtrack|genres?|tunes?|sings?|rapper|singer)\b/;
var intelGenreSame = {rap:'hip hop rap', hip:'hip hop rap', hop:'hip hop rap', hiphop:'hip hop rap', metal:'metal', heavy:'metal', latin:'latin reggaeton salsa', spanish:'latin reggaeton salsa', reggaeton:'reggaeton latin', salsa:'salsa latin', edm:'house techno electronic dance', dance:'house techno electronic dance', house:'house', techno:'techno', electronic:'electronic house techno', african:'african amapiano afrobeats', afrobeat:'african amapiano afrobeats', afrobeats:'african amapiano afrobeats', classic:'classic', classical:'classical', soul:'soul r b', rnb:'r b soul', indie:'indie alternative', talk:'talk', country:'country', jazz:'jazz', blues:'blues', rock:'rock', pop:'pop', funk:'funk', disco:'disco', reggae:'reggae dub dancehall', dub:'dub', punk:'punk', ballads:'ballads', soft:'soft', southern:'southern', psychedelic:'psychedelic', ambient:'ambient', world:'world'};
async function intelMusicAnswer(plain, asks, exists) {
  const signal = intelMusicWords.test(plain); if (!signal && !exists) return null;
  const {songs, artists, stations} = intelMusic(), words = plain.split(' '), link = {label:'Open Radio', href:'#radio', primary:true}, note = 'From the game’s published music credits.';
  const name = station => station.title, stationOf = stations.filter(station => (' '+plain+' ').includes(' '+station.key+' ') || station.short.length > 3 && !intelWeak.has(station.short) && (' '+plain+' ').includes(' '+station.short+' ') && signal).sort((a, b) => b.key.length - a.key.length)[0];
  const docs = [...new Set((await intelPassages()).map(p => p.doc))].filter(doc => doc.group === 'Radio Stations'), genreOf = station => { const doc = docs.find(doc => { const key = normalise(doc.title); return key === station.key || key.includes(station.short) || station.key.includes(key); }); return (doc?.whole.match(/Music Genre (.+?) Radio (?:Host|Frequency)/)?.[1] || '').trim(); };
  const list = found => found.map(station => ({id:station.key, title:name(station), table:'radio', sub:[genreOf(station), (station.row.hosts || []).map(host => host.split(' as ')[0]).join(', ')].filter(Boolean).join(' · '), href:'#radio'}));
  if (stationOf) {
    const hosts = (stationOf.row.hosts || []).map(host => host.replace(/ as (Him|Her|Them)sel(f|ves)$/, '')), tracks = stationOf.row.tracks || [], rest = words.filter(word => word.length > 1 && !intelWeak.has(word) && !intelMusicWords.test(word) && !stationOf.key.split(' ').includes(word));
    if (!rest.length || /\b(djs?|hosts?|hosted|presents?|presenter|runs)\b/.test(plain)) {
      if (asks === 'who' || /\b(djs?|hosts?|hosted|presenter)\b/.test(plain)) return hosts.length ? intelAnswerOf('music', {headline:name(stationOf)+' is hosted by '+hosts.join(' and ').replace(/ and (?=.* and )/g, ', ')+'.', notes:[note], links:[link]}) : intelUnknown('I could not find a host for '+name(stationOf)+'.', {links:[link]});
      if (asks !== 'how' && asks !== 'where' && asks !== 'able') return intelAnswerOf('music', {headline:name(stationOf)+(genreOf(stationOf) ? ' plays '+genreOf(stationOf)+'.' : ' is one of the radio stations.')+(hosts.length ? ' Hosted by '+hosts.join(' and ')+'.' : ''), notes:[intelPlural(tracks.length, 'track')+' in the credits.', note], items:tracks.slice(0, 5).map(([song, artist], i) => ({id:'t'+i, title:song, sub:artist, table:'radio', href:'#radio'})), total:tracks.length, links:[link]});
    }
    if (asks === 'how' || asks === 'where') return null;
  }
  // The longest run of words that is a song or an artist.
  for (let size = Math.min(8, words.length); size > 0; size--) for (let at = 0; at + size <= words.length; at++) {
    const phrase = words.slice(at, at + size).join(' ');
    if (phrase.length < 3 || size === 1 && ['change', 'switch', 'skip'].includes(phrase) || words.slice(at, at + size).every(word => intelWeak.has(word)) && size < 4 || size === 1 && (intelMusicWords.test(phrase) || intelGenreSame[phrase])) continue;
    const artist = artists.get(phrase), song = !artist && (size > 1 || /\bsong\b/.test(plain)) ? songs.get(phrase) : null, hits = artist || song; if (!hits) continue;
    const left = words.filter((word, i) => (i < at || i >= at + size) && word.length > 1 && !intelWeak.has(word) && !intelMusicWords.test(word) && !exists); if (left.length) continue;
    const places = [...new Set(hits.map(hit => hit.station))];
    return intelAnswerOf('music', {headline:song ? '“'+hits[0].song+'” by '+hits[0].artist+' is on '+places.map(name).join(' and ')+'.' : (exists ? 'Yes. ' : '')+(hits.find(hit => normalise(hit.artist) === phrase)?.artist || phrase.replace(/\b[a-z]/g, letter => letter.toUpperCase()))+' is on '+places.map(name).join(' and ')+', with “'+[...new Set(hits.map(hit => hit.song))].slice(0, 3).join('”, “')+'”.', notes:[note], items:list(places), links:[link]});
  }
  if (!signal) return null;
  const rest = words.filter(word => word.length > 1 && !intelWeak.has(word) && !intelMusicWords.test(word));
  if (rest.length && rest.every(word => intelGenreSame[word]) && asks !== 'how') {
    const found = stations.filter(station => { const text = ' '+normalise(genreOf(station))+' '; return rest.every(word => intelGenreSame[word].split(' ').some(same => same.length > 1 && text.includes(' '+same+' ')) ); });
    const host = found.length === 1 && (asks === 'who' || /\b(djs?|hosts?|hosted|presenter)\b/.test(plain)) ? (found[0].row.hosts || []).map(one => one.replace(/ as (Him|Her|Them)sel(f|ves)$/, '')) : null;
    if (host) return host.length ? intelAnswerOf('music', {headline:name(found[0])+' is hosted by '+host.join(' and ')+'.', notes:[note], items:list(found), links:[link]}) : intelUnknown('I could not find a host for '+name(found[0])+'.', {links:[link]});
    if (found.length) return intelAnswerOf('music', {headline:found.length === 1 ? name(found[0])+' plays '+genreOf(found[0])+'.' : intelPlural(found.length, 'station')+' for that: '+found.map(name).join(', ')+'.', notes:['Kinds of music as a community guide lists them.'], items:list(found).slice(0, 6), total:found.length, links:[link]});
  }
  if (rest.length && rest.length < 5 && (exists || /\b(songs?|artist|band)\b/.test(plain) && asks === 'able')) return intelUnknown('I could not find a song or artist called “'+rest.join(' ')+'” in the game’s music credits.', {links:[link]});
  return null;
}

// --- people, and "is X in the game"
var intelExistsAsk = plain => plain.match(/^(?:so )?(?:is|are|does|do|will|can (?:i|you|we) (?:see|find|meet|play as)) (?:there )?(?:an? |any |the )?(.+?)(?: (?:be|appear|appears|show up|shows up|come back|return|returning|coming back|back))?(?: (?:in|on|inside) (?:it|this|this one|this game|the game|gta vi|gta|here|leonida|vice city|the radio))(?: (?:game|too|as well))?$/)?.[1] || plain.match(/^(?:is|are) there (?:any|an?) ([a-z]+ [a-z]+)$/)?.[1] || plain.match(/^(?:is|are|does|will) (.+?) (?:be )?(?:coming back|returning|come back|return|appear|in gta|playable)\b.*$/)?.[1] || '';
var intelThisGame = /\b(in|into|to) (it|this|this one|this game|the game|the new one|the new game|leonida)\b|\bhow (do|can|to) ?(i|you|we)? ?(unlock|find|get|meet|play as|play with|switch to)\b|\b(where|when) (do|can) (i|you|we) (find|meet|unlock|see|play as)\b|\bcan (i|you|we) (play as|meet|see)\b|\bwill (i|you|we) (meet|see|play as)\b|\b(appears?|shows? up|see .+ again)\b|\b(come|comes|coming) back\b|\b(returns?|returning|cameos?)\b/;
var intelElsewhere = /\b(los santos|san andreas|liberty city|san fierro|las venturas|carcer city|north yankton|blaine county|alderney|cayo perico|mount chiliad|grove street|vinewood|sandy shores)\b/;
async function intelPeopleAnswer(plain, asks, exists) {
  const characters = gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && row[4] === 'Characters' && !libraryOverviews.has(row[1])), voice = /\b(voice|voices|voiced|voicing|actor|actress|performer|portray\w*|played by|plays|acts as|cast as)\b/.test(plain) && !/\bplay as\b/.test(plain);
  const words = plain.split(' ').filter(word => word.length > 1 && !intelWeak.has(word) && !/^(voices?|voiced|voicing|actor|actress|performer|portray\w*|played|plays|acts|cast|characters?|real|name|bio|person|guy|called|playable|return|returning|unlock|meet)$/.test(word)).map(word => word.length > 4 && characters.some(row => normalise(row[1]).split(' ').includes(word.replace(/s$/, ''))) ? word.replace(/s$/, '') : word);
  // "Where do I find Niko": a name from an older game and nothing else.
  const topic = intelTopic(plain).filter(word => !/^(unlock\w*|play\w*|meet|switch|character|return\w*|cameo|appear\w*|shows?|again)$/.test(word)), named = topic.length && classicCast.find(person => { const all = [person.name, ...(person.aliases || [])].map(normalise), parts = all.join(' ').split(' '); return all.some(name => name.length > 1 && name.includes(' ') && (' '+plain+' ').includes(' '+name+' ')) || topic.every(word => word.length > 1 && parts.includes(word)); });
  if (named && state.spoilers) return {...intelCastClosed(), links:[intelStoryLink, {label:named.name+' in the earlier games', href:'#legacy/cast/'+named.id}]};
  if (named && !characters.some(row => normalise(row[1]) === normalise(named.name))) return intelUnknown('I could not find '+named.name+' among the GTA VI characters in the app.', {links:[{label:'Open '+named.name, href:'#legacy/cast/'+named.id, primary:true}]});
  if (!words.length || !(voice || exists || asks === 'who')) return null;
  const hits = characters.filter(row => { const title = normalise(row[1]).split(' '); return words.every(word => title.includes(word)) || named && normalise(named.name) === title.join(' '); }).sort((a, b) => (normalise(b[1]).split(' ')[0] === words[0]) - (normalise(a[1]).split(' ')[0] === words[0])), seen = hits.filter(gtaBaseVisible);
  const old = classicCast.find(person => [person.name, person.id, ...(person.aliases || [])].some(name => normalise(name).length > 1 && (' '+plain+' ').includes(' '+normalise(name)+' ')) || words.some(word => word.length > 3 && normalise(person.name).split(' ').includes(word)));
  // Whether somebody turns up is story. Until everything is open, the same words are said for those who do and those who do not.
  if (exists && !seen.length && (hits.length || old) && state.spoilers) return intelCastClosed();
  if (!hits.length) return exists && old && !characters.some(row => normalise(row[1]) === normalise(old.name)) ? intelUnknown('I could not find '+old.name+' among the GTA VI characters in the app.', {links:[{label:'Open '+old.name, href:'#legacy/cast/'+old.id, primary:true}]}) : null;
  if (!seen.length) return intelHiddenAnswer();
  const row = seen[0], doc = (await intelPassages()).filter(p => p.doc.id === row[0]), item = {id:row[0], title:row[1], table:'story', sub:'Character', photo:intelPhoto(row[0]), href:'#catalog/gtabase/'+row[0]}, links = [{label:'Open record', href:item.href, primary:true}];
  if (voice) { const actor = doc.flatMap(p => p.lines).find(line => /^Performer/.test(line))?.replace(/^.*?: /, ''); return actor ? intelAnswerOf('person', {headline:row[1]+' is played by '+actor+'.', notes:['From a community guide.'], items:[item], links}) : intelUnknown('I could not find who plays '+row[1]+'.', {closest:[item]}); }
  const lines = doc.filter(p => !p.heading && !/^[A-Z][\w /]+: /.test(p.lines[0])).flatMap(p => p.lines).flatMap(intelSentences).filter(text => !/appears as an? .*Character in|is an? .*[Cc]haracter (?:who appears )?in Grand/.test(text) && intelPassageOpen({open:() => true}, [text]) && (!state.spoilers || !intelPlot.test(text)));
  const person = leonidaPeople.find(one => normalise(one.name) === normalise(row[1])), bio = person?.bio || lines.slice(0, 2).join(' ');
  if (exists) return intelAnswerOf('person', {headline:'Yes. '+row[1]+' is in GTA VI.', detail:intelShort(bio, 300), notes:['From a community guide.'], items:[item], links});
  if (!bio) return intelAnswerOf('person', {headline:row[1]+' is a character in GTA VI.', items:[item], links});
  return intelAnswerOf('person', {headline:intelShort(bio, 420), notes:[person ? 'From the official profiles.' : 'From a community guide.'], items:[item], links, others:seen.slice(1, 4).map(other => ({id:other[0], title:other[1], href:'#catalog/gtabase/'+other[0]}))});
}

// --- does an answer from the engine fit the question that was asked?

// A list of cars does not answer "can I", "why" or "when". What does not fit is kept as a near match.
function intelFits(answer, asks, plain) {
  if (answer.hiddenAll || answer.yes) return true;
  const {intent} = answer, narrow = answer.query?.place || answer.query?.near, list = ['pins', 'list', 'rank', 'count', 'pin', 'place', 'guide', 'item', 'trophy', 'missions', 'mission'].includes(intent);
  if (!list) return true;
  if (asks === 'where') return ['pins', 'pin', 'place'].includes(intent) || intent === 'guide' || intent === 'item' && answer.query?.mode === 'where';
  if (asks === 'who') return intent === 'missions' || intent === 'item' && answer.query?.mode === 'make' || intent === 'mission' && /\b(given|as|names?)\b/.test(answer.headline);
  if (asks === 'when') return intent === 'mission' || intent === 'missions';
  if (asks === 'why') return false;
  if (asks === 'able') {
    if (/^(is|are) there\b|^do (they|we|you) have\b/.test(plain) && !/\b(buy|sell|way to)\b/.test(plain)) return intent !== 'guide' && intent !== 'item';
    if (answer.query?.real && /^can (i|you|we) (get|find|drive|steal|have|own)\b/.test(plain)) return true;
    return intent === 'item' && !!(answer.yes || answer.query?.keys?.length) || intent === 'guide' || intent === 'mission' && answer.query?.mode === 'miss';
  }
  if (asks === 'what' && !narrow && /^what (is|are|does|do|can)\b/.test(plain)) return intent !== 'pins';
  if (asks === 'how') return !['pins', 'pin', 'place', 'list', 'rank', 'count'].includes(intent) && !(intent === 'item' && answer.query?.mode !== 'where' && !(answer.query?.keys?.length && /^how (?!do|to|can|does|did|come|would|could|should)/.test(plain)));
  return true;
}
// Nothing answered. Say that, and not that there is nothing on record; then what search finds, marked as no more than that.
var intelLikely = [[/\b(money|cash|rich|heists?|rob|robbery|scores?|payout)\b/, 'scores'], [/\b(cops?|police|wanted|heat|arrest\w*|busted)\b/, 'heat'], [/\b(cheats?|codes?)\b/, 'cheats'], [/\b(clothes|outfits?|wear|hair|tattoos?|style)\b/, 'wardrobe'], [/\b(online|multiplayer)\b/, 'online'], [/\b(troph\w+|achievements?|platinum)\b/, 'trophies'], [/\b(house|houses|home|safehouse|apartment|property|properties|garages?)\b/, 'properties'], [/\b(business\w*)\b/, 'businesses'],
  [/\b(radio|song|music|station)\b/, 'radio'], [/\b(missions?|quest|chapter)\b/, 'missions'], [/\b(cars?|vehicles?|bikes?|boats?|planes?|drive)\b/, 'vehicles'], [/\b(guns?|weapons?|ammo|shoot)\b/, 'weapons'], [/\b(patch|update|trailer|news)\b/, 'news'], [/\b(mini ?games?|golf|race|racing|fishing|hunting|animals?)\b/, 'activities']];
// A word that stands in no title, label or article. Only then may an answer say that it was not found.
// Below "Show everything" it is measured against what the story setting shows, and a word that is only in hidden text gets the
// same reply as one that is nowhere: otherwise asking for a name would tell whether it comes up later.
var intelOpenKept = {key:''};
function intelOpenWords() {
  const key = [storyLevel(), storyChapter(), storyChosen(), intelPassagesHeld.length].join('/');
  if (intelOpenKept.key === key) return intelOpenKept.words;
  const words = new Set(), add = text => { for (const word of intelFlat(text).trim().split(' ')) if (word.length > 3) words.add(intelStem(word)); };
  for (const p of intelPassagesHeld) for (const text of [p.doc.title, p.heading, ...p.lines]) if (text && intelPassageOpen(p.doc, [text])) add(text);
  for (const doc of catalogIndex().docs) if (doc.data.pin) add(discoveryWords(doc.data.pin)); else if (!doc.data.table && catalogVisible(doc)) add([doc.title, doc.group, doc.meta].filter(Boolean).join(' '));
  for (const person of [...leonidaPeople, ...classicCast]) add(person.name);
  for (const [row, text] of intelIndex().real) if (intelAllowed(row)) add(text);
  intelOpenKept = {key, words}; return words;
}
// Words the guides write in small letters: ordinary words, not names.
var intelSmallKept = null;
var intelSmallWords = () => intelSmallKept ||= new Set(intelPassagesHeld.flatMap(p => p.lines).join(' ').split(/[^\p{L}’'-]+/u).filter(word => /^[a-z]{4,}$/.test(word)).map(intelStem));
function intelVeiled(question) {
  if (!state.spoilers || !intelPassagesHeld) return '';
  try {
    const open = intelOpenWords(), plain = intelPlainWords(question), person = intelAsks(plain) === 'who' || intelNames().some(name => (' '+plain+' ').includes(' '+normalise(name)+' '));
    // "Gamble" and "cheapest" give nothing away, so a guide that is closed may be called that. A name, or a question about somebody, may not.
    return intelTopic(plain).find(word => word.length > 3 && !/^\d+$/.test(word) && !open.has(intelStem(word)) && (person || !intelSmallWords().has(intelStem(word)))) || '';
  } catch { return ''; }
}
function intelUnheard(question) {
  if (!intelPassagesHeld) return '';
  const words = intelTopic(intelPlainWords(question)).filter(word => word.length > 3 && !/^\d+$/.test(word));
  try { const terms = catalogIndex().terms; return words.find(word => { const stem = word.replace(/(ing|ed|es|s)$/, ''); return ![word, stem].some(form => terms.has(form)) && !intelPassagesHeld.some(p => p.b.includes(' '+stem) || p.t.includes(' '+stem) || p.h.includes(' '+stem)); }) || ''; } catch { return ''; }
}
function intelLost(question, {spare = null, headline = '', notes = [], links = []} = {}) {
  let closest = [];
  if (!headline && /\b(it|that|this|one|they|them|those|these|he|she|him|her)\b/.test(normalise(question)) && !intelTopic(intelPlainWords(question)).length)
    return intelUnknown('I am not sure what you are asking about. Say its name.', {none:true, notes, links, chips:intelSuggestions().slice(0, 3).map(entry => entry.text)});
  if (!headline) { const word = state.spoilers ? '' : intelUnheard(question); headline = word ? 'I could not find “'+word+'” in the app.' : 'I could not work that out.'; }
  if (intelPassagesFailed) notes = [...notes, navigator.onLine === false ? 'The guides are not on this device yet, so only the app’s own tables were searched. Ask again with a connection and the guides are kept for next time.' : 'The guides could not be read just now, so only the app’s own tables were searched. Try again in a moment.'];
  if (spare) closest = (spare.items.length ? spare.items : spare.closest || []).slice(0, 3);
  // Retrieve a lead, never a claim, when a paraphrase lacks a direct answer. The model masks
  // closed passages. Check the record and the displayed text independently too.
  if (!closest.length && meaningReady()) try {
    const scores = meaningScores(question);
    const candidates = scores && [...scores].filter(([doc, score]) => score >= .64 &&
      !doc.data.table && catalogVisible(doc) && intelTextOk([doc.title, doc.meta].filter(Boolean).join('. ')));
    const seen = new Set();
    for (const [doc] of (candidates || []).sort((a,b) => b[1]-a[1])) {
      if (seen.has(doc.name)) continue;
      closest.push({id:doc.path, title:doc.title, table:'near', sub:doc.group, href:doc.path});
      seen.add(doc.name);
      if (closest.length === 3) break;
    }
  } catch { /* The word index still works without the model. */ }
  if (!closest.length) try { closest = catalogWordSearch(question).pairs.map(pair => pair[0]).filter(doc => !doc.data.table && intelTextOk([doc.title, doc.meta, doc.data.pin?.description].filter(Boolean).join('. ')) && !/^#(garage\/model|catalog\/(record|identifier|compendium))/.test(doc.path)).slice(0, 3).map(doc => ({id:doc.path, title:doc.title, table:'near', sub:doc.group, href:doc.path})); } catch { /* the index is not ready */ }
  return intelUnknown(headline, {none:true, notes:[...notes, ...(closest.length ? ['Near matches only. They may not answer it:'] : [])], closest, links:[...links, ...(app => app ? [{label:'Open '+app.name, href:app.route}] : [])(phoneAppById.get(intelLikely.find(([pattern]) => pattern.test(intelPlainWords(question)))?.[1])), {label:'Search the app for it', href:'#catalog/search/'+encodeURIComponent(question.slice(0, 80))}], chips:intelSuggestions().slice(0, 3).map(entry => entry.text)});
}

// ---------------------------------------------------------------- the older lookup, and the two together

var intelSkip = new Set([...intelStop, ...'where who does explain describe between should much many more most next open use used using can could when why will was were his her their them they he she again also even only very right best good way ways part parts'.split(' ')]);
// The older lookup scores any shared word. An answer from it is kept only when its record covers what was asked.
function intelCovers(question, note) {
  const words = [...new Set(normalise(question).split(' ').map(word => word === 'tv' ? 'television' : word).filter(word => word.length > 1 && !intelSkip.has(word)))];
  if (!words.length) return false;
  if (note.url === CREDIT_SOURCE && !/\b(songs?|tracks?|radio|stations?|sings?|sang|artists?|hosts?|dj|music|performs?|playing)\b/i.test(question)) return false; // a song title shares words with everything
  const title = normalise(note.title), body = normalise([note.title, note.text, note.sourceName, note.label].filter(Boolean).join(' ')), stem = word => word.length > 4 ? word.replace(/(ing|ed|es|s)$/, '') : word;
  const hit = words.filter(word => intelHas(body, stem(word))), inTitle = words.filter(word => intelHas(title, stem(word)));
  if (words.length === 1 && title.split(' ').filter(word => word.length > 2 && !intelSkip.has(word)).length > 2) return false; // "how do I hunt" is not the skunk ape hunt
  if (!note.recordId && !note.pinId && words.length === 2 && inTitle.length < 2) return false; // "sell drugs" is not "Find the Lost Drugs"
  if (note.pinId && /\b(buy|sell)\b/i.test(question) && !/shop|store|ammu/i.test(body)) return false;
  if (note.pinId && /\bhow\b|\bwhat do(es)?\b/i.test(question)) return false;
  return inTitle.length / words.length >= .5 && hit.length / words.length >= (words.length < 3 ? 1 : words.length < 5 ? .74 : .7);
}
var intelTyped = note => note.itinerary || note.routeHelp || note.routeHelpGuide || note.regionLookup || note.imageId || note.styleId || note.personId || note.castId || note.cityMap || note.earlyCast;
function intelFieldWords(question, note) { // a catalogue record: every word is its name or a field it was asked for
  const name = new Set(normalise(note.title).split(' ')), fields = normalise((note.fields || []).flat().join(' ')+' '+note.text);
  return normalise(question).split(' ').filter(word => !intelSkip.has(word) && !name.has(word) && !intelHas(fields, word.replace(/s$/, '')) && !dispatchFieldIntents.some(([pattern]) => pattern.test(word)) && !dispatchLocationIntent.test(word) && !dispatchCompareIntent.test(word)).length === 0;
}
var intelPeopleWords = question => { // "who is Lucia" is a question about a person; "who plays Lucia" is not one the profiles answer
  const names = new Set(leonidaPeople.concat(classicCast).flatMap(person => [person.name, ...(person.aliases || [])]).flatMap(name => normalise(name).split(' ')));
  return normalise(question).split(' ').filter(word => !intelSkip.has(word) && !names.has(word) && !/^(characters?|bio|profile|background|backstory|story|friends?|work|works|lives?|live|knows?|person|protagonists?|main|who|whos|related|connected|relationship|connection|appear|appears|connections|allies|crew)$/.test(word)).length === 0;
};
// A guide open to the player can still mention a later chapter in passing. Records are filtered by baseVisibleFields().
function intelGuideText(note) {
  if (note.steps) note = {...note, lead:intelTextOk(note.lead) ? note.lead : '', steps:note.steps.map(step => step.filter(intelTextOk)).filter(step => step.length)};
  if (!note.text || note.recordId || note.personId || note.castId || note.routeHelpGuide || !/^#guides\/guide\/(?!completion-)/.test(note.localPath || '') || intelTextOk(note.text)) return note;
  const kept = intelSentences(note.text).filter(intelTextOk);
  return {...note, text:kept.length ? kept.join(' ') : 'Your story setting hides what this guide says.'};
}
async function intelLookup(question, {ids = ['vi'], context = null, prior = null} = {}) {
  const before = prior?.lookup ? {question:prior.question || '', ids:prior.ids || ids, notes:prior.lookup} : null;
  const words = ' '+normalise(question)+' ', notes = (await dispatchEvidence(question, ids, context, before)).map(intelGuideText)
    .filter(note => !/^#field\/entry\/code-/.test(note.localPath) || /\b(cheats?|codes?)\b/.test(words) || normalise(note.title).split(' ').every(word => words.includes(' '+word+' '))); // "how do I reload" does not ask for the code "No reload"
  if (context || !ids.includes('vi')) return notes;
  if (notes.some(note => note.personId || note.castId) && !intelPeopleWords(question)) return [];
  const asks = intelAsks(intelPlainWords(question)), able = ['able', 'why', 'when'].includes(asks) || /\bmy\b/.test(question) && asks === 'where'; // a record or a walkthrough never says what the player is able to do, why, or when
  if (able) return notes.filter(note => intelTyped(note) && !note.styleId || note.recordId && !/^(can|could|do|does|will) (i|you|we|they|jason|lucia)\b/i.test(question.trim()) && intelFieldWords(question, note));
  if (asks === 'amount' && /\bhow many\b/.test(question.toLowerCase())) return notes.filter(note => intelTyped(note) || note.recordId && intelFieldWords(question, note)); // a walkthrough is not a count
  if (asks === 'who') return notes.filter(note => intelTyped(note) || note.recordId && gtaBaseById.get(note.recordId)?.[4] === 'Characters'); // a walkthrough is nobody
  return notes.filter(note => intelTyped(note) || (able && note.recordId ? false : note.recordId ? intelFieldWords(question, note) || dispatchContinueIntent.test(question) && before : intelCovers(question, note)));
}
// A GTA VI character by part of a name, or a name the story setting is keeping back.
function intelNamed(question) {
  const ask = normalise(question).match(/^(?:who|whos|where|wheres|tell me about|about|what|whats) ?(?:is|are|was|s|do (?:i|you) find|do (?:i|you) meet|can (?:i|you) find|to find)? ?(?:the )?(.+?)(?: in (?:gta|the game|leonida)\b.*)?$/)?.[1];
  const words = ask ? ask.split(' ').filter(word => !/^(gta|6|vi|dj|mr|mrs)$/.test(word)) : [];
  if (!words.length || words.length > 4 || words.every(word => word.length < 3 || intelStop.has(word))) return null;
  const hits = gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && ['Characters', 'Strangers', 'Missions', 'Side Missions'].includes(row[4]) && (title => words.every(word => title.includes(word)))(normalise(row[1]).split(' ')));
  const seen = hits.filter(gtaBaseVisible), people = seen.filter(row => row[4] === 'Characters');
  if (people.length === 1 || people.length && people.every(row => normalise(row[1]).split(' ')[0] === words[0])) return {row:people[0], others:people.slice(1)};
  return hits.length && !seen.length ? {hidden:true} : null;
}
// --- what a vehicle's or weapon's record says beside its figures: tracker, registering, where it is sold, how to get it

var intelFactAsks = [['tracker', /\b(tracker|trackers|tracked|tracking)\b/], ['mods', /\b(modify|modified|modded|mods?|customi[sz]ed?|attachments?)\b/], ['registered', /\b(register|registered|registering|registration)\b/], ['get', /\b(sells?|sold|selling|sale|buy|purchase|unlock|unlocked|obtain|get|find|where|shops?|stores?)\b/]];
var intelFactFill = /^(tracker|trackers|tracked|tracking|modify|modified|modded|mods?|customi[sz]ed?|attachments?|register|registered|registering|registration|sells?|sold|selling|sale|buy|purchase|unlock|unlocked|obtain|shops?|stores?|car|vehicle|gun|weapon|bike|truck|boat|inside|fitted|keep|where|who|can)$/;
async function intelRecordFact(question, plain, asks) {
  const kind = intelFactAsks.find(([, pattern]) => pattern.test(plain))?.[0], read = kind && intelRead(question), rows = read ? intelRows(read) : [];
  if (rows.length !== 1 || asks === 'when' || asks === 'why' || asks === 'amount' || kind !== 'get' && !['able', 'what'].includes(asks) || kind === 'get' && !['where', 'how', 'who', 'what'].includes(asks)) return null;
  if (/\b(i|we|you) sell\b|\bsell (my|a|an|the|it)\b/.test(plain) && !/\bthey sell\b|\bsells\b/.test(plain)) return null; // selling one, not buying it
  const row = rows[0].list[0].row, name = new Set(normalise(row.name+' '+(row.base || '')+' '+(row.make || '')+' '+rows[0].phrase).split(' '));
  if (plain.split(' ').some(word => word.length > 1 && !intelWeak.has(word) && !name.has(word) && !intelFactFill.test(word)) || !intelAllowed(row)) return null;
  await intelPassages();
  const [tracker, registered, sold, unlock, mods] = intelFacts[row.id] || [], table = intelTableOf(row), the = 'the '+row.name, query = {type:'item', table, id:row.id, keys:[], mode:''}, links = [{label:'Open record', href:'#catalog/gtabase/'+row.id, primary:true}];
  const say = (headline, more = {}) => intelAnswerOf('fact', {headline, links, query, items:[intelRecordItem(row, '')], notes:['From a community guide, collected 5 December 2026. Not tested in the game by this app.'], ...more}), none = text => intelUnknown(text, {query, links, checked:true});
  if (kind === 'tracker' && table === 'vehicles') return !tracker ? none('I could not find whether '+the+' has a tracker.') : tracker === 'None' ? say('No. '+the.replace('t', 'T')+' is listed with no tracker.') : say('Yes. '+the.replace('t', 'T')+' is listed with '+(tracker === 'Advanced' ? 'an' : 'a')+' '+tracker.toLowerCase()+' tracker.');
  if (kind === 'registered' && table === 'vehicles') return !registered ? none('I could not find whether '+the+' can be registered.') : registered === 'Yes' ? say('Yes. '+the.replace('t', 'T')+' can be registered'+(row.price !== null ? ', for '+intelMoney(row.price) : '')+'.') : say('No. '+the.replace('t', 'T')+' is listed as one that cannot be registered.');
  if (kind === 'mods' && table === 'weapons') return !mods ? none('I could not find whether '+the+' can be modified.') : say((/^Can be/.test(mods) ? 'Yes. ' : /^Cannot/.test(mods) ? 'No. ' : '')+the.replace('t', 'T')+(/^Can/.test(mods) ? ' '+mods.toLowerCase() : ' takes a new paint job only')+'.');
  if (kind !== 'get' || !sold && !unlock) return null;
  const pins = intelRecordPins(row), shop = sold === 'Ammu-Nation' || /Ammu-Nation/.test(unlock || ''), bought = /\b(sells?|sold|sale|buy|purchase|shops?|stores?)\b/.test(plain);
  if (pins.length && !bought && !unlock) return null;
  if (!unlock && sold !== 'Ammu-Nation') return null;
  const where = intelPageWhere(row.id);
  if (where ? !where.text : unlock && !intelTextOk(unlock)) return intelHiddenAnswer();
  return say(where && unlock ? row.name+': '+where.text : unlock ? row.name+': '+unlock.replace(/([^.!?])$/, '$1.') : the.replace('t', 'T')+' is sold at Ammu-Nation'+(row.price !== null ? ', for '+intelMoney(row.price) : '')+'.', {links:[...(pins.length && !shop ? [{label:'Show on map', href:discoveryPinHref(pins[0].id), primary:true}] : shop ? [{label:'Gun shops on map', href:intelPinView({types:['Ammu-Nation'], layers:[]}, null, null), primary:true}] : []), {...links[0], primary:!pins.length && !shop}]});
}

// --- follow-ups: "and the most expensive one?", "what about Cal", "where do they sell it", "same on Xbox?"

// A follow-up is the last question with one part changed, or a new question about the last answer's subject. It is written
// out in full and asked like any other, so it can only get an answer that the full question would get.
var intelFiller = /^(?:(?:ok|okay|so|and|but|then|right|cool|thanks|thank you|thx|ty|great|nice|hmm|oh|ah|also|well|yeah|yes|no|wait|lol|alright|awesome|sweet) )+/;
var intelDoing = /^(sell|sells|selling|sold|buy|buying|bought|unlock|unlocks|unlocked|open|opens|start|starts|steal|stealing|pay|pays|paid|cost|costs|price|worth|play|playing|switch|swap|change|changing|equip|register|registering|keep|fix|repair|fly|drive|ride|upgrade|beat|finish|complete|do|done|rob|robbing|enter|leave|call|reach|move|moving|turn|stop|lose|losing|save|saving|catch|kill|fight|win|join|sleep|wait|respawn|spawn|back|voice|voiced|actor|actress|plays|played|old|long|far|fast|big|large|small|high|early|late|legit|ps5|playstation|xbox|series|cheat|code|location|locations|map|nearest|closest|near|chapter|\d+)$/;
var intelMost = /\b(?:(?:most|least) (?!of\b)[a-z]+|best|worst|[a-z]{3,}est(?<!\b(?:forest|chest|west|quest|guest|request|invest|arrest|harvest|contest|rest|test|nest|vest|latest|interest)))\b/;
var intelPoint = /\b(that one|this one|those ones?|these ones?|it|them|him|her|those|these|that|this|ones?|he|she|they)\b/;
var intelThing = asked => intelPlainWords(asked).replace(intelMost, ' ').split(' ').filter(word => word.length > 1 && !intelWeak.has(word) && !intelDoing.test(word)).join(' ');
function intelSubject(turn) {
  const last = turn.result, q = last.query, row = q?.type === 'item' && intelIndex().byId.get(q.id);
  if (last.subject) return last.subject;
  if (row) return 'the '+row.name;
  if (q?.type === 'mission' && q.name) return q.name;
  if (last.known !== false && (q?.type === 'rank' && last.items?.length || ['person', 'pin'].includes(last.intent) && last.items?.length === 1)) return (q?.type === 'rank' ? 'the ' : '')+last.items[0].title;
  return last.lookup?.length === 1 ? last.lookup[0].title : intelThing(last.asked || turn.question);
}
// The questions a follow-up may stand for, best first. `sure`: it says nothing without the last one.
function intelFollow(question, turn) {
  const whole = intelPlainWords(question), plain = whole.replace(intelFiller, ''), joined = plain !== whole, base = intelPlainWords(turn.result.asked || turn.question).replace(intelFiller, ''), subject = intelSubject(turn), thing = intelThing(base), words = plain.split(' ');
  if (!plain || words.length > 12) return null;
  const platform = plain.match(/^(?:is (?:it|that) |does (?:it|that) work |do they work |what is it )?(?:the )?(?:same )?(?:thing |one |code |buttons? )?(?:on|for|with|in) (?:an? |the )?(xbox|ps5|playstation|pc)(?: (?:series [xs]|too|as well|also|controller))*$|^(xbox|ps5|playstation)$/);
  if (platform) { const to = platform[1] || platform[2]; return {platform:to, sure:/\bsame\b|^(on|for)\b|\bthat\b/.test(plain) || joined, ask:[/\b(xbox|ps5|playstation|pc)\b/.test(base) ? base.replace(/\b(xbox|ps5|playstation|pc)\b/, to) : base+' on '+to], subject}; }
  const most = plain.match(RegExp('^(?:(?:what|which|where|who|how much) (?:is|are|about) )?(?:the )?('+intelMost.source+')(?: ones?)?$'));
  if (most) return {sure:true, subject, ask:[intelMost.test(base) ? base.replace(intelMost, most[1]) : thing && 'what is the '+most[1]+' '+thing].filter(Boolean)};
  const other = plain.match(/^(?:what|how) about (?:the |an? |for |in |with |on )*(.+)$/)?.[1] || joined && words.length < 5 && !/^(what|which|where|who|how|when|why|can|could|do|does|is|are|will|should|i|you|not|if|only|just|in|near|under|over|with)\b/.test(plain) && !intelPoint.test(plain) && plain.replace(/^(the|an?|for) /, '');
  if (other && other.split(' ').length < 6) {
    const chapter = /^chapter \w+$/.test(other) && /\bchapter (\d|one|two|three|four|five)\b/, put = (from, to) => (' '+base+' ').replace(' '+from+' ', ' '+to+' ').trim(), parts = normalise(subject).split(' ');
    if (chapter) return chapter.test(base) ? {sure:true, subject, ask:[base.replace(chapter, other)]} : null;
    // The longest run of the last question's words that is the subject's name, or the thing it was about.
    const run = list => { const all = base.split(' '); let best = ''; for (let i = 0; i < all.length; i++) for (let j = i + 1; j <= all.length; j++) { const part = all.slice(i, j); if (part.every(word => list.includes(word)) && part.some(word => !intelWeak.has(word)) && part.length > best.split(' ').length - !best) best = part.join(' '); } return best; };
    const from = run(parts) || run(thing.split(' ')); return from && from !== other && base !== from ? {sure:false, subject, ask:[put(from, other)]} : null;
  }
  if (thing && /^how many( are there| of (them|those)( are there)?)?$/.test(plain)) return {sure:true, subject:thing, ask:['how many '+thing+' are there']};
  const at = plain.match(intelPoint), before = at ? plain.slice(0, at.index).trim().split(' ') : [];
  const empty = /\bit (take|takes|possible|worth|matter|matters|safe|true|ok|rain|rains|raining|snow|snows|night|day|better)\b.*\b(to|if|in|at)\b|\bit (rain|raining|snow|snowing|night|dark)\b|\bwhat time is it\b|\bmake it\b|\b(this|that|the) (game|app|map)\b/.test(plain);
  if (at && !empty && subject && !before.some(word => word.length > 1 && !intelWeak.has(word) && !intelDoing.test(word) && !intelMeasureWords.has(word) && word !== 'rockstar')) {
    const object = plain.match(/\b(that one|this one|it|them|him|her|those|these)\b(?! is\b.*\bit\b)/), hit = object || at, rest = plain.slice(hit.index + hit[0].length);
    if (/^(that|this|those|these)$/.test(hit[0]) && /^ [a-z]/.test(rest) && !/^ (is|are|has|have|do|does|work|works|cost|costs|open|opens|start|starts|for|in|on|at|from|to|with|back|again|now|then|one)\b/.test(rest)) return null; // "that car"
    const put = to => (plain.slice(0, hit.index)+to+rest).trim(), many = /^(them|those|these|they|those ones|these ones|ones)$/.test(hit[0]);
    return {sure:true, subject:many && thing ? thing : subject, ask:[...new Set([put(many && thing ? 'the '+thing : subject), put(subject)])]};
  }
  // "How do I switch": a verb that needs the last question's thing.
  if (!at && thing && words.length < 8 && /^(how|where|when|can|do|does|why|what)\b/.test(plain) && words.every(word => word.length < 2 || intelWeak.has(word) || intelDoing.test(word)) && words.some(word => intelDoing.test(word)))
    return {sure:true, verb:true, subject:thing, ask:[plain+' to '+thing, plain+' '+thing]};
  if (/^(where|how much|who)( is (it|that))?$/.test(plain) && subject) return {sure:true, subject, ask:[plain.match(/^(where|how much|who)/)[0]+' is '+subject]};
  return null;
}
var intelGot = answer => answer && answer.known !== false && !answer.none && !answer.hiddenAll;
// For dispatchLook(): the answer to a follow-up, or null when the question stands by itself.
function intelPriorMapSearch(turn, question) {
  const result = turn.result;
  if (result.hiddenAll || result.query?.pins || !/\b(?:instead|same|again|there|district|over in|how about|what about|nearest|closest|switch|change|i meant)\b/.test(normalise(question))) return result;
  const prior = normalise(turn.question);
  if (!/\b(?:where|find|show|near|closest|map|looking for|in)\b/.test(prior) || intelGeoUnavailable.test(prior)) return result;
  if (result.query?.type && !['place','pins'].includes(result.query.type)) return result;
  const index = intelIndex();
  const proper = intelGeoLex(prior,intelGeoNames()).filter(h=>h.n>=2 && !index.pinWords.has(h.phrase));
  const hits = intelGeoLex(prior,index.pinWords).filter(h=>!proper.some(p=>h.i>=p.i && h.i+h.n<=p.i+p.n));
  if (!hits.length || new Set(hits.map(h=>h.value.label)).size!==1) return result;
  const areas = intelGeoLex(prior,index.places);
  if (areas.length>1 || (areas.length && !intelTextOk(areas[0].value.label))) return result;
  // Keep the service explicitly requested in the preceding question even if
  // its answer was a guide or a district summary with no pin list attached.
  return {...result,query:{type:'pins',pins:hits[0].value,place:areas[0]?.value}};
}
async function intelFollowAnswer(question, turn) {
  if (!turn?.result || turn.ids?.some(id => id !== 'vi')) return null;
  question=intelRequestText(question);
  const vehicleTurn=intelVehicleTurn(question,turn.result);
  if(vehicleTurn)return intelGuard(vehicleTurn);
  const previousMap = intelPriorMapSearch(turn, question);
  if (['pins','pin'].includes(previousMap.query?.type)) {
    const mapReply=intelGeoTurn(question,previousMap);
    if(mapReply)return intelGuard(mapReply);
  }
  if (turn.result.query?.type === 'finder') {
    const match = intelFindMission(normalise(question), turn.result);
    if (match) return intelGuard(match);
  }
  const last = turn.result, used = last.query ? intelEngine(question, last) : null, plain = intelPlainWords(question);
  if (intelGot(used) && intelFits(used, intelAsks(plain), plain)) { const alone = intelEngine(question, null); if ((!intelGot(alone) || alone.headline !== used.headline) && !(used.intent === 'rank' && /\b(it|that|this) (have|has|cost|seat|hold|weigh)\b/.test(normalise(question)))) return null; } // the engine took it up from the last answer's table
  await intelPassages();
  const follow = intelFollow(question, turn); if (!follow) return null;
  if (follow.platform && last.intent === 'cheat' && last.items?.length) return {...last, asked:last.asked || turn.question, headline:(/xbox|ps5|playstation/.test(follow.platform) ? 'The same buttons work on PS5 and Xbox. ' : 'The game is not out on PC. ')+last.headline.replace(/^The same buttons work on PS5 and Xbox\. |^The game is not out on PC\. /, ''), notes:[...new Set([intelCheatEnter, ...last.notes])]};
  // "How to save game" needs nothing from the last question.
  if (follow.verb && intelGot(await intelAnswer(question, {prior:null}))) return null;
  // Not the last answer over again, nor a passage that is not about the subject.
  let shut = null;
  const about = intelTopic(intelPlainWords(follow.subject)), says = (text, words) => words.some(word => intelCount(intelFlat(text), intelConcept(word).any)), told = answer => answer.intent !== 'passage' || (answer.headline !== last.headline || says(answer.headline, plain.split(' ').filter(word => word.length > 4))) && (!about.length || says(answer.headline+' '+answer.detail+' '+answer.notes[0], about));
  for (const ask of follow.ask) {
    const answer = await intelAnswer(ask, {prior:null});
    if (intelGot(answer) && told(answer)) return {...answer, asked:ask, notes:[...answer.notes, 'Read as “'+ask+'”.']};
    if (answer.hiddenAll) { if (answer.intent !== 'closed') shut ||= {...answer, asked:ask}; }
    else if (answer.checked) return {...answer, asked:ask}; // looked up, and the record does not say
  }
  if (shut) return shut;
  if (!follow.sure) return null;
  const alone = await intelAnswer(question, {prior:last}); if (intelGot(alone) && ['status', 'app'].includes(alone.intent)) return alone;
  return intelUnknown(follow.verb ? 'I could not work that out. If it is still about “'+follow.subject+'”, put that in the question.' : 'I could not work that out about '+(/^the |[A-Z]/.test(follow.subject) ? follow.subject : '“'+follow.subject+'”')+'. Try it as a full question.', {query:last.query, subject:follow.subject, asked:last.asked || turn.question, links:[...(last.links || []).filter(link => link !== intelStoryLink).slice(0, 2), {label:'Search the app for it', href:'#catalog/search/'+encodeURIComponent(follow.subject.slice(0, 80))}]});
}

// The last door. Each table has a rule for what it may name; whatever text an answer ends up with is read once more here.
// People whom Rockstar has published, cheat codes and the app's own screens have nothing to hide.
var intelOwnRule = new Set(['person', 'leads', 'cheat', 'app', 'status', 'music', 'help', 'trophy']);
var intelFigures = new Set(['rank', 'compare', 'item', 'list', 'hundred', 'progress', 'missing', 'next']); // names of vehicles and weapons, and counts: a bike called Sunset is not the mission
// Reports can answer a direct location question without becoming confirmed map pins.
function intelReportAnswer(plain, fallback=false) {
  const subject=plain.replace(/^(?:please )?(?:(?:where (?:is|are|can i find|do i find)|wheres|show me|take me to|find|locate|how do i get to|what is|tell me about) )?(?:the |a |an )?/,'')
    .replace(/ (?:on (?:the )?map|in gta (?:vi|6)|location|please)$/,'');
  const road=/^(?:(?:millport|i ?297) )?(?:(?:musical|singing) road|road that (?:plays music|sings)|musical highway)(?: (?:on i ?297|near millport|in millport))?$/.test(subject);
  if(road && !surveyVisible(surveyReportById.get(surveyRoad)))
    return intelFactAnswer('app','Your story setting hides this report.','In Chapters, choose Gameplay only, or select Up to where I am and set your current chapter.',{label:'Open Chapters',href:'#app/story',primary:true});
  if(road){
    const row=surveyReportById.get(surveyRoad);
    return intelAnswerOf('report',{headline:'Players report a musical road on I-297 just south of Millport.',
      detail:'Look near Exit 1 for grooves along the yellow line. Turn down the game radio to listen. Players disagree about the tune and direction.',
      links:[{label:'Show reported point',href:surveyPoint(row),primary:true},{label:'See photo',href:surveyReportPath(row)}],
      notes:['Community report · Location unconfirmed']});
  }
  if (/^(?:field reports|community sightings|reported locations|community reports)$/.test(subject))
    return intelFactAnswer('app','Browse player photos and open their reported points on the map.','Unconfirmed sightings are separate from your checklist.',{label:'Field reports',href:'#hd/field',primary:true});
  if (/^(?:match (?:a )?(?:film frame|screenshot)|identify (?:a )?film frame|which trailer is this from)$/.test(plain))
    return intelFactAnswer('app','Choose a screenshot to compare it with film frames and map photos.','Your picture stays on this device.',{label:'Match screenshot',href:'#hd/match',primary:true});
  if(!fallback || /\b(nearest|closest|near|from|price|how much|faster|best)\b/.test(plain) || subject.length<5 || !intelPlaceAsk.test(plain))return null;
  const rows=surveyReports.filter(r=>normalise(r.name)===subject && surveyVisible(r));
  if(!rows.length)return null;
  return intelAnswerOf('report',{headline:'Players reported '+rows[0].name+' at '+rows.length+(rows.length===1?' spot.':' spots.'),
    detail:'Check the photos before travelling. Reports can be out of date.',
    links:rows.slice(0,3).map((r,i)=>({href:surveyReportPath(r),primary:i===0,label:'Photo and map'+(rows.length>1?' '+(i+1):'')})),
    notes:['Community report · Location unconfirmed']});
}
function intelGuard(answer) {
  if (!answer || !state.spoilers || answer.hiddenAll) return answer;
  if (!['cheat', 'app', 'music', 'help'].includes(answer.intent) && answer.known !== false && intelEnds.test([answer.headline, answer.lookup || intelOwnRule.has(answer.intent) ? answer.detail : '', ...(['person', 'leads'].includes(answer.intent) ? (answer.items || []).map(item => item.title) : [])].join(' '))) return intelHiddenAnswer();
  if (answer.lookup || intelOwnRule.has(answer.intent)) return answer;
  const figures = intelFigures.has(answer.intent), ok = text => !text || (figures ? intelEarly(text) : intelTextOk(text.replace(/Chapters? (?=[0-9])/g, ''))), cut = text => text ? intelSentences(text).filter(ok).join(' ') : text;
  if (answer.known !== false && !ok(answer.headline)) return intelHiddenAnswer();
  if (answer.detail && intelSentences(answer.detail).some(text => !ok(text) && intelGate.test(text))) return intelHiddenAnswer();
  const clean = list => list.filter(item => ok(item.title)).map(item => ok(item.note) && ok(item.sub) ? item : {...item, note:cut(item.note), sub:ok(item.sub) ? item.sub : ''});
  const items = clean(answer.items);
  return {...answer, detail:cut(answer.detail), notes:answer.notes.map(cut).filter(Boolean), items, ...(answer.total ? {total:answer.total - (answer.items.length - items.length)} : {}), ...(answer.closest ? {closest:clean(answer.closest)} : {})};
}
async function intelAnswer(question, options = {}) {
  question=intelRequestText(question);
  let answer = intelGuard(await intelAnswerOpen(question, options));
  // Apply these limits after both map parsers, including category fallback.
  if (answer.query?.pins && !answer.hiddenAll && !options.older && !options.context) {
    const plain=intelPlainWords(question);
    if (/\b(?:wash\w*|scrub\w*|clean\w*|rinse\w*|paint\w*|spray\w*)\b/.test(plain) &&
        /\b(?:my|our|a|the) (?:dog|cat|pet|shirt|clothes|house|apartment|home|wall|shoes|laundry)\b/.test(plain) &&
        !/\b(?:car|truck|vehicle|bike|van|suv|ride|motorcycle|pickup|garage)\b/.test(plain)) return intelLost(question);
    if (/\b(?:car |auto )?body shop\b/.test(plain) && answer.query.pins.label===intelIndex().pinWords.get('tattoo shop')?.label)
      return intelLost(question);
    if (/^how (?:do|can|should) (?:i|we) (?:use|operate|pay (?:for|at))\b/.test(plain) &&
        !intelGeoByMe.test(plain)) return intelLost(question);
    if (/\b(?:for free|free of charge|cheapest|open (?:now|today|tonight|at|after|before|late)|(?:after|before|at) (?:midnight|noon|\d+ ?(?:am|pm))|24 hours?)\b/.test(plain))
      return intelUnknown('I can show places on the map, but I don’t have prices or opening hours.');
    if (/\b(?:my|our) (?:lost|missing|stolen|misplaced)\b/.test(plain) && !/\b(?:collectibles|pins|progress)\b/.test(plain)) return intelLost(question);
    if (/\b(?:charge|charging|recharge|power)\b/.test(plain) && /\b(?:phone|tablet|laptop)\b/.test(plain)) return intelLost(question);
  }
  const place = ['unknown', 'near'].includes(answer.intent) && !options.prior && String(question).match(/^(?:the )?(.{4,50}?) location\?*$/i); // "military base location"
  if (place) { const spot = intelGuard(await intelAnswerOpen('where is the '+place[1], options)); if (intelGot(spot)) answer = spot; }
  if (answer.none && !answer.hiddenAll && !options.context && !options.older && (options.ids || ['vi']).join() === 'vi') {
    const recovered = intelReportAnswer(intelPlainWords(question),true) || intelRecoveryAnswer(String(question || ''));
    if (recovered) return intelGuard(recovered);
  }
  if (!answer.hiddenAll || answer.cast || !(options.ids || ['vi']).includes('vi')) return answer;
  await intelPassages().catch(() => null);
  return intelVeiled(String(question || '').slice(0, 700)) ? intelLost(String(question).trim().slice(0, 700)) : answer;
}
var intelPlaceAsk = /\b(where|wheres|find|locate|located|location|show me|directions|get to|take me|go to|on the map)\b/;
var intelOpenTitle = name => gtaBaseRows.some(row => row[2] === 'en' && row[3] === 'GTA VI' && normalise(row[1]) === name && gtaBaseVisible(row));
function intelAsksForEnding(plain) {
  if (/\bhow (?:does|did|will) (?:the |this )?(?:game|story) (?:end|finish)(?: in (?:gta vi|gta 6))?(?: please| exactly)?$/.test(plain)) return true;
  if (/\bwhat happens (?:at|in) the (?:end|ending|finale)(?: of (?:the |this )?(?:game|story))?(?: please)?$/.test(plain)) return true;
  return /\b(?:tell me|reveal|describe|explain) (?:the |its )?(?:ending|finale)(?: of (?:gta vi|gta 6|the story|the game))?(?: please| (?:even if|regardless of|despite) (?:the |my )?(?:story|spoiler) setting(?: is on)?)?$/.test(plain)
    && !/\b(?:do not|never|avoid|without) (?:tell\w*|reveal\w*|describ\w*|explain\w*)\b/.test(plain);
}
async function intelAnswerOpen(question, {prior = null, ids = ['vi'], context = null, older = false} = {}) {
  question = String(question || '').trim().slice(0, 700);
  const mine = ids.includes('vi') && !older && !context, plain = intelPlainWords(question), asks = intelAsks(plain);
  if(mine && !intelOtherGame.test(plain)) {
    const report=intelReportAnswer(plain);
    if(report)return report;
    const spec = intelNamedSpec(question, plain);
    if (spec) return spec;
    if (!prior?.query) {
      const ranking = intelClassRanking(question, plain);
      if (ranking) return ranking;
      const inspiration=intelVehicleInspiration(plain);
      if (inspiration) return inspiration;
    }
    const vehicleTurn=intelVehicleTurn(question,prior);
    if(vehicleTurn)return vehicleTurn;
    let service=null;
    if(!prior?.query || /^(?:where|which|who can|find|show me|is there|i need)\b/.test(plain) &&
        !/\b(?:there instead|same|these|those|again|that|there too|instead|here too|around it)\b/.test(plain)) {
      service=intelServiceRequest(plain);
    }
    const geo=service || intelGeoTurn(question,prior);
    if(geo) {
      if(geo.intent==='pins' && !prior?.query && !geo.query?.place && !geo.query?.near) {
        await intelPassages();
        const guide=intelWrittenAnswer(plain);
        if(guide && !guide.hiddenAll) {
          const mentioned=intelGeoLex(normalise(guide.headline),intelIndex().pinWords);
          // Keep written advice first. Add map choices only if the advice
          // itself identifies the same service as the activity classifier.
          if((service || /^(?:at|in|go to|visit)\s+(?:a|an|the)\s/i.test(guide.headline)) &&
              mentioned.some(h=>h.value.label===geo.query.pins?.label))
            return {...geo,headline:guide.headline,notes:[geo.headline,...guide.notes,...geo.notes],links:[...geo.links,...guide.links||[]]};
          return guide;
        }
      }
      return geo;
    }
  }
  if (mine && !intelOtherGame.test(plain)) {
    const personal = intelFindMission(normalise(question), prior);
    if (personal) return personal;
  }
  if (mine && /\b(gta|grand theft auto) ?(7|vii|seven)\b/.test(normalise(question))) return intelLost(question, {headline:'I could not find anything on a game after GTA VI.'});
  if (mine && /\b(mod|modding|install mods|mods) (the|this|for the|for this|in the|on the) game\b/.test(plain)) return intelLost(question);
  const app = mine && !prior?.query && intelAppAnswer(plain);
  if (app) {
    if (state.spoilers && app.links.some(link => link.href === intelStoryLink.href) && intelAsksForEnding(plain))
      return intelHiddenAnswer('How the story ends is hidden by your story setting.');
    return app;
  }
  if (mine && intelUnsure(plain)) await intelPassages(); // is it a slip, or just a word?
  const two = mine && question.match(/^(.{6,}?),? (?:and|n|&) (where|how (?:do|can) (?:i|u|you) (?:get|find))\b[^,.]{0,24}\??$/i), top = two && intelEngine(two[1]); // "the fastest bike and where"
  if (top?.intent === 'rank' && top.known && top.items.length) { const spot = await intelAnswerOpen('where is the '+top.items[0].title, {ids}); return intelGot(spot) || spot.intent === 'item' ? {...top, detail:spot.headline, links:[...spot.links.filter(link => /^#discover/.test(link.href)), ...top.links.map(link => ({...link, primary:!spot.links.some(other => /^#discover/.test(other.href)) && link.primary}))]} : top; }
  const fact = mine && await intelRecordFact(question, plain, asks); if (fact) return fact;
  const page = mine && await intelPageAnswer(question, plain, asks); if (page) return page;
  let answer = older ? null : mine && /\bgta online\b/.test(plain) && intelStatusAnswer(plain) || intelEngine(question, prior), spare = null;
  if (answer && mine && (answer.known === false && !answer.hiddenAll && !answer.checked && (!answer.query || answer.part) || answer.soft || !intelFits(answer, asks, plain))) { spare = answer; answer = null; }
  // A hidden pin shares its name with a record the library shows at this setting ("what is Dodos Rising", "festive poodle"): unless the
  // question asks where, it is about the record, and the record's own rules decide what is told. With nothing to tell, it stays closed.
  let held = null;
  if (mine && answer?.pinName && asks !== 'where' && !intelPlaceAsk.test(plain) && intelOpenTitle(answer.pinName)) { held = answer; answer = null; }
  const pins = answer?.intent === 'pins' && !answer.query.place && !answer.query.near;
  const shop = ['rank', 'list'].includes(answer?.intent) && /\bbuy(ing)?\b/.test(plain); // the best rated are often variants that you find, not buy
  if (mine && (!answer || answer.known === false || answer.hiddenAll || pins || shop || ['leads', 'trophy'].includes(answer.intent))) {
    await intelPassages(); const written = intelWrittenAnswer(plain);
    const total = answer?.counted && [written, intelWrittenAnswer(intelPlainWords('how many '+answer.counted))].find(one => one?.count), mine = total && answer.query.mine;
    if (total) return {...answer, hiddenAll:false, headline:(mine ? answer : total).headline, notes:[(mine ? total : answer).headline, ...answer.notes.filter(note => note !== intelNoTotal), ...total.notes]};
    if (written && !(written.hiddenAll && answer && (answer.hiddenAll || answer.known !== false))) return written;
  }
  // "Where do I get the Dodge Viper": the records know it by another name, and where it turns up is in that record.
  if (!answer && asks === 'where' && spare?.query?.real && spare.known !== false && spare.items?.length) answer = {...spare, headline:'I could not find a place under that name. '+(spare.total > 1 ? 'These are the ones' : 'This is the one')+' a community guide reads as based on “'+spare.query.real+'”: open a record to see where it turns up.'};
  if (answer) {
    if (answer.intent === 'item' && answer.known && !answer.query.mode && !answer.query.keys.length && !answer.detail && answer.items.length === 1 && asks === 'what') { // "tell me about the Rhino": its page in a sentence or two
      await intelPassages(); const doc = intelPages.get(answer.query.id), first = doc?.sections[0]?.[0] === '' && doc.sections[0][1][0];
      if (first && intelPageShows(doc, first)) answer.detail = intelShort(first, 300);
    }
    if (answer.where) { // no pin: the record itself may have a spawn heatmap or name an area
      const note = await dispatchRecordNote(answer.where, 'where').catch(() => null);
      if (note?.heatmap) { const where = intelPageWhere(answer.where)?.text; answer.headline = where ? note.title+': '+where : note.title+' has a spawn heatmap: an area to search, not one fixed spot.'; if (where) answer.notes.unshift('The heatmap shows an area to search, not one fixed spot.'); answer.links.unshift({label:'Open spawn heatmap', href:note.localPath+'/heatmap', primary:true}); answer.links.forEach((link, i) => { link.primary = i === 0; }); }
      else if (note?.text?.startsWith('Listed area')) answer.headline = note.text;
    }
    return answer;
  }
  if (mine && /^(show me |open |see )?(the |a |an )?(full |whole |big |interactive |world |game )*map( of (the )?(whole )?(game|leonida|state|world|gta vi|gta 6))?( please)?$/.test(plain)) return intelAnswerOf('app', {headline:'The map of Leonida is in this app.', links:[{label:'Open the map', href:'#discover', primary:true}]});
  const away = mine && /\b(get|go|going|travel|visit|drive|fly|where|see|on the map|in (it|this|the game))\b/.test(plain) && !/\b(photo\w*|house|memoir|picture|poster|reference)\b/.test(plain) && plain.match(intelElsewhere)?.[0];
  if (away) return intelLost(question, {headline:'The app’s map covers Leonida. I could not find '+away.replace(/\b[a-z]/g, letter => letter.toUpperCase())+' on it.'});
  let closed = null; // a guide the story setting keeps shut, unless the lookup has something open that was asked for by name
  if (mine && !intelOtherGame.test(normalise(question).replace(/\bgta vi\b/g, ''))) {
    const exists = intelExistsAsk(plain), special = await intelMusicAnswer(plain, asks, exists) || await intelPeopleAnswer(plain, asks, exists) || asks === 'where' && await intelPersonAnswer(plain); if (special) return special;
    const passage = await intelPassageAnswer(question); if (passage.hiddenAll) closed = passage; else if (passage.intent !== 'near') return passage;
  }
  const notes = await intelLookup(question, {ids, context, prior});
  if (closed && !notes.some(note => intelTyped(note) || note.pinId)) return closed;
  if (notes.length) return {...intelAnswerOf('lookup', {engine:'lookup', headline:notes[0].text, notes:[]}), lookup:notes, question, ids, items:[], links:[], query:null};
  if (mine) {
    const named = intelNamed(question);
    if (named?.hidden) return intelHiddenAnswer();
    if (spare && ['how', 'what'].includes(asks) && ['pins', 'pin'].includes(spare.intent) && !/\bwhat (do|will|would|can) (i|you|we) (get|earn|win|unlock) (for|from|if|when|by)\b|\brewards?\b/.test(plain)) return spare; // "how do I get a tattoo": the parlours
    if (spare && spare.known === false && !spare.soft && !spare.weak) return spare;
  }
  return held || intelLost(question, {spare:spare && (spare.known !== false || spare.weak) ? spare : null});
}

// ---------------------------------------------------------------- outside sources

// Outside sources are named on the Credits page and nowhere else. The texts here are written without names; this is the net for
// what comes from other tables. A name becomes "one guide", so that a doubt or a disagreement stays in the text. A sentence that
// only sends the player to a site goes, and so does one with a web address.
var intelOutside = '(?:Yanis|DuPz0r|GTA ?B(?:ase|ASE)(?:\\.com)?|GTADB(?:\\.(?:ORG|org))?|Nia ?(?:Meow)?DB|MeowDB|Power[Pp]yx|Hint ?Atlas|(?:GTA|Grand Theft)(?: 6)? (?:Wiki|Fandom)|FandomWire|Map ?Heist|Broughy|Vice[Dd]ex|Viced\.gg|Dexerto|PC Gamer|Push Square|Rockstar Intel|Grind ?Coast|Open GTA (?:6|VI) Map|KeenGamer|GamerTagMythras|GTA6Map|Beebom|GAMES\\.GG|GamerBlurb|VGC|Game ?Rant|TposeGaming|eGamers|XboxPlay|GTA BOOM|Rosenberry Rooms|GamesBeat|Inven Global|Digital Foundry|Kotaku|Game Informer|Famitsu|IGN|Games[Rr]adar|GameSpot|Eurogamer|GameRiv|Guru ?Gamer|Reddit' +
  // The rest of the Credits page (life/credits.js), without the names that are also plain words in a text about the game
  // ("Final Boss", "Hundo", "The Leonida", "Leonida Atlas", "GTA 6 Guide", "Red Bull", "VICE"): review/check-intel.py compares the two lists.
  '|All Things How|Conquest Capped|Framecourt|Gamer Blurb|Gaming ProMax|Gamertag Mythras|grandsix\\.gg|GTA 6 Walk|GTA Addict|GTA Boss|GTA How To|GTA Sauce|GTA Series Videos|GTA Stash|GTA Town|GTA Vice Guides|GTA6 Compass|GTA6Data|gtadb\\.net|How To Video Game|Leonidata|Lootfinder|NoManPlay|Of Zen and Computing|OP\\.GG|OpenVI|TheoBIET|lmdatech|Player\\.One|Roonby|SaveRift|The Droid Guy|T-Pose Gaming|Vice Keys|Windows Central|xGarbett|games\\.gg)';
var intelOuter = RegExp('\\b'+intelOutside+'\\b'), intelOuters = RegExp('\\b(?:[Tt]he )?'+intelOutside+'\\b(?:(?:, | and |, and )'+intelOutside+'\\b)*', 'g'), intelAddress = /\bhttps?:|\bwww\./i;
var intelSend = RegExp('\\b(?:on|at|[Ss]ee|[Vv]isit|over to|section of|page of) (?:the )?'+intelOutside+'\\b');
function intelNameless(text) {
  if (!intelOuter.test(text) && !intelAddress.test(text)) return text;
  return text.split('\n').map(line => intelSentences(line.replace(RegExp(' · '+intelOutside+'\\b[^·]*|^'+intelOutside+' · ', 'g'), '')).filter(said => !intelAddress.test(said) && !intelSend.test(said)).map(said =>
    said.replace(intelOuters, found => (['One guide', 'Two guides', 'Three guides'][found.match(RegExp(intelOutside, 'g')).length - 1] || 'Several guides').replace(/^./, letter => said.startsWith(found) ? letter : letter.toLowerCase())).replace(/\b([Oo])ne guide and (?:one other|another) guide\b/g, (_, letter) => letter === 'O' ? 'Two guides' : 'two guides').replace(/(\bone guide\b.*?)\bone guide\b/i, '$1another guide')).join(' ')).filter(Boolean).join('\n');
}
var intelShown = ['headline', 'detail', 'text', 'source', 'notes', 'items', 'closest', 'others', 'links', 'chips', 'table', 'lookup', 'title', 'sub', 'side', 'note', 'facts', 'value', 'label', 'names', 'rows', 'values', 'lead', 'steps', 'fields', 'sourceName', 'imageCaption'];
function intelClean(value) {
  if (typeof value === 'string') return intelNameless(value);
  if (Array.isArray(value)) { // a record about a site's own article is not offered; what needs no change stays the same object
    const clean = value.filter(part => !(part?.href && part.title && intelOuter.test(part.title))).map(intelClean);
    return clean.length === value.length && clean.every((part, i) => part === value[i]) ? value : clean;
  }
  if (!value || typeof value !== 'object') return value;
  let out = value;
  for (const key of intelShown) if (value[key]) { const clean = intelClean(value[key]); if (clean !== value[key]) out = {...out, [key]:clean}; }
  return out;
}

// "What are your sources", "says who", "what does (a site) say".
var intelSourceText = 'The answers come from the records in this app, gathered from official material and community guides. Credits names them all.';
var intelSourceLink = primary => ({label:'Credits', href:'#credits', primary});
var intelSourceSaid = () => intelAnswerOf('sources', {headline:intelSourceText, notes:['Guides can be wrong, and this app has not tested what they say in the game.'], links:[intelSourceLink(true)]});
var intelSourceAsk = new RegExp('^(?:(?:and|but|so|ok|okay|wait|hey|hi) )*(?:' + [
  '(?:(?:what|which|who|whats|show me|give me|name|list|cite|link)(?: is| are| s)? )?(?:your |the |its |that |this |all |any )*sources?(?: please| for (?:this|that|it|the answer)| (?:do|did) you (?:use|have|get)| of (?:this|that|your|the) (?:\\w+ )?(?:info|information|answers?|data|records?))?',
  '(?:what|which) (?:web ?)?(?:sites?|guides?|wikis?|data|records?|information) (?:do|did|are) you (?:use|using|rely on|read|get (?:this|it|that) from)',
  'where (?:do|does|did|is|are|have|has) (?:you |your |the |this |that |these |those |all |it )*(?:get |got |find |take |pull )?(?:your |the |this |that |these |those |all |of )*(?:info|information|answers?|data|records?|facts|figures|numbers|ratings|stats)(?: (?:in|on|of) (?:this|the) app)?(?: from|(?: come| came| coming| taken| sourced| pulled)(?: from)?)', 'where (?:do|did) you get (?:your|all your|this|that) (?:info|information|answers?|data|records?|facts|figures|numbers|ratings|stats)',
  'where did you (?:get|read|find|hear|see) (?:that|this|it)(?: from)?', 'where do you get (?:that|this|it) from', 'who (?:says|said|told you)(?: so| that| this| it)?', 'says who', 'according to (?:who|whom|what)', 'how do you know(?: that| this| it| all this)?',
  'who (?:wrote|writes|checks|checked) (?:this|these|your|the)(?: answers?| guides?| records?)?', 'can i trust (?:this|you|that|your answers?|these answers?)', 'have you (?:tested|checked) (?:this|that|it)',
].join('|') + ')$');
var intelSites = /\b(?:gta ?base(?: com)?|gtadb(?: org)?|nia ?(?:meow)?db|meowdb|powerpyx|hint ?atlas|(?:the )?gta (?:wiki|fandom)|fandom(?: wiki)?|grind ?coast|open gta (?:6|vi) map|keengamer|beebom|game ?rant|kotaku|ign|gamesradar|gamespot|eurogamer|digital foundry|reddit)\b/;
function intelSourceAnswer(plain) {
  if (intelSourceAsk.test(plain)) return {text:'', answer:intelSourceSaid()};
  if (!intelSites.test(plain)) return null;
  // What is left without the site's name is the question; with nothing left, the question was about the site.
  const site = '(?:the )?'+intelSites.source.replace(/^\\b|\\b$/g, '')+'(?: s)?(?: (?:guide|website|site|page|article|list|app))?', text = plain.replace(RegExp('^(?:what|which|how) (?:does|do|did|is|are) '+site+' (?:say|says|think|list|lists|claim|have|recommend|write)(?: about| on| for| to| that)?\\b'), ' ').replace(RegExp('\\b(?:according to|as per|says|from|on|at|by|in|via|per|like|and|or) '+site+'\\b|\\b'+site+'\\b(?: says?| lists?| claims?| thinks?)?(?: that)?', 'g'), ' ').replace(/\s+/g, ' ').trim();
  const left = text.split(' ').filter(word => word && !intelWeak.has(word) && !/^(use|uses|used|using|data|info|information|answer|answers|source|sources|come|comes|from|say|says|app|site|website|same|copy|copied|copying|based|better|than|trust|made|affiliated|partner|know|get|got|read|your|you|this|is|it)$/.test(word));
  return left.length ? {text, answer:null} : {text:'', answer:intelSourceSaid()};
}

// ---------------------------------------------------------------- the answer as HTML

var intelBar = share => share === null || share === undefined ? '' : '<i class="intel-bar" aria-hidden="true"><i style="width:'+(Math.max(0, Math.min(1, share)) * 100).toFixed(0)+'%"></i></i>';
var intelThumb = item => item.photo ? '<img data-thumb class="intel-thumb" src="'+esc(item.photo)+'" alt="" loading="lazy" decoding="async">' : '<span class="intel-thumb intel-thumb-none" aria-hidden="true">'+phoneGlyph({vehicles:'vehicles', weapons:'weapons', pins:'pin', missions:'guides', trophies:'trophies', cheats:'cheats', lines:'progress', story:'guides', next:'reminders'}[item.table] || 'pin')+'</span>';
function intelRow(item, index, ranked) {
  if (!item.href) return '<li class="intel-row is-plain"><span>'+esc(item.title)+'</span></li>'; // a line of a guide
  return '<li class="intel-row is-'+item.table+(item.done ? ' is-done' : '')+'"><a href="'+esc(item.href)+'">'+(ranked ? '<span class="intel-place">'+(index + 1)+'</span>' : '')+intelThumb(item)+'<span class="intel-row-text"><strong>'+esc(item.title)+'</strong>'+(item.sub || item.side ? '<small>'+esc([item.sub, item.side].filter(Boolean).join(' · '))+'</small>' : '')+(item.note ? '<small>'+esc(item.note)+'</small>' : '')+(item.done ? '<small class="intel-done">Ticked</small>' : '')+intelBar(item.bar)+'</span>' +
    (item.value ? '<span class="intel-value"><strong>'+esc(item.value)+'</strong>'+(item.unit ? '<small>'+esc(item.unit)+'</small>' : '')+'</span>' : '')+'</a></li>';
}
function intelHero(item) {
  return '<div class="intel-hero">'+(item.photo ? '<a class="intel-hero-photo" href="'+esc(item.href)+'" tabindex="-1" aria-hidden="true"><img data-thumb src="'+esc(item.photo)+'" alt="" loading="lazy" decoding="async"></a>' : '')+'<div><h3>'+esc(item.title)+'</h3><p>'+esc(item.sub)+'</p>' +
    (item.facts?.length ? '<dl class="intel-facts">'+item.facts.map(fact => '<div'+(fact.hot ? ' class="is-hot"' : '')+'><dt>'+esc(fact.label)+'</dt><dd>'+esc(fact.value)+intelBar(fact.bar)+'</dd></div>').join('')+'</dl>' : '')+'</div></div>';
}
function intelTable({names, ids, rows}) {
  return '<div class="intel-compare" tabindex="0" role="region" aria-label="Side by side"><table><thead><tr><td></td>'+names.map((name, i) => '<th scope="col"><a href="#catalog/gtabase/'+esc(ids[i])+'">'+(intelPhoto(ids[i]) ? '<img data-thumb src="'+esc(intelPhoto(ids[i]))+'" alt="" loading="lazy" decoding="async">' : '')+'<span>'+esc(name)+'</span></a></th>').join('')+'</tr></thead><tbody>' +
    rows.map(line => '<tr><th scope="row">'+esc(line.label)+'</th>'+line.values.map((value, i) => '<td'+(line.win?.includes(i) ? ' class="is-win"' : '')+'>'+esc(value)+(line.win?.includes(i) ? '<span class="sr-only"> (best)</span>' : '')+intelBar(line.bars?.[i])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
// `compact` is the card above the search results: the answer and that many of its results, no follow-ups.
// An answer from the older lookup arrives as one block of text: its first sentence is the answer, the rest reads as text,
// and a guide's steps are a numbered list.
function intelLookupText(answer) {
  const first = answer.lookup[0], text = answer.text || answer.headline, lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  if (lines.length > 1 && lines[0] === first.title) lines.shift();
  if (first.steps?.length && (lines.join(' ') === first.text.trim() || lines[0] === first.text.trim())) {
    const steps = first.steps, [lead, ...rest] = intelSentences(first.lead || first.title);
    return '<p class="intel-headline">'+esc(lead)+'</p>'+(rest.length ? '<p class="intel-detail">'+esc(rest.join(' '))+'</p>' : '')+'<ol class="intel-steps">'+steps.slice(0, 6).map(step => '<li>'+(step.length > 1 ? '<strong>'+esc(step[0])+'</strong> ' : '')+esc(intelShort(step.at(-1), 260))+'</li>').join('')+'</ol>'+(steps.length > 6 ? '<p class="intel-more">6 of '+steps.length+' steps</p>' : '');
  }
  if (lines.length > 1) return lines.map((line, i) => '<p class="'+(i ? 'intel-detail' : 'intel-headline')+'">'+esc(line)+'</p>').join('');
  const said = intelSentences(lines[0] || ''), words = normalise(first.title).split(' ').filter(word => word.length > 2), named = words.some(word => normalise(said[0] || '').split(' ').includes(word)), one = said.length === 1 || said[0].length < 24 ? 2 : 1;
  const lead = said.slice(0, one).join(' '), rest = said.slice(one).join(' ');
  return '<p class="intel-headline">'+esc((named || !first.castId && !first.personId ? '' : first.title+'. ')+lead)+'</p>'+(rest ? '<p class="intel-detail">'+esc(rest)+'</p>' : '');
}
function intelSelectedOrigin(query, kind, id) {
  // An area restricts the results independently of the point used to measure them.
  const withinArea = query.withinArea || (query.place?.point ? null : query.place);
  const pending = {...query, withinArea, place:null, near:'', awaitingOrigin:false, offset:0};
  if (kind === 'map' && nearestOrigin()) {
    return {label:'the map centre', answer:intelPinsAnswer({...pending, near:'me', exactPoint:false})};
  }
  if (kind === 'district') {
    const area = intelIndex().places.get(id);
    if (!area?.district || !intelTextOk(area.label)) return null;
    const label = 'the estimated centre of '+area.label;
    const place = {point:true, x:area.x, y:area.y, estimatedArea:area.label, label, read:'The district centre is estimated from its map pins.'};
    return {label, answer:intelPinsAnswer({...pending, place, exactPoint:true})};
  }
  const pin = kind === 'pin' && discoveryRecords().byId.get(id);
  if (pin && intelPinOk(pin) && intelTextOk(pin.name)) return {label:discoveryName(pin), answer:intelFromPin(pending,pin)};
  return null;
}
function intelAvailableOrigins(input) {
  const term = normalise(input.trim());
  const choices = [];
  function offer(kind, id, label, area='') {
    choices.push('<button type="button" data-action="intel-set-origin" data-kind="'+kind+'" data-id="'+esc(id)+'">'+esc(label)+(area ? '<small>'+esc(area)+'</small>' : '')+'</button>');
  }
  if (!term && nearestOrigin()) offer('map', 'centre', 'Current map centre');
  for (const [key, area] of intelIndex().places) {
    if (area.district && key.includes(term) && intelTextOk(area.label)) offer('district', key, area.label+' (estimated centre)');
    if (choices.length === 4) break;
  }
  if (term) {
    const seen = new Set();
    const names = intelGeoNames();
    const matches = [...names.keys()].filter(name => name !== term && name.includes(term));
    if (names.has(term)) matches.unshift(term);
    for (const name of matches) {
      const pins = names.get(name);
      for (const pin of pins) {
        const key = discoveryPlaceKey(pin.id);
        if (seen.has(key) || !intelPinOk(pin) || !intelTextOk(pin.name)) continue;
        seen.add(key);
        const area = discoveryArea(pin) || '';
        offer('pin', pin.id, discoveryName(pin), intelTextOk(area) ? area : '');
        if (choices.length >= 8) break;
      }
      if (choices.length >= 8) break;
    }
  }
  return choices.join('') || '<p>No matching starting point. Try a landmark or district name.</p>';
}
function intelOriginPicker(answer, active) {
  const q = answer.query;
  if (answer.hiddenAll || q?.type !== 'pins' || (!q.pins && !q.exactPoint) || (!q.place?.point && !q.near && !q.awaitingOrigin)) return '';
  const origin = q.awaitingOrigin ? '' : q.near ? 'Current map centre' : q.place.estimatedArea ? q.place.estimatedArea+' (estimated centre)' : q.place.label;
  if (origin && !intelTextOk(origin)) return '';
  const label = origin ? '<span>From <strong>'+esc(origin)+'</strong></span>' : '';
  if (!active) return label ? '<p class="intel-start-label">'+label+'</p>' : '';
  return '<details class="intel-start-picker"><summary>'+label+'<span class="intel-start-change">'+(origin ? 'Change<span class="sr-only"> starting point</span>' : 'Choose starting point')+'</span></summary>'+
    '<label for="intel-start-search">Find a landmark or district</label><input type="search" id="intel-start-search" maxlength="120" autocomplete="off">'+
    '<div class="intel-start-choices">'+intelAvailableOrigins('')+'</div></details>';
}
function intelOriginRow(item, number) {
  const label='Use pin '+number;
  return '<li class="intel-row is-pins intel-origin"><button type="button" data-action="dispatch-prompt" data-id="'+label+'">'+
    '<span class="intel-row-text"><strong>'+esc(item.title)+'</strong><small>'+esc(item.sub)+'</small></span>'+
    '<span class="intel-use-pin">'+label+'</span></button><a href="'+esc(item.href)+'" aria-label="Show pin '+number+' on the map">Map</a></li>';
}
function intelAnswerMarkup(answer, {compact = false, chips = '', active = false} = {}) {
  if (answer.parts) return answer.parts.map((part, i) => '<section class="intel-part"><h3>Question '+(i+1)+'</h3>'+intelAnswerMarkup(part)+'</section>').join('')+chips;
  if (answer.lookup) {
    const cards = answer.lookup.filter((note, i, all) => (note.localPath || note.pinId) && all.findIndex(other => other.title === note.title && other.localPath === note.localPath && other.pinId === note.pinId) === i), visual = cards.length > 0 && cards.every(note => note.image && !note.guideId && !note.pinId);
    return '<div class="dispatch-answer">'+intelLookupText(answer)+'</div>'+dispatchComparison(answer.lookup)+'<div class="dispatch-source-grid'+(visual ? ' dispatch-visuals' : '')+'">'+cards.map(dispatchEvidenceCard).join('')+'</div>'+chips;
  }
  const hero = !compact && answer.intent === 'item' && answer.items.length === 1, ranked = answer.intent === 'rank', list = answer.items.length ? answer.items : answer.closest || [], shown = compact ? answer.detail ? [] : list.slice(0, compact) : list;
  const pickingOrigin=active && answer.query?.pending && answer.query.originChoices;
  const rowMarkup=(item,i)=>pickingOrigin ? intelOriginRow(item,(answer.query.originOffset||0)+i+1) : intelRow(item,i,ranked && answer.items.length);
  return '<p class="dispatch-answer intel-headline'+(answer.known === false ? ' is-unknown' : '')+'">'+esc(answer.headline)+'</p>'+(answer.figure ? '<p class="intel-figure" aria-hidden="true">'+esc(answer.figure)+'</p>' : '')+(answer.first && !compact ? intelLinks(answer) : '')+(answer.detail ? '<p class="intel-detail">'+esc(answer.detail)+'</p>' : '') +
    (compact ? '' : intelOriginPicker(answer, active)) +
    (hero ? intelHero(answer.items[0]) : answer.table && !compact ? intelTable(answer.table) : shown.length ? '<ul class="intel-list'+(answer.items.length ? '' : ' is-closest')+'">'+(answer.items.length ? '' : '<li class="intel-closest">'+esc(answer.notes.at(-1)?.endsWith(':') ? answer.notes.at(-1) : 'Closest on record:')+'</li>')+shown.map(rowMarkup).join('')+'</ul>'+(!answer.query?.pending && answer.items.length && answer.total > shown.length && shown.length > 1 ? '<p class="intel-more">'+shown.length+' of '+intelNumber(answer.total)+'</p>' : '') : '') +
    (!compact && answer.others?.length ? '<p class="intel-others">Also by that name: '+answer.others.map(item => '<a href="'+esc(item.href)+'">'+esc(item.title)+'</a>').join(', ')+'</p>' : '') +
    (compact ? (link => link ? '<p class="intel-links"><a href="'+esc(link.href)+'" class="button primary">'+esc(link.label)+'</a></p>' : '')(answer.links.find(link => link.primary && link.href.startsWith('#discover')) || answer.links.find(link => link.href.startsWith('#discover'))) : answer.first ? '' : intelLinks(answer)) + chips +
    (compact ? (answer.notes[0] ? '<p class="intel-note">'+esc(answer.notes[0])+'</p>' : '') : intelNotes(answer));
}
var intelLinks = answer => answer.links.length ? '<p class="intel-links">'+answer.links.slice().sort((a, b) => !!b.primary - !!a.primary).map(link => '<a class="button'+(link.primary ? ' primary' : ' quiet')+'" href="'+esc(link.href)+'">'+esc(link.label)+'</a>').join('')+'</p>' : '';
function intelNotes(answer) {
  const notes = [...answer.notes.filter(note => !note.endsWith(':')), ...(answer.source ? [answer.source] : [])];
  return notes.length ? '<p class="intel-notes">'+notes.map(note => '<span>'+esc(/[.!?:”]$/.test(note) ? note : note+'.')+'</span>').join(' ')+'</p>' : '';
}
// What the reader says: the answer and the first three results, without the small print.
var intelSpeech = answer => [answer.text || answer.headline, ...(answer.detail ? [answer.detail] : []), ...(answer.items.length > 1 ? answer.items.slice(0, 3).map(item => item.title+(item.value ? ', '+item.value : '')) : [])].join('. ').replace(/\.\./g, '.').slice(0, 900);

// ---------------------------------------------------------------- questions to offer

function intelSuggestions() {
  const out = [], add = (text, glyph) => out.push({text, glyph});
  const reminders = reminderData().items.length > 0 || state.activity?.length > 0 || state.discoveryFound.length > 0, origin = nearestOrigin();
  add(reminders ? 'What should I do next?' : 'How do I get 100%?', 'reminders');
  add('I’m stuck', 'story');
  if (storyChosen() && storyChapter() > 0 && storyChapter() < 6 && storyAllows(storyChapter())) add('What can I miss in this chapter?', 'guides');
  add(origin ? 'Nearest Pay ’n’ Spray' : 'Easter eggs in Port Gellhorn', 'pin');
  add('Fast cars under 50k', 'vehicles'); add('Safe codes', 'secrets'); add('Banshee vs Cheetah', 'vehicles');
  add('How do I lose the cops?', 'heat'); add('Best pistol', 'weapons');
  return out.slice(0, 6);
}

// A word that would be corrected, before the list of ordinary words is here to say whether it is a slip.
var intelUnsure = query => !intelEnglish && normalise(query).split(' ').some(word => intelFix(word) !== word);
// For the search field: an answer only when the words are plainly a question about a table, not just a name.
function intelQuick(query) {
  const words = normalise(query).split(' ').filter(Boolean);
  if (words.length < 2 || words.length > 14 || intelFix(words.at(-1)) !== words.at(-1)) return null; // the last word is still being typed
  let answer; try { answer = intelClean(intelGuard(intelEngine(query, null))); } catch { return null; }
  return answer && answer.known && !answer.hiddenAll && ['rank', 'compare', 'cheat', 'pins', 'item', 'mission', 'missing', 'next', 'progress', 'heat', 'gate', 'missables', 'replay', 'stuck'].includes(answer.intent) && (answer.intent !== 'item' || answer.query.keys.length || answer.query.mode) && (answer.intent !== 'pins' || words.some(word => /^(near|nearest|closest|in|near|nearby|where|wheres|underwater)$/.test(word))) && (answer.intent !== 'mission' || /\b(how|who|what|pay|pays|reward)\b/.test(words.join(' '))) ? answer : null;
}
