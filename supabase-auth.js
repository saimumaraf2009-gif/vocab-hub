/* VocabHub Supabase Authentication — email/password, confirmation, recovery.
   Supabase Auth identifies the account; private app data is stored by auth.uid in Supabase. */
(function () {
  'use strict';

  const config = window.VOCABHUB_SUPABASE_CONFIG || {};
  let client = null;
  let currentSession = null;
  let currentUser = null;
  let ready = false;
  let pending = false;
  let mode = 'signup';
  let recoveryMode = false;
  let notice = '';
  let noticeType = 'info';
  let initializationError = '';
  let resendEmail = '';
  // Form values kept in memory only (never localStorage) so an error does not wipe a long sign-up form.
  const draft = { displayName: '', email: '', institution: '', classLevel: '', gender: '' };

  function safeStorage() {
    try {
      const probe = '__vh_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    } catch (e) {
      return window.sessionStorage; // private mode fallback
    }
  }

  function friendlyError(error) {
    const m = (error && error.message) || '';
    const c = (error && error.code) || '';
    if (c === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'Incorrect email or password, or no account exists for this email. Check both and try again, or create an account.';
    if (c === 'email_not_confirmed' || /email not confirmed/i.test(m)) return 'Your email is not confirmed yet. Open the confirmation email we sent, or press the resend button below.';
    if (c === 'over_email_send_rate_limit' || /rate limit/i.test(m)) return 'Too many emails were requested. Please wait a few minutes and try again.';
    if (c === 'user_already_exists' || /already registered/i.test(m)) return 'An account with this email already exists. Please sign in instead.';
    if (/database error saving new user/i.test(m)) return 'Account setup failed on the server. Please tell the site owner.';
    return m || 'Something went wrong. Please try again.';
  }

  const escapeHTML = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);

  function appReturnUrl() {
    // Keep the GitHub Pages project path (/vocab-hub/) in the callback URL.
    return window.location.origin + window.location.pathname;
  }

  function setNotice(message, type) {
    notice = message || '';
    noticeType = type || 'info';
  }

  function rerender() {
    if (typeof window.render === 'function') window.render();
  }

  function getDisplayName(user) {
    if (!user) return '';
    return (user.user_metadata && user.user_metadata.display_name) || user.email || 'Account';
  }

  function syncAuthState(session) {
    currentSession = session || null;
    currentUser = currentSession ? currentSession.user : null;
    if (currentUser && currentUser.user_metadata && currentUser.user_metadata.display_name && typeof window.vocabhubSetAccountName === 'function') {
      window.vocabhubSetAccountName(currentUser.user_metadata.display_name);
    }
    if (window.VocabCloud && typeof window.VocabCloud.handleAuthStateChange === 'function') {
      window.VocabCloud.handleAuthStateChange(currentSession);
    }
  }

  async function initialize() {
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      initializationError = 'Supabase client library could not load. Check your internet connection and reload the page.';
      ready = true;
      syncAuthState(null);
      rerender();
      return;
    }
    if (!config.url || !config.publishableKey) {
      initializationError = 'Supabase URL or publishable key is missing from supabase-config.js.';
      ready = true;
      syncAuthState(null);
      rerender();
      return;
    }

    try {
      client = window.supabase.createClient(config.url, config.publishableKey, {
        auth: {
          persistSession: true,
          // localStorage keeps the session across tabs, restarts and PWA launches,
          // so the learner signs in once per device instead of on every visit.
          // Only the auth token is kept here; learning data lives in the cloud account.
          storage: safeStorage(),
          storageKey: 'vocabhub-auth-session',
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce'
        }
      });

      client.auth.onAuthStateChange((event, session) => {
        const previousId = currentUser ? currentUser.id : null;
        syncAuthState(session);
        const sameUser = previousId && currentUser && previousId === currentUser.id;
        // Silent token refreshes / tab-focus re-checks must not redraw the page (it could interrupt a quiz).
        if (sameUser && ['TOKEN_REFRESHED', 'SIGNED_IN', 'INITIAL_SESSION'].includes(event)) return;
        if (event === 'PASSWORD_RECOVERY') {
          recoveryMode = true;
          mode = 'reset';
          setNotice('Choose a new password for your VocabHub account.', 'info');
        }
        if (event === 'SIGNED_OUT') {
          recoveryMode = false;
          mode = 'login';
        }
        // Let Supabase finish its auth callback before VocabHub redraws the page.
        window.setTimeout(rerender, 0);
      });

      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      syncAuthState(result.data.session);
      ready = true;
      rerender();
    } catch (error) {
      initializationError = error && error.message ? error.message : 'Could not initialize Supabase Authentication.';
      ready = true;
      syncAuthState(null);
      rerender();
    }
  }

  function renderPanel() {
    const head = '<div class="vh-auth-head"><div><span class="eyebrow">OPTIONAL ACCOUNT · SECURE SIGN-IN</span><h2>Make VocabHub yours</h2><p class="sub">You can use VocabHub as a guest. Create an account or sign in to keep your profile and sync your progress across every device.</p></div><span class="vh-auth-shield" aria-hidden="true">✦</span></div>';

    if (initializationError) {
      return `<section class="card vh-auth-card">${head}<div class="vh-auth-message error" role="alert">${escapeHTML(initializationError)}</div><p class="vh-auth-footnote">VocabHub needs a working Supabase connection to load your account profile and learning data.</p></section>`;
    }
    if (!ready || !client) {
      return `<section class="card vh-auth-card">${head}<div class="vh-auth-loading" role="status">Connecting securely to Supabase…</div></section>`;
    }

    if (currentUser && !recoveryMode) {
      const confirmed = !!currentUser.email_confirmed_at;
      return `<section class="card vh-auth-card is-connected">${head}
        <div class="vh-auth-connected-row"><span class="vh-auth-avatar">${escapeHTML((getDisplayName(currentUser).trim()[0] || 'V').toUpperCase())}</span><div class="vh-auth-connected-copy"><b>${escapeHTML(getDisplayName(currentUser))}</b><span>${escapeHTML(currentUser.email || '')}</span></div><span class="vh-auth-status">${confirmed ? 'EMAIL VERIFIED' : 'VERIFY EMAIL'}</span></div>
        ${!confirmed ? '<p class="vh-auth-footnote">Check your inbox and verify your email address to secure your account.</p>' : '<p class="vh-auth-footnote">You stay signed in on this device. Your profile and learning data sync automatically to every device where you use this email.</p>'}
        ${notice ? `<div class="vh-auth-message ${escapeHTML(noticeType)}" role="status">${escapeHTML(notice)}</div>` : ''}
        <div class="vh-auth-actions"><button type="button" class="btn" onclick="VocabAuth.logout()" ${pending ? 'disabled' : ''}>Sign out</button></div>
      </section>`;
    }

    // ---------- Premium sign-in / sign-up experience ----------
    const eye = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const dv = key => escapeHTML(draft[key] || '');
    const busy = pending ? 'disabled' : '';
    const field = (name, label, type, ac, extra) => `<label class="vh2-f"><input name="${name}" type="${type}" autocomplete="${ac}" placeholder=" " ${name in draft ? `value="${dv(name)}" oninput="VocabAuth.draft(this)"` : ''} ${extra || ''}><span>${label}</span></label>`;
    const pwField = (name, label, ac, meter) => `<label class="vh2-f vh2-pw"><input name="${name}" type="password" minlength="8" autocomplete="${ac}" placeholder=" " required ${meter ? 'oninput="VocabAuth.strength(this)"' : ''}><span>${label}</span><button type="button" class="vh2-eye" tabindex="-1" aria-label="Show password" onclick="VocabAuth.togglePw(this)">${eye}</button></label>`;
    const submitBtn = (label, wait) => `<button class="vh2-submit" type="submit" ${busy}><span>${pending ? wait : label}</span>${pending ? '<i class="vh2-spin" aria-hidden="true"></i>' : '<em aria-hidden="true">→</em>'}</button>`;
    const msg = notice ? `<div class="vh2-msg ${escapeHTML(noticeType)}" role="${noticeType === 'error' ? 'alert' : 'status'}"><i aria-hidden="true">${noticeType === 'error' ? '!' : noticeType === 'success' ? '✓' : 'i'}</i><span>${escapeHTML(notice)}</span></div>` : '';

    const perks = [
      ['☁', 'Sync on every device', 'XP, learned words and history in one account'],
      ['🏆', 'Join the leaderboard', 'Rank with your name and institution'],
      ['🎯', 'Guest progress kept safe', 'Your earlier progress is added to your account']
    ];
    const brand = `<aside class="vh2-brand" aria-hidden="false">
      <div class="vh2-orbs" aria-hidden="true"><span>ephemeral</span><span>resilient</span><span>eloquent</span><span>tenacious</span><span>lucid</span></div>
      <div class="vh2-brand-top"><img src="assets/logo.png" alt="" onerror="this.remove()"><b>Vocab<span>Hub</span></b></div>
      <h2>Your vocabulary,<br>on <em>every</em> device.</h2>
      <p>One account — your profile, XP and progress, always with you.</p>
      <ul class="vh2-perks">${perks.map(p => `<li><span>${p[0]}</span><div><b>${p[1]}</b><small>${p[2]}</small></div></li>`).join('')}</ul>
    </aside>`;

    let title = '', sub = '', form = '', tabs = '';
    if (recoveryMode) {
      title = 'Set a new password'; sub = 'Choose a strong password of at least 8 characters.';
      form = `<form class="vh2-form" onsubmit="return VocabAuth.submit(event)">
        ${pwField('password', 'New password', 'new-password', true)}
        <div class="vh2-meter" data-level="0"><i></i><i></i><i></i><i></i><small>Use at least 8 characters</small></div>
        ${pwField('confirmPassword', 'Confirm new password', 'new-password', false)}
        ${submitBtn('Save new password', 'Saving…')}
      </form>`;
    } else if (mode === 'recovery') {
      title = 'Reset your password'; sub = 'We will email you a secure reset link.';
      form = `<form class="vh2-form" onsubmit="return VocabAuth.submit(event)">
        ${field('email', 'Email address', 'email', 'email', 'required')}
        ${submitBtn('Send reset link', 'Sending…')}
        <button class="vh2-link" type="button" onclick="VocabAuth.setMode('login')">← Back to sign in</button>
      </form>`;
    } else if (mode === 'login') {
      title = 'Welcome back'; sub = 'Sign in to continue your streak.';
      form = `<form class="vh2-form" onsubmit="return VocabAuth.submit(event)">
        ${field('email', 'Email address', 'email', 'email', 'required')}
        <label class="vh2-f vh2-pw"><input name="password" type="password" autocomplete="current-password" placeholder=" " required><span>Password</span><button type="button" class="vh2-eye" tabindex="-1" aria-label="Show password" onclick="VocabAuth.togglePw(this)">${eye}</button></label>
        ${submitBtn('Sign in', 'Signing in…')}
        <div class="vh2-row"><button class="vh2-link" type="button" onclick="VocabAuth.setMode('recovery')">Forgot password?</button>${resendEmail ? `<button class="vh2-link" type="button" onclick="VocabAuth.resend()" ${busy}>Resend confirmation email</button>` : ''}</div>
      </form>`;
    } else {
      title = 'Create your account'; sub = 'It takes under a minute — tell us a little about yourself.';
      form = `<form class="vh2-form" onsubmit="return VocabAuth.submit(event)">
        ${field('displayName', 'Full name', 'text', 'name', 'maxlength="70" required')}
        <fieldset class="vh2-fs"><legend>I am a…</legend><div class="vh2-gender" role="radiogroup" aria-label="Student gender">
          <label class="vh2-gopt"><input type="radio" name="gender" value="male" required ${draft.gender === 'male' ? 'checked' : ''} onchange="VocabAuth.draft(this)"><span><b>Male</b><small>Student</small></span></label>
          <label class="vh2-gopt"><input type="radio" name="gender" value="female" ${draft.gender === 'female' ? 'checked' : ''} onchange="VocabAuth.draft(this)"><span><b>Female</b><small>Student</small></span></label>
        </div></fieldset>
        <div class="vh2-two">
          ${field('institution', 'School / College', 'text', 'organization', 'maxlength="90" required')}
          ${field('classLevel', 'Class / Level', 'text', 'off', 'maxlength="50" required list="vh2-class-list"')}
        </div>
        <datalist id="vh2-class-list"><option value="Class 6"><option value="Class 7"><option value="Class 8"><option value="Class 9"><option value="Class 10"><option value="SSC Examinee"><option value="HSC 1st Year"><option value="HSC 2nd Year"><option value="HSC Examinee"><option value="Admission Candidate"><option value="University"></datalist>
        ${field('email', 'Email address', 'email', 'email', 'required')}
        <div class="vh2-two">
          ${pwField('password', 'Password', 'new-password', true)}
          ${pwField('confirmPassword', 'Confirm password', 'new-password', false)}
        </div>
        <div class="vh2-meter" data-level="0"><i></i><i></i><i></i><i></i><small>Use at least 8 characters</small></div>
        ${submitBtn('Create account', 'Creating account…')}
        <p class="vh2-fine">Creating an account imports your guest progress. Your name, institution and class appear on the leaderboard; your gender stays private.</p>
      </form>`;
    }
    if (!recoveryMode && mode !== 'recovery') {
      tabs = `<div class="vh2-tabs" data-mode="${mode}" role="tablist" aria-label="Account action">
        <button type="button" role="tab" aria-selected="${mode === 'login'}" class="${mode === 'login' ? 'active' : ''}" onclick="VocabAuth.setMode('login')">Sign in</button>
        <button type="button" role="tab" aria-selected="${mode === 'signup'}" class="${mode === 'signup' ? 'active' : ''}" onclick="VocabAuth.setMode('signup')">Create account</button>
      </div>`;
    }
    return `<section class="card vh2"><div class="vh2-grid">${brand}<div class="vh2-panel">${tabs}<div class="vh2-title"><h3>${title}</h3><p>${sub}</p></div>${form}${msg}</div></div></section>`;
  }

  function setDraft(el) {
    if (el && el.name && Object.prototype.hasOwnProperty.call(draft, el.name)) draft[el.name] = el.value;
  }

  function togglePw(btn) {
    const input = btn && btn.parentElement && btn.parentElement.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.classList.toggle('on', show);
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  }

  function strength(input) {
    const v = String(input.value || '');
    let score = 0;
    if (v.length >= 8) score++;
    if (v.length >= 12) score++;
    if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
    if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v)) score++;
    if (!v.length) score = 0; else if (v.length < 8) score = Math.min(score, 1);
    const meter = input.closest('form') && input.closest('form').querySelector('.vh2-meter');
    if (!meter) return;
    meter.dataset.level = String(score);
    const text = !v.length ? 'Use at least 8 characters' : v.length < 8 ? 'Too short — ' + (8 - v.length) + ' more' : ['Weak', 'Okay', 'Good', 'Strong', 'Excellent'][score];
    meter.querySelector('small').textContent = text;
  }

  async function submit(event) {
    event.preventDefault();
    if (!client || pending) return false;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const email = String(values.email || '').trim().toLowerCase();
    const password = String(values.password || '');
    pending = true;
    setNotice('', 'info');
    rerender();

    try {
      if (recoveryMode) {
        if (password.length < 8) throw new Error('Password must contain at least 8 characters.');
        if (password !== String(values.confirmPassword || '')) throw new Error('The passwords do not match.');
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        recoveryMode = false;
        mode = 'login';
        setNotice('Your password has been updated. You can now sign in with the new password.', 'success');
      } else if (mode === 'recovery') {
        if (!email) throw new Error('Enter the email address linked to your account.');
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: appReturnUrl() });
        if (error) throw error;
        setNotice('If an account exists for this address, a password-reset email has been sent. Check your inbox.', 'success');
      } else if (mode === 'login') {
        if (!email || !password) throw new Error('Enter your email address and password.');
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          resendEmail = (error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message || '')) ? email : '';
          throw error;
        }
        resendEmail = '';
        setNotice('You are signed in successfully.', 'success');
      } else {
        const displayName = String(values.displayName || '').trim();
        const institution = String(values.institution || '').trim();
        const classLevel = String(values.classLevel || '').trim();
        const gender = String(values.gender || '');
        if (!displayName) throw new Error('Enter your full name.');
        if (gender !== 'male' && gender !== 'female') throw new Error('Please select Male or Female.');
        if (!institution) throw new Error('Enter your school or college.');
        if (!classLevel) throw new Error('Enter your class or level.');
        if (password.length < 8) throw new Error('Password must contain at least 8 characters.');
        if (password !== String(values.confirmPassword || '')) throw new Error('The passwords do not match.');
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName, institution: institution.slice(0, 90), class_level: classLevel.slice(0, 50), gender },
            emailRedirectTo: appReturnUrl()
          }
        });
        if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          mode = 'login';
          throw new Error('already registered');
        }
        draft.displayName = draft.institution = draft.classLevel = draft.gender = '';
        if (data.session) {
          setNotice('Your account has been created and you are signed in.', 'success');
        } else {
          setNotice('Registration received. Check your email and click the confirmation link to activate your account.', 'success');
          resendEmail = email;
          mode = 'login';
        }
      }
    } catch (error) {
      setNotice(friendlyError(error), 'error');
    } finally {
      pending = false;
      rerender();
    }
    return false;
  }

  function setMode(nextMode) {
    if (!['login', 'signup', 'recovery'].includes(nextMode)) return;
    recoveryMode = false;
    mode = nextMode;
    setNotice('', 'info');
    rerender();
  }

  async function resend() {
    if (!client || pending || !resendEmail) return;
    pending = true;
    rerender();
    try {
      const { error } = await client.auth.resend({ type: 'signup', email: resendEmail, options: { emailRedirectTo: appReturnUrl() } });
      if (error) throw error;
      setNotice('Confirmation email sent again. Check your inbox and spam folder.', 'success');
    } catch (error) {
      setNotice(friendlyError(error), 'error');
    } finally {
      pending = false;
      rerender();
    }
  }

  async function logout() {
    if (!client || pending) return;
    pending = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      setNotice('You have signed out.', 'success');
      resendEmail = '';
      mode = 'login';
    } catch (error) {
      setNotice(friendlyError(error), 'error');
    } finally {
      pending = false;
      rerender();
    }
  }

  window.VocabAuth = {
    initialize,
    renderPanel,
    submit,
    setMode,
    resend,
    logout,
    draft: setDraft,
    togglePw,
    strength,
    isReady: () => ready,
    isRecovery: () => recoveryMode,
    getUser: () => currentUser,
    getSession: () => currentSession,
    getClient: () => client
  };

  initialize();
})();
