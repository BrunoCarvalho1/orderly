// Apply the saved appearance before the first paint; works with script-src 'self'.
try {
  document.documentElement.dataset.theme = localStorage.getItem('orderly.theme') === 'dark' ? 'dark' : 'light';
} catch { document.documentElement.dataset.theme = 'light'; }
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', document.documentElement.dataset.theme === 'dark' ? '#101a18' : '#122d2b');
