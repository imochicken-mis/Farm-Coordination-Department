/* Input Plan page (read-only list)
   Markup:   pages/input-plan.html
   Settings: pages/input-plan.json
   Data: the "C.Dist.Forecast" tab of the Google Sheet (one row per hatch no).

   It uses the same code as the Weekly Order Sheet (js/weekly-order.js, which must be loaded first):
   a table with a From / To date filter on the Hatch Date. */

window.pages = window.pages || {};
window.pages['input-plan'] = window.pages['weekly-order'];
