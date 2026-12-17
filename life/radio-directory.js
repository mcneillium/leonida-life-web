// Community soundtrack selections, indexed against Rockstar's broadcast credits.
const stationPlaylists = {
  "EMOTION 98.3": "2IwrQ8J6j2qDVXfW7szNJu",
  "GLORIANA BLUES RADIO": "3c8M2Tjt3yFoQQiS9OFluB",
  "HONEY FM": "4aXfh0osOiyHO9mYZDUEBQ",
  "KALEIDOSCOPE FM": "7pYJFNzZztqnBCsUtyaCoX",
  "LEONIDA JAZZ RADIO": "0im7tm1s9EgWRqOeQvEEBW",
  "RADIO LA OLA": "3Qa2i4jpfKXFAe7IT0zWNX",
  "RADIO ON-U": "7sUkwsnvSF7nBgCvf5n2ct",
  "STOCKYARD FM": "0ucRAshJq2766BsHYvetMx",
  "SYMPHONY FM": "2sOxEYpDn4y9auYX5qjjWA",
  "THE SNIPER OF LA PERLE": "6hbtP9ARMgOf7ZAxUlFV1r",
  "THE VAULT RADIO": "25Y5XpcVkjCd8hWAWiJpCX",
  "V-ROCK": "4nE24Jc5HWZ4FRsiPt9GQe",
  "VICE CITY FM": "1jCjKe9BoBiqWSPQDzVmIS",
  "VICE CITY RAP RADIO": "6lSAClu0E0l9xs7aa4MnOU",
  "WORLDWIDE FM": "4ApoK9x0gGBrzsRwYLdBUp"
};
// These exact station titles are published by Spotify in its GTAVI Radio series.
const editorialStationPlaylists = {
  "AFROBANK FM": "37i9dQZF1DXcGCMmxwmtXk",
  "BACK COUNTRY RADIO": "37i9dQZF1DX6wHAaQgEaql",
  "CIRCOLOCO RECORDS RADIO": "37i9dQZF1DWSl1fPFVnb1Q",
  "COCOTEO FM": "37i9dQZF1DXbPiTvBXRA4K",
  "DIRTY SOUTH CLASSICS": "37i9dQZF1DXcsfnAtkn9GL",
  "FLASH FM": "37i9dQZF1DWW3zGGXBB1qW",
  "THE CHAMBER 106.6": "37i9dQZF1DWSRdro1ZJ0nG"
};
const radioCredits=broadcastCredits.filter(row=>['Radio station','Radio programme'].includes(row.kind));
function stationCredit(station) {
  const title = station.title.toUpperCase();
  return radioCredits.find(row => row.title === title || row.title.startsWith(title + ' '));
}
// Spotify's GTA VI launch announcement links directly to this editorial playlist.
const officialSoundtrack = '37i9dQZF1DX6RSJAsEDz7H';
const webRadio = location.hostname !== 'appassets.androidplatform.net' && !window.LeonidaFiles;
let dialTitle = 'FLASH FM';
let recordingUrl = '';
let fullRadio = null;

const deck = document.querySelector('#radio-deck');
const deckExpand = deck.querySelector('#deck-expand');
const deckControls = deck.querySelector('#deck-controls');
const recording = deck.querySelector('#station-recording');
const recordingToggle = deck.querySelector('#recording-toggle');
const playlistSlot = deck.querySelector('#playlist-slot');
const deckNote = deck.querySelector('#deck-note');

function setRadioExpanded(expanded) {
  deckExpand.setAttribute('aria-expanded', String(expanded));
  deckExpand.setAttribute('aria-label', (expanded ? 'Collapse ' : 'Expand ') + (fullRadio?.title || 'station player'));
  deckControls.inert = !expanded;
  deck.classList.toggle('collapsed', !expanded);
}

