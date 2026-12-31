/* 品鉴手记 — 大图预览器（支持左右滑切换、下滑关闭、邻图预加载、缺图索引回滚） */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  const lightbox = { ids: [], index: 0, urls: Object.create(null) };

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
    if (direction) {
      img.style.transition = 'none';
      img.style.opacity = '0.35';
      img.style.transform = 'translate3d(' + (direction > 0 ? 32 : -32) + 'px, 0, 0)';
      img.src = url;
      void img.offsetWidth;
      img.style.transition = '';
      img.style.opacity = '1';
      img.style.transform = 'translate3d(0, 0, 0)';
    } else {
      img.style.opacity = '1';
      img.style.transform = 'translate3d(0, 0, 0)';
      img.src = url;
    }
  }

  function resetImagePosition() {
    const img = document.getElementById('photo-viewer-img');
    if (!img) return;
    img.style.transition = '';
    img.style.opacity = '1';
    img.style.transform = 'translate3d(0, 0, 0)';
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
    if (!viewer) return;
    store.photoGet(ids[startIdx]).then(function (url) {
      if (!url) return TJ.toast('照片不存在或已被清理');
      lightbox.ids = ids;
      lightbox.index = startIdx;
      lightbox.urls = Object.create(null);
      lightbox.urls[ids[startIdx]] = url;
      applyImage(url, 0);
      syncControls();
      viewer.classList.add('show');
      if (document.body) document.body.classList.add('has-modal');
      preloadNeighbors(startIdx);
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
    store.photoGet(pid).then(function (url) {
      if (!viewer.classList.contains('show')) return;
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
    });
  }

  function close() {
    const viewer = document.getElementById('photo-viewer');
    const img = document.getElementById('photo-viewer-img');
    if (viewer) viewer.classList.remove('show');
    if (document.body) {
      const modal = document.getElementById('modal-root');
      if (!modal || !modal.classList.contains('show')) document.body.classList.remove('has-modal');
    }
    if (img) {
      img.style.transition = '';
      img.style.opacity = '';
      img.style.transform = '';
    }
    lightbox.ids = [];
    lightbox.index = 0;
    lightbox.urls = Object.create(null);
  }

  function isOpen() {
    const viewer = document.getElementById('photo-viewer');
    return Boolean(viewer && viewer.classList.contains('show'));
  }

  function bindSwipe() {
    const stage = document.getElementById('photo-viewer-stage');
    const img = document.getElementById('photo-viewer-img');
    if (!stage || !img) return;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let axis = '';
    let dragging = false;

    stage.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      dy = 0;
      axis = '';
      dragging = true;
      img.style.transition = 'none';
    }, { passive: true });

    stage.addEventListener('touchmove', function (e) {
      if (!dragging || !e.touches || e.touches.length !== 1) return;
      dx = e.touches[0].clientX - startX;
      dy = e.touches[0].clientY - startY;
      if (!axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
        axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (axis === 'x') {
        e.preventDefault();
        const atEdge = lightbox.ids.length <= 1
          || (lightbox.index <= 0 && dx > 0)
          || (lightbox.index >= lightbox.ids.length - 1 && dx < 0);
        const effX = atEdge ? dx * 0.3 : dx;
        img.style.transform = 'translate3d(' + effX + 'px, 0, 0)';
        img.style.opacity = String(Math.max(0.55, 1 - Math.abs(effX) / 360));
      } else if (axis === 'y' && dy > 0) {
        e.preventDefault();
        img.style.transform = 'translate3d(0, ' + dy + 'px, 0)';
        img.style.opacity = String(Math.max(0.45, 1 - dy / 280));
      }
    }, { passive: false });

    function finish() {
      if (!dragging) return;
      dragging = false;
      img.style.transition = '';
      if (axis === 'x' && Math.abs(dx) > 48 && lightbox.ids.length > 1) {
        const delta = dx < 0 ? 1 : -1;
        const target = lightbox.index + delta;
        if (target >= 0 && target < lightbox.ids.length) {
          step(delta);
          return;
        }
      }
      if (axis === 'y' && dy > 90) {
        close();
        return;
      }
      img.style.transform = 'translate3d(0, 0, 0)';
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
