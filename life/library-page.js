// One record of the reference library as a page: picture, what it is, what to do, facts and ratings, gallery, what to read next.
// gtabase.js has the data and decides what the story setting allows; life/library.css has the look.
// The text of GTA VI records is our own (life/own-words/README.md).

// Labels as a player would say them. A label that is not here is shown as it is.
const libraryLabels = {
  'Mission Number': 'Mission number', 'Mission Type': 'Type', 'Mission Giver': 'From', 'Protagonist (Playable)': 'You play', 'Featuring': 'With',
  'How To Unlock': 'How to get it', 'Available After Mission (Story Mode)': 'Available after', 'Story Mode Price': 'Price', 'Sell Value (Stolen)': 'Sells for, stolen',
  'Can Be Registered': 'Can be registered', 'Model Year': 'Year', 'Vehicle Class': 'Class', 'Manufacturer': 'Maker', 'Mass / Weight': 'Weight', 'Drive Train': 'Drive',
  'Based on (Real Life)': 'Looks like', 'Specialist': 'Mod shop type', 'Specialist (Mod Shop)': 'Mod shop', 'Storage': 'Weapon storage', 'Body Condition': 'Usual condition', 'Base Model': 'Based on',
  'Variant / Conversion': 'Versions', 'Standout Set': 'Standout set', 'Security': 'Lock', 'Access': 'Opens with', 'Required for 100%': 'Counts for 100%', 'Weapon Class': 'Class',
  'Ammo Capacity': 'Magazine', 'Extended Ammo': 'Extended magazine', 'Acquisition Method': 'Sold at', 'Notable Owners': 'Used by', 'Game Edition': 'Edition', 'In-Game Group': 'Group',
  'Animal Class': 'Class', 'Animal Species': 'Species', 'Recommended Weapon': 'Best weapon', 'Scientific Name': 'Scientific name', 'Performer / Actor': 'Played by', 'Also Known As': 'Also known as',
  'Property Type': 'Type', 'Property Style': 'Style', 'Vehicles Capacity': 'Spaces', 'Parked Vehicles': 'Comes with', 'State / Region': 'County', 'Property / Safehouse': 'Homes',
  'Group Type': 'Type', 'Faction Type': 'Kind', 'Gang Colors': 'Colours', 'Music Genre': 'Music', 'Radio Host': 'Hosts', 'Radio Frequency': 'Frequency', 'Vehicle Features': 'Features', 'Born In Year': 'Born',
};
const libraryValues = {
  'Mandatory Mission': 'Main story', 'Optional (Side Mission)': 'Side mission', 'Optional (Missable)': 'Optional, can be missed', 'Strangers and Freaks': 'Stranger', 'Stranger & Freaks': 'Stranger',
  'Modern (May Need Key Cloner)': 'Modern, may need a key cloner', 'Advanced (Key Cloner)': 'Advanced, needs a key cloner', 'Keyless (Key Cloner)': 'Keyless, needs a key cloner',
  'SMG': 'Submachine guns', 'LMG': 'Machine guns', 'Super': 'Supercars', 'Muscle': 'Muscle cars', 'Sports': 'Sports cars', 'Emergency': 'Emergency vehicles', 'Utility': 'Utility vehicles',
};
const libraryValue = value => libraryValues[value] || value.split(', ').map(part => libraryValues[part] || part).join(', ');
// What one record is, on a card.
const libraryKinds = {Articles: 'Guide', Guides: 'Guide', Vehicles: 'Vehicle', Weapons: 'Weapon', Animals: 'Animal', Characters: 'Person', Missions: 'Mission', Strangers: 'Stranger mission', 'Side Missions': 'Activity', Properties: 'Property', Gangs: 'Gang', 'Radio Stations': 'Radio station'};
const libraryRatings = new Set(['Speed', 'Acceleration', 'Asphalt Handling', 'Off-Road Handling', 'Strength', 'Damage', 'Accuracy', 'Handling', 'Range', 'Overall']);
const libraryRatingNames = {'Asphalt Handling': 'Road handling', 'Off-Road Handling': 'Off-road handling'};
// What a player looks for first. The rest follows in the record's own order, behind "All facts".
const libraryFirst = ['How To Unlock', 'Story Mode Price', 'Sell Value (Stolen)', 'Rewards', 'Required for 100%', 'Mission Giver', 'Protagonist (Playable)', 'Featuring', 'Available After Mission (Story Mode)', 'Location', 'Habitat', 'Recommended Weapon',
  'Occupation', 'Performer / Actor', 'Vehicle Class', 'Weapon Class', 'Property Type', 'Manufacturer', 'Model Year', 'Seats', 'Can Be Registered', 'Ammo Capacity', 'Modifications'];
