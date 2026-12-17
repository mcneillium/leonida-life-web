/* Keep menu observations attached to their character, colour and seller. */
const shopKey = value => normalise(value).replaceAll(' ','');
const shopAliases = {
  lshairbeauty:'loriscotthairbeauty', pearlhairsalon:'pearlhousehairsalon',
  whswehaveshoes:'whs', portgellhornyardsale:'yardsalearthurmorganhat',
};
const sellerKey = name => shopAliases[shopKey(name)] || shopKey(name);
const styleById=new Map();
function indexOffers() {
  for(const item of [...styleItems,...meowStyleItems]) styleById.set(item.id,item);
  for(const [id,offers] of Object.entries(meowStyleOffers)) {
    const item=styleById.get(id);
    for(const offer of offers) {
      const [shop,area,who,price,,note]=offer;
      const exists=item.shops.some(([s,a,w,p,,n])=>sellerKey(s)===sellerKey(shop) && a===area &&
        normalise(w||item.who)===normalise(who||item.who) && (p===undefined?item.price:p)===price && (n||'')===(note||''));
      if(!exists) item.shops.push(offer);
    }
  }
}
const styleGroup=item=>item.kind==='Hairstyle'?'Hairstyles':'Clothes';
const styleHeroes=item=>item.who==='Both'?['Jason','Lucia']:['Jason','Lucia'].includes(item.who)?[item.who]:[];
const styleCharacter=item=>item.who==='Unrecorded'?'Character unrecorded':item.who;
const styleTitle=item=>[item.name,item.variant].filter(Boolean).join(' · ');
const stylePhotoFile=photo=>ASSETS+'meowdb-style/'+photo.file;
function styleCapture(item,who) {
  const photos=meowStylePhotos[item.id];
  if(!photos?.length) return null;
  if(!['Jason','Lucia'].includes(who)) return photos[0];
  return photos.find(p=>p.who===who) || photos.find(p=>!p.who) || null;
}
// Match another colour only when the garment, menu category and character agree.
const colourReferences=new Map();
const colourKey=(item,hero)=>JSON.stringify([item.name,item.kind,hero]);
function indexColours() {
  for(const item of styleById.values()){
    if(styleGroup(item)!=='Clothes' || !item.variant)continue;
    for(const photo of meowStylePhotos[item.id]||[]){
      const heroes=photo.who?[photo.who]:styleHeroes(item);
      for(const hero of heroes){
        const key=colourKey(item,hero);
        if(!colourReferences.has(key))colourReferences.set(key,{...photo,referenceColour:item.variant,who:hero});
      }
    }
  }
}
function garmentReference(item,who) {
  const photos=meowGarmentPhotos[item.id] || [];
  const direct=photos.find(p=>!['Jason','Lucia'].includes(who) || !p.who || p.who===who);
  if(direct || !item.variant)return direct;
  const heroes=styleHeroes(item).filter(h=>!['Jason','Lucia'].includes(who) || h===who);
  for(const hero of heroes){
    const shot=colourReferences.get(colourKey(item,hero));
    if(shot && shot.referenceColour!==item.variant)return shot;
  }
}
function referenceCaption(photo){
  return photo.referenceColour?'Shown in '+photo.referenceColour:'Garment photo · colour unconfirmed';
}
function styleFile(item,who) {
  const photo=styleCapture(item,who) || garmentReference(item,who);
  return photo?stylePhotoFile(photo):studioStyleFile(item);
}
function styleImageLabel(item,who) {
  if(styleCapture(item,who))return 'Gameplay capture';
  const ref=garmentReference(item,who);return ref?referenceCaption(ref):'Studio illustration';
}
const stylePrice=value=>Number.isFinite(value)?'$'+value.toLocaleString('en-US'):'Price unrecorded';
const styleBaseQuote=item=>item.priceRange?.length>1?item.priceRange.map(stylePrice).join(' – '):stylePrice(item.price);
const styleQuotes=new Map();
function styleQuote(item) {
  if(!styleQuotes.has(item.id)) {
    const prices=[item.price,...(item.priceRange||[]),...item.shops.map(row=>row[3])].filter(Number.isFinite);
    const low=Math.min(...prices),high=Math.max(...prices);
    const quote=low<high?stylePrice(low)+' – '+stylePrice(high):stylePrice(low);
    styleQuotes.set(item.id,quote);
  }
  return styleQuotes.get(item.id);
}
const styleProgressKey=(item,who)=>item.id+':'+who;
const linkedGarments=new Map();
const garmentStyles=new Map();
function linkPilotStyles() {
  const byName=new Map();
  for(const item of styleById.values()) {
    const key=shopKey(item.name);
    if(!byName.has(key)) byName.set(key,[]);
    byName.get(key).push(item);
  }
  for(const piece of garments) {
    const store=locations[piece.store], hair=piece.slot==='Hair';
    let item=byName.get(shopKey(piece.title))?.find(i=>styleHeroes(i).includes(piece.character) &&
      (hair?styleGroup(i)==='Hairstyles':shopKey(i.variant)===shopKey(piece.colour)));
    if(!item) {
      item={id:'pilot-'+piece.id,name:piece.title,variant:hair?'':piece.colour,who:piece.character,
        price:piece.price,kind:hair?'Hairstyle':piece.menu,shops:[],source:piece.source,image:'',note:''};
      styleById.set(item.id,item);
    }
    if(!item.shops.some(([s,,who,p])=>sellerKey(s)===sellerKey(store.title) &&
        (!who || who.toLowerCase()===piece.character.toLowerCase()) && (p===undefined?item.price:p)===piece.price))
      item.shops.push([store.title,'',piece.character,piece.price,piece.source]);
    garmentStyles.set(piece.id,item);
    const key=styleProgressKey(item,piece.character);
    if(!linkedGarments.has(key)) linkedGarments.set(key,[]);
    linkedGarments.get(key).push(piece.id);
  }
}
function indexStyles() {
  for(const index of [styleById,colourReferences,styleQuotes,linkedGarments,garmentStyles]) index.clear();
  indexOffers();
  indexColours();
  linkPilotStyles();
}
indexStyles();

