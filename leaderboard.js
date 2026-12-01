/* VocabHub Leaderboard — shared XP ranking powered by Supabase.
   Loads after script.js and supabase-auth.js. Replaces the placeholder V.leaderboard page
   and syncs the signed-in learner's XP through the secure submit_xp() database function. */
(function () {
  'use strict';

  const LB = { rows: [], at: 0, loading: false, error: '' };
  let pushing = false;
  let lastUser = null;
  let lastXP = -1;

  const css = document.createElement('style');
  css.textContent = `
  .lb-list{display:flex;flex-direction:column;gap:8px;margin-top:14px}
  .lb-row{display:grid;grid-template-columns:44px 1fr auto;align-items:center;gap:12px;padding:12px 16px;border-radius:14px;background:rgba(127,127,127,.08);border:1px solid rgba(127,127,127,.16)}
  .lb-row.me{border-color:#ffb84d;background:rgba(255,184,77,.14)}
  .lb-rank{font-weight:800;font-size:1.05rem;text-align:center;opacity:.85}
  .lb-row.top .lb-rank{font-size:1.4rem;opacity:1}
  .lb-name{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lb-name small{font-weight:500;opacity:.6;margin-left:6px}
  .lb-xp{font-weight:800;white-space:nowrap}
  .lb-xp small{font-weight:600;opacity:.6}
  .lb-note{margin-top:14px;font-size:.9rem;opacity:.75}
  .lb-msg{padding:14px 16px;border-radius:12px;background:rgba(127,127,127,.1);margin-top:14px}
  .lb-msg.err{background:rgba(255,90,90,.14)}`;
  document.head.appendChild(css);

  function auth() { return window.VocabAuth || null; }

  async function pushXP(force) {
    const A = auth();
    if (!A || pushing) return;
    const client = A.getClient && A.getClient();
    const user = A.getUser && A.getUser();
    if (!client || !user) return;
    let xp;
    try { xp = Math.floor(Number(st().xp) || 0); } catch (e) { return; }
    if (xp <= 0) return;
    if (!force && lastUser === user.id && xp === lastXP) return;
    pushing = true;
    try {
      let prev = -1;
      // The server limits each call to +500 XP, so a large first sync takes a few calls.
      for (let i = 0; i < 60; i++) {
        const r = await client.rpc('submit_xp', { new_xp: xp });
        if (r.error) throw r.error;
        const q = await client.from('profiles').select('xp').eq('id', user.id).single();
        if (q.error) throw q.error;
        if (q.data.xp >= xp || q.data.xp <= prev) break;
        prev = q.data.xp;
      }
      lastUser = user.id;
      lastXP = xp;
      LB.at = 0;
    } catch (e) {
      console.warn('VocabHub XP sync failed:', e);
    } finally {
      pushing = false;
    }
  }

  async function loadBoard() {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    if (!client) return;
    LB.loading = true;
    LB.error = '';
    try {
      await pushXP(false);
      const { data, error } = await client
        .from('profiles')
        .select('id,display_name,xp')
        .order('xp', { ascending: false })
        .limit(100);
      if (error) throw error;
      LB.rows = (data || []).filter(r => (r.xp || 0) > 0);
    } catch (e) {
      LB.error = (e && e.message) || 'Could not load the leaderboard.';
    } finally {
      LB.loading = false;
      LB.at = Date.now();
      if (location.hash === '#leaderboard' && typeof render === 'function') render();
    }
  }

  function medal(i) { return i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1); }

  V.leaderboard = function () {
    const s = st();
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();

    if (client && !LB.loading && Date.now() - LB.at > 20000) loadBoard();

    let body;
    if (!client) {
      body = '<div class="lb-msg">Connecting to the leaderboard…</div>';
    } else if (LB.error) {
      body = '<div class="lb-msg err">' + esc(LB.error) + '</div>';
    } else if (LB.loading && !LB.rows.length) {
      body = '<div class="lb-msg">Loading rankings…</div>';
    } else if (!LB.rows.length) {
      body = '<div class="lb-msg">No scores yet. Practice and earn XP to be the first on the board.</div>';
    } else {
      body = '<div class="lb-list">' + LB.rows.map((r, i) => {
        const me = user && r.id === user.id;
        return '<div class="lb-row' + (me ? ' me' : '') + (i < 3 ? ' top' : '') + '">' +
          '<span class="lb-rank">' + medal(i) + '</span>' +
          '<span class="lb-name">' + esc(r.display_name || 'Learner') + (me ? '<small>You</small>' : '') + '</span>' +
          '<span class="lb-xp">' + Number(r.xp || 0).toLocaleString() + ' <small>XP</small></span></div>';
      }).join('') + '</div>';
    }

    const prompt = user
      ? '<p class="lb-note">Your XP is saved to your account automatically while you are signed in.</p>'
      : '<p class="lb-note">Sign in to add your own score to the board. <a href="#profile">Sign in or create an account ↗</a></p>';

    return '<div class="page-heading"><div><span class="eyebrow">COMMUNITY · CONSISTENCY · GROWTH</span><h1>Leaderboard</h1>' +
      '<p class="sub">Top learners ranked by earned XP.</p></div><span class="count-tile"><b>✦</b><small>TOP 100</small></span></div>' +
      '<section class="leaderboard-hero card"><div class="leaderboard-crown">♛</div><div><span class="eyebrow">YOUR CURRENT RECORD</span><h2>' +
      esc(D.name || 'Learner') + '</h2><p>' + s.xp.toLocaleString() + ' XP · ' + s.streak + ' day streak</p></div></section>' +
      '<section class="card">' + body + prompt + '</section>';
  };

  // Keep the signed-in learner's XP in sync in the background.
  setInterval(() => pushXP(false), 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pushXP(false); });
  window.addEventListener('pagehide', () => { pushXP(false); });
  window.addEventListener('hashchange', () => { if (location.hash !== '#leaderboard') pushXP(false); });
})();
