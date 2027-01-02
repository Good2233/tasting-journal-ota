/* 品鉴手记 — 大图预览器（共享缩略图飞入飞出、双击弹簧缩放、速度甩动关闭、邻图预加载、缺图索引回滚） */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  const lightbox = {
    ids: [],
    index: 0,
    urls: Object.create(null),
    originEl: null,
    originPhotoId: '',
    scale: 1,
    panX: 0,
    panY: 0,
    lastTapAt: 0,
    closing: false,
    closeTimer: null,
    loadSeq: 0
  };

  function reducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function resetZoom(immediate) {
    lightbox.scale = 1;
    lightbox.panX = 0;
    lightbox.panY = 0;
    const img = document.getElementById('photo-viewer-img');
    if (!img) return;
    if (immediate) img.style.transition = 'none';
    img.style.transformOrigin = 'center center';
    img.style.transform = 'translate3d(0, 0, 0) scale(1)';
    if (immediate) {
      void img.offsetWidth;
      img.style.transition = '';
    }
  }

  function computeRectDelta(fromRect, targetRect) {
    const fcX = fromRect.left + fromRect.width / 2;
    const fcY = fromRect.top + fromRect.height / 2;
    const tcX = targetRect.left + targetRect.width / 2;
    const tcY = targetRect.top + targetRect.height / 2;
    const scaleX = fromRect.width / Math.max(1, targetRect.width);
    const scaleY = fromRect.height / Math.max(1, targetRect.height);
    const s = Math.max(0.08, Math.min(1, Math.max(scaleX, scaleY)));
    return { dx: fcX - tcX, dy: fcY - tcY, scale: s };
  }

  function syncControls() {
    const counter = document.getElementById('photo-viewer-counter');
    const prev = document.getElementById('photo-viewer-prev');
    const next = document.getElementById('photo-viewer-next');
    const total = lightbox.ids.length;
    const multi = total > 1;
    if (counter) {
      counter.textContent = multi ? ((lightbox.index + 1) + ' / ' + total) : '';
      counter.classList.toggle('is-hidden', !multi);
    }
    if (prev) {
      prev.classList.toggle('is-hidden', !multi);
      prev.disabled = lightbox.index <= 0;
    }
    if (next) {
      next.classList.toggle('is-hidden', !multi);
      next.disabled = lightbox.index >= total - 1;
    }
  }

  function preloadNeighbors(idx) {
    [idx - 1, idx + 1].forEach(function (n) {
      if (n < 0 || n >= lightbox.ids.length) return;
      const pid = lightbox.ids[n];
      if (!pid || lightbox.urls[pid]) return;
      store.photoGet(pid).then(function (url) {
        if (url && lightbox.ids.indexOf(pid) >= 0) lightbox.urls[pid] = url;
      });
    });
  }

  function applyImage(url, direction) {
    const img = document.getElementById('photo-viewer-img');
    if (!img) return;
    lightbox.scale = 1;
    lightbox.panX = 0;
    lightbox.panY = 0;
    img.style.transformOrigin = 'center center';
    if (direction) {
      img.style.transition = 'none';
      img.style.opacity = '0.35';
      img.style.transform = 'translate3d(' + (direction > 0 ? 36 : -36) + 'px, 0, 0) scale(0.96)';
      img.src = url;
      void img.offsetWidth;
      img.style.transition = '';
      img.style.opacity = '1';
      img.style.transform = 'translate3d(0, 0, 0) scale(1)';
    } else {
      img.style.opacity = '1';
      img.style.transform = 'translate3d(0, 0, 0) scale(1)';
      img.src = url;
    }
  }

  function resetImagePosition() {
    const img = document.getElementById('photo-viewer-img');
    const viewer = document.getElementById('photo-viewer');
    if (viewer) viewer.style.backgroundColor = '';
    if (!img) return;
    img.style.transition = '';
    img.style.opacity = '1';
    img.style.transform = 'translate3d(' + lightbox.panX + 'px, ' + lightbox.panY + 'px, 0) scale(' + lightbox.scale + ')';
  }

  function open(clickedEl) {
    const targetId = clickedEl && clickedEl.dataset ? (clickedEl.dataset.photoId || '') : '';
    if (!targetId) return;
    const list = clickedEl.closest ? clickedEl.closest('.photo-list') : null;
    const nodes = list
      ? Array.prototype.slice.call(list.querySelectorAll('[data-act="view-photo"][data-photo-id]'))
      : [clickedEl];
    const ids = nodes.map(function (n) { return n.getAttribute('data-photo-id'); }).filter(Boolean);
    const startIdx = Math.max(0, ids.indexOf(targetId));
    const viewer = document.getElementById('photo-viewer');
    const img = document.getElementById('photo-viewer-img');
    if (!viewer) return;
    const thumbRect = clickedEl.getBoundingClientRect ? clickedEl.getBoundingClientRect() : null;
    const seq = (lightbox.loadSeq += 1);
    store.photoGet(ids[startIdx]).then(function (url) {
      if (seq !== lightbox.loadSeq) return;
      if (!url) return TJ.toast('照片不存在或已被清理');
      clearTimeout(lightbox.closeTimer);
      lightbox.closeTimer = null;
      lightbox.closing = false;
      lightbox.ids = ids;
      lightbox.index = startIdx;
      lightbox.urls = Object.create(null);
      lightbox.urls[ids[startIdx]] = url;
      lightbox.originEl = clickedEl;
      lightbox.originPhotoId = ids[startIdx];
      lightbox.scale = 1;
      lightbox.panX = 0;
      lightbox.panY = 0;
      viewer.style.backgroundColor = '';
      viewer.classList.remove('is-closing');
      applyImage(url, 0);
      syncControls();
      viewer.classList.add('show');
      viewer.setAttribute('aria-hidden', 'false');
      if (document.body) document.body.classList.add('has-modal');
      if (img && thumbRect && thumbRect.width > 12 && !reducedMotion()) {
        viewer.style.transition = 'none';
        viewer.style.backgroundColor = 'rgba(16, 14, 12, 0)';
        const destRect = img.getBoundingClientRect();
        const d = computeRectDelta(thumbRect, destRect);
        img.style.transition = 'none';
        img.style.opacity = '0.6';
        img.style.transform = 'translate3d(' + d.dx.toFixed(1) + 'px, ' + d.dy.toFixed(1) + 'px, 0) scale(' + d.scale.toFixed(3) + ')';
        void img.offsetWidth;
        const go = function () {
          viewer.style.transition = 'background-color 0.28s var(--ease-out)';
          viewer.style.backgroundColor = '';
          img.style.transition = 'transform 0.4s var(--spring-smooth), opacity 0.22s var(--ease-out)';
          img.style.opacity = '1';
          img.style.transform = 'translate3d(0, 0, 0) scale(1)';
          setTimeout(function () {
            if (img && !lightbox.closing) img.style.transition = '';
            if (viewer && !lightbox.closing) viewer.style.transition = '';
          }, 420);
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
        else go();
      }
      preloadNeighbors(startIdx);
    }).catch(function () {
      if (seq === lightbox.loadSeq) TJ.toast('照片加载失败');
    });
  }

  function step(delta) {
    const viewer = document.getElementById('photo-viewer');
    if (!viewer || !viewer.classList.contains('show')) return;
    const prevIdx = lightbox.index;
    const nextIdx = prevIdx + delta;
    if (nextIdx < 0 || nextIdx >= lightbox.ids.length) {
      resetImagePosition();
      return;
    }
    const pid = lightbox.ids[nextIdx];
    const cached = lightbox.urls[pid];
    if (cached) {
      lightbox.index = nextIdx;
      syncControls();
      applyImage(cached, delta);
      preloadNeighbors(nextIdx);
      return;
    }
    const seq = (lightbox.loadSeq += 1);
    store.photoGet(pid).then(function (url) {
      if (seq !== lightbox.loadSeq || !viewer.classList.contains('show')) return;
      if (!url) {
        // 缺图时不推进页码并复原画面位置，避免图文错位
        lightbox.index = prevIdx;
        syncControls();
        resetImagePosition();
        TJ.toast('该照片不存在或已被清理');
        return;
      }
      lightbox.index = nextIdx;
      lightbox.urls[pid] = url;
      syncControls();
      applyImage(url, delta);
      preloadNeighbors(nextIdx);
    }).catch(function () {
      if (seq !== lightbox.loadSeq || !viewer.classList.contains('show')) return;
      lightbox.index = prevIdx;
      syncControls();
      resetImagePosition();
      TJ.toast('照片加载失败');
    });
  }

  function finalizeClose() {
    clearTimeout(lightbox.closeTimer);
    lightbox.closeTimer = null;
    const viewer = document.getElementById('photo-viewer');
    const img = document.getElementById('photo-viewer-img');
    if (viewer) {
      viewer.classList.remove('show', 'is-closing');
      viewer.setAttribute('aria-hidden', 'true');
      viewer.style.transition = '';
      viewer.style.backgroundColor = '';
    }
    if (document.body) {
      const modal = document.getElementById('modal-root');
      if (!modal || !modal.classList.contains('show')) document.body.classList.remove('has-modal');
    }
    if (img) {
      img.style.transition = '';
      img.style.opacity = '';
      img.style.transform = '';
      img.style.transformOrigin = 'center center';
    }
    lightbox.ids = [];
    lightbox.index = 0;
    lightbox.urls = Object.create(null);
    lightbox.originEl = null;
    lightbox.originPhotoId = '';
    lightbox.scale = 1;
    lightbox.panX = 0;
    lightbox.panY = 0;
    lightbox.closing = false;
  }

  function close() {
    const viewer = document.getElementById('photo-viewer');
    const img = document.getElementById('photo-viewer-img');
    if (!viewer || !viewer.classList.contains('show') || lightbox.closing) return;
    lightbox.closing = true;
    lightbox.loadSeq += 1;
    clearTimeout(lightbox.closeTimer);
    viewer.classList.add('is-closing');
    const curPid = lightbox.ids[lightbox.index] || '';
    let matchOrigin = lightbox.originEl;
    if (curPid) {
      const candidates = document.querySelectorAll('[data-act="view-photo"][data-photo-id]');
      for (let i = 0; i < candidates.length; i += 1) {
        if (candidates[i].getAttribute('data-photo-id') === curPid) {
          matchOrigin = candidates[i];
          break;
        }
      }
    }
    if (img && matchOrigin && matchOrigin.isConnected && !reducedMotion()) {
      const toRect = matchOrigin.getBoundingClientRect();
      const curRect = img.getBoundingClientRect();
      if (toRect.width > 12 && toRect.bottom > 0 && toRect.top < window.innerHeight && curRect.width > 20) {
        const d = computeRectDelta(toRect, curRect);
        viewer.style.transition = 'background-color 0.24s var(--ease-out)';
        viewer.style.backgroundColor = 'rgba(16, 14, 12, 0)';
        img.style.transition = 'transform 0.26s var(--ease-drawer), opacity 0.22s var(--ease-out)';
        img.style.opacity = '0.25';
        img.style.transform = 'translate3d(' + d.dx.toFixed(1) + 'px, ' + d.dy.toFixed(1) + 'px, 0) scale(' + d.scale.toFixed(3) + ')';
        lightbox.closeTimer = setTimeout(finalizeClose, 260);
        return;
      }
    }
    if (reducedMotion()) {
      finalizeClose();
      return;
    }
    if (img) {
      img.style.transition = 'transform 0.18s var(--ease-out), opacity 0.18s var(--ease-out)';
      img.style.opacity = '0';
      img.style.transform = 'translate3d(0, 0, 0) scale(0.96)';
    }
    lightbox.closeTimer = setTimeout(finalizeClose, 190);
  }

  function isOpen() {
    const viewer = document.getElementById('photo-viewer');
    return Boolean(viewer && viewer.classList.contains('show'));
  }

  function toggleDoubleTapZoom(clientX, clientY) {
    const img = document.getElementById('photo-viewer-img');
    if (!img) return;
    if (lightbox.scale > 1.1) {
      resetZoom(false);
      if (TJ.haptic) TJ.haptic(6);
      return;
    }
    const rect = img.getBoundingClientRect();
    const ox = Math.max(0, Math.min(100, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const oy = Math.max(0, Math.min(100, ((clientY - rect.top) / Math.max(1, rect.height)) * 100));
    lightbox.scale = 2.2;
    lightbox.panX = 0;
    lightbox.panY = 0;
    img.style.transformOrigin = ox.toFixed(1) + '% ' + oy.toFixed(1) + '%';
    img.style.transition = 'transform 0.34s var(--spring-smooth)';
    img.style.transform = 'translate3d(0, 0, 0) scale(2.2)';
    if (TJ.haptic) TJ.haptic(8);
  }

  function bindSwipe() {
    const stage = document.getElementById('photo-viewer-stage');
    const viewer = document.getElementById('photo-viewer');
    const img = document.getElementById('photo-viewer-img');
    if (!stage || !img || !viewer) return;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    let vx = 0;
    let vy = 0;
    let dx = 0;
    let dy = 0;
    let axis = '';
    let dragging = false;
    let pinching = false;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let basePanX = 0;
    let basePanY = 0;

    function touchDist(t1, t2) {
      const dxp = t2.clientX - t1.clientX;
      const dyp = t2.clientY - t1.clientY;
      return Math.sqrt(dxp * dxp + dyp * dyp);
    }

    stage.addEventListener('dblclick', function (e) {
      if (!isOpen()) return;
      e.preventDefault();
      toggleDoubleTapZoom(e.clientX, e.clientY);
    });

    stage.addEventListener('touchstart', function (e) {
      if (!e.touches) return;
      if (e.touches.length === 2) {
        dragging = false;
        pinching = true;
        pinchStartDist = Math.max(10, touchDist(e.touches[0], e.touches[1]));
        pinchStartScale = lightbox.scale;
        img.style.transition = 'none';
        viewer.style.transition = 'none';
        return;
      }
      if (e.touches.length !== 1 || dragging || pinching) return;
      pinching = false;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      startX = lastX = e.touches[0].clientX;
      startY = lastY = e.touches[0].clientY;
      lastT = now;
      vx = 0;
      vy = 0;
      dx = 0;
      dy = 0;
      axis = '';
      basePanX = lightbox.panX;
      basePanY = lightbox.panY;
      dragging = true;
      img.style.transition = 'none';
      viewer.style.transition = 'none';
    }, { passive: true });

    stage.addEventListener('touchmove', function (e) {
      if (pinching && e.touches && e.touches.length === 2) {
        e.preventDefault();
        const dist = touchDist(e.touches[0], e.touches[1]);
        const nextScale = Math.max(0.85, Math.min(3.5, pinchStartScale * (dist / pinchStartDist)));
        lightbox.scale = nextScale;
        img.style.transform = 'translate3d(' + lightbox.panX.toFixed(1) + 'px, ' + lightbox.panY.toFixed(1) + 'px, 0) scale(' + nextScale.toFixed(3) + ')';
        return;
      }
      if (!dragging || !e.touches || e.touches.length !== 1) return;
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
      dy = cy - startY;

      if (lightbox.scale > 1.1) {
        e.preventDefault();
        const maxPan = 220 * (lightbox.scale - 1);
        lightbox.panX = Math.max(-maxPan, Math.min(maxPan, basePanX + dx));
        lightbox.panY = Math.max(-maxPan, Math.min(maxPan, basePanY + dy));
        img.style.transform = 'translate3d(' + lightbox.panX.toFixed(1) + 'px, ' + lightbox.panY.toFixed(1) + 'px, 0) scale(' + lightbox.scale + ')';
        return;
      }

      if (!axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (axis === 'x') {
        e.preventDefault();
        const atEdge = lightbox.ids.length <= 1
          || (lightbox.index <= 0 && dx > 0)
          || (lightbox.index >= lightbox.ids.length - 1 && dx < 0);
        const effX = atEdge ? dx * 0.3 : dx;
        img.style.transform = 'translate3d(' + effX.toFixed(1) + 'px, 0, 0)';
        img.style.opacity = String(Math.max(0.55, 1 - Math.abs(effX) / 360));
      } else if (axis === 'y' && dy > 0) {
        e.preventDefault();
        const shrink = Math.max(0.8, 1 - dy / 920);
        const bgAlpha = Math.max(0.18, 0.92 * (1 - dy / 340));
        viewer.style.backgroundColor = 'rgba(16, 14, 12, ' + bgAlpha.toFixed(2) + ')';
        img.style.transform = 'translate3d(' + (dx * 0.25).toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0) scale(' + shrink.toFixed(3) + ')';
        img.style.opacity = String(Math.max(0.55, 1 - dy / 420));
      }
    }, { passive: false });

    function finish(e) {
      if (pinching) {
        if (!e.touches || e.touches.length < 2) {
          pinching = false;
          img.style.transition = 'transform 0.24s var(--spring-smooth)';
          if (lightbox.scale <= 1.08) {
            lightbox.scale = 1;
            lightbox.panX = 0;
            lightbox.panY = 0;
          } else if (lightbox.scale > 3.2) {
            lightbox.scale = 3.2;
          }
          const maxPan = 220 * (lightbox.scale - 1);
          lightbox.panX = Math.max(-maxPan, Math.min(maxPan, lightbox.panX));
          lightbox.panY = Math.max(-maxPan, Math.min(maxPan, lightbox.panY));
          img.style.transform = 'translate3d(' + lightbox.panX.toFixed(1) + 'px, ' + lightbox.panY.toFixed(1) + 'px, 0) scale(' + lightbox.scale.toFixed(3) + ')';
        }
        return;
      }
      if (!dragging) return;
      dragging = false;
      img.style.transition = '';
      viewer.style.transition = '';
      const cancelled = Boolean(e && e.type === 'touchcancel');
      if (cancelled) {
        resetImagePosition();
        return;
      }
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const effVx = (now - lastT > 50) ? 0 : vx;
      const effVy = (now - lastT > 50) ? 0 : vy;
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        if (now - lightbox.lastTapAt < 280) {
          lightbox.lastTapAt = 0;
          const pt = (e && e.changedTouches && e.changedTouches[0]) || { clientX: startX, clientY: startY };
          toggleDoubleTapZoom(pt.clientX, pt.clientY);
          return;
        }
        lightbox.lastTapAt = now;
      }
      if (lightbox.scale > 1.1) return;
      const flickBackX = Math.sign(effVx) === -Math.sign(dx) && Math.abs(effVx) > 0.15;
      if (axis === 'x' && !flickBackX && (Math.abs(dx) > 48 || (Math.abs(effVx) > 0.42 && Math.abs(dx) > 20)) && lightbox.ids.length > 1) {
        const delta = (Math.abs(effVx) > 0.2 ? effVx : dx) < 0 ? 1 : -1;
        const target = lightbox.index + delta;
        if (target >= 0 && target < lightbox.ids.length) {
          step(delta);
          return;
        }
      }
      const flickBackY = effVy < -0.15;
      if (axis === 'y' && !flickBackY && (dy > 88 || (effVy > 0.42 && dy > 24))) {
        close();
        return;
      }
      viewer.style.backgroundColor = '';
      img.style.transform = 'translate3d(0, 0, 0) scale(1)';
      img.style.opacity = '1';
    }

    stage.addEventListener('touchend', finish, { passive: true });
    stage.addEventListener('touchcancel', finish, { passive: true });
  }

  bindSwipe();

  TJ.photoViewer = {
    open: open,
    step: step,
    close: close,
    isOpen: isOpen
  };
})(window.TJ);
