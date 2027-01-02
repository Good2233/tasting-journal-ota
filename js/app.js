/* 品鉴手记 — 路由、草稿状态与事件协调 */
window.TJ = window.TJ || {};

(function (TJ) {
  const app = document.getElementById('app');
  const nav = document.getElementById('bottom-nav');
  const store = TJ.store;
  const ui = TJ.ui;
  const views = TJ.views;

  const state = {
    tab: 'home',
    currentHead: 'home',
    recordView: 'timeline',
    wishlistFilter: 'all',
    wishlistSort: 'priority',
    pkMode: false,
    pkIds: [],
    showImport: false,
    settingsTab: 'general',
    importMode: 'merge',
    editingCategoryId: '',
    editingFieldId: '',
    purchaseOpenFor: '',
    editingPurchaseId: '',
    posterStyle: 'magazine',
    posterTheme: '',
    posterContext: null,
    homeQuoteId: '',
    homePickId: '',
    tabScroll: { home: 0, records: 0, library: 0, wishlist: 0 },
    records: { keyword: '', categoryId: 'all', mode: 'all', sort: 'time', limit: 30 },
    library: { keyword: '', categoryId: 'all', origin: '', tastedFilter: 'all', sort: 'recent', limit: 30 },
    recordDraft: null,
    productDraft: null
  };

  let backStack = [];
  let skipDiscardOnce = false;
  let restoreScrollNext = false;
  let isComposing = false;
  const bootAt = Date.now();
  let lastTabIdx = 0;
  let pendingVtProductId = '';
  let pendingVtRecordId = '';
  let suppressNavClickUntil = 0;
  let lastScrollY = -1;
  let lastRimDeg = -1;
  let specRaf = 0;
  let specPending = null;
  let drawSpinning = false;
  const searchTimers = Object.create(null);
  let recordInitialSnap = '';
  let productInitialSnap = '';
  let timerSeconds = 0;
  let timerStartedAt = 0;
  let timerAccumulated = 0;
  let timerInterval = null;
  let draftSaveTimer = null;
  let productDraftSaveTimer = null;

  function currentTimerSeconds() {
    if (timerStartedAt > 0) {
      return timerAccumulated + Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000));
    }
    return timerAccumulated;
  }

  function schedulePersistDraft() {
    clearTimeout(draftSaveTimer);
    if (!state.recordDraft || state.currentHead !== 'record-edit') return;
    draftSaveTimer = setTimeout(function () {
      if (!state.recordDraft || state.currentHead !== 'record-edit') return;
      captureRecordDraft();
      if (state.recordDraft.id) store.persistEditRecordDraft(state.recordDraft);
      else store.persistDraft(state.recordDraft);
    }, 250);
  }

  function schedulePersistProductDraft() {
    clearTimeout(productDraftSaveTimer);
    if (!state.productDraft || state.currentHead !== 'product-edit') return;
    productDraftSaveTimer = setTimeout(function () {
      if (!state.productDraft || state.currentHead !== 'product-edit') return;
      captureProductDraft();
      store.persistProductDraft(state.productDraft);
    }, 250);
  }

  function flushDraftsAndRoute() {
    clearTimeout(draftSaveTimer);
    clearTimeout(productDraftSaveTimer);
    if (state.currentHead === 'record-edit' && state.recordDraft) {
      captureRecordDraft();
      if (state.recordDraft.id) store.persistEditRecordDraft(state.recordDraft);
      else store.persistDraft(state.recordDraft);
    } else if (state.currentHead === 'product-edit' && state.productDraft) {
      captureProductDraft();
      store.persistProductDraft(state.productDraft);
    }
    const curHash = location.hash || (state.currentHead ? ('#' + state.currentHead + (state.currentParam ? '/' + state.currentParam : '')) : '#home');
    store.saveLastRoute(curHash);
  }

  function updateBrewRatioHint() {
    const pill = document.getElementById('brew-ratio-hint');
    if (!pill) return;
    const dose = Number(TJ.val('rf_dose'));
    const water = Number(TJ.val('rf_water'));
    if (Number.isFinite(dose) && Number.isFinite(water) && dose > 0 && water > 0) {
      const r = water / dose;
      pill.textContent = '粉水比 1 : ' + (r % 1 ? r.toFixed(1) : String(r));
      pill.classList.remove('is-hidden');
    } else {
      pill.classList.add('is-hidden');
    }
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function timerCycleSeconds() {
    const lbl = document.getElementById('brew-timer-label');
    const txt = lbl ? String(lbl.textContent || '') : '';
    return /冲煮|手冲|焖蒸|浸泡/.test(txt) ? 180 : 60;
  }

  function syncTimerRing(sec) {
    const wrap = document.getElementById('timer-strip-wrap');
    if (wrap) wrap.classList.toggle('is-running', Boolean(timerInterval));
    const ring = document.getElementById('timer-ring-fill');
    if (!ring) return;
    const cycle = timerCycleSeconds();
    const s = Math.max(0, Number(sec || 0));
    const pct = s <= 0 ? 0 : Math.min(100, (s / cycle) * 100);
    ring.style.strokeDashoffset = (100 - pct).toFixed(2);
  }

  function stopTimer(reset) {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (timerStartedAt > 0) {
      timerAccumulated += Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000));
      timerStartedAt = 0;
    }
    if (reset) {
      timerAccumulated = 0;
      timerSeconds = 0;
    } else {
      timerSeconds = timerAccumulated;
    }
    const disp = document.getElementById('brew-timer-display');
    if (disp) disp.textContent = formatTimer(timerSeconds);
    const btn = document.getElementById('brew-timer-toggle');
    if (btn) btn.textContent = '开始';
    syncTimerRing(timerSeconds);
  }

  function draftSnap(d, kind) {
    if (!d) return '';
    if (kind === 'record') {
      return JSON.stringify([d.productId, d.quickName, d.quickBrand, d.score, d.repurchase, d.feel, d.taste, d.aroma, d.price, d.channel, d.fields, d.photos]);
    }
    return JSON.stringify([d.categoryId, d.brand, d.name, d.ingredients, d.intent, d.tags, d.designer, d.origin, d.harvest, d.packaging, d.spec, d.description, d.scenario, d.tradeoff, d.sourceType, d.sourceNote, d.price, d.channel, d.coverPhotoId, d.coverMode, d.addWish, d.fields]);
  }

  function isCurrentFormDirty() {
    if (state.currentHead === 'record-edit' && state.recordDraft) {
      captureRecordDraft();
      return Boolean(recordInitialSnap && draftSnap(state.recordDraft, 'record') !== recordInitialSnap);
    }
    if (state.currentHead === 'product-edit' && state.productDraft) {
      captureProductDraft();
      return Boolean(productInitialSnap && draftSnap(state.productDraft, 'product') !== productInitialSnap);
    }
    return false;
  }

  // ---------- 草稿构造与快照 ----------
  function makeRecordDraft(opts) {
    const o = opts || {};
    const existing = o.id ? store.record(o.id) : null;
    const baseCategory = o.categoryFilter || 'all';
    const quickCat = o.quickCategoryId || (baseCategory !== 'all' ? (baseCategory === 'drink' ? 'coffee' : (baseCategory === 'food' ? 'noodle' : baseCategory)) : 'coffee');
    let inheritedFields = {};
    let inheritedPrice = '';
    let inheritedChannel = '';
    let inheritedFlag = false;
    if (!existing && (o.sourceRecordId || (o.inheritLast && o.productId))) {
      const stat = o.productId ? store.recordStatsMap()[o.productId] : null;
      const last = o.sourceRecordId ? store.record(o.sourceRecordId) : (stat ? stat.latestRecord : null);
      if (last) {
        if (last.fields) {
          TJ.INHERIT_PARAM_KEYS.forEach(function (k) {
            if (last.fields[k] !== undefined && last.fields[k] !== null && last.fields[k] !== '') {
              inheritedFields[k] = String(last.fields[k]);
              inheritedFlag = true;
            }
          });
        }
        if (last.price !== null && last.price !== undefined && last.price !== '') {
          inheritedPrice = String(last.price);
          inheritedFlag = true;
        }
        if (last.channel) {
          inheritedChannel = String(last.channel);
          inheritedFlag = true;
        }
      }
    }
    return {
      id: existing ? existing.id : '',
      productId: existing ? existing.productId : (o.productId || ''),
      wishId: o.wishId || '',
      removeWish: Boolean(o.removeWish),
      changingProduct: false,
      categoryFilter: baseCategory,
      productSearch: '',
      showAllProducts: false,
      quickCreate: Boolean(o.quickCreate),
      quickCategoryId: quickCat,
      quickBrand: o.quickBrand || '',
      quickName: o.quickName || '',
      at: existing ? String(existing.at || '').replace(' ', 'T').slice(0, 16) : TJ.nowLocal(),
      score: existing && existing.score ? String(existing.score) : '',
      repurchase: existing ? (existing.repurchase || 'maybe') : 'maybe',
      feel: existing ? (existing.feel || '') : '',
      taste: existing ? (existing.taste || '') : '',
      aroma: existing ? (existing.aroma || '') : '',
      price: existing && existing.price !== null && existing.price !== undefined ? String(existing.price) : inheritedPrice,
      channel: existing ? (existing.channel || '') : inheritedChannel,
      fields: existing && existing.fields ? Object.assign({}, existing.fields) : inheritedFields,
      photos: existing ? (existing.photos || []).slice() : [],
      addedPhotos: [],
      removedPhotos: [],
      more: Boolean(existing || inheritedFlag)
    };
  }

  function captureRecordDraft() {
    const d = state.recordDraft;
    if (!d) return;
    const atEl = document.getElementById('r-at');
    if (atEl) d.at = atEl.value;
    const feelEl = document.getElementById('r-feel');
    if (feelEl) d.feel = feelEl.value;
    const removeWishEl = document.getElementById('r-remove-wish');
    if (removeWishEl) d.removeWish = removeWishEl.checked;
    const searchEl = document.getElementById('record-product-search');
    if (searchEl) d.productSearch = searchEl.value;

    const qcCat = document.getElementById('qc-category');
    if (qcCat) d.quickCategoryId = qcCat.value;
    const qcBrand = document.getElementById('qc-brand');
    if (qcBrand) d.quickBrand = qcBrand.value;
    const qcName = document.getElementById('qc-name');
    if (qcName) d.quickName = qcName.value;

    if (d.more) {
      const tasteEl = document.getElementById('r-taste');
      if (tasteEl) d.taste = tasteEl.value;
      const aromaEl = document.getElementById('r-aroma');
      if (aromaEl) d.aroma = aromaEl.value;
      const priceEl = document.getElementById('r-price');
      if (priceEl) d.price = priceEl.value;
      const channelEl = document.getElementById('r-channel');
      if (channelEl) d.channel = channelEl.value;
      const holder = document.getElementById('record-category-fields');
      if (holder) {
        const nextFields = Object.assign({}, d.fields);
        holder.querySelectorAll('[data-field-key]').forEach(function (el) {
          const key = el.getAttribute('data-field-key');
          const v = String(el.value || '').trim();
          if (v === '') delete nextFields[key];
          else nextFields[key] = v;
        });
        d.fields = nextFields;
      }
    }
  }

  // 草稿里已上传的照片 id：统计与清理孤立照片时必须算作“仍在使用”。
  function draftPhotoIds() {
    const ids = [];
    if (state.recordDraft && Array.isArray(state.recordDraft.photos)) ids.push.apply(ids, state.recordDraft.photos);
    const saved = store.loadSavedDraft();
    if (saved && Array.isArray(saved.photos)) ids.push.apply(ids, saved.photos);
    const savedEdit = store.loadSavedEditRecordDraft();
    if (savedEdit && Array.isArray(savedEdit.photos)) ids.push.apply(ids, savedEdit.photos);
    if (state.productDraft) {
      if (state.productDraft.coverPhotoId) ids.push(state.productDraft.coverPhotoId);
      (state.productDraft.addedCoverIds || []).forEach(function (cid) { if (cid) ids.push(cid); });
    }
    return ids.filter(Boolean);
  }

  function discardRecordDraftPhotos() {
    const d = state.recordDraft;
    if (!d || !d.addedPhotos || !d.addedPhotos.length) return;
    if (d.id) {
      if (store.loadSavedEditRecordDraft(d.id)) {
        store.persistEditRecordDraft(d);
        return;
      }
      d.addedPhotos.forEach(function (photoId) { store.photoDelete(photoId); });
      return;
    }
    // 新建记录：仅在仍保留草稿时随草稿保留照片；放弃离开时会先清草稿再走到这里回收。
    if (store.loadSavedDraft()) {
      store.persistDraft(d);
      return;
    }
    d.addedPhotos.forEach(function (photoId) { store.photoDelete(photoId); });
  }

  function cleanupAbandonedProductCovers(draft) {
    if (!draft || !Array.isArray(draft.addedCoverIds)) return;
    draft.addedCoverIds.forEach(function (cid) {
      if (cid && cid.indexOf('cover_') === 0) store.photoDelete(cid);
    });
  }

  function recentProductColors() {
    return store.products().slice().sort(function (a, b) {
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    }).slice(0, 4).map(function (p) { return store.productColor(p); });
  }

  function makeProductDraft(id) {
    const existing = id ? store.product(id) : null;
    const defaultCat = state.library.categoryId !== 'all' ? state.library.categoryId : 'coffee';
    const defCatObj = store.category(defaultCat);
    const defaultColor = existing
      ? (existing.color || store.categoryColor(existing.categoryId))
      : (TJ.nextEditorialColor ? TJ.nextEditorialColor(defCatObj ? defCatObj.profile : 'generic', recentProductColors()) : store.categoryColor(defaultCat));
    return {
      id: existing ? existing.id : '',
      categoryId: existing ? existing.categoryId : defaultCat,
      brand: existing ? (existing.brand || '') : '',
      name: existing ? (existing.name || '') : '',
      ingredients: existing ? (existing.ingredients || '') : '',
      intent: existing ? (existing.intent || '') : '',
      tags: existing ? (existing.tags || []).join('，') : '',
      designer: existing ? (existing.designer || '') : '',
      origin: existing ? (existing.origin || '') : '',
      harvest: existing ? (existing.harvest || '') : '',
      packaging: existing ? (existing.packaging || '') : '',
      spec: existing ? (existing.spec || '') : '',
      description: existing ? (existing.description || '') : '',
      scenario: existing ? (existing.scenario || '') : '',
      tradeoff: existing ? (existing.tradeoff || '') : '',
      sourceType: existing ? (existing.sourceType || '') : '',
      sourceNote: existing ? (existing.sourceNote || '') : '',
      price: existing && existing.price !== null && existing.price !== undefined ? String(existing.price) : '',
      currency: existing ? (existing.currency || 'CNY') : 'CNY',
      priceUnit: existing ? (existing.priceUnit || '') : '',
      channel: existing ? (existing.channel || '') : '',
      stockCount: existing && existing.stockCount !== undefined && existing.stockCount !== null ? String(existing.stockCount) : '',
      shelfDays: existing && existing.shelfDays ? String(existing.shelfDays) : '',
      openedAt: existing ? (existing.openedAt || '') : '',
      barcode: existing ? (existing.barcode || '') : '',
      color: defaultColor,
      manualColor: Boolean(existing && existing.color),
      coverPhotoId: existing ? (existing.coverPhotoId || '') : '',
      coverMode: existing ? (existing.coverMode || 'photo') : 'photo',
      addedCoverIds: [],
      replacedCoverIds: [],
      addWish: false,
      fields: existing && existing.fields ? Object.assign({}, existing.fields) : {},
      more: false
    };
  }

  function captureProductDraft() {
    const d = state.productDraft;
    if (!d) return;
    const map = [
      ['p-category', 'categoryId'],
      ['p-brand', 'brand'],
      ['p-name', 'name'],
      ['p-ingredients', 'ingredients'],
      ['p-intent', 'intent'],
      ['p-tags', 'tags'],
      ['p-designer', 'designer'],
      ['p-origin', 'origin'],
      ['p-harvest', 'harvest'],
      ['p-packaging', 'packaging'],
      ['p-spec', 'spec'],
      ['p-description', 'description'],
      ['p-scenario', 'scenario'],
      ['p-tradeoff', 'tradeoff'],
      ['p-source-type', 'sourceType'],
      ['p-source-note', 'sourceNote'],
      ['p-price', 'price'],
      ['p-currency', 'currency'],
      ['p-price-unit', 'priceUnit'],
      ['p-channel', 'channel'],
      ['p-stock', 'stockCount'],
      ['p-shelf-days', 'shelfDays'],
      ['p-opened-at', 'openedAt'],
      ['p-barcode', 'barcode'],
      ['p-color', 'color']
    ];
    map.forEach(function (pair) {
      const el = document.getElementById(pair[0]);
      if (el) d[pair[1]] = el.value;
    });
    const addWishEl = document.getElementById('p-add-wish');
    if (addWishEl) d.addWish = addWishEl.checked;
    const holder = document.getElementById('category-fields');
    if (holder) {
      const nextFields = Object.assign({}, d.fields);
      holder.querySelectorAll('[data-field-key]').forEach(function (el) {
        const key = el.getAttribute('data-field-key');
        const v = String(el.value || '').trim();
        if (v === '') delete nextFields[key];
        else nextFields[key] = v;
      });
      d.fields = nextFields;
    }
  }

  // ---------- 照片预览 ----------
  async function selectPhotos(input) {
    if (!state.recordDraft) return;
    const remain = 3 - state.recordDraft.photos.length;
    if (remain <= 0) {
      input.value = '';
      return TJ.toast('最多添加 3 张照片');
    }
    const files = Array.prototype.slice.call(input.files || []).slice(0, remain);
    for (let i = 0; i < files.length; i += 1) {
      try {
        const raw = await store.readImageCompatible(files[i]);
        const pair = await store.compressImageWithThumb(raw);
        const id = TJ.uid('photo');
        const ok = await store.photoPut(id, pair.full);
        if (ok) {
          await store.photoPut('thumb_' + id, pair.thumb);
          state.recordDraft.photos.push(id);
          state.recordDraft.addedPhotos.push(id);
        } else {
          TJ.toast('照片保存失败');
        }
      } catch (err) {
        TJ.toast((err && err.message) || '照片读取失败');
      }
    }
    input.value = '';
    schedulePersistDraft();
    refreshDraftPhotos();
  }

  let colorSheetTone = { sat: 52, lit: 44 };
  let colorSheetValue = '#C64A2E';
  let navDirection = 'tab';

  function syncDraftCoverPreviewColor(hex) {
    const preview = document.querySelector('.draft-cover-preview');
    if (!preview) return;
    const ct = TJ.colorTheme(hex || '#7C5338', '#7C5338');
    preview.style.background = ct.gradient;
  }

  function syncColorSwatchGroup(inputId, hex) {
    const clean = TJ.safeColor(hex, '#7C5338').toUpperCase();
    const input = document.getElementById(inputId);
    if (input) input.value = clean;
    const group = document.querySelector('[data-swatch-group="' + inputId + '"]');
    if (group) {
      group.querySelectorAll('.swatch').forEach(function (sw) {
        sw.classList.toggle('active', (sw.dataset.color || '').toUpperCase() === clean);
      });
      const dot = group.querySelector('.swatch-more-dot');
      if (dot) dot.style.background = clean;
    }
    if (inputId === 'p-color') syncDraftCoverPreviewColor(clean);
  }

  function syncColorPreview(hex) {
    const clean = TJ.safeColor(hex, '#C64A2E').toUpperCase();
    colorSheetValue = clean;
    const prev = document.getElementById('color-sheet-preview');
    if (prev) {
      const ct = TJ.colorTheme(clean, '#C64A2E');
      prev.style.background = ct.gradient;
      prev.style.color = ct.ink;
      prev.classList.toggle('is-light', ct.isLight);
      const span = prev.querySelector('span');
      if (span) span.textContent = clean;
    }
    return clean;
  }
  let coverStudio = null;
  let coverRenderTimer = null;

  function updateCoverStudioPreview(fast) {
    if (!coverStudio || !coverStudio.source || !TJ.cutout) return;
    const res = TJ.cutout.renderCover(coverStudio.source, {
      mode: coverStudio.mode,
      tolerance: coverStudio.tolerance,
      borderPx: coverStudio.borderPx,
      fastPreview: Boolean(fast),
      previewMax: fast ? 260 : 0
    });
    coverStudio.lastResult = fast ? null : res;
    const img = document.getElementById('cover-studio-img');
    if (img) img.src = res.dataUrl;
    const card = document.getElementById('cover-studio-card');
    if (card) {
      const isPhoto = coverStudio.mode === 'photo';
      card.classList.toggle('is-photo', isPhoto);
      card.classList.toggle('is-sticker', !isPhoto);
      const ct = TJ.colorTheme(coverStudio.color || '#8A5A3C', '#8A5A3C');
      card.style.background = isPhoto ? ct.base : ct.gradient;
      card.style.borderColor = isPhoto ? 'transparent' : 'rgba(255, 255, 255, 0.28)';
    }
    const hint = document.getElementById('cover-studio-hint');
    if (hint) {
      if (res.isEmpty) hint.textContent = '当前容差过高把主体也抠空了，请把「抠图容差」往左调小。';
      else if (coverStudio.mode === 'border') hint.textContent = coverStudio.source.preCut ? '已识别透明底，跳过抠图并包上白边。' : '仅对已有透明底的图加白边；复杂图建议先在相册（如 ColorOS）长按提取主体存 PNG 后导入。';
      else if (coverStudio.mode === 'photo') hint.textContent = '原图直接铺满封面，适合背景复杂的实拍图。';
      else hint.textContent = '复杂图推荐用手机相册（如 ColorOS）长按提取主体存 PNG 后导入，会自动加白边。';
    }
  }

  function scheduleCoverStudioRender() {
    clearTimeout(coverRenderTimer);
    coverRenderTimer = setTimeout(function () { updateCoverStudioPreview(true); }, 36);
  }

  async function openCoverStudioFromUrl(rawUrl, targetId, color) {
    if (!rawUrl || !TJ.cutout) return;
    const fullSource = await TJ.cutout.prepareSource(rawUrl, 800);
    const source = TJ.cutout.cropSource(fullSource, { x: 0, y: 0, w: 1, h: 1 }, 520);
    TJ.clearLoadingToasts();
    const tgtProd = targetId && targetId !== '__draft__' ? store.product(targetId) : null;
    const catIdForPal = tgtProd ? tgtProd.categoryId : (state.productDraft ? state.productDraft.categoryId : 'generic');
    const catObjForPal = store.category(catIdForPal);
    const profKeyForPal = catObjForPal ? catObjForPal.profile : 'generic';
    coverStudio = {
      targetId: targetId,
      color: color,
      paletteOptions: [],
      fullSource: fullSource,
      source: source,
      cropRect: { x: 0, y: 0, w: 1, h: 1 },
      cropping: false,
      mode: source.preCut ? 'border' : 'cutout',
      tolerance: 34,
      borderPx: 10,
      lastResult: null
    };
    const initial = TJ.cutout.renderCover(source, coverStudio);
    coverStudio.lastResult = initial;
    // 优先只采样抠除背景后的前景主体像素，避免木桌/米黄墙等背景色把衬色拉偏到琥珀
    const palSource = initial.fgRgba
      ? { data: initial.fgRgba, width: source.width, height: source.height }
      : source;
    const paletteOptions = TJ.cutout.suggestEditorialPalette
      ? TJ.cutout.suggestEditorialPalette(palSource, profKeyForPal, recentProductColors())
      : [];
    const suggestedColor = paletteOptions.length ? paletteOptions[0].hex : color;
    coverStudio.paletteOptions = paletteOptions;
    coverStudio.color = suggestedColor;
    ui.openCoverStudioSheet({
      color: suggestedColor,
      paletteOptions: paletteOptions,
      preCut: source.preCut,
      mode: coverStudio.mode,
      tolerance: coverStudio.tolerance,
      borderPx: coverStudio.borderPx,
      previewUrl: initial.dataUrl,
      fullUrl: fullSource.canvas.toDataURL('image/png')
    });
    bindCoverCropGestures();
  }

  async function openCoverStudioFromFile(input) {
    const file = input && input.files && input.files[0];
    if (!file || !coverStudio || !TJ.cutout) {
      if (input) input.value = '';
      return;
    }
    TJ.toast('正在读取图片…');
    try {
      const rawUrl = await store.readImageCompatible(file);
      await openCoverStudioFromUrl(rawUrl, coverStudio.targetId, coverStudio.color);
    } catch (err) {
      TJ.clearLoadingToasts();
      TJ.toast((err && err.message) || '图片读取失败，请换一张重试');
    }
    input.value = '';
  }

  function syncCropBoxDom() {
    const box = document.getElementById('cover-crop-box');
    if (!box || !coverStudio) return;
    const r = coverStudio.cropRect;
    box.style.left = (r.x * 100).toFixed(2) + '%';
    box.style.top = (r.y * 100).toFixed(2) + '%';
    box.style.width = (r.w * 100).toFixed(2) + '%';
    box.style.height = (r.h * 100).toFixed(2) + '%';
  }

  function setCoverCropMode(on) {
    if (!coverStudio) return;
    coverStudio.cropping = Boolean(on);
    const previewPane = document.getElementById('cover-preview-pane');
    const cropPane = document.getElementById('cover-crop-pane');
    const toggleBtn = document.getElementById('cover-crop-toggle');
    if (previewPane) previewPane.classList.toggle('is-hidden', coverStudio.cropping);
    if (cropPane) cropPane.classList.toggle('is-hidden', !coverStudio.cropping);
    if (toggleBtn) toggleBtn.textContent = coverStudio.cropping ? '返回预览' : '框选裁剪';
    if (coverStudio.cropping) syncCropBoxDom();
  }

  function bindCoverCropGestures() {
    const stage = document.getElementById('cover-crop-stage');
    if (!stage) return;
    let mode = '';
    let startX = 0;
    let startY = 0;
    let origRect = null;
    let stageRect = null;
    const MIN = 0.08;

    function clampRect(r) {
      const w = Math.max(MIN, Math.min(1, r.w));
      const h = Math.max(MIN, Math.min(1, r.h));
      const x = Math.max(0, Math.min(1 - w, r.x));
      const y = Math.max(0, Math.min(1 - h, r.y));
      return { x: x, y: y, w: w, h: h };
    }

    stage.addEventListener('pointerdown', function (e) {
      if (!coverStudio || !coverStudio.cropping) return;
      stageRect = stage.getBoundingClientRect();
      if (!stageRect.width || !stageRect.height) return;
      e.preventDefault();
      if (stage.setPointerCapture && e.pointerId !== undefined) {
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      startX = (e.clientX - stageRect.left) / stageRect.width;
      startY = (e.clientY - stageRect.top) / stageRect.height;
      origRect = Object.assign({}, coverStudio.cropRect);
      const handle = e.target && e.target.getAttribute ? e.target.getAttribute('data-handle') : '';
      if (handle) {
        mode = handle;
      } else if (
        startX >= origRect.x && startX <= origRect.x + origRect.w
        && startY >= origRect.y && startY <= origRect.y + origRect.h
        && !(origRect.w > 0.96 && origRect.h > 0.96)
      ) {
        mode = 'move';
      } else {
        mode = 'draw';
      }
    });

    stage.addEventListener('pointermove', function (e) {
      if (!mode || !coverStudio || !stageRect) return;
      e.preventDefault();
      const px = Math.max(0, Math.min(1, (e.clientX - stageRect.left) / stageRect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - stageRect.top) / stageRect.height));
      const dx = px - startX;
      const dy = py - startY;
      let next = Object.assign({}, origRect);
      if (mode === 'draw') {
        if (Math.abs(px - startX) < 0.02 && Math.abs(py - startY) < 0.02) return;
        next = {
          x: Math.min(startX, px),
          y: Math.min(startY, py),
          w: Math.max(MIN, Math.abs(px - startX)),
          h: Math.max(MIN, Math.abs(py - startY))
        };
      } else if (mode === 'move') {
        next.x = origRect.x + dx;
        next.y = origRect.y + dy;
      } else {
        if (mode.indexOf('w') !== -1) {
          const right = origRect.x + origRect.w;
          next.x = Math.min(right - MIN, Math.max(0, origRect.x + dx));
          next.w = right - next.x;
        }
        if (mode.indexOf('e') !== -1) {
          next.w = Math.max(MIN, Math.min(1 - origRect.x, origRect.w + dx));
        }
        if (mode.indexOf('n') !== -1) {
          const bottom = origRect.y + origRect.h;
          next.y = Math.min(bottom - MIN, Math.max(0, origRect.y + dy));
          next.h = bottom - next.y;
        }
        if (mode.indexOf('s') !== -1) {
          next.h = Math.max(MIN, Math.min(1 - origRect.y, origRect.h + dy));
        }
      }
      coverStudio.cropRect = clampRect(next);
      syncCropBoxDom();
    });

    function endDrag() { mode = ''; }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
  }

  async function saveCoverFromStudio() {
    if (!coverStudio || !coverStudio.source || !TJ.cutout) return;
    const res = coverStudio.lastResult || TJ.cutout.renderCover(coverStudio.source, coverStudio);
    if (res.isEmpty) return TJ.toast('请先调小容差，保留商品主体');
    const coverId = TJ.uid('cover');
    const ok = await store.photoPut(coverId, res.dataUrl);
    if (!ok) return TJ.toast('封面保存失败，请检查本机空间');
    await store.photoPut('thumb_' + coverId, res.thumbUrl);

    const targetId = coverStudio.targetId;
    const chosenColor = TJ.safeColor(coverStudio.color, '');
    if (targetId === '__draft__' || (state.currentHead === 'product-edit' && state.productDraft)) {
      const prevId = state.productDraft ? state.productDraft.coverPhotoId : '';
      if (state.productDraft) {
        state.productDraft.addedCoverIds = Array.isArray(state.productDraft.addedCoverIds) ? state.productDraft.addedCoverIds : [];
        state.productDraft.replacedCoverIds = Array.isArray(state.productDraft.replacedCoverIds) ? state.productDraft.replacedCoverIds : [];
        if (prevId && prevId.indexOf('cover_') === 0) {
          const tempIdx = state.productDraft.addedCoverIds.indexOf(prevId);
          if (tempIdx >= 0) {
            state.productDraft.addedCoverIds.splice(tempIdx, 1);
            store.photoDelete(prevId);
          } else if (state.productDraft.replacedCoverIds.indexOf(prevId) === -1) {
            // 旧封面延迟到「保存档案」成功后再删除，避免中途放弃导致原产品裂图
            state.productDraft.replacedCoverIds.push(prevId);
          }
        }
        state.productDraft.coverPhotoId = coverId;
        state.productDraft.coverMode = res.mode;
        state.productDraft.addedCoverIds.push(coverId);
        if (chosenColor) {
          state.productDraft.color = chosenColor;
          state.productDraft.manualColor = true;
          syncColorSwatchGroup('p-color', chosenColor);
        }
        store.persistProductDraft(state.productDraft);
      }
    } else {
      const prod = store.product(targetId);
      if (prod) {
        const prevId = prod.coverPhotoId || '';
        const patch = {
          coverPhotoId: coverId,
          coverMode: res.mode,
          updatedAt: new Date().toISOString()
        };
        if (chosenColor) patch.color = chosenColor;
        store.saveProduct(Object.assign({}, prod, patch));
        if (prevId && prevId.indexOf('cover_') === 0) store.photoDelete(prevId);
      }
    }
    releaseCoverStudio();
    ui.closeModal();
    TJ.toast(res.mode === 'sticker' ? '贴纸封面已更新' : '产品封面已更新');
    renderCurrentOnly();
  }

  function releaseCoverStudio() {
    if (!coverStudio) return;
    [coverStudio.source, coverStudio.fullSource].forEach(function (src) {
      if (src && src.canvas) {
        src.canvas.width = 0;
        src.canvas.height = 0;
      }
    });
    coverStudio = null;
  }

  window.TJ_RELEASE_COVER_STUDIO = releaseCoverStudio;

  function refreshDraftPhotoCount() {
    const pill = document.getElementById('photo-count-pill');
    if (pill && state.recordDraft) {
      pill.textContent = state.recordDraft.photos.length + ' / 3';
    }
    const zone = document.querySelector('.glass-upload-zone');
    if (zone && state.recordDraft) {
      const full = state.recordDraft.photos.length >= 3;
      zone.classList.toggle('is-full', full);
      zone.disabled = full;
    }
  }

  async function refreshDraftPhotos() {
    refreshDraftPhotoCount();
    const holder = document.getElementById('photo-thumbs');
    if (!holder || !state.recordDraft) return;
    const ids = state.recordDraft.photos.slice();
    const urls = await Promise.all(ids.map(function (id) { return store.photoGetThumb(id); }));
    holder.innerHTML = ids.map(function (id, index) {
      return '<div class="thumb">'
        + (urls[index] ? '<img src="' + urls[index] + '" alt="照片">' : '<div class="thumb-empty">无图</div>')
        + '<button type="button" data-act="remove-draft-photo" data-index="' + index + '" aria-label="移除照片">×</button>'
        + '</div>';
    }).join('');
  }

  let photoObserver = null;

  async function hydrateThumbNode(node, thumbJobs) {
    const id = node.getAttribute('data-photo-thumb');
    if (!id || !node.isConnected) return;
    if (node.classList.contains('is-loaded') && node.getAttribute('src')) return;
    node.decoding = 'async';
    if (!thumbJobs[id]) thumbJobs[id] = store.photoGetThumb(id);
    const url = await thumbJobs[id];
    if (url && node.isConnected) {
      node.src = url;
      node.classList.add('is-loaded');
    }
  }

  async function hydratePhotos() {
    if (photoObserver) {
      photoObserver.disconnect();
      photoObserver = null;
    }
    const thumbs = Array.prototype.slice.call(document.querySelectorAll('img[data-photo-thumb]')).filter(function (n) {
      return !(n.classList.contains('is-loaded') && n.getAttribute('src'));
    });
    const fulls = Array.prototype.slice.call(document.querySelectorAll('img[data-photo-id]')).filter(function (n) {
      return !(n.classList.contains('is-loaded') && n.getAttribute('src'));
    });
    if (!thumbs.length && !fulls.length) return;
    const thumbJobs = Object.create(null);
    const fullJobs = Object.create(null);
    const eagerTasks = fulls.map(async function (node) {
      const id = node.getAttribute('data-photo-id');
      if (!id) return;
      node.decoding = 'async';
      if (!fullJobs[id]) fullJobs[id] = store.photoGet(id);
      const url = await fullJobs[id];
      if (url && node.isConnected) {
        node.src = url;
        node.classList.add('is-loaded');
      }
    });
    if (thumbs.length && typeof IntersectionObserver === 'function') {
      const vpH = window.innerHeight || 844;
      const deferred = [];
      thumbs.forEach(function (node) {
        const rect = node.getBoundingClientRect ? node.getBoundingClientRect() : { top: 0, bottom: 0 };
        if (rect.top < vpH + 240 && rect.bottom > -240) {
          eagerTasks.push(hydrateThumbNode(node, thumbJobs));
        } else {
          deferred.push(node);
        }
      });
      if (deferred.length) {
        photoObserver = new IntersectionObserver(function (entries, obs) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            obs.unobserve(entry.target);
            hydrateThumbNode(entry.target, thumbJobs);
          });
        }, { rootMargin: '240px 0px' });
        deferred.forEach(function (node) { photoObserver.observe(node); });
      }
    } else {
      thumbs.forEach(function (node) { eagerTasks.push(hydrateThumbNode(node, thumbJobs)); });
    }
    await Promise.all(eagerTasks);
  }

  // ---------- 业务保存 ----------
  function saveRecord() {
    captureRecordDraft();
    const d = state.recordDraft;
    if (!d) return;

    let productId = d.productId;
    if (d.quickCreate) {
      const qcName = String(d.quickName || '').trim();
      const qcBrand = String(d.quickBrand || '').trim();
      const qcCat = d.quickCategoryId || 'coffee';
      if (!qcName) return TJ.setFormError('请填写新建产品的名称');
      const now = new Date().toISOString();
      const newProduct = {
        id: TJ.uid('prod'),
        name: qcName,
        brand: qcBrand,
        designer: '',
        categoryId: qcCat,
        color: store.categoryColor(qcCat),
        origin: '',
        harvest: '',
        description: '',
        packaging: '',
        intent: '',
        scenario: '',
        tradeoff: '',
        sourceType: '',
        sourceNote: '',
        tags: [],
        spec: '',
        price: null,
        priceUnit: '',
        currency: 'CNY',
        channel: '',
        fields: {},
        createdAt: now,
        updatedAt: now
      };
      if (!store.saveProduct(newProduct)) return;
      productId = newProduct.id;
    }

    if (!productId) return TJ.setFormError('请先选择一个产品，或点「当场新建产品」');
    if (!d.at) return TJ.setFormError('请选择品鉴时间');
    if (!d.score) return TJ.setFormError('请点选 1–10 的评分');

    const priceNum = String(d.price || '').trim() === '' ? null : Number(d.price);
    if (priceNum !== null && (!Number.isFinite(priceNum) || priceNum < 0)) {
      return TJ.setFormError('本次价格需为合理数字');
    }

    const existing = d.id ? store.record(d.id) : null;
    const now = new Date().toISOString();
    const item = {
      id: existing ? existing.id : TJ.uid('rec'),
      productId: productId,
      at: d.at,
      score: Number(d.score),
      feel: String(d.feel || '').trim(),
      repurchase: d.repurchase || 'maybe',
      taste: String(d.taste || '').trim(),
      aroma: String(d.aroma || '').trim(),
      price: priceNum,
      channel: String(d.channel || '').trim(),
      photos: d.photos.slice(),
      fields: Object.assign({}, d.fields),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };
    if (existing && existing.legacyId) item.legacyId = existing.legacyId;

    if (!store.saveRecord(item)) return;

    // 保存成功后才真正删除用户在本次编辑中移除的旧照片，并同步清理产品失效封面
    if (d.removedPhotos.length) {
      const targetProd = store.product(productId);
      if (targetProd && targetProd.coverPhotoId && d.removedPhotos.indexOf(targetProd.coverPhotoId) !== -1) {
        store.saveProduct(Object.assign({}, targetProd, { coverPhotoId: '', updatedAt: now }));
      }
      d.removedPhotos.forEach(function (photoId) { store.photoDelete(photoId); });
    }
    if (!existing && d.removeWish) {
      const targetWish = d.wishId ? store.wish(d.wishId) : store.wishByProduct(productId);
      if (targetWish) store.deleteWish(targetWish.id);
    }

    skipDiscardOnce = true;
    clearTimeout(draftSaveTimer);
    if (!existing) store.clearSavedDraft();
    else store.clearSavedEditRecordDraft();
    state.recordDraft = null;
    if (!existing) {
      const high = Number(item.score) >= 9;
      if (TJ.haptic) TJ.haptic(high ? [12, 24, 16, 20, 10] : [10, 20]);
      ui.burst({ count: high ? 24 : 14, spread: high ? 150 : 110 });
      TJ.toast(high ? '高分已记下！' : '记录已保存');
    } else {
      if (TJ.haptic) TJ.haptic(10);
      TJ.toast('记录已更新');
    }
    navigate('#record/' + item.id, true);
  }

  function saveProduct() {
    captureProductDraft();
    const d = state.productDraft;
    if (!d) return;
    const categoryId = d.categoryId;
    const brand = String(d.brand || '').trim();
    const name = String(d.name || '').trim();
    if (!categoryId) return TJ.setFormError('请选择品类');
    if (!brand || !name) return TJ.setFormError('请填写品牌和产品名称');
    const priceNum = String(d.price || '').trim() === '' ? null : Number(d.price);
    if (priceNum !== null && (!Number.isFinite(priceNum) || priceNum < 0)) {
      return TJ.setFormError('参考价需为合理数字');
    }

    const existing = d.id ? store.product(d.id) : null;
    const now = new Date().toISOString();
    const item = {
      id: existing ? existing.id : TJ.uid('prod'),
      name: name,
      brand: brand,
      categoryId: categoryId,
      ingredients: String(d.ingredients || '').trim(),
      intent: String(d.intent || '').trim(),
      tags: TJ.splitTags(d.tags),
      designer: String(d.designer || '').trim(),
      origin: String(d.origin || '').trim(),
      harvest: String(d.harvest || '').trim(),
      packaging: String(d.packaging || '').trim(),
      spec: String(d.spec || '').trim(),
      description: String(d.description || '').trim(),
      scenario: String(d.scenario || '').trim(),
      tradeoff: String(d.tradeoff || '').trim(),
      sourceType: String(d.sourceType || '').trim(),
      sourceNote: String(d.sourceNote || '').trim(),
      price: priceNum,
      currency: String(d.currency || 'CNY').trim().toUpperCase() || 'CNY',
      priceUnit: String(d.priceUnit || '').trim(),
      channel: String(d.channel || '').trim(),
      stockCount: String(d.stockCount === undefined || d.stockCount === null ? '' : d.stockCount).trim() === '' ? null : Math.max(0, Math.round(Number(d.stockCount) || 0)),
      shelfDays: String(d.shelfDays || '').trim() === '' ? 0 : Math.max(0, Math.round(Number(d.shelfDays) || 0)),
      openedAt: String(d.openedAt || '').trim(),
      barcode: String(d.barcode || '').replace(/[^0-9]/g, ''),
      color: TJ.safeColor(d.color, store.categoryColor(categoryId)),
      coverPhotoId: d.coverPhotoId || '',
      coverMode: d.coverMode || 'photo',
      fields: Object.assign({}, d.fields),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    };
    if (existing && existing.legacyId) item.legacyId = existing.legacyId;

    if (!store.saveProduct(item)) return;
    // 保存成功后才真正删除被替换掉的旧封面
    (d.replacedCoverIds || []).forEach(function (oldId) {
      if (oldId && oldId !== item.coverPhotoId && oldId.indexOf('cover_') === 0) {
        store.photoDelete(oldId);
      }
    });
    const alsoWish = !existing && Boolean(d.addWish);
    if (alsoWish) {
      store.saveWish({
        id: TJ.uid('wish'),
        productId: item.id,
        name: item.name,
        brand: item.brand,
        categoryId: item.categoryId,
        priority: 2,
        targetPrice: item.price !== null && item.price !== undefined ? item.price : null,
        note: '',
        createdAt: now
      });
    }
    state.productDraft = null;
    clearTimeout(productDraftSaveTimer);
    store.clearSavedProductDraft();
    TJ.toast(existing ? '档案已更新' : (alsoWish ? '已建档并加入想尝' : '档案已创建'));
    navigate('#product/' + item.id, true);
  }

  function saveWish(id) {
    const productId = TJ.val('w-product');
    const name = TJ.val('w-name');
    const brand = TJ.val('w-brand');
    const linked = productId ? store.product(productId) : null;
    if (!linked && !name) return TJ.setFormError('请关联已有产品，或填写名称');
    const targetRaw = TJ.val('w-target');
    const targetPrice = targetRaw === '' ? null : Number(targetRaw);
    if (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice < 0)) {
      return TJ.setFormError('目标价需为合理数字');
    }
    const existing = id ? store.wish(id) : null;
    const item = {
      id: existing ? existing.id : TJ.uid('wish'),
      productId: productId,
      name: name || (linked ? linked.name : ''),
      brand: brand || (linked ? linked.brand : ''),
      categoryId: TJ.val('w-category') || (linked ? linked.categoryId : 'coffee'),
      priority: Number(TJ.val('w-priority') || 2),
      targetPrice: targetPrice,
      note: TJ.val('w-note'),
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };
    if (store.saveWish(item)) {
      TJ.toast(existing ? '已更新想尝' : '已加入想尝');
      navigate('#wishlist', true);
    }
  }

  function saveCategory() {
    const name = TJ.val('c-name');
    if (!name) return TJ.setFormError('请填写分类名称');
    const editingId = state.editingCategoryId;
    const parentId = TJ.val('c-parent');
    if (editingId && parentId && store.isSelfOrDescendant(editingId, parentId)) {
      return TJ.setFormError('上级分类不能选自己或子分类');
    }
    const existing = editingId ? store.category(editingId) : null;
    const item = {
      id: existing ? existing.id : TJ.uid('cat'),
      name: name,
      parentId: parentId,
      profile: TJ.val('c-profile') || 'generic',
      color: TJ.safeColor(TJ.val('c-color'), '#8A5A3C'),
      custom: true
    };
    if (store.saveCategory(item)) {
      state.editingCategoryId = '';
      TJ.toast(existing ? '分类已更新' : '分类已添加');
      renderCurrentOnly();
    }
  }

  function saveField() {
    const label = TJ.val('cf-label');
    if (!label) return TJ.setFormError('请填写字段名');
    const type = TJ.val('cf-type') || 'text';
    const options = TJ.val('cf-options').split(/[,，、]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (type === 'select' && !options.length) return TJ.setFormError('下拉字段至少需要一个选项');
    const editingId = state.editingFieldId;
    const item = {
      id: editingId || TJ.uid('fld'),
      categoryId: TJ.val('cf-category'),
      where: TJ.val('cf-where') || 'product',
      label: label,
      type: type,
      options: type === 'select' ? options : []
    };
    if (store.saveCustomField(item)) {
      state.editingFieldId = '';
      TJ.toast(editingId ? '字段已更新' : '字段已添加');
      renderCurrentOnly();
    }
  }

  function savePurchase(productId) {
    const target = store.product(productId);
    if (!target) return;
    const at = TJ.val('buy-at') || TJ.today();
    const channel = TJ.val('buy-channel');
    const qty = Number(TJ.val('buy-qty') || 1);
    const totalRaw = TJ.val('buy-total');
    const totalPrice = totalRaw === '' ? NaN : Number(totalRaw);
    if (!Number.isFinite(qty) || qty < 1) return TJ.toast('数量至少为 1');
    if (!Number.isFinite(totalPrice) || totalPrice < 0) return TJ.toast('请填写合理的总价');
    const editingId = state.editingPurchaseId;
    const existing = editingId ? store.purchases().find(function (p) { return p.id === editingId; }) : null;
    const item = {
      id: existing ? existing.id : TJ.uid('buy'),
      productId: productId,
      at: at,
      channel: channel,
      quantity: Math.round(qty),
      totalPrice: totalPrice,
      currency: existing ? (existing.currency || target.currency || 'CNY') : (target.currency || 'CNY'),
      status: existing ? (existing.status || 'bought') : 'bought',
      note: TJ.val('buy-note')
    };
    if (store.savePurchase(item)) {
      state.purchaseOpenFor = '';
      state.editingPurchaseId = '';
      TJ.toast(existing ? '购买记录已更新' : '购买记录已保存');
      renderCurrentOnly();
    }
  }

  function syncClearButton(btnId, text) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.classList.toggle('is-hidden', !String(text || ''));
  }

  let lastPhotoStats = null;

  async function refreshPhotoStats() {
    const box = document.getElementById('photo-stats-box');
    if (!box) return;
    box.innerHTML = ui.loadingInline('正在统计本机照片…');
    const stats = await store.photoStats(draftPhotoIds());
    lastPhotoStats = stats;
    if (!document.getElementById('photo-stats-box')) return;
    const orphanHint = stats.orphanCount > 0
      ? '<p class="hint warn-hint">发现 ' + stats.orphanCount + ' 张未被引用的孤立照片（约 ' + TJ.formatBytes(stats.orphanBytes) + '），清理后可释放本机空间。</p>'
      : '<p class="hint">没有未被引用的孤立照片。</p>';
    const missingHint = stats.missingCount > 0
      ? '<p class="hint warn-hint">有 ' + stats.missingCount + ' 张记录引用的照片在本机缺失。</p>'
      : '';
    box.innerHTML = '<div class="specs photo-specs">'
      + ui.spec('已存照片', stats.totalEntries + ' 张（去重 ' + stats.uniqueCount + '）')
      + ui.spec('估算占用', TJ.formatBytes(stats.totalBytes))
      + ui.spec('记录引用', stats.referencedCount + ' 张')
      + ui.spec('孤立残留', stats.orphanCount + ' 张')
      + '</div>'
      + orphanHint
      + missingHint
      + (stats.orphanCount > 0
        ? '<button type="button" class="btn btn-ghost danger full btn-small import-toggle" data-act="clean-orphan-photos">清理 ' + stats.orphanCount + ' 张孤立照片（约 ' + TJ.formatBytes(stats.orphanBytes) + '）</button>'
        : '');
  }

  function deliverBackupFile(filename, content, mime) {
    const native = window.TastingNative;
    if (native && native.shareBackupFile) {
      TJ.toast('正在拉起系统分享…');
      const text = String(content);
      if (native.beginBackupFile && text.length > 512 * 1024) {
        const size = 512 * 1024;
        native.beginBackupFile(filename);
        for (let i = 0; i < text.length; i += size) native.appendBackupFile(filename, text.slice(i, i + size));
        native.finishBackupFile(filename);
        return;
      }
      native.shareBackupFile(filename, content);
      return;
    }
    const ok = TJ.downloadText(filename, content, mime);
    if (ok) TJ.toast('已触发下载：' + filename);
    else TJ.toast('当前环境不支持文件下载，请改用复制备份 JSON');
  }

  function openImportPreview(raw, sourceLabel) {
    const fail = function (msg) {
      if (sourceLabel || !document.getElementById('form-error')) TJ.toast(msg);
      else TJ.setFormError(msg);
    };
    const parsed = store.parseBackup(raw);
    if (parsed.error) return fail(parsed.error);
    const data = parsed.data;
    const isMerge = state.importMode !== 'replace';
    const photoText = parsed.photoCount > 0 ? '、' + parsed.photoCount + ' 张照片' : '';
    const preview = store.previewBackup(data, isMerge ? 'merge' : 'replace');
    const dropped = parsed.dropped || {};
    const droppedTotal = Object.keys(dropped).reduce(function (sum, key) { return sum + Number(dropped[key] || 0); }, 0);
    const droppedText = droppedTotal > 0 ? '已自动丢弃 ' + droppedTotal + ' 条缺字段的脏数据。' : '';
    const conflictText = isMerge && preview.categories
      ? '分类新增 ' + preview.categories.added + '、冲突 ' + preview.categories.conflicts + '（保留本机）；'
        + '自定义字段新增 ' + preview.customFields.added + '、冲突 ' + preview.customFields.conflicts + '（保留本机）。'
      : '';
    const previewText = isMerge
      ? '预计新增 ' + preview.addedProducts + ' 款产品、' + preview.addedRecords + ' 条记录、'
        + preview.addedWishes + ' 条想尝' + (preview.updated ? '，更新 ' + preview.updated + ' 项较新内容' : '') + '。' + conflictText
      : '将替换为 ' + preview.products + ' 款产品、' + preview.records + ' 条记录、' + preview.wishlist + ' 条想尝。';
    const prefix = sourceLabel ? ('来源：' + sourceLabel + '\n') : '';
    ui.confirmSheet({
      title: isMerge ? '确认合并导入备份？' : '确认覆盖恢复备份？',
      message: prefix + previewText + droppedText + (photoText ? '含' + photoText.slice(1) + '。' : '')
        + '恢复前会自动保存一份本机快照，失败会自动回滚，成功后可在设置里撤销。',
      confirmLabel: isMerge ? '确认合并' : '确认覆盖',
      danger: !isMerge,
      onConfirm: async function () {
        let msg = '';
        if (isMerge) {
          const m = await store.mergeBackup(data);
          if (!m.ok) { TJ.toast(m.error || '合并失败，已回滚到原数据'); return; }
          msg = '已合并：+' + m.addedProducts + ' 产品、+' + m.addedRecords + ' 记录' + (m.updated ? '、更新 ' + m.updated + ' 项' : '');
        } else {
          const res = await store.importBackup(data);
          if (!res.ok) { TJ.toast(res.error || '恢复失败，已回滚到原数据'); return; }
          msg = '备份已覆盖恢复';
        }
        if (parsed.photoCount > 0) {
          const res = await store.restorePhotos(parsed.photos);
          msg += res.failed
            ? '，恢复 ' + res.restored + ' 张照片（' + res.failed + ' 失败）'
            : '，含 ' + res.restored + ' 张照片';
        }
        state.showImport = false;
        TJ.toast(msg);
        navigate('#home', true);
      }
    });
  }

  function handleImportBackup() {
    const raw = TJ.val('backup-text');
    if (!raw) return TJ.setFormError('请先选择备份文件，或粘贴 JSON 内容');
    openImportPreview(raw, '');
  }

  function quickSigHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function maybeRunWebdavAutoBackup() {
    const native = window.TastingNative;
    if (!native || !native.webdavGetState || !native.webdavBeginUpload || !native.webdavFinishUploadEx) return;
    let wd = null;
    try { wd = JSON.parse(native.webdavGetState() || '{}'); } catch (err) { return; }
    if (!wd || !wd.configured || !wd.autoEnabled || wd.busy) return;
    const today = TJ.today();
    if (wd.lastAutoDate === today) return;
    const sig = quickSigHash(store.dataSignature ? store.dataSignature() : '');
    if (wd.lastAutoSig && wd.lastAutoSig === sig) return;
    const filename = 'tasting-journal-auto-' + today + '.json';
    const jsonText = JSON.stringify(store.exportBackup());
    if (!native.webdavBeginUpload(filename)) return;
    const step = 262144;
    for (let i = 0; i < jsonText.length; i += step) {
      if (!native.webdavAppendUpload(jsonText.slice(i, i + step))) return;
    }
    native.webdavFinishUploadEx(true, today, sig);
  }

  function uploadWebdavJson(filename, jsonText) {
    const native = window.TastingNative;
    if (!native || !native.webdavBeginUpload) return TJ.toast('当前环境不支持坚果云上传');
    const box = document.getElementById('webdav-status-box');
    if (box) box.textContent = '正在准备上传 ' + filename + '…';
    if (!native.webdavBeginUpload(filename)) return;
    const text = String(jsonText);
    const step = 262144;
    for (let i = 0; i < text.length; i += step) {
      if (!native.webdavAppendUpload(text.slice(i, i + step))) return;
    }
    native.webdavFinishUpload();
  }

  function readWebdavDownloadText(totalSize) {
    const native = window.TastingNative;
    const chunks = [];
    let offset = 0;
    let totalBytes = 0;
    const limit = Math.max(0, Number(totalSize) || 0);
    while (offset < limit || (limit === 0 && chunks.length < 200)) {
      const b64 = native.webdavReadDownloadChunk(offset, 393216);
      if (!b64) break;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      chunks.push(bytes);
      offset += bytes.length;
      totalBytes += bytes.length;
      if (bytes.length === 0) break;
    }
    if (native.webdavClearDownload) native.webdavClearDownload();
    const merged = new Uint8Array(totalBytes);
    let pos = 0;
    chunks.forEach(function (arr) { merged.set(arr, pos); pos += arr.length; });
    return new TextDecoder('utf-8').decode(merged);
  }

  // ---------- 路由与返回栈 ----------
  function isTab(head) {
    return TJ.TABS.some(function (tab) { return tab.id === head; });
  }

  function fallbackFor(head) {
    if (head === 'product' || head === 'product-edit' || head === 'compare') return '#library';
    if (head === 'record' || head === 'record-edit') return '#records';
    if (head === 'wish-new' || head === 'wish-edit') return '#wishlist';
    return '#home';
  }

  function navigate(hash, replace) {
    const target = hash.charAt(0) === '#' ? hash : ('#' + hash);
    if (replace) {
      try {
        history.replaceState(null, '', target);
      } catch (err) {
        location.hash = target;
        return;
      }
      route();
      return;
    }
    if (location.hash === target) route();
    else location.hash = target;
  }

  function performBack() {
    const currentHead = state.currentHead;
    const curHash = currentHead ? ('#' + currentHead + (state.currentParam ? '/' + state.currentParam : '')) : '';
    restoreScrollNext = true;
    navDirection = 'back';
    while (backStack.length > 0 && backStack[backStack.length - 1] === curHash) {
      backStack.pop();
    }
    if (backStack.length > 0) {
      const prev = backStack.pop();
      navigate(prev, true);
      return;
    }
    navigate(fallbackFor(currentHead), true);
  }

  function goBack() {
    if (isCurrentFormDirty()) {
      return ui.confirmSheet({
        title: '放弃未保存的改动？',
        message: '离开后当前编辑内容不会保留。',
        confirmLabel: '放弃离开',
        danger: true,
        onConfirm: function () {
          clearTimeout(draftSaveTimer);
          clearTimeout(productDraftSaveTimer);
          if (state.currentHead === 'record-edit' && state.recordDraft) {
            if (state.recordDraft.id) store.clearSavedEditRecordDraft();
            else store.clearSavedDraft();
          }
          if (state.currentHead === 'product-edit' && state.productDraft) {
            cleanupAbandonedProductCovers(state.productDraft);
            store.clearSavedProductDraft();
          }
          recordInitialSnap = '';
          productInitialSnap = '';
          performBack();
        }
      });
    }
    performBack();
  }

  function bindNavScrub(track) {
    if (!track || track.getAttribute('data-scrub-bound') === '1') return;
    track.setAttribute('data-scrub-bound', '1');
    let active = false;
    let scrubbing = false;
    let startX = 0;
    let hoverIdx = -1;
    let trackRect = null;

    track.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      active = true;
      scrubbing = false;
      startX = e.touches[0].clientX;
      trackRect = track.getBoundingClientRect();
      hoverIdx = lastTabIdx;
    }, { passive: true });

    track.addEventListener('touchmove', function (e) {
      if (!active || !trackRect || !e.touches || e.touches.length !== 1) return;
      const cx = e.touches[0].clientX;
      if (!scrubbing && Math.abs(cx - startX) < 8) return;
      scrubbing = true;
      e.preventDefault();
      const count = TJ.TABS.length;
      const slotW = Math.max(1, trackRect.width / count);
      const rawIdx = (cx - trackRect.left) / slotW - 0.5;
      let pct = rawIdx * 100;
      const maxPct = (count - 1) * 100;
      if (pct < 0) pct = -Math.pow(-pct, 0.72) * 1.1;
      else if (pct > maxPct) pct = maxPct + Math.pow(pct - maxPct, 0.72) * 1.1;
      const droplet = track.querySelector('.nav-droplet');
      if (droplet) {
        droplet.classList.add('is-scrubbing');
        droplet.style.transition = 'none';
        droplet.style.transform = 'translateX(' + pct.toFixed(1) + '%) scale(1.04, 0.95)';
      }
      const clamped = Math.max(0, Math.min(count - 1, Math.round(rawIdx)));
      if (clamped !== hoverIdx) {
        hoverIdx = clamped;
        if (TJ.haptic) TJ.haptic(5);
        track.querySelectorAll('a[data-nav-tab]').forEach(function (link, li) {
          link.classList.toggle('is-scrub-hover', li === clamped);
        });
      }
    }, { passive: false });

    function finish() {
      if (!active) return;
      active = false;
      const droplet = track.querySelector('.nav-droplet');
      track.querySelectorAll('a[data-nav-tab]').forEach(function (link) {
        link.classList.remove('is-scrub-hover');
      });
      if (droplet) {
        droplet.classList.remove('is-scrubbing');
        droplet.style.transition = '';
      }
      if (scrubbing) {
        scrubbing = false;
        suppressNavClickUntil = Date.now() + 320;
        const targetTab = TJ.TABS[hoverIdx];
        if (targetTab && targetTab.id !== state.currentHead) {
          navigate('#' + targetTab.id);
        } else if (droplet) {
          droplet.style.transform = 'translateX(' + (lastTabIdx * 100) + '%)';
        }
      }
    }

    track.addEventListener('touchend', finish, { passive: true });
    track.addEventListener('touchcancel', finish, { passive: true });
  }

  function renderNav(activeId) {
    if (!nav.querySelector('.nav-track')) {
      nav.innerHTML = '<div class="nav-track">'
        + '<span class="nav-droplet" aria-hidden="true"></span>'
        + TJ.TABS.map(function (tab) {
          return '<a href="#' + tab.id + '" data-nav-tab="' + tab.id + '" data-agent-id="nav-' + tab.id + '">'
            + '<span class="nav-symbol">' + ui.navIcon(tab.id) + '</span>'
            + '<span>' + tab.label + '</span></a>';
        }).join('')
        + '</div>';
      bindNavScrub(nav.querySelector('.nav-track'));
    }
    const idx = TJ.TABS.findIndex(function (tab) { return tab.id === activeId; });
    const droplet = nav.querySelector('.nav-droplet');
    if (droplet && idx >= 0) {
      if (idx !== lastTabIdx && TJ.haptic) {
        TJ.haptic(6);
      }
      droplet.style.transform = 'translateX(' + (idx * 100) + '%)';
      lastTabIdx = idx;
    }
    nav.querySelectorAll('a[data-nav-tab]').forEach(function (link) {
      link.classList.toggle('active', link.getAttribute('data-nav-tab') === activeId);
    });
    nav.style.display = activeId ? 'flex' : 'none';
    const scrim = document.getElementById('nav-scrim');
    if (scrim) scrim.style.display = activeId ? 'block' : 'none';
  }

  function renderCurrentOnly() {
    const scrollY = window.scrollY;
    route(true);
    window.scrollTo(0, scrollY);
  }

  function route(preserveScroll) {
    const fullHash = location.hash || '#home';
    const parts = fullHash.slice(1).split('/');
    const head = parts[0] || 'home';
    const param = parts[1] || '';

    // 离开 tab 进入子页时记住滚动位置
    if (!preserveScroll && isTab(state.currentHead) && !isTab(head)) {
      state.tabScroll[state.currentHead] = window.scrollY;
    }

    // 离开记录编辑页时回收本次新上传但未保存的照片并停止计时器
    if (state.currentHead === 'record-edit' && head !== 'record-edit') {
      if (!skipDiscardOnce) discardRecordDraftPhotos();
      skipDiscardOnce = false;
      state.recordDraft = null;
      recordInitialSnap = '';
      stopTimer(true);
    }
    if (state.currentHead === 'product-edit' && head !== 'product-edit') {
      state.productDraft = null;
      productInitialSnap = '';
    }
    if ((state.currentHead === 'settings' || state.currentHead === 'categories') && head !== 'settings' && head !== 'categories') {
      state.editingCategoryId = '';
      state.editingFieldId = '';
    }
    if (state.currentHead === 'product' && head !== 'product') {
      state.purchaseOpenFor = '';
      state.editingPurchaseId = '';
    }

    const prevHead = state.currentHead;
    const prevParam = state.currentParam;
    const prevHash = prevHead ? ('#' + prevHead + (prevParam ? '/' + prevParam : '')) : '';
    const nextHash = '#' + head + (param ? '/' + param : '');

    // 维护安全的无环页内返回栈与空间方向（Tab 区分左右滑动）
    if (!preserveScroll && nextHash !== prevHash) {
      if (isTab(head)) {
        backStack = [];
        if (isTab(prevHead) && navDirection !== 'back') {
          const pi = TJ.TABS.findIndex(function (t) { return t.id === prevHead; });
          const ni = TJ.TABS.findIndex(function (t) { return t.id === head; });
          navDirection = ni > pi ? 'tab-right' : (ni < pi ? 'tab-left' : 'tab');
        } else if (navDirection !== 'back') {
          navDirection = 'tab';
        }
      } else if (navDirection !== 'back') {
        navDirection = 'forward';
        if (prevHead && prevHead !== 'record-edit' && prevHead !== 'product-edit' && prevHead !== 'wish-new' && prevHead !== 'wish-edit') {
          const existingIdx = backStack.indexOf(prevHash);
          if (existingIdx >= 0) backStack = backStack.slice(0, existingIdx);
          backStack.push(prevHash);
          if (backStack.length > 8) backStack.shift();
        }
      }
    }

    const vtKind = (head === 'product' && param && isTab(prevHead))
      ? 'product-in'
      : ((prevHead === 'product' && prevParam && isTab(head))
        ? 'product-out'
        : ((head === 'record' && param && isTab(prevHead))
          ? 'record-in'
          : ((prevHead === 'record' && prevParam && isTab(head)) ? 'record-out' : '')));
    const useVt = !preserveScroll
      && !prefersReducedMotion
      && (Date.now() - bootAt) > 1500
      && typeof document.startViewTransition === 'function'
      && Boolean(vtKind);
    const vtTargetId = (vtKind === 'product-in' || vtKind === 'record-in') ? param : ((vtKind === 'product-out' || vtKind === 'record-out') ? prevParam : '');
    if (useVt && vtKind === 'product-in' && pendingVtProductId === param) {
      const srcCard = document.querySelector('[data-nav="#product/' + param + '"] .hub-bag');
      if (srcCard) srcCard.style.viewTransitionName = 'tj-hero-card';
    } else if (useVt && vtKind === 'product-out') {
      const oldHero = document.querySelector('.t-hero');
      if (oldHero) oldHero.style.viewTransitionName = 'tj-hero-card';
    } else if (useVt && vtKind === 'record-in' && pendingVtRecordId === param) {
      const srcRow = document.querySelector('[data-nav="#record/' + param + '"]');
      if (srcRow) srcRow.style.viewTransitionName = 'tj-hero-card';
    } else if (useVt && vtKind === 'record-out') {
      const oldRecHead = document.querySelector('.record-detail-head');
      if (oldRecHead) oldRecHead.style.viewTransitionName = 'tj-hero-card';
    }
    pendingVtProductId = '';
    pendingVtRecordId = '';

    state.currentHead = head;
    state.currentParam = param;
    store.saveLastRoute(nextHash);

    let html;
    if (isTab(head)) {
      state.tab = head;
      if (head === 'home') html = views.homeView(state);
      else if (head === 'records') html = views.recordsView(state);
      else if (head === 'library') html = views.libraryView(state);
      else html = views.wishlistView(state);
      renderNav(head);
    } else {
      if (head === 'product') html = views.productDetailView(param, state);
      else if (head === 'compare') html = views.compareView(param, parts[2] || '');
      else if (head === 'product-edit') {
        if (!state.productDraft || state.productDraft.id !== param) {
          state.productDraft = makeProductDraft(param);
          productInitialSnap = draftSnap(state.productDraft, 'product');
        }
        html = views.productFormView(state);
      } else if (head === 'record') {
        html = views.recordDetailView(param);
      } else if (head === 'record-edit') {
        if (!state.recordDraft || (param ? state.recordDraft.id !== param : Boolean(state.recordDraft.id))) {
          state.recordDraft = makeRecordDraft({ id: param });
          recordInitialSnap = draftSnap(state.recordDraft, 'record');
        }
        html = views.recordFormView(state);
      } else if (head === 'wish-new') {
        html = views.wishFormView('');
      } else if (head === 'wish-edit') {
        html = views.wishFormView(param);
      } else if (head === 'settings' || head === 'categories') {
        html = views.settingsView(state);
      } else {
        state.tab = 'home';
        html = views.homeView(state);
        renderNav('home');
        app.innerHTML = html;
        navDirection = 'tab';
        if (!preserveScroll) window.scrollTo(0, 0);
        return;
      }
      renderNav('');
    }

    function commitDom() {
      app.innerHTML = html;
      ui.enhanceSelects(app);
      if (ui.syncSegThumbs) ui.syncSegThumbs(app);
      if (useVt && vtTargetId) {
        if (vtKind === 'product-in') {
          const hero = document.querySelector('.t-hero');
          if (hero) hero.style.viewTransitionName = 'tj-hero-card';
        } else if (vtKind === 'product-out') {
          const destCard = document.querySelector('[data-nav="#product/' + vtTargetId + '"] .hub-bag');
          if (destCard) destCard.style.viewTransitionName = 'tj-hero-card';
        } else if (vtKind === 'record-in') {
          const recHead = document.querySelector('.record-detail-head');
          if (recHead) recHead.style.viewTransitionName = 'tj-hero-card';
        } else if (vtKind === 'record-out') {
          const destRow = document.querySelector('[data-nav="#record/' + vtTargetId + '"]');
          if (destRow) destRow.style.viewTransitionName = 'tj-hero-card';
        }
      }
      if (!preserveScroll) {
        app.classList.remove('page-enter', 'page-enter-tab', 'page-enter-tab-left', 'page-enter-tab-right', 'page-enter-forward', 'page-enter-back');
        if (!useVt) {
          void app.offsetWidth;
          const enterCls = navDirection === 'forward'
            ? 'page-enter-forward'
            : (navDirection === 'back'
              ? 'page-enter-back'
              : (navDirection === 'tab-right'
                ? 'page-enter-tab-right'
                : (navDirection === 'tab-left' ? 'page-enter-tab-left' : 'page-enter-tab')));
          app.classList.add(enterCls);
        }
        navDirection = 'tab';
        const wasRestore = restoreScrollNext;
        if (restoreScrollNext && isTab(head)) {
          window.scrollTo(0, state.tabScroll[head] || 0);
        } else {
          window.scrollTo(0, 0);
        }
        restoreScrollNext = false;
        if (!wasRestore) ui.animateCounters(app);
      }
      if (head === 'record-edit') {
        refreshDraftPhotos();
        const disp = document.getElementById('brew-timer-display');
        const curSec = currentTimerSeconds();
        if (disp) disp.textContent = formatTimer(curSec);
        const tbtn = document.getElementById('brew-timer-toggle');
        if (tbtn) tbtn.textContent = timerInterval ? '暂停' : '开始';
        syncTimerRing(curSec);
      }
      if (head === 'settings' && state.settingsTab === 'data') refreshPhotoStats();
      hydratePhotos();
      updateScrollChrome();
    }

    if (useVt) {
      try {
        const vt = document.startViewTransition(commitDom);
        if (vt) {
          if (vt.ready && vt.ready.catch) vt.ready.catch(function () {});
          if (vt.updateCallbackDone && vt.updateCallbackDone.catch) vt.updateCallbackDone.catch(function () {});
          if (vt.finished && vt.finished.finally) {
            vt.finished.finally(function () {
              document.querySelectorAll('[style*="view-transition-name"]').forEach(function (n) {
                n.style.viewTransitionName = '';
              });
            }).catch(function () {});
          }
        }
      } catch (err) {
        commitDom();
      }
    } else {
      commitDom();
    }
  }

  function runWithFlip(selector, mutateFn) {
    if (prefersReducedMotion) {
      mutateFn();
      return;
    }
    const beforeEl = document.querySelector(selector);
    const oldRects = Object.create(null);
    if (beforeEl) {
      const items = beforeEl.querySelectorAll('[data-nav]');
      const lim = Math.min(items.length, 24);
      for (let i = 0; i < lim; i += 1) {
        const key = items[i].getAttribute('data-nav');
        if (key) oldRects[key] = items[i].getBoundingClientRect();
      }
    }
    mutateFn();
    const afterEl = document.querySelector(selector);
    if (!afterEl) return;
    const nextItems = afterEl.querySelectorAll('[data-nav]');
    const lim2 = Math.min(nextItems.length, 24);
    const moved = [];
    const added = [];
    // 先读后写，避免逐项强制重排
    for (let i = 0; i < lim2; i += 1) {
      const node = nextItems[i];
      const key = node.getAttribute('data-nav');
      const prev = key ? oldRects[key] : null;
      if (prev) {
        const cur = node.getBoundingClientRect();
        const dx = prev.left - cur.left;
        const dy = prev.top - cur.top;
        if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
          moved.push({ node: node, dx: dx, dy: dy });
        }
      } else {
        added.push(node);
      }
    }
    if (!moved.length && !added.length) {
      flashListSwap(selector);
      return;
    }
    for (let m = 0; m < moved.length; m += 1) {
      const it = moved[m];
      it.node.style.transition = 'none';
      it.node.style.transform = 'translate3d(' + it.dx.toFixed(1) + 'px, ' + it.dy.toFixed(1) + 'px, 0)';
    }
    for (let a = 0; a < added.length; a += 1) {
      added[a].classList.add('flip-item-enter');
      added[a].style.animationDelay = Math.min(180, a * 28) + 'ms';
    }
    void afterEl.offsetWidth;
    const release = function () {
      for (let m = 0; m < moved.length; m += 1) {
        const node = moved[m].node;
        node.style.transition = 'transform 0.4s var(--spring-smooth)';
        node.style.transform = 'translate3d(0, 0, 0)';
      }
      setTimeout(function () {
        for (let m = 0; m < moved.length; m += 1) {
          moved[m].node.style.transition = '';
          moved[m].node.style.transform = '';
        }
        for (let a = 0; a < added.length; a += 1) {
          added[a].classList.remove('flip-item-enter');
          added[a].style.animationDelay = '';
        }
      }, 460);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(release);
    else release();
  }

  function flashListSwap(selector) {
    const el = document.querySelector(selector);
    if (!el) return;
    el.classList.remove('list-swap-in');
    void el.offsetWidth;
    el.classList.add('list-swap-in');
  }

  const STICKY_TITLES = {
    home: '品鉴手记',
    records: '品鉴',
    library: '图鉴',
    wishlist: '想尝'
  };
  let scrollRaf = 0;
  const hasNativeScrollTimeline = Boolean(window.CSS && CSS.supports && CSS.supports('(animation-timeline: scroll()) and (animation-range: 0px 10px)'));
  const prefersReducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function updateScrollChrome() {
    const y = window.scrollY || window.pageYOffset || 0;
    const bar = document.getElementById('sticky-mini-bar');
    if (bar) {
      const title = STICKY_TITLES[state.currentHead] || '';
      const show = Boolean(title && y > 76);
      if (show && bar.textContent !== title) bar.textContent = title;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    const topScrim = document.getElementById('top-scrim');
    if (topScrim) {
      topScrim.classList.toggle('is-visible', y > 28);
    }
    if (!prefersReducedMotion) {
      const clampedY = Math.round(Math.min(240, Math.max(0, y)));
      if (clampedY !== lastScrollY && app) {
        lastScrollY = clampedY;
        // 直接写到顶部 1–2 个元素而非父级 --scroll-y；回到顶部时清空内联属性释放合成层
        const headEl = app.querySelector(':scope > .page-head');
        if (headEl) {
          if (clampedY === 0) {
            headEl.style.opacity = '';
            headEl.style.transform = '';
          } else {
            const headOp = 1 - Math.min(1, Math.max(0, (clampedY - 8) / 86)) * 0.45;
            const headTy = Math.min(1, clampedY / 140) * -8;
            headEl.style.opacity = headOp.toFixed(3);
            headEl.style.transform = 'translate3d(0, ' + headTy.toFixed(2) + 'px, 0)';
          }
        }
        const quickEl = app.querySelector(':scope > .t-quick');
        if (quickEl) {
          if (clampedY === 0) {
            quickEl.style.transform = '';
          } else {
            const qy = Math.min(180, clampedY);
            quickEl.style.transform = 'translate3d(0, ' + (qy * 0.08).toFixed(2) + 'px, 0) scale(' + (1 - qy * 0.00018).toFixed(5) + ')';
          }
        }
        const heroEl = app.querySelector(':scope > .t-hero');
        if (heroEl) {
          if (clampedY === 0) {
            heroEl.style.transform = '';
          } else {
            const hy = Math.min(220, clampedY);
            heroEl.style.transform = 'translate3d(0, ' + (hy * 0.07).toFixed(2) + 'px, 0) scale(' + (1 - hy * 0.00016).toFixed(5) + ')';
          }
        }
        // 量化至 6° 步长才更新 :root 变量，避免每像素滚动触发整棵 DOM 样式重算
        const rimDeg = 126 + Math.round((clampedY * 0.45) / 6) * 6;
        if (rimDeg !== lastRimDeg) {
          lastRimDeg = rimDeg;
          document.documentElement.style.setProperty('--rim-angle', rimDeg + 'deg');
        }
      }
      if (state.currentHead === 'product' && !hasNativeScrollTimeline && y <= 260) {
        const sticker = document.querySelector('.hero-sticker-img');
        if (sticker) {
          if (y <= 0) {
            sticker.style.transform = '';
          } else {
            const shift = Math.min(28, Math.max(-6, y * 0.14));
            const rot = 2.5 + Math.min(3.5, Math.max(-1, y * 0.015));
            sticker.style.transform = 'translate3d(0, calc(-50% + ' + shift.toFixed(1) + 'px), 0) rotate(' + rot.toFixed(2) + 'deg)';
          }
        }
      }
    }
  }

  // 子页左边缘右滑跟手返回（iOS Interactive Edge-Swipe Back）
  function bindEdgeSwipeBack() {
    let active = false;
    let lockedX = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastT = 0;
    let vx = 0;
    let dx = 0;

    document.addEventListener('touchstart', function (e) {
      if (active || prefersReducedMotion || !e.touches || e.touches.length !== 1) return;
      if (isTab(state.currentHead)) return;
      if (document.body && document.body.classList.contains('has-modal')) return;
      const sx = e.touches[0].clientX;
      if (sx > 28) return;
      active = true;
      lockedX = false;
      startX = lastX = sx;
      startY = e.touches[0].clientY;
      lastT = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      vx = 0;
      dx = 0;
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!active || !e.touches || e.touches.length !== 1 || !app) return;
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;
      const ddx = cx - startX;
      const ddy = cy - startY;
      if (!lockedX) {
        if (Math.abs(ddy) > 10 && Math.abs(ddy) > Math.abs(ddx)) {
          active = false;
          return;
        }
        if (ddx > 10) {
          lockedX = true;
          app.style.transition = 'none';
          app.classList.add('is-edge-swiping');
        } else {
          return;
        }
      }
      e.preventDefault();
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = Math.max(1, now - lastT);
      vx = (cx - lastX) / dt;
      lastX = cx;
      lastT = now;
      dx = Math.max(0, ddx);
      app.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, 0, 0)';
      app.style.opacity = String(Math.max(0.72, 1 - dx / 920));
    }, { passive: false });

    function finish(e) {
      if (!active) return;
      const wasLocked = lockedX;
      active = false;
      lockedX = false;
      if (!wasLocked || !app) return;
      const cancelled = Boolean(e && e.type === 'touchcancel');
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const effVx = (now - lastT > 50) ? 0 : vx;
      const flickedBack = effVx < -0.15;
      const shouldBack = !cancelled && !flickedBack && (dx > 96 || (effVx > 0.42 && dx > 28));
      if (shouldBack) {
        app.style.transition = 'transform 0.2s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.18s var(--ease-out)';
        app.style.transform = 'translate3d(42%, 0, 0)';
        app.style.opacity = '0.5';
        setTimeout(function () {
          app.style.transition = '';
          app.style.transform = '';
          app.style.opacity = '';
          app.classList.remove('is-edge-swiping');
          handleBack();
        }, 160);
      } else {
        app.style.transition = 'transform 0.34s var(--spring-snappy), opacity 0.24s var(--ease-out)';
        app.style.transform = 'translate3d(0, 0, 0)';
        app.style.opacity = '1';
        setTimeout(function () {
          app.style.transition = '';
          app.style.transform = '';
          app.style.opacity = '';
          app.classList.remove('is-edge-swiping');
        }, 360);
      }
      dx = 0;
      vx = 0;
    }

    document.addEventListener('touchend', finish, { passive: true });
    document.addEventListener('touchcancel', finish, { passive: true });
  }
  bindEdgeSwipeBack();

  // 1–10 分评分栏手指按住滑动连选
  function bindScoreScrub() {
    let scrubbing = false;
    let lastVal = '';

    function applyAt(x, y) {
      const hit = document.elementFromPoint(x, y);
      const pill = hit && hit.closest ? hit.closest('.score-pill') : null;
      if (!pill || !state.recordDraft) return;
      const val = pill.dataset.value || '';
      if (!val || val === lastVal) return;
      lastVal = val;
      state.recordDraft.score = val;
      if (TJ.haptic) TJ.haptic(Number(val) >= 9 ? [10, 22, 12] : 5);
      document.querySelectorAll('.score-pill').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.value === val);
      });
      schedulePersistDraft();
    }

    document.addEventListener('touchstart', function (e) {
      const row = e.target && e.target.closest ? e.target.closest('.score-row') : null;
      if (!row || !e.touches || e.touches.length !== 1) return;
      scrubbing = true;
      lastVal = state.recordDraft ? String(state.recordDraft.score || '') : '';
      applyAt(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
      if (!scrubbing || !e.touches || e.touches.length !== 1) return;
      e.preventDefault();
      applyAt(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    function endScrub() {
      scrubbing = false;
      lastVal = '';
    }
    document.addEventListener('touchend', endScrub, { passive: true });
    document.addEventListener('touchcancel', endScrub, { passive: true });
  }
  bindScoreScrub();

  // 液态玻璃表面实时镜面高光（仅写 CSS 变量，零布局重排）
  function bindSpecularSheen() {
    if (prefersReducedMotion) return;
    document.addEventListener('pointermove', function (e) {
      const card = e.target && e.target.closest ? e.target.closest('.t-quick, .t-hero, .bottom-nav, .modal-sheet') : null;
      if (!card) return;
      specPending = { card: card, x: e.clientX, y: e.clientY };
      if (specRaf) return;
      specRaf = requestAnimationFrame(function () {
        specRaf = 0;
        if (!specPending || !specPending.card.isConnected) return;
        const r = specPending.card.getBoundingClientRect();
        const px = Math.max(0, Math.min(100, ((specPending.x - r.left) / Math.max(1, r.width)) * 100));
        const py = Math.max(0, Math.min(100, ((specPending.y - r.top) / Math.max(1, r.height)) * 100));
        specPending.card.style.setProperty('--spec-x', px.toFixed(1) + '%');
        specPending.card.style.setProperty('--spec-y', py.toFixed(1) + '%');
        specPending.card.style.setProperty('--spec-o', '1');
      });
    }, { passive: true });
    document.addEventListener('pointerleave', function (e) {
      const card = e.target && e.target.closest ? e.target.closest('.t-quick, .t-hero, .bottom-nav, .modal-sheet') : null;
      if (card) card.style.setProperty('--spec-o', '0');
    }, true);
    document.addEventListener('pointerup', function () {
      document.querySelectorAll('.t-quick, .t-hero, .bottom-nav, .modal-sheet').forEach(function (card) {
        card.style.setProperty('--spec-o', '0');
      });
    }, { passive: true });
  }
  bindSpecularSheen();

  // ---------- 全局事件委托 ----------
  document.addEventListener('click', function (event) {
    // 拦截外链：本地离线版一律只复制并提示
    const link = event.target.closest('a[href]');
    if (link) {
      if (Date.now() < suppressNavClickUntil && link.hasAttribute('data-nav-tab')) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const href = link.getAttribute('href') || '';
      if (link.getAttribute('download') != null && /^(blob:|data:)/i.test(href)) return;
      event.preventDefault();
      event.stopPropagation();
      if (/^(https?:)?\/\//i.test(href) || href.indexOf('mailto:') === 0) {
        TJ.copyText(href, '外部链接已复制，请在浏览器中打开');
        return;
      }
      if (href.charAt(0) !== '#') {
        TJ.toast('仅支持应用内页面');
        return;
      }
      navigate(href);
      return;
    }

    // 弹窗遮罩关闭
    if (event.target.id === 'modal-root') {
      ui.closeModal();
      return;
    }

    // 大图遮罩关闭
    if (event.target.id === 'photo-viewer' || event.target.id === 'photo-viewer-stage') {
      if (TJ.photoViewer) TJ.photoViewer.close();
      return;
    }

    // 交互按钮
    const el = event.target.closest('[data-act]');
    if (el) {
      const act = el.dataset.act;
      const id = el.dataset.id || '';

      if (act === 'toast-action') return TJ.runToastAction(el.dataset.toastId || '');
      if (act === 'modal-cancel') return ui.closeModal();
      if (act === 'modal-confirm') return ui.runModalConfirm();
      if (act === 'sheet-pick-option') return ui.pickSelectSheetOption(Number(el.dataset.index));
      if (act === 'pick-field-pill') {
        const targetId = el.dataset.target || '';
        const nextVal = el.dataset.value || '';
        const hidden = document.getElementById(targetId);
        if (!hidden) return;
        const toggleOff = hidden.value === nextVal;
        hidden.value = toggleOff ? '' : nextVal;
        const group = el.parentElement;
        if (group) {
          group.querySelectorAll('.opt-pill').forEach(function (btn) {
            btn.classList.toggle('active', !toggleOff && btn.dataset.value === nextVal);
          });
        }
        if (state.currentHead === 'record-edit' && state.recordDraft) {
          captureRecordDraft();
          schedulePersistDraft();
        }
        if (state.currentHead === 'product-edit' && state.productDraft && targetId === 'pf_form') {
          captureProductDraft();
          const holder = document.getElementById('category-fields');
          if (holder) {
            holder.innerHTML = views.productCategoryFieldsHtml(state.productDraft.categoryId, state.productDraft.fields);
            ui.enhanceSelects(holder);
          }
        }
        if (state.currentHead === 'product-edit' && state.productDraft) {
          schedulePersistProductDraft();
        }
        return;
      }
      if (act === 'open-color-sheet') {
        const targetId = el.dataset.target || '';
        const curInput = document.getElementById(targetId);
        colorSheetValue = TJ.safeColor(curInput ? curInput.value : '#C64A2E', '#C64A2E').toUpperCase();
        return ui.openColorSheet(targetId, function (hex) {
          if (targetId === 'p-color' && state.productDraft) {
            state.productDraft.color = hex;
            state.productDraft.manualColor = true;
            syncDraftCoverPreviewColor(hex);
            schedulePersistProductDraft();
          }
        });
      }
      if (act === 'sheet-pick-color') {
        const hex = syncColorPreview(el.dataset.color || '#C64A2E');
        const hexIn = document.getElementById('color-hex-input');
        if (hexIn) hexIn.value = hex;
        el.parentElement.querySelectorAll('.color-grid-dot').forEach(function (dot) {
          const dotHex = (dot.dataset.color || '').toUpperCase();
          const isOn = dotHex === hex;
          const tick = TJ.colorTheme(dotHex, '#C64A2E').ink;
          dot.classList.toggle('active', isOn);
          dot.innerHTML = isOn ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + tick + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>' : '';
        });
        return;
      }
      if (act === 'sheet-tone') {
        colorSheetTone = { sat: Number(el.dataset.sat || 52), lit: Number(el.dataset.lit || 44) };
        el.parentElement.querySelectorAll('.tone-btn').forEach(function (b) { b.classList.toggle('active', b === el); });
        const hueEl = document.getElementById('color-hue-range');
        const hex = syncColorPreview(ui.hslToHex(Number(hueEl ? hueEl.value : 18), colorSheetTone.sat, colorSheetTone.lit));
        const hexIn = document.getElementById('color-hex-input');
        if (hexIn) hexIn.value = hex;
        return;
      }
      if (act === 'sheet-confirm-color') {
        const hexIn = document.getElementById('color-hex-input');
        const raw = hexIn ? hexIn.value.trim() : colorSheetValue;
        const valid = /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : colorSheetValue;
        ui.applyColorSheetValue(valid);
        ui.closeModal();
        return;
      }
      if (act === 'copy-text') {
        const text = el.dataset.text || '';
        if (text) TJ.copyText(text, '链接已复制');
        return;
      }
      if (act === 'scroll-top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (act === 'back') return goBack();
      if (act === 'tab') return navigate('#' + (el.dataset.tab || 'home'));
      if (act === 'settings-tab') {
        state.settingsTab = el.dataset.value || 'general';
        renderCurrentOnly();
        if (state.settingsTab === 'data') refreshPhotoStats();
        return;
      }
      if (act === 'open-settings' || act === 'open-categories') {
        state.settingsTab = el.dataset.tab || (act === 'open-categories' ? 'schema' : 'general');
        return navigate('#settings');
      }
      if (act === 'quick-search') return ui.quickSearchSheet();
      if (act === 'quick-search-jump') {
        const href = el.dataset.href || '';
        ui.closeModal();
        if (href) navigate(href);
        return;
      }
      if (act === 'quick-pk') {
        const self = store.product(id);
        if (!self) return;
        const stats = store.recordStatsMap();
        const peers = store.products().filter(function (p) { return p.id !== self.id; });
        const sameCat = peers.filter(function (p) { return p.categoryId === self.categoryId; });
        const pool = sameCat.length ? sameCat : peers;
        if (!pool.length) return TJ.toast('至少需要 2 款产品才能发起对比');
        pool.sort(function (a, b) {
          const sa = stats[a.id] ? stats[a.id].count : 0;
          const sb = stats[b.id] ? stats[b.id].count : 0;
          return sb - sa;
        });
        return navigate('#compare/' + self.id + '/' + pool[0].id);
      }
      if (act === 'footprint-day') {
        const dateKey = el.dataset.date || '';
        if (!dateKey) return;
        const hits = store.records().filter(function (r) { return String(r.at || '').slice(0, 10) === dateKey; });
        return ui.openFootprintDaySheet(dateKey, hits);
      }
      if (act === 'open-footprint-record') {
        ui.closeModal();
        return navigate('#record/' + id);
      }
      if (act === 'open-draw-picker' || act === 'draw-filter' || act === 'draw-reroll') {
        const mode = el.dataset.mode || 'all';
        const stats = store.recordStatsMap();
        const pool = store.products().filter(function (p) {
          if (mode === 'stock') {
            const st = store.pantryStatusOf(p);
            return Boolean(st && st.stockCount !== null && st.stockCount > 0);
          }
          if (mode === 'untasted') return !(stats[p.id] && stats[p.id].count > 0);
          if (mode === 'fav') {
            const s = stats[p.id];
            return Boolean(s && s.avgNum >= 8 && s.repurchaseYes > 0);
          }
          return true;
        });
        let pick = null;
        if (pool.length === 1) pick = pool[0];
        else if (pool.length > 1) {
          pick = pool[Math.floor(Math.random() * pool.length)];
          if (pick.id === state.lastDrawId) {
            pick = pool[(pool.indexOf(pick) + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
          }
        }
        state.lastDrawId = pick ? pick.id : '';
        if (act === 'draw-reroll' && pool.length > 1 && !prefersReducedMotion && !drawSpinning) {
          drawSpinning = true;
          const steps = [65, 105, 165];
          const frames = [];
          for (let f = 0; f < steps.length; f += 1) {
            frames.push(pool[Math.floor(Math.random() * pool.length)]);
          }
          const runStep = function (si) {
            if (si >= frames.length) {
              drawSpinning = false;
              if (TJ.haptic) TJ.haptic([10, 22, 12]);
              ui.openDrawSheet(mode, pool.length, pick);
              const winCard = document.querySelector('.draw-card-preview');
              if (winCard && winCard.getBoundingClientRect) {
                const wr = winCard.getBoundingClientRect();
                ui.burst({ x: wr.left + wr.width / 2, y: wr.top + wr.height / 2, count: 14, spread: 96 });
              }
              return;
            }
            const fp = frames[si];
            const elNow = document.querySelector('.draw-card-preview');
            if (elNow && fp) {
              const ct = TJ.colorTheme(store.productColor(fp), '#7C5338');
              elNow.style.background = ct.gradient;
              elNow.style.color = ct.ink;
              const b = elNow.querySelector('b');
              const sm = elNow.querySelector('small');
              if (b) b.textContent = fp.name;
              if (sm) sm.textContent = fp.brand || store.categoryName(fp.categoryId);
              elNow.classList.remove('is-flip');
              void elNow.offsetWidth;
              elNow.classList.add('is-flip');
            }
            if (TJ.haptic) TJ.haptic(6);
            setTimeout(function () { runStep(si + 1); }, steps[si]);
          };
          runStep(0);
          return;
        }
        if (TJ.haptic) TJ.haptic(act === 'draw-reroll' ? [8, 20, 10] : 8);
        return ui.openDrawSheet(mode, pool.length, pick);
      }
      if (act === 'draw-record') {
        ui.closeModal();
        state.recordDraft = makeRecordDraft({ productId: id });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }
      if (act === 'draw-open-product') {
        ui.closeModal();
        return navigate('#product/' + id);
      }
      if (act === 'shuffle-pick') {
        const list = store.products();
        if (list.length > 1) {
          let next = state.homePickId;
          while (next === state.homePickId) {
            next = list[Math.floor(Math.random() * list.length)].id;
          }
          state.homePickId = next;
        }
        return renderCurrentOnly();
      }

      // 品鉴筛选
      if (act === 'record-view') {
        state.recordView = el.dataset.value;
        renderCurrentOnly();
        if (state.recordView === 'insights') ui.animateCounters(app);
        return;
      }
      if (act === 'record-category') { state.records.categoryId = id; state.records.limit = 30; runWithFlip('#record-results', function () { renderCurrentOnly(); }); return; }
      if (act === 'record-mode') { state.records.mode = el.dataset.value || 'all'; state.records.limit = 30; runWithFlip('#record-results', function () { renderCurrentOnly(); }); return; }
      if (act === 'more-records') {
        state.records.limit = (state.records.limit || 30) + 30;
        const elBox = document.getElementById('record-results');
        if (elBox) { elBox.innerHTML = views.timelineResults(state); ui.enhanceSelects(elBox); hydratePhotos(); }
        return;
      }
      if (act === 'clear-record-search') { state.records.keyword = ''; state.records.limit = 30; return renderCurrentOnly(); }
      if (act === 'library-category') { state.library.categoryId = id; state.library.origin = ''; state.library.limit = 30; runWithFlip('#library-results', function () { renderCurrentOnly(); }); return; }
      if (act === 'open-origin-sheet') {
        const originCounts = Object.create(null);
        store.products().forEach(function (item) {
          if (!store.inCategory(item.categoryId, state.library.categoryId)) return;
          const orig = String(item.origin || '').trim();
          if (orig) originCounts[orig] = (originCounts[orig] || 0) + 1;
        });
        const items = Object.keys(originCounts).sort(function (a, b) {
          return originCounts[b] - originCounts[a];
        }).map(function (orig) { return { origin: orig, count: originCounts[orig] }; });
        return ui.openOriginSheet(items, state.library.origin || '');
      }
      if (act === 'library-origin') {
        const nextOrig = el.dataset.origin || '';
        const fromModal = el.dataset.closeModal === '1';
        if (fromModal) {
          state.library.origin = nextOrig;
          ui.closeModal();
        } else {
          state.library.origin = state.library.origin === nextOrig ? '' : nextOrig;
        }
        state.library.limit = 30;
        runWithFlip('#library-results', function () { renderCurrentOnly(); });
        return;
      }
      if (act === 'library-tasted') { state.library.tastedFilter = el.dataset.value || 'all'; state.library.limit = 30; runWithFlip('#library-results', function () { renderCurrentOnly(); }); return; }
      if (act === 'more-library') {
        state.library.limit = (state.library.limit || 30) + 30;
        const elBox = document.getElementById('library-results');
        if (elBox) { elBox.innerHTML = views.libraryResults(state); ui.enhanceSelects(elBox); hydratePhotos(); }
        return;
      }
      if (act === 'toggle-pk') {
        state.pkMode = !state.pkMode;
        if (!state.pkMode) state.pkIds = [];
        return renderCurrentOnly();
      }
      if (act === 'restart-pk') {
        state.pkMode = true;
        state.pkIds = [];
        return navigate('#library');
      }
      if (act === 'pk-toggle') {
        const idx = state.pkIds.indexOf(id);
        if (idx >= 0) {
          state.pkIds.splice(idx, 1);
          return renderCurrentOnly();
        }
        state.pkIds.push(id);
        if (state.pkIds.length >= 2) {
          const pair = state.pkIds.slice(0, 2);
          state.pkMode = false;
          state.pkIds = [];
          return navigate('#compare/' + pair[0] + '/' + pair[1]);
        }
        TJ.toast('已选第 1 款，再挑 1 款即可对比');
        return renderCurrentOnly();
      }
      if (act === 'clear-library-search') { state.library.keyword = ''; state.library.origin = ''; return renderCurrentOnly(); }
      if (act === 'wishlist-category') { state.wishlistFilter = id; return renderCurrentOnly(); }
      if (act === 'filter-tag') {
        state.library.keyword = el.dataset.tag || '';
        state.library.categoryId = 'all';
        return navigate('#library');
      }

      // 主题 / 纸张色系 / 封面 / 海报 / 计时器
      if (act === 'set-theme' || act === 'set-paper') {
        const nextVal = el.dataset.value;
        const isPaper = act === 'set-paper';
        if (TJ.haptic) TJ.haptic(8);
        const applyChange = function () {
          if (isPaper) {
            store.setPaper(nextVal);
            if (store.getTheme() === 'dark') store.setTheme('light');
          } else {
            store.setTheme(nextVal);
          }
          renderCurrentOnly();
        };
        if (!prefersReducedMotion && typeof document.startViewTransition === 'function' && el.getBoundingClientRect) {
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const maxR = Math.hypot(Math.max(cx, (window.innerWidth || 390) - cx), Math.max(cy, (window.innerHeight || 844) - cy));
          document.documentElement.classList.add('is-theme-vt');
          try {
            const vt = document.startViewTransition(applyChange);
            const clearVtCls = function () {
              document.documentElement.classList.remove('is-theme-vt');
            };
            const vtGuard = setTimeout(clearVtCls, 620);
            if (vt && vt.ready) {
              vt.ready.then(function () {
                document.documentElement.animate(
                  { clipPath: ['circle(0px at ' + cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px)', 'circle(' + Math.ceil(maxR) + 'px at ' + cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px)'] },
                  { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
                );
              }).catch(function () {});
            }
            if (vt && vt.finished) {
              vt.finished.finally(function () {
                clearTimeout(vtGuard);
                clearVtCls();
              }).catch(function () {});
            }
          } catch (err) {
            document.documentElement.classList.remove('is-theme-vt');
            applyChange();
          }
        } else {
          applyChange();
        }
        TJ.toast(isPaper ? '纸张色系已切换' : '主题已切换');
        return;
      }
      if (act === 'set-product-cover') {
        const pid = el.dataset.productId || '';
        const photoId = el.dataset.photoId || '';
        const prod = store.product(pid);
        if (!prod || !photoId) return;
        const prevId = prod.coverPhotoId || '';
        const updated = Object.assign({}, prod, { coverPhotoId: photoId, coverMode: 'photo', updatedAt: new Date().toISOString() });
        if (store.saveProduct(updated)) {
          if (prevId && prevId !== photoId && prevId.indexOf('cover_') === 0) store.photoDelete(prevId);
          TJ.toast('已设为产品封面');
          renderCurrentOnly();
        }
        return;
      }
      if (act === 'cutout-record-photo') {
        const pid = el.dataset.productId || '';
        const photoId = el.dataset.photoId || '';
        const prod = store.product(pid);
        if (!prod || !photoId) return;
        TJ.toast('正在载入图片…');
        store.photoGet(photoId).then(function (dataUrl) {
          if (!dataUrl) {
            TJ.clearLoadingToasts();
            return TJ.toast('照片读取失败');
          }
          return openCoverStudioFromUrl(dataUrl, prod.id, store.productColor(prod));
        }).catch(function (err) {
          TJ.clearLoadingToasts();
          TJ.toast((err && err.message) || '照片读取失败');
        });
        return;
      }
      if (act === 'open-product-style-sheet') {
        const prod = store.product(id);
        if (prod) ui.openProductStyleSheet(prod);
        return;
      }
      if (act === 'edit-product-color') {
        const prod = store.product(id);
        if (!prod) return;
        const initHex = TJ.safeColor(store.productColor(prod), '#C64A2E').toUpperCase();
        colorSheetValue = initHex;
        return ui.openColorSheet('', function (hex) {
          const fresh = store.product(prod.id);
          if (!fresh) return;
          fresh.color = hex;
          fresh.manualColor = true;
          store.saveProduct(fresh);
          renderCurrentOnly();
          TJ.toast('已更新卡片主色');
        }, { initialColor: initHex });
      }
      if (act === 'upload-product-cover') {
        if (el.dataset.closeModal === '1') ui.closeModal();
        if (state.currentHead === 'record-edit') captureRecordDraft();
        else if (state.currentHead === 'product-edit') captureProductDraft();
        const targetId = id || '__draft__';
        const prod = targetId !== '__draft__' ? store.product(targetId) : null;
        const color = prod
          ? store.productColor(prod)
          : (state.productDraft ? TJ.safeColor(state.productDraft.color, store.categoryColor(state.productDraft.categoryId)) : '#8A5A3C');
        coverStudio = { targetId: targetId, color: color, source: null, mode: 'cutout', tolerance: 34, borderPx: 10, lastResult: null };
        const fileEl = document.getElementById('cover-file-input');
        if (fileEl) fileEl.click();
        return;
      }
      if (act === 'cover-mode') {
        if (!coverStudio) return;
        coverStudio.mode = el.dataset.value || 'cutout';
        el.parentElement.querySelectorAll('.seg-btn').forEach(function (b) { b.classList.toggle('active', b === el); });
        if (ui.syncSegThumbs) ui.syncSegThumbs(el.parentElement);
        const tolWrap = document.getElementById('cover-tol-wrap');
        const borderWrap = document.getElementById('cover-border-wrap');
        if (tolWrap) tolWrap.classList.toggle('is-hidden', coverStudio.mode !== 'cutout');
        if (borderWrap) borderWrap.classList.toggle('is-hidden', coverStudio.mode === 'photo');
        updateCoverStudioPreview();
        const cardPop = document.getElementById('cover-studio-card');
        if (cardPop) {
          cardPop.classList.remove('is-color-pop');
          void cardPop.offsetWidth;
          cardPop.classList.add('is-color-pop');
        }
        return;
      }
      if (act === 'cover-pick-color') {
        if (!coverStudio) return;
        const nextHex = TJ.safeColor(el.dataset.color || '', coverStudio.color);
        coverStudio.color = nextHex;
        const bar = document.getElementById('cover-palette-bar');
        if (bar) {
          bar.querySelectorAll('.studio-pal-chip').forEach(function (btn) {
            btn.classList.toggle('active', String(btn.dataset.color || '').toUpperCase() === nextHex.toUpperCase());
          });
        }
        const drawer = document.getElementById('cover-custom-palette');
        if (drawer) {
          drawer.querySelectorAll('.studio-pal-dot').forEach(function (dot) {
            dot.classList.toggle('active', String(dot.dataset.color || '').toUpperCase() === nextHex.toUpperCase());
          });
        }
        updateCoverStudioPreview();
        const cardPop = document.getElementById('cover-studio-card');
        if (cardPop) {
          cardPop.classList.remove('is-color-pop');
          void cardPop.offsetWidth;
          cardPop.classList.add('is-color-pop');
        }
        return;
      }
      if (act === 'cover-toggle-palette') {
        const drawer = document.getElementById('cover-custom-palette');
        if (drawer) {
          const opening = drawer.classList.contains('is-hidden');
          drawer.classList.toggle('is-hidden', !opening);
          el.textContent = opening ? '收起色板 ▴' : '更多色 ▾';
        }
        return;
      }
      if (act === 'cover-studio-save') return saveCoverFromStudio();
      if (act === 'cover-crop-toggle') {
        if (!coverStudio) return;
        setCoverCropMode(!coverStudio.cropping);
        return;
      }
      if (act === 'cover-crop-reset') {
        if (!coverStudio) return;
        coverStudio.cropRect = { x: 0, y: 0, w: 1, h: 1 };
        syncCropBoxDom();
        return;
      }
      if (act === 'cover-crop-apply') {
        if (!coverStudio || !coverStudio.fullSource || !TJ.cutout) return;
        coverStudio.source = TJ.cutout.cropSource(coverStudio.fullSource, coverStudio.cropRect, 520);
        if (coverStudio.mode !== 'photo') {
          coverStudio.mode = coverStudio.source.preCut ? 'border' : 'cutout';
        }
        const croppedRes = TJ.cutout.renderCover(coverStudio.source, coverStudio);
        coverStudio.lastResult = croppedRes;
        if (TJ.cutout.suggestEditorialPalette) {
          const tgtP = coverStudio.targetId && coverStudio.targetId !== '__draft__' ? store.product(coverStudio.targetId) : null;
          const catIdP = tgtP ? tgtP.categoryId : (state.productDraft ? state.productDraft.categoryId : 'generic');
          const catObjP = store.category(catIdP);
          const cropPalSource = croppedRes.fgRgba
            ? { data: croppedRes.fgRgba, width: coverStudio.source.width, height: coverStudio.source.height }
            : coverStudio.source;
          const nextOpts = TJ.cutout.suggestEditorialPalette(cropPalSource, catObjP ? catObjP.profile : 'generic', recentProductColors());
          if (nextOpts.length) {
            coverStudio.paletteOptions = nextOpts;
            coverStudio.color = nextOpts[0].hex;
            const barEl = document.getElementById('cover-palette-bar');
            if (barEl) {
              barEl.innerHTML = nextOpts.map(function (opt) {
                const pct = TJ.colorTheme(opt.hex, '#7C5338');
                const active = String(opt.hex).toUpperCase() === String(coverStudio.color).toUpperCase();
                return '<button type="button" class="studio-pal-chip' + (active ? ' active' : '') + '" data-act="cover-pick-color" data-color="' + TJ.esc(opt.hex) + '">'
                  + '<i style="background:' + TJ.esc(pct.gradient) + '"></i>'
                  + '<span>' + TJ.esc(opt.role) + ' · ' + TJ.esc(opt.name) + '</span></button>';
              }).join('');
            }
          }
        }
        const badge = document.getElementById('cover-studio-badge');
        if (badge) badge.textContent = coverStudio.source.preCut ? '透明底图' : '离线抠图';
        const toggleSegs = document.querySelectorAll('.studio-mode-seg .seg-btn');
        toggleSegs.forEach(function (b) { b.classList.toggle('active', b.dataset.value === coverStudio.mode); });
        if (ui.syncSegThumbs) ui.syncSegThumbs(document.querySelector('.studio-mode-seg'));
        const drawerEl = document.getElementById('cover-custom-palette');
        if (drawerEl) {
          drawerEl.querySelectorAll('.studio-pal-dot').forEach(function (dot) {
            dot.classList.toggle('active', String(dot.dataset.color || '').toUpperCase() === String(coverStudio.color || '').toUpperCase());
          });
        }
        const tolWrap = document.getElementById('cover-tol-wrap');
        const borderWrap = document.getElementById('cover-border-wrap');
        if (tolWrap) tolWrap.classList.toggle('is-hidden', coverStudio.mode !== 'cutout');
        if (borderWrap) borderWrap.classList.toggle('is-hidden', coverStudio.mode === 'photo');
        setCoverCropMode(false);
        updateCoverStudioPreview();
        const cardPop = document.getElementById('cover-studio-card');
        if (cardPop) {
          cardPop.classList.remove('is-color-pop');
          void cardPop.offsetWidth;
          cardPop.classList.add('is-color-pop');
        }
        return;
      }
      if (act === 'clear-product-cover') {
        if (id === '__draft__' || (state.currentHead === 'product-edit' && state.productDraft && !id)) {
          const prevDraft = state.productDraft ? state.productDraft.coverPhotoId : '';
          if (state.productDraft) {
            state.productDraft.addedCoverIds = Array.isArray(state.productDraft.addedCoverIds) ? state.productDraft.addedCoverIds : [];
            state.productDraft.replacedCoverIds = Array.isArray(state.productDraft.replacedCoverIds) ? state.productDraft.replacedCoverIds : [];
            if (prevDraft && prevDraft.indexOf('cover_') === 0) {
              const tIdx = state.productDraft.addedCoverIds.indexOf(prevDraft);
              if (tIdx >= 0) {
                state.productDraft.addedCoverIds.splice(tIdx, 1);
                store.photoDelete(prevDraft);
              } else if (state.productDraft.replacedCoverIds.indexOf(prevDraft) === -1) {
                state.productDraft.replacedCoverIds.push(prevDraft);
              }
            }
            state.productDraft.coverPhotoId = '';
            state.productDraft.coverMode = 'photo';
            schedulePersistProductDraft();
          }
          TJ.toast('已恢复色块封面（点保存档案后生效）');
          return renderCurrentOnly();
        }
        const prod = store.product(id);
        if (!prod) return;
        const prevId = prod.coverPhotoId || '';
        const updated = Object.assign({}, prod, { coverPhotoId: '', coverMode: 'photo', updatedAt: new Date().toISOString() });
        if (store.saveProduct(updated)) {
          if (prevId && prevId.indexOf('cover_') === 0) store.photoDelete(prevId);
          TJ.toast('已恢复色块封面');
          renderCurrentOnly();
        }
        return;
      }
      if (act === 'timer-toggle') {
        if (timerInterval) {
          stopTimer(false);
        } else {
          timerStartedAt = Date.now();
          timerInterval = setInterval(function () {
            timerSeconds = currentTimerSeconds();
            const disp = document.getElementById('brew-timer-display');
            if (disp) disp.textContent = formatTimer(timerSeconds);
            syncTimerRing(timerSeconds);
          }, 500);
          const btn = document.getElementById('brew-timer-toggle');
          if (btn) btn.textContent = '暂停';
          syncTimerRing(currentTimerSeconds());
          if (TJ.haptic) TJ.haptic(8);
        }
        return;
      }
      if (act === 'timer-reset') {
        stopTimer(true);
        return;
      }
      if (act === 'apply-brew-preset') {
        if (!state.recordDraft) return;
        const prof = el.dataset.profile || '';
        const pid = el.dataset.preset || '';
        const preset = (TJ.BREW_PRESETS && TJ.BREW_PRESETS[prof] || []).find(function (p) { return p.id === pid; });
        if (!preset) return;
        captureRecordDraft();
        state.recordDraft.fields = Object.assign({}, state.recordDraft.fields || {});
        Object.keys(preset.fields).forEach(function (k) {
          const inputEl = document.getElementById('rf_' + k);
          if (inputEl) {
            inputEl.value = preset.fields[k];
            state.recordDraft.fields[k] = preset.fields[k];
          }
        });
        const cfWrap = document.getElementById('record-category-fields');
        if (cfWrap) {
          cfWrap.innerHTML = views.recordCategoryFieldsHtml(state.recordDraft);
          ui.enhanceSelects(cfWrap);
        }
        schedulePersistDraft();
        if (TJ.haptic) TJ.haptic(8);
        TJ.toast('已填入「' + preset.label + '」参数');
        return;
      }
      if (act === 'timer-fill') {
        const elapsed = currentTimerSeconds();
        if (elapsed <= 0) return TJ.toast('请先启动计时');
        timerSeconds = elapsed;
        const mins = Math.floor(elapsed / 60);
        const secs = elapsed % 60;
        const text = mins > 0 ? (mins + '分' + (secs ? secs + '秒' : '')) : (secs + '秒');
        const timeInput = document.getElementById('rf_time');
        if (timeInput) {
          timeInput.value = text;
          TJ.toast('已填入浸泡时间：' + text);
        } else {
          const feelEl = document.getElementById('r-feel');
          if (feelEl) {
            const cur = feelEl.value.trim();
            feelEl.value = cur ? (cur + '，用时 ' + text) : ('用时 ' + text);
            if (state.recordDraft) state.recordDraft.feel = feelEl.value;
            schedulePersistDraft();
            TJ.toast('已追加用时到个人感受');
          }
        }
        return;
      }
      if (act === 'resume-draft') {
        const saved = store.loadSavedDraft();
        if (!saved) return renderCurrentOnly();
        const savedPhotos = Array.isArray(saved.photos) ? saved.photos.slice(0, 3) : [];
        state.recordDraft = Object.assign(makeRecordDraft({}), saved, {
          photos: savedPhotos,
          addedPhotos: Array.isArray(saved.addedPhotos) && saved.addedPhotos.length ? saved.addedPhotos.slice(0, 3) : savedPhotos.slice(),
          removedPhotos: []
        });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        TJ.toast('已恢复上次草稿');
        return navigate('#record-edit');
      }
      if (act === 'discard-draft') {
        const savedDraft = store.loadSavedDraft();
        if (savedDraft && Array.isArray(savedDraft.photos)) {
          savedDraft.photos.forEach(function (photoId) { store.photoDelete(photoId); });
        }
        store.clearSavedDraft();
        TJ.toast('已丢弃草稿');
        return renderCurrentOnly();
      }
      if (act === 'resume-product-draft') {
        const savedProd = store.loadSavedProductDraft();
        if (!savedProd) return renderCurrentOnly();
        state.productDraft = Object.assign(makeProductDraft(savedProd.id || ''), savedProd);
        productInitialSnap = draftSnap(state.productDraft, 'product');
        TJ.toast('已恢复上次编辑内容');
        return navigate(savedProd.id ? ('#product-edit/' + savedProd.id) : '#product-edit');
      }
      if (act === 'discard-product-draft') {
        cleanupAbandonedProductCovers(store.loadSavedProductDraft());
        store.clearSavedProductDraft();
        TJ.toast('已丢弃产品草稿');
        return renderCurrentOnly();
      }
      if (act === 'set-agent-mode') {
        if (!TJ.agent) return;
        const nextMode = TJ.agent.setModeInternal(el.dataset.value || 'read');
        TJ.toast('AI Agent 权限已设为：' + TJ.agent.modeLabel(nextMode));
        return renderCurrentOnly();
      }
      if (act === 'open-agent-console') {
        return ui.openAgentConsoleSheet();
      }
      if (act === 'copy-agent-prompt') {
        if (!TJ.agent) return;
        return TJ.copyText(TJ.agent.buildPromptTemplate(), 'AI 指令说明已复制，可粘贴给任意对话 AI');
      }
      if (act === 'agent-preview-ops') {
        if (!TJ.agent) return;
        const input = document.getElementById('agent-ops-input');
        const box = document.getElementById('agent-ops-preview');
        const applyBtn = document.getElementById('agent-apply-btn');
        const preview = TJ.agent.previewOps(input ? input.value : '');
        if (box) {
          if (!preview.items.length) {
            box.innerHTML = '<div class="agent-diff-row is-error">! ' + TJ.esc(preview.error || '解析失败') + '</div>';
          } else {
            box.innerHTML = '<div class="hint" style="margin-bottom:6px">共 ' + preview.items.length + ' 条：新增 ' + preview.counts.add + ' · 修改 ' + preview.counts.update + ' · 删除 ' + preview.counts.delete + (preview.counts.error ? ' · 拦截/报错 ' + preview.counts.error : '') + '</div>'
              + (preview.counts.error ? '<div class="hint warn-hint" style="margin-bottom:6px">存在校验未通过或未授权条目，修正后才可执行（避免只写一半）。</div>' : '')
              + preview.items.map(function (it) {
                const sym = it.kind === 'add' ? '＋' : (it.kind === 'update' ? '～' : (it.kind === 'delete' ? '－' : '!'));
                return '<div class="agent-diff-row is-' + TJ.esc(it.kind) + '"><b>' + sym + '</b><span>' + TJ.esc(it.summary) + (it.error ? '（' + TJ.esc(it.error) + '）' : '') + '</span></div>';
              }).join('');
          }
        }
        if (applyBtn) applyBtn.disabled = !preview.canApply;
        return;
      }
      if (act === 'agent-apply-ops') {
        if (!TJ.agent) return;
        const input = document.getElementById('agent-ops-input');
        const applyBtn = document.getElementById('agent-apply-btn');
        if (applyBtn) applyBtn.disabled = true;
        TJ.agent.applyOps(input ? input.value : '').then(function (res) {
          ui.closeModal();
          const photoMsg = res.photosDeletedTotal ? '，含 ' + res.photosDeletedTotal + ' 张照片（照片不可通过快照恢复）' : '';
          TJ.toast('已执行 ' + res.applied + ' 条操作' + (res.failed ? '，跳过/失败 ' + res.failed + ' 条' : '') + '（文字已留快照' + photoMsg + '）');
          renderCurrentOnly();
        }).catch(function (err) {
          if (applyBtn) applyBtn.disabled = true;
          TJ.toast((err && err.message) || '执行失败');
        });
        return;
      }
      if (act === 'agent-clear-log') {
        if (!TJ.agent) return;
        TJ.agent.clearLog();
        TJ.toast('已清空 AI 操作日志');
        return renderCurrentOnly();
      }
      if (act === 'set-import-mode') {
        state.importMode = el.dataset.value === 'replace' ? 'replace' : 'merge';
        return renderCurrentOnly();
      }
      if (act === 'poster-style' || act === 'poster-theme') {
        const ctx = state.posterContext;
        if (!ctx) return;
        if (act === 'poster-style') {
          ctx.style = el.dataset.style === 'polaroid' ? 'polaroid' : 'magazine';
          state.posterStyle = ctx.style;
        } else {
          ctx.theme = el.dataset.theme === 'dark' ? 'dark' : 'light';
          state.posterTheme = ctx.theme;
        }
        const renderOpts = { theme: ctx.theme };
        let job = null;
        if (ctx.kind === 'record') job = TJ.poster.renderRecordPoster(ctx.id, ctx.style, renderOpts);
        else if (ctx.kind === 'product') job = TJ.poster.renderProductPoster(ctx.id, Object.assign({ style: ctx.style }, renderOpts));
        else if (ctx.kind === 'month') job = TJ.poster.renderMonthlyPoster(TJ.today().slice(0, 7), renderOpts);
        else if (ctx.kind === 'year') job = TJ.poster.renderYearPoster(TJ.today().slice(0, 4), renderOpts);
        else job = TJ.poster.renderComparePoster(ctx.idA, ctx.idB, renderOpts);
        job.then(function (res) {
          if (!res) return;
          ui.posterSheet({
            title: ctx.title,
            posterKind: ctx.kind,
            recordId: ctx.kind === 'record' ? ctx.id : '',
            style: ctx.style,
            theme: ctx.theme,
            dataUrl: res.dataUrl,
            confirmLabel: (window.TastingNative && window.TastingNative.shareImageDataUrl) ? '分享海报' : '保存图片',
            onShare: function () {
              if (window.TastingNative && window.TastingNative.shareImageDataUrl) {
                window.TastingNative.shareImageDataUrl(res.filename, res.dataUrl);
              } else {
                const a = document.createElement('a');
                a.href = res.dataUrl;
                a.download = res.filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                TJ.toast('已触发下载：' + res.filename);
              }
            }
          });
        });
        return;
      }
      if (act === 'record-poster' || act === 'product-poster' || act === 'month-poster' || act === 'year-poster' || act === 'compare-poster') {
        TJ.toast('正在生成海报…');
        const style = state.posterStyle || 'magazine';
        const theme = state.posterTheme || (store.isDarkResolved() ? 'dark' : 'light');
        const renderOpts = { theme: theme };
        let job = null;
        let title = '海报预览';
        let kind = 'record';
        if (act === 'record-poster') {
          kind = 'record';
          job = TJ.poster.renderRecordPoster(id, style, renderOpts);
          title = '品鉴海报预览';
        } else if (act === 'product-poster') {
          kind = 'product';
          job = TJ.poster.renderProductPoster(id, Object.assign({ style: style }, renderOpts));
          title = '产品档案海报预览';
        } else if (act === 'month-poster') {
          kind = 'month';
          job = TJ.poster.renderMonthlyPoster(TJ.today().slice(0, 7), renderOpts);
          title = '月度海报预览';
        } else if (act === 'year-poster') {
          kind = 'year';
          job = TJ.poster.renderYearPoster(TJ.today().slice(0, 4), renderOpts);
          title = '年度手账长图预览';
        } else {
          kind = 'compare';
          job = TJ.poster.renderComparePoster(el.dataset.idA || '', el.dataset.idB || '', renderOpts);
          title = 'PK 对比海报预览';
        }
        state.posterContext = {
          kind: kind,
          id: id,
          idA: el.dataset.idA || '',
          idB: el.dataset.idB || '',
          title: title,
          style: style,
          theme: theme
        };
        job.then(function (res) {
          TJ.clearLoadingToasts();
          if (!res) return TJ.toast('生成失败，请稍后重试');
          ui.posterSheet({
            title: title,
            posterKind: kind,
            recordId: kind === 'record' ? id : '',
            style: style,
            theme: theme,
            dataUrl: res.dataUrl,
            confirmLabel: (window.TastingNative && window.TastingNative.shareImageDataUrl) ? '分享海报' : '保存图片',
            onShare: function () {
              if (window.TastingNative && window.TastingNative.shareImageDataUrl) {
                window.TastingNative.shareImageDataUrl(res.filename, res.dataUrl);
              } else {
                const a = document.createElement('a');
                a.href = res.dataUrl;
                a.download = res.filename;
                document.body.appendChild(a);
                a.click();
                a.remove();
                TJ.toast('已触发下载：' + res.filename);
              }
            }
          });
        }).catch(function () { TJ.clearLoadingToasts(); TJ.toast('生成海报失败'); });
        return;
      }

      // 囤货库存与赏味期
      if (act === 'stock-delta') {
        const prod = store.product(id);
        if (!prod) return;
        const delta = Number(el.dataset.delta || 0);
        const cur = prod.stockCount !== null && prod.stockCount !== undefined && prod.stockCount !== '' ? Number(prod.stockCount) : 0;
        const next = Math.max(0, cur + delta);
        store.saveProduct(Object.assign({}, prod, { stockCount: next, updatedAt: new Date().toISOString() }));
        if (TJ.haptic) TJ.haptic(8);
        TJ.toast(delta < 0 ? ('已扣减，余 ' + next + ' 份') : ('库存已更新：' + next + ' 份'));
        return renderCurrentOnly();
      }
      if (act === 'mark-opened') {
        const prod = store.product(id);
        if (!prod) return;
        store.saveProduct(Object.assign({}, prod, { openedAt: TJ.today(), updatedAt: new Date().toISOString() }));
        TJ.toast('已标记今天开封');
        return renderCurrentOnly();
      }

      // 条码扫码查重 / Open Food Facts 公开食品库建档
      if (act === 'open-barcode') {
        ui.openBarcodeSheet();
        if (TJ.barcode) TJ.barcode.start(fillDraftBarcode);
        return;
      }
      if (act === 'close-barcode') {
        if (TJ.barcode) TJ.barcode.stop();
        ui.closeModal();
        return;
      }
      if (act === 'barcode-record-hit') {
        if (TJ.barcode) TJ.barcode.stop();
        ui.closeModal();
        state.recordDraft = makeRecordDraft({ productId: id });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }
      if (act === 'barcode-open-hit') {
        if (TJ.barcode) TJ.barcode.stop();
        ui.closeModal();
        return navigate('#product/' + id);
      }
      if (act === 'lookup-barcode') {
        const code = String(TJ.val('barcode-manual-input') || '').replace(/[^0-9]/g, '');
        if (!code || code.length < 6) return TJ.toast('请输入至少 6 位条码数字');
        if (TJ.barcode) TJ.barcode.lookup(code, fillDraftBarcode);
        return;
      }
      if (act === 'barcode-create-product') {
        const code = el.dataset.code || '';
        const bName = el.dataset.name || '';
        const bBrand = el.dataset.brand || '';
        const bSpec = el.dataset.spec || '';
        if (TJ.barcode) TJ.barcode.stop();
        ui.closeModal();
        if (state.currentHead === 'product-edit' && state.productDraft) {
          const inp = document.getElementById('p-barcode');
          if (inp) inp.value = code;
          state.productDraft.barcode = code;
          TJ.toast('已填入条码 ' + code);
          return;
        }
        state.productDraft = makeProductDraft({});
        state.productDraft.barcode = code;
        if (bName) state.productDraft.name = bName;
        if (bBrand) state.productDraft.brand = bBrand;
        if (bSpec) state.productDraft.spec = bSpec;
        state.productDraft.more = true;
        productInitialSnap = draftSnap(state.productDraft, 'product');
        return navigate('#product-edit');
      }

      // 记录流程
      if (act === 'new-record') {
        state.recordDraft = makeRecordDraft({});
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }
      if (act === 'quick-record') {
        state.recordDraft = makeRecordDraft({ categoryFilter: el.dataset.category || 'all' });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }
      if (act === 'record-product') {
        state.recordDraft = makeRecordDraft({ productId: id });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }
      if (act === 'record-again') {
        const srcRecId = el.dataset.recordId || '';
        state.recordDraft = makeRecordDraft({ productId: id, inheritLast: !srcRecId, sourceRecordId: srcRecId });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        if (state.recordDraft.more) TJ.toast(srcRecId ? '已复刻该次冲煮/记录参数' : '已沿用上次冲煮/记录参数');
        return navigate('#record-edit');
      }
      if (act === 'edit-record') {
        state.recordDraft = makeRecordDraft({ id: id });
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit/' + id);
      }
      if (act === 'pick-record-photo') {
        if (!state.recordDraft) return;
        if (state.recordDraft.photos.length >= 3) return TJ.toast('最多添加 3 张照片');
        const fileEl = document.getElementById('photo-input');
        if (fileEl) fileEl.click();
        return;
      }
      if (act === 'pick-backup-file') {
        const fileEl = document.getElementById('backup-file');
        if (fileEl) fileEl.click();
        return;
      }
      if (act === 'save-record') return saveRecord();
      if (act === 'delete-record') {
        return ui.confirmSheet({
          title: '删除这条品鉴记录？',
          message: '对应的照片也会一并删除，无法撤销。',
          confirmLabel: '删除',
          danger: true,
          onConfirm: function () {
            const targetCard = document.querySelector('[data-nav="#record/' + id + '"]') || document.querySelector('.detail-card');
            const finishDelete = function () {
              if (store.deleteRecord(id)) {
                TJ.toast('记录已删除');
                navigate('#records', true);
              }
            };
            if (targetCard && !prefersReducedMotion) {
              targetCard.classList.add('is-deleting');
              setTimeout(finishDelete, 230);
            } else {
              finishDelete();
            }
          }
        });
      }

      // 记录表单内交互（切换均先捕获当前输入，绝不丢数据）
      if (act === 'change-record-product') {
        captureRecordDraft();
        state.recordDraft.changingProduct = true;
        return renderCurrentOnly();
      }
      if (act === 'picker-category') {
        captureRecordDraft();
        state.recordDraft.categoryFilter = id;
        return renderCurrentOnly();
      }
      if (act === 'clear-picker-search') {
        captureRecordDraft();
        state.recordDraft.productSearch = '';
        return renderCurrentOnly();
      }
      if (act === 'picker-show-all') {
        captureRecordDraft();
        state.recordDraft.showAllProducts = true;
        const listEl = document.getElementById('picker-list');
        if (listEl) listEl.innerHTML = views.recordPickerListHtml(state.recordDraft);
        return;
      }
      if (act === 'pick-record-product') {
        captureRecordDraft();
        state.recordDraft.productId = id;
        state.recordDraft.changingProduct = false;
        state.recordDraft.quickCreate = false;
        schedulePersistDraft();
        return renderCurrentOnly();
      }
      if (act === 'start-quick-create') {
        captureRecordDraft();
        state.recordDraft.quickCreate = true;
        state.recordDraft.changingProduct = false;
        if (state.recordDraft.productSearch && !state.recordDraft.quickName) {
          state.recordDraft.quickName = state.recordDraft.productSearch;
        }
        return renderCurrentOnly();
      }
      if (act === 'cancel-quick-create') {
        captureRecordDraft();
        state.recordDraft.quickCreate = false;
        state.recordDraft.changingProduct = true;
        return renderCurrentOnly();
      }
      if (act === 'pick-score') {
        if (!state.recordDraft) return;
        state.recordDraft.score = el.dataset.value;
        if (TJ.haptic) TJ.haptic(Number(el.dataset.value) >= 9 ? [10, 26, 12] : 8);
        document.querySelectorAll('.score-pill').forEach(function (btn) {
          btn.classList.toggle('active', btn.dataset.value === el.dataset.value);
        });
        const label = document.querySelector('.range-value');
        if (label) label.textContent = el.dataset.value + ' / 10';
        schedulePersistDraft();
        return;
      }
      if (act === 'pick-repurchase') {
        if (!state.recordDraft) return;
        const val = el.dataset.value;
        state.recordDraft.repurchase = val;
        document.querySelectorAll('.seg-btn').forEach(function (btn) {
          btn.classList.remove('active', 'is-yes', 'is-maybe', 'is-no');
          if (btn.dataset.value === val) btn.classList.add('active', 'is-' + val);
        });
        if (ui.syncSegThumbs) ui.syncSegThumbs(el.parentElement);
        schedulePersistDraft();
        return;
      }
      if (act === 'toggle-record-more') {
        captureRecordDraft();
        state.recordDraft.more = !state.recordDraft.more;
        const panel = document.getElementById('record-more-panel');
        const toggleBtn = document.getElementById('record-more-toggle');
        if (panel && toggleBtn) {
          panel.classList.toggle('is-open', state.recordDraft.more);
          toggleBtn.textContent = state.recordDraft.more ? '收起更多字段 ▲' : '展开更多（口味、香气、价格、品类专属项） ▼';
          if (state.recordDraft.more && ui.enhanceSelects) ui.enhanceSelects(panel);
          schedulePersistDraft();
          return;
        }
        return renderCurrentOnly();
      }
      if (act === 'append-quick-note') {
        const feelEl = document.getElementById('r-feel');
        const note = el.dataset.note || '';
        if (!feelEl || !note) return;
        const raw = feelEl.value.trim();
        const tokens = raw ? raw.split(/[，,]+/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
        const idx = tokens.indexOf(note);
        if (idx >= 0) {
          tokens.splice(idx, 1);
          feelEl.value = tokens.join('，');
          el.classList.remove('active');
        } else {
          feelEl.value = raw ? (/[，,。；;\s]$/.test(raw) ? raw + note : raw + '，' + note) : note;
          el.classList.add('active');
        }
        if (state.recordDraft) {
          state.recordDraft.feel = feelEl.value;
          schedulePersistDraft();
        }
        return;
      }
      if (act === 'apply-intent-tpl') {
        const tpl = TJ.INTENT_TEMPLATES[Number(el.dataset.index)];
        const area = document.getElementById('p-intent');
        if (!tpl || !area) return;
        const cur = area.value.trim();
        area.value = cur ? (cur + '\n' + tpl.text) : tpl.text;
        if (state.productDraft) state.productDraft.intent = area.value;
        area.focus();
        return;
      }
      if (act === 'toggle-purchase-form') {
        state.purchaseOpenFor = state.purchaseOpenFor === id ? '' : id;
        state.editingPurchaseId = '';
        return renderCurrentOnly();
      }
      if (act === 'edit-purchase') {
        state.purchaseOpenFor = el.dataset.productId || '';
        state.editingPurchaseId = id;
        return renderCurrentOnly();
      }
      if (act === 'cancel-edit-purchase') {
        state.editingPurchaseId = '';
        state.purchaseOpenFor = '';
        return renderCurrentOnly();
      }
      if (act === 'save-purchase') return savePurchase(id);
      if (act === 'delete-purchase') {
        const prodId = el.dataset.productId || '';
        return ui.confirmSheet({
          title: '移除这条购买记录？',
          message: '移除后不会影响产品档案与品鉴记录。',
          confirmLabel: '移除',
          danger: true,
          onConfirm: function () {
            if (store.deletePurchase(id)) {
              TJ.toast('购买记录已移除');
              if (prodId) renderCurrentOnly();
            }
          }
        });
      }
      if (act === 'remove-draft-photo') {
        if (!state.recordDraft) return;
        const idx = Number(el.dataset.index);
        const removed = state.recordDraft.photos.splice(idx, 1)[0];
        if (removed) {
          const addedIdx = state.recordDraft.addedPhotos.indexOf(removed);
          if (addedIdx >= 0) {
            state.recordDraft.addedPhotos.splice(addedIdx, 1);
            store.photoDelete(removed);
          } else {
            state.recordDraft.removedPhotos.push(removed);
          }
        }
        schedulePersistDraft();
        return refreshDraftPhotos();
      }
      if (act === 'view-photo') return TJ.photoViewer && TJ.photoViewer.open(el);
      if (act === 'photo-prev') return TJ.photoViewer && TJ.photoViewer.step(-1);
      if (act === 'photo-next') return TJ.photoViewer && TJ.photoViewer.step(1);
      if (act === 'close-photo') return TJ.photoViewer && TJ.photoViewer.close();

      // 产品流程
      if (act === 'new-product') {
        state.productDraft = makeProductDraft('');
        productInitialSnap = draftSnap(state.productDraft, 'product');
        return navigate('#product-edit');
      }
      if (act === 'edit-product') {
        state.productDraft = makeProductDraft(id);
        productInitialSnap = draftSnap(state.productDraft, 'product');
        return navigate('#product-edit/' + id);
      }
      if (act === 'duplicate-product') {
        const srcProd = store.product(id);
        if (!srcProd) return;
        const dup = makeProductDraft(id);
        dup.id = '';
        dup.coverPhotoId = '';
        dup.coverMode = 'photo';
        dup.addedCoverIds = [];
        dup.replacedCoverIds = [];
        dup.openedAt = '';
        dup.stockCount = '';
        dup.barcode = '';
        dup.manualColor = false;
        const catObj = store.category(dup.categoryId);
        dup.color = TJ.nextEditorialColor
          ? TJ.nextEditorialColor(catObj ? catObj.profile : 'generic', recentProductColors())
          : store.categoryColor(dup.categoryId);
        state.productDraft = dup;
        productInitialSnap = draftSnap(state.productDraft, 'product');
        TJ.toast('已复制参数，改好名称或口味后保存');
        return navigate('#product-edit');
      }
      if (act === 'toggle-product-more') {
        captureProductDraft();
        state.productDraft.more = !state.productDraft.more;
        schedulePersistProductDraft();
        return renderCurrentOnly();
      }
      if (act === 'pick-product-color' || act === 'pick-category-color') {
        const input = document.getElementById(el.dataset.target);
        const color = (el.dataset.color || '').toUpperCase();
        if (input) input.value = color;
        if (act === 'pick-product-color' && state.productDraft) {
          state.productDraft.color = color;
          state.productDraft.manualColor = true;
          syncDraftCoverPreviewColor(color);
          schedulePersistProductDraft();
        }
        el.parentElement.querySelectorAll('.swatch').forEach(function (sw) {
          sw.classList.toggle('active', (sw.dataset.color || '').toUpperCase() === color);
        });
        const dot = el.parentElement.querySelector('.swatch-more-dot');
        if (dot) dot.style.background = color;
        return;
      }
      if (act === 'save-product') return saveProduct();
      if (act === 'delete-product') {
        return ui.confirmSheet({
          title: '删除这个产品档案？',
          message: '它名下的品鉴记录、照片、想尝和购买记录都会一并删除，无法撤销。',
          confirmLabel: '确认删除',
          danger: true,
          onConfirm: function () {
            if (store.deleteProduct(id)) {
              TJ.toast('产品已删除');
              navigate('#library', true);
            }
          }
        });
      }

      // 想尝流程
      if (act === 'toggle-wish') {
        const res = store.toggleWish(id);
        if (res) {
          const added = res === 'added';
          if (added && el.getBoundingClientRect) {
            const rect = el.getBoundingClientRect();
            ui.burst({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, count: 8, spread: 56 });
          }
          if (el.classList.contains('wish-icon-btn')) {
            el.classList.toggle('is-on', added);
            el.setAttribute('aria-label', added ? '移出想尝' : '加入想尝');
            const svg = el.querySelector('svg');
            if (svg) svg.setAttribute('fill', added ? 'currentColor' : 'none');
          } else if (el.classList.contains('btn-ghost')) {
            el.classList.toggle('is-wished', added);
            el.textContent = added ? '已在想尝' : '＋ 想尝';
          } else {
            renderCurrentOnly();
          }
          TJ.toast(added ? '已加入想尝' : '已移出想尝');
        }
        return;
      }
      if (act === 'new-wish') return navigate('#wish-new');
      if (act === 'edit-wish') return navigate('#wish-edit/' + id);
      if (act === 'save-wish') return saveWish(id);
      if (act === 'delete-wish') {
        const snapshot = store.wish(id);
        if (!snapshot) return;
        if (state.currentHead === 'wish-edit') {
          return ui.confirmSheet({
            title: '移出想尝清单？',
            message: '不会影响已有产品档案和品鉴记录。',
            confirmLabel: '移出',
            danger: true,
            onConfirm: function () {
              if (store.deleteWish(id)) {
                navigate('#wishlist', true);
                TJ.toast('已移出想尝', '撤销', function () {
                  store.saveWish(snapshot);
                  if (state.currentHead === 'wishlist') renderCurrentOnly();
                });
              }
            }
          });
        }
        const rowEl = el.closest('.hub-row');
        const finalize = function () {
          if (store.deleteWish(id)) {
            renderCurrentOnly();
            TJ.toast('已移出想尝', '撤销', function () {
              store.saveWish(snapshot);
              if (state.currentHead === 'wishlist') renderCurrentOnly();
            });
          }
        };
        if (rowEl && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          rowEl.classList.add('is-collapsing');
          setTimeout(finalize, 180);
        } else {
          finalize();
        }
        return;
      }
      if (act === 'wish-to-record') {
        const wish = store.wish(id);
        if (!wish) return;
        if (wish.productId && store.product(wish.productId)) {
          state.recordDraft = makeRecordDraft({ productId: wish.productId, wishId: wish.id, removeWish: true });
        } else {
          state.recordDraft = makeRecordDraft({
            quickCreate: true,
            quickCategoryId: wish.categoryId || 'coffee',
            quickBrand: wish.brand || '',
            quickName: wish.name || '',
            wishId: wish.id,
            removeWish: true
          });
        }
        recordInitialSnap = draftSnap(state.recordDraft, 'record');
        return navigate('#record-edit');
      }

      // 设置与备份
      if (act === 'copy-backup') {
        return TJ.copyText(JSON.stringify(store.exportBackup(), null, 2), '文字备份 JSON 已复制，请妥善保存');
      }
      if (act === 'download-backup') {
        return deliverBackupFile('tasting-journal-backup-' + TJ.today() + '.json', JSON.stringify(store.exportBackup(), null, 2));
      }
      if (act === 'export-markdown') {
        return deliverBackupFile('tasting-journal-' + TJ.today() + '.md', store.exportMarkdown(), 'text/markdown;charset=utf-8');
      }
      if (act === 'export-csv') {
        return deliverBackupFile('tasting-journal-' + TJ.today() + '.csv', store.exportCsv(), 'text/csv;charset=utf-8');
      }
      if (act === 'export-full-backup') {
        TJ.toast('正在打包照片，请稍候…');
        store.exportFullBackup().then(function (result) {
          const name = 'tasting-journal-full-' + TJ.today() + '.json';
          const text = JSON.stringify(result.backup);
          if (result.missingCount > 0) {
            TJ.toast('已跳过 ' + result.missingCount + ' 张缺失照片，正在导出…');
          }
          deliverBackupFile(name, text);
        }).catch(function () {
          TJ.toast('打包完整备份失败，请尝试文字备份');
        });
        return;
      }
      if (act === 'refresh-photo-stats') return refreshPhotoStats();
      if (act === 'clean-orphan-photos') {
        const count = lastPhotoStats ? lastPhotoStats.orphanCount : 0;
        const sizeText = lastPhotoStats ? TJ.formatBytes(lastPhotoStats.orphanBytes) : '';
        return ui.confirmSheet({
          title: '清理孤立照片？',
          message: '将删除 ' + count + ' 张未被任何品鉴记录引用的残留照片（约 ' + sizeText + '），不会影响正常记录里的照片。',
          confirmLabel: '确认清理',
          danger: true,
          onConfirm: function () {
            store.cleanOrphanPhotos(draftPhotoIds()).then(function (res) {
              TJ.toast('已清理 ' + res.removedCount + ' 张（释放约 ' + TJ.formatBytes(res.freedBytes) + '）');
              refreshPhotoStats();
            });
          }
        });
      }
      if (act === 'undo-restore') {
        const snap = store.snapshotInfo();
        if (!snap) return TJ.toast('没有可撤销的快照');
        return ui.confirmSheet({
          title: '撤销上次恢复？',
          message: '将回到恢复前的本机数据（快照时间：' + TJ.formatDateTime(snap.savedAt) + '）。'
            + (snap.changed ? '注意：快照之后你又改动过数据，撤销会一并丢弃这些改动。' : ''),
          confirmLabel: '确认撤销',
          danger: true,
          onConfirm: async function () {
            const ok = await store.undoLastRestore();
            if (!ok) return TJ.toast('撤销失败：快照不可用或存储空间不足');
            TJ.toast('已撤销上次恢复');
            navigate('#home', true);
          }
        });
      }
      if (act === 'restore-auto-backup') {
        return ui.confirmSheet({
          title: '从自动备份恢复？',
          message: '将用最近一次自动备份覆盖本机文字数据（不含照片），恢复前会自动保存快照，可撤销。',
          confirmLabel: '确认恢复',
          danger: true,
          onConfirm: async function () {
            const ok = await store.restoreAutoBackup();
            if (!ok) return TJ.toast('恢复失败：自动备份不可用或存储空间不足');
            TJ.toast('已从自动备份恢复');
            navigate('#home', true);
          }
        });
      }
      if (act === 'clear-speculative-intents') {
        return ui.confirmSheet({
          title: '清空推测理念？',
          message: '将删除自动推测补全的设计理念、目标场景与取舍（来源标注为「自己推测」的产品），并关闭后续自动补全。你自己写的理念不受影响。',
          confirmLabel: '确认清空',
          danger: true,
          onConfirm: function () {
            const result = store.clearSpeculativeIntents();
            TJ.toast('已清空 ' + result.products + ' 款产品的原始推测文案（' + result.fields + ' 个字段）');
            renderCurrentOnly();
          }
        });
      }
      if (act === 'toggle-intent-enrich') {
        store.setIntentEnrichment(!store.getIntentEnrichment());
        TJ.toast(store.getIntentEnrichment() ? '已开启自动补全' : '已关闭自动补全');
        return renderCurrentOnly();
      }
      if (act === 'check-ota-update') {
        const url = TJ.val('ota-manifest-url');
        if (!url || url.indexOf('https://') !== 0) {
          return TJ.setFormError('请填写以 https:// 开头的 manifest.json 地址');
        }
        store.write(TJ.KEYS.otaUrl, url);
        const box = document.getElementById('ota-status-box');
        if (box) box.textContent = '正在检查远程更新…';
        if (window.TastingNative && window.TastingNative.checkOtaUpdate) {
          window.TastingNative.checkOtaUpdate(url);
        } else {
          TJ.toast('当前环境不支持远程热更新');
        }
        return;
      }
      if (act === 'reset-ota-bundle') {
        return ui.confirmSheet({
          title: '恢复安装包内置版本？',
          message: '会清除已下载的热更新资源包并重新加载内置界面，不会删除你的产品、记录或照片。',
          confirmLabel: '确认恢复',
          onConfirm: function () {
            if (window.TastingNative && window.TastingNative.resetOtaBundle) {
              window.TastingNative.resetOtaBundle();
            }
          }
        });
      }
      if (act === 'clear-diag') {
        if (window.TastingNative && window.TastingNative.clearCrashDiagnostics) {
          window.TastingNative.clearCrashDiagnostics();
          TJ.toast('已清除本地诊断记录');
          route(true);
        }
        return;
      }
      if (act === 'webdav-save-test') {
        const native = window.TastingNative;
        if (!native || !native.webdavSaveConfig) return TJ.toast('当前环境不支持坚果云 WebDAV');
        const resRaw = native.webdavSaveConfig(TJ.val('wd-account'), TJ.val('wd-password'), TJ.val('wd-dir'));
        let res = {};
        try { res = JSON.parse(resRaw || '{}'); } catch (err) { res = {}; }
        if (!res.ok) {
          TJ.toast(res.error || '保存配置失败');
          return;
        }
        const pwInput = document.getElementById('wd-password');
        if (pwInput) pwInput.value = '';
        const box = document.getElementById('webdav-status-box');
        if (box) box.textContent = '配置已保存，正在测试连接坚果云…';
        native.webdavTest();
        return;
      }
      if (act === 'webdav-clear') {
        return ui.confirmSheet({
          title: '清除坚果云凭据？',
          message: '仅删除本机保存的邮箱与应用密码，不会删除坚果云上的备份文件。',
          confirmLabel: '确认清除',
          danger: true,
          onConfirm: function () {
            if (window.TastingNative && window.TastingNative.webdavClearConfig) {
              window.TastingNative.webdavClearConfig();
            }
            TJ.toast('已清除坚果云凭据');
            renderCurrentOnly();
          }
        });
      }
      if (act === 'webdav-backup-text') {
        const fname = 'tasting-journal-' + TJ.today() + '.json';
        return uploadWebdavJson(fname, JSON.stringify(store.exportBackup()));
      }
      if (act === 'webdav-backup-full') {
        const box = document.getElementById('webdav-status-box');
        if (box) box.textContent = '正在打包照片，请稍候…';
        TJ.toast('正在打包照片并上传坚果云…');
        store.exportFullBackup().then(function (result) {
          const fname = 'tasting-journal-full-' + TJ.today() + '.json';
          uploadWebdavJson(fname, JSON.stringify(result.backup));
        }).catch(function () {
          if (box) box.textContent = '打包完整备份失败，请尝试备份文字数据';
          TJ.toast('打包完整备份失败');
        });
        return;
      }
      if (act === 'webdav-list') {
        const box = document.getElementById('webdav-status-box');
        if (box) box.textContent = '正在读取云端备份列表…';
        if (window.TastingNative && window.TastingNative.webdavList) {
          window.TastingNative.webdavList();
        }
        return;
      }
      if (act === 'webdav-toggle-auto') {
        const native = window.TastingNative;
        if (!native || !native.webdavSetAutoBackup || !native.webdavGetState) return;
        let wd = { autoEnabled: true };
        try { wd = JSON.parse(native.webdavGetState() || '{}'); } catch (err) { /* ignore */ }
        const next = !wd.autoEnabled;
        native.webdavSetAutoBackup(next);
        TJ.toast(next ? '已开启每日首启自动备份（仅文字 · 留 7 份）' : '已关闭每日自动备份');
        renderCurrentOnly();
        return;
      }
      if (act === 'webdav-restore-file') {
        const fname = el.getAttribute('data-name') || '';
        if (!fname || !window.TastingNative || !window.TastingNative.webdavDownload) return;
        const box = document.getElementById('webdav-status-box');
        if (box) box.textContent = '正在从坚果云下载 ' + fname + '…';
        window.TastingNative.webdavDownload(fname);
        return;
      }
      if (act === 'toggle-import') { state.showImport = !state.showImport; return renderCurrentOnly(); }
      if (act === 'import-backup') return handleImportBackup();
      if (act === 'edit-category') {
        state.editingCategoryId = id;
        renderCurrentOnly();
        const input = document.getElementById('c-name');
        if (input) { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus(); }
        return;
      }
      if (act === 'cancel-edit-category') { state.editingCategoryId = ''; return renderCurrentOnly(); }
      if (act === 'save-category') return saveCategory();
      if (act === 'delete-category') {
        if (store.childrenOf(id).length) return TJ.toast('请先删除它的子分类');
        if (store.products().some(function (item) { return item.categoryId === id; })) {
          return TJ.toast('还有产品属于这个分类，请先调整产品品类');
        }
        return ui.confirmSheet({
          title: '删除这个自定义分类？',
          message: '删除后不可恢复。',
          confirmLabel: '删除',
          danger: true,
          onConfirm: function () {
            if (store.deleteCategory(id)) {
              if (state.editingCategoryId === id) state.editingCategoryId = '';
              TJ.toast('分类已删除');
              renderCurrentOnly();
            }
          }
        });
      }
      if (act === 'edit-field') {
        state.editingFieldId = id;
        renderCurrentOnly();
        const input = document.getElementById('cf-label');
        if (input) { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus(); }
        return;
      }
      if (act === 'cancel-edit-field') { state.editingFieldId = ''; return renderCurrentOnly(); }
      if (act === 'save-field') return saveField();
      if (act === 'delete-field') {
        return ui.confirmSheet({
          title: '删除这个自定义字段？',
          message: '已有记录里的历史数据不会被清空，但表单将不再显示此项。',
          confirmLabel: '删除',
          danger: true,
          onConfirm: function () {
            if (store.deleteCustomField(id)) {
              if (state.editingFieldId === id) state.editingFieldId = '';
              TJ.toast('字段已删除');
              renderCurrentOnly();
            }
          }
        });
      }
      return;
    }

    // 卡片整行点击跳转（记录目标产品/记录 ID 以启动共享元素飞入转场）
    const navCard = event.target.closest('[data-nav]');
    if (navCard) {
      const dest = navCard.getAttribute('data-nav') || '';
      const pm = dest.match(/^#product\/(.+)$/);
      const rm = dest.match(/^#record\/(.+)$/);
      pendingVtProductId = pm ? pm[1] : '';
      pendingVtRecordId = rm ? rm[1] : '';
      navigate(dest);
    }
  });

  function runDebounced(key, fn) {
    clearTimeout(searchTimers[key]);
    searchTimers[key] = setTimeout(fn, 100);
  }

  function renderQuickSearchResults(rawQuery) {
    const box = document.getElementById('qs-results');
    if (!box) return;
    const q = String(rawQuery || '').trim();
    if (!q) {
      box.innerHTML = '<p class="hint">输入关键词即可同时检索图鉴、品鉴记录与想尝清单。</p>';
      return;
    }
    const rows = [];
    store.products().forEach(function (p) {
      const hay = [store.productTitle(p), p.origin, p.ingredients, (p.tags || []).join(' '), p.intent, p.description].join(' ');
      if (TJ.matchKeywords(hay, q)) {
        rows.push({
          kind: '图鉴',
          title: store.productTitle(p),
          sub: [store.categoryName(p.categoryId), p.spec, p.origin].filter(Boolean).join(' · '),
          href: '#product/' + p.id
        });
      }
    });
    store.records().forEach(function (r) {
      const p = store.product(r.productId);
      const pTitle = p ? store.productTitle(p) : '已删除产品';
      const hay = [pTitle, r.feel, r.taste, r.aroma, r.tags ? r.tags.join(' ') : ''].join(' ');
      if (TJ.matchKeywords(hay, q)) {
        rows.push({
          kind: r.score ? (r.score + '分') : '记录',
          title: pTitle,
          sub: [TJ.formatDateTime(r.at).slice(0, 10), String(r.feel || '').slice(0, 28)].filter(Boolean).join(' · '),
          href: '#record/' + r.id
        });
      }
    });
    store.wishes().forEach(function (w) {
      const hay = [w.brand, w.name, w.note].join(' ');
      if (TJ.matchKeywords(hay, q)) {
        rows.push({
          kind: '想尝',
          title: [w.brand, w.name].filter(Boolean).join(' · ') || '未命名想尝',
          sub: w.note || store.categoryName(w.categoryId),
          href: w.productId && store.product(w.productId) ? ('#product/' + w.productId) : '#wishlist'
        });
      }
    });
    if (!rows.length) {
      box.innerHTML = '<p class="hint">没有找到匹配「' + TJ.esc(q) + '」的条目。</p>';
      return;
    }
    box.innerHTML = rows.slice(0, 24).map(function (it) {
      return '<button type="button" class="qs-row" data-act="quick-search-jump" data-href="' + TJ.esc(it.href) + '">'
        + '<span class="qs-row-main"><b>' + TJ.esc(it.title) + '</b><span>' + TJ.esc(it.sub) + '</span></span>'
        + '<span class="qs-kind">' + TJ.esc(it.kind) + '</span>'
        + '</button>';
    }).join('');
  }

  function applySearchInput(id, value) {
    if (id === 'qs-input') {
      runDebounced('qs', function () { renderQuickSearchResults(value); });
      return;
    }
    if (id === 'record-search') {
      state.records.keyword = value;
      state.records.limit = 30;
      syncClearButton('clear-record-search', value);
      runDebounced('record', function () {
        const el = document.getElementById('record-results');
        if (el) { el.innerHTML = views.timelineResults(state); ui.enhanceSelects(el); hydratePhotos(); }
      });
    } else if (id === 'library-search') {
      state.library.keyword = value;
      state.library.limit = 30;
      syncClearButton('clear-library-search', value);
      runDebounced('library', function () {
        const el = document.getElementById('library-results');
        if (el) { el.innerHTML = views.libraryResults(state); ui.enhanceSelects(el); hydratePhotos(); }
      });
    } else if (id === 'record-product-search' && state.recordDraft) {
      state.recordDraft.productSearch = value;
      syncClearButton('clear-picker-search', value);
      runDebounced('picker', function () {
        const el = document.getElementById('picker-list');
        if (el) el.innerHTML = views.recordPickerListHtml(state.recordDraft);
      });
    }
  }

  document.addEventListener('compositionstart', function () { isComposing = true; });
  document.addEventListener('compositionend', function (event) {
    isComposing = false;
    applySearchInput(event.target.id, event.target.value);
  });

  document.addEventListener('input', function (event) {
    const id = event.target.id;
    if (id === 'record-search' || id === 'library-search' || id === 'record-product-search' || id === 'qs-input') {
      if (id === 'record-search') syncClearButton('clear-record-search', event.target.value);
      if (id === 'library-search') syncClearButton('clear-library-search', event.target.value);
      if (id === 'record-product-search') syncClearButton('clear-picker-search', event.target.value);
      if (!isComposing) applySearchInput(id, event.target.value);
    } else if (id === 'agent-ops-input') {
      const applyBtn = document.getElementById('agent-apply-btn');
      if (applyBtn) applyBtn.disabled = true;
      const box = document.getElementById('agent-ops-preview');
      if (box && box.innerHTML.trim()) {
        box.innerHTML = '<div class="hint" style="margin:0">指令已修改，请重新点击「预览变更」。</div>';
      }
    } else if (id === 'r-feel' && state.recordDraft) {
      state.recordDraft.feel = event.target.value;
      const wrap = document.getElementById('quick-notes-wrap');
      if (wrap) {
        wrap.querySelectorAll('.quick-note-pill').forEach(function (btn) {
          btn.classList.toggle('active', event.target.value.indexOf(btn.dataset.note || '') !== -1);
        });
      }
      schedulePersistDraft();
    } else if (id === 'color-hue-range') {
      const hex = syncColorPreview(ui.hslToHex(Number(event.target.value || 0), colorSheetTone.sat, colorSheetTone.lit));
      const hexIn = document.getElementById('color-hex-input');
      if (hexIn) hexIn.value = hex;
    } else if (id === 'color-hex-input') {
      const raw = String(event.target.value || '').trim();
      if (/^#[0-9a-fA-F]{6}$/.test(raw)) syncColorPreview(raw);
    } else if (id === 'cover-tol-range' && coverStudio) {
      coverStudio.tolerance = Number(event.target.value || 34);
      const valEl = document.getElementById('cover-tol-val');
      if (valEl) valEl.textContent = String(coverStudio.tolerance);
      scheduleCoverStudioRender();
    } else if (id === 'cover-border-range' && coverStudio) {
      coverStudio.borderPx = Number(event.target.value || 10);
      const valEl = document.getElementById('cover-border-val');
      if (valEl) valEl.textContent = coverStudio.borderPx + ' px';
      scheduleCoverStudioRender();
    } else if (id === 'rf_dose' || id === 'rf_water') {
      updateBrewRatioHint();
      schedulePersistDraft();
    } else if (state.currentHead === 'record-edit' && state.recordDraft && /^(r-|rf_|qc-)/.test(id)) {
      schedulePersistDraft();
    } else if (state.currentHead === 'product-edit' && state.productDraft && /^(p-|pf_)/.test(id)) {
      if (id === 'p-spec' || id === 'p-price' || id === 'p-price-unit' || id === 'p-currency') {
        const prevEl = document.getElementById('p-unit-price-preview');
        if (prevEl && TJ.unitPricePreviewText) {
          prevEl.textContent = TJ.unitPricePreviewText(TJ.val('p-price'), TJ.val('p-currency') || state.productDraft.currency, TJ.val('p-spec'), TJ.val('p-price-unit'));
        }
      }
      schedulePersistProductDraft();
    }
  });

  document.addEventListener('change', function (event) {
    const target = event.target;
    if (target.id === 'record-sort') {
      state.records.sort = target.value;
      const el = document.getElementById('record-results');
      if (el) { el.innerHTML = views.timelineResults(state); ui.enhanceSelects(el); hydratePhotos(); }
    } else if (target.id === 'library-sort') {
      state.library.sort = target.value;
      const el = document.getElementById('library-results');
      if (el) { el.innerHTML = views.libraryResults(state); ui.enhanceSelects(el); hydratePhotos(); }
    } else if (target.id === 'wishlist-sort') {
      state.wishlistSort = target.value;
      renderCurrentOnly();
    } else if (target.id === 'photo-input') {
      selectPhotos(target);
    } else if (target.id === 'cover-file-input') {
      openCoverStudioFromFile(target);
    } else if (target.id === 'p-category' && state.productDraft) {
      captureProductDraft();
      state.productDraft.categoryId = target.value;
      const cat = store.category(target.value);
      const prof = (cat && TJ.PROFILES[cat.profile]) || TJ.PROFILES.generic;
      const ingEl = document.getElementById('p-ingredients');
      if (ingEl) ingEl.placeholder = prof.ingredientsPlaceholder || '用顿号或逗号分隔，方便后续 PK 对比配料表';
      const holder = document.getElementById('category-fields');
      if (holder) { holder.innerHTML = views.productCategoryFieldsHtml(target.value, state.productDraft.fields); ui.enhanceSelects(holder); }
      if (!state.productDraft.id && !state.productDraft.manualColor && !state.productDraft.coverPhotoId && TJ.nextEditorialColor) {
        const nextCol = TJ.nextEditorialColor(cat ? cat.profile : 'generic', recentProductColors());
        state.productDraft.color = nextCol;
        syncColorSwatchGroup('p-color', nextCol);
      }
      schedulePersistProductDraft();
    } else if (state.currentHead === 'product-edit' && state.productDraft && /^(p-|pf_)/.test(target.id)) {
      if (target.id === 'p-spec' || target.id === 'p-price' || target.id === 'p-price-unit' || target.id === 'p-currency') {
        const prevEl = document.getElementById('p-unit-price-preview');
        if (prevEl && TJ.unitPricePreviewText) {
          prevEl.textContent = TJ.unitPricePreviewText(TJ.val('p-price'), TJ.val('p-currency') || state.productDraft.currency, TJ.val('p-spec'), TJ.val('p-price-unit'));
        }
      }
      schedulePersistProductDraft();
    } else if (target.id === 'qc-category' && state.recordDraft) {
      captureRecordDraft();
      state.recordDraft.quickCategoryId = target.value;
      const holder = document.getElementById('record-category-fields');
      if (holder) { holder.innerHTML = views.recordCategoryFieldsHtml(state.recordDraft); ui.enhanceSelects(holder); }
      const qn = document.getElementById('quick-notes-wrap');
      if (qn) qn.innerHTML = views.quickNotesHtml(state.recordDraft);
      const tWrap = document.getElementById('timer-strip-wrap');
      const tLbl = document.getElementById('brew-timer-label');
      const nextTimer = views.recordTimerLabel(state.recordDraft);
      if (tWrap) tWrap.classList.toggle('is-hidden', !nextTimer);
      if (tLbl && nextTimer) tLbl.textContent = nextTimer;
    } else if (target.id === 'w-product') {
      const prod = target.value ? store.product(target.value) : null;
      if (prod) {
        const cat = document.getElementById('w-category');
        const brand = document.getElementById('w-brand');
        const name = document.getElementById('w-name');
        if (cat) {
          cat.value = prod.categoryId;
          cat.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (brand) brand.value = prod.brand || '';
        if (name) name.value = prod.name || '';
      }
    } else if (target.id === 'cf-type') {
      const wrap = document.getElementById('cf-options-wrap');
      if (wrap) wrap.style.display = target.value === 'select' ? 'block' : 'none';
    } else if (target.id === 'backup-file' && target.files && target.files[0]) {
      const f = target.files[0];
      const lbl = document.getElementById('backup-file-label');
      if (lbl) lbl.textContent = '已选择：' + f.name;
      const reader = new FileReader();
      reader.onload = function () {
        const area = document.getElementById('backup-text');
        if (area) area.value = String(reader.result || '');
        TJ.toast('已读取文件，点下方按钮导入');
      };
      reader.readAsText(f, 'utf-8');
    }
  });

  document.addEventListener('keydown', function (event) {
    const viewerOpen = Boolean(TJ.photoViewer && TJ.photoViewer.isOpen());
    if (event.key === 'Escape') {
      if (viewerOpen && TJ.photoViewer) {
        TJ.photoViewer.close();
      } else {
        ui.closeModal();
      }
    } else if (viewerOpen && event.key === 'ArrowLeft') {
      TJ.photoViewer.step(-1);
    } else if (viewerOpen && event.key === 'ArrowRight') {
      TJ.photoViewer.step(1);
    }
  });

  window.TJ_AGENT_REFRESH = function (route) {
    if (route && route.charAt(0) === '#') {
      navigate(route, false);
      return;
    }
    renderCurrentOnly();
  };

  window.TJ_AGENT_NAVIGATE = function (target) {
    const hash = String(target || '').charAt(0) === '#' ? String(target) : ('#' + String(target || 'home'));
    if (location.hash === hash) {
      route();
      return;
    }
    try {
      history.pushState(null, '', hash);
      route();
    } catch (err) {
      location.hash = hash;
    }
  };

  // Android 系统返回键与原生分享回调桥接
  window.TJ_HANDLE_BACK = function () {
    if (TJ.photoViewer && TJ.photoViewer.isOpen()) {
      TJ.photoViewer.close();
      return true;
    }
    const modal = document.getElementById('modal-root');
    if (modal && modal.classList.contains('show')) {
      ui.closeModal();
      return true;
    }
    if (!isTab(state.currentHead)) {
      goBack();
      return true;
    }
    if (state.currentHead !== 'home') {
      navigate('#home', true);
      return true;
    }
    return false;
  };

  window.TJ_NATIVE_SHARE_DONE = function (ok, msg) {
    if (!ok && msg) TJ.toast(msg);
  };

  window.TJ_WEBDAV_EVENT = function (type, message, payloadJson) {
    const box = document.getElementById('webdav-status-box');
    const listBox = document.getElementById('webdav-list-box');
    let info = null;
    if (payloadJson) {
      try { info = JSON.parse(payloadJson); } catch (err) { info = null; }
    }
    if (type === 'progress') {
      if (box) box.textContent = message || '处理中…';
      return;
    }
    if (type === 'error') {
      if (box) box.textContent = message || '坚果云操作失败';
      TJ.toast(message || '坚果云操作失败');
      return;
    }
    if (type === 'tested') {
      TJ.toast(message || '连接成功');
      renderCurrentOnly();
      const nextBox = document.getElementById('webdav-status-box');
      if (nextBox) nextBox.textContent = message || '连接成功';
      return;
    }
    if (type === 'uploaded') {
      TJ.toast(message || '已备份到坚果云');
      renderCurrentOnly();
      const nextBox = document.getElementById('webdav-status-box');
      if (nextBox) nextBox.textContent = message || '已备份到坚果云';
      return;
    }
    if (type === 'auto-uploaded' || type === 'auto-error') {
      // 自动备份全程静默，仅在设置页停留时刷新状态展示
      if (state.currentHead === 'settings' || state.currentHead === 'categories') renderCurrentOnly();
      return;
    }
    if (type === 'listed') {
      const files = Array.isArray(info) ? info : [];
      if (box) box.textContent = files.length ? ('共找到 ' + files.length + ' 份云端备份，点「恢复」将先弹出差异预览') : '云端目录暂无 .json 备份文件';
      if (listBox) {
        if (!files.length) {
          listBox.innerHTML = '';
        } else {
          listBox.innerHTML = files.map(function (f) {
            const rawName = String(f.name || '');
            const isAuto = /^tasting-journal-auto-\d{4}-\d{2}-\d{2}\.json$/.test(rawName);
            const name = TJ.esc(rawName);
            const size = f.size ? TJ.formatBytes(f.size) : '';
            const mod = f.modified ? String(f.modified).replace(/GMT/i, '').trim() : '';
            return '<div class="webdav-row">'
              + '<div class="webdav-row-main"><b>' + name + (isAuto ? '<em class="wd-auto-tag">自动</em>' : '') + '</b>'
              + '<span>' + TJ.esc([size, mod].filter(Boolean).join(' · ')) + '</span></div>'
              + '<button type="button" class="mini-pill primary" data-act="webdav-restore-file" data-name="' + name + '">恢复</button>'
              + '</div>';
          }).join('');
        }
      }
      return;
    }
    if (type === 'downloaded' && info) {
      if (box) box.textContent = message || '正在读取备份文件…';
      try {
        const raw = readWebdavDownloadText(info.size || 0);
        if (!raw) {
          if (box) box.textContent = '备份文件为空，无法恢复';
          TJ.toast('备份文件为空');
          return;
        }
        if (box) box.textContent = '已下载 ' + (info.name || '') + '，请在弹窗确认合并或覆盖';
        openImportPreview(raw, '坚果云 · ' + (info.name || ''));
      } catch (err) {
        if (box) box.textContent = '读取下载缓存失败，请重试';
        TJ.toast('读取云端备份失败');
      }
    }
  };

  window.TJ_OTA_EVENT = function (type, message, payloadJson) {
    const box = document.getElementById('ota-status-box');
    let info = null;
    if (payloadJson) {
      try { info = JSON.parse(payloadJson); } catch (err) { info = null; }
    }
    if (type === 'progress') {
      if (box) box.textContent = message || '正在下载…';
      return;
    }
    if (type === 'error') {
      if (box) box.textContent = message || '更新失败';
      TJ.toast(message || '更新失败');
      return;
    }
    if (type === 'need-apk') {
      const tip = message || '发现新版本，需要更新 APK 安装包';
      const hasApk = Boolean(info && info.apkUrl && info.apkSha256 && window.TastingNative && window.TastingNative.installApkUpdate);
      if (box) {
        box.innerHTML = TJ.esc(tip)
          + (info && info.apkUrl
            ? ' <button type="button" class="link-btn" data-act="copy-text" data-text="' + TJ.esc(info.apkUrl) + '">复制下载链接</button>'
            : '');
      }
      if (hasApk) {
        const sizeText = info.apkSize ? TJ.formatBytes(info.apkSize) : '约 300 KB';
        ui.confirmSheet({
          title: '发现新安装包 ' + (info.version || ''),
          message: (info.notes ? info.notes + '\n' : '') + '此版本含原生功能升级（' + sizeText + '），将从官方 GitHub Release 下载并校验 SHA-256，随后拉起系统安装；原有记录与照片完整保留。',
          confirmLabel: '下载并安装 APK',
          onConfirm: function () {
            if (box) box.textContent = '正在准备下载安装包…';
            window.TastingNative.installApkUpdate(info.manifestUrl || TJ.val('ota-manifest-url'));
          }
        });
      } else {
        TJ.toast(tip);
      }
      return;
    }
    if (type === 'checked' && info) {
      if (info.isSame) {
        const sameMsg = '已是最新版本（' + info.version + '）';
        if (box) box.textContent = sameMsg;
        TJ.toast(sameMsg);
        return;
      }
      const sizeText = TJ.formatBytes(info.totalBytes || 0);
      const pinText = info.commit ? (' · ' + info.commit) : '';
      if (box) box.textContent = '发现新版本 ' + info.version + '（' + info.fileCount + ' 个文件，约 ' + sizeText + pinText + '）';
      ui.confirmSheet({
        title: '发现新版本 ' + info.version,
        message: (info.notes ? info.notes + '\n' : '') + '共 ' + info.fileCount + ' 个文件（约 ' + sizeText + pinText + '），SHA-256 校验后自动刷新，不丢失已有记录与照片。',
        confirmLabel: '立即更新',
        onConfirm: function () {
          if (box) box.textContent = '正在校验并下载更新…';
          if (window.TastingNative && window.TastingNative.installOtaUpdate) {
            window.TastingNative.installOtaUpdate(info.manifestUrl || TJ.val('ota-manifest-url'));
          }
        }
      });
      return;
    }
    if (type === 'installed') {
      if (box) box.textContent = message || '更新完成，正在刷新…';
      TJ.toast(message || '更新完成，正在刷新…');
    }
  };

  function fillDraftBarcode(code) {
    if (state.currentHead === 'product-edit' && state.productDraft) {
      const inp = document.getElementById('p-barcode');
      if (inp) inp.value = code;
      state.productDraft.barcode = code;
    }
  }

  window.TJ_HANDLE_SHORTCUT = function (mode) {
    if (mode === 'drink' || mode === 'food') {
      state.recordDraft = makeRecordDraft({ categoryFilter: mode });
    } else {
      state.recordDraft = makeRecordDraft({});
    }
    recordInitialSnap = draftSnap(state.recordDraft, 'record');
    navigate('#record-edit');
  };

  // 启动：应用主题 -> 迁移旧数据 -> 无损补全种子字段 -> 渲染路由
  store.applyTheme();
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) {
      mq.addEventListener('change', function () {
        if (store.getTheme() === 'auto') store.applyTheme('auto');
      });
    }
  }
  store.migrate();
  store.enrichLegacySeeds();
  store.enrichSeedIntents();
  setTimeout(function () { store.autoBackup(); }, 600);
  setTimeout(maybeRunWebdavAutoBackup, 4500);
  window.addEventListener('hashchange', function () { route(false); });
  window.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      flushDraftsAndRoute();
    } else if (timerInterval && timerStartedAt > 0) {
      timerSeconds = currentTimerSeconds();
      const disp = document.getElementById('brew-timer-display');
      if (disp) disp.textContent = formatTimer(timerSeconds);
      syncTimerRing(timerSeconds);
    }
  });
  window.addEventListener('pagehide', flushDraftsAndRoute);
  window.addEventListener('beforeunload', flushDraftsAndRoute);
  window.addEventListener('scroll', function () {
    if (scrollRaf) return;
    if (typeof requestAnimationFrame === 'function') {
      scrollRaf = requestAnimationFrame(function () {
        scrollRaf = 0;
        updateScrollChrome();
      });
    } else {
      updateScrollChrome();
    }
  }, { passive: true });
  // 冷启动/后台被系统回收重建后，自动恢复 12 小时内上次停留页面与未保存草稿
  let restoredTip = '';
  if (!location.hash || location.hash === '#' || location.hash === '#home') {
    const last = store.loadLastRoute();
    const isFresh = last && last.hash && last.hash !== '#home' && (Date.now() - Number(last.at || 0) < 12 * 3600 * 1000);
    if (isFresh) {
      let targetHash = String(last.hash);
      if (targetHash.indexOf('#product-edit') === 0) {
        const editId = targetHash.split('/')[1] || '';
        const sp = store.loadSavedProductDraft();
        if (sp && String(sp.id || '') === editId) {
          state.productDraft = Object.assign(makeProductDraft(editId), sp);
          productInitialSnap = draftSnap(state.productDraft, 'product');
          restoredTip = '已恢复刚才编辑中的产品档案';
        } else if (editId) {
          targetHash = '#product/' + editId;
        }
      } else if (targetHash.indexOf('#record-edit') === 0) {
        const editRecId = targetHash.split('/')[1] || '';
        if (editRecId) {
          const ser = store.loadSavedEditRecordDraft(editRecId);
          if (ser && store.record(editRecId)) {
            state.recordDraft = Object.assign(makeRecordDraft({ id: editRecId }), ser);
            recordInitialSnap = draftSnap(state.recordDraft, 'record');
            restoredTip = '已恢复刚才编辑中的品鉴记录';
          } else {
            targetHash = '#record/' + editRecId;
          }
        } else {
          const sr = store.loadSavedDraft();
          if (sr) {
            const sphotos = Array.isArray(sr.photos) ? sr.photos.slice(0, 3) : [];
            state.recordDraft = Object.assign(makeRecordDraft({}), sr, {
              photos: sphotos,
              addedPhotos: Array.isArray(sr.addedPhotos) && sr.addedPhotos.length ? sr.addedPhotos.slice(0, 3) : sphotos.slice(),
              removedPhotos: []
            });
            recordInitialSnap = draftSnap(state.recordDraft, 'record');
            restoredTip = '已恢复刚才未保存的品鉴草稿';
          }
        }
      }
      try { history.replaceState(null, '', targetHash); } catch (err) { location.hash = targetHash; }
    }
  }
  route(false);
  if (restoredTip) setTimeout(function () { TJ.toast(restoredTip); }, 180);
  if (window.TastingNative && window.TastingNative.markBundleHealthy) {
    window.TastingNative.markBundleHealthy();
  }
})(window.TJ);