function validStyleChecklist(value) {
  return plain(value) && Object.entries(value).every(([key,tick])=>{
    const [id,who,...rest]=key.split(':'),item=styleById.get(id);
    const eligible=item ? styleHeroes(item).includes(who) : Object.hasOwn(archivedStyles,id) &&
      ['Jason','Lucia'].includes(who) && [who,'Both'].includes(archivedStyles[id]);
    return !rest.length && eligible && typeof tick==='boolean';
  });
}
function styleOwned(item,who) {
  const key=styleProgressKey(item,who);
  return state.styleChecklist[key] ?? (linkedGarments.get(key)||[]).some(id=>state.owned.includes(id));
}
function styleToggle(item,who) {
  const key=styleProgressKey(item,who);
  return '<label class="shop-tick"><input type="checkbox" data-style-check="'+esc(key)+'" '+
    (styleOwned(item,who)?'checked':'')+'> '+(styleGroup(item)==='Hairstyles'?'Tried':'Collected')+' as '+esc(who)+'</label>';
}
document.addEventListener('change',event=>{
  const input=event.target.closest('[data-style-check]');
  if(!input) return;
  const [id,who]=input.dataset.styleCheck.split(':'),item=styleById.get(id);
  if(!item || !styleHeroes(item).includes(who)) return;
  const key=styleProgressKey(item,who),previous=state.styleChecklist[key],oldOwned=state.owned;
  state.styleChecklist[key]=input.checked;
  if(styleGroup(item)==='Clothes') {
    const ids=linkedGarments.get(key)||[];
    state.owned=state.owned.filter(k=>!ids.includes(k));
    if(input.checked) state.owned.push(...ids);
  }
  if(!save()) {
    if(previous===undefined) delete state.styleChecklist[key];else state.styleChecklist[key]=previous;
    state.owned=oldOwned;input.checked=styleOwned(item,who);
  }
});

