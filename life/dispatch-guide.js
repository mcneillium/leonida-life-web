// A guide link names one saved checklist step. Mission stages and checklist steps have independent IDs.
function dispatchGuideStepPath(guide, stepId) {
  return pathFor('guides', guide) + '/step/' + encodeURIComponent(stepId);
}

function dispatchGuideLink(guide, stepId) {
  return '<a class="button quiet" data-dispatch-guide-step="' + esc(stepId) +
    '" href="#assistant/objective/' + encodeURIComponent(guide.id) + '/' + encodeURIComponent(stepId) +
    '">Ask Intel about this step</a>';
}

document.addEventListener('click', event => {
  const link = event.target.closest('[data-dispatch-guide-step]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey) return;
  const guide = route.detail;
  if (!guide || !dispatchGuideContext(guide.id, link.dataset.dispatchGuideStep)) return;
  // Back should restore this step even if the original link opened the top of the guide.
  history.replaceState(history.state, '', dispatchGuideStepPath(guide, link.dataset.dispatchGuideStep));
  event.preventDefault();
  navigate(link.hash);
});

function focusDispatchGuideStep(guide) {
  if (guide.type !== 'guide' || !allowed(guide, state)) return false;
  const prefix = pathFor('guides', guide) + '/step/';
  if (!location.hash.startsWith(prefix)) return false;
  const id = location.hash.slice(prefix.length);
  const input = [...detailDialog.querySelectorAll('input[data-field="step"]')].find(control => encodeURIComponent(control.dataset.id) === id);
  if (!input) return false;
  input.focus({ preventScroll: true });
  input.closest('li').scrollIntoView({ block: 'center', behavior: 'instant' });
  return true;
}

function dispatchGuideContext(guideId, stepId) {
  const guide = findItem('guide', guideId);
  if (!allowed(guide, state)) return null;
  const index = guide.steps.findIndex(step => step.id === stepId);
  if (index < 0) return null;
  const step = guide.steps[index];
  return {
    kind: 'objective', id: guide.id, stepId, game: 'vi',
    title: step.title || 'Step ' + (index + 1),
    label: guide.title + ' · Step ' + (index + 1) + ' of ' + guide.steps.length,
    path: dispatchGuideStepPath(guide, stepId),
  };
}

function dispatchGuideNotes(context) {
  // Re-read visibility and progress. A saved conversation can outlive a changed chapter or a checked step.
  const current = dispatchGuideContext(context.id, context.stepId);
  if (!current) return [];
  const guide = findItem('guide', current.id);
  const index = guide.steps.findIndex(step => step.id === current.stepId);
  const step = guide.steps[index];
  const done = recordFor(guide).steps.includes(step.id);
  const proof = { guideId: guide.id, stepId: step.id };
  const label = guide.source?.startsWith('research-gta-6-') ? 'Walkthrough, from a community guide' : 'Guide reference';
  const objective = {
    ...proof, title: current.title, text: step.body, scope: 'step', score: 100,
    status: done ? 'Checked in this playthrough' : 'Unchecked in this playthrough',
    sourceName: label, url: guide.walkthroughURL || guide.source, localPath: current.path,
  };
  const scene = guide.id === 'gone-fishing' && fishingPhotos[step.id];
  if (scene) {
    objective.image = gtaBasePhoto(scene[0]);
    objective.imageCaption = 'Objective photo · ' + scene[1];
  }
  const notes = [objective];

  // Only these two authored relationships associate a pin with an individual checklist step.
  const stepPath = guide.stepPaths?.[index] || '';
  const ids = new Set(walkthroughPins[guide.id]?.[step.id] || []);
  const stepPin = /^#discover\/([\w-]+)$/.exec(stepPath);
  if (stepPin) ids.add(stepPin[1]);
  for (const id of ids) {
    const pin = discoveryRecords().byId.get(id);
    if (!pin || discoveryLater(pin) || discoveryHeld(pin)) continue;
    const shown = discoveryShown(pin);
    const name = guide.encounter?.discoveryStops?.find(stop => stop.id === id)?.label || shown.name;
    const note = { ...dispatchPinNote(pin), ...proof, title: name, scope: 'pin',
      sourceName: 'Mapped stop for this step', score: 95 };
    if (shown.shot) {
      note.image = discoveryCaptureBase + encodeURIComponent(shown.shot);
      note.imageCaption = 'Location photo · ' + shown.name;
    }
    notes.push(note);
  }
  if (notes.length > 1) {
    objective.text += ' Mapped ' + (notes.length === 2 ? 'stop: ' : 'stops: ') +
      notes.slice(1).map(note => note.title).join(' and ') + '.';
  } else if (stepPath.startsWith('#discover/search/')) {
    const query = decodeURIComponent(stepPath.slice('#discover/search/'.length));
    const text = 'The guide links an atlas search for “' + query + '”. This step has no recorded pin.';
    objective.text += ' ' + text;
    notes.push({ ...proof, title: query, text, localPath: stepPath, scope: 'search', sourceName: 'Atlas search for this step' });
  } else if (stepPath.startsWith('#catalog/card/')) {
    const text = 'The card checklist records its district. Open the card entry to check its reported sightings.';
    objective.text += '. ' + text;
    notes.push({ ...proof, title: current.title, text, localPath: stepPath, scope: 'card',
      sourceName: 'Collectible card record' });
  } else {
    const mission = missionForGuide(guide);
    const area = findItem('place', guide.encounter?.placeId || mission?.startArea);
    if (area?.point) {
      const text = 'The guide starts in ' + area.title + '. The exact position for this step is unrecorded.';
      objective.text += ' ' + text;
      notes.push({ ...proof, title: area.title, text, localPath: pathFor('atlas', area, area.region),
        scope: 'area', sourceName: 'Guide starting area' });
    } else {
      objective.text += ' This step has no recorded map pin.';
    }
  }
  objective.text += ' ' + objective.status + '.';
  return notes;
}

function dispatchGuideCard(note) {
  if (!dispatchGuideContext(note.guideId, note.stepId)) return '';
  const actions = { step: 'Return to this step', pin: 'Open map location',
    area: 'View guide starting area', search: 'Search the atlas', card: 'Card details and sightings' };
  const preview = note.scope === 'pin' ? pinPreviewButton(note.localPath, note.title) : '';
  const photo = note.image ? '<div class="walkthrough-frame">' + walkthroughPhoto(note.image, note.imageCaption) + '</div>' : '';
  return '<div class="dispatch-source-card" data-guide-evidence="' + esc(note.scope) + '"><div><small>' +
    esc(note.sourceName) + '</small><strong>' + esc(note.title) + '</strong>' + photo +
    '<a class="button" href="' + esc(note.localPath) + '">' + esc(actions[note.scope]) + '</a>' + preview +
    privatePinNoteEvidence(note.pinId) + '</div></div>';
}
