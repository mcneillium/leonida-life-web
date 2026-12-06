hdPhotos.push(...publisherScenes);

function renderPublisherScenes(header) {
  const regionNames = new Set(['Vice City','Leonida Keys','Grassrivers','Port Gellhorn','Ambrosia','Mount Kalaga']);
  const section = (title,items) => '<section><h2>'+title+'</h2><div class="hd-grid">'+hdTiles(items)+'</div></section>';
  main.innerHTML = header + section('Across Leonida',publisherScenes.filter(item=>regionNames.has(item.region))) +
    section('People and scenes',publisherScenes.filter(item=>!regionNames.has(item.region))) +
    '<section><h2>Rockstar motion artwork</h2><div class="scene-films">' + publisherSequences.map(item =>
      '<figure><video controls playsinline preload="none" aria-label="'+esc(item.title)+'" poster="'+esc(item.poster)+
      '" src="'+esc(item.file)+'"></video><figcaption>'+esc(item.title)+' · '+item.seconds+' s</figcaption></figure>').join('') +
    '</div></section><section><h2>From the production archive</h2>'+
    '<p>Rockstar donated development material from GTA VI to the Bibliothèque nationale de France. Its December 2026 press dossier describes a nearby display at mk2 Bibliothèque featuring a Vice City Manatees helmet, jersey and football alongside character clothing. The display runs from 3 to 30 December.</p>'+
    '<a class="button quiet" href="#credits" data-action="drawer-link">Production sources in Credits</a></section></div>';
  syncHdDetail('scenes');
}
