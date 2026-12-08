/* Chicks Distribution Actual page (Google Sheet tab "C.Dist.Actual")
   Form markup:  pages/chick-actual.html
   Settings:     pages/chick-actual.json  (the places, table columns ...)
   Shared logic: js/entry-form.js (save, table, filters, sign in)

   The entry table looks like the Excel sheet "HATCHERY CHICKS DISTRIBUTION":
   title bar, coloured headers, a row with the Hatch Date and the forecast cage numbers,
   the lines, and the pink Forecast row at the bottom.

   - Type a Hatch No and press Enter: the Hatch Date, the cage numbers and the forecast are read
     from the "C.Dist.Forecast" tab.
   - Add as many lines as needed: Chicks Code, Quantity, the chicks for each place, Culls Chicks Sale.
     Quantity left empty = the sum of the places + culls. Total Sale = Sale + Culls Chicks Sale.
   - Each line is saved as its own row (Hatch No and Hatch Date repeated on every row). */

window.pages = window.pages || {};
window.pages['chick-actual'] = (root, cfg) => {
  const form = root.querySelector('form');
  const thead = root.querySelector('.act-table thead');
  const body = root.querySelector('.act-lines');
  const tfoot = root.querySelector('.act-table tfoot');
  const hint = root.querySelector('.act-hint');
  const places = cfg.places; // [key, label, forecastKey]
  const NUM_KEYS = ['quantity', ...places.map(p => p[0]), 'cullsQty'];
  const COLS = [...NUM_KEYS, 'totalSale'];
  const GRID = places.length + 5; // hatch date, code, quantity, places, culls, total
  const RED = ['saleQty', 'cullsQty'];
  const fmt = n => Number(n).toLocaleString('en-US', AMT);

  const cell = (tr, tag, text, cls) => {
    const c = document.createElement(tag);
    if (text) c.textContent = text;
    if (cls) c.className = cls;
    tr.appendChild(c);
    return c;
  };

  // ---------- header (like the Excel sheet) ----------
  const r0 = thead.insertRow();
  const title = cell(r0, 'th', '', 'act-title');
  title.colSpan = GRID;
  cell(r0, 'th', '', 'act-x').rowSpan = 4;

  const r1 = thead.insertRow();
  cell(r1, 'th', 'Hatch Date', 'act-h-blue').rowSpan = 2;
  cell(r1, 'th', 'Hatchery Out Chicks', 'act-h-green').colSpan = 2;
  places.forEach(p => {
    const th = cell(r1, 'th', p[1], RED.includes(p[0]) ? 'act-h-green act-red' : 'act-h-blue');
    th.rowSpan = 2;
  });
  cell(r1, 'th', 'Culls Chicks Sale', 'act-h-green act-red').rowSpan = 2;
  cell(r1, 'th', 'Total Sale', 'act-h-yellow').rowSpan = 2;

  const r2 = thead.insertRow();
  cell(r2, 'th', 'Chicks Code', 'act-h-green');
  cell(r2, 'th', 'Quantity', 'act-h-green');

  // row with the Hatch Date and the forecast cage numbers
  const r3 = thead.insertRow();
  cell(r3, 'td');
  // the Hatch Date: one merged cell over all the lines (placed in updateRemove)
  const dateCell = document.createElement('td');
  dateCell.className = 'act-date-merge';
  cell(r3, 'td'); cell(r3, 'td');
  const cageCells = {};
  places.forEach(p => { cageCells[p[2]] = cell(r3, 'td', '', 'act-cage'); });
  cell(r3, 'td'); cell(r3, 'td');

  // ---------- pink Forecast row at the bottom ----------
  const fr = tfoot.insertRow();
  fr.className = 'act-forecast';
  cell(fr, 'td', '', 'act-blank');
  cell(fr, 'td', 'Forecast', 'act-f-label');
  const fcCells = {};
  COLS.forEach(k => { fcCells[k] = cell(fr, 'td', '', 'num' + (k === 'totalSale' ? ' act-f-yellow' : '')); });
  cell(fr, 'td', '', 'act-x');

  // ---------- lines ----------
  const rows = () => [...body.querySelectorAll('tr')];
  const input = (tr, key) => tr.querySelector(`[data-key="${key}"]`);
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

  function addRow(focus) {
    const tr = body.insertRow();

    const mk = (key, type, ph) => {
      const td = cell(tr, 'td', '', key === 'chicksCode' ? '' : 'num');
      const i = document.createElement('input');
      i.type = type;
      i.dataset.key = key;
      i.placeholder = ph;
      i.autocomplete = 'off';
      if (key === 'quantity') { i.readOnly = true; i.tabIndex = -1; } // calculated, cannot be typed
      if (type === 'number') { i.min = '0'; i.step = '1'; }
      if (RED.includes(key)) i.classList.add('act-red');
      td.appendChild(i);
      return i;
    };
    const code = mk('chicksCode', 'text', 'e.g. 110-08-01');
    code.setAttribute('aria-label', 'Chicks Code');
    mk('quantity', 'number', '').setAttribute('aria-label', 'Quantity');
    places.forEach(p => mk(p[0], 'number', '').setAttribute('aria-label', p[1]));
    mk('cullsQty', 'number', '').setAttribute('aria-label', 'Culls Chicks Sale');
    tr._total = cell(tr, 'td', '', 'num act-total'); // Total Sale = Sale + Culls Chicks Sale (calculated)

    const xtd = cell(tr, 'td', '', 'act-x');
    const rm = cell(xtd, 'button', '✕', 'item-remove');
    rm.type = 'button';
    rm.title = 'Remove this line';
    rm.addEventListener('click', () => { if (tr.contains(dateCell)) dateCell.remove(); tr.remove(); updateRemove(); refresh(); });

    tr.addEventListener('input', () => { recalcRow(tr); refresh(); });
    updateRemove();
    if (focus) code.focus();
    return tr;
  }

  function updateRemove() {
    const all = rows();
    all.forEach(tr => { tr.querySelector('.item-remove').disabled = all.length === 1; });
    // the Hatch Date cell is one merged cell over all the lines
    all[0].insertBefore(dateCell, all[0].firstChild);
    dateCell.rowSpan = all.length;
  }

  const placeSum = tr => places.reduce((s, p) => s + num(input(tr, p[0]).value), 0) + num(input(tr, 'cullsQty').value);

  function recalcRow(tr) {
    const saleTotal = num(input(tr, 'saleQty')?.value) + num(input(tr, 'cullsQty').value);
    tr._total.textContent = saleTotal ? fmt(saleTotal) : '';
    const sum = placeSum(tr);
    const q = input(tr, 'quantity');
    q.value = sum ? String(sum) : ''; // Quantity = places + culls (calculated, cannot be typed)
    q.placeholder = sum ? String(sum) : '';
    // a Quantity that does not match the places + culls is marked (not blocked)
    const mismatch = q.value.trim() !== '' && sum > 0 && num(q.value) !== sum;
    tr.classList.toggle('mismatch', mismatch);
    q.title = mismatch ? `Quantity (${fmt(num(q.value))}) is not the same as the places + culls (${fmt(sum)}).` : '';
  }

  const isUsed = tr => [...tr.querySelectorAll('input')].some(i => i.value.trim() !== '');
  const lineValues = tr => {
    const sum = placeSum(tr);
    const v = {};
    NUM_KEYS.forEach(k => { v[k] = num(input(tr, k).value); });
    if (!input(tr, 'quantity').value.trim()) v.quantity = sum;
    v.totalSale = num(input(tr, 'saleQty')?.value) + v.cullsQty;
    return v;
  };

  // ---------- forecast of the typed Hatch No ----------
  let forecast = null;            // { forecastKey: number } or null (not loaded)
  let forecastCages = {};         // forecastKey -> "Cage 07, 08"
  let savedLines = 0;

  const cellNum = text => String(text || '').split(',').reduce((s, part) => {
    const m = part.match(/(\d[\d.]*)\s*$/);
    return s + (m ? Number(m[1]) : 0);
  }, 0);
  const cageNames = text => String(text || '').split(',')
    .map(p => (p.match(/^\s*Cage\s*([^-]+?)\s*-/i) || [])[1]).filter(Boolean);

  function refresh() {
    // title (year of the hatch date) and the date in the row under the headers
    const d = form.elements.deliveryDate.value;
    title.textContent = 'Hatchery Chicks Distribution ' + (d ? d.slice(0, 4) : new Date().getFullYear());
    dateCell.textContent = d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '';

    // cage numbers under the farm names
    places.forEach(p => { cageCells[p[2]].textContent = forecast ? forecastCages[p[2]] : ''; });

    // pink Forecast row
    // what the lines hold now (used to show an increase over the forecast)
    const cur = {};
    COLS.forEach(k => { cur[k] = 0; });
    rows().forEach(tr => { if (isUsed(tr)) { const v = lineValues(tr); COLS.forEach(k => { cur[k] += v[k] || 0; }); } });
    const fc = {};
    places.forEach(p => { fc[p[0]] = (forecast && forecast[p[2]]) || 0; });
    fc.quantity = places.reduce((s, p) => s + fc[p[0]], 0);
    fc.cullsQty = 0;
    fc.totalSale = fc.saleQty || 0;
    // summary card: planned total birds, what the lines hold, and the balance
    const sum = root.querySelector('.act-summary');
    sum.hidden = !forecast;
    if (forecast) {
      const bal = fc.quantity - cur.quantity;
      sum.querySelector('[data-stat="total"]').textContent = fmt(fc.quantity);
      sum.querySelector('[data-stat="actual"]').textContent = fmt(cur.quantity);
      sum.querySelector('[data-stat="balance"]').textContent = fmt(Math.abs(bal));
      sum.querySelector('.act-stat-note').textContent = bal > 0 ? 'Still to distribute' : bal < 0 ? 'Over the plan' : 'Fully distributed';
      sum.querySelector('.act-stat-balance').classList.toggle('over', bal < 0);
      sum.querySelector('.act-stat-balance').classList.toggle('done', bal === 0);
    }
    // the total is the forecast; when the lines hold more (or there was no forecast) the bigger number is shown in red
    COLS.forEach(k => {
      const over = cur[k] > fc[k];
      const shown = over ? cur[k] : fc[k];
      fcCells[k].textContent = (forecast || shown) ? fmt(shown) : '';
      fcCells[k].classList.toggle('act-over', over);
      fcCells[k].title = over ? `Forecast ${fmt(fc[k])}, now ${fmt(cur[k])} (+${fmt(cur[k] - fc[k])})` : '';
    });
  }

  const sheetUrl = SHEET_URLS[cfg.sheetUrlKey];
  const getTab = async tab => {
    const res = await fetch(`${sheetUrl}?sheet=${encodeURIComponent(tab)}&all=1`);
    return res.json();
  };
  const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

  let lookToken = 0;
  let dateAuto = false; // the date box was filled from the forecast

  function clearLookup(message) {
    if (dateAuto) { form.elements.deliveryDate.value = ''; dateAuto = false; }
    forecast = null; forecastCages = {}; savedLines = 0;
    hint.textContent = message || '';
    hint.classList.remove('err');
    refresh();
  }

  async function lookup() {
    const no = form.elements.hatchNo.value.trim();
    const token = ++lookToken;
    if (!no) { clearLookup(); return; }
    if (!sheetUrl) { clearLookup('Google Sheet is not connected yet.'); hint.classList.add('err'); return; }
    hint.classList.remove('err');
    hint.textContent = 'Loading the forecast…';
    try {
      const [fc, ac] = await Promise.all([getTab(cfg.forecastTab), getTab(cfg.sheetTab).catch(() => ({ ok: false }))]);
      if (token !== lookToken) return;
      if (!fc.ok) throw new Error(fc.error || 'forecast load failed');

      const fRows = fc.rows.filter(r => same(r.hatchNo, no));
      forecast = null; forecastCages = {};
      if (fRows.length) {
        forecast = {};
        places.forEach(p => {
          forecast[p[2]] = fRows.reduce((s, r) => s + cellNum(r[p[2]]), 0);
          const cages = fRows.flatMap(r => cageNames(r[p[2]]));
          forecastCages[p[2]] = cages.length ? 'Cage ' + cages.join(', ') : '';
        });
      }

      savedLines = ac.ok ? ac.rows.filter(r => same(r.hatchNo, no)).length : 0;

      const dateEl = form.elements.deliveryDate;
      const hDate = fRows.length ? String(fRows[0].hatchDate || '').slice(0, 10) : '';
      if (hDate) { dateEl.value = hDate; dateEl.classList.remove('invalid'); dateAuto = true; }
      else if (dateAuto) { dateEl.value = ''; dateAuto = false; }

      const parts = [];
      parts.push(forecast
        ? `Forecast loaded for Hatch No ${no}.`
        : `No forecast found for Hatch No ${no}. Enter the Hatch Date and the actual lines.`);
      if (savedLines) parts.push(`${savedLines} line${savedLines > 1 ? 's are' : ' is'} already saved for this Hatch No.`);
      hint.textContent = parts.join(' ');
      refresh();
    } catch (err) {
      if (token !== lookToken) return;
      clearLookup('Could not load the forecast from the Google Sheet. Please check the Apps Script setup.');
      hint.classList.add('err');
    }
  }

  const hatchEl = form.elements.hatchNo;

  // Hatch No dropdown: the hatches of the plan (forecast tab) that have no actual yet
  async function loadHatchOptions() {
    const first = hatchEl.options[0];
    if (!sheetUrl) return;
    first.textContent = 'Loading hatch numbers…';
    try {
      const [fc, ac] = await Promise.all([getTab(cfg.forecastTab), getTab(cfg.sheetTab).catch(() => ({ ok: false }))]);
      if (!fc.ok) throw new Error(fc.error || 'load failed');
      const done = new Set((ac.ok ? ac.rows : []).map(r => String(r.hatchNo ?? '').trim().toLowerCase()).filter(Boolean));
      const keep = hatchEl.value;
      while (hatchEl.options.length > 1) hatchEl.remove(1);
      const seen = new Set();
      fc.rows.forEach(r => {
        const v = String(r.hatchNo ?? '').trim();
        if (!v || seen.has(v.toLowerCase()) || done.has(v.toLowerCase())) return;
        seen.add(v.toLowerCase());
        hatchEl.add(new Option(v, v));
      });
      hatchEl.value = [...hatchEl.options].some(o => o.value === keep) ? keep : '';
      first.textContent = 'Select Hatch No';
    } catch (err) {
      first.textContent = 'Select Hatch No';
      hint.textContent = 'Could not load the Hatch Nos from the Google Sheet.';
      hint.classList.add('err');
    }
  }
  loadHatchOptions();
  // after a save / clear the list is read again (a hatch that now has an actual must disappear)
  form.addEventListener('reset', () => setTimeout(loadHatchOptions, 3000));

  hatchEl.addEventListener('change', lookup);
  hatchEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lookup(); } });
  form.elements.deliveryDate.addEventListener('input', refresh);

  root.querySelector('.act-add').addEventListener('click', () => addRow(true));

  function resetLines() {
    body.innerHTML = '';
    addRow(false);
    clearLookup();
  }

  // ---------- hooks for the shared form code ----------
  // itemsApi: the shared code saves every returned item as its own row in the sheet
  const itemsApi = {
    collect() {
      const items = [];
      let firstBad = null;
      rows().forEach(tr => {
        if (!isUsed(tr)) return;
        const codeEl = input(tr, 'chicksCode');
        if (!codeEl.value.trim()) { codeEl.classList.add('invalid'); if (!firstBad) firstBad = codeEl; }
        const v = lineValues(tr);
        const item = { chicksCode: codeEl.value.trim() };
        NUM_KEYS.forEach(k => { item[k] = v[k] ? String(v[k]) : ''; });
        item.totalSale = v.totalSale ? String(v.totalSale) : '';
        items.push(item);
      });
      return { items, firstBad };
    }
  };

  setupEntryForm(root, cfg, {
    itemsApi,
    validate() {
      const used = rows().filter(isUsed);
      if (!used.length) return 'Add at least one line.';
      let bad = null;
      used.forEach(tr => {
        if (lineValues(tr).quantity <= 0) { const q = input(tr, 'quantity'); q.classList.add('invalid'); if (!bad) bad = q; }
      });
      if (bad) { bad.focus(); return 'Enter the chick numbers (more than 0) for each line.'; }
      return null;
    }
  });

  // the shared code resets the form after a save and when Clear is pressed
  form.addEventListener('reset', () => setTimeout(resetLines, 0));
  addRow(false);
  refresh();
};