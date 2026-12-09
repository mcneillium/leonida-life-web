(() => {
  const source = 'research-gta-6-randys-wish-list-car-locations-walkthrough';
  const other = 'https://allthings.how/gta-6-randys-wish-list-car-locations/';
  // A vehicle request pin identifies a community sighting. A district search is a broader reference.
  const requests = [
    ['Granforma Zorrusso','Ocean Beach. Go to Hathaway Apartments and check the east side of the ground-floor parking area during Clonin’ Keys, Makin’ Gs. This delivery opens the wish list.','vehicle-request-013'],
    ['Pegassi Vitello','Waning Sands. Look in the grounds of the mansion on the southeastern tip.','vehicle-request-006'],
    ['Pegassi Infernus','Crosstown. The police parking garage has a reported pickup on level seven.','vehicle-request-011'],
    ['Buckingham Windsor Drop','Bayside. Inside the dealer west of Dynamix Fitness, look in the northeast corner.','Bayside'],
    ['Pegassi Toros','Southside. Check the middle of the three hexagonal showrooms. Northern Capri is another reported sighting.','Southside'],
    ['Pegassi Tempesta','Tallaloko Resort. Check the second cabin’s driveway. A separate sighting is on Vespucci Island.','vehicle-request-002'],
    ['Ascot Paragon','Bayside. Check the south corner inside the dealership west of Dynamix Fitness. Another reported spawn is near the Chateau Cellerica runway.','vehicle-request-008'],
    ['Ocelot Jugular','Belville. Look for the residential garage north of Peewees. Another reported pickup is outside Bite on Atlantic Avenue, Vice Beach.','Belville'],
    ['Buckingham Jubilee','Bayside. Inside the dealership west of Dynamix Fitness, look behind the front desk.','Bayside'],
    ['Grotti Itali RSX','Bayside. Look along the south side of the dealership west of Dynamix Fitness. Cars have also been reported on Vespucci Island.','Bayside'],
    ['Pfister Growler','Southside. Check around the northernmost hexagonal showroom and inside it.','Southside'],
    ['Bravado Gauntlet Hellfire','Hamlet. Check the M7 scrapyard. A second reported pickup is under hotel parking southwest of Hair by Clair in Capri.','vehicle-request-016'],
    ['Piccia Furia','Peacock Estates has a reported mansion spawn. On Vespucci Island, check the second driveway north of the central road.','vehicle-request-015'],
    ['Benefactor Dubsta','Bayside. Check the spaces to the left of the dealership entrance, west of Dynamix Fitness.','vehicle-request-017'],
    ['Bravado Banshee','Southside. Check the middle showroom at Sunrise Premium Autos.','vehicle-request-014'],
    ['Gallivanter Baller ST-D','Casanova Island. Check the second residential driveway north of the central road.','Casanova Island'],
    ['Invetero Coquette D10','Ask Randy for his current lead at the showroom and follow the in-game marker. The map also has a community request pin.','vehicle-request-012'],
    ['Truffade Thrax','Dalton Island Club. Check the club car park for the final request.','Dalton Island'],
  ];
  const wish = addGuide('randys-wish-list','Randy’s wish list · where to find the cars','Vehicle requests',3,
    'The Zorrusso is the story delivery. After it, visit Randy at Leonida Auto World or open Map → Robberies → Randy’s Wish List. Tick each car after delivery. Model spawns can vary.',requests.map(([name,body])=>[name,body]),{
      source,sourceLabel:'Vehicle locations · PowerPyx',references:[['Additional vehicle sightings · All Things How',other]],
      aliases:['randys car','randy cars','randy wishlist','randy wish list','key cloner','car requests','where to get randys cars'],
      stepPaths:requests.map(([,,loc])=>loc.startsWith('vehicle-request-')?'#discover/'+loc:'#discover/search/'+encodeURIComponent(loc)),
      encounter:{landmark:'Start with the Hathaway Apartments pickup in Ocean Beach. Deliver wish-list vehicles to Randy’s showroom at Leonida Auto World.',
        discoveryStops:[{id:'fence-009',label:'Randy’s showroom and delivery point'}]},checked:'2026-12-01'
    });
  const patch='https://support.rockstargames.com/articles/2Xfk96a8GyQSMKFrogTzNL/gtavi-title-update-930-087-001-notes-ps5-xbox-series-x-or-s';
  const bugs=addGuide('glitch-help','Glitches and stuck objectives','Troubleshooting',null,
    'Match your symptom to the entry below. The Rockstar fixes listed here are for PS5 and Xbox Series X|S title update 930.087.001, released 30 November 2026.',[
      ['Catering Truck appears twice','Rockstar says the update allows a full game restart to clear the duplicate objective. Close the game from the console home screen, then launch it again.'],
      ['GPS takes you to the wrong destination','The update addresses incorrect routes, early spoken turns and missing minimap directions. Check your installed version before following an older workaround.'],
      ['BuckMe interest stops arriving','Rockstar fixed a blocked interest-payment issue in this version. Check the installed update before changing your account balance.'],
      ['Phone leaves the camera stuck in first person','This camera lock is listed as fixed. Install the update and test the phone again.'],
      ['A disguise does nothing at the garage prompt','Wait for the equipment wheel to close, then put on the disguise at the garage prompt. A community list had this workaround on 1 December 2026 and no longer does, so it may have been fixed.'],
      ['A task stalls at the fridge','Community report: bringing beer from outside can stall this task. Use the beer already in the fridge when the on-screen objective asks.'],
    ],{source:patch,sourceLabel:'Version 930.087.001 · Rockstar Support',references:[['Community observations · NiaMeowDB','https://meowdb.com/gta6/glitches']],
      aliases:['glitches','glitch','gitches','glitchs','bug','bugs','stuck','workarounds','patch notes','unwanted attention','feng shui'],checked:'2026-12-01'});
  for(const guide of [wish,bugs]) {companionGuides.push(guide);library.push(guide);}
})();

