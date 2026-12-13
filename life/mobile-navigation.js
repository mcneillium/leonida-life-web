const mobileNavigation = matchMedia('(max-width: 820px), (pointer: coarse) and (max-width: 1024px) and (max-height: 540px)');
// Give Android Back one history entry for the open panel. Following a destination
// consumes that entry in navigate(), so Back then returns to the original page.
let drawerOrigin='';
// A page chosen inside a pause menu group waits until Back has left the group's own entry, so that it
// takes the place of the menu's entry as before (navigate() in interface.js).
let drawerPending=null;
// Closing a panel that has an entry steps back off it, and that step lands a few milliseconds after it is asked
// for. A page asked for in that moment (by code: no finger is that quick) used to be undone by the step (D-03).
// Now it is put back when the step lands. navigate() gives the panel's entry to the new page, so the way forward
// to it is taken again, which adds nothing to the history. An address or a link puts the new page above the
// panel's entry, and the browser drops that page when the step lands, so it is opened again from where the step
// landed, as a page chosen in a pause menu group is (drawerPending): one entry for the one that was asked for.
// Either way Back from the new page reaches the page that was under the panel.
let drawerLeaving=null; // {steps, from, aside, asideMeta} while that step is on its way; aside: the address asked for meanwhile
// (by an address, or by navigate() from a pause menu group's entry, with its meta)
let drawerReturning=0; // performance.now() when the way forward was taken again; it lands within a moment
function drawerAside() {
  if (!drawerLeaving || location.href===drawerLeaving.from) return false;
  drawerLeaving.aside=location.hash;
  drawerOrigin='';
  return true;
}
window.addEventListener('hashchange',event=>{
  // The address passed on the way back and forward again is not a page to draw.
  if (drawerReturning && performance.now()-drawerReturning<1000) event.stopImmediatePropagation();
  else drawerAside();
},true);
// A group of the pause menu opened by a tap gets an entry of its own above the menu's, so that Back
// returns to the menu's first list. It is added only on a tap: a browser's Back button skips pages that
// add history entries without one.
function rememberPauseGroup(group) {
  if (!mobileNavigation.matches || !history.state?.studioDrawer || history.state.drawerKind!=='menu' || history.state.pauseGroup) return;
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  history.pushState({...history.state,pauseGroup:group},'',location.href);
}
// The menu drawer and Search each get a history entry, so the system Back button closes them
// instead of changing the page underneath.
function rememberDrawer(kind='menu') {
  drawerOrigin=location.href;
  const open=history.state?.studioDrawer;
  // Search's entry has the number under which its list is kept when a result is opened (catalog-search.js).
  if (!open || history.state.drawerKind!==kind)
    history[open?'replaceState':'pushState']({...history.state,studioDrawer:true,drawerKind:kind,pauseGroup:undefined,searchList:kind==='search'?Date.now():0},'',location.href);
}
// A small sheet opened by a tap (Sound, Spoiler settings, the QR code...) gets an entry too, so Back closes it
// instead of leaving it open over a page that has changed underneath (B31-01). One opened from the pause menu
// already sits on the menu's entry and keeps it, so Back still returns to the menu. Never without a tap: a
// browser's Back button skips pages that add history entries without one.
const sheetKinds=new Set(['palette','narration','spoilers','sound','keys','qr','install','import','regions','sample','flag','lightbox','capture','cluster']);
function rememberSheet(kind) {
  if (!sheetKinds.has(kind) || !mobileNavigation.matches || history.state?.studioDrawer) return;
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  drawerOrigin=location.href;
  history.pushState({...history.state,studioDrawer:true,drawerKind:kind,pauseGroup:undefined,searchList:0},'',location.href);
}
window.addEventListener('popstate',event=>{
  if (drawerPending) {
    const [hash,meta]=drawerPending;
    drawerPending=null;
    drawerLeaving=null;
    event.stopImmediatePropagation();
    navigate(hash,false,meta);
    return;
  }
  if (drawerReturning) {
    const lately=performance.now()-drawerReturning<1000;
    drawerReturning=0;
    if (lately) {
      // Back on the page that was asked for. It is drawn here only if it has not been drawn already.
      drawerOrigin='';
      if (renderedRouteHash===location.hash) event.stopImmediatePropagation();
      return;
    }
  }
  // A new address while the step back is on its way (this browser tells of it at once). It is drawn when the
  // step has landed.
  if (drawerAside()) {
    event.stopImmediatePropagation();
    return;
  }
  if (drawerLeaving) {
    const {steps,aside,asideMeta}=drawerLeaving;
    drawerLeaving=null;
    if (aside) {
      event.stopImmediatePropagation();
      drawerOrigin='';
      navigate(aside,false,asideMeta);
      return;
    }
    if (!drawerOrigin) {
      event.stopImmediatePropagation();
      drawerReturning=performance.now();
      history.go(steps);
      return;
    }
  }
  if (drawerUnwind) {
    // Leaving the entries a reloaded Search left behind: its own, and the map preview's above it.
    const same=drawerUnwind===location.href;
    if (same && event.state?.studioDrawer) {
      event.stopImmediatePropagation();
      history.back();
      return;
    }
    drawerUnwind='';
    if (same) {
      // The page was drawn for this address when it loaded. A panel opened in the moment before this
      // arrived has lost its entry, so give it a new one.
      event.stopImmediatePropagation();
      if (utilityDialog.open && mobileNavigation.matches && (utilityKind==='search' || utilityKind==='menu')) rememberDrawer(utilityKind);
      return;
    }
  }
  if (event.state?.studioDrawer && event.state.drawerKind==='apps') {
    event.stopImmediatePropagation();
    openUtility('apps');
  } else if (event.state?.studioDrawer && mobileNavigation.matches) {
    event.stopImmediatePropagation();
    if (event.state.drawerKind==='search') searchReturn();
    else if (sheetKinds.has(event.state.drawerKind)) history.back(); // Forward onto a closed sheet's entry: what it showed is gone, so stay on the page
    else showPauseEntry(event.state.pauseGroup);
  } else if (drawerOrigin && drawerOrigin===location.href) {
    event.stopImmediatePropagation();
    drawerOrigin='';
    if (utilityDialog.open) utilityDialog.close();
  } else {
    drawerOrigin='';
    // Forward from a list, Back from a menu group left behind a page chosen in it, or the device was turned.
    if (utilityDialog.open && (utilityKind==='search' || utilityKind==='menu') && mobileNavigation.matches) utilityDialog.close();
    // A sheet with no entry of its own (a wide screen, or one opened by code long after a tap) must not stay over a page that is changing.
    else if (utilityDialog.open && (utilityKind==='apps' || sheetKinds.has(utilityKind))) utilityDialog.close();
  }
},true);
// Show the menu as its history entry has it: the first list, or one group.
function showPauseEntry(group) {
  drawerOrigin=location.href;
  const open=utilityDialog.open && utilityKind==='menu';
  if (!group) {
    if (open && utilityDialog.dataset.pauseGroup) utilityDialog.querySelector('[data-pause-back]').click();
    else if (!open) openUtility('menu');
    return;
  }
  if (!open) openUtility('menu');
  if (utilityDialog.dataset.pauseGroup!==group) utilityDialog.querySelector('[data-pause-group="'+CSS.escape(group)+'"]')?.click();
}
utilityDialog.addEventListener('close',()=>{
  // A rapid Back, Forward, Escape sequence can deliver two queued close events together.
  // Only the first may step off the current dialog entry.
  if (utilityDialog.open || drawerLeaving) return;
  if (history.state?.studioDrawer && drawerOrigin===location.href) {
    const steps=history.state.pauseGroup ? 2 : 1;
    drawerLeaving={steps,from:location.href,aside:''};
    history.go(-steps);
  } else drawerOrigin='';
});
// A reload keeps history.state, so the page can start on a panel's own entry. The menu comes back as
// it was. Search cannot: what was typed is gone, and it would open empty over the screen. Step back
// off its entry instead, so the reload lands on the screen underneath and Back still means Back.
let drawerUnwind='';
function restoreMobileDrawer() {
  if (!history.state?.studioDrawer) return;
  if (history.state.drawerKind==='apps') { openUtility('apps'); return; }
  if (history.state.drawerKind==='search' || sheetKinds.has(history.state.drawerKind)) {
    drawerUnwind=location.href;
    history.back();
    return;
  }
  showPauseEntry(history.state.pauseGroup);
}
mobileNavigation.addEventListener('change',()=>{
  if (utilityDialog.open && utilityKind==='menu') openUtility('menu');
});

