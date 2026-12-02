/* Feed Order Sheet page
   Form markup:  pages/feed-order-sheet.html
   Settings:     pages/feed-order-sheet.json
   Shared logic: js/entry-form.js
   Google Sheet link: js/config.js (SHEET_URLS.feedOrder) */

window.pages = window.pages || {};
window.pages['feed-order-sheet'] = (root, cfg) => setupEntryForm(root, cfg);
