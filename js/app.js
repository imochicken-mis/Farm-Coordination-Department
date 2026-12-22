const menu = document.querySelector('.menu');
const links = document.querySelectorAll('.menu a');
const title = document.getElementById('page-title');
const app = document.querySelector('.app');

// Shine: a second copy of each icon on top, lit by a moving highlight (see .shine in style.css)
links.forEach(a => {
  const svg = a.querySelector('.ico svg');
  if (!svg) return;
  const shine = svg.cloneNode(true);
  shine.classList.add('shine');
  svg.after(shine);
});

// Water-drop indicator
const drop = document.createElement('span');
drop.className = 'drop';
menu.prepend(drop);

let curTop = 0, curH = 0, first = true;

function moveDrop(link) {
  const newTop = link.offsetTop;
  const newH = link.offsetHeight;

  if (first || !curH) {
    drop.style.top = newTop + 'px';
    drop.style.height = newH + 'px';
    first = false;
  } else if (newTop !== curTop) {
    const down = newTop > curTop;
    // Stretch like a drop of water to cover both items, then shrink into the new one
    const spanH = down ? newTop + newH - curTop : curTop + curH - newTop;
    const spanTop = Math.min(curTop, newTop);
    const anim = drop.animate([
      { top: curTop + 'px', height: curH + 'px', transform: 'scaleX(1)' },
      { top: spanTop + 'px', height: spanH + 'px', transform: 'scaleX(.82)', offset: .5 },
      { top: newTop + 'px', height: newH + 'px', transform: 'scaleX(1)' }
    ], { duration: 520, easing: 'cubic-bezier(.45,.05,.25,1)' });
    drop.style.top = newTop + 'px';
    drop.style.height = newH + 'px';

    anim.onfinish = () => {
      const r = document.createElement('span');
      r.className = 'ripple';
      drop.appendChild(r);
      setTimeout(() => r.remove(), 750);
    };
  }
  curTop = newTop;
  curH = newH;
}

// Each tab = pages/<name>.html (markup) + pages/<name>.json (settings) + optional js/<name>.js
// A tab with no html file yet stays a plain sheet.
let loadToken = 0;
async function loadPage(name) {
  const token = ++loadToken;
  const content = document.getElementById('content');
  content.innerHTML = '';
  try {
    const res = await fetch(`pages/${name}.html`, { cache: 'no-store' });
    if (!res.ok) return;
    // VS Code Live Server injects its reload script into every </svg> of these fragments (no </body>), which breaks the markup
    const html = (await res.text()).replace(/<!-- Code injected by live-server -->\s*<script>[\s\S]*?<\/script>\s*/g, '');

    let cfg = {};
    const j = await fetch(`pages/${name}.json`, { cache: 'no-store' });
    if (j.ok) cfg = await j.json();

    if (token !== loadToken) return; // user already moved to another tab
    content.innerHTML = html;
    const init = window.pages && window.pages[name];
    if (init) init(content, cfg);
  } catch (err) {
    console.error('Could not load page', name, err);
  }
}

// Sidebar sections (Input / Report): the arrow shows or hides the tabs of the section; the choice is remembered
const groups = [...document.querySelectorAll('.menu-group')];
const GROUPS_KEY = 'farmMenuGroups';
function loadGroupState() { try { return JSON.parse(localStorage.getItem(GROUPS_KEY)) || {}; } catch (e) { return {}; } }
function setGroupOpen(g, open, save = true) {
  g.classList.toggle('closed', !open);
  g.querySelector('.group-head').setAttribute('aria-expanded', String(open));
  g.querySelector('.group-items').hidden = !open;
  if (save) {
    try { localStorage.setItem(GROUPS_KEY, JSON.stringify({ ...loadGroupState(), [g.dataset.group]: open })); } catch (e) { /* ignore */ }
  }
}
// the water drop follows the open tab; it hides while that tab is inside a closed section
function syncDrop() {
  const active = document.querySelector('.menu a.active');
  if (!active) return;
  const hidden = active.offsetParent === null;
  drop.style.opacity = hidden ? '0' : '';
  if (hidden) return;
  moveDrop(active);
  // the menu can still settle after the click (scroll bar, fonts): check the position once more
  setTimeout(() => { if (active.offsetParent && active.offsetTop !== curTop) moveDrop(active); }, 300);
}
groups.forEach(g => {
  setGroupOpen(g, loadGroupState()[g.dataset.group] !== false, false);
  g.querySelector('.group-head').addEventListener('click', () => {
    setGroupOpen(g, g.classList.contains('closed'));
    syncDrop();
  });
});
// a section whose tabs are all hidden for this user (sign in) is hidden too
function updateGroups() {
  groups.forEach(g => {
    const any = [...g.querySelectorAll('a')].some(a => a.style.display !== 'none');
    g.style.display = any ? '' : 'none';
  });
}

