/* VocabHub PWA helper — service worker registration + "Install app" button */
(function () {
  'use strict';

  // ---- service worker -------------------------------------------------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              showToast('New version ready — it will load next time you open the app.');
            }
          });
        });
      }).catch(function () { /* offline install not available */ });
    });
  }

  function showToast(msg) {
    try { if (typeof window.toast === 'function') return window.toast(msg); } catch (e) {}
  }

  // ---- install UI -----------------------------------------------------
  var deferred = null;
  var DISMISS_KEY = 'vocabhub-install-dismissed';

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function dismissedRecently() {
    try {
      var t = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
      return t && Date.now() - t < 7 * 24 * 3600 * 1000;
    } catch (e) { return false; }
  }
  function remember() { try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {} }

  function removeBar() {
    var el = document.getElementById('pwa-install');
    if (el) el.remove();
  }

  function buildBar(html, onInstall) {
    if (document.getElementById('pwa-install') || isStandalone() || dismissedRecently()) return;
    var bar = document.createElement('div');
    bar.id = 'pwa-install';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Install VocabHub');
    bar.innerHTML =
      '<img src="assets/icons/icon-192.png" alt="" width="40" height="40" onerror="this.onerror=null;this.src=\'assets/logo.png\'">' +
      '<div class="pwa-text"><b>Install VocabHub</b><span>' + html + '</span></div>' +
      (onInstall ? '<button type="button" class="pwa-go">Install</button>' : '') +
      '<button type="button" class="pwa-x" aria-label="Dismiss">×</button>';
    document.body.appendChild(bar);
    if (onInstall) bar.querySelector('.pwa-go').addEventListener('click', onInstall);
    bar.querySelector('.pwa-x').addEventListener('click', function () { remember(); removeBar(); });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    setTimeout(function () {
      buildBar('Add it to your home screen — opens full-screen and works offline.', function () {
        if (!deferred) return;
        deferred.prompt();
        deferred.userChoice.then(function () { deferred = null; removeBar(); });
      });
    }, 4000);
  });

  window.addEventListener('appinstalled', function () {
    deferred = null;
    removeBar();
    showToast('VocabHub installed 🎉');
  });

  // iOS Safari has no install prompt — show a short hint instead
  window.addEventListener('load', function () {
    if (isIOS() && !isStandalone() && /safari/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent)) {
      setTimeout(function () {
        buildBar('Add it to your home screen — opens full-screen like an app.', showIOSGuide);
      }, 5000);
    }
  });

  // ---- iOS guide sheet --------------------------------------------------
  // iOS Safari does not allow websites to trigger installation directly (Apple restriction).
  // The "Install" button opens this short guide and can open the Share menu in one tap.
  var shareSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  var plusSvg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>';

  function injectGuideCss() {
    if (document.getElementById('pwa-guide-css')) return;
    var st = document.createElement('style');
    st.id = 'pwa-guide-css';
    st.textContent =
      '#pwa-guide{position:fixed;inset:0;z-index:10000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6)}' +
      '#pwa-guide .pg-card{width:min(440px,100%);box-sizing:border-box;padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));border-radius:20px 20px 0 0;background:#15131f;border:1px solid rgba(167,139,250,.35);color:#f4f3ff;box-shadow:0 -12px 40px rgba(0,0,0,.55)}' +
      '#pwa-guide h3{margin:0 0 4px;font-size:1.05rem}' +
      '#pwa-guide p{margin:0 0 12px;font-size:.8rem;color:#c9c5e6}' +
      '#pwa-guide ol{list-style:none;margin:0 0 14px;padding:0;display:flex;flex-direction:column;gap:10px}' +
      '#pwa-guide li{display:flex;align-items:center;gap:10px;font-size:.88rem}' +
      '#pwa-guide li i{flex:none;width:34px;height:34px;border-radius:10px;background:rgba(167,139,250,.16);display:grid;place-items:center;color:#a78bfa}' +
      '#pwa-guide .pg-row{display:flex;gap:10px}' +
      '#pwa-guide button{flex:1;border:0;border-radius:999px;padding:11px 16px;font:inherit;font-weight:700;font-size:.88rem;cursor:pointer}' +
      '#pwa-guide .pg-share{background:linear-gradient(135deg,#a78bfa,#7c5cf0);color:#fff}' +
      '#pwa-guide .pg-close{background:rgba(255,255,255,.08);color:#d9d6f0}';
    document.head.appendChild(st);
  }

  function closeGuide() {
    var g = document.getElementById('pwa-guide');
    if (g) g.remove();
  }

  function showIOSGuide() {
    if (document.getElementById('pwa-guide')) return;
    injectGuideCss();
    var g = document.createElement('div');
    g.id = 'pwa-guide';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-label', 'Install VocabHub on iPhone');
    g.innerHTML =
      '<div class="pg-card">' +
        '<h3>Install VocabHub</h3>' +
        '<p>iPhone/iPad only lets you add apps from the Share menu. It takes 3 taps:</p>' +
        '<ol>' +
          '<li><i>' + shareSvg + '</i><span>Tap the <b>Share</b> button in Safari</span></li>' +
          '<li><i>' + plusSvg + '</i><span>Choose <b>Add to Home Screen</b></span></li>' +
          '<li><i>✓</i><span>Tap <b>Add</b> — done!</span></li>' +
        '</ol>' +
        '<div class="pg-row">' +
          (navigator.share ? '<button type="button" class="pg-share">Open Share menu</button>' : '') +
          '<button type="button" class="pg-close">Got it</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(g);
    g.addEventListener('click', function (e) { if (e.target === g) closeGuide(); });
    g.querySelector('.pg-close').addEventListener('click', closeGuide);
    var sh = g.querySelector('.pg-share');
    if (sh) sh.addEventListener('click', function () {
      navigator.share({ title: 'VocabHub', url: location.href.split('#')[0] }).catch(function () {});
      closeGuide();
    });
  }

  // allow other code (e.g. a Settings button) to trigger install
  window.vocabhubInstall = function () {
    if (deferred) { deferred.prompt(); return true; }
    if (isIOS() && !isStandalone()) { showIOSGuide(); return true; }
    return false;
  };
})();
