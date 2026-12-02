/* Forecast Parents page (read-only list)
   Markup:   pages/forecast-parents.html
   Settings: pages/forecast-parents.json
   Data: the "C.Parent.For" tab of the Google Sheet (Year | Date | Quantity | FOC(4%) | Total | FOC(14%)).

   It uses the same code as the Weekly Order Sheet (js/weekly-order.js, which must be loaded first):
   a table with a From / To date filter on the Date. */

window.pages = window.pages || {};
window.pages['forecast-parents'] = window.pages['weekly-order'];