// What you go and look for.
const libraryThings = new Set(['Vehicles', 'Weapons', 'Animals', 'Properties']);
// The line above the title.
const librarySubject = {Vehicles: ['Vehicle Class', 'Model Year'], Weapons: ['Weapon Class', 'Manufacturer'], Animals: ['Animal Class', 'Habitat'], Characters: ['Occupation', 'Location'],
  Missions: ['Chapter', 'Mission Type'], Strangers: ['Chapter', 'Mission Type'], Properties: ['Property Type', 'Location'], Gangs: ['Faction Type', 'Location'], 'Radio Stations': ['Music Genre']};

const libraryOurs = row => row[2] === 'en' && row[3] === 'GTA VI';
const libraryFact = (fields, label) => fields.find(([name]) => name === label)?.[1] || '';
function librarySubtitle(row, fields) {
  return (librarySubject[row[4]] || []).map(label => libraryValue(libraryFact(fields, label))).filter(Boolean).join(' · ') || libraryKind(row);
}

// Names of related records become links, each the first time it is written.
function libraryLinker(row, related) {
  const left = new Map();
  for (const other of related) if (other[1].length > 3 && other[1] !== row[1] && other[2] === row[2] && !left.has(esc(other[1]))) left.set(esc(other[1]), other[0]);
  return text => {
    let html = esc(text);
    if (!left.size) return html;
    const names = [...left.keys()].sort((a, b) => b.length - a.length).map(storyEscape);
    return html.replace(RegExp('(?<![\\p{L}\\d&;])(?:'+names.join('|')+')(?![\\p{L}\\d])', 'gu'), name => {
      const id = left.get(name);
      if (!id) return name;
      left.delete(name);
      return '<a href="#catalog/gtabase/'+id+'">'+name+'</a>';
    });
  };
}

