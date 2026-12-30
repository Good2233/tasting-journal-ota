/* 品鉴手记 — 本地 Canvas 海报卡片生成（零外部依赖，兼容 Android WebView） */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  const ui = TJ.ui;

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapCjk(ctx, text, maxWidth, maxLines) {
    const raw = String(text || '').replace(/\r/g, '');
    const paragraphs = raw.split('\n');
    const lines = [];
    for (let p = 0; p < paragraphs.length; p += 1) {
      const chars = Array.from(paragraphs[p]);
      let line = '';
      for (let i = 0; i < chars.length; i += 1) {
        const test = line + chars[i];
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = chars[i];
          if (lines.length >= maxLines) break;
        } else {
          line = test;
        }
      }
      if (line && lines.length < maxLines) lines.push(line);
      if (lines.length >= maxLines) break;
    }
    if (lines.length === maxLines && raw.replace(/\n/g, '').length > lines.join('').length) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, Math.max(0, lines[maxLines - 1].length - 1)) + '…';
    }
    return lines;
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function drawBackground(ctx, w, h, dark, accentHex) {
    const base = ctx.createLinearGradient(0, 0, 0, h);
    if (dark) {
      base.addColorStop(0, '#181410');
      base.addColorStop(0.55, '#120f0c');
      base.addColorStop(1, '#1a1410');
    } else {
      base.addColorStop(0, '#f8f2e8');
      base.addColorStop(0.55, '#f2e8d9');
      base.addColorStop(1, '#ebe0d0');
    }
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    const g1 = ctx.createRadialGradient(w * 0.88, h * 0.08, 20, w * 0.88, h * 0.08, 420);
    g1.addColorStop(0, dark ? 'rgba(224,96,62,0.34)' : 'rgba(228,118,84,0.38)');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.1, h * 0.55, 20, w * 0.1, h * 0.55, 380);
    g2.addColorStop(0, dark ? 'rgba(218,158,64,0.24)' : 'rgba(236,184,88,0.34)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    if (accentHex) {
      const g3 = ctx.createRadialGradient(w * 0.82, h * 0.88, 20, w * 0.82, h * 0.88, 340);
      g3.addColorStop(0, dark ? 'rgba(104,152,174,0.22)' : 'rgba(114,160,180,0.24)');
      g3.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g3;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawGlassCard(ctx, x, y, w, h, dark) {
    ctx.save();
    ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(55,38,22,0.14)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, x, y, w, h, 36);
    ctx.fillStyle = dark ? 'rgba(38,32,27,0.78)' : 'rgba(255,253,248,0.82)';
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x, y, w, h, 36);
    ctx.lineWidth = 2;
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.18)' : 'rgba(255,255,255,0.92)';
    ctx.stroke();
  }

  function drawRadar(ctx, cx, cy, r, axes, values, color, dark) {
    const n = axes.length;
    if (n < 3) return;
    function pt(i, frac) {
      const ang = (Math.PI * 2 * i / n) - Math.PI / 2;
      return { x: cx + Math.cos(ang) * r * frac, y: cy + Math.sin(ang) * r * frac };
    }
    [0.25, 0.5, 0.75, 1].forEach(function (lvl) {
      ctx.beginPath();
      for (let i = 0; i < n; i += 1) {
        const p = pt(i, lvl);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.strokeStyle = dark ? 'rgba(255,240,224,0.16)' : 'rgba(132,118,98,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    for (let i = 0; i < n; i += 1) {
      const p = pt(i, 1);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = dark ? 'rgba(255,240,224,0.18)' : 'rgba(132,118,98,0.24)';
      ctx.stroke();

      const lp = pt(i, 1.24);
      ctx.fillStyle = dark ? '#d7ccc0' : '#564c40';
      ctx.font = '600 18px sans-serif';
      ctx.textAlign = lp.x < cx - 10 ? 'right' : (lp.x > cx + 10 ? 'left' : 'center');
      ctx.textBaseline = 'middle';
      ctx.fillText(TJ.cleanFieldLabel(axes[i].label), lp.x, lp.y);
    }
    ctx.beginPath();
    for (let i = 0; i < n; i += 1) {
      const v = Number(values[axes[i].key] || 0);
      const p = pt(i, Math.max(0.08, Math.min(1, v / 5)));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  async function renderRecordPoster(recordId, style) {
    const mode = style === 'polaroid' ? 'polaroid' : 'magazine';
    const rec = store.record(recordId);
    if (!rec) return null;
    const prod = store.product(rec.productId);
    const dark = store.isDarkResolved();
    const color = store.productColor(prod);
    const ink = dark ? '#f4ede4' : '#221d18';
    const muted = dark ? '#a89c8e' : '#73685c';
    const accent = '#c64a2e';

    const w = 750;
    const h = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const ct = TJ.colorTheme(color, '#8A5A3C');

    if (mode === 'polaroid') {
      drawBackground(ctx, w, h, dark, color);
      // 略倾斜的拍立得白框（深色下为暖象牙纸感）
      ctx.save();
      ctx.translate(w / 2, h / 2 - 10);
      ctx.rotate(-0.018);
      ctx.shadowColor = dark ? 'rgba(0,0,0,0.52)' : 'rgba(55,38,22,0.22)';
      ctx.shadowBlur = 44;
      ctx.shadowOffsetY = 22;
      roundRect(ctx, -310, -455, 620, 910, 14);
      ctx.fillStyle = dark ? '#2a241f' : '#fffdf8';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(w / 2, h / 2 - 10);
      ctx.rotate(-0.018);
      const px = -270, py = -415, pw = 540, ph = 540;
      let photoImg = null;
      const recPid = rec.photos && rec.photos[0];
      const pid = recPid || (prod && prod.coverPhotoId) || '';
      const useSticker = Boolean(!recPid && prod && prod.coverPhotoId && prod.coverMode === 'sticker');
      if (pid) {
        const dataUrl = await store.photoGet(pid);
        if (dataUrl) photoImg = await loadImage(dataUrl);
      }
      ctx.save();
      roundRect(ctx, px, py, pw, ph, 6);
      ctx.clip();
      if (photoImg && !useSticker) {
        const ir = photoImg.width / photoImg.height;
        let sx = 0, sy = 0, sw = photoImg.width, sh = photoImg.height;
        if (ir > 1) { sw = photoImg.height; sx = (photoImg.width - sw) / 2; }
        else { sh = photoImg.width; sy = (photoImg.height - sh) / 2; }
        ctx.drawImage(photoImg, sx, sy, sw, sh, px, py, pw, ph);
      } else {
        const cg = ctx.createLinearGradient(px, py, px + pw, py + ph);
        cg.addColorStop(0, ct.stopA);
        cg.addColorStop(0.55, ct.base);
        cg.addColorStop(1, ct.stopB);
        ctx.fillStyle = cg;
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.08)' : 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.arc(px + pw - 110, py + 95, 190, 0, Math.PI * 2);
        ctx.fill();
        if (photoImg && useSticker) {
          const fit = Math.min((pw * 0.78) / photoImg.width, (ph * 0.78) / photoImg.height);
          const dw = photoImg.width * fit;
          const dh = photoImg.height * fit;
          ctx.save();
          ctx.shadowColor = 'rgba(28, 20, 14, 0.32)';
          ctx.shadowBlur = 24;
          ctx.shadowOffsetY = 12;
          ctx.drawImage(photoImg, -dw / 2, py + (ph - dh) / 2, dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = ct.ink;
          ctx.font = '800 120px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String((prod && (prod.brand || prod.name)) || '品').slice(0, 1), 0, py + ph / 2 - 16);
          ctx.font = '600 26px sans-serif';
          ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.78)' : 'rgba(255,255,255,0.9)';
          ctx.fillText(prod ? store.categoryName(prod.categoryId) : '品鉴', 0, py + ph / 2 + 86);
        }
      }
      ctx.restore();

      // 拍立得下留白：标题 + 大评分 + 一句感受 + 日期印章
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = '800 32px sans-serif';
      wrapCjk(ctx, store.productTitle(prod), 380, 2).forEach(function (ln, idx) {
        ctx.fillText(ln, -266, 158 + idx * 42);
      });
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '800 64px sans-serif';
      ctx.fillText(String(rec.score || '-'), 224, 152);
      ctx.fillStyle = muted;
      ctx.font = '600 22px sans-serif';
      ctx.fillText('/10', 266, 188);

      if (rec.feel) {
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#dfd4c7' : '#4a4138';
        ctx.font = '500 23px sans-serif';
        wrapCjk(ctx, rec.feel, 530, 3).forEach(function (ln, idx) {
          ctx.fillText(ln, -266, 258 + idx * 34);
        });
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = muted;
      ctx.font = '600 18px sans-serif';
      ctx.fillText(TJ.formatDateTime(rec.at).slice(0, 10) + (rec.repurchase === 'yes' ? ' · 会再购' : ''), -266, 418);
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '700 18px sans-serif';
      ctx.fillText('品鉴手记', 266, 418);
      ctx.restore();

      return {
        filename: 'tasting-polaroid-' + TJ.today() + '.png',
        dataUrl: canvas.toDataURL('image/png')
      };
    }

    drawBackground(ctx, w, h, dark, color);
    drawGlassCard(ctx, 48, 54, w - 96, h - 108, dark);

    // 顶部品牌标头
    ctx.fillStyle = accent;
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('TASTING NOTES · 品鉴手记', 96, 102);

    ctx.fillStyle = muted;
    ctx.font = '500 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(TJ.formatDateTime(rec.at).slice(0, 10), w - 96, 100);

    // 封面照片或彩色头块
    let photoImg = null;
    const recFirstPid = rec.photos && rec.photos[0];
    const firstPhotoId = recFirstPid || (prod && prod.coverPhotoId) || '';
    const useMagSticker = Boolean(!recFirstPid && prod && prod.coverPhotoId && prod.coverMode === 'sticker');
    if (firstPhotoId) {
      const dataUrl = await store.photoGet(firstPhotoId);
      if (dataUrl) photoImg = await loadImage(dataUrl);
    }

    const mediaX = 96;
    const mediaY = 152;
    const mediaW = w - 192;
    const mediaH = 296;
    ctx.save();
    roundRect(ctx, mediaX, mediaY, mediaW, mediaH, 26);
    ctx.clip();
    if (photoImg && !useMagSticker) {
      const imgRatio = photoImg.width / photoImg.height;
      const boxRatio = mediaW / mediaH;
      let sx = 0, sy = 0, sw = photoImg.width, sh = photoImg.height;
      if (imgRatio > boxRatio) {
        sw = photoImg.height * boxRatio;
        sx = (photoImg.width - sw) / 2;
      } else {
        sh = photoImg.width / boxRatio;
        sy = (photoImg.height - sh) / 2;
      }
      ctx.drawImage(photoImg, sx, sy, sw, sh, mediaX, mediaY, mediaW, mediaH);
    } else {
      const cg = ctx.createLinearGradient(mediaX, mediaY, mediaX + mediaW, mediaY + mediaH);
      cg.addColorStop(0, ct.stopA);
      cg.addColorStop(0.55, ct.base);
      cg.addColorStop(1, ct.stopB);
      ctx.fillStyle = cg;
      ctx.fillRect(mediaX, mediaY, mediaW, mediaH);
      ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.08)' : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(mediaX + mediaW - 90, mediaY + 60, 150, 0, Math.PI * 2);
      ctx.fill();
      if (photoImg && useMagSticker) {
        const fit = Math.min((mediaW * 0.78) / photoImg.width, (mediaH * 0.82) / photoImg.height);
        const dw = photoImg.width * fit;
        const dh = photoImg.height * fit;
        ctx.save();
        ctx.shadowColor = 'rgba(28, 20, 14, 0.28)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 10;
        ctx.drawImage(photoImg, mediaX + (mediaW - dw) / 2, mediaY + (mediaH - dh) / 2, dw, dh);
        ctx.restore();
      } else {
        ctx.fillStyle = ct.ink;
        ctx.font = '800 78px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String((prod && (prod.brand || prod.name)) || '品').slice(0, 1), mediaX + mediaW / 2, mediaY + mediaH / 2 - 12);
        ctx.font = '600 22px sans-serif';
        ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.78)' : 'rgba(255,255,255,0.88)';
        ctx.fillText(prod ? store.categoryName(prod.categoryId) : '品鉴', mediaX + mediaW / 2, mediaY + mediaH / 2 + 52);
      }
    }
    ctx.restore();

    // 产品标题 & 分数
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.font = '800 34px sans-serif';
    const titleLines = wrapCjk(ctx, store.productTitle(prod), w - 340, 2);
    titleLines.forEach(function (ln, idx) {
      ctx.fillText(ln, 96, 482 + idx * 44);
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '800 72px sans-serif';
    ctx.fillText(String(rec.score || '-'), w - 146, 472);
    ctx.fillStyle = muted;
    ctx.font = '600 24px sans-serif';
    ctx.fillText('/10', w - 96, 514);

    // 再购标签
    const repText = TJ.REPURCHASE[rec.repurchase] || '';
    let cursorY = 482 + titleLines.length * 44 + 14;
    if (repText) {
      ctx.textAlign = 'left';
      ctx.fillStyle = dark ? 'rgba(198,74,46,0.22)' : 'rgba(248,227,218,0.9)';
      roundRect(ctx, 96, cursorY, 108, 36, 18);
      ctx.fill();
      ctx.fillStyle = dark ? '#ffb89f' : '#a83c24';
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(repText, 150, cursorY + 18);
      cursorY += 54;
    }

    // 雷达图（若有）与感受
    const axes = prod ? ui.sensoryAxesFor(prod.categoryId) : [];
    const filledAxes = axes.filter(function (a) { return Number(rec.fields ? rec.fields[a.key] : 0) > 0; });
    const hasRadar = axes.length >= 3 && filledAxes.length >= 3;

    if (hasRadar) {
      const radarRadius = 74;
      const radarCy = cursorY + 108;
      drawRadar(ctx, w / 2, radarCy, radarRadius, axes, rec.fields || {}, color, dark);
      cursorY = radarCy + radarRadius + 40;
    }

    if (rec.feel) {
      const footerSafeY = h - 150;
      const availH = footerSafeY - cursorY;
      const maxFeelLines = availH >= 72 ? Math.min(hasRadar ? 2 : 5, Math.floor(availH / 34)) : 0;
      if (maxFeelLines > 0) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = dark ? '#dfd4c7' : '#3e362e';
        ctx.font = '500 23px sans-serif';
        wrapCjk(ctx, '“' + rec.feel + '”', w - 192, maxFeelLines).forEach(function (ln, idx) {
          ctx.fillText(ln, 96, cursorY + idx * 34);
        });
      }
    }

    // 页脚
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.12)' : 'rgba(132,118,98,0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, h - 134);
    ctx.lineTo(w - 96, h - 134);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = muted;
    ctx.font = '500 18px sans-serif';
    ctx.fillText('记下味道，也记下设计它的人在想什么', 96, h - 98);
    ctx.textAlign = 'right';
    ctx.font = '700 18px sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText('品鉴手记', w - 96, h - 98);

    return {
      filename: 'tasting-card-' + TJ.today() + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  async function renderMonthlyPoster(monthKey) {
    const month = monthKey || TJ.today().slice(0, 7);
    const list = store.records().filter(function (r) { return String(r.at || '').slice(0, 7) === month; });
    const scored = list.filter(function (r) { return Number(r.score) > 0; });
    const avg = scored.length ? (scored.reduce(function (s, r) { return s + Number(r.score); }, 0) / scored.length).toFixed(1) : '--';
    const repYes = list.filter(function (r) { return r.repurchase === 'yes'; }).length;
    const spend = store.purchases()
      .filter(function (p) { return String(p.at || '').slice(0, 7) === month; })
      .reduce(function (s, p) { return s + Number(p.totalPrice || 0); }, 0);

    const catCount = Object.create(null);
    list.forEach(function (r) {
      const cat = store.categoryName(store.categoryOfProduct(r.productId));
      catCount[cat] = (catCount[cat] || 0) + 1;
    });
    const topCats = Object.keys(catCount).sort(function (a, b) { return catCount[b] - catCount[a]; }).slice(0, 4);
    const topRecs = scored.slice().sort(function (a, b) { return Number(b.score) - Number(a.score); }).slice(0, 3);

    const dark = store.isDarkResolved();
    const ink = dark ? '#f4ede4' : '#221d18';
    const muted = dark ? '#a89c8e' : '#73685c';
    const accent = '#c64a2e';

    const w = 750;
    const h = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    drawBackground(ctx, w, h, dark, accent);
    drawGlassCard(ctx, 48, 54, w - 96, h - 108, dark);

    ctx.fillStyle = accent;
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('MONTHLY SUMMARY · 月度小结', 96, 108);

    ctx.fillStyle = ink;
    ctx.font = '800 56px sans-serif';
    ctx.fillText(month, 96, 148);

    // 四宫格指标
    const boxes = [
      ['品鉴次数', String(list.length)],
      ['平均评分', String(avg)],
      ['再购倾向', TJ.percent(repYes, list.length) + '%'],
      ['本月支出', spend > 0 ? '¥' + TJ.money(spend) : '—']
    ];
    const bw = (w - 216) / 2;
    boxes.forEach(function (pair, idx) {
      const bx = 96 + (idx % 2) * (bw + 24);
      const by = 248 + Math.floor(idx / 2) * 124;
      roundRect(ctx, bx, by, bw, 104, 22);
      ctx.fillStyle = dark ? 'rgba(255,244,232,0.06)' : 'rgba(255,255,255,0.62)';
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(255,238,220,0.12)' : 'rgba(132,118,98,0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = '800 38px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(pair[1], bx + 22, by + 20);
      ctx.fillStyle = muted;
      ctx.font = '600 18px sans-serif';
      ctx.fillText(pair[0], bx + 22, by + 68);
    });

    // 品类分布条
    let y = 532;
    ctx.fillStyle = ink;
    ctx.font = '700 24px sans-serif';
    ctx.fillText('品类分布', 96, y);
    y += 46;
    if (!topCats.length) {
      ctx.fillStyle = muted;
      ctx.font = '500 20px sans-serif';
      ctx.fillText('本月暂无记录', 96, y);
      y += 44;
    } else {
      topCats.forEach(function (name) {
        const cnt = catCount[name];
        const frac = list.length ? cnt / list.length : 0;
        ctx.fillStyle = dark ? '#ded2c4' : '#3d342b';
        ctx.font = '600 20px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(name, 96, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = muted;
        ctx.fillText(cnt + ' 次', w - 96, y);
        roundRect(ctx, 96, y + 30, w - 192, 12, 6);
        ctx.fillStyle = dark ? 'rgba(255,240,224,0.1)' : 'rgba(132,118,98,0.16)';
        ctx.fill();
        roundRect(ctx, 96, y + 30, Math.max(14, (w - 192) * frac), 12, 6);
        ctx.fillStyle = accent;
        ctx.fill();
        y += 62;
      });
    }

    // 高分 Top 3
    y += 18;
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '700 24px sans-serif';
    ctx.fillText('本月高分', 96, y);
    y += 44;
    if (!topRecs.length) {
      ctx.fillStyle = muted;
      ctx.font = '500 20px sans-serif';
      ctx.fillText('等待你的第一条高分记录', 96, y);
    } else {
      topRecs.forEach(function (rec, idx) {
        const title = store.productTitle(store.product(rec.productId));
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#efe6db' : '#2d261f';
        ctx.font = '600 22px sans-serif';
        ctx.fillText((idx + 1) + '. ' + wrapCjk(ctx, title, w - 320, 1)[0], 96, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = accent;
        ctx.font = '800 24px sans-serif';
        ctx.fillText(rec.score + ' / 10', w - 96, y);
        y += 46;
      });
    }

    // 页脚
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.12)' : 'rgba(132,118,98,0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, h - 134);
    ctx.lineTo(w - 96, h - 134);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = muted;
    ctx.font = '500 18px sans-serif';
    ctx.fillText('品鉴手记 · 本地离线生成', 96, h - 98);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '700 18px sans-serif';
    ctx.fillText(month, w - 96, h - 98);

    return {
      filename: 'tasting-month-' + month + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  TJ.poster = {
    renderRecordPoster: renderRecordPoster,
    renderMonthlyPoster: renderMonthlyPoster
  };
})(window.TJ);
