/* 首屏即时主题初始化（外置脚本以满足严格 CSP script-src 'self'，零闪烁） */
(function () {
  try {
    var m = JSON.parse(localStorage.getItem('tasting_theme_v1') || '"auto"');
    var mode = (m === 'light' || m === 'dark' || m === 'auto') ? m : 'auto';
    var dark = mode === 'dark' || (mode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'auto');
  }
})();
