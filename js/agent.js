/* 品鉴手记 — AI Agent 语义节点树与受控操作桥（window.TJ_AGENT + 可选 WebMCP 注册） */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  const MODE_KEY = 'tasting_agent_mode_v1';
  const LOG_KEY = 'tasting_agent_log_v1';
  const MODES = ['off', 'read', 'write', 'full'];
  const MAX_LOG = 30;
  let lastAutoSnapAt = 0;
  let webMcpRegistered = false;

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function getMode() {
    const val = readStorage(MODE_KEY, 'read');
    return MODES.indexOf(val) >= 0 ? val : 'read';
  }

  // 仅允许通过设置页用户显式点击调用，不暴露在 window.TJ_AGENT 上防静默提权
  function setModeInternal(mode) {
    const next = MODES.indexOf(mode) >= 0 ? mode : 'read';
    writeStorage(MODE_KEY, next);
    appendLog('mode', '权限切换为：' + modeLabel(next));
    syncWebMcpRegistration();
    return next;
  }

  function modeLabel(mode) {
    if (mode === 'off') return '已关闭';
    if (mode === 'write') return '允许增改';
    if (mode === 'full') return '含删除（完全授权）';
    return '仅只读';
  }

  function getLog() {
    const list = readStorage(LOG_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function appendLog(op, summary, meta) {
    const list = getLog().slice();
    list.unshift({
      at: new Date().toISOString(),
      op: String(op || 'info'),
      summary: String(summary || ''),
      meta: meta || null
    });
    if (list.length > MAX_LOG) list.length = MAX_LOG;
    writeStorage(LOG_KEY, list);
  }

  function clearLog() {
    writeStorage(LOG_KEY, []);
    return true;
  }

  function ensurePerm(need) {
    const mode = getMode();
    if (mode === 'off') {
      throw new Error('AI Agent 接口已关闭（可在「设置 → AI Agent 操作接口」中开启）');
    }
    if (need === 'write' && mode === 'read') {
      throw new Error('当前为「仅只读」模式，请先在设置中切换为「允许增改」或「含删除」');
    }
    if (need === 'full' && mode !== 'full') {
      throw new Error('删除操作需在设置中切换为「含删除」权限');
    }
  }

  async function ensureSnapshot(force) {
    const now = Date.now();
    if (!force && now - lastAutoSnapAt < 10000) return false;
    lastAutoSnapAt = now;
    if (typeof store.takeSnapshot === 'function') {
      try {
        await store.takeSnapshot('agent');
        return true;
      } catch (err) {
        return false;
      }
    }
    return false;
  }

  function notifyRender(route) {
    if (typeof window.TJ_AGENT_REFRESH === 'function') {
      window.TJ_AGENT_REFRESH(route || '');
    }
  }

  function cleanStr(val, maxLen) {
    const s = String(val === null || val === undefined ? '' : val).trim();
    return maxLen ? s.slice(0, maxLen) : s;
  }

  function parseList(val) {
    if (Array.isArray(val)) {
      return val.map(function (x) { return cleanStr(x, 60); }).filter(Boolean);
    }
    if (typeof val === 'string') {
      return val.split(/[,，、;；\n]+/).map(function (x) { return cleanStr(x, 60); }).filter(Boolean);
    }
    return [];
  }

  function toNumberOrNull(val, min, max) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    let out = n;
    if (typeof min === 'number' && out < min) out = min;
    if (typeof max === 'number' && out > max) out = max;
    return out;
  }

  function resolveCategoryId(raw) {
    const cats = store.categories();
    const s = cleanStr(raw, 80);
    if (!s) return cats[0] ? cats[0].id : 'other_drink';
    const byId = cats.find(function (c) { return c.id === s; });
    if (byId) return byId.id;
    const byName = cats.find(function (c) { return c.name === s; });
    if (byName) return byName.id;
    return '';
  }

  function genId(prefix) {
    if (typeof TJ.uid === 'function') return TJ.uid(prefix);
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function compactProduct(p) {
    if (!p) return null;
    return {
      id: p.id,
      brand: p.brand || '',
      name: p.name || '',
      categoryId: p.categoryId,
      category: store.categoryName(p.categoryId),
      origin: p.origin || '',
      spec: p.spec || '',
      price: p.price !== undefined ? p.price : null,
      currency: p.currency || 'CNY',
      priceUnit: p.priceUnit || '',
      tags: Array.isArray(p.tags) ? p.tags : [],
      ingredients: p.ingredients || '',
      stockCount: p.stockCount !== undefined ? p.stockCount : null,
      openedAt: p.openedAt || '',
      shelfDays: p.shelfDays !== undefined ? p.shelfDays : null,
      avgScore: store.averageScore(p.id) || null,
      recordCount: store.recordsOf(p.id).length
    };
  }

  // ---------- 只读查询与语义节点树 ----------
  function getSchema() {
    ensurePerm('read');
    const cats = store.categories().map(function (c) {
      return { id: c.id, name: c.name, parentId: c.parentId || '', profile: c.profile || 'generic' };
    });
    return {
      app: '品鉴手记',
      apiVersion: '1.0.0',
      mode: getMode(),
      categories: cats,
      supportedOps: [
        'addProduct', 'updateProduct', 'deleteProduct',
        'addRecord', 'updateRecord', 'deleteRecord',
        'addWish', 'removeWish', 'setStock', 'markOpened'
      ],
      productFields: ['brand', 'name', 'categoryId', 'origin', 'spec', 'price', 'currency', 'priceUnit', 'channel', 'designer', 'harvest', 'packaging', 'tags', 'ingredients', 'description', 'intent', 'barcode', 'color', 'stockCount', 'shelfDays', 'fields'],
      recordFields: ['productId', 'score', 'feel', 'at', 'price', 'currency', 'repurchase', 'tags', 'fields'],
      wishFields: ['productId', 'name', 'categoryId', 'priority', 'targetPrice', 'currency', 'note']
    };
  }

  function listCategories() {
    ensurePerm('read');
    return store.categories().map(function (c) {
      return { id: c.id, name: c.name, parentId: c.parentId || '', profile: c.profile || 'generic', color: c.color || '' };
    });
  }

  function listProducts(opts) {
    ensurePerm('read');
    const o = opts || {};
    const kw = cleanStr(o.keyword, 80).toLowerCase();
    const catId = cleanStr(o.categoryId, 80);
    const orig = cleanStr(o.origin, 80);
    const limit = Math.max(1, Math.min(200, Number(o.limit || 50)));
    return store.products().filter(function (p) {
      if (catId && !store.inCategory(p.categoryId, catId)) return false;
      if (orig && String(p.origin || '').trim() !== orig) return false;
      if (kw) {
        const hay = [p.brand, p.name, p.origin, p.ingredients, (p.tags || []).join(' '), p.description].join(' ').toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    }).slice(0, limit).map(compactProduct);
  }

  function getProduct(id) {
    ensurePerm('read');
    const prod = store.product(cleanStr(id, 120));
    if (!prod) return null;
    return Object.assign({}, compactProduct(prod), {
      fields: prod.fields || {},
      description: prod.description || '',
      intent: prod.intent || '',
      channel: prod.channel || '',
      designer: prod.designer || '',
      harvest: prod.harvest || '',
      packaging: prod.packaging || '',
      barcode: prod.barcode || '',
      color: store.productColor(prod),
      records: store.recordsOf(prod.id).map(function (r) {
        return { id: r.id, at: r.at, score: r.score, feel: r.feel || '', repurchase: r.repurchase || '' };
      })
    });
  }

  function listRecords(opts) {
    ensurePerm('read');
    const o = opts || {};
    const pid = cleanStr(o.productId, 120);
    const kw = cleanStr(o.keyword, 80).toLowerCase();
    const limit = Math.max(1, Math.min(200, Number(o.limit || 50)));
    const all = pid ? store.recordsOf(pid) : (store.records ? store.records() : []);
    return all.filter(function (r) {
      if (!kw) return true;
      const p = store.product(r.productId);
      const hay = [p ? store.productTitle(p) : '', r.feel || '', (r.tags || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(kw) !== -1;
    }).slice(0, limit).map(function (r) {
      const p = store.product(r.productId);
      return {
        id: r.id,
        productId: r.productId,
        productTitle: p ? store.productTitle(p) : '',
        at: r.at,
        score: r.score,
        feel: r.feel || '',
        repurchase: r.repurchase || '',
        price: r.price !== undefined ? r.price : null,
        currency: r.currency || 'CNY'
      };
    });
  }

  function listWishes(opts) {
    ensurePerm('read');
    const o = opts || {};
    const kw = cleanStr(o.keyword, 80).toLowerCase();
    return store.wishes().filter(function (w) {
      if (!kw) return true;
      const p = w.productId ? store.product(w.productId) : null;
      const hay = [w.name || '', w.note || '', p ? store.productTitle(p) : ''].join(' ').toLowerCase();
      return hay.indexOf(kw) !== -1;
    }).map(function (w) {
      return {
        id: w.id,
        productId: w.productId || '',
        name: w.name || '',
        categoryId: w.categoryId || '',
        priority: w.priority || 2,
        targetPrice: w.targetPrice !== undefined ? w.targetPrice : null,
        currency: w.currency || 'CNY',
        note: w.note || ''
      };
    });
  }

  function isNodeHiddenOrInert(el) {
    if (!el) return true;
    const inOpeningModal = Boolean(el.closest && el.closest('#modal-root.show:not(.is-closing)'));
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute && cur.hasAttribute('inert')) return true;
      if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') return true;
      const st = window.getComputedStyle ? window.getComputedStyle(cur) : null;
      if (st) {
        if (st.display === 'none') return true;
        if (st.visibility === 'hidden' && !inOpeningModal) return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function getSemanticTree(scope, opts) {
    ensurePerm('read');
    const o = opts || {};
    const limit = Math.max(1, Math.min(500, Number(o.limit || 200)));
    const modalRoot = document.getElementById('modal-root');
    const modalOpen = Boolean(modalRoot && modalRoot.classList && modalRoot.classList.contains('show'));
    const root = (typeof scope === 'string' && scope) ? document.querySelector(scope) : document;
    if (!root) return { route: location.hash || '#home', modalOpen: modalOpen, headings: [], controls: [], totalMatched: 0, truncated: false };
    const headings = Array.prototype.slice.call(root.querySelectorAll('h1, h2, h3')).filter(function (h) {
      return !isNodeHiddenOrInert(h);
    }).slice(0, 20).map(function (h) {
      return cleanStr(h.textContent, 80);
    }).filter(Boolean);
    const controls = [];
    const seen = [];
    let totalMatched = 0;
    const els = root.querySelectorAll('[data-agent-id], [data-act], [data-nav], #bottom-nav a, input, textarea, select');
    for (let i = 0; i < els.length; i += 1) {
      const el = els[i];
      if (!el || seen.indexOf(el) >= 0) continue;
      if (el.classList && el.classList.contains('sr-file-input')) continue;
      if (el.classList && el.classList.contains('native-select-hidden')) continue;
      if (isNodeHiddenOrInert(el)) continue;
      seen.push(el);
      totalMatched += 1;
      if (controls.length >= limit) continue;
      const label = cleanStr(el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.id || '', 60);
      const node = {
        agentId: el.getAttribute('data-agent-id') || '',
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || '',
        label: label
      };
      if (el.getAttribute('data-act')) node.act = el.getAttribute('data-act');
      if (el.getAttribute('data-id')) node.id = el.getAttribute('data-id');
      if (el.getAttribute('data-nav')) node.nav = el.getAttribute('data-nav');
      if (el.id) node.domId = el.id;
      if (el.disabled) node.disabled = true;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
        node.value = cleanStr(el.value, 80);
      }
      controls.push(node);
    }
    return {
      route: location.hash || '#home',
      title: document.title || '品鉴手记',
      mode: getMode(),
      modalOpen: modalOpen,
      headings: headings,
      controls: controls,
      totalMatched: totalMatched,
      truncated: totalMatched > controls.length
    };
  }

  function click(agentIdOrSelector) {
    ensurePerm('read');
    const key = cleanStr(agentIdOrSelector, 160);
    if (!key) throw new Error('缺少目标 agentId 或选择器');
    const safeByAgent = document.querySelector('[data-agent-id="' + key.replace(/["\\]/g, '') + '"]');
    let el = safeByAgent;
    if (!el && /^[#.[a-zA-Z]/.test(key)) {
      try { el = document.querySelector(key); } catch (err) { el = null; }
    }
    if (!el) throw new Error('未找到可点击节点：' + key);
    if (isNodeHiddenOrInert(el)) throw new Error('目标节点当前不可交互（被弹窗遮挡或已隐藏）：' + key);
    if (el.disabled) throw new Error('目标节点当前不可用：' + key);
    el.click();
    return { clicked: true, label: cleanStr(el.getAttribute('aria-label') || el.textContent, 60) };
  }

  function navigate(route) {
    ensurePerm('read');
    const target = cleanStr(route, 120);
    if (!target || target.charAt(0) !== '#') throw new Error('路由须以 # 开头，例如 #library');
    if (typeof window.TJ_AGENT_NAVIGATE === 'function') {
      window.TJ_AGENT_NAVIGATE(target);
      return { route: target, synced: true };
    }
    location.hash = target;
    return { route: target, synced: false };
  }

  // ---------- 受控写操作（带校验、快照与日志） ----------
  function buildProductObject(input, existing) {
    const src = input || {};
    const catRaw = src.categoryId !== undefined ? src.categoryId : (existing ? existing.categoryId : 'other_drink');
    const catId = resolveCategoryId(catRaw);
    if (!catId) throw new Error('未知分类：' + String(catRaw));
    const name = src.name !== undefined ? cleanStr(src.name, 120) : (existing ? existing.name : '');
    if (!name) throw new Error('产品名称 name 不能为空');
    const out = existing ? Object.assign({}, existing) : {
      id: src.id && /^[\w-]{2,64}$/.test(String(src.id)) ? String(src.id) : genId('p'),
      createdAt: new Date().toISOString()
    };
    out.name = name;
    out.categoryId = catId;
    if (src.brand !== undefined) out.brand = cleanStr(src.brand, 80);
    if (src.origin !== undefined) out.origin = cleanStr(src.origin, 80);
    if (src.spec !== undefined) out.spec = cleanStr(src.spec, 60);
    if (src.price !== undefined) out.price = toNumberOrNull(src.price, 0, 9999999);
    if (src.currency !== undefined) out.currency = cleanStr(src.currency, 8).toUpperCase() || 'CNY';
    if (src.priceUnit !== undefined) out.priceUnit = cleanStr(src.priceUnit, 24);
    if (src.channel !== undefined) out.channel = cleanStr(src.channel, 80);
    if (src.designer !== undefined) out.designer = cleanStr(src.designer, 80);
    if (src.harvest !== undefined) out.harvest = cleanStr(src.harvest, 60);
    if (src.packaging !== undefined) out.packaging = cleanStr(src.packaging, 60);
    if (src.description !== undefined) out.description = cleanStr(src.description, 1000);
    if (src.intent !== undefined) out.intent = cleanStr(src.intent, 600);
    if (src.barcode !== undefined) out.barcode = cleanStr(src.barcode, 32);
    if (src.color !== undefined && src.color) {
      out.color = TJ.safeColor(src.color, store.categoryColor(catId));
      out.manualColor = true;
    } else if (!existing && !out.color) {
      out.color = store.categoryColor(catId);
    }
    if (src.tags !== undefined) out.tags = parseList(src.tags);
    if (src.ingredients !== undefined) {
      out.ingredients = Array.isArray(src.ingredients) ? src.ingredients.map(function (x) { return cleanStr(x, 60); }).filter(Boolean).join('、') : cleanStr(src.ingredients, 600);
    }
    if (src.stockCount !== undefined) out.stockCount = toNumberOrNull(src.stockCount, 0, 9999);
    if (src.shelfDays !== undefined) out.shelfDays = toNumberOrNull(src.shelfDays, 1, 3650);
    if (src.openedAt !== undefined) out.openedAt = cleanStr(src.openedAt, 20);
    if (src.fields && typeof src.fields === 'object') {
      out.fields = Object.assign({}, existing && existing.fields ? existing.fields : {}, src.fields);
    }
    out.updatedAt = new Date().toISOString();
    return out;
  }

  async function addProduct(input) {
    ensurePerm('write');
    const obj = buildProductObject(input, null);
    await ensureSnapshot(false);
    if (!store.saveProduct(obj)) throw new Error('保存产品失败（可能是存储已满）');
    appendLog('addProduct', '新增产品：' + store.productTitle(obj), { id: obj.id });
    notifyRender();
    return compactProduct(obj);
  }

  async function updateProduct(id, patch) {
    ensurePerm('write');
    const existing = store.product(cleanStr(id, 120));
    if (!existing) throw new Error('未找到产品：' + id);
    const obj = buildProductObject(patch || {}, existing);
    await ensureSnapshot(false);
    if (!store.saveProduct(obj)) throw new Error('更新产品失败');
    appendLog('updateProduct', '修改产品：' + store.productTitle(obj), { id: obj.id });
    notifyRender();
    return compactProduct(obj);
  }

  async function deleteProduct(id) {
    ensurePerm('full');
    const pid = cleanStr(id, 120);
    const existing = store.product(pid);
    if (!existing) throw new Error('未找到产品：' + id);
    const coverCnt = existing.coverPhotoId && String(existing.coverPhotoId).indexOf('cover_') === 0 ? 1 : 0;
    const recPhotoCnt = store.recordsOf(pid).reduce(function (sum, rec) {
      return sum + (Array.isArray(rec.photos) ? rec.photos.length : 0);
    }, 0);
    const photosDeletedCount = coverCnt + recPhotoCnt;
    await ensureSnapshot(false);
    if (!store.deleteProduct(pid)) throw new Error('删除产品失败');
    const photoNote = photosDeletedCount ? '（含 ' + photosDeletedCount + ' 张照片，快照不恢复照片）' : '';
    appendLog('deleteProduct', '删除产品：' + store.productTitle(existing) + photoNote, { id: pid, photosDeletedCount: photosDeletedCount });
    notifyRender();
    return {
      deleted: true,
      id: pid,
      title: store.productTitle(existing),
      photosDeletedCount: photosDeletedCount,
      snapshotNote: photosDeletedCount ? '文字数据已留快照；关联照片删除后无法通过快照恢复' : ''
    };
  }

  function buildRecordObject(input, existing) {
    const src = input || {};
    const productId = src.productId !== undefined ? cleanStr(src.productId, 120) : (existing ? existing.productId : '');
    if (!productId || !store.product(productId)) throw new Error('productId 无效或产品不存在：' + productId);
    const out = existing ? Object.assign({}, existing) : {
      id: src.id && /^[\w-]{2,64}$/.test(String(src.id)) ? String(src.id) : genId('r'),
      photos: [],
      createdAt: new Date().toISOString()
    };
    out.productId = productId;
    if (src.score !== undefined) {
      const sc = toNumberOrNull(src.score, 1, 10);
      if (sc === null) throw new Error('评分 score 须为 1–10 的数字');
      out.score = Math.round(sc * 10) / 10;
    } else if (!existing) {
      throw new Error('新增品鉴记录须提供 score (1–10)');
    }
    if (src.feel !== undefined) out.feel = cleanStr(src.feel, 1000);
    if (src.at !== undefined) out.at = cleanStr(src.at, 32) || (TJ.today() + 'T12:00');
    else if (!existing) out.at = TJ.today() + 'T12:00';
    if (src.price !== undefined) out.price = toNumberOrNull(src.price, 0, 9999999);
    if (src.currency !== undefined) out.currency = cleanStr(src.currency, 8).toUpperCase() || 'CNY';
    if (src.repurchase !== undefined) {
      const rp = cleanStr(src.repurchase, 16);
      out.repurchase = (rp === 'yes' || rp === 'maybe' || rp === 'no') ? rp : '';
    }
    if (src.tags !== undefined) out.tags = parseList(src.tags);
    if (src.fields && typeof src.fields === 'object') {
      out.fields = Object.assign({}, existing && existing.fields ? existing.fields : {}, src.fields);
    }
    out.updatedAt = new Date().toISOString();
    return out;
  }

  async function addRecord(input) {
    ensurePerm('write');
    const obj = buildRecordObject(input, null);
    await ensureSnapshot(false);
    if (!store.saveRecord(obj)) throw new Error('保存品鉴记录失败');
    const p = store.product(obj.productId);
    appendLog('addRecord', '新增品鉴：' + (p ? store.productTitle(p) : obj.productId) + '（' + obj.score + '分）', { id: obj.id });
    notifyRender();
    return obj;
  }

  async function updateRecord(id, patch) {
    ensurePerm('write');
    const existing = store.record(cleanStr(id, 120));
    if (!existing) throw new Error('未找到品鉴记录：' + id);
    const obj = buildRecordObject(patch || {}, existing);
    await ensureSnapshot(false);
    if (!store.saveRecord(obj)) throw new Error('更新品鉴记录失败');
    appendLog('updateRecord', '修改品鉴记录：' + obj.id, { id: obj.id });
    notifyRender();
    return obj;
  }

  async function deleteRecord(id) {
    ensurePerm('full');
    const rid = cleanStr(id, 120);
    const existing = store.record(rid);
    if (!existing) throw new Error('未找到品鉴记录：' + id);
    const photosDeletedCount = Array.isArray(existing.photos) ? existing.photos.length : 0;
    await ensureSnapshot(false);
    if (!store.deleteRecord(rid)) throw new Error('删除品鉴记录失败');
    const photoNote = photosDeletedCount ? '（含 ' + photosDeletedCount + ' 张照片，快照不恢复照片）' : '';
    appendLog('deleteRecord', '删除品鉴记录：' + rid + photoNote, { id: rid, photosDeletedCount: photosDeletedCount });
    notifyRender();
    return {
      deleted: true,
      id: rid,
      photosDeletedCount: photosDeletedCount,
      snapshotNote: photosDeletedCount ? '文字数据已留快照；关联照片删除后无法通过快照恢复' : ''
    };
  }

  async function addWish(input) {
    ensurePerm('write');
    const src = input || {};
    const productId = cleanStr(src.productId, 120);
    const prod = productId ? store.product(productId) : null;
    const name = cleanStr(src.name, 120) || (prod ? store.productTitle(prod) : '');
    if (!name) throw new Error('想尝条目须提供 productId 或 name');
    const obj = {
      id: src.id && /^[\w-]{2,64}$/.test(String(src.id)) ? String(src.id) : genId('w'),
      productId: prod ? prod.id : '',
      name: name,
      categoryId: prod ? prod.categoryId : (resolveCategoryId(src.categoryId) || 'other_drink'),
      priority: Math.max(1, Math.min(3, Math.round(Number(src.priority || 2)))),
      targetPrice: toNumberOrNull(src.targetPrice, 0, 9999999),
      currency: cleanStr(src.currency, 8).toUpperCase() || 'CNY',
      note: cleanStr(src.note, 300),
      createdAt: new Date().toISOString()
    };
    await ensureSnapshot(false);
    if (!store.saveWish(obj)) throw new Error('保存想尝失败');
    appendLog('addWish', '加入想尝：' + obj.name, { id: obj.id });
    notifyRender();
    return obj;
  }

  async function removeWish(idOrProductId) {
    ensurePerm('full');
    const key = cleanStr(idOrProductId, 120);
    const hit = store.wishes().find(function (w) { return w.id === key || w.productId === key; });
    if (!hit) throw new Error('未找到想尝条目：' + key);
    await ensureSnapshot(false);
    if (!store.deleteWish(hit.id)) throw new Error('移除想尝失败');
    appendLog('removeWish', '移除想尝：' + (hit.name || hit.id), { id: hit.id });
    notifyRender();
    return { deleted: true, id: hit.id };
  }

  function parseStockInput(val, hasKey) {
    if (!hasKey || val === undefined) {
      throw new Error('缺少 stockCount（须为 0–9999 的数字，或显式传 null 清空库存）');
    }
    if (val === null || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > 9999) {
      throw new Error('stockCount 须为 0–9999 的数字，或传 null 清空库存');
    }
    return Math.round(n * 100) / 100;
  }

  function parseOpenedDateInput(val) {
    if (val === undefined) return TJ.today();
    if (val === null || val === '') return '';
    const s = cleanStr(val, 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      throw new Error('date 须为 YYYY-MM-DD 格式，或传 null / "" 清除开封日期');
    }
    return s;
  }

  function resolveOpTargetId(entry, kind) {
    if (kind === 'record') return cleanStr(entry.id || entry.recordId, 120);
    if (kind === 'wish') return cleanStr(entry.id || entry.wishId || entry.productId, 120);
    return cleanStr(entry.id || entry.productId, 120);
  }

  async function setStock(productId, stockCount) {
    ensurePerm('write');
    const prod = store.product(cleanStr(productId, 120));
    if (!prod) throw new Error('未找到产品：' + productId);
    const next = parseStockInput(stockCount, arguments.length >= 2);
    await ensureSnapshot(false);
    prod.stockCount = next;
    prod.updatedAt = new Date().toISOString();
    if (!store.saveProduct(prod)) throw new Error('更新库存失败');
    appendLog('setStock', '调整库存：' + store.productTitle(prod) + ' → ' + (next === null ? '清空' : next + '份'), { id: prod.id });
    notifyRender();
    return compactProduct(prod);
  }

  async function markOpened(productId, dateStr) {
    ensurePerm('write');
    const prod = store.product(cleanStr(productId, 120));
    if (!prod) throw new Error('未找到产品：' + productId);
    const val = parseOpenedDateInput(dateStr);
    await ensureSnapshot(false);
    prod.openedAt = val;
    prod.updatedAt = new Date().toISOString();
    if (!store.saveProduct(prod)) throw new Error('更新开封日期失败');
    appendLog('markOpened', (val ? '标记开封：' : '清除开封：') + store.productTitle(prod) + (val ? ' (' + val + ')' : ''), { id: prod.id });
    notifyRender();
    return compactProduct(prod);
  }

  // ---------- 批量 JSON 指令解析、预览与执行 ----------
  function extractOpsArray(raw) {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object' && Array.isArray(raw.ops)) return raw.ops;
    const text = String(raw || '').trim();
    if (!text) throw new Error('请先粘贴 AI 生成的 JSON 指令');
    let jsonText = text;
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) jsonText = fenced[1].trim();
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.ops)) return parsed.ops;
    if (parsed && typeof parsed === 'object' && parsed.op) return [parsed];
    throw new Error('JSON 须为操作数组 [...] 或 { "ops": [...] }');
  }

  function validateSingleOp(entry) {
    const mode = getMode();
    if (!entry || typeof entry !== 'object') return { ok: false, kind: 'error', summary: '无效条目', error: '操作须为 JSON 对象' };
    const op = cleanStr(entry.op, 40);
    const isDelete = op === 'deleteProduct' || op === 'deleteRecord' || op === 'removeWish';
    if (mode === 'off') return { ok: false, kind: 'blocked', op: op, summary: op || '未知', error: '接口已关闭' };
    if (mode === 'read') return { ok: false, kind: 'blocked', op: op, summary: op || '未知', error: '当前为只读模式' };
    if (isDelete && mode !== 'full') return { ok: false, kind: 'blocked', op: op, summary: op, error: '需开启「含删除」权限' };

    try {
      if (op === 'addProduct') {
        const built = buildProductObject(entry.data || entry, null);
        return { ok: true, kind: 'add', op: op, summary: '新增产品：' + store.productTitle(built) + '（' + store.categoryName(built.categoryId) + '）' };
      }
      if (op === 'updateProduct') {
        const pid = resolveOpTargetId(entry, 'product');
        const prod = store.product(pid);
        if (!prod) throw new Error('产品不存在：' + (pid || '（缺少 id / productId）'));
        const built = buildProductObject(entry.patch || entry.data || {}, prod);
        return { ok: true, kind: 'update', op: op, summary: '修改产品：' + store.productTitle(built) };
      }
      if (op === 'deleteProduct') {
        const pid = resolveOpTargetId(entry, 'product');
        const prod = store.product(pid);
        if (!prod) throw new Error('产品不存在：' + (pid || '（缺少 id / productId）'));
        const coverCnt = prod.coverPhotoId && String(prod.coverPhotoId).indexOf('cover_') === 0 ? 1 : 0;
        const recPhotoCnt = store.recordsOf(pid).reduce(function (sum, rec) {
          return sum + (Array.isArray(rec.photos) ? rec.photos.length : 0);
        }, 0);
        const totalPhotos = coverCnt + recPhotoCnt;
        return { ok: true, kind: 'delete', op: op, summary: '删除产品：' + store.productTitle(prod) + (totalPhotos ? '（含 ' + totalPhotos + ' 张照片，删后快照无法恢复图片）' : '') };
      }
      if (op === 'addRecord') {
        const built = buildRecordObject(entry.data || entry, null);
        const p = store.product(built.productId);
        return { ok: true, kind: 'add', op: op, summary: '新增品鉴：' + (p ? store.productTitle(p) : built.productId) + '（' + built.score + '分）' };
      }
      if (op === 'updateRecord') {
        const rid = resolveOpTargetId(entry, 'record');
        const rec = store.record(rid);
        if (!rec) throw new Error('记录不存在：' + (rid || '（缺少 id / recordId）'));
        buildRecordObject(entry.patch || entry.data || {}, rec);
        return { ok: true, kind: 'update', op: op, summary: '修改品鉴记录：' + rec.id };
      }
      if (op === 'deleteRecord') {
        const rid = resolveOpTargetId(entry, 'record');
        const rec = store.record(rid);
        if (!rec) throw new Error('记录不存在：' + (rid || '（缺少 id / recordId）'));
        const pCnt = Array.isArray(rec.photos) ? rec.photos.length : 0;
        return { ok: true, kind: 'delete', op: op, summary: '删除品鉴记录：' + rec.id + (pCnt ? '（含 ' + pCnt + ' 张照片，删后快照无法恢复图片）' : '') };
      }
      if (op === 'addWish') {
        const src = entry.data || entry;
        const label = cleanStr(src.name, 80) || (src.productId && store.product(src.productId) ? store.productTitle(store.product(src.productId)) : '');
        if (!label) throw new Error('须提供 productId 或 name');
        return { ok: true, kind: 'add', op: op, summary: '加入想尝：' + label };
      }
      if (op === 'removeWish') {
        const key = resolveOpTargetId(entry, 'wish');
        const hit = store.wishes().find(function (w) { return w.id === key || w.productId === key; });
        if (!hit) throw new Error('想尝不存在：' + (key || '（缺少 id / productId）'));
        return { ok: true, kind: 'delete', op: op, summary: '移除想尝：' + (hit.name || hit.id) };
      }
      if (op === 'setStock') {
        const pid = resolveOpTargetId(entry, 'product');
        const prod = store.product(pid);
        if (!prod) throw new Error('产品不存在：' + (pid || '（缺少 id / productId）'));
        const hasKey = Object.prototype.hasOwnProperty.call(entry, 'stockCount') || Object.prototype.hasOwnProperty.call(entry, 'count');
        const rawStock = Object.prototype.hasOwnProperty.call(entry, 'stockCount') ? entry.stockCount : entry.count;
        const next = parseStockInput(rawStock, hasKey);
        return { ok: true, kind: 'update', op: op, summary: '调整库存：' + store.productTitle(prod) + ' → ' + (next === null ? '清空库存' : next + ' 份') };
      }
      if (op === 'markOpened') {
        const pid = resolveOpTargetId(entry, 'product');
        const prod = store.product(pid);
        if (!prod) throw new Error('产品不存在：' + (pid || '（缺少 id / productId）'));
        const dateVal = parseOpenedDateInput(entry.date);
        return { ok: true, kind: 'update', op: op, summary: '开封状态：' + store.productTitle(prod) + ' → ' + (dateVal || '清除开封日期') };
      }
      return { ok: false, kind: 'error', op: op, summary: '不支持的指令：' + op, error: '不在允许列表内' };
    } catch (err) {
      return { ok: false, kind: 'error', op: op, summary: op, error: (err && err.message) || '校验失败' };
    }
  }

  function previewOps(opsOrJson) {
    let ops = [];
    try {
      ops = extractOpsArray(opsOrJson);
    } catch (err) {
      return { ok: false, canApply: false, error: (err && err.message) || 'JSON 解析失败', items: [], counts: { add: 0, update: 0, delete: 0, error: 1 } };
    }
    if (!ops.length) {
      return { ok: false, canApply: false, error: '指令列表为空', items: [], counts: { add: 0, update: 0, delete: 0, error: 0 } };
    }
    const counts = { add: 0, update: 0, delete: 0, error: 0 };
    const items = ops.map(function (entry, idx) {
      const check = validateSingleOp(entry);
      if (check.ok) counts[check.kind] += 1;
      else counts.error += 1;
      return Object.assign({ index: idx + 1 }, check);
    });
    return {
      ok: true,
      canApply: (counts.add + counts.update + counts.delete) > 0 && counts.error === 0,
      hasValid: (counts.add + counts.update + counts.delete) > 0,
      counts: counts,
      items: items
    };
  }

  async function applyOps(opsOrJson, opts) {
    ensurePerm('write');
    const ops = extractOpsArray(opsOrJson);
    if (!ops.length) throw new Error('指令列表为空');
    const allowPartial = Boolean(opts && opts.allowPartial);
    const preview = previewOps(ops);
    if (!preview.canApply && !allowPartial) {
      const firstErr = preview.items.find(function (it) { return !it.ok; });
      throw new Error('存在 ' + preview.counts.error + ' 条校验未通过或未授权指令，已取消整批执行' + (firstErr ? '（#' + firstErr.index + ' ' + firstErr.op + '：' + firstErr.error + '）' : ''));
    }
    if (!preview.hasValid) throw new Error('没有可执行的有效指令');
    await ensureSnapshot(true);
    let applied = 0;
    let failed = 0;
    let photosDeletedTotal = 0;
    const results = [];
    for (let i = 0; i < ops.length; i += 1) {
      const entry = ops[i];
      const op = entry && entry.op ? String(entry.op) : '';
      try {
        let out = null;
        if (op === 'addProduct') out = await addProduct(entry.data || entry);
        else if (op === 'updateProduct') out = await updateProduct(resolveOpTargetId(entry, 'product'), entry.patch || entry.data || {});
        else if (op === 'deleteProduct') out = await deleteProduct(resolveOpTargetId(entry, 'product'));
        else if (op === 'addRecord') out = await addRecord(entry.data || entry);
        else if (op === 'updateRecord') out = await updateRecord(resolveOpTargetId(entry, 'record'), entry.patch || entry.data || {});
        else if (op === 'deleteRecord') out = await deleteRecord(resolveOpTargetId(entry, 'record'));
        else if (op === 'addWish') out = await addWish(entry.data || entry);
        else if (op === 'removeWish') out = await removeWish(resolveOpTargetId(entry, 'wish'));
        else if (op === 'setStock') {
          const rawStock = Object.prototype.hasOwnProperty.call(entry, 'stockCount') ? entry.stockCount : entry.count;
          out = await setStock(resolveOpTargetId(entry, 'product'), rawStock);
        } else if (op === 'markOpened') out = await markOpened(resolveOpTargetId(entry, 'product'), entry.date);
        else throw new Error('不支持的指令：' + op);
        if (out && out.photosDeletedCount) photosDeletedTotal += Number(out.photosDeletedCount || 0);
        applied += 1;
        results.push({ index: i + 1, ok: true, op: op, result: out });
      } catch (err) {
        failed += 1;
        results.push({ index: i + 1, ok: false, op: op, error: (err && err.message) || '执行失败' });
      }
    }
    notifyRender();
    return { ok: failed === 0, applied: applied, failed: failed, photosDeletedTotal: photosDeletedTotal, results: results };
  }

  function buildPromptTemplate() {
    const cats = store.categories().map(function (c) { return c.id + '(' + c.name + ')'; }).join('、');
    const allProds = store.products();
    const maxList = 200;
    const shownProds = allProds.slice(0, maxList).map(function (p) { return p.id + ':' + store.productTitle(p); }).join('；');
    const prodHeader = allProds.length > maxList
      ? '已有产品（仅列出前 ' + maxList + ' / 共 ' + allProds.length + ' 款，供引用 id）：'
      : '全部已有产品（共 ' + allProds.length + ' 款，供修改/记录/库存引用 id）：';
    return [
      '你是「品鉴手记」的数据助手。请根据我的要求，只输出一个 ```json 代码块，内容为操作数组（支持：addProduct / updateProduct / deleteProduct / addRecord / updateRecord / deleteRecord / addWish / removeWish / setStock / markOpened）。',
      '可用分类 categoryId：' + cats,
      prodHeader + (shownProds || '暂无'),
      '字段约定：updateProduct / deleteProduct / setStock / markOpened 支持 id 或 productId；updateRecord / deleteRecord 支持 id 或 recordId；setStock 必传 stockCount（数字 0–9999 或 null 清空）；markOpened 的 date 须为 YYYY-MM-DD 或 null 清除；addRecord 的 score 须为 1–10。',
      '安全提示：写前仅自动快照文字数据，deleteProduct / deleteRecord 删除关联照片后无法通过快照恢复。',
      '示例格式：',
      '```json',
      '[',
      '  { "op": "addProduct", "data": { "brand": "三木屿", "name": "水洗耶加雪菲", "categoryId": "coffee", "origin": "埃塞俄比亚", "spec": "200g", "price": 68, "tags": ["柑橘", "白花"], "ingredients": "100% 阿拉比卡咖啡豆" } },',
      '  { "op": "addRecord", "data": { "productId": "已有产品id", "score": 8.5, "feel": "花香干净明亮", "repurchase": "yes" } },',
      '  { "op": "setStock", "productId": "已有产品id", "stockCount": 2 }',
      ']',
      '```',
      '请把要执行的操作准确填入 JSON；不要编造不存在的 productId。'
    ].join('\n');
  }

  function hasWebMcp() {
    return Boolean(typeof navigator !== 'undefined' && navigator.modelContext && typeof navigator.modelContext.registerTool === 'function');
  }

  function syncWebMcpRegistration() {
    if (!hasWebMcp()) return false;
    if (getMode() === 'off') return false;
    if (webMcpRegistered) return true;
    const tools = [
      {
        name: 'tasting_get_semantic_tree',
        description: '读取「品鉴手记」当前可见页面的语义节点树（自动过滤隐藏与 inert 背景节点）',
        inputSchema: { type: 'object', properties: { scope: { type: 'string' }, limit: { type: 'number' } } },
        execute: function (args) { return getSemanticTree(args && args.scope, args || {}); }
      },
      {
        name: 'tasting_list_products',
        description: '按关键词/分类/产地查询产品图鉴',
        inputSchema: { type: 'object', properties: { keyword: { type: 'string' }, categoryId: { type: 'string' }, origin: { type: 'string' }, limit: { type: 'number' } } },
        execute: function (args) { return listProducts(args || {}); }
      },
      {
        name: 'tasting_get_product',
        description: '读取单款产品完整档案与品鉴记录',
        inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
        execute: function (args) { return getProduct(args && args.id); }
      },
      {
        name: 'tasting_list_records',
        description: '按关键词或产品 ID 查询品鉴记录',
        inputSchema: { type: 'object', properties: { productId: { type: 'string' }, keyword: { type: 'string' }, limit: { type: 'number' } } },
        execute: function (args) { return listRecords(args || {}); }
      },
      {
        name: 'tasting_list_wishes',
        description: '查询想尝清单',
        inputSchema: { type: 'object', properties: { keyword: { type: 'string' } } },
        execute: function (args) { return listWishes(args || {}); }
      },
      {
        name: 'tasting_preview_ops',
        description: '预览并校验批量 JSON 指令（不写入数据）',
        inputSchema: { type: 'object', properties: { ops: { type: 'array', items: { type: 'object' } } }, required: ['ops'] },
        execute: function (args) { return previewOps(args && args.ops); }
      },
      {
        name: 'tasting_apply_ops',
        description: '按当前授权级别批量执行增删改 JSON 指令（默认整批全过才写入；文字数据写前留快照，照片删除不可通过快照恢复）',
        inputSchema: { type: 'object', properties: { ops: { type: 'array', items: { type: 'object' } }, allowPartial: { type: 'boolean' } }, required: ['ops'] },
        execute: function (args) { return applyOps(args && args.ops, args || {}); }
      }
    ];
    let count = 0;
    tools.forEach(function (t) {
      try {
        navigator.modelContext.registerTool(t);
        count += 1;
      } catch (err) { /* ignore unsupported registration */ }
    });
    if (count > 0) webMcpRegistered = true;
    return webMcpRegistered;
  }

  TJ.agent = {
    setModeInternal: setModeInternal,
    getMode: getMode,
    modeLabel: modeLabel,
    getLog: getLog,
    clearLog: clearLog,
    previewOps: previewOps,
    applyOps: applyOps,
    buildPromptTemplate: buildPromptTemplate,
    hasWebMcp: hasWebMcp,
    isWebMcpRegistered: function () { return webMcpRegistered; }
  };

  window.TJ_AGENT = {
    version: '1.0.0',
    getMode: getMode,
    getLog: getLog,
    getSchema: getSchema,
    getSemanticTree: getSemanticTree,
    click: click,
    navigate: navigate,
    listCategories: listCategories,
    listProducts: listProducts,
    getProduct: getProduct,
    listRecords: listRecords,
    listWishes: listWishes,
    addProduct: addProduct,
    updateProduct: updateProduct,
    deleteProduct: deleteProduct,
    addRecord: addRecord,
    updateRecord: updateRecord,
    deleteRecord: deleteRecord,
    addWish: addWish,
    removeWish: removeWish,
    setStock: setStock,
    markOpened: markOpened,
    previewOps: previewOps,
    applyOps: applyOps,
    buildPromptTemplate: buildPromptTemplate
  };

  syncWebMcpRegistration();
})(window.TJ);