// Pages opened from inside another page (they have no sidebar link): the parent tab stays highlighted
const SUB_PAGES = {
  'kpi-1': { parent: 'kpi-overview', page: 'kpi-detail', title: 'KPI 01 · Feed Procurement Timeliness' },
  'kpi-2': { parent: 'kpi-overview', page: 'kpi-detail', title: 'KPI 02 · Chick Distribution Schedule Compliance' },
  'kpi-3': { parent: 'kpi-overview', page: 'kpi-detail', title: 'KPI 03 · Parent Chick Procurement Plan Compliance' }
};

let prevPage = null;
function showPage() {
  updateGroups();
  // tabs hidden by the sign in (not allowed for this user) are skipped
  const visible = [...links].filter(a => a.style.display !== 'none');
  let page = location.hash.slice(1) || (visible.some(a => a.dataset.page === Auth.landingPage()) && Auth.landingPage()) || visible[0].dataset.page;
  let sub = SUB_PAGES[page];
  let linkPage = sub ? sub.parent : page;
  if (!visible.some(a => a.dataset.page === linkPage)) {
    page = visible[0].dataset.page;
    sub = null;
    linkPage = page;
    history.replaceState(null, '', '#' + page);
  }
  document.body.classList.toggle('sub-page', !!sub || linkPage === 'kpi-overview'); // KPI pages have their own banner: no top header bar
  document.body.dataset.page = sub ? page : linkPage; // lets a page have its own look (css: body[data-page=...])
  let activeLink = visible[0];
  links.forEach(a => {
    const on = a.dataset.page === linkPage;
    a.classList.toggle('active', on);
    if (on) {
      activeLink = a;
      // the page heading is the menu name, unless the link has its own data-title
      title.textContent = (sub && sub.title) || a.dataset.title || a.querySelector('.label').textContent;
      document.getElementById('page-icon').innerHTML = a.querySelector('.ico').innerHTML;
    }
  });
  // opening a tab opens its section too
  const own = activeLink.closest('.menu-group');
  if (own && own.classList.contains('closed')) setGroupOpen(own, true, false);
  // opening the KPI Overview folds the sidebar to icons (on a phone 'collapsed' means opened, so not there)
  if (page === 'kpi-overview' && prevPage !== 'kpi-overview' && window.innerWidth > 700) app.classList.add('collapsed');
  prevPage = page;
  drop.style.opacity = '';
  moveDrop(activeLink);
  activeLink.scrollIntoView({ block: 'nearest' }); // the menu scrolls: keep the open tab in view

  loadPage(sub ? sub.page : activeLink.dataset.page);
}

document.getElementById('toggle').addEventListener('click', () => {
  app.classList.toggle('collapsed');
  // the menu changes shape (section headers shrink to lines, closed sections open): the drop must follow the open tab again
  syncDrop();
  setTimeout(syncDrop, 350);
});

// The pages start only when the user is signed in (or the sign in is turned off)
Auth.whenReady(() => {
  window.addEventListener('hashchange', showPage);
  window.addEventListener('load', () => { first = true; showPage(); });
  showPage();
});

// Tooltip with the tab name when the sidebar is icon-only (the labels are hidden then)
(() => {
  const sidebar = document.getElementById('sidebar');
  const tip = document.createElement('div');
  tip.className = 'menu-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  const iconOnly = () => sidebar.offsetWidth < 120;
  const hide = () => tip.classList.remove('show');
  function show(link) {
    if (!iconOnly()) { hide(); return; }
    tip.textContent = link.dataset.title || link.querySelector('.label').textContent;
    const r = link.getBoundingClientRect();
    tip.style.left = (sidebar.getBoundingClientRect().right + 10) + 'px';
    tip.style.top = (r.top + r.height / 2) + 'px';
    tip.classList.add('show');
  }
  const menuEl = document.querySelector('.menu');
  menuEl.addEventListener('mouseover', e => { const a = e.target.closest('.menu a'); if (a) show(a); else hide(); });
  menuEl.addEventListener('mouseleave', hide);
  menuEl.addEventListener('focusin', e => { const a = e.target.closest('.menu a'); if (a) show(a); });
  menuEl.addEventListener('focusout', hide);
  menuEl.addEventListener('scroll', hide);
  menuEl.addEventListener('click', hide);
})();
