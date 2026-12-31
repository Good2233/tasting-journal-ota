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

      for (let dir = 0; dir < 4; dir += 1) {
        let n = -1;
        if (dir === 0) { if (cx > 0) n = cur - 1; }
        else if (dir === 1) { if (cx < w - 1) n = cur + 1; }
        else if (dir === 2) { if (cy > 0) n = cur - w; }
        else if (cy < h - 1) n = cur + w;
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
    if (typeof ImageData === 'function') {
      ctx.putImageData(new ImageData(rgba, w, h), -minX, -minY, minX, minY, cw, ch);
      return c;
    }
    const id = ctx.createImageData(w, h);
    id.data.set(rgba);
    ctx.putImageData(id, -minX, -minY, minX, minY, cw, ch);
    return c;
  }

  // 生成圆润均匀白边贴纸 Canvas（fastPreview 时减半描边步数，保障滑块拖动 60fps 丝滑）
  function applyStickerBorder(trimmed, borderPx, fastPreview) {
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
        const steps = fastPreview ? (pad > 10 ? 18 : 14) : (pad > 10 ? 32 : 24);
        const rings = pad > 8 ? [pad, Math.round(pad * 0.56)] : [pad];
        rings.forEach(function (radius) {
          for (let i = 0; i < steps; i += 1) {
            const ang = (Math.PI * 2 * i) / steps;
            ctx.drawImage(sil, pad + Math.cos(ang) * radius, pad + Math.sin(ang) * radius);
          }
        });
      }
      // 主动释放剪影离屏纹理，避免滑块连续拖动时 WebView 显存飙升
      sil.width = 0;
      sil.height = 0;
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
    if (!img.width || !img.height) throw new Error('图片尺寸异常');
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
    const fastPreview = Boolean(o.fastPreview);
    const previewMax = Number(o.previewMax || 0);

    if (mode === 'photo') {
      const scaled = scaleToMax(source.canvas, fastPreview && previewMax ? previewMax : 640);
      const thumb = scaleToMax(scaled, 220);
      return {
        mode: 'photo',
        dataUrl: scaled.toDataURL('image/jpeg', 0.86),
        thumbUrl: thumb.toDataURL('image/jpeg', 0.74),
        isEmpty: false
      };
    }

    let workData = source.data;
    let workW = source.width;
    let workH = source.height;
    let scaledBorder = borderPx;
    if (fastPreview && previewMax > 0 && Math.max(source.width, source.height) > previewMax) {
      const tmpCanvas = scaleToMax(source.canvas, previewMax);
      const tctx = tmpCanvas.getContext('2d');
      if (tctx) {
        const sRatio = tmpCanvas.width / Math.max(1, source.width);
        workData = tctx.getImageData(0, 0, tmpCanvas.width, tmpCanvas.height).data;
        workW = tmpCanvas.width;
        workH = tmpCanvas.height;
        scaledBorder = Math.max(0, Math.round(borderPx * sRatio));
      }
      if (tmpCanvas !== source.canvas) {
        tmpCanvas.width = 0;
        tmpCanvas.height = 0;
      }
    }

    const rgba = mode === 'border'
      ? new Uint8ClampedArray(workData)
      : removeEdgeBackground(workData, workW, workH, tolerance);
    const trimmed = trimCanvas(rgba, workW, workH);
    if (!trimmed) {
      // 容差过高把主体全抠掉时回退原图并标 empty，防止存入空白封面
      return {
        mode: 'sticker',
        dataUrl: source.canvas.toDataURL('image/png'),
        thumbUrl: scaleToMax(source.canvas, 220).toDataURL('image/png'),
        isEmpty: true
      };
    }

    const bordered = applyStickerBorder(trimmed, scaledBorder, fastPreview);
    const full = scaleToMax(bordered, fastPreview && previewMax ? previewMax : 520);
    const thumb = fastPreview ? full : scaleToMax(full, 220);
    return {
      mode: 'sticker',
      dataUrl: full.toDataURL('image/png'),
      thumbUrl: thumb.toDataURL('image/png'),
      fgRgba: !fastPreview && mode === 'cutout' && !source.preCut ? rgba : null,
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

  function rgbToHslLocal(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const l = (max + min) * 0.5;
    if (max === min) return { h: 0, s: 0, l: l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return { h: h * 60, s: s, l: l };
  }

  function hueDist(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  // 从主体像素提取代表色相（自动忽略透明、白底、极暗影和低饱和灰），再映射到编辑级低饱和画册色盘
  function suggestEditorialPalette(source, profileKey, recentColors) {
    const palette = Array.isArray(TJ.EDITORIAL_PALETTE) && TJ.EDITORIAL_PALETTE.length
      ? TJ.EDITORIAL_PALETTE
      : [
          { hex: '#9E3E2E', name: '铁锈红', h: 9, neutral: false },
          { hex: '#A97E3C', name: '陈金琥珀', h: 36, neutral: false },
          { hex: '#7C5338', name: '深烘焦咖', h: 24, neutral: true },
          { hex: '#49423E', name: '暖炭褐', h: 22, neutral: true },
          { hex: '#466B54', name: '松烟绿', h: 143, neutral: false },
          { hex: '#475E79', name: '雾灰蓝', h: 212, neutral: false }
        ];
    const bins = [];
    for (let i = 0; i < 24; i += 1) bins.push({ w: 0, sin: 0, cos: 0, n: 0 });
    let validCount = 0;
    let opaqueCount = 0;
    if (source && source.data && source.width && source.height) {
      const data = source.data;
      const w = source.width;
      const h = source.height;
      const step = Math.max(1, Math.floor(Math.max(w, h) / 80));
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const idx = (y * w + x) * 4;
          if (data[idx + 3] < 180) continue;
          opaqueCount += 1;
          const hsl = rgbToHslLocal(data[idx], data[idx + 1], data[idx + 2]);
          if (hsl.l > 0.90 || hsl.l < 0.12) continue;
          if (hsl.s < 0.16 || (hsl.s < 0.24 && hsl.l > 0.72)) continue;
          // 降低高饱和小面积点缀（如标签上的小橙子）的霸权，让大面积包装主色（如碧螺春绿标）胜出
          const weight = Math.pow(hsl.s, 1.3) * (1 - Math.abs(hsl.l - 0.5) * 0.65);
          const bIdx = Math.floor(hsl.h / 15) % 24;
          const rad = (hsl.h * Math.PI) / 180;
          bins[bIdx].w += weight;
          bins[bIdx].sin += Math.sin(rad) * weight;
          bins[bIdx].cos += Math.cos(rad) * weight;
          bins[bIdx].n += 1;
          validCount += 1;
        }
      }
    }

    // 相邻桶轻度平滑，避免主色恰落在 15° 桶边界被拆半误判
    let bestIdx = 0;
    let bestScore = -1;
    for (let b = 0; b < 24; b += 1) {
      const prev = bins[(b + 23) % 24];
      const cur = bins[b];
      const next = bins[(b + 1) % 24];
      const score = cur.w + 0.35 * (prev.w + next.w);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = b;
      }
    }
    const prevBin = bins[(bestIdx + 23) % 24];
    const curBin = bins[bestIdx];
    const nextBin = bins[(bestIdx + 1) % 24];
    const domSin = curBin.sin + 0.35 * (prevBin.sin + nextBin.sin);
    const domCos = curBin.cos + 0.35 * (prevBin.cos + nextBin.cos);

    function pickByHex(hex) {
      return palette.find(function (p) { return p.hex.toUpperCase() === String(hex).toUpperCase(); }) || palette[0];
    }

    // 纯黑白/极简灰包装（有效彩色像素不足 10 或占比 <5%）：回退到防撞邻色的分类精选色盘
    const chromRatio = opaqueCount > 0 ? validCount / opaqueCount : 0;
    if (validCount < 10 || bestScore <= 0 || chromRatio < 0.05) {
      const fbHex = TJ.nextEditorialColor ? TJ.nextEditorialColor(profileKey || 'generic', recentColors) : '#7C5338';
      const first = pickByHex(fbHex);
      const second = palette.find(function (p) { return p.hex !== first.hex && !p.neutral; }) || palette[1];
      const third = palette.find(function (p) { return p.neutral && p.hex !== first.hex && p.hex !== second.hex; }) || pickByHex('#49423E');
      return [
        { role: '推荐衬色', hex: first.hex, name: first.name },
        { role: '换个氛围', hex: second.hex, name: second.name },
        { role: '沉稳中性', hex: third.hex, name: third.name }
      ];
    }

    let domHue = (Math.atan2(domSin, domCos) * 180) / Math.PI;
    if (domHue < 0) domHue += 360;

    // 1. 同系高级衬色（优先非中性色，贴近包装点睛色但保持低饱和深沉质感）
    const tonal = palette.slice().sort(function (a, b) {
      const penA = a.neutral ? 18 : 0;
      const penB = b.neutral ? 18 : 0;
      return (hueDist(a.h, domHue) + penA) - (hueDist(b.h, domHue) + penB);
    })[0];

    // 2. 对比互补色（绕开同色相，选 135°–195° 附近最耐看的衬色）
    const targetComp = (domHue + 168) % 360;
    const contrast = palette.filter(function (p) { return p.hex !== tonal.hex; }).sort(function (a, b) {
      const penA = a.neutral ? 25 : 0;
      const penB = b.neutral ? 25 : 0;
      return (hueDist(a.h, targetComp) + penA) - (hueDist(b.h, targetComp) + penB);
    })[0] || palette[1];

    // 3. 沉稳中性色（深烘焦咖 / 暖炭褐）
    const neutral = palette.filter(function (p) {
      return p.neutral && p.hex !== tonal.hex && p.hex !== contrast.hex;
    })[0] || palette.find(function (p) {
      return p.hex !== tonal.hex && p.hex !== contrast.hex;
    }) || pickByHex('#49423E');

    return [
      { role: '同系衬色', hex: tonal.hex, name: tonal.name },
      { role: '撞色突出', hex: contrast.hex, name: contrast.name },
      { role: '沉稳中性', hex: neutral.hex, name: neutral.name }
    ];
  }

  TJ.cutout = {
    colorDist: colorDist,
    hasAlphaCutout: hasAlphaCutout,
    removeEdgeBackground: removeEdgeBackground,
    prepareSource: prepareSource,
    cropSource: cropSource,
    renderCover: renderCover,
    suggestEditorialPalette: suggestEditorialPalette
  };
})(window.TJ);
