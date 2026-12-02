/* Light / dark theme. The accent colour is always blue (Royal Navy, css/accent.css).
   Loaded in <head> so the saved choices are applied before the page is drawn (no flash).
   - Switch in the top bar: checked (sun) = light, unchecked (moon) = dark.
   (the colours themselves are in css/accent.css). */
(function () {
  const THEME_KEY = 'farmTheme';

  const read = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* ignore */ } };

  let theme = read(THEME_KEY, 'light') === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.accent = 'blue';

  document.addEventListener('DOMContentLoaded', () => {
    // light / dark switch
    const sw = document.getElementById('theme-switch');
    if (sw) {
      sw.checked = theme === 'light';
      sw.addEventListener('change', () => {
        theme = sw.checked ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        write(THEME_KEY, theme);
      });
    }
  });
})();
