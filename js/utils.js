/* 品鉴手记 — 通用工具函数 */
window.TJ = window.TJ || {};

(function (TJ) {
  const activeToasts = [];
  const toastActions = Object.create(null);
  let toastSeq = 0;

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/[&<>"']/g, function (ch) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
      });
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function unique(list) {
    return list.filter(function (item, idx) { return list.indexOf(item) === idx; });
  }

  function money(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    return n.toFixed(n % 1 ? 1 : 0);
  }

  function formatPrice(price, currency, unit) {
    if (price === null || price === undefined || price === '') return '价格待查';
    const cur = String(currency || 'CNY').toUpperCase();
    const sym = TJ.CURRENCY_SYMBOLS[cur] || (cur + ' ');
    const text = sym + money(price);
    return unit ? text + ' / ' + unit : text;
  }

  function percent(value, total) {
    return total ? Math.max(0, Math.min(100, Math.round(value / total * 100))) : 0;
  }

  function nowLocal() {
    const d = new Date();
    const pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function today() {
    return nowLocal().slice(0, 10);
  }

  function formatDateTime(value) {
    if (!value) return '';
    const str = String(value);
    if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
      const d = new Date(str);
      if (Number.isFinite(d.getTime())) {
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
          + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      }
    }
    return str.replace('T', ' ').slice(0, 16);
  }

  function safeColor(color, fallback) {
    const raw = String(color || '').trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : (fallback || '#8A5A3C');
  }

  function hexToRgb(hex) {
    let raw = String(hex || '').replace('#', '').trim();
    if (raw.length === 3) raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
    if (raw.length === 8) raw = raw.slice(0, 6);
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null;
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16)
    };
  }

  function srgbToLinear(c) {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(c) {
    const v = Math.max(0, Math.min(1, c));
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(255, s * 255)));
  }

  // 零依赖 sRGB ↔ OKLCH 感知色彩空间转换（参考 Color.js 核心算法，输出兼容全版本 WebView 的 #RRGGBB）
  function rgbToOklch(rgb) {
    const r = srgbToLinear(rgb.r);
    const g = srgbToLinear(rgb.g);
    const b = srgbToLinear(rgb.b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    const C = Math.sqrt(a * a + bb * bb);
    let H = (Math.atan2(bb, a) * 180) / Math.PI;
    if (H < 0) H += 360;
    return { L: L, C: C, H: H };
  }

  function oklchToHex(L, C, H) {
    const lc = Math.max(0.04, Math.min(0.98, L));
    const cc = Math.max(0, Math.min(0.37, C));
    const hRad = (((H % 360) + 360) % 360) * (Math.PI / 180);
    const a = cc * Math.cos(hRad);
    const bb = cc * Math.sin(hRad);
    const l_ = lc + 0.3963377774 * a + 0.2158037573 * bb;
    const m_ = lc - 0.1055613458 * a - 0.0638541728 * bb;
    const s_ = lc - 0.0894841775 * a - 1.2914855480 * bb;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    const hex = function (n) { return linearToSrgb(n).toString(16).padStart(2, '0'); };
    return ('#' + hex(r) + hex(g) + hex(b)).toUpperCase();
  }

  function relativeLuminance(rgb) {
    function chan(c) {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * chan(rgb.r) + 0.7152 * chan(rgb.g) + 0.0722 * chan(rgb.b);
  }

  // 根据主色在 OKLCH 感知空间自动计算 WCAG 可读文字色与等亮高级渐变（黄不刺眼、蓝不发闷）
  function colorTheme(color, fallback) {
    const base = safeColor(color, fallback || '#8A5A3C');
    const rgb = hexToRgb(base) || hexToRgb(fallback || '#8A5A3C') || { r: 138, g: 90, b: 60 };
    const lum = relativeLuminance(rgb);
    const whiteRatio = (1.05) / (lum + 0.05);
    const darkLum = 0.013; // #241D17
    const darkRatio = (lum + 0.05) / (darkLum + 0.05);
    const isLight = whiteRatio < 3.05 && darkRatio > whiteRatio;
    const lch = rgbToOklch(rgb);
    const isNeutral = lch.C < 0.025;
    const hShift = isNeutral ? 0 : (isLight ? 3 : 6);
    const stopA = oklchToHex(lch.L + (isLight ? 0.055 : 0.088), isNeutral ? lch.C : lch.C * 0.94, lch.H - hShift);
    const stopB = oklchToHex(lch.L - (isLight ? 0.082 : 0.098), isNeutral ? lch.C : lch.C * 1.06, lch.H + hShift);
    return {
      base: base,
      rgb: rgb,
      oklch: lch,
      softBg: 'rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', 0.20)',
      softBorder: 'rgba(' + rgb.r + ', ' + rgb.g + ', ' + rgb.b + ', 0.30)',
      isLight: isLight,
      ink: isLight ? '#241D17' : '#FFFFFF',
      stopA: stopA,
      stopB: stopB,
      gradient: 'linear-gradient(148deg, ' + stopA + ' 0%, ' + base + ' 52%, ' + stopB + ' 100%)'
    };
  }

  function cleanFieldLabel(label) {
    return String(label || '').replace(/\s*\d+-\d+\s*$/, '').trim();
  }

  function layoutToastStack() {
    for (let i = 0; i < activeToasts.length; i += 1) {
      const depth = activeToasts.length - 1 - i;
      const el = activeToasts[i].el;
      el.setAttribute('data-depth', String(Math.min(depth, 3)));
      el.style.zIndex = String(100 - depth);
    }
  }

  function dismissToast(id) {
    const idx = activeToasts.findIndex(function (item) { return item.id === id; });
    if (idx < 0) return;
    const item = activeToasts.splice(idx, 1)[0];
    clearTimeout(item.timer);
    delete toastActions[id];
    item.el.classList.remove('show');
    item.el.classList.add('is-leaving');
    layoutToastStack();
    setTimeout(function () {
      if (item.el.parentNode) item.el.parentNode.removeChild(item.el);
    }, 240);
  }

  function bindToastSwipe(el, id) {
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    let vx = 0;
    let vy = 0;
    let dx = 0;
    let dy = 0;
    let dragging = false;

    el.addEventListener('touchstart', function (e) {
      if (dragging || !e.touches || e.touches.length !== 1) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      startX = lastX = e.touches[0].clientX;
      startY = lastY = e.touches[0].clientY;
      lastT = now;
      vx = 0;
      vy = 0;
      dx = 0;
      dy = 0;
      dragging = true;
      const item = activeToasts.find(function (t) { return t.id === id; });
      if (item && item.timer) {
        clearTimeout(item.timer);
        item.timer = null;
      }
      el.classList.add('is-dragging');
    }, { passive: true });

    el.addEventListener('touchmove', function (e) {
      if (!dragging || !e.touches || !e.touches[0]) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;
      const dt = Math.max(1, now - lastT);
      vx = (cx - lastX) / dt;
      vy = (cy - lastY) / dt;
      lastX = cx;
      lastY = cy;
      lastT = now;
      dx = cx - startX;
      const rawDy = cy - startY;
      dy = rawDy < 0 ? -Math.pow(-rawDy, 0.78) * 1.15 : rawDy;
      const fade = Math.max(0.22, 1 - (Math.abs(dx) + Math.abs(dy) * 1.2) / 140);
      el.style.transform = 'translate3d(calc(-50% + ' + dx + 'px), ' + dy.toFixed(1) + 'px, 0) scale(' + (1 - Math.min(0.08, Math.abs(dx) / 900)).toFixed(3) + ')';
      el.style.opacity = String(fade);
    }, { passive: true });

    function finish(e) {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('is-dragging');
      const cancelled = Boolean(e && e.type === 'touchcancel');
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const effVx = (now - lastT > 50) ? 0 : vx;
      const effVy = (now - lastT > 50) ? 0 : vy;
      const flickX = Math.abs(effVx) > 0.42 && Math.abs(dx) > 20 && Math.sign(effVx) === Math.sign(dx);
      const flickDown = effVy > 0.38 && dy > 16;
      const flickUp = effVy < -0.45 && dy < -18;
      const flickBackX = Math.abs(dx) > 64 && Math.sign(effVx) === -Math.sign(dx) && Math.abs(effVx) > 0.2;
      const flickBackY = (dy > 36 && effVy < -0.2) || (dy < -34 && effVy > 0.2);
      if (!cancelled && !flickBackX && !flickBackY && (Math.abs(dx) > 64 || dy > 36 || dy < -34 || flickX || flickDown || flickUp)) {
        if (flickUp || dy < -34) {
          el.style.transform = 'translate3d(-50%, -26px, 0) scale(0.9)';
          el.style.opacity = '0';
        } else if (flickX || Math.abs(dx) > 64) {
          const dir = (Math.abs(effVx) > 0.2 ? effVx : dx) >= 0 ? 1 : -1;
          el.style.transform = 'translate3d(calc(-50% + ' + (dir * 160) + 'px), ' + dy.toFixed(1) + 'px, 0) scale(0.9)';
          el.style.opacity = '0';
        } else {
          el.style.transform = '';
          el.style.opacity = '';
        }
        dismissToast(id);
      } else {
        el.style.transform = '';
        el.style.opacity = '';
        const item = activeToasts.find(function (t) { return t.id === id; });
        if (item && !item.timer) {
          item.timer = setTimeout(function () { dismissToast(id); }, toastActions[id] ? 3000 : 1800);
        }
      }
    }

    el.addEventListener('touchend', finish, { passive: true });
    el.addEventListener('touchcancel', finish, { passive: true });
  }

  function toast(message, actionLabel, onAction) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    toastSeq += 1;
    const id = 't_' + toastSeq;
    const el = document.createElement('div');
    const hasAction = Boolean(actionLabel && typeof onAction === 'function');
    el.className = 'toast toast-item' + (hasAction ? ' has-action' : '');
    el.setAttribute('role', 'status');
    el.setAttribute('data-toast-id', id);
    if (hasAction) {
      toastActions[id] = onAction;
      el.innerHTML = '<span>' + esc(message) + '</span>'
        + '<button type="button" class="toast-action" data-act="toast-action" data-toast-id="' + id + '">' + esc(actionLabel) + '</button>';
    } else if (/…$/.test(String(message || ''))) {
      el.classList.add('is-loading');
      el.innerHTML = '<span class="dot-loader is-light" aria-hidden="true"><i></i><i></i><i></i></span>'
        + '<span>' + esc(message) + '</span>';
    } else {
      el.textContent = message;
    }
    stack.appendChild(el);
    bindToastSwipe(el, id);
    const timer = setTimeout(function () { dismissToast(id); }, hasAction ? 4200 : 2500);
    activeToasts.push({ id: id, el: el, timer: timer });
    while (activeToasts.length > 3) {
      dismissToast(activeToasts[0].id);
    }
    layoutToastStack();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () { el.classList.add('show'); });
    } else {
      el.classList.add('show');
    }
  }

  function runToastAction(toastId) {
    const id = toastId || (activeToasts.length ? activeToasts[activeToasts.length - 1].id : '');
    const fn = toastActions[id];
    if (id) dismissToast(id);
    if (typeof fn === 'function') fn();
  }

  function clearLoadingToasts() {
    activeToasts.slice().forEach(function (item) {
      if (item.el && item.el.classList && item.el.classList.contains('is-loading')) {
        dismissToast(item.id);
      }
    });
  }

  function copyText(text, successMsg) {
    const msg = successMsg || '已复制到剪贴板';
    const fallback = function () {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.top = '0';
      t.style.left = '0';
      t.style.opacity = '0';
      t.style.pointerEvents = 'none';
      document.body.appendChild(t);
      t.select();
      try {
        document.execCommand('copy');
        toast(msg);
      } catch (e) {
        toast('复制失败，请长按文本复制');
      }
      t.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(msg); }).catch(fallback);
    } else {
      fallback();
    }
  }

  function val(id) {
    const el = document.getElementById(id);
    return el ? String(el.value).trim() : '';
  }

  function checked(id) {
    const el = document.getElementById(id);
    return Boolean(el && el.checked);
  }

  function setFormError(message) {
    const el = document.getElementById('form-error');
    if (el) {
      el.innerHTML = '<div class="error">' + esc(message) + '</div>';
      const box = el.firstElementChild;
      if (box) {
        void box.offsetWidth;
        box.classList.add('is-shake');
      }
    }
    window.scrollTo(0, 0);
    toast(message);
  }

  function clearFormError() {
    const el = document.getElementById('form-error');
    if (el) el.innerHTML = '';
  }

  function splitTags(raw) {
    return unique(String(raw || '').split(/[,，、]+/).map(function (s) { return s.trim(); }).filter(Boolean)).slice(0, 12);
  }

  // 多词空格分词 AND 匹配（如 "巴氏 牛奶" / "水洗 耶加"）
  function matchKeywords(hay, query) {
    const tokens = String(query || '').trim().toLowerCase().split(/[\s\u3000]+/).filter(Boolean);
    if (!tokens.length) return true;
    const text = String(hay || '').toLowerCase();
    for (let i = 0; i < tokens.length; i += 1) {
      if (text.indexOf(tokens[i]) === -1) return false;
    }
    return true;
  }

  // 轻量微震动触觉反馈（尊重减弱动态效果设置，不支持时静默忽略）
  function haptic(pattern) {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern || 8);
      }
    } catch (err) { /* ignore */ }
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '0 KB';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function downloadText(filename, text, mime) {
    try {
      const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.addEventListener('click', function (e) { e.stopPropagation(); });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (e) {
      return false;
    }
  }

  function nextEditorialColor(profileOrCat, recentColors) {
    const orders = TJ.CATEGORY_PALETTE_ORDER || {};
    const list = orders[profileOrCat] || orders.generic || (TJ.EDITORIAL_PALETTE || []).map(function (p) { return p.hex; });
    const recent = (recentColors || []).map(function (c) { return String(c || '').toUpperCase(); }).filter(Boolean);
    for (let i = 0; i < list.length; i += 1) {
      if (recent.indexOf(list[i].toUpperCase()) === -1) return list[i];
    }
    const all = (TJ.EDITORIAL_PALETTE || []).map(function (p) { return p.hex; });
    for (let j = 0; j < all.length; j += 1) {
      if (recent.indexOf(all[j].toUpperCase()) === -1) return all[j];
    }
    return list[0] || '#7C5338';
  }

  TJ.esc = esc;
  TJ.uid = uid;
  TJ.unique = unique;
  TJ.money = money;
  TJ.formatPrice = formatPrice;
  TJ.percent = percent;
  TJ.nowLocal = nowLocal;
  TJ.today = today;
  TJ.formatDateTime = formatDateTime;
  TJ.safeColor = safeColor;
  TJ.colorTheme = colorTheme;
  TJ.nextEditorialColor = nextEditorialColor;
  TJ.cleanFieldLabel = cleanFieldLabel;
  TJ.toast = toast;
  TJ.runToastAction = runToastAction;
  TJ.clearLoadingToasts = clearLoadingToasts;
  TJ.copyText = copyText;
  TJ.val = val;
  TJ.checked = checked;
  TJ.setFormError = setFormError;
  TJ.clearFormError = clearFormError;
  TJ.splitTags = splitTags;
  TJ.matchKeywords = matchKeywords;
  TJ.haptic = haptic;
  TJ.formatBytes = formatBytes;
  TJ.downloadText = downloadText;
})(window.TJ);