function stopFullRadio() {
  fullRadio = null;
  playlistSlot.replaceChildren();
  if (recordingUrl) {
    recording.pause();
    recording.removeAttribute('src');
    recording.load();
    URL.revokeObjectURL(recordingUrl);
    recordingUrl = '';
  }
  deck.hidden = true;
  updateRadioUI();
}

function startFullRadio(source) {
  if (fullRadio) stopFullRadio();
  if (['loading','playing'].includes(radioPhase)) stationToggle(currentStation().id);
  radioPhase = 'idle';
  continuousRadio = false;
  fullRadio = source;
  const local = source.kind === 'recording';
  deck.querySelector('#deck-title').textContent = source.title;
  deck.querySelector('#deck-subtitle').textContent = local ? source.station : source.label;
  recording.hidden = !local;
  recordingToggle.hidden = !local;
  deck.hidden = false;
  deckNote.textContent = '';
  setRadioExpanded(true);
  updateRadioUI();
}

function syncPlaylist() {
  if (fullRadio?.kind !== 'playlist') return;
  if (state.audio.mute) {
    playlistSlot.replaceChildren();
    deckNote.textContent = 'All audio is muted. Unmute in Sound settings to load the playlist.';
    return;
  }
  if (playlistSlot.firstElementChild) return;
  const frame = document.createElement('iframe');
  frame.src = 'https://open.spotify.com/embed/playlist/' + fullRadio.id;
  frame.title = fullRadio.title + ' · ' + fullRadio.label;
  frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  playlistSlot.append(frame);
  deckNote.textContent = 'Press Play in Spotify. Full tracks depend on your account and region. Use your device to adjust the playlist volume.';
}

function loadPlaylist(id, title, label) {
  if (fullRadio?.kind !== 'playlist' || fullRadio.id !== id)
    startFullRadio({kind:'playlist', id, title, label});
  setRadioExpanded(true);
  syncPlaylist();
  deckExpand.focus({preventScroll:true});
}

function updateRecordingControls() {
  if (fullRadio?.kind !== 'recording') return;
  recordingToggle.textContent = recording.paused ? (recording.ended ? 'Replay' : 'Play') : 'Pause';
  recordingToggle.setAttribute('aria-label', recordingToggle.textContent + ' recording');
}
function playRecording() {
  if (!recordingUrl) return;
  const url = recordingUrl;
  recording.play().catch(error => {
    if (recordingUrl !== url || error.name === 'AbortError') return;
    deckNote.textContent = error.name === 'NotAllowedError'
      ? 'Press Play to start your recording.' : 'This recording could not be played. Choose another audio file.';
  });
}
function loadRecording(file) {
  startFullRadio({kind:'recording', title:file.name, station:dialTitle});
  recordingUrl = URL.createObjectURL(file);
  recording.volume = state.audio.radio;
  recording.muted = state.audio.mute;
  recording.src = recordingUrl;
  updateRecordingControls();
  playRecording();
  recordingToggle.focus({preventScroll:true});
}
for (const event of ['playing','pause','ended']) recording.addEventListener(event, updateRecordingControls);
recording.addEventListener('error', () => {
  if (recordingUrl) deckNote.textContent = 'This recording could not be played. Choose another audio file.';
});
recording.addEventListener('volumechange', () => {
  if (!recordingUrl || (recording.volume === state.audio.radio && recording.muted === state.audio.mute)) return;
  state.audio.radio = recording.volume;
  state.audio.mute = recording.muted;
  updateVolume();
  updateRadioUI();
  const slider = document.querySelector('input[data-field="radio"]');
  const mute = document.querySelector('input[data-field="mute"]');
  if (slider) slider.value = recording.volume;
  if (mute) mute.checked = recording.muted;
});
recordingToggle.onclick = () => recording.paused ? playRecording() : recording.pause();
deckExpand.onclick = () => setRadioExpanded(deckExpand.getAttribute('aria-expanded') !== 'true');
deck.querySelector('#deck-close').onclick = () => {
  stopFullRadio();
  (document.querySelector('#station-dial') || document.querySelector('#main')).focus({preventScroll:true});
};

