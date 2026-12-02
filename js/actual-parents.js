/* Actual Parents page (read-only list)
   Markup:   pages/actual-parents.html
   Settings: pages/actual-parents.json
   Data: the "C.Parent.Act" tab of the Google Sheet (Year | Date | Quantity | FOC(4%) | Total | FOC(14%)).

   It uses the same code as the Weekly Order Sheet (js/weekly-order.js, which must be loaded first):
   a table with a From / To date filter on the Date and the Female / Male group headings. */

window.pages = window.pages || {};
window.pages['actual-parents'] = window.pages['weekly-order'];
