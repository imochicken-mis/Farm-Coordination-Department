/* Chicks Distribution Forecast page (Google Sheet tab "C.Dist.Forecast")
   Form markup:  pages/chick-forecast.html
   Settings:     pages/chick-forecast.json  (the places: "destinations", table columns ...)
   Shared logic: js/entry-form.js (save, table, filters, sign in)

   One row per hatch date. Every place has one cage: the chick count (required) and the cage number
   (optional). It is saved in the place's cell as  "Cage 07-50000"  (or just  "50000"  without a cage
   number) and the Total is calculated.
   More cages of the same place: save again with the same hatch date. The Apps Script adds them to that
   date's row, so the cell becomes  "Cage 07-50000, Cage 08-30000".
   To add another place: add it to "destinations" and "columns" in the json, to the sheet header, and to
   TABS / MERGE_BY in the Apps Script. */

window.pages = window.pages || {};
window.pages['chick-forecast'] = (root, cfg) => {
  const form = root.querySelector('form');
  const groupsEl = root.querySelector('.dist-groups');
  const grandEl = root.querySelector('.cf-grand-value');
  const dests = cfg.destinations;
  const fmt = n => n.toLocaleString('en-US', AMT);

  // hidden fields that carry the text of every place and the total to the shared save code
  [...dests.map(d => d.key), 'total'].forEach(name => {
    const h = document.createElement('input');
    h.type = 'hidden';
    h.name = name;
    form.appendChild(h);
  });

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // ---------- one table: Farm / Others | Cage No | Qty, one row for every place ----------
  const table = el('table', 'cf-table');
  table.innerHTML = '<thead><tr><th>Farm / Others</th><th>Cage No</th><th>Qty</th></tr></thead>';
  groupsEl.appendChild(table);

  // every place has its own tbody that holds its cage row(s)
  const blocks = dests.map(d => {
    const rows = document.createElement('tbody');
    table.appendChild(rows);
    return { key: d.key, label: d.label, rows };
  });

  // one cage row. The first row of a place carries the name (with a + button); the rows added with + have a x button
  function addRow(b, focus) {
    const first = !b.rows.querySelector('.cage-row');
    const row = document.createElement('tr');
    row.className = 'cage-row';
    const no = document.createElement('input');
    no.type = 'text';
    no.className = 'cage-no';
    no.placeholder = '07';
    no.title = 'Cage number (optional)';
    no.autocomplete = 'off';
    no.setAttribute('aria-label', b.label + ': cage number');
    const count = document.createElement('input');
    count.type = 'number';
    count.className = 'cage-count';
    count.min = '1';
    count.step = '1';
    count.placeholder = 'Chicks';
    count.setAttribute('aria-label', b.label + ': chick count');
    const tdNo = document.createElement('td');
    tdNo.appendChild(no);
    const tdCount = document.createElement('td');
    tdCount.appendChild(count);
    if (first) {
      const name = el('th', 'dist-name');
      name.scope = 'row';
      name.appendChild(el('span', 'dist-label', b.label));
      const plus = el('button', 'cage-add', '+');
      plus.type = 'button';
      plus.title = 'Add another cage for ' + b.label;
      plus.setAttribute('aria-label', 'Add another cage for ' + b.label);
      plus.addEventListener('click', () => addRow(b, true));
      name.appendChild(plus);
      b.nameCell = name;
      row.appendChild(name);
    } else {
      const del = el('button', 'cage-del', '×');
      del.type = 'button';
      del.title = 'Remove this cage';
      del.setAttribute('aria-label', 'Remove this cage');
      del.addEventListener('click', () => { row.remove(); b.nameCell.rowSpan = b.rows.querySelectorAll('.cage-row').length; refreshTotals(); });
      tdCount.appendChild(del);
      tdCount.classList.add('has-del');
    }
    row.append(tdNo, tdCount);
    row.addEventListener('input', e => { e.target.classList.remove('invalid'); refreshTotals(); });
    b.rows.appendChild(row);
    b.nameCell.rowSpan = b.rows.querySelectorAll('.cage-row').length;
    if (focus) no.focus();
  }

  const readRows = b => [...b.rows.querySelectorAll('.cage-row')].map(r => ({
    row: r,
    no: r.querySelector('.cage-no').value.trim(),
    count: r.querySelector('.cage-count').value.trim()
  }));

  let overWarned = false;   // the notification shows once each time the total goes over the forecast
  function refreshTotals() {
    let all = 0;
    blocks.forEach(b => {
      const sum = readRows(b).reduce((s, r) => s + (Number(r.count) > 0 ? Number(r.count) : 0), 0);
      all += sum;
    });
    grandEl.textContent = fmt(all);
    // Forecast typed next to Hatch No:  "forecast / what the table adds up to";  over the forecast = red + a notification
    const fc = Number(String(form.elements.forecastQty?.value || '').replace(/,/g, ''));
    const hint = root.querySelector('.cf-forecast-hint');
    if (hint) {
      const over = fc > 0 && all > fc;
      hint.textContent = '/ ' + fmt(all);
      hint.classList.toggle('err', over);
      if (over && !overWarned) showToast('The total (' + fmt(all) + ') is more than the forecast (' + fmt(fc) + ') by ' + fmt(all - fc) + '.', 'warning', 5000);
      overWarned = over;
      // progress bar + a short note under the number
      const bar = root.querySelector('.cf-fc-bar');
      const note = root.querySelector('.cf-fc-note');
      const pct = fc > 0 ? Math.min(100, all / fc * 100) : 0;
      if (bar) { bar.firstElementChild.style.width = pct + '%'; bar.classList.toggle('over', over); bar.classList.toggle('full', fc > 0 && all === fc); }
      if (note) {
        note.textContent = fc > 0 ? (over ? fmt(all - fc) + ' over the forecast' : all === fc ? 'Forecast completed' : fmt(fc - all) + ' left to distribute') : 'Type the forecast, the table total follows it';
        note.classList.toggle('err', over);
      }
    }
    return all;
  }

  function resetBlocks() {
    blocks.forEach(b => { b.rows.innerHTML = ''; addRow(b, false); });
    refreshTotals();
  }

  // ---------- hooks used by the shared form code ----------
  setupEntryForm(root, cfg, {
    // writes the hidden fields just before the form is read
    beforeSubmit() {
      let total = 0;
      blocks.forEach(b => {
        const parts = [];
        readRows(b).forEach(r => {
          if (!(Number(r.count) > 0)) return;
          const n = Math.round(Number(r.count));
          parts.push(r.no ? `Cage ${r.no}-${n}` : String(n)); // the cage number is optional
          total += n;
        });
        form.elements[b.key].value = parts.join(', ');
      });
      form.elements.total.value = String(total);
    },

    // a cage without a chick count, or nothing at all, stops the save with a message
    validate() {
      let used = 0;
      let firstBad = null;
      blocks.forEach(b => readRows(b).forEach(r => {
        if (r.no === '' && r.count === '') return;
        const countOk = r.count !== '' && Number.isFinite(Number(r.count)) && Number(r.count) > 0;
        if (!countOk) {
          const bad = r.row.querySelector('.cage-count');
          bad.classList.add('invalid');
          if (!firstBad) firstBad = bad;
        } else {
          used++;
        }
      }));
      if (firstBad) { firstBad.focus(); return 'Enter the chick count (more than 0) for each cage.'; }
      if (!used) return 'Enter the chick count of at least one place.';
      return null;
    }
  });

  // the forecast is typed as a plain number; when the box is left it shows as 100,000.00
  const fcBox = form.elements.forecastQty;
  fcBox?.addEventListener('input', () => { fcBox.value = fcBox.value.replace(/[^0-9.,]/g, ''); refreshTotals(); });
  fcBox?.addEventListener('focus', () => { fcBox.value = fcBox.value.replace(/,/g, ''); });
  fcBox?.addEventListener('blur', () => { const n = Number(fcBox.value.replace(/,/g, '')); fcBox.value = n > 0 ? fmt(n) : ''; refreshTotals(); });

  // the shared code resets the form after a save and when Clear is pressed
  form.addEventListener('reset', () => setTimeout(resetBlocks, 0));
  resetBlocks();
};
