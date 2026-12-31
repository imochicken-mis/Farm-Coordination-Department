/* KPI detail page: ONE common page (pages/kpi-detail.html) for #kpi-1, #kpi-2 and #kpi-3.
   Top: the banner. Below it: 4 cards (KPI Value, Standard, Status, Variance).
   Which KPI was opened is in `kpi` ("kpi-1" | "kpi-2" | "kpi-3").
   KPI Overview keeps the month it shows in sessionStorage "kpiMonth" (yyyy-mm); the same month is used here.
   KPI 01: tab KPI1 (monthly)   KPI 02: tab KPI2 (monthly)   KPI 03: tab KPI3 (yearly) */
window.pages = window.pages || {};
window.pages['kpi-detail'] = root => {
  const kpi = location.hash.slice(1);
  root.dataset.kpi = kpi;
  const STANDARD = 100; // Achieved when the KPI is this % or more

  // ---------- banner ----------
  // banner texts: tag, title (bold), second part of the title, one-line description
  const BANNER = {
    'kpi-1': ['KPI 01', 'Feed Procurement', 'Timeliness (%)', 'Measures whether feed purchases are arranged before required delivery date'],
    'kpi-2': ['KPI 02', 'Chick Distribution', 'Schedule Compliance (%)', 'Measures whether chicks are distributed on the scheduled hatch date in the scheduled quantity'],
    'kpi-3': ['KPI 03', 'Parent Chick Procurement', 'Plan Compliance (%)', 'Measures whether parent chick batches are received as scheduled in the procurement plan']
  };
  const [tag, title, sub, desc] = BANNER[kpi] || ['', '', '', ''];
  // the top header bar is hidden on this page, so the sidebar show / hide button lives in the banner
  root.querySelector('[data-kb-toggle]')?.addEventListener('click', () => document.getElementById('toggle')?.click());
  const put = (selector, text) => { const el = root.querySelector(selector); if (el) el.textContent = text; };
  put('[data-kb-tag]', tag);
  put('[data-kb-title]', title);
  put('[data-kb-sub]', sub);
  put('[data-kb-desc]', desc);
  // how the KPI value is calculated
  const FORMULA = {
    'kpi-1': ['Feed Orders Delivered On Time', 'Total Feed Orders'],
    'kpi-2': ['On Time Deliveries', 'Total Deliveries'],
    'kpi-3': ['Batches Procured as scheduled', 'Planned Batches']
  };
  put('[data-kb-top]', (FORMULA[kpi] || ['', ''])[0]);
  put('[data-kb-bottom]', (FORMULA[kpi] || ['', ''])[1]);

  // previous / next KPI buttons above the home button (KPI 01 has no previous, KPI 03 has no next)
  const ORDER = ['kpi-1', 'kpi-2', 'kpi-3'];
  const pos = ORDER.indexOf(kpi);
  const link = (selector, target) => {
    const el = root.querySelector(selector);
    if (!el) return;
    el.classList.toggle('is-off', !target);
    if (target) el.setAttribute('href', '#' + target); else el.removeAttribute('href');
    el.setAttribute('aria-disabled', String(!target));
  };
  link('[data-kb-prev]', pos > 0 ? ORDER[pos - 1] : '');
  link('[data-kb-next]', pos >= 0 && pos < ORDER.length - 1 ? ORDER[pos + 1] : '');

  // ---------- cards ----------
  const SHEET = { 'kpi-1': 'KPI1', 'kpi-2': 'KPI2', 'kpi-3': 'KPI3' }[kpi];
  const stored = key => { try { return sessionStorage.getItem(key) || ''; } catch (e) { return ''; } };
  const now = new Date();
  const saved = stored('kpiMonth');
  let ym = /^\d{4}-\d{2}$/.test(saved) ? saved : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let year = '';
  let month = '';
  const setPeriod = value => {
    ym = value;
    year = ym.slice(0, 4);
    month = new Date(2000, +ym.slice(5) - 1, 1).toLocaleString('en-US', { month: 'long' }).toLowerCase();
  };
  setPeriod(ym);
  // The KPI value is read from the sheet's own KPI % column, the same way as on the KPI Overview cards:
  // 0.6667 (or "66.67%") -> 66.67 ; an error cell such as #DIV/0! -> no value
  const num = value => {
    const n = Number(String(value ?? '').replace(/[%,$,]/g, '').trim());
    return Number.isFinite(n) ? n : 0;
  };
  const percentOf = value => {
    const raw = String(value ?? '').trim();
    if (!raw || raw.startsWith('#')) return null;
    const n = num(raw);
    return raw.includes('%') ? n : n <= 1 ? n * 100 : n;
  };

  const card = name => root.querySelector(`[data-kd="${name}"]`);
  const setCards = pct => {
    const state = pct === null ? 'none' : pct >= STANDARD ? 'ok' : 'bad';
    const variance = pct === null ? null : pct - STANDARD;       // percentage points above (+) or below (-) the standard

    // text of a card; `red` swaps its green colours for red (Not Achieved / below the standard)
    const setCard = (name, text, red) => {
      const el = card(name);
      if (!el) return;
      el.querySelector('strong').textContent = text;
      el.classList.toggle('kd-red', !!red);
    };
    setCard('status', state === 'ok' ? 'Achieved' : state === 'bad' ? 'Not Achieved' : '-', state === 'bad');
    setCard('value', pct === null ? '-' : `${pct.toFixed(2)}%`, state === 'bad');
    setCard('standard', `${STANDARD}%`);
    setCard('variance', variance === null ? '-'
      : `${variance > 0 ? '+' : variance < 0 ? '−' : ''}${Math.abs(variance).toFixed(2)}%`, variance !== null && variance < 0);
    put('[data-kd-period]', kpi === 'kpi-3' ? 'This Year' : 'This Month');
    showActualFormula(pct);
  };
  // the same formula with the real numbers of the selected month (KPI 03: year), shown in the right half of the glass card
  const showActualFormula = pct => {
    let top = '-', bottom = '-';
    if (rowsCache) {
      if (kpi === 'kpi-3') {
        const row = rowsCache.find(r => String(r.year ?? '').trim() === year);
        if (row && String(row.scheduleBatches ?? '').trim() !== '') { top = String(num(row.actualBatches)); bottom = String(num(row.scheduleBatches)); }
      } else {
        const row = rowsCache.find(r => String(r.kpiPercent ?? '').trim() !== ''
          && String(r.summaryYear ?? '').trim() === year
          && String(r.summaryMonth ?? '').trim().toLowerCase() === month);
        if (row && String(row.orderCount ?? '').trim() !== '') { top = String(num(row.onTime)); bottom = String(num(row.orderCount)); }
      }
    }
    put('[data-kb-atop]', top);
    put('[data-kb-abottom]', bottom);
    put('[data-kb-aresult]', pct === null ? '-' : pct.toFixed(2) + '%');
    put('[data-kb-ptitle]', kpi === 'kpi-3' ? '· ' + year : '· ' + (month.charAt(0).toUpperCase() + month.slice(1)) + ' ' + year);
  };

  // month cell -> full English name ("Oct", "10", "2026-10-01", "october" all become "October")
  const NAMES = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString('en-US', { month: 'long' }));
  const monthName = v => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    const iso = s.match(/^\d{4}-(\d{1,2})/);
    const n = iso ? Number(iso[1]) : (/^\d{1,2}$/.test(s) ? Number(s) : 0);
    if (n >= 1 && n <= 12) return NAMES[n - 1];
    const hit = NAMES.find(m => m.toLowerCase().startsWith(s.slice(0, 3).toLowerCase()));
    return hit || s;
  };
  // blank Year / Month cells (merged cells in the sheet) take the value of the row above; month names are normalised
  const normalizeRows = rows => {
    let y = '', m = '';
    return rows.map(r => {
      const o = { ...r };
      if (String(o.year ?? '').trim() !== '') y = String(o.year).trim();
      if (String(o.month ?? '').trim() !== '') m = monthName(o.month);
      o.year = y; o.month = m;
      if (String(o.summaryMonth ?? '').trim() !== '') o.summaryMonth = monthName(o.summaryMonth);
      return o;
    });
  };
  let rowsCache = null;            // the KPI sheet is read once; changing the month only re-calculates
  const compute = () => {
    if (kpi === 'kpi-3') {
      // KPI3: one row per year, the value is in the "kpi" column
      const row = rowsCache.find(r => String(r.year ?? '').trim() === year);
      return row ? percentOf(row.kpi) : null;
    }
    // KPI1 / KPI2: the monthly summary row (its own Year + Month), the value is in the "kpiPercent" column
    const row = rowsCache.find(r => String(r.kpiPercent ?? '').trim() !== ''
      && String(r.summaryYear ?? '').trim() === year
      && String(r.summaryMonth ?? '').trim().toLowerCase() === month);
    return row ? percentOf(row.kpiPercent) : null;
  };
  const load = async () => {
    const base = typeof SHEET_URLS !== 'undefined' ? SHEET_URLS.feedOrder : '';
    if (!base || !SHEET) { setCards(null); return; }
    try {
      const response = await fetch(`${base}?sheet=${encodeURIComponent(SHEET)}&all=1`);
      const json = await response.json();
      if (!json.ok) throw new Error(json.error || 'Unable to load KPI data');
      rowsCache = normalizeRows(Array.isArray(json.rows) ? json.rows : []);
      setCards(compute());          // uses the month that is selected now (it may have been changed while loading)
      drawChart();
      drawLine();
      drawWeek();
      drawYear();
    } catch (error) {
      console.error(`Could not load ${SHEET}`, error);
      setCards(null);
    }
  };

  // ---------- the first chart: planned vs actual, one pair of columns per order (KPI 01) / per hatch (KPI 02) ----------
  // Two columns per group. Under them: the planned date and the actual date, and between the two dates how many days late / early.
  // KPI 01: Expected Order (teal) vs Actual (dark), in bags.   KPI 02: Forecast (yellow) vs Actual (blue), in chicks.
  const CHART = {
    'kpi-1': {
      kicker: 'Order-wise delivery', title: 'Expected Order vs Actual', names: ['Expected Order', 'Actual'], dateNames: ['Expected Date', 'Actual Date'],
      unit: 'bags', axis: 'BAGS', cat: 'Order', delay: 'Delivery', empty: 'No order data for the selected month.', totals: ['Total Expected', 'Total Actual'],
      tl: ['PO No', 'Expected Date', 'Actual Date', 'Order Bag', 'Actual Bag'],
      id: r => r.orderNo, a: r => num(r.bagQty), b: r => num(r.bag), d1: r => r.expectedDeliveryDate, d2: r => r.grn,
      c1: ['#19c3b2', '#0e9c8e'], c2: ['#3f4f57', '#232f35'], dot1: '#12b5a5', dot2: '#2b3a42', table: true
    },
    'kpi-2': {
      kicker: 'Hatch-wise distribution', title: 'Forecast vs Actual', names: ['Forecast', 'Actual'], dateNames: ['Forecast Date', 'Actual Date'],
      unit: 'chicks', axis: 'CHICKS', cat: 'Hatch', delay: 'Distribution', empty: 'No hatch data for the selected month.', totals: ['Total Forecast', 'Total Actual'],
      tl: ['Hatch No', 'Forecast Date', 'Actual Date', 'Forecast Chicks', 'Actual Chicks'],
      id: r => r.hatchNo, a: r => num(r.total), b: r => num(r.actualTotal), d1: r => r.hatchDate, d2: r => r.actualHatchDate,
      c1: ['#fcd34d', '#f59e0b'], c2: ['#60a5fa', '#1d4ed8'], dot1: '#f59e0b', dot2: '#2563eb', table: true, needs: ['actualTotal', 'actualHatchDate']
    }
  };
  const cfg = CHART[kpi];
  if (cfg) {                                   // heading, legend names and legend colours of this KPI
    put('[data-kd-chart-kicker]', cfg.kicker);
    put('[data-kd-chart-title]', cfg.title);
    put('[data-kd-legend1]', cfg.names[0]);
    put('[data-kd-legend2]', cfg.names[1]);
    const dot1 = root.querySelector('[data-kd-dot1]'), dot2 = root.querySelector('[data-kd-dot2]');
    if (dot1) dot1.style.background = `linear-gradient(${cfg.c1[0]}, ${cfg.c1[1]})`;
    if (dot2) dot2.style.background = `linear-gradient(${cfg.c2[0]}, ${cfg.c2[1]})`;
  }
  const chartCard = root.querySelector('[data-kd-chart-card]');
  const chartHost = root.querySelector('[data-kd-chart]');
  if (chartCard) chartCard.hidden = !cfg;
  const parseDay = value => {
    const m = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? { y: +m[1], m: +m[2], d: +m[3], t: Date.UTC(+m[1], +m[2] - 1, +m[3]) } : null;
  };
  const dateLong = value => { const p = parseDay(value); return p ? `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}` : '-'; };
  const dateShort = value => { const p = parseDay(value); return p ? `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}` : '-'; };
  // "1 Day", "0 Day", "21 Days", "2 Months" (late) or "2 Days early"
  const delayInfo = (expected, actual) => {
    const a = parseDay(expected), b = parseDay(actual);
    if (!a || !b) return { text: '-', tone: 'none' };
    const days = Math.round((b.t - a.t) / 86400000);
    const abs = Math.abs(days);
    const size = abs >= 30 ? `${Math.round(abs / 30)} Month${Math.round(abs / 30) > 1 ? 's' : ''}` : `${abs} Day${abs > 1 ? 's' : ''}`;
    if (days === 0) return { text: '0 Day', tone: 'ok' };
    return days > 0 ? { text: size, tone: 'bad' } : { text: `${size} early`, tone: 'ok' };
  };
  // click a column (or a legend item): that whole series keeps its colour (all Expected Order columns, or all Actual columns),
  // the other series turns grey. Click the same series again, or the empty chart, to show both colours again.
  let chartSvg = null;
  let selectedSeries = '';
  const legendItems = [...root.querySelectorAll('[data-kd-series]')];
  const applySelection = () => {
    legendItems.forEach(item => item.classList.toggle('kd-legend-off', !!selectedSeries && item.getAttribute('data-kd-series') !== selectedSeries));
    if (!chartSvg) return;
    chartSvg.classList.toggle('has-selection', !!selectedSeries);
    chartSvg.querySelectorAll('[data-series]').forEach(el => el.classList.toggle('kd-dim', !!selectedSeries && el.getAttribute('data-series') !== selectedSeries));
  };
  const pickSeries = series => { selectedSeries = series && series !== selectedSeries ? series : ''; applySelection(); };
  legendItems.forEach(item => item.addEventListener('click', () => pickSeries(item.getAttribute('data-kd-series'))));
  // table under the chart: Order No across the top, then Expected Date / Actual Date / Order Bag / Actual Bag / Status going down
  // result of an order / hatch in the sheet's KPI column: OnTime, OnTime-NotFull (arrived on time but not the full quantity) or Late
  const resultKind = v => {
    const s = String(v ?? '').toLowerCase().replace(/[^a-z]/g, '');
    return s === 'late' ? 'late' : s === 'pending' ? 'pending' : s.includes('notfull') ? 'notfull' : 'ontime';
  };
  const RESULT_RANK = { pending: -1, ontime: 0, notfull: 1, late: 2 };
  // a sheet date as yyyy-mm-dd: the cell may arrive as 2026-12-01, as 01/12/2026 (dd/mm/yyyy) or,
  // when it is not formatted as a date, as the sheet's day number (46357). Anything else gives ''.
  const toIso = v => {
    const s = String(v ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    if (/^[4-6]\d{4}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5).toISOString().slice(0, 10);
    return '';
  };
  const tableHost = root.querySelector('[data-kd-table]');
  const drawTable = orders => {
    if (!tableHost) return;
    if (!orders.length) { tableHost.innerHTML = ''; return; }
    const bags = v => Number(v).toLocaleString('en-US', AMT);
    const t0 = new Date();
    const today = `${t0.getFullYear()}-${String(t0.getMonth() + 1).padStart(2, '0')}-${String(t0.getDate()).padStart(2, '0')}`;
    const status = o => {
      // Pending: nothing arrived yet and the expected date has not passed (also future months)
      const kind = o.result ? resultKind(o.result) : '';
      if (kind === 'pending' || (!o.actualDate && o.expected && o.expected >= today && kind !== 'late')) return '<span class="kd-status pending">Pending</span>';
      if (!o.result) return '<span class="kd-status none">-</span>';
      if (kind === 'late') return '<span class="kd-status bad">Late</span>';
      if (kind === 'notfull') return '<span class="kd-status warn">On Time - Not Full</span>';
      return '<span class="kd-status ok">On Time</span>';
    };
    const row = (label, cell) => `<tr><th scope="row">${label}</th>${orders.map(o => `<td>${cell(o)}</td>`).join('')}</tr>`;
    tableHost.innerHTML =
      '<table class="kd-orders">' +
      `<thead><tr><th scope="col">${cfg.tl[0]}</th>${orders.map(o => `<th scope="col">${String(o.no).padStart(2, '0')}</th>`).join('')}</tr></thead>` +
      '<tbody>' +
      row(cfg.tl[1], o => dateLong(o.expected)) +
      row(cfg.tl[2], o => `<span class="${o.actualDate && o.expected && o.actualDate > o.expected ? 'kd-late-date' : ''}">${dateLong(o.actualDate)}</span>`) +
      row(cfg.tl[3], o => bags(o.ordered)) +
      row(cfg.tl[4], o => bags(o.actual)) +
      row('Status', status) +
      '</tbody></table>';
  };
  const drawChart = () => {
    if (!cfg || !chartHost || !rowsCache) return;
    const rows = rowsCache.filter(r => String(r.year ?? '').trim() === year && String(r.month ?? '').trim().toLowerCase() === month);
    // KPI 02 needs the Actual columns of the sheet; they are only sent after the Apps Script knows them
    if (cfg.needs && rows.length && rows.every(r => cfg.needs.every(k => r[k] === undefined))) {
      put('[data-kd-chart-totals]', '');
      drawTable([]);
      chartHost.innerHTML = '<p class="kd-empty">The Actual columns of this sheet are not sent by the Apps Script yet. Add actualHatchDate and actualTotal to the KPI2 columns and deploy a new version.</p>';
      return;
    }
    const byGroup = new Map();
    rows.forEach(r => {
      const no = String(cfg.id(r) ?? '').trim();
      if (!no) return;
      const o = byGroup.get(no) || { no, ordered: 0, actual: 0, expected: '', actualDate: '', result: '' };
      o.ordered += cfg.a(r);
      o.actual += cfg.b(r);
      const exp = toIso(cfg.d1(r));
      const act = toIso(cfg.d2(r));                                        // "Not Found" etc. is not a date
      if (exp && (!o.expected || exp < o.expected)) o.expected = exp;      // earliest planned date of the group
      if (act && act > o.actualDate) o.actualDate = act;                   // last actual date of the group
      const res = String(r.kpi ?? '').trim();                                // 'OnTime' | 'OnTime-NotFull' | 'Late'
      if (res && (!o.result || RESULT_RANK[resultKind(res)] > RESULT_RANK[resultKind(o.result)])) o.result = res;   // the worst result of the group wins
      byGroup.set(no, o);
    });
    const orders = [...byGroup.values()].sort((a, b) => num(a.no) - num(b.no) || a.no.localeCompare(b.no));
    if (!orders.length) { put('[data-kd-chart-totals]', ''); drawTable([]); chartHost.innerHTML = `<p class="kd-empty">${cfg.empty}</p>`; return; }
    drawTable(cfg.table ? orders : []);
    const sumA = orders.reduce((s, o) => s + o.ordered, 0), sumB = orders.reduce((s, o) => s + o.actual, 0);
    put('[data-kd-chart-totals]', `${cfg.totals[0]} ${sumA.toLocaleString('en-US', AMT)} ${cfg.unit}  ·  ${cfg.totals[1]} ${sumB.toLocaleString('en-US', AMT)} ${cfg.unit}`);

    // nice axis numbers
    const maxVal = Math.max(1, ...orders.map(o => Math.max(o.ordered, o.actual)));
    const rough = maxVal / 4;
    const pow = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].map(f => f * pow).find(s => s >= rough);
    const top = Math.ceil(maxVal / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step / 1000; v += step) ticks.push(v);

    const hostW = Math.floor(chartHost.clientWidth) || 760;
    const L = 64, R = 24, T = 58, PH = 220;
    const W = Math.max(hostW, orders.length * 200 + L + R);
    const base = T + PH;
    const H = base + 96;
    const gw = (W - L - R) / orders.length;
    const barW = Math.min(72, gw * .3);
    const gap = 10;
    const cx = i => L + (i + .5) * gw;
    const y = v => base - v / top * PH;
    const fmtDate = barW >= 62 ? dateLong : dateShort;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'kd-chart-svg');
    svg.style.width = W === hostW ? '100%' : `${W}px`;
    svg.style.height = `${H}px`;
    const add = (parent, tag, attrs = {}, text = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      if (text !== '') el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    const defs = add(svg, 'defs');
    const grad = add(defs, 'linearGradient', { id: 'kdAct', x1: 0, y1: 0, x2: 0, y2: 1 });
    add(grad, 'stop', { offset: 0, 'stop-color': cfg.c2[0] });
    add(grad, 'stop', { offset: 1, 'stop-color': cfg.c2[1] });
    const gradExp = add(defs, 'linearGradient', { id: 'kdExp', x1: 0, y1: 0, x2: 0, y2: 1 });
    add(gradExp, 'stop', { offset: 0, 'stop-color': cfg.c1[0] });
    add(gradExp, 'stop', { offset: 1, 'stop-color': cfg.c1[1] });

    // grid + y axis
    ticks.forEach(v => {
      add(svg, 'line', { x1: L, y1: y(v), x2: W - R, y2: y(v), class: 'kd-grid' });
      add(svg, 'text', { x: L - 12, y: y(v) + 4, 'text-anchor': 'end', class: 'kd-axis' }, v.toLocaleString('en-US'));
    });
    add(svg, 'text', { x: L - 12, y: T - 18, 'text-anchor': 'end', class: 'kd-axis-title' }, cfg.axis);
    const colPath = (x, yTop, w, h) => {
      const r = Math.min(6, w / 2, h);
      return `M${x},${yTop + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + w - r} Q${x + w},${yTop} ${x + w},${yTop + r} V${yTop + h} Z`;
    };
    // a curly brace under the two dates
    const brace = (x1, x2, by) => {
      const mid = (x1 + x2) / 2, r = 8;
      return `M${x1},${by} Q${x1},${by + r} ${x1 + r},${by + r} H${mid - r} Q${mid},${by + r} ${mid},${by + r * 2} Q${mid},${by + r} ${mid + r},${by + r} H${x2 - r} Q${x2},${by + r} ${x2},${by}`;
    };

    orders.forEach((o, i) => {
      const delay = delayInfo(o.expected, o.actualDate);
      const tip = [`${cfg.cat} ${String(o.no).padStart(2, '0')}`, `${cfg.names[0]}: ${o.ordered.toLocaleString('en-US', AMT)} ${cfg.unit}`, `${cfg.names[1]}: ${o.actual.toLocaleString('en-US', AMT)} ${cfg.unit}`,
        `${cfg.dateNames[0]}: ${dateLong(o.expected)}`, `${cfg.dateNames[1]}: ${dateLong(o.actualDate)}`, `${cfg.delay}: ${delay.text}`].join('\n');
      const xe = cx(i) - barW - gap / 2;    // planned column (Expected Order / Forecast)
      const xa = cx(i) + gap / 2;           // Actual column
      [[o.ordered, xe, 'url(#kdExp)', o.expected], [o.actual, xa, 'url(#kdAct)', o.actualDate]].forEach(([val, x, fill, dateValue], k) => {
        const h = Math.max(val / top * PH, val > 0 ? 3 : 0);
        const col = add(svg, 'path', { d: colPath(x, base - h, barW, h), fill, stroke: 'none', 'stroke-width': 1.6, class: 'kd-bar', 'data-series': k === 0 ? 'exp' : 'act', style: `animation-delay:${(i * 2 + k) * 70}ms` });
        col.setAttribute('data-tip', tip);
        add(svg, 'text', { x: x + barW / 2, y: base + 22, 'text-anchor': 'middle', class: 'kd-date', 'data-series': k === 0 ? 'exp' : 'act' }, fmtDate(dateValue));
      });
      // order / hatch number on top of the pair
      add(svg, 'rect', { x: cx(i) - 22, y: 8, width: 44, height: 26, rx: 13, class: 'kd-orderbadge' });
      add(svg, 'text', { x: cx(i), y: 26, 'text-anchor': 'middle', class: 'kd-orderno' }, String(o.no).padStart(2, '0'));
      // brace joining the two dates + the delay
      add(svg, 'path', { d: brace(xe + barW / 2, xa + barW / 2, base + 36), class: 'kd-brace' });
      const pillW = Math.max(66, delay.text.length * 8.4 + 30);
      add(svg, 'rect', { x: cx(i) - pillW / 2, y: base + 60, width: pillW, height: 26, rx: 13, class: `kd-delay-pill kd-delay-pill-${delay.tone}` });
      add(svg, 'text', { x: cx(i), y: base + 78, 'text-anchor': 'middle', class: `kd-delay kd-delay-${delay.tone}` }, delay.text);
    });
    add(svg, 'line', { x1: L, y1: base, x2: W - R, y2: base, class: 'kd-baseline' });
    chartHost.innerHTML = '';
    chartHost.appendChild(svg);
    chartSvg = svg;
    applySelection();                 // keeps the selection when the chart is drawn again (resize / month)
  };
  // ---------- KPI 01 / KPI 02: monthly KPI value (12 months of the selected year) with the 100% standard marked ----------
  const lineCard = root.querySelector('[data-kd-line-card]');
  const lineHost = root.querySelector('[data-kd-line]');
  const monthTableHost = root.querySelector('[data-kd-month-table]');
  // what the month table counts: KPI 01 = orders and ordered bags, KPI 02 = hatches and forecast chicks
  const MONTH_CFG = {
    'kpi-1': { count: 'Order Count', total: 'Total Bags', key: r => r.orderNo, sum: r => num(r.bagQty) },
    'kpi-2': { count: 'Hatch Count', total: 'Total Chicks', key: r => r.hatchNo, sum: r => num(r.total) }
  };
  const monthCfg = MONTH_CFG[kpi];
  // table under the line chart: the 12 months across the top; count / total / Status going down
  const drawMonthTable = (values, selectedIndex) => {
    if (!monthTableHost) return;
    const stats = MONTH_NAMES.map(name => {
      const lower = name.toLowerCase();
      const monthRows = rowsCache.filter(r => String(r.year ?? '').trim() === year && String(r.month ?? '').trim().toLowerCase() === lower && String(monthCfg.key(r) ?? '').trim() !== '');
      return { orders: new Set(monthRows.map(r => String(monthCfg.key(r)).trim())).size, bags: monthRows.reduce((sum, r) => sum + monthCfg.sum(r), 0), has: monthRows.length > 0 };
    });
    const sel = () => '';   // no highlighted month: all columns look the same
    const row = (label, cell) => `<tr><th scope="row">${label}</th>${MONTH_NAMES.map((n, i) => `<td${sel(i)}>${cell(i)}</td>`).join('')}</tr>`;
    const status = i => {
      if (values[i] === null) return '<span class="kd-status none">-</span>';
      return values[i] >= STANDARD ? '<span class="kd-status ok">Achieved</span>' : '<span class="kd-status bad">Not Achieved</span>';
    };
    monthTableHost.innerHTML =
      '<table class="kd-orders kd-months">' +
      `<thead><tr><th scope="col">Month</th>${MONTH_NAMES.map((n, i) => `<th scope="col"${sel(i)}>${n.slice(0, 3)}</th>`).join('')}</tr></thead>` +
      '<tbody>' +
      row(monthCfg.count, i => (stats[i].has ? stats[i].orders.toLocaleString('en-US') : '-')) +
      row(monthCfg.total, i => (stats[i].has ? stats[i].bags.toLocaleString('en-US') : '-')) +
      row('KPI Value', i => (values[i] === null ? '-' : `${values[i].toFixed(2)}%`)) +
      row('Status', status) +
      '</tbody></table>';
  };
  if (lineCard) lineCard.hidden = !monthCfg;
  const MONTH_NAMES = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString('en-US', { month: 'long' }));
  const drawLine = () => {
    if (!monthCfg || !lineHost || !rowsCache) return;
    put('[data-kd-line-year]', year);
    // KPI % of every month of the year (from the monthly summary rows); null = no data for that month
    const values = MONTH_NAMES.map(name => {
      const row = rowsCache.find(r => String(r.kpiPercent ?? '').trim() !== ''
        && String(r.summaryYear ?? '').trim() === year
        && String(r.summaryMonth ?? '').trim().toLowerCase() === name.toLowerCase());
      return row ? percentOf(row.kpiPercent) : null;
    });
    if (values.every(v => v === null)) { if (monthTableHost) monthTableHost.innerHTML = ''; lineHost.innerHTML = `<p class="kd-empty">No KPI data for ${year}.</p>`; return; }

    const maxVal = Math.max(...values.filter(v => v !== null), STANDARD);
    const top = Math.max(120, Math.ceil((maxVal + 10) / 20) * 20);
    const ticks = [];
    for (let v = 0; v <= top; v += 20) ticks.push(v);

    const hostW = Math.floor(lineHost.clientWidth) || 760;
    const L = 58, R = 28, T = 28, B = 46, H = 330;
    const W = Math.max(hostW, 640);
    const PW = W - L - R, PH = H - T - B, base = T + PH;
    const x = i => L + (i + .5) * PW / 12;
    const y = v => base - v / top * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'kd-line-svg');
    svg.style.width = W === hostW ? '100%' : `${W}px`;
    svg.style.height = `${H}px`;
    const add = (parent, tag, attrs = {}, text = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      if (text !== '') el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    const defs = add(svg, 'defs');
    const area = add(defs, 'linearGradient', { id: 'kdLineArea', x1: 0, y1: 0, x2: 0, y2: 1 });
    add(area, 'stop', { offset: 0, 'stop-color': '#12b5a5', 'stop-opacity': '.28' });
    add(area, 'stop', { offset: 1, 'stop-color': '#12b5a5', 'stop-opacity': '0' });

    // everything below the 100% standard is shaded light red
    add(svg, 'rect', { x: L, y: y(STANDARD), width: PW, height: base - y(STANDARD), class: 'kd-below' });
    // grid + y axis (%)
    ticks.forEach(v => {
      add(svg, 'line', { x1: L, y1: y(v), x2: W - R, y2: y(v), class: 'kd-grid' });
      add(svg, 'text', { x: L - 12, y: y(v) + 4, 'text-anchor': 'end', class: 'kd-axis' }, `${v}%`);
    });
    // the 100% standard
    add(svg, 'line', { x1: L, y1: y(STANDARD), x2: W - R, y2: y(STANDARD), class: 'kd-std' });
    add(svg, 'text', { x: W - R - 4, y: y(STANDARD) - 8, 'text-anchor': 'end', class: 'kd-std-label' }, `Standard ${STANDARD}%`);
    // month names under the axis (the selected month is bold)
    const selectedIndex = MONTH_NAMES.findIndex(n => n.toLowerCase() === month);
    MONTH_NAMES.forEach((name, i) => add(svg, 'text', { x: x(i), y: base + 26, 'text-anchor': 'middle', class: i === selectedIndex ? 'kd-month kd-month-on' : 'kd-month' }, name.slice(0, 3)));
    add(svg, 'line', { x1: L, y1: base, x2: W - R, y2: base, class: 'kd-baseline' });

    // line + soft area under every run of months that have data
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const pts = run.map(i => `${x(i)},${y(values[i])}`);
        add(svg, 'polygon', { points: `${x(run[0])},${base} ${pts.join(' ')} ${x(run[run.length - 1])},${base}`, class: 'kd-line-area' });
        add(svg, 'polyline', { points: pts.join(' '), pathLength: 1, class: 'kd-line-path' });
      }
      run = [];
    };
    values.forEach((v, i) => { if (v !== null) run.push(i); });   // months without data are skipped: the line joins the months that have data
    flush();

    // markers (green at / above the standard, red below) with a bigger invisible target for the hover card
    values.forEach((v, i) => {
      if (v === null) return;
      const ok = v >= STANDARD;
      const diff = v - STANDARD;
      const tip = [`${MONTH_NAMES[i]} ${year}`, `KPI Value: ${v.toFixed(2)}%`, `Standard: ${STANDARD}%`,
        `Variance: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(2)}%`].join('\n');
      if (i === selectedIndex) add(svg, 'circle', { cx: x(i), cy: y(v), r: 13, class: 'kd-halo' });
      add(svg, 'circle', { cx: x(i), cy: y(v), r: i === selectedIndex ? 7 : 5.5, class: `kd-marker ${ok ? 'kd-marker-ok' : 'kd-marker-bad'}` });
      add(svg, 'circle', { cx: x(i), cy: y(v), r: 16, class: 'kd-hit', 'data-tip': tip });
    });
    lineHost.innerHTML = '';
    lineHost.appendChild(svg);
    drawMonthTable(values, selectedIndex);
  };
  // ---------- KPI 02: KPI value by week of the selected month (OnTime hatches / all hatches x 100) with the 100% standard marked ----------
  const weekCard = root.querySelector('[data-kd-week-card]');
  const weekHost = root.querySelector('[data-kd-week-line]');
  const weekTableHost = root.querySelector('[data-kd-week-table]');
  // table under the weekly chart: Week 1 .. Week 5 across the top; Total Hatches / KPI Value / Status going down
  const drawWeekTable = (labels, weeks, values) => {
    if (!weekTableHost) return;
    const stat = (i, key) => { const w = weeks.get(i + 1); return w ? w[key] : null; };
    const num0 = v => (v === null ? '-' : v.toLocaleString('en-US'));
    const row = (label, cell) => `<tr><th scope="row">${label}</th>${labels.map((n, i) => `<td>${cell(i)}</td>`).join('')}</tr>`;
    const status = i => {
      if (values[i] === null) return '<span class="kd-status none">-</span>';
      return values[i] >= STANDARD ? '<span class="kd-status ok">Achieved</span>' : '<span class="kd-status bad">Not Achieved</span>';
    };
    weekTableHost.innerHTML =
      '<table class="kd-orders kd-months">' +
      `<thead><tr><th scope="col">Week</th>${labels.map(n => `<th scope="col">${n}</th>`).join('')}</tr></thead>` +
      '<tbody>' +
      row('Total Hatches', i => num0(stat(i, 'total'))) +
      row('KPI Value', i => (values[i] === null ? '-' : `${values[i].toFixed(2)}%`)) +
      row('Status', status) +
      '</tbody></table>';
  };
  if (weekCard) weekCard.hidden = kpi !== 'kpi-2';
  const drawWeek = () => {
    if (kpi !== 'kpi-2' || !weekHost || !rowsCache) return;
    const monthTitle = `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`;
    put('[data-kd-week-month]', monthTitle);
    // week number -> hatches that have a result (KPI column) and how many of them were OnTime
    const weeks = new Map();
    rowsCache.forEach(r => {
      if (String(r.year ?? '').trim() !== year || String(r.month ?? '').trim().toLowerCase() !== month) return;
      if (String(r.hatchNo ?? '').trim() === '' || String(r.kpi ?? '').trim() === '') return;
      const n = parseInt(String(r.weekNo ?? '').replace(/\D+/g, ''), 10);
      if (!Number.isFinite(n)) return;
      const w = weeks.get(n) || { total: 0, onTime: 0 };
      w.total += 1;
      if (/^on\s*time$/i.test(String(r.kpi).trim())) w.onTime += 1;
      weeks.set(n, w);
    });
    if (!weeks.size) { if (weekTableHost) weekTableHost.innerHTML = ''; weekHost.innerHTML = `<p class="kd-empty">No weekly data for ${monthTitle}.</p>`; return; }
    const count = Math.max(5, ...weeks.keys());
    const labels = Array.from({ length: count }, (_, i) => `Week ${i + 1}`);
    const values = labels.map((_, i) => { const w = weeks.get(i + 1); return w && w.total ? w.onTime / w.total * 100 : null; });

    const maxVal = Math.max(...values.filter(v => v !== null), STANDARD);
    const top = Math.max(120, Math.ceil((maxVal + 10) / 20) * 20);
    const ticks = [];
    for (let v = 0; v <= top; v += 20) ticks.push(v);
    const hostW = Math.floor(weekHost.clientWidth) || 760;
    const L = 58, R = 28, T = 28, B = 46, H = 330;
    const W = Math.max(hostW, 480);
    const PW = W - L - R, PH = H - T - B, base = T + PH;
    const x = i => L + (i + .5) * PW / count;
    const y = v => base - v / top * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'kd-line-svg');
    svg.style.width = W === hostW ? '100%' : `${W}px`;
    svg.style.height = `${H}px`;
    const add = (parent, tag, attrs = {}, text = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      if (text !== '') el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    const defs = add(svg, 'defs');
    const area = add(defs, 'linearGradient', { id: 'kdWeekArea', x1: 0, y1: 0, x2: 0, y2: 1 });
    add(area, 'stop', { offset: 0, 'stop-color': '#12b5a5', 'stop-opacity': '.28' });
    add(area, 'stop', { offset: 1, 'stop-color': '#12b5a5', 'stop-opacity': '0' });
    // everything below the 100% standard is shaded light red
    add(svg, 'rect', { x: L, y: y(STANDARD), width: PW, height: base - y(STANDARD), class: 'kd-below' });
    ticks.forEach(v => {
      add(svg, 'line', { x1: L, y1: y(v), x2: W - R, y2: y(v), class: 'kd-grid' });
      add(svg, 'text', { x: L - 12, y: y(v) + 4, 'text-anchor': 'end', class: 'kd-axis' }, `${v}%`);
    });
    add(svg, 'line', { x1: L, y1: y(STANDARD), x2: W - R, y2: y(STANDARD), class: 'kd-std' });
    add(svg, 'text', { x: W - R - 4, y: y(STANDARD) - 8, 'text-anchor': 'end', class: 'kd-std-label' }, `Standard ${STANDARD}%`);
    labels.forEach((name, i) => add(svg, 'text', { x: x(i), y: base + 26, 'text-anchor': 'middle', class: 'kd-month' }, name));
    add(svg, 'line', { x1: L, y1: base, x2: W - R, y2: base, class: 'kd-baseline' });

    // line + soft area under every run of weeks that have data
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const pts = run.map(i => `${x(i)},${y(values[i])}`);
        add(svg, 'polygon', { points: `${x(run[0])},${base} ${pts.join(' ')} ${x(run[run.length - 1])},${base}`, fill: 'url(#kdWeekArea)', stroke: 'none' });
        add(svg, 'polyline', { points: pts.join(' '), pathLength: 1, class: 'kd-line-path' });
      }
      run = [];
    };
    values.forEach((v, i) => { if (v !== null) run.push(i); });   // months without data are skipped: the line joins the months that have data
    flush();

    // markers (green at / above the standard, red below) with a bigger invisible target for the hover card
    values.forEach((v, i) => {
      if (v === null) return;
      const w = weeks.get(i + 1);
      const diff = v - STANDARD;
      const tip = [`${labels[i]} · ${monthTitle}`, `KPI Value: ${v.toFixed(2)}%`, `On time: ${w.onTime} of ${w.total} hatches`, `Standard: ${STANDARD}%`,
        `Variance: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(2)}%`].join('\n');
      add(svg, 'circle', { cx: x(i), cy: y(v), r: 6, class: `kd-marker ${v >= STANDARD ? 'kd-marker-ok' : 'kd-marker-bad'}` });
      add(svg, 'circle', { cx: x(i), cy: y(v), r: 16, class: 'kd-hit', 'data-tip': tip });
    });
    weekHost.innerHTML = '';
    weekHost.appendChild(svg);
    drawWeekTable(labels, weeks, values);
  };
  // ---------- KPI 03: KPI value by year (batches received / batches scheduled) with the 100% standard marked ----------
  const yearCard = root.querySelector('[data-kd-year-card]');
  const yearHost = root.querySelector('[data-kd-year-line]');
  const yearTableHost = root.querySelector('[data-kd-year-table]');
  if (yearCard) yearCard.hidden = kpi !== 'kpi-3';
  // table under the chart: the years across the top; Scheduled Batches / Actual Batches / KPI Value / Status going down
  const drawYearTable = (labels, byYear, values, selectedIndex) => {
    if (!yearTableHost) return;
    const sel = i => (i === selectedIndex ? ' class="kd-sel"' : '');
    const row = (label, cell) => `<tr><th scope="row">${label}</th>${labels.map((y, i) => `<td${sel(i)}>${cell(y, i)}</td>`).join('')}</tr>`;
    const status = i => {
      if (values[i] === null) return '<span class="kd-status none">-</span>';
      return values[i] >= STANDARD ? '<span class="kd-status ok">Achieved</span>' : '<span class="kd-status bad">Not Achieved</span>';
    };
    yearTableHost.innerHTML =
      '<table class="kd-orders kd-months">' +
      `<thead><tr><th scope="col">Year</th>${labels.map((y, i) => `<th scope="col"${sel(i)}>${y}</th>`).join('')}</tr></thead>` +
      '<tbody>' +
      row('Scheduled Batches', y => (byYear.has(y) ? byYear.get(y).sch.toLocaleString('en-US') : '-')) +
      row('Actual Batches', y => (byYear.has(y) ? byYear.get(y).act.toLocaleString('en-US') : '-')) +
      row('KPI Value', (y, i) => (values[i] === null ? '-' : `${values[i].toFixed(2)}%`)) +
      row('Status', (y, i) => status(i)) +
      '</tbody></table>';
  };
  const drawYear = () => {
    if (kpi !== 'kpi-3' || !yearHost || !rowsCache) return;
    // year -> scheduled / actual batches and the KPI value (years with 0 and 0 have no data yet)
    const byYear = new Map();
    rowsCache.forEach(r => {
      const y = String(r.year ?? '').trim();
      const sch = num(r.scheduleBatches), act = num(r.actualBatches);
      if (!/^\d{4}$/.test(y) || (sch === 0 && act === 0)) return;
      const pct = percentOf(r.kpi);
      byYear.set(y, { sch, act, pct: pct !== null ? pct : (sch > 0 ? act / sch * 100 : null) });
    });
    if (!byYear.size) {
      if (yearTableHost) yearTableHost.innerHTML = '';
      yearHost.innerHTML = '<p class="kd-empty">No yearly KPI data yet.</p>';
      return;
    }
    // from the first year with data (or the selected year) for at least 5 years
    const dataYears = [...byYear.keys()].map(Number);
    const first = Math.min(...dataYears, Number(year));
    const last = Math.max(first + 4, ...dataYears);
    const labels = [];
    for (let y = first; y <= last; y++) labels.push(String(y));
    const values = labels.map(y => (byYear.has(y) ? byYear.get(y).pct : null));
    const selectedIndex = labels.indexOf(year);

    const maxVal = Math.max(...values.filter(v => v !== null), STANDARD);
    const top = Math.max(120, Math.ceil((maxVal + 10) / 20) * 20);
    const ticks = [];
    for (let v = 0; v <= top; v += 20) ticks.push(v);
    const hostW = Math.floor(yearHost.clientWidth) || 760;
    const L = 58, R = 28, T = 28, B = 46, H = 330;
    const W = Math.max(hostW, 480);
    const PW = W - L - R, PH = H - T - B, base = T + PH;
    const count = labels.length;
    const x = i => L + (i + .5) * PW / count;
    const y = v => base - v / top * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'kd-line-svg');
    svg.style.width = W === hostW ? '100%' : `${W}px`;
    svg.style.height = `${H}px`;
    const add = (parent, tag, attrs = {}, text = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      if (text !== '') el.textContent = text;
      parent.appendChild(el);
      return el;
    };
    const defs = add(svg, 'defs');
    const area = add(defs, 'linearGradient', { id: 'kdYearArea', x1: 0, y1: 0, x2: 0, y2: 1 });
    add(area, 'stop', { offset: 0, 'stop-color': '#12b5a5', 'stop-opacity': '.28' });
    add(area, 'stop', { offset: 1, 'stop-color': '#12b5a5', 'stop-opacity': '0' });
    // everything below the 100% standard is shaded light red
    add(svg, 'rect', { x: L, y: y(STANDARD), width: PW, height: base - y(STANDARD), class: 'kd-below' });
    ticks.forEach(v => {
      add(svg, 'line', { x1: L, y1: y(v), x2: W - R, y2: y(v), class: 'kd-grid' });
      add(svg, 'text', { x: L - 12, y: y(v) + 4, 'text-anchor': 'end', class: 'kd-axis' }, `${v}%`);
    });
    add(svg, 'line', { x1: L, y1: y(STANDARD), x2: W - R, y2: y(STANDARD), class: 'kd-std' });
    add(svg, 'text', { x: W - R - 4, y: y(STANDARD) - 8, 'text-anchor': 'end', class: 'kd-std-label' }, `Standard ${STANDARD}%`);
    labels.forEach((name, i) => add(svg, 'text', { x: x(i), y: base + 26, 'text-anchor': 'middle', class: i === selectedIndex ? 'kd-month kd-month-on' : 'kd-month' }, name));
    add(svg, 'line', { x1: L, y1: base, x2: W - R, y2: base, class: 'kd-baseline' });

    // line + soft area under every run of years that have data
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        const pts = run.map(i => `${x(i)},${y(values[i])}`);
        add(svg, 'polygon', { points: `${x(run[0])},${base} ${pts.join(' ')} ${x(run[run.length - 1])},${base}`, fill: 'url(#kdYearArea)', stroke: 'none' });
        add(svg, 'polyline', { points: pts.join(' '), pathLength: 1, class: 'kd-line-path' });
      }
      run = [];
    };
    values.forEach((v, i) => { if (v !== null) run.push(i); });   // months without data are skipped: the line joins the months that have data
    flush();

    // markers (green at / above the standard, red below) with a bigger invisible target for the hover card
    values.forEach((v, i) => {
      if (v === null) return;
      const d = byYear.get(labels[i]);
      const diff = v - STANDARD;
      const tip = [`${labels[i]}`, `KPI Value: ${v.toFixed(2)}%`, `Batches: ${d.act} of ${d.sch} received`, `Standard: ${STANDARD}%`,
        `Variance: ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(2)}%`].join('\n');
      if (i === selectedIndex) add(svg, 'circle', { cx: x(i), cy: y(v), r: 13, class: 'kd-halo' });
      add(svg, 'circle', { cx: x(i), cy: y(v), r: i === selectedIndex ? 7 : 5.5, class: `kd-marker ${v >= STANDARD ? 'kd-marker-ok' : 'kd-marker-bad'}` });
      add(svg, 'circle', { cx: x(i), cy: y(v), r: 16, class: 'kd-hit', 'data-tip': tip });
    });
    yearHost.innerHTML = '';
    yearHost.appendChild(svg);
    drawYearTable(labels, byYear, values, selectedIndex);
  };
  // keep filling the box when the window size changes
  let chartTimer = 0;
  const onChartResize = () => {
    clearTimeout(chartTimer);
    chartTimer = setTimeout(() => {
      if (!chartHost || !chartHost.isConnected) { window.removeEventListener('resize', onChartResize); return; }
      drawChart();
      drawLine();
      drawWeek();
      drawYear();
    }, 150);
  };
  window.addEventListener('resize', onChartResize);
  // The sidebar show / hide changes the width of the page without a window resize, so watch the width of the chart boxes too
  root.__kdResizeCleanup?.();
  if ((cfg || kpi === 'kpi-3') && typeof ResizeObserver !== 'undefined') {
    const watched = [chartHost, lineHost, weekHost, yearHost].filter(Boolean);
    const lastWidth = new Map(watched.map(el => [el, Math.floor(el.clientWidth)]));
    const observer = new ResizeObserver(() => {
      const changed = watched.some(el => Math.floor(el.clientWidth) !== lastWidth.get(el));
      if (!changed) return;
      watched.forEach(el => lastWidth.set(el, Math.floor(el.clientWidth)));
      onChartResize();                                       // waits until the sidebar animation has finished, then draws again
    });
    watched.forEach(el => observer.observe(el));
    root.__kdResizeCleanup = () => observer.disconnect();
  }
  // hover card on the columns: the same frosted-glass look as the dashboards
  root.__kdGlassCleanup?.();
  if (chartHost && (cfg || kpi === 'kpi-3')) {
    const glass = document.createElement('div');
    glass.className = 'glass-tip';
    document.body.appendChild(glass);
    const COLORS = { ...(cfg ? { [cfg.names[0]]: cfg.dot1, [cfg.names[1]]: cfg.dot2 } : {}), 'KPI Value': '#12b5a5', 'Standard': '#16a34a' };
    const hoverHosts = [chartHost, lineHost, weekHost, yearHost].filter(Boolean);
    const hide = () => glass.classList.remove('show');
    const place = event => {
      const pad = 14, w = glass.offsetWidth, h = glass.offsetHeight;
      let x = event.clientX + pad, y = event.clientY + pad;
      if (x + w > window.innerWidth - 8) x = event.clientX - w - pad;
      if (y + h > window.innerHeight - 8) y = event.clientY - h - pad;
      glass.style.left = `${Math.max(8, x)}px`;
      glass.style.top = `${Math.max(8, y)}px`;
    };
    const onOver = event => {
      const el = event.target && event.target.closest ? event.target.closest('[data-tip]') : null;
      if (!el || !chartHost.isConnected) { hide(); return; }
      const lines = el.getAttribute('data-tip').split('\n');
      glass.textContent = '';
      const head = document.createElement('div');
      head.className = 'glass-tip-title';
      head.textContent = lines[0];
      glass.appendChild(head);
      lines.slice(1).forEach(line => {
        const m = line.match(/^(.*?):\s+(.*)$/);
        const row = document.createElement('div');
        row.className = 'glass-tip-row';
        if (m && COLORS[m[1]]) { const dot = document.createElement('i'); dot.style.background = COLORS[m[1]]; row.appendChild(dot); }
        const label = document.createElement('span');
        label.textContent = m ? m[1] : line;
        row.appendChild(label);
        if (m) { const value = document.createElement('strong'); value.textContent = m[2]; row.appendChild(value); }
        glass.appendChild(row);
      });
      glass.classList.add('show');
      place(event);
    };
    hoverHosts.forEach(host => host.addEventListener('mouseover', onOver));
    hoverHosts.forEach(host => host.addEventListener('mousemove', event => { if (glass.classList.contains('show')) place(event); }));
    hoverHosts.forEach(host => host.addEventListener('mouseleave', hide));
    chartHost.addEventListener('click', event => {
      const el = event.target && event.target.closest ? event.target.closest('[data-series]') : null;
      pickSeries(el ? el.getAttribute('data-series') : '');
    });
    root.__kdGlassCleanup = () => glass.remove();
  }

  // month picker in the banner (left of the home button); the month is shared with KPI Overview
  const picker = root.querySelector('[data-kb-month]');
  if (picker) {
    picker.value = ym;
    picker.addEventListener('change', () => {
      if (!picker.value) return;
      setPeriod(picker.value);
      try { sessionStorage.setItem('kpiMonth', picker.value); } catch (e) { /* ignore */ }
      if (rowsCache) { setCards(compute()); drawChart(); drawLine(); drawWeek(); drawYear(); }
    });
  }
  load();
};
