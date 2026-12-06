let photoGroup = 'Featured',
  photoQuery = '',
  photoLimit = 24;
const groupNames = {
  artwork: 'Artwork',
  screenshots: 'Screenshots',
  'ultimate-edition': 'Ultimate Edition',
  'vintage-vice-city': 'Vintage Vice City',
};
function photoFilters() {
  return (
    '<div class="field-tools"><label>Collection<select id="photo-group">' +
    choices([['Featured', 'Studio selection'], ...Object.entries(groupNames)], photoGroup) +
    '</select></label><label>Search image titles<input type="search" id="photo-query" value="' +
    esc(photoQuery) +
    '" placeholder="Region, person or item"></label></div>'
  );
}
function photoRows() {
  const match = photoArchive.filter(
    (p) =>
      (photoGroup === 'Featured' || p.group === photoGroup) &&
      normalise(p.title).includes(normalise(photoQuery)),
  );
  // The shared lightbox has stable indices for the studio selection first.
  return (
    '<p class="fine">' +
    match.length +
    ' images</p><div class="gallery-grid">' +
    match
      .slice(0, photoLimit)
      .map(
        (p) =>
          '<button class="gallery-tile" data-action="lightbox" data-id="' +
          (featuredCount + photoArchive.indexOf(p)) +
          '">' +
          picture(p.file) +
          '<span>' +
          esc(p.title) +
          '</span></button>',
      )
      .join('') +
    '</div>' +
    (match.length > photoLimit ? action('more-photos', 'Show more images') : '')
  );
}
function renderPhotoGallery() {
  main.innerHTML =
    '<div class="page-shell field-page">' +
    pageHeading(
      'ROCKSTAR GAMES MEDIA',
      'Gallery',
      'Browse the image collections supplied with this edition, each credited to its source.',
    ) +
    photoFilters() +
    '<div id="photo-results">' +
    photoRows() +
    '</div></div>';
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'photo-group') {
    photoGroup = e.target.value;
    photoLimit = 24;
    renderGallery();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'photo-query') {
    photoQuery = e.target.value;
    photoLimit = 24;
    if (!document.querySelector('#photo-results')) {
      renderPhotoGallery();
      const q = document.querySelector('#photo-query');
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    } else document.querySelector('#photo-results').innerHTML = photoRows();
  }
});
editionActions['more-photos'] = () => {
  photoLimit += 24;
  document.querySelector('#photo-results').innerHTML = photoRows();
};