function mountRadioDirectory() {
  const dial = document.querySelector('#station-dial'), panel = document.querySelector('#station-panel');
  for (const kind of ['Radio station','Radio programme']) {
    const group = document.createElement('optgroup');
    group.label = kind === 'Radio station' ? 'Stations' : 'Programmes';
    radioCredits.filter(row => row.kind === kind).forEach(row => group.append(new Option(row.title,row.title)));
    dial.append(group);
  }
  dial.value = dialTitle;
  function selectStation() {
    dialTitle = dial.value;
    for (const button of main.querySelectorAll('[data-preset]')) {
      const station = stations.find(s => s.id === button.dataset.preset);
      button.setAttribute('aria-pressed', String(stationCredit(station)?.title === dialTitle));
      if (button.getAttribute('aria-pressed') === 'true') {
        const strip = button.parentElement;
        strip.scrollLeft = button.offsetLeft - strip.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
      }
    }
    const row = radioCredits.find(r => r.title === dialTitle);
    const sample = stations.find(s => dialTitle === s.title.toUpperCase() || dialTitle.startsWith(s.title.toUpperCase()+' '));
    const editorial = editorialStationPlaylists[dialTitle];
    const playlist = editorial || stationPlaylists[dialTitle];
    const tracks = row.tracks || [], hosts = row.hosts || [];
    panel.innerHTML = '<div class="air-station">'+(sample?picture(sample.art,'','air-cover',false):'<div class="air-wordmark" aria-hidden="true">'+esc(dialTitle)+'</div>')+
      '<div class="air-copy"><h2>'+esc(dialTitle)+'</h2>'+(hosts.length?'<p>'+esc(hosts.join(' · '))+'</p>':'')+
      (sample?action('tune',sample.id===currentStation().id && radioPhase!=='idle'?stationAction():'Play preview','primary',sample.id,'play'):'<p>This entry has no station preview.</p>')+
      (playlist && webRadio?'<button type="button" id="load-playlist" class="button">'+(editorial?'Spotify editorial playlist':'Community station playlist')+'</button>':'')+
      '</div></div>'+
      (tracks.length?'<details class="air-tracks"><summary>Track list ('+tracks.length+')</summary><ol>'+tracks.map(([title,artist])=>'<li><strong>'+esc(title)+'</strong><span>'+esc(artist||'')+'</span></li>').join('')+'</ol></details>':'')+
      '<details class="own-recording"><summary>Play a full recording from your device</summary><label>Choose an audio file <input id="recording-file" type="file" accept="audio/*"></label></details>'+
      (webRadio?'<button type="button" class="button" id="official-soundtrack">Soundtrack playlist on Spotify</button>':'');
    const load = panel.querySelector('#load-playlist');
    if (load) load.onclick = () => loadPlaylist(playlist, dialTitle, editorial ? 'Spotify editorial' : 'Community station playlist');
    const official = panel.querySelector('#official-soundtrack');
    if (official) official.onclick = () => loadPlaylist(officialSoundtrack, 'Grand Theft Auto Official Playlist', 'Spotify editorial');
    const input = panel.querySelector('#recording-file');
    input.onchange = () => {
      const file = input.files[0];
      if (file) loadRecording(file);
      input.value = '';
    };
    return sample;
  }
  dial.onchange = () => {
    const next = selectStation();
    if (next && next.id !== currentStation().id && ['loading','playing'].includes(radioPhase)) stationToggle(next.id);
  };
  main.querySelector('.air-presets').onclick = event => {
    const button = event.target.closest('[data-preset]');
    if (!button) return;
    const station = stations.find(s => s.id === button.dataset.preset);
    const credit = stationCredit(station);
    if (!credit) return;
    dial.value = credit.title;
    dial.onchange();
  };
  selectStation();
}
