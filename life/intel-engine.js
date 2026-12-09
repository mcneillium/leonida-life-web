// Intel: a question in, a structured answer out. No model, no network: it reads the words, works out what is being asked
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
  add('handling|handle|handles|cornering|corners|corner|grip|on road handling|road handling', ['road', 'handling', 0, 1]);
  add('off road|offroad|off roading|offroading|off road handling|offroad handling|dirt|in mud|mud|rough terrain|off roader|off roaders', ['dirt', null, 0, 1]);
  add('strength|durability|toughness', ['strength', 'damage', 0, 1]); add('strong|tough|durable|sturdy', ['strength', 'damage', 1, 1]);
  add('stronger|tougher', ['strength', 'damage', 2, 1]); add('strongest|toughest|most durable|sturdiest', ['strength', 'damage', 3, 1]);
  add('weak', ['strength', 'damage', 1, -1]); add('weaker', ['strength', 'damage', 2, -1]); add('weakest', ['strength', 'damage', 3, -1]);
  add('price|prices|cost|costs|priced|how much|how much is|how much are|how much does', ['price', 'price', 0, -1]);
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
  for (const row of discoveryRecords().rows) if (row.type === 'City / Town' && !places.has(normalise(row.name))) places.set(normalise(row.name), {label:row.name, x:row.x, y:row.y, point:true});
  for (const word of ['beach', 'the beach', 'beaches']) places.set(word, {...places.get('vice beach'), read:'I read “the beach” as Vice Beach.'});
  for (const [from, to] of [['gellhorn', 'port gellhorn'], ['vice', 'vice city'], ['the city', 'vice city'], ['south beach', '']]) if (to && places.has(to)) places.set(from, places.get(to));
  for (const name of ['the keys', 'leonida keys', 'the leonida keys']) places.set(name, {label:'the Leonida Keys', x:430, y:700, south:645, also:true}); // everything on the map south of the mainland
  const home = discoveryRecords().rows.find(row => row.id === 'safehouse-001');
  if (home) for (const name of ['jasons house', 'jasons place', 'the first house', 'the first safehouse', 'first house', 'starting house', 'the starting house']) places.set(name, {label:'Jason’s house', x:home.x, y:home.y, point:true, also:true});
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
  const amount = '[$£€]?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k|grand|thousand|m|mil|million)?\\b(?:\\s?(?:dollars|bucks|usd|cash))?(?!\\s?(?:seat|people|passenger))';
  const limit = (pattern, use) => { text = text.replace(RegExp('\\b'+pattern, 'g'), (all, ...found) => use(...found) === false ? all : ' '); };
  const under = '(?:under|below|less than|cheaper than|up to|max(?:imum)?(?: of)?|within|no more than|at most|not over|lower than|beneath|for less than|costing less than)', over = '(?:over|above|more than|at least|min(?:imum)?(?: of)?|starting at|higher than|greater than|upwards of|costing more than)';
  // A number with no money sign and no measure beside it is a price when it is too big for a rating.
  const take = (op, digits, unit) => {
    const value = intelAmount(digits, unit); if (!Number.isFinite(value)) return false;
    read.limits.push({op, value, big:!!unit || value > 100});
  };
  const years = (low, high) => { read.years = [Number(low), Number(high)]; return ' '; };
  text = text.replace(/\b(?:between|from) (19[3-9]\d|20[0-2]\d) (?:and|to|-) (19[3-9]\d|20[0-2]\d)\b(?! ?(?:dollars|bucks))/g, (all, low, high) => years(low, high))
    .replace(/(?:\b(?:from|in|of) (?:the )?)?(?:\b(19[3-9]|20[0-2])0|'?\b([3-9])0)'?s\b/g, (all, long, short) => years((long || '19'+short)+'0', (long || '19'+short)+'9'))
    .replace(/\b(?:from|made in|built in) (19[3-9]\d|20[0-2]\d)\b/g, (all, year) => years(year, year));
  limit('(?:between|from) '+amount+' (?:and|to|-) '+amount, (a, au, b, bu) => { take('min', a, au || (bu && intelAmount(a) < 1000 ? bu : '')); take('max', b, bu); });
  limit(under+' '+amount, (a, unit) => take('max', a, unit)); limit(over+' '+amount, (a, unit) => take('min', a, unit));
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
  else if (line) headline = 'They are level on '+intelMeasures[table][key].short+', as far as the records go.';
  else headline = !scored ? 'I could not find figures to tell them apart by.' : ahead < 0 ? 'It is even: each wins '+top+' of '+scored+' figures.' : rows[ahead].name+' wins '+top+' of '+scored+' figures.';
  if (key === 'price' && line?.win?.length === 1 && rows.length === 2 && rows.every(row => row.price !== null)) headline = rows[line.win[0]].name+' costs '+intelMoney(rows[line.win[0]].price)+(table === 'vehicles' ? ' to register, ' : ', ')+intelMoney(Math.abs(rows[0].price - rows[1].price))+' less than '+rows[1 - line.win[0]].name+' at '+intelMoney(rows[1 - line.win[0]].price)+'.';
  return intelAnswerOf('compare', {headline, items:rows.map(row => intelRecordItem(row, '')), table:{ids:rows.map(row => row.id), names:rows.map(row => row.name), rows:lines}, source:intelSource[table], links:table === 'vehicles' && intelShowroom() ? [{label:'Side by side in Showroom', href:'#app/showroom/compare/'+rows.map(row => row.id).join('/'), primary:true}] : [], query:{type:'compare', table, ids:rows.map(row => row.id)},
    chips:table === 'vehicles' ? ['Which is faster?', 'Which is cheaper?'] : ['Which does more damage?', 'Which is cheaper?']});
}

