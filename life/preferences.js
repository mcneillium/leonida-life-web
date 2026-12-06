/* Studio interpretations of series artwork. Each title links to its reference in the Legacy collection. */
const studioLooks = {
  pause:['#171820','#262631','#efbad7','#d7d8e0','Barlow Condensed'],
  studio:['#111315','#292e32','#ff712c','#7bedda','Barlow Condensed'],
  gta:['#211512','#44302a','#ffb344','#fa7953','Bungee'],
  london69:['#0c1727','#243752','#ef8279','#9dbfea','Georgia'],
  london61:['#201c14','#42392b','#e2cc83','#a5c8ae','Georgia'],
  gta2:['#1c1911','#40392c','#efb545','#b6ca82','IBM Plex Mono'],
  iii:['#111a22','#293944','#b0c7d7','#f1c775','Bungee'],
  vice:['#211527','#442d49','#ff9acb','#7ee3e3','Yellowtail'],
  advance:['#151e18','#293d2f','#b9db72','#e1c587','IBM Plex Mono'],
  sa:['#211c14','#40382b','#e9bb76','#add895','UnifrakturMaguntia'],
  lcs:['#111c24','#2a3946','#9accdf','#e6bd84','Barlow Condensed'],
  vcs:['#271a27','#483044','#fa9cc3','#a9dced','Yellowtail'],
  iv:['#17191c','#323437','#cbd0d5','#bad9de','Barlow Condensed'],
  lost:['#211715','#40302d','#e79680','#d2c2a5','Barlow Condensed'],
  ctw:['#201515','#432c29','#ff9d75','#e8cf76','Bungee'],
  tony:['#201327','#402944','#eaa1e8','#a3d6ff','Monoton'],
  v:['#111d17','#293d31','#a5d3a1','#e2d7a4','Georgia'],
  online:['#201417','#402a30','#ff8b94','#dbccab','Bungee'],
  trilogy:['#1c1824','#393046','#e7b680','#c2b5ed','Barlow Condensed'],
  vi:['#211527','#412c49','#ffad93','#e8a5e2','Yellowtail']
};
function activeLook(field) {
  const value=state.appearance?.[field];
  return Object.hasOwn(studioLooks,value)?value:'studio';
}
function applyAppearance() {
  // Titles always use the studio face. The "Title font" setting (faces in the style of each release's logo)
  // was withdrawn on 5 December 2026; a saved choice stays in the playthrough but is no longer applied.
  const root=document.documentElement, scheme=activeLook('palette'), font='studio';
  const [ink,panel,accent,second]=studioLooks[scheme];
  const surface=scheme==='studio'?'#1b1e20':ink;
  for(const [key,val] of Object.entries({'--ll-ink':ink,'--ll-panel':panel,'--ll-asphalt':surface,'--surface':surface,
    '--surface-2':panel,'--ll-signal':accent,'--ll-tide':second,'--ll-coral':second})) root.style.setProperty(key,val);
  const face=studioLooks[font][4];
  root.style.setProperty('--ll-display','"'+face+'",Impact,system-ui');
  root.style.setProperty('--ll-body',face==='IBM Plex Mono'?'"IBM Plex Mono",monospace':face==='Georgia'?'Georgia,serif':'Inter,system-ui,sans-serif');
  root.dataset.studioPalette=scheme;
}
function appearancePanel(field) {
  const palette=field==='palette';
  return '<p>'+ (palette?'Choose a colour scheme inspired by a GTA release.':'Choose a GTA-inspired title style. The font family appears beside each game.')+'</p>'+
    '<fieldset class="era-options"><legend class="sr-only">'+(palette?'Colour scheme':'Title font')+'</legend>'+
    [['pause','Graphite'],['studio','ELPABLO Studios'],...legacyGames.map(g=>[g.id,g.title])].filter(([key])=>Object.hasOwn(studioLooks,key)).map(([key,title])=>{
      const v=studioLooks[key],selected=activeLook(field)===key;
      const sample=palette?'<span class="era-swatches" aria-hidden="true">'+[v[1],v[2],v[3]].map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>':
        '<span class="era-font" aria-hidden="true" style="font-family:'+esc(v[4])+',serif">Aa</span>';
      return '<label>'+sample+'<span>'+esc(title)+(palette?'':'<small>'+esc(v[4])+'</small>')+'</span><input type="radio" name="'+field+'" data-appearance="'+field+'" value="'+key+'" '+(selected?'checked':'')+'></label>';
    }).join('')+'</fieldset>';
}
document.addEventListener('change',event=>{
  const field=event.target.dataset.appearance;
  if(!['palette','typeface'].includes(field)||!Object.hasOwn(studioLooks,event.target.value))return;
  state.appearance={...state.appearance,[field]:event.target.value};applyAppearance();save();
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-preferences]');
  if(button) openUtility(button.dataset.preferences);
});
