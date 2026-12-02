/* VocabHub account data layer.
   Signed-in progress belongs to the Supabase auth user; guest progress is kept separately on this device
   and is imported into the account when the visitor signs up or signs in. */
(function () {
  'use strict';

  const GUEST_KEY = 'vocabhub.guest.v1';
  const LEGACY_KEYS = ['vocabhub.v2', 'vocabhub.v1', 'vocabhub.iba.v1', GUEST_KEY];
  const CLEANUP_KEYS = [...LEGACY_KEYS, 'vh_intro_day', 'vh_nav_collapsed', 'vocabhub-install-dismissed'];
  let state = 'checking';
  let activeUserId = null;
  let activeEmail = '';
  let revision = 0;
  let updatedAt = null;
  let pendingSnapshot = null;
  let pendingLegacy = null;
  let pendingRow = null;
  let timer = 0;
  let inFlight = false;
  let dirty = false;
  let appAttached = false;
  let lastError = '';
  let pollTimer = 0;

  const auth = () => window.VocabAuth || null;
  const client = () => { const a = auth(); return a && a.getClient ? a.getClient() : null; };
  const user = () => { const a = auth(); return a && a.getUser ? a.getUser() : null; };
  const say = message => { if (typeof window.toast === 'function') window.toast(message); };
  const rerender = () => { if (typeof window.render === 'function') window.render(); };
  const clone = value => JSON.parse(JSON.stringify(value == null ? {} : value));

  function cleanLegacyKeys() {
    try { CLEANUP_KEYS.forEach(key => localStorage.removeItem(key)); } catch (e) {}
    try { CLEANUP_KEYS.forEach(key => sessionStorage.removeItem(key)); sessionStorage.removeItem('vh_intro'); } catch (e) {}
  }

  function readLegacy() {
    const found = [];
    LEGACY_KEYS.forEach(key => {
      let raw = null;
      try { raw = localStorage.getItem(key); } catch (e) {}
      if (!raw) { try { raw = sessionStorage.getItem(key); } catch (e) {} }
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) found.push(parsed);
      } catch (e) {}
    });
    if (!found.length) return null;
    return found.reduce((acc, item) => mergeAppData(acc, item), {});
  }

  // Guest progress is kept separately on this device. Once a visitor signs up or signs in,
  // it joins the same one-time, account-owned import path as older local progress.
  function getGuestData() {
    return readLegacy() || {};
  }

  function saveGuestData(data) {
    if (user()) return false; // Never write an authenticated user's private data to guest storage.
    try {
      localStorage.setItem(GUEST_KEY, JSON.stringify(data || {}));
      return true;
    } catch (e) {
      try {
        sessionStorage.setItem(GUEST_KEY, JSON.stringify(data || {}));
        return true;
      } catch (ignored) { return false; }
    }
  }

  function mergeProgress(a, b) {
    const x = a && typeof a === 'object' ? a : {};
    const y = b && typeof b === 'object' ? b : {};
    return {
      ...x, ...y,
      b: Math.max(Number(x.b) || 0, Number(y.b) || 0),
      c: Math.max(Number(x.c) || 0, Number(y.c) || 0),
      i: Math.max(Number(x.i) || 0, Number(y.i) || 0),
      next: Math.max(Number(x.next) || 0, Number(y.next) || 0),
      xn: Math.max(Number(x.xn) || 0, Number(y.xn) || 0)
    };
  }

  function uniqueRows(rows, keyFn, limit) {
    const map = new Map();
    (Array.isArray(rows) ? rows : []).forEach(row => {
      if (!row || typeof row !== 'object') return;
      const key = keyFn(row);
      if (key) map.set(String(key), { ...(map.get(String(key)) || {}), ...row });
    });
    return [...map.values()].sort((a, b) => (Number(b.t || b.created || 0) - Number(a.t || a.created || 0))).slice(0, limit || 10000);
  }

  // Cloud values win on scalar conflicts; browser data fills missing profile fields.
  // Progress maps use the highest known counters and session histories are unioned by session identity.
  function mergeAppData(local, cloud) {
    const l = local && typeof local === 'object' ? local : {};
    const c = cloud && typeof cloud === 'object' ? cloud : {};
    const out = { ...l, ...c };
    ['name', 'institution', 'klass', 'location', 'learnGoal', 'favCat', 'bio', 'profilePhoto'].forEach(key => {
      if ((out[key] == null || out[key] === '' || out[key] === 'Learner') && l[key]) out[key] = l[key];
    });
    ['p', 'mist'].forEach(key => {
      out[key] = { ...(l[key] || {}), ...(c[key] || {}) };
      if (key === 'p') Object.keys(l[key] || {}).forEach(wordId => {
        if (c[key] && c[key][wordId]) out[key][wordId] = mergeProgress(l[key][wordId], c[key][wordId]);
      });
    });
    ['fav', 'claims', 'ach', 'ownExamples', 'gameLevels', 'gameSections', 'gameUnits', 'seen', 'daily'].forEach(key => {
      out[key] = { ...(l[key] || {}), ...(c[key] || {}) };
    });
    out.ses = uniqueRows([...(l.ses || []), ...(c.ses || [])], row => row.id || [row.t, row.mode, row.n, row.c, row.xp].join(':'), 20000);
    out.feedback = uniqueRows([...(l.feedback || []), ...(c.feedback || [])], row => row.id, 1000);
    const words = uniqueRows([...(l.words || []), ...(c.words || [])], row => row.id || String(row.en || '').toLowerCase(), 20000);
    const version = Math.max(Number(l.dataVersion) || 0, Number(c.dataVersion) || 0);
    out.dataVersion = version;
    out.words = version >= 3 ? words.filter(word => word.added) : words;
    const localOverrides = l.wordOverrides && typeof l.wordOverrides === 'object' ? l.wordOverrides : {};
    const cloudOverrides = c.wordOverrides && typeof c.wordOverrides === 'object' ? c.wordOverrides : {};
    out.wordOverrides = { ...localOverrides };
    Object.keys(cloudOverrides).forEach(id => {
      out.wordOverrides[id] = { ...(out.wordOverrides[id] || {}), ...(cloudOverrides[id] || {}) };
    });
    const localDeleted = Array.isArray(l.deletedWordIds) ? l.deletedWordIds : [];
    const cloudDeleted = Array.isArray(c.deletedWordIds) ? c.deletedWordIds : [];
    out.deletedWordIds = [...new Set([...localDeleted, ...cloudDeleted].map(String))];
    return out;
  }

  async function fetchRow(userId) {
    const db = client();
    const result = await db.from('user_app_data').select('data,revision,updated_at').eq('user_id', userId).maybeSingle();
    if (result.error) throw result.error;
    return result.data || null;
  }

  async function writeSnapshot(data, expectedRevision) {
    const db = client();
    const result = await db.rpc('save_vh_account_data', {
      p_data: data,
      p_expected_revision: expectedRevision
    });
    if (result.error) throw result.error;
    const next = Number(result.data);
    if (!Number.isFinite(next) || next < 1) throw new Error('Supabase did not return a valid data revision.');
    return next;
  }

  function applyData(data, rowRevision, timestamp) {
    revision = Number(rowRevision) || 0;
    updatedAt = timestamp || null;
    pendingSnapshot = null;
    pendingLegacy = null;
    pendingRow = null;
    dirty = false;
    state = 'ready';
    lastError = '';
    if (typeof window.vocabhubApplyCloudData === 'function') {
      window.vocabhubApplyCloudData(data || {});
      if (revision === 0) scheduleSave();
    } else {
      pendingSnapshot = { data: data || {}, revision, updatedAt };
      state = 'applying';
    }
    rerender();
  }

  async function loadForUser(userObj) {
    const id = userObj && userObj.id;
    if (!id) return;
    activeUserId = id;
    activeEmail = userObj.email || '';
    state = 'loading';
    dirty = false;
    pendingLegacy = null;
    pendingRow = null;
    revision = 0;
    rerender();
    try {
      const row = await fetchRow(id);
      if (activeUserId !== id) return;
      const legacy = readLegacy();
      if (legacy) {
        // No question asked: old data from this browser is merged into the signed-in account once,
        // using highest-progress-wins rules, then the old copy is removed.
        await autoImportLegacy(id, legacy, row);
        return;
      }
      cleanLegacyKeys();
      if (row) {
        applyData(row.data || {}, row.revision, row.updated_at);
      } else {
        applyData({}, 0, null);
      }
    } catch (error) {
      if (activeUserId !== id) return;
      lastError = error && error.message ? error.message : 'Could not load account data.';
      state = 'error';
      rerender();
    }
  }

  async function autoImportLegacy(id, legacy, row) {
    const base = row && row.data ? row.data : {};
    try {
      const legacyData = typeof window.vocabhubConvertLegacyAppData === 'function'
        ? window.vocabhubConvertLegacyAppData(legacy)
        : legacy;
      const merged = mergeAppData(legacyData, base);
      const expected = row ? Number(row.revision) || 0 : 0;
      const nextRevision = await writeSnapshot(merged, expected);
      if (activeUserId !== id) return;
      cleanLegacyKeys();
      applyData(merged, nextRevision, new Date().toISOString());
      say('Your earlier progress from this device has been added to your account.');
    } catch (error) {
      if (activeUserId !== id) return;
      // Never block the learner: use the cloud data now and keep the old copy to retry on the next visit.
      if (row) applyData(base, row.revision, row.updated_at);
      else applyData({}, 0, null);
      say('Your earlier data could not be imported right now; we will try again next time.');
    }
  }

  // Kept for backward compatibility with any cached markup; the prompt no longer exists.
  async function resolveLegacy() {}

  async function retry() {
    const current = user();
    if (current) await loadForUser(current);
  }

  function scheduleSave() {
    if (state !== 'ready' || !activeUserId) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 900);
  }

  async function flush() {
    if (state !== 'ready' || !activeUserId || !dirty || inFlight) return;
    const getter = window.vocabhubGetCloudData;
    if (typeof getter !== 'function') return;
    inFlight = true;
    dirty = false;
    const userId = activeUserId;
    const snapshot = getter();
    try {
      const nextRevision = await writeSnapshot(snapshot, revision);
      if (activeUserId !== userId) return;
      revision = nextRevision;
      updatedAt = new Date().toISOString();
      lastError = '';
    } catch (error) {
      if (activeUserId !== userId) return;
      const message = error && error.message ? error.message : 'Cloud sync failed.';
      if (/sync_conflict|revision conflict|serialization_failure/i.test(message)) {
        try {
          // Merge concurrent device updates and retry with the newest server revision.
          let latest = await fetchRow(userId);
          let merged = latest && latest.data ? mergeAppData(latest.data, snapshot) : snapshot;
          let nextRevision = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (activeUserId !== userId) return;
            try {
              nextRevision = await writeSnapshot(merged, latest ? Number(latest.revision) || 0 : 0);
              break;
            } catch (retryError) {
              if (!/sync_conflict|revision conflict|serialization_failure/i.test(retryError.message || '')) throw retryError;
              latest = await fetchRow(userId);
              merged = latest && latest.data ? mergeAppData(latest.data, merged) : merged;
            }
          }
          if (nextRevision != null && activeUserId === userId) {
            applyData(merged, nextRevision, new Date().toISOString());
            say('Changes from multiple devices have been merged into your account.');
          } else {
            const newest = await fetchRow(userId);
            if (newest && activeUserId === userId) applyData(newest.data || {}, newest.revision, newest.updated_at);
          }
        } catch (reloadError) {
          lastError = reloadError.message || message;
          state = 'error';
          rerender();
        }
      } else {
        dirty = true;
        lastError = message;
        timer = setTimeout(flush, 5000);
        say('Cloud sync failed — we will retry when you are back online.');
      }
    } finally {
      inFlight = false;
      if (dirty && state === 'ready') timer = setTimeout(flush, 250);
    }
  }

  async function pollForRemoteChanges() {
    if (state !== 'ready' || !activeUserId || dirty || inFlight || document.hidden || (location.hash || '').replace('#', '') === 'play') return;
    const focused = document.activeElement;
    if (focused && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName)) return;
    try {
      const row = await fetchRow(activeUserId);
      if (row && Number(row.revision) !== revision) {
        applyData(row.data || {}, row.revision, row.updated_at);
        say('Your latest account data has been synced.');
      }
    } catch (e) { /* transient polling failures are retried on the next interval */ }
  }

  function handleAuthStateChange(session) {
    const nextUser = session && session.user ? session.user : null;
    if (!nextUser) {
      const wasAccountSession = !!activeUserId;
      clearTimeout(timer);
      activeUserId = null;
      activeEmail = '';
      revision = 0;
      pendingSnapshot = null;
      pendingLegacy = null;
      pendingRow = null;
      dirty = false;
      state = 'guest';
      // Do not erase a visitor's guest state during the initial anonymous session check.
      // When an authenticated user explicitly signs out, clear that private account data.
      if (wasAccountSession && typeof window.vocabhubApplyCloudData === 'function') {
        window.vocabhubApplyCloudData({});
      } else {
        rerender();
      }
      return;
    }
    if (activeUserId === nextUser.id && ['loading', 'saving', 'applying', 'ready'].includes(state)) return;
    loadForUser(nextUser);
  }

  function attachApp() {
    appAttached = true;
    if (pendingSnapshot && typeof window.vocabhubApplyCloudData === 'function') {
      const pending = pendingSnapshot;
      pendingSnapshot = null;
      applyData(pending.data, pending.revision, pending.updatedAt);
    } else if (state === 'checking') {
      const current = user();
      const a = auth();
      if (current) loadForUser(current);
      else if (a && a.isReady && a.isReady()) { state = 'guest'; rerender(); saveCurrentGuestSnapshot(); }
      else rerender(); // auth is still restoring the saved session; handleAuthStateChange will continue
    } else {
      rerender();
      if (state === 'guest') saveCurrentGuestSnapshot();
    }
  }

  function saveCurrentGuestSnapshot() {
    if (user() || typeof window.vocabhubGetCloudData !== 'function') return;
    saveGuestData(window.vocabhubGetCloudData());
  }

  function gateMarkup() {
    if (state === 'loading' || state === 'applying' || state === 'saving' || state === 'checking') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">SECURE ACCOUNT SYNC</span><h2>' + (state === 'saving' ? 'Syncing your previous data…' : 'Connecting your learning profile…') + '</h2><p class="sub">Loading your cloud profile, XP and learning history.</p><div class="vh-cloud-spinner" role="status" aria-label="Loading"></div></section>';
    }
    if (state === 'error') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">ACCOUNT SYNC NEEDS SETUP</span><h2>Could not load your cloud profile</h2><p class="sub">' + escape(lastError || 'Supabase setup incomplete.') + '</p><p class="sub">Check that the project\'s <code>supabase-account-sync.sql</code> file has been run in the Supabase SQL Editor.</p><button class="btn pri" type="button" onclick="VocabCloud.retry()">Retry connection</button></section>';
    }
    if (state === 'guest') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">GUEST MODE</span><h2>Explore VocabHub freely</h2><p class="sub">Every learning section works without an account. Create an account to get a profile and cross-device sync.</p></section>';
    }
    return '';
  }

  function escape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  window.VocabCloud = {
    isReady: () => state === 'ready',
    isGuest: () => state === 'guest',
    getGuestData,
    saveGuestData,
    getStatus: () => state,
    gateMarkup,
    scheduleSave,
    handleAuthStateChange,
    attachApp,
    resolveLegacy,
    retry
  };

  const current = user();
  if (current) loadForUser(current);
  else state = 'checking';
  if (!pollTimer) pollTimer = setInterval(pollForRemoteChanges, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollForRemoteChanges(); });
  window.addEventListener('online', () => { if (dirty) flush(); });
})();
