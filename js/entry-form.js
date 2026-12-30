/* Shared logic for every data-entry page (Feed Order Sheet, Purchase Orders ...).

   Each page has:
     pages/<page>.html   the form markup
     pages/<page>.json   settings: sheet tab, required fields, preview labels
     js/<page>.js        (optional) small extras, e.g. auto calculations

   hooks (all optional):
     init(form)           runs once after the form is shown
     onInput(event, form) runs on every input change
     beforeSubmit(form)   runs just before validation
     prepareRows(rows)    (list from the sheet) may reshape the rows and cfg.savedTable.columns; can be async

   Optional "savedTable" in the page json: a small table card next to the form (newest first).
   With "fromSheet": true the rows are read from the Google Sheet tab, otherwise from this browser.

   Optional "lookup" in the page json: when a key field (e.g. Order No) is entered,
   the matching row is read from another Google Sheet tab and the form is filled. */

function setupEntryForm(root, cfg, hooks = {}) {
  const form = root.querySelector('form');
  const status = form?.querySelector('.form-status');
  const sheetUrl = SHEET_URLS[cfg.sheetUrlKey];

  const loadEntries = () => {
    try { return JSON.parse(localStorage.getItem(cfg.storageKey)) || []; } catch (e) { return []; }
  };
  const saveEntries = list => {
    try { localStorage.setItem(cfg.storageKey, JSON.stringify(list)); } catch (e) { /* ignore */ }
  };
  const showStatus = (msg, ok = true) => {
    status.textContent = msg;
    status.className = 'form-status ' + (ok ? 'ok' : 'err');
  };
  const focusFirst = () => form.elements[cfg.focus]?.focus();
  const itemsApi = form && cfg.items ? setupItems(form, cfg) : (hooks.itemsApi || null); // several items per entry

  // Small table of saved entries (next to the form).
  // "fromSheet": true in the json = rows are read from the Google Sheet tab (newest first).
  const tableCard = root.querySelector('.saved-table-card');
  const tableMsg = tableCard?.querySelector('.saved-empty');
  const tableWrap = tableCard?.querySelector('.saved-table-wrap');
  // Feed Actual is a report-only page that reuses this renderer without a form.
  if (!form && tableCard?.classList.contains('list-section')) {
    setupTableExport(root, tableCard.querySelector('table'), cfg.sheetTab || 'farm-report');
  }

  function setTableMessage(text, isError = false) {
    if (!tableCard) return;
    tableMsg.textContent = text;
    tableMsg.classList.toggle('err', isError);
    tableMsg.style.display = '';
    // "alwaysShow" in the json: the table (with its headings) stays on the screen, the message goes under it
    tableWrap.style.display = cfg.savedTable?.alwaysShow ? '' : 'none';
  }

  function drawSavedTable(list) {
    const cols = cfg.savedTable.columns;
    const thead = tableCard.querySelector('thead');
    const tbody = tableCard.querySelector('tbody');

    const fmt = (v, type) => {
      if (type === 'qty') return (v === '' || v == null || Number(v) === 0) ? '' : Number(v).toLocaleString('en-US', AMT);
      if (v === '' || v == null) return '-';
      if (type === 'number') return Number(v).toLocaleString('en-US', AMT);
      if (type === 'money') return Number(v).toLocaleString('en-US', AMT);
      if (type === 'date') {
        return fmtDate(v);
      }
      return v;
    };
    const numeric = t => t === 'number' || t === 'money' || t === 'qty';

    const serial = cfg.savedTable.serial; // serial no column at the start
    // "align" in savedTable: { "no": "center", "orderNo": "center", "*": "left" } = text alignment of the
    // headings, cells and total of a column ("no" = the serial No column, "*" = every other column)
    const alignOf = key => (cfg.savedTable.align ? (cfg.savedTable.align[key] ?? cfg.savedTable.align['*']) : undefined);
    const setAlign = (el, key) => { const a = alignOf(key); if (a) el.style.textAlign = a; };

    // Edit button on every row that came from the sheet (the page has a form, so it is an entry page)
    const canEdit = !!form && !!cfg.savedTable.fromSheet && !!sheetUrl && cfg.savedTable.editable !== false && list.some(r => r._row);
    thead.innerHTML = '';
    // "groupBar": { label: 'Bags', from: 7, count: 8 } = a small bar above `count` columns (starting at column `from`) with the label on it
    const gb = cfg.savedTable.groupBar;
    if (gb && gb.count > 0) {
      const gr = thead.insertRow();
      gr.className = 'group-bar-row';
      const blank = n => { if (n > 0) { const c = document.createElement('th'); c.colSpan = n; c.className = 'group-bar-blank'; gr.appendChild(c); } };
      blank(gb.from + (cfg.savedTable.serial ? 1 : 0));
      const bar = document.createElement('th');
      bar.colSpan = gb.count;
      bar.className = 'group-bar';
      bar.textContent = gb.label;
      gr.appendChild(bar);
      blank(cols.length - gb.from - gb.count);
    }
    const hr = thead.insertRow();
    if (serial) {
      const th = document.createElement('th');
      th.textContent = 'No';
      th.className = 'sno';
      setAlign(th, 'no');
      if (cfg.savedTable.headColor) { th.style.background = cfg.savedTable.headColor; th.style.color = '#fff'; }
      hr.appendChild(th);
    }
    cols.forEach(([key, label, type, , color]) => {
      const th = document.createElement('th');
      th.textContent = label;
      setAlign(th, key);
      if (numeric(type)) th.className = 'num';
      // optional 5th value of a column = heading colour (e.g. the item codes of Feed Actual Distri.)
      // "headColor" in savedTable = colour of the headings that have no colour of their own
      const bg = color || cfg.savedTable.headColor;
      if (bg) { th.style.background = bg; th.style.color = color ? '#111' : '#fff'; }
      hr.appendChild(th);
    });
    if (canEdit) {
      const th = document.createElement('th');
      th.textContent = 'Edit';
      th.className = 'edit-col';
      if (cfg.savedTable.headColor) { th.style.background = cfg.savedTable.headColor; th.style.color = '#fff'; }
      hr.appendChild(th);
    }

    // Rows of the same order (same key + same date) are grouped. With "merge" in the json the common
    // cells (No, Order No, Date, Farm ...) are shown once for the whole group (rowspan).
    const mg = cfg.savedTable.merge; // { by: 'orderNo', columns: [...] }
    const mergeKeys = mg ? mg.columns : [];
    const dateField = cfg.savedTable.monthField;
    const groupKey = e => (mg ? `${String(e[mg.by] ?? '').trim()}|${String(e[dateField] ?? '').slice(0, 10)}` : null);
    const groups = [];
    list.forEach((entry, i) => {
      const key = groupKey(entry);
      const prev = groups[groups.length - 1];
      if (mg && prev && prev.key === key && !key.startsWith('|')) prev.count++;
      else groups.push({ start: i, count: 1, key });
    });
    tableCard.querySelector('table').classList.toggle('merged', !!mg);
    tableCard.querySelector('table').classList.toggle('wrap-cells', !!cfg.savedTable.wrapCells);
    tableCard.querySelector('table').classList.toggle('no-vlines', !!cfg.savedTable.noVerticalLines); // no vertical lines at all

    tbody.innerHTML = '';
    groups.forEach((g, gi) => {
      for (let n = 0; n < g.count; n++) {
        const entry = list[g.start + n];
        const first = n === 0;
        const tr = tbody.insertRow();
        tr.classList.add(gi % 2 ? 'grp-odd' : 'grp-even');
        if (n === g.count - 1) tr.classList.add('grp-last');

        if (serial && first) {
          const sn = tr.insertCell();
          sn.textContent = gi + 1;
          sn.className = 'sno';
          setAlign(sn, 'no');
          sn.rowSpan = g.count;
        }
        cols.forEach(([key, , type]) => {
          const merged = mergeKeys.includes(key);
          if (merged && !first) return; // already shown by the first row of the group
          const td = tr.insertCell();
          setAlign(td, key);
          let text = fmt(entry[key], type);
          // "wrapCells": a cell with several entries ("Cage 07-50000, Cage 08-30000") shows one entry per line
          if (cfg.savedTable.wrapCells && type === 'text') text = String(text).replace(/,\s*/g, '\n');
          td.textContent = text;
          if (numeric(type)) td.className = 'num';
          if (merged) { td.rowSpan = g.count; td.classList.add('merged-cell'); }
        });
        if (canEdit) {
          const td = tr.insertCell();
          td.className = 'edit-cell';
          if (entry._row) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'row-edit-btn';
            btn.title = 'Edit this entry';
            btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
            const group = list.slice(g.start, g.start + g.count);
            btn.addEventListener('click', () => editRecord(entry, group, mergeKeys));
            td.appendChild(btn);
          }
        }
      }
    });

    // Total row: columns marked with a 4th value `true` in the json are summed
    const table = tableCard.querySelector('table');
    table.tFoot?.remove();
    if (cols.some(c => c[3]) && list.length) {
      const fr = table.createTFoot().insertRow();
      if (serial) { const sc = fr.insertCell(); sc.className = 'sno'; setAlign(sc, 'no'); }
      cols.forEach(([key, , type, sum], i) => {
        const td = fr.insertCell();
        setAlign(td, key);
        if (sum) {
          const total = list.reduce((s, r) => s + (parseFloat(String(r[key]).replace(/,/g, '')) || 0), 0);
          td.textContent = fmt(total, type);
        } else {
          td.textContent = i === 0 ? `Total (${list.length})` : '';
        }
        if (numeric(type)) td.className = 'num';
      });
      if (canEdit) fr.insertCell();
    }

    if (!list.length) { setTableMessage(emptyText()); return; }
    tableMsg.style.display = 'none';
    tableWrap.style.display = '';
  }

  // ---------- Edit a saved entry: a pop-up with every column of the row; Update writes the changes back to the sheet ----------
  // Columns shared by a group of rows (merged cells, e.g. Order No / Date / Farm) change on every row of that group.
  // "noEdit": ["total"] in savedTable keeps a column out of the editor.
  function editRecord(entry, group, mergeKeys) {
    const cols = cfg.savedTable.columns.filter(c => !(cfg.savedTable.noEdit || []).includes(c[0]));
    const numericType = ty => ty === 'number' || ty === 'money' || ty === 'qty';
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-box edit-box';
    dlg.innerHTML = '<h3 class="preview-title">Edit entry</h3><div class="edit-grid"></div>' +
      '<p class="edit-note"></p>' +
      '<div class="confirm-actions"><button type="button" class="btn btn-secondary" data-ans="no">Cancel</button><button type="button" class="btn btn-save" data-ans="yes">Update</button></div>';
    const grid = dlg.querySelector('.edit-grid');
    const inputs = {};
    cols.forEach(([key, label, type]) => {
      const wrap = document.createElement('label');
      wrap.className = 'edit-field';
      const span = document.createElement('span');
      span.textContent = label;
      const inp = document.createElement('input');
      inp.type = type === 'date' ? 'date' : numericType(type) ? 'number' : 'text';
      if (numericType(type)) inp.step = 'any';
      const raw = entry[key];
      inp.value = raw === '' || raw == null ? '' : (type === 'date' ? String(raw).slice(0, 10) : String(raw));
      inp.dataset.original = inp.value;
      inputs[key] = inp;
      wrap.append(span, inp);
      grid.appendChild(wrap);
    });
    // The calculated column (e.g. Amount) follows the values it is made from, as in the entry form
    const mul = cfg.items?.multiply;
    if (mul && inputs[mul.a] && inputs[mul.to]) {
      inputs[mul.to].readOnly = true;
      let tick = null;
      const update = () => { inputs[mul.to].value = multiplyValue(mul, inputs[mul.a].value, inputs[mul.b]?.value, tick?.checked); };
      if (mul.extraRate) {
        const label = document.createElement('label');
        label.className = 'extra-tick';
        tick = document.createElement('input');
        tick.type = 'checkbox';
        // the sheet has no column for the tick: it was ticked if the saved value includes the extra
        const withExtra = multiplyValue(mul, inputs[mul.a].value, inputs[mul.b]?.value, true);
        tick.checked = withExtra !== '' && Math.abs(Number(withExtra) - Number(inputs[mul.to].value)) < 0.01;
        tick.addEventListener('change', update);
        label.append(tick, `Add ${Math.round(mul.extraRate * 100)}% to ${cols.find(c => c[0] === mul.to)[1]}`);
        grid.appendChild(label);
      }
      [inputs[mul.a], inputs[mul.b]].filter(Boolean).forEach(inp => inp.addEventListener('input', update));
    }
    const shared = cols.filter(c => mergeKeys.includes(c[0])).map(c => c[1]);
    const note = dlg.querySelector('.edit-note');
    if (group.length > 1 && shared.length) note.textContent = shared.join(', ') + ' are shared by ' + group.length + ' rows: a change there is saved on all of them.';
    else note.style.display = 'none';
    document.body.appendChild(dlg);

    const close = () => { dlg.close(); dlg.remove(); };
    let busy = false;
    dlg.addEventListener('click', async e => {
      const b = e.target.closest('[data-ans]');
      if (e.target === dlg || (b && b.dataset.ans === 'no')) { if (!busy) close(); return; }
      if (!b || busy) return;
      // what changed
      const changed = {};
      cols.forEach(([key, , type]) => {
        const v = inputs[key].value.trim();
        if (v === inputs[key].dataset.original) return;
        changed[key] = numericType(type) && v !== '' ? Number(v) : v;
      });
      const notPositive = cols.filter(([key]) => (cfg.items?.positive || []).includes(key) && key in changed && !(Number(changed[key]) > 0));
      if (notPositive.length) { showToast(notPositive.map(c => c[1]).join(', ') + ' must be more than 0.', 'error', 5000); return; }
      if (!Object.keys(changed).length) { close(); showToast('Nothing was changed.', 'warning'); return; }
      busy = true;
      b.disabled = true;
      try {
        // the row that was clicked gets every change; the other rows of its group only get the shared columns
        for (const target of group) {
          const values = target === entry ? changed : Object.fromEntries(Object.entries(changed).filter(([k]) => mergeKeys.includes(k)));
          if (!Object.keys(values).length || !target._row) continue;
          const res = await fetch(sheetUrl, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'updateRow', sheet: cfg.sheetTab, row: target._row, values })
          });
          const reply = await res.json();
          if (!reply.ok) {
            if (reply.error === 'auth') { close(); return; }
            throw new Error(reply.error === 'forbidden' ? 'You do not have permission to edit here.' : reply.error === 'unknown action' ? 'The Apps Script needs updating (edit support).' : reply.error);
          }
          Object.assign(target, values);
        }
        close();
        showToast('Updated successfully');
        drawFiltered();
        setTimeout(refreshSavedTable, 2500);
      } catch (err) {
        busy = false;
        b.disabled = false;
        showToast('Not updated: ' + (err.message || 'sending failed'), 'error', 5000);
      }
    });
    dlg.addEventListener('cancel', e => { e.preventDefault(); if (!busy) close(); });
    dlg.showModal();
    const first = grid.querySelector('input');
    if (first) first.focus();
  }

  // Month filter (input type="month" in the table card) on the date column given in the json
  const monthInput = tableCard?.querySelector('.month-filter');
  // Optional week filter (select.week-filter): weeks run Monday to Sunday and belong to the chosen month.
  // Choosing a week shows exactly that Monday-Sunday range.
  const weekSelect = tableCard?.querySelector('.week-filter');
  let tableRows = [];
  const emptyText = () => {
    if (weekSelect && weekSelect.value) return cfg.savedTable.emptyWeek || 'Nothing found in this week.';
    if (monthInput && monthInput.value) return cfg.savedTable.emptyMonth || 'Nothing found in this month.';
    return cfg.savedTable.empty || 'Nothing saved yet.';
  };

  // Rows in date order. "dateOrder": "asc" (oldest first, default) or "desc" (newest first) in the json.
  // Same date: keeps the order of the sheet (or the reverse for "desc"). Rows without a date go last.
  function sortRows(rows) {
    const field = cfg.savedTable.monthField;
    const dir = cfg.savedTable.dateOrder === 'desc' ? -1 : 1;
    if (!field) return rows.slice().reverse();
    // With "merge", rows of the same order and date stay together (grouped at the first row of the order)
    const mg = cfg.savedTable.merge;
    const first = {};
    const keyOf = (r, d) => (mg ? `${String(r[mg.by] ?? '').trim()}|${d}` : '');
    return rows
      .map((r, i) => {
        const d = String(r[field] || '').slice(0, 10);
        const k = keyOf(r, d);
        if (mg && first[k] === undefined) first[k] = i;
        return { r, i, d, g: mg ? first[k] : i };
      })
      .sort((a, b) => {
        if (a.d !== b.d) {
          if (!a.d) return 1;
          if (!b.d) return -1;
          return a.d < b.d ? -dir : dir;
        }
        return (a.g - b.g) * dir || (a.i - b.i) * dir;
      })
      .map(x => x.r);
  }

  const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shortDay = d => fmtDate(isoDate(d));

  function buildWeekOptions() {
    if (!weekSelect) return;
    weekSelect.innerHTML = '';
    weekSelect.add(new Option('All weeks', ''));
    const month = monthInput ? monthInput.value : '';
    weekSelect.disabled = !month;
    if (!month) return;
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const last = new Date(y, m, 0);
    const mon = new Date(first);
    mon.setDate(first.getDate() - ((first.getDay() + 6) % 7)); // back to Monday
    for (let n = 1; mon <= last; n++, mon.setDate(mon.getDate() + 7)) {
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      weekSelect.add(new Option(`Week ${n}`, `${isoDate(mon)}|${isoDate(sun)}`));
    }
  }

  function drawFiltered() {
    const field = cfg.savedTable.monthField;
    const month = monthInput ? monthInput.value : '';
    let list = tableRows;
    if (weekSelect && weekSelect.value && field) {
      const [from, to] = weekSelect.value.split('|'); // ISO dates compare correctly as text
      list = tableRows.filter(r => { const v = String(r[field] || '').slice(0, 10); return v >= from && v <= to; });
    } else if (month && field) {
      list = tableRows.filter(r => String(r[field] || '').startsWith(month));
    }
    // "cumulative" in savedTable: [{ key, from }] = running total of the `from` column, down the rows shown
    (cfg.savedTable.cumulative || []).forEach(({ key, from }) => {
      let run = 0;
      list = list.map(r => ({ ...r, [key]: (run += parseFloat(String(r[from]).replace(/,/g, '')) || 0) }));
    });
    drawSavedTable(list);
  }
  if (monthInput) {
    const d = new Date();
    // "defaultMonth": "all" in the json = the table starts with every month (forecasts are often not in this month)
    monthInput.value = cfg.savedTable.defaultMonth === 'all'
      ? ''
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    buildWeekOptions();
    monthInput.addEventListener('change', () => {
      buildWeekOptions();
      if (tableRows.length || cfg.savedTable.fromSheet) drawFiltered();
    });
    weekSelect?.addEventListener('change', drawFiltered);
    tableCard.querySelector('.all-months-btn')?.addEventListener('click', () => {
      monthInput.value = '';
      buildWeekOptions();
      drawFiltered();
    });
  }

  let tableToken = 0;
  async function refreshSavedTable() {
    if (!tableCard || !cfg.savedTable) return;
    if (!cfg.savedTable.fromSheet) { tableRows = sortRows(loadEntries()); drawFiltered(); return; }

    const token = ++tableToken;
    // "alwaysShow": draw the headings at once, before the data arrives
    if (cfg.savedTable.alwaysShow) {
      drawSavedTable([]);
      setTableMessage('Loading…');
      if (hooks.prepareRows) {
        try { await hooks.prepareRows([]); } catch (e) { /* the headings stay as they are */ }
        if (token !== tableToken) return;
        drawSavedTable([]);
        setTableMessage('Loading…');
      }
    }
    if (!sheetUrl) { setTableMessage('Google Sheet is not connected yet.', true); return; }
    setTableMessage('Loading…');
    try {
      const res = await fetch(`${sheetUrl}?sheet=${encodeURIComponent(cfg.sheetTab)}&all=1`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'load failed');
      let rows = json.rows;
      if (hooks.prepareRows) rows = await hooks.prepareRows(rows);
      if (token !== tableToken) return;
      tableRows = sortRows(rows);
      drawFiltered();
    } catch (err) {
      if (token !== tableToken) return;
      setTableMessage('Could not load from Google Sheet. Please check the Apps Script setup.', true);
    }
  }
  tableCard?.querySelector('.refresh-btn')?.addEventListener('click', refreshSavedTable);
  // (the Month filter and the All button are set up above)
  refreshSavedTable();

  // A page with no <form> only shows the list (e.g. Feed Actual Distri.)
  if (!form) return;

  if (hooks.init) hooks.init(form, itemsApi);

  form.addEventListener('input', e => {
    e.target.classList.remove('invalid');
    if (hooks.onInput) hooks.onInput(e, form);
  });

  // One save at a time: a double click (or Enter and a click) must not save the same entry twice
  let saving = false;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (saving) return;
    saving = true;
    const saveBtn = form.querySelector('[type="submit"]');
    const saveLabel = saveBtn ? saveBtn.textContent : '';
    if (saveBtn) saveBtn.disabled = true;
    // while the entry is really being sent: grey button saying "Saving..."
    let savingToast = null;
    const showSaving = () => {
      if (saveBtn) { saveBtn.textContent = 'Saving...'; saveBtn.classList.add('is-saving'); }
      savingToast = showToast('Saving...', 'info', 60000);   // pop-up like "Saved successfully", closed when the save ends
    };
    try {
      await handleSubmit(showSaving);
    } finally {
      if (savingToast) savingToast.hide();
      saving = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = saveLabel; saveBtn.classList.remove('is-saving'); }
    }
  });

  async function handleSubmit(showSaving = () => {}) {
    if (hooks.beforeSubmit) hooks.beforeSubmit(form);

    const data = Object.fromEntries(new FormData(form).entries());
    Object.keys(data).forEach(k => { data[k] = String(data[k]).trim(); });

    let firstBad = null;
    cfg.required.forEach(k => {
      const el = form.elements[k];
      const bad = !data[k];
      el.classList.toggle('invalid', bad);
      if (bad && !firstBad) firstBad = el;
    });

    // Pages with several items per entry (rows of items under the order details)
    let items = [];
    let itemProblem = '';
    if (itemsApi) {
      const res = itemsApi.collect();
      items = res.items;
      itemProblem = res.message || '';
      if (!firstBad && res.firstBad) firstBad = res.firstBad;
    }
    if (firstBad) {
      showStatus(itemProblem || 'Please fill the required fields (*).', false);
      firstBad.focus();
      return;
    }
    // extra check of a page (returns a message when something is wrong)
    if (hooks.validate) {
      const problem = hooks.validate(form);
      if (problem) { showStatus(problem, false); return; }
    }

    // Preview before saving (turn off with "preview": false in the page json)
    if (cfg.preview !== false) {
      const pairs = cfg.fields.map(([k, label]) => [label, data[k]]);
      // one line per item: "2924RS - Item name · Bag Qty 40 · Unit Price 900 ..." (labels: "items.labels" in the json)
      const itemLabels = (cfg.items && cfg.items.labels) || {};
      const labelOf = k => itemLabels[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
      items.forEach((it, i) => {
        const head = [it.itemCode, it.itemName].filter(Boolean).join(' - ');
        const rest = Object.entries(it)
          .filter(([k, v]) => k !== 'itemCode' && k !== 'itemName' && v !== '' && v != null)
          .map(([k, v]) => `${labelOf(k)} ${v}`);
        pairs.push([`Item ${i + 1}`, [head, ...rest].filter(Boolean).join(' · ')]);
      });
      const ok = await previewBox('Review before saving', pairs);
      if (!ok) return;
    }

    const list = loadEntries();
    const entry = { ...data, ...(itemsApi ? { items } : {}), savedAt: new Date().toISOString() };
    list.push(entry);
    saveEntries(list);

    showSaving();
    status.textContent = ''; // results are shown as a pop-up (toast), not as text under the form
    if (sheetUrl) {
      // Safety check: an old Apps Script would put this row into the wrong tab, so make sure
      // the deployed script knows this tab before sending.
      if (cfg.requireTabSupport) {
        let supported = false;
        let reached = false;
        try {
          const res = await fetch(`${sheetUrl}?ping=1`);
          const json = await res.json();
          reached = true;
          supported = json.ok && json.tabs.includes(cfg.sheetTab) && (!itemsApi || json.multiItem === true);
        } catch (err) { /* treated as not supported */ }
        if (!supported) {
          // the form is not cleared, so Save can be pressed again
          showToast(reached ? 'Not sent to Google Sheet. The Apps Script needs updating.'
            : 'Not sent to Google Sheet. Please check the internet connection and save again.', 'error', 5000);
          return;
        }
      }
      try {
        // With the sign in on, the answer of the server is read (it can refuse: no permission / session over)
        const signInOn = typeof AUTH !== 'undefined' && AUTH.enabled === true;
        const res = await fetch(sheetUrl, {
          method: 'POST',
          mode: signInOn ? 'cors' : 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ sheet: cfg.sheetTab, ...data, ...(itemsApi ? { items } : {}) })
        });
        if (signInOn) {
          const reply = await res.json();
          if (!reply.ok) {
            if (reply.error === 'auth') return; // the sign in screen opens by itself
            showToast(reply.error === 'forbidden' ? 'You do not have permission to save here.' : 'Not saved: ' + reply.error, 'error', 5000);
            return;
          }
        }
        setTimeout(refreshSavedTable, 2500); // give the sheet a moment, then re-read it
      } catch (err) {
        showToast('Sending to Google Sheet failed.', 'error', 5000);
        return;
      }
    }
    if (!cfg.savedTable?.fromSheet) refreshSavedTable();
    showToast('Saved successfully');

    // Only some items of the order were ticked: the order stays on the screen with the other items
    if (itemsApi?.keepUnpicked?.()) {
      (cfg.items.clearAfterPartSave || []).forEach(k => { const el = form.elements[k]; el.value = el.defaultValue; });
      const lookupHint = form.querySelector('.lookup-hint');
      if (lookupHint) lookupHint.textContent = '';
      form.elements[cfg.items.clearAfterPartSave?.[0] || cfg.focus]?.focus();
      return;
    }
    form.reset();
    focusFirst();
  }

  form.querySelector('.clear-btn').addEventListener('click', async () => {
    if (!await confirmBox('Are you sure you want to clear this?')) return;
    form.reset();
    form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    status.textContent = '';
    focusFirst();
  });

  if (cfg.itemMaster && !cfg.items) setupItemMaster(form, cfg.itemMaster);
  if (cfg.lookup) setupLookup(form, cfg.lookup, itemsApi, hooks);

  focusFirst();
}

