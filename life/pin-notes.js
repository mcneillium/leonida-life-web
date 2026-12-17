// Pin notes share the playthrough's existing notes dictionary and backup format.
const privatePinKey = id => 'pin/' + id;
function visibleNotePin(id) {
  const pin = id && discoveryRecords().byId.get(id);
  return pin && (!state.spoilers || storyPinShown(pin)) ? pin : null;
}
function privatePinText(id) {
  const text = state.notes?.[privatePinKey(id)];
  return typeof text === 'string' ? text : '';
}
function privatePinEditor(pin) {
  if (!visibleNotePin(pin.id)) return '';
  const text = privatePinText(pin.id);
  return '<details class="pin-note-editor" data-pin-note="' + esc(pin.id) + '"><summary>My private pin note' +
    (text ? ' · saved' : '') + '</summary><label>Note for ' + esc(discoveryName(pin)) +
    '<textarea maxlength="600" rows="3" placeholder="What do you want to remember?" aria-describedby="pin-note-privacy">' +
    esc(text) + '</textarea></label><small role="status"></small>' +
    // The status sits directly under the box, so "Not saved" is seen while typing (QA-H1); the line below says what happens to a note, not that this one was saved.
    '<p id="pin-note-privacy">Notes are kept in this playthrough and included in your backups. Shared map links leave your note out.</p>' +
    '<div><button type="button" class="button quiet" data-note-delete' + (text ? '' : ' disabled') + '>Delete note</button>' +
    '<button type="button" class="button" data-note-retry hidden>Retry save</button></div></details>';
}
// Called only from HTML renderers. Keep player text out of model evidence, reports and shared URLs.
function privatePinNoteEvidence(id) {
  if (!visibleNotePin(id)) return '';
  const text = privatePinText(id);
  return text ? '<details class="pin-note-evidence"><summary>My private pin note</summary><p>' + esc(text) + '</p></details>' : '';
}
function privateMapNotebook() {
  const rows = [];
  for (const [key,text] of Object.entries(state.notes || {})) {
    if (typeof text !== 'string' || !text.trim()) continue;
    if (key.startsWith('pin/')) {
      const pin = visibleNotePin(key.slice(4));
      if (pin) rows.push([discoveryName(pin), discoveryPinHref(pin.id), text, key]);
    } else {
      const item = byKey(key);
      if (item && ['place','region'].includes(item.type) && allowed(item,state)) {
        const path = item.type === 'region' ? pathFor('atlas',null,item.id) : pathFor('atlas',item,item.region);
        rows.push([item.title,path,text,key]);
      }
    }
  }
  if (!rows.length) return '';
  rows.sort(([a],[b]) => a.localeCompare(b));
  return '<details class="edition-panel found-notebook private-map-notebook"><summary>My private map notes · ' + rows.length +
    '</summary><ul>' + rows.map(([title,path,text,key]) => '<li><a href="' + esc(path) + '" data-open-map-note="' + esc(key) + '">' + esc(title) +
    '</a><p>' + esc(text) + '</p></li>').join('') + '</ul></details>';
}
function persistPinEditor(editor) {
  const id = editor.dataset.pinNote;
  if (!editor.isConnected || discoveryView?.active?.id !== id || !visibleNotePin(id)) return false;
  const input = editor.querySelector('textarea');
  const status = editor.querySelector('[role="status"]'), retry = editor.querySelector('[data-note-retry]');
  if (input.value.length > 600 || !plain(state.notes)) {
    status.textContent = input.value.length > 600 ? 'Use 600 characters or fewer.' : 'Your saved notes could not be read.';
    return false;
  }
  const key = privatePinKey(id), previous = state.notes, next = {...previous};
  if (input.value.trim()) next[key] = input.value;
  else delete next[key];
  if (next[key] !== previous[key]) {
    state.notes = next;
    // Full (QA-B3-6): the text stays in the box, and the summary does not say "saved" over text that is not.
    if (!textFits(previous[key], next[key])) {
      state.notes = previous;
      status.textContent = playthroughFullText;
      editor.querySelector('summary').textContent = 'My private pin note · not saved';
      // On a phone the box can sit at the foot of the panel: bring the line into view without moving focus (QA-H1).
      status.scrollIntoView({block:'nearest'});
      return false;
    }
    if (!save()) {
      state.notes = previous;
      retry.hidden = false;
      status.textContent = 'Could not save. Your edit is still here.';
      return false;
    }
  }
  retry.hidden = true;
  editor.querySelector('[data-note-delete]').disabled = !next[key];
  editor.querySelector('summary').textContent = 'My private pin note' + (next[key] ? ' · saved' : '');
  status.textContent = next[key] ? 'Saved to this playthrough.' : 'No saved note.';
  return true;
}
document.addEventListener('input', event => {
  if (event.target.matches('.pin-note-editor textarea')) persistPinEditor(event.target.closest('.pin-note-editor'));
});
document.addEventListener('click', event => {
  const link = event.target.closest('[data-open-map-note]');
  if (link && !event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    event.preventDefault();
    navigate(link.hash,false,{regionReset:link.dataset.openMapNote.startsWith('region/')});
    let target;
    if (link.dataset.openMapNote.startsWith('pin/')) {
      const editor = main.querySelector('.pin-note-editor');
      if (editor) {
        editor.open = true;
        target = editor.querySelector('summary');
      }
    } else if (atlas) {
      setSheet('expanded');
      const fields = [...atlas.frame.querySelectorAll('[data-field="place-note"]')].filter(input =>
        input.dataset.id === link.dataset.openMapNote);
      for (const input of fields) {
        const details = input.closest('details');
        if (details) details.open = true;
      }
      target = fields.find(input => input.getClientRects().length);
    }
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
    return;
  }
  const button = event.target.closest('[data-note-delete],[data-note-retry]');
  if (!button) return;
  const editor = button.closest('.pin-note-editor'), input = editor.querySelector('textarea');
  if (button.hasAttribute('data-note-delete')) input.value = '';
  persistPinEditor(editor);
  input.focus({preventScroll:true});
});
