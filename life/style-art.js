/* Original ELPABLO Studios field sketches. Geometry and inks are selected from menu names alone. */
const stylePalette = [
  [/anthracite|charcoal|graphite/i,'#494c52'], [/black|noir|onyx/i,'#34363a'],
  [/navy|midnight/i,'#35445d'], [/denim|indigo/i,'#506988'], [/aqua|turquoise|teal/i,'#388d8c'],
  [/blue|cobalt|azure/i,'#547caa'], [/olive|khaki|sage|army/i,'#858663'], [/green|emerald|lime/i,'#59926d'],
  [/wine|burgundy|maroon/i,'#824958'], [/red|crimson|scarlet/i,'#ba5344'], [/rose|pink|coral/i,'#d78a9a'],
  [/yellow|gold|mustard/i,'#c6a047'], [/orange|rust/i,'#be764c'], [/lilac|violet|lavender|purple/i,'#927fa9'],
  [/white|pearl|cream|ivory/i,'#eee4d0'], [/beige|sand|tan|nude/i,'#c4ac8d'],
  [/brown|chocolate|cedar|coffee/i,'#835f49'], [/grey|gray|silver/i,'#9b9d9c']
];
// Each entry has a cut outline and its construction lines in the same 160-unit view.
const styleCuts = [
  [/headphone|earbud/i,'M34 91V76a46 46 0 0 1 92 0v15h-10V74a36 36 0 0 0-72 0v17z M29 84q8-9 22-3v36q-14 6-22-3z M109 81q14-6 22 3v30q-8 9-22 3z','M36 91v17m88-17v17'],
  [/glasses|shades|eyewear|sunglass/i,'M14 62q26-8 57 0l9 4 9-4q29-8 57 0l-4 13-4 2q-2 27-27 26-19-1-21-23-11-11-20 0-2 22-21 23-25 1-27-26l-5-2z','M29 70q19-5 32 0m37 0q17-5 34 0'],
  [/watch|bracelet|bangle/i,'M64 16h32l5 43q15 22-1 42l-5 43H65l-5-43q-16-21-1-42z','M63 56h34M63 105h34 M80 63a18 18 0 1 0 .1 0m0 8v11l8 4'],
  [/necklace|chain|pendant|jewel|earring/i,'M34 41c0 37 24 59 46 67 22-8 46-30 46-67l-5 1c-3 34-21 53-41 61-20-8-38-27-41-61z M80 109l9 10-9 14-9-14z','M52 78l4 3m47-3-4 3'],
  [/cap\b|caps\b|hat|beanie|headwear/i,'M32 90q0-51 43-59 40-4 51 53l17 10q-8 10-24 7l-40-9q-28 11-54 5z','M75 36Q56 57 56 88 M32 89q46-14 94-5'],
  [/boot/i,'M46 22h39l-2 64 14 15 30 7q12 5 7 18H30v-15l12-13z','M33 117h99 M45 34h38 M80 85l11-4m-6 11 11-4'],
  [/sneaker|shoe|loafer|espadrille|brogue|heel|sandal|slide|flip.flop|uggl/i,'M28 74q17 10 31 2l9-24 13 6 12 26 31 12q17 7 13 20l-109 1q-8-17 0-43z','M27 107q52 5 109-3 M67 70l15-5m-11 13 15-4m-9 12 14-3'],
  [/skirt/i,'M55 37h50l25 86q-47 15-100 0z','M53 48h54 M63 53l-9 69m24-67-2 70m14-69 9 68'],
  [/shorts|briefs|trunks|swim bottom|boxer/i,'M38 38q40 6 84 0l9 75-43 8-9-27-7 27-43-8z','M39 49q40 5 82 0 M79 53v40 M43 55q-1 16-10 21m84-21q2 16 10 21'],
  [/trous|pants|jeans|cargo|legging|jogger|sweatpant/i,'M46 20q32 5 67 0l7 119-30 2-11-76-9 76-30-2z','M47 31q29 4 65 0 M79 34v26 M55 37q-3 12-11 15m58-15q4 11 11 14'],
  [/dress|gown|one.piece/i,'M58 23l12-4q10 14 21 0l11 4-5 34 6 16-7 9q14 26 29 52-42 14-89 0 15-30 29-52l-8-9 6-16z','M66 78q12 4 29 0 M75 88l-9 38m20-38 10 38'],
  [/bra\b|bras\b|bikini/i,'M28 91l16-48 4 1-10 36q17-18 35 3l7 5 7-5q18-21 35-3l-10-36 4-1 16 48q-16 23-46 8H74q-30 15-46-8z','M33 91q15 12 34 3m26 0q19 9 34-3'],
  [/tank|vest|halter|bodysuit|swimsuit|camisole/i,'M58 24l11-2q8 23 22 0l11 2q-7 27 10 40l-5 67q-28 5-55 0l-5-67q17-13 11-40z','M65 31q12 22 30 0 M55 122q25 5 49 0'],
  [/jacket|hood|sweatshirt|blazer|coat|long sleeve|jersey|sweater/i,'M52 34l17-12 21 1 19 11 13 10 17 79-19 4-13-46 3 57H50l3-57-13 46-19-4 17-79z','M68 28l12 18 13-18 M80 47v86 M57 112l14-10m19 0 13 10'],
  [/shirt|polo|tee|top|blouse|corset/i,'M50 34l17-10q13 6 26 0l17 10 26 30-19 18-12-9 3 58q-28 7-56 0l2-58-12 9-19-18z','M67 26q10 20 26 0 M51 124q27 6 55 0'],
];
function studioStylePortrait(item) {
  if(item.name==='Cuban Shirt' && item.variant==='Anthracite Snakeskin') return ASSETS+'studio-style/cuban-anthracite.webp';
  if(item.name==='Long Slick Back' && item.who==='Jason') return ASSETS+'studio-style/long-slick-back.webp';
  return '';
}
function studioStyleFile(item) {
  const portrait=studioStylePortrait(item);
  if(portrait) return portrait;
  const title=[item.kind,item.name,item.variant].join(' ');
  const ink=stylePalette.find(([pattern])=>pattern.test(item.variant||item.name))?.[1]||'#9c9387';
  const paper='#eee6d8', outline='#433e39';
  let subject;
  if(item.kind==='Hairstyle'){
    const long=/long|lob|shoulder|braid|ponytail|waves/i.test(item.name);
    const tuft=/quiff|hawk|spik|pompadour|bun|top knot/i.test(item.name);
    const cropped=/buzz|induction|fade|shaved|crew/i.test(item.name);
    const braid=/braid|cornrow|plait/i.test(item.name);
    const pony=/ponytail|pigta(il|ils)/i.test(item.name);
    const bun=/bun|top knot|updo/i.test(item.name);
    const curl=/curly|curls|afro|coils/i.test(item.name);
    const crown=tuft?'M40 78Q36 57 47 41L40 36Q58 36 62 26L62 19Q81 33 98 22L95 30Q121 35 119 57':cropped?'M41 78Q36 40 71 32Q101 25 119 53':'M40 77Q28 42 58 30Q94 12 117 43L120 54';
    const ends=long?'Q89 48 79 70Q66 88 72 128Q47 126 37 114Q45 97 40 77Z':'Q95 48 82 64L69 85Q58 73 57 86L46 92Z';
    subject='<path d="M46 132l14-28q-19-16-15-46 3-31 38-32 27 0 33 24l1 15 10 16-10 4q3 25-18 26l-4 21z" fill="#cdab91" stroke="'+outline+'"/><path d="M102 71l8-1m1 25h-8" fill="none" stroke="'+outline+'"/><path d="'+crown+ends+'" fill="#504239" stroke="'+outline+'"/><path d="M45 60q12-25 43-28m-36 27q15-21 45-24" stroke="#a99279" fill="none"/>';
    if(braid) subject+='<g fill="none" stroke="#b49c82" stroke-width="2.6"><path d="M46 87q-6-41 42-55M52 82q-3-33 42-49M60 71q9-25 42-34" stroke-dasharray="4 2"/></g>';
    if(pony) subject+='<path d="M45 65q-32 7-23 50 3 17-7 23 24-1 24-31-1-20 12-29" fill="#504239" stroke="'+outline+'"/><path d="M41 65l7 12" stroke="#d27857" stroke-width="4"/>';
    if(bun) subject+='<ellipse cx="49" cy="36" rx="17" ry="16" fill="#59483d" stroke="'+outline+'"/><path d="M38 37q5-13 18-9m-16 14q5-11 16-10" stroke="#a99279" fill="none"/>';
    if(curl) subject+='<path d="M41 84q-12-4-9-16-10-6-2-16-4-12 9-17 1-13 14-13 7-13 19-7 13-9 23 1 17-2 21 11 15 4 12 19-4 15-18 11-9 7-17 0-8 8-18 6-13 10-15 22z" fill="#514138" stroke="'+outline+'"/>';
  } else {
    const cut=styleCuts.find(([pattern])=>pattern.test(title));
    if(cut) {
      const collar=/cuban|button|polo/i.test(item.name)?'M66 26l-5 16 12 8 7-10 7 10 12-8-6-16 M80 42v87':'';
      const print=/snake|animal|leopard|camo|plaid|stripe|check|floral|polka/i.test(title);
      subject='<path d="'+cut[1]+'" fill="'+ink+'" stroke="'+outline+'"/>'+(print?'<path d="'+cut[1]+'" fill="url(#weave)"/>':'')+'<path d="'+cut[2]+' '+collar+'" fill="none" stroke="'+outline+'"/>';
    } else {
      // A fabric swatch avoids assigning an undocumented garment cut.
      subject='<path d="M40 38l75-5 9 84-76 9z" fill="'+ink+'" stroke="'+outline+'"/><path d="M49 49l55-4 7 61-56 7z" fill="url(#weave)" stroke="'+outline+'" stroke-dasharray="2 3"/>';
    }
  }
  let repeat='<path d="M0 8l8-8" stroke="#fff" opacity=".32"/>';
  if(/plaid|check/i.test(title)) repeat='<path d="M2 0v8M0 3h8" stroke="#fff" opacity=".48" stroke-width="2"/>';
  if(/snake|scale/i.test(title)) repeat='<path d="M0 0q4 7 8 0m-12 4q4 7 8 0t8 0" fill="none" stroke="#29282a" opacity=".5"/>';
  if(/dot|floral|leopard|animal/i.test(title)) repeat='<circle cx="3" cy="3" r="2" fill="#463d37" opacity=".6"/><circle cx="5" cy="2" r="1" fill="#e6d8c2"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse">'+repeat+'</pattern></defs><rect width="160" height="160" fill="'+paper+'"/><ellipse cx="80" cy="142" rx="43" ry="3" fill="#c9bba7"/><g stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+subject+'</g></svg>';
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
