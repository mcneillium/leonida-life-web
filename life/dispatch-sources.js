const flagKey = () => 'leonida-dispatch-reports-' + STATE_KEY;
function pendingFlags() {
  try {
    return JSON.parse(localStorage.getItem(flagKey()) || '[]');
  } catch {
    return [];
  }
}
function flagPanel(index) {
  const turn = dispatchTurns[index];
  if (!turn) return '';
  const endpoint = isHosted || studioFeedbackURL;
  return (
    '<p>Include this question, answer and engine name in your report.</p><label>Reason<select id="flag-reason">' +
    choices(
      ['Inaccurate answer', 'Spoiler', 'Unsafe or offensive', 'Other'].map((s) => [s, s]),
      'Inaccurate answer',
    ) +
    '</select></label><p class="fine">' +
    (endpoint
      ? 'The studio receives the report when you submit it.'
      : 'This build saves reports on this device. Export them to share with the studio.') +
    '</p>' +
    action('flag-submit', endpoint ? 'Submit report' : 'Flag on this device', 'primary', String(index))
  );
}
async function sendFlags(key) {
  const address = isHosted ? '/api/assistant-report' : studioFeedbackURL;
  if (!address) return false;
  const reports = JSON.parse(localStorage.getItem(key) || '[]');
  for (const item of reports) {
    const result = await fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(item),
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok) throw Error('Report saved on this device. Retry when connected.');
    const remaining = JSON.parse(localStorage.getItem(key) || '[]').filter((r) => r.id !== item.id);
    localStorage.setItem(key, JSON.stringify(remaining));
  }
  return true;
}
const flagActions = {
  'dispatch-report': (_, i) => openUtility('flag', Number(i)),
  'flag-submit': (_, i) =>
    guarded(async () => {
      const t = dispatchTurns[Number(i)];
      if (!t) return;
      const key = flagKey(),
        rows = pendingFlags();
      if (rows.length >= 100) throw Error('Export the pending reports first.');
      rows.push({
        id: uid(),
        reason: document.querySelector('#flag-reason').value,
        game: t.scope,
        engine: t.label,
        question: t.question,
        answer: t.answer.slice(0, 4000),
      });
      localStorage.setItem(key, JSON.stringify(rows));
      closeUtility();
      dispatchRefresh();
      try {
        const sent = await sendFlags(key);
        notifyUser(sent ? 'Report received.' : 'Report flagged on this device.');
      } finally {
        dispatchRefresh();
      }
    }),
  'flag-retry': () =>
    guarded(async () => {
      await sendFlags(flagKey());
      dispatchRefresh();
      notifyUser('Reports submitted.');
    }),
  'flag-export': () =>
    saveDocument(
      new Blob([JSON.stringify(pendingFlags(), null, 2)], { type: 'application/json' }),
      'Dispatch-reports.json',
    ),
  'flag-clear': () => {
    localStorage.removeItem(flagKey());
    dispatchRefresh();
    notifyUser('Local reports cleared.');
  },
};
