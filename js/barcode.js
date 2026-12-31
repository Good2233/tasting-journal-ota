/* 品鉴手记 — 条码扫描与 Open Food Facts 查重模块 */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  let scanStream = null;
  let scanTimer = 0;

  function stop() {
    clearTimeout(scanTimer);
    scanTimer = 0;
    if (scanStream) {
      try {
        scanStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (err) { /* ignore */ }
      scanStream = null;
    }
  }

  function renderBox(html) {
    const box = document.getElementById('barcode-result-box');
    if (!box) return;
    box.classList.remove('is-hidden');
    box.innerHTML = html;
  }

  function lookup(code, onFillProduct) {
    const localHit = store.productByBarcode(code);
    if (localHit) {
      stop();
      renderBox(
        '<b>已收录：' + TJ.esc(store.productTitle(localHit)) + '</b>'
        + '<div class="muted" style="margin:4px 0 8px">条码 ' + TJ.esc(code) + ' 已在你的图鉴里。</div>'
        + '<div class="action-grid">'
        + '<button type="button" class="btn btn-primary btn-small" data-act="barcode-record-hit" data-id="' + TJ.esc(localHit.id) + '">再记一次</button>'
        + '<button type="button" class="btn btn-ghost btn-small" data-act="barcode-open-hit" data-id="' + TJ.esc(localHit.id) + '">查看档案</button>'
        + '</div>'
      );
      return;
    }
    if (typeof onFillProduct === 'function') onFillProduct(code);
    renderBox('本地未收录，正在查询公开食品库…');
    if (window.TastingNative && window.TastingNative.lookupBarcode) {
      window.TastingNative.lookupBarcode(code);
    } else if (typeof fetch === 'function') {
      fetch('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json?fields=product_name,product_name_zh,brands,quantity')
        .then(function (r) { return r.json(); })
        .then(function (root) {
          if (root && root.status === 1 && root.product) {
            window.TJ_BARCODE_RESULT(code, JSON.stringify({
              ok: true,
              found: true,
              name: root.product.product_name_zh || root.product.product_name || '',
              brand: root.product.brands || '',
              spec: root.product.quantity || ''
            }));
          } else {
            window.TJ_BARCODE_RESULT(code, JSON.stringify({ ok: true, found: false }));
          }
        })
        .catch(function () {
          window.TJ_BARCODE_RESULT(code, JSON.stringify({ ok: false, error: '当前离线或无法连接公开食品库' }));
        });
    }
  }

  async function start(onFillProduct) {
    const video = document.getElementById('barcode-video');
    if (!video || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !('BarcodeDetector' in window)) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (!video.isConnected) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (err) { /* ignore */ }
        return;
      }
      scanStream = stream;
      video.srcObject = scanStream;
      await video.play();
      const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
      const tick = async function () {
        if (!scanStream) return;
        if (!video.isConnected) {
          stop();
          return;
        }
        try {
          const hits = await detector.detect(video);
          if (hits && hits.length && hits[0].rawValue) {
            const code = String(hits[0].rawValue).replace(/[^0-9]/g, '');
            if (code.length >= 6) {
              stop();
              const inp = document.getElementById('barcode-manual-input');
              if (inp) inp.value = code;
              lookup(code, onFillProduct);
              return;
            }
          }
        } catch (err) { /* ignore frame error */ }
        scanTimer = setTimeout(tick, 280);
      };
      scanTimer = setTimeout(tick, 350);
    } catch (err) {
      const wrap = document.getElementById('barcode-video-wrap');
      if (wrap) wrap.innerHTML = '<div style="padding:20px;text-align:center;color:#d6ccbf;font-size:12px">未授权相机或设备不支持，请在下方手动输入条码</div>';
    }
  }

  window.TJ_STOP_SCANNER = stop;
  window.TJ_BARCODE_RESULT = function (code, jsonStr) {
    let data = null;
    try { data = JSON.parse(jsonStr || '{}'); } catch (err) { data = { ok: false, error: '解析失败' }; }
    if (!data || !data.ok) {
      renderBox(
        '<div>未查到线上信息（' + TJ.esc((data && data.error) || '请手动填写') + '）。</div>'
        + '<button type="button" class="btn btn-primary btn-small full" style="margin-top:8px" data-act="barcode-create-product" data-code="' + TJ.esc(code) + '">带条码新建档案</button>'
      );
      return;
    }
    if (!data.found) {
      renderBox(
        '<div>公开库暂未收录条码 <b>' + TJ.esc(code) + '</b>，建档一次以后扫到就能秒认。</div>'
        + '<button type="button" class="btn btn-primary btn-small full" style="margin-top:8px" data-act="barcode-create-product" data-code="' + TJ.esc(code) + '">带条码新建档案</button>'
      );
      return;
    }
    renderBox(
      '<b>' + TJ.esc([data.brand, data.name].filter(Boolean).join(' · ') || '已匹配商品') + '</b>'
      + (data.spec ? '<div class="muted" style="margin:3px 0 8px">规格：' + TJ.esc(data.spec) + '</div>' : '')
      + '<button type="button" class="btn btn-primary btn-small full" style="margin-top:6px" data-act="barcode-create-product"'
      + ' data-code="' + TJ.esc(code) + '"'
      + ' data-name="' + TJ.esc(data.name || '') + '"'
      + ' data-brand="' + TJ.esc(data.brand || '') + '"'
      + ' data-spec="' + TJ.esc(data.spec || '') + '">带信息一键建档</button>'
    );
  };

  TJ.barcode = {
    start: start,
    stop: stop,
    lookup: lookup
  };
})(window.TJ);
