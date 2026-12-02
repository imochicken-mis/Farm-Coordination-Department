/* Parents Chick Forecast page (Google Sheet tab "C.Parent.For": Year | Date | Quantity | FOC(4%) | Total | FOC(14%))
   Form markup:  pages/parent-forecast.html
   Settings:     pages/parent-forecast.json  (the percentages are in "calc")
   Shared logic: js/entry-form.js

   Calculated from the Quantity (rounded to a whole number):
     FOC (4%)   = Quantity x 4%
     Total      = Quantity + FOC (4%)
     FOC (14%)  = Quantity x 14%
   Every result can be typed over. A value that was typed is kept; clear the box to calculate it again.
   The Year is taken from the Date (it can also be typed over).
   If your sheet works differently, change calculate() below and the "calc" part of the json. */

window.pages = window.pages || {};
window.pages['parent-forecast'] = (root, cfg) => {
  const form = root.querySelector('form');
  const pct = cfg.calc || { foc4Percent: 4, foc14Percent: 14 };
  const manual = new Set(); // boxes where the user typed his own value

  const num = el => {
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? v : null;
  };
  const put = (name, value) => {
    if (manual.has(name)) return;
    form.elements[name].value = value === null ? '' : String(Math.round(value));
  };

  function calculate() {
    const qty = num(form.elements.quantity);
    if (qty === null) { ['foc4', 'total', 'foc14'].forEach(n => put(n, null)); return; }
    put('foc4', qty * pct.foc4Percent / 100);
    const foc4 = num(form.elements.foc4) ?? 0;          // a typed FOC (4%) is used in the Total
    put('total', qty + foc4);
    put('foc14', qty * pct.foc14Percent / 100);
  }

  setupEntryForm(root, cfg, {
    onInput(e) {
      const name = e.target.name;
      if (name === 'date') {
        put('year', e.target.value ? Number(e.target.value.slice(0, 4)) : null);
        return;
      }
      if (['year', 'foc4', 'total', 'foc14'].includes(name)) {
        if (e.target.value === '') manual.delete(name); else manual.add(name);
      }
      if (name === 'quantity' || name === 'foc4' || name === 'total' || name === 'foc14') calculate();
    }
  });

  // after a save or Clear the form is empty again, so everything is calculated again
  form.addEventListener('reset', () => manual.clear());
};
