// Snapshot of multiplayer reporting and membership terms. The newer store and
// add-on checks below have their own review dates. Never roll those dates together.
// `status` is 'official' (Rockstar Games, Take-Two or a platform store page) or 'press' (named reporting).
// `published` is the date on the source, or null where the page carries none (store and product pages).
// To add a row: open the source, write the summary in your own words, and record the source in DATA_SOURCES.md.
const onlineFacts = {
  checked: '2026-12-07',
  groups: [
    {id:'status', title:'Where things stand',
      intro:'The launch information and earlier reporting are collected here.'},
    {id:'membership', title:'GTA+ in Leonida',
      intro:'The one online service that already reaches the story. Every benefit is optional.'},
    {id:'other', title:'The other GTA Online',
      intro:'The GTA Online you can play today belongs to Grand Theft Auto V and is set in Los Santos, not Leonida.'}
  ],
  rows: [
    {id:'not-announced', group:'status', status:'press', title:'No online mode has been announced',
      summary:'The report found no confirmed name, date or features for a multiplayer release.',
      source:'VICE', url:'https://www.vice.com/en/article/how-long-will-gta-6-online-take-to-come-out/', published:'2026-12-01'},
    {id:'released-single-player', group:'status', status:'official', title:'Released on 19 November 2026 for PS5 and Xbox Series X|S',
      summary:'Rockstar’s launch announcement covers Jason and Lucia’s story and says nothing about an online mode.',
      source:'Rockstar Newswire', url:'https://www.rockstargames.com/newswire/article/39akk424a9oo53/grand-theft-auto-vi-now-available', published:'2026-11-19'},
    {id:'playstation-one-player', group:'status', status:'official', title:'PlayStation Store lists one player',
      summary:'The store page lists one player and offline play, describes the game as a single-player experience, and marks in-game purchases as optional.',
      source:'PlayStation Store (US)', url:'https://store.playstation.com/en-us/concept/10000730', published:null},
    {id:'xbox-single-player', group:'status', status:'official', title:'Xbox store lists single player only',
      summary:'The store page lists “Single player” among the game’s capabilities. Online multiplayer and co-op are not listed.',
      source:'Xbox store (US)', url:'https://www.xbox.com/en-US/games/store/grand-theft-auto-vi/9P3H4968GRSM', published:null},
    {id:'news-from-rockstar', group:'status', status:'press', title:'Take-Two leaves the announcement to Rockstar',
      summary:'Asked before launch when an online version, a PC version and user-made content would come, Take-Two’s chief executive Strauss Zelnick gave no dates and said its labels answer such questions in their own time.',
      source:'GamesBeat', url:'https://gamesbeat.com/gta-vi-awareness-and-participation-is-very-strong-indeed-strauss-zelnick-exclusive-interview/', published:'2026-11-09'},
    {id:'no-spending-at-launch', group:'status', status:'press', title:'No recurring spending was expected from the launch',
      summary:'At Take-Two’s shareholder meeting, Strauss Zelnick said the game was launching as a single-player experience on two platforms and that no recurrent consumer spending was expected from the launch.',
      source:'Inven Global', url:'https://www.invenglobal.com/articles/26226/take-two-ceo-addresses-gta-6-monetisation-and-management-criticism-at-shareholder-meeting', published:'2026-09-18'},

    {id:'gta-plus-covers-vi', group:'membership', status:'official', title:'GTA+ now includes bonuses in GTA VI',
      summary:'Rockstar’s launch announcement says the GTA+ membership now carries bonuses for Grand Theft Auto VI.',
      source:'Rockstar Newswire', url:'https://www.rockstargames.com/newswire/article/39akk424a9oo53/grand-theft-auto-vi-now-available', published:'2026-11-19'},
    {id:'gta-plus-benefits', group:'membership', status:'official', title:'What members get in the story',
      summary:'A ’90 Annis Venturas BLVD Elegy and a garage in the Crosstown District, to claim from Chapter 3; 10% more when selling owned vehicles; Scooter Bros Premium vehicle care, RydeMe premium membership, free scooter and bike rentals and Leonida metro benefits; and 10% off at selected weapon and clothes shops, hairdressers, tattooists and vehicle mod shops.',
      source:'Rockstar Games, GTA+ page', url:'https://www.rockstargames.com/VI/gta-plus', published:null},
    {id:'gta-plus-free-month', group:'membership', status:'official', title:'A free month came with digital copies bought before 20 November 2026',
      summary:'Redeem it by 31 March 2027 on PlayStation Store, or within 180 days of purchase on the Microsoft Store. After the month it renews at the normal monthly price until cancelled.',
      source:'Rockstar Games Customer Support', url:'https://support.rockstargames.com/articles/3SZF8cy8dG7lHsLf38uWK1/redeeming-the-one-month-gta-membership-included-with-your-grand-theft-auto-vi-pre-order', published:'2026-06-24'},
    {id:'gta-plus-price-us', group:'membership', status:'official', title:'$7.99 a month on the US PlayStation Store',
      summary:'The US PlayStation Store lists a one-month GTA+ subscription at $7.99. Prices in other regions and on Xbox were not checked.',
      source:'PlayStation Store (US)', url:'https://store.playstation.com/en-us/concept/10008506', published:null},

    {id:'gta-online-v-continues', group:'other', status:'press', title:'It stays supported',
      summary:'Strauss Zelnick has said Take-Two intends to keep supporting the existing GTA Online. It is a separate game from Grand Theft Auto VI.',
      source:'VICE', url:'https://www.vice.com/en/article/how-long-will-gta-6-online-take-to-come-out/', published:'2026-12-01'}
  ]
};

