// Leonida Life: app-beta.js
// Android Beta (#app/beta): a website-only form where someone leaves the Google Play email address they want invited
// to the Android test. It posts to the leonida-life-beta Worker (cloud/beta/worker.js), which keeps the address in
// its own database until the owner adds it in Play Console. The Android app never shows this screen
// (app-registry.js leaves it off the launcher there), so the Play data-safety answers are unchanged.
// Device preference, kept with shellPrefs(): betaJoined (true once this device has signed up). The address itself is
// not kept on the device and nothing is added to the playthrough.

const betaSignupURL = 'https://leonida-life-beta.paulmartinmcneill.workers.dev';
const betaOptInURL = 'https://play.google.com/apps/internaltest/4701231323260526954';
const betaGroupURL = 'https://www.facebook.com/groups/leonidalife';
const betaInAndroid = location.hostname === 'appassets.androidplatform.net';

async function betaSend(path, body) {
  const response = await fetch(betaSignupURL + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
  let data = {};
  try { data = await response.json(); } catch { /* An empty or broken answer is reported below. */ }
  if (!response.ok || !data.ok) throw Error(data.error || 'The sign-up service did not answer. Try again in a minute.');
}

function betaJoinedView() {
  return '<section class="beta-done" aria-labelledby="beta-done-title"><h2 id="beta-done-title" tabindex="-1">You’re on the list</h2>' +
    '<p>Your address will be added to the Android test by hand, usually within a few days. After that, open the link below on your Android phone while signed in to Google Play with the same account, accept the invitation and install.</p>' +
    '<p><a class="button" href="'+esc(betaOptInURL)+'" target="_blank" rel="noopener noreferrer">Open the test on Google Play</a></p>' +
    '<p class="beta-small">If Google Play says the test is not available, you have not been added yet. Check again later, or ask in the ' +
    '<a href="'+esc(betaGroupURL)+'" target="_blank" rel="noopener noreferrer">Facebook group</a>.</p>' +
    '<p><button type="button" class="beta-link" data-beta-again>Sign up a different address</button></p></section>';
}

function betaFormView() {
  return '<form class="beta-form" novalidate aria-labelledby="beta-form-title"><h2 id="beta-form-title">Join the Android beta</h2>' +
    '<label class="beta-field" for="beta-email"><span>Your Google Play email</span>' +
    '<input id="beta-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required maxlength="254" aria-describedby="beta-email-help beta-status"></label>' +
    '<p id="beta-email-help" class="beta-small">The Google account signed in to the Play Store on your Android phone.</p>' +
    // Left empty by people; filled in by form-filling bots. Hidden from sight and from screen readers.
    '<div class="beta-trap" aria-hidden="true"><label>Website <input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>' +
    '<label class="beta-agree"><input name="consent" type="checkbox" required> <span>Leonida Life may keep this address to invite me to the Android test. It is used for nothing else, never shared, and deleted after 12 months or when I ask.</span></label>' +
    '<p class="beta-small"><a class="beta-privacy" href="./life/privacy.html#beta" target="_blank" rel="noopener">How your address is kept (privacy)</a></p>' +
    '<p><button type="submit" class="button">Join the beta</button></p>' +
    '<p id="beta-status" class="beta-status" role="status" aria-live="polite"></p></form>';
}

function betaRemoveView() {
  return '<details class="beta-remove"><summary>Remove my address</summary><form class="beta-remove-form" novalidate>' +
    '<label class="beta-field" for="beta-remove-email"><span>Email to remove</span>' +
    '<input id="beta-remove-email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required maxlength="254" aria-describedby="beta-remove-status"></label>' +
    '<p><button type="submit" class="button ghost">Remove it</button></p>' +
    '<p id="beta-remove-status" class="beta-status" role="status" aria-live="polite"></p></form></details>';
}

hubScreens.beta = app => {
  const joined = shellPrefs().betaJoined === true;
  main.innerHTML = '<article class="hub beta" style="--a:'+app.palette[0]+';--b:'+app.palette[1]+'">' +
    '<header class="hub-hero"><span class="hub-icon">'+phoneGlyph(app.icon)+'</span><div><p class="hub-brow">Google Play · free</p>' +
    '<h1>'+esc(app.name)+'</h1><p>'+esc(app.description)+'</p></div></header>' +
    (betaInAndroid ? '<p class="beta-intro">You already have the Android app. Share leonidalife.app with a friend who wants to try it.</p>' :
    '<div class="beta-panel" data-beta-panel>'+(joined ? betaJoinedView() : betaFormView())+'</div>' +
    '<h2 class="beta-why">Why join</h2><ul class="beta-points">' +
      '<li><strong>The whole companion on your phone</strong><span>The map, guides, cheats, checklists and the rest, opening from your home screen like any app.</span></li>' +
      '<li><strong>First to get new features</strong><span>Testers get each update before anyone else.</span></li>' +
      '<li><strong>Help decide what comes next</strong><span>Tell us what breaks and what is missing; tester reports are fixed first.</span></li>' +
    '</ul>' +
    betaRemoveView() +
    '<p class="beta-other">Not on Android? Leonida Life works right here in your browser on any phone, tablet or computer. ' +
      'On iPhone, tap Share, then “Add to Home Screen” to keep it one tap away.</p>') +
    '<p class="hub-note">The Android app is free and has no adverts. Leonida Life is an unofficial fan-made app by ELPABLO Studios and is not connected with Rockstar Games or Take-Two Interactive.</p></article>';
  if (betaInAndroid) return;
  const page = main.querySelector('.beta'), panel = page.querySelector('[data-beta-panel]');
  page.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target, button = form.querySelector('button[type=submit]'), status = form.querySelector('.beta-status');
    const email = form.elements.email.value.trim();
    const removing = form.classList.contains('beta-remove-form');
    if (!form.elements.email.checkValidity() || !email) { status.textContent = 'Enter the email address of your Google account.'; form.elements.email.focus(); return; }
    if (!removing && !form.elements.consent.checked) { status.textContent = 'Tick the box to agree, then try again.'; form.elements.consent.focus(); return; }
    button.disabled = true;
    status.textContent = removing ? 'Removing…' : 'Signing you up…';
    try {
      if (removing) {
        await betaSend('/signup/remove', {email});
        status.textContent = 'Done. That address is no longer on the list.';
        form.reset();
        setShellPref('betaJoined', false);
        if (panel.querySelector('.beta-done')) panel.innerHTML = betaFormView();
      } else {
        await betaSend('/signup', {email, consent:true, website:form.elements.website.value});
        setShellPref('betaJoined', true);
        panel.innerHTML = betaJoinedView();
        panel.querySelector('h2').focus();
      }
    } catch (error) {
      status.textContent = error.message === 'Failed to fetch' ? 'You seem to be offline. Connect and try again.' : error.message;
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  });
  page.addEventListener('click', event => {
    if (!event.target.closest('[data-beta-again]')) return;
    setShellPref('betaJoined', false);
    panel.innerHTML = betaFormView();
    panel.querySelector('input[type=email]').focus();
  });
};
