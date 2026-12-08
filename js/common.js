// every amount in the web system is shown as 0,000,000.00
const AMT = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

/* Shared helpers for all pages */

// List popup: pick one option. Returns a Promise<number|null> (index of the chosen option).
function chooseBox(message, options) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-box choose-box';
    dlg.innerHTML = `
      <p class="confirm-msg"></p>
      <div class="choose-list"></div>
      <div class="confirm-actions">
        <button type="button" class="btn btn-secondary" data-cancel>Cancel</button>
      </div>`;
    dlg.querySelector('.confirm-msg').textContent = message;
    const list = dlg.querySelector('.choose-list');
    options.forEach((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choose-item';
      b.dataset.idx = i;
      b.textContent = text;
      list.appendChild(b);
    });
    document.body.appendChild(dlg);

    const close = v => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('click', e => {
      const item = e.target.closest('[data-idx]');
      if (item) close(Number(item.dataset.idx));
      else if (e.target.closest('[data-cancel]') || e.target === dlg) close(null);
    });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(null); });

    dlg.showModal();
    list.querySelector('.choose-item')?.focus();
  });
}

// The whole system shows dates as DD-MM-YYYY. fmtDate("2026-11-19") -> "19-11-2026" (anything else is returned as it is)
function fmtDate(v) {
  const m = String(v ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(v ?? '');
}

// Preview popup: shows label/value rows and asks to confirm. Returns a Promise<boolean>.
function previewBox(title, items, { yes = 'Confirm & Save', no = 'Back' } = {}) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-box preview-box';
    dlg.innerHTML = `
      <h3 class="preview-title"></h3>
      <dl class="preview-list"></dl>
      <div class="confirm-actions">
        <button type="button" class="btn btn-secondary" data-ans="no">${no}</button>
        <button type="button" class="btn btn-save" data-ans="yes">${yes}</button>
      </div>`;
    dlg.querySelector('.preview-title').textContent = title;
    const list = dlg.querySelector('.preview-list');
    items.forEach(([label, value]) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value === '' || value == null ? '-' : fmtDate(value);
      list.append(dt, dd);
    });
    document.body.appendChild(dlg);

    const close = ans => { dlg.close(); dlg.remove(); resolve(ans); };
    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-ans]');
      if (b) close(b.dataset.ans === 'yes');
      else if (e.target === dlg) close(false);
    });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(false); });

    dlg.showModal();
    dlg.querySelector('[data-ans="yes"]').focus();
  });
}

// Small confirm box in the middle of the window. Returns a Promise<boolean>.
function confirmBox(message, { yes = 'Yes', no = 'No' } = {}) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'confirm-box';
    dlg.innerHTML = `
      <p class="confirm-msg"></p>
      <div class="confirm-actions">
        <button type="button" class="btn btn-secondary" data-ans="no">${no}</button>
        <button type="button" class="btn btn-danger" data-ans="yes">${yes}</button>
      </div>`;
    dlg.querySelector('.confirm-msg').textContent = message;
    document.body.appendChild(dlg);

    const close = ans => { dlg.close(); dlg.remove(); resolve(ans); };

    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-ans]');
      if (b) close(b.dataset.ans === 'yes');
      else if (e.target === dlg) close(false); // click on the dark backdrop
    });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(false); }); // Esc key

    dlg.showModal();
    dlg.querySelector('[data-ans="no"]').focus();
  });
}

// Small pop-up message at the top of the window (disappears by itself).
// type: 'success' (green) or 'error' (red)
let activeInfoToast = null;   // the "Saving..." pop-up that is on screen (the next message takes its place)
function showToast(message, type = 'success', duration = 3200) {
  let host = document.getElementById('toast-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toast-host';
    document.body.appendChild(host);
  }
  const iconOf = t => t === 'success' ? '✓' : t === 'info' ? '' : '!';

  // a "Saving..." pop-up is open: the result message takes its place (same box changes colour and text, no jump)
  if (activeInfoToast && activeInfoToast.el.isConnected && type !== 'info') {
    const cur = activeInfoToast;
    activeInfoToast = null;
    cur.morphed = true;
    clearTimeout(cur.timer);
    cur.el.className = 'toast show toast-' + type;
    cur.icon.textContent = iconOf(type);
    cur.text.textContent = message;
    cur.timer = setTimeout(() => { cur.el.classList.remove('show'); setTimeout(() => cur.el.remove(), 300); }, duration);
    return { hide: () => {} };
  }

  const toast = document.createElement('div');
  toast.className = 'toast toast-' + type;
  toast.setAttribute('role', 'status');
  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.textContent = iconOf(type);
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(icon, text);
  host.appendChild(toast);

  const state = { el: toast, icon, text, timer: 0, morphed: false };
  requestAnimationFrame(() => toast.classList.add('show'));
  const hide = () => {
    if (state.morphed) return;               // it already turned into the result message
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
    if (activeInfoToast === state) activeInfoToast = null;
  };
  state.timer = setTimeout(hide, duration);
  if (type === 'info') activeInfoToast = state;
  return { hide };   // lets the caller close it early (for example the "Saving..." message)
}

