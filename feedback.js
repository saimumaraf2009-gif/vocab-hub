/* VocabHub Cloud Feedback — requires Supabase auth and script.js globals. */
(function () {
  'use strict';

  const FEEDBACK_KIND = {
    correction: 'Error / correction',
    suggestion: 'Suggestion / improvement',
    appreciation: 'What I like',
    other: 'Other'
  };
  let feedbackOwnerTokenCache = null;
  let ownReloadRequested = false;
  const state = {
    own: [], adminRows: [], ownLoadedFor: null, ownLoading: false,
    adminCheckedFor: null, isAdmin: false, adminLoading: false, adminLoaded: false,
    filterKind: 'all', filterStatus: 'all', adminError: '',
    notice: '', noticeType: 'success'
  };
  const auth = () => window.VocabAuth || null;
  const client = () => { const a = auth(); return a && a.getClient ? a.getClient() : null; };
  const user = () => { const a = auth(); return a && a.getUser ? a.getUser() : null; };
  const escText = (value) => typeof esc === 'function'
    ? esc(value)
    : String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtDate = (value) => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const toastSafe = (message) => {
    if (typeof toast === 'function') toast(message);
    else state.notice = message;
  };
  function ownerToken() {
    if (feedbackOwnerTokenCache) return feedbackOwnerTokenCache;
    const key = 'vh_feedback_owner_token_v1';
    try {
      let token = localStorage.getItem(key);
      if (token && token.length >= 32) { feedbackOwnerTokenCache = token; return token; }
      const bytes = new Uint8Array(24);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, token);
      feedbackOwnerTokenCache = token;
      return token;
    } catch (e) {
      feedbackOwnerTokenCache = Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      return feedbackOwnerTokenCache;
    }
  }
  function currentIdentity() { const u = user(); return u ? u.id : 'anonymous'; }
  function rerenderFeedback() {
    if (typeof render === 'function' && (location.hash === '#feedback' || location.hash === '#feedback-admin')) render();
  }
  async function loadOwn(force) {
    const c = client();
    if (!c) return;
    const identity = currentIdentity();
    if (state.ownLoadedFor !== identity) state.own = [];
    if (state.ownLoading) { if (force) ownReloadRequested = true; return; }
    if (!force && state.ownLoadedFor === identity) return;
    state.ownLoading = true;
    try {
      const { data, error } = await c.rpc('get_my_feedback', { p_owner_token: ownerToken() });
      if (error) throw error;
      state.own = Array.isArray(data) ? data : [];
      state.ownLoadedFor = identity;
    } catch (error) {
      state.ownLoadedFor = identity; // Avoid an automatic rerender/retry loop; Refresh can retry.
      state.notice = error && error.message ? error.message : 'Could not load your feedback.';
      state.noticeType = 'error';
    } finally {
      state.ownLoading = false;
      rerenderFeedback();
      if (ownReloadRequested) { ownReloadRequested = false; loadOwn(true); }
    }
  }
  async function checkAdmin(force) {
    const c = client();
    const u = user();
    if (!c || !u) {
      const changed = state.adminCheckedFor !== currentIdentity() || state.isAdmin;
      state.isAdmin = false;
      state.adminCheckedFor = currentIdentity();
      state.adminRows = [];
      state.adminLoaded = false;
      return changed;
    }
    if (!force && state.adminCheckedFor === u.id) return false;
    const previous = state.isAdmin;
    try {
      const { data, error } = await c.rpc('is_vocabhub_admin');
      if (error) throw error;
      state.isAdmin = data === true;
    } catch (error) {
      state.isAdmin = false;
    }
    const identityChanged = state.adminCheckedFor !== u.id;
    state.adminCheckedFor = u.id;
    if (identityChanged || previous !== state.isAdmin) {
      state.adminRows = [];
      state.adminLoaded = false;
      return true;
    }
    return false;
  }
  async function loadAdmin(force) {
    const c = client();
    if (!c || state.adminLoading) return;
    await checkAdmin(force);
    if (!state.isAdmin) return;
    if (!force && state.adminLoaded) return;
    if (force) state.adminLoaded = false;
    state.adminLoading = true;
    state.adminError = '';
    try {
      const { data, error } = await c.from('feedback')
        .select('id,user_id,user_display_name,kind,subject,message,status,created_at,resolved_at')
        .order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      state.adminRows = Array.isArray(data) ? data : [];
      state.adminLoaded = true;
    } catch (error) {
      state.adminError = error && error.message ? error.message : 'Could not load the inbox.';
      state.adminLoaded = true; // Stop auto-retrying on every render; Refresh can retry.
    } finally {
      state.adminLoading = false;
      rerenderFeedback();
    }
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const kind = String(formData.get('kind') || 'other');
    const subject = String(formData.get('subject') || '').trim();
    const message = String(formData.get('message') || '').trim();
    if (!FEEDBACK_KIND[kind] || !subject || subject.length > 120 || !message || message.length > 2500) {
      toastSafe('শিরোনাম ১–১২০ অক্ষর এবং বিস্তারিত ১–২,৫০০ অক্ষরের মধ্যে লিখুন।');
      return false;
    }
    const c = client();
    if (!c) {
      toastSafe('Supabase সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট সংযোগ ও সেটিংস পরীক্ষা করুন।');
      return false;
    }
    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) { submitButton.disabled = true; submitButton.dataset.originalText = submitButton.textContent; submitButton.textContent = 'Sending…'; }
    try {
      const { data, error } = await c.rpc('submit_feedback', {
        p_kind: kind,
        p_subject: subject,
        p_message: message,
        p_owner_token: ownerToken()
      });
      if (error) throw error;
      state.notice = 'ধন্যবাদ! আপনার ফিডব্যাক পৌঁছেছে।';
      state.noticeType = 'success';
      form.reset();
      await loadOwn(true);
      toastSafe('ধন্যবাদ! আপনার ফিডব্যাক পৌঁছেছে।');
      rerenderFeedback();
    } catch (error) {
      const raw = error && error.message ? error.message : '';
      const msg = /rate limit/i.test(raw) ? 'এক ঘণ্টায় জমা দেওয়ার সীমা পূর্ণ হয়েছে। পরে আবার চেষ্টা করুন।' : (raw || 'ফিডব্যাক পাঠানো যায়নি। আবার চেষ্টা করুন।');
      state.notice = msg;
      state.noticeType = 'error';
      toastSafe(msg);
    } finally {
      if (submitButton) { submitButton.disabled = false; submitButton.textContent = submitButton.dataset.originalText || 'Send feedback'; }
    }
    return false;
  }
  function legacyNotes() {
    return Array.isArray(D.feedback) ? D.feedback.slice(0, 30) : [];
  }
  async function uploadLegacy(id) {
    const item = legacyNotes().find(row => row.id === id);
    if (!item || item.uploadedAt) return;
    const c = client();
    if (!c) { toastSafe('Supabase connection is not available.'); return; }
    try {
      const { error } = await c.rpc('submit_feedback', {
        p_kind: FEEDBACK_KIND[item.kind] ? item.kind : 'other',
        p_subject: String(item.subject || '').trim().slice(0, 120),
        p_message: String(item.message || '').trim().slice(0, 2500),
        p_owner_token: ownerToken()
      });
      if (error) throw error;
      item.uploadedAt = Date.now();
      save();
      await loadOwn(true);
      toastSafe('পুরনো feedback Supabase-এ পাঠানো হয়েছে।');
      rerenderFeedback();
    } catch (error) {
      toastSafe(error && error.message ? error.message : 'পুরনো feedback আপলোড হয়নি।');
    }
  }
  function statusLabel(row) {
    return row.status === 'resolved' ? '<span class="fb-status resolved">Resolved</span>' : '<span class="fb-status received">Received</span>';
  }
  function ownCard(row) {
    return `<article class="fb-own-card"><div class="fb-own-top"><div><span class="feedback-kind">${escText(FEEDBACK_KIND[row.kind] || 'Other')}</span><h3>${escText(row.subject)}</h3></div>${statusLabel(row)}</div><p>${escText(row.message)}</p><time>${fmtDate(row.created_at)}</time></article>`;
  }
  function render() {
    loadOwn(false);
    checkAdmin(false).then(changed => { if (changed) rerenderFeedback(); });
    const rows = state.own.slice(0, 50);
    const oldNotes = legacyNotes();
    const notice = state.notice ? `<div class="fb-notice ${state.noticeType}" role="status">${escText(state.notice)}</div>` : '';
    const ownContent = state.ownLoading && !rows.length
      ? '<div class="card empty"><p>Loading your feedback…</p></div>'
      : rows.length ? `<div class="fb-own-list">${rows.map(ownCard).join('')}</div>`
      : '<div class="card empty"><h2>এখনো কোনো ফিডব্যাক পাঠাননি</h2><p>আপনার পাঠানো ফিডব্যাক এখানে ও তার স্ট্যাটাস দেখা যাবে।</p></div>';
    const adminLink = state.isAdmin ? '<a class="btn" href="#feedback-admin">Open feedback inbox ↗</a>' : '';
    const account = user();
    return `<div class="page-heading"><div><span class="eyebrow">HELP US MAKE VOCABHUB BETTER</span><h1>Feedback</h1><p class="sub">ভুল, সংশোধনী, নতুন আইডিয়া অথবা ওয়েবসাইটের ভালো দিক—সবকিছু জানাও।</p></div><span class="count-tile"><b>${rows.length}</b><small>YOUR NOTES</small></span></div>
      ${notice}
      <div class="feedback-intro card"><span class="feedback-intro-icon">✦</span><div><b>Your voice matters</b><p>কোনো শব্দের অর্থ, প্রশ্ন, বাটন বা পেজে সমস্যা পেলে বিস্তারিত লিখো। আপনার পাঠানো ফিডব্যাক ব্যক্তিগত থাকবে; শুধু অ্যাডমিন সব ফিডব্যাক দেখতে পারবেন।</p></div></div>
      <form class="feedback-form card" onsubmit="return VocabFeedback.submit(event)">
        <div class="feedback-form-heading"><div><span class="eyebrow">SHARE YOUR THOUGHTS</span><h2>Send feedback</h2></div><span class="soft-pill">${account ? 'Signed in · private' : 'Anonymous · private'}</span></div>
        <label class="feedback-field"><span>Feedback type</span><select name="kind"><option value="correction">Error / correction</option><option value="suggestion">Suggestion / improvement</option><option value="appreciation">What I like</option><option value="other">Other</option></select></label>
        <label class="feedback-field"><span>Subject</span><input name="subject" maxlength="120" required placeholder="যেমন: একটি শব্দের বাংলা অর্থ সংশোধন"></label>
        <label class="feedback-field"><span>Details</span><textarea name="message" maxlength="2500" rows="6" required placeholder="কী সমস্যা পেয়েছ, কী পরিবর্তন দরকার, অথবা কোন বিষয়টি ভালো লেগেছে—বিস্তারিত লেখো..."></textarea><small>সর্বোচ্চ ২,৫০০ অক্ষর। প্রতি ঘণ্টায় সীমিত সংখ্যক ফিডব্যাক পাঠানো যাবে।</small></label>
        <div class="feedback-form-footer"><p>আপনার ফিডব্যাক Supabase-এ নিরাপদে জমা হবে। সাইন-ইন না করেও পাঠানো যাবে; তবে নিজের পাঠানো ফিডব্যাক দেখতে এই একই ব্রাউজার ব্যবহার করুন।</p><button class="btn pri" type="submit">Send feedback <span>↗</span></button></div>
      </form>
      <section class="feedback-saved-section"><div class="section-head"><div><span class="eyebrow">YOUR SUBMISSIONS</span><h2>My feedback</h2></div><div class="fb-section-actions"><span class="soft-pill">Received / Resolved</span><button class="btn" type="button" onclick="VocabFeedback.refreshMine()">Refresh</button>${adminLink}</div></div>${ownContent}</section>
      ${oldNotes.length ? `<section class="feedback-saved-section"><div class="section-head"><div><span class="eyebrow">PREVIOUS VERSION</span><h2>Older saved notes</h2></div><span class="soft-pill">This browser</span></div><div class="fb-own-list">${oldNotes.map(row => `<article class="fb-own-card"><div class="fb-own-top"><div><span class="feedback-kind">${escText(FEEDBACK_KIND[row.kind] || 'Other')}</span><h3>${escText(row.subject)}</h3></div>${row.uploadedAt ? '<span class="fb-status resolved">Uploaded</span>' : '<span class="fb-status received">Local only</span>'}</div><p>${escText(row.message)}</p><time>${fmtDate(row.created)}</time>${row.uploadedAt ? '' : `<div class="fb-admin-actions"><button class="btn" type="button" onclick="VocabFeedback.uploadLegacy('${escText(row.id)}')">Upload to Supabase</button></div>`}</article>`).join('')}</div></section>` : ''}`;
  }

  function adminRender() {
    const currentUser = user();
    if (!currentUser) return `<div class="page-heading"><div><span class="eyebrow">PRIVATE ADMIN AREA</span><h1>Feedback inbox</h1></div></div><section class="card empty"><h2>Sign in required</h2><p>অ্যাডমিন অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।</p><a class="btn pri" href="#profile">Go to account ↗</a></section>`;
    if (state.adminCheckedFor !== currentUser.id) {
      checkAdmin(false).then(changed => { if (changed) rerenderFeedback(); if (state.isAdmin) loadAdmin(false); });
      return `<div class="page-heading"><div><span class="eyebrow">PRIVATE ADMIN AREA</span><h1>Feedback inbox</h1></div></div><section class="card empty"><p>Verifying admin access…</p></section>`;
    }
    if (!state.isAdmin) return `<div class="page-heading"><div><span class="eyebrow">PRIVATE ADMIN AREA</span><h1>Feedback inbox</h1></div></div><section class="card empty"><h2>Access denied</h2><p>এই পেজটি শুধু অনুমোদিত অ্যাডমিনের জন্য।</p><div class="fb-admin-actions"><button class="btn" type="button" onclick="VocabFeedback.retryAdmin()">Retry access check</button><a class="btn" href="#feedback">Back to feedback ↗</a></div></section>`;
    loadAdmin(false);
    const kinds = ['all', ...Object.keys(FEEDBACK_KIND)];
    const statuses = ['all', 'received', 'resolved'];
    const filtered = state.adminRows.filter(row =>
      (state.filterKind === 'all' || row.kind === state.filterKind) &&
      (state.filterStatus === 'all' || row.status === state.filterStatus)
    );
    const list = state.adminLoading && !state.adminRows.length
      ? '<div class="card empty"><p>Loading inbox…</p></div>'
      : state.adminError ? `<div class="card empty"><h2>Inbox unavailable</h2><p>${escText(state.adminError)}</p></div>`
      : filtered.length ? `<div class="fb-admin-list">${filtered.map(row => `<article class="fb-admin-card"><div class="fb-admin-top"><div><span class="feedback-kind">${escText(FEEDBACK_KIND[row.kind] || 'Other')}</span><h3>${escText(row.subject)}</h3><small>${row.user_id ? `Account · ${escText(row.user_display_name || 'Signed-in learner')} · ID ${escText(String(row.user_id).slice(0, 8))}…` : 'Anonymous'} · ${fmtDate(row.created_at)}</small></div>${statusLabel(row)}</div><p>${escText(row.message)}</p><div class="fb-admin-actions"><button class="btn" type="button" onclick="VocabFeedback.setStatus('${row.id}','${row.status === 'resolved' ? 'received' : 'resolved'}')">${row.status === 'resolved' ? 'Reopen' : 'Mark resolved'}</button><button class="btn feedback-delete" type="button" onclick="VocabFeedback.remove('${row.id}')">Delete</button></div></article>`).join('')}</div>`
      : '<div class="card empty"><h2>No feedback found</h2><p>এই ফিল্টারে কোনো ফিডব্যাক নেই।</p></div>';
    return `<div class="page-heading"><div><span class="eyebrow">PRIVATE ADMIN AREA</span><h1>Feedback inbox</h1><p class="sub">সব ব্যবহারকারীর ফিডব্যাক, স্ট্যাটাস ও ব্যবস্থাপনা।</p></div><span class="count-tile"><b>${state.adminRows.length}</b><small>TOTAL</small></span></div>
      <div class="fb-admin-toolbar card"><label>Type<select onchange="VocabFeedback.filter('kind',this.value)">${kinds.map(k => `<option value="${k}" ${state.filterKind === k ? 'selected' : ''}>${k === 'all' ? 'All types' : FEEDBACK_KIND[k]}</option>`).join('')}</select></label><label>Status<select onchange="VocabFeedback.filter('status',this.value)">${statuses.map(s => `<option value="${s}" ${state.filterStatus === s ? 'selected' : ''}>${s === 'all' ? 'All statuses' : s === 'received' ? 'Received' : 'Resolved'}</option>`).join('')}</select></label><button class="btn" type="button" onclick="VocabFeedback.refreshAdmin()">↻ Refresh inbox</button><a class="btn" href="#feedback">Back to feedback</a></div>
      ${list}`;
  }
  async function setStatus(id, status) {
    if (!['received', 'resolved'].includes(status)) return;
    const c = client();
    if (!c) return;
    await checkAdmin();
    if (!state.isAdmin) return;
    const { error } = await c.from('feedback').update({ status, resolved_at: status === 'resolved' ? new Date().toISOString() : null }).eq('id', id);
    if (error) { toastSafe(error.message || 'Could not update feedback.'); return; }
    const row = state.adminRows.find(item => item.id === id);
    if (row) { row.status = status; row.resolved_at = status === 'resolved' ? new Date().toISOString() : null; }
    toastSafe(status === 'resolved' ? 'Marked as resolved.' : 'Feedback reopened.');
    rerenderFeedback();
  }
  async function remove(id) {
    if (!confirm('এই ফিডব্যাকটি স্থায়ীভাবে মুছে ফেলবেন?')) return;
    const c = client();
    if (!c) return;
    await checkAdmin();
    if (!state.isAdmin) return;
    const { error } = await c.from('feedback').delete().eq('id', id);
    if (error) { toastSafe(error.message || 'Could not delete feedback.'); return; }
    state.adminRows = state.adminRows.filter(item => item.id !== id);
    toastSafe('Feedback deleted.');
    rerenderFeedback();
  }
  function filter(which, value) {
    if (which === 'kind') state.filterKind = value;
    if (which === 'status') state.filterStatus = value;
    rerenderFeedback();
  }
  async function refreshMine() { await loadOwn(true); }
  async function refreshAdmin() { await loadAdmin(true); }
  async function retryAdmin() { await checkAdmin(true); rerenderFeedback(); if (state.isAdmin) await loadAdmin(true); }

  const css = document.createElement('style');
  css.textContent = `
    .fb-notice{margin:12px 0;padding:12px 15px;border-radius:12px;font-size:12px;font-weight:700;border:1px solid var(--bd);background:var(--card)}
    .fb-notice.success{border-color:color-mix(in srgb,var(--ok) 40%,var(--bd));color:var(--ok)}
    .fb-notice.error{border-color:color-mix(in srgb,var(--er) 40%,var(--bd));color:var(--er)}
    .fb-section-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .fb-own-list,.fb-admin-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .fb-own-card,.fb-admin-card{min-width:0;padding:16px;border:1px solid var(--bd);border-radius:16px;background:var(--card)}
    .fb-own-top,.fb-admin-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
    .fb-own-top h3,.fb-admin-top h3{margin:7px 0 0;font-size:14px;overflow-wrap:anywhere}
    .fb-own-card>p,.fb-admin-card>p{margin:11px 0;color:var(--tx2);font-size:11px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}
    .fb-own-card>time,.fb-admin-top small{font-size:9px;color:var(--tx2)}
    .fb-status{display:inline-flex;align-items:center;padding:5px 9px;border-radius:99px;font-size:9px;font-weight:850;white-space:nowrap}
    .fb-status.received{background:rgba(59,130,246,.12);color:#60a5fa}.fb-status.resolved{background:rgba(34,197,94,.12);color:#22c55e}
    .fb-admin-toolbar{display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin:14px 0;padding:14px}
    .fb-admin-toolbar label{display:grid;gap:5px;font-size:10px;font-weight:800;color:var(--tx2)}
    .fb-admin-toolbar select{min-width:150px;padding:9px 12px;border:1px solid var(--bd);border-radius:10px;background:var(--bg2);color:var(--tx);font:inherit}
    .fb-admin-actions{display:flex;gap:7px;flex-wrap:wrap}.fb-admin-actions .feedback-delete{color:var(--er)}
    @media(max-width:720px){.fb-own-list,.fb-admin-list{grid-template-columns:1fr}.fb-section-actions{width:100%}.fb-section-actions .btn{flex:1}.fb-admin-toolbar{align-items:stretch}.fb-admin-toolbar label,.fb-admin-toolbar select{width:100%}.fb-admin-toolbar .btn{width:100%}}
  `;
  document.head.appendChild(css);

  window.VocabFeedback = { submit, render, adminRender, setStatus, remove, filter, refreshMine, refreshAdmin, retryAdmin, uploadLegacy };
  V.feedback = render;
  V['feedback-admin'] = adminRender;
  window.addEventListener('hashchange', () => {
    if (location.hash === '#feedback') { loadOwn(false); checkAdmin(false).then(changed => { if (changed) rerenderFeedback(); }); }
    if (location.hash === '#feedback-admin') { checkAdmin(false).then(changed => { if (changed) rerenderFeedback(); if (state.isAdmin) loadAdmin(false); }); }
  });
  // The main script's first render runs before this module is loaded. Redraw
  // direct links to feedback routes after replacing the local-only page.
  if (location.hash === '#feedback' || location.hash === '#feedback-admin') rerenderFeedback();
})();