// "Swamped (Chapter 1)" in a list of appearances: every name leads to its mission.
const libraryMission = (row, text) => { const [, name, chapter = ''] = text.match(/^(.*?)( \(Chapter \d\))?$/s); return libraryFactValue(row, name, true)+esc(chapter); };
// The table on a page that ranks a class. The names lead to their pages; a tap on a column sorts by it, best first, and a
// second tap turns it round. A name the story setting hides is left out with its row.
function libraryRanking(row, [head, ...lines]) {
  const open = lines.filter(([[, name]]) => { const other = libraryTitle(name); return other ? gtaBaseVisible(other) : !state.spoilers; });
  return '<div class="lib-ranking"><p class="sr-only" role="status"></p><table><thead><tr>'+head.map(([, name], i) => '<th scope="col"'+(i === 1 ? ' aria-sort="descending"' : '')+'>'+
    (i ? '<button type="button" data-column="'+i+'">'+esc(name)+'</button>' : esc(name))+'</th>').join('')+'</tr></thead><tbody>'+
    open.map(line => '<tr>'+line.map(([, text], i) => i ? '<td'+(i === 1 ? ' class="lib-sorted"' : '')+'>'+esc(text)+'</td>' : '<th scope="row">'+libraryFactValue(row, text)+'</th>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function libraryRankingSort(button) {
  const table = button.closest('table'), column = Number(button.dataset.column), head = button.closest('th'), up = head.getAttribute('aria-sort') === 'descending';
  const value = line => Number(line.cells[column].textContent);
  table.tBodies[0].append(...[...table.tBodies[0].rows].sort((a, b) => up ? value(a) - value(b) : value(b) - value(a)));
  for (const cell of table.tHead.rows[0].cells) cell.removeAttribute('aria-sort');
  head.setAttribute('aria-sort', up ? 'ascending' : 'descending');
  for (const line of table.tBodies[0].rows) [...line.cells].forEach((cell, i) => cell.classList.toggle('lib-sorted', i === column));
  table.parentElement.querySelector('[role=status]').textContent = 'Sorted by '+button.textContent+(up ? ', lowest first' : ', highest first');
}
// Any other table. It scrolls sideways in its own box when the screen is narrow, and the first column stays.
// The first cell of a line leads to its page, if that is the name of one.
function libraryPlainTable(lines, row) {
  const cell = ([kind, text], tag, scope) => '<'+tag+(scope ? ' scope="'+scope+'"' : '')+'>'+(scope === 'row' ? libraryFactValue(row, text) : esc(text))+'</'+tag+'>';
  const headed = lines[0].every(([kind]) => kind === 'th'), head = headed ? lines[0] : null;
  return '<div class="base-table" tabindex="0" role="group" aria-label="Table"><table>'+(head ? '<thead><tr>'+head.map(item => cell(item, 'th', 'col')).join('')+'</tr></thead>' : '')+'<tbody>'+
    (headed ? lines.slice(1) : lines).map(line => '<tr>'+line.map((item, i) => i ? cell(item, 'td') : cell(item, 'th', 'row')).join('')+'</tr>').join('')+'</tbody></table></div>';
}
// The article. "Good to know" and "Rewards" have a look of their own; a step opens with its instruction in bold.
function libraryArticle(row, blocks, link) {
  let out = '', list = '', heading = '', open = false;
  const close = () => { if (list) { out += '</'+list+'>'; list = ''; } };
  for (const [kind, content] of blocks) {
    const next = kind === 'li' ? 'ul' : kind === 'step' ? 'ol' : '';
    if (next !== list) { close(); if (next) { out += '<'+next+'>'; list = next; } }
    if (kind === 'h') {
      close();
      if (open) out += '</section>';
      heading = content;
      open = true;
      out += '<section'+(heading === 'Good to know' ? ' class="lib-tips"' : heading === 'Rewards' ? ' class="lib-rewards"' : heading === 'Walkthrough' ? ' class="lib-steps"' : '')+'><h2>'+esc(heading)+'</h2>';
    } else if (kind === 'step') {
      const lead = heading === 'Walkthrough' && content.match(/^(.{3,120}?)(?<!\b(?:Mrs?|Dr|St|Mt))\. (.+)$/s);
      out += '<li>'+(lead ? '<b>'+link(lead[1])+'</b> '+link(lead[2]) : link(content))+'</li>';
    } else if (kind === 'li') out += '<li>'+(heading === 'Appears in' ? libraryMission(row, content) : link(content))+'</li>';
    else if (kind === 'table') out += heading === 'All ratings' ? libraryRanking(row, content) : libraryPlainTable(content, row);
    else out += '<p>'+link(content)+'</p>';
  }
  close();
  return out+(open ? '</section>' : '');
}

// A fact that is the name of another record, or a list of them, leads there.
// Some names are a person's and a job's too (Moses, Tyrone): `jobs` says which is meant.
let libraryTitles;
const libraryJobs = new Set(['Missions', 'Strangers', 'Strangers Missions', 'Side Missions']);
function libraryTitle(name, jobs = false) {
  if (!libraryTitles) {
    libraryTitles = new Map();
    for (const other of gtaBaseRows) if (libraryOurs(other) && libraryKinds[other[4]] && libraryKinds[other[4]] !== 'Guide') libraryTitles.set(other[1], [...(libraryTitles.get(other[1]) || []), other]);
  }
  const named = libraryTitles.get(name) || [];
  return named.find(other => libraryJobs.has(other[4]) === jobs) || named[0];
}
function libraryFactValue(row, value, jobs) {
  if (!libraryOurs(row)) return esc(value);
  return libraryValue(value).split(', ').map(name => {
    const other = libraryTitle(name, jobs);
    return other && other[0] !== row[0] && gtaBaseVisible(other) ? '<a href="#catalog/gtabase/'+other[0]+'">'+esc(name)+'</a>' : esc(name);
  }).join(', ');
}
function libraryFactList(row, list) {
  return '<dl class="base-facts">'+list.map(([label, value]) => '<div><dt>'+esc(label === 'Story Mode Price' && row[4] === 'Vehicles' ? 'Cost to register' : libraryLabels[label] || label)+'</dt><dd>'+libraryFactValue(row, value)+'</dd></div>').join('')+'</dl>';
}
// The place of a rating in its class: "14th of 40". Left out where many share the figure.
const libraryKeys = {Speed: 'speed', Acceleration: 'accel', 'Asphalt Handling': 'road', 'Off-Road Handling': 'dirt', Strength: 'strength', Overall: 'overall', Damage: 'damage', Accuracy: 'accuracy', Handling: 'handling', Range: 'range'};
const libraryTable = row => libraryOurs(row) ? {Vehicles: intelData.vehicles, Weapons: intelData.weapons, Missions: intelData.missions}[row[4]] : undefined;
const libraryListed = row => libraryTable(row)?.find(item => item.id === row[0]);
const libraryOrdinal = n => n+(n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function libraryPlaces(row) {
  const own = libraryListed(row);
  if (!own?.cls) return {size: 0, place: () => ''};
  const others = libraryTable(row).filter(item => item.cls === own.cls && gtaBaseVisible(gtaBaseById.get(item.id)));
  return {name: libraryValue(own.cls), size: others.filter(item => item[libraryKeys[row[4] === 'Vehicles' ? 'Speed' : 'Overall']] !== null).length, place: label => {
    const key = libraryKeys[label], rated = others.filter(item => item[key] !== null), ties = rated.filter(item => item[key] === own[key]).length;
    return own[key] === null || rated.length < 5 || ties > Math.max(2, rated.length / 5) ? '' : libraryOrdinal(1 + rated.filter(item => item[key] > own[key]).length);
  }};
}
function libraryRatingList(row, list) {
  const {name, size, place} = libraryPlaces(row), places = list.map(([label]) => place(label)), ranked = name && libraryRankingPage(name);
  return '<h2>Ratings</h2><dl class="lib-ratings">'+list.map(([label, value], i) => {
    const share = Math.max(0, Math.min(100, Number(value) * 10));
    return '<div><dt>'+esc(libraryRatingNames[label] || label)+'</dt><dd><span class="lib-bar" aria-hidden="true"><i style="width:'+share+'%"></i></span><b>'+esc(value)+'</b><span class="sr-only"> out of 10</span>'+
      (places.some(Boolean) ? '<small>'+(places[i] ? places[i]+'<span class="sr-only"> of '+size+'</span>' : '')+'</small>' : '')+'</dd></div>';
  }).join('')+'</dl>'+(places.some(Boolean) ? '<p class="lib-note">Out of 10, with the place among '+size+' '+(ranked ? '<a href="#catalog/gtabase/'+ranked[0]+'">'+esc(libraryPlural(name))+'</a>' : esc(libraryPlural(name)))+'.</p>' : '');
}
const libraryPlural = name => name.split(' ').map(word => /^[A-Z]{2}/.test(word) ? word : word.toLowerCase()).join(' ');
// The page that ranks a class: "SUVs ranked", "Handguns".
let libraryRankingPages;
const libraryPlain = text => text.toLowerCase().replace(/ (?:vehicles|cars|weapons)\b|\branked\b|[^a-z]/g, '').replace(/cars$/, '');
function libraryRankingPage(name) {
  libraryRankingPages ||= new Map(gtaBaseRows.filter(row => libraryOurs(row) && (row[4] === 'Vehicles' && / ranked$/.test(row[1]) || row[4] === 'Weapons' && !libraryListed(row))).map(row => [libraryPlain(row[1]), row]));
  return libraryRankingPages.get(libraryPlain(name));
}
// What a record is. The overview pages of a collection ("SUVs ranked", "Characters") are guides.
const libraryOverviews = new Set(['Animals: hunting, fishing and rare', 'Characters', 'Gangs and factions', 'Properties and garages', 'Radio stations and soundtrack', 'Activities and mini-games', 'Random events', 'Strangers and Freaks and side missions']);
// A record we added says what it is where its collection's word would be wrong: a police force is no gang (gtaBaseKinds, from life/own-words/added.json).
const libraryKind = row => libraryTable(row) && !libraryListed(row) || libraryOverviews.has(row[1]) ? 'Guide' : libraryOurs(row) && Object.hasOwn(gtaBaseKinds, row[0]) ? gtaBaseKinds[row[0]] : libraryKinds[row[4]] || row[4];
// One line on a card that helps to choose: class and price, the chapter, or what it is.
function libraryCardLine(row) {
  if (!libraryOurs(row)) return row[3]+' · '+row[4];
  const item = libraryListed(row);
  return item?.cls ? libraryValue(item.cls)+(item.price ? ' · $'+item.price.toLocaleString('en')+(row[4] === 'Vehicles' ? ' to register' : '') : '') : item && item.chapter !== null ? (item.chapter ? 'Chapter '+item.chapter : 'Prologue') : libraryKind(row);
}
const libraryCard = row => '<a href="#catalog/gtabase/'+row[0]+'">'+(row[5] ? picture(gtaBasePhoto(row[5], 'thumb'), '', '', true, '(max-width: 650px) 42vw, 230px') : '<span class="lib-blank" aria-hidden="true">'+esc(row[1].slice(0, 1))+'</span>')+
  '<span><strong>'+esc(row[1])+'</strong><small>'+esc(libraryCardLine(row))+'</small></span></a>';
// Missions in the order of the story. The page on the prologue has no chapter and comes first.
let libraryOrder;
const libraryMissions = () => [...intelData.missions].sort((a, b) => (a.chapter !== null) - (b.chapter !== null));
const libraryStoryOrder = row => { libraryOrder ||= new Map(libraryMissions().map((item, i) => [item.id, i])); return libraryOrder.get(row[0]) ?? 9999; };

// Pictures over the whole screen, one after another.
function libraryViewer(host, row, heatmap) {
  const dialog = host.querySelector('dialog'), img = dialog.querySelector('img'), box = dialog.querySelector('.base-photo-scroll'), zoom = dialog.querySelector('[data-zoom]'), said = dialog.querySelector('.lib-count');
  const shots = [...host.querySelectorAll('.base-shot')].map(button => ({asset: button.dataset.photo, alt: button.querySelector('img').alt, caption: button.parentElement.querySelector('figcaption')?.textContent || '', button}));
  const pages = [...dialog.querySelectorAll('[data-step]')];
  let list = shots, at = 0, generation = 0, original = '', caption = '';
  const fit = () => {
    const real = dialog.classList.contains('actual-size');
    zoom.hidden = !original && !real && Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight) >= .99;
  };
  const show = next => {
    at = (next + list.length) % list.length;
    generation++;
    dialog.classList.remove('actual-size');
    zoom.textContent = 'Actual size';
    const file = gtaBasePhoto(list[at].asset), photo = publishedPhoto(file);
    const packaged = androidPhotoPack();
    const cloud = packaged?.[file] || (photo?.detailFile && packaged?.[ASSETS+photo.detailFile[0]]);
    img.src = photoCardFile(file);
    original = photo ? 'https://mcneillium.github.io/leonida-life-media/life/assets/hd/'+photo.id+'-original.jpg' : cloud || '';
    img.alt = list[at].alt;
    caption = [list.length > 1 ? (at + 1)+' of '+list.length : '', list[at].caption].filter(Boolean).join(' · ');
    said.textContent = caption;
    for (const button of pages) button.hidden = list.length < 2;
    fit();
    if (packaged && !navigator.connection?.saveData && (cloud || file !== img.getAttribute('src'))) {
      const request = generation;
      upgradePhoto(img, cloud || file, () => request === generation && dialog.open,
        () => { said.textContent = [caption, 'HD unavailable. Showing the saved preview.'].filter(Boolean).join(' · '); });
    }
  };
  const open = (from, i) => { list = from; if (!dialog.open) dialog.showModal(); show(i); };
  img.onload = fit;
  zoom.onclick = () => {
    said.textContent = caption;
    const real = dialog.classList.toggle('actual-size');
    zoom.textContent = real ? 'Fit to screen' : 'Actual size';
    const centre = () => box.scrollTo((box.scrollWidth - box.clientWidth) / 2, (box.scrollHeight - box.clientHeight) / 2);
    centre();
    const request = ++generation;
    if (real && original && img.getAttribute('src') !== original) {
      const full = new Image();
      full.onload = () => {
        if (request !== generation || !dialog.open) return;
        img.src = full.src;
        requestAnimationFrame(centre);
      };
      full.onerror = () => {
        if (request === generation && dialog.open) said.textContent = [caption, 'Original unavailable. Showing the preview.'].filter(Boolean).join(' · ');
      };
      full.src = original;
    }
  };
  for (const button of pages) button.onclick = () => show(at + Number(button.dataset.step));
  dialog.onkeydown = event => {
    const step = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (step && list.length > 1 && !dialog.classList.contains('actual-size')) { event.preventDefault(); show(at + step); }
  };
  box.onclick = event => { if (event.target === box) dialog.close(); };
  shots.forEach((shot, i) => shot.button.onclick = () => open(shots, i));
  if (!heatmap) return null;
  return () => open([{asset: heatmap[0], alt: 'Map of where '+row[1]+' spawns: the brighter, the more often', caption: 'The brighter, the more often it spawns'}], 0);
}

// Draws the record into host. Called by renderBaseRecord() in gtabase.js with the data loaded.
function drawLibraryRecord(host, row, data, openHeatmap) {
  const id = row[0], ours = libraryOurs(row), told = ours && ['Missions', 'Strangers', 'Side Missions'].includes(row[4]);
  const guide = ours && storyGuideGroups.has(row[4]), protectedView = !guide && !storyReads(data), blocks = storyBlocks(data.blocks), trimmed = blocks !== data.blocks;
  // A person's gallery can run to the end of the story, so only the portrait is shown until then.
  // So can a guide's, when some of its text is still hidden.
  const portrait = state.spoilers && row[4] === 'Characters' && storyReach() < 5 || guide && trimmed || state.spoilers && storyTellsEnd(data.blocks);
  const all = baseVisibleFields(data), ratings = all.filter(([label, value]) => libraryRatings.has(label) && Number(value) > 0 && Number(value) <= 10);
  const rank = label => { const at = libraryFirst.indexOf(label); return label === 'Gender' ? 99 : at < 0 ? libraryFirst.length : at; };
  // Said in the text under a heading of its own, or in the line above the title.
  const headed = heading => ours && !protectedView && blocks.some(([kind, text]) => kind === 'h' && text === heading);
  const said = label => label === 'Rewards' && headed('Rewards') || label === 'How To Unlock' && headed('How to start') || ours && ((librarySubject[row[4]] || []).includes(label) || label === 'Rating');
  const fields = all.filter(field => !ratings.includes(field) && !said(field[0])).sort(([a], [b]) => rank(a) - rank(b));
  const line = ours && document.querySelector('.base-record .page-heading .kicker');
  if (line) line.textContent = librarySubtitle(row, all);

  // The record's cover leads; placeholder art is left out; without a cover no picture leads.
  const usable = data.photos.filter(photo => !gtaBaseHiddenPhotos.has(photo[0]));
  const art = row[5] && officialFrameTable.art[id];
  const lead = row[5] ? usable.find(photo => photo[0] === row[5]) || [row[5], ''] : null;
  const photos = protectedView || portrait ? (lead ? [lead] : usable.slice(0, 1)) : lead ? [lead, ...usable.filter(photo => photo !== lead)] : usable;
  // The same official picture can be in a record several times, in different sizes.
  const seen = new Set(lead ? [officialSource(lead[0])] : []), again = frame => frame && (seen.has(frame) || !seen.add(frame));
  const rest = (lead ? photos.slice(1) : photos).filter(photo => (!photo[1] || storyTextOk(photo[1])) && !again(officialSource(photo[0])));
  const heatmap = data.photos.find(photo => photo[2] === true);
  // The picture of the place belongs with the words about it.
  const onMap = ours && !told ? rest.filter(photo => gtaBaseMapPhotos.has(photo[0]) && photo !== heatmap) : [], gallery = rest.filter(photo => !onMap.includes(photo));
  if (lead && art) gallery.unshift(['art/'+art, '']);
  if (officialFrameTable.more[id] && !protectedView) gallery.unshift(['pic/'+officialFrameTable.more[id], '']);
  const real = animalPhotos.records[id];
  if (real) gallery.unshift(['real/'+real[0], 'Real animal: '+real[1]]);
  // life/own_words.py keeps a caption only if it is the name of what the picture shows.
  const caption = ([asset, text, heat]) => asset.startsWith('art/') ? 'Official artwork' : heat === true ? 'Where it spawns' : gtaBaseMapPhotos.has(asset) ? 'Where to find it on the map' :
    [ours || !officialFrame(asset) ? text : '', officialFrame(asset) ? 'Official picture' : ''].filter(Boolean).join(' · ');
  const shot = (photo, i) => {
    const text = caption(photo), name = i ? photo[1] && ours && text || row[1]+', '+(text ? text.toLowerCase()+' ' : 'picture ')+(i + 1) : row[1];
    return '<figure><button class="base-shot" type="button" data-photo="'+photo[0]+'" aria-label="Enlarge '+esc(name)+'">'+picture(photoCardFile(gtaBasePhoto(photo[0])), name, '', i > 0, '(max-width: 800px) 95vw, min(60vw, 800px)')+'</button>'+(text ? '<figcaption>'+esc(text)+'</figcaption>' : '')+'</figure>';
  };
  const related = data.related.map(key => gtaBaseById.get(key)).filter(other => other && other[0] !== id && other[4] !== 'Map' && gtaBaseVisible(other))
    .sort((a, b) => (a[3] !== row[3]) - (b[3] !== row[3]) || (libraryKind(a) === 'Guide') - (libraryKind(b) === 'Guide'));
  // Records are linked by name, so a bobcat would lead to the Bobcat truck.
  const alike = other => !ours || other[4] === row[4] || other[3] === row[3] && ![row[4], other[4]].every(group => group === 'Animals' || group === 'Vehicles');
  const near = related.filter(other => other[3] === row[3] && alike(other)), earlier = related.filter(other => other[3] !== row[3] && alike(other));
  const cards = (title, list) => list.length ? '<section class="lib-more"><h2>'+title+'</h2><div class="lib-related">'+list.slice(0, 8).map(libraryCard).join('')+'</div>'+
    (list.length > 8 ? '<details><summary>'+(list.length - 8)+' more</summary><ul>'+list.slice(8).map(other => '<li>'+baseRecordLink(other)+'</li>').join('')+'</ul></details>' : '')+'</section>' : '';

  const pins = row[3] === 'GTA VI' && libraryKind(row) !== 'Guide' ? peopleNamedPins(row[1]).length : 0;
  const link = libraryLinker(row, related);
  const split = ours ? blocks.findIndex(([kind]) => kind !== 'p') : 0;           // the opening paragraphs come first
  const opening = protectedView || split === 0 ? [] : blocks.slice(0, split < 0 ? blocks.length : split);
  let body = protectedView ? [] : blocks.slice(opening.length), answer = [];
  // Where it is comes before what it is made of.
  if (ours && !told && body[0]?.[0] === 'h' && /^Where/.test(body[0][1])) {
    const end = body.findIndex(([kind], i) => i && kind === 'h');
    answer = end < 0 ? body : body.slice(0, end);
    body = end < 0 ? [] : body.slice(end);
  }
  if (onMap.length && !answer.length) answer = [['h', 'Where to find it']];
  // Ratings are no part of the story, so the table of a class is open to everybody. It leaves out what the setting hides.
  if (protectedView && ours) body = data.blocks.filter(([kind, content], i) => kind === 'table' && data.blocks[i - 1]?.[1] === 'All ratings').flatMap(table => [['h', 'All ratings'], table]);

  const shown = fields.length < 9 ? fields.length : Math.min(7, fields.filter(([label]) => rank(label) < 99).length), short = fields.slice(0, shown), more = fields.slice(shown);
  const hides = protectedView && (data.blocks.length || all.length < data.fields.length || data.photos.length > 1);
  // A chapter of GTA VI opens nothing about the older games.
  const ask = !hides ? '' : row[3] !== 'GTA VI' ? '<div class="lib-ask"><p><strong>The rest of this page is hidden.</strong> It may give away the story of '+esc(row[3])+'. Choose Show everything to read it.</p>'+action('spoilers', 'Spoiler settings')+'</div>' : '<div class="lib-ask"><p><strong>How far are you in the story?</strong> Choose your chapter to read '+(ours && libraryThings.has(row[4]) ? 'where to find this and what it is good for.' : 'the rest of this page.')+' What comes later stays hidden.</p>'+action('spoilers', 'Choose your chapter')+'</div>';
  // Before a chapter is chosen the line stands above the text, where it can still be acted on.
  const early = ours && !storyChosen(), note = !protectedView && (trimmed || all.length < data.fields.length) ? '<p class="base-trimmed">'+(storyTellsEnd(data.blocks) && storyReach() > 4 ? 'How the story can end is left out. Choose Show everything to read it. ' : early ? 'Lines about the story are left out until you say how far you are. ' : 'Parts about later in the story are left out. ')+action('spoilers', early ? 'Choose your chapter' : 'Spoiler settings')+'</p>' : '';
  // The story missions before and after this one, as far as the setting shows them.
  const order = ours && row[4] === 'Missions' && libraryListed(row) ? libraryMissions().map(item => gtaBaseById.get(item.id)).filter(other => other && gtaBaseVisible(other)) : [], at = order.indexOf(row);
  const turn = (other, label) => other ? '<a href="#catalog/gtabase/'+other[0]+'"><small>'+label+'</small><strong>'+esc(other[1])+'</strong></a>' : '';
  const turns = at < 0 ? '' : '<nav class="lib-turns" aria-label="Missions in story order">'+turn(order[at - 1], 'Previous mission')+turn(order[at + 1], 'Next mission')+'</nav>';
  const actions = (pins ? catalogAnchor(peopleMapHref(row[1]), pins === 1 ? 'Show on the map' : 'Show '+pins+' places on the map', 'class="button lib-first"') : '')+
    (heatmap ? '<button type="button" class="button" data-heatmap>Where it spawns</button>' : '')+
    (typeof showroomHas === 'function' && showroomHas(id) ? catalogAnchor('#app/showroom/'+id, 'See in Showroom', 'class="button"') : '')+
    (dispatchLibraryGame(row[3]) ? catalogAnchor('#assistant/record/'+id, 'Ask Intel about this', 'class="lib-asklink"') : '');
  const facts = fields.length || ratings.length;
  const side = facts ? '<aside class="lib-side" aria-label="Facts"><div>'+(ratings.length ? libraryRatingList(row, ratings) : '')+
    (short.length ? '<h2>At a glance</h2>'+libraryFactList(row, short) : '')+
    (more.length ? '<details><summary>'+more.length+' more facts</summary>'+libraryFactList(row, more)+'</details>' : '')+'</div></aside>' : '';
  const text = '<div class="lib-text">'+(ours ? libraryArticle(row, body, link) : protectedView ? '' : baseArticleBlocks(blocks))+(early ? '' : note)+
    (!row[6] ? '<p>'+(usable.length ? 'There are pictures of this, but no text yet.' : 'There is no text or picture of this yet.')+'</p>' : '')+'</div>';
  const bare = !lead && !opening.length && !answer.length && !body.length;

  host.innerHTML = '<div class="lib-page'+(facts ? '' : ' lib-read')+(bare ? ' lib-bare' : '')+'">'+
    (lead ? '<div class="lib-lead">'+shot(lead, 0)+'</div>' : '')+
    '<div class="lib-about">'+opening.map(([, words]) => '<p>'+link(words)+'</p>').join('')+(actions ? '<div class="lib-actions">'+actions+'</div>' : '')+ask+(early ? note : '')+'</div>'+
    (answer.length ? '<div class="lib-answer">'+libraryArticle(row, answer, link).replace(/<\/section>$/, onMap.map((photo, i) => shot(photo, i + 1)).join('')+'</section>')+'</div>' : '')+
    (told ? text+side : side+text)+'</div>'+turns+
    (gallery.length ? '<section class="lib-more"><h2>Pictures <small>'+gallery.length+'</small></h2><div class="base-gallery" tabindex="0" role="group" aria-label="Pictures of '+esc(row[1])+'">'+gallery.map((photo, i) => shot(photo, i + 1)).join('')+'</div></section>' : '')+
    cards('Related', near)+cards(row[3] === 'GTA VI' ? 'In earlier games' : 'In other games', earlier)+
    '<p class="fine">'+(ours ? 'Written by Leonida Life from community reports. Not checked in the game.' : 'From a community guide'+(data.date ? ', '+esc(data.date) : '')+'. Not checked in the game.')+' <a href="#credits">Credits</a></p>'+
    '<dialog class="base-lightbox" aria-label="Photo viewer"><form method="dialog"><button class="button">Close photo</button><span class="lib-count" role="status"></span><button class="button" type="button" data-zoom>Actual size</button></form>'+
    '<div class="base-photo-scroll"><img alt=""></div><button class="lib-step" type="button" data-step="-1" aria-label="Previous picture">‹</button><button class="lib-step" type="button" data-step="1" aria-label="Next picture">›</button></dialog>';

  host.querySelectorAll('.lib-ranking button').forEach(button => button.onclick = () => libraryRankingSort(button));
  // The facts stay in view beside a long text, if they fit.
  const panel = host.querySelector('.lib-side>div'), stay = () => panel.classList.toggle('lib-stay', panel.offsetHeight < innerHeight - 100);
  if (panel) { stay(); panel.querySelector('details')?.addEventListener('toggle', stay); }
  const showHeat = libraryViewer(host, row, heatmap);
  if (showHeat) { host.querySelector('[data-heatmap]').onclick = showHeat; if (openHeatmap) showHeat(); }
}
