/* Admin tab (administrators only)
   Form markup:  pages/admin.html
   Users:        add, edit (name, role, tabs, active), reset password. Sign in log.
   Server:       apps-script/google-sheet-script.gs (adminListUsers, adminSaveUser, adminLoginLog).
                 The server checks that the caller is an administrator, hiding the tab is not the protection. */

window.pages = window.pages || {};
window.pages['admin'] = root => {
  const me = typeof Auth !== 'undefined' ? Auth.user() : null;
  if (!Auth.enabled || !me || me.role !== 'admin') {
    root.innerHTML = '<p class="page-note">The Admin tab is for administrators. Turn the sign in on and sign in as an administrator.</p>';
    return;
  }

  const url = SHEET_URLS[AUTH.urlKey];
  const usersCard = root.querySelector('#adm-users');
  const logCard = root.querySelector('#adm-log');

  // tabs of the sidebar (the Admin tab itself is never given to a user)
  const pageList = [...document.querySelectorAll('.menu a')]
    .filter(a => a.dataset.page !== 'admin')
    .map(a => [a.dataset.page, a.querySelector('.label').textContent]);
  const pageLabel = Object.fromEntries(pageList);

  // Calls the admin part of the Apps Script (the token is added by auth.js)
  async function call(action, extra = {}) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...extra })
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error === 'forbidden' ? 'You are not allowed to do this.' : json.error || 'Failed');
    return json;
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  function fillTable(card, headings, rows, emptyText) {
    const thead = card.querySelector('thead');
    const tbody = card.querySelector('tbody');
    const wrap = card.querySelector('.saved-table-wrap');
    const empty = card.querySelector('.saved-empty');

    thead.innerHTML = '';
    const hr = thead.insertRow();
    headings.forEach(h => hr.appendChild(el('th', h === 'No' ? 'sno' : '', h)));

    tbody.innerHTML = '';
    rows.forEach(cells => {
      const tr = tbody.insertRow();
      cells.forEach((c, i) => {
        const td = tr.insertCell();
        if (c instanceof Node) td.appendChild(c);
        else td.textContent = c;
        if (headings[i] === 'No') td.className = 'sno';
      });
    });

    empty.textContent = emptyText;
    empty.classList.remove('err');
    empty.style.display = rows.length ? 'none' : '';
    wrap.style.display = rows.length ? '' : 'none';
  }

  function showError(card, message) {
    const empty = card.querySelector('.saved-empty');
    empty.textContent = message;
    empty.classList.add('err');
    empty.style.display = '';
    card.querySelector('.saved-table-wrap').style.display = 'none';
  }

  const badge = (text, kind) => el('span', 'badge badge-' + kind, text);

  // ---------- users ----------
  let users = [];

  async function loadUsers() {
    try {
      users = (await call('adminListUsers')).users;
      fillTable(
        usersCard,
        ['No', 'Username', 'Name', 'Role', 'Tabs', 'Status', 'Password', ''],
        users.map((u, i) => {
          const tabsText = u.role === 'admin' || u.tabs === '*'
            ? 'All tabs'
            : u.tabs.split(',').map(t => pageLabel[t.trim()] || t.trim()).join(', ');
          const edit = el('button', 'btn btn-secondary row-btn', 'Edit');
          edit.type = 'button';
          edit.addEventListener('click', () => openUserDialog(u));
          return [
            i + 1, u.username, u.name || '-',
            u.username === 'admin' ? 'HOD' : (u.role === 'admin' ? 'Administrator' : 'Data entry'),
            tabsText,
            badge(u.active ? 'Active' : 'Inactive', u.active ? 'ok' : 'off'),
            badge(u.hasPassword ? 'Set' : 'Not set', u.hasPassword ? 'ok' : 'bad'),
            edit
          ];
        }),
        'No users yet.'
      );
    } catch (err) {
      showError(usersCard, err.message === 'auth' ? 'Your session has ended.' : 'Could not load the users: ' + err.message);
    }
  }

  // ---------- sign in log ----------
  async function loadLog() {
    try {
      const rows = (await call('adminLoginLog', { limit: 100 })).rows;
      fillTable(
        logCard,
        ['No', 'Time', 'Username', 'Result'],
        rows.map((r, i) => [i + 1, r.time, r.username, badge(r.result === 'success' ? 'Success' : 'Failed', r.result === 'success' ? 'ok' : 'bad')]),
        'No sign ins yet.'
      );
    } catch (err) {
      showError(logCard, 'Could not load the log: ' + err.message);
    }
  }

  // ---------- add / edit dialog ----------
  function openUserDialog(user) {
    const isNew = !user;
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-box user-dialog';
    dlg.innerHTML = `
      <form novalidate>
        <h3 class="preview-title"></h3>
        <div class="field">
          <label for="ud-username">Username <span class="req">*</span></label>
          <input id="ud-username" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. nimal">
        </div>
        <div class="field">
          <label for="ud-name">Name</label>
          <input id="ud-name" type="text" autocomplete="off" placeholder="Full name">
        </div>
        <div class="field">
          <label for="ud-role">Role</label>
          <select id="ud-role">
            <option value="input">Data entry</option>
            <option value="admin">Administrator</option>
          </select>
        </div>
        <div class="field tabs-field">
          <label>Tabs this user can use</label>
          <div class="tabs-checks"></div>
          <span class="hint tabs-note"></span>
        </div>
        <label class="check"><input id="ud-active" type="checkbox"> Active (can sign in)</label>
        <div class="field">
          <label for="ud-pass">Password <span class="req pass-req">*</span></label>
          <div class="pass-wrap">
            <input id="ud-pass" type="password" autocomplete="new-password">
            <button type="button" class="pass-toggle" aria-label="Show or hide the password">Show</button>
          </div>
          <span class="hint pass-hint"></span>
        </div>
        <p class="login-error dlg-error" role="alert"></p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-secondary" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-save">Save</button>
        </div>
      </form>`;
    document.body.appendChild(dlg);

    const $ = sel => dlg.querySelector(sel);
    const form = $('form');
    const fUser = $('#ud-username'), fName = $('#ud-name'), fRole = $('#ud-role'), fActive = $('#ud-active'), fPass = $('#ud-pass');
    const checks = $('.tabs-checks');
    const err = $('.dlg-error');

    $('.preview-title').textContent = isNew ? 'Add User' : 'Edit User: ' + user.username;
    fUser.value = isNew ? '' : user.username;
    fUser.readOnly = !isNew;
    fName.value = isNew ? '' : user.name;
    fRole.value = isNew ? 'input' : user.role;
    fActive.checked = isNew ? true : user.active;
    $('.pass-req').style.display = isNew ? '' : 'none';
    $('.pass-hint').textContent = isNew ? 'At least 6 characters.' : 'Leave empty to keep the current password. Typing one resets it.';

    const have = isNew ? [] : (user.tabs === '*' ? pageList.map(p => p[0]) : user.tabs.split(',').map(t => t.trim()));
    pageList.forEach(([key, label]) => {
      const l = el('label', 'check');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = key;
      cb.checked = have.includes(key);
      l.append(cb, ' ' + label);
      checks.appendChild(l);
    });

    function syncRole() {
      const admin = fRole.value === 'admin';
      checks.querySelectorAll('input').forEach(cb => { cb.disabled = admin; });
      $('.tabs-note').textContent = admin ? 'Administrators can use every tab and the Admin tab.' : '';
    }
    fRole.addEventListener('change', syncRole);
    syncRole();

    $('.pass-toggle').addEventListener('click', e => {
      const show = fPass.type === 'password';
      fPass.type = show ? 'text' : 'password';
      e.target.textContent = show ? 'Hide' : 'Show';
    });

    const close = () => { dlg.close(); dlg.remove(); };
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    $('[data-cancel]').addEventListener('click', close);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.textContent = '';
      const username = fUser.value.trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(username)) { err.textContent = 'Username: 3 to 30 characters, only letters, numbers, dot, dash or underscore.'; fUser.focus(); return; }
      if ((isNew || fPass.value) && fPass.value.length < 6) { err.textContent = 'The password must have at least 6 characters.'; fPass.focus(); return; }
      const tabs = [...checks.querySelectorAll('input:checked')].map(cb => cb.value);
      if (fRole.value !== 'admin' && !tabs.length) { err.textContent = 'Select at least one tab for this user.'; return; }

      const btn = $('.btn-save');
      btn.disabled = true;
      try {
        await call('adminSaveUser', {
          isNew,
          user: { username, name: fName.value.trim(), role: fRole.value, tabs, active: fActive.checked, password: fPass.value }
        });
        close();
        showToast(isNew ? 'User added' : 'User saved');
        loadUsers();
        loadLog();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });

    dlg.showModal();
    (isNew ? fUser : fName).focus();
  }

  usersCard.querySelector('.add-user-btn').addEventListener('click', () => openUserDialog(null));
  usersCard.querySelector('.refresh-btn').addEventListener('click', loadUsers);
  logCard.querySelector('.refresh-btn').addEventListener('click', loadLog);

  loadUsers();
  loadLog();
};
