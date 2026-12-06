// Completion targets use the game's progress menu. Pins come from the bundled atlas.
(() => {
  const checklist = 'research-gta-6-100-completion-checklist-guide';
  const playlistSource = 'research-gta-6-all-unique-playlist-collectible-locations';
  const sculptureSource = 'research-gta-6-all-sculptures-scan-locations';
  function register(id,title,summary,rows,source) {
    const guide = addGuide(id,title,'Collectibles',1,summary,rows.map(([name,body])=>[name,body]),{
      source, sourceLabel:'Completion research · PowerPyx', checked:'2026-12-01',
      stepPaths:rows.map(row=>row[2] || ''), aliases:['100 percent','completion','collectibles']
    });
    companionGuides.push(guide);
    library.push(guide);
  }
  const map = type => '#discover/search/'+encodeURIComponent(type);
  register('completion-story','100% · Story and jobs','Compare these twelve milestones with the Story & Tasks page in the game. Tick a row when you have reached its target.',[
    ['Finish the main story','Use the chapter walkthroughs to pick up where you left off.','#guides'],
    ['Complete 100 optional tasks','Count completed optional tasks in the progress menu.'],
    ['Clear 39 gang operations','Collect the key valuables at each operation.',map('Gang operation')],
    ['Finish 22 bank jobs','Check the job completion result for each bank.',map('Bank')],
    ['Finish 7 payday loan jobs','Complete every payday lender job.',map('Payday loan')],
    ['Finish 34 smash-and-grabs','There are 35 in the game. You have one to spare.',map("Smash 'n' Grab")],
    ['Complete 50 stickups','You can choose from 91.'],
    ['Fence $100,000 in narcotics','Use the narcotics total in the game’s progress menu.',map('Fence')],
    ['Fence $100,000 in jewellery','Track jewellery sales separately from other fence proceeds.',map('Fence')],
    ['Fence $250,000 in marked bills','Check the marked-bill total after each sale.',map('Fence')],
    ['Hit 8 vaults','All eight count towards this target.'],
    ['Fence $200,000 in vehicles','Count vehicle sales towards this line.'],
  ],checklist);
  register('completion-exploration','100% · Exploration and activities','Twenty exploration milestones. Many accept a subset of the available locations, so you can plan around the ones near your route.',[
    ['Finish 5 Kenton sets','There are seven sets to choose from.'],
    ['Finish 15 collectible card sets','Count complete sets. There are eighteen in total.',map('collectible card')],
    ['Scan 100 WAiNK locations','Sculptures are one of the five scan categories.','#guides/guide/sculpture-scans'],
    ['Find 33 underwater discoveries','Record each discovery in the game and check the full collection.'],
    ['Find 30 magazines, books or comics','The game counts publications and book swaps towards this goal.',map('Magazine')],
    ['Complete 15 meditations','There are 18 meditation credits across 10 locations. Most sites count once for Jason and once for Lucia. Check Progress → Collections → Exploration → Meditations for your total.',map('Meditation spot')],
    ['Break 100 collectible flamingos','Look for the black-and-white beak. There are 125 collectible figures.','#guides/guide/flamingo-keys'],
    ['Unlock both playlists','Visit the five poster locations in Vice City.','#guides/guide/playlist-posters'],
    ['Discover 70 styles','Magazine styles, tattoos and luxury watches contribute to the total of 79.',map('Luxury Watch')],
    ['Win 30 different races','Forty unique races are available.',map('Race')],
    ['Earn 10 race challenge golds','Thirteen race challenges offer a gold medal.'],
    ['Earn 42 shooting range golds','Collect all the range gold medals.',map('Shooting range')],
    ['Play 4 video games','Play each of the four different games.',map('Arcade')],
    ['Beat 5 pool opponents','Choose five of the seven opponents.',map('Pool')],
    ['Play at 2 mini golf locations','Visit two of the three eligible locations.'],
    ['Score at 90 basketball hoops','Count distinct hoops. There are 100.',map('Basketball hoop')],
    ['Finish 42 drone time trials','Complete every trial.',map('Drone race')],
    ['Complete 300 stunts','The progress menu groups 397 possible stunts.',map('Stunt jump')],
    ['Finish 70 challenges','Choose seventy of the eighty challenges.'],
    ['Complete Bret’s 15 target decks','Finish every deck in the series.'],
  ],checklist);
  register('completion-discovery','100% · Discovery','The discovery tab counts different models, weapons and animal species. Repeating the same entry does not advance its total.',[
    ['Scan 200 base vehicle models','The game lists 277. Use the vehicle compendium to keep a separate scan record.','#garage'],
    ['Find 50 standard-issue weapons','The collection includes 66 weapons across firearms, melee and explosives.',map('Weapon pickup')],
    ['Study 100 animal species','The full wildlife collection has 255 entries.'],
  ],checklist);
  register('playlist-posters','Unlock both collectible playlists','Scan four posters for The Sniper of La Perle and one for The Vault. Use the last map link for the club entrance.',[
    ['Aunt Zola’s Soul Food','In La Perle, look beside the cashier for the first poster.','#discover/playlist-003'],
    ['TWA Ponya Tattoo','Look at the table beside the tattoo studio entrance.','#discover/playlist-002'],
    ['Drip Drops','At the clothing counter, scan the poster next to the clerk.','#discover/playlist-001'],
    ['Jack of Hearts','Go upstairs in the Crosstown club. The eastern recording booth has a poster on a crate. The four scans unlock The Sniper of La Perle under On Demand.','#discover/playlist-004'],
    ['The Vault','Inside the Downtown nightclub entrance, scan the red poster. Tune to The Vault under Radio.','#discover/nightclub-005'],
  ],playlistSource);
  // Each pin is matched to its named sculpture. This order follows the in-game list.
  const sculptures = [
    [17,'Leonida Snow','Downtown'],[8,'Gimme All Your Oil','Decor District'],[14,'Flam Gummies','Panos Plaza'],
    [21,'Grassrivers Visitor Center Statue','Shoeless Keys'],[1,'Junkyard T-Rex','Tallaloko'],[23,'Fatal Incursion Plaque','Key Lento'],
    [20,'Triangler Sculpture','Corsair Key'],[2,'Chariot to Valhalla','southwest Lummox County'],[6,'Monument of Leonida','Port Gellhorn'],
    [3,'Mother Rushwood','Millport'],[16,'Large Lure','Ocean Beach'],[10,'Catalan Blvd Garden','Bayside'],[19,'Colossus','Peacock Bay'],
    [13,'Blanco Memorial','Salton Memorial Island'],[12,'Buckskin Swamp Totem','Buckskin Swamp'],[18,'Pixel Fountain','Tequesta'],
    [5,'Thrillbilly Mascot','Frogswater'],[15,'The Grand Turkey of Capri','Capri'],[7,'Neptune Rises','Washington Beach'],
    [11,'Vice Museum of Art Sculpture','Washington Beach'],[22,'The Wonder Whale','Key Lento'],
    [9,'Princess Robot Bubblegum Statue','Washington Beach'],[4,'Monument of Leonidan Supremacy','Manifest Canyon'],
  ];
  register('sculpture-scans','Scan all 23 sculptures','Open a pin, scan the sculpture with WAiNK and tick it here. The order matches Collections → WAiNK Locations → Sculptures.',sculptures.map(([id,name,district])=>[
    name,district,'#discover/waink-sculpture-'+String(id).padStart(3,'0')
  ]),sculptureSource);
})();
