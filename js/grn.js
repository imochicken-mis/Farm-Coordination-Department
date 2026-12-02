/* GRN page (Google Sheet tab "Feed GRN")
   Form markup:  pages/grn.html
   Settings:     pages/grn.json
   Shared logic: js/entry-form.js
   Google Sheet link: js/config.js (SHEET_URLS.feedGRN)

   Order No loads the order (Feed Order Sheet) and its purchase order (Feed PO) into the form.
   Extras on this page: GRN Date defaults to today. */

window.pages = window.pages || {};
window.pages['grn'] = (root, cfg) => {
  setupEntryForm(root, cfg, {
    init(form) {
      const d = new Date();
      const p = n => String(n).padStart(2, '0');
      // defaultValue makes form.reset() go back to today
      form.elements.grnDate.defaultValue = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      form.elements.grnDate.value = form.elements.grnDate.defaultValue;
    }
  });
};