function finderTerms(query) {
  const synonyms={randys:'randy',cars:'car',gitches:'glitch',gitch:'glitch',glitches:'glitch',glitchs:'glitch',eggs:'egg',secrets:'secret'};
  const skip=new Set(['where','can','could','i','me','do','does','how','to','get','is','are','the','a','an','my','of','in','find','all','please','buy','purchase','cost','price','sell','sells','which','gta','vi','6']);
  return normalise(query).split(' ').filter(t=>!skip.has(t)).map(t=>Object.prototype.hasOwnProperty.call(synonyms,t)?synonyms[t]:t);
}

// `shown`: addresses that are in the list above already.
function finderLinks(terms,shown=new Set()) {
  let links=[];
  function add(title,path,note) {if(!shown.has(path) && !shown.has(catalogFold(title)))links.push('<li><a data-action="discovery-search" href="'+esc(path)+'">'+esc(title)+'</a><small>'+esc(note)+'</small></li>');}
  const wish=findItem('guide','randys-wish-list');
  const carTerms=terms.filter(term=>!['randy','car','request','requests','wish','list'].includes(term));
  const related=carTerms.length && wish.steps.find(step=>carTerms.every(t=>normalise(step.title).includes(t)));
  if(allowed(wish,state)) {if(terms.includes('randy') || related) add(wish.title,'#guides/guide/'+wish.id,related?.body || '18 requests · start, pickup areas and showroom');}
  else if(terms.includes('randy')) add('A guide your story setting hides','#guides/guide/'+wish.id,'Open it to choose whether to reveal it');
  if(allowed(wish,state) && (related || (terms.includes('randy') && !carTerms.length))) {
    const step=related || wish.steps[0],path=wish.stepPaths[wish.steps.indexOf(step)];
    if(path?.startsWith('#discover/vehicle-request-')) {
      const label=step.title+(related?'':' · first delivery');
      links.push('<li><span>'+esc(label)+'</span>'+pinPreviewButton(path,step.title)+'</li>');
    }
  }
  if(terms.some(t=>['glitch','bug','bugs','stuck'].includes(t))) add('Glitches and stuck objectives','#guides/guide/glitch-help','Patch status and community workarounds');
  if(terms.includes('easter') || terms.includes('secret')) add('Easter egg locations','#discover/search/Easter%20Egg','Open the map’s Easter egg collection · contains spoilers');
  if(terms.length) {
    for (const [section,records] of [['vehicles',vehicleResearch],['wildlife',wildlifeResearch]]) {
      const names=records.map(r=>section==='vehicles'?r[0]:r.name).filter(storyCardShown); // "Moses' Sultan" is named after someone from Chapter 2
      const matches=names.filter(name=>terms.every(t=>normalise(name).includes(t))).slice(0,4);
      for(const name of matches) add(name,'#database/'+section+'/q='+encodeURIComponent(name),section==='vehicles'?'Vehicle database':'Wildlife database');
    }
  }
  return links.length?'<section class="map-search-matches"><h3>Where to find it</h3><ul>'+links.join('')+'</ul></section>':'';
}
