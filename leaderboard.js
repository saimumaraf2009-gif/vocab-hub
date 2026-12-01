/* VocabHub Leaderboard — fair competition XP powered by Supabase.
   Pre-sign-in XP remains local learning history and is excluded from ranking. */
(function () {
  'use strict';

  const LB = { rows: [], at: 0, loading: false, error: '', period: 'week', myScore: 0 };
  let pushing = false;
  let boardRequest = 0;
  let lastUser = null;
  let lastXP = -1;
  let competitionDeviceTokenCache = null;

  const css = document.createElement('style');
  css.textContent = `
  .lbx{--gold:#ffc857;--gold2:#ff9d2e;--silver:#d5dae3;--bronze:#e39a66;display:flex;flex-direction:column;gap:18px}
  /* ---- Your standing ---- */
  .lbx-me{position:relative;overflow:hidden;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:22px;padding:26px 28px!important;border-radius:22px;border:1px solid rgba(255,200,87,.28);
    background:radial-gradient(120% 140% at 0% 0%,rgba(255,200,87,.16),transparent 55%),radial-gradient(90% 120% at 100% 100%,rgba(255,31,45,.18),transparent 60%),linear-gradient(135deg,var(--card),var(--card));
    box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 18px 50px rgba(0,0,0,.28)}
  .lbx-me:before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.07) 50%,transparent 60%);transform:translateX(-120%);animation:lbxSheen 6s ease-in-out infinite;pointer-events:none}
  .lbx-medal{position:relative;width:92px;height:92px;border-radius:26px;display:grid;place-items:center;text-align:center;color:#2a1700;background:linear-gradient(145deg,#ffe29a,#ffb43a 55%,#e8841a);box-shadow:0 12px 30px rgba(255,170,40,.35),inset 0 2px 0 rgba(255,255,255,.55)}
  .lbx-medal small{display:block;font-size:.58rem;font-weight:800;letter-spacing:.14em;opacity:.7}
  .lbx-medal b{display:block;font-size:2rem;line-height:1;font-weight:800}
  .lbx-me-main h2{margin:4px 0 2px;font-size:1.55rem;letter-spacing:-.01em}
  .lbx-me-main .lbx-sub{margin:0;color:var(--tx2);font-size:.86rem}
  .lbx-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .lbx-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;font-size:.74rem;font-weight:700;background:rgba(127,127,127,.12);border:1px solid var(--bd)}
  .lbx-chip.gold{color:var(--gold);background:rgba(255,200,87,.1);border-color:rgba(255,200,87,.3)}
  .lbx-prog{margin-top:14px;max-width:460px}
  .lbx-prog-top{display:flex;justify-content:space-between;font-size:.72rem;font-weight:700;color:var(--tx2);margin-bottom:6px}
  .lbx-bar{height:8px;border-radius:999px;background:rgba(127,127,127,.18);overflow:hidden}
  .lbx-bar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--ac),var(--gold));box-shadow:0 0 14px rgba(255,160,40,.5);transform-origin:left;animation:lbxGrow 1.1s cubic-bezier(.2,.8,.2,1) both}
  .lbx-xp{text-align:right}
  .lbx-xp b{display:block;font-size:2.3rem;line-height:1;font-weight:800;letter-spacing:-.02em;background:linear-gradient(180deg,#fff0c4,var(--gold) 55%,var(--gold2));-webkit-background-clip:text;background-clip:text;color:transparent}
  :root[data-t=paper] .lbx-xp b{background:linear-gradient(180deg,#d98a00,#a85d00);-webkit-background-clip:text;background-clip:text}
  .lbx-xp small{font-size:.68rem;font-weight:800;letter-spacing:.16em;color:var(--tx2)}
  .lbx-cta{display:inline-flex;margin-top:10px}
  /* ---- Podium ---- */
  .lbx-podium{border-bottom:1px solid var(--bd);margin-bottom:-6px;display:grid;grid-template-columns:1fr 1.14fr 1fr;align-items:end;gap:14px;padding:30px 20px 0;margin-top:4px}
  .lbx-pod{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0}
  .lbx-pod .av{position:relative;width:74px;height:74px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:1.5rem;color:#fff;background:linear-gradient(145deg,#3a3a44,#1d1d24);border:3px solid var(--rc);box-shadow:0 0 0 5px color-mix(in srgb,var(--rc) 16%,transparent),0 12px 30px color-mix(in srgb,var(--rc) 35%,transparent)}
  .lbx-pod.p1 .av{width:94px;height:94px;font-size:1.9rem}
  .lbx-pod .crown{position:absolute;top:-30px;left:50%;transform:translateX(-50%);font-size:1.7rem;filter:drop-shadow(0 4px 10px rgba(255,180,40,.6));animation:lbxFloat 3s ease-in-out infinite}
  .lbx-pod .nm{margin-top:12px;font-weight:800;font-size:.98rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lbx-pod .you{display:inline-block;margin-left:6px;padding:2px 7px;border-radius:999px;font-size:.6rem;font-weight:800;letter-spacing:.08em;background:var(--ac);color:#fff;vertical-align:2px}
  .lbx-pod .lv{font-size:.7rem;color:var(--tx2);margin-top:2px}
  .lbx-pod .px{margin-top:6px;font-weight:800;font-size:1.05rem;color:var(--rc)}
  .lbx-pod .px small{font-size:.62rem;letter-spacing:.1em;opacity:.8}
  .lbx-pod .step{width:100%;margin-top:14px;border-radius:16px 16px 0 0;display:grid;place-items:start center;padding-top:12px;font-weight:800;font-size:2rem;color:color-mix(in srgb,var(--rc) 85%,#fff);
    background:linear-gradient(180deg,color-mix(in srgb,var(--rc) 30%,transparent),color-mix(in srgb,var(--rc) 4%,transparent));border:1px solid color-mix(in srgb,var(--rc) 40%,transparent);border-bottom:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.18)}
  .lbx-pod.p1{--rc:var(--gold)}.lbx-pod.p1 .step{height:128px}
  .lbx-pod.p2{--rc:var(--silver)}.lbx-pod.p2 .step{height:96px}
  .lbx-pod.p3{--rc:var(--bronze)}.lbx-pod.p3 .step{height:76px}
  :root[data-t=paper] .lbx{--gold:#c98400;--gold2:#a85d00;--silver:#7d8594;--bronze:#b8662e}
  :root[data-t=paper] .lbx-pod .av{background:linear-gradient(145deg,#4a4a55,#2a2a32)}
  /* ---- Ranked list ---- */
  .lbx-board{padding:20px 20px 16px!important;border-radius:22px}
  .lbx-bh{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
  .lbx-bh h3{margin:0;font-size:1.05rem}
  .lbx-bh small{color:var(--tx2);font-size:.74rem}
  .lbx-refresh{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;font:inherit;font-size:.74rem;font-weight:700;color:var(--tx);background:rgba(127,127,127,.12);border:1px solid var(--bd);cursor:pointer;transition:background .2s,transform .2s}
  .lbx-refresh:hover{background:rgba(255,31,45,.14);transform:translateY(-1px)}
  .lbx-refresh.spin span{display:inline-block;animation:lbxSpin .8s linear infinite}
  .lbx-period-tabs{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:2px}.lbx-period-tabs button{padding:9px 15px;border:1px solid var(--bd);border-radius:999px;background:var(--card);color:var(--tx2);font:inherit;font-size:.78rem;font-weight:800;cursor:pointer}.lbx-period-tabs button.active{background:var(--ac);border-color:var(--ac);color:#fff;box-shadow:0 7px 18px rgba(255,31,45,.18)}
  .lbx-list{display:flex;flex-direction:column;gap:8px}
  .lbx-row{position:relative;display:grid;grid-template-columns:46px 44px 1fr auto;align-items:center;gap:14px;padding:12px 16px;border-radius:16px;background:rgba(127,127,127,.07);border:1px solid var(--bd);overflow:hidden;transition:transform .2s cubic-bezier(.2,.8,.2,1),border-color .2s,background .2s;animation:lbxIn .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*28ms)}
  .lbx-row:hover{transform:translateX(4px);border-color:color-mix(in srgb,var(--ac) 40%,var(--bd));background:rgba(127,127,127,.11)}
  .lbx-row .fill{position:absolute;left:0;top:0;bottom:0;width:var(--w,0%);background:linear-gradient(90deg,rgba(255,31,45,.16),transparent);pointer-events:none;transform-origin:left;animation:lbxGrow 1s cubic-bezier(.2,.8,.2,1) both}
  .lbx-row>*{position:relative}
  .lbx-row.me{border-color:rgba(255,200,87,.6);background:linear-gradient(90deg,rgba(255,200,87,.16),rgba(255,200,87,.05));box-shadow:0 0 0 1px rgba(255,200,87,.15),0 8px 24px rgba(255,170,40,.12)}
  .lbx-rk{font-weight:800;font-size:1rem;text-align:center;color:var(--tx2);font-variant-numeric:tabular-nums}
  .lbx-row .av{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:.95rem;color:#fff;background:linear-gradient(145deg,var(--ac),#7d0a15)}
  .lbx-row.me .av{background:linear-gradient(145deg,#ffd47a,#e8841a);color:#2a1700}
  .lbx-who{min-width:0}
  .lbx-who b{display:block;font-size:.95rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lbx-who b .you{margin-left:7px;padding:2px 7px;border-radius:999px;font-size:.58rem;font-weight:800;letter-spacing:.08em;background:var(--gold);color:#2a1700;vertical-align:2px}
  .lbx-who small{color:var(--tx2);font-size:.72rem}
  .lbx-pts{text-align:right;font-weight:800;font-size:1.02rem;white-space:nowrap;font-variant-numeric:tabular-nums}
  .lbx-pts small{font-size:.62rem;letter-spacing:.1em;color:var(--tx2);font-weight:700}
  .lbx-gap{margin:14px 2px 0;font-size:.82rem;color:var(--tx2)}
  .lbx-gap a{color:var(--ac2);font-weight:700}
  /* ---- States ---- */
  .lbx-msg{display:flex;flex-direction:column;align-items:center;gap:10px;padding:38px 20px;text-align:center;color:var(--tx2)}
  .lbx-msg .ic{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;font-size:1.8rem;background:rgba(255,200,87,.12);color:var(--gold)}
  .lbx-msg.err .ic{background:rgba(255,90,90,.14);color:var(--er)}
  .lbx-msg b{color:var(--tx);font-size:1.05rem}
  .lbx-sk{height:66px;border-radius:16px;background:linear-gradient(100deg,rgba(127,127,127,.08) 30%,rgba(127,127,127,.18) 50%,rgba(127,127,127,.08) 70%);background-size:300% 100%;animation:lbxShimmer 1.3s linear infinite}
  @keyframes lbxSheen{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
  @keyframes lbxGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  @keyframes lbxFloat{50%{transform:translateX(-50%) translateY(-5px)}}
  @keyframes lbxIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
  @keyframes lbxSpin{to{transform:rotate(360deg)}}
  @keyframes lbxShimmer{to{background-position:-300% 0}}
  .lbx-pod,.lbx-row{cursor:pointer}.lbx-pod:focus-visible,.lbx-row:focus-visible{outline:2px solid var(--ac2);outline-offset:3px}
  .lbx-pod .av,.lbx-row .av,.lbx-card-av{position:relative;overflow:visible}
  .lbx-pod .av img,.lbx-row .av img,.lbx-card-av img{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;object-fit:cover}
  .lbx-pod .av em,.lbx-row .av em,.lbx-card-av em{font-style:normal}
  .lbx-pod .av .crown{z-index:2}
  .lbx-pod:hover .av{transform:translateY(-3px);transition:transform .2s}
  .lbx-modal{position:fixed;inset:0;z-index:300;display:grid;place-items:center;padding:20px}
  .lbx-modal-bg{position:absolute;inset:0;background:rgba(0,0,0,.62);backdrop-filter:blur(6px);animation:lbxFade .2s both}
  .lbx-card{position:relative;width:min(400px,100%);overflow:hidden;border-radius:24px;padding:0 24px 24px;text-align:center;background:var(--bg2);border:1px solid rgba(255,200,87,.3);box-shadow:0 30px 80px rgba(0,0,0,.6);animation:lbxPop .35s cubic-bezier(.2,.9,.3,1.2) both}
  .lbx-card-cover{height:96px;margin:0 -24px;background:radial-gradient(120% 160% at 0% 0%,rgba(255,200,87,.4),transparent 55%),linear-gradient(120deg,#2a0a10,#8c0c1a 60%,#ff3b4a);position:relative;overflow:hidden}
  .lbx-card-cover i{position:absolute;border-radius:50%;border:1px solid rgba(255,255,255,.2)}
  .lbx-card-cover i:nth-child(1){width:130px;height:130px;right:-20px;top:-50px}.lbx-card-cover i:nth-child(2){width:60px;height:60px;left:30px;top:40px}
  .lbx-card-av{width:104px;height:104px;margin:-52px auto 0;border-radius:50%;display:grid;place-items:center;font-size:2rem;font-weight:800;color:#fff;background:linear-gradient(145deg,var(--ac),#7d0a15);border:4px solid var(--bg2);box-shadow:0 0 0 3px #ffc857,0 14px 34px rgba(0,0,0,.4)}
  .lbx-card-lv{position:absolute;left:50%;bottom:-9px;transform:translateX(-50%);padding:3px 10px;border-radius:999px;font-size:.62rem;font-weight:800;letter-spacing:.1em;color:#2a1700;background:linear-gradient(145deg,#ffe29a,#ffb43a);z-index:2}
  .lbx-card h3{margin:18px 0 2px;font-size:1.4rem}
  .lbx-card h3 .you{margin-left:8px;padding:2px 8px;border-radius:999px;font-size:.6rem;font-weight:800;background:var(--gold,#ffc857);color:#2a1700;vertical-align:3px}
  .lbx-card-lvn{margin:0;color:var(--gold,#ffc857);font-size:.82rem;font-weight:700}
  .lbx-card-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:18px 0}
  .lbx-card-stats div{padding:12px 6px;border-radius:14px;background:rgba(127,127,127,.1);border:1px solid var(--bd)}
  .lbx-card-stats b{display:block;font-size:1.15rem}.lbx-card-stats small{font-size:.58rem;letter-spacing:.12em;color:var(--tx2);font-weight:700}
  .lbx-card-info{list-style:none;margin:0;padding:0;display:grid;gap:8px;text-align:left}
  .lbx-card-info li{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:14px;background:rgba(127,127,127,.08);border:1px solid var(--bd)}
  .lbx-card-info li>span{font-size:1.2rem}.lbx-card-info small{display:block;font-size:.6rem;letter-spacing:.1em;color:var(--tx2);font-weight:700;text-transform:uppercase}.lbx-card-info b{font-size:.92rem}
  .lbx-card-empty{color:var(--tx2);font-size:.82rem;margin:0}
  .lbx-card-edit{margin-top:16px;display:inline-flex}
  .lbx-x{position:absolute;right:12px;top:12px;z-index:3;width:32px;height:32px;border-radius:50%;border:0;background:rgba(0,0,0,.35);color:#fff;cursor:pointer}
  @keyframes lbxFade{from{opacity:0}}@keyframes lbxPop{from{opacity:0;transform:translateY(18px) scale(.94)}}
  @media(max-width:760px){
   .lbx-me{grid-template-columns:auto 1fr;padding:20px!important;gap:16px}.lbx-xp{grid-column:1/-1;text-align:left;display:flex;align-items:baseline;gap:8px}.lbx-xp b{font-size:1.9rem}
   .lbx-medal{width:72px;height:72px;border-radius:20px}.lbx-medal b{font-size:1.5rem}.lbx-me-main h2{font-size:1.25rem}
   .lbx-podium{gap:8px;padding:28px 0 0}.lbx-pod .av{width:56px;height:56px;font-size:1.15rem}.lbx-pod.p1 .av{width:70px;height:70px;font-size:1.4rem}
   .lbx-pod .nm{font-size:.8rem}.lbx-pod .px{font-size:.88rem}.lbx-pod .step{font-size:1.5rem}.lbx-pod.p1 .step{height:100px}.lbx-pod.p2 .step{height:76px}.lbx-pod.p3 .step{height:60px}
   .lbx-board{padding:14px 12px!important}.lbx-row{grid-template-columns:34px 38px 1fr auto;gap:10px;padding:10px 12px}.lbx-row .av{width:36px;height:36px}
  }
  @media(prefers-reduced-motion:reduce){.lbx *,.lbx *:before{animation:none!important;transition:none!important}}`;
  document.head.appendChild(css);

  function auth() { return window.VocabAuth || null; }
  function competitionDeviceToken() {
    if (competitionDeviceTokenCache) return competitionDeviceTokenCache;
    const key = 'vh_leaderboard_device_token_v1';
    try {
      let token = localStorage.getItem(key);
      if (token && token.length >= 32) { competitionDeviceTokenCache = token; return token; }
      const bytes = new Uint8Array(24);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(key, token);
      competitionDeviceTokenCache = token;
      return token;
    } catch (e) {
      competitionDeviceTokenCache = Array.from({ length: 48 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      return competitionDeviceTokenCache;
    }
  }

  async function pushXP(force) {
    const A = auth();
    if (!A || pushing) return;
    const client = A.getClient && A.getClient();
    const user = A.getUser && A.getUser();
    if (!client || !user) return;
    let xp;
    try { xp = Math.max(0, Math.floor(Number(st().xp) || 0)); } catch (e) { return; }
    if (!force && lastUser === user.id && xp === lastXP) return;
    pushing = true;
    try {
      // The first authenticated sync establishes a baseline. It does NOT award
      // pre-sign-in/local historical XP to the public competition board.
      const baseline = await client.rpc('initialize_leaderboard_baseline', { initial_local_xp: xp, p_device_token: competitionDeviceToken() });
      if (baseline.error) throw baseline.error;

      // Each server call accepts at most +500 XP. Loop until the local total is
      // fully synced, while the database records only post-baseline increments.
      let fullySynced = false;
      for (let i = 0; i < 100; i++) {
        const r = await client.rpc('submit_xp', { new_xp: xp, p_device_token: competitionDeviceToken() });
        if (r.error) throw r.error;
        const added = Number(r.data) || 0;
        if (added <= 0) { fullySynced = true; break; }
      }
      if (fullySynced) {
        lastUser = user.id;
        lastXP = xp;
      } else {
        // Leave this value eligible for another sync pass instead of marking
        // a very large backlog as complete.
        lastUser = null;
        lastXP = -1;
      }
      LB.at = 0;
    } catch (e) {
      console.warn('VocabHub competition XP sync failed:', e);
      LB.error = (e && e.message) || 'Could not sync competition XP. Run the supplied Supabase SQL first.';
    } finally {
      pushing = false;
    }
  }

  async function loadBoard() {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();
    if (!client) return;
    const requestId = ++boardRequest;
    const requestedPeriod = LB.period;
    LB.loading = true;
    LB.error = '';
    try {
      if (user) {
        await pushXP(false);
        if (LB.error) throw new Error(LB.error);
      }
      const q = await client.rpc('get_leaderboard', { p_period: requestedPeriod });
      if (q.error) throw q.error;
      if (requestId !== boardRequest) return;
      const data = q.data || [];
      LB.rows = data.filter(r => Number(r.xp || 0) > 0 || (user && r.id === user.id));
      if (user) {
        const mine = await client.rpc('get_my_leaderboard_score', { p_period: requestedPeriod });
        if (mine.error) throw mine.error;
        if (requestId !== boardRequest) return;
        LB.myScore = Number(mine.data) || 0;
      } else {
        LB.myScore = 0;
      }
    } catch (e) {
      if (requestId === boardRequest) LB.error = (e && e.message) || 'Could not load the leaderboard. Run the supplied Supabase SQL first.';
    } finally {
      if (requestId === boardRequest) {
        LB.loading = false;
        LB.at = Date.now();
        if (location.hash === '#leaderboard' && typeof render === 'function') render();
      }
    }
  }

  window.lbSetPeriod = function (period) {
    if (!['week', 'month', 'all_time'].includes(period)) return;
    LB.period = period;
    LB.at = 0;
    LB.rows = [];
    LB.myScore = 0;
    LB.loading = false;
    if (typeof render === 'function') render();
  };

  function initials(n) {
    const p = String(n || 'L').trim().split(/\s+/).filter(Boolean);
    const t = (p.length > 1 ? p[0][0] + p[p.length - 1][0] : (p[0] || 'L').slice(0, 2));
    return esc(t.toUpperCase());
  }
  function avatar(r) {
    return r.avatar_url ? '<img src="' + esc(r.avatar_url) + '" alt="" loading="lazy" onerror="this.remove()">' : '';
  }
  function lvName(xp) { try { return lvl(xp).name; } catch (e) { return ''; } }
  function fmt(n) { return Number(n || 0).toLocaleString(); }
  function ago(t) {
    if (!t) return '';
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    return s < 10 ? 'just now' : s < 60 ? s + 's ago' : Math.round(s / 60) + 'm ago';
  }

  window.lbClose = function () { const m = document.getElementById('lbx-modal'); if (m) m.remove(); };
  window.lbOpen = function (id) {
    const i = LB.rows.findIndex(r => r.id === id);
    if (i < 0) return;
    const r = LB.rows[i], A = auth(), user = A && A.getUser && A.getUser(), me = user && user.id === r.id;
    const L = lvl(r.learning_xp ?? r.xp ?? 0);
    lbClose();
    const rows = [['🏫', 'Institution', r.institution], ['🎓', 'Class / level', r.class_level]].filter(x => x[2]);
    const m = document.createElement('div');
    m.id = 'lbx-modal';
    m.className = 'lbx-modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="lbx-modal-bg" onclick="lbClose()"></div><div class="lbx-card"><button class="lbx-x" onclick="lbClose()" aria-label="Close">✕</button>' +
      '<div class="lbx-card-cover"><i></i><i></i></div><div class="lbx-card-av"' + (r.avatar_url ? ' data-img' : '') + '><em>' + initials(r.display_name) + '</em>' + avatar(r) + '<span class="lbx-card-lv">LV ' + (L.i + 1) + '</span></div>' +
      '<h3>' + esc(r.display_name || 'Learner') + (me ? '<span class="you">YOU</span>' : '') + '</h3><p class="lbx-card-lvn">✦ ' + esc(L.name) + '</p>' +
      '<div class="lbx-card-stats"><div><b>#' + (i + 1) + '</b><small>RANK</small></div><div><b>' + fmt(r.xp) + '</b><small>XP</small></div><div><b>' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : 'TOP ' + (i < 10 ? '10' : i < 50 ? '50' : '100')) + '</b><small>TIER</small></div></div>' +
      (rows.length ? '<ul class="lbx-card-info">' + rows.map(x => '<li><span>' + x[0] + '</span><div><small>' + x[1] + '</small><b>' + esc(x[2]) + '</b></div></li>').join('') + '</ul>' : '<p class="lbx-card-empty">This learner has not added institution or class yet.</p>') +
      (me ? '<a class="btn pri lbx-card-edit" href="#profile" onclick="lbClose()">Edit my profile ↗</a>' : '') + '</div>';
    document.body.appendChild(m);
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') window.lbClose(); });
  window.addEventListener('hashchange', () => window.lbClose());

  window.lbRefresh = function () { LB.at = 0; loadBoard(); if (typeof render === 'function') render(); };

  function podium(rows, user) {
    const slot = (i, cls) => {
      const r = rows[i];
      if (!r) return '<div class="lbx-pod ' + cls + '" style="visibility:hidden"><div class="step"></div></div>';
      const me = user && r.id === user.id;
      return '<div class="lbx-pod ' + cls + '" role="button" tabindex="0" onclick="lbOpen(\'' + r.id + '\')" onkeydown="if(event.key===\'Enter\')lbOpen(\'' + r.id + '\')">' +
        '<div class="av"' + (r.avatar_url ? ' data-img' : '') + '>' + (i === 0 ? '<span class="crown">👑</span>' : '') + '<em>' + initials(r.display_name) + '</em>' + avatar(r) + '</div>' +
        '<div class="nm">' + esc(r.display_name || 'Learner') + (me ? '<span class="you">YOU</span>' : '') + '</div>' +
        '<div class="lv">' + esc(lvName(r.learning_xp ?? r.xp)) + '</div>' +
        '<div class="px">' + fmt(r.xp) + ' <small>XP</small></div>' +
        '<div class="step">' + (i + 1) + '</div></div>';
    };
    return '<section class="lbx-podium" aria-label="Top three learners">' + slot(1, 'p2') + slot(0, 'p1') + slot(2, 'p3') + '</section>';
  }

  V.leaderboard = function () {
    const s = st();
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();

    if (client && !LB.loading && Date.now() - LB.at > 20000) loadBoard();

    const rows = LB.rows;
    const myIdx = user ? rows.findIndex(r => r.id === user.id && Number(r.xp || 0) > 0) : -1;
    const myXP = user ? LB.myScore : 0;
    const L = lvl(s.xp);
    const top = rows.length ? Number(rows[0].xp || 1) : 1;
    const periodNames = { week: 'WEEKLY COMPETITION XP', month: 'MONTHLY COMPETITION XP', all_time: 'ALL-TIME COMPETITION XP' };
    const periodText = { week: 'This week · Monday to Sunday', month: 'This month · calendar month', all_time: 'Since each learner’s fair-start baseline' };

    let rankBlock = '<small>RANK</small><b>—</b>';
    let chips = '';
    if (myIdx >= 0) {
      rankBlock = '<small>RANK</small><b>#' + (myIdx + 1) + '</b>';
      if (myIdx > 0) {
        const ahead = rows[myIdx - 1];
        chips += '<span class="lbx-chip gold">⬆ ' + fmt(Math.max(1, Number(ahead.xp || 0) - myXP + 1)) + ' XP to pass ' + esc(ahead.display_name || 'Learner') + '</span>';
      } else {
        chips += '<span class="lbx-chip gold">👑 You are leading this board</span>';
      }
    } else if (user) {
      chips += '<span class="lbx-chip">' + fmt(myXP) + ' competition XP · outside top 100</span>';
    }
    chips += '<span class="lbx-chip">🔥 ' + s.streak + ' day streak</span>';
    chips += '<span class="lbx-chip">Learning level: ' + esc(L.name) + '</span>';
    if (rows.length) chips += '<span class="lbx-chip">' + rows.filter(r => Number(r.xp || 0) > 0).length + ' learners ranked</span>';

    const prog = L.next
      ? '<div class="lbx-prog"><div class="lbx-prog-top"><span>Learning progress · ' + esc(L.name) + '</span><span>' + fmt(L.next - s.xp) + ' XP to next level</span></div><div class="lbx-bar"><i style="width:' + L.pct + '%"></i></div></div>'
      : '<div class="lbx-prog"><div class="lbx-prog-top"><span>Learning progress · ' + esc(L.name) + '</span><span>Max level reached</span></div><div class="lbx-bar"><i style="width:100%"></i></div></div>';

    const shownXP = user ? myXP : s.xp;
    const xpCaption = user ? periodNames[LB.period] : 'PRIVATE LEARNING XP';
    const me = '<section class="lbx-me card"><div class="lbx-medal"><div>' + rankBlock + '</div></div>' +
      '<div class="lbx-me-main"><span class="eyebrow">YOUR STANDING</span><h2>' + esc(D.name || 'Learner') + '</h2>' +
      '<p class="lbx-sub">' + (user ? 'Only XP earned after your fair-start baseline counts on the leaderboard. Your learning history is unchanged.' : 'Sign in to establish your fair-start baseline and join the competition.') + '</p>' +
      '<div class="lbx-chips">' + chips + '</div>' + prog +
      (user ? '' : '<a class="btn pri lbx-cta" href="#profile">Sign in or create an account ↗</a>') + '</div>' +
      '<div class="lbx-xp"><b>' + fmt(shownXP) + '</b><small>' + xpCaption + '</small></div></section>';

    const periodTabs = '<div class="lbx-period-tabs" role="tablist" aria-label="Leaderboard period">' +
      [['week','Weekly'],['month','Monthly'],['all_time','All-time']].map(([key,label]) => '<button type="button" role="tab" aria-selected="' + (LB.period === key) + '" class="' + (LB.period === key ? 'active' : '') + '" onclick="lbSetPeriod(\'' + key + '\')">' + label + '</button>').join('') +
      '</div>';

    let body;
    if (!client) {
      body = '<div class="lbx-msg err"><div class="ic">!</div><b>Leaderboard unavailable</b><span>Supabase connection could not be initialized.</span></div>';
    } else if (LB.error) {
      body = '<div class="lbx-msg err"><div class="ic">!</div><b>Couldn’t load the rankings</b><span>' + esc(LB.error) + '</span></div>';
    } else if (LB.loading && !rows.length) {
      body = '<div class="lbx-list">' + '<div class="lbx-sk"></div>'.repeat(5) + '</div>';
    } else if (!rows.some(r => Number(r.xp || 0) > 0)) {
      body = '<div class="lbx-msg"><div class="ic">♛</div><b>The fair-start board is ready</b><span>XP earned after signing in will appear here. Earlier learning XP remains in your profile but is not counted.</span></div>';
    } else {
      const ranked = rows.filter(r => Number(r.xp || 0) > 0);
      const rest = ranked.slice(3);
      body = podium(ranked, user) +
        '<section class="card lbx-board"><div class="lbx-bh"><div><h3>Full rankings</h3><small>' + periodText[LB.period] + (LB.at ? ' · Updated ' + ago(LB.at) : '') + '</small></div>' +
        '<button class="lbx-refresh' + (LB.loading ? ' spin' : '') + '" onclick="lbRefresh()"><span>↻</span> Refresh</button></div>' +
        (rest.length ? '<div class="lbx-list">' + rest.map((r, k) => {
          const i = k + 3, mine = user && r.id === user.id;
          return '<div class="lbx-row' + (mine ? ' me' : '') + '" role="button" tabindex="0" onclick="lbOpen(\'' + r.id + '\')" onkeydown="if(event.key===\'Enter\')lbOpen(\'' + r.id + '\')" style="--i:' + k + ';--w:' + Math.max(4, Math.round((Number(r.xp || 0)) / top * 100)) + '%">' +
            '<i class="fill"></i><span class="lbx-rk">' + (i + 1) + '</span><span class="av">' + initials(r.display_name) + avatar(r) + '</span>' +
            '<span class="lbx-who"><b>' + esc(r.display_name || 'Learner') + (mine ? '<span class="you">YOU</span>' : '') + '</b><small>' + esc([r.institution, 'Competition XP'].filter(Boolean).join(' · ')) + '</small></span>' +
            '<span class="lbx-pts">' + fmt(r.xp) + ' <small>XP</small></span></div>';
        }).join('') + '</div>' : '<div class="lbx-msg"><span>The top three learners are on the podium. Keep earning XP to join them.</span></div>') +
        '</section>';
    }

    return '<div class="page-heading"><div><span class="eyebrow">COMMUNITY · CONSISTENCY · FAIR PLAY</span><h1>Leaderboard</h1>' +
      '<p class="sub">A level playing field: only newly earned, post-baseline XP is ranked.</p></div><span class="count-tile"><b>✦</b><small>TOP 100</small></span></div>' +
      '<div class="lbx">' + periodTabs + me + body + '</div>';
  };

  // Keep the signed-in learner's XP in sync in the background.
  setInterval(async () => {
    await pushXP(false);
    if (location.hash === '#leaderboard' && LB.at === 0 && !LB.loading) loadBoard();
  }, 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pushXP(false); });
  window.addEventListener('pagehide', () => { pushXP(false); });
  window.addEventListener('hashchange', () => { if (location.hash !== '#leaderboard') pushXP(false); });
  // Ensure a direct #leaderboard URL uses this module's updated renderer.
  if (location.hash === '#leaderboard' && typeof render === 'function') render();
})();
