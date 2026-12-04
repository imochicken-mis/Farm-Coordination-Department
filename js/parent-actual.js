/* Parents Bird Actual page (Google Sheet tab "C.Parent.Act", same columns as "C.Parent.For")
   Form markup:  pages/parent-actual.html
   Settings:     pages/parent-actual.json

   1. Select a year. ALL the forecast rows of that year are read from the forecast tab ("C.Parent.For").
      A forecast row that was already saved as actual is shown with its saved actual values and the ✓ mark;
      the others are still waiting (not confirmed) so they can be confirmed or edited later.
   2. Every row ends with two buttons:
        ✓  confirm: the row is correct as it is, it will be saved
        ✎  edit: the row opens for changes; after the change press ✓ to confirm it
      A row that is not confirmed is NOT saved. A row cannot be typed in before ✎ is pressed
      (a warning is shown).
   3. Save: a popup shows what will be saved (only the confirmed rows). Saving a year again REPLACES
      the rows of that year in the sheet (the Apps Script does it).

   FOC (4%), Total and FOC (14%) follow the Quantity like on the forecast page and can be typed over. */

window.pages = window.pages || {};
window.pages['parent-actual'] = (root, cfg) => {
  const form = root.querySelector('form');
  const yearSel = root.querySelector('#pa-year');
  const rowsEl = root.querySelector('.pa-rows');
  const hint = root.querySelector('.pa-hint');
  const sourceEl = root.querySelector('.pa-source');
  const summaryEl = root.querySelector('.pa-summary');
  const status = root.querySelector('.form-status');
  const saveBtn = root.querySelector('.pa-save');
  const url = SHEET_URLS[cfg.sheetUrlKey];
  const pct = cfg.calc;
  const KEYS = ['quantity', 'foc4', 'total', 'foc14'];
  const fmt = n => Number(n).toLocaleString('en-US', AMT);

  let forecastRows = [];   // all rows of the forecast tab
  let actualRows = [];     // all rows of the actual tab
  let loaded = { year: '', source: '', rows: [] };  // what was shown when the year was selected
  let dirty = false;
  let saving = false;
  let lastWarn = 0;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const rows = () => [...rowsEl.querySelectorAll('.pa-row')];
  const field = (row, key) => row.querySelector(`[data-key="${key}"]`);

  function warn(message) {
    const now = Date.now();
    if (now - lastWarn < 3000) return;
    lastWarn = now;
    showToast(message, 'warning', 4500);
  }

  // ---------- the calculation (same as the forecast page) ----------
  function calc(row) {
    const qty = num(field(row, 'quantity').value);
    const put = (key, value) => {
      if (row._manual.has(key)) return;
      field(row, key).value = value === null ? '' : String(Math.round(value));
    };
    if (qty === null) { ['foc4', 'total', 'foc14'].forEach(k => put(k, null)); return; }
    put('foc4', qty * pct.foc4Percent / 100);
    put('total', qty + (num(field(row, 'foc4').value) ?? 0));
    put('foc14', qty * pct.foc14Percent / 100);
  }

  // ---------- row states: pending (not confirmed) | editing | confirmed ----------
  function setState(row, state) {
    row._state = state;
    const locked = state !== 'editing';
    row.querySelectorAll('input').forEach(i => { i.readOnly = locked; i.classList.toggle('locked', locked); });
    row.classList.toggle('is-locked', locked);
    row.classList.toggle('is-editing', state === 'editing');
    row.classList.toggle('is-confirmed', state === 'confirmed');
    row.querySelector('.pa-edit').classList.toggle('on', state === 'editing');
    row.querySelector('.pa-ok').classList.toggle('on', state === 'confirmed');
    row.querySelector('.pa-ok').setAttribute('aria-pressed', state === 'confirmed' ? 'true' : 'false');
  }

  // a row can be confirmed only when it has a date and a quantity
  function valid(row) {
    const d = field(row, 'date'), q = field(row, 'quantity');
    let ok = true;
    if (!d.value) { d.classList.add('invalid'); ok = false; }
    if (!(num(q.value) > 0)) { q.classList.add('invalid'); ok = false; }
    return ok;
  }

  // ---------- one row ----------
  function addRow(data, state, added) {
    const row = el('div', 'pa-row');
    row._orig = data && !added ? { ...data } : null;     // null = a row added here
    row._manual = new Set();

    row.append(el('span', 'pa-no'));
    const date = document.createElement('input');
    date.type = 'date'; date.dataset.key = 'date'; date.setAttribute('aria-label', 'Date');
    row.appendChild(date);
    KEYS.forEach(k => {
      const i = document.createElement('input');
      i.type = 'number'; i.min = '0'; i.step = '1'; i.dataset.key = k; i.placeholder = k === 'quantity' ? 'Quantity' : 'Auto';
      i.setAttribute('aria-label', { quantity: 'Quantity', foc4: 'FOC (4%)', total: 'Total', foc14: 'FOC (14%)' }[k]);
      row.appendChild(i);
    });

    // the two buttons at the end of the row (and ✕ for a row added here)
    const acts = el('span', 'pa-acts');
    const edit = el('button', 'pa-btn pa-edit', '✎');
    edit.type = 'button'; edit.title = 'Edit this row'; edit.setAttribute('aria-label', 'Edit this row');
    const ok = el('button', 'pa-btn pa-ok', '✓');
    ok.type = 'button'; ok.title = 'This row is correct: confirm it'; ok.setAttribute('aria-label', 'Confirm this row');
    acts.append(edit, ok);
    if (!data || added) {
      const rm = el('button', 'pa-btn pa-del', '✕');
      rm.type = 'button'; rm.title = 'Remove this row'; rm.setAttribute('aria-label', 'Remove this row');
      rm.addEventListener('click', () => { row.remove(); dirty = true; refresh(); });
      acts.appendChild(rm);
    }
    row.appendChild(acts);

    if (data) {
      date.value = String(data.date || '').slice(0, 10);
      KEYS.forEach(k => { field(row, k).value = data[k] === '' || data[k] == null ? '' : String(data[k]); });
      // a value that is not what the formula gives was typed by somebody: keep it when the Quantity changes
      const qty = num(field(row, 'quantity').value);
      if (qty !== null) {
        const expected = {
          foc4: Math.round(qty * pct.foc4Percent / 100),
          total: Math.round(qty + (num(field(row, 'foc4').value) ?? 0)),
          foc14: Math.round(qty * pct.foc14Percent / 100)
        };
        ['foc4', 'total', 'foc14'].forEach(k => {
          const v = num(field(row, k).value);
          if (v !== null && v !== expected[k]) row._manual.add(k);
        });
      }
    }

    // pen: the row opens for changes (and is no longer confirmed)
    edit.addEventListener('click', () => {
      setState(row, 'editing');
      dirty = true;
      field(row, 'quantity').focus();
      refresh();
    });

    // check mark: the row is correct, it will be saved. Pressed again = not confirmed.
    ok.addEventListener('click', () => {
      if (row._state === 'confirmed') { setState(row, 'pending'); dirty = true; refresh(); return; }
      if (!valid(row)) { warn('Each row needs a date and a quantity (more than 0).'); return; }
      setState(row, 'confirmed');
      dirty = true;
      refresh();
    });

    // typing is only possible after the pen was pressed
    row.addEventListener('click', e => {
      if (row._state !== 'editing' && !e.target.closest('button')) warn('Press the pen (✎) to edit this row first.');
    });
    row.addEventListener('keydown', e => {
      if (row._state === 'editing' || !e.target.matches('input')) return;
      if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      warn('Press the pen (✎) to edit this row first.');
    });

    row.addEventListener('input', e => {
      const key = e.target.dataset.key;
      e.target.classList.remove('invalid');
      if (['foc4', 'total', 'foc14'].includes(key)) {
        if (e.target.value === '') row._manual.delete(key); else row._manual.add(key);
      }
      if (KEYS.includes(key)) calc(row);
      dirty = true;
      refresh();
    });

    rowsEl.appendChild(row);
    setState(row, state || 'pending');
    return row;
  }

  const isBlank = row => ['date', ...KEYS].every(k => field(row, k).value.trim() === '');
  const rowValues = row => ({
    date: field(row, 'date').value,
    quantity: num(field(row, 'quantity').value) ?? 0,
    foc4: num(field(row, 'foc4').value) ?? 0,
    total: num(field(row, 'total').value) ?? 0,
    foc14: num(field(row, 'foc14').value) ?? 0
  });
  const changedRow = row => {
    if (!row._orig) return true;
    const v = rowValues(row), o = row._orig;
    return v.date !== String(o.date || '').slice(0, 10) || KEYS.some(k => v[k] !== (Number(o[k]) || 0));
  };
  const confirmedRows = () => rows().filter(r => r._state === 'confirmed');

  // numbers, totals (of the confirmed rows) and the summary line
  function refresh() {
    const all = rows();
    const sum = { quantity: 0, foc4: 0, total: 0, foc14: 0 };
    let confirmed = 0, editing = 0, changed = 0;
    all.forEach((row, i) => {
      row.querySelector('.pa-no').textContent = i + 1;
      const isChanged = changedRow(row);
      row.classList.toggle('changed', isChanged);
      const f = row._fore;
      row.title = !row._orig ? 'Added here' : isChanged ? 'Different from the loaded value'
        : f && (String(f.quantity) !== String(row._orig.quantity) || f.date !== row._orig.date) ? `Forecast was ${f.quantity} on ${f.date}` : '';
      if (row._state === 'editing') editing++;
      if (row._state === 'confirmed') {
        confirmed++;
        if (isChanged) changed++;
        const v = rowValues(row);
        KEYS.forEach(k => { sum[k] += v[k]; });
      }
    });
    KEYS.forEach(k => { root.querySelector(`[data-sum="${k}"]`).textContent = fmt(sum[k]); });

    const notConfirmed = all.length - confirmed;
    const parts = [`${confirmed} of ${all.length} row${all.length === 1 ? '' : 's'} confirmed`];
    if (editing) parts.push(`${editing} being edited`);
    if (confirmed && changed) parts.push(`${changed} changed`);
    summaryEl.textContent = loaded.year ? parts.join(' · ') : '';
    return { total: all.length, confirmed, editing, notConfirmed, changed, sum };
  }

  // ---------- reading the sheet ----------
  const getTab = async tab => {
    const res = await fetch(`${url}?sheet=${encodeURIComponent(tab)}&all=1`);
    return res.json();
  };
  const yearOf = r => String(r.year ?? '').trim();

  function fillYears(selected) {
    const years = [...new Set([...forecastRows, ...actualRows].map(yearOf).filter(Boolean))].sort((a, b) => b.localeCompare(a));
    yearSel.innerHTML = '';
    yearSel.add(new Option('Select year', ''));
    years.forEach(y => yearSel.add(new Option(y, y)));
    yearSel.value = selected && years.includes(selected) ? selected : '';
  }

  function showYear(year) {
    rowsEl.innerHTML = '';
    status.textContent = '';
    dirty = false;
    if (!year) {
      loaded = { year: '', source: '', rows: [] };
      sourceEl.textContent = '';
      hint.textContent = forecastRows.length ? '' : 'No forecast was found in the Google Sheet yet.';
      refresh();
      return;
    }
    const clean = r => ({ date: String(r.date || '').slice(0, 10), quantity: r.quantity, foc4: r.foc4, total: r.total, foc14: r.foc14 });
    const byDate = (a, b) => a.date.localeCompare(b.date);
    const saved = actualRows.filter(r => yearOf(r) === year).map(clean).sort(byDate);
    const fore = forecastRows.filter(r => yearOf(r) === year).map(clean).sort(byDate);

    // every forecast row stays on the page. A saved actual row takes the place of its forecast row.
    // 1) same date = same row  2) the rest (a row whose date was changed): in order if the counts are equal,
    //    otherwise the nearest date.
    const days = d => Date.parse(d) || 0;
    const pair = new Map();                     // forecast row -> saved actual row
    const freeA = saved.slice(), freeF = [];
    fore.forEach(f => {
      const i = freeA.findIndex(a => a.date === f.date);
      if (i >= 0) pair.set(f, freeA.splice(i, 1)[0]); else freeF.push(f);
    });
    if (freeA.length && freeF.length) {
      if (freeA.length === freeF.length) {
        freeF.forEach((f, i) => pair.set(f, freeA[i]));
        freeA.length = 0;
      } else {
        freeF.slice().forEach(f => {
          if (!freeA.length) return;
          let best = 0;
          freeA.forEach((a, i) => { if (Math.abs(days(a.date) - days(f.date)) < Math.abs(days(freeA[best].date) - days(f.date))) best = i; });
          pair.set(f, freeA.splice(best, 1)[0]);
        });
      }
    }
    const merged = fore.map(f => ({ fore: f, act: pair.get(f) || null }));
    freeA.forEach(a => merged.push({ fore: null, act: a }));     // saved rows that have no forecast row (added by hand)
    merged.sort((x, y) => (x.act || x.fore).date.localeCompare((y.act || y.fore).date));

    const savedCount = merged.filter(m => m.act).length;
    loaded = { year, source: savedCount ? (fore.length ? 'both' : 'actual') : 'forecast', rows: merged.map(m => m.act || m.fore) };
    merged.forEach(m => {
      if (m.act) { const r = addRow(m.act, 'confirmed', !m.fore); r._fore = m.fore; }
      else addRow(m.fore, 'pending');
    });
    const waiting = merged.length - savedCount;
    sourceEl.textContent = savedCount ? 'Forecast + saved Actual' : 'Loaded from the Forecast';
    sourceEl.className = 'pa-source ' + (savedCount ? 'is-actual' : 'is-forecast');
    hint.textContent = !merged.length
      ? `There is no forecast for ${year}. Use + Add Row to enter the actual.`
      : savedCount
        ? `${savedCount} of ${merged.length} rows of ${year} are already saved as actual (✓). ${waiting ? `The other ${waiting} still show the forecast: press ✓ if correct or ✎ to change, then save.` : 'All rows are confirmed.'} Saving keeps the ✓ rows.`
        : `The forecast of ${year} is loaded. Press ✓ on every correct row, or ✎ to change a row first. Only the ✓ rows are saved.`;
    refresh();
  }

  async function loadAll(keepYear) {
    if (!url) { hint.textContent = 'Google Sheet is not connected yet.'; hint.classList.add('err'); return; }
    hint.classList.remove('err');
    hint.textContent = 'Loading…';
    try {
      const [f, a] = await Promise.all([getTab(cfg.forecastTab), getTab(cfg.sheetTab).catch(() => ({ ok: false }))]);
      if (!f.ok) throw new Error(f.error || 'load failed');
      forecastRows = f.rows;
      actualRows = a.ok ? a.rows : [];
      fillYears(keepYear);
      showYear(yearSel.value);
      if (!a.ok) { hint.textContent += ' (The actual tab could not be read.)'; }
    } catch (err) {
      hint.textContent = 'Could not load from the Google Sheet. Please check the Apps Script setup.';
      hint.classList.add('err');
    }
  }

  // ---------- buttons ----------
  yearSel.addEventListener('change', async () => {
    const next = yearSel.value;
    if (dirty && !await confirmBox('Discard the confirmations and changes you made?', { yes: 'Discard', no: 'Keep' })) {
      yearSel.value = loaded.year;
      return;
    }
    showYear(next);
  });

  root.querySelector('.pa-add').addEventListener('click', () => {
    if (!yearSel.value) { showToast('Select a year first.', 'warning', 3000); yearSel.focus(); return; }
    const row = addRow(null, 'editing');       // a new row is open for typing
    dirty = true;
    refresh();
    field(row, 'date').focus();
  });

  // ✓ Confirm all: every correct-looking row that is not being edited
  root.querySelector('.pa-all').addEventListener('click', () => {
    if (!loaded.year) { showToast('Select a year first.', 'warning', 3000); return; }
    let done = 0, skipped = 0;
    rows().forEach(r => {
      if (r._state === 'confirmed') return;
      if (r._state === 'editing' || !valid(r)) { skipped++; return; }
      setState(r, 'confirmed');
      done++;
    });
    if (done) dirty = true;
    refresh();
    showToast(done ? `${done} row${done === 1 ? '' : 's'} confirmed.` + (skipped ? ` ${skipped} still being edited or not complete.` : '') : 'No rows to confirm.', done ? 'success' : 'warning', 3500);
  });

  root.querySelector('.pa-reset').addEventListener('click', () => { if (loaded.year) showYear(loaded.year); });

  // ---------- save the confirmed rows ----------
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (saving) return;                       // a double click must not save twice
    saving = true;
    saveBtn.disabled = true;
    try { await save(); } finally { saving = false; saveBtn.disabled = false; }
  });

  async function save() {
    status.textContent = '';
    const year = yearSel.value;
    if (!year) { yearSel.classList.add('invalid'); status.textContent = 'Select a year.'; status.className = 'form-status err'; return; }
    yearSel.classList.remove('invalid');

    const use = confirmedRows().filter(r => !isBlank(r));
    if (!use.length) {
      status.textContent = 'Confirm at least one row with the ✓ mark. Only the confirmed rows are saved.';
      status.className = 'form-status err';
      return;
    }

    // the popup: what will be saved
    const info = refresh();
    const items = use.map(r => {
      const v = rowValues(r);
      return { year, date: v.date, quantity: String(v.quantity), foc4: String(v.foc4), total: String(v.total), foc14: String(v.foc14) };
    });
    const sum = items.reduce((s, it) => s + Number(it.quantity), 0);
    const pairs = [
      ['Year', year],
      ['Loaded from', loaded.source === 'both' ? 'Forecast + saved actual' : loaded.source === 'actual' ? 'Saved actual' : loaded.source === 'forecast' ? 'Forecast' : '-'],
      ['Rows saved', `${items.length} confirmed`],
      ['Changed rows', info.changed ? `${info.changed} changed from the loaded value` : 'None (same as loaded)'],
      ['Total quantity', fmt(sum)]
    ];
    if (info.notConfirmed) pairs.push(['Not saved', `${info.notConfirmed} row${info.notConfirmed === 1 ? ' is' : 's are'} not confirmed`]);
    if (actualRows.some(r => yearOf(r) === year)) pairs.push(['Note', `The saved actual of ${year} is updated with the ✓ rows above (rows saved earlier stay if they keep the ✓).`]);
    if (!await previewBox(`Confirm the actual of ${year}`, pairs, { yes: 'Confirm & Save', no: 'Back' })) return;

    if (!url) { showToast('The Google Sheet is not connected.', 'error', 5000); return; }

    // the Apps Script must know this tab (an old one would not replace the rows of the year)
    try {
      const ping = await (await fetch(`${url}?ping=1`)).json();
      if (!(ping.ok && ping.tabs.includes(cfg.sheetTab))) throw new Error('old script');
    } catch (err) {
      showToast('Not sent to Google Sheet. The Apps Script needs updating.', 'error', 5000);
      return;
    }

    try {
      const signInOn = typeof AUTH !== 'undefined' && AUTH.enabled === true;
      const res = await fetch(url, {
        method: 'POST',
        mode: signInOn ? 'cors' : 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ sheet: cfg.sheetTab, year, items })
      });
      if (signInOn) {
        const reply = await res.json();
        if (!reply.ok) {
          if (reply.error === 'auth') return; // the sign in screen opens by itself
          showToast(reply.error === 'forbidden' ? 'You do not have permission to save here.' : 'Not saved: ' + reply.error, 'error', 5000);
          return;
        }
      }
    } catch (err) {
      showToast('Sending to Google Sheet failed.', 'error', 5000);
      return;
    }

    // what is shown now is the saved actual of this year (only the confirmed rows were saved)
    actualRows = actualRows.filter(r => yearOf(r) !== year).concat(items);
    showToast('Saved successfully');
    showYear(year);
  }

  loadAll('');
};
