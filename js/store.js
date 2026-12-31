/* 品鉴手记 — 本地存储、分类树、照片库、旧版迁移与备份恢复 */
window.TJ = window.TJ || {};

(function (TJ) {
  const KEYS = TJ.KEYS;
  const cache = Object.create(null);
  const dbCache = Object.create(null);
  const photoUrlCache = Object.create(null);
  const photoUrlOrder = [];
  const PHOTO_CACHE_MAX = 24;
  const PHOTO_CACHE_MAX_BYTES = 8 * 1024 * 1024;
  let photoCacheBytes = 0;
  let recordsSortedCache = null;
  let recordStatsCache = null;
  let productMapCache = null;
  let detectedImageMime = null;

  function touchPhotoCacheKey(key) {
    const idx = photoUrlOrder.indexOf(key);
    if (idx >= 0) photoUrlOrder.splice(idx, 1);
    photoUrlOrder.push(key);
  }

  function evictPhotoUrl(key) {
    if (!key) return;
    if (Object.prototype.hasOwnProperty.call(photoUrlCache, key)) {
      photoCacheBytes -= String(photoUrlCache[key] || '').length;
      if (photoCacheBytes < 0) photoCacheBytes = 0;
      delete photoUrlCache[key];
    }
    const idx = photoUrlOrder.indexOf(key);
    if (idx >= 0) photoUrlOrder.splice(idx, 1);
  }

  function cachePhotoUrl(key, url) {
    if (!key || !url) return;
    if (Object.prototype.hasOwnProperty.call(photoUrlCache, key)) {
      photoCacheBytes -= String(photoUrlCache[key] || '').length;
      photoUrlCache[key] = url;
      photoCacheBytes += String(url).length;
      touchPhotoCacheKey(key);
    } else {
      photoUrlCache[key] = url;
      photoCacheBytes += String(url).length;
      photoUrlOrder.push(key);
    }
    while (photoUrlOrder.length > PHOTO_CACHE_MAX || (photoCacheBytes > PHOTO_CACHE_MAX_BYTES && photoUrlOrder.length > 1)) {
      evictPhotoUrl(photoUrlOrder[0]);
    }
  }

  function clearPhotoCache() {
    Object.keys(photoUrlCache).forEach(function (k) { delete photoUrlCache[k]; });
    photoUrlOrder.length = 0;
    photoCacheBytes = 0;
  }

  function readRaw(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function read(key, fallback) {
    if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    const data = readRaw(key, fallback);
    cache[key] = data;
    return data;
  }

  // silent=true 时失败不弹提示（用于回滚、批量写入等由调用方统一提示的场景）。
  function write(key, value, silent) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      cache[key] = value;
      if (key === KEYS.records) {
        recordsSortedCache = null;
        recordStatsCache = null;
      }
      if (key === KEYS.products) {
        productMapCache = null;
      }
      return true;
    } catch (err) {
      if (!silent) TJ.toast('本机存储空间不足，请清理照片或导出备份后重试');
      return false;
    }
  }

  // 静默写入：用于自动备份等后台动作，失败时不弹提示。
  function writeSilent(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      cache[key] = value;
      return true;
    } catch (err) {
      return false;
    }
  }

  function clearCache() {
    Object.keys(cache).forEach(function (k) { delete cache[k]; });
    recordsSortedCache = null;
    recordStatsCache = null;
    productMapCache = null;
  }

  // ---------- 主题 ----------
  function getTheme() {
    const mode = read(KEYS.theme, 'auto');
    return (mode === 'light' || mode === 'dark' || mode === 'auto') ? mode : 'auto';
  }

  function setTheme(mode) {
    const next = (mode === 'light' || mode === 'dark' || mode === 'auto') ? mode : 'auto';
    write(KEYS.theme, next);
    applyTheme(next);
    return next;
  }

  function isDarkResolved(mode) {
    const m = mode || getTheme();
    if (m === 'dark') return true;
    if (m === 'light') return false;
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  const PAPER_KEY = 'tasting_paper_v1';
  const PAPER_BG = { amber: '#f6efe4', matcha: '#eff3ea', seasalt: '#edf3f7' };

  function getPaper() {
    const p = read(PAPER_KEY, 'amber');
    return (p === 'amber' || p === 'matcha' || p === 'seasalt') ? p : 'amber';
  }

  function setPaper(paper) {
    const next = (paper === 'amber' || paper === 'matcha' || paper === 'seasalt') ? paper : 'amber';
    write(PAPER_KEY, next);
    applyTheme(getTheme());
    return next;
  }

  function applyTheme(mode) {
    const m = mode || getTheme();
    const paper = getPaper();
    const dark = isDarkResolved(m);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.setAttribute('data-paper', paper);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#14110e' : (PAPER_BG[paper] || '#f6efe4'));
    if (window.TastingNative && window.TastingNative.setSystemBars) {
      window.TastingNative.setSystemBars(dark);
    }
  }

  // ---------- 分类与字段 ----------
  function categories() {
    const list = read(KEYS.categories, TJ.DEFAULT_CATEGORIES);
    return Array.isArray(list) && list.length ? list : TJ.DEFAULT_CATEGORIES;
  }

  function category(id) {
    return categories().find(function (item) { return item.id === id; }) || null;
  }

  function categoryName(id) {
    const item = category(id);
    return item ? item.name : '未分类';
  }

  function categoryColor(id) {
    const item = category(id);
    return item ? TJ.safeColor(item.color, '#847b6e') : '#847b6e';
  }

  function childrenOf(id) {
    return categories().filter(function (item) { return item.parentId === id; });
  }

  function isSelfOrDescendant(candidateId, categoryId) {
    let current = category(categoryId);
    let guard = 0;
    while (current && guard < 12) {
      if (current.id === candidateId) return true;
      current = current.parentId ? category(current.parentId) : null;
      guard += 1;
    }
    return false;
  }

  function inCategory(itemCategoryId, filterId) {
    if (!filterId || filterId === 'all') return true;
    return isSelfOrDescendant(filterId, itemCategoryId);
  }

  function categoryPath(id) {
    const names = [];
    let current = category(id);
    let guard = 0;
    while (current && guard < 12) {
      names.unshift(current.name);
      current = current.parentId ? category(current.parentId) : null;
      guard += 1;
    }
    return names.join(' / ') || '未分类';
  }

  function orderedCategories() {
    const list = categories();
    const out = [];
    const seen = Object.create(null);
    function visit(parentId, depth) {
      list.filter(function (item) { return (item.parentId || '') === parentId; }).forEach(function (item) {
        if (seen[item.id]) return;
        seen[item.id] = true;
        out.push({ item: item, depth: depth });
        visit(item.id, depth + 1);
      });
    }
    visit('', 0);
    // 兜底：若出现循环或孤立节点，确保不丢失
    list.forEach(function (item) {
      if (!seen[item.id]) out.push({ item: item, depth: 0 });
    });
    return out;
  }

  function customFields() {
    const list = read(KEYS.customFields, []);
    return Array.isArray(list) ? list : [];
  }

  function fieldsFor(categoryId, where) {
    const item = category(categoryId);
    const profile = TJ.PROFILES[item ? item.profile : 'generic'] || TJ.PROFILES.generic;
    const base = profile[where + 'Fields'] || [];
    const extra = customFields()
      .filter(function (field) {
        return field.where === where && isSelfOrDescendant(field.categoryId, categoryId);
      })
      .map(function (field) {
        return {
          key: 'cf_' + field.id,
          label: field.label,
          type: field.type,
          options: field.options || [],
          custom: true
        };
      });
    return base.concat(extra);
  }

  // ---------- 实体读取 ----------
  function products() {
    const list = read(KEYS.products, []);
    return Array.isArray(list) ? list : [];
  }

  function product(id) {
    if (!id) return null;
    if (!productMapCache) {
      productMapCache = Object.create(null);
      products().forEach(function (item) { productMapCache[item.id] = item; });
    }
    return productMapCache[id] || null;
  }

  function productColor(item) {
    if (item && item.color) return TJ.safeColor(item.color, categoryColor(item.categoryId));
    return categoryColor(item ? item.categoryId : '');
  }

  function productTitle(item) {
    if (!item) return '未知产品';
    return item.brand ? item.brand + ' · ' + item.name : (item.name || '未命名产品');
  }

  function categoryOfProduct(productId) {
    const item = product(productId);
    return item ? item.categoryId : '';
  }

  function records() {
    if (recordsSortedCache) return recordsSortedCache;
    const list = read(KEYS.records, []);
    if (!Array.isArray(list)) {
      recordsSortedCache = [];
      return recordsSortedCache;
    }
    recordsSortedCache = list.slice().sort(function (a, b) {
      const byAt = String(b.at || '').localeCompare(String(a.at || ''));
      if (byAt !== 0) return byAt;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return recordsSortedCache;
  }

  function record(id) {
    return records().find(function (item) { return item.id === id; }) || null;
  }

  function recordsOf(productId) {
    return records().filter(function (item) { return item.productId === productId; });
  }

  function recordStatsMap() {
    if (recordStatsCache) return recordStatsCache;
    const map = Object.create(null);
    records().forEach(function (item) {
      const pid = item.productId;
      if (!pid) return;
      if (!map[pid]) {
        map[pid] = { count: 0, scoredCount: 0, scoreSum: 0, repurchaseYes: 0, lastAt: '', latestRecord: item };
      }
      const st = map[pid];
      st.count += 1;
      const score = Number(item.score);
      if (score > 0) {
        st.scoredCount += 1;
        st.scoreSum += score;
      }
      if (item.repurchase === 'yes') st.repurchaseYes += 1;
      if (!st.lastAt) st.lastAt = String(item.at || '');
    });
    Object.keys(map).forEach(function (pid) {
      const st = map[pid];
      st.avg = st.scoredCount ? (st.scoreSum / st.scoredCount).toFixed(1) : null;
      st.avgNum = st.scoredCount ? (st.scoreSum / st.scoredCount) : 0;
    });
    recordStatsCache = map;
    return recordStatsCache;
  }

  function latestRecordTimeByProduct() {
    const map = Object.create(null);
    const stats = recordStatsMap();
    Object.keys(stats).forEach(function (pid) { map[pid] = stats[pid].lastAt; });
    return map;
  }

  function averageScore(productId) {
    const st = recordStatsMap()[productId];
    return st ? st.avg : null;
  }

  function wishes() {
    const list = read(KEYS.wishlist, []);
    return Array.isArray(list) ? list : [];
  }

  function wish(id) {
    return wishes().find(function (item) { return item.id === id; }) || null;
  }

  function productByBarcode(code) {
    const clean = String(code || '').replace(/[^0-9]/g, '');
    if (!clean) return null;
    return products().find(function (item) {
      return String(item.barcode || '').replace(/[^0-9]/g, '') === clean;
    }) || null;
  }

  function pantryStatusOf(item) {
    if (!item) return null;
    const stock = (item.stockCount !== undefined && item.stockCount !== null && item.stockCount !== '')
      ? Number(item.stockCount) : null;
    const shelfDays = Number(item.shelfDays || 0);
    const openedAt = item.openedAt ? String(item.openedAt).slice(0, 10) : '';
    let daysOpen = null;
    let daysLeft = null;
    let urgency = '';
    if (openedAt && /^\d{4}-\d{2}-\d{2}$/.test(openedAt)) {
      const op = openedAt.split('-');
      const np = TJ.today().split('-');
      const t0 = Date.UTC(Number(op[0]), Number(op[1]) - 1, Number(op[2]));
      const now = Date.UTC(Number(np[0]), Number(np[1]) - 1, Number(np[2]));
      if (Number.isFinite(t0) && Number.isFinite(now)) {
        daysOpen = Math.max(0, Math.floor((now - t0) / 86400000));
        if (shelfDays > 0) {
          daysLeft = shelfDays - daysOpen;
          if (daysLeft <= 0) urgency = 'expired';
          else if (daysLeft <= Math.max(3, Math.ceil(shelfDays * 0.3))) urgency = 'soon';
        }
      }
    }
    const lowStock = stock !== null && Number.isFinite(stock) && stock <= 1 && stock >= 0;
    if (!urgency && lowStock) urgency = 'low';
    if (!openedAt && !shelfDays && stock === null) return null;
    return {
      openedAt: openedAt,
      shelfDays: shelfDays,
      stockCount: stock,
      daysOpen: daysOpen,
      daysLeft: daysLeft,
      lowStock: lowStock,
      urgency: urgency
    };
  }

  function pantryAlerts() {
    const out = [];
    products().forEach(function (item) {
      const st = pantryStatusOf(item);
      if (!st || !st.urgency) return;
      out.push({ product: item, status: st });
    });
    const rank = { expired: 0, soon: 1, low: 2 };
    out.sort(function (a, b) {
      const ra = rank[a.status.urgency] !== undefined ? rank[a.status.urgency] : 9;
      const rb = rank[b.status.urgency] !== undefined ? rank[b.status.urgency] : 9;
      if (ra !== rb) return ra - rb;
      return (a.status.daysLeft === null ? 999 : a.status.daysLeft) - (b.status.daysLeft === null ? 999 : b.status.daysLeft);
    });
    return out;
  }

  function wishByProduct(productId) {
    if (!productId) return null;
    return wishes().find(function (item) { return item.productId === productId; }) || null;
  }

  function purchases() {
    const list = read(KEYS.purchases, []);
    return Array.isArray(list) ? list : [];
  }

  // ---------- 实体写入 ----------
  // 按 id 合并：调用方未提供的字段（如 coverPhotoId、speculative、legacyId）保持原值，
  // 避免表单保存时静默丢字段。
  function saveProduct(item) {
    const list = products().slice();
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = Object.assign({}, list[index], item);
    else list.unshift(item);
    return write(KEYS.products, list);
  }

  function deleteProduct(id) {
    const prod = product(id);
    if (prod && prod.coverPhotoId && String(prod.coverPhotoId).indexOf('cover_') === 0) {
      photoDelete(prod.coverPhotoId);
    }
    const ownRecords = recordsOf(id);
    ownRecords.forEach(function (rec) {
      (rec.photos || []).forEach(photoDelete);
    });
    const rawRecords = read(KEYS.records, []);
    const ok1 = write(KEYS.products, products().filter(function (item) { return item.id !== id; }));
    const ok2 = write(KEYS.records, (Array.isArray(rawRecords) ? rawRecords : []).filter(function (item) { return item.productId !== id; }));
    const ok3 = write(KEYS.wishlist, wishes().filter(function (item) { return item.productId !== id; }));
    const ok4 = write(KEYS.purchases, purchases().filter(function (item) { return item.productId !== id; }));
    return ok1 && ok2 && ok3 && ok4;
  }

  function saveRecord(item) {
    const raw = read(KEYS.records, []);
    const list = Array.isArray(raw) ? raw.slice() : [];
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = Object.assign({}, list[index], item);
    else list.unshift(item);
    return write(KEYS.records, list);
  }

  function deleteRecord(id) {
    const item = record(id);
    if (item) {
      const photos = item.photos || [];
      photos.forEach(photoDelete);
      if (item.productId && photos.length) {
        const prod = product(item.productId);
        if (prod && prod.coverPhotoId && photos.indexOf(prod.coverPhotoId) !== -1) {
          saveProduct(Object.assign({}, prod, { coverPhotoId: '', updatedAt: new Date().toISOString() }));
        }
      }
    }
    const raw = read(KEYS.records, []);
    return write(KEYS.records, (Array.isArray(raw) ? raw : []).filter(function (entry) { return entry.id !== id; }));
  }

  function saveWish(item) {
    const list = wishes().slice();
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = item;
    else list.unshift(item);
    return write(KEYS.wishlist, list);
  }

  function deleteWish(id) {
    return write(KEYS.wishlist, wishes().filter(function (item) { return item.id !== id; }));
  }

  function toggleWish(productId) {
    const list = wishes().slice();
    const index = list.findIndex(function (item) { return item.productId === productId; });
    if (index >= 0) {
      list.splice(index, 1);
      return write(KEYS.wishlist, list) ? 'removed' : '';
    }
    const target = product(productId);
    if (!target) return '';
    list.unshift({
      id: TJ.uid('wish'),
      productId: productId,
      name: target.name,
      brand: target.brand,
      categoryId: target.categoryId,
      priority: 2,
      targetPrice: null,
      note: '',
      createdAt: new Date().toISOString()
    });
    return write(KEYS.wishlist, list) ? 'added' : '';
  }

  function saveCategory(item) {
    const list = categories().slice();
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = item;
    else list.push(item);
    return write(KEYS.categories, list);
  }

  function deleteCategory(id) {
    return write(KEYS.categories, categories().filter(function (item) { return item.id !== id; }));
  }

  function saveCustomField(item) {
    const list = customFields().slice();
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = item;
    else list.push(item);
    return write(KEYS.customFields, list);
  }

  function deleteCustomField(id) {
    return write(KEYS.customFields, customFields().filter(function (item) { return item.id !== id; }));
  }

  function savePurchase(item) {
    const list = purchases().slice();
    const index = list.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) list[index] = item;
    else list.unshift(item);
    return write(KEYS.purchases, list);
  }

  function deletePurchase(id) {
    return write(KEYS.purchases, purchases().filter(function (item) { return item.id !== id; }));
  }

  // ---------- 照片 IndexedDB ----------
  function openDb(name) {
    if (dbCache[name]) return dbCache[name];
    dbCache[name] = new Promise(function (resolve, reject) {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains('photos')) {
          request.result.createObjectStore('photos');
        }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        delete dbCache[name];
        reject(request.error);
      };
    });
    return dbCache[name];
  }

  async function photoPut(id, dataUrl) {
    try {
      const db = await openDb(TJ.PHOTO_DBS[0]);
      const ok = await new Promise(function (resolve) {
        const tx = db.transaction('photos', 'readwrite');
        tx.objectStore('photos').put(dataUrl, id);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      });
      if (ok) cachePhotoUrl(id, dataUrl);
      return ok;
    } catch (err) {
      return false;
    }
  }

  async function photoGet(id) {
    if (!id) return null;
    if (Object.prototype.hasOwnProperty.call(photoUrlCache, id)) {
      touchPhotoCacheKey(id);
      return photoUrlCache[id];
    }
    for (let i = 0; i < TJ.PHOTO_DBS.length; i += 1) {
      try {
        const db = await openDb(TJ.PHOTO_DBS[i]);
        const result = await new Promise(function (resolve) {
          const req = db.transaction('photos', 'readonly').objectStore('photos').get(id);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
        if (result) {
          cachePhotoUrl(id, result);
          return result;
        }
      } catch (err) { /* 继续尝试兼容旧库 */ }
    }
    return null;
  }

  async function photoGetThumb(id) {
    const thumb = await photoGet('thumb_' + id);
    if (thumb) return thumb;
    return photoGet(id);
  }

  async function photoDelete(id) {
    const ids = [id, 'thumb_' + id];
    ids.forEach(evictPhotoUrl);
    for (let i = 0; i < TJ.PHOTO_DBS.length; i += 1) {
      try {
        const db = await openDb(TJ.PHOTO_DBS[i]);
        const tx = db.transaction('photos', 'readwrite');
        ids.forEach(function (k) { tx.objectStore('photos').delete(k); });
      } catch (err) { /* 忽略 */ }
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsDataURL(file);
    });
  }

  function canDecodeDataUrl(url) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () { resolve(true); };
      img.onerror = function () { resolve(false); };
      img.src = url;
    });
  }

  function isHeicLike(file, dataUrl) {
    const name = String((file && file.name) || '');
    const type = String((file && file.type) || '');
    if (/\.(heic|heif)$/i.test(name) || /image\/hei[cf]/i.test(type)) return true;
    return typeof dataUrl === 'string' && /^data:image\/hei[cf]/i.test(dataUrl);
  }

  // 读取图片并自动兼容 HEIC/HEIF：浏览器直解失败时依次走 Android 原生解码 / 本地预览 sips 转换
  async function readImageCompatible(file) {
    const raw = await readFileAsDataUrl(file);
    if (await canDecodeDataUrl(raw)) return raw;

    const heic = isHeicLike(file, raw);
    if (window.TastingNative && window.TastingNative.decodeImageToPng) {
      const converted = window.TastingNative.decodeImageToPng(raw);
      if (converted && await canDecodeDataUrl(converted)) return converted;
    }

    if (typeof fetch === 'function' && location && /^https?:$/i.test(location.protocol)) {
      try {
        const resp = await fetch('/__decode-heic', { method: 'POST', body: file });
        if (resp.ok) {
          const blob = await resp.blob();
          const pngUrl = await readFileAsDataUrl(blob);
          if (await canDecodeDataUrl(pngUrl)) return pngUrl;
        }
      } catch (err) { /* 非 preview-server 环境忽略 */ }
    }

    const err = new Error(heic
      ? '暂无法直接解码 HEIC/HEIF 格式，请先另存为 JPG/PNG 后上传'
      : '图片格式不支持或已损坏，请换一张 JPG/PNG 重试');
    err.code = heic ? 'HEIC_UNSUPPORTED' : 'IMAGE_DECODE_FAILED';
    throw err;
  }

  function detectImageMime() {
    if (detectedImageMime) return detectedImageMime;
    try {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 4;
      const probe = c.toDataURL('image/webp', 0.8);
      detectedImageMime = probe && probe.indexOf('data:image/webp') === 0 ? 'image/webp' : 'image/jpeg';
    } catch (err) {
      detectedImageMime = 'image/jpeg';
    }
    return detectedImageMime;
  }

  function compressImage(dataUrl, maxDim, quality) {
    const max = maxDim || 1280;
    const q = quality || 0.82;
    const mime = detectImageMime();
    return new Promise(function (resolve) {
      const image = new Image();
      image.onload = function () {
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(mime, q));
      };
      image.onerror = function () { resolve(dataUrl); };
      image.src = dataUrl;
    });
  }

  async function compressImageWithThumb(dataUrl) {
    const full = await compressImage(dataUrl, 1280, 0.82);
    const thumb = await compressImage(full, 240, 0.72);
    return { full: full, thumb: thumb };
  }

  // ---------- 迁移与种子字段无损补全 ----------
  function buildNoodleSeedMap() {
    const map = Object.create(null);
    (typeof SEED_PRODUCTS !== 'undefined' ? SEED_PRODUCTS : []).forEach(function (raw) {
      map[raw.id] = raw;
    });
    return map;
  }

  function buildCoffeeSeedMap() {
    const map = Object.create(null);
    (typeof COFFEE_PRODUCTS !== 'undefined' ? COFFEE_PRODUCTS : []).forEach(function (raw) {
      map[raw.id] = raw;
    });
    return map;
  }

  function migrate() {
    if (read(KEYS.migrated, false)) return;
    const list = products().slice();
    const recordList = read(KEYS.records, []).slice();
    const wishList = wishes().slice();
    const purchaseList = purchases().slice();
    const stamp = new Date().toISOString();

    const noodleOverrides = read('noodle_android_overrides_v1', {});
    const noodleCustom = read('noodle_android_custom_v1', []);
    const noodleIds = noodleCustom.map(function (item) { return item.id; });
    (typeof SEED_PRODUCTS !== 'undefined' ? SEED_PRODUCTS : [])
      .filter(function (item) { return noodleIds.indexOf(item.id) === -1; })
      .concat(noodleCustom)
      .forEach(function (raw) {
        const merged = Object.assign({}, raw, noodleOverrides[raw.id] || {});
        list.push({
          id: 'n_' + raw.id,
          legacyId: raw.id,
          name: (merged.name || '') + (merged.flavor ? ' ' + merged.flavor : ''),
          brand: merged.brand || '',
          designer: '',
          categoryId: 'noodle',
          color: merged.color || '#C64A2E',
          origin: merged.origin || '',
          description: merged.description || '',
          packaging: merged.packageType || '',
          intent: '',
          scenario: '',
          tradeoff: '',
          sourceType: '官方',
          sourceNote: (merged.sourceName || '') + (merged.sourceUrl ? ' · ' + merged.sourceUrl : ''),
          tags: merged.tags || [],
          spec: merged.packageType || '',
          price: merged.purchase ? merged.purchase.referencePrice : null,
          priceUnit: '',
          currency: 'CNY',
          channel: merged.purchase ? merged.purchase.channel : '',
          fields: {
            form: merged.packageType || '',
            soupType: merged.soupType || '',
            spice: merged.spiceLevel !== undefined ? String(merged.spiceLevel) : '',
            salt: merged.saltLevel !== undefined ? String(merged.saltLevel) : ''
          },
          createdAt: stamp,
          updatedAt: stamp
        });
      });

    const coffeeOverrides = read('coffee_overrides_v1', {});
    const coffeeCustom = read('coffee_custom_v1', []);
    const coffeeIds = coffeeCustom.map(function (item) { return item.id; });
    (typeof COFFEE_PRODUCTS !== 'undefined' ? COFFEE_PRODUCTS : [])
      .filter(function (item) { return coffeeIds.indexOf(item.id) === -1; })
      .concat(coffeeCustom)
      .forEach(function (raw) {
        const merged = Object.assign({}, raw, coffeeOverrides[raw.id] || {});
        const originParts = [merged.originCountry, merged.originRegion].filter(Boolean);
        list.push({
          id: 'c_' + raw.id,
          legacyId: raw.id,
          name: merged.name || '',
          brand: merged.roaster || '',
          designer: merged.estate || '',
          categoryId: 'coffee',
          color: merged.color || '#8A5A3C',
          origin: originParts.join(' · '),
          harvest: merged.harvest || '',
          description: merged.description || '',
          packaging: merged.roastLevel || '',
          intent: '',
          scenario: '',
          tradeoff: '',
          sourceType: '官方',
          sourceNote: (merged.sourceName || '') + (merged.sourceUrl ? ' · ' + merged.sourceUrl : ''),
          tags: merged.flavorTags || [],
          spec: merged.altitude || '',
          price: merged.purchase ? merged.purchase.referencePrice : null,
          priceUnit: merged.purchase ? (merged.purchase.priceUnit || '') : '',
          currency: merged.purchase ? (merged.purchase.currency || 'CNY') : 'CNY',
          channel: merged.purchase ? merged.purchase.channel : '',
          fields: {
            form: '豆',
            process: merged.process || '',
            variety: merged.variety || '',
            roast: merged.roastLevel || ''
          },
          createdAt: stamp,
          updatedAt: stamp
        });
      });

    read('noodle_android_tastings_v1', []).forEach(function (item) {
      recordList.push({
        id: 'nt_' + item.id,
        productId: 'n_' + item.productId,
        at: item.tastedAt,
        score: item.overallScore,
        taste: '',
        aroma: '',
        feel: item.notes || '',
        repurchase: item.wouldRepurchase ? 'yes' : 'no',
        photos: item.photos || [],
        price: null,
        channel: '',
        fields: {
          soup: String(item.soupScore),
          noodle: String(item.noodleScore),
          topping: String(item.toppingScore)
        },
        createdAt: item.createdAt || stamp,
        updatedAt: stamp
      });
    });

    read('coffee_tastings_v1', []).forEach(function (item) {
      recordList.push({
        id: 'ct_' + item.id,
        productId: 'c_' + item.beanId,
        at: item.tastedAt,
        score: item.overallScore,
        taste: '',
        aroma: '',
        feel: item.notes || '',
        repurchase: item.wouldRepurchase ? 'yes' : 'no',
        photos: item.photos || [],
        price: null,
        channel: '',
        fields: {
          brew: item.brewMethod || '',
          dose: item.doseGrams === null || item.doseGrams === undefined ? '' : String(item.doseGrams),
          water: item.waterGrams === null || item.waterGrams === undefined ? '' : String(item.waterGrams),
          temp: item.waterTemp === null || item.waterTemp === undefined ? '' : String(item.waterTemp),
          aroma: String(item.aromaScore),
          acidity: String(item.acidityScore),
          sweetness: String(item.sweetnessScore),
          body: String(item.bodyScore),
          balance: String(item.balanceScore)
        },
        createdAt: item.createdAt || stamp,
        updatedAt: stamp
      });
    });

    read('noodle_android_wishlist_v1', []).forEach(function (item) {
      wishList.push({
        id: 'nw_' + item.productId,
        productId: 'n_' + item.productId,
        name: '',
        brand: '',
        categoryId: 'noodle',
        priority: Number(item.priority || 2),
        targetPrice: item.targetPrice || null,
        note: item.note || '',
        createdAt: item.addedAt || stamp
      });
    });

    read('coffee_wishlist_v1', []).forEach(function (item) {
      wishList.push({
        id: 'cw_' + item.beanId,
        productId: 'c_' + item.beanId,
        name: '',
        brand: '',
        categoryId: 'coffee',
        priority: Number(item.priority || 2),
        targetPrice: item.targetPrice === undefined ? null : item.targetPrice,
        note: item.note || '',
        createdAt: item.addedAt || stamp
      });
    });

    read('noodle_android_purchases_v1', []).forEach(function (item) {
      purchaseList.push({
        id: 'np_' + item.id,
        productId: 'n_' + item.productId,
        at: item.purchasedAt,
        channel: item.channel,
        quantity: item.quantity,
        totalPrice: item.totalPrice,
        currency: 'CNY',
        status: item.status,
        note: item.note || ''
      });
    });

    read('coffee_purchases_v1', []).forEach(function (item) {
      purchaseList.push({
        id: 'cp_' + item.id,
        productId: 'c_' + item.beanId,
        at: item.purchasedAt,
        channel: item.channel,
        quantity: item.quantity,
        totalPrice: item.totalPrice,
        currency: item.currency || 'CNY',
        status: item.status,
        note: item.note || ''
      });
    });

    write(KEYS.products, list);
    write(KEYS.records, recordList);
    write(KEYS.wishlist, wishList);
    write(KEYS.purchases, purchaseList);
    write(KEYS.migrated, true);
    write(KEYS.enriched, true);
  }

  // 为已从旧版迁移过来的种子产品无损补全 color / origin / priceUnit / description / harvest。
  function enrichLegacySeeds() {
    if (read(KEYS.enriched, false)) return;
    const noodles = buildNoodleSeedMap();
    const coffees = buildCoffeeSeedMap();
    let changed = false;
    const next = products().map(function (item) {
      if (!item.legacyId) return item;
      const copy = Object.assign({}, item);
      let updated = false;
      if (String(item.id).indexOf('n_') === 0 && noodles[item.legacyId]) {
        const seed = noodles[item.legacyId];
        if (!copy.color && seed.color) { copy.color = seed.color; updated = true; }
        if (!copy.origin && seed.origin) { copy.origin = seed.origin; updated = true; }
        if (!copy.description && seed.description) { copy.description = seed.description; updated = true; }
      } else if (String(item.id).indexOf('c_') === 0 && coffees[item.legacyId]) {
        const seed = coffees[item.legacyId];
        const origin = [seed.originCountry, seed.originRegion].filter(Boolean).join(' · ');
        if (!copy.color && seed.color) { copy.color = seed.color; updated = true; }
        if (!copy.origin && origin) { copy.origin = origin; updated = true; }
        if (!copy.harvest && seed.harvest) { copy.harvest = seed.harvest; updated = true; }
        if (!copy.description && seed.description) { copy.description = seed.description; updated = true; }
        if (!copy.priceUnit && seed.purchase && seed.purchase.priceUnit) {
          copy.priceUnit = seed.purchase.priceUnit;
          updated = true;
        }
      }
      if (updated) changed = true;
      return copy;
    });
    if (changed) write(KEYS.products, next);
    write(KEYS.enriched, true);
  }

  function referencedPhotoIds(extraIds) {
    const set = Object.create(null);
    records().forEach(function (rec) {
      (rec.photos || []).forEach(function (id) {
        if (id) set[id] = true;
      });
    });
    products().forEach(function (prod) {
      if (prod.coverPhotoId) set[prod.coverPhotoId] = true;
    });
    const savedProdDraft = loadSavedProductDraft();
    if (savedProdDraft) {
      if (savedProdDraft.coverPhotoId) set[savedProdDraft.coverPhotoId] = true;
      (savedProdDraft.addedCoverIds || []).forEach(function (id) { if (id) set[id] = true; });
    }
    const savedEditRec = loadSavedEditRecordDraft();
    if (savedEditRec && Array.isArray(savedEditRec.photos)) {
      savedEditRec.photos.forEach(function (id) { if (id) set[id] = true; });
    }
    (extraIds || []).forEach(function (id) {
      if (id) set[id] = true;
    });
    return set;
  }

  async function scanDbPhotos(dbName) {
    const entries = [];
    try {
      const db = await openDb(dbName);
      await new Promise(function (resolve) {
        const tx = db.transaction('photos', 'readonly');
        const req = tx.objectStore('photos').openCursor();
        req.onsuccess = function (event) {
          const cursor = event.target.result;
          if (!cursor) return resolve();
          const val = cursor.value;
          const bytes = typeof val === 'string' ? Math.round(val.length * 0.75) : 0;
          entries.push({ dbName: dbName, id: String(cursor.key), bytes: bytes });
          cursor.continue();
        };
        req.onerror = function () { resolve(); };
      });
    } catch (err) { /* 库不存在或无法打开时跳过 */ }
    return entries;
  }

  async function photoStats(extraIds) {
    const refMap = referencedPhotoIds(extraIds);
    const seenIds = Object.create(null);
    const orphans = [];
    let totalEntries = 0;
    let totalBytes = 0;
    let orphanBytes = 0;

    for (let i = 0; i < TJ.PHOTO_DBS.length; i += 1) {
      const entries = await scanDbPhotos(TJ.PHOTO_DBS[i]);
      entries.forEach(function (entry) {
        totalEntries += 1;
        totalBytes += entry.bytes;
        const baseId = entry.id.indexOf('thumb_') === 0 ? entry.id.slice(6) : entry.id;
        if (entry.id.indexOf('thumb_') !== 0) seenIds[entry.id] = true;
        if (!refMap[baseId]) {
          orphans.push(entry);
          orphanBytes += entry.bytes;
        }
      });
    }

    const refKeys = Object.keys(refMap);
    let missingCount = 0;
    let referencedFound = 0;
    refKeys.forEach(function (id) {
      if (seenIds[id]) referencedFound += 1;
      else missingCount += 1;
    });

    return {
      totalEntries: totalEntries,
      uniqueCount: Object.keys(seenIds).length,
      referencedCount: referencedFound,
      missingCount: missingCount,
      orphanCount: orphans.length,
      totalBytes: totalBytes,
      orphanBytes: orphanBytes,
      orphans: orphans
    };
  }

  async function cleanOrphanPhotos(extraIds) {
    const stats = await photoStats(extraIds);
    let removedCount = 0;
    let freedBytes = 0;
    for (let i = 0; i < stats.orphans.length; i += 1) {
      const entry = stats.orphans[i];
      try {
        const db = await openDb(entry.dbName);
        const ok = await new Promise(function (resolve) {
          const tx = db.transaction('photos', 'readwrite');
          tx.objectStore('photos').delete(entry.id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
        if (ok) {
          evictPhotoUrl(entry.id);
          removedCount += 1;
          freedBytes += entry.bytes;
        }
      } catch (err) { /* 忽略单项失败 */ }
    }
    return { removedCount: removedCount, freedBytes: freedBytes };
  }

  async function exportFullBackup() {
    const backup = exportBackup();
    const refIds = Object.keys(referencedPhotoIds([]));
    const photos = {};
    let photoCount = 0;
    let missingCount = 0;
    for (let i = 0; i < refIds.length; i += 1) {
      const id = refIds[i];
      const dataUrl = await photoGet(id);
      if (dataUrl && typeof dataUrl === 'string') {
        photos[id] = dataUrl;
        photoCount += 1;
      } else {
        missingCount += 1;
      }
    }
    backup.photos = photos;
    return { backup: backup, photoCount: photoCount, missingCount: missingCount };
  }

  async function restorePhotos(photosMap) {
    const keys = photosMap ? Object.keys(photosMap) : [];
    let restored = 0;
    let failed = 0;
    for (let i = 0; i < keys.length; i += 1) {
      const id = keys[i];
      const ok = await photoPut(id, photosMap[id]);
      if (ok) restored += 1;
      else failed += 1;
    }
    if (restored > 0) clearPhotoCache();
    return { restored: restored, failed: failed };
  }

  function exportMarkdown() {
    const allProds = products();
    const allRecs = records();
    const allWishes = wishes();
    const lines = [
      '# 品鉴手记导出',
      '',
      '> 导出时间：' + TJ.formatDateTime(TJ.nowLocal()) + ' · 产品 ' + allProds.length + ' 款 · 记录 ' + allRecs.length + ' 条 · 想尝 ' + allWishes.length + ' 条',
      '',
      '## 品鉴记录',
      ''
    ];
    if (!allRecs.length) {
      lines.push('暂无记录。', '');
    } else {
      allRecs.forEach(function (rec) {
        const prod = product(rec.productId);
        const title = productTitle(prod);
        const cat = prod ? categoryName(prod.categoryId) : '未分类';
        const rep = TJ.REPURCHASE[rec.repurchase] || '';
        lines.push('### ' + title + '（' + (rec.score || '-') + '/10）');
        lines.push('- 品类：' + cat + ' · 时间：' + TJ.formatDateTime(rec.at) + (rep ? ' · ' + rep : ''));
        if (rec.feel) lines.push('- 感受：' + rec.feel.replace(/\n+/g, ' / '));
        if (rec.taste) lines.push('- 口味：' + rec.taste.replace(/\n+/g, ' / '));
        if (rec.aroma) lines.push('- 香气：' + rec.aroma);
        if (prod) {
          const rf = fieldsFor(prod.categoryId, 'record').map(function (f) {
            const v = rec.fields ? rec.fields[f.key] : '';
            return v ? TJ.cleanFieldLabel(f.label) + ' ' + v : '';
          }).filter(Boolean);
          if (rf.length) lines.push('- 参数：' + rf.join(' · '));
        }
        lines.push('');
      });
    }
    const intentProds = allProds.filter(function (p) { return Boolean(p.intent); });
    if (intentProds.length) {
      lines.push('## 产品设计理念', '');
      intentProds.forEach(function (p) {
        lines.push('### ' + productTitle(p));
        lines.push(p.intent);
        lines.push('');
      });
    }
    if (allWishes.length) {
      lines.push('## 想尝清单', '');
      allWishes.forEach(function (w) {
        const prod = w.productId ? product(w.productId) : null;
        const name = prod ? productTitle(prod) : ((w.brand ? w.brand + ' · ' : '') + (w.name || '未命名'));
        lines.push('- [' + (TJ.PRIORITY_LABELS[w.priority] || '普通') + '] ' + name + (w.note ? ' — ' + w.note : ''));
      });
      lines.push('');
    }
    return lines.join('\n');
  }

  function csvCell(value) {
    let str = String(value === undefined || value === null ? '' : value).replace(/\r?\n/g, ' ');
    // 防 CSV 公式注入（保留纯负数如 -2.5）
    if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(?:\.\d+)?$/.test(str)) {
      str = "'" + str;
    }
    return /[",\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
  }

  function exportCsv() {
    const header = ['时间', '品类', '品牌', '产品', '评分', '再购意愿', '感受', '口味', '香气', '本次价格', '本次渠道', '扩展参数'];
    const rows = [header.join(',')];
    records().forEach(function (rec) {
      const prod = product(rec.productId);
      const ext = prod ? fieldsFor(prod.categoryId, 'record').map(function (f) {
        const v = rec.fields ? rec.fields[f.key] : '';
        return v ? TJ.cleanFieldLabel(f.label) + '=' + v : '';
      }).filter(Boolean).join('; ') : '';
      rows.push([
        TJ.formatDateTime(rec.at),
        prod ? categoryName(prod.categoryId) : '',
        prod ? prod.brand : '',
        prod ? prod.name : '',
        rec.score || '',
        TJ.REPURCHASE[rec.repurchase] || '',
        rec.feel || '',
        rec.taste || '',
        rec.aroma || '',
        rec.price === null || rec.price === undefined ? '' : rec.price,
        rec.channel || '',
        ext
      ].map(csvCell).join(','));
    });
    return '\uFEFF' + rows.join('\n');
  }

  // ---------- 恢复前快照 / 自动备份 / 推测理念 ----------
  const SNAPSHOT_KEYS = [KEYS.categories, KEYS.customFields, KEYS.products, KEYS.records, KEYS.wishlist, KEYS.purchases];

  // 备份载荷放 IndexedDB（不占 localStorage 配额），localStorage 只留几行元信息；
  // IndexedDB 不可用时自动退回旧的 localStorage 键，保证功能不中断。
  const BACKUP_DB = 'tasting-journal-backups';
  const BACKUP_STORE = 'backups';
  let backupDbPromise = null;

  function openBackupDb() {
    if (backupDbPromise) return backupDbPromise;
    backupDbPromise = new Promise(function (resolve, reject) {
      const request = indexedDB.open(BACKUP_DB, 1);
      request.onupgradeneeded = function () {
        if (!request.result.objectStoreNames.contains(BACKUP_STORE)) request.result.createObjectStore(BACKUP_STORE);
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { backupDbPromise = null; reject(request.error); };
    });
    return backupDbPromise;
  }

  function fallbackKey(name) { return name === 'snapshot' ? KEYS.snapshot : KEYS.autoBackup; }

  async function backupPut(name, payload) {
    try {
      const db = await openBackupDb();
      await new Promise(function (resolve, reject) {
        const tx = db.transaction(BACKUP_STORE, 'readwrite');
        tx.objectStore(BACKUP_STORE).put(payload, name);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
      return true;
    } catch (err) {
      return writeSilent(fallbackKey(name), payload);
    }
  }

  async function backupGet(name) {
    try {
      const db = await openBackupDb();
      const result = await new Promise(function (resolve) {
        const req = db.transaction(BACKUP_STORE, 'readonly').objectStore(BACKUP_STORE).get(name);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
      if (result) return result;
    } catch (err) { /* 落到 localStorage 兜底 */ }
    return readRaw(fallbackKey(name), null);
  }

  async function backupDelete(name) {
    try {
      const db = await openBackupDb();
      await new Promise(function (resolve) {
        const tx = db.transaction(BACKUP_STORE, 'readwrite');
        tx.objectStore(BACKUP_STORE).delete(name);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      });
    } catch (err) { /* ignore */ }
    try { localStorage.removeItem(fallbackKey(name)); } catch (err) { /* ignore */ }
    delete cache[fallbackKey(name)];
  }

  function readBackupMeta() {
    const meta = readRaw(KEYS.backupMeta, {});
    return meta && typeof meta === 'object' ? meta : {};
  }

  function writeBackupMeta(meta) { return writeSilent(KEYS.backupMeta, meta); }

  async function takeSnapshot(reason) {
    const data = {};
    SNAPSHOT_KEYS.forEach(function (key) { data[key] = readRaw(key, null); });
    const payload = {
      savedAt: new Date().toISOString(),
      reason: reason || 'restore',
      signature: dataSignature(),
      data: data
    };
    if (!(await backupPut('snapshot', payload))) return false;
    const meta = readBackupMeta();
    meta.snapshot = {
      savedAt: payload.savedAt,
      reason: payload.reason,
      signature: payload.signature,
      products: (data[KEYS.products] || []).length,
      records: (data[KEYS.records] || []).length
    };
    writeBackupMeta(meta);
    return true;
  }

  // 回滚/撤销统一静默写入，避免连续弹存储提示。
  function applySnapshot(snap) {
    let ok = true;
    SNAPSHOT_KEYS.forEach(function (key) {
      const value = snap.data[key];
      if (value === null || value === undefined) {
        try { localStorage.removeItem(key); delete cache[key]; } catch (err) { ok = false; }
      } else if (!write(key, value, true)) {
        ok = false;
      }
    });
    clearCache();
    return ok;
  }

  async function rollbackSnapshot() {
    const snap = await backupGet('snapshot');
    if (snap && snap.data) applySnapshot(snap);
    await backupDelete('snapshot');
    const meta = readBackupMeta();
    delete meta.snapshot;
    writeBackupMeta(meta);
  }

  function snapshotInfo() {
    const meta = readBackupMeta().snapshot;
    if (!meta) return null;
    return {
      savedAt: meta.savedAt,
      reason: meta.reason,
      products: meta.products,
      records: meta.records,
      changed: meta.signature !== dataSignature()
    };
  }

  async function undoLastRestore() {
    const snap = await backupGet('snapshot');
    if (!snap || !snap.data) return false;
    const ok = applySnapshot(snap);
    if (ok) {
      await backupDelete('snapshot');
      const meta = readBackupMeta();
      delete meta.snapshot;
      writeBackupMeta(meta);
    }
    return ok;
  }

  function dataSignature() {
    const prods = products();
    const rawRecs = read(KEYS.records, []);
    const recs = Array.isArray(rawRecs) ? rawRecs : [];
    const wish = wishes();
    const buys = purchases();
    const cats = categories();
    const flds = customFields();
    return [
      cats.length, flds.length, prods.length, recs.length, wish.length, buys.length,
      cats.map(function (c) { return c.id + ':' + (c.name || '') + ':' + (c.color || ''); }).join(','),
      flds.map(function (f) { return f.id + ':' + (f.label || ''); }).join(','),
      prods.map(function (item) { return String(item.updatedAt || ''); }).join(','),
      recs.map(function (item) { return String(item.updatedAt || ''); }).join(','),
      wish.map(function (item) { return item.id + ':' + (item.priority || '') + ':' + (item.note || ''); }).join(','),
      buys.map(function (item) { return item.id + ':' + (item.totalPrice || '') + ':' + (item.quantity || ''); }).join(',')
    ].join('|');
  }

  // 每次启动调用：文字数据有变化才重写，体积小、不含照片。
  async function autoBackup() {
    const signature = dataSignature();
    const meta = readBackupMeta();
    if (meta.auto && meta.auto.signature === signature) return false;
    const data = exportBackup().data;
    const payload = { savedAt: new Date().toISOString(), signature: signature, data: data };
    if (!(await backupPut('auto', payload))) return false;
    meta.auto = {
      savedAt: payload.savedAt,
      signature: signature,
      products: (data.products || []).length,
      records: (data.records || []).length
    };
    writeBackupMeta(meta);
    return true;
  }

  function autoBackupInfo() {
    const meta = readBackupMeta().auto;
    return meta ? { savedAt: meta.savedAt, products: meta.products, records: meta.records } : null;
  }

  async function restoreAutoBackup() {
    const prev = await backupGet('auto');
    if (!prev || !prev.data) return false;
    if (!(await takeSnapshot('auto'))) return false;
    const ok = importBackupRaw(prev.data, true);
    if (!ok) await rollbackSnapshot();
    return ok;
  }

  // localStorage 占用估算（UTF-16 粗算），用于设置页提示。
  function storageUsage() {
    let bytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        const value = localStorage.getItem(key) || '';
        bytes += (String(key).length + String(value).length) * 2;
      }
    } catch (err) { /* ignore */ }
    const limit = 5 * 1024 * 1024;
    return { bytes: bytes, limit: limit, percent: Math.min(100, Math.round(bytes / limit * 100)) };
  }

  function getIntentEnrichment() {
    const value = readRaw(KEYS.intentEnrich, null);
    return value === null ? true : Boolean(value);
  }

  function setIntentEnrichment(enabled) {
    return write(KEYS.intentEnrich, Boolean(enabled));
  }

  const SPECULATIVE_FIELDS = ['intent', 'scenario', 'tradeoff'];

  // 只有「当前文案仍等于种子原文」的字段才算推测内容；用户改写过的字段不动。
  function speculativeFieldsOf(item) {
    const seeds = typeof SEED_INTENTS !== 'undefined' ? SEED_INTENTS : {};
    const patch = seeds[item.id];
    if (!patch) return [];
    return SPECULATIVE_FIELDS.filter(function (key) {
      return Boolean(patch[key]) && String(item[key] || '') === String(patch[key]);
    });
  }

  function speculativeCount() {
    return products().filter(function (item) { return speculativeFieldsOf(item).length > 0; }).length;
  }

  // 一键清掉仍是原始推测文案的理念 / 场景 / 取舍，并关闭后续自动补全。
  function clearSpeculativeIntents() {
    let clearedProducts = 0;
    let clearedFields = 0;
    const next = products().map(function (item) {
      const fields = speculativeFieldsOf(item);
      if (!fields.length) return item;
      const copy = Object.assign({}, item);
      fields.forEach(function (key) { delete copy[key]; clearedFields += 1; });
      delete copy.speculative;
      if (!copy.intent && !copy.scenario && !copy.tradeoff) {
        if (copy.sourceType === '自己推测') copy.sourceType = '';
        if (copy.sourceNote) {
          copy.sourceNote = copy.sourceNote
            .replace('（理念注记基于规格整理，非官方访谈）', '')
            .replace('基于产品规格与风味定位整理（非官方访谈）', '')
            .replace(/^规格来源：/, '')
            .trim();
        }
      }
      clearedProducts += 1;
      return copy;
    });
    if (clearedProducts) write(KEYS.products, next);
    write(KEYS.intentEnrich, false);
    return { products: clearedProducts, fields: clearedFields };
  }

  // 备份字段级归一：丢弃缺 id / 缺关键字段的脏条目，补齐默认值，避免坏文件破坏本机数据。
  function normalizeBackup(payload) {
    const dropped = { categories: 0, customFields: 0, products: 0, records: 0, wishlist: 0, purchases: 0 };
    const isObj = function (item) { return Boolean(item) && typeof item === 'object' && !Array.isArray(item); };

    const categories = (Array.isArray(payload.categories) ? payload.categories : []).filter(function (item) {
      const ok = isObj(item) && item.id && item.name;
      if (!ok) dropped.categories += 1;
      return ok;
    }).map(function (item) {
      return Object.assign({}, item, {
        id: String(item.id),
        name: String(item.name),
        parentId: item.parentId ? String(item.parentId) : '',
        profile: TJ.PROFILES[item.profile] ? item.profile : 'generic',
        color: TJ.safeColor(item.color)
      });
    });

    const customFields = (Array.isArray(payload.customFields) ? payload.customFields : []).filter(function (item) {
      const ok = isObj(item) && item.id && item.label && item.categoryId;
      if (!ok) dropped.customFields += 1;
      return ok;
    }).map(function (item) {
      return Object.assign({}, item, {
        id: String(item.id),
        label: String(item.label),
        categoryId: String(item.categoryId),
        type: TJ.FIELD_TYPES[item.type] ? item.type : 'text',
        options: Array.isArray(item.options) ? item.options.map(String) : [],
        where: item.where === 'record' ? 'record' : 'product'
      });
    });

    const products = (Array.isArray(payload.products) ? payload.products : []).filter(function (item) {
      const ok = isObj(item) && item.id && item.name;
      if (!ok) dropped.products += 1;
      return ok;
    }).map(function (item) {
      const hasPrice = item.price !== null && item.price !== undefined && item.price !== '';
      const price = hasPrice ? Number(item.price) : NaN;
      return Object.assign({}, item, {
        id: String(item.id),
        name: String(item.name),
        brand: item.brand ? String(item.brand) : '',
        categoryId: item.categoryId ? String(item.categoryId) : '',
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
        fields: isObj(item.fields) ? item.fields : {},
        price: Number.isFinite(price) ? price : null
      });
    });

    const records = (Array.isArray(payload.records) ? payload.records : []).filter(function (item) {
      const ok = isObj(item) && item.id && item.productId;
      if (!ok) dropped.records += 1;
      return ok;
    }).map(function (item) {
      const score = Number(item.score);
      return Object.assign({}, item, {
        id: String(item.id),
        productId: String(item.productId),
        score: Number.isFinite(score) ? score : 0,
        repurchase: TJ.REPURCHASE[item.repurchase] ? item.repurchase : 'maybe',
        photos: Array.isArray(item.photos) ? item.photos.filter(function (id) { return typeof id === 'string' && id; }) : [],
        fields: isObj(item.fields) ? item.fields : {}
      });
    });

    const wishlist = (Array.isArray(payload.wishlist) ? payload.wishlist : []).filter(function (item) {
      const ok = isObj(item) && item.id;
      if (!ok) dropped.wishlist += 1;
      return ok;
    }).map(function (item) { return Object.assign({}, item, { id: String(item.id) }); });

    const purchases = (Array.isArray(payload.purchases) ? payload.purchases : []).filter(function (item) {
      const ok = isObj(item) && item.id;
      if (!ok) dropped.purchases += 1;
      return ok;
    }).map(function (item) { return Object.assign({}, item, { id: String(item.id) }); });

    return {
      data: {
        categories: categories.length ? categories : TJ.DEFAULT_CATEGORIES,
        customFields: customFields,
        products: products,
        records: records,
        wishlist: wishlist,
        purchases: purchases
      },
      dropped: dropped
    };
  }

  // 导入前预览：只统计，不写库。
  function previewBackup(data, mode) {
    const count = function (localList, incoming, preferNewer) {
      const map = Object.create(null);
      (localList || []).forEach(function (item) { if (item && item.id) map[item.id] = item; });
      let added = 0;
      let updated = 0;
      (incoming || []).forEach(function (item) {
        if (!item || !item.id) return;
        if (!map[item.id]) added += 1;
        else if (preferNewer && String(item.updatedAt || '') > String(map[item.id].updatedAt || '')) updated += 1;
      });
      return { added: added, updated: updated };
    };
    if (mode === 'replace') {
      return {
        mode: 'replace',
        products: data.products.length,
        records: data.records.length,
        wishlist: data.wishlist.length,
        purchases: data.purchases.length
      };
    }
    const diffById = function (localList, incoming) {
      const map = Object.create(null);
      (localList || []).forEach(function (item) { if (item && item.id) map[item.id] = item; });
      let added = 0;
      let conflicts = 0;
      (incoming || []).forEach(function (item) {
        if (!item || !item.id) return;
        if (!map[item.id]) added += 1;
        else if (JSON.stringify(map[item.id]) !== JSON.stringify(item)) conflicts += 1;
      });
      return { added: added, conflicts: conflicts };
    };
    const prods = count(products(), data.products, true);
    const recs = count(read(KEYS.records, []), data.records, true);
    const wish = count(wishes(), data.wishlist, false);
    const buys = count(purchases(), data.purchases, false);
    return {
      mode: 'merge',
      addedProducts: prods.added,
      addedRecords: recs.added,
      addedWishes: wish.added,
      addedPurchases: buys.added,
      updated: prods.updated + recs.updated,
      categories: diffById(categories(), data.categories),
      customFields: diffById(customFields(), data.customFields)
    };
  }

  // ---------- 备份与恢复 ----------
  function exportBackup() {
    return {
      app: 'tasting-journal',
      version: TJ.APP_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        categories: categories(),
        customFields: customFields(),
        products: products(),
        records: read(KEYS.records, []),
        wishlist: wishes(),
        purchases: purchases()
      }
    };
  }

  function parseBackup(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      return { error: 'JSON 格式不正确，请检查是否完整粘贴' };
    }
    const payload = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!payload || !Array.isArray(payload.products) || !Array.isArray(payload.records)) {
      return { error: '不是有效的品鉴手记备份（缺少 products 或 records 数组）' };
    }
    const photos = {};
    let photoCount = 0;
    if (parsed && parsed.photos && typeof parsed.photos === 'object' && !Array.isArray(parsed.photos)) {
      Object.keys(parsed.photos).forEach(function (id) {
        const val = parsed.photos[id];
        if (typeof val === 'string' && val.indexOf('data:image/') === 0) {
          photos[id] = val;
          photoCount += 1;
        }
      });
    }
    const normalized = normalizeBackup(payload);
    return {
      data: normalized.data,
      dropped: normalized.dropped,
      photos: photos,
      photoCount: photoCount
    };
  }

  // 为已存在但未填写理念的 26 款内置种子产品无损补全设计意图与取舍（标注来源为「自己推测」）。
  function enrichSeedIntents() {
    if (read(KEYS.enrichedIntents, false)) return;
    if (typeof SEED_INTENTS === 'undefined') return;
    if (!getIntentEnrichment()) {
      write(KEYS.enrichedIntents, true);
      return;
    }
    let changed = false;
    const next = products().map(function (item) {
      const patch = SEED_INTENTS[item.id];
      if (!patch) return item;
      const copy = Object.assign({}, item);
      let touched = false;
      if (!copy.intent && patch.intent) { copy.intent = patch.intent; touched = true; }
      if (!copy.scenario && patch.scenario) { copy.scenario = patch.scenario; touched = true; }
      if (!copy.tradeoff && patch.tradeoff) { copy.tradeoff = patch.tradeoff; touched = true; }
      if (touched) {
        copy.speculative = true;
        if (!item.intent) {
          copy.sourceType = '自己推测';
          copy.sourceNote = copy.sourceNote
            ? '规格来源：' + copy.sourceNote + '（理念注记基于规格整理，非官方访谈）'
            : '基于产品规格与风味定位整理（非官方访谈）';
        }
        changed = true;
      }
      return copy;
    });
    if (changed) write(KEYS.products, next);
    write(KEYS.enrichedIntents, true);
  }

  // ---------- 新记录草稿自动暂存 ----------
  function loadSavedDraft() {
    const raw = read(KEYS.recordDraft, null);
    if (!raw || typeof raw !== 'object' || raw.id) return null;
    const photos = Array.isArray(raw.photos) ? raw.photos.filter(Boolean).slice(0, 3) : [];
    const added = Array.isArray(raw.addedPhotos) ? raw.addedPhotos.filter(Boolean).slice(0, 3) : photos.slice();
    return Object.assign({}, raw, { photos: photos, addedPhotos: added });
  }

  function persistDraft(draft) {
    if (!draft || draft.id) return;
    const slim = {
      productId: draft.productId || '',
      quickCreate: Boolean(draft.quickCreate),
      quickCategoryId: draft.quickCategoryId || 'coffee',
      quickBrand: draft.quickBrand || '',
      quickName: draft.quickName || '',
      at: draft.at || '',
      score: draft.score || '',
      repurchase: draft.repurchase || 'maybe',
      feel: draft.feel || '',
      taste: draft.taste || '',
      aroma: draft.aroma || '',
      price: draft.price || '',
      channel: draft.channel || '',
      fields: draft.fields || {},
      photos: Array.isArray(draft.photos) ? draft.photos.filter(Boolean).slice(0, 3) : [],
      addedPhotos: Array.isArray(draft.addedPhotos) ? draft.addedPhotos.filter(Boolean).slice(0, 3) : [],
      more: Boolean(draft.more),
      savedAt: new Date().toISOString()
    };
    const hasContent = Boolean(slim.productId || slim.quickName || slim.score || slim.feel || slim.taste || slim.aroma || slim.photos.length);
    if (!hasContent) {
      clearSavedDraft();
      return;
    }
    write(KEYS.recordDraft, slim);
  }

  function clearSavedDraft() {
    try { localStorage.removeItem(KEYS.recordDraft); } catch (err) { /* ignore */ }
    delete cache[KEYS.recordDraft];
  }

  // 编辑已有记录时的临时草稿（防切后台被系统回收丢修改）
  function loadSavedEditRecordDraft(expectedId) {
    const raw = read(KEYS.editRecordDraft, null);
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    if (expectedId && String(raw.id) !== String(expectedId)) return null;
    const photos = Array.isArray(raw.photos) ? raw.photos.filter(Boolean).slice(0, 3) : [];
    const added = Array.isArray(raw.addedPhotos) ? raw.addedPhotos.filter(Boolean).slice(0, 3) : [];
    const removed = Array.isArray(raw.removedPhotos) ? raw.removedPhotos.filter(Boolean) : [];
    return Object.assign({}, raw, { photos: photos, addedPhotos: added, removedPhotos: removed });
  }

  function persistEditRecordDraft(draft) {
    if (!draft || !draft.id) return;
    const slim = {
      id: String(draft.id),
      productId: draft.productId || '',
      at: draft.at || '',
      score: draft.score || '',
      repurchase: draft.repurchase || 'maybe',
      feel: draft.feel || '',
      taste: draft.taste || '',
      aroma: draft.aroma || '',
      price: draft.price || '',
      channel: draft.channel || '',
      fields: draft.fields && typeof draft.fields === 'object' ? Object.assign({}, draft.fields) : {},
      photos: Array.isArray(draft.photos) ? draft.photos.filter(Boolean).slice(0, 3) : [],
      addedPhotos: Array.isArray(draft.addedPhotos) ? draft.addedPhotos.filter(Boolean).slice(0, 3) : [],
      removedPhotos: Array.isArray(draft.removedPhotos) ? draft.removedPhotos.filter(Boolean) : [],
      more: Boolean(draft.more),
      savedAt: new Date().toISOString()
    };
    writeSilent(KEYS.editRecordDraft, slim);
  }

  function clearSavedEditRecordDraft() {
    try { localStorage.removeItem(KEYS.editRecordDraft); } catch (err) { /* ignore */ }
    delete cache[KEYS.editRecordDraft];
  }

  // ---------- 产品档案草稿与上次页面自动暂存（防切后台被系统回收丢数据） ----------
  function loadSavedProductDraft() {
    const raw = read(KEYS.productDraft, null);
    if (!raw || typeof raw !== 'object') return null;
    return Object.assign({}, raw, {
      fields: raw.fields && typeof raw.fields === 'object' ? Object.assign({}, raw.fields) : {}
    });
  }

  function persistProductDraft(draft) {
    if (!draft) return;
    const fields = draft.fields && typeof draft.fields === 'object' ? Object.assign({}, draft.fields) : {};
    const hasFieldVal = Object.keys(fields).some(function (k) {
      return fields[k] !== undefined && fields[k] !== null && String(fields[k]).trim() !== '';
    });
    const hasContent = Boolean(
      draft.id || draft.brand || draft.name || draft.ingredients || draft.intent
      || draft.tags || draft.spec || draft.price || draft.origin || draft.channel
      || draft.description || draft.coverPhotoId || draft.barcode || hasFieldVal
    );
    if (!hasContent) {
      clearSavedProductDraft();
      return;
    }
    const slim = Object.assign({}, draft, {
      fields: fields,
      savedAt: new Date().toISOString()
    });
    writeSilent(KEYS.productDraft, slim);
  }

  function clearSavedProductDraft() {
    try { localStorage.removeItem(KEYS.productDraft); } catch (err) { /* ignore */ }
    delete cache[KEYS.productDraft];
  }

  function saveLastRoute(hash) {
    const h = String(hash || '').trim();
    if (!h || h === '#' || h === '#home') {
      clearLastRoute();
      return;
    }
    writeSilent(KEYS.lastRoute, { hash: h, at: Date.now() });
  }

  function loadLastRoute() {
    const raw = read(KEYS.lastRoute, null);
    if (!raw || typeof raw !== 'object' || !raw.hash) return null;
    return raw;
  }

  function clearLastRoute() {
    try { localStorage.removeItem(KEYS.lastRoute); } catch (err) { /* ignore */ }
    delete cache[KEYS.lastRoute];
  }

  function mergeById(localList, incomingList, preferNewerUpdated) {
    const map = Object.create(null);
    const out = localList.slice();
    out.forEach(function (item, idx) { if (item && item.id) map[item.id] = idx; });
    let added = 0;
    let updated = 0;
    incomingList.forEach(function (item) {
      if (!item || !item.id) return;
      if (map[item.id] === undefined) {
        map[item.id] = out.length;
        out.push(item);
        added += 1;
      } else if (preferNewerUpdated) {
        const cur = out[map[item.id]];
        if (String(item.updatedAt || '') > String(cur.updatedAt || '')) {
          out[map[item.id]] = item;
          updated += 1;
        }
      }
    });
    return { list: out, added: added, updated: updated };
  }

  async function mergeBackup(data) {
    if (!(await takeSnapshot('merge'))) {
      return { ok: false, error: '无法创建恢复前快照（存储空间不足），已取消导入' };
    }
    const result = mergeBackupRaw(data, true);
    if (!result.ok) await rollbackSnapshot();
    return result;
  }

  function mergeBackupRaw(data, silent) {
    const cats = mergeById(categories(), data.categories || [], false);
    const flds = mergeById(customFields(), data.customFields || [], false);
    const prods = mergeById(products(), data.products || [], true);
    const recs = mergeById(read(KEYS.records, []), data.records || [], true);
    const wish = mergeById(wishes(), data.wishlist || [], false);
    const buys = mergeById(purchases(), data.purchases || [], false);

    const ok = write(KEYS.categories, cats.list, silent)
      && write(KEYS.customFields, flds.list, silent)
      && write(KEYS.products, prods.list, silent)
      && write(KEYS.records, recs.list, silent)
      && write(KEYS.wishlist, wish.list, silent)
      && write(KEYS.purchases, buys.list, silent)
      && write(KEYS.migrated, true, silent)
      && write(KEYS.enriched, true, silent)
      && write(KEYS.enrichedIntents, true, silent);
    if (ok) clearCache();
    return {
      ok: ok,
      addedProducts: prods.added,
      addedRecords: recs.added,
      addedWishes: wish.added,
      addedPurchases: buys.added,
      updated: prods.updated + recs.updated
    };
  }

  async function importBackup(data) {
    if (!(await takeSnapshot('replace'))) {
      return { ok: false, error: '无法创建恢复前快照（存储空间不足），已取消恢复' };
    }
    const ok = importBackupRaw(data, true);
    if (!ok) {
      await rollbackSnapshot();
      return { ok: false, error: '写入失败，已回滚到原数据' };
    }
    return { ok: true };
  }

  function importBackupRaw(data, silent) {
    const ok = write(KEYS.categories, data.categories, silent)
      && write(KEYS.customFields, data.customFields, silent)
      && write(KEYS.products, data.products, silent)
      && write(KEYS.records, data.records, silent)
      && write(KEYS.wishlist, data.wishlist, silent)
      && write(KEYS.purchases, data.purchases, silent)
      && write(KEYS.migrated, true, silent)
      && write(KEYS.enriched, true, silent)
      && write(KEYS.enrichedIntents, true, silent);
    if (ok) clearCache();
    return ok;
  }

  TJ.store = {
    read: read,
    write: write,
    categories: categories,
    category: category,
    categoryName: categoryName,
    categoryColor: categoryColor,
    childrenOf: childrenOf,
    orderedCategories: orderedCategories,
    isSelfOrDescendant: isSelfOrDescendant,
    inCategory: inCategory,
    categoryPath: categoryPath,
    customFields: customFields,
    fieldsFor: fieldsFor,
    products: products,
    product: product,
    productByBarcode: productByBarcode,
    pantryStatusOf: pantryStatusOf,
    pantryAlerts: pantryAlerts,
    productColor: productColor,
    productTitle: productTitle,
    categoryOfProduct: categoryOfProduct,
    records: records,
    record: record,
    recordsOf: recordsOf,
    recordStatsMap: recordStatsMap,
    latestRecordTimeByProduct: latestRecordTimeByProduct,
    averageScore: averageScore,
    wishes: wishes,
    wish: wish,
    wishByProduct: wishByProduct,
    purchases: purchases,
    saveProduct: saveProduct,
    deleteProduct: deleteProduct,
    saveRecord: saveRecord,
    deleteRecord: deleteRecord,
    saveWish: saveWish,
    deleteWish: deleteWish,
    toggleWish: toggleWish,
    saveCategory: saveCategory,
    deleteCategory: deleteCategory,
    saveCustomField: saveCustomField,
    deleteCustomField: deleteCustomField,
    savePurchase: savePurchase,
    deletePurchase: deletePurchase,
    getTheme: getTheme,
    setTheme: setTheme,
    getPaper: getPaper,
    setPaper: setPaper,
    isDarkResolved: isDarkResolved,
    applyTheme: applyTheme,
    photoPut: photoPut,
    photoGet: photoGet,
    photoGetThumb: photoGetThumb,
    photoDelete: photoDelete,
    photoStats: photoStats,
    cleanOrphanPhotos: cleanOrphanPhotos,
    readFileAsDataUrl: readFileAsDataUrl,
    readImageCompatible: readImageCompatible,
    compressImage: compressImage,
    compressImageWithThumb: compressImageWithThumb,
    migrate: migrate,
    enrichLegacySeeds: enrichLegacySeeds,
    enrichSeedIntents: enrichSeedIntents,
    loadSavedDraft: loadSavedDraft,
    persistDraft: persistDraft,
    clearSavedDraft: clearSavedDraft,
    loadSavedEditRecordDraft: loadSavedEditRecordDraft,
    persistEditRecordDraft: persistEditRecordDraft,
    clearSavedEditRecordDraft: clearSavedEditRecordDraft,
    loadSavedProductDraft: loadSavedProductDraft,
    persistProductDraft: persistProductDraft,
    clearSavedProductDraft: clearSavedProductDraft,
    saveLastRoute: saveLastRoute,
    loadLastRoute: loadLastRoute,
    clearLastRoute: clearLastRoute,
    exportBackup: exportBackup,
    exportFullBackup: exportFullBackup,
    exportMarkdown: exportMarkdown,
    exportCsv: exportCsv,
    restorePhotos: restorePhotos,
    parseBackup: parseBackup,
    previewBackup: previewBackup,
    storageUsage: storageUsage,
    speculativeFieldsOf: speculativeFieldsOf,
    takeSnapshot: takeSnapshot,
    snapshotInfo: snapshotInfo,
    undoLastRestore: undoLastRestore,
    autoBackup: autoBackup,
    autoBackupInfo: autoBackupInfo,
    dataSignature: dataSignature,
    restoreAutoBackup: restoreAutoBackup,
    getIntentEnrichment: getIntentEnrichment,
    setIntentEnrichment: setIntentEnrichment,
    speculativeCount: speculativeCount,
    clearSpeculativeIntents: clearSpeculativeIntents,
    mergeBackup: mergeBackup,
    importBackup: importBackup
  };
})(window.TJ);
