const leonidaPeopleSource = 'https://www.rockstargames.com/VI/only-in-leonida/';
const leonidaPeople = [
  {id:'jason-duval', name:'Jason Duval', role:'Army veteran', source:'jason', photo:'jason-duval-02', wallpaper:'jason-and-lucia-rooftop', place:'leonida-keys',
    bio:'After leaving the Army, Jason worked for smugglers in the Leonida Keys. Brian gives him a place to live in exchange for help.'},
  {id:'lucia-caminos', name:'Lucia Caminos', role:'Raised in Liberty City', source:'lucia', photo:'lucia-caminos-01', wallpaper:'jason-and-lucia-beach',
    bio:'Lucia learned to fight from her father. After her release from Leonida Penitentiary, she sets out to build the life her mother imagined in Liberty City.'},
  {id:'cal-hampton', name:'Cal Hampton', role:'Jason’s friend', source:'cal', photo:'cal-hampton-03', wallpaper:'cal-hampton',
    bio:'Jason’s friend Cal also knows Brian. At home he listens in on the Coast Guard and follows his suspicions online.'},
  {id:'boobie-ike', name:'Boobie Ike', role:'Vice City businessman', source:'boobie', photo:'boobie-ike-01', wallpaper:'boobie-ike', place:'vice-city',
    bio:'In Vice City, Boobie has interests in property, nightlife and recording. He and Dre’Quan are partners in Only Raw Records.'},
  {id:'drequan-priest', name:'Dre’Quan Priest', role:'Only Raw Records', source:'drequan', photo:'drequan-priest-03', wallpaper:'dre-quan-priest', place:'vice-city',
    bio:'Dre’Quan booked performers for Boobie’s club. Signing Real Dimez gives him a new way into the Vice City music business.'},
  {id:'real-dimez', name:'Real Dimez', role:'Bae-Luxe and Roxy', source:'dimez', photo:'real-dimez-04', wallpaper:'real-dimez',
    bio:'Bae-Luxe and Roxy have known each other since high school. The rap duo recorded a hit with DWNPLY before signing to Only Raw Records.'},
  {id:'raul-bautista', name:'Raul Bautista', role:'Bank robber', source:'raul', photo:'raul-bautista-01', wallpaper:'raul-bautista',
    bio:'Raul recruits for his bank robbery crew. Rockstar describes a veteran whose willingness to take risks puts growing pressure on the people around him.'},
  {id:'brian-heder', name:'Brian Heder', role:'Keys smuggler', source:'brian', photo:'brian-heder-04', wallpaper:'brian-heder', place:'leonida-keys',
    bio:'Brian and his wife Lori run a boatyard in the Keys. Jason stays at one of Brian’s properties and helps him collect locally.'}
];
// Rockstar labels these as regional photographs. The images do not supply coordinates.
const leonidaPlaceFrames = [
  ['vice-city','vice-city-15'], ['leonida-keys','leonida-keys-01'],
  ['port-gellhorn','port-gellhorn-01'], ['ambrosia','ambrosia-02'],
  ['grassrivers','grassrivers-03'], ['mount-kalaga-national-park','mount-kalaga-national-park-05']
];
function leonidaPeoplePhoto(key) {
  return releasePhotos.find(photo => photo.id === 'rsg-release-' + key);
}
function leonidaPeoplePath(person) { return '#legacy/people/' + person.id; }
function leonidaPlacePath(id) { return '#legacy/people/place/' + id; }
function leonidaPlaceSource(id) { return leonidaPeopleSource + (id === 'mount-kalaga-national-park' ? 'kalaga' : id); }
function leonidaPhotoTile(photo, path, name, subtitle) {
  return '<a class="cast-tile" data-action="museum-link" href="' + esc(path) + '"><img width="400" height="225" loading="lazy" decoding="async" src="' +
    esc(hdImageFile(photo,'thumb')) + '" alt=""><span class="cast-tile-copy">' + (subtitle ? '<small>' + esc(subtitle) + '</small>' : '') + '<strong>' +
    esc(name) + '</strong></span></a>';
}
function leonidaPeopleTile(person) {
  return leonidaPhotoTile(leonidaPeoplePhoto(person.photo), leonidaPeoplePath(person), person.name, person.role);
}
function leonidaPeopleShelf() {
  return '<section class="cast-shelf"><header><h2>People &amp; Places</h2>' + castLink('#legacy/people','Explore the collection →') +
    '</header><div class="cast-grid">' + leonidaPeople.slice(0,4).map(leonidaPeopleTile).join('') + '</div></section>';
}
function leonidaPeopleCatalog(register) {
  register('GTA VI People & Places','App destinations','Rockstar character and region photographs','#legacy/people',{},'Leonida cast portraits landscapes');
  for (const person of leonidaPeople) {
    const photo = leonidaPeoplePhoto(person.photo);
    register(person.name, 'GTA VI cast', 'Rockstar character profile', leonidaPeoplePath(person),
      {media:[hdImageFile(photo,'thumb'),photo.caption]}, person.bio);
  }
  for (const [id,key] of leonidaPlaceFrames) {
    const region = regions.find(row => row.id === id), photo = leonidaPeoplePhoto(key);
    register(region.title + ' · People & Places','GTA VI regions','Rockstar regional photograph and postcard',leonidaPlacePath(id),
      {media:[hdImageFile(photo,'thumb'),photo.caption]},photo.caption);
  }
}
function leonidaPeopleCredits(add) {
  for (const person of leonidaPeople) add(leonidaPeopleSource + person.source, person.name + ' · Rockstar Games character profile');
  for (const [id] of leonidaPlaceFrames) add(leonidaPlaceSource(id),regions.find(row => row.id === id).title + ' · Rockstar Games region');
}
function renderLeonidaPeople(id, placeId) {
  const directory = '<nav class="cast-breadcrumb" aria-label="People and places">' +
    castLink('#legacy/game/vi','Grand Theft Auto VI') + castLink('#legacy/people','People & Places') + '</nav>';
  const place = id === 'place' && leonidaPlaceFrames.find(([key]) => key === placeId);
  const person = leonidaPeople.find(row => row.id === id);
  if (!person && !place) {
    main.innerHTML = '<div class="museum cast-room"><header class="cast-room-header"><div>' + kicker('Grand Theft Auto VI') +
      '<h1 tabindex="-1">People &amp; Places</h1></div>' + castLink('#legacy/game/vi','Release archive →') +
      '</header><section class="cast-shelf"><header><h2>The cast</h2></header><div class="cast-grid">' +
      leonidaPeople.map(leonidaPeopleTile).join('') + '</div></section><section class="cast-shelf"><header><h2>Across Leonida</h2></header><div class="cast-grid">' +
      leonidaPlaceFrames.map(([key,frame]) => leonidaPhotoTile(leonidaPeoplePhoto(frame),leonidaPlacePath(key),regions.find(row => row.id === key).title)).join('') +
      '</div></section></div>';
    return;
  }
  const region = place && regions.find(row => row.id === place[0]);
  const photo = leonidaPeoplePhoto(person ? person.photo : place[1]);
  const wallpaper = wallpaperByPlate.get((person ? person.wallpaper : region.id + '-postcard') + '-landscape');
  const title = person ? person.name : region.title;
  const link = (path,label) => '<a class="cast-release" ' + (path.startsWith('#hd/') ? 'data-action="museum-photo" ' : '') + 'href="' + esc(path) + '">' + esc(label) + '</a>';
  const related = place ? leonidaPeople.filter(row => row.place === region.id) : [];
  main.innerHTML = '<article class="museum cast-room">' + directory + '<div class="cast-feature"><figure><a data-action="museum-photo" href="' +
    hdImagePath(photo) + '" aria-label="Open ' + esc(photo.title) + ' in 4K"><img width="1200" height="675" src="' +
    esc(hdImageFile(photo,'screen')) + '" alt="' + esc(photo.caption) + '"></a><figcaption>' + esc(photo.title) +
    ' · Rockstar Games</figcaption></figure><div class="cast-dossier">' + kicker(person ? 'GTA VI cast' : 'GTA VI region') +
    '<h1 tabindex="-1">' + esc(title) + '</h1><p>' + esc(person ? person.bio : photo.caption) +
    '</p>' + earlySourceButton(title + ' · Rockstar Games ' + (person ? 'character profile' : 'region')) + '</div></div>' +
    '<section class="cast-release-list"><h2>Explore ' + esc(title) + '</h2><div>' + link(hdImagePath(photo),'Open 4K photograph') +
    link(hdImagePath(wallpaper),wallpaper.title + ' · wallpaper') +
    (person ? link('#assistant/people/' + person.id,'Ask Dispatch about ' + (person.id === 'real-dimez' ? person.name : person.name.split(' ')[0])) : '') +
    (place ? link('#atlas/' + region.id,'Open region in the atlas') : person.place ? link(leonidaPlacePath(person.place),regions.find(row => row.id === person.place).title + ' · region') : '') +
    '</div></section>' + (related.length ? '<section class="cast-shelf"><header><h2>People in ' + esc(title) +
      '</h2></header><div class="cast-grid">' + related.map(leonidaPeopleTile).join('') + '</div></section>' : '') + '</article>';
}