// These are story entitlements, never multiplayer availability or a future expansion.
const onlineDirectory = {
  reviewed:'2026-12-16',
  availability:'The console stores list GTA VI for one player. We have no confirmed release date for multiplayer in Leonida.',
  packs:[
    {id:'ultimate', scope:'story', name:'Ultimate Edition', type:'Edition upgrade',
      summary:'Standard Edition owners can get the upgrade separately. Its bonuses become available at different points in the story.',
      guide:'Pause the game and open Store. Under Ultimate Edition, select the bonus you want. Check its requirements, then return to the game to collect it.',
      source:'https://support.rockstargames.com/articles/1tnvcdbUMG0v1yJ1SVn0WU/claiming-ultimate-edition-bonuses-in-grand-theft-auto-vi'},
    {id:'vintage', scope:'story', name:'Vintage Vice City Pack', type:'Early purchase bonus',
      summary:'Check whether your copy included the pack. Individual rewards depend on how far you have played.',
      guide:'Pause the game and open Store. Choose Vintage Vice City Pack and select an item. Its description tells you which milestone to reach and how to collect it in the story.',
      source:'https://support.rockstargames.com/articles/6jNu7A4boeV6E2GHuEuNuv/claiming-vintage-vice-city-pack-pre-order-bonuses-in-grand-theft-auto-vi'}
  ]
};

// Local planning only. A tick records what the player checked, never an entitlement.
const onlineStorageKey = (key=STATE_KEY) => 'leonida.online.v1.'+key;
const onlineSteps = ['Checked my edition includes this bonus','Read the item’s requirements','Collected it in Story'];
const onlineGoals = {tour:'Photo tour', food:'Food and drink', collect:'Collectible hunt'};
const onlineTimes = [15,30,45,60,90];
function onlineRead() {
  const key=onlineStorageKey();
  let raw,record;
  try {
    raw=localStorage.getItem(key);
    if (raw && raw.length<2500) record=JSON.parse(raw);
  } catch { /* A blocked or damaged record must not prevent access to guides. */ }
  const book={key,raw,checks:{},plan:null};
  if(record?.version!==1)return book;
  for(const {id} of onlineDirectory.packs) {
    const bits=record.checks?.[id];
    if(Number.isInteger(bits) && bits>=0 && bits<8)book.checks[id]=bits;
  }
  const p=record.plan;
  if(p && typeof p.goal==='string' && Object.hasOwn(onlineGoals,p.goal) &&
    onlineTimes.includes(p.minutes) && [1,2,3,4].includes(p.players) &&
    typeof p.district==='string' && p.district.length<=60 &&
    Array.isArray(p.ids) && p.ids.length>=p.players && p.ids.length<=6 && p.ids.length%p.players===0 &&
    p.ids.every(id=>typeof id==='string' && id.length<=90) && new Set(p.ids).size===p.ids.length &&
    Number.isInteger(p.done) && p.done>=0 && p.done<2**p.ids.length){
    const {district,goal,minutes,players,ids,done}=p;
    book.plan={district,goal,minutes,players,ids,done};
  }
  return book;
}

