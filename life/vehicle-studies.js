const studyAngles = [
  ['three-quarter','Three-quarter'],['front','Front'],['rear','Rear'],['side-left','Left side'],['side-right','Right side'],
];
const carStudies = [
  {id:'zorrusso',name:'Granforma Zorrusso',pins:['vehicle-request-013','vehicle-spawn-055'],aliases:'car wish list'},
  {id:'tsunami-zorrusso',name:'Granforma Tsunami Zorrusso',pins:['standout-vehicle-068']},
  {id:'toros',name:'Pegassi Toros',pins:['vehicle-spawn-027','vehicle-spawn-072','vehicle-spawn-114']},
  {id:'twinstripe-vigero',name:'Declasse Twinstripe Vigero',pins:['standout-vehicle-088']},
  {id:'comet-s2',name:'Pfister Comet S2',pins:['vehicle-spawn-119']},
  {id:'comet-s2-cabrio',name:'Pfister Comet S2 Cabrio',pins:[]},
];
const studyFile=(id,angle)=>ASSETS+'vehicle-studies/'+id+'/'+angle+'.webp';

function carStudyArticle(study) {
  const frames=studyAngles.map(([angle,label])=>'<figure>'+picture(studyFile(study.id,angle),study.name+' · '+label)+
    '<figcaption>'+esc(label)+'</figcaption></figure>').join('');
  const tabs=studyAngles.map(([angle,label],i)=>'<button type="button" aria-pressed="'+(i===0)+'" data-angle="'+i+'">'+label+'</button>').join('');
  const pins=study.pins.map(id=>discoveryRecords().byId.get(id)).filter(Boolean);
  const spots=pins.map(pin=>'<li><div><strong>'+esc(discoveryName(pin))+'</strong><small>'+esc(discoveryArea(pin) || 'Recorded vehicle location')+'</small></div>'+
    pinPreviewButton(discoveryPinHref(pin.id),discoveryName(pin))+'</li>').join('');
  return '<section class="vehicle-study"><div class="study-film" tabindex="0" aria-label="Five illustrated views of '+esc(study.name)+'">'+frames+
    '</div><div class="study-angles" aria-label="Choose an angle">'+tabs+'</div><p class="fine">Fan illustrations. Bodywork and trim are interpreted.</p></section>'+
    (spots?'<h2>Find it in Leonida</h2><ul class="study-pins">'+spots+'</ul>':'<p>This catalog has no matched location for the Cabrio.</p>')+
    (study.id==='zorrusso' && allowed(findItem('guide','randys-wish-list'),state)?catalogAnchor('#guides/guide/randys-wish-list','Open Randy’s car checklist','class="button primary"'):'');
}

function mountCarStudy() {
  const film=main.querySelector('.study-film');
  const buttons=Array.from(main.querySelectorAll('.study-angles button'));
  const current=()=>Math.round(film.scrollLeft/Math.max(1,film.clientWidth));
  const select=i=>film.scrollTo({left:Math.max(0,Math.min(buttons.length-1,i))*film.clientWidth,behavior:reduced.matches?'instant':'smooth'});
  for(const button of buttons) button.onclick=()=>select(Number(button.dataset.angle));
  film.onscroll=()=>buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===current())));
  film.onkeydown=e=>{
    if(e.key==='ArrowLeft' || e.key==='ArrowRight'){
      e.preventDefault();
      select(current()+(e.key==='ArrowRight'?1:-1));
    }
  };
}

const vehicleProfileKey = name => name.replace(/[’‘]/g,"'").toLowerCase();
const vehicleProfileByName = new Map(vehicleProfileRows.map(row=>[vehicleProfileKey(row[0]),row]));
function vehicleProfilePhoto(name) {
  const row=vehicleProfileByName.get(vehicleProfileKey(name));
  if(!row)return null;
  const path=ASSETS+'vehicle-profiles/'+row[1]+'.webp';
  return [path,path,row[4],row[5],'Grind Coast · fan illustration','https://grindcoast.com/gta-6-vehicles-checklist'];
}
