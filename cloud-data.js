/* VocabHub account data layer.
   Authenticated Supabase user ID (not a device/browser key) is the sole owner of learning data.
   Legacy localStorage is accessed only once for an explicit import/discard decision. */
(function () {
  'use strict';

  const LEGACY_KEYS = ['vocabhub.v2', 'vocabhub.v1', 'vocabhub.iba.v1'];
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
    try { sessionStorage.removeItem('vh_intro'); } catch (e) {}
  }

  function readLegacy() {
    const found = [];
    try {
      LEGACY_KEYS.forEach(key => {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) found.push(parsed);
        } catch (e) {}
      });
    } catch (e) { return null; }
    if (!found.length) return null;
    return found.reduce((acc, item) => mergeAppData(acc, item), {});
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
        pendingLegacy = legacy;
        pendingRow = row;
        state = 'migration';
        rerender();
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

  async function resolveLegacy(choice) {
    if (state !== 'migration' || !activeUserId || !pendingLegacy) return;
    state = 'saving';
    rerender();
    const row = pendingRow;
    const base = row && row.data ? row.data : {};
    const legacyData = typeof window.vocabhubConvertLegacyAppData === 'function'
      ? window.vocabhubConvertLegacyAppData(pendingLegacy)
      : pendingLegacy;
    const merged = choice === 'import' ? mergeAppData(legacyData, base) : base;
    const expected = row ? Number(row.revision) || 0 : 0;
    try {
      const nextRevision = await writeSnapshot(merged, expected);
      if (activeUserId !== (user() && user().id)) return;
      cleanLegacyKeys();
      applyData(merged, nextRevision, new Date().toISOString());
      say(choice === 'import' ? 'আগের progress তোমার account-এ import হয়েছে।' : 'এই account-এর cloud data-ই ব্যবহার হচ্ছে; পুরোনো local copy মুছে ফেলা হয়েছে।');
    } catch (error) {
      lastError = error && error.message ? error.message : 'Could not migrate the old browser data.';
      state = 'error';
      rerender();
    }
  }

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
            say('একাধিক ডিভাইসের পরিবর্তন account-এ মিলিয়ে sync করা হয়েছে।');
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
        say('Cloud sync হয়নি—ইন্টারনেট ফিরলে আবার চেষ্টা হবে।');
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
        say('তোমার account-এর সর্বশেষ data sync হয়েছে।');
      }
    } catch (e) { /* transient polling failures are retried on the next interval */ }
  }

  function handleAuthStateChange(session) {
    const nextUser = session && session.user ? session.user : null;
    if (!nextUser) {
      clearTimeout(timer);
      activeUserId = null;
      activeEmail = '';
      revision = 0;
      pendingSnapshot = null;
      pendingLegacy = null;
      pendingRow = null;
      dirty = false;
      state = 'signed-out';
      if (typeof window.vocabhubApplyCloudData === 'function') window.vocabhubApplyCloudData({});
      rerender();
      return;
    }
    if (activeUserId === nextUser.id && ['loading', 'migration', 'saving', 'applying', 'ready'].includes(state)) return;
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
      if (current) loadForUser(current);
      else { state = 'signed-out'; rerender(); }
    } else {
      rerender();
    }
  }

  function gateMarkup() {
    if (state === 'loading' || state === 'applying' || state === 'saving' || state === 'checking') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">SECURE ACCOUNT SYNC</span><h2>' + (state === 'saving' ? 'Migrating your previous data…' : 'Connecting your learning profile…') + '</h2><p class="sub">তোমার account-এর cloud profile, XP ও learning history লোড করা হচ্ছে।</p><div class="vh-cloud-spinner" role="status" aria-label="Loading"></div></section>';
    }
    if (state === 'migration') {
      const hasCloud = !!pendingRow;
      return '<section class="card vh-cloud-gate-card vh-migration-card"><span class="eyebrow">ONE-TIME DATA MIGRATION</span><h2>এই browser-এ আগের learning data পাওয়া গেছে</h2><p class="sub">বর্তমানে সাইন-ইন করা account: <b>' + escape(activeEmail) + '</b></p><p>' + (hasCloud ? 'এই account-এ আগে থেকেই cloud data আছে। চাইলে পুরোনো browser data-এর সঙ্গে merge করতে পারো; একই শব্দের progress দ্বিগুণ না করে সর্বোচ্চ progress রাখা হবে।' : 'পুরোনো XP, profile, শেখা শব্দ ও exam history এই account-এ একবার import করতে পারো।') + '</p><div class="vh-cloud-migration-actions"><button class="btn pri" type="button" onclick="VocabCloud.resolveLegacy(\'import\')">' + (hasCloud ? 'Merge old data into this account' : 'Import old data to this account') + '</button><button class="btn" type="button" onclick="VocabCloud.resolveLegacy(\'cloud\')">' + (hasCloud ? 'Use cloud data only' : 'Start fresh') + '</button></div><small>সিদ্ধান্তের পর পুরোনো browser copy মুছে যাবে। এরপর personal data শুধু এই account-এর Supabase cloud-এ থাকবে।</small></section>';
    }
    if (state === 'error') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">ACCOUNT SYNC NEEDS SETUP</span><h2>Cloud profile লোড করা যায়নি</h2><p class="sub">' + escape(lastError || 'Supabase setup incomplete.') + '</p><p class="sub">প্রজেক্টের <code>supabase-account-sync.sql</code> ফাইলটি Supabase SQL Editor-এ চালানো হয়েছে কি না যাচাই করো।</p><button class="btn pri" type="button" onclick="VocabCloud.retry()">Retry connection</button></section>';
    }
    if (state === 'signed-out') {
      return '<section class="card vh-cloud-gate-card"><span class="eyebrow">ONE PROFILE · EVERY DEVICE</span><h2>Sign in to your VocabHub account</h2><p class="sub">একই email দিয়ে Sign in করলে সব ডিভাইসে একই profile, XP, শেখার অগ্রগতি ও history পাবে। ব্যক্তিগত progress guest/local mode-এ আর রাখা হবে না।</p></section>';
    }
    return '';
  }

  function escape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  window.VocabCloud = {
    isReady: () => state === 'ready',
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
