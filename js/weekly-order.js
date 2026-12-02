/* Weekly Order Sheet page (read-only)
   Markup:   pages/weekly-order.html
   Settings: pages/weekly-order.json
   Data: the "Feed Order Sheet" tab (one row per order line).

   One normal table like the printed order sheet:
   Order No | DATE | NAME OF THE FARM | ITEM | FEED NAME | QUANTITY (50 KG BGS) | TONNAGE | REMARKS
   The From / To dates filter the orders by their date (a date left empty = no limit). */

window.pages = window.pages || {};
window.pages['weekly-order'] = (root, cfg) => {
  const url = SHEET_URLS[cfg.sheetUrlKey];
  // a page without the From / To boxes (e.g. only a Year filter) gets empty stand-ins, so no limit is applied
  const fromInput = root.querySelector('.range-from') || document.createElement('input');
  const toInput = root.querySelector('.range-to') || document.createElement('input');
  const yearSelect = root.querySelector('.year-filter'); // optional: "yearField" in the json = the column holding the year
  const msg = root.querySelector('.saved-empty');
  const wrap = root.querySelector('.saved-table-wrap');
  const thead = root.querySelector('thead');
  const tbody = root.querySelector('tbody');
  const table = root.querySelector('table');
  setupTableExport(root, table, cfg.sheetTab || 'farm-report');
  const COLUMNS = cfg.columns; // [key, heading, type]
  table.classList.toggle('plain-rows', !!cfg.plainRows); // "plainRows": true in the json = every row the same colour (no two-tone)
  table.classList.toggle('center-cells', !!cfg.centerCells); // "centerCells": true in the json = all text centred

  const p2 = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const dotDate = fmtDate; // DD-MM-YYYY
  const num = v => parseFloat(String(v ?? '').replace(/,/g, '')) || 0;
  const fmt = v => (v === '' || v == null ? '' : Number(v).toLocaleString('en-US', AMT));

  // The same code runs the Input Plan page (see js/input-plan.js); the json tells what is different:
  //   dateField     the column the From / To dates filter (default deliveryDate)
  //   defaultRange  "month" (default) = starts with this month, "all" = starts with every date
  //   emptyText     message when nothing is in the period
  const dateField = cfg.dateField || 'deliveryDate';
  const now = new Date();
  if (cfg.defaultRange !== 'all') {
    fromInput.value = iso(new Date(now.getFullYear(), now.getMonth(), 1));
    toInput.value = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  }

  let rows = null; // rows of the sheet tab

  function showMessage(text, isError = false) {
    msg.textContent = text;
    msg.classList.toggle('err', isError);
    msg.style.display = text ? '' : 'none';
    wrap.style.display = ''; // the table (with its headings) always stays on the screen
  }

  function headCell(label, type, align) {
    const th = document.createElement('th');
    th.textContent = label;
    if (align) th.style.textAlign = align; // 4th value of a column in the json: "left" / "center" / "right"
    if (type === 'number' || type === 'qty') th.className = 'num';
    if (cfg.headColor) { th.style.background = cfg.headColor; th.style.color = cfg.headTextColor || '#fff'; }
    return th;
  }

  // 5th value of a column in the json = the heading that sits above it (e.g. "Female" over three columns).
  // Columns with no group get one tall heading; columns with the same group share one heading above them.
  function drawHead() {
    thead.innerHTML = '';
    const grouped = COLUMNS.some(c => c[4]);
    const top = thead.insertRow();
    if (!grouped) {
      COLUMNS.forEach(([, label, type, align]) => top.appendChild(headCell(label, type, align)));
      return;
    }
    const sub = thead.insertRow();
    for (let i = 0; i < COLUMNS.length; i++) {
      const [, label, type, align, group] = COLUMNS[i];
      if (!group) {
        const th = headCell(label, type, align);
        th.rowSpan = 2;
        top.appendChild(th);
      } else {
        if (COLUMNS[i - 1] && COLUMNS[i - 1][4] === group) { sub.appendChild(headCell(label, type, align)); continue; }
        let n = 0;
        while (COLUMNS[i + n] && COLUMNS[i + n][4] === group) n++;
        const g = headCell(group, 'text', 'center');
        g.colSpan = n;
        // "groupHeadColor" / "groupHeadTextColor" in the json = colours of the group headings (Female / Male)
        if (cfg.groupHeadColor) { g.style.background = cfg.groupHeadColor; g.style.color = cfg.groupHeadTextColor || '#fff'; }
        g.style.fontWeight = '700';
        top.appendChild(g);
        sub.appendChild(headCell(label, type, align));
      }
    }
  }

  function render() {
    tbody.innerHTML = '';
    table.tFoot?.remove();
    if (!rows) return;
    const from = fromInput.value, to = toInput.value;
    if (from && to && from > to) { showMessage('The From date is after the To date.', true); return; }

    // date order; lines of the same date keep the order of the sheet
    const list = rows
      .map((r, i) => ({ r, i, d: String(r[dateField] || '').slice(0, 10) }))
      .filter(x => (!from || x.d >= from) && (!to || x.d <= to))
      .filter(x => !yearSelect || !yearSelect.value || String(x.r[cfg.yearField]) === yearSelect.value)
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i))
      .map(x => x.r);

    if (!list.length) { showMessage(cfg.emptyText || 'No orders in this period.'); return; }
    showMessage('');

    const sums = {};
    // "mergeKeys" in the json: rows next to each other with the same value in that column (e.g. the Year)
    // show it once, in one tall cell
    const mergeKeys = cfg.mergeKeys || [];
    const span = {}; // rowIndex -> { key: number of rows } for the first row of a run, 0 for the rows that follow
    mergeKeys.forEach(k => {
      let start = 0;
      list.forEach((r, i) => {
        if (i > 0 && String(r[k] ?? '') === String(list[i - 1][k] ?? '')) { (span[i] = span[i] || {})[k] = 0; span[start][k]++; }
        else { start = i; (span[i] = span[i] || {})[k] = 1; }
      });
    });
    list.forEach((r, ri) => {
      const tr = tbody.insertRow();
      COLUMNS.forEach(([key, , type, align]) => {
        const merged = span[ri] && span[ri][key] !== undefined;
        if (merged && span[ri][key] === 0) return; // covered by the cell above
        const td = tr.insertCell();
        if (merged && span[ri][key] > 1) { td.rowSpan = span[ri][key]; td.style.verticalAlign = 'middle'; }
        if (align) td.style.textAlign = align;
        const v = r[key];
        if (type === 'date') td.textContent = dotDate(v);
        else if (type === 'daymonth') {
          // DD-MMM, e.g. 19-Nov (the year has its own column)
          const m = String(v || '').match(/^\d{4}-(\d{2})-(\d{2})/);
          const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          td.textContent = m ? `${m[2]}-${mon[Number(m[1]) - 1]}` : String(v || '');
        }
        else if (type === 'number') {
          td.className = 'num';
          td.textContent = v === '' || v == null ? '' : fmt(num(v));
          sums[key] = (sums[key] || 0) + num(v);
        } else if (type === 'qty') {
          // a number is formatted; an entry like "Cage 07-50000, Cage 08-30000" is shown one per line
          td.className = 'num';
          if (typeof v === 'number') td.textContent = fmt(v);
          else { td.textContent = String(v ?? '').replace(/,\s*/g, '\n'); td.style.whiteSpace = 'pre-line'; }
        } else td.textContent = v ?? '';
      });
    });

    const fr = table.createTFoot().insertRow();
    COLUMNS.forEach(([key, , type, align], i) => {
      const td = fr.insertCell();
      if (align) td.style.textAlign = align;
      if (type === 'number') { td.className = 'num'; td.textContent = fmt(sums[key] || 0); }
      else if (i === 0) td.textContent = `Total (${list.length})`;
    });
  }

  async function load() {
    drawHead();
    if (!url) { showMessage('Google Sheet is not connected yet.', true); return; }
    tbody.innerHTML = '';
    table.tFoot?.remove();
    showMessage('Loading…');
    try {
      const res = await fetch(`${url}?sheet=${encodeURIComponent(cfg.sheetTab)}&all=1`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'load failed');
      rows = json.rows;
      if (yearSelect) {
        // the years found in the sheet, newest first (the chosen year is kept when the list is reloaded)
        // "defaultYear": "current" in the json = the page opens on the current year (it is listed even with no rows yet)
        const keep = yearSelect.dataset.touched ? yearSelect.value : (cfg.defaultYear === 'current' ? String(new Date().getFullYear()) : '');
        const found = rows.map(r => String(r[cfg.yearField] ?? '').trim()).filter(Boolean);
        if (cfg.defaultYear === 'current') found.push(String(new Date().getFullYear()));
        const years = [...new Set(found)].sort().reverse();
        yearSelect.innerHTML = '';
        yearSelect.add(new Option('All years', ''));
        years.forEach(y => yearSelect.add(new Option(y, y)));
        yearSelect.value = years.includes(keep) ? keep : '';
      }
      render();
    } catch (err) {
      showMessage('Could not load from Google Sheet. Please check the Apps Script setup.', true);
    }
  }

  fromInput.addEventListener('change', render);
  toInput.addEventListener('change', render);
  yearSelect?.addEventListener('change', () => { yearSelect.dataset.touched = '1'; render(); }); // after a choice, Refresh keeps it
  root.querySelector('.all-btn')?.addEventListener('click', () => {
    fromInput.value = '';
    toInput.value = '';
    if (yearSelect) yearSelect.value = '';
    render();
  });
  root.querySelector('.refresh-btn').addEventListener('click', load);
  load();
};