let sellerIndex;
const otherVendors=new Map();
function styleStores() {
  if(sellerIndex) return sellerIndex;
  sellerIndex=new Map();
  for(const pin of discoveryRecords().rows) {
    const match=pin.name.split(' - ')[0],key=sellerKey(match);
    if(['shop','food','leisure','landmark'].includes(pin.kind) || pin.type==='Named place') {
      const full=sellerKey(pin.name);
      if(!otherVendors.has(full)) otherVendors.set(full,[]);
      if(!otherVendors.get(full).some(p=>p.x===pin.x && p.y===pin.y)) otherVendors.get(full).push(pin);
    }
    if(!/^(clothing|haircut|footwear|ammu-nation)-/.test(pin.id) && !['yardsalearthurmorganhat','kinggatoradventuregolf'].includes(key)) continue;
    if(!sellerIndex.has(key)) sellerIndex.set(key,[]);
    sellerIndex.get(key).push(pin);
  }
  return sellerIndex;
}
function styleBranches(shop,area) {
  const key=sellerKey(shop);
  let candidates=styleStores().get(key)||otherVendors.get(key)||[];
  if(!candidates.length && shop.includes(' - ')) {
    const [chain,district]=shop.split(' - ');
    candidates=(sellerIndex.get(sellerKey(chain))||[]).filter(pin=>{
      const branch=pin.name.split(' - ')[1]||'';
      return shopKey(branch.replace(/\s+\d+$/,''))===shopKey(district);
    });
  }
  if(!area) return candidates;
  const district=normalise(area.split(' (')[0]);
  // The source identifies the mall but the community pins only identify its district.
  return candidates.filter(p=>[p.name,p.area,p.district].some(v=>normalise(v).includes(district)));
}
function styleShopRows(item) {
  const mapped=new Set();
  const offers=item.shops.map(offer=>{
    const [shop,area]=offer,pins=styleBranches(shop,area);
    return {offer,pins,approx:area.includes('(') || pins.length>1};
  });
  // Show a confirmed branch before a general chain offer that also lists that pin.
  offers.sort((a,b)=>Number(a.approx)-Number(b.approx));
  return offers.map(({offer,pins,approx})=>{
    const [shop,area,who,price,,note]=offer;
    const href=pin=>discoveryPinHref(pin.id)+'/style/'+item.id;
    const links=pins.filter(pin=>!mapped.has(pin.id));
    for(const pin of links) mapped.add(pin.id);
    return '<li><strong>'+esc(shop)+'</strong><small>'+esc([area,who && who[0].toUpperCase()+who.slice(1),price!==undefined?stylePrice(price):styleBaseQuote(item),note].filter(Boolean).join(' · '))+'</small>'+
      (approx && pins.length?'<p>Mapped branches'+(area?' in this district':'')+'. Exact branch for this offer is unconfirmed.</p>':'')+
      (pins.length?links.map(p=>catalogAnchor(href(p),pins.length===1 && !approx?'Show shop on map · '+(discoveryArea(p)||p.name):p.name,'class="shop-map-link"')+pinPreviewButton(href(p),p.name)).join(''):
        '<p>Pin unconfirmed for this seller'+(area?' in '+esc(area):'')+'.</p>')+
      '</li>';
  }).join('');
}
function styleComplete(item) {
  return Boolean(item.shops.some(([name,area,,price])=>
    Number.isFinite(price===undefined?item.price:price) && !area.includes('(') && styleBranches(name,area).length===1));
}
function styleVariants(item) {
  if(!item.variant) return '';
  const options=[...styleById.values()].filter(other=>other.variant && shopKey(other.name)===shopKey(item.name) &&
    (item.who===other.who || styleHeroes(item).some(h=>styleHeroes(other).includes(h))));
  if(options.length<2) return '';
  return '<label class="shop-variant">Colourway<select id="shop-variant">'+choices(options.map(r=>[r.id,r.variant+' · '+r.who]),item.id)+'</select></label>';
}
document.addEventListener('change',event=>{
  if(event.target.id==='shop-variant' && styleById.has(event.target.value)) navigate('#catalog/style/'+event.target.value);
});
function styleShopTargets(item) {
  const pins=new Map();
  for(const [shop,area] of item.shops) {
    const matches=styleBranches(shop,area);
    if(matches.length!==1 || area.includes('(')) return null;
    pins.set(matches[0].id,matches[0]);
  }
  return pins;
}
function styleQuickMap(item) {
  if(!item.shops.length) return '';
  const pins=styleShopTargets(item);
  if(!pins) return '<button type="button" class="button shop-jump">View sellers and map pins</button>';
  if(pins.size!==1) return '<button type="button" class="button shop-jump">Choose a shop on the map</button>';
  const [pin]=pins.values();
  // A seller the story setting leaves out is not named on the button (SECFIX27-10); the list below still has the shop.
  if(!storyPinShown(pin)) return '<button type="button" class="button shop-jump">View sellers and map pins</button>';
  const path=discoveryPinHref(pin.id)+'/style/'+item.id;
  return catalogAnchor(path,'Map · '+pin.name,'class="button primary shop-direct"')+pinPreviewButton(path,pin.name);
}
document.addEventListener('click',event=>{
  if(event.target.closest('.shop-jump')) document.querySelector('#shop-sellers-title')?.focus();
});
function styleGallery(item) {
  const photos=meowStylePhotos[item.id]||[],references=meowGarmentPhotos[item.id]||[];
  const figure=(p,lazy,reference=false)=>{
    const description=reference?item.name:styleTitle(item);
    const caption=[reference?referenceCaption(p):'Gameplay capture',p.who,p.shop].filter(Boolean).join(' · ');
    return '<figure class="'+(reference?'shop-garment-reference':'shop-photo')+'">'+
      picture(stylePhotoFile(p),[description,caption].join(' · '),'',lazy)+'<figcaption>'+esc(caption)+'</figcaption></figure>';
  };
  const ref=garmentReference(item);
  const primary=photos.length?figure(photos[0],false):ref?figure(ref,false,true):'<figure class="shop-photo">'+
    picture(studioStyleFile(item),'Studio illustration for '+styleTitle(item),'',false)+
    '<figcaption>Studio illustration · ELPABLO Studios · Appearance approximate</figcaption></figure>';
  const additional=photos.length>1?'<details><summary>More captures ('+(photos.length-1)+')</summary>'+
    photos.slice(1).map(p=>figure(p,true)).join('')+'</details>':'';
  const rest=photos.length?references:references.slice(1);
  const garment=rest.length?'<details class="garment-views"><summary>Garment photos · colour unconfirmed</summary>'+
    rest.map(p=>figure(p,true,true)).join('')+'</details>':'';
  return '<div class="shop-gallery">'+primary+additional+garment+'</div>';
}
function styleArticle(item) {
  const photo=styleGallery(item);
  const shopRows=styleShopRows(item);
  return '<div class="shop-quick">'+styleQuickMap(item)+' <a class="button quiet" href="#assistant/style/'+encodeURIComponent(item.id)+'">Ask Intel about this item</a> <button type="button" class="button" data-preferences="narration">Read aloud</button></div><div class="shop-detail">'+photo+'<div><p class="kicker">'+esc(item.kind||'Clothing')+' · '+esc(styleCharacter(item))+'</p><p class="shop-price">'+esc(styleQuote(item))+'</p>'+
    styleVariants(item)+(item.note?'<p>'+esc(item.note)+'</p>':'')+
    '<div class="shop-collection">'+styleHeroes(item).map(who=>styleToggle(item,who)).join('')+'</div>'+
    '<h2 tabindex="-1" id="shop-sellers-title">Where to get it</h2>'+(shopRows?'<ul class="shop-sellers">'+shopRows+'</ul>':'<p>No retail seller is recorded for this item.</p>')+
    '<details><summary>About prices</summary><p>Prices are in-game menu observations. A discount, character or colour can change what you see.</p></details></div></div>';
}
function styleOfferAtPin(item,pin) {
  if(!item || !pin) return null;
  const exactQuotes=new Set(),chainQuotes=new Set();
  for(const [shop,area,,price] of item.shops) {
    const branches=styleBranches(shop,area);
    if(!branches.some(branch=>branch.id===pin.id)) continue;
    const quotes=branches.length===1 && !area.includes('(')?exactQuotes:chainQuotes;
    quotes.add(price===undefined?styleBaseQuote(item):stylePrice(price));
  }
  const quotes=exactQuotes.size?exactQuotes:chainQuotes;
  return quotes.size?{price:[...quotes].join(' / '),precise:exactQuotes.size>0}:null;
}
function styleMapCard(view) {
  const parsed=discoveryRoute(),item=styleById.get(parsed.style);
  const offer=styleOfferAtPin(item,view.active);
  if(!offer) return '';
  return '<section class="shop-map-card" aria-label="Shopping checklist">'+picture(styleFile(item),'')+
    '<div><small>Shopping for · '+esc(offer.price)+' · '+esc(styleImageLabel(item))+(offer.precise?'':' · Availability at this branch unconfirmed')+'</small>'+
    catalogAnchor('#catalog/style/'+item.id,styleTitle(item))+'<div>'+styleHeroes(item).map(who=>styleToggle(item,who)).join('')+'</div></div></section>';
}
function styleTile(doc,who) {
  const item=doc.data.style;
  return '<a href="'+esc(doc.path)+'">'+picture(styleFile(item,who),styleTitle(item))+'<small class="capture-label">'+esc(styleImageLabel(item,who))+'</small>'+
    '<strong>'+esc(doc.title)+'</strong><small>'+esc(styleCharacter(item)+' · '+styleQuote(item))+
    (styleHeroes(item).some(w=>styleOwned(item,w))?' · ✓ In collection':'')+'</small></a>';
}
