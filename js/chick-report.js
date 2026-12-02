/* Chicks Distribution Report page (read-only)
   Markup:   pages/chick-report.html
   Settings: pages/chick-report.json  (columns, heading colours, the group "HATCHERY OUT CHICKS")
   Data: the "C.Dist.Actual" tab of the Google Sheet (one row per line).

   The table heading looks like the printed hatchery sheet: a title bar, then the coloured column
   headings, where CHICKS CODE and QUANTITY sit under one "HATCHERY OUT CHICKS" heading.
   The From / To dates filter the rows by their date (a date left empty = no limit). */

window.pages = window.pages || {};
window.pages['chick-report'] = (root, cfg) => {
  const url = SHEET_URLS[cfg.sheetUrlKey];
  const fromInput = root.querySelector('.range-from');
  const toInput = root.querySelector('.range-to');
  const msg = root.querySelector('.saved-empty');
  const wrap = root.querySelector('.saved-table-wrap');
  const table = root.querySelector('table');
  const thead = root.querySelector('thead');
  const tbody = root.querySelector('tbody');
  const COLUMNS = cfg.columns;
  setupTableExport(root, table, cfg.title || cfg.sheetTab || 'chicks-report');

  const dotDate = fmtDate; // DD-MM-YYYY
  const num = v => parseFloat(String(v ?? '').replace(/,/g, '')) || 0;
  const fmt = v => (v === '' || v == null ? '' : Number(v).toLocaleString('en-US', AMT));

  let rows = null;

  function showMessage(text, isError = false) {
    msg.textContent = text;
    msg.classList.toggle('err', isError);
    msg.style.display = text ? '' : 'none';
    wrap.style.display = ''; // the headings always stay on the screen
  }

  function cell(tag, text, bg, color, attrs = {}) {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.background = bg;
    el.style.color = color || '#000';
    el.style.textAlign = 'center';
    el.style.position = 'static';
    el.style.padding = '10px 7px';
    el.style.boxShadow = 'inset 0 0 0 0.25px #333'; // thin grid lines, like the printed sheet
    Object.assign(el, attrs);
    return el;
  }

  // coloured headings (a group of columns gets one heading above its columns); no title bar
  function drawHead() {
    thead.innerHTML = '';
    const top = thead.insertRow();
    const sub = [];
    for (let i = 0; i < COLUMNS.length; i++) {
      const c = COLUMNS[i];
      if (c.group) {
        const same = COLUMNS.filter(x => x.group === c.group);
        if (COLUMNS.indexOf(same[0]) === i) top.appendChild(cell('th', c.group, c.bg, c.color, { colSpan: same.length }));
        sub.push(c);
      } else {
        top.appendChild(cell('th', c.label, c.bg, c.color, { rowSpan: 2 }));
      }
    }
    const second = thead.insertRow();
    sub.forEach(c => second.appendChild(cell('th', c.label, c.bg, c.color)));
  }

  function render() {
    drawHead();
    tbody.innerHTML = '';
    table.tFoot?.remove();
    if (!rows) return;
    const from = fromInput.value, to = toInput.value;
    if (from && to && from > to) { showMessage('The From date is after the To date.', true); return; }

    const list = rows
      .map((r, i) => ({ r, i, d: String(r[cfg.dateField] || '').slice(0, 10) }))
      .filter(x => (!from || x.d >= from) && (!to || x.d <= to))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i))
      .map(x => x.r);

    if (!list.length) { showMessage(cfg.emptyText || 'Nothing in this period.'); return; }
    showMessage('');

    const sums = {};
    list.forEach(r => {
      const tr = tbody.insertRow();
      COLUMNS.forEach(c => {
        const td = tr.insertCell();
        td.style.textAlign = 'center';
        td.style.padding = '10px 7px';
        const v = r[c.key];
        if (c.type === 'date') td.textContent = dotDate(v);
        else if (c.type === 'number') {
          td.textContent = v === '' || v == null ? '' : fmt(num(v));
          sums[c.key] = (sums[c.key] || 0) + num(v);
        } else td.textContent = v ?? '';
      });
    });

    const fr = table.createTFoot().insertRow();
    COLUMNS.forEach((c, i) => {
      const td = fr.insertCell();
      td.style.textAlign = 'center';
      td.style.padding = '10px 7px';
      if (c.type === 'number') td.textContent = fmt(sums[c.key] || 0);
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
      render();
    } catch (err) {
      showMessage('Could not load from Google Sheet. Please check the Apps Script setup.', true);
    }
  }

  fromInput.addEventListener('change', render);
  toInput.addEventListener('change', render);
  root.querySelector('.all-btn').addEventListener('click', () => {
    fromInput.value = '';
    toInput.value = '';
    render();
  });
  root.querySelector('.refresh-btn').addEventListener('click', load);
  load();
};