// --- map pins

// A pin outside any named district is placed by the nearest town.
function intelNearTown(pin) {
  const towns = discoveryRecords().rows.filter(row => row.type === 'City / Town' && row !== pin).map(row => ({row, away:Math.hypot(row.x - pin.x, row.y - pin.y)})).sort((a, b) => a.away - b.away);
  return towns.length && towns[0].away < 60 ? 'near '+towns[0].row.name : '';
}
function intelPinItem(pin, from) {
  const away = from ? discoveryDirections(from, pin) : '', type = discoveryType(pin);
  return {id:pin.id, title:intelPinOk(pin) ? discoveryName(pin) : discoveryLayer(pin), table:'pins', sub:[pin.name === type || /Named place/.test(type) ? '' : type, discoveryArea(pin)].filter(Boolean).join(' · '), value:away, photo:discoveryThumbOk(pin) ? discoveryCaptureBase+encodeURIComponent(pin.shot) : '',
    href:discoveryPinHref(pin.id), done:state.discoveryFound.includes(pin.id)};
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
function intelPinsAnswer(query) {
  const {pins, place, near, count} = query, notes = [], found = new Set(state.discoveryFound);
  let from = null;
  if (near) {
    from = nearestOrigin();
    if (!from) { const all = pins ? discoveryRows().filter(row => (pins.types.includes(row.type) || pins.layers.includes(discoveryLayer(row))) && intelPinOk(row)) : []; return intelAnswerOf('place', {headline:'Which area are you in?', notes:['Or open the map and move it to where you are. “Near me” is measured from the centre of your map.'], links:[{label:'Open the map', href:'#discover', primary:true}], query:{...query, near:'', type:'pins'}, chips:intelAreas(all.length ? all : discoveryRows().filter(intelPinOk)).slice(0, 4).map(name => (pins ? pins.label : 'Things to do')+' in '+name)}); }
    notes.push('Measured from the centre of your map, in a straight line. Move the map to where you are in the game first.');
  } else if (place?.point) from = place;
  const spoiler = state.spoilers && pins && pins.layers.some(layer => intelNoPin.has(layer)) && !pins.types.length && pins.layers.every(layer => intelNoPin.has(layer));
  const inPlace = row => !place || place.point || (place.south ? row.y > place.south : place.district ? row.district === place.district || normalise(row.area).includes(normalise(place.district)) : normalise(row.area).includes(normalise(place.area)) && (!place.inside || row.district === place.inside || !row.district));
  // Counted as the map counts them: every pin it draws, under the type it shows. Only those the story setting lets through are named.
  const every = discoveryRows().filter(row => (pins ? pins.types.includes(discoveryType(row)) || pins.layers.includes(discoveryLayer(row)) : !['City / Town'].includes(row.type) && discoveryLayer(row) !== 'Other') && inPlace(row) && row.id !== 'fence-011'); // Pete: not confirmed as a fence
  let rows = spoiler ? [] : every.filter(intelPinOk);
  const label = pins?.label || 'things', counted = count && !place && !near && label;
  if (!rows.length && every.length) return pins && !near && !place?.point
    ? {...intelHiddenAnswer('The map has '+intelPinsCount(every.length, label)+(place ? ' in '+place.label : '')+'. Your story setting hides their names.'), counted, links:[...intelPinsLinks(query, every, null), intelStoryLink], query:{...query, type:'pins'}}
    : {...intelHiddenAnswer('Your story setting hides the names of '+label+(place ? ' in '+place.label : '')+'.'), query:{...query, type:'pins'}};
  if (!rows.length) {
    const all = pins ? discoveryRecords().rows.filter(row => (pins.types.includes(row.type) || pins.layers.includes(discoveryLayer(row))) && intelPinOk(row)) : [];
    const close = place?.x ? all.map(row => [Math.hypot(row.x - place.x, row.y - place.y), row]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, row]) => intelPinItem(row, place)) : [];
    return intelUnknown('I could not find a pin for '+(/^[A-Z][a-z ]+$/.test(label) ? label.toLowerCase() : label)+(place ? ' in '+place.label : '')+'.', {intent:'place', query:{...query, type:'pins'}, notes:close.length ? ['Closest to it:'] : [], closest:close});
  }
  const total = every.length, ticked = every.filter(row => found.has(row.id)).length, held = every.length - rows.length, left = rows.filter(row => !found.has(row.id)), collect = !rows.every(row => intelService.has(discoveryLayer(row)));
  if (collect && left.length) rows = left;
  if (from) { const away = new Map(rows.map(row => [row, Math.hypot(row.x - from.x, row.y - from.y)])); rows = rows.slice().sort((a, b) => away.get(a) - away.get(b)); if (place?.point) rows = rows.filter(row => away.get(row) < 60); if (near && !pins) rows = rows.filter(row => away.get(row) < 25); }
  else if (place?.district && place.x) rows = rows.slice().sort((a, b) => Math.hypot(a.x - place.x, a.y - place.y) - Math.hypot(b.x - place.x, b.y - place.y));
  else rows = rows.slice().sort((a, b) => discoveryThumbOk(b) - discoveryThumbOk(a));
  if (!rows.length) return intelUnknown('I could not find a pin close to '+(place?.label || 'there')+'.', {intent:'place', query:{...query, type:'pins'}, links:[{label:'Open the map', href:'#discover', primary:true}]});
  const where = place && !place.point ? ' in '+place.label : place ? ' near '+place.label : '';
  const items = rows.slice(0, 5).map(row => intelPinItem(row, from && !place?.point ? from : place?.point ? place : null));
  const headline = near && pins && !count ? 'Nearest: '+items[0].title+(items[0].value ? ', '+items[0].value : '')+'.' : near && !pins ? 'Around the centre of your map: '+intelPlural(rows.length, 'marked place')+' within reach.'
    : 'The map has '+intelPinsCount(place?.point ? rows.length : total, label)+where+'.'+(collect && (query.mine || ticked) ? ' You have ticked '+intelNumber(ticked)+(query.mine ? ', so '+intelNumber(total - ticked)+' to go' : '')+'.' : '');
  if (place?.read) notes.push(place.read);
  const line = count && pins ? completionLines().find(entry => entry.layers?.some(layer => pins.layers.includes(layer)) || normalise(entry.label) === normalise(label)) : null;
  if (pins?.types.includes('Pawn shop')) notes.push('No guide I have read says pawn shops buy stolen goods.');
  if (line) notes.push('100% asks for '+intelNumber(line.target)+'.'+(line.note && ' '+line.note));
  if (pins && held) notes.push('Your story setting hides the '+(held === 1 ? 'name' : 'names')+' of '+intelNumber(held)+' of them.');
  notes.push('Pins are community reports'+(count && state.spoilers && !storyAllows(5) ? ', and your story setting may hide some.' : '.'), ...(counted && !line ? [intelNoTotal] : []));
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

