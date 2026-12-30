/* Feed Order Sheet page
   Form markup:  pages/feed-order-sheet.html
   Settings:     pages/feed-order-sheet.json
   Shared logic: js/entry-form.js
   Google Sheet link: js/config.js (SHEET_URLS.feedOrder)

   "+ Items Add": a pop-up to add new items (Item Code, Item Name) to the "Master Items" tab. */

window.pages = window.pages || {};
window.pages['feed-order-sheet'] = (root, cfg) => setupEntryForm(root, cfg, {
  init(form, itemsApi) {
    form.querySelector('.master-add-btn').addEventListener('click', () => openItemsAdd(cfg.itemMaster, itemsApi));
  }
});

function openItemsAdd(master, itemsApi) {
  const url = SHEET_URLS[master.sheetUrlKey];
  if (!url) { showToast('Google Sheet is not connected yet.', 'error', 5000); return; }

  const dlg = document.createElement('dialog');
  dlg.className = 'confirm-box master-box';
  dlg.innerHTML = `
    <h3 class="preview-title">Add new items</h3>
    <div class="master-head"><span>Item Code *</span><span>Item Name *</span><span></span></div>
    <div class="master-rows"></div>
    <button type="button" class="btn btn-secondary" data-act="row">+ Add Row</button>
    <p class="master-error" role="alert"></p>
    <div class="confirm-actions">
      <button type="button" class="btn btn-secondary" data-act="cancel">Cancel</button>
      <button type="button" class="btn btn-save" data-act="save">Save</button>
    </div>`;
  const list = dlg.querySelector('.master-rows');
  const error = dlg.querySelector('.master-error');
  const saveBtn = dlg.querySelector('[data-act="save"]');
  let busy = false;

  const addRow = () => {
    const row = document.createElement('div');
    row.className = 'master-row';
    row.innerHTML = `
      <input type="text" data-key="itemCode" placeholder="Item code" aria-label="Item Code" autocomplete="off">
      <input type="text" data-key="itemName" placeholder="Item name" aria-label="Item Name" autocomplete="off">
      <button type="button" class="item-remove" data-act="remove" title="Remove this row" aria-label="Remove this row">✕</button>`;
    list.appendChild(row);
    row.querySelector('input').focus();
  };

  const close = () => { dlg.close(); dlg.remove(); };

  // The filled rows, or null when something is missing or a code is used twice
  const collect = () => {
    const items = [];
    const seen = new Set();
    let problem = '';
    let firstBad = null;
    const bad = (el, message) => {
      el.classList.add('invalid');
      if (!firstBad) { firstBad = el; problem = message; }
    };
    list.querySelectorAll('.master-row').forEach(row => {
      const [code, name] = row.querySelectorAll('input');
      const itemCode = code.value.trim();
      const itemName = name.value.trim();
      code.classList.remove('invalid');
      name.classList.remove('invalid');
      if (!itemCode && !itemName) return; // empty rows are ignored
      if (!itemCode) bad(code, 'Please enter the Item Code.');
      else if (itemsApi.hasCode(itemCode)) bad(code, `Item Code ${itemCode} is already in Master Items.`);
      else if (seen.has(itemCode.toLowerCase())) bad(code, `Item Code ${itemCode} is typed twice.`);
      if (!itemName) bad(name, 'Please enter the Item Name.');
      seen.add(itemCode.toLowerCase());
      items.push({ itemCode, itemName });
    });
    if (!items.length) bad(list.querySelector('input') || saveBtn, 'Please type at least one item.');
    error.textContent = problem;
    if (firstBad) { firstBad.focus(); return null; }
    return items;
  };

  const save = async () => {
    if (busy) return;
    const items = collect();
    if (!items) return;
    busy = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    try {
      const res = await fetch(url, {
        method: 'POST',
        mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ sheet: master.sheetTab, items })
      });
      const reply = await res.json();
      if (!reply.ok) {
        if (reply.error === 'auth') { close(); return; } // the sign in screen opens by itself
        throw new Error(reply.error === 'forbidden' ? 'no permission, or the Apps Script needs updating' : reply.error);
      }
      const skipped = reply.skipped || [];
      const added = items.filter(x => !skipped.includes(x.itemCode));
      itemsApi.addCodes(added);
      close();
      if (skipped.length) showToast(`${added.length} added. Already in Master Items: ${skipped.join(', ')}`, 'warning', 6000);
      else showToast(`${added.length} item${added.length === 1 ? '' : 's'} added to Master Items`);
    } catch (err) {
      busy = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
      error.textContent = 'Not saved: ' + (err.message || 'sending failed');
    }
  };

  dlg.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || busy) return;
    if (b.dataset.act === 'row') addRow();
    if (b.dataset.act === 'cancel') close();
    if (b.dataset.act === 'save') save();
    if (b.dataset.act === 'remove') {
      b.closest('.master-row').remove();
      error.textContent = '';
      if (!list.children.length) addRow();
    }
  });
  dlg.addEventListener('input', e => { e.target.classList.remove('invalid'); error.textContent = ''; });
  // Enter goes to the next box; on the last box it opens a new row
  dlg.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const inputs = [...list.querySelectorAll('input')];
    const next = inputs[inputs.indexOf(e.target) + 1];
    if (next) next.focus(); else addRow();
  });
  dlg.addEventListener('cancel', e => { e.preventDefault(); if (!busy) close(); });

  document.body.appendChild(dlg);
  dlg.showModal();
  addRow();
}
