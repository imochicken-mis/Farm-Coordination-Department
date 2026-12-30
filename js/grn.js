/* GRN page (Google Sheet tab "Feed GRN")
   Form markup:  pages/grn.html
   Settings:     pages/grn.json
   Shared logic: js/entry-form.js
   Google Sheet link: js/config.js (SHEET_URLS.feedGRN)

   PO No loads the items of that purchase order (Feed PO) into the form; items already in a GRN are left out.
   PO rows saved without a delivery date / location take them from the Feed Order Sheet.
   Extras on this page: GRN Date defaults to today. */

window.pages = window.pages || {};
window.pages['grn'] = (root, cfg) => {
  setupEntryForm(root, cfg, {
    completeRows: fillDeliveryFromOrder,
    init(form) {
      const d = new Date();
      const p = n => String(n).padStart(2, '0');
      // defaultValue makes form.reset() go back to today
      form.elements.grnDate.defaultValue = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      form.elements.grnDate.value = form.elements.grnDate.defaultValue;
    }
  });
};

// Old PO rows have no delivery date / location: take them from the order, matched by item (and quantity)
async function fillDeliveryFromOrder(rows) {
  if (rows.every(r => r.deliveryDate && r.farmName)) return rows;
  const orderNo = String(rows[0]?.orderNo ?? '').trim();
  if (!orderNo) return rows;
  const res = await fetch(`${SHEET_URLS.feedOrder}?sheet=${encodeURIComponent('Feed Order Sheet')}&orderNo=${encodeURIComponent(orderNo)}`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'lookup failed');
  const free = json.rows.slice();
  return rows.map(r => {
    if (r.deliveryDate && r.farmName) return r;
    const same = o => String(o.itemCode).trim() === String(r.itemCode).trim();
    let i = free.findIndex(o => same(o) && Number(o.bagQty) === Number(r.bagQty));
    if (i === -1) i = free.findIndex(same);
    if (i === -1) return r;
    const [o] = free.splice(i, 1);
    return { ...r, deliveryDate: r.deliveryDate || o.deliveryDate, farmName: r.farmName || o.farmName };
  });
}
