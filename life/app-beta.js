// Leonida Life: app-beta.js
// Android Beta (#app/beta): a website-only screen that tells someone how to join the Android closed test on Google
// Play: join the testers' Google Group, tap "Become a tester" on Google Play's page, install. Both steps happen on
// Google's own pages; this screen sends nothing. Up to and including 2.3.3 beta it was a form that kept an email address through
// the leonida-life-beta Worker (cloud/beta/worker.js); the form is gone and only "Remove my address" still talks to
// that Worker, for people who signed up then. The Android app never shows this screen (app-registry.js leaves it
// off the launcher there), so the Play data-safety answers are unchanged.
// The old device preference betaJoined is no longer read; removing an address still clears it.

const betaSignupURL = 'https://leonida-life-beta.paulmartinmcneill.workers.dev';
const betaTestersGroupURL = 'https://groups.google.com/g/leonida-life-testers';
const betaOptInURL = 'https://play.google.com/apps/testing/com.elpabloawakens.leonidalife';
const betaGroupURL = 'https://www.facebook.com/groups/leonidalife';
const betaInAndroid = location.hostname === 'appassets.androidplatform.net';

async function betaSend(path, body) {
  const response = await fetch(betaSignupURL + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  let data = {};
  try { data = await response.json(); } catch { /* An empty or broken answer is reported below. */ }
  if (!response.ok || !data.ok) throw Error(data.error || 'The removal service did not answer. Try again in a minute.');
}

function betaStepsView() {
  return '<section class="beta-join" aria-labelledby="beta-join-title"><h2 id="beta-join-title">Join the Android test</h2>' +
    '<p>Three steps, about two minutes. Use the Google account that is signed in to the Play Store on your Android phone.</p>' +
    '<ol class="beta-steps">' +
      '<li><h3>Join the testers’ group</h3>' +
        '<p>Google Play only lets members of this Google Group into the test. Other testers cannot see your address; only the studio can.</p>' +
        '<p><a class="beta-privacy" href="./life/privacy.html#beta" target="_blank" rel="noopener">How the group is used (privacy)</a></p>' +
        '<p><a class="button" href="'+esc(betaTestersGroupURL)+'" target="_blank" rel="noopener noreferrer">Open the testers’ group</a></p></li>' +
      '<li><h3>Tap “Become a tester”</h3>' +
        '<p>Open Google Play’s page for the test with the same account and accept.</p>' +
        '<p><a class="button" href="'+esc(betaOptInURL)+'" target="_blank" rel="noopener noreferrer">Open the test on Google Play</a></p></li>' +
      '<li><h3>Install it and keep it</h3>' +
        '<p>Install Leonida Life from Google Play and keep it on your phone for at least 14 days. Google only lets the app go public after enough testers have stayed in the test that long.</p></li>' +
    '</ol>' +
    '<p class="beta-small">If Google Play says the test is not available, check that step 1 used the same Google account and try again in a few minutes. Still stuck? Ask in the Facebook group.</p>' +
    '<p><a class="beta-privacy" href="'+esc(betaGroupURL)+'" target="_blank" rel="noopener noreferrer">Ask in the Facebook group</a></p></section>';
}

function betaRemoveView() {
  return '<details class="beta-remove"><summary>Signed up by email before? Remove my address</summary><form class="beta-remove-form" novalidate>' +
    '<p class="beta-small">This screen used to keep an email address for the test. If you left yours, you can take it off the list here.</p>' +
    '<label class="beta-field" for="beta-remove-email"><span>Email to remove</span>' +
    '<input id="beta-remove-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required maxlength="254" aria-describedby="beta-remove-status"></label>' +
    '<p><button type="submit" class="button ghost">Remove it</button></p>' +
    '<p id="beta-remove-status" class="beta-status" role="status" aria-live="polite"></p></form></details>';
}

hubScreens.beta = app => {
  main.innerHTML = '<article class="hub beta" style="'+appPaint(app)+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">Google Play · free</p>' +
    '<h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>' +
    (betaInAndroid ? '<p class="beta-intro">You already have the Android app. Share leonidalife.app with a friend who wants to try it.</p>' :
    '<div class="beta-panel">'+betaStepsView()+'</div>' +
    '<h2 class="beta-why">Why join</h2><ul class="beta-points">' +
      '<li><strong>The whole companion on your phone</strong><span>The map, guides, cheats, checklists and the rest, opening from your home screen like any app.</span></li>' +
      '<li><strong>First to get new features</strong><span>Testers get each update before anyone else.</span></li>' +
      '<li><strong>Help decide what comes next</strong><span>Tell us what breaks and what is missing; tester reports are fixed first.</span></li>' +
    '</ul>' +
    betaRemoveView() +
    // Shown by app-beta.css only where there is a mouse: someone at a computer who wants this page on their Android phone.
    '<div class="beta-scan"><img src="'+ASSETS+'qr-beta.svg" width="132" height="132" alt="QR code that opens this page">' +
      '<p><strong>On a computer?</strong> Scan this with your Android phone to open this page there and join from the phone.</p></div>' +
    '<p class="beta-other">Not on Android? Leonida Life works right here in your browser on any phone, tablet or computer. ' +
      'On iPhone, tap Share, then “Add to Home Screen” to keep it one tap away.</p>') +
    '<p class="hub-note">The Android app is free and has no adverts. Leonida Life is an unofficial fan-made app by ELPABLO Studios and is not connected with Rockstar Games or Take-Two Interactive.</p></article>';
  if (betaInAndroid) return;
  const page = main.querySelector('.beta');
  page.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target, button = form.querySelector('button[type=submit]'), status = form.querySelector('.beta-status');
    const email = form.elements.email.value.trim();
    if (!form.elements.email.checkValidity() || !email) { status.textContent = 'Enter the email address you signed up with.'; form.elements.email.focus(); return; }
    button.disabled = true;
    status.textContent = 'Removing…';
    try {
      await betaSend('/signup/remove', {email});
      status.textContent = 'Done. That address is no longer on the list.';
      form.reset();
      setShellPref('betaJoined', false);
    } catch (error) {
      // fetch() rejects with a TypeError whatever the browser's wording (offline, blocked, refused); the Worker's own
      // answers arrive as plain Errors carrying its message.
      status.textContent = error instanceof TypeError ? 'Could not reach the removal service. Check your connection, or ask on the Leonida Life Facebook page.' : error.message;
    } finally {
      if (button.isConnected) { button.disabled = false; if (document.activeElement === document.body) button.focus(); }
    }
  });
};
