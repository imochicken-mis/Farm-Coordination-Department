/* Purchase Orders page (Google Sheet tab "Feed PO", columns A to I)
   Form markup:  pages/purchase-orders.html
   Settings:     pages/purchase-orders.json
   Shared logic: js/entry-form.js
   Google Sheet link: js/config.js (SHEET_URLS.feedPO)

   The Order No loads all the items of that order as item rows; Amount = Bag Qty x Unit Price per
   item (calculated by the shared item rows). Each item is saved as its own row with the same Po No.
   Extra on this page: Po Date defaults to today. */

window.pages = window.pages || {};
window.pages['purchase-orders'] = (root, cfg) => {
  setupEntryForm(root, cfg, {
    init(form) {
      const d = new Date();
      const p = n => String(n).padStart(2, '0');
      // defaultValue makes form.reset() go back to today
      form.elements.poDate.defaultValue = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      form.elements.poDate.value = form.elements.poDate.defaultValue;
    }
  });
};