// Track only one deliberate, mostly horizontal touch. A map, an input or a
// horizontal scroller keeps its own gestures, as do Android's screen edges.
let drawerDrag=null;
function endDrawerDrag(cancelled=false) {
  const drag=drawerDrag;
  if (!drag) return;
  drawerDrag=null;
  if (drag.trackPage) window.removeEventListener('touchmove',moveDrawerDrag,true);
  if (!drag.started) return;
  utilityDialog.classList.remove('drawer-dragging');
  utilityDialog.style.removeProperty('--drawer-offset');
  utilityDialog.style.removeProperty('--drawer-scrim');
  const travel=drag.opening?drag.dx:-drag.dx;
  const complete=!cancelled && (travel>=drag.width*.32 || (travel>=56 && performance.now()-drag.time<440));
  if (drag.opening && complete && utilityDialog.open && utilityKind==='menu') rememberDrawer();
  if (drag.opening!==complete && utilityDialog.open && utilityKind==='menu') closeUtility();
}
function moveDrawerDrag(event) {
  const drag=drawerDrag;
  if (!drag) return;
  if (event.touches.length!==1) return endDrawerDrag(true);
  const touch=event.touches[0];
  drag.dx=touch.clientX-drag.x;
  const dy=Math.abs(touch.clientY-drag.y);
  const distance=drag.opening?drag.dx:-drag.dx;
  if (!drag.started) {
    if (dy>10 && dy>Math.abs(drag.dx) || distance < -10) return endDrawerDrag(true);
    if (distance<12 || distance<dy*1.5) return;
    drag.started=true;
    if (drag.opening) {
      openUtility('menu');
      utilityInvoker=document.querySelector('.menu-button');
    }
    drag.width=utilityDialog.getBoundingClientRect().width;
    utilityDialog.classList.add('drawer-dragging');
  }
  if (event.cancelable) event.preventDefault();
  const offset=Math.max(-drag.width,Math.min(0,drag.opening?drag.dx-drag.width:drag.dx));
  utilityDialog.style.setProperty('--drawer-offset',offset+'px');
  utilityDialog.style.setProperty('--drawer-scrim',String(1+offset/drag.width));
}
window.addEventListener('touchstart',event=>{
  if (drawerDrag) endDrawerDrag(true);
  if (!mobileNavigation.matches || event.touches.length!==1) return;
  const target=event.target;
  const touch=event.touches[0];
  if (!(target instanceof Element) || touch.clientX<24 || touch.clientX>innerWidth-24) return;
  const opening=!utilityDialog.open;
  // The phone launcher replaced the edge-swipe drawer; the pause menu opens from Settings.
  if (opening && document.body.dataset.shell==='phone') return;
  if (opening) {
    if (document.querySelector('dialog[open]')) return;
    const handle=target.closest('.menu-button,.dock-menu');
    if (!handle) {
      if (target.closest('#main') && (route?.view==='discover' || route?.view==='atlas')) return;
      if (touch.clientX>64 || !target.closest('#main,.brand')) return;
      if (target.closest('canvas,.map-viewport,.discovery-stage,.atlas-frame,.field-doors,.postcard-grid,input,select,textarea,button,a:not(.brand),[role=slider],video')) return;
      for (let el=target;el && el!==document.body;el=el.parentElement) {
        if (el.scrollWidth>el.clientWidth+2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
      }
    }
  } else if (utilityKind!=='menu' || !utilityDialog.contains(target)) return;
  const trackPage=!target.closest('#topbar,#utility-dialog');
  drawerDrag={opening,x:touch.clientX,y:touch.clientY,dx:0,time:performance.now(),started:false,trackPage};
  if (trackPage) window.addEventListener('touchmove',moveDrawerDrag,{capture:true,passive:false});
},{capture:true,passive:true});
for (const surface of [document.querySelector('#topbar'), utilityDialog])
  surface.addEventListener('touchmove',moveDrawerDrag,{capture:true,passive:false});
window.addEventListener('touchend',()=>endDrawerDrag(),{capture:true,passive:true});
window.addEventListener('touchcancel',()=>endDrawerDrag(true),{capture:true,passive:true});
