/* Dashboard KPI data: Feed GRN tab of the connected Google Sheet. */
window.pages = window.pages || {};
window.pages.dashboard = root => {
  const monthInput = root.querySelector('#dashboard-month');
  const yearInput = root.querySelector('#dashboard-year');
  let allRows = [];
  let chicksRows = [];
  let parentRows = [];
  if (monthInput) {
    const now = new Date();
    monthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const set = (key, value) => {
    const el = root.querySelector(`[data-kpi="${key}"]`);
    if (el) el.textContent = value;
  };
  const num = value => Number(String(value ?? '').replace(/,/g, '')) || 0;
  const format = value => Number(value).toLocaleString('en-US', AMT);
  // Chick counts: a cell can be a number (2500, "2,500") or text with cages: "Cage 08-2500" or
  // "Cage 07-50000, Cage 08-30000". The chick count is the number after the dash; several entries are added up.
  const chickQty = value => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const text = String(value ?? '').trim();
    if (!text) return 0;
    if (/^[\d,]+(\.\d+)?$/.test(text)) return Number(text.replace(/,/g, '')) || 0;   // plain number like 2,500
    return text.split(/[;\n]|,(?=\s*[A-Za-z])/).reduce((sum, part) => {
      const piece = part.trim();
      if (/^[\d,]+(\.\d+)?$/.test(piece)) return sum + (Number(piece.replace(/,/g, '')) || 0);
      const match = piece.match(/-\s*([\d,]+(?:\.\d+)?)\s*$/);                        // "Cage 08-2500" -> 2500
      return sum + (match ? Number(match[1].replace(/,/g, '')) || 0 : 0);
    }, 0);
  };
  // one row's total = all its destination columns added up (the sheet's own Quantity cell is the fallback)
  const CHICK_PLACES = ['pannalaQty', 'kotadeniyawaQty', 'weerapokunaQty', 'epaladeniyaQty', 'buybackQty', 'saleQty', 'cullsQty'];
  const chickRowTotal = row => CHICK_PLACES.reduce((sum, key) => sum + chickQty(row[key]), 0) || chickQty(row.quantity);
  const totals = rows => ({
    bags: rows.reduce((sum, row) => sum + num(row.bagQty), 0),
    ton: rows.reduce((sum, row) => sum + num(row.tonnage), 0),
    value: rows.reduce((sum, row) => sum + num(row.value), 0),
    dispatch: new Set(rows.map(row => String(row.grnNo ?? '').trim()).filter(Boolean)).size
  });
  // Thick ring with rounded ends and small gaps between the parts (SVG, so the ends can be round).
  // Shared by the feed donut and the chicks donut. parts = [{ label, value, color }]
  const drawRing = (chart, parts, unit = '', { size = 170, stroke = 18, gap = 7 } = {}) => {
    if (!chart) return;
    const total = parts.reduce((sum, part) => sum + part.value, 0);
    const R = (size - stroke) / 2, C = 2 * Math.PI * R;
    const live = parts.filter(part => part.value > 0);
    const tip = part => `<title>${part.label}: ${part.value.toLocaleString('en-US', AMT)}${unit}</title>`;
    let segs = '';
    if (live.length === 1) {
      segs = `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${R}" stroke="${live[0].color}" stroke-dasharray="${C} ${C}">${tip(live[0])}</circle>`;
    } else if (live.length > 1) {
      // A tiny part would be shorter than its own round caps and pile up on its neighbours.
      // Give every part at least a small visible stretch, and shrink the big parts a little to pay for it.
      const minShare = stroke + gap + 4;
      let shares = live.map(part => part.value / total * C);
      const tiny = shares.map(share => share < minShare);
      const bigSum = shares.reduce((sum, share, i) => sum + (tiny[i] ? 0 : share), 0);
      const scale = bigSum ? (C - tiny.filter(Boolean).length * minShare) / bigSum : 1;
      shares = shares.map((share, i) => tiny[i] ? minShare : share * scale);
      let acc = 0;
      live.forEach((part, i) => {
        const share = shares[i];
        const len = Math.max(share - gap - stroke, 0.5);        // round caps add stroke/2 at each end
        const start = acc + (gap + stroke) / 2;
        acc += share;
        segs += `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${R}" stroke="${part.color}" stroke-linecap="round" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-start).toFixed(2)}">${tip(part)}</circle>`;
      });
    }
    chart.querySelector('.donut-svg')?.remove();
    chart.insertAdjacentHTML('afterbegin',
      `<svg class="donut-svg" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="donut-track" cx="${size / 2}" cy="${size / 2}" r="${R}"/>${segs}</svg>`);
  };
  const setDonut = rows => {
    const values = { Grower: 0, Layer: 0 };
    rows.forEach(row => {
      const farm = String(row.farmName ?? '').toLowerCase();
      const type = farm.includes('layer') ? 'Layer' : farm.includes('grower') ? 'Grower' : null;
      if (type) values[type] += num(row.tonnage);
    });
    const total = values.Grower + values.Layer;
    const colors = { Grower: '#f97316', Layer: '#facc15' };
    drawRing(root.querySelector('[data-donut-chart]'),
      Object.keys(values).map(type => ({ label: type, value: values[type], color: colors[type] })), ' ton');
    const totalEl = root.querySelector('[data-donut-total]');
    if (totalEl) totalEl.textContent = total.toLocaleString('en-US', AMT);
    Object.keys(values).forEach(type => {
      const el = root.querySelector(`[data-donut-value="${type}"]`);
      if (el) el.textContent = values[type].toLocaleString('en-US', AMT);
    });
  };
  let comboArgs = null;
  const setCombo = (rows, masterRows) => {
    const host = root.querySelector('[data-combo-chart]');
    if (!host) return;
    comboArgs = [rows, masterRows];
    const master = new Map((masterRows || []).map(row => [String(row.itemCode ?? '').trim(), String(row.itemName ?? '').trim()]));
    const totalsByCode = new Map();
    rows.forEach(row => {
      const code = String(row.itemCode ?? '').trim();
      if (!code) return;
      const current = totalsByCode.get(code) || { bags: 0, ton: 0 };
      current.bags += num(row.bagQty);
      current.ton += num(row.tonnage);
      totalsByCode.set(code, current);
    });
    const codes = [...new Set([...master.keys(), ...totalsByCode.keys()])].filter(Boolean);
    if (!codes.length) { host.innerHTML = '<p class="combo-empty">No item dispatch data for this month.</p>'; return; }

    const data = codes.map(code => ({ code, name: master.get(code) || code, ...(totalsByCode.get(code) || { bags: 0, ton: 0 }) }));
    const hostW = Math.floor(host.clientWidth) || 620;
    const W = Math.max(hostW, data.length * 60), H = 255, L = 46, R = 42, T = 16, B = 48;
    const PW = W - L - R, PH = H - T - B;
    const maxBags = Math.max(1, ...data.map(x => x.bags));
    const maxTon = Math.max(1, ...data.map(x => x.ton));
    const x = i => L + (i + .5) * PW / data.length;
    const yBags = v => T + PH - v / maxBags * PH;
    const yTon = v => T + PH - v / maxTon * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'combo-svg');
    svg.innerHTML = '<defs><linearGradient id="comboBarGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#2563eb"/></linearGradient><linearGradient id="comboAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f43f5e" stop-opacity=".32"/><stop offset="1" stop-color="#f43f5e" stop-opacity="0"/></linearGradient></defs>';
    svg.style.width = W === hostW ? '100%' : W + 'px';   // fills the box; scrolls only when there are too many items
    const add = (tag, attrs = {}, textValue = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
      if (textValue) el.textContent = textValue;
      svg.appendChild(el);
      return el;
    };
    [0, .5, 1].forEach(ratio => {
      const y = T + PH * ratio;
      add('line', { x1: L, y1: y, x2: W - R, y2: y, class: 'combo-grid' });
      add('text', { x: L - 7, y: y + 4, 'text-anchor': 'end', class: 'combo-axis' }, Math.round(maxBags * (1 - ratio)).toLocaleString('en-US'));
      add('text', { x: W - R + 7, y: y + 4, 'text-anchor': 'start', class: 'combo-axis ton-axis' }, (maxTon * (1 - ratio)).toLocaleString('en-US', { maximumFractionDigits: 1 }));
    });
    const groupW = PW / data.length;
    const barW = Math.min(28, groupW * .42);
    data.forEach((item, i) => {
      const bar = add('rect', { x: x(i) - barW / 2, y: yBags(item.bags), width: barW, height: T + PH - yBags(item.bags), rx: 3, class: 'combo-bar' });
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${item.code} - ${item.name}: ${item.bags.toLocaleString('en-US', AMT)} bags, ${item.ton.toLocaleString('en-US', AMT)} ton`;
      bar.appendChild(title);
      add('text', { x: x(i), y: H - 25, 'text-anchor': 'middle', class: 'combo-label' }, item.code);
    });
    // smooth curve through the Ton points (monotone cubic: no overshoot below the axis or above the peaks)
    const pts = data.map((item, i) => [x(i), yTon(item.ton)]);
    const smoothPath = p => {
      const n = p.length;
      if (n === 1) return `M${p[0][0]},${p[0][1]}`;
      const dx = [], m = [], t = [];
      for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1][0] - p[i][0]; m[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
      t[0] = m[0]; t[n - 1] = m[n - 2];
      for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
      for (let i = 0; i < n - 1; i++) {
        if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
        const aa = t[i] / m[i], bb = t[i + 1] / m[i], s = aa * aa + bb * bb;
        if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * aa * m[i]; t[i + 1] = k * bb * m[i]; }
      }
      let d = `M${p[0][0]},${p[0][1]}`;
      for (let i = 0; i < n - 1; i++) {
        const h = dx[i] / 3;
        d += ` C${p[i][0] + h},${p[i][1] + t[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - t[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
      }
      return d;
    };
    const linePath = smoothPath(pts);
    if (pts.length > 1) add('path', { d: `${linePath} L${pts[pts.length - 1][0]},${T + PH} L${pts[0][0]},${T + PH} Z`, class: 'combo-area' });  // shade under the line
    add('path', { d: linePath, class: 'combo-line' });
    data.forEach((item, i) => {
      const point = add('circle', { cx: x(i), cy: yTon(item.ton), r: 4, class: 'combo-point' });
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${item.code} - ${item.name}: ${item.ton.toLocaleString('en-US', AMT)} ton`;
      point.appendChild(title);
    });
    add('line', { x1: L, y1: T + PH, x2: W - R, y2: T + PH, class: 'combo-axis-line' });
    host.innerHTML = '';
    host.appendChild(svg);
  };
  // redraw the combo chart when the window size changes so it keeps filling its box
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!root.isConnected) { window.removeEventListener('resize', onResize); return; }
      if (comboArgs) setCombo(...comboArgs);
      if (chicksDayArgs && !root.querySelector('[data-chicks-view]')?.hidden) setChicksDayChart(...chicksDayArgs);
    }, 150);
  };
  window.addEventListener('resize', onResize);
  const rowsOf = month => allRows.filter(row => String(row.grnDate ?? '').slice(0, 7) === month);
  const prevMonth = month => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  // "▲ 12.5% vs Oct" under each card: green = up, red = down, grey = same / no data last month
  const setDelta = (key, cur, prev, label) => {
    const el = root.querySelector(`[data-delta="${key}"]`);
    if (!el) return;
    el.className = 'dashboard-kpi-delta';
    if (!label) { el.textContent = ''; return; }
    if (!prev) { el.classList.add('flat'); el.textContent = `– no data in ${label}`; return; }
    const pct = (cur - prev) / prev * 100;
    if (Math.abs(pct) < 0.05) { el.classList.add('flat'); el.textContent = `▬ 0% vs ${label}`; return; }
    el.classList.add(pct > 0 ? 'up' : 'down');
    el.textContent = `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct).toLocaleString('en-US', { maximumFractionDigits: 1 })}% vs ${label}`;
  };
  // Small line chart at the right of each value: the last 6 months ending at the selected month.
  // Green = this month is above last month, red = below, grey = same. Hover a dot to see the month's value.
  const SPARK_MONTHS = 6;
  const setSpark = (key, points) => {
    const el = root.querySelector(`[data-spark="${key}"]`);
    if (!el) return;
    if (!points) { el.innerHTML = ''; return; }
    const W = 92, H = 38, PAD = 5;
    const vals = points.map(p => p.v);
    const min = Math.min(...vals), max = Math.max(...vals);
    const x = i => PAD + i * (W - 2 * PAD) / (points.length - 1);
    const y = v => max === min ? H / 2 : H - PAD - (v - min) / (max - min) * (H - 2 * PAD);
    const last = vals[vals.length - 1], before = vals[vals.length - 2];
    const tone = last > before ? 'up' : last < before ? 'down' : 'flat';
    const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    const area = `${x(0).toFixed(1)},${H} ${line} ${x(points.length - 1).toFixed(1)},${H}`;
    const dots = points.map((p, i) =>
      `<circle class="spark-hit" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="5"><title>${p.label}: ${p.v.toLocaleString('en-US', AMT)}</title></circle>`).join('');
    el.innerHTML = `<svg class="spark ${tone}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Last ${points.length} months trend">` +
      `<polygon class="spark-area" points="${area}"/><polyline class="spark-line" points="${line}"/>` +
      `<circle class="spark-end" cx="${x(points.length - 1).toFixed(1)}" cy="${y(last).toFixed(1)}" r="3"/>${dots}</svg>`;
  };
  const render = (rows, prevRows, label) => {
    const t = totals(rows);
    const p = totals(prevRows);
    set('bags', format(t.bags));
    set('ton', t.ton.toLocaleString('en-US', AMT));
    set('value', t.value.toLocaleString('en-US', AMT));
    set('dispatch', format(t.dispatch));
    setDonut(rows);
    setCombo(rows, allRows.masterItems || []);
    ['bags', 'ton', 'value', 'dispatch'].forEach(key => setDelta(key, t[key], p[key], label));
  };
  const renderFiltered = () => {
    const month = monthInput?.value || '';
    if (!month) {
      render(allRows, [], '');
      ['bags', 'ton', 'value', 'dispatch'].forEach(key => setSpark(key, null));
      return;
    }
    const months = [month];
    while (months.length < SPARK_MONTHS) months.unshift(prevMonth(months[0]));
    const series = months.map(m => ({
      label: new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleString('en-US', { month: 'short', year: 'numeric' }),
      t: totals(rowsOf(m))
    }));
    ['bags', 'ton', 'value', 'dispatch'].forEach(key => setSpark(key, series.map(s => ({ label: s.label, v: s.t[key] }))));
    const prev = prevMonth(month);
    const label = new Date(+prev.slice(0, 4), +prev.slice(5) - 1, 1).toLocaleString('en-US', { month: 'short' });
    render(rowsOf(month), rowsOf(prev), label);
  };
  const setChicksDonut = rows => {
    const fields = [
      ['pannalaQty', '#2563eb', 'Pannala'], ['kotadeniyawaQty', '#16a34a', 'Kotadeniyawa'], ['weerapokunaQty', '#f59e0b', 'Weerapokuna'],
      ['epaladeniyaQty', '#8b5cf6', 'Epaladeniya'], ['buybackQty', '#ec4899', 'Buyback'], ['saleQty', '#f97316', 'Sale'],
      ['cullsQty', '#64748b', 'Culls Chicks Sale']
    ];
    const values = Object.fromEntries(fields.map(([key]) => [key, rows.reduce((sum, row) => sum + chickQty(row[key]), 0)]));
    const total = Object.values(values).reduce((sum, value) => sum + value, 0);
    drawRing(root.querySelector('[data-chicks-donut]'),
      fields.map(([key, color, label]) => ({ label, value: values[key], color })), ' chicks', { size: 190, stroke: 20, gap: 2 });
    const totalEl = root.querySelector('[data-chicks-donut-total]');
    if (totalEl) totalEl.textContent = total.toLocaleString('en-US', AMT);
    fields.forEach(([key]) => {
      const el = root.querySelector(`[data-chick-value="${key}"]`);
      if (el) el.textContent = values[key].toLocaleString('en-US', AMT);
    });
  };
  // Day-wise chicks distribution: one stacked column per day of the selected month (all days shown),
  // each column split by destination. Hover a column for the day's breakdown.
  let chicksDayArgs = null;
  const setChicksDayChart = (rows, month) => {
    const host = root.querySelector('[data-chicks-day-chart]');
    if (!host) return;
    chicksDayArgs = [rows, month];
    const fields = [
      ['pannalaQty', '#2563eb', 'Pannala'], ['kotadeniyawaQty', '#16a34a', 'Kotadeniyawa'], ['weerapokunaQty', '#f59e0b', 'Weerapokuna'],
      ['epaladeniyaQty', '#8b5cf6', 'Epaladeniya'], ['buybackQty', '#ec4899', 'Buyback'], ['saleQty', '#f97316', 'Sale'],
      ['cullsQty', '#64748b', 'Culls Chicks Sale']
    ];
    const byDay = new Map();
    rows.forEach(row => {
      const day = String(row.deliveryDate ?? '').slice(0, 10);
      if (!day) return;
      const values = byDay.get(day) || {};
      fields.forEach(([key]) => { values[key] = (values[key] || 0) + chickQty(row[key]); });
      byDay.set(day, values);
    });
    if (!byDay.size) { host.innerHTML = '<p class="combo-empty">No daily distribution data for this month.</p>'; return; }

    // every day of the selected month (or just the days that have data when no month is selected)
    let days;
    if (month) {
      const [y, m] = month.split('-').map(Number);
      days = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
    } else {
      days = [...byDay.keys()].sort();
    }
    const valueOf = (day, key) => (byDay.get(day) || {})[key] || 0;
    const dayTotal = day => fields.reduce((sum, [key]) => sum + valueOf(day, key), 0);
    const maxTotal = Math.max(1, ...days.map(dayTotal));

    // round axis numbers (e.g. 0, 20k, 40k, 60k, 80k)
    const rough = maxTotal / 4;
    const pow = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].map(f => f * pow).find(s => s >= rough);
    const top = Math.ceil(maxTotal / step) * step;
    const ticks = [];
    for (let v = 0; v <= top + step / 1000; v += step) ticks.push(v);
    const short = v => v >= 1000 ? `${Number((v / 1000).toFixed(1))}k` : String(Math.round(v));

    const hostW = Math.floor(host.clientWidth) || 640;
    const cardH = host.closest('.chicks-day-chart-card')?.clientHeight || 0;
    const H = Math.min(520, Math.max(320, cardH ? cardH - 150 : 340));
    const L = 46, R = 12, T = 14, B = 30;
    const W = Math.max(hostW, days.length * 16 + L + R);
    const PW = W - L - R, PH = H - T - B;
    const groupW = PW / days.length;
    const barW = Math.min(26, groupW * .62);
    const gx = i => L + (i + .5) * groupW;
    const y = v => T + PH - v / top * PH;

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'chicks-day-svg');
    svg.style.height = `${H}px`;
    svg.style.width = W === hostW ? '100%' : `${W}px`;   // fills the box; scrolls only when the box is very narrow
    const add = (parent, tag, attrs = {}, textValue = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
      if (textValue) el.textContent = textValue;
      parent.appendChild(el);
      return el;
    };

    ticks.forEach(v => {
      add(svg, 'line', { x1: L, y1: y(v), x2: W - R, y2: y(v), class: 'chicks-day-grid' });
      add(svg, 'text', { x: L - 8, y: y(v) + 3.5, 'text-anchor': 'end', class: 'chicks-day-axis' }, short(v));
    });

    const defs = add(svg, 'defs');
    const labelEvery = groupW >= 17 ? 1 : 2;
    days.forEach((day, i) => {
      const [dy, dm, dd] = day.split('-').map(Number);
      const dayName = new Date(dy, dm - 1, dd).toLocaleString('en-US', { month: 'short', day: 'numeric' });
      const total = dayTotal(day);
      const tip = [dayName]
        .concat(fields.filter(([key]) => valueOf(day, key) > 0).map(([key, , label]) => `${label}: ${valueOf(day, key).toLocaleString('en-US', AMT)}`))
        .concat([`Total: ${total.toLocaleString('en-US', AMT)} chicks`]).join('\n');
      const col = add(svg, 'g', { class: 'chicks-day-col' });
      add(col, 'rect', { x: gx(i) - groupW / 2, y: T, width: groupW, height: PH, class: 'chicks-day-hit' }).appendChild(
        Object.assign(document.createElementNS(ns, 'title'), { textContent: tip }));
      if (total > 0) {
        // the whole column is clipped to one rounded shape, so only the top of the stack is rounded
        const clip = add(defs, 'clipPath', { id: `chicksDayClip${i}` });
        add(clip, 'rect', { x: gx(i) - barW / 2, y: y(total), width: barW, height: T + PH - y(total) + 4, rx: Math.min(5, barW / 2) });
        const stack = add(col, 'g', { 'clip-path': `url(#chicksDayClip${i})` });
        let base = T + PH;
        fields.forEach(([key, color]) => {
          const value = valueOf(day, key);
          if (!value) return;
          const h = value / top * PH;
          base -= h;
          add(stack, 'rect', { x: gx(i) - barW / 2, y: base, width: barW, height: h, fill: color, class: 'chicks-day-bar' }).appendChild(
            Object.assign(document.createElementNS(ns, 'title'), { textContent: tip }));
        });
      }
      if (i % labelEvery === 0) add(svg, 'text', { x: gx(i), y: H - 10, 'text-anchor': 'middle', class: 'chicks-day-label' }, String(dd));
    });
    add(svg, 'line', { x1: L, y1: T + PH, x2: W - R, y2: T + PH, class: 'chicks-day-axis-line' });
    host.innerHTML = '';
    host.appendChild(svg);
  };
  const renderChicks = () => {
    const month = monthInput?.value || '';
    const chicksOf = m => chicksRows
      .filter(row => String(row.deliveryDate ?? '').slice(0, 7) === m)
      .reduce((sum, row) => sum + chickRowTotal(row), 0);
    const total = month ? chicksOf(month) : chicksRows.reduce((sum, row) => sum + chickRowTotal(row), 0);
    const el = root.querySelector('[data-chicks-total]');
    if (el) el.textContent = total.toLocaleString('en-US', AMT);
    setChicksDonut(month ? chicksRows.filter(row => String(row.deliveryDate ?? '').slice(0, 7) === month) : chicksRows);
    setChicksDayChart(month ? chicksRows.filter(row => String(row.deliveryDate ?? '').slice(0, 7) === month) : chicksRows, month);
    // same trend line (last 6 months) and "▲ % vs last month" as the feed cards
    if (!month) { setSpark('chicks', null); setDelta('chicks', 0, 0, ''); return; }
    const months = [month];
    while (months.length < SPARK_MONTHS) months.unshift(prevMonth(months[0]));
    const monthName = (m, opts) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleString('en-US', opts);
    setSpark('chicks', months.map(m => ({ label: monthName(m, { month: 'short', year: 'numeric' }), v: chicksOf(m) })));
    const prev = prevMonth(month);
    setDelta('chicks', total, chicksOf(prev), monthName(prev, { month: 'short' }));
  };
  const setParentsFoc14Chart = rows => {
    const host = root.querySelector('[data-parents-foc14-chart]');
    if (!host) return;
    const byMonth = new Map();
    rows.forEach(row => {
      const month = String(row.date ?? '').slice(0, 7);
      if (!month) return;
      const item = byMonth.get(month) || { total: 0, foc14: 0 };
      item.total += num(row.total);
      item.foc14 += num(row.foc14);
      byMonth.set(month, item);
    });
    const months = [...byMonth.keys()].sort();
    if (!months.length) { host.innerHTML = '<p class="combo-empty">No placement data for this year.</p>'; return; }
    const W = Math.max(560, months.length * 82), H = 280, L = 48, R = 18, T = 16, B = 48;
    const PW = W - L - R, PH = H - T - B;
    const max = Math.max(1, ...months.flatMap(month => [byMonth.get(month).total, byMonth.get(month).foc14]));
    const x = i => L + (i + .5) * PW / months.length;
    const y = value => T + PH - value / max * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'parents-month-svg');
    const add = (tag, attrs = {}, textValue = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
      if (textValue) el.textContent = textValue;
      svg.appendChild(el);
      return el;
    };
    [0, .5, 1].forEach(ratio => {
      const lineY = T + PH * ratio;
      add('line', { x1: L, y1: lineY, x2: W - R, y2: lineY, class: 'parents-grid' });
      add('text', { x: L - 7, y: lineY + 4, 'text-anchor': 'end', class: 'parents-axis' }, Math.round(max * (1 - ratio)).toLocaleString('en-US'));
    });
    const groupW = PW / months.length, barW = Math.min(22, groupW * .24);
    months.forEach((month, i) => {
      const item = byMonth.get(month);
      const totalBar = add('rect', { x: x(i) - barW - 3, y: y(item.total), width: barW, height: T + PH - y(item.total), rx: 3, class: 'parents-total-bar' });
      const focBar = add('rect', { x: x(i) + 3, y: y(item.foc14), width: barW, height: T + PH - y(item.foc14), rx: 3, class: 'parents-foc14-bar' });
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${month}: Total ${item.total.toLocaleString('en-US')}, FOC (14%) ${item.foc14.toLocaleString('en-US')}`;
      totalBar.appendChild(title);
      focBar.appendChild(title.cloneNode(true));
      const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleString('en-US', { month: 'short' });
      add('text', { x: x(i), y: H - 22, 'text-anchor': 'middle', class: 'parents-label' }, monthName);
    });
    add('line', { x1: L, y1: T + PH, x2: W - R, y2: T + PH, class: 'parents-axis-line' });
    host.innerHTML = '';
    host.appendChild(svg);
  };
  const renderParents = () => {
    const year = yearInput?.value || '';
    const rows = year ? parentRows.filter(row => String(row.year ?? '').trim() === year) : parentRows;
    const quantity = rows.reduce((sum, row) => sum + num(row.quantity), 0);
    const foc4 = rows.reduce((sum, row) => sum + num(row.foc4), 0);
    const total = rows.reduce((sum, row) => sum + num(row.total), 0);
    const foc14 = rows.reduce((sum, row) => sum + num(row.foc14), 0);
    const values = { quantity, foc4, total, foc14 };
    Object.entries(values).forEach(([key, value]) => {
      const el = root.querySelector(`[data-parent-kpi="${key}"]`);
      if (el) el.textContent = value.toLocaleString('en-US', AMT);
    });
    setParentsMonthChart(rows);
    setParentsFoc14Chart(rows);
  };
  const setParentsMonthChart = rows => {
    const host = root.querySelector('[data-parents-month-chart]');
    if (!host) return;
    const byMonth = new Map();
    rows.forEach(row => {
      const date = String(row.date ?? '').slice(0, 7);
      if (!date) return;
      const item = byMonth.get(date) || { quantity: 0, foc4: 0 };
      item.quantity += num(row.quantity);
      item.foc4 += num(row.foc4);
      byMonth.set(date, item);
    });
    const months = [...byMonth.keys()].sort();
    if (!months.length) { host.innerHTML = '<p class="combo-empty">No placement data for this year.</p>'; return; }
    const W = Math.max(620, months.length * 74), H = 280, L = 48, R = 18, T = 16, B = 48;
    const PW = W - L - R, PH = H - T - B;
    const totals = months.map(month => byMonth.get(month).quantity + byMonth.get(month).foc4);
    const max = Math.max(1, ...totals);
    const x = i => L + (i + .5) * PW / months.length;
    const y = value => T + PH - value / max * PH;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'parents-month-svg');
    const add = (tag, attrs = {}, textValue = '') => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
      if (textValue) el.textContent = textValue;
      svg.appendChild(el);
      return el;
    };
    [0, .5, 1].forEach(ratio => {
      const lineY = T + PH * ratio;
      add('line', { x1: L, y1: lineY, x2: W - R, y2: lineY, class: 'parents-grid' });
      add('text', { x: L - 7, y: lineY + 4, 'text-anchor': 'end', class: 'parents-axis' }, Math.round(max * (1 - ratio)).toLocaleString('en-US'));
    });
    const barW = Math.min(42, PW / months.length * .55);
    months.forEach((month, i) => {
      const item = byMonth.get(month);
      const qtyH = item.quantity / max * PH;
      const focH = item.foc4 / max * PH;
      const base = T + PH;
      const qty = add('rect', { x: x(i) - barW / 2, y: base - qtyH, width: barW, height: qtyH, rx: 3, class: 'parents-quantity-bar' });
      const foc = add('rect', { x: x(i) - barW / 2, y: base - qtyH - focH, width: barW, height: focH, rx: 3, class: 'parents-foc-bar' });
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${month}: Quantity ${item.quantity.toLocaleString('en-US')}, FOC (4%) ${item.foc4.toLocaleString('en-US')}, Total ${totals[i].toLocaleString('en-US')}`;
      qty.appendChild(title);
      foc.appendChild(title.cloneNode(true));
      const monthName = new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1)
        .toLocaleString('en-US', { month: 'short' });
      add('text', { x: x(i), y: H - 22, 'text-anchor': 'middle', class: 'parents-label' }, monthName);
    });
    add('line', { x1: L, y1: T + PH, x2: W - R, y2: T + PH, class: 'parents-axis-line' });
    host.innerHTML = '';
    host.appendChild(svg);
  };
  // skeleton loading: the cards of a view shimmer while its sheet is being read
  const skeleton = (selector, on) => root.querySelectorAll(selector).forEach(el => el.classList.toggle('is-skeleton', on));
  const SKEL_FEED = '.dashboard-kpis .dashboard-kpi-card, .dashboard-chart-row .dashboard-chart-card';
  const SKEL_CHICKS = '[data-chicks-view] .chicks-main-kpi, [data-chicks-view] .chicks-distribution-card, [data-chicks-view] .chicks-day-chart-card';
  const SKEL_PARENTS = '[data-parents-view] .parents-kpi-card, [data-parents-view] .parents-month-chart-card';
  const loadParents = async () => {
    showDashboardMode('parents');
    if (parentRows.length) { renderParents(); return; }
    const url = SHEET_URLS.feedOrder;
    if (!url) return;
    skeleton(SKEL_PARENTS, true);
    try {
      const response = await fetch(`${url}?sheet=${encodeURIComponent('C.Parent.Act')}&all=1`);
      const json = await response.json();
      if (!json.ok) return;
      parentRows = Array.isArray(json.rows) ? json.rows : [];
      const years = [...new Set(parentRows.map(row => String(row.year ?? '').trim()).filter(Boolean))].sort().reverse();
      if (yearInput) {
        yearInput.innerHTML = '<option value="">All Years</option>';
        years.forEach(year => yearInput.add(new Option(year, year)));
        const current = String(new Date().getFullYear());
        yearInput.value = years.includes(current) ? current : (years[0] || '');
      }
      if (currentMode === 'parents') renderParents();
    } catch (error) { console.error('Could not load parent placement data', error); }
    finally { skeleton(SKEL_PARENTS, false); }
  };
  let currentMode = 'feed';
  const showDashboardMode = mode => {
    currentMode = mode;
    const feedSections = root.querySelectorAll('.dashboard-kpis, .dashboard-chart-row');
    const chicksView = root.querySelector('[data-chicks-view]');
    const parentsView = root.querySelector('[data-parents-view]');
    const title = root.querySelector('.dashboard-page-name');
    const isChicks = mode === 'chicks';
    const isParents = mode === 'parents';
    feedSections.forEach(section => { section.hidden = isChicks || isParents; });
    if (chicksView) chicksView.hidden = !isChicks;
    if (parentsView) parentsView.hidden = !isParents;
    if (monthInput) monthInput.hidden = isParents;
    if (yearInput) yearInput.hidden = !isParents;
    if (title) title.textContent = isChicks ? 'Actual Chicks Distribution Dashboard' : isParents ? 'Actual Chick Placement Dashboard' : 'Actual Feed Dispatch Dashboard';
    if (isChicks) renderChicks(); else if (isParents) renderParents(); else renderFiltered();
  };
  const loadChicks = async () => {
    showDashboardMode('chicks');
    if (chicksRows.length) return;
    const url = SHEET_URLS.feedOrder;
    if (!url) return;
    skeleton(SKEL_CHICKS, true);
    try {
      const response = await fetch(`${url}?sheet=${encodeURIComponent('C.Dist.Actual')}&all=1`);
      const json = await response.json();
      if (json.ok) {
        chicksRows = Array.isArray(json.rows) ? json.rows : [];
        if (currentMode === 'chicks') renderChicks();
      }
    } catch (error) { console.error('Could not load chicks dashboard data', error); }
    finally { skeleton(SKEL_CHICKS, false); }
  };

  async function load() {
    ['bags', 'ton', 'value', 'dispatch'].forEach(key => set(key, '…'));
    const url = SHEET_URLS.feedGRN;
    if (!url) { ['bags', 'ton', 'value', 'dispatch'].forEach(key => set(key, '-')); return; }

    skeleton(SKEL_FEED, true);
    try {
      const response = await fetch(`${url}?sheet=${encodeURIComponent('Feed GRN')}&all=1`);
      const json = await response.json();
      if (!json.ok) throw new Error(json.error || 'Dashboard data load failed');

      allRows = Array.isArray(json.rows) ? json.rows : [];
      const masterResponse = await fetch(`${url}?sheet=${encodeURIComponent('Master Items')}&all=1`);
      const masterJson = await masterResponse.json();
      allRows.masterItems = masterJson.ok && Array.isArray(masterJson.rows) ? masterJson.rows : [];
      renderFiltered();
    } catch (error) {
      console.error('Could not load dashboard data', error);
      ['bags', 'ton', 'value', 'dispatch'].forEach(key => set(key, '-'));
    } finally { skeleton(SKEL_FEED, false); }
  }

  monthInput?.addEventListener('change', () => {
    if (!root.querySelector('[data-chicks-view]')?.hidden) renderChicks();
    else if (!root.querySelector('[data-parents-view]')?.hidden) renderParents();
    else renderFiltered();
  });
  yearInput?.addEventListener('change', renderParents);
  root.querySelectorAll('.dashboard-mode').forEach(button => {
    button.addEventListener('click', event => {
      event.preventDefault();
      const type = button.dataset.dashboardType;
      if (type === 'feed') {
        root.querySelectorAll('.dashboard-mode').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        showDashboardMode('feed');
      } else if (type === 'chicks') {
        root.querySelectorAll('.dashboard-mode').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        loadChicks();
      } else if (type === 'parents') {
        root.querySelectorAll('.dashboard-mode').forEach(item => item.classList.remove('active'));
        button.classList.add('active');
        loadParents();
      } else {
        showToast(`${button.title} will be added next.`, 'success');
      }
    });
  });
  // ---------- glass hover card (all three dashboards) ----------
  // The charts describe their parts with an SVG <title> ("Pannala: 27,800 chicks" or several lines for a day).
  // Instead of the plain browser tooltip, show that text in one frosted-glass card that follows the pointer.
  root.__glassCleanup?.();                     // the tab was opened before: drop the old card and listeners
  const marker = root.querySelector('.dashboard-filter-bar');
  const glass = document.createElement('div');
  glass.className = 'glass-tip';
  glass.setAttribute('role', 'tooltip');
  document.body.appendChild(glass);
  let glassNode = null;
  const hideGlass = () => { glass.classList.remove('show'); glassNode = null; };
  const tipOf = start => {
    // the nearest element (the pointer target or its parents inside the chart) that has a <title>
    for (let node = start; node && node !== root && node.nodeType === 1; node = node.parentNode) {
      if (node.__tip === undefined) {
        const t = [...node.children].find(child => child.tagName && child.tagName.toLowerCase() === 'title');
        if (t) { node.__tip = t.textContent; t.remove(); }       // taking the <title> out stops the plain browser tooltip
      }
      if (node.__tip) return node;
      if (node.tagName && node.tagName.toLowerCase() === 'svg') break;
    }
    return null;
  };
  const fillGlass = (text, node) => {
    const lines = String(text).split('\n').filter(Boolean);
    glass.textContent = '';
    const row = (label, value, color) => {
      const el = document.createElement('div');
      el.className = 'glass-tip-row';
      if (color) { const dot = document.createElement('i'); dot.style.background = color; el.appendChild(dot); }
      const l = document.createElement('span'); l.textContent = label; el.appendChild(l);
      if (value) { const v = document.createElement('strong'); v.textContent = value; el.appendChild(v); }
      glass.appendChild(el);
    };
    const split = line => { const m = line.match(/^(.*?):\s+(.*)$/); return m ? [m[1], m[2]] : [line, '']; };
    if (lines.length > 1) {
      const head = document.createElement('div');
      head.className = 'glass-tip-title';
      head.textContent = lines[0];
      glass.appendChild(head);
      lines.slice(1).forEach(line => { const [a, b] = split(line); row(a, b, ''); });
    } else {
      const [a, b] = split(lines[0] || '');
      const paint = node.getAttribute('stroke') || node.getAttribute('fill') || '';
      row(a, b, /^#|^rgb/i.test(paint) ? paint : '');
    }
  };
  const moveGlass = event => {
    const pad = 14, w = glass.offsetWidth, h = glass.offsetHeight;
    let x = event.clientX + pad, y = event.clientY + pad;
    if (x + w > window.innerWidth - 8) x = event.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = event.clientY - h - pad;
    glass.style.left = `${Math.max(8, x)}px`;
    glass.style.top = `${Math.max(8, y)}px`;
  };
  const onOver = event => {
    if (!marker.isConnected) { hideGlass(); return; }   // another tab is open now
    const node = tipOf(event.target);
    if (!node) { hideGlass(); return; }
    if (node !== glassNode) { glassNode = node; fillGlass(node.__tip, node); }
    glass.classList.add('show');
    moveGlass(event);
  };
  const onMove = event => { if (glassNode && marker.isConnected) moveGlass(event); };
  root.addEventListener('mouseover', onOver);
  root.addEventListener('mousemove', onMove);
  root.addEventListener('mouseleave', hideGlass);
  window.addEventListener('scroll', hideGlass, true);
  root.__glassCleanup = () => {
    root.removeEventListener('mouseover', onOver);
    root.removeEventListener('mousemove', onMove);
    root.removeEventListener('mouseleave', hideGlass);
    window.removeEventListener('scroll', hideGlass, true);
    glass.remove();
  };
  load();
};
