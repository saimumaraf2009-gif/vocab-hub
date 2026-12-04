/* VocabHub Leaderboard — shared XP ranking powered by Supabase.
   Loads after script.js and supabase-auth.js.
   v3.03: names and XP shown here come ONLY from the server (public.profiles). The server computes XP from
   sessions completed after the account was created (see supabase-leaderboard-xp.sql), so nothing on this
   page reads localStorage / guest data and pre-sign-up XP is never counted. */
(function () {
  'use strict';

  const LB = { rows: [], me: null, meFor: null, at: 0, loading: false, error: '' };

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
  /* ---- v3.29 Your Standing card (Leaderboard tab): reference design ---- */
  .lbx-me:not(.lbh-me){grid-template-columns:auto minmax(0,1fr);gap:28px;padding:30px 34px!important;border-radius:30px;border-color:rgba(255,200,87,.36)}
  .lbx-me:not(.lbh-me) .lbx-medal{width:100px;height:100px;border-radius:30px}
  .lbx-me:not(.lbh-me) .lbx-medal small{font-size:.66rem;letter-spacing:.22em;margin-bottom:2px;opacity:.75}
  .lbx-me:not(.lbh-me) .lbx-medal b{font-size:2.3rem;letter-spacing:-.02em}
  .lbx-me:not(.lbh-me) .lbx-me-main{min-width:0}
  .lbx-me:not(.lbh-me) .lbx-me-top{padding-right:170px}
  .lbx-me:not(.lbh-me) .eyebrow{display:block;color:#ff5a66;font-size:.84rem;font-weight:800;letter-spacing:.26em}
  .lbx-me:not(.lbh-me) .lbx-me-main h2{margin:14px 0 8px;font-family:Georgia,'Times New Roman',serif;font-weight:500;font-size:2.1rem;line-height:1.12;letter-spacing:0;color:var(--tx);overflow-wrap:anywhere}
  .lbx-me:not(.lbh-me) .lbx-sub{font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:1.12rem;color:var(--tx2);opacity:.9}
  .lbx-me:not(.lbh-me) .lbx-chips{gap:12px;margin-top:20px}
  .lbx-me:not(.lbh-me) .lbx-chip{padding:10px 18px;font-size:.92rem;font-weight:800;border-radius:999px}
  .lbx-me:not(.lbh-me) .lbx-chip.lvl{color:var(--tx);background:rgba(127,127,127,.12);border-color:rgba(255,255,255,.14)}
  .lbx-me:not(.lbh-me) .lbx-prog{max-width:none;margin-top:28px}
  .lbx-me:not(.lbh-me) .lbx-prog-top{font-size:1rem;font-weight:700;margin-bottom:12px}
  .lbx-me:not(.lbh-me) .lbx-prog-top span:last-child{font-weight:800}
  .lbx-me:not(.lbh-me) .lbx-bar{height:10px;background:rgba(127,127,127,.2)}
  .lbx-me:not(.lbh-me) .lbx-xp{position:absolute;top:30px;right:34px;z-index:1;text-align:right}
  .lbx-me:not(.lbh-me) .lbx-xp b{font-size:3.1rem}
  .lbx-me:not(.lbh-me) .lbx-xp small{display:block;margin-top:8px;font-size:.82rem;letter-spacing:.22em}
  @media(max-width:760px){
   .lbx-me:not(.lbh-me){grid-template-columns:auto minmax(0,1fr);gap:14px 16px;padding:20px 18px!important;border-radius:24px;align-items:center}
   .lbx-me:not(.lbh-me) .lbx-medal{width:72px;height:72px;border-radius:22px}.lbx-me:not(.lbh-me) .lbx-medal small{font-size:.54rem}.lbx-me:not(.lbh-me) .lbx-medal b{font-size:1.6rem}
   .lbx-me:not(.lbh-me) .lbx-me-main{display:contents}
   .lbx-me:not(.lbh-me) .lbx-medal{grid-column:1;grid-row:1;align-self:center}
   .lbx-me:not(.lbh-me) .lbx-me-top{padding-right:0;grid-column:2;grid-row:1;align-self:center;min-width:0}
   .lbx-me:not(.lbh-me) .lbx-chips{grid-column:1/-1;grid-row:3}.lbx-me:not(.lbh-me) .lbx-prog{grid-column:1/-1;grid-row:4}
   .lbx-me:not(.lbh-me) .lbx-chip{white-space:nowrap}.lbx-me:not(.lbh-me) .lbx-prog-top span{white-space:nowrap}
   .lbx-me:not(.lbh-me) .eyebrow{font-size:.7rem}
   .lbx-me:not(.lbh-me) .lbx-me-main h2{font-size:1.45rem;margin:8px 0 4px}
   .lbx-me:not(.lbh-me) .lbx-sub{font-size:.95rem}
   .lbx-me:not(.lbh-me) .lbx-chips{gap:8px;margin-top:2px}.lbx-me:not(.lbh-me) .lbx-chip{padding:7px 12px;font-size:.78rem}
   .lbx-me:not(.lbh-me) .lbx-prog{margin-top:6px}.lbx-me:not(.lbh-me) .lbx-prog-top{font-size:.84rem;margin-bottom:8px}
   .lbx-me:not(.lbh-me) .lbx-xp{position:static;grid-column:1/-1;grid-row:2;text-align:left;display:flex;align-items:baseline;gap:10px}
   .lbx-me:not(.lbh-me) .lbx-xp b{font-size:2rem}.lbx-me:not(.lbh-me) .lbx-xp small{font-size:.66rem;margin:0}
  }
  @media(prefers-reduced-motion:reduce){.lbx *,.lbx *:before{animation:none!important;transition:none!important}}`;
  css.textContent += `
  @media(max-width:760px){
    .lbx-me:not(.lbh-me){position:relative!important;box-sizing:border-box;grid-template-columns:64px minmax(0,1fr)!important;gap:12px 14px!important;padding:18px 16px!important;align-items:center}
    .lbx-me:not(.lbh-me) .lbx-medal{grid-column:1;grid-row:1; width:60px;height:60px;border-radius:18px}
    .lbx-me:not(.lbh-me) .lbx-me-main{display:block!important;grid-column:2;grid-row:1;min-width:0}
    .lbx-me:not(.lbh-me) .lbx-me-top{padding-right:78px!important;min-width:0}
    .lbx-me:not(.lbh-me) .lbx-xp{position:absolute!important;top:16px!important;right:16px!important;display:block!important;text-align:right!important;white-space:nowrap}
    .lbx-me:not(.lbh-me) .lbx-xp b{font-size:clamp(1.35rem,5.5vw,1.8rem)!important;line-height:1!important}
    .lbx-me:not(.lbh-me) .lbx-xp small{display:block!important;font-size:.52rem!important;letter-spacing:.1em!important;margin-top:4px!important}
    .lbx-me:not(.lbh-me) .eyebrow{font-size:.62rem!important;letter-spacing:.13em!important}
    .lbx-me:not(.lbh-me) .lbx-me-main h2{font-size:clamp(.95rem,3.7vw,1.2rem)!important;line-height:1.15;margin:7px 0 4px!important;overflow-wrap:anywhere}
    .lbx-me:not(.lbh-me) .lbx-sub{font-size:.72rem!important;line-height:1.25}
    .lbx-me:not(.lbh-me) .lbx-chips{display:flex!important;flex-wrap:wrap!important;gap:7px!important;margin:12px 0 0!important;min-width:0}
    .lbx-me:not(.lbh-me) .lbx-chip{white-space:nowrap!important;padding:6px 9px!important;font-size:clamp(.62rem,2.7vw,.72rem)!important;min-width:0}
    .lbx-me:not(.lbh-me) .lbx-prog{grid-column:1/-1;grid-row:2;margin-top:8px!important}
    .lbx-me:not(.lbh-me) .lbx-prog-top{font-size:clamp(.65rem,2.8vw,.78rem)!important;gap:8px}
    .lbx-me:not(.lbh-me) .lbx-prog-top span{white-space:normal}
  }
  @media(max-width:390px){
    .lbx-me:not(.lbh-me){grid-template-columns:52px minmax(0,1fr)!important;gap:10px 11px!important;padding:14px 12px!important}
    .lbx-me:not(.lbh-me) .lbx-medal{width:50px;height:50px;border-radius:15px}
    .lbx-me:not(.lbh-me) .lbx-me-top{padding-right:70px!important}
    .lbx-me:not(.lbh-me) .lbx-xp{top:13px!important;right:12px!important}
    .lbx-me:not(.lbh-me) .lbx-chip{padding:5px 7px!important;font-size:.61rem!important}
  }`;
  document.head.appendChild(css);

  function auth() { return window.VocabAuth || null; }

  async function loadBoard() {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    if (!client) return;
    const user = A.getUser && A.getUser();
    if (LB.meFor !== (user ? user.id : null)) { LB.me = null; LB.meFor = user ? user.id : null; }
    LB.loading = true;
    LB.error = '';
    try {
      if (window.pubSync) { try { await window.pubSync(false); } catch (e) {} }
      const cols = 'id,display_name,xp,institution,class_level,avatar_url';
      let q = await client.from('profiles').select(cols).order('xp', { ascending: false }).limit(100);
      if (q.error) { // public-profile columns not created yet — fall back to the basic board
        q = await client.from('profiles').select('id,display_name,xp').order('xp', { ascending: false }).limit(100);
      }
      const { data, error } = q;
      if (error) throw error;
      LB.rows = (data || []).filter(r => (r.xp || 0) > 0);
      // The signed-in learner's own server row (also needed when they are outside the top 100 or at 0 XP).
      LB.me = null;
      if (user) {
        const mine = LB.rows.find(r => r.id === user.id);
        if (mine) LB.me = mine;
        else {
          const m = await client.from('profiles').select('id,display_name,xp').eq('id', user.id).maybeSingle();
          if (!m.error && m.data) LB.me = m.data;
        }
      }
    } catch (e) {
      LB.error = (e && e.message) || 'Could not load the leaderboard.';
    } finally {
      LB.loading = false;
      LB.at = Date.now();
      if (/^(#(leaderboard|practice|arcade|dash)?)?$/.test(location.hash) && typeof render === 'function') render();
    }
  }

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
    const L = lvl(r.xp || 0);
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

  window.lbRefresh = function () {
    try { if (window.VocabCloud && window.VocabCloud.isReady()) window.VocabCloud.scheduleSave(); } catch (e) {}
    LB.at = 0; loadBoard(); if (typeof render === 'function') render();
  };

  function podium(rows, user) {
    const slot = (i, cls) => {
      const r = rows[i];
      if (!r) return '<div class="lbx-pod ' + cls + '" style="visibility:hidden"><div class="step"></div></div>';
      const me = user && r.id === user.id;
      return '<div class="lbx-pod ' + cls + '" role="button" tabindex="0" onclick="lbOpen(\'' + r.id + '\')" onkeydown="if(event.key===\'Enter\')lbOpen(\'' + r.id + '\')">' +
        '<div class="av"' + (r.avatar_url ? ' data-img' : '') + '>' + (i === 0 ? '<span class="crown">👑</span>' : '') + '<em>' + initials(r.display_name) + '</em>' + avatar(r) + '</div>' +
        '<div class="nm">' + esc(r.display_name || 'Learner') + (me ? '<span class="you">YOU</span>' : '') + '</div>' +
        '<div class="lv">' + esc(lvName(r.xp)) + '</div>' +
        '<div class="px">' + fmt(r.xp) + ' <small>XP</small></div>' +
        '<div class="step">' + (i + 1) + '</div></div>';
    };
    return '<section class="lbx-podium" aria-label="Top three learners">' + slot(1, 'p2') + slot(0, 'p1') + slot(2, 'p3') + '</section>';
  }


  /* ---- Compact standing strip for Practice / Arcade / results (v3.04) ---- */
  const mcss = document.createElement('style');
  mcss.textContent = `
  .lbm{--gold:#ffc857;position:relative;overflow:hidden;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:20px;margin:0 0 18px;padding:16px 20px;border-radius:20px;text-decoration:none;color:var(--tx);
   background:radial-gradient(120% 160% at 0% 0%,rgba(255,200,87,.15),transparent 55%),linear-gradient(135deg,var(--card),var(--bg2));border:1px solid rgba(255,200,87,.28);box-shadow:0 14px 36px rgba(0,0,0,.22);transition:transform .3s,border-color .3s;animation:lbmIn .6s cubic-bezier(.2,.8,.2,1) both}
  .lbm:hover{transform:translateY(-3px);border-color:var(--gold)}
  .lbm:before{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 42%,rgba(255,255,255,.07) 50%,transparent 58%);transform:translateX(-120%);animation:lbmSheen 6s ease-in-out 1s infinite;pointer-events:none}
  .lbm-rank{width:70px;height:70px;border-radius:20px;display:grid;place-items:center;text-align:center;color:#2a1700;background:linear-gradient(145deg,#ffe29a,#ffb43a 55%,#e8841a);box-shadow:0 8px 22px rgba(255,160,40,.35)}
  .lbm-rank small{display:block;font-size:10px;font-weight:900;letter-spacing:.14em;opacity:.7}
  .lbm-rank b{display:block;font-size:26px;line-height:1;letter-spacing:-.03em}
  .lbm-main{min-width:0;display:flex;flex-direction:column;gap:5px}
  .lbm-eye{font-size:11px;font-weight:900;letter-spacing:.14em;color:var(--gold)}
  .lbm-line{font-size:18px;letter-spacing:-.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lbm-line em{font-style:normal;color:var(--gold)}
  .lbm-bar{height:8px;border-radius:99px;background:rgba(127,127,127,.2);overflow:hidden;max-width:420px}
  .lbm-bar i{display:block;height:100%;width:var(--w);border-radius:inherit;background:linear-gradient(90deg,var(--ac),var(--gold));transform-origin:left;animation:lbmGrow 1.2s cubic-bezier(.2,.8,.2,1) .3s both}
  .lbm-sub{font-size:13px;color:var(--tx2)}
  .lbm-top{display:flex;gap:8px}
  .lbm-t{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:54px;padding:8px 8px;border-radius:14px;background:rgba(127,127,127,.1);border:1px solid var(--bd)}
  .lbm-t em{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:900;color:#fff;background:linear-gradient(145deg,#3a3a44,#1d1d24)}
  .lbm-t.t1{border-color:rgba(255,200,87,.5)}.lbm-t.t1 em{background:linear-gradient(145deg,#ffc857,#ff9d2e);color:#2a1700}
  .lbm-t b{font-size:12px;font-variant-numeric:tabular-nums}
  .lbm-go{font-size:13px;font-weight:800;color:var(--gold);white-space:nowrap}
  .lbm-sk{height:70px;border-radius:14px;background:linear-gradient(90deg,rgba(127,127,127,.1),rgba(127,127,127,.2),rgba(127,127,127,.1));background-size:200% 100%;animation:lbmSk 1.2s linear infinite}
  .lbm.compact{margin:14px 0}
  :root[data-t=paper] .lbm{--gold:#b87400}
  @keyframes lbmIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  @keyframes lbmGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  @keyframes lbmSheen{0%,55%{transform:translateX(-120%)}85%,100%{transform:translateX(120%)}}
  @keyframes lbmSk{to{background-position:-200% 0}}
  @media(max-width:900px){.lbm{grid-template-columns:auto minmax(0,1fr);gap:12px;padding:12px 14px}.lbm-top,.lbm-go{display:none}.lbm-rank{width:54px;height:54px;border-radius:16px}.lbm-rank b{font-size:20px}.lbm-line{font-size:15px}.lbm-sub{font-size:12px}}
  @media(prefers-reduced-motion:reduce){.lbm,.lbm *,.lbm:before{animation:none!important}}`;
  document.head.appendChild(mcss);

  window.lbMini = function (compact) {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();
    const cls = 'lbm' + (compact ? ' compact' : '');
    if (!A) return '<div class="' + cls + '" aria-hidden="true"><div class="lbm-sk" style="grid-column:1/-1"></div></div>';
    if (!client) return '';
    if (!LB.loading && Date.now() - LB.at > 60000) loadBoard();
    if (LB.error) return '';
    if (!LB.at) return '<div class="' + cls + '" aria-hidden="true"><div class="lbm-sk" style="grid-column:1/-1"></div></div>';
    const rows = LB.rows;
    const idx = user ? rows.findIndex(r => r.id === user.id) : -1;
    const meRow = user && LB.meFor === user.id ? (idx >= 0 ? rows[idx] : LB.me) : null;
    const xp = meRow ? Math.max(Number(meRow.xp) || 0, 0) : 0;
    const L = lvl(xp);
    const top = rows.slice(0, 3).map((r, i) => '<span class="lbm-t t' + (i + 1) + '" title="' + esc(r.display_name || 'Learner') + '"><em>' + initials(r.display_name) + '</em><b>' + fmt(r.xp) + '</b></span>').join('');
    let rank, line, sub, pct;
    if (!user) {
      rank = '<small>RANK</small><b>—</b>';
      line = 'Join the leaderboard';
      sub = 'Sign in to earn XP and claim your place.';
      pct = 0;
    } else if (idx >= 0) {
      rank = '<small>RANK</small><b>#' + (idx + 1) + '</b>';
      line = 'You are <em>#' + (idx + 1) + '</em> · ' + fmt(xp) + ' XP';
      if (idx > 0) {
        const ah = rows[idx - 1], gap = Math.max(1, (ah.xp || 0) - xp + 1);
        sub = '⬆ ' + fmt(gap) + ' XP to pass ' + esc(ah.display_name || 'Learner');
        pct = Math.min(100, Math.round(xp / Math.max(1, ah.xp) * 100));
      } else { sub = '👑 You are leading the board'; pct = 100; }
    } else {
      rank = '<small>RANK</small><b>—</b>';
      line = fmt(xp) + ' XP earned';
      sub = 'Keep practising to enter the top 100 · ' + esc(L.name);
      pct = L.pct || 0;
    }
    return '<a class="' + cls + '" href="#leaderboard" aria-label="Open leaderboard"><div class="lbm-rank"><div>' + rank + '</div></div>' +
      '<div class="lbm-main"><span class="lbm-eye">LEADERBOARD</span><b class="lbm-line">' + line + '</b><div class="lbm-bar"><i style="--w:' + pct + '%"></i></div><span class="lbm-sub">' + sub + '</span></div>' +
      '<div class="lbm-top" aria-hidden="true">' + top + '</div><span class="lbm-go">View ↗</span></a>';
  };

  V.leaderboard = function () {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();

    if (client && !LB.loading && Date.now() - LB.at > 20000) loadBoard();

    const rows = LB.rows;
    const myIdx = user ? rows.findIndex(r => r.id === user.id) : -1;
    // Everything below comes from the server row. Local/guest data is never used here.
    const meRow = user && LB.meFor === user.id ? (myIdx >= 0 ? rows[myIdx] : LB.me) : null;
    const myXP = meRow ? Math.max(Number(meRow.xp) || 0, 0) : 0;
    const myName = (meRow && meRow.display_name) ||
      (user && user.user_metadata && user.user_metadata.display_name) ||
      (user && user.email ? String(user.email).split('@')[0] : '') ||
      (user ? 'Learner' : 'Guest');
    const L = lvl(myXP);
    const top = rows.length ? (rows[0].xp || 1) : 1;

    // --- standing card ---
    let rankBlock = '<small>RANK</small><b>—</b>';
    let chips = '';
    if (myIdx >= 0) {
      rankBlock = '<small>RANK</small><b>#' + (myIdx + 1) + '</b>';
      if (myIdx > 0) {
        const ahead = rows[myIdx - 1];
        chips += '<span class="lbx-chip gold">⬆ ' + fmt(Math.max(1, (ahead.xp || 0) - (rows[myIdx].xp || 0) + 1)) + ' XP to pass ' + esc(ahead.display_name || 'Learner') + '</span>';
      } else {
        chips += '<span class="lbx-chip gold">👑 You are leading the board</span>';
      }
    } else if (user) {
      chips += '<span class="lbx-chip">Earn XP to enter the top 100</span>';
    }
    if (user) chips += '<span class="lbx-chip lvl">' + esc(L.name) + '</span>';
    const standingSub = !user ? 'Sign in to claim your place on the board.'
      : rows.length ? 'Out of ' + rows.length + ' ranked learner' + (rows.length > 1 ? 's' : '') + '.'
      : 'Your XP is counted on the server for activity after you signed up.';

    const prog = L.next
      ? '<div class="lbx-prog"><div class="lbx-prog-top"><span>Level progress</span><span>' + fmt(L.next - myXP) + ' XP to next level</span></div><div class="lbx-bar"><i style="width:' + L.pct + '%"></i></div></div>'
      : '<div class="lbx-prog"><div class="lbx-prog-top"><span>Level progress</span><span>Max level reached</span></div><div class="lbx-bar"><i style="width:100%"></i></div></div>';

    const me = '<section class="lbx-me card"><div class="lbx-medal"><div>' + rankBlock + '</div></div>' +
      '<div class="lbx-me-main"><div class="lbx-me-top"><span class="eyebrow">YOUR STANDING</span><h2>' + esc(myName) + '</h2>' +
      '<p class="lbx-sub">' + standingSub + '</p></div>' +
      '<div class="lbx-chips">' + chips + '</div>' + (user ? prog : '') +
      (user ? '' : '<a class="btn pri lbx-cta" href="#profile">Sign in or create an account ↗</a>') + '</div>' +
      '<div class="lbx-xp"><b>' + fmt(myXP) + '</b><small>TOTAL XP</small></div></section>';

    // --- board ---
    let body;
    if (!client) {
      body = '<div class="lbx-list">' + '<div class="lbx-sk"></div>'.repeat(4) + '</div>';
    } else if (LB.error) {
      body = '<div class="lbx-msg err"><div class="ic">!</div><b>Couldn’t load the rankings</b><span>' + esc(LB.error) + '</span></div>';
    } else if (LB.loading && !rows.length) {
      body = '<div class="lbx-list">' + '<div class="lbx-sk"></div>'.repeat(5) + '</div>';
    } else if (!rows.length) {
      body = '<div class="lbx-msg"><div class="ic">♛</div><b>The throne is empty</b><span>No scores yet. Practice and earn XP to be the first on the board.</span></div>';
    } else {
      const rest = rows.slice(3);
      body = (rows.length ? podium(rows, user) : '') +
        '<section class="card lbx-board"><div class="lbx-bh"><div><h3>Full rankings</h3><small>' +
        (LB.at ? 'Updated ' + ago(LB.at) : 'Live') + ' · ranked by earned XP</small></div>' +
        '<button class="lbx-refresh' + (LB.loading ? ' spin' : '') + '" onclick="lbRefresh()"><span>↻</span> Refresh</button></div>' +
        (rest.length ? '<div class="lbx-list">' + rest.map((r, k) => {
          const i = k + 3, mine = user && r.id === user.id;
          return '<div class="lbx-row' + (mine ? ' me' : '') + '" role="button" tabindex="0" onclick="lbOpen(\'' + r.id + '\')" onkeydown="if(event.key===\'Enter\')lbOpen(\'' + r.id + '\')" style="--i:' + k + ';--w:' + Math.max(4, Math.round((r.xp || 0) / top * 100)) + '%">' +
            '<i class="fill"></i><span class="lbx-rk">' + (i + 1) + '</span><span class="av">' + initials(r.display_name) + '</span>' +
            '<span class="lbx-who"><b>' + esc(r.display_name || 'Learner') + (mine ? '<span class="you">YOU</span>' : '') + '</b><small>' + esc([r.institution, lvName(r.xp)].filter(Boolean).join(' · ')) + '</small></span>' +
            '<span class="lbx-pts">' + fmt(r.xp) + ' <small>XP</small></span></div>';
        }).join('') + '</div>' : '<div class="lbx-msg"><span>Everyone ranked so far is on the podium. Keep earning XP to join them.</span></div>') +
        '</section>';
    }
    if (!rows.length || LB.error) body = '<section class="card lbx-board">' + body + '</section>';

    return '<div class="page-heading"><div><span class="eyebrow">COMMUNITY · CONSISTENCY · GROWTH</span><h1>Leaderboard</h1>' +
      '<p class="sub">Top learners ranked by earned XP.</p></div><span class="count-tile"><b>✦</b><small>TOP 100</small></span></div>' +
      '<div class="lbx">' + me + body + '</div>';
  };

  /* ---- Detailed leaderboard block for the Dashboard (v3.12) ---- */
  const hcss = document.createElement('style');
  hcss.textContent = `
  /* v3.24 home leaderboard: headline -> compact standing -> top-5 list (red bordered rows) -> open button */
  .lbh{margin:34px 0 20px;gap:14px;align-items:stretch}
  .lbh-head{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding-top:22px}
  .lbh-head h2{margin:6px 0 3px;font-size:clamp(22px,2.4vw,28px);letter-spacing:-.04em}
  .lbh-head .sub{margin:0}
  .lbh-stack{display:flex;flex-direction:column;gap:12px;width:100%;max-width:880px;margin:0 auto}
  .lbh .lbx-me.lbh-me{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:6px 14px;padding:12px 16px!important;margin:0;border:1px solid rgba(255,200,87,.28)!important;border-radius:16px!important;background:linear-gradient(90deg,rgba(255,200,87,.1),transparent 70%)!important;box-shadow:none!important;overflow:hidden}
  .lbh .lbx-me.lbh-me:before{display:none}
  .lbh .lbx-medal{width:50px;height:50px;border-radius:14px;box-shadow:0 6px 16px rgba(255,170,40,.28)}
  .lbh .lbx-medal small{font-size:.48rem}.lbh .lbx-medal b{font-size:1.15rem}
  .lbh .lbx-me-main{min-width:0}
  .lbh .lbx-me-main .eyebrow{font-size:9px}
  .lbh .lbx-me-main h2{font-size:1.02rem;margin:1px 0 0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px}
  .lbh .lbx-me-main h2 small{font-size:.72rem;font-weight:600;color:var(--tx2);letter-spacing:0}
  .lbh .lbx-chips{margin-top:6px;gap:6px}
  .lbh .lbx-chip{padding:3px 9px;font-size:.68rem}
  .lbh .lbx-prog{max-width:none;margin-top:7px}
  .lbh .lbx-prog-top{font-size:.66rem;margin-bottom:4px}
  .lbh .lbx-bar{height:5px}
  .lbh .lbx-xp{display:flex;flex-direction:column;align-items:flex-end;gap:2px;text-align:right}
  .lbh .lbx-xp b{font-size:1.45rem;display:block}
  .lbh .lbx-xp small{font-size:.6rem}
  .lbh-board{display:flex;flex-direction:column;min-width:0}
  .lbh .lbx-bh{margin:0 2px 8px}
  .lbh .lbx-bh h3{font-size:1rem}
  .lbh .lbx-refresh{padding:5px 11px}
  .lbh .lbx-list{gap:8px}
  .lbh .lbx-row{grid-template-columns:30px 34px minmax(0,1fr) auto;gap:11px;padding:8px 14px;border:1px solid rgba(255,31,45,.55);border-radius:14px;background:rgba(127,127,127,.05);cursor:pointer}
  .lbh .lbx-row:hover{transform:none;border-color:rgba(255,31,45,.9);background:rgba(255,31,45,.08)}
  .lbh .lbx-row.me{border-color:rgba(255,31,45,.7);box-shadow:none;background:linear-gradient(90deg,rgba(255,200,87,.14),rgba(255,200,87,.02))}
  .lbh .lbx-row .av{width:32px;height:32px;font-size:.78rem}
  .lbh .lbx-who b{font-size:.9rem}
  .lbh .lbx-rk.r1{color:var(--gold)}.lbh .lbx-rk.r2{color:var(--silver)}.lbh .lbx-rk.r3{color:var(--bronze)}
  .lbh-foot{display:flex;justify-content:center;margin-top:6px}
  @media(max-width:900px){
   .lbh{margin-top:26px}
   .lbh .lbx-me.lbh-me{grid-template-columns:auto minmax(0,1fr);padding:12px 14px!important}
   .lbh .lbx-xp{grid-column:1/-1;flex-direction:row;align-items:baseline;justify-content:flex-start;gap:8px}
   .lbh-foot .pbtn{width:100%}
  }`;
  document.head.appendChild(hcss);

  window.lbHome = function () {
    const A = auth();
    const client = A && A.getClient && A.getClient();
    const user = A && A.getUser && A.getUser();
    if (!A || !client) return '';
    if (!LB.loading && Date.now() - LB.at > 60000) loadBoard();
    if (LB.error) return '';
    const head = '<div class="lbh-head"><div><span class="eyebrow">COMMUNITY · CONSISTENCY · GROWTH</span><h2>Leaderboard</h2>' +
      '<p class="sub">See where you stand among learners, ranked by XP you earn.</p></div></div>';
    const foot = '<div class="lbh-foot"><a class="pbtn pbtn-main" href="#leaderboard"><span>Open full leaderboard</span><svg class="pb-ar" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 9l6-6M4 3h5v5"/></svg></a></div>';
    if (!LB.at) return '<section class="lbx lbh" aria-hidden="true">' + head + '<div class="lbh-stack"><div class="lbx-sk" style="height:74px"></div><div class="lbx-sk" style="height:230px"></div></div></section>';
    const rows = LB.rows;
    const idx = user ? rows.findIndex(r => r.id === user.id) : -1;
    const meRow = user && LB.meFor === user.id ? (idx >= 0 ? rows[idx] : LB.me) : null;
    const xp = meRow ? Math.max(Number(meRow.xp) || 0, 0) : 0;
    const L = lvl(xp);
    const topXP = rows.length ? (rows[0].xp || 1) : 1;
    const myName = (meRow && meRow.display_name) || (user && user.user_metadata && user.user_metadata.display_name) || (user && user.email ? String(user.email).split('@')[0] : '') || 'Learner';
    let rank = '<small>RANK</small><b>—</b>', chips = '', sub;
    if (!user) {
      sub = 'Sign in to earn XP and claim your place on the board.';
    } else if (idx >= 0) {
      rank = '<small>RANK</small><b>#' + (idx + 1) + '</b>';
      sub = 'Out of ' + rows.length + ' ranked learner' + (rows.length > 1 ? 's' : '') + '.';
      if (idx > 0) {
        const ah = rows[idx - 1];
        chips += '<span class="lbx-chip gold">⬆ ' + fmt(Math.max(1, (ah.xp || 0) - xp + 1)) + ' XP to pass ' + esc(ah.display_name || 'Learner') + '</span>';
      } else chips += '<span class="lbx-chip gold">👑 You are leading the board</span>';
    } else {
      sub = 'Keep practising to enter the top 100.';
      chips += '<span class="lbx-chip">Earn XP to enter the top 100</span>';
    }
    chips += '<span class="lbx-chip">' + esc(L.name) + '</span>';
    const prog = user ? (L.next
      ? '<div class="lbx-prog"><div class="lbx-prog-top"><span>Level progress</span><span>' + fmt(L.next - xp) + ' XP to next level</span></div><div class="lbx-bar"><i style="width:' + L.pct + '%"></i></div></div>'
      : '<div class="lbx-prog"><div class="lbx-prog-top"><span>Level progress</span><span>Max level reached</span></div><div class="lbx-bar"><i style="width:100%"></i></div></div>') : '';
    const me = '<a class="lbx-me lbh-me" href="#leaderboard" style="text-decoration:none;color:inherit"><div class="lbx-medal"><div>' + rank + '</div></div>' +
      '<div class="lbx-me-main"><span class="eyebrow">YOUR STANDING</span><h2>' + esc(user ? myName : 'Join the leaderboard') + ' <small>' + sub + '</small></h2>' +
      '<div class="lbx-chips">' + chips + '</div>' + prog + '</div>' +
      '<div class="lbx-xp"><b>' + fmt(xp) + '</b><small>TOTAL XP</small></div></a>';
    let list;
    if (!rows.length) list = '<div class="lbx-msg"><div class="ic">♛</div><b>The throne is empty</b><span>No scores yet. Earn XP to be the first on the board.</span></div>';
    else list = '<div class="lbx-list">' + rows.slice(0, 5).map((r, i) => {
      const mine = user && r.id === user.id;
      return '<div class="lbx-row' + (mine ? ' me' : '') + '" role="button" tabindex="0" onclick="lbOpen(\'' + r.id + '\')" onkeydown="if(event.key===\'Enter\')lbOpen(\'' + r.id + '\')" style="--w:' + Math.max(4, Math.round((r.xp || 0) / topXP * 100)) + '%">' +
        '<i class="fill"></i><span class="lbx-rk r' + (i + 1) + '">' + (i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span><span class="av"><em>' + initials(r.display_name) + '</em>' + avatar(r) + '</span>' +
        '<span class="lbx-who"><b>' + esc(r.display_name || 'Learner') + (mine ? '<span class="you">YOU</span>' : '') + '</b><small>' + esc([r.institution, lvName(r.xp)].filter(Boolean).join(' · ')) + '</small></span>' +
        '<span class="lbx-pts">' + fmt(r.xp) + ' <small>XP</small></span></div>';
    }).join('') + '</div>';
    const board = '<div class="lbh-board"><div class="lbx-bh"><div><h3>Top learners</h3><small>' + (LB.at ? 'Updated ' + ago(LB.at) : 'Live') + ' · ranked by XP' + (rows.length ? ' · Top ' + Math.min(5, rows.length) + ' of ' + rows.length : '') + '</small></div>' +
      '<button class="lbx-refresh' + (LB.loading ? ' spin' : '') + '" onclick="lbRefresh()" aria-label="Refresh"><span>↻</span> Refresh</button></div>' + list + '</div>';
    return '<section class="lbx lbh">' + head + '<div class="lbh-stack">' + me + board + '</div>' + foot + '</section>';
  };

  // XP reaches the server through the normal account-data save (a database trigger recomputes it),
  // so there is nothing to push from this page.
})();