// Adds a small Export menu to a report table. CSV and PDF use the rows currently
// visible after filtering. PDF is generated and downloaded in the browser.
function setupTableExport(root, table, fileName = 'farm-report') {
  const head = root?.querySelector('.list-section .section-head');
  if (!head || !table || head.querySelector('.export-wrap')) return;

  const wrap = document.createElement('div');
  wrap.className = 'export-wrap';
  wrap.innerHTML = `
    <button type="button" class="export-btn" aria-label="Export report" title="Export report">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
      <span>Export</span>
    </button>
    <div class="export-menu" hidden>
      <button type="button" data-export="csv">Export CSV</button>
      <button type="button" data-export="pdf">Export PDF</button>
    </div>`;
  head.appendChild(wrap);

  const button = wrap.querySelector('.export-btn');
  const menu = wrap.querySelector('.export-menu');
  const safeName = String(fileName).replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'farm-report';

  const csvCell = value => {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim();
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const reportName = () => document.getElementById('page-title')?.textContent?.trim() || 'Farm Report';
  const filterText = () => {
    const parts = [];
    const from = root.querySelector('.range-from')?.value;
    const to = root.querySelector('.range-to')?.value;
    const month = root.querySelector('.month-filter')?.value;
    const year = root.querySelector('.year-filter')?.value;
    const week = root.querySelector('.week-filter');
    const dateValue = v => v ? fmtDate(v) : '';
    if (from) parts.push(`From: ${dateValue(from)}`);
    if (to) parts.push(`To: ${dateValue(to)}`);
    if (month) {
      const [y, m] = month.split('-');
      const monthName = new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
      parts.push(`Month: ${monthName}`);
    }
    if (year) parts.push(`Year: ${year}`);
    if (week?.value) parts.push(`Week: ${week.options[week.selectedIndex]?.textContent || week.value}`);
    return parts.length ? parts.join('  •  ') : 'All records';
  };
  const downloadCsv = () => {
    const lines = [...table.rows].map(row => [...row.cells].map(cell => csvCell(cell.innerText)).join(','));
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${safeName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  };
  const downloadPdf = async () => {
    if (!window.jspdf?.jsPDF) {
      showToast('PDF export library could not be loaded. Check the internet connection.', 'error');
      return;
    }
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const printedAt = new Date().toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    let logoData = null;
    try {
      const logoBlob = await (await fetch('Assets/logo.png')).blob();
      logoData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(logoBlob);
      });
    } catch (e) { /* if the logo cannot be loaded, the PDF is made without it */ }
    if (typeof doc.autoTable !== 'function') {
      showToast('PDF table plugin could not be loaded. Check the internet connection.', 'error');
      return;
    }
    try {
      doc.autoTable({
        html: table,
        startY: 32,
        theme: 'plain',
        styles: { fontSize: 7, cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 }, valign: 'middle', textColor: [31, 41, 55] },
        headStyles: { fillColor: [27, 42, 91], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', valign: 'middle' },
        footStyles: { fillColor: [226, 232, 240], textColor: [17, 24, 39], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [244, 247, 251] },
        tableLineColor: [190, 198, 208],
        tableLineWidth: .2,
        rowPageBreak: 'avoid',   // a row is never cut between two pages
        didParseCell: data => {
          const txt = (data.cell.text || []).join('').trim();
          if (data.section === 'head') {
            data.cell.styles.halign = 'center';
            data.cell.styles.valign = 'middle';
          } else if (/^\d{2}-\d{2}-\d{4}$/.test(txt)) {
            data.cell.styles.halign = 'center';               // dates: 05-12-2026
          } else if (/^-?[\d,]+(\.\d+)?%?$/.test(txt)) {
            data.cell.styles.halign = 'right';                // numbers: 14,600.00
          }
          if (data.section === 'body') {
            data.cell.styles.fillColor = data.row.index % 2 === 0 ? [255, 255, 255] : [244, 247, 251];
          }
        },
        didDrawCell: data => {
          // Draw only horizontal separators; no vertical column lines.
          if (data.section === 'foot') {
            doc.setDrawColor(27, 42, 91);
            doc.setLineWidth(.4);
            doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          }
          if (data.section === 'head' || data.section === 'body' || data.section === 'foot') {
            doc.setDrawColor(184, 194, 188);
            doc.setLineWidth(.15);
            doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
            // Feed Dispatch Report: grey vertical lines between the columns, like on the screen
            {
              // drawn on the LEFT edge of every cell but the first: the next cell's fill would cover a line on the right edge
              if (data.column.index > 0 && data.section !== 'foot') {
                doc.setDrawColor(170, 179, 174);
                doc.setLineWidth(.2);
                doc.line(data.cell.x, data.cell.y, data.cell.x, data.cell.y + data.cell.height);
              }
            }
          }
        },
        margin: { top: 32, bottom: 16, left: 8, right: 8 },
        didDrawPage: data => {
          // Heading: vertical lines are drawn here, after all the cells, so no other cell can cover them.
          // A rowSpan cell (DATE, PANNALA ...) gets a line through BOTH heading rows.
          const tbl = data.table;
          tbl.head.forEach((hr, ri) => {
            Object.values(hr.cells).forEach(c => {
              if (Math.abs(c.x - tbl.settings.margin.left) < 0.5) return;   // no line on the left edge of the table
              const lineH = tbl.head.slice(ri, ri + c.rowSpan).reduce((t, r) => t + r.height, 0);
              doc.setDrawColor(170, 179, 174);
              doc.setLineWidth(.2);
              doc.line(c.x, c.y, c.x, c.y + lineH);
            });
          });
          const pageWidth = doc.internal.pageSize.getWidth();
          const pageHeight = doc.internal.pageSize.getHeight();
          const title = reportName();
          const filters = filterText();

          doc.setTextColor(17, 17, 17);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(10);
          doc.text('Farm Coordination Department', pageWidth - 8, 9, { align: 'right' });
          const logoH = 9;
          const logoW = logoH * 713 / 482;   // keeps the shape of Assets/logo.png (713 x 482)
          if (logoData) doc.addImage(logoData, 'PNG', 8, 2.5, logoW, logoH, 'company-logo');
          doc.text('Imo Chicken & Agro (Pvt) Ltd', logoData ? 8 + logoW + 2 : 8, 9);
          doc.setDrawColor(184, 194, 188);
          doc.setLineWidth(.2);
          doc.line(8, 12, pageWidth - 8, 12);

          doc.setFontSize(13);
          doc.text(title, 8, 19);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(75, 85, 99);
          doc.text(filters, 8, 25);

          doc.setDrawColor(184, 194, 188);
          doc.line(8, pageHeight - 13, pageWidth - 8, pageHeight - 13);
          doc.setTextColor(75, 85, 99);
          doc.setFontSize(7);
          doc.text('© 2026 Imo Chicken & Agro (Pvt) Ltd. • MIS Department • All Rights Reserved.', pageWidth / 2, pageHeight - 7, { align: 'center' });
          doc.text(`Printed: ${printedAt}`, 8, pageHeight - 7);
        }
      });
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(75, 85, 99);
        doc.text(`Page ${i} of ${pageCount}`, doc.internal.pageSize.getWidth() - 8, doc.internal.pageSize.getHeight() - 7, { align: 'right' });
      }
      doc.save(`${safeName}.pdf`);
    } catch (err) {
      console.error('PDF export failed', err);
      showToast('Could not create the PDF. Please try again.', 'error');
    }
  };

  button.addEventListener('click', e => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
  });
  menu.addEventListener('click', e => {
    const action = e.target.closest('[data-export]')?.dataset.export;
    if (!action) return;
    menu.hidden = true;
    if (action === 'csv') downloadCsv();
    if (action === 'pdf') downloadPdf();
  });
  document.addEventListener('click', e => { if (!wrap.contains(e.target)) menu.hidden = true; });
}
