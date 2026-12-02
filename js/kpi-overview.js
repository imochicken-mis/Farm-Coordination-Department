/* KPI Overview: monthly values from KPI1/KPI2 and yearly value from KPI3. */
window.pages = window.pages || {};
window.pages['kpi-overview'] = root => {
  const url = typeof SHEET_URLS !== 'undefined' ? SHEET_URLS.feedOrder : '';
  const now = new Date();
  const kpi3Year = String(now.getFullYear());
  let currentYear = String(now.getFullYear());
  let currentMonth = now.toLocaleString('en-US', { month: 'long' });
  let currentMonthKey = currentMonth.toLowerCase();

  // The month and status picked earlier are kept while the tab is open (the KPI detail pages use the same month)
  const store = {
    get: key => { try { return sessionStorage.getItem(key) || ''; } catch (e) { return ''; } },
    set: (key, value) => { try { sessionStorage.setItem(key, value); } catch (e) { /* ignore */ } }
  };
  const savedMonth = store.get('kpiMonth');
  if (/^\d{4}-\d{2}$/.test(savedMonth)) {
    currentYear = savedMonth.slice(0, 4);
    currentMonth = new Date(2000, +savedMonth.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long' });
    currentMonthKey = currentMonth.toLowerCase();
  }

  // the pill in the heading banner shows the selected month
  // the top header bar is hidden on this page, so the sidebar show / hide button lives in the banner
  root.querySelector('[data-kb-toggle]')?.addEventListener('click', () => document.getElementById('toggle')?.click());
  const heroPill = root.querySelector('[data-kpi-hero-period]');
  const heroYear = root.querySelector('[data-kpi-hero-year]');
  const showHeroPeriod = () => {
    if (heroPill) heroPill.textContent = `${currentMonth} ${currentYear}`;
    if (heroYear) heroYear.textContent = `KPI ${currentYear}`;
  };
  showHeroPeriod();

  // status filter next to the month picker: All / Achieved / Not Achieved
  const statusSelect = root.querySelector('[data-kpi-filter-status]');
  if (statusSelect && ['ok', 'bad'].includes(store.get('kpiStatus'))) statusSelect.value = store.get('kpiStatus');
  const applyStatusFilter = () => {
    const want = (statusSelect && statusSelect.value) || 'all';
    let shown = 0;
    root.querySelectorAll('.kpi-overview-tile').forEach(tile => {
      const state = tile.classList.contains('kpi-tile-ok') ? 'ok' : tile.classList.contains('kpi-tile-bad') ? 'bad' : 'none';
      const show = want === 'all' || state === want;   // a KPI with no data yet only shows under "All KPIs"
      tile.hidden = !show;
      if (show) shown++;
    });
    const empty = root.querySelector('[data-kpi-filter-empty]');
    if (empty) empty.hidden = shown > 0;
  };
  // skeleton loading: a tile shimmers while its KPI sheet is being read
  const setLoading = (key, on) => {
    const tile = root.querySelector(`[data-kpi-overview-value="${key}"]`)?.closest('.kpi-overview-tile');
    if (tile) tile.classList.toggle('is-loading', on);
  };
  const setValue = (key, value, period) => {
    setRing(key, value);
    setLoading(key, false);
    const valueEl = root.querySelector(`[data-kpi-overview-value="${key}"]`);
    const periodEl = root.querySelector(`[data-kpi-overview-period="${key}"]`);
    if (valueEl) {
      const target = /%$/.test(String(value)) ? parseFloat(value) : NaN;

      cancelAnimationFrame(valueEl._raf);
      if (Number.isFinite(target) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const start = performance.now(), dur = 900;
        const tick = t => {
          const p = Math.min(1, (t - start) / dur), eased = 1 - Math.pow(1 - p, 3);
          valueEl.textContent = `${(target * eased).toFixed(2)}%`;
          if (p < 1) valueEl._raf = requestAnimationFrame(tick);
        };
        valueEl._raf = requestAnimationFrame(tick);
      } else valueEl.textContent = value;

    }
    if (periodEl) {
      const STANDARD = 100; // Achieved when the KPI is this % or more
      const tile = periodEl.closest('.kpi-overview-tile');
      periodEl.classList.remove('kpi-ok', 'kpi-bad');
      if (tile) tile.classList.remove('kpi-tile-ok', 'kpi-tile-bad');
      if (/%$/.test(String(value))) {
        const ok = parseFloat(value) >= STANDARD;
        periodEl.textContent = ok ? 'Achieved' : 'Not Achieved';
        periodEl.classList.add(ok ? 'kpi-ok' : 'kpi-bad');
        if (tile) tile.classList.add(ok ? 'kpi-tile-ok' : 'kpi-tile-bad');
      } else {
        periodEl.textContent = /unable|missing|update|no data/i.test(period) ? period : '';
      }
    }

    applyStatusFilter();
  };
  // Donut under the numbers: the share (%) of the target, drawn in the tile's status colour
  const setRing = (key, value) => {
    const host = root.querySelector(`[data-kpi-donut="${key}"]`);
    if (!host) return;
    const pct = /%$/.test(String(value)) ? parseFloat(value) : NaN;
    const R = 46, C = 2 * Math.PI * R;
    const frac = Number.isFinite(pct) ? Math.max(0, Math.min(1, pct / 100)) : 0;
    // gauge look: outer dotted scale (60 ticks), soft track, gradient arc with round ends and a soft glow
    const gid = 'kpiRing-' + key;
    const text = Number.isFinite(pct)
      ? `<b>${String(value).replace('%', '')}</b><i>%</i>`
      : '<b>-</b>';
    host.innerHTML =
      '<svg viewBox="0 0 120 120" aria-hidden="true">' +
        `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="kr-s1"/><stop offset="1" class="kr-s2"/></linearGradient></defs>` +
        '<circle class="kpi-ring-scale" cx="60" cy="60" r="57"/>' +
        `<circle class="kpi-ring-track" cx="60" cy="60" r="${R}"/>` +
        `<circle class="kpi-ring-arc" cx="60" cy="60" r="${R}" stroke="url(#${gid})" stroke-dasharray="0 ${C.toFixed(2)}"/>` +
      '</svg>' +
      `<span class="kpi-ring-text">${text}</span>`;
    const arc = host.querySelector('.kpi-ring-arc');
    requestAnimationFrame(() => requestAnimationFrame(() => {
      arc.setAttribute('stroke-dasharray', (C * frac).toFixed(2) + ' ' + C.toFixed(2));
    }));
  };
  const setDetail = (key, top, bottom, label) => {
    const valueEl = root.querySelector(`[data-kpi-overview-value="${key}"]`);
    const tile = valueEl && valueEl.closest('.kpi-overview-tile');
    if (!tile) return;
    let box = tile.querySelector('.kpi-overview-calc');
    if (!box) {
      box = document.createElement('div');
      box.className = 'kpi-overview-calc';
      tile.appendChild(box);
    }
    const has = v => v !== undefined && v !== null && String(v).trim() !== '' && Number.isFinite(Number(v));
    box.innerHTML = has(top) && has(bottom)
      ? (() => {
          // 'On-time orders / Total orders' -> each number gets its own label, side by side (no slash between them)
          const [l1, l2] = String(label).split(' / ');
          return `<div class="kpi-calc-stat"><b>${Number(top)}</b><span>${l1}</span></div><div class="kpi-calc-sep"></div><div class="kpi-calc-stat"><b>${Number(bottom)}</b><span>${l2 || ''}</span></div>`;
        })()
      : '';
  };
  const num = value => {
    const n = Number(String(value ?? '').replace(/[%,$,]/g, '').trim());
    return Number.isFinite(n) ? n : 0;
  };
  const percent = value => {
    const raw = String(value ?? '').trim();
    if (!raw || raw.startsWith('#')) return '-';
    const n = num(raw);
    return `${(raw.includes('%') ? n : n <= 1 ? n * 100 : n).toFixed(2)}%`;
  };
  const monthMatches = row => String(row.month ?? '').trim().toLowerCase() === currentMonthKey
    && String(row.year ?? '').trim() === currentYear;
  const load = async (sheet, key, yearly = false) => {
    if (!url) { setValue(key, '-', 'Google Sheet URL missing'); return; }
    setLoading(key, true);
    const period = yearly ? `${kpi3Year} annual` : `${currentMonth} ${currentYear}`;
    try {
      const response = await fetch(`${url}?sheet=${encodeURIComponent(sheet)}&all=1`);
      const json = await response.json();
      if (!json.ok) throw new Error(json.error || 'Unable to load KPI data');
      const rows = Array.isArray(json.rows) ? json.rows : [];
      let row;
      if (yearly) {
        // KPI3: one row per year (columns A:D), value in the KPI column
        row = rows.find(r => String(r.year ?? '').trim() === kpi3Year);
        setValue(key, row ? percent(row.kpi) : '-', row ? period : `${period} (no data)`);
        setDetail(key, row?.actualBatches, row?.scheduleBatches, 'Actual batches / Scheduled batches');
      } else {
        // KPI1 (L:P) / KPI2 (K:O): the monthly summary table, matched by its own Year + Month
        row = rows.find(r => String(r.kpiPercent ?? '').trim() !== ''
          && String(r.summaryYear ?? '').trim() === currentYear
          && String(r.summaryMonth ?? '').trim().toLowerCase() === currentMonthKey);
        setValue(key, row ? percent(row.kpiPercent) : '-', row ? period : `${period} (no data)`);
        setDetail(key, row?.onTime, row?.orderCount,
          sheet === 'KPI1' ? 'On-time orders / Total orders' : 'On-time hatches / Total hatches');
      }
    } catch (error) {
      console.error(`Could not load ${sheet}`, error);
      setValue(key, '-', 'Unable to load');
    }
  };
  load('KPI1', 'kpi1');
  load('KPI2', 'kpi2');
  load('KPI3', 'kpi3', true);

  const monthInput = root.querySelector('[data-kpi-filter-month]');

  const thisMonthValue = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (monthInput) monthInput.value = /^\d{4}-\d{2}$/.test(savedMonth) ? savedMonth : thisMonthValue;
  const applyFilter = () => {
    const v = (monthInput && monthInput.value) || thisMonthValue;
    store.set('kpiMonth', v);
    const [y, m] = v.split('-').map(Number);
    currentYear = String(y);
    currentMonth = new Date(2000, m - 1, 1).toLocaleString('en-US', { month: 'long' });
    currentMonthKey = currentMonth.toLowerCase();
    showHeroPeriod();
    load('KPI1', 'kpi1');
    load('KPI2', 'kpi2');
  };
  monthInput?.addEventListener('change', applyFilter);
  statusSelect?.addEventListener('change', () => { store.set('kpiStatus', statusSelect.value); applyStatusFilter(); });

  // Click a KPI card (or press Enter / Space on it) to open that KPI's own page
  root.querySelectorAll('[data-kpi-open]').forEach(tile => {
    const open = () => {
      if (monthInput && monthInput.value) store.set('kpiMonth', monthInput.value);
      location.hash = '#' + tile.dataset.kpiOpen;
    };
    tile.addEventListener('click', open);
    tile.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
  });
};