function intelPlayerAnswer(mode) {
  const lines = completionLines(), estimate = completionEstimate(), percent = completionPercent(estimate.percent), open = {label:'Open 100%', href:'#app/progress', primary:true};
  const lineItem = line => ({id:line.id, title:line.label, table:'lines', sub:line.note, value:intelNumber(line.value)+' / '+intelNumber(line.target), bar:line.share, href:line.link || '#app/progress', done:line.done});
  if (mode === 'next') {
    const reminders = reminderData(), step = dispatchNextStep(), has = step.localPath !== '#guides';
    const items = reminders.items.slice(0, 4).map(row => ({id:row.id, title:row.title, table:'next', sub:row.brow, note:row.note, bar:row.share ?? null, href:row.href}));
    if (has) items.unshift({id:'step', title:step.title, table:'next', sub:'Next unchecked step', note:step.text, href:step.localPath});
    const worth = lines.filter(line => !line.done).sort((a, b) => b.share - a.share || b.weight - a.weight).slice(0, items.length ? 1 : 3);
    return intelAnswerOf('next', {headline:has ? step.text : items.length ? 'Next: '+items[0].title+'.' : 'You have no unfinished guide in the app. Next up: the goals that count most towards 100%.', notes:['Worked out from your own ticks, guides and routes in this app. It cannot see your game save.'], items:[...items, ...worth.map(lineItem)].slice(0, 5), links:[has || items[0] ? {label:'Open it', href:items[0].href, primary:true} : {label:'Open missions', href:'#guides', primary:true}, {label:'Reminders', href:'#app/reminders'}], query:{type:'player'}, chips:['What am I missing?', 'How far am I?']});
  }
  if (mode === 'far') return intelAnswerOf('progress', {headline:'About '+percent+'% by what you have ticked here.', notes:['An estimate from this app’s ticks. The game’s own progress menu has the real figure.'], items:estimate.groups.map(group => ({id:group.name, title:group.name, table:'lines', sub:group.done+' of '+group.total+' goals done', value:completionPercent(group.earned)+'%', unit:'of '+group.weight+'%', bar:group.earned / group.weight, href:'#app/progress'})), links:[open], query:{type:'player'}, chips:['What am I missing?', 'What should I do next?']});
  const missing = lines.filter(line => !line.done).sort((a, b) => b.share - a.share || b.weight - a.weight);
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
    filters.push({price:field === 'price', label:noun+(op === 'max' ? 'up to ' : 'from ')+say, test:row => row[field] !== null && (op === 'max' ? row[field] <= value : row[field] >= value)});
  }
  if (read.seats) filters.push({label:intelPlural(read.seats, 'seat'), test:row => row.seats === read.seats});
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
  // After a ranking "it" is the one in first place, and the answer names it.
  if (prior?.query?.type === 'rank' && prior.items?.length && /\b(it|its|that one|this one|the (first|top|winning) one|that (car|gun|bike|weapon|vehicle|boat|plane|truck|pistol|rifle|shotgun))\b/.test(plain) && intelIndex().byId.has(prior.items[0].id)) prior = {...prior, query:{type:'item', table:prior.query.table, id:prior.items[0].id, ids:prior.items.map(item => item.id), keys:[], mode:''}};
  const held = prior?.query?.type === 'item' && intelIndex().byId.get(prior.query.id);
  if (held) question = String(question).replace(/\bthan (it|that|this|that one|this one)\b/i, () => 'than the '+held.name); // "what is better than it"
  question = String(question).replace(/\b(ppl|lambos?|mercs?|beamers?|bimmers?|vettes?|helis?|g ?-?wag[oe]ns?|unlimited|trophys|achie?vments?)\b/gi, word => ({trophy:'trophies', achievment:'trophies', achivment:'trophies', ppl:'people', lambo:'lamborghini', merc:'mercedes', beamer:'bmw', bimmer:'bmw', vette:'corvette', heli:'helicopter', unlimited:'infinite'})[word.toLowerCase().replace(/s$/, '')] || 'g class').replace(/ n (?=where|how|what|when|who|the)\b/gi, ' and ').replace(/\bhow much (?=damage|range|speed|power|accuracy)\b/i, 'what ');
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
  const versus = /\b(vs|versus|compare|compared|comparison|difference|between|better|or|against|and)\b/.test(clean) || read.measures.some(entry => entry.degree === 2);
  const comparing = left.filter(word => !/^(vs|versus|compare|compared|comparison|differences?|between|against|wins?|winner|both|two|should|choose|pick|side|than)$/.test(word));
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
    if (/^(is|are|does|do|has|have|can|will)\b/.test(plain) && intelAllowed(row) && (read.seats || read.drive || side)) {
      const said = read.seats ? [row.seats !== null && row.seats !== undefined, row.seats === read.seats, intelFieldText(row, 'seats')] : read.drive ? [!!row.drive, row.drive === read.drive, intelItemAnswer(list, [], 'drive').headline] : [!!row.cls, side.test(row), intelItemAnswer(list, [], 'class').headline];
      const answer = intelItemAnswer(list, read.seats ? ['seats'] : [], ''); return {...answer, yes:true, headline:(said[0] ? said[1] ? 'Yes. ' : 'No. ' : '')+said[2]};
    }
    if (q?.type === 'item' && !keys.length && !mode && !read.best && /^(and|what about|how about|or)\b/.test(plain)) return intelItemAnswer(list, q.keys, q.mode);
    return intelItemAnswer(list, keys.length ? keys : read.best ? [table === 'vehicles' ? 'mean' : 'overall'] : [], mode);
  }

  // 10. Follow-ups that change one part of the last question.
  const asked = {measure:read.measures.length || read.best, limits:read.limits.length || read.years || read.seats || read.drive || read.make, kind:read.kinds[0], pins:read.pins || read.underwater, place:read.place || read.near};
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
  if (named && state.spoilers && !asked.measure && !asked.limits && (named.includes(' ') || /\b(where|wheres|locate)\b/.test(plain))) { intelRecordPins({name:'', make:''}); if (intelPinsByName.get(named)?.length && !intelPinNames(named).length) return intelHiddenAnswer(); }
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
  const onlyWeapon = read.measures.some(entry => entry.w && !entry.v), onlyVehicle = read.measures.some(entry => entry.v && !entry.w) || read.seats || read.drive;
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
  const add = (doc, heading, lines) => {
    for (let at = 0; at < lines.length;) { // a long section is searched in parts of about 900 characters
      const part = []; let size = 0;
      while (at < lines.length && (size < 900 || /^[-#|] /.test(lines[at]) && size < 2400)) { part.push(lines[at]); size += lines[at].length; at++; }
      list.push({doc, heading, lines:part, t:doc.flat, h:intelFlat(heading), b:intelFlat(part.join(' ')), tw:intelTopic(doc.title), hw:intelTopic(heading)});
    }
  };
  for (const [id, title, group, before, fields, sections, chapter] of data.docs) {
    const doc = {id, title, group, before, chapter, sections, date:data.checked, source:'a community guide', flat:intelFlat(title+(group === 'Animals' ? ' animal wildlife hunt hunting' : '')), whole:[title, ...fields.flat(), ...sections.flat(2)].join(' ')};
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
var intelNames = () => intelNamesKept ||= [...new Set(gtaBaseRows.filter(row => row[2] === 'en' && row[3] === 'GTA VI' && ['Characters', 'Gangs'].includes(row[4]) && !libraryOverviews.has(row[1])).flatMap(row => row[1].split(' ')).map(word => word.replace(/[^\p{L}’'-]/gu, '')).filter(word => word.length > 2 && /^\p{Lu}/u.test(word) && !/^(The|Mr|Mrs|Real|Big|Old|Vice|City|Gang|Boys|Girl)$/.test(word)))];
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
function intelWrittenAnswer(plain) {
  plain = plain.replace(/\bit is\b/g, 'its');
  const has = (text, words) => text.search(intelAlts(words)) >= 0, spare = intelWritten.also;
  const open = ([chapter, , until]) => chapter < 0 ? state.spoilers && !storyAllows(-chapter) : !state.spoilers || (!chapter || storyAllows(chapter)) && !(until && storyAllows(until));
  const row = intelWritten.rows.find(entry => !(entry.not && has(plain, entry.not)) && entry.say.some(line => line[0] >= 0 || open(line)) && entry.ask.some(way => {
    const groups = way.split(';'); if (!groups.every(group => has(plain, group))) return false;
    return intelTopic(groups.reduce((text, group) => text.replace(intelAlts(group), ' '), plain)).every(word => has(word, (spare+' '+(entry.also || '')).trim().replace(/ +/g, '|')));
  }));
  if (!row) return null;
  const say = row.say.find(open); if (!say) return {...intelHiddenAnswer(row.shut), intent:'closed'};
  const records = row.from.map(id => gtaBaseById.get(id)).filter(entry => entry && gtaBaseVisible(entry));
  return intelAnswerOf('written', {headline:say[1], detail:row.more.filter(open).map(line => line[1]).join(' '), written:row.id, count:row.count, notes:['From '+row.by+', checked '+intelDay(intelWritten.checked)+'. Not tested in the game by this app.'],
    links:[...(row.link ? [{label:row.link[0], href:row.link[1], primary:true}] : []), ...records.slice(0, 1).map(entry => ({label:'Open the guide', href:'#catalog/gtabase/'+entry[0], primary:!row.link}))], query:null});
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
  if (!hit || !words.every(word => intelStatusFill.has(word)) || hit[0] === 'released-single-player' && /\b(after|before|comes|next|guide)\b/.test(plain)) return null;
  const row = id => onlineFacts.rows.find(entry => entry.id === id), link = {label:'Open Online', href:'#online', primary:true};
  const from = entry => (entry.status === 'press' ? 'From a press report' : 'From official information')+(entry.published ? ', '+intelDay(entry.published) : '')+'. Checked '+intelDay(onlineFacts.checked)+'.';
  const say = (headline, detail, entry) => intelAnswerOf('status', {headline, detail, notes:[from(entry)], links:[link]});
  const main = row('released-single-player');
  if (hit[0] === 'platforms') {
    const named = plain.match(/\b(pc|steam|epic|switch|nintendo|ps4|playstation 4|xbox one|last gen|mac|steam deck|laptop)\b/)?.[0], label = {pc:'PC', steam:'PC', epic:'PC', laptop:'PC', 'steam deck':'PC', mac:'Mac', switch:'Switch', nintendo:'Switch', ps4:'PS4', 'playstation 4':'PS4', 'xbox one':'Xbox One', 'last gen':'the last generation'}[named];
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
async function intelFollowAnswer(question, turn) {
  if (!turn?.result || turn.ids?.some(id => id !== 'vi')) return null;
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
  let answer = intelGuard(await intelAnswerOpen(question, options));
  const place = ['unknown', 'near'].includes(answer.intent) && !options.prior && String(question).match(/^(?:the )?(.{4,50}?) location\?*$/i); // "military base location"
  if (place) { const spot = intelGuard(await intelAnswerOpen('where is the '+place[1], options)); if (intelGot(spot)) answer = spot; }
  if (!answer.hiddenAll || answer.cast || !(options.ids || ['vi']).includes('vi')) return answer;
  await intelPassages().catch(() => null);
  return intelVeiled(String(question || '').slice(0, 700)) ? intelLost(String(question).trim().slice(0, 700)) : answer;
}
async function intelAnswerOpen(question, {prior = null, ids = ['vi'], context = null, older = false} = {}) {
  question = String(question || '').trim().slice(0, 700);
  const mine = ids.includes('vi') && !older && !context, plain = intelPlainWords(question), asks = intelAsks(plain);
  if (mine && /\b(gta|grand theft auto) ?(7|vii|seven)\b/.test(normalise(question))) return intelLost(question, {headline:'I could not find anything on a game after GTA VI.'});
  if (mine && /\b(mod|modding|install mods|mods) (the|this|for the|for this|in the|on the) game\b/.test(plain)) return intelLost(question);
  const app = mine && !prior?.query && intelAppAnswer(plain); if (app) return app;
  if (mine && intelUnsure(plain)) await intelPassages(); // is it a slip, or just a word?
  const two = mine && question.match(/^(.{6,}?),? (?:and|n|&) (where|how (?:do|can) (?:i|u|you) (?:get|find))\b[^,.]{0,24}\??$/i), top = two && intelEngine(two[1]); // "the fastest bike and where"
  if (top?.intent === 'rank' && top.known && top.items.length) { const spot = await intelAnswerOpen('where is the '+top.items[0].title, {ids}); return intelGot(spot) || spot.intent === 'item' ? {...top, detail:spot.headline, links:[...spot.links.filter(link => /^#discover/.test(link.href)), ...top.links.map(link => ({...link, primary:!spot.links.some(other => /^#discover/.test(other.href)) && link.primary}))]} : top; }
  const fact = mine && await intelRecordFact(question, plain, asks); if (fact) return fact;
  const page = mine && await intelPageAnswer(question, plain, asks); if (page) return page;
  let answer = older ? null : mine && /\bgta online\b/.test(plain) && intelStatusAnswer(plain) || intelEngine(question, prior), spare = null;
  if (answer && mine && (answer.known === false && !answer.hiddenAll && !answer.checked && (!answer.query || answer.part) || answer.soft || !intelFits(answer, asks, plain))) { spare = answer; answer = null; }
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
  return intelLost(question, {spare:spare && (spare.known !== false || spare.weak) ? spare : null});
}

// ---------------------------------------------------------------- outside sources

// Outside sources are named on the Credits page and nowhere else. The texts here are written without names; this is the net for
// what comes from other tables. A name becomes "one guide", so that a doubt or a disagreement stays in the text. A sentence that
// only sends the player to a site goes, and so does one with a web address.
var intelOutside = '(?:Yanis|DuPz0r|GTA ?B(?:ase|ASE)(?:\\.com)?|GTADB(?:\\.(?:ORG|org))?|Nia ?(?:Meow)?DB|MeowDB|Power[Pp]yx|Hint ?Atlas|(?:GTA|Grand Theft)(?: 6)? (?:Wiki|Fandom)|FandomWire|Map ?Heist|Broughy|Vice[Dd]ex|Viced\.gg|Dexerto|PC Gamer|Push Square|Rockstar Intel|Grind ?Coast|Open GTA (?:6|VI) Map|KeenGamer|GamerTagMythras|GTA6Map|Beebom|GAMES\\.GG|GamerBlurb|VGC|Game ?Rant|TposeGaming|eGamers|XboxPlay|GTA BOOM|Rosenberry Rooms|GamesBeat|Inven Global|Digital Foundry|Kotaku|Game Informer|Famitsu|IGN|Games[Rr]adar|GameSpot|Eurogamer|GameRiv|GuruGamer|Reddit)';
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
function intelAnswerMarkup(answer, {compact = false, chips = ''} = {}) {
  if (answer.lookup) {
    const cards = answer.lookup.filter((note, i, all) => (note.localPath || note.pinId) && all.findIndex(other => other.title === note.title && other.localPath === note.localPath && other.pinId === note.pinId) === i), visual = cards.length > 0 && cards.every(note => note.image && !note.guideId && !note.pinId);
    return '<div class="dispatch-answer">'+intelLookupText(answer)+'</div>'+dispatchComparison(answer.lookup)+'<div class="dispatch-source-grid'+(visual ? ' dispatch-visuals' : '')+'">'+cards.map(dispatchEvidenceCard).join('')+'</div>'+chips;
  }
  const hero = !compact && answer.intent === 'item' && answer.items.length === 1, ranked = answer.intent === 'rank', list = answer.items.length ? answer.items : answer.closest || [], shown = compact ? answer.detail ? [] : list.slice(0, compact) : list;
  return '<p class="dispatch-answer intel-headline'+(answer.known === false ? ' is-unknown' : '')+'">'+esc(answer.headline)+'</p>'+(answer.figure ? '<p class="intel-figure" aria-hidden="true">'+esc(answer.figure)+'</p>' : '')+(answer.first && !compact ? intelLinks(answer) : '')+(answer.detail ? '<p class="intel-detail">'+esc(answer.detail)+'</p>' : '') +
    (hero ? intelHero(answer.items[0]) : answer.table && !compact ? intelTable(answer.table) : shown.length ? '<ul class="intel-list'+(answer.items.length ? '' : ' is-closest')+'">'+(answer.items.length ? '' : '<li class="intel-closest">'+esc(answer.notes.at(-1)?.endsWith(':') ? answer.notes.at(-1) : 'Closest on record:')+'</li>')+shown.map((item, i) => intelRow(item, i, ranked && answer.items.length)).join('')+'</ul>'+(answer.items.length && answer.total > shown.length && shown.length > 1 ? '<p class="intel-more">'+shown.length+' of '+intelNumber(answer.total)+'</p>' : '') : '') +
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
