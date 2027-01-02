/* 品鉴手记 — 本地 Canvas 海报卡片生成（零外部依赖，兼容 Android WebView） */
window.TJ = window.TJ || {};

(function (TJ) {
  const store = TJ.store;
  const ui = TJ.ui;
  const SERIF = '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "STSong", "Georgia", serif';
  const PAPER_POSTER = {
    amber: { stops: ['#f8f2e8', '#f2e8d9', '#ebe0d0'], ink: '#221d18', muted: '#73685c', accent: '#c64a2e', card: 'rgba(255,253,248,0.94)', orb2: 'rgba(236,184,88,0.26)', orb3: 'rgba(114,160,180,0.20)' },
    matcha: { stops: ['#f3f7ee', '#ebf1e5', '#e4ece0'], ink: '#1b241e', muted: '#5f6f63', accent: '#3b6b4f', card: 'rgba(252,254,248,0.94)', orb2: 'rgba(144,192,152,0.30)', orb3: 'rgba(212,206,144,0.24)' },
    seasalt: { stops: ['#f1f6fa', '#e8f0f6', '#e0eaf2'], ink: '#18232d', muted: '#5a6d7e', accent: '#3b6480', card: 'rgba(250,253,255,0.94)', orb2: 'rgba(132,186,222,0.30)', orb3: 'rgba(164,174,212,0.22)' }
  };

  function currentPaperSpec() {
    const p = store.getPaper ? store.getPaper() : 'amber';
    return PAPER_POSTER[p] || PAPER_POSTER.amber;
  }

  function drawScoreSeal(ctx, cx, cy, label, dark) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.11);
    const w = String(label || '').length >= 3 ? 82 : 66;
    const h = 32;
    roundRect(ctx, -w / 2, -h / 2, w, h, 5);
    ctx.fillStyle = dark ? 'rgba(62, 28, 22, 0.88)' : 'rgba(255, 248, 242, 0.94)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = dark ? '#f07e66' : '#b83724';
    ctx.stroke();
    roundRect(ctx, -w / 2 + 3.5, -h / 2 + 3.5, w - 7, h - 7, 3);
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = dark ? 'rgba(240,126,102,0.45)' : 'rgba(184,55,36,0.38)';
    ctx.stroke();
    ctx.fillStyle = dark ? '#ffbeb0' : '#b83724';
    ctx.font = '700 17px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label || '极佳', 0, 1);
    ctx.restore();
  }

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
        const ch = chars[i];
        const test = line + ch;
        const isKinsoku = /^[。，、；：！？）》】」』”’,.!?;:)]$/.test(ch);
        if (!isKinsoku && ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = ch;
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

  const grainCache = { light: null, dark: null };

  // 离线生成 128×128 极淡印刷纸纹噪点（零外部图片依赖）
  function overlayPaperGrain(ctx, w, h, dark) {
    const key = dark ? 'dark' : 'light';
    if (!grainCache[key]) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const id = g.createImageData(128, 128);
        const d = id.data;
        let seed = dark ? 1337 : 4242;
        for (let i = 0; i < d.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const v = (seed >>> 24) & 255;
          d[i] = dark ? 245 : 62;
          d[i + 1] = dark ? 236 : 46;
          d[i + 2] = dark ? 224 : 32;
          d[i + 3] = v > 150 ? (dark ? 7 : 6) : 0;
        }
        g.putImageData(id, 0, 0);
        grainCache[key] = c;
      }
    }
    if (grainCache[key]) {
      ctx.save();
      const pat = ctx.createPattern(grainCache[key], 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  // 根据产品主色推导海报可读强调色（深色抬亮、浅色压沉，避免蓝瓶/抹茶配橙红角标跳戏）
  function posterAccentFor(hex, dark) {
    const ct = TJ.colorTheme(hex || '#C64A2E', '#C64A2E');
    return {
      fg: dark ? ct.stopA : ct.stopB,
      softBg: dark ? 'rgba(' + ct.rgb.r + ',' + ct.rgb.g + ',' + ct.rgb.b + ',0.28)' : 'rgba(' + ct.rgb.r + ',' + ct.rgb.g + ',' + ct.rgb.b + ',0.14)',
      softText: dark ? '#f5ede2' : ct.stopB
    };
  }

  function recordPlaqueText(rec, prod) {
    const f = rec && rec.fields ? rec.fields : {};
    const parts = [];
    if (f.brew) parts.push(f.brew);
    if (f.cookMethod) parts.push(f.cookMethod);
    if (f.dose && f.water) parts.push(f.dose + 'g/' + f.water + 'ml');
    if (f.temp) parts.push(f.temp + (/[℃度]/.test(String(f.temp)) ? '' : '℃'));
    if (f.time) parts.push(f.time);
    if (!parts.length && rec && rec.channel) parts.push(rec.channel);
    if (!parts.length && prod && prod.origin) parts.push(prod.origin);
    return parts.slice(0, 3).join(' · ');
  }

  function drawBackground(ctx, w, h, dark, accentHex) {
    // 借鉴 Gradient Archive 边缘柔化晕染构图：保持画布中心干净通透，四角渗入克制的低饱和氛围光
    const base = ctx.createLinearGradient(0, 0, 0, h);
    const paper = currentPaperSpec();
    if (dark) {
      base.addColorStop(0, '#171310');
      base.addColorStop(0.52, '#110e0b');
      base.addColorStop(1, '#16120e');
    } else {
      base.addColorStop(0, paper.stops[0]);
      base.addColorStop(0.52, paper.stops[1]);
      base.addColorStop(1, paper.stops[2]);
    }
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    const ac = TJ.colorTheme(accentHex || '#C64A2E', '#C64A2E').rgb;
    const g1 = ctx.createRadialGradient(w * 0.94, h * 0.04, 18, w * 0.94, h * 0.04, w * 0.62);
    g1.addColorStop(0, 'rgba(' + ac.r + ',' + ac.g + ',' + ac.b + ',' + (dark ? '0.36' : '0.30') + ')');
    g1.addColorStop(0.45, 'rgba(' + ac.r + ',' + ac.g + ',' + ac.b + ',' + (dark ? '0.12' : '0.10') + ')');
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.04, h * 0.14, 16, w * 0.04, h * 0.14, w * 0.56);
    g2.addColorStop(0, dark ? 'rgba(222,162,74,0.20)' : paper.orb2);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    const g3 = ctx.createRadialGradient(w * 0.06, h * 0.92, 16, w * 0.06, h * 0.92, w * 0.58);
    g3.addColorStop(0, dark ? 'rgba(92,148,176,0.22)' : paper.orb3);
    g3.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g3;
    ctx.fillRect(0, 0, w, h);

    const g4 = ctx.createRadialGradient(w * 0.92, h * 0.88, 16, w * 0.92, h * 0.88, w * 0.54);
    g4.addColorStop(0, 'rgba(' + ac.r + ',' + ac.g + ',' + ac.b + ',' + (dark ? '0.20' : '0.16') + ')');
    g4.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g4;
    ctx.fillRect(0, 0, w, h);

    overlayPaperGrain(ctx, w, h, dark);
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

  function resolveDark(opts) {
    if (opts && opts.theme === 'dark') return true;
    if (opts && opts.theme === 'light') return false;
    return store.isDarkResolved();
  }

  function buildProductSpecItems(prod, maxCount) {
    if (!prod) return [];
    const items = [];
    if (prod.spec) items.push(['规格', prod.spec]);
    if (prod.price !== null && prod.price !== undefined && prod.price !== '') {
      items.push(['参考价', TJ.formatPrice(prod.price, prod.currency, prod.priceUnit)]);
    }
    const pFields = store.fieldsFor(prod.categoryId, 'product') || [];
    pFields.filter(function (f) {
      if (!TJ.matchesFieldWhen(f, prod.fields || {}) || !prod.fields || !prod.fields[f.key]) return false;
      const val = String(prod.fields[f.key]).trim();
      if (prod.spec && val === String(prod.spec).trim() && TJ.cleanFieldLabel(f.label) === '形态') return false;
      return true;
    }).forEach(function (f) {
      if (items.length < (maxCount || 6)) {
        items.push([TJ.cleanFieldLabel(f.label), String(prod.fields[f.key])]);
      }
    });
    return items.slice(0, maxCount || 6);
  }

  function drawSpecAndNoteBlock(ctx, w, h, yStart, prod, feelText, hasRadar, ink, muted, dark) {
    let y = yStart;
    const footerLimit = h - 156;
    if (y > footerLimit - 56) return y;

    // 1. 分隔线 + 感受引文（若有）
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.12)' : 'rgba(132,118,98,0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, y);
    ctx.lineTo(w - 96, y);
    ctx.stroke();
    y += 20;

    if (feelText) {
      const availFeel = footerLimit - y;
      const maxFeelLines = availFeel >= 64 ? Math.min(hasRadar ? 2 : 3, Math.floor(availFeel / 35)) : 0;
      if (maxFeelLines > 0) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = dark ? '#e5d9cb' : '#3e362e';
        ctx.font = '500 22px ' + SERIF;
        const lines = wrapCjk(ctx, '“' + feelText + '”', w - 192, maxFeelLines);
        lines.forEach(function (ln, idx) {
          ctx.fillText(ln, 96, y + idx * 33);
        });
        y += lines.length * 33 + 18;
      }
    }

    // 2. 双列核心参数矩阵（彻底消灭留白，自动去重规格/形态）
    const specItems = buildProductSpecItems(prod, hasRadar ? 4 : 6);
    if (specItems.length && footerLimit - y >= 72) {
      const maxRows = Math.min(Math.ceil(specItems.length / 2), Math.floor((footerLimit - y) / 60));
      const drawItems = specItems.slice(0, maxRows * 2);
      if (drawItems.length) {
        const colW = (w - 192 - 24) / 2;
        drawItems.forEach(function (pair, idx) {
          const bx = 96 + (idx % 2) * (colW + 24);
          const by = y + Math.floor(idx / 2) * 58;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillStyle = muted;
          ctx.font = '600 16px sans-serif';
          ctx.fillText(pair[0], bx, by);
          ctx.fillStyle = ink;
          ctx.font = '600 20px sans-serif';
          ctx.fillText(wrapCjk(ctx, pair[1], colW, 1)[0] || '', bx, by + 23);
        });
        y += maxRows * 58 + 14;
      }
    }

    // 3. 配料表或简介/理念摘录（有空间才补齐）
    if (!prod || footerLimit - y < 56) return y;
    const ingList = TJ.parseIngredients(prod.ingredients || '').slice(0, 6);
    if (ingList.length && footerLimit - y >= 68) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = muted;
      ctx.font = '600 16px sans-serif';
      ctx.fillText('配料表', 96, y);
      y += 28;
      let tx = 96;
      ctx.font = '500 16px sans-serif';
      ingList.forEach(function (ing) {
        const label = wrapCjk(ctx, ing, 210, 1)[0];
        const tw = ctx.measureText(label).width + 22;
        if (tx + tw > w - 96) {
          tx = 96;
          y += 38;
        }
        if (y + 30 > footerLimit) return;
        roundRect(ctx, tx, y, tw, 30, 8);
        ctx.fillStyle = dark ? 'rgba(255,244,232,0.08)' : 'rgba(132,118,98,0.1)';
        ctx.fill();
        ctx.fillStyle = dark ? '#dfd3c5' : '#4a4037';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tx + 11, y + 15);
        tx += tw + 8;
      });
      y += 40;
    } else if ((prod.intent || prod.description) && footerLimit - y >= 50) {
      const noteText = prod.intent || prod.description;
      const maxNoteLines = Math.min(2, Math.floor((footerLimit - y) / 30));
      if (maxNoteLines > 0) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = dark ? '#cbbfb2' : '#574d42';
        ctx.font = '500 19px sans-serif';
        const lines = wrapCjk(ctx, noteText, w - 192, maxNoteLines);
        lines.forEach(function (ln, idx) {
          ctx.fillText(ln, 96, y + idx * 30);
        });
        y += lines.length * 30 + 6;
      }
    }
    return y;
  }

  function drawUnifiedFooter(ctx, w, h, muted, accent, dark, rightText) {
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.18)' : 'rgba(132,118,98,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, h - 130);
    ctx.lineTo(w - 96, h - 130);
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = muted;
    ctx.font = '500 17px sans-serif';
    ctx.fillText('记下味道，也记下设计它的人在想什么', 96, h - 94);
    ctx.textAlign = 'right';
    ctx.font = '700 17px ' + SERIF;
    ctx.fillStyle = accent;
    ctx.fillText(rightText || '品鉴手记', w - 96, h - 94);
  }

  async function renderRecordPoster(recordId, style, opts) {
    const mode = style === 'polaroid' ? 'polaroid' : 'magazine';
    const rec = store.record(recordId);
    if (!rec) return null;
    const prod = store.product(rec.productId);
    const dark = resolveDark(opts);
    const color = store.productColor(prod);
    const pa = posterAccentFor(color, dark);
    const paper = currentPaperSpec();
    const ink = dark ? '#f4ede4' : paper.ink;
    const muted = dark ? '#a89c8e' : paper.muted;
    const accent = dark ? pa.fg : (paper.accent || pa.fg);
    const plaque = recordPlaqueText(rec, prod);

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

      // 拍立得下留白：衬线标题 + 大评分 + 高分印章 + 一句感受 + 日期印章
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = '700 32px ' + SERIF;
      wrapCjk(ctx, store.productTitle(prod), 380, 2).forEach(function (ln, idx) {
        ctx.fillText(ln, -266, 158 + idx * 42);
      });
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '700 64px ' + SERIF;
      ctx.fillText(String(rec.score || '-'), 224, 150);
      ctx.fillStyle = muted;
      ctx.font = '600 22px sans-serif';
      ctx.fillText('/10', 266, 188);
      if (Number(rec.score) >= 9) {
        drawScoreSeal(ctx, 228, 240, '极佳', dark);
      }

      if (rec.feel) {
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#dfd4c7' : '#4a4138';
        ctx.font = '500 23px ' + SERIF;
        wrapCjk(ctx, rec.feel, 440, 3).forEach(function (ln, idx) {
          ctx.fillText(ln, -266, 260 + idx * 36);
        });
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = muted;
      ctx.font = '600 18px sans-serif';
      ctx.fillText(TJ.formatDateTime(rec.at).slice(0, 10) + (rec.repurchase === 'yes' ? ' · 会再购' : ''), -266, 418);
      if (plaque) {
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? 'rgba(255,244,232,0.56)' : 'rgba(84,72,60,0.72)';
        ctx.font = '500 15px sans-serif';
        ctx.fillText(wrapCjk(ctx, plaque, 380, 1)[0] || '', -266, 390);
      }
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
    // 统一杂志卡片装帧角标刻度（与 PK 对比海报同系）
    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(255,232,208,0.26)' : 'rgba(132,118,98,0.32)';
    ctx.lineWidth = 1.5;
    [[74, 80, 1, 1], [w - 74, 80, -1, 1], [74, h - 80, 1, -1], [w - 74, h - 80, -1, -1]].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + c[3] * 14);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + c[2] * 14, c[1]);
      ctx.stroke();
    });
    ctx.restore();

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

    // 产品标题 & 分数（统一编辑部衬线体系）
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.font = '700 34px ' + SERIF;
    const titleLines = wrapCjk(ctx, store.productTitle(prod), w - 340, 2);
    titleLines.forEach(function (ln, idx) {
      ctx.fillText(ln, 96, 482 + idx * 44);
    });

    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '700 72px ' + SERIF;
    ctx.fillText(String(rec.score || '-'), w - 146, 470);
    ctx.fillStyle = muted;
    ctx.font = '600 24px sans-serif';
    ctx.fillText('/10', w - 96, 514);
    if (Number(rec.score) >= 9) {
      drawScoreSeal(ctx, w - 134, 570, '极佳', dark);
    }

    // 再购标签
    const repText = TJ.REPURCHASE[rec.repurchase] || '';
    let cursorY = 482 + titleLines.length * 44 + 14;
    if (repText) {
      ctx.textAlign = 'left';
      ctx.fillStyle = pa.softBg;
      roundRect(ctx, 96, cursorY, 108, 36, 18);
      ctx.fill();
      ctx.fillStyle = pa.softText;
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(repText, 150, cursorY + 18);
      if (plaque) {
        ctx.textAlign = 'left';
        ctx.fillStyle = muted;
        ctx.font = '600 17px sans-serif';
        ctx.fillText(wrapCjk(ctx, plaque, w - 320, 1)[0] || '', 220, cursorY + 18);
      }
      cursorY += 54;
    } else if (plaque) {
      ctx.textAlign = 'left';
      ctx.fillStyle = muted;
      ctx.font = '600 17px sans-serif';
      ctx.fillText(wrapCjk(ctx, plaque, w - 192, 1)[0] || '', 96, cursorY + 10);
      cursorY += 34;
    }

    // 雷达图（若有）与感受
    const axes = prod ? ui.sensoryAxesFor(prod.categoryId) : [];
    const filledAxes = axes.filter(function (a) { return Number(rec.fields ? rec.fields[a.key] : 0) > 0; });
    const hasRadar = axes.length >= 3 && filledAxes.length >= 3;

    if (hasRadar) {
      const radarRadius = 72;
      const radarCy = cursorY + 104;
      drawRadar(ctx, w / 2, radarCy, radarRadius, axes, rec.fields || {}, color, dark);
      cursorY = radarCy + radarRadius + 30;
    }

    drawSpecAndNoteBlock(ctx, w, h, cursorY, prod, rec.feel || '', hasRadar, ink, muted, dark);
    drawUnifiedFooter(ctx, w, h, muted, accent, dark, '品鉴手记 · ' + TJ.formatDateTime(rec.at).slice(0, 10));

    return {
      filename: 'tasting-card-' + TJ.today() + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  async function renderMonthlyPoster(monthKey, opts) {
    const month = monthKey || TJ.today().slice(0, 7);
    const list = store.records().filter(function (r) { return String(r.at || '').slice(0, 7) === month; });
    const scored = list.filter(function (r) { return Number(r.score) > 0; });
    const avg = scored.length ? (scored.reduce(function (s, r) { return s + Number(r.score); }, 0) / scored.length).toFixed(1) : '--';
    const repYes = list.filter(function (r) { return r.repurchase === 'yes'; }).length;
    const monthPurchases = store.purchases().filter(function (p) { return String(p.at || '').slice(0, 7) === month; });
    let spend = 0;
    let foreignSpendCount = 0;
    monthPurchases.forEach(function (p) {
      const amt = Number(p.totalPrice || 0);
      if (!Number.isFinite(amt) || amt <= 0) return;
      const prod = store.product(p.productId);
      const cur = String(p.currency || (prod && prod.currency) || 'CNY').toUpperCase();
      if (cur === 'CNY') spend += amt;
      else foreignSpendCount += 1;
    });

    const catCount = Object.create(null);
    const catIdCount = Object.create(null);
    list.forEach(function (r) {
      const cid = store.categoryOfProduct(r.productId);
      if (cid) catIdCount[cid] = (catIdCount[cid] || 0) + 1;
      const cat = store.categoryName(cid);
      catCount[cat] = (catCount[cat] || 0) + 1;
    });
    const topCatId = Object.keys(catIdCount).sort(function (a, b) { return catIdCount[b] - catIdCount[a]; })[0] || '';
    const topCats = Object.keys(catCount).sort(function (a, b) { return catCount[b] - catCount[a]; }).slice(0, 4);
    const seenProd = Object.create(null);
    const topRecs = scored.slice().sort(function (a, b) { return Number(b.score) - Number(a.score); }).filter(function (r) {
      const k = r.productId || r.id;
      if (seenProd[k]) return false;
      seenProd[k] = true;
      return true;
    }).slice(0, 3);

    const dark = resolveDark(opts);
    const baseHueHex = topCatId ? store.categoryColor(topCatId) : '#9E3E2E';
    const pa = posterAccentFor(baseHueHex, dark);
    const paper = currentPaperSpec();
    const ink = dark ? '#f4ede4' : paper.ink;
    const muted = dark ? '#a89c8e' : paper.muted;
    const accent = dark ? pa.fg : (paper.accent || pa.fg);
    const monthTagCount = Object.create(null);
    list.forEach(function (r) {
      const p = store.product(r.productId);
      if (p && Array.isArray(p.tags)) {
        p.tags.forEach(function (t) { monthTagCount[t] = (monthTagCount[t] || 0) + 1; });
      }
    });
    const monthTopTags = Object.keys(monthTagCount).sort(function (a, b) { return monthTagCount[b] - monthTagCount[a]; }).slice(0, 5);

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
    ctx.font = '700 54px ' + SERIF;
    ctx.fillText(month, 96, 148);
    if (Number(avg) >= 9) {
      drawScoreSeal(ctx, w - 132, 168, '典藏', dark);
    }

    // 四宫格指标
    const boxes = [
      ['品鉴次数', String(list.length)],
      ['平均评分', String(avg)],
      ['再购倾向', TJ.percent(repYes, list.length) + '%'],
      ['本月支出', spend > 0 ? '¥' + TJ.money(spend) + (foreignSpendCount ? '+' : '') : (foreignSpendCount ? foreignSpendCount + '笔外币' : '—')]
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
    ctx.fillText('本月榜单', 96, y);
    y += 44;
    if (!topRecs.length) {
      ctx.fillStyle = muted;
      ctx.font = '500 20px sans-serif';
      ctx.fillText('等待你的第一条评分记录', 96, y);
      y += 46;
    } else {
      topRecs.forEach(function (rec, idx) {
        const title = store.productTitle(store.product(rec.productId));
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#efe6db' : '#2d261f';
        ctx.font = '600 22px sans-serif';
        ctx.fillText((idx + 1) + '. ' + wrapCjk(ctx, title, w - 320, 1)[0], 96, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = accent;
        ctx.font = '700 25px ' + SERIF;
        ctx.fillText(rec.score + ' / 10', w - 96, y - 2);
        y += 46;
      });
    }

    if (monthTopTags.length && y < h - 220) {
      y += 22;
      ctx.textAlign = 'left';
      ctx.fillStyle = ink;
      ctx.font = '700 24px sans-serif';
      ctx.fillText('高频风味词', 96, y);
      y += 44;
      let tx = 96;
      ctx.font = '600 18px sans-serif';
      monthTopTags.forEach(function (tag) {
        const label = '#' + tag + ' ' + monthTagCount[tag];
        const tw = ctx.measureText(label).width + 26;
        if (tx + tw > w - 96) {
          tx = 96;
          y += 44;
        }
        if (y > h - 180) return;
        roundRect(ctx, tx, y, tw, 34, 17);
        ctx.fillStyle = dark ? 'rgba(255,240,224,0.1)' : 'rgba(132,118,98,0.1)';
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tx + 13, y + 17);
        ctx.textBaseline = 'top';
        tx += tw + 10;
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

  // 年度手账长图（900×1420）：总次数、均分、再购率、月度柱图、Top 3 与偏好标签
  async function renderYearPoster(year, opts) {
    const y = String(year || TJ.today().slice(0, 4));
    const dark = resolveDark(opts);
    const w = 900;
    const h = 1420;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const all = store.records().filter(function (r) { return String(r.at || '').slice(0, 4) === y; });
    const scored = all.filter(function (r) { return Number(r.score) > 0; });
    const avg = scored.length
      ? (scored.reduce(function (s, r) { return s + Number(r.score); }, 0) / scored.length).toFixed(1)
      : '--';
    const repCount = all.filter(function (r) { return r.repurchase === 'yes'; }).length;
    const repPct = all.length ? Math.round((repCount / all.length) * 100) + '%' : '--';
    const prodIds = TJ.unique(all.map(function (r) { return r.productId; }).filter(Boolean));
    const monthCounts = new Array(12).fill(0);
    const tagCount = Object.create(null);
    const catIdCount = Object.create(null);
    all.forEach(function (r) {
      const m = Number(String(r.at || '').slice(5, 7));
      if (m >= 1 && m <= 12) monthCounts[m - 1] += 1;
      const p = store.product(r.productId);
      if (p && p.categoryId) catIdCount[p.categoryId] = (catIdCount[p.categoryId] || 0) + 1;
      if (p && Array.isArray(p.tags)) {
        p.tags.forEach(function (t) { tagCount[t] = (tagCount[t] || 0) + 1; });
      }
    });
    const topCatId = Object.keys(catIdCount).sort(function (a, b) { return catIdCount[b] - catIdCount[a]; })[0] || '';
    const topTags = Object.keys(tagCount).sort(function (a, b) { return tagCount[b] - tagCount[a]; }).slice(0, 6);
    const seenProd = Object.create(null);
    const topRecs = scored.slice().sort(function (a, b) { return Number(b.score) - Number(a.score); }).filter(function (r) {
      const k = r.productId || r.id;
      if (seenProd[k]) return false;
      seenProd[k] = true;
      return true;
    }).slice(0, 3);

    const pa = posterAccentFor(topCatId ? store.categoryColor(topCatId) : '#9E3E2E', dark);
    const paperY = currentPaperSpec();
    const accent = dark ? pa.fg : (paperY.accent || pa.fg);
    const ink = dark ? '#f4ede2' : (paperY.ink || '#241d17');
    const muted = dark ? '#a69888' : (paperY.muted || '#7a6f62');

    drawBackground(ctx, w, h, dark, accent);
    ctx.save();
    roundRect(ctx, 48, 48, w - 96, h - 96, 36);
    ctx.fillStyle = dark ? 'rgba(34,28,23,0.9)' : 'rgba(255,253,248,0.92)';
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.16)' : 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.font = '800 20px sans-serif';
    ctx.fillText('ANNUAL TASTING REPORT', 96, 98);
    ctx.fillStyle = ink;
    ctx.font = '700 50px ' + SERIF;
    ctx.fillText(y + ' 年度食饮手账', 96, 132);
    if (Number(avg) >= 9) {
      drawScoreSeal(ctx, w - 136, 152, '典藏', dark);
    }
    ctx.fillStyle = muted;
    ctx.font = '500 22px sans-serif';
    ctx.fillText('这一年尝过的每一口，都有迹可循。', 96, 200);

    // 4 格统计卡
    const boxW = (w - 192 - 36) / 4;
    const stats = [
      [String(all.length), '品鉴次数'],
      [String(prodIds.length), '尝鲜款数'],
      [String(avg), '年度均分'],
      [repPct, '会再购率']
    ];
    stats.forEach(function (pair, i) {
      const bx = 96 + i * (boxW + 12);
      ctx.fillStyle = dark ? 'rgba(255,238,220,0.06)' : 'rgba(244,236,225,0.75)';
      roundRect(ctx, bx, 266, boxW, 132, 20);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = accent;
      ctx.font = '800 42px sans-serif';
      ctx.fillText(pair[0], bx + boxW / 2, 296);
      ctx.fillStyle = muted;
      ctx.font = '600 18px sans-serif';
      ctx.fillText(pair[1], bx + boxW / 2, 354);
    });

    // 12 月柱状曲线
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '800 24px sans-serif';
    ctx.fillText('月度节奏', 96, 444);
    const maxM = Math.max.apply(null, monthCounts.concat([1]));
    const barGap = 14;
    const barW = (w - 192 - barGap * 11) / 12;
    const baseLineY = 636;
    for (let m = 0; m < 12; m += 1) {
      const x = 96 + m * (barW + barGap);
      const bh = Math.max(10, Math.round((monthCounts[m] / maxM) * 124));
      ctx.fillStyle = monthCounts[m] > 0 ? accent : (dark ? 'rgba(255,238,220,0.1)' : 'rgba(132,118,98,0.16)');
      roundRect(ctx, x, baseLineY - bh, barW, bh, 8);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = muted;
      ctx.font = '600 16px sans-serif';
      ctx.fillText((m + 1) + '月', x + barW / 2, baseLineY + 14);
    }

    // 年度 Top 3
    let cy = 716;
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '800 24px sans-serif';
    ctx.fillText('年度高分 Top 3', 96, cy);
    cy += 48;
    if (!topRecs.length) {
      ctx.fillStyle = muted;
      ctx.font = '500 21px sans-serif';
      ctx.fillText('这一年还没有打分记录，快去记下第一口吧。', 96, cy);
      cy += 52;
    } else {
      topRecs.forEach(function (rec, idx) {
        const p = store.product(rec.productId);
        ctx.fillStyle = dark ? 'rgba(255,238,220,0.06)' : 'rgba(244,236,225,0.7)';
        roundRect(ctx, 96, cy, w - 192, 92, 20);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.font = '800 26px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('0' + (idx + 1), 124, cy + 30);
        ctx.fillStyle = ink;
        ctx.font = '700 24px sans-serif';
        const title = wrapCjk(ctx, store.productTitle(p), w - 410, 1)[0] || '未知产品';
        ctx.fillText(title, 182, cy + 30);
        ctx.textAlign = 'right';
        ctx.fillStyle = accent;
        ctx.font = '800 30px sans-serif';
        ctx.fillText(rec.score + ' 分', w - 124, cy + 28);
        cy += 110;
      });
    }

    // 年度偏爱标签
    cy += 22;
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '800 24px sans-serif';
    ctx.fillText('高频风味词', 96, cy);
    cy += 48;
    if (topTags.length) {
      let tx = 96;
      topTags.forEach(function (tag) {
        const label = '#' + tag + ' ' + tagCount[tag];
        ctx.font = '700 20px sans-serif';
        const tw = ctx.measureText(label).width + 32;
        if (tx + tw > w - 96) { tx = 96; cy += 52; }
        ctx.fillStyle = pa.softBg;
        roundRect(ctx, tx, cy, tw, 40, 20);
        ctx.fill();
        ctx.fillStyle = pa.softText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, tx + tw / 2, cy + 20);
        ctx.textBaseline = 'top';
        tx += tw + 12;
      });
    }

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
    ctx.fillText(y + ' YEARBOOK', w - 96, h - 98);

    return {
      filename: 'tasting-year-' + y + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  // 双款 PK 对比海报（900×1240，同步杂志衬线/纸张色系/朱砂印章/票据虚线）
  async function renderComparePoster(idA, idB, opts) {
    const a = store.product(idA);
    const b = store.product(idB);
    if (!a || !b) return null;
    const dark = resolveDark(opts);
    const paper = currentPaperSpec();
    const w = 900;
    const h = 1240;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const stats = store.recordStatsMap();
    const sa = stats[a.id] || { count: 0, avg: null, repurchaseYes: 0 };
    const sb = stats[b.id] || { count: 0, avg: null, repurchaseYes: 0 };
    const winA = sa.avg !== null && (sb.avg === null || Number(sa.avg) > Number(sb.avg));
    const winB = sb.avg !== null && (sa.avg === null || Number(sb.avg) > Number(sa.avg));
    const leadColor = winB ? store.productColor(b) : store.productColor(a);
    const accent = dark ? posterAccentFor(leadColor, true).fg : (paper.accent || posterAccentFor(leadColor, false).fg);
    const ink = dark ? '#f4ede2' : (paper.ink || '#241d17');
    const muted = dark ? '#a69888' : (paper.muted || '#7a6f62');

    drawBackground(ctx, w, h, dark, accent);
    ctx.save();
    roundRect(ctx, 48, 48, w - 96, h - 96, 36);
    ctx.fillStyle = dark ? 'rgba(34,28,23,0.92)' : (paper.card || 'rgba(255,253,248,0.95)');
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.14)' : 'rgba(132,118,98,0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 编辑部装帧角标刻度（收藏卡细节）
    const tick = 16;
    const tCol = dark ? 'rgba(255,232,208,0.28)' : 'rgba(132,118,98,0.34)';
    ctx.strokeStyle = tCol;
    ctx.lineWidth = 1.6;
    [[74, 74, 1, 1], [w - 74, 74, -1, 1], [74, h - 74, 1, -1], [w - 74, h - 74, -1, -1]].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + c[3] * tick);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + c[2] * tick, c[1]);
      ctx.stroke();
    });
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent;
    ctx.font = '800 18px sans-serif';
    ctx.fillText('TASTING VS DUEL', w / 2, 92);
    ctx.fillStyle = ink;
    ctx.font = '700 48px ' + SERIF;
    ctx.fillText('横向风味对决', w / 2, 124);

    const colW = (w - 192 - 36) / 2;
    async function drawCol(prod, stat, isWin, x) {
      const ct = TJ.colorTheme(store.productColor(prod), '#8A5A3C');
      ctx.save();
      roundRect(ctx, x, 214, colW, 332, 26);
      const cg = ctx.createLinearGradient(x, 214, x + colW, 546);
      cg.addColorStop(0, ct.stopA);
      cg.addColorStop(0.55, ct.base);
      cg.addColorStop(1, ct.stopB);
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = isWin ? accent : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = isWin ? 4 : 1.5;
      ctx.stroke();
      ctx.restore();
      let drawn = false;
      if (prod.coverPhotoId) {
        const durl = await store.photoGet(prod.coverPhotoId);
        if (durl) {
          const img = await loadImage(durl);
          if (img) {
            const fit = Math.min((colW - 44) / img.width, 190 / img.height);
            const dw = img.width * fit;
            const dh = img.height * fit;
            ctx.save();
            ctx.shadowColor = 'rgba(24,18,12,0.34)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 9;
            ctx.drawImage(img, x + (colW - dw) / 2, 238 + (190 - dh) / 2, dw, dh);
            ctx.restore();
            drawn = true;
          }
        }
      }
      if (!drawn) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        roundRect(ctx, x + colW / 2 - 58, 250, 116, 148, 20);
        ctx.fill();
        ctx.fillStyle = ct.ink;
        ctx.font = '700 58px ' + SERIF;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(prod.brand || prod.name || '品').slice(0, 1), x + colW / 2, 326);
        ctx.textBaseline = 'top';
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = ct.ink;
      ctx.font = '700 46px ' + SERIF;
      ctx.fillText(stat.avg ? stat.avg + ' 分' : '未评分', x + colW / 2, 442);
      ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.82)' : 'rgba(255,255,255,0.88)';
      ctx.font = '700 17px sans-serif';
      ctx.fillText(isWin ? '本场胜出' : (stat.count + ' 次记录'), x + colW / 2, 504);

      if (isWin) drawScoreSeal(ctx, x + colW - 50, 250, '胜出', dark);

      ctx.fillStyle = ink;
      ctx.font = '700 26px ' + SERIF;
      wrapCjk(ctx, store.productTitle(prod), colW - 12, 2).forEach(function (ln, idx) {
        ctx.fillText(ln, x + colW / 2, 566 + idx * 32);
      });
      const pTags = Array.isArray(prod.tags) ? prod.tags.slice(0, 3) : [];
      if (pTags.length) {
        ctx.font = '600 13px sans-serif';
        const tagWidths = pTags.map(function (t) { return Math.min(92, ctx.measureText(t).width + 18); });
        const totalTw = tagWidths.reduce(function (s, v) { return s + v; }, 0) + (pTags.length - 1) * 8;
        let tx = x + (colW - totalTw) / 2;
        const ty = 634;
        pTags.forEach(function (t, ti) {
          const tw = tagWidths[ti];
          roundRect(ctx, tx, ty, tw, 24, 12);
          ctx.fillStyle = dark ? 'rgba(255,238,220,0.10)' : 'rgba(132,118,98,0.10)';
          ctx.fill();
          ctx.fillStyle = muted;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(t.slice(0, 5), tx + tw / 2, ty + 12.5);
          tx += tw + 8;
        });
        ctx.textBaseline = 'top';
      }
    }

    await drawCol(a, sa, winA, 96);
    await drawCol(b, sb, winB, 96 + colW + 36);

    ctx.fillStyle = dark ? '#322820' : '#f2e8da';
    ctx.beginPath();
    ctx.arc(w / 2, 380, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.22)' : 'rgba(132,118,98,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '700 20px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', w / 2, 381);
    ctx.textBaseline = 'top';

    const rows = [
      ['产地', a.origin || '—', b.origin || '—'],
      ['包装', a.packaging || '—', b.packaging || '—'],
      ['参考价', TJ.formatPrice(a.price, a.currency, a.priceUnit), TJ.formatPrice(b.price, b.currency, b.priceUnit)],
      ['品鉴次数', sa.count + ' 次', sb.count + ' 次'],
      ['再购率', sa.count ? TJ.percent(sa.repurchaseYes, sa.count) + '%' : '—', sb.count ? TJ.percent(sb.repurchaseYes, sb.count) + '%' : '—']
    ];
    let ry = 678;
    const ingA = TJ.parseIngredients ? TJ.parseIngredients(a.ingredients) : [];
    const ingB = TJ.parseIngredients ? TJ.parseIngredients(b.ingredients) : [];
    if (ingA.length && ingB.length) {
      const setB = Object.create(null);
      ingB.forEach(function (it) { setB[it.toLowerCase()] = true; });
      const commonCount = ingA.filter(function (it) { return setB[it.toLowerCase()]; }).length;
      const summary = '配料对照：' + ingA.length + ' 项 vs ' + ingB.length + ' 项 · 共同 ' + commonCount + ' 项';
      roundRect(ctx, 96, ry - 2, w - 192, 34, 17);
      ctx.fillStyle = dark ? 'rgba(255,238,220,0.08)' : 'rgba(132,118,98,0.09)';
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.font = '600 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(summary, w / 2, ry + 15);
      ctx.textBaseline = 'top';
      ry += 44;
    }
    const rowStep = (ingA.length && ingB.length) ? 80 : 90;
    rows.forEach(function (row) {
      ctx.strokeStyle = dark ? 'rgba(255,238,220,0.1)' : 'rgba(132,118,98,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(96, ry);
      ctx.lineTo(w - 96, ry);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = '600 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(row[0], w / 2, ry + 16);
      ctx.fillStyle = ink;
      ctx.font = '700 23px ' + SERIF;
      ctx.textAlign = 'left';
      ctx.fillText(wrapCjk(ctx, row[1], 240, 1)[0] || '—', 96, ry + 44);
      ctx.textAlign = 'right';
      ctx.fillText(wrapCjk(ctx, row[2], 240, 1)[0] || '—', w - 96, ry + 44);
      ry += rowStep;
    });

    // 票据虚线底栏
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = dark ? 'rgba(255,238,220,0.18)' : 'rgba(132,118,98,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(96, h - 122);
    ctx.lineTo(w - 96, h - 122);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = muted;
    ctx.font = '500 18px sans-serif';
    ctx.fillText('品鉴手记 · 本地离线生成', 96, h - 82);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.font = '700 18px ' + SERIF;
    ctx.fillText(TJ.today(), w - 96, h - 82);

    return {
      filename: 'tasting-pk-' + TJ.today() + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  async function renderProductPoster(productId, opts) {
    const mode = opts && opts.style === 'polaroid' ? 'polaroid' : 'magazine';
    const prod = store.product(productId);
    if (!prod) return null;
    const dark = resolveDark(opts);
    const color = store.productColor(prod);
    const pa = posterAccentFor(color, dark);
    const paper = currentPaperSpec();
    const ink = dark ? '#f4ede4' : paper.ink;
    const muted = dark ? '#a89c8e' : paper.muted;
    const accent = dark ? pa.fg : (paper.accent || pa.fg);
    const ct = TJ.colorTheme(color, '#8A5A3C');
    const own = store.recordsOf(productId);
    const latestRec = own.length ? own[0] : null;
    const avg = store.averageScore(productId);

    const w = 750;
    const h = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let photoImg = null;
    const isSticker = Boolean(prod.coverPhotoId && prod.coverMode === 'sticker');
    if (prod.coverPhotoId) {
      const dataUrl = await store.photoGet(prod.coverPhotoId);
      if (dataUrl) photoImg = await loadImage(dataUrl);
    }

    if (mode === 'polaroid') {
      drawBackground(ctx, w, h, dark, color);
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
      ctx.save();
      roundRect(ctx, px, py, pw, ph, 6);
      ctx.clip();
      if (photoImg && !isSticker) {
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
        if (photoImg && isSticker) {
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
          ctx.fillText(String(prod.brand || prod.name || '品').slice(0, 1), 0, py + ph / 2 - 16);
          ctx.font = '600 26px sans-serif';
          ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.78)' : 'rgba(255,255,255,0.9)';
          ctx.fillText(store.categoryName(prod.categoryId), 0, py + ph / 2 + 86);
        }
      }
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = '700 32px ' + SERIF;
      wrapCjk(ctx, store.productTitle(prod), 380, 2).forEach(function (ln, idx) {
        ctx.fillText(ln, -266, 158 + idx * 42);
      });
      if (avg) {
        ctx.textAlign = 'right';
        ctx.fillStyle = accent;
        ctx.font = '700 62px ' + SERIF;
        ctx.fillText(String(avg), 224, 150);
        ctx.fillStyle = muted;
        ctx.font = '600 22px sans-serif';
        ctx.fillText('/10', 266, 188);
        if (Number(avg) >= 9) drawScoreSeal(ctx, 224, 240, '典藏', dark);
      } else {
        drawScoreSeal(ctx, 218, 184, '待品鉴', dark);
      }

      const noteBody = (latestRec && latestRec.feel) || prod.intent || prod.description || '';
      if (noteBody) {
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#dfd4c7' : '#4a4138';
        ctx.font = '500 22px ' + SERIF;
        wrapCjk(ctx, noteBody, 440, 3).forEach(function (ln, idx) {
          ctx.fillText(ln, -266, 258 + idx * 34);
        });
      }
      const pMeta = [prod.origin, prod.spec, prod.price !== null && prod.price !== undefined && prod.price !== '' ? TJ.formatPrice(prod.price, prod.currency, prod.priceUnit) : ''].filter(Boolean).join(' · ');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = muted;
      ctx.font = '600 17px sans-serif';
      ctx.fillText(wrapCjk(ctx, pMeta || store.categoryPath(prod.categoryId), 400, 1)[0] || '', -266, 418);
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '700 18px sans-serif';
      ctx.fillText('品鉴手记', 266, 418);
      ctx.restore();

      return {
        filename: 'tasting-product-polaroid-' + TJ.today() + '.png',
        dataUrl: canvas.toDataURL('image/png')
      };
    }

    drawBackground(ctx, w, h, dark, color);
    drawGlassCard(ctx, 48, 54, w - 96, h - 108, dark);

    ctx.save();
    ctx.strokeStyle = dark ? 'rgba(255,232,208,0.26)' : 'rgba(132,118,98,0.32)';
    ctx.lineWidth = 1.5;
    [[74, 80, 1, 1], [w - 74, 80, -1, 1], [74, h - 80, 1, -1], [w - 74, h - 80, -1, -1]].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + c[3] * 14);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + c[2] * 14, c[1]);
      ctx.stroke();
    });
    ctx.restore();

    ctx.fillStyle = accent;
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('ARCHIVE CARD · 产品档案', 96, 102);

    ctx.fillStyle = muted;
    ctx.font = '600 19px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(store.categoryPath(prod.categoryId), w - 96, 100);

    const mediaX = 96;
    const mediaY = 152;
    const mediaW = w - 192;
    const mediaH = 296;
    ctx.save();
    roundRect(ctx, mediaX, mediaY, mediaW, mediaH, 26);
    ctx.clip();
    if (photoImg && !isSticker) {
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
      if (photoImg && isSticker) {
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
        ctx.font = '800 84px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(prod.brand || prod.name || '品').slice(0, 1), mediaX + mediaW / 2, mediaY + mediaH / 2 - 12);
        ctx.font = '600 22px sans-serif';
        ctx.fillStyle = ct.isLight ? 'rgba(36,29,23,0.78)' : 'rgba(255,255,255,0.9)';
        ctx.fillText(store.categoryName(prod.categoryId), mediaX + mediaW / 2, mediaY + mediaH / 2 + 64);
      }
    }
    ctx.restore();

    const titleY = 482;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.font = '700 34px ' + SERIF;
    const titleLines = wrapCjk(ctx, store.productTitle(prod), w - 340, 2);
    titleLines.forEach(function (ln, idx) {
      ctx.fillText(ln, 96, titleY + idx * 44);
    });
    if (avg) {
      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = '700 72px ' + SERIF;
      ctx.fillText(String(avg), w - 146, 470);
      ctx.fillStyle = muted;
      ctx.font = '600 24px sans-serif';
      ctx.fillText('/10', w - 96, 514);
      ctx.fillStyle = muted;
      ctx.font = '500 16px sans-serif';
      ctx.fillText(own.length + ' 次品鉴', w - 96, 548);
      if (Number(avg) >= 9) drawScoreSeal(ctx, w - 134, 588, '典藏', dark);
    } else {
      drawScoreSeal(ctx, w - 138, titleY + 30, '待品鉴', dark);
    }

    let cursorY = titleY + titleLines.length * 44 + 14;
    const repText = latestRec ? (TJ.REPURCHASE[latestRec.repurchase] || '') : '';
    const subMeta = [prod.origin, prod.designer].filter(Boolean).join(' · ');
    if (repText) {
      ctx.textAlign = 'left';
      ctx.fillStyle = pa.softBg;
      roundRect(ctx, 96, cursorY, 108, 36, 18);
      ctx.fill();
      ctx.fillStyle = pa.softText;
      ctx.font = '700 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(repText, 150, cursorY + 18);
      if (subMeta) {
        ctx.textAlign = 'left';
        ctx.fillStyle = muted;
        ctx.font = '600 17px sans-serif';
        ctx.fillText(wrapCjk(ctx, subMeta, w - 320, 1)[0] || '', 220, cursorY + 18);
      }
      cursorY += 54;
    } else if (subMeta) {
      ctx.textAlign = 'left';
      ctx.fillStyle = muted;
      ctx.font = '600 17px sans-serif';
      ctx.fillText(wrapCjk(ctx, subMeta, w - 192, 1)[0] || '', 96, cursorY + 4);
      cursorY += 36;
    }
    cursorY = Math.max(cursorY, avg ? 574 : 556);

    drawSpecAndNoteBlock(ctx, w, h, cursorY, prod, latestRec && latestRec.feel ? latestRec.feel : '', false, ink, muted, dark);
    drawUnifiedFooter(ctx, w, h, muted, accent, dark, '品鉴手记 · ' + TJ.today());

    return {
      filename: 'tasting-product-' + TJ.today() + '.png',
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  TJ.poster = {
    renderRecordPoster: renderRecordPoster,
    renderProductPoster: renderProductPoster,
    renderMonthlyPoster: renderMonthlyPoster,
    renderYearPoster: renderYearPoster,
    renderComparePoster: renderComparePoster
  };
})(window.TJ);
