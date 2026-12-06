const cardGuideId = name => 'cards-' + slug(name);
const cardRecordId = (set, number) => slug(set) + '-' + number;
for (const [set, source, cards] of cardSets) {
  const ordered = [...cards].sort((a,b) => a[3]-b[3]);
  const guide = addGuide(cardGuideId(set), set + ' collectible cards', 'Trading cards', null,
    'Track all ' + cards.length + ' cards in the ' + set + ' set. Open a card to see its district and available sightings.',
    ordered.map(([name,county,district,n]) => ['#' + n + ' · ' + name, [district,county].filter(Boolean).join(', ')]),
    {source, sourceLabel:'PowerPyx · card checklist', stepPaths:ordered.map(row=>'#catalog/card/'+cardRecordId(set,row[3]))});
  companionGuides.push(guide);
  library.push(guide);
}
