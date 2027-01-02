/* 首屏即时主题与纸张色系初始化（外置脚本以满足严格 CSP script-src 'self'，零闪烁） */
(function () {
  function readVal(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      try { return JSON.parse(raw); } catch (e) { return raw; }
    } catch (e) {
      return fallback;
    }
  }
  try {
    var m = readVal('tasting_theme_v1', 'auto');
    var mode = (m === 'light' || m === 'dark' || m === 'auto') ? m : 'auto';
    var dark = mode === 'dark' || (mode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    var p = readVal('tasting_paper_v1', 'amber');
    var paper = (p === 'amber' || p === 'matcha' || p === 'seasalt') ? p : 'amber';
    var paperBg = { amber: '#f6efe4', matcha: '#eff3ea', seasalt: '#edf3f7' };
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-paper', paper);
    var meta = document.querySelector ? document.querySelector('meta[name="theme-color"]') : null;
    if (meta) meta.setAttribute('content', dark ? '#14110e' : (paperBg[paper] || '#f6efe4'));
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'auto');
    document.documentElement.setAttribute('data-paper', 'amber');
  }
})();
