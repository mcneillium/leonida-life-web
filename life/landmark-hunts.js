// The pin and photograph come from the same local atlas record as the walk.
(() => {
  const base='https://grindcoast.com/';
  const hunts=[
    {
      id:'belville-photo-house',title:'Find the San Andreas photograph house',region:'',
      pin:'hidden-package-123',aliases:['Belville mystery house','Lil Probe Inn','GTA San Andreas easter egg'],
      summary:'Compare a house in Belville with the photo that appeared in the Definitive Edition of San Andreas.',
      steps:[['Visit the Belville pin','Open the pin and use its location photo to recognise the house from the street.'],
        ['Match the view','Look at the roofline and palms from across the road. The older photo appeared on the wall of the Lil’ Probe’Inn in Bone County.']],
      source:'gta-6-news/gta-6-san-andreas-mystery-house-found',
      evidence:['VGC','https://www.videogameschronicle.com/news/gta-6-players-discover-our-real-first-look-at-the-game-was-likely-hidden-in-a-2021-remaster/'],
    },
    {
      id:'key-lento-liberty-memoir',title:'Read the Liberty City memoir',region:'leonida-keys',
      pin:'magazine-041',aliases:['Lethal by Design','GTA IV book','Jason house table'],
      summary:'During Chapter 1, read Lethal by Design at Jason’s house in Key Lento.',
      steps:[['Find the round table','Enter the house on Peach Palm Drive and look near the back door. The pin shows the Chapter 1 copy.'],
        ['Open the book','Read the memoir and look for its reference to Liberty City in 2008. Check your reading collection in the in-game Progress menu.']],
      source:'gta-6-secrets/gta-6-liberty-city-memoir-book',
      evidence:['Push Square','https://www.pushsquare.com/guides/gta-6-magazines-books-and-comics-locations'],
    },
    {
      id:'vespucci-film-car',title:'Find the green Penumbra FF',region:'vice-city',
      pin:'standout-vehicle-086',aliases:['Paul Walker car','Fast and Furious Eclipse','green tuner','Vespucci Island garage'],
      summary:'Look for the movie tribute in a villa garage on Vespucci Island, west of Vice Beach.',
      steps:[['Locate the villa garage','Start at the recorded vehicle pin on Vespucci Island. Use the attached capture to identify the car.'],
        ['Identify the special finish','Look for the bright green body, side graphics and rear wing. Mark this find once you have seen the tribute car.']],
      source:'gta-6-secrets/gta-6-paul-walker-eclipse-location',
      evidence:['Vice Keys','https://getvicekeys.com/guides/gta-6-paul-walker-car-location'],
    },
    {
      id:'trinity-apartments',title:'Visit Dexter’s apartment building',region:'vice-city',
      pin:'easter-egg-003',aliases:['Trinity Apartments','Dexter Morgan','Washington Island'],
      summary:'Visit the waterfront apartment block on Washington Island that recreates the setting of Dexter.',
      steps:[['Identify Trinity Apartments','In eastern Vice City, look near Vice Beach Top Fun Drones for the light-blue building with a rounded stairwell.'],
        ['Check the exterior','The apartment door is locked. Explore the rooftop and look along the dock for the references to the show.']],
      source:'gta-6-secrets/gta-6-dexter-apartment-location',
      evidence:['Dexerto','https://www.dexerto.com/gta/gta-6-players-find-dexters-apartment-serial-killer-kit-and-can-even-steal-his-boat-3429888/'],
    },
  ];
  for (const hunt of hunts) {
    const guide=addGuide(hunt.id,hunt.title,'Easter eggs',1,hunt.summary,hunt.steps,{
      region:hunt.region, aliases:hunt.aliases, source:base+hunt.source, sourceLabel:'Grind Coast', references:[hunt.evidence],
      checked:'2026-12-02', stepPaths:['#discover/'+hunt.pin], huntPin:hunt.pin,
    });
    companionGuides.push(guide);
    library.push(guide);
  }
})();