// The calculated cell of a row ("multiply" in the page json), from the two values typed (b is not used with a factor)
function multiplyValue(mul, aText, bText, addExtra = false) {
  const a = parseFloat(aText);
  // "factor" = multiply by a fixed number instead of another column (e.g. Tonnage = Bag Qty x 50 kg / 1000)
  if (mul.factor !== undefined) return isNaN(a) ? '' : String(Number((a * mul.factor).toFixed(mul.digits ?? 3)));
  const b = parseFloat(bText);
  // "extraRate" (e.g. 0.18) is added on top when its tick box is ticked
  return (isNaN(a) || isNaN(b)) ? '' : (a * b * (addExtra ? 1 + mul.extraRate : 1)).toFixed(2);
}

// The rows of an order that are not yet in the "excludeUsed" tab. With "matchBy" (e.g. ["itemCode", "itemName"],
// the first one that has a value) it is checked item by item; without it, one saved row uses up the whole order.
// "alsoBy" (e.g. ["bagQty", "deliveryDate"]) tells apart rows of the same item: the closest match is taken first.
function unusedRows(orderRows, usedRows, matchBy, alsoBy = []) {
  if (!usedRows.length) return orderRows;
  if (!matchBy || usedRows.length >= orderRows.length) return [];
  const keyOf = r => String(matchBy.map(k => String(r[k] ?? '').trim()).find(Boolean) || '').toLowerCase();
  const valueOf = v => (v !== '' && !isNaN(v) ? Number(v) : String(v ?? '').slice(0, 10));
  const left = orderRows.slice();
  let unmatched = usedRows;
  // first all of "alsoBy", then fewer (a saved row without a date, a changed quantity), at last the item alone
  for (let n = alsoBy.length; n >= 0; n--) {
    const fullKeyOf = r => [keyOf(r), ...alsoBy.slice(0, n).map(k => valueOf(r[k]))].join('|');
    unmatched = unmatched.filter(u => {
      const i = left.findIndex(r => fullKeyOf(r) === fullKeyOf(u));
      if (i !== -1) left.splice(i, 1);
      return i === -1;
    });
  }
  return left;
}

