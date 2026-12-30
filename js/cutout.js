/* 品鉴手记 — 纯离线边缘连通抠图与白边贴纸描边引擎（零外部依赖，兼容 Android WebView） */
window.TJ = window.TJ || {};

(function (TJ) {
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function (err) { reject(err || new Error('图片解码失败')); };
      img.src = src;
    });
  }

  // 感知加权 RGB 距离（比普通欧氏距离更贴合白底阴影与米白背景）
  function colorDist(r1, g1, b1, r2, g2, b2) {
    const rMean = (r1 + r2) * 0.5;
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return Math.sqrt(
      (2 + rMean / 256) * dr * dr
      + 4 * dg * dg
      + (2 + (255 - rMean) / 256) * db * db
    );
  }

  function hasAlphaCutout(rgba, w, h) {
    let borderTotal = 0;
    let borderTrans = 0;
    const stepX = Math.max(1, Math.floor(w / 40));
    const stepY = Math.max(1, Math.floor(h / 40));
    for (let x = 0; x < w; x += stepX) {
      borderTotal += 2;
      if (rgba[(x) * 4 + 3] < 200) borderTrans += 1;
      if (rgba[((h - 1) * w + x) * 4 + 3] < 200) borderTrans += 1;
    }
    for (let y = 0; y < h; y += stepY) {
      borderTotal += 2;
      if (rgba[(y * w) * 4 + 3] < 200) borderTrans += 1;
      if (rgba[(y * w + (w - 1)) * 4 + 3] < 200) borderTrans += 1;
    }
    // 兼容 ColorOS 等系统相册紧贴裁切的透明底 PNG：四角有 ≥3 个透明也判定为已抠图
    const corners = [
      3,
      ((w - 1) * 4) + 3,
      (((h - 1) * w) * 4) + 3,
      (((h - 1) * w + (w - 1)) * 4) + 3
    ];
    let cornerTrans = 0;
    for (let c = 0; c < corners.length; c += 1) {
      if (rgba[corners[c]] < 180) cornerTrans += 1;
    }
    return cornerTrans >= 3 || (borderTotal > 0 && (borderTrans / borderTotal) >= 0.10);
  }

  // 采样四边背景主色簇（最多 4 个桶，兼容轻微渐变背景）
  function sampleBorderClusters(rgba, w, h) {
    const buckets = [];
    const stepX = Math.max(1, Math.floor(w / 28));
    const stepY = Math.max(1, Math.floor(h / 28));

    function pushPixel(x, y) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 128) return;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      for (let k = 0; k < buckets.length; k += 1) {
        const bk = buckets[k];
        if (colorDist(r, g, b, bk.r, bk.g, bk.b) < 28) {
          bk.r = (bk.r * bk.n + r) / (bk.n + 1);
          bk.g = (bk.g * bk.n + g) / (bk.n + 1);
          bk.b = (bk.b * bk.n + b) / (bk.n + 1);
          bk.n += 1;
          return;
        }
      }
      buckets.push({ r: r, g: g, b: b, n: 1 });
    }

    for (let x = 0; x < w; x += stepX) {
      pushPixel(x, 0);
      pushPixel(x, h - 1);
    }
    for (let y = 0; y < h; y += stepY) {
      pushPixel(0, y);
      pushPixel(w - 1, y);
    }

    buckets.sort(function (a, b) { return b.n - a.n; });
    const total = buckets.reduce(function (s, bk) { return s + bk.n; }, 0) || 1;
    return buckets.filter(function (bk, idx) {
      return idx < 4 && (idx === 0 || bk.n / total >= 0.08);
    });
  }

  function nearestClusterDist(clusters, r, g, b) {
    let best = Infinity;
    for (let k = 0; k < clusters.length; k += 1) {
      const d = colorDist(r, g, b, clusters[k].r, clusters[k].g, clusters[k].b);
      if (d < best) best = d;
    }
    return best;
  }

  // 从边缘向内做 BFS 连通抠除：只删与边缘相连的背景，不误伤商品内部的白字与高光
  function removeEdgeBackground(srcData, w, h, tolerance) {
    const out = new Uint8ClampedArray(srcData);
    const total = w * h;
    const clusters = sampleBorderClusters(srcData, w, h);
    if (!clusters.length) return out;

    const tol = Math.max(8, Math.min(120, Number(tolerance || 34)));
    const globalTol = tol * 2.15;
    const localTol = tol * 0.92 + 12;
    const visited = new Uint8Array(total);
    const bgMask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    function trySeed(x, y) {
      const idx = y * w + x;
      if (visited[idx]) return;
      const p = idx * 4;
      if (out[p + 3] < 40 || nearestClusterDist(clusters, out[p], out[p + 1], out[p + 2]) <= globalTol * 1.15) {
        visited[idx] = 1;
        bgMask[idx] = 1;
        queue[tail] = idx;
        tail += 1;
      }
    }

    for (let x = 0; x < w; x += 1) {
      trySeed(x, 0);
      trySeed(x, h - 1);
    }
    for (let y = 0; y < h; y += 1) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }

    while (head < tail) {
      const cur = queue[head];
      head += 1;
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const cp = cur * 4;
      const cr = out[cp], cg = out[cp + 1], cb = out[cp + 2];

      const neighbors = [
        cx > 0 ? cur - 1 : -1,
        cx < w - 1 ? cur + 1 : -1,
        cy > 0 ? cur - w : -1,
        cy < h - 1 ? cur + w : -1
      ];
      for (let i = 0; i < 4; i += 1) {
        const n = neighbors[i];
        if (n < 0 || visited[n]) continue;
        const np = n * 4;
        const na = out[np + 3];
        if (na < 40) {
          visited[n] = 1;
          bgMask[n] = 1;
          queue[tail] = n;
          tail += 1;
          continue;
        }
        const nr = out[np], ng = out[np + 1], nb = out[np + 2];
        const dGlobal = nearestClusterDist(clusters, nr, ng, nb);
        if (dGlobal <= globalTol && colorDist(nr, ng, nb, cr, cg, cb) <= localTol) {
          visited[n] = 1;
          bgMask[n] = 1;
          queue[tail] = n;
          tail += 1;
        }
      }
    }

    // 清空背景并顺手清理边缘 1px 孤立杂色毛边
    for (let idx = 0; idx < total; idx += 1) {
      if (bgMask[idx]) {
        out[idx * 4 + 3] = 0;
        continue;
      }
      const x = idx % w;
      const y = (idx - x) / w;
      const touchesBg = (x > 0 && bgMask[idx - 1])
        || (x < w - 1 && bgMask[idx + 1])
        || (y > 0 && bgMask[idx - w])
        || (y < h - 1 && bgMask[idx + w]);
      if (touchesBg) {
        const p = idx * 4;
        const d = nearestClusterDist(clusters, out[p], out[p + 1], out[p + 2]);
        if (d < globalTol * 1.32) {
          const factor = Math.max(0, Math.min(1, (d - globalTol * 0.85) / (globalTol * 0.47)));
          out[p + 3] = Math.round(out[p + 3] * factor);
        }
      }
    }

    // 去除单像素孤立噪点（四邻域全透明的前景点）
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const idx = y * w + x;
        const p = idx * 4;
        if (out[p + 3] === 0) continue;
        if (!out[(idx - 1) * 4 + 3] && !out[(idx + 1) * 4 + 3] && !out[(idx - w) * 4 + 3] && !out[(idx + w) * 4 + 3]) {
          out[p + 3] = 0;
        }
      }
    }

    return out;
  }

  function trimCanvas(rgba, w, h) {
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const a = rgba[(y * w + x) * 4 + 3];
        if (a > 36) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    if (!tctx) return null;
    const id = tctx.createImageData(w, h);
    id.data.set(rgba);
    tctx.putImageData(id, 0, 0);
    ctx.drawImage(tmp, minX, minY, cw, ch, 0, 0, cw, ch);
    return c;
  }

  // 生成圆润均匀白边贴纸 Canvas
  function applyStickerBorder(trimmed, borderPx) {
    const pad = Math.max(0, Math.round(Number(borderPx || 0)));
    const cw = trimmed.width;
    const ch = trimmed.height;
    const out = document.createElement('canvas');
    out.width = cw + pad * 2;
    out.height = ch + pad * 2;
    const ctx = out.getContext('2d');
    if (!ctx) return trimmed;

    if (pad > 0) {
      // 制作纯白剪影用于径向描边（比 SVG filter 更兼容 Android WebView）
      const sil = document.createElement('canvas');
      sil.width = cw;
      sil.height = ch;
      const sctx = sil.getContext('2d');
      if (sctx) {
        sctx.drawImage(trimmed, 0, 0);
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = '#FFFFFF';
        sctx.fillRect(0, 0, cw, ch);
        const steps = pad > 10 ? 32 : 24;
        const rings = pad > 8 ? [pad, Math.round(pad * 0.56)] : [pad];
        rings.forEach(function (radius) {
          for (let i = 0; i < steps; i += 1) {
            const ang = (Math.PI * 2 * i) / steps;
            ctx.drawImage(sil, pad + Math.cos(ang) * radius, pad + Math.sin(ang) * radius);
          }
        });
      }
    }
    ctx.drawImage(trimmed, pad, pad);
    return out;
  }

  function scaleToMax(srcCanvas, maxDim) {
    const m = Math.max(srcCanvas.width, srcCanvas.height);
    if (m <= maxDim) return srcCanvas;
    const s = maxDim / m;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(srcCanvas.width * s));
    c.height = Math.max(1, Math.round(srcCanvas.height * s));
    const ctx = c.getContext('2d');
    if (!ctx) return srcCanvas;
    ctx.drawImage(srcCanvas, 0, 0, c.width, c.height);
    return c;
  }

  // 加载源图并缩放到适合实时预览的工作尺寸（≤480px）
  async function prepareSource(dataUrl, maxDim) {
    const img = await loadImage(dataUrl);
    const max = maxDim || 480;
    const scale = Math.min(1, max / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 不可用');
    ctx.drawImage(img, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const preCut = hasAlphaCutout(imageData.data, w, h);
    return {
      canvas: canvas,
      data: imageData.data,
      width: w,
      height: h,
      preCut: preCut,
      originalUrl: dataUrl
    };
  }

  // 根据模式（cutout / border / photo）即时生成预览与可保存结果
  function renderCover(source, opts) {
    const o = opts || {};
    const mode = o.mode || (source.preCut ? 'border' : 'cutout');
    const tolerance = Number(o.tolerance !== undefined ? o.tolerance : 34);
    const borderPx = Number(o.borderPx !== undefined ? o.borderPx : 10);

    if (mode === 'photo') {
      const scaled = scaleToMax(source.canvas, 640);
      const thumb = scaleToMax(scaled, 220);
      return {
        mode: 'photo',
        dataUrl: scaled.toDataURL('image/jpeg', 0.86),
        thumbUrl: thumb.toDataURL('image/jpeg', 0.74),
        isEmpty: false
      };
    }

    const rgba = mode === 'border'
      ? new Uint8ClampedArray(source.data)
      : removeEdgeBackground(source.data, source.width, source.height, tolerance);
    const trimmed = trimCanvas(rgba, source.width, source.height);
    if (!trimmed) {
      // 容差过高把主体全抠掉时回退原图并标 empty，防止存入空白封面
      return {
        mode: 'sticker',
        dataUrl: source.canvas.toDataURL('image/png'),
        thumbUrl: scaleToMax(source.canvas, 220).toDataURL('image/png'),
        isEmpty: true
      };
    }

    const bordered = applyStickerBorder(trimmed, borderPx);
    const full = scaleToMax(bordered, 520);
    const thumb = scaleToMax(full, 220);
    return {
      mode: 'sticker',
      dataUrl: full.toDataURL('image/png'),
      thumbUrl: thumb.toDataURL('image/png'),
      isEmpty: false
    };
  }

  // 从完整源图裁剪指定归一化区域（0..1），生成供抠图预览的工作源（≤520px）
  function cropSource(fullSource, rect, maxDim) {
    const r = rect || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.max(0, Math.min(fullSource.width - 1, Math.round(r.x * fullSource.width)));
    const sy = Math.max(0, Math.min(fullSource.height - 1, Math.round(r.y * fullSource.height)));
    const sw = Math.max(8, Math.min(fullSource.width - sx, Math.round(r.w * fullSource.width)));
    const sh = Math.max(8, Math.min(fullSource.height - sy, Math.round(r.h * fullSource.height)));
    const max = maxDim || 520;
    const scale = Math.min(1, max / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fullSource;
    ctx.drawImage(fullSource.canvas, sx, sy, sw, sh, 0, 0, dw, dh);
    const imageData = ctx.getImageData(0, 0, dw, dh);
    return {
      canvas: canvas,
      data: imageData.data,
      width: dw,
      height: dh,
      preCut: hasAlphaCutout(imageData.data, dw, dh),
      originalUrl: fullSource.originalUrl
    };
  }

  TJ.cutout = {
    colorDist: colorDist,
    hasAlphaCutout: hasAlphaCutout,
    removeEdgeBackground: removeEdgeBackground,
    prepareSource: prepareSource,
    cropSource: cropSource,
    renderCover: renderCover
  };
})(window.TJ);
