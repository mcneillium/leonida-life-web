const wallpaperCaptions={
  'jason-and-lucia-rooftop':'Jason and Lucia stand above the city at dusk.',
  'jason-and-lucia-lock-and-load':'Lucia sits on the wing of a red car as Jason stands alongside her.',
  'the-album-cover-art':'Jason and Lucia lean against a car under the lettering for The Album.',
  'jason-and-lucia-robbery':'Jason pulls his face covering into place beside Lucia under a violet sky.',
  'official-cover-art':'A grid of illustrated scenes surrounds the GTA VI cover logo.',
  'jason-and-lucia-beach':'Lucia rests her head against Jason as the sun sets over the beach.',
  'jason-and-lucia-02':'Jason and Lucia stand together at a waterside dock.',
  'jason-and-lucia-01':'The couple sit on a green car among palm trees and pastel buildings.',
  'jason-and-lucia-motel':'Jason and Lucia sit on a bed in a sunlit motel room.',
  'cal-hampton':'Cal sits on a boat with a drink in his hand.',
  'boobie-ike':'Boobie Ike wears sunglasses and a red jacket in a nightclub.',
  'dre-quan-priest':'Dre’Quan sits on a vehicle outside Jack of Hearts.',
  'real-dimez':'The two members of Real Dimez pose in bright jackets and jeans.',
  'raul-bautista':'Raul wears a pale suit and carries a brown shoulder bag.',
  'brian-heder':'Brian leans over a map laid out on a table.',
  'vice-city-postcard':'The Vice City postcard frames the skyline across the water.',
  'leonida-keys-postcard':'The Leonida Keys postcard looks down over blue water and islands.',
  'port-gellhorn-postcard':'Streetlights glow beneath the Port Gellhorn postcard lettering.',
  'ambrosia-postcard':'An orange sky backlights Ambrosia’s industrial skyline.',
  'grassrivers-postcard':'The Grassrivers postcard looks across wetlands lit by the setting sun.',
  'mount-kalaga-national-park-postcard':'Trees and a rocky stream fill the Mount Kalaga postcard.',
};
const wallpaperByPlate=new Map(wallpaperOriginals.map(original=>{
  const plate=betaPlates.find(p=>p.id===original.plateId);
  const subject=plate.id.replace(/-(landscape|phone)$/,'').replace(/-with-logos?$/,'');
  const item={...original,id:'wallpaper-'+plate.id,collection:'wallpapers',title:plate.title,
    region:plate.variant==='phone'?'Phone':'Landscape',series:plate.variant==='phone'?'Phone':'Landscape',
    caption:wallpaperCaptions[subject],subject,original:plate.original,source:plate.source,author:'Rockstar Games'};
  hdPhotos.push(item);
  return [plate.id,item];
}));
function wallpaperActions(item){
  const variant=item.series==='Phone'?'landscape':'phone';
  const other=wallpaperByPlate.get(item.subject+'-'+variant);
  return action('save-plate','Save '+item.series.toLowerCase()+' original','',item.plateId)+
    (other?'<a href="'+hdImagePath(other)+'" data-action="drawer-link">'+(other.series==='Phone'?'Phone composition':'Landscape composition')+'</a>':'');
}