// Set a value; for a dropdown, add the option first if the list does not have it yet.
function setFieldValue(el, value) {
  value = String(value);
  if (el.tagName === 'SELECT' && value && ![...el.options].some(o => o.value === value)) {
    el.add(new Option(value, value));
  }
  el.value = value;
}

// Item Code dropdown: loads the codes from a "Master Items" tab (A = code, B = name).
// Choosing a code fills the Item Name box.
function setupItemMaster(form, im) {
  const select = form.elements[im.codeField];
  const nameEl = form.elements[im.nameField];
  const hint = document.createElement('span');
  hint.className = 'hint lookup-hint';
  select.closest('.field').appendChild(hint);
  const names = {};

  const url = SHEET_URLS[im.sheetUrlKey];
  if (!url) { hint.textContent = 'Google Sheet is not connected yet.'; hint.classList.add('err'); return; }

  select.options[0].textContent = 'Loading items…';
  fetch(`${url}?sheet=${encodeURIComponent(im.sheetTab)}&all=1`)
    .then(r => r.json())
    .then(json => {
      if (!json.ok) throw new Error(json.error || 'load failed');
      json.rows.forEach(r => {
        const code = String(r[im.codeField]).trim();
        if (!code || names[code] !== undefined) return;
        names[code] = r[im.nameField];
        select.add(new Option(code, code));
      });
      select.options[0].textContent = 'Select item code';
    })
    .catch(() => {
      select.options[0].textContent = 'Select item code';
      hint.textContent = 'Could not load items from Google Sheet. Please check the Apps Script setup.';
      hint.classList.add('err');
    });

  select.addEventListener('change', () => {
    nameEl.value = names[select.value] ?? (select.value ? nameEl.value : '');
    nameEl.classList.remove('invalid');
    nameEl.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

// Fill the form from rows of other Google Sheet tabs, using a key field such as Order No.
// Page json "lookup" is either one tab (sheetTab + fill) or several tabs ("sources": [...]).
// With several tabs the first one decides the item (the user picks if the order has many items),
// the next ones are matched to it ("matchBy", e.g. itemCode).
function setupLookup(form, lk, itemsApi, hooks = {}) {
  const keyLabel = lk.keyLabel || 'Order No';
  // "toItems": all items of the order are loaded as item rows (instead of choosing one item)
  // Each source can have "fill" (order level fields of the form) and "items" (columns of the item rows).
  const sources = lk.sources || [
    { sheetTab: lk.sheetTab, sheetUrlKey: lk.sheetUrlKey, fill: lk.fill, optionLabel: lk.optionLabel, items: lk.toItems }
  ];
  const toItems = !!itemsApi && sources.some(s => s.items);
  const input = form.elements[lk.by];
  const field = input.closest('.field');
  const hint = document.createElement('span');
  hint.className = 'hint lookup-hint';
  field.appendChild(hint);
  let lastKey = '';

  const setHint = (msg, kind = '') => {
    hint.textContent = msg;
    hint.className = 'hint lookup-hint ' + kind;
  };
  const urlOf = src => SHEET_URLS[src.sheetUrlKey || lk.sheetUrlKey];

  // "lockFilled": the loaded fields cannot be edited. Trying to type in them shows a warning.
  const filledKeys = [...new Set(sources.flatMap(s => Object.keys(s.fill)))];
  const lockedFields = lk.lockFilled ? filledKeys.map(k => form.elements[k]) : [];
  let lastWarn = 0;
  function lockFields(exceptKeys = []) {
    lockedFields.forEach(el => {
      if (exceptKeys.includes(el.name)) return;
      el.readOnly = true;
      el.classList.add('locked');
    });
  }
  function unlockFields() {
    lockedFields.forEach(el => { el.readOnly = false; el.classList.remove('locked'); });
  }
  function warnLocked() {
    const now = Date.now();
    if (now - lastWarn < 3500) return; // do not repeat on every key press
    lastWarn = now;
    showToast(lk.lockMessage || 'This information was loaded automatically. To change it, please enter a different Order No.', 'warning', 5500);
  }
  lockedFields.forEach(el => {
    el.addEventListener('click', () => { if (el.classList.contains('locked')) warnLocked(); });
    el.addEventListener('keydown', e => {
      if (!el.classList.contains('locked')) return;
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      warnLocked();
    });
  });
  // Changing the key (Order No) frees the fields again (a new order will fill them again)
  input.addEventListener('input', () => {
    if (input.value.trim() === lastKey) return;
    unlockFields();
    if (toItems) itemsApi.clearLoaded();
    if (lk.clearFillOnChange) filledKeys.forEach(k => { form.elements[k].value = ''; });
    lastKey = ''; // typing the previous Order No again must load it again
  });

  async function fetchRows(src, key) {
    // "clientFilter": the Apps Script only searches by Order No, so other keys are filtered here
    const q = `?sheet=${encodeURIComponent(src.sheetTab)}&${lk.clientFilter ? 'all=1' : `${lk.by}=${encodeURIComponent(key)}`}`;
    const res = await fetch(urlOf(src) + q);
    const json = await res.json();
    if (!json.ok) throw new Error(json.error || 'lookup failed');
    return lk.clientFilter ? json.rows.filter(r => String(r[lk.by] ?? '').trim() === key) : json.rows;
  }

  async function run() {
    const key = input.value.trim();
    if (!key) { lastKey = ''; unlockFields(); setHint(''); return; }
    if (key === lastKey) return;
    unlockFields();

    if (sources.some(s => !urlOf(s))) { setHint('Google Sheet is not connected yet.', 'err'); return; }
    lastKey = key;
    setHint('Loading order details…');

    const ex = lk.excludeUsed;
    const byItem = toItems && ex?.matchBy;
    let all;
    let used = [];
    try {
      [used, ...all] = await Promise.all([
        byItem ? fetchRows(ex, key) : Promise.resolve([]),
        ...sources.map(s => fetchRows(s, key))
      ]);
      if (hooks.completeRows && all[0].length) all[0] = await hooks.completeRows(all[0]);
    } catch (err) {
      lastKey = '';
      setHint('Could not load from Google Sheet. Please check the Apps Script setup.', 'err');
      return;
    }

    if (key !== input.value.trim()) return; // key changed while loading
    let first = all[0];
    if (!first.length) { setHint(`${keyLabel} "${key}" was not found in ${sources[0].sheetTab}.`, 'err'); return; }

    let done = 0;
    if (byItem) {
      const left = unusedRows(first, used, ex.matchBy, ex.alsoBy);
      done = first.length - left.length;
      first = left;
      if (!first.length) { setHint(`All items of ${keyLabel} "${key}" are already in ${ex.sheetTab}.`, 'err'); return; }
    }

    if (toItems) {
      // Every item of the order becomes a row. Other tabs (e.g. Feed PO) are matched to each item.
      let missing = 0;
      const data = first.map(r0 => {
        const item = {};
        sources.forEach((s, i) => {
          if (!s.items) return;
          let src = r0;
          if (i > 0) {
            const by = s.matchBy;
            src = by
              ? all[i].find(x => String(x[by]).trim() === String(r0[by]).trim()) || null
              : all[i][0] || null;
            if (!src) missing++;
          }
          Object.entries(s.items).forEach(([to, from]) => { item[to] = src ? (src[from] ?? '') : ''; });
        });
        return item;
      });

      // Order level fields of the form (Delivery Date, Farm Name ...) come from the first row
      sources.forEach((s, i) => {
        const src = i === 0 ? first[0] : all[i][0];
        if (!src) return;
        Object.entries(s.fill || {}).forEach(([to, from]) => {
          const el = form.elements[to];
          setFieldValue(el, src[from] ?? '');
          el.classList.remove('invalid');
          el.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });

      const lockKeys = [...new Set(sources.flatMap(s => Object.keys(s.items || {})))];
      itemsApi.loadRows(data, lockKeys, lk.lockMessage);
      lockFields();
      const n = data.length;
      if (missing) {
        const label = sources.find((s, i) => i > 0 && s.items)?.label || 'matching record';
        setHint(`${n} item${n === 1 ? '' : 's'} loaded. ${missing} item${missing === 1 ? ' has' : 's have'} no ${label} yet.`, 'err');
      } else {
        const skipped = done ? ` (${done} already in ${ex.sheetTab})` : '';
        setHint(`${n} item${n === 1 ? '' : 's'} loaded from ${sources.map(s => s.sheetTab).join(' + ')}${skipped} ✓`, 'ok');
      }
      return;
    }

    let row0 = first[0];
    if (first.length > 1) {
      const labels = first.map(r => (sources[0].optionLabel || '{' + lk.by + '}').replace(/\{(\w+)\}/g, (_, k) => r[k] ?? ''));
      const idx = await chooseBox(`Order ${key} has ${first.length} items. Select one to load:`, labels);
      if (idx === null) { lastKey = ''; setHint(''); return; }
      row0 = first[idx];
    }

    // Match the other tabs to the chosen item
    const picked = [row0];
    for (let i = 1; i < sources.length; i++) {
      const rows = all[i];
      const by = sources[i].matchBy;
      let r = null;
      if (rows.length) {
        r = by && rows.length > 1
          ? rows.find(x => String(x[by]).trim() === String(row0[by]).trim()) || null
          : rows[0];
      }
      picked.push(r);
    }

    sources.forEach((s, i) => {
      Object.entries(s.fill).forEach(([to, from]) => {
        const el = form.elements[to];
        setFieldValue(el, picked[i] ? (picked[i][from] ?? '') : '');
        el.classList.remove('invalid');
        el.dispatchEvent(new Event('input', { bubbles: true })); // runs auto calculations
      });
    });

    const missing = sources.filter((s, i) => !picked[i]);
    if (missing.length) {
      setHint(`Order found, but there is no ${missing[0].label || missing[0].sheetTab} record for it.`, 'err');
      lockFields(missing.flatMap(s => Object.keys(s.fill))); // the empty fields stay editable
    } else {
      setHint(`Loaded from ${sources.map(s => s.sheetTab).join(' + ')} ✓`, 'ok');
      lockFields();
    }
  }

  // The key field can be a <select>: its options are the Order Nos of the first lookup tab.
  // "excludeUsed" {sheetTab, sheetUrlKey} in the lookup json: Order Nos already saved in that tab (e.g. Feed PO) are left out.
  function loadOrderOptions() {
    const src = lk.optionsFrom || sources[0]; // "optionsFrom" {sheetTab, sheetUrlKey}: take the Order Nos from another tab (e.g. Feed PO)
    const placeholder = input.options[0];
    if (!urlOf(src)) { setHint('Google Sheet is not connected yet.', 'err'); return; }
    placeholder.textContent = 'Loading…';
    const getAll = (url, tab) => fetch(`${url}?sheet=${encodeURIComponent(tab)}&all=1`).then(r => r.json())
      .then(j => { if (!j.ok) throw new Error(j.error || 'load failed'); return j.rows; });
    const ex = lk.excludeUsed;
    const usedP = ex && SHEET_URLS[ex.sheetUrlKey] ? getAll(SHEET_URLS[ex.sheetUrlKey], ex.sheetTab) : Promise.resolve([]);
    Promise.all([getAll(urlOf(src), src.sheetTab), usedP]).then(([rows, usedRows]) => {
      const byOrder = list => list.reduce((map, r) => {
        const v = String(r[lk.by] ?? '').trim();
        if (v) (map.get(v) || map.set(v, []).get(v)).push(r);
        return map;
      }, new Map());
      const usedBy = byOrder(usedRows);
      const orders = byOrder(rows);
      const keep = input.value;
      while (input.options.length > 1) input.remove(1);
      orders.forEach((orderRows, v) => {
        if (unusedRows(orderRows, usedBy.get(v) || [], ex?.matchBy, ex?.alsoBy).length) input.add(new Option(v, v));
      });
      input.value = [...input.options].some(o => o.value === keep) ? keep : '';
      placeholder.textContent = `Select ${keyLabel}`;
    }).catch(() => {
      placeholder.textContent = `Select ${keyLabel}`;
      setHint(`Could not load the ${keyLabel}s from Google Sheet.`, 'err');
    });
  }
  if (input.tagName === 'SELECT') {
    loadOrderOptions();
    // after a save / clear the list is refreshed (a saved order must disappear from it)
    form.addEventListener('reset', () => setTimeout(loadOrderOptions, 3000));
  }

  input.addEventListener('change', run);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); run(); }
  });
  form.addEventListener('reset', () => { lastKey = ''; unlockFields(); setHint(''); });
}

// Several items under one entry (e.g. a Feed Order with many items for the same delivery date).
// The page html has <div class="items-list"></div>, a <template class="item-row"> with inputs that
// carry data-key="itemCode" ..., and a button .add-item-btn. Each filled row becomes one item.
// Item Code can be a dropdown loaded from the "itemMaster" sheet (picking a code fills the name).
function setupItems(form, cfg) {
  const opts = cfg.items;
  const list = form.querySelector('.items-list');
  const tpl = form.querySelector('template.item-row');
  const hint = form.querySelector('.items-hint');
  const editButton = form.querySelector('.item-edit-btn');
  const im = cfg.itemMaster;
  const names = {};
  let codes = [];
  let masterLoading = false;

  const rows = () => [...list.querySelectorAll('.item-row')];
  // "selectable": loaded rows have a tick box and only the ticked ones are saved
  const pickAll = form.querySelector('.pick-all');
  const picking = () => !!opts.selectable && loaded;
  const pickedRows = () => (picking() ? rows().filter(r => r.querySelector('.item-pick').checked) : rows());
  function syncPick() {
    if (!opts.selectable) return;
    list.classList.toggle('picking', loaded);
    if (!pickAll) return;
    const n = loaded ? pickedRows().length : 0;
    pickAll.style.visibility = loaded ? '' : 'hidden';
    pickAll.checked = n > 0 && n === rows().length;
    pickAll.indeterminate = n > 0 && n < rows().length;
  }
  pickAll?.addEventListener('change', () => {
    rows().forEach(r => { r.querySelector('.item-pick').checked = pickAll.checked; });
    updateTotal();
  });
  list.addEventListener('change', e => {
    if (!e.target.classList.contains('item-pick')) return;
    form.querySelector('.form-status').textContent = ''; // e.g. "Please tick the items"
    updateTotal();
  });
  const val = (row, key) => (row.querySelector(`[data-key="${key}"]`)?.value ?? '').trim();

  // Optional auto calculation per row (e.g. Amount = Bag Qty x Unit Price) and a total under the rows
  const mul = opts.multiply; // { a: 'bagQty', b: 'unitPrice', to: 'amount' }  or  { a: 'bagQty', factor: 0.05, to: 'tonnage' }
  let loaded = false;        // rows were loaded from another sheet (e.g. all items of an order)
  let lockMessage = '';
  let lastWarn = 0;
  const extraTick = form.querySelector('.extra-rate');
  extraTick?.addEventListener('change', () => { rows().forEach(recalc); updateTotal(); });

  function recalc(row) {
    if (!mul) return;
    const to = row.querySelector(`[data-key="${mul.to}"]`);
    if (!to) return;
    to.value = multiplyValue(mul, val(row, mul.a), mul.b ? val(row, mul.b) : '', extraTick?.checked);
  }
  // Totals under the rows: <strong data-sum="amount" data-format="money"> shows the sum of that column
  function updateTotal() {
    syncPick();
    form.querySelectorAll('[data-sum]').forEach(el => {
      const key = el.dataset.sum;
      const sum = pickedRows().reduce((s, r) => s + (parseFloat(val(r, key)) || 0), 0);
      el.textContent = el.dataset.format === 'money'
        ? sum.toLocaleString('en-US', AMT)
        : sum.toLocaleString('en-US', AMT);
    });
  }
  function warnLocked() {
    const now = Date.now();
    if (now - lastWarn < 3500) return;
    lastWarn = now;
    showToast(lockMessage || 'This information was loaded automatically and cannot be edited.', 'warning', 5500);
  }
  // Loaded (locked) cells: typing in them shows a warning
  list.addEventListener('click', e => { if (e.target.classList?.contains('locked')) warnLocked(); });
  list.addEventListener('keydown', e => {
    if (!e.target.classList?.contains('locked')) return;
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    warnLocked();
  });

  function fillCodes(select) {
    const keep = select.value;
    select.innerHTML = '';
    select.add(new Option(masterLoading ? 'Loading items…' : 'Select item code', ''));
    codes.forEach(c => select.add(new Option(c, c)));
    if (keep && !codes.includes(keep)) select.add(new Option(keep, keep));
    select.value = keep;
  }

  function renumber() {
    const all = rows();
    all.forEach((r, i) => {
      r.querySelector('.item-no').textContent = i + 1;
      const remove = r.querySelector('.item-remove');
      if (remove) remove.disabled = all.length === 1;
    });
  }

  function addRow(focus = true) {
    const row = tpl.content.firstElementChild.cloneNode(true);
    list.appendChild(row);

    const select = row.querySelector('select[data-key="itemCode"]');
    if (select) {
      fillCodes(select);
      select.addEventListener('change', () => {
        const nameEl = row.querySelector('[data-key="itemName"]');
        if (nameEl) {
          nameEl.value = names[select.value] ?? (select.value ? nameEl.value : '');
          nameEl.classList.remove('invalid');
        }
      });
    }
    row.querySelector('.item-remove')?.addEventListener('click', () => {
      row.remove();
      renumber();
      updateTotal();
    });
    row.addEventListener('input', e => {
      e.target.classList.remove('invalid');
      recalc(row);
      updateTotal();
    });
    renumber();
    if (focus) row.querySelector('input, select')?.focus();
    return row;
  }

  function resetRows() {
    list.innerHTML = '';
    loaded = false;
    addRow(false);
    if (editButton) { editButton.disabled = true; editButton.textContent = 'Edit'; }
    updateTotal();
    if (hint) hint.textContent = '';
  }

  // Load the item codes once; every row's dropdown is filled from this list
  if (im && list.querySelector) {
    const url = SHEET_URLS[im.sheetUrlKey];
    if (!url) {
      if (hint) { hint.textContent = 'Google Sheet is not connected yet.'; hint.classList.add('err'); }
    } else {
      masterLoading = true;
      fetch(`${url}?sheet=${encodeURIComponent(im.sheetTab)}&all=1`)
        .then(r => r.json())
        .then(json => {
          if (!json.ok) throw new Error(json.error || 'load failed');
          json.rows.forEach(r => {
            const code = String(r[im.codeField]).trim();
            if (!code || names[code] !== undefined) return;
            names[code] = r[im.nameField];
            codes.push(code);
          });
        })
        .catch(() => {
          if (hint) { hint.textContent = 'Could not load items from Google Sheet. Please check the Apps Script setup.'; hint.classList.add('err'); }
        })
        .finally(() => {
          masterLoading = false;
          rows().forEach(r => { const s = r.querySelector('select[data-key="itemCode"]'); if (s) fillCodes(s); });
        });
    }
  }

  form.querySelector('.add-item-btn')?.addEventListener('click', () => addRow(true));
  editButton?.addEventListener('click', () => {
    const editable = opts.editableLoaded || [];
    rows().forEach(row => editable.forEach(key => {
      const el = row.querySelector(`[data-key="${key}"]`);
      if (el) { el.readOnly = false; el.classList.remove('locked'); el.classList.add('loaded-editable'); }
    }));
    editButton.disabled = true;
    editButton.textContent = 'Editing';
    rows()[0]?.querySelector(`[data-key="${editable[0] || 'bagQty'}"]`)?.focus();
  });
  form.addEventListener('reset', () => setTimeout(resetRows, 0));
  resetRows();

  return {
    // Item codes of the "Master Items" tab: is this code already there? / add new ones to the dropdowns
    hasCode: code => codes.some(c => c.toLowerCase() === String(code).toLowerCase()),
    addCodes(items) {
      items.forEach(({ itemCode, itemName }) => {
        if (names[itemCode] !== undefined) return;
        names[itemCode] = itemName;
        codes.push(itemCode);
      });
      rows().forEach(r => { const s = r.querySelector('select[data-key="itemCode"]'); if (s) fillCodes(s); });
    },
    // Replace the rows with data from another sheet (e.g. all items of an order).
    // lockKeys: the cells that cannot be edited afterwards (the rest, e.g. Unit Price, stay editable).
    loadRows(data, lockKeys = [], message = '') {
      list.innerHTML = '';
      lockMessage = message;
      data.forEach(d => {
        const row = addRow(false);
        Object.entries(d).forEach(([k, v]) => {
          const el = row.querySelector(`[data-key="${k}"]`);
          // data-format="date": a text box that shows 2027-01-05 as 05/01/2027
          if (el) el.value = el.dataset.format === 'date' ? fmtDate(v ?? '').replace(/-/g, '/') : v ?? '';
        });
        lockKeys.forEach(k => {
          // only cells that got a value are locked; an empty one (e.g. no PO found) stays editable
          const el = row.querySelector(`[data-key="${k}"]`);
          if (el && String(d[k] ?? '') !== '') {
            el.readOnly = true;
            el.classList.add('locked');
            if (opts.selectable) el.tabIndex = -1; // Tab goes from one Unit Price to the next
          }
        });
        if (opts.selectable) row.querySelector('.item-pick').tabIndex = -1;
        recalc(row);
      });
      renumber();
      loaded = true;
      updateTotal();
      if (editButton) { editButton.disabled = false; editButton.textContent = 'Edit'; }
      rows()[0]?.querySelector('[data-key="' + (opts.focusAfterLoad || 'unitPrice') + '"]')?.focus();
    },
    // After a save: take away the saved (ticked) rows. false = nothing is left (or rows cannot be ticked)
    keepUnpicked() {
      if (!picking()) return false;
      const saved = pickedRows();
      if (saved.length === rows().length) return false;
      saved.forEach(r => r.remove());
      if (extraTick) extraTick.checked = false;
      rows().forEach(recalc);
      renumber();
      updateTotal();
      const n = rows().length;
      if (hint) { hint.textContent = `${n} item${n === 1 ? ' of this order still has' : 's of this order still have'} no PO.`; hint.classList.remove('err'); }
      return true;
    },
    // Remove rows that were loaded from another sheet (the key, e.g. Order No, was changed)
    clearLoaded() {
      if (loaded) resetRows();
    },
    // Returns the filled rows as items. Empty extra rows are ignored.
    collect() {
      const required = opts.required || [];
      const all = pickedRows();
      if (picking()) rows().filter(r => !all.includes(r)).forEach(r => r.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid')));
      if (!all.length) return { items: [], firstBad: rows()[0].querySelector('.item-pick'), message: 'Please tick the items of this PO.' };
      const filled = all.filter(r => [...r.querySelectorAll('[data-key]')].some(el => el.value.trim() !== ''));
      const use = filled.length ? filled : all.slice(0, 1); // an empty form still shows what is missing
      let firstBad = null;
      let message = '';
      const items = use.map(r => {
        recalc(r);
        const item = {};
        r.querySelectorAll('[data-key]').forEach(el => {
          const v = el.value.trim();
          // a date shown as 05/01/2027 is saved as 2027-01-05
          item[el.dataset.key] = el.dataset.format === 'date' ? v.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1') : v;
        });
        required.forEach(k => {
          const el = r.querySelector(`[data-key="${k}"]`);
          const bad = !item[k];
          el.classList.toggle('invalid', bad);
          if (bad && !firstBad) firstBad = el;
        });
        // "positive" in the json: a filled value must be more than 0
        (opts.positive || []).forEach(k => {
          const el = r.querySelector(`[data-key="${k}"]`);
          if (!el || !item[k] || Number(item[k]) > 0) return;
          el.classList.add('invalid');
          message = 'Bag Qty and Unit Price must be more than 0.';
          if (!firstBad) firstBad = el;
        });
        return item;
      });
      return { items, firstBad, message };
    }
  };
}
