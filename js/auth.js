/* Sign in.
   Users are kept in the "Users" tab of the Google Sheet and checked by the Apps Script
   (apps-script/google-sheet-script.gs). The browser only receives a session token:
   - the token is added automatically to every request that goes to the Apps Script
   - the Apps Script refuses reads and saves without a valid token
   - tabs the user may not use are hidden in the sidebar
   Turn it on with AUTH.enabled = true in js/config.js. Steps: docs/login-setup.md */

const Auth = (() => {
  const KEY = 'farmSession';
  const MSG_KEY = 'farmLoginMessage';
  const realFetch = window.fetch.bind(window);
  const enabled = typeof AUTH !== 'undefined' && AUTH.enabled === true;
  const waiting = [];
  // Remember Me: localStorage (stays after closing) or sessionStorage (until the tab closes).
  // Must be declared BEFORE readSession() runs below: readSession() sets it, and a `let` that comes
  // later in the file is not usable yet (the error was swallowed, so every refresh asked for a sign in).
  let remember = true;
  let session = readSession();
  let leaving = false;

  function readSession() {
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        const s = JSON.parse(window[store].getItem(KEY));
        if (s && s.token && s.expires > Date.now()) { remember = store === 'localStorage'; return s; }
      } catch (e) { /* ignore */ }
    }
    return null;
  }
  function saveSession(s) {
    session = s;
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
      if (s) (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
    } catch (e) { /* ignore */ }
  }

  const isScriptUrl = url => Object.values(SHEET_URLS).some(u => u && url.startsWith(u));

  // Adds the token to every request that goes to the Apps Script, and notices "auth" errors
  if (enabled) {
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (!session || !isScriptUrl(url)) return realFetch(input, init);

      const method = (init && init.method) || 'GET';
      if (method === 'POST' && init && typeof init.body === 'string') {
        try {
          const d = JSON.parse(init.body);
          if (!d.token) init = { ...init, body: JSON.stringify({ ...d, token: session.token }) };
        } catch (e) { /* not json */ }
      } else if (method === 'GET') {
        input = url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(session.token);
      }
      return realFetch(input, init).then(res => {
        res.clone().json().then(j => { if (j && j.error === 'auth') expired(); }).catch(() => { /* not json */ });
        return res;
      });
    };
  }

  // ---------- sign in / out ----------
  async function signIn(username, password) {
    const url = SHEET_URLS[AUTH.urlKey];
    if (!url) throw new Error('The Google Sheet link is not set.');
    let json;
    try {
      const res = await realFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'login', username, password })
      });
      json = await res.json();
    } catch (e) {
      throw new Error('Could not reach the server. Please check the internet connection.');
    }
    if (!json.ok) throw new Error(json.error || 'Sign in failed.');
    saveSession({ token: json.token, user: json.user, expires: Date.now() + (json.expiresIn || 21600) * 1000 - 60000 });
  }

  function signOut() {
    const url = SHEET_URLS[AUTH.urlKey];
    if (session && url) {
      realFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'logout', token: session.token }),
        keepalive: true
      }).catch(() => { /* ignore */ });
    }
    saveSession(null);
    location.reload();
  }

  function expired() {
    if (leaving) return;
    leaving = true;
    try { sessionStorage.setItem(MSG_KEY, 'Your session has ended. Please sign in again.'); } catch (e) { /* ignore */ }
    saveSession(null);
    location.reload();
  }

  // ---------- after sign in: user chip + allowed tabs ----------
  function allowed(page) {
    if (page === 'admin') return session.user.role === 'admin'; // the Admin tab is for administrators only
    const t = session.user.tabs;
    return t === '*' || (Array.isArray(t) && t.includes(page));
  }

  function applyUser() {
    // sidebar: hide the tabs this user may not use
    document.querySelectorAll('.menu a').forEach(a => {
      a.style.display = allowed(a.dataset.page) ? '' : 'none';
    });

    // bottom of the sidebar: name + sign out
    const sidebar = document.querySelector('.sidebar');
    if (sidebar && !sidebar.querySelector('.user-chip')) {
      const u = session.user;
      const chip = document.createElement('div');
      chip.className = 'user-chip';
      chip.innerHTML =
        '<div class="user-info">' +
          '<span class="user-avatar"></span>' +
          '<span class="user-meta"><strong class="user-name"></strong></span>' +
        '</div>' +
        '<button type="button" class="logout-btn" title="Logout"><span class="logout-ico"><svg aria-hidden="true"><use href="#i-logout"/></svg></span><span class="logout-text">Logout</span></button>';
      chip.querySelector('.user-avatar').textContent = (u.name || u.username || '?').trim().charAt(0).toUpperCase();
      chip.querySelector('.user-name').textContent = u.name || u.username;
      chip.querySelector('.logout-btn').addEventListener('click', async () => {
        // ask first: only "Yes" signs out
        if (await confirmBox('Are you sure you want to log out?', { yes: 'Yes, log out', no: 'Cancel' })) signOut();
      });
      sidebar.appendChild(chip);
    }

    // when the session time is over
    setTimeout(expired, Math.max(1000, session.expires - Date.now()));
  }

  // ---------- login screen ----------
  function showLogin() {
    document.documentElement.classList.add('auth-locked');

    const overlay = document.createElement('div');
    overlay.className = 'login-overlay';
    overlay.innerHTML = `
      <div class="lg-bar lg-bar-top"></div>
    <div class="lg-bar lg-bar-bottom"><span class="lg-marquee">© 2026 Imo Chicken &amp; Agro (Pvt) Ltd. &nbsp;•&nbsp; MIS Department &nbsp;•&nbsp; All Rights Reserved.</span></div>
    <div class="lg-brand">
        <img class="lg-brand-logo" src="Assets/logo.png" alt="">
        <div class="lg-brand-text">
        <h1><strong>Farm Coordination<br>Department</strong></h1>
          <p>Feed Dispatch &nbsp;•&nbsp; Chicks Distribution &nbsp;•&nbsp; Parents Chicks Placement</p>
        </div>
      </div>
      <form class="login-card" novalidate>
        <svg class="lg-logo" viewBox="0 0 80 64" aria-hidden="true">
          <path d="M8 30 40 8l32 22" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M16 28v24h48V28" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M29 52V36h22v16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M4 58c14-7 28-7 42-2s20 3 30-3" fill="none" stroke="#4caf50" stroke-width="4" stroke-linecap="round"/>
        </svg>
        <h2 class="lg-head">Welcome</h2>
        <p class="lg-sub">Sign in to continue</p>
        <div class="lg-field">
          <svg class="lg-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M3.5 21c0-4.7 3.8-8 8.5-8s8.5 3.3 8.5 8z"/></svg>
          <input id="login-user" type="text" placeholder="Username" aria-label="Username" autocomplete="username" autocapitalize="none" spellcheck="false">
        </div>
        <div class="lg-field lg-pass">
          <svg class="lg-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.2"/><path class="ln" d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
          <input id="login-pass" type="password" placeholder="Password" aria-label="Password" autocomplete="current-password">
          <button type="button" class="pass-toggle" aria-label="Show or hide the password">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>
          </button>
        </div>
        <div class="lg-row">
          <label class="lg-check"><input type="checkbox" id="login-remember"> Remember Me</label>
          <a href="#" class="lg-forgot">Forgot Password?</a>
        </div>
        <p class="login-error" role="alert"></p>
        <button type="submit" class="login-btn"><span class="login-btn-label">Login</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H4"/></svg></button>
        <p class="lg-foot"><span>Farm Coordination Department</span></p>
        <p class="lg-foot2">MIS System</p>
      </form>`;
    document.body.appendChild(overlay);

    const form = overlay.querySelector('form');
    const user = overlay.querySelector('#login-user');
    const pass = overlay.querySelector('#login-pass');
    const err = overlay.querySelector('.login-error');
    const btn = overlay.querySelector('.login-btn');
    const btnLabel = btn.querySelector('.login-btn-label') || btn;

    try {
      const msg = sessionStorage.getItem(MSG_KEY);
      if (msg) { err.textContent = msg; sessionStorage.removeItem(MSG_KEY); }
    } catch (e) { /* ignore */ }

    const toggle = overlay.querySelector('.pass-toggle');
    toggle.addEventListener('click', () => {
      const show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      toggle.classList.toggle('on', show);
    });
    overlay.querySelector('.lg-forgot').addEventListener('click', e => {
      e.preventDefault();
      err.textContent = 'To reset your password, please contact the MIS Department.';
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.textContent = '';
      if (!user.value.trim() || !pass.value) {
        err.textContent = 'Please enter your username and password.';
        (user.value.trim() ? pass : user).focus();
        return;
      }
      btn.disabled = true;
      btnLabel.textContent = 'Signing in…';
      remember = overlay.querySelector('#login-remember').checked;
      try {
        await signIn(user.value.trim(), pass.value);
        pass.value = '';
        overlay.remove();
        // a fresh sign in: administrators (MIS / Admin) always start on the KPI Overview
        if (session.user.role === 'admin') history.replaceState(null, '', '#kpi-overview');
        showWelcomeOnce();
        document.documentElement.classList.remove('auth-locked');
        applyUser();
        waiting.splice(0).forEach(cb => cb());
        showWelcomeOnce();
      } catch (ex) {
        err.textContent = ex.message;
        pass.value = '';
        pass.focus();
      } finally {
        btn.disabled = false;
        btnLabel.textContent = 'Login';
      }
    });

    user.focus();
  }

  // ---------- welcome popup: shown only on the first sign in of each day ----------
  function showWelcomeOnce() {
    const u = session && session.user;
    if (!u) return;
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const key = 'farmWelcomeDay:' + String(u.username || u.name || '').toLowerCase();
    try {
      if (document.querySelector('.welcome-overlay')) return;
      localStorage.setItem(key, today);
    } catch (e) { /* storage blocked: just show it */ }

    const box = document.createElement('div');
    box.className = 'welcome-overlay';
    box.innerHTML =
      '<div class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">' +
        '<div class="welcome-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg></div>' +
        '<h2 id="welcome-title">Welcome!</h2>' +
        '<p>Everything you need to manage your tasks efficiently is right here. Let\u2019s get started.</p>' +
        '<div class="welcome-timer"></div>' +
      '</div>';
    const close = () => {
      box.classList.add('closing');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => box.remove(), 220);
    };
    const onKey = e => { if (e.key === 'Escape' || e.key === 'Enter') close(); };
    box.addEventListener('click', e => { if (e.target === box) close(); });

    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
    setTimeout(close, 2000);

  }

  // ---------- start ----------
  if (enabled) {
    if (session) applyUser();
    else showLogin();
  } else {
    // without the sign in there are no administrators: the Admin tab is not shown
    const adminLink = document.querySelector('.menu a[data-page="admin"]');
    if (adminLink) adminLink.style.display = 'none';
  }

  return {
    enabled,
    user: () => (session ? session.user : null),
    // Runs cb when the app may start (no login needed, or after a successful sign in)
    whenReady(cb) {
      if (!enabled || session) cb();
      else waiting.push(cb);
    },
    // The first page after opening the app: administrators (MIS / Admin) start on the KPI Overview
    landingPage: () => (session && session.user.role === 'admin' ? 'kpi-overview' : null),
    signOut
  };
})();
