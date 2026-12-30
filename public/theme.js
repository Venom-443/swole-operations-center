// Runs before the page paints, so a saved light or dark choice never flashes the other one first.
try { const t = JSON.parse(localStorage.getItem('soc-theme')); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; } catch { /* follow the device */ }

addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('theme'), root = document.documentElement, system = matchMedia('(prefers-color-scheme: dark)');
  if (!button) return;
  const dark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches), show = () => button.setAttribute('aria-pressed', dark());
  button.addEventListener('click', () => {
    root.dataset.theme = dark() ? 'light' : 'dark'; show();
    try { localStorage.setItem('soc-theme', JSON.stringify(root.dataset.theme)); } catch { /* private mode: not remembered */ }
  });
  system.addEventListener('change', show); show();
});

// Right after an update, a browser can get the old page with the new code. If the console fails to start, try again.
const retry = () => {
  if (document.documentElement.dataset.ready || retry.busy) return;
  retry.busy = true;
  let n = 3;
  try { n = Number(sessionStorage.getItem('soc-retry')) || 0; sessionStorage.setItem('soc-retry', n + 1); } catch { /* no storage: do not loop */ }
  if (n < 3) return setTimeout(() => location.reload(), 1500);
  const p = document.getElementById('plain');
  if (p) p.textContent = 'This page was just updated. Wait a minute, then refresh.';
};
addEventListener('error', retry);
addEventListener('unhandledrejection', retry);
