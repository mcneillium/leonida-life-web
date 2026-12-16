// Compact Home and its dock share one placement operation, whether a player drags or taps.
function phonePinLayout() {
  const prefs = shellPrefs(), seen = new Set();
  const slots = values => Array.from({length:4}, (_, i) => {
    const id = values[i] === 'search' ? 'dispatch' : values[i];
    if (!phoneAppById.has(id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  });
  let dock = Array.isArray(prefs.dock) ? prefs.dock : shellDefaults.dock;
  if (!prefs.dockEdited && dock.join('|') === shellDefaults.dock.join('|')) dock = ['map','vehicles','cheats','radio'];
  return {dock:slots(dock), home:slots(Array.isArray(prefs.homePins) ? prefs.homePins : [])};
}

function phonePinRow(zone) {
  const ids = phonePinLayout()[zone], dock = zone === 'dock';
  if (!dock && !ids.some(Boolean)) return '';
  return '<nav class="'+(dock ? 'phone-dock' : 'phone-home-pins')+'" aria-label="'+(dock ? 'Pinned apps' : 'Home apps')+'">'+
    ids.map(id => id ? phoneAppIcon(phoneAppById.get(id), dock ? ' in-dock' : '') : '<span aria-hidden="true"></span>').join('')+'</nav>';
}

function phonePinSource(layout, id) {
  for (const zone of ['home','dock']) {
    const index = layout[zone].indexOf(id);
    if (index >= 0) return {zone,index};
  }
  return null;
}

function finishPhonePin(id, zone, index) {
  const layout = phonePinLayout(), source = phonePinSource(layout,id);
  if (zone) {
    if (!['home','dock'].includes(zone) || !Number.isInteger(index) || index < 0 || index > 3) return;
    if (source) layout[source.zone][source.index] = layout[zone][index];
    layout[zone][index] = id;
  } else if (source) layout[source.zone][source.index] = null;
  setShellPrefs({homePins:layout.home, dock:layout.dock, dockEdited:true}, 'homePins');
  utilityDialog.close();
  requestAnimationFrame(() => {
    const home = document.querySelector(phoneDesktop() ? '#phone-device .phone-home' : '#main .phone-home');
    (home?.querySelector('.phone-app[data-id="'+CSS.escape(id)+'"]') || home?.querySelector('.phone-apps-button'))?.focus({preventScroll:true});
  });
  notifyUser(phoneAppById.get(id).name+(zone ? ' placed on '+(zone === 'dock' ? 'the dock.' : 'Home.') : ' unpinned.'));
}

function openPhonePinBoard(id) {
  if (!phoneAppById.has(id)) return;
  if (!utilityDialog.open || utilityKind !== 'apps') openUtility('apps');
  const body = utilityDialog.querySelector('.utility-body'), layout = phonePinLayout();
  const app = phoneAppById.get(id), source = phonePinSource(layout,id);
  body.querySelector('[data-pin-board]')?.remove();
  const board = document.createElement('div');
  board.setAttribute('data-pin-board',id);
  const row = (zone,title) => '<section data-pin-zone="'+zone+'"><h3>'+title+'</h3><div class="pin-slots">'+
    layout[zone].map((slot,i) => {
      const icon = phoneAppById.get(slot), label = icon?.name || 'Empty';
      const verb = slot === id ? 'Keep here' : !icon ? 'Place here' : source ? 'Swap with '+label : 'Replace '+label;
      return '<button type="button" data-pin-index="'+i+'" aria-label="'+esc(title+', position '+(i+1)+'. '+verb)+'"'+(icon ? ' style="'+appPaint(icon)+'"' : '')+'>'+
        '<span class="pin-disc">'+(icon ? phoneGlyph(icon.icon) : '+')+'</span><span>'+esc(label)+'</span></button>';
    }).join('')+'</div></section>';
  board.innerHTML = '<p>Drag <strong>'+esc(app.name)+'</strong> to a position, or tap one.</p>'+row('home','Home')+row('dock','Dock')+
    '<div class="pin-commands"><button type="button" data-pin-cancel>Cancel</button>'+
    (source ? '<button type="button" data-pin-remove>Unpin '+esc(app.name)+'</button>' : '')+'</div>';
  body.append(board);
  utilityDialog.classList.add('pin-placing');
  utilityDialog.querySelector('#utility-title').textContent = 'Arrange apps';
  board.querySelector('[data-pin-index]').focus({preventScroll:true});
  board.addEventListener('click', event => {
    const slot = event.target.closest('[data-pin-index]');
    if (slot) finishPhonePin(id,slot.closest('[data-pin-zone]').dataset.pinZone,Number(slot.dataset.pinIndex));
    else if (event.target.closest('[data-pin-remove]')) finishPhonePin(id,null);
    else if (event.target.closest('[data-pin-cancel]')) utilityDialog.close();
  });
}

function wirePhonePinDrawer(addHome = false) {
  utilityDialog.classList.remove('pin-placing');
  const grid = utilityDialog.querySelector('.phone-drawer-grid');
  if (addHome) {
    grid.addEventListener('click', event => {
      const app = event.target.closest('button.phone-app');
      if (!app || app.hidden) return;
      const layout = phonePinLayout(), index = layout.home.indexOf(null);
      if (index < 0 || phonePinSource(layout,app.dataset.id)) {
        utilityDialog.close();
        notifyUser('Home changed. Open All apps to arrange your shortcuts.');
        return;
      }
      finishPhonePin(app.dataset.id,'home',index);
    });
    return;
  }
  const edit = utilityDialog.querySelector('[data-pin-arrange]');
  edit.addEventListener('click', () => {
    const on = edit.getAttribute('aria-pressed') !== 'true';
    edit.setAttribute('aria-pressed',String(on));
    edit.textContent = on ? 'Choose an app to place' : 'Arrange apps';
  });
  grid.addEventListener('click', event => {
    const link = event.target.closest('.phone-app');
    if (!link || edit.getAttribute('aria-pressed') !== 'true') return;
    event.preventDefault();
    event.stopPropagation();
    openPhonePinBoard(link.dataset.id);
  },true);
  wirePhonePinGestures(grid);
}

// Touch scrolling wins until the hold starts. After pickup, the same finger can travel into either row.
function wirePhonePinGestures(root) {
  const start = (event, touch) => {
    const icon = event.target.closest('.phone-app');
    if (!icon || (touch ? event.touches.length !== 1 : event.button !== 0 || event.pointerType === 'touch')) return;
    const point = touch ? event.touches[0] : event;
    const session = new AbortController(), options = {capture:true,signal:session.signal,passive:false};
    const id = icon.dataset.id;
    let active = false, moved = false, nativeMenu = false, over = null, ghost = null;
    const cleanup = () => { clearTimeout(timer); session.abort(); over?.classList.remove('pin-over'); ghost?.remove(); };
    const pickup = () => {
      if (!icon.isConnected) { cleanup(); return; }
      active = true;
      phoneTap(12);
      openPhonePinBoard(id);
      ghost = document.createElement('span');
      ghost.className = 'pin-drag-icon';
      ghost.style.cssText = appPaint(phoneAppById.get(id));
      ghost.setAttribute('aria-hidden','true');
      ghost.innerHTML = phoneGlyph(phoneAppById.get(id).icon);
      ghost.hidden = true;
      utilityDialog.append(ghost);
    };
    const timer = setTimeout(pickup,400);
    const locationOf = e => touch ? [...e.changedTouches].find(t => t.identifier === point.identifier) : e.pointerId === point.pointerId ? e : null;
    const slotAt = p => document.elementFromPoint(p.clientX,p.clientY)?.closest('[data-pin-board] [data-pin-index]');
    const move = e => {
      const p = locationOf(e);
      if (!p) return;
      const distance = Math.hypot(p.clientX-point.clientX,p.clientY-point.clientY);
      if (!active) {
        if (distance <= 9) return;
        if (touch) { cleanup(); return; }
        clearTimeout(timer);
        pickup();
        if (!active) return;
      }
      if (e.cancelable) e.preventDefault();
      if (distance > 7) moved = true;
      ghost.hidden = !moved;
      const box = utilityDialog.getBoundingClientRect();
      ghost.style.left = ((p.clientX - box.left) * utilityDialog.offsetWidth / box.width - utilityDialog.clientLeft)+'px';
      ghost.style.top = ((p.clientY - box.top) * utilityDialog.offsetHeight / box.height - utilityDialog.clientTop)+'px';
      over?.classList.remove('pin-over');
      over = slotAt(p);
      over?.classList.add('pin-over');
    };
    const end = e => {
      const p = locationOf(e);
      if (!p) return;
      cleanup();
      if (!active) return;
      if (e.cancelable) e.preventDefault();
      // A mouse click can be delivered after pointerup; it must not open the app under the drop.
      if (!touch) {
        const swallow = click => { click.preventDefault(); click.stopImmediatePropagation(); };
        document.addEventListener('click',swallow,{capture:true,once:true});
        setTimeout(() => document.removeEventListener('click',swallow,true),0);
      }
      if (!moved) return; // A hold followed by a lift leaves the same choices available by tap.
      const slot = slotAt(p);
      if (slot) finishPhonePin(id,slot.closest('[data-pin-zone]').dataset.pinZone,Number(slot.dataset.pinIndex));
      else if (utilityDialog.querySelector('[data-pin-board]')) utilityDialog.close();
    };
    const cancel = e => {
      cleanup();
      // Some WebViews cancel the stationary touch even after their long-press menu was prevented.
      // Leave the position buttons available for the player's next tap.
      if (nativeMenu && !moved && e?.type === 'touchcancel') return;
      if (active && utilityDialog.open) utilityDialog.close();
    };
    document.addEventListener(touch ? 'touchmove' : 'pointermove',move,options);
    document.addEventListener(touch ? 'touchend' : 'pointerup',end,options);
    document.addEventListener(touch ? 'touchcancel' : 'pointercancel',cancel,options);
    document.addEventListener('contextmenu',e => {
      // Android may retarget its long-press menu to the placement board drawn beneath the finger.
      if (e.target.closest('.phone-app') === icon || (active && utilityDialog.contains(e.target))) {
        nativeMenu = true;
        e.preventDefault();
      }
    },options);
    if (touch) document.addEventListener('touchstart',e => { if (e.touches.length > 1) cancel(); },options);
    window.addEventListener('blur',cancel,{signal:session.signal});
    window.addEventListener('pagehide',cleanup,{signal:session.signal});
    utilityDialog.addEventListener('close',cleanup,{signal:session.signal});
  };
  root.addEventListener('touchstart',e => start(e,true),{passive:true});
  root.addEventListener('pointerdown',e => start(e,false));
}
