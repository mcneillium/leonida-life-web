const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (standalone) location.replace('./play.html');

const previews = [...document.querySelectorAll('.exhibit')];
const links = [...document.querySelectorAll('.switches a')];
function showPreview(hash) {
  const active = previews.find((panel) => '#' + panel.id === hash) || previews[0];
  for (const panel of previews) panel.hidden = panel !== active;
  for (const link of links) {
    if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}
for (const link of links) {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(null, '', link.hash);
    showPreview(link.hash);
  });
}
showPreview(location.hash);
window.addEventListener('hashchange', () => showPreview(location.hash));

const install = document.querySelector('#install');
const help = document.querySelector('#install-help');
const native = document.querySelector('#native-install');
const steps = document.querySelector('#install-steps');
let pendingInstall = null;
const secure = isSecureContext && ['https:', 'http:'].includes(location.protocol);
let offlineSetup;
function prepareOffline() {
  if (!secure || !('serviceWorker' in navigator) || offlineSetup) return;
  offlineSetup = navigator.serviceWorker.register('./offline.js').catch(() => {
    offlineSetup = null;
    document.querySelector('#offline-note').textContent =
      'Offline setup failed. Open the companion while connected and reload to try again.';
  });
}
// A first visit often goes straight into the app. Give that navigation the
// connection before downloading the map, fonts and offline catalog in the background.
window.addEventListener('load', () => setTimeout(prepareOffline, 8000), {once:true});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  pendingInstall = event;
  native.hidden = false;
  if (help.open) steps.textContent = 'Your browser is ready. Choose Install app to continue.';
});
function showHelp() {
  const appleMobile =
    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safariMac =
    /Macintosh/.test(navigator.userAgent) &&
    /Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|Edg\//.test(navigator.userAgent);
  steps.textContent = !secure
    ? 'Open this project at its HTTPS address or use the local preview launcher.'
    : appleMobile
      ? 'In Safari, open Share and choose Add to Home Screen. Turn on Open as Web App if offered, then tap Add.'
      : safariMac
        ? 'In Safari, open the File menu and choose Add to Dock if available.'
        : 'Look for Install app or Add to Home screen in your browser menu. You can also open the web app and start exploring now.';
  if (!help.open) help.showModal();
}
async function installApp() {
  prepareOffline();
  if (!pendingInstall) return showHelp();
  const prompt = pendingInstall;
  pendingInstall = null;
  native.hidden = true;
  if (help.open) help.close();
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } catch {
    showHelp();
  }
}
install.addEventListener('click', installApp);
native.addEventListener('click', installApp);
window.addEventListener('appinstalled', () => {
  pendingInstall = null;
  install.hidden = true;
  if (help.open) help.close();
});
