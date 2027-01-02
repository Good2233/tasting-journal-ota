/* 品鉴手记 — 可复用 UI 组件与弹窗 */
window.TJ = window.TJ || {};

(function (TJ) {
  const esc = TJ.esc;
  const store = TJ.store;

  let modalConfirmHandler = null;
  let modalCloseTimer = null;
  let modalLastTrigger = null;
  let modalPendingRestore = null;
  let activeSelectEl = null;
  let activeColorTargetId = '';
  let activeColorCallback = null;

  // 批量先读几何属性再统一写样式，消除读写交错的强制同步重排
  function syncSegThumbs(scope) {
    const root = scope || document;
    if (!root) return;
    const groups = [];
    if (root.matches && root.matches('.seg-group, .tabs')) groups.push(root);
    if (root.querySelectorAll) {
      const inner = root.querySelectorAll('.seg-group, .tabs');
      for (let i = 0; i < inner.length; i += 1) groups.push(inner[i]);
    }
    const plans = [];
    for (let g = 0; g < groups.length; g += 1) {
      const group = groups[g];
      const active = group.querySelector('.seg-btn.active, button.active');
      if (!active) {
        plans.push({ group: group, active: null, left: 0, width: 0 });
        continue;
      }
      plans.push({ group: group, active: active, left: active.offsetLeft, width: active.offsetWidth });
    }
    for (let p = 0; p < plans.length; p += 1) {
      const plan = plans[p];
      if (!plan.active) {
        const old = plan.group.querySelector('.seg-thumb');
        if (old) old.style.opacity = '0';
        continue;
      }
      if (plan.width <= 0) continue;
      let thumb = plan.group.querySelector('.seg-thumb');
      if (!thumb) {
        thumb = document.createElement('span');
        thumb.className = 'seg-thumb';
        thumb.setAttribute('aria-hidden', 'true');
        plan.group.insertBefore(thumb, plan.group.firstChild);
        plan.group.classList.add('has-seg-thumb');
      }
      thumb.classList.remove('is-yes', 'is-maybe', 'is-no');
      if (plan.active.classList.contains('is-yes')) thumb.classList.add('is-yes');
      else if (plan.active.classList.contains('is-maybe')) thumb.classList.add('is-maybe');
      else if (plan.active.classList.contains('is-no')) thumb.classList.add('is-no');
      thumb.style.opacity = '1';
      thumb.style.width = plan.width + 'px';
      thumb.style.transform = 'translate3d(' + plan.left + 'px, 0, 0)';
    }
  }

  function bindModalSheetDrag(root) {
    const sheet = root && root.querySelector('.modal-sheet');
    if (!sheet) return;
    const appEl = document.getElementById('app');
    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let vy = 0;
    let dy = 0;
    let dragging = false;

    function resetAppInline() {
      if (!appEl) return;
      appEl.style.transition = '';
      appEl.style.transform = '';
      appEl.style.opacity = '';
      appEl.style.borderRadius = '';
    }

    sheet.addEventListener('touchstart', function (e) {
      if (dragging || !e.touches || e.touches.length !== 1) return;
      const target = e.target;
      const inHandle = target.closest('.sheet-handle, .color-sheet-head, h3');
      if (!inHandle && sheet.scrollTop > 0) return;
      if (target.closest('input, textarea, select, button, .studio-crop-stage')) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      startY = lastY = e.touches[0].clientY;
      lastT = now;
      vy = 0;
      dy = 0;
      dragging = true;
      sheet.style.transition = 'none';
      if (appEl) appEl.style.transition = 'none';
    }, { passive: true });

    sheet.addEventListener('touchmove', function (e) {
      if (!dragging || !e.touches || e.touches.length !== 1) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const cy = e.touches[0].clientY;
      const dt = Math.max(1, now - lastT);
      vy = (cy - lastY) / dt;
      lastY = cy;
      lastT = now;
      const delta = cy - startY;
      e.preventDefault();
      if (delta <= 0) {
        // 向上拉提供阻尼橡皮筋拉伸，不再死撞 0px 墙壁
        const stretch = -Math.pow(-delta, 0.72) * 1.1;
        dy = 0;
        sheet.style.transform = 'translate3d(0, ' + stretch.toFixed(1) + 'px, 0) scaleY(' + (1 + Math.min(0.035, Math.abs(stretch) / 900)).toFixed(4) + ')';
        return;
      }
      dy = delta;
      sheet.style.transform = 'translate3d(0, ' + dy.toFixed(1) + 'px, 0)';
      const p = Math.min(1, dy / 340);
      root.style.backgroundColor = 'rgba(20, 16, 12, ' + (0.44 * Math.max(0.18, 1 - p)).toFixed(2) + ')';
      if (appEl) {
        const sc = 0.964 + 0.036 * p;
        const ty = 6 * (1 - p);
        const op = 0.9 + 0.1 * p;
        const br = 24 * (1 - p);
        appEl.style.transform = 'scale(' + sc.toFixed(4) + ') translate3d(0, ' + ty.toFixed(2) + 'px, 0)';
        appEl.style.opacity = op.toFixed(3);
        appEl.style.borderRadius = br.toFixed(1) + 'px';
      }
    }, { passive: false });

    function finish(e) {
      if (!dragging) return;
      dragging = false;
      const cancelled = Boolean(e && e.type === 'touchcancel');
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      // 手指停顿 >50ms 再松手视为零速度，反向回甩优先取消关闭
      const effVy = (now - lastT > 50) ? 0 : vy;
      const flickedBack = effVy < -0.15;
      const shouldClose = !cancelled && !flickedBack && (dy > 88 || (effVy > 0.45 && dy > 24));
      const dur = shouldClose ? Math.max(0.14, Math.min(0.24, 0.24 - Math.max(0, effVy - 0.3) * 0.08)) : 0.32;
      sheet.style.transition = shouldClose
        ? 'transform ' + dur.toFixed(2) + 's cubic-bezier(0.32, 0.72, 0, 1)'
        : 'transform 0.36s var(--spring-snappy)';
      resetAppInline();
      if (shouldClose) {
        const closingSheet = sheet;
        sheet.style.transform = 'translate3d(0, 110%, 0)';
        root.style.backgroundColor = '';
        setTimeout(function () {
          if (root.classList.contains('show') && root.querySelector('.modal-sheet') === closingSheet) {
            closeModal();
          }
        }, Math.round(dur * 650));
      } else {
        sheet.style.transform = 'translate3d(0, 0, 0)';
        root.style.backgroundColor = '';
      }
      dy = 0;
      vy = 0;
    }

    sheet.addEventListener('touchend', finish, { passive: true });
    sheet.addEventListener('touchcancel', finish, { passive: true });
  }

  function setBackgroundInert(on) {
    if (on) {
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.classList.remove('page-enter', 'page-enter-tab', 'page-enter-tab-left', 'page-enter-tab-right', 'page-enter-forward', 'page-enter-back');
      }
    }
    if (document.body) document.body.classList.toggle('has-modal', Boolean(on));
    ['app', 'bottom-nav'].forEach(function (elId) {
      const node = document.getElementById(elId);
      if (!node) return;
      if (on) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    });
  }

  function showModal(html) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const prevActive = document.activeElement;
    if (prevActive && prevActive !== document.body && !root.contains(prevActive)) {
      modalLastTrigger = prevActive;
    } else if (!modalLastTrigger && modalPendingRestore) {
      // 关闭途中被重新打开时保留原触发控件，最终关闭仍能回焦
      modalLastTrigger = modalPendingRestore;
    }
    modalPendingRestore = null;
    const alreadyVisible = root.classList.contains('show');
    clearTimeout(modalCloseTimer);
    root.style.backgroundColor = '';
    root.classList.remove('is-closing');
    root.innerHTML = html;
    root.classList.add('show');
    root.setAttribute('aria-hidden', 'false');
    setBackgroundInert(true);
    bindModalSheetDrag(root);
    if (alreadyVisible) {
      root.classList.add('is-open');
      syncSegThumbs(root);
    } else if (typeof requestAnimationFrame === 'function') {
      void root.offsetWidth;
      requestAnimationFrame(function () {
        if (root.classList.contains('show') && !root.classList.contains('is-closing')) {
          root.classList.add('is-open');
        }
        syncSegThumbs(root);
      });
    } else {
      root.classList.add('is-open');
      syncSegThumbs(root);
    }
  }

  function hslToHex(h, s, l) {
    const sat = s / 100;
    const lig = l / 100;
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lig - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    function toHex(v) { return Math.round((v + m) * 255).toString(16).padStart(2, '0'); }
    return ('#' + toHex(r) + toHex(g) + toHex(b)).toUpperCase();
  }

  function hexToHue(hex) {
    const raw = String(hex || '').replace('#', '');
    if (raw.length !== 6) return 18;
    const r = parseInt(raw.slice(0, 2), 16) / 255;
    const g = parseInt(raw.slice(2, 4), 16) / 255;
    const b = parseInt(raw.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (!d) return 18;
    let h = 0;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return Math.round((h * 60 + 360) % 360);
  }

  function navIcon(id) {
    const common = 'class="nav-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (id === 'home') {
      return '<svg ' + common + '><path d="M4 10.8 12 4l8 6.8V19a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 19v-8.2Z"/><path d="M9.6 20.8v-5.6h4.8v5.6"/></svg>';
    }
    if (id === 'records') {
      return '<svg ' + common + '><rect x="5" y="3.5" width="14" height="17" rx="2.4"/><path d="M9 8.5h6M9 12.5h6M9 16.5h4"/></svg>';
    }
    if (id === 'library') {
      return '<svg ' + common + '><rect x="4" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6"/></svg>';
    }
    return '<svg ' + common + '><path d="M6.5 4.2h11a1 1 0 0 1 1 1v15l-6.5-4.3-6.5 4.3v-15a1 1 0 0 1 1-1Z"/></svg>';
  }

  function coverIcon(profile, color, form, size) {
    const ct = TJ.colorTheme(color || (profile === 'coffee' ? '#8A5A3C' : profile === 'tea' ? '#2E6F40' : profile === 'dairy' ? '#B88B42' : profile === 'soda' ? '#C64A2E' : profile === 'noodle' ? '#C64A2E' : '#5C4C46'), '#8A5A3C');
    const body = esc(ct.base);
    const ink = ct.isLight ? '#5C3F28' : body;
    const isRedTone = /^#(c6|c9|d9|e8|b9|9f|b4|a8|d0|e0|f0)/i.test(ct.base) && !ct.isLight;
    const dot = isRedTone ? '#D4A553' : '#C64A2E';
    const px = Number(size) || 54;
    const cls = px <= 40 ? 'illus-svg illus-svg-sm' : 'bag-illus-svg';
    const attrs = 'class="' + cls + '" width="' + px + '" height="' + px + '" viewBox="0 0 64 64" fill="none" aria-hidden="true"';
    const f = String(form || '');
    // 使用半透明受光/背光叠层绘制立体包装，无 <defs> id 冲突，任意卡片数量均可复用
    if (profile === 'coffee') {
      if (f.indexOf('即饮') !== -1 || f.indexOf('胶囊') !== -1) {
        return '<svg ' + attrs + '>'
          + '<ellipse cx="32" cy="53" rx="11" ry="2.2" fill="rgba(40,26,14,0.16)"/>'
          + '<path d="M18 22h28l-3.6 26.5a3 3 0 0 1-3 2.5H24.6a3 3 0 0 1-3-2.5L18 22Z" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2" stroke-linejoin="round"/>'
          + '<path d="M21 24h7v25.4h-4.3L21 24Z" fill="rgba(255,255,255,0.20)"/>'
          + '<path d="M36 24h8l-2.6 25.4H36Z" fill="rgba(0,0,0,0.14)"/>'
          + '<rect x="15" y="16" width="34" height="7" rx="3" fill="#B88B42" stroke="#FBF7F0" stroke-width="2.5"/>'
          + '<rect x="17.5" y="17.6" width="14" height="2.2" rx="1.1" fill="rgba(255,255,255,0.34)"/>'
          + '<rect x="25" y="12" width="14" height="4.5" rx="2" fill="#825A14" stroke="#FBF7F0" stroke-width="2"/>'
          + '<rect x="22.5" y="29.5" width="19" height="13" rx="2.6" fill="#FBF7F0"/>'
          + '<line x1="25.5" y1="32.5" x2="38.5" y2="32.5" stroke="rgba(90,70,50,0.18)" stroke-width="1"/>'
          + '<circle cx="32" cy="36.8" r="3.4" fill="' + ink + '"/>'
          + '</svg>';
      }
      return '<svg ' + attrs + '>'
        + '<ellipse cx="32" cy="54.5" rx="14.5" ry="2.4" fill="rgba(40,26,14,0.16)"/>'
        + '<path d="M19 16l3.4-7h19.2L45 16" fill="#5E402D" stroke="#FBF7F0" stroke-width="2.8" stroke-linejoin="round"/>'
        + '<path d="M22.8 11.2h18.4" stroke="rgba(255,255,255,0.30)" stroke-width="1.4" stroke-dasharray="2.4 2" stroke-linecap="round"/>'
        + '<rect x="16" y="15" width="32" height="38" rx="5.5" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2"/>'
        + '<path d="M17.6 18.5v31a3.2 3.2 0 0 0 3.2 3.2h8V15.3h-8a3.2 3.2 0 0 0-3.2 3.2Z" fill="rgba(255,255,255,0.16)"/>'
        + '<path d="M36.5 15.3v37.4h6.8a3.2 3.2 0 0 0 3.2-3.2v-31a3.2 3.2 0 0 0-3.2-3.2h-6.8Z" fill="rgba(0,0,0,0.14)"/>'
        + '<line x1="18.5" y1="20.5" x2="45.5" y2="20.5" stroke="rgba(255,255,255,0.45)" stroke-width="1.8" stroke-linecap="round"/>'
        + '<circle cx="32" cy="24.2" r="2.2" fill="rgba(255,255,255,0.30)" stroke="#FBF7F0" stroke-opacity="0.7" stroke-width="1"/>'
        + '<rect x="21.5" y="28" width="21" height="17" rx="2.6" fill="#FBF7F0"/>'
        + '<line x1="24.5" y1="31.2" x2="39.5" y2="31.2" stroke="rgba(100,76,56,0.22)" stroke-width="1"/>'
        + '<line x1="25.5" y1="41.8" x2="38.5" y2="41.8" stroke="rgba(100,76,56,0.18)" stroke-width="1"/>'
        + '<path d="M29 36.4c0-2 1.3-3.4 3-3.4s3 1.4 3 3.4-1.3 3.4-3 3.4-3-1.4-3-3.4Z" fill="' + dot + '"/>'
        + '<path d="M32 33.2c-.6 2 .6 4.2 0 6.2" stroke="#FBF7F0" stroke-width="1.2" stroke-linecap="round"/>'
        + '</svg>';
    }
    if (profile === 'noodle') {
      if (f.indexOf('杯') !== -1) {
        return '<svg ' + attrs + '>'
          + '<ellipse cx="32" cy="53.5" rx="11.5" ry="2.2" fill="rgba(40,26,14,0.16)"/>'
          + '<path d="M23 14.5c0-2.6 2-3 2-5.6M32 13.5c0-2.6 2-3 2-5.6M41 14.5c0-2.6 2-3 2-5.6" stroke="#D4A553" stroke-width="2.4" stroke-linecap="round" stroke-opacity="0.9"/>'
          + '<path d="M17 20h30l-3.8 29a3 3 0 0 1-3 2.6H23.8a3 3 0 0 1-3-2.6L17 20Z" fill="#FBF7F0" stroke="#FBF7F0" stroke-width="3.2" stroke-linejoin="round"/>'
          + '<path d="M18.6 28.5h26.8l-1.9 14.8H20.5l-1.9-14.8Z" fill="' + body + '"/>'
          + '<path d="M19.8 28.5h7.2v14.8h-5.3l-1.9-14.8Z" fill="rgba(255,255,255,0.22)"/>'
          + '<path d="M37 28.5h8.2l-1.7 14.8H37Z" fill="rgba(0,0,0,0.14)"/>'
          + '<ellipse cx="32" cy="20" rx="15" ry="3.5" fill="#DFD3C3" stroke="#FBF7F0" stroke-width="2.2"/>'
          + '<ellipse cx="32" cy="20.4" rx="11" ry="1.6" fill="rgba(160,126,90,0.28)"/>'
          + '<rect x="26" y="32.5" width="12" height="7" rx="3.5" fill="#FBF7F0"/>'
          + '<path d="M28.5 36c1.2-1.2 2.4 1.2 3.5 0s2.4 1.2 3.5 0" stroke="' + ink + '" stroke-width="1.4" stroke-linecap="round"/>'
          + '</svg>';
      }
      return '<svg ' + attrs + '>'
        + '<ellipse cx="32" cy="53.5" rx="13" ry="2.3" fill="rgba(40,26,14,0.16)"/>'
        + '<path d="M19 25c3.5-3.6 7.5-.4 11-3.8 3.2-3 7.5-.2 11.5-3.6" stroke="#D4A553" stroke-width="2.6" stroke-linecap="round"/>'
        + '<path d="M22 28c3.6-2.8 7.5.2 11.2-2.6 3.5-2.6 6.8-.2 9.5-2.4" stroke="#E8C27A" stroke-width="2" stroke-linecap="round"/>'
        + '<line x1="38" y1="12" x2="53.6" y2="21" stroke="#6B4F3E" stroke-width="3.2" stroke-linecap="round"/>'
        + '<line x1="40" y1="8" x2="55.6" y2="17" stroke="#FBF7F0" stroke-width="5" stroke-linecap="round"/>'
        + '<line x1="40" y1="8" x2="55.6" y2="17" stroke="#8C6A54" stroke-width="2.5" stroke-linecap="round"/>'
        + '<rect x="21" y="47.2" width="22" height="5" rx="2" fill="#6F4C16" stroke="#FBF7F0" stroke-width="1.8"/>'
        + '<path d="M11 29h42c0 12.2-9 19.6-21 19.6S11 41.2 11 29Z" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2" stroke-linejoin="round"/>'
        + '<path d="M12.5 30.2h16c-1 8.5-4.5 14-10.5 16.2-3.4-3.6-5.5-9.2-5.5-16.2Z" fill="rgba(255,255,255,0.16)"/>'
        + '<path d="M36 30.2h15.5c0 7-2.4 12.6-6.2 16-4.2-2.8-7.6-8.4-9.3-16Z" fill="rgba(0,0,0,0.15)"/>'
        + '<path d="M15 33.5h34" stroke="rgba(255,255,255,0.34)" stroke-width="1.4" stroke-dasharray="3 2.5" stroke-linecap="round"/>'
        + '<path d="M16.5 35.5c2 6 7.4 9.5 14.5 9.6" stroke="rgba(255,255,255,0.32)" stroke-width="2.2" stroke-linecap="round"/>'
        + '</svg>';
    }
    if (profile === 'tea') {
      return '<svg ' + attrs + '>'
        + '<ellipse cx="32" cy="53.5" rx="10.5" ry="2.2" fill="rgba(40,26,14,0.15)"/>'
        + '<rect x="25.5" y="8.8" width="13" height="7" rx="2.5" fill="#B88B42" stroke="#FBF7F0" stroke-width="2.4"/>'
        + '<line x1="28.5" y1="10" x2="28.5" y2="14.5" stroke="rgba(255,255,255,0.36)" stroke-width="1.2"/>'
        + '<line x1="35.5" y1="10" x2="35.5" y2="14.5" stroke="rgba(0,0,0,0.18)" stroke-width="1.2"/>'
        + '<rect x="21" y="15.5" width="22" height="36" rx="7" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2"/>'
        + '<path d="M23.2 21c0-2.5 1.8-4.2 4.2-4.2h2.2v33.4h-2.4a4 4 0 0 1-4-4V21Z" fill="rgba(255,255,255,0.20)"/>'
        + '<path d="M35.5 16.8h1.5a4.2 4.2 0 0 1 4.2 4.2v25.2a4 4 0 0 1-4 4h-1.7V16.8Z" fill="rgba(0,0,0,0.16)"/>'
        + '<rect x="23.5" y="24.5" width="17" height="17.5" rx="2.2" fill="#FBF7F0"/>'
        + '<line x1="25.8" y1="27.2" x2="38.2" y2="27.2" stroke="rgba(80,96,76,0.26)" stroke-width="1"/>'
        + '<line x1="26.5" y1="39.2" x2="37.5" y2="39.2" stroke="rgba(80,96,76,0.22)" stroke-width="1"/>'
        + '<path d="M32 29.6c3.2 2.2 3.8 5.2 0 7.6-3.8-2.4-3.2-5.4 0-7.6Z" fill="' + ink + '"/>'
        + '</svg>';
    }
    if (profile === 'dairy') {
      return '<svg ' + attrs + '>'
        + '<ellipse cx="32" cy="53.5" rx="12" ry="2.2" fill="rgba(40,26,14,0.15)"/>'
        + '<path d="M20 21l6.5-10h11L44 21" fill="#E8DED0" stroke="#FBF7F0" stroke-width="3" stroke-linejoin="round"/>'
        + '<path d="M32 11h5.5L44 21H32V11Z" fill="rgba(110,90,70,0.14)"/>'
        + '<path d="M20 21l6.5-10h5.5v10H20Z" fill="rgba(255,255,255,0.45)"/>'
        + '<rect x="20" y="20.5" width="24" height="31" rx="3" fill="#F2EAE0" stroke="#FBF7F0" stroke-width="3.2"/>'
        + '<rect x="33.5" y="21.5" width="9.5" height="29" rx="1.5" fill="rgba(110,90,70,0.11)"/>'
        + '<rect x="22.8" y="28.5" width="18.4" height="14" rx="2.4" fill="' + body + '"/>'
        + '<path d="M23.5 34.5c4-2.2 9 1.6 17-1.4v8.6a1.6 1.6 0 0 1-1.6 1.6H25.1a1.6 1.6 0 0 1-1.6-1.6v-7.2Z" fill="rgba(0,0,0,0.10)"/>'
        + '<path d="M32 32c2.2 2.4 2.8 3.9 2.8 5.2a2.8 2.8 0 0 1-5.6 0c0-1.3.6-2.8 2.8-5.2Z" fill="#FBF7F0"/>'
        + '</svg>';
    }
    if (profile === 'soda') {
      return '<svg ' + attrs + '>'
        + '<ellipse cx="32" cy="53.5" rx="10.8" ry="2.2" fill="rgba(40,26,14,0.16)"/>'
        + '<rect x="23" y="10.5" width="18" height="5" rx="2.2" fill="#C4BCB2" stroke="#FBF7F0" stroke-width="2.2"/>'
        + '<ellipse cx="32" cy="10.2" rx="4" ry="1.4" fill="none" stroke="#6E665E" stroke-width="1.3"/>'
        + '<rect x="21" y="15" width="22" height="36" rx="5.5" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2"/>'
        + '<path d="M23.2 19a3.2 3.2 0 0 1 3.2-2.6h2.8v33.2h-2.8a3.2 3.2 0 0 1-3.2-2.6V19Z" fill="rgba(255,255,255,0.22)"/>'
        + '<path d="M35.6 16.4h2.6a3.2 3.2 0 0 1 3.2 2.6v28a3.2 3.2 0 0 1-3.2 2.6h-2.6V16.4Z" fill="rgba(0,0,0,0.16)"/>'
        + '<circle cx="32" cy="33" r="5.8" fill="#FBF7F0"/>'
        + '<circle cx="32" cy="33" r="2.6" fill="' + ink + '" fill-opacity="0.24"/>'
        + '<circle cx="38.2" cy="22.8" r="2.2" fill="#FBF7F0" fill-opacity="0.92"/>'
        + '<circle cx="35.4" cy="26.5" r="1.2" fill="#FBF7F0" fill-opacity="0.72"/>'
        + '<circle cx="26.6" cy="42.5" r="1.8" fill="#FBF7F0" fill-opacity="0.82"/>'
        + '<circle cx="29.5" cy="45.2" r="1" fill="#FBF7F0" fill-opacity="0.62"/>'
        + '</svg>';
    }
    return '<svg ' + attrs + '>'
      + '<ellipse cx="32" cy="53" rx="11" ry="2.2" fill="rgba(40,26,14,0.15)"/>'
      + '<path d="M18 21h28l-3.4 27a3 3 0 0 1-3 2.6H24.4a3 3 0 0 1-3-2.6L18 21Z" fill="' + body + '" stroke="#FBF7F0" stroke-width="3.2" stroke-linejoin="round"/>'
      + '<path d="M21 23h7v25.4h-4.3L21 23Z" fill="rgba(255,255,255,0.20)"/>'
      + '<path d="M36 23h8l-2.6 25.4H36Z" fill="rgba(0,0,0,0.14)"/>'
      + '<rect x="15" y="15" width="34" height="7" rx="3" fill="#B88B42" stroke="#FBF7F0" stroke-width="2.4"/>'
      + '<circle cx="32" cy="35" r="5" fill="#FBF7F0"/>'
      + '<circle cx="32" cy="35" r="2.2" fill="' + dot + '"/>'
      + '</svg>';
  }

  function sensoryAxesFor(categoryId) {
    const cat = store.category(categoryId);
    const profile = TJ.PROFILES[cat ? cat.profile : 'generic'] || TJ.PROFILES.generic;
    return (profile.recordFields || []).filter(function (field) {
      return field.type === 'select'
        && Array.isArray(field.options)
        && field.options.length === 5
        && field.options[0] === '1'
        && field.options[4] === '5';
    });
  }

  function flavorRadarSvg(axes, seriesList) {
    const n = axes.length;
    if (n < 3) return '';
    const size = 240;
    const cx = 120;
    const cy = 120;
    const radius = 78;
    const levels = [0.2, 0.4, 0.6, 0.8, 1];
    function pt(idx, frac) {
      const angle = (Math.PI * 2 * idx / n) - Math.PI / 2;
      return { x: cx + Math.cos(angle) * radius * frac, y: cy + Math.sin(angle) * radius * frac };
    }
    function polyPoints(fracs) {
      return fracs.map(function (f, i) {
        const p = pt(i, f);
        return p.x.toFixed(1) + ',' + p.y.toFixed(1);
      }).join(' ');
    }

    const rings = levels.map(function (lvl) {
      const fracs = axes.map(function () { return lvl; });
      return '<polygon class="radar-ring" points="' + polyPoints(fracs) + '" fill="none" stroke-width="1"/>';
    }).join('');

    const spokes = axes.map(function (axis, i) {
      const outer = pt(i, 1);
      const lp = pt(i, 1.24);
      const anchor = lp.x < cx - 8 ? 'end' : (lp.x > cx + 8 ? 'start' : 'middle');
      return '<line class="radar-spoke" x1="' + cx + '" y1="' + cy + '" x2="' + outer.x.toFixed(1) + '" y2="' + outer.y.toFixed(1) + '" stroke-width="1"/>'
        + '<text class="radar-lbl" x="' + lp.x.toFixed(1) + '" y="' + (lp.y + 4).toFixed(1) + '" text-anchor="' + anchor + '" font-size="11" font-weight="600">'
        + esc(TJ.cleanFieldLabel(axis.label)) + '</text>';
    }).join('');

    const polys = seriesList.map(function (s) {
      const fracs = axes.map(function (axis) {
        const v = Number(s.values[axis.key] || 0);
        return Math.max(0.06, Math.min(1, v / 5));
      });
      const color = TJ.safeColor(s.color, '#C64A2E');
      const dots = fracs.map(function (f, i) {
        const v = Number(s.values[axes[i].key] || 0);
        if (!v) return '';
        const p = pt(i, f);
        return '<circle class="radar-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.4" fill="' + esc(color) + '" stroke-width="1.4"/>';
      }).join('');
      return '<polygon class="radar-data" points="' + polyPoints(fracs) + '" fill="' + esc(color) + '" fill-opacity="' + (s.opacity || 0.24) + '" stroke="' + esc(color) + '" stroke-width="2" stroke-linejoin="round"/>' + dots;
    }).join('');

    return '<svg class="radar-svg" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="风味维度图">'
      + rings + spokes + polys + '</svg>';
  }

  function backButton(label) {
    return '<div class="top-back"><button type="button" class="back-btn" data-act="back">‹ ' + esc(label || '返回') + '</button></div>';
  }

  function header(title, eyebrow, subtitle, right) {
    return '<header class="page-head"><div>'
      + '<span class="eyebrow">' + esc(eyebrow) + '</span>'
      + '<h1 class="page-title">' + esc(title) + '</h1>'
      + (subtitle ? '<p class="subtitle">' + esc(subtitle) + '</p>' : '')
      + '</div>' + (right || '') + '</header>';
  }

  function badge(categoryId) {
    const ct = TJ.colorTheme(store.categoryColor(categoryId), '#C64A2E');
    return '<span class="t-badge" style="background:' + esc(ct.base) + ';color:' + esc(ct.ink) + '">'
      + esc(store.categoryName(categoryId)) + '</span>';
  }

  function categoryOptions(selectedId) {
    return store.orderedCategories().map(function (entry) {
      const prefix = entry.depth > 0 ? '　'.repeat(entry.depth) + '· ' : '';
      return '<option value="' + esc(entry.item.id) + '"' + (entry.item.id === selectedId ? ' selected' : '') + '>'
        + esc(prefix + entry.item.name) + '</option>';
    }).join('');
  }

  function categoryChips(selectedId, action, opts) {
    const onlyIds = opts && opts.onlyIds ? opts.onlyIds : null;
    const roots = store.categories().filter(function (item) { return !item.parentId; });
    const chips = [
      '<button type="button" class="chip ' + (selectedId === 'all' ? 'active' : '') + '" data-act="' + esc(action) + '" data-id="all">全部</button>'
    ];
    roots.forEach(function (root) {
      const children = store.childrenOf(root.id).filter(function (child) {
        return !onlyIds || onlyIds.indexOf(child.id) !== -1;
      });
      const includeRoot = !onlyIds || onlyIds.indexOf(root.id) !== -1 || children.length > 0;
      if (!includeRoot) return;
      chips.push(
        '<button type="button" class="chip ' + (selectedId === root.id ? 'active' : '') + '" data-act="' + esc(action) + '" data-id="' + esc(root.id) + '">'
        + esc(root.name) + '</button>'
      );
      children.forEach(function (child) {
        chips.push(
          '<button type="button" class="chip chip-child ' + (selectedId === child.id ? 'active' : '') + '" data-act="' + esc(action) + '" data-id="' + esc(child.id) + '">'
          + '· ' + esc(child.name) + '</button>'
        );
      });
    });
    return '<div class="filters">' + chips.join('') + '</div>';
  }

  function fieldInput(field, current, prefix) {
    const id = (prefix || 'f_') + field.key;
    const val = current === undefined || current === null ? '' : String(current);
    if (field.type === 'select') {
      const opts = field.options || [];
      if (opts.length > 0 && opts.length <= 6) {
        return '<div class="field"><label>' + esc(field.label) + '</label>'
          + '<input type="hidden" id="' + esc(id) + '" data-field-key="' + esc(field.key) + '" value="' + esc(val) + '">'
          + '<div class="option-pills" data-pill-target="' + esc(id) + '">'
          + opts.map(function (option) {
            return '<button type="button" class="opt-pill' + (option === val ? ' active' : '') + '"'
              + ' data-act="pick-field-pill" data-target="' + esc(id) + '" data-value="' + esc(option) + '">'
              + esc(option) + '</button>';
          }).join('')
          + '</div></div>';
      }
      return '<div class="field"><label for="' + esc(id) + '">' + esc(field.label) + '</label>'
        + '<select id="' + esc(id) + '" data-field-key="' + esc(field.key) + '"><option value="">未填</option>'
        + opts.map(function (option) {
          return '<option value="' + esc(option) + '"' + (option === val ? ' selected' : '') + '>' + esc(option) + '</option>';
        }).join('')
        + '</select></div>';
    }
    if (field.type === 'number') {
      return '<div class="field"><label for="' + esc(id) + '">' + esc(field.label) + '</label>'
        + '<input id="' + esc(id) + '" data-field-key="' + esc(field.key) + '" type="number" step="0.1" inputmode="decimal" value="' + esc(val) + '"></div>';
    }
    return '<div class="field"><label for="' + esc(id) + '">' + esc(field.label) + '</label>'
      + '<input id="' + esc(id) + '" data-field-key="' + esc(field.key) + '" value="' + esc(val) + '"></div>';
  }

  function collectFields(fields, prefix) {
    const result = {};
    fields.forEach(function (field) {
      const value = TJ.val((prefix || 'f_') + field.key);
      if (value !== '') result[field.key] = value;
    });
    return result;
  }

  function scorePicker(current) {
    const selected = Number(current || 0);
    const items = [];
    for (let i = 1; i <= 10; i += 1) {
      const band = i <= 4 ? 'low' : (i <= 7 ? 'mid' : 'high');
      items.push(
        '<button type="button" class="score-pill' + (selected === i ? ' active' : '') + '" data-band="' + band + '" data-act="pick-score" data-value="' + i + '">'
        + i + '</button>'
      );
    }
    return '<div class="score-picker" role="radiogroup" aria-label="评分">' + items.join('') + '</div>';
  }

  function repurchasePicker(current) {
    const active = current || 'maybe';
    return '<div class="seg-group" role="radiogroup" aria-label="再购意愿">'
      + Object.keys(TJ.REPURCHASE).map(function (key) {
        return '<button type="button" class="seg-btn' + (active === key ? ' active is-' + key : '') + '" data-act="pick-repurchase" data-value="' + esc(key) + '">'
          + esc(TJ.REPURCHASE[key]) + '</button>';
      }).join('')
      + '</div>';
  }

  function colorSwatches(selected, inputId, actName) {
    const active = TJ.safeColor(selected, TJ.COLOR_SWATCHES[0]).toUpperCase();
    // 均匀横跨 360° 色相环的 7 个快捷色，避免只展示暖棕与绿色
    const balanced = ['#9E3E2E', '#A97E3C', '#647441', '#3A646B', '#475E79', '#6B5578', '#7F4C5A'];
    const quick = balanced.every(function (hex) { return TJ.COLOR_SWATCHES.indexOf(hex) !== -1; })
      ? balanced
      : TJ.COLOR_SWATCHES.slice(0, 7);
    const inQuick = quick.some(function (hex) { return hex.toUpperCase() === active; });
    return '<div class="swatch-row" data-swatch-group="' + esc(inputId) + '">'
      + '<input id="' + esc(inputId) + '" type="hidden" value="' + esc(active) + '">'
      + quick.map(function (hex) {
        const isOn = hex.toUpperCase() === active;
        return '<button type="button" class="swatch' + (isOn ? ' active' : '') + '" style="background:' + hex + '"'
          + ' data-act="' + esc(actName) + '" data-target="' + esc(inputId) + '" data-color="' + hex + '" aria-label="选择颜色 ' + hex + '"></button>';
      }).join('')
      + '<button type="button" class="swatch-more-btn' + (!inQuick ? ' has-custom' : '') + '"'
      + ' data-act="open-color-sheet" data-target="' + esc(inputId) + '">'
      + '<span class="swatch-more-dot" style="background:' + esc(active) + '"></span>'
      + '<span>调色</span></button>'
      + '</div>';
  }

  function openColorSheet(inputId, onApply, opts) {
    const input = inputId ? document.getElementById(inputId) : null;
    const seedHex = (opts && opts.initialColor) || (input ? input.value : '#C64A2E');
    const current = TJ.safeColor(seedHex, '#C64A2E').toUpperCase();
    activeColorTargetId = inputId;
    activeColorCallback = onApply || null;
    const hue = hexToHue(current);
    const previewCt = TJ.colorTheme(current, '#C64A2E');
    const grid = TJ.COLOR_SWATCHES.map(function (hex) {
      const on = hex.toUpperCase() === current;
      const tick = TJ.colorTheme(hex, '#C64A2E').ink;
      return '<button type="button" class="color-grid-dot' + (on ? ' active' : '') + '" style="background:' + hex + '"'
        + ' data-act="sheet-pick-color" data-color="' + hex + '" aria-label="' + hex + '">'
        + (on ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + tick + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>' : '')
        + '</button>';
    }).join('');
    showModal(
      '<div class="modal-sheet color-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="color-sheet-head">'
      + '<h3>选择卡片主色</h3>'
      + '<div class="color-preview-pill' + (previewCt.isLight ? ' is-light' : '') + '" id="color-sheet-preview" style="background:' + esc(previewCt.gradient) + ';color:' + esc(previewCt.ink) + '"><span>' + esc(current) + '</span></div>'
      + '</div>'
      + '<div class="color-grid">' + grid + '</div>'
      + '<div class="color-slider-box">'
      + '<div class="color-slider-label"><span>自定义色相</span><span class="tone-pills">'
      + '<button type="button" class="tone-btn" data-act="sheet-tone" data-sat="42" data-lit="58">柔和</button>'
      + '<button type="button" class="tone-btn active" data-act="sheet-tone" data-sat="52" data-lit="44">暖调</button>'
      + '<button type="button" class="tone-btn" data-act="sheet-tone" data-sat="64" data-lit="36">浓郁</button>'
      + '</span></div>'
      + '<input type="range" id="color-hue-range" class="hue-slider" min="0" max="359" value="' + hue + '" aria-label="色相滑块">'
      + '</div>'
      + '<div class="color-hex-row">'
      + '<span class="hex-prefix">HEX</span>'
      + '<input id="color-hex-input" value="' + esc(current) + '" maxlength="7" placeholder="#C64A2E">'
      + '</div>'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost" data-act="modal-cancel">取消</button>'
      + '<button type="button" class="btn btn-primary" data-act="sheet-confirm-color">使用这个颜色</button>'
      + '</div></div>'
    );
  }

  function applyColorSheetValue(hex) {
    const clean = TJ.safeColor(hex, '').toUpperCase();
    if (!clean) return;
    const target = document.getElementById(activeColorTargetId);
    if (target) target.value = clean;
    const group = document.querySelector('[data-swatch-group="' + activeColorTargetId + '"]');
    if (group) {
      group.querySelectorAll('.swatch').forEach(function (sw) {
        sw.classList.toggle('active', (sw.dataset.color || '').toUpperCase() === clean);
      });
      const dot = group.querySelector('.swatch-more-dot');
      if (dot) dot.style.background = clean;
    }
    if (typeof activeColorCallback === 'function') activeColorCallback(clean);
  }

  function openSelectSheet(selectEl) {
    if (!selectEl) return;
    activeSelectEl = selectEl;
    const field = selectEl.closest('.field');
    const lbl = field ? field.querySelector('label') : null;
    const title = lbl ? lbl.textContent.replace(/\*/g, '').trim() : '请选择';
    const current = selectEl.value;
    const opts = Array.prototype.slice.call(selectEl.options);
    const items = opts.map(function (opt, idx) {
      const selected = opt.value === current;
      const text = opt.textContent.replace(/^[\s　]+/, '');
      const isChild = /^[·]/.test(text);
      return '<button type="button" class="select-sheet-opt' + (selected ? ' active' : '') + (isChild ? ' is-child' : '') + '"'
        + ' data-act="sheet-pick-option" data-index="' + idx + '">'
        + '<span>' + esc(text) + '</span>'
        + (selected ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>' : '')
        + '</button>';
    }).join('');
    showModal(
      '<div class="modal-sheet select-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="select-sheet-head"><h3>' + esc(title) + '</h3>'
      + '<button type="button" class="link-btn" data-act="modal-cancel">关闭</button></div>'
      + '<div class="select-sheet-list">' + items + '</div>'
      + '</div>'
    );
  }

  function enhanceSelects(root) {
    const scope = root || document;
    const selects = Array.prototype.slice.call(scope.querySelectorAll('select:not([data-glass-ready])'));
    const chevron = '<svg class="glass-select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    selects.forEach(function (sel) {
      sel.setAttribute('data-glass-ready', '1');
      const isCompact = Boolean(sel.closest('.result-meta'));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'glass-select-btn' + (isCompact ? ' is-compact' : '');
      btn.setAttribute('aria-haspopup', 'listbox');
      const selectedOpt = sel.options[sel.selectedIndex];
      const text = selectedOpt ? selectedOpt.textContent.replace(/^[\s　·]+/, '') : '请选择';
      btn.innerHTML = '<span>' + esc(text) + '</span>' + chevron;
      btn.addEventListener('click', function () {
        openSelectSheet(sel);
      });
      sel.classList.add('native-select-hidden');
      sel.setAttribute('tabindex', '-1');
      sel.setAttribute('aria-hidden', 'true');
      sel.parentNode.insertBefore(btn, sel.nextSibling);
      sel.addEventListener('change', function () {
        const cur = sel.options[sel.selectedIndex];
        const span = btn.querySelector('span');
        if (span && cur) span.textContent = cur.textContent.replace(/^[\s　·]+/, '');
      });
    });
  }

  function spec(label, value, opts) {
    if (value === undefined || value === null || value === '') return '';
    const o = opts || {};
    const cls = 'spec' + (o.wide ? ' is-wide' : '');
    const body = o.html !== undefined ? o.html : esc(value);
    return '<div class="' + cls + '"><span>' + esc(label) + '</span><b>' + body + '</b></div>';
  }

  function progress(label, value, total, color, text) {
    return '<div class="progress">'
      + '<div class="progress-head"><span>' + esc(label) + '</span><span>' + esc(text || (value + ' / ' + total)) + '</span></div>'
      + '<div class="track"><div class="fill ' + esc(color || '') + '" style="width:' + TJ.percent(value, total) + '%"></div></div>'
      + '</div>';
  }

  function emptyIcon(kind) {
    const attrs = 'width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (kind === 'cup') {
      return '<svg ' + attrs + '><path d="M5 9h12v5a6 6 0 0 1-6 6 6 6 0 0 1-6-6V9Z"/><path d="M17 10.5h1.8a2.3 2.3 0 0 1 0 4.6H17"/><path d="M8.5 5.5c.8.9.8 1.6 0 2.4M12.5 5c.8.9.8 1.6 0 2.4"/></svg>';
    }
    if (kind === 'bookmark') {
      return '<svg ' + attrs + '><path d="M6.5 4.2h11a1 1 0 0 1 1 1v15l-6.5-4.3-6.5 4.3v-15a1 1 0 0 1 1-1Z"/></svg>';
    }
    if (kind === 'archive') {
      return '<svg ' + attrs + '><rect x="4" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6"/></svg>';
    }
    return '<svg ' + attrs + '><rect x="5" y="3.5" width="14" height="17" rx="2.4"/><path d="M9 8.5h6M9 12.5h6M9 16.5h4"/></svg>';
  }

  function emptyCard(title, text, act, value, label, iconKind) {
    return '<div class="card empty"><div class="empty-mark">' + emptyIcon(iconKind || 'notebook') + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>'
      + (act ? '<button type="button" class="btn btn-primary btn-small" data-act="' + esc(act) + '" data-value="' + esc(value || '') + '">' + esc(label) + '</button>' : '')
      + '</div>';
  }

  function recordRow(item, opts) {
    const target = store.product(item.productId);
    const snippet = item.feel ? item.feel.replace(/\s+/g, ' ').slice(0, 32) : '';
    const firstPhoto = item.photos && item.photos.length ? item.photos[0] : '';
    const fallbackCover = !firstPhoto && target && target.coverPhotoId ? target.coverPhotoId : '';
    const fallbackIsSticker = Boolean(fallbackCover && target && target.coverMode === 'sticker');
    const photoCountText = item.photos && item.photos.length > 1 ? ' · ' + item.photos.length + '张' : '';
    const showAgain = opts && opts.showAgain && target;
    let thumbHtml = '';
    if (firstPhoto) {
      thumbHtml = '<img class="row-thumb" data-photo-thumb="' + esc(firstPhoto) + '" alt="">';
    } else if (fallbackCover && fallbackIsSticker) {
      const ct = TJ.colorTheme(store.productColor(target), '#8A5A3C');
      thumbHtml = '<span class="row-sticker-thumb" style="background:' + esc(ct.gradient) + '">'
        + '<img data-photo-thumb="' + esc(fallbackCover) + '" alt=""></span>';
    } else if (fallbackCover) {
      thumbHtml = '<img class="row-thumb" data-photo-thumb="' + esc(fallbackCover) + '" alt="">';
    } else if (target) {
      const cat = store.category(target.categoryId);
      const profile = cat ? cat.profile : 'generic';
      const color = store.productColor(target);
      const ct = TJ.colorTheme(color, '#8A5A3C');
      const form = (target.fields && target.fields.form) || target.packaging || '';
      thumbHtml = '<span class="row-sticker-thumb is-illus" style="background:' + esc(ct.gradient) + '">'
        + coverIcon(profile, color, form, 36) + '</span>';
    }
    return '<div class="card hub-row is-clickable" data-nav="#record/' + esc(item.id) + '" data-agent-id="record-row-' + esc(item.id) + '">'
      + '<div class="hub-row-main">'
      + '<div class="hub-overline">' + badge(target ? target.categoryId : '')
      + '<span>' + esc(TJ.formatDateTime(item.at)) + esc(photoCountText) + '</span></div>'
      + '<b>' + esc(store.productTitle(target)) + '</b>'
      + (snippet ? '<span class="row-snippet">' + esc(snippet) + '</span>' : '')
      + '</div>'
      + thumbHtml
      + '<div class="hub-row-actions">'
      + '<strong class="price">' + esc(item.score || '-') + ' <small>/ 10</small></strong>'
      + (showAgain
        ? '<button type="button" class="mini-pill" data-act="record-again" data-id="' + esc(target.id) + '">再记一次</button>'
        : '<span class="t-repurchase t-repurchase-' + esc(item.repurchase || 'maybe') + '">' + esc(TJ.REPURCHASE[item.repurchase] || '') + '</span>')
      + '</div></div>';
  }

  function wishRow(item, opts) {
    const target = item.productId ? store.product(item.productId) : null;
    const title = target ? store.productTitle(target) : (item.brand ? item.brand + ' · ' + item.name : (item.name || '未命名'));
    const pLevel = Number(item.priority || 2);
    const pLabel = TJ.PRIORITY_LABELS[pLevel] || '普通';
    const priceText = item.targetPrice !== null && item.targetPrice !== undefined && item.targetPrice !== ''
      ? '目标 ' + TJ.formatPrice(item.targetPrice, target ? target.currency : 'CNY')
      : '';
    const navHash = target ? '#product/' + esc(target.id) : '#wish-edit/' + esc(item.id);
    const compact = opts && opts.compact;
    let thumbHtml = '';
    if (target && target.coverPhotoId) {
      if (target.coverMode === 'sticker') {
        const ct = TJ.colorTheme(store.productColor(target), '#8A5A3C');
        thumbHtml = '<span class="row-sticker-thumb" style="background:' + esc(ct.gradient) + '">'
          + '<img data-photo-thumb="' + esc(target.coverPhotoId) + '" alt=""></span>';
      } else {
        thumbHtml = '<img class="row-thumb" data-photo-thumb="' + esc(target.coverPhotoId) + '" alt="">';
      }
    } else if (target || item.categoryId) {
      const cat = store.category(target ? target.categoryId : item.categoryId);
      const profile = cat ? cat.profile : 'generic';
      const color = target ? store.productColor(target) : (cat ? cat.color : '#8A5A3C');
      const ct = TJ.colorTheme(color, '#8A5A3C');
      const form = target ? ((target.fields && target.fields.form) || target.packaging || '') : '';
      thumbHtml = '<span class="row-sticker-thumb is-illus" style="background:' + esc(ct.gradient) + '">'
        + coverIcon(profile, color, form, 36) + '</span>';
    }
    return '<div class="card hub-row is-clickable" data-nav="' + navHash + '" data-agent-id="wish-row-' + esc(item.id) + '">'
      + thumbHtml
      + '<div class="hub-row-main">'
      + '<div class="hub-overline">' + badge(target ? target.categoryId : item.categoryId)
      + '<span class="prio-tag prio-' + pLevel + '">' + esc(pLabel) + '</span>'
      + (priceText ? '<span>' + esc(priceText) + '</span>' : '')
      + '</div>'
      + '<b>' + esc(title) + '</b>'
      + (item.note ? '<span class="row-snippet">' + esc(item.note) + '</span>' : '')
      + '</div>'
      + '<div class="hub-row-actions">'
      + '<button type="button" class="mini-pill primary" data-act="wish-to-record" data-id="' + esc(item.id) + '">记一次</button>'
      + (!compact
        ? '<div class="row-sub-actions">'
          + '<button type="button" class="link-btn" data-act="edit-wish" data-id="' + esc(item.id) + '">编辑</button>'
          + '<button type="button" class="link-btn danger" data-act="delete-wish" data-id="' + esc(item.id) + '">移除</button>'
          + '</div>'
        : '')
      + '</div></div>';
  }

  function productCard(item, opts) {
    const o = opts || {};
    const stat = o.stat || null;
    const average = stat ? stat.avg : store.averageScore(item.id);
    const count = stat ? stat.count : store.recordsOf(item.id).length;
    const wished = o.wished !== undefined ? o.wished : Boolean(store.wishByProduct(item.id));
    const color = store.productColor(item);
    const ct = TJ.colorTheme(color, '#8A5A3C');
    const cat = store.category(item.categoryId);
    const profile = cat ? cat.profile : 'generic';
    const isSticker = Boolean(item.coverPhotoId && item.coverMode === 'sticker');
    const hasPhotoCover = Boolean(item.coverPhotoId && !isSticker);
    const isIllus = !hasPhotoCover && !isSticker;
    const form = (item.fields && item.fields.form) || item.packaging || '';
    const bagStyle = hasPhotoCover
      ? 'background-color:' + esc(ct.base)
      : 'background:' + esc(ct.gradient) + ';color:' + esc(ct.ink);
    const bagInk = isIllus && ct.isLight ? ' data-ink="dark"' : '';
    const bagClass = 'hub-bag bag-' + esc(profile)
      + (hasPhotoCover ? ' has-cover' : '')
      + (isSticker ? ' has-sticker' : '')
      + (isIllus ? ' has-illus' : '');
    const summary = item.intent || item.description || '';
    const meta = [item.packaging || item.spec, item.origin].filter(Boolean).join(' · ') || '点击完善档案';
    const pkMode = Boolean(o.pkMode);
    const pkIdx = o.pkIndex || 0;
    const cardAttrs = pkMode
      ? 'class="card hub-card is-clickable' + (pkIdx ? ' is-pk-selected' : '') + '" data-act="pk-toggle" data-id="' + esc(item.id) + '" data-agent-id="product-card-' + esc(item.id) + '"'
      : 'class="card hub-card is-clickable" data-nav="#product/' + esc(item.id) + '" data-agent-id="product-card-' + esc(item.id) + '"';
    return '<article ' + cardAttrs + '>'
      + '<div class="' + bagClass + '" style="' + bagStyle + '"' + bagInk + '>'
      + (hasPhotoCover ? '<img class="bag-cover-img" data-photo-thumb="' + esc(item.coverPhotoId) + '" alt="">' : '')
      + (isSticker ? '<img class="bag-sticker-img" data-photo-thumb="' + esc(item.coverPhotoId) + '" alt="">' : '')
      + (isIllus ? coverIcon(profile, color, form, 54) + '<em class="bag-illus-cap">' + esc(item.brand || store.categoryName(item.categoryId)) + '</em>' : '')
      + (!isIllus ? '<small>' + esc(item.brand || '') + '</small><em>' + esc(store.categoryName(item.categoryId)) + '</em>' : '')
      + '</div>'
      + '<div class="hub-main">'
      + '<div class="hub-overline hub-overline-spread">'
      + '<span class="overline-left">' + badge(item.categoryId) + (item.designer ? '<span>' + esc(item.designer) + '</span>' : '') + '</span>'
      + (!pkMode
        ? '<button type="button" class="wish-icon-btn' + (wished ? ' is-on' : '') + '" data-act="toggle-wish" data-id="' + esc(item.id) + '" aria-label="' + (wished ? '移出想尝' : '加入想尝') + '">'
          + '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (wished ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6.5 4.2h11a1 1 0 0 1 1 1v15l-6.5-4.3-6.5 4.3v-15a1 1 0 0 1 1-1Z"/></svg>'
          + '</button>'
        : '<span class="pk-badge' + (pkIdx ? ' is-on' : '') + '">' + (pkIdx ? '已选 ' + pkIdx : '选对比') + '</span>')
      + '</div>'
      + '<div class="bean-name">' + esc(store.productTitle(item)) + '</div>'
      + '<div class="bean-meta">' + esc(meta) + '</div>'
      + (summary ? '<div class="card-summary">' + esc(summary.slice(0, 42)) + (summary.length > 42 ? '…' : '') + '</div>' : '')
      + ((item.tags || []).length
        ? '<div class="tags">' + item.tags.slice(0, 4).map(function (tag) { return '<span class="tag">' + esc(tag) + '</span>'; }).join('') + '</div>'
        : '')
      + '<div class="hub-bottom">'
      + '<span class="price-wrap"><span class="price">' + esc(TJ.formatPrice(item.price, item.currency, item.priceUnit)) + '</span>'
      + (opts && opts.showUnitPrice && opts.unitPriceText ? '<em class="unit-price-chip">' + esc(opts.unitPriceText) + '</em>' : '')
      + '</span>'
      + '<div class="card-actions">'
      + '<span class="muted small-meta">' + (count ? count + ' 次' + (average ? ' · ' + average + '分' : '') : '未品鉴') + '</span>'
      + (!pkMode ? '<button type="button" class="mini-pill primary" data-act="record-product" data-id="' + esc(item.id) + '">记一次</button>' : '')
      + '</div></div></div></article>';
  }

  // ---------- 轻量确认弹窗 ----------
  function confirmSheet(opts) {
    const root = document.getElementById('modal-root');
    if (!root) {
      if (window.confirm((opts.title ? opts.title + '\n' : '') + (opts.message || ''))) opts.onConfirm();
      return;
    }
    modalConfirmHandler = opts.onConfirm || null;
    showModal(
      '<div class="modal-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<h3>' + esc(opts.title || '确认操作') + '</h3>'
      + '<p>' + esc(opts.message || '') + '</p>'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost" data-act="modal-cancel">取消</button>'
      + '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-act="modal-confirm">' + esc(opts.confirmLabel || '确定') + '</button>'
      + '</div></div>'
    );
  }

  function posterSheet(opts) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    modalConfirmHandler = opts.onShare || null;
    const activeTheme = opts.theme || (store.isDarkResolved() ? 'dark' : 'light');
    const canStyle = opts.posterKind === 'record' || opts.posterKind === 'product' || Boolean(opts.recordId);
    const styleSwitch = canStyle
      ? '<div class="seg-group poster-compact-seg" role="group" aria-label="海报版式">'
        + '<button type="button" class="seg-btn' + (opts.style !== 'polaroid' ? ' active' : '') + '" data-act="poster-style" data-style="magazine" data-id="' + esc(opts.recordId || '') + '">杂志</button>'
        + '<button type="button" class="seg-btn' + (opts.style === 'polaroid' ? ' active' : '') + '" data-act="poster-style" data-style="polaroid" data-id="' + esc(opts.recordId || '') + '">拍立得</button>'
        + '</div>'
      : '';
    const themeSwitch = opts.posterKind
      ? '<div class="seg-group poster-compact-seg" role="group" aria-label="海报明暗">'
        + '<button type="button" class="seg-btn' + (activeTheme === 'light' ? ' active' : '') + '" data-act="poster-theme" data-theme="light">浅色</button>'
        + '<button type="button" class="seg-btn' + (activeTheme === 'dark' ? ' active' : '') + '" data-act="poster-theme" data-theme="dark">深色</button>'
        + '</div>'
      : '';
    const controls = (styleSwitch || themeSwitch)
      ? '<div class="poster-controls-row">' + styleSwitch + themeSwitch + '</div>'
      : '';
    showModal(
      '<div class="modal-sheet poster-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<h3>' + esc(opts.title || '海报预览') + '</h3>'
      + controls
      + '<img class="poster-preview-img" src="' + opts.dataUrl + '" alt="品鉴海报预览">'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost" data-act="modal-cancel">关闭</button>'
      + '<button type="button" class="btn btn-primary" data-act="modal-confirm">' + esc(opts.confirmLabel || '保存 / 分享') + '</button>'
      + '</div></div>'
    );
  }

  function quickSearchSheet() {
    showModal(
      '<div class="modal-sheet qs-sheet" role="dialog" aria-modal="true" aria-label="全局搜索">'
      + '<div class="sheet-handle"></div>'
      + '<h3>全局速搜</h3>'
      + '<input id="qs-input" class="search qs-search-input" type="search" enterkeyhint="search" placeholder="搜产品、品牌、配料、风味词或想尝…" autocomplete="off">'
      + '<div id="qs-results" class="qs-results"><p class="hint">输入关键词即可同时检索图鉴、品鉴记录与想尝清单。</p></div>'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost full" data-act="modal-cancel">关闭</button>'
      + '</div></div>'
    );
    const inp = document.getElementById('qs-input');
    if (inp) setTimeout(function () { inp.focus(); }, 60);
  }

  function openOriginSheet(items, activeOrigin) {
    const rows = [
      '<button type="button" class="origin-sheet-row' + (!activeOrigin ? ' active' : '') + '" data-act="library-origin" data-origin="" data-close-modal="1">'
      + '<span>全部产地</span><span class="origin-sheet-check">' + (!activeOrigin ? '✓' : '') + '</span></button>'
    ].concat((items || []).map(function (entry) {
      const on = entry.origin === activeOrigin;
      return '<button type="button" class="origin-sheet-row' + (on ? ' active' : '') + '" data-act="library-origin" data-origin="' + esc(entry.origin) + '" data-close-modal="1">'
        + '<span>' + esc(entry.origin) + '</span>'
        + '<span class="origin-sheet-meta">' + entry.count + ' 款' + (on ? ' · ✓' : '') + '</span></button>';
    }));
    showModal(
      '<div class="modal-sheet origin-sheet" role="dialog" aria-modal="true" aria-label="按产地筛选">'
      + '<div class="sheet-handle"></div>'
      + '<h3>按产地筛选</h3>'
      + '<div class="origin-sheet-list">' + rows.join('') + '</div>'
      + '<button type="button" class="btn btn-ghost full" data-act="modal-cancel">关闭</button>'
      + '</div>'
    );
  }

  function openProductStyleSheet(item) {
    if (!item) return;
    const color = store.productColor(item);
    const ct = TJ.colorTheme(color, '#8A5A3C');
    showModal(
      '<div class="modal-sheet style-sheet" role="dialog" aria-modal="true" aria-label="封面与配色">'
      + '<div class="sheet-handle"></div>'
      + '<h3>封面与配色</h3>'
      + '<div class="style-sheet-preview" style="background:' + esc(ct.gradient) + ';color:' + esc(ct.ink) + '">'
      + '<div class="style-sheet-bands"><i style="background:' + esc(ct.stopA) + '"></i><i style="background:' + esc(ct.base) + '"></i><i style="background:' + esc(ct.stopB) + '"></i></div>'
      + '<span>' + esc(ct.base.toUpperCase()) + ' · ' + esc(item.coverPhotoId ? '已设封面图' : '默认主色卡片') + '</span>'
      + '</div>'
      + '<div class="style-sheet-actions">'
      + '<button type="button" class="btn btn-primary full" data-act="upload-product-cover" data-id="' + esc(item.id) + '" data-close-modal="1">' + (item.coverPhotoId ? '更换封面 / 抠图贴纸' : '上传封面 / 抠图贴纸') + '</button>'
      + '<button type="button" class="btn btn-ghost full" data-act="edit-product-color" data-id="' + esc(item.id) + '">调整卡片主色（色板）</button>'
      + (item.coverPhotoId
        ? '<button type="button" class="btn btn-ghost danger full" data-act="clear-product-cover" data-id="' + esc(item.id) + '" data-close-modal="1">移除封面图</button>'
        : '')
      + '</div>'
      + '<button type="button" class="btn btn-ghost full" data-act="modal-cancel" style="margin-top:8px">关闭</button>'
      + '</div>'
    );
  }

  function openAgentConsoleSheet() {
    const mode = TJ.agent ? TJ.agent.getMode() : 'read';
    const label = TJ.agent ? TJ.agent.modeLabel(mode) : '仅只读';
    showModal(
      '<div class="modal-sheet agent-sheet" role="dialog" aria-modal="true" aria-label="AI 指令工作台">'
      + '<div class="sheet-handle"></div>'
      + '<h3>AI 指令工作台</h3>'
      + '<p class="hint">当前权限：<b>' + esc(label) + '</b>。粘贴 AI 返回的 JSON 数组或包含 ```json 的回复，全部校验通过后才可确认执行（写前仅自动留文字快照，删除照片不可通过快照恢复）。</p>'
      + '<textarea id="agent-ops-input" data-agent-id="agent-ops-input" class="agent-console-textarea" placeholder=\'[{"op":"addProduct","data":{"name":"示例咖啡","categoryId":"coffee","origin":"云南","price":48}}]\'></textarea>'
      + '<div id="agent-ops-preview" class="agent-preview-list" aria-live="polite"></div>'
      + '<div class="action-grid" style="margin-top:10px">'
      + '<button type="button" class="btn btn-ghost" data-act="agent-preview-ops" data-agent-id="agent-preview-btn">预览变更</button>'
      + '<button type="button" id="agent-apply-btn" class="btn btn-primary" data-act="agent-apply-ops" data-agent-id="agent-apply-btn" disabled>确认执行</button>'
      + '</div>'
      + '<button type="button" class="btn btn-ghost full" data-act="modal-cancel" style="margin-top:8px">关闭</button>'
      + '</div>'
    );
  }

  function closeModal() {
    if (window.TJ_STOP_SCANNER) window.TJ_STOP_SCANNER();
    if (window.TJ_RELEASE_COVER_STUDIO) window.TJ_RELEASE_COVER_STUDIO();
    const root = document.getElementById('modal-root');
    if (!root || !root.classList.contains('show')) return;
    clearTimeout(modalCloseTimer);
    const restoreEl = modalLastTrigger || modalPendingRestore;
    modalLastTrigger = null;
    modalPendingRestore = restoreEl;
    root.classList.remove('is-open');
    root.classList.add('is-closing');
    root.setAttribute('aria-hidden', 'true');
    setBackgroundInert(false);
    modalConfirmHandler = null;
    activeSelectEl = null;
    modalCloseTimer = setTimeout(function () {
      const targetFocus = modalPendingRestore;
      modalPendingRestore = null;
      root.classList.remove('show', 'is-open', 'is-closing');
      root.innerHTML = '';
      if (targetFocus && targetFocus.isConnected && typeof targetFocus.focus === 'function') {
        try { targetFocus.focus({ preventScroll: true }); } catch (err) { try { targetFocus.focus(); } catch (e2) {} }
      }
    }, 240);
  }

  function runModalConfirm() {
    const handler = modalConfirmHandler;
    closeModal();
    if (typeof handler === 'function') handler();
  }

  function pickSelectSheetOption(idx) {
    const sel = activeSelectEl;
    closeModal();
    if (!sel || !sel.options[idx]) return;
    if (sel.selectedIndex !== idx) {
      sel.selectedIndex = idx;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function animateCounters(root) {
    if (!root || typeof requestAnimationFrame !== 'function') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nodes = root.querySelectorAll('.hub-metrics strong, .spend-summary strong');
    if (!nodes.length) return;
    const DURATION = 380;
    nodes.forEach(function (el) {
      const raw = String(el.textContent || '').trim();
      const match = raw.match(/^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/);
      if (!match) return;
      const prefix = match[1];
      const numStr = match[2];
      const suffix = match[3];
      const target = Number(numStr);
      if (!Number.isFinite(target) || target === 0) return;
      const dotIdx = numStr.indexOf('.');
      const decimals = dotIdx >= 0 ? (numStr.length - dotIdx - 1) : 0;
      const token = Math.random().toString(36).slice(2, 10);
      let startAt = null;
      el.dataset.countToken = token;
      // 用单节点 rAF 缓动递增替代 40 个带 mask-image 的 DOM 滚轮，首帧起算避免时钟源偏差与卡顿
      const tick = function (now) {
        if (!el.isConnected || el.dataset.countToken !== token) return;
        const ts = typeof now === 'number' ? now : Date.now();
        if (startAt === null) startAt = ts;
        const elapsed = Math.max(0, ts - startAt);
        const t = Math.min(1, elapsed / DURATION);
        const eased = 1 - Math.pow(1 - t, 4);
        if (t >= 1) {
          el.textContent = raw;
          delete el.dataset.countToken;
          return;
        }
        const cur = target * eased;
        el.textContent = prefix + (decimals > 0 ? cur.toFixed(decimals) : String(Math.round(cur))) + suffix;
        requestAnimationFrame(tick);
      };
      el.textContent = prefix + (decimals > 0 ? (0).toFixed(decimals) : '0') + suffix;
      requestAnimationFrame(tick);
    });
  }

  function tickNumberEl(el, nextText) {
    if (!el) return;
    el.textContent = nextText;
    el.classList.remove('is-num-tick');
    void el.offsetWidth;
    el.classList.add('is-num-tick');
  }

  function loadingInline(text) {
    return '<div class="loading-row">'
      + '<span class="dot-loader" aria-hidden="true"><i></i><i></i><i></i></span>'
      + '<span>' + esc(text || '加载中…') + '</span></div>';
  }

  function burst(opts) {
    if (typeof document === 'undefined' || !document.body) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o = opts || {};
    const count = Math.max(6, Math.min(32, Number(o.count || 18)));
    const x = Number.isFinite(o.x) ? o.x : Math.round((window.innerWidth || 390) * 0.5);
    const y = Number.isFinite(o.y) ? o.y : Math.round((window.innerHeight || 780) * 0.42);
    const spread = Number(o.spread || 120);
    const palette = ['#c64a2e', '#e07d5a', '#d99f4c', '#568164', '#8a5a3c', '#f7e6ce'];
    const host = document.createElement('div');
    host.className = 'burst-layer';
    host.setAttribute('aria-hidden', 'true');
    host.style.left = x + 'px';
    host.style.top = y + 'px';
    for (let i = 0; i < count; i += 1) {
      const p = document.createElement('i');
      const angle = (Math.PI * 2 * i / count) + (Math.random() - 0.5) * 0.45;
      const dist = spread * (0.42 + Math.random() * 0.72);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - (spread * 0.28);
      const rot = Math.round((Math.random() - 0.5) * 520);
      const size = (4.5 + Math.random() * 4.5).toFixed(1);
      const dur = Math.round(580 + Math.random() * 340);
      p.className = 'burst-piece' + (i % 3 === 0 ? ' is-dot' : '');
      p.style.backgroundColor = palette[i % palette.length];
      p.style.width = size + 'px';
      p.style.height = (i % 3 === 0 ? size : (Number(size) * 0.58).toFixed(1)) + 'px';
      p.style.setProperty('--dx', dx.toFixed(1) + 'px');
      p.style.setProperty('--dy', dy.toFixed(1) + 'px');
      p.style.setProperty('--rot', rot + 'deg');
      p.style.setProperty('--dur', dur + 'ms');
      p.style.setProperty('--delay', Math.round(Math.random() * 80) + 'ms');
      host.appendChild(p);
    }
    document.body.appendChild(host);
    setTimeout(function () {
      if (host.parentNode) host.parentNode.removeChild(host);
    }, 1100);
  }

  function openCoverStudioSheet(opts) {
    const o = opts || {};
    const ct = TJ.colorTheme(o.color || '#8A5A3C', '#8A5A3C');
    const mode = o.mode || (o.preCut ? 'border' : 'cutout');
    const tol = Number(o.tolerance !== undefined ? o.tolerance : 34);
    const border = Number(o.borderPx !== undefined ? o.borderPx : 10);
    const hint = o.preCut
      ? '已识别透明底，跳过抠图并包上白边。'
      : '复杂图推荐在手机相册（如 ColorOS）长按提取主体存 PNG 后导入，会自动加白边。';
    const previewStyle = mode === 'photo'
      ? 'background-color:' + esc(ct.base)
      : 'background:' + esc(ct.gradient);
    showModal(
      '<div class="modal-sheet cover-studio-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="color-sheet-head">'
      + '<h3>贴纸封面预览</h3>'
      + '<div class="studio-head-right">'
      + '<span class="upload-count" id="cover-studio-badge">' + (o.preCut ? '透明底图' : '离线抠图') + '</span>'
      + '<button type="button" class="mini-pill" id="cover-crop-toggle" data-act="cover-crop-toggle">框选裁剪</button>'
      + '</div>'
      + '</div>'
      + '<div id="cover-preview-pane">'
      + '<div class="studio-preview-wrap">'
      + '<div id="cover-studio-card" class="studio-bag-preview' + (mode === 'photo' ? ' is-photo' : ' is-sticker') + '" style="' + previewStyle + '">'
      + '<img id="cover-studio-img" src="' + (o.previewUrl || '') + '" alt="封面预览">'
      + '</div>'
      + '</div>'
      + (Array.isArray(o.paletteOptions) && o.paletteOptions.length
        ? '<div class="studio-palette-bar" id="cover-palette-bar">'
          + o.paletteOptions.map(function (opt) {
            const pct = TJ.colorTheme(opt.hex, '#7C5338');
            const active = String(opt.hex).toUpperCase() === String(o.color || '').toUpperCase();
            return '<button type="button" class="studio-pal-chip' + (active ? ' active' : '') + '" data-act="cover-pick-color" data-color="' + esc(opt.hex) + '">'
              + '<i style="background:' + esc(pct.gradient) + '"></i>'
              + '<span>' + esc(opt.role) + ' · ' + esc(opt.name) + '</span>'
              + '</button>';
          }).join('')
          + '<button type="button" class="studio-pal-chip studio-more-pal-btn" data-act="cover-toggle-palette">更多色 ▾</button>'
          + '</div>'
          + '<div class="studio-custom-palette is-hidden" id="cover-custom-palette">'
          + (TJ.EDITORIAL_PALETTE || []).map(function (p) {
            const pct = TJ.colorTheme(p.hex, '#7C5338');
            const active = String(p.hex).toUpperCase() === String(o.color || '').toUpperCase();
            return '<button type="button" class="studio-pal-dot' + (active ? ' active' : '') + '" data-act="cover-pick-color" data-color="' + esc(p.hex) + '" title="' + esc(p.name) + '" aria-label="' + esc(p.name) + '" style="background:' + esc(pct.gradient) + '"></button>';
          }).join('')
          + '</div>'
        : '')
      + '<div class="seg-group studio-mode-seg" role="radiogroup" aria-label="封面模式">'
      + '<button type="button" class="seg-btn' + (mode === 'cutout' ? ' active' : '') + '" data-act="cover-mode" data-value="cutout">自动抠图</button>'
      + '<button type="button" class="seg-btn' + (mode === 'border' ? ' active' : '') + '" data-act="cover-mode" data-value="border">仅加白边</button>'
      + '<button type="button" class="seg-btn' + (mode === 'photo' ? ' active' : '') + '" data-act="cover-mode" data-value="photo">原图铺满</button>'
      + '</div>'
      + '<div id="cover-tol-wrap" class="studio-slider-row' + (mode === 'cutout' ? '' : ' is-hidden') + '">'
      + '<div class="studio-slider-head"><span>抠图容差</span><b id="cover-tol-val">' + tol + '</b></div>'
      + '<input type="range" id="cover-tol-range" class="studio-range" min="8" max="88" step="1" value="' + tol + '">'
      + '</div>'
      + '<div id="cover-border-wrap" class="studio-slider-row' + (mode === 'photo' ? ' is-hidden' : '') + '">'
      + '<div class="studio-slider-head"><span>白边粗细</span><b id="cover-border-val">' + border + ' px</b></div>'
      + '<input type="range" id="cover-border-range" class="studio-range" min="0" max="20" step="1" value="' + border + '">'
      + '</div>'
      + '<p class="hint studio-hint" id="cover-studio-hint">' + esc(hint) + '</p>'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost" data-act="modal-cancel">取消</button>'
      + '<button type="button" class="btn btn-primary" data-act="cover-studio-save">设为封面</button>'
      + '</div>'
      + '</div>'
      + '<div id="cover-crop-pane" class="is-hidden">'
      + '<p class="hint studio-crop-tip">拖动框选商品主体，避开推广文字与角标</p>'
      + '<div class="studio-crop-wrap">'
      + '<div class="studio-crop-stage" id="cover-crop-stage">'
      + '<img id="cover-crop-img" src="' + (o.fullUrl || o.previewUrl || '') + '" alt="原图裁剪" draggable="false">'
      + '<div class="studio-crop-box" id="cover-crop-box">'
      + '<span class="crop-handle is-nw" data-handle="nw"></span>'
      + '<span class="crop-handle is-ne" data-handle="ne"></span>'
      + '<span class="crop-handle is-sw" data-handle="sw"></span>'
      + '<span class="crop-handle is-se" data-handle="se"></span>'
      + '</div>'
      + '</div>'
      + '</div>'
      + '<div class="modal-actions">'
      + '<button type="button" class="btn btn-ghost" data-act="cover-crop-reset">重置整图</button>'
      + '<button type="button" class="btn btn-primary" data-act="cover-crop-apply">应用裁剪</button>'
      + '</div>'
      + '</div>'
      + '</div>'
    );
  }

  function openBarcodeSheet() {
    const canCam = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && ('BarcodeDetector' in window));
    showModal(
      '<div class="modal-sheet barcode-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="color-sheet-head"><h3>条码查重 / 快速建档</h3>'
      + '<button type="button" class="link-btn" data-act="close-barcode">关闭</button></div>'
      + (canCam
        ? '<div class="barcode-video-wrap" id="barcode-video-wrap">'
          + '<video id="barcode-video" autoplay playsinline muted></video>'
          + '<div class="barcode-scan-line"></div></div>'
        : '<p class="hint">当前环境不支持实时摄像头识别，可直接输入包装背面的条形码数字查询。</p>')
      + '<div class="barcode-input-row">'
      + '<input id="barcode-manual-input" type="text" inputmode="numeric" placeholder="输入 8–13 位条形码数字">'
      + '<button type="button" class="btn btn-primary btn-small" data-act="lookup-barcode">查询</button>'
      + '</div>'
      + '<div id="barcode-result-box" class="barcode-result-card is-hidden"></div>'
      + '<p class="hint">优先查本地产品库（已录过直接跳「再记一次」）；未收录时将联网查询 Open Food Facts 公开食品库。</p>'
      + '</div>'
    );
  }

  function openFootprintDaySheet(dateKey, dayRecords) {
    const rows = (dayRecords || []).map(function (rec) {
      const prod = store.product(rec.productId);
      const snippet = rec.feel ? rec.feel.replace(/\s+/g, ' ').slice(0, 28) : '';
      return '<button type="button" class="day-rec-row" data-act="open-footprint-record" data-id="' + esc(rec.id) + '">'
        + '<div class="day-rec-main"><b>' + esc(store.productTitle(prod)) + '</b>'
        + '<span>' + esc(TJ.formatDateTime(rec.at).slice(11, 16)) + (snippet ? ' · ' + esc(snippet) : '') + '</span></div>'
        + '<strong class="price">' + esc(rec.score || '-') + ' <small>/10</small></strong>'
        + '</button>';
    }).join('');
    showModal(
      '<div class="modal-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="select-sheet-head"><h3>' + esc(dateKey) + ' · ' + dayRecords.length + ' 条记录</h3>'
      + '<button type="button" class="link-btn" data-act="modal-cancel">关闭</button></div>'
      + '<div class="day-rec-list">' + (rows || '<p class="hint">这一天没有记录。</p>') + '</div>'
      + '</div>'
    );
  }

  function openDrawSheet(mode, count, pick) {
    const filters = [['all', '全部'], ['stock', '家里有货'], ['untasted', '未品鉴'], ['fav', '高分回购']];
    let cardHtml = '<div class="empty-inline bare">这个条件下暂时没有可选产品，换个条件试试。</div>';
    if (pick) {
      const color = store.productColor(pick);
      const ct = TJ.colorTheme(color, '#7C5338');
      const avg = store.averageScore(pick.id);
      const st = store.pantryStatusOf(pick);
      const meta = [
        store.categoryName(pick.categoryId),
        avg ? avg + ' 分' : '未品鉴',
        st && st.stockCount !== null && st.stockCount > 0 ? ('库存 ' + st.stockCount + ' 份') : ''
      ].filter(Boolean).join(' · ');
      cardHtml = '<div class="draw-card-preview is-flip" style="background:' + esc(ct.gradient) + ';color:' + esc(ct.ink) + '">'
        + '<small>' + esc(pick.brand || store.categoryName(pick.categoryId)) + '</small>'
        + '<b>' + esc(pick.name) + '</b>'
        + '<span>' + esc(meta) + '</span>'
        + '</div>';
    }
    showModal(
      '<div class="modal-sheet draw-sheet" role="dialog" aria-modal="true">'
      + '<div class="sheet-handle"></div>'
      + '<div class="select-sheet-head"><h3>今天喝 / 吃什么</h3>'
      + '<span class="muted small-meta">' + count + ' 款候选</span></div>'
      + '<div class="draw-filter-bar">'
      + filters.map(function (f) {
        return '<button type="button" class="mini-pill' + (mode === f[0] ? ' active-dark' : '') + '" data-act="draw-filter" data-mode="' + f[0] + '">' + f[1] + '</button>';
      }).join('')
      + '</div>'
      + cardHtml
      + (pick
        ? '<div class="action-grid">'
          + '<button type="button" class="btn btn-ghost" data-act="draw-reroll" data-mode="' + esc(mode) + '">再抽一次</button>'
          + '<button type="button" class="btn btn-primary" data-act="draw-record" data-id="' + esc(pick.id) + '">就它了 · 记一笔</button>'
          + '</div>'
          + '<button type="button" class="link-btn full-center-link" data-act="draw-open-product" data-id="' + esc(pick.id) + '">先看产品档案 ›</button>'
        : '<div class="modal-actions"><button type="button" class="btn btn-ghost" data-act="modal-cancel">关闭</button></div>')
      + '</div>'
    );
  }

  TJ.ui = {
    navIcon: navIcon,
    syncSegThumbs: syncSegThumbs,
    openCoverStudioSheet: openCoverStudioSheet,
    openBarcodeSheet: openBarcodeSheet,
    openFootprintDaySheet: openFootprintDaySheet,
    openDrawSheet: openDrawSheet,
    animateCounters: animateCounters,
    tickNumberEl: tickNumberEl,
    loadingInline: loadingInline,
    burst: burst,
    coverIcon: coverIcon,
    sensoryAxesFor: sensoryAxesFor,
    flavorRadarSvg: flavorRadarSvg,
    backButton: backButton,
    header: header,
    badge: badge,
    categoryOptions: categoryOptions,
    categoryChips: categoryChips,
    fieldInput: fieldInput,
    collectFields: collectFields,
    scorePicker: scorePicker,
    repurchasePicker: repurchasePicker,
    colorSwatches: colorSwatches,
    openColorSheet: openColorSheet,
    openOriginSheet: openOriginSheet,
    openProductStyleSheet: openProductStyleSheet,
    openAgentConsoleSheet: openAgentConsoleSheet,
    applyColorSheetValue: applyColorSheetValue,
    hslToHex: hslToHex,
    openSelectSheet: openSelectSheet,
    enhanceSelects: enhanceSelects,
    pickSelectSheetOption: pickSelectSheetOption,
    spec: spec,
    progress: progress,
    emptyCard: emptyCard,
    recordRow: recordRow,
    wishRow: wishRow,
    productCard: productCard,
    confirmSheet: confirmSheet,
    posterSheet: posterSheet,
    quickSearchSheet: quickSearchSheet,
    closeModal: closeModal,
    runModalConfirm: runModalConfirm
  };
})(window.TJ);
