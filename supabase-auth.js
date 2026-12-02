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
    const head = '<div class="vh-auth-head"><div><span class="eyebrow">OPTIONAL ACCOUNT · SECURE SIGN-IN</span><h2>Make VocabHub yours</h2><p class="sub">তুমি guest হিসেবেও VocabHub ব্যবহার করতে পারো। নিজের profile ও সব device-এ progress sync করতে account তৈরি করো বা sign in করো।</p></div><span class="vh-auth-shield" aria-hidden="true">✦</span></div>';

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

    if (recoveryMode) {
      return `<section class="card vh-auth-card">${head}
        <div class="vh-auth-mode-title"><h3>Set a new password</h3><p class="sub">Use at least 8 characters.</p></div>
        <form class="vh-auth-form" onsubmit="return VocabAuth.submit(event)">
          <label>New password<input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label>
          <label>Confirm new password<input name="confirmPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="Re-enter your password"></label>
          <button class="btn pri" type="submit" ${pending ? 'disabled' : ''}>${pending ? 'Saving…' : 'Save new password'}</button>
        </form>
        ${notice ? `<div class="vh-auth-message ${escapeHTML(noticeType)}" role="status">${escapeHTML(notice)}</div>` : ''}
      </section>`;
    }

    const tabs = `<div class="vh-auth-tabs" role="tablist" aria-label="Account action">
      <button type="button" role="tab" aria-selected="${mode === 'login'}" class="${mode === 'login' ? 'active' : ''}" onclick="VocabAuth.setMode('login')">Sign in</button>
      <button type="button" role="tab" aria-selected="${mode === 'signup'}" class="${mode === 'signup' ? 'active' : ''}" onclick="VocabAuth.setMode('signup')">Create account</button>
    </div>`;

    let form = '';
    if (mode === 'recovery') {
      form = `<div class="vh-auth-mode-title"><h3>Reset your password</h3><p class="sub">We will email you a secure password-reset link.</p></div>
        <form class="vh-auth-form" onsubmit="return VocabAuth.submit(event)">
          <label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
          <button class="btn pri" type="submit" ${pending ? 'disabled' : ''}>${pending ? 'Sending…' : 'Send reset link'}</button>
          <button class="btn vh-auth-text-button" type="button" onclick="VocabAuth.setMode('login')">Back to sign in</button>
        </form>`;
    } else if (mode === 'login') {
      form = `<div class="vh-auth-mode-title"><h3>Welcome back</h3><p class="sub">Sign in to your VocabHub account.</p></div>
        <form class="vh-auth-form" onsubmit="return VocabAuth.submit(event)">
          <label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
          <label>Password<input name="password" type="password" autocomplete="current-password" required placeholder="Your password"></label>
          <button class="btn pri" type="submit" ${pending ? 'disabled' : ''}>${pending ? 'Signing in…' : 'Sign in'}</button>
          <button class="btn vh-auth-text-button" type="button" onclick="VocabAuth.setMode('recovery')">Forgot password?</button>
          ${resendEmail ? `<button class="btn" type="button" onclick="VocabAuth.resend()" ${pending ? 'disabled' : ''}>Resend confirmation email</button>` : ''}
        </form>`;
    } else {
      form = `<div class="vh-auth-mode-title"><h3>Create your account</h3><p class="sub">Your profile will be created automatically after registration.</p></div>
        <form class="vh-auth-form" onsubmit="return VocabAuth.submit(event)">
          <label>Display name<input name="displayName" type="text" maxlength="70" autocomplete="name" required placeholder="Your name"></label>
          <label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>
          <label>Password<input name="password" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label>
          <label>Confirm password<input name="confirmPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="Re-enter your password"></label>
          <button class="btn pri" type="submit" ${pending ? 'disabled' : ''}>${pending ? 'Creating account…' : 'Create account'}</button>
        </form>`;
    }

    return `<section class="card vh-auth-card">${head}${tabs}${form}
      ${notice ? `<div class="vh-auth-message ${escapeHTML(noticeType)}" role="status">${escapeHTML(notice)}</div>` : ''}
      <p class="vh-auth-footnote">তোমার guest progress account তৈরি বা sign in করার পর account-এ import হবে। By creating an account, use a valid email address and never share your password.</p>
    </section>`;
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
        if (!displayName) throw new Error('Enter your display name.');
        if (password.length < 8) throw new Error('Password must contain at least 8 characters.');
        if (password !== String(values.confirmPassword || '')) throw new Error('The passwords do not match.');
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: appReturnUrl()
          }
        });
        if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          mode = 'login';
          throw new Error('already registered');
        }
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
    isReady: () => ready,
    isRecovery: () => recoveryMode,
    getUser: () => currentUser,
    getSession: () => currentSession,
    getClient: () => client
  };

  initialize();
})();