function onlineEligible(pin,goal) {
  if(!pin || !pin.district)return false;
  const fits=goal==='collect'?discoveryIsCollectible(pin):goal==='food'?pin.kind==='food':
    ['building','nature','leisure','civic','hotel'].includes(pin.kind);
  return fits && visionPin(pin) && !/ultimate edition|vintage vice city pack|gta\+/i.test(pin.description);
}

// Choose nearby, preferably unvisited stops. One turn per stop, evenly divided
// among the people present, even when rounding a session down to whole rounds.
function onlineRoute(district,goal,minutes,players) {
  const found=discoveryFinds();
  const names=new Set();
  const rows=uniqueDiscoveryPlaces(discoveryRows().filter(p=>p.district===district && onlineEligible(p,goal))).filter(p=>{
    const name=normalise(discoveryName(p));
    if(names.has(name))return false;
    names.add(name);return true;
  });
  const unseen=rows.filter(p=>!found.has(p.id) && !found.has(discoveryPlaceKey(p.id)));
  const want=Math.max(players,Math.min(6,Math.max(2,Math.ceil(minutes/15))));
  const count=Math.floor(Math.min(rows.length,want)/players)*players;
  if(!count)return null;
  const pool=unseen.length>=count?unseen:rows;
  const starts=unseen.length?unseen:pool;
  const first=starts.find(p=>p.kind==='hotel') || starts[0];
  const near=pool.filter(p=>p!==first).sort((a,b)=>visionDistance(first,a)-visionDistance(first,b))
    .slice(0,count-1).map(pin=>({pin}));
  return {district,goal,minutes,players,done:0,ids:[first.id,...visionOrder(first,near).rows.map(row=>row.pin.id)]};
}

// Called by the loaded Intel engine only. Never infer a purchase or eligibility.
function onlineBonusAnswer(plain) {
  if (/\b(?:gta (?:v|5|iv|4)|pc|steam|switch|price|cost|cheap|refund|free|code|cheat|worth|how much|buy|online|multiplayer)\b/.test(plain)) return null;
  if (/^(?:(?:what|which) (?:story )?(?:dlcs?|add ons?|addons?|expansions?)(?: (?:are|is) (?:there|available|out))?|(?:list|show)(?: me)?(?: the)? (?:story )?(?:add ons?|addons?|dlcs?))(?: for gta (?:6|vi))?$/.test(plain)) {
    return intelAnswerOf('status',{headline:'Story add-ons',
      detail:'The guide covers '+onlineDirectory.packs.map(pack=>pack.name).join(' and ')+'. These are bonuses. We have no confirmed story expansion date.',
      notes:['Checked '+onlineDate(onlineDirectory.reviewed)+'.'],
      links:[{label:'Browse add-ons',href:'#online/addons',primary:true}]});
  }
  const matches = onlineDirectory.packs.filter(pack=>plain.includes(normalise(pack.name)));
  if (matches.length!==1 || /\b(?:xbox one|ps ?4|playstation 4|upgrade|need to|purchase|include[ds]?)\b/.test(plain)) return null;
  const reward = /\b(?:bonuses|bonus|rewards?|items?)\b/.test(plain);
  if (!/\b(?:claim|redeem|collect)\b/.test(plain) &&
      !(reward && /\b(?:missing|unlock|find|where|not showing|not received|how (?:can|do) i get)\b/.test(plain))) return null;
  const pack=matches[0];
  return intelAnswerOf('status',{headline:pack.name,detail:pack.guide,
    notes:['Official support guidance. Checked '+onlineDate(onlineDirectory.reviewed)+'.'],
    links:[{label:'Open add-ons',href:'#online/addons/'+pack.id,primary:true}]});
}
