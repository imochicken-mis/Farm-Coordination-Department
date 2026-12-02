/* Feed Actual Distri. page (read-only list)
   Markup:       pages/feed-actual.html
   Settings:     pages/feed-actual.json
   Shared logic: js/entry-form.js (a page with no form only shows the list)
   Data: the "Feed GRN" tab of the Google Sheet (js/config.js, SHEET_URLS.feedGRN)

   One row per GRN. The item codes of the "Master Items" tab (column A) are the column headings,
   and the Bag Qty of each item of that GRN is shown under its code.
   (A code that is in Feed GRN but not in Master Items gets a column too, at the end.) */

window.pages = window.pages || {};
window.pages['feed-actual'] = (root, cfg) => {
  const pv = cfg.pivot;
  let masterCodes = null; // loaded once

  async function loadMasterCodes() {
    if (masterCodes) return masterCodes;
    const url = SHEET_URLS[pv.sheetUrlKey];
    masterCodes = [];
    if (!url) return masterCodes;
    try {
      const res = await fetch(`${url}?sheet=${encodeURIComponent(pv.sheetTab)}&all=1`);
      const json = await res.json();
      if (json.ok) {
        json.rows.forEach(r => {
          const code = String(r.itemCode ?? '').trim();
          if (code && !masterCodes.includes(code)) masterCodes.push(code);
        });
      }
    } catch (e) { /* the columns of the codes found in Feed GRN are still shown */ }
    return masterCodes;
  }

  const num = v => parseFloat(String(v ?? '').replace(/,/g, '')) || 0;
  const joinUnique = (list, key) => [...new Set(list.map(r => String(r[key] ?? '').trim()).filter(Boolean))].join(', ');

  setupEntryForm(root, cfg, {
    async prepareRows(rows) {
      const master = await loadMasterCodes();
      const codes = master.slice();
      rows.forEach(r => {
        const c = String(r.itemCode ?? '').trim();
        if (c && !codes.includes(c)) codes.push(c);
      });

      // one row per GRN (same GRN No and date)
      const groups = new Map();
      rows.forEach(r => {
        const k = `${String(r.grnNo ?? '').trim()}|${String(r.grnDate ?? '').slice(0, 10)}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      });
      const out = [...groups.values()].map(list => {
        const first = list[0];
        const row = {
          grnNo: first.grnNo, grnDate: first.grnDate, orderNo: first.orderNo,
          deliveryDate: first.deliveryDate, farmName: first.farmName,
          chequeNo: first.chequeNo, cicInvNo: first.cicInvNo,
          poNo: joinUnique(list, 'poNo'), poDate: joinUnique(list, 'poDate'),
          totalTonnage: list.reduce((s, r) => s + num(r.tonnage), 0),
          value: list.reduce((s, r) => s + num(r.value), 0)
        };
        list.forEach(r => {
          const c = String(r.itemCode ?? '').trim();
          if (c) row['item:' + c] = num(row['item:' + c]) + num(r.bagQty);
        });
        return row;
      });

      cfg.savedTable.columns = [
        ...pv.before,
        ...codes.map(c => ['item:' + c, c, 'qty', true, pv.colors[c] || '']),
        ...pv.after
      ];
      return out;
    }
  });
};
