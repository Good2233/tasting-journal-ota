/* 品鉴手记 — 页面视图渲染 */
window.TJ = window.TJ || {};

(function (TJ) {
  const esc = TJ.esc;
  const store = TJ.store;
  const ui = TJ.ui;

  function homeView(state) {
    const allRecords = store.records();
    const allProducts = store.products();
    const allWishes = store.wishes();
    const scored = allRecords.filter(function (item) { return Number(item.score) > 0; });
    const avg = scored.length
      ? (scored.reduce(function (sum, item) { return sum + Number(item.score); }, 0) / scored.length).toFixed(1)
      : '--';

    const recent = allRecords.slice(0, 3);
    const curMonth = TJ.today().slice(0, 7);
    const monthCount = allRecords.filter(function (item) {
      return String(item.at || '').slice(0, 7) === curMonth;
    }).length;
    const savedDraft = store.loadSavedDraft();
    const savedProdDraft = store.loadSavedProductDraft();
    const prodDraftLabel = savedProdDraft
      ? ([savedProdDraft.brand, savedProdDraft.name].filter(Boolean).join(' · ') || store.categoryName(savedProdDraft.categoryId))
      : '';
    const draftProd = savedDraft && savedDraft.productId ? store.product(savedDraft.productId) : null;
    const draftLabel = draftProd
      ? store.productTitle(draftProd)
      : (savedDraft && savedDraft.quickName ? savedDraft.quickName : '未选产品');
    const wishTop = allWishes.slice().sort(function (a, b) {
      return (Number(a.priority || 2) - Number(b.priority || 2))
        || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    }).slice(0, 3);

    const withIntent = allProducts.filter(function (item) { return Boolean(item.intent); });
    let highlightCard = '';
    if (withIntent.length) {
      if (!state.homeQuoteId || !withIntent.some(function (item) { return item.id === state.homeQuoteId; })) {
        state.homeQuoteId = withIntent[Math.floor(Math.random() * withIntent.length)].id;
      }
      const quote = store.product(state.homeQuoteId) || withIntent[0];
      highlightCard = '<div class="section-head"><span class="section-title">理念摘录</span>'
        + '<a class="section-link" href="#library">看图鉴</a></div>'
        + '<div class="card t-quote is-clickable" data-nav="#product/' + esc(quote.id) + '">'
        + '<div class="hub-overline">' + ui.badge(quote.categoryId)
        + (quote.designer ? '<span>' + esc(quote.designer) + '</span>' : '') + '</div>'
        + '<b>' + esc(store.productTitle(quote)) + '</b>'
        + '<p>' + esc(quote.intent) + '</p>'
        + '</div>';
    } else if (allProducts.length) {
      if (!state.homePickId || !store.product(state.homePickId)) {
        state.homePickId = allProducts[Math.floor(Math.random() * allProducts.length)].id;
      }
      const pick = store.product(state.homePickId) || allProducts[0];
      highlightCard = '<div class="section-head"><span class="section-title">随手翻一款</span>'
        + '<button type="button" class="section-link link-btn" data-act="shuffle-pick">换一款</button></div>'
        + '<div class="card tip-card is-clickable" data-nav="#product/' + esc(pick.id) + '">'
        + '<div class="hub-overline">' + ui.badge(pick.categoryId) + '<span>还没写设计理念</span></div>'
        + '<b>' + esc(store.productTitle(pick)) + '</b>'
        + (pick.description ? '<p>' + esc(pick.description) + '</p>' : '<p>点开写一句它为什么这样做、想给谁喝/吃。</p>')
        + '<div class="tip-actions">'
        + '<button type="button" class="mini-pill primary" data-act="record-product" data-id="' + esc(pick.id) + '">先记一次</button>'
        + '<button type="button" class="mini-pill" data-act="edit-product" data-id="' + esc(pick.id) + '">补写理念</button>'
        + '</div></div>';
    }

    return ui.header(
      '品鉴手记',
      'TASTING NOTES',
      '记下味道，也记下设计它的人在想什么。',
      '<div class="header-icon-row">'
      + '<button type="button" class="icon-btn" data-act="quick-search" data-agent-id="home-quick-search" aria-label="全局搜索"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>'
      + '<button type="button" class="icon-btn" data-act="open-settings" data-agent-id="home-open-settings" aria-label="设置、分类与备份">⚙</button>'
      + '</div>'
    )
      + '<section class="t-quick">'
      + '<h2>记下这一口</h2>'
      + '<p>任何饮品或食物，点「记一笔」都能直接记。</p>'
      + '<div class="hero-actions hero-actions-duo">'
      + '<button type="button" class="btn btn-primary" data-act="new-record" data-agent-id="home-new-record">＋ 记一笔</button>'
      + '<button type="button" class="btn btn-ghost" data-act="new-product" data-agent-id="home-new-product">'
      + '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h9l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M14 4v5h5"/><path d="M12 12v6M9 15h6"/></svg>'
      + '<span>收进图鉴</span></button>'
      + '</div>'
      + (allProducts.length >= 2
        ? '<button type="button" class="hero-draw-link" data-act="open-draw-picker" data-agent-id="home-draw-picker">选择困难？按库存 / 未尝 / 高分随机抽一款 ›</button>'
        : '')
      + '</section>'
      + '<section class="hub-metrics">'
      + '<div class="is-clickable" data-nav="#records"><strong>' + allRecords.length + '</strong><span>记录</span></div>'
      + '<div class="is-clickable" data-nav="#library"><strong>' + allProducts.length + '</strong><span>产品</span></div>'
      + '<div class="is-clickable" data-nav="#wishlist"><strong>' + allWishes.length + '</strong><span>想尝</span></div>'
      + '<div><strong>' + esc(avg) + '</strong><span>均分</span></div>'
      + '</section>'
      + (savedDraft
        ? '<section class="card draft-banner">'
          + '<div class="draft-banner-main"><b>有未保存的品鉴草稿</b><span>' + esc(draftLabel) + (savedDraft.score ? ' · ' + esc(savedDraft.score) + '分' : '') + '</span></div>'
          + '<div class="draft-banner-actions">'
          + '<button type="button" class="mini-pill primary" data-act="resume-draft" data-agent-id="home-resume-draft">继续写</button>'
          + '<button type="button" class="link-btn" data-act="discard-draft">丢弃</button>'
          + '</div></section>'
        : '')
      + (savedProdDraft
        ? '<section class="card draft-banner">'
          + '<div class="draft-banner-main"><b>' + (savedProdDraft.id ? '有未保存的档案修改' : '有未保存的新产品草稿') + '</b><span>' + esc(prodDraftLabel) + '</span></div>'
          + '<div class="draft-banner-actions">'
          + '<button type="button" class="mini-pill primary" data-act="resume-product-draft" data-agent-id="home-resume-product-draft">继续编辑</button>'
          + '<button type="button" class="link-btn" data-act="discard-product-draft">丢弃</button>'
          + '</div></section>'
        : '')
      + (function () {
        const allAlerts = store.pantryAlerts();
        if (!allAlerts.length) return '';
        const alerts = allAlerts.slice(0, 3);
        const countText = allAlerts.length > 3 ? ('显示 3 / 共 ' + allAlerts.length + ' 项') : (allAlerts.length + ' 项');
        return '<div class="section-head"><span class="section-title">赏味 / 囤货提醒</span><span class="muted">' + countText + '</span></div>'
          + '<div class="pantry-strip">'
          + alerts.map(function (entry) {
            const p = entry.product;
            const st = entry.status;
            let badgeHtml = '';
            let desc = '';
            if (st.urgency === 'expired') {
              badgeHtml = '<span class="pantry-badge is-expired">已过赏味</span>';
              desc = '已开封 ' + st.daysOpen + ' 天（建议 ' + st.shelfDays + ' 天内）';
            } else if (st.urgency === 'soon') {
              badgeHtml = '<span class="pantry-badge is-soon">剩 ' + st.daysLeft + ' 天</span>';
              desc = '已开封 ' + st.daysOpen + ' 天，风味黄金期快过';
            } else {
              badgeHtml = '<span class="pantry-badge is-low">库存 ' + st.stockCount + ' 份</span>';
              desc = '快见底了，可以准备补货';
            }
            return '<div class="card pantry-row is-clickable" data-nav="#product/' + esc(p.id) + '">'
              + '<div class="pantry-main"><b>' + badgeHtml + esc(store.productTitle(p)) + '</b><small>' + esc(desc) + '</small></div>'
              + (st.stockCount !== null && st.stockCount > 0
                ? '<button type="button" class="mini-pill" data-act="stock-delta" data-id="' + esc(p.id) + '" data-delta="-1">-1</button>'
                : '<button type="button" class="mini-pill primary" data-act="record-product" data-id="' + esc(p.id) + '">记一次</button>')
              + '</div>';
          }).join('')
          + '</div>';
      })()
      + '<div class="section-head"><span class="section-title-group"><span class="section-title">最近品鉴</span>'
      + '<span class="month-badge">本月已记 ' + monthCount + ' 次</span></span>'
      + (allRecords.length ? '<a class="section-link" href="#records">全部</a>' : '') + '</div>'
      + (recent.length
        ? recent.map(function (item, idx) { return ui.recordRow(item, { showAgain: idx === 0 }); }).join('')
        : '<div class="card empty-inline">还没有品鉴记录，点上面「记一笔」直接开始。</div>')
      + (function () {
        const dedupBest = function (list) {
          const seen = Object.create(null);
          const out = [];
          list.slice().sort(function (x, y) { return Number(y.score) - Number(x.score); }).forEach(function (r) {
            const key = r.productId || r.id;
            if (seen[key]) return;
            seen[key] = true;
            out.push(r);
          });
          return out.slice(0, 3);
        };
        const monthHigh = dedupBest(scored.filter(function (r) {
          return String(r.at || '').slice(0, 7) === curMonth && Number(r.score) >= 8;
        }));
        const picks = monthHigh.length ? monthHigh : dedupBest(scored.filter(function (r) { return Number(r.score) >= 8; }));
        if (!picks.length) return '';
        const heading = monthHigh.length ? '本月高分精选' : '历来高分精选';
        return '<div class="section-head"><span class="section-title">' + heading + '</span><span class="muted">≥ 8 分</span></div>'
          + '<div class="home-picks-strip">'
          + picks.map(function (r) {
            const p = store.product(r.productId);
            const title = p ? (p.name || p.brand || '未命名') : '已删除产品';
            const sub = p ? (p.brand || store.categoryName(p.categoryId)) : '';
            const isTop = Number(r.score) >= 9;
            return '<button type="button" class="card home-pick-card" data-nav="#record/' + esc(r.id) + '">'
              + '<div class="home-pick-score">' + esc(r.score) + '<small>分</small>' + (isTop ? '<em>典藏</em>' : '') + '</div>'
              + '<b>' + esc(title) + '</b>'
              + '<span>' + esc(sub) + '</span>'
              + '</button>';
          }).join('')
          + '</div>';
      })()
      + '<div class="section-head"><span class="section-title">想尝提醒</span>'
      + '<a class="section-link" href="#wishlist">' + (allWishes.length ? '全部' : '去添加') + '</a></div>'
      + (wishTop.length
        ? wishTop.map(function (item) { return ui.wishRow(item, { compact: true }); }).join('')
        : '<div class="card empty-inline">清单还是空的，看到想试的可以先记进来。</div>')
      + highlightCard;
  }

  // ---------- 品鉴（时间线 / 洞察） ----------
  function recordsView(state) {
    const body = state.recordView === 'insights' ? insightsView() : timelineView(state);
    return ui.header(
      '品鉴',
      'RECORDS',
      '每一次入口，都值得留下当时的判断。',
      '<button type="button" class="btn btn-primary btn-small" data-act="new-record" data-agent-id="records-new-record">＋ 记一笔</button>'
    )
      + '<div class="tabs">'
      + '<button type="button" class="' + (state.recordView === 'timeline' ? 'active' : '') + '" data-act="record-view" data-value="timeline" data-agent-id="records-tab-timeline">时间线</button>'
      + '<button type="button" class="' + (state.recordView === 'insights' ? 'active' : '') + '" data-act="record-view" data-value="insights" data-agent-id="records-tab-insights">洞察</button>'
      + '</div>' + body;
  }

  function timelineView(state) {
    const mode = state.records.mode || 'all';
    return '<div class="search"><span>⌕</span>'
      + '<input id="record-search" data-agent-id="records-search" enterkeyhint="search" value="' + esc(state.records.keyword) + '" placeholder="搜产品、感受、口味或标签">'
      + '<button type="button" id="clear-record-search" class="link-btn' + (state.records.keyword ? '' : ' is-hidden') + '" data-act="clear-record-search">清除</button>'
      + '</div>'
      + ui.categoryChips(state.records.categoryId, 'record-category')
      + '<div class="tasted-bar" role="group" aria-label="记录筛选">'
      + [['all', '全部'], ['repurchase', '会再购'], ['photos', '有照片']].map(function (pair) {
        return '<button type="button" class="mini-pill' + (mode === pair[0] ? ' active-dark' : '') + '" data-act="record-mode" data-value="' + pair[0] + '">' + pair[1] + '</button>';
      }).join('')
      + '</div>'
      + '<div id="record-results">' + timelineResults(state) + '</div>';
  }

  function timelineResults(state) {
    const keyword = state.records.keyword.trim().toLowerCase();
    const mode = state.records.mode || 'all';
    let list = store.records().filter(function (item) {
      if (!store.inCategory(store.categoryOfProduct(item.productId), state.records.categoryId)) return false;
      if (mode === 'repurchase' && item.repurchase !== 'yes') return false;
      if (mode === 'photos' && !(item.photos && item.photos.length)) return false;
      return true;
    });
    if (keyword) {
      list = list.filter(function (item) {
        const target = store.product(item.productId);
        const hay = [
          store.productTitle(target),
          item.feel || '',
          item.taste || '',
          item.aroma || '',
          target ? (target.tags || []).join(' ') : ''
        ].join(' ').toLowerCase();
        return TJ.matchKeywords(hay, keyword);
      });
    }
    if (state.records.sort === 'score') {
      list = list.slice().sort(function (a, b) {
        return Number(b.score || 0) - Number(a.score || 0);
      });
    }
    const limit = state.records.limit || 30;
    const shown = list.slice(0, limit);
    const groupByMonth = state.records.sort !== 'score';
    let bodyHtml = '';
    if (list.length) {
      if (groupByMonth) {
        const monthMeta = Object.create(null);
        list.forEach(function (item) {
          const mk = String(item.at || '').slice(0, 7) || 'unknown';
          if (!monthMeta[mk]) monthMeta[mk] = { count: 0, sum: 0, scored: 0 };
          monthMeta[mk].count += 1;
          const sc = Number(item.score || 0);
          if (sc > 0) { monthMeta[mk].sum += sc; monthMeta[mk].scored += 1; }
        });
        let lastMonth = '';
        shown.forEach(function (item) {
          const mk = String(item.at || '').slice(0, 7) || 'unknown';
          if (mk !== lastMonth) {
            lastMonth = mk;
            const mm = monthMeta[mk];
            const label = /^\d{4}-\d{2}$/.test(mk) ? (mk.slice(0, 4) + '年' + Number(mk.slice(5, 7)) + '月') : '未注明日期';
            const metaText = mm.count + ' 次' + (mm.scored ? ' · 均 ' + (mm.sum / mm.scored).toFixed(1) + ' 分' : '');
            bodyHtml += '<div class="month-group-head"><span>' + esc(label) + '</span><i></i><small>' + esc(metaText) + '</small></div>';
          }
          bodyHtml += ui.recordRow(item);
        });
      } else {
        bodyHtml = shown.map(function (item) { return ui.recordRow(item); }).join('');
      }
      if (list.length > limit) {
        bodyHtml += '<button type="button" class="btn btn-ghost full btn-small load-more-btn" data-act="more-records">加载更多（剩余 ' + (list.length - limit) + ' 条）</button>';
      }
    } else {
      bodyHtml = ui.emptyCard('没有符合条件的记录', '换个筛选词，或者直接记一条新的。', 'new-record', '', '＋ 记一笔', 'cup');
    }
    return '<div class="result-meta"><span>' + list.length + ' 条记录</span>'
      + '<select id="record-sort">'
      + '<option value="time"' + (state.records.sort === 'time' ? ' selected' : '') + '>按时间</option>'
      + '<option value="score"' + (state.records.sort === 'score' ? ' selected' : '') + '>按评分</option>'
      + '</select></div>'
      + bodyHtml;
  }

  function monthFootprintHtml(all, curMonth) {
    const parts = curMonth.split('-');
    const year = Number(parts[0]);
    const monthIdx = Number(parts[1]) - 1;
    const first = new Date(year, monthIdx, 1);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const leadBlanks = (first.getDay() + 6) % 7; // 周一为一周首日
    const todayNum = Number(TJ.today().slice(8, 10));
    const dayCounts = Object.create(null);
    const dayMaxScore = Object.create(null);
    let activeDays = 0;
    let monthTotal = 0;
    all.forEach(function (rec) {
      const at = String(rec.at || '');
      if (at.slice(0, 7) !== curMonth) return;
      const d = Number(at.slice(8, 10));
      if (!d) return;
      if (!dayCounts[d]) activeDays += 1;
      dayCounts[d] = (dayCounts[d] || 0) + 1;
      const sc = Number(rec.score || 0);
      if (sc > (dayMaxScore[d] || 0)) dayMaxScore[d] = sc;
      monthTotal += 1;
    });
    const cells = [];
    for (let b = 0; b < leadBlanks; b += 1) {
      cells.push('<span class="fp-cell is-empty"></span>');
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const cnt = dayCounts[d] || 0;
      const maxS = dayMaxScore[d] || 0;
      let hitCls = '';
      if (cnt > 0) {
        if (cnt >= 3 || (cnt >= 2 && maxS >= 9)) hitCls = ' is-hit-4';
        else if (cnt >= 2) hitCls = ' is-hit-3';
        else if (maxS >= 8.5) hitCls = ' is-hit-2';
        else hitCls = ' is-hit-1';
      }
      const cls = 'fp-cell' + hitCls + (d === todayNum ? ' is-today' : '');
      const dateKey = curMonth + '-' + String(d).padStart(2, '0');
      if (cnt > 0) {
        cells.push('<button type="button" class="' + cls + '" data-act="footprint-day" data-date="' + esc(dateKey) + '" aria-label="' + d + '日 ' + cnt + '条记录"><i>' + d + '</i></button>');
      } else {
        cells.push('<span class="' + cls + '"><i>' + d + '</i></span>');
      }
    }
    const headers = ['一', '二', '三', '四', '五', '六', '日'].map(function (w) {
      return '<span class="fp-head">' + w + '</span>';
    }).join('');
    return '<div class="section-head"><span class="section-title">本月足迹</span>'
      + '<span class="muted">' + activeDays + ' 天有记录 · 点日期看详情</span></div>'
      + '<section class="card fp-card"><div class="fp-grid">' + headers + cells.join('') + '</div>'
      + '<div class="fp-legend" aria-hidden="true"><span>少</span>'
      + '<i class="fp-dot is-1"></i><i class="fp-dot is-2"></i><i class="fp-dot is-3"></i><i class="fp-dot is-4"></i>'
      + '<span>多 / 高分</span></div>'
      + '</section>';
  }

  function monthlyTrendSvg(months, byMonth) {
    const pts = months.map(function (m) {
      const e = byMonth[m];
      return { label: m.slice(5) + '月', full: m, avg: e && e.count ? e.sum / e.count : 0, count: e ? e.count : 0 };
    }).filter(function (p) { return p.avg > 0; });
    if (pts.length < 2) return '';
    const w = 320;
    const h = 132;
    const padX = 24;
    const padTop = 22;
    const padBot = 26;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBot;
    const vals = pts.map(function (p) { return p.avg; });
    const minV = Math.max(1, Math.floor(Math.min.apply(null, vals) - 0.8));
    const maxV = Math.min(10, Math.ceil(Math.max.apply(null, vals) + 0.5));
    const span = Math.max(1, maxV - minV);
    const mean = vals.reduce(function (s, n) { return s + n; }, 0) / vals.length;
    function xAt(i) { return padX + (pts.length === 1 ? plotW / 2 : (plotW * i) / (pts.length - 1)); }
    function yAt(v) { return padTop + plotH - ((v - minV) / span) * plotH; }
    const linePts = pts.map(function (p, i) { return xAt(i).toFixed(1) + ',' + yAt(p.avg).toFixed(1); }).join(' ');
    const areaPath = 'M ' + xAt(0).toFixed(1) + ',' + (padTop + plotH).toFixed(1)
      + ' L ' + pts.map(function (p, i) { return xAt(i).toFixed(1) + ',' + yAt(p.avg).toFixed(1); }).join(' L ')
      + ' L ' + xAt(pts.length - 1).toFixed(1) + ',' + (padTop + plotH).toFixed(1) + ' Z';
    const meanY = yAt(mean).toFixed(1);
    const dots = pts.map(function (p, i) {
      const cx = xAt(i).toFixed(1);
      const cy = yAt(p.avg).toFixed(1);
      return '<circle cx="' + cx + '" cy="' + cy + '" r="4" class="trend-dot" style="--dot-i:' + i + '"/>'
        + '<text x="' + cx + '" y="' + (yAt(p.avg) - 9).toFixed(1) + '" text-anchor="middle" class="trend-val" style="--dot-i:' + i + '">' + p.avg.toFixed(1) + '</text>'
        + '<text x="' + cx + '" y="' + (h - 6) + '" text-anchor="middle" class="trend-lbl">' + esc(p.label) + '</text>';
    }).join('');
    return '<div class="trend-chart-wrap">'
      + '<svg viewBox="0 0 ' + w + ' ' + h + '" class="trend-svg" role="img" aria-label="月度均分趋势">'
      + '<defs><linearGradient id="tjTrendGrad" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0%" stop-color="currentColor" stop-opacity="0.28"/>'
      + '<stop offset="100%" stop-color="currentColor" stop-opacity="0.02"/>'
      + '</linearGradient></defs>'
      + '<line x1="' + padX + '" y1="' + meanY + '" x2="' + (w - padX) + '" y2="' + meanY + '" class="trend-mean"/>'
      + '<path class="trend-area" d="' + areaPath + '" fill="url(#tjTrendGrad)"/>'
      + '<polyline class="trend-line" pathLength="1" points="' + linePts + '" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
      + dots
      + '</svg>'
      + '<div class="trend-foot"><span>虚线：区间均分 ' + mean.toFixed(1) + '</span><span>共 ' + pts.length + ' 个月有评分</span></div>'
      + '</div>';
  }

  function insightsView() {
    const all = store.records();
    const allProducts = store.products();
    const allPurchases = store.purchases();
    const prodMap = Object.create(null);
    const designerMap = Object.create(null);
    const tagCount = Object.create(null);
    const packaging = Object.create(null);

    allProducts.forEach(function (item) {
      prodMap[item.id] = item;
      (item.tags || []).forEach(function (tag) { tagCount[tag] = (tagCount[tag] || 0) + 1; });
      if (item.packaging) packaging[item.packaging] = (packaging[item.packaging] || 0) + 1;
      if (item.designer) {
        designerMap[item.designer] = designerMap[item.designer] || { name: item.designer, products: 0, scoreSum: 0, scoredCount: 0 };
        designerMap[item.designer].products += 1;
      }
    });

    // 单次遍历聚合全部记录指标
    let scoreSum = 0;
    let scoredCount = 0;
    let repurchase = 0;
    const catCount = Object.create(null);
    const byMonth = Object.create(null);
    const scored = [];
    all.forEach(function (item) {
      const score = Number(item.score || 0);
      if (score > 0) {
        scoreSum += score;
        scoredCount += 1;
        scored.push(item);
      }
      if (item.repurchase === 'yes') repurchase += 1;
      const prod = prodMap[item.productId];
      const catId = prod ? prod.categoryId : '';
      if (catId) catCount[catId] = (catCount[catId] || 0) + 1;
      if (prod && prod.designer && score > 0 && designerMap[prod.designer]) {
        designerMap[prod.designer].scoreSum += score;
        designerMap[prod.designer].scoredCount += 1;
      }
      const month = String(item.at || '').slice(0, 7);
      if (month) {
        byMonth[month] = byMonth[month] || { sum: 0, count: 0 };
        if (score > 0) { byMonth[month].sum += score; byMonth[month].count += 1; }
      }
    });

    const avg = scoredCount ? (scoreSum / scoredCount).toFixed(1) : '--';
    const topRecords = scored.slice().sort(function (a, b) {
      return Number(b.score) - Number(a.score);
    }).slice(0, 3);
    const byCategory = store.categories().map(function (cat) {
      return { name: cat.name, count: catCount[cat.id] || 0 };
    }).filter(function (item) { return item.count > 0; })
      .sort(function (a, b) { return b.count - a.count; });
    const designers = Object.keys(designerMap).map(function (k) {
      const d = designerMap[k];
      return { name: d.name, products: d.products, average: d.scoredCount ? (d.scoreSum / d.scoredCount).toFixed(1) : '--' };
    }).sort(function (a, b) { return b.products - a.products; }).slice(0, 8);
    const topTags = Object.keys(tagCount).sort(function (a, b) { return tagCount[b] - tagCount[a]; }).slice(0, 12);
    const packagingList = Object.keys(packaging).sort(function (a, b) { return packaging[b] - packaging[a]; }).slice(0, 6);
    const months = Object.keys(byMonth).sort().slice(-6);

    // 消费月报汇总（单次遍历；仅将 CNY 计入 ¥ 合计，外币分币种单独展示避免误相加）
    const curMonth = TJ.today().slice(0, 7);
    let monthSpend = 0;
    let totalSpend = 0;
    let cnyCount = 0;
    const spendByCat = Object.create(null);
    const otherSpend = Object.create(null);
    allPurchases.forEach(function (entry) {
      const amount = Number(entry.totalPrice || 0);
      if (!Number.isFinite(amount) || amount <= 0) return;
      const prod = prodMap[entry.productId];
      const cur = String(entry.currency || (prod && prod.currency) || 'CNY').toUpperCase();
      if (cur !== 'CNY') {
        otherSpend[cur] = (otherSpend[cur] || 0) + amount;
        return;
      }
      cnyCount += 1;
      totalSpend += amount;
      if (String(entry.at || '').slice(0, 7) === curMonth) monthSpend += amount;
      const cname = prod ? store.categoryName(prod.categoryId) : '其他';
      spendByCat[cname] = (spendByCat[cname] || 0) + amount;
    });
    const spendCats = Object.keys(spendByCat).sort(function (a, b) { return spendByCat[b] - spendByCat[a]; }).slice(0, 5);
    const avgPurchase = cnyCount ? totalSpend / cnyCount : 0;
    const otherSpendNote = Object.keys(otherSpend).sort().map(function (cur) {
      return TJ.formatPrice(otherSpend[cur], cur);
    }).join(' · ');

    return '<div class="hub-metrics">'
      + '<div><strong>' + all.length + '</strong><span>记录</span></div>'
      + '<div><strong>' + allProducts.length + '</strong><span>产品</span></div>'
      + '<div><strong>' + esc(avg) + '</strong><span>平均分</span></div>'
      + '<div><strong>' + TJ.percent(repurchase, all.length) + '%</strong><span>再购率</span></div>'
      + '</div>'
      + '<div class="poster-btn-pair">'
      + '<button type="button" class="btn btn-ghost btn-small poster-entry-btn" data-act="month-poster">'
      + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h5"/></svg>'
      + '<span>' + esc(curMonth.slice(5)) + '月手账海报</span></button>'
      + '<button type="button" class="btn btn-ghost btn-small poster-entry-btn" data-act="year-poster">'
      + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="8"/></svg>'
      + '<span>' + esc(curMonth.slice(0, 4)) + ' 年度长图</span></button>'
      + '</div>'
      + (function () {
        // 味觉画像：高分偏爱标签 vs 易踩雷标签
        const tagStats = Object.create(null);
        const brandStats = Object.create(null);
        all.forEach(function (rec) {
          const sc = Number(rec.score || 0);
          if (sc <= 0) return;
          const p = prodMap[rec.productId];
          if (!p) return;
          if (p.brand) {
            brandStats[p.brand] = brandStats[p.brand] || { name: p.brand, count: 0, repYes: 0, sum: 0 };
            brandStats[p.brand].count += 1;
            brandStats[p.brand].sum += sc;
            if (rec.repurchase === 'yes') brandStats[p.brand].repYes += 1;
          }
          (p.tags || []).forEach(function (tag) {
            tagStats[tag] = tagStats[tag] || { tag: tag, count: 0, sum: 0 };
            tagStats[tag].count += 1;
            tagStats[tag].sum += sc;
          });
        });
        const tagArr = Object.keys(tagStats).map(function (k) {
          const t = tagStats[k];
          return { tag: t.tag, count: t.count, avg: t.sum / t.count };
        });
        const loveTags = tagArr.filter(function (t) { return t.avg >= 8; }).sort(function (a, b) { return b.avg - a.avg || b.count - a.count; }).slice(0, 5);
        const avoidTags = tagArr.filter(function (t) { return t.avg <= 5.5; }).sort(function (a, b) { return a.avg - b.avg; }).slice(0, 5);
        const statsMap = store.recordStatsMap();
        const valueList = allProducts.map(function (p) {
          const price = Number(p.price);
          if (!Number.isFinite(price) || price <= 0 || (p.currency && p.currency !== 'CNY')) return null;
          const st = statsMap[p.id];
          if (!st || !st.scoredCount) return null;
          const avgS = st.avgNum;
          const uInfo = TJ.unitPriceInfo ? TJ.unitPriceInfo(price, p.currency, p.spec, p.priceUnit) : null;
          const hasMetric = Boolean(uInfo && uInfo.hasMeasure !== false && Number.isFinite(uInfo.per100) && uInfo.per100 > 0);
          const basis = hasMetric ? uInfo.per100 : price;
          const basisText = hasMetric ? uInfo.label : (uInfo && uInfo.packLabel ? uInfo.packLabel : ('¥' + TJ.money(price)));
          return { product: p, avg: avgS, basisText: basisText, hasUnit: hasMetric, ratio: (avgS / basis) * 10 };
        }).filter(Boolean).sort(function (a, b) {
          if (a.hasUnit !== b.hasUnit) return a.hasUnit ? -1 : 1;
          return b.ratio - a.ratio;
        }).slice(0, 5);
        const topBrands = Object.keys(brandStats).map(function (k) {
          const b = brandStats[k];
          return { name: b.name, count: b.count, repPct: Math.round((b.repYes / b.count) * 100), avg: (b.sum / b.count).toFixed(1) };
        }).sort(function (a, b) { return b.repPct - a.repPct || b.count - a.count; }).slice(0, 4);

        let html = '';
        if (loveTags.length || avoidTags.length) {
          html += '<div class="section-head"><span class="section-title">味觉画像</span><span class="muted">基于评分自动归纳</span></div>'
            + '<div class="profile-grid">'
            + '<div class="profile-box"><h4>偏爱风味（≥8 分）</h4><div class="profile-chip-list">'
            + (loveTags.length ? loveTags.map(function (t) { return '<span class="profile-pill is-love">' + esc(t.tag) + ' ' + t.avg.toFixed(1) + '</span>'; }).join('') : '<span class="muted">待更多高分记录</span>')
            + '</div></div>'
            + '<div class="profile-box"><h4>易踩雷（≤5.5 分）</h4><div class="profile-chip-list">'
            + (avoidTags.length ? avoidTags.map(function (t) { return '<span class="profile-pill is-avoid">' + esc(t.tag) + ' ' + t.avg.toFixed(1) + '</span>'; }).join('') : '<span class="muted">暂未踩雷</span>')
            + '</div></div></div>';
        }
        if (valueList.length) {
          const hasAnyUnit = valueList.some(function (v) { return v.hasUnit; });
          html += '<div class="section-head"><span class="section-title">性价比 Top 榜</span><span class="muted">' + (hasAnyUnit ? '均分 ÷ 每100ml/g单价' : '均分 ÷ 参考价') + '</span></div>'
            + '<section class="card progress-card">'
            + valueList.map(function (v, idx) {
              return '<div class="rank-row is-clickable" data-nav="#product/' + esc(v.product.id) + '">'
                + '<div class="rank-left"><span class="rank-num">' + (idx + 1) + '</span>'
                + '<span class="rank-name">' + esc(store.productTitle(v.product)) + '</span></div>'
                + '<span class="rank-meta">' + v.avg.toFixed(1) + '分 · ' + esc(v.basisText) + '</span></div>';
            }).join('')
            + '</section>';
        }
        if (topBrands.length) {
          html += '<div class="section-head"><span class="section-title">最常回购品牌</span></div>'
            + '<section class="card progress-card">'
            + topBrands.map(function (b, idx) {
              return '<div class="rank-row"><div class="rank-left"><span class="rank-num">' + (idx + 1) + '</span>'
                + '<span class="rank-name">' + esc(b.name) + '</span></div>'
                + '<span class="rank-meta">再购 ' + b.repPct + '% · 均 ' + esc(b.avg) + '</span></div>';
            }).join('')
            + '</section>';
        }
        return html;
      })()
      + monthFootprintHtml(all, curMonth)
      + (function () {
        if (!scored.length) return '';
        const bins = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        scored.forEach(function (r) {
          const b = Math.max(1, Math.min(10, Math.round(Number(r.score || 0))));
          bins[b - 1] += 1;
        });
        const maxBin = Math.max.apply(null, bins);
        let peakScore = 0;
        bins.forEach(function (cnt, idx) {
          if (cnt === maxBin && cnt > 0) peakScore = idx + 1;
        });
        return '<div class="section-head"><span class="section-title">评分分布</span><span class="muted">众数 ' + peakScore + ' 分 · 共 ' + scored.length + ' 条</span></div>'
          + '<section class="card progress-card">'
          + '<div class="score-dist" role="img" aria-label="1 到 10 分评分分布直方图">'
          + bins.map(function (cnt, idx) {
            const pct = maxBin > 0 ? Math.round((cnt / maxBin) * 100) : 0;
            const isPeak = cnt > 0 && cnt === maxBin;
            return '<div class="sd-col' + (isPeak ? ' is-peak' : '') + (cnt === 0 ? ' is-zero' : '') + '">'
              + '<span class="sd-cnt">' + (cnt || '') + '</span>'
              + '<div class="sd-track"><i style="height:' + (cnt ? Math.max(10, pct) : 0) + '%"></i></div>'
              + '<span class="sd-lbl">' + (idx + 1) + '</span>'
              + '</div>';
          }).join('')
          + '</div></section>';
      })()
      + (allPurchases.length
        ? '<div class="section-head"><span class="section-title">消费月报</span><span class="muted">' + allPurchases.length + ' 笔购买</span></div>'
          + '<section class="card progress-card">'
          + '<div class="spend-summary">'
          + '<div><strong>' + (cnyCount ? '¥' + esc(TJ.money(monthSpend)) : '—') + '</strong><span>本月支出</span></div>'
          + '<div><strong>' + (cnyCount ? '¥' + esc(TJ.money(totalSpend)) : '—') + '</strong><span>累计支出</span></div>'
          + '<div><strong>' + (cnyCount ? '¥' + esc(TJ.money(avgPurchase)) : '—') + '</strong><span>笔均消费</span></div>'
          + '</div>'
          + spendCats.map(function (name) {
            return ui.progress(name, spendByCat[name], totalSpend, 'green', '¥' + TJ.money(spendByCat[name]));
          }).join('')
          + (otherSpendNote ? '<p class="hint">另计外币购买（未折算汇率）：' + esc(otherSpendNote) + '</p>' : '')
          + '</section>'
        : '')
      + (topRecords.length
        ? '<div class="section-head"><span class="section-title">高分印象</span></div>'
          + topRecords.map(function (item) { return ui.recordRow(item); }).join('')
        : '')
      + '<div class="section-head"><span class="section-title">品类分布</span></div>'
      + '<section class="card progress-card">'
      + (byCategory.length
        ? byCategory.map(function (item) { return ui.progress(item.name, item.count, all.length, ''); }).join('')
        : '<div class="empty-inline bare">记下第一条品鉴后，这里会自动统计分布。</div>')
      + '</section>'
      + '<div class="section-head"><span class="section-title">月度均分</span></div>'
      + '<section class="card progress-card">'
      + (function () {
        const trend = monthlyTrendSvg(months, byMonth);
        if (trend) return trend;
        return months.length
          ? months.map(function (month) {
            const entry = byMonth[month];
            const avgVal = entry.count ? (entry.sum / entry.count) : 0;
            return ui.progress(month, avgVal * 10, 100, 'gold', avgVal ? avgVal.toFixed(1) + ' 分' : '无评分');
          }).join('')
          : '<div class="empty-inline bare">还没有数据。</div>';
      })()
      + '</section>'
      + '<div class="section-head"><span class="section-title">高频风味与标签</span></div>'
      + (topTags.length
        ? '<div class="tags t-tags">' + topTags.map(function (tag) {
          return '<button type="button" class="tag tag-btn" data-act="filter-tag" data-tag="' + esc(tag) + '">'
            + esc(tag) + ' ' + tagCount[tag] + '</button>';
        }).join('') + '</div>'
        : '<div class="card empty-inline">还没有标签。</div>')
      + '<div class="section-head"><span class="section-title">包装 / 烘焙形式</span></div>'
      + '<section class="card progress-card">'
      + (packagingList.length
        ? packagingList.map(function (name) { return ui.progress(name, packaging[name], allProducts.length, 'blue'); }).join('')
        : '<div class="empty-inline bare">还没有数据。</div>')
      + '</section>'
      + '<div class="section-head"><span class="section-title">设计者 / 庄园</span></div>'
      + (designers.length
        ? designers.map(function (item) {
          return '<div class="card hub-row"><div class="hub-row-main"><b>' + esc(item.name) + '</b>'
            + '<span>' + item.products + ' 款产品</span></div>'
            + '<div class="hub-row-actions"><strong class="price">' + esc(item.average) + '</strong></div></div>';
        }).join('')
        : '<div class="card empty-inline">在产品档案里填「设计者 / 主理人」，这里会自动聚合。</div>');
  }

  // ---------- 图鉴 ----------
  function libraryView(state) {
    const tasted = state.library.tastedFilter || 'all';
    const pkMode = Boolean(state.pkMode);
    const pkCount = (state.pkIds || []).length;
    return ui.header(
      '图鉴',
      'ARCHIVE',
      '按品类收录形态、工艺、配料与价格。',
      '<div class="card-actions">'
      + '<button type="button" class="btn btn-ghost btn-small" data-act="open-settings" data-tab="schema" data-agent-id="library-categories-btn">分类</button>'
      + '<button type="button" class="btn btn-primary btn-small" data-act="new-product" data-agent-id="library-new-product">＋ 新建</button>'
      + '</div>'
    )
      + '<div class="search"><span>⌕</span>'
      + '<input id="library-search" data-agent-id="library-search" enterkeyhint="search" value="' + esc(state.library.keyword) + '" placeholder="搜品牌、产品、配料、工艺或标签">'
      + '<button type="button" id="clear-library-search" class="link-btn' + (state.library.keyword ? '' : ' is-hidden') + '" data-act="clear-library-search">清除</button>'
      + '</div>'
      + ui.categoryChips(state.library.categoryId, 'library-category')
      + (function () {
        const originCounts = Object.create(null);
        store.products().forEach(function (item) {
          if (!store.inCategory(item.categoryId, state.library.categoryId)) return;
          const orig = String(item.origin || '').trim();
          if (orig) originCounts[orig] = (originCounts[orig] || 0) + 1;
        });
        const topOrigins = Object.keys(originCounts);
        const activeOrig = state.library.origin || '';
        const originBtn = topOrigins.length >= 2
          ? '<button type="button" class="mini-pill' + (activeOrig ? ' active-accent' : '') + '" data-act="open-origin-sheet" data-agent-id="library-origin-btn">'
            + (activeOrig ? esc(activeOrig.slice(0, 6)) + ' ▾' : '产地 ▾') + '</button>'
          : '';
        return '<div class="tasted-bar tasted-bar-spread" role="group" aria-label="品鉴状态与工具">'
          + '<div class="tasted-group">'
          + [['all', '全部'], ['untasted', '未品鉴'], ['tasted', '已品鉴']].map(function (pair) {
            return '<button type="button" class="mini-pill' + (tasted === pair[0] ? ' active-dark' : '') + '" data-act="library-tasted" data-value="' + pair[0] + '">' + pair[1] + '</button>';
          }).join('')
          + '</div>'
          + '<div class="lib-tools-group">'
          + originBtn
          + '<button type="button" class="mini-pill' + (pkMode ? ' active-accent' : '') + '" data-act="toggle-pk" data-agent-id="library-pk-btn">' + (pkMode ? 'PK ' + pkCount + '/2' : 'PK') + '</button>'
          + '<button type="button" class="mini-pill" data-act="open-barcode" data-agent-id="library-scan-btn">扫码</button>'
          + '</div></div>';
      })()
      + (pkMode ? '<div class="card pk-banner">点选 2 款产品即可并排比较工艺、参数、配料表与风味。</div>' : '')
      + '<div id="library-results">' + libraryResults(state) + '</div>';
  }

  function libraryResults(state) {
    const keyword = state.library.keyword.trim().toLowerCase();
    const tasted = state.library.tastedFilter || 'all';
    const statsMap = store.recordStatsMap();
    const wishSet = Object.create(null);
    store.wishes().forEach(function (w) { if (w.productId) wishSet[w.productId] = true; });
    const pkMode = Boolean(state.pkMode);
    const pkIds = state.pkIds || [];

    const activeOrigin = String(state.library.origin || '').trim();
    let list = store.products().filter(function (item) {
      if (!store.inCategory(item.categoryId, state.library.categoryId)) return false;
      if (activeOrigin && String(item.origin || '').trim() !== activeOrigin) return false;
      const hasRec = Boolean(statsMap[item.id] && statsMap[item.id].count > 0);
      if (tasted === 'tasted' && !hasRec) return false;
      if (tasted === 'untasted' && hasRec) return false;
      return true;
    });
    if (keyword) {
      list = list.filter(function (item) {
        const hay = [
          store.productTitle(item),
          item.designer || '',
          item.intent || '',
          item.description || '',
          item.ingredients || '',
          item.origin || '',
          item.packaging || '',
          Object.keys(item.fields || {}).map(function (k) { return item.fields[k]; }).join(' '),
          (item.tags || []).join(' ')
        ].join(' ').toLowerCase();
        return TJ.matchKeywords(hay, keyword);
      });
    }
    const sortMode = state.library.sort || 'recent';
    const unitMetaMap = Object.create(null);
    if (sortMode === 'unitPrice') {
      list.forEach(function (item) {
        const price = Number(item.price);
        if (!Number.isFinite(price) || price <= 0 || (item.currency && String(item.currency).toUpperCase() !== 'CNY')) {
          unitMetaMap[item.id] = { tier: 3, val: Infinity, text: '' };
          return;
        }
        const info = TJ.unitPriceInfo ? TJ.unitPriceInfo(price, item.currency, item.spec, item.priceUnit) : null;
        if (info && info.hasMeasure !== false && Number.isFinite(info.per100) && info.per100 > 0) {
          unitMetaMap[item.id] = { tier: 1, val: info.per100, text: info.redundantUnit ? '' : info.label };
        } else if (info && Number.isFinite(info.perPack) && info.perPack > 0) {
          unitMetaMap[item.id] = { tier: 2, val: info.perPack, text: info.packLabel || '' };
        } else {
          unitMetaMap[item.id] = { tier: 3, val: price, text: '' };
        }
      });
      list = list.slice().sort(function (a, b) {
        const ma = unitMetaMap[a.id];
        const mb = unitMetaMap[b.id];
        if (ma.tier !== mb.tier) return ma.tier - mb.tier;
        return ma.val - mb.val;
      });
    } else if (sortMode === 'lastTasted') {
      list = list.slice().sort(function (a, b) {
        const ta = statsMap[a.id] ? String(statsMap[a.id].lastAt || '') : '';
        const tb = statsMap[b.id] ? String(statsMap[b.id].lastAt || '') : '';
        if (ta !== tb) return tb.localeCompare(ta);
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
    } else if (sortMode === 'score') {
      list = list.slice().sort(function (a, b) {
        const sa = statsMap[a.id] ? statsMap[a.id].avgNum : 0;
        const sb = statsMap[b.id] ? statsMap[b.id].avgNum : 0;
        return sb - sa;
      });
    } else if (sortMode === 'name') {
      list = list.slice().sort(function (a, b) {
        return store.productTitle(a).localeCompare(store.productTitle(b), 'zh-CN');
      });
    } else {
      list = list.slice().sort(function (a, b) {
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
    }
    const limit = state.library.limit || 30;
    const shown = list.slice(0, limit);
    return '<div class="result-meta"><span>' + list.length + ' 款产品</span>'
      + '<select id="library-sort">'
      + '<option value="recent"' + (sortMode === 'recent' ? ' selected' : '') + '>最近更新</option>'
      + '<option value="lastTasted"' + (sortMode === 'lastTasted' ? ' selected' : '') + '>最近品鉴</option>'
      + '<option value="unitPrice"' + (sortMode === 'unitPrice' ? ' selected' : '') + '>折合单价</option>'
      + '<option value="score"' + (sortMode === 'score' ? ' selected' : '') + '>按平均分</option>'
      + '<option value="name"' + (sortMode === 'name' ? ' selected' : '') + '>按名称</option>'
      + '</select></div>'
      + (list.length
        ? shown.map(function (item) {
          const pkPos = pkIds.indexOf(item.id);
          return ui.productCard(item, {
            stat: statsMap[item.id] || { count: 0, avg: null },
            wished: Boolean(wishSet[item.id]),
            pkMode: pkMode,
            pkIndex: pkPos >= 0 ? pkPos + 1 : 0,
            showUnitPrice: sortMode === 'unitPrice',
            unitPriceText: unitMetaMap[item.id] ? unitMetaMap[item.id].text : ''
          });
        }).join('')
          + (list.length > limit
            ? '<button type="button" class="btn btn-ghost full btn-small load-more-btn" data-act="more-library">加载更多（剩余 ' + (list.length - limit) + ' 款）</button>'
            : '')
        : ui.emptyCard('没有找到产品', '换个筛选词，或新建一个产品档案。', 'new-product', '', '＋ 新建档案', 'archive'));
  }

  function averageSensoryValues(list, axes) {
    const out = {};
    let filled = 0;
    axes.forEach(function (axis) {
      const vals = list.map(function (r) { return Number(r.fields ? r.fields[axis.key] : 0); }).filter(function (v) { return v > 0; });
      if (vals.length) {
        out[axis.key] = (vals.reduce(function (s, n) { return s + n; }, 0) / vals.length).toFixed(1);
        filled += 1;
      }
    });
    return { values: out, filled: filled };
  }

  function compareView(idA, idB) {
    const a = store.product(idA);
    const b = store.product(idB);
    if (!a || !b) {
      return ui.backButton() + ui.emptyCard('无法对比', '至少有一款产品不存在或已被删除。', 'tab', 'library', '回到图鉴');
    }
    const stats = store.recordStatsMap();
    const sa = stats[a.id] || { count: 0, avg: null, repurchaseYes: 0 };
    const sb = stats[b.id] || { count: 0, avg: null, repurchaseYes: 0 };
    const colorA = store.productColor(a);
    const colorB = store.productColor(b);
    const winA = sa.avg !== null && (sb.avg === null || Number(sa.avg) > Number(sb.avg));
    const winB = sb.avg !== null && (sa.avg === null || Number(sb.avg) > Number(sa.avg));

    const catA = store.category(a.categoryId);
    const catB = store.category(b.categoryId);
    let radarBlock = '';
    let sensoryBarBlock = '';
    if (catA && catB && catA.profile === catB.profile) {
      const axes = ui.sensoryAxesFor(a.categoryId);
      if (axes.length >= 2) {
        const avgA = averageSensoryValues(store.recordsOf(a.id), axes);
        const avgB = averageSensoryValues(store.recordsOf(b.id), axes);
        if (axes.length >= 3 && (avgA.filled >= 2 || avgB.filled >= 2)) {
          const series = [];
          if (avgA.filled > 0) series.push({ values: avgA.values, color: colorA, opacity: 0.25 });
          if (avgB.filled > 0) series.push({ values: avgB.values, color: colorB, opacity: 0.25 });
          radarBlock = '<section class="card detail-card radar-card">'
            + '<h3>风味维度叠加对比</h3>'
            + '<div class="radar-legend">'
            + '<span><i style="background:' + esc(colorA) + '"></i>' + esc(a.name) + '</span>'
            + '<span><i style="background:' + esc(colorB) + '"></i>' + esc(b.name) + '</span>'
            + '</div>'
            + ui.flavorRadarSvg(axes, series)
            + '</section>';
        }
        if (avgA.filled > 0 || avgB.filled > 0) {
          const rows = axes.map(function (ax, axIdx) {
            const va = Number(avgA.values[ax.key] || 0);
            const vb = Number(avgB.values[ax.key] || 0);
            if (!va && !vb) return '';
            const winLeft = va > vb;
            const winRight = vb > va;
            return '<div class="pk-bar-row" style="--bar-i:' + axIdx + '">'
              + '<span class="pk-bar-val' + (winLeft ? ' is-win' : '') + '">' + (va ? va.toFixed(1) : '—') + '</span>'
              + '<div class="pk-bar-center"><small>' + esc(TJ.cleanFieldLabel(ax.label)) + '</small>'
              + '<div class="pk-bar-tracks">'
              + '<div class="pk-bar-half is-left"><span style="width:' + Math.min(100, va * 20) + '%;background:' + esc(TJ.safeColor(colorA)) + '"></span></div>'
              + '<div class="pk-bar-half is-right"><span style="width:' + Math.min(100, vb * 20) + '%;background:' + esc(TJ.safeColor(colorB)) + '"></span></div>'
              + '</div></div>'
              + '<span class="pk-bar-val' + (winRight ? ' is-win' : '') + '">' + (vb ? vb.toFixed(1) : '—') + '</span>'
              + '</div>';
          }).filter(Boolean).join('');
          if (rows) {
            sensoryBarBlock = '<section class="card detail-card"><h3>感官均值逐项对比（1–5）</h3><div class="pk-bars">' + rows + '</div></section>';
          }
        }
      }
    }

    // 合并 A 与 B 的所有品类专属字段（以及自定义字段）
    const fieldMap = Object.create(null);
    const fieldOrder = [];
    store.fieldsFor(a.categoryId, 'product').concat(store.fieldsFor(b.categoryId, 'product')).forEach(function (f) {
      if (!fieldMap[f.key]) {
        fieldMap[f.key] = TJ.cleanFieldLabel(f.label);
        fieldOrder.push(f.key);
      }
    });
    const craftRows = fieldOrder.map(function (key) {
      const va = a.fields && a.fields[key] !== undefined ? a.fields[key] : '';
      const vb = b.fields && b.fields[key] !== undefined ? b.fields[key] : '';
      return cmpRow(fieldMap[key], va, vb);
    }).filter(Boolean).join('');

    const unitA = TJ.unitPriceLabel(a.price, a.currency, a.spec, a.priceUnit);
    const unitB = TJ.unitPriceLabel(b.price, b.currency, b.spec, b.priceUnit);

    // 配料表对比与差异高亮
    const ingA = TJ.parseIngredients(a.ingredients);
    const ingB = TJ.parseIngredients(b.ingredients);
    let ingredientsBlock = '';
    if (ingA.length || ingB.length) {
      const setA = Object.create(null);
      const setB = Object.create(null);
      ingA.forEach(function (x) { setA[x.toLowerCase()] = true; });
      ingB.forEach(function (x) { setB[x.toLowerCase()] = true; });
      const common = ingA.filter(function (x) { return setB[x.toLowerCase()]; });
      const onlyA = ingA.filter(function (x) { return !setB[x.toLowerCase()]; });
      const onlyB = ingB.filter(function (x) { return !setA[x.toLowerCase()]; });
      const showDiff = ingA.length > 0 && ingB.length > 0;
      ingredientsBlock = '<section class="card detail-card">'
        + '<div class="card-head-inline"><h3>配料表对比</h3>'
        + (showDiff ? '<span class="muted small-meta">' + ingA.length + ' 项 vs ' + ingB.length + ' 项</span>' : '')
        + '</div>'
        + (showDiff && common.length
          ? '<div class="pk-ing-group"><span class="pk-ing-lbl">共同配料 (' + common.length + ')</span><div class="tags">'
            + common.map(function (x) { return '<span class="tag tag-common">' + esc(x) + '</span>'; }).join('')
            + '</div></div>'
          : '')
        + '<div class="pk-ing-cols">'
        + '<div class="pk-ing-col"><span class="pk-ing-lbl">' + esc(a.name) + (showDiff ? ' 独有' : '') + '</span>'
        + ((showDiff ? onlyA : ingA).length
          ? '<div class="tags">' + (showDiff ? onlyA : ingA).map(function (x) { return '<span class="tag' + (showDiff ? ' tag-diff-a' : '') + '">' + esc(x) + '</span>'; }).join('') + '</div>'
          : '<span class="muted small-meta">' + (showDiff ? '无独有项' : '未填') + '</span>')
        + '</div>'
        + '<div class="pk-ing-col"><span class="pk-ing-lbl">' + esc(b.name) + (showDiff ? ' 独有' : '') + '</span>'
        + ((showDiff ? onlyB : ingB).length
          ? '<div class="tags">' + (showDiff ? onlyB : ingB).map(function (x) { return '<span class="tag' + (showDiff ? ' tag-diff-b' : '') + '">' + esc(x) + '</span>'; }).join('') + '</div>'
          : '<span class="muted small-meta">' + (showDiff ? '无独有项' : '未填') + '</span>')
        + '</div></div></section>';
    }

    function cmpRow(label, va, vb) {
      if (!va && !vb) return '';
      const saVal = String(va || '');
      const sbVal = String(vb || '');
      const diffCls = saVal && sbVal && saVal !== sbVal ? ' is-diff' : '';
      return '<div class="pk-row' + diffCls + '"><span class="pk-label">' + esc(label) + '</span>'
        + '<div class="pk-cells"><div>' + esc(saVal || '—') + '</div><div>' + esc(sbVal || '—') + '</div></div></div>';
    }

    const extraRows = [
      cmpRow('设计者/庄园', a.designer, b.designer),
      cmpRow('设计理念', a.intent, b.intent),
      cmpRow('备注/简介', a.description, b.description),
      cmpRow('标签', (a.tags || []).join('、'), (b.tags || []).join('、'))
    ].filter(Boolean).join('');

    return ui.backButton('回图鉴')
      + ui.header('横向对比', 'COMPARE', '并排对比规格、工艺、配料表与风味表现。')
      + '<div class="pk-heroes">'
      + (function () {
        const ctA = TJ.colorTheme(colorA, '#8A5A3C');
        const ctB = TJ.colorTheme(colorB, '#8A5A3C');
        return '<div class="pk-hero" style="background:' + esc(ctA.gradient) + ';color:' + esc(ctA.ink) + '"' + (ctA.isLight ? ' data-ink="dark"' : '') + ' data-nav="#product/' + esc(a.id) + '">'
          + '<small>' + esc(a.brand || store.categoryName(a.categoryId)) + '</small>'
          + '<b>' + esc(a.name) + '</b>'
          + '<span class="pk-score">' + esc(sa.avg ? sa.avg + ' 分' : '未评分') + (winA ? ' · 胜出' : '') + '</span></div>'
          + '<div class="pk-hero" style="background:' + esc(ctB.gradient) + ';color:' + esc(ctB.ink) + '"' + (ctB.isLight ? ' data-ink="dark"' : '') + ' data-nav="#product/' + esc(b.id) + '">'
          + '<small>' + esc(b.brand || store.categoryName(b.categoryId)) + '</small>'
          + '<b>' + esc(b.name) + '</b>'
          + '<span class="pk-score">' + esc(sb.avg ? sb.avg + ' 分' : '未评分') + (winB ? ' · 胜出' : '') + '</span></div>';
      })()
      + '</div>'
      + radarBlock
      + sensoryBarBlock
      + ingredientsBlock
      + (craftRows
        ? '<section class="card detail-card"><h3>工艺与品类特征</h3><div class="pk-table">' + craftRows + '</div></section>'
        : '')
      + '<section class="card detail-card">'
      + '<h3>基础与价格对照</h3>'
      + '<div class="pk-table">'
      + cmpRow('品类', store.categoryName(a.categoryId), store.categoryName(b.categoryId))
      + cmpRow('品牌', a.brand, b.brand)
      + cmpRow('规格', a.spec, b.spec)
      + cmpRow('参考价', TJ.formatPrice(a.price, a.currency, a.priceUnit), TJ.formatPrice(b.price, b.currency, b.priceUnit))
      + cmpRow('折合单价', unitA, unitB)
      + cmpRow('产地', a.origin, b.origin)
      + cmpRow('购买渠道', a.channel, b.channel)
      + cmpRow('赏味期', a.shelfDays ? a.shelfDays + ' 天' : '', b.shelfDays ? b.shelfDays + ' 天' : '')
      + cmpRow('品鉴次数', sa.count + ' 次', sb.count + ' 次')
      + cmpRow('再购率', sa.count ? TJ.percent(sa.repurchaseYes, sa.count) + '%' : '—', sb.count ? TJ.percent(sb.repurchaseYes, sb.count) + '%' : '—')
      + extraRows
      + '</div></section>'
      + '<div class="action-grid">'
      + '<button type="button" class="btn btn-primary" data-act="compare-poster" data-id-a="' + esc(a.id) + '" data-id-b="' + esc(b.id) + '">生成 PK 海报</button>'
      + '<button type="button" class="btn btn-ghost" data-act="restart-pk">换一组对比</button>'
      + '</div>'
      + (function () {
        const peers = store.products().filter(function (p) {
          return p.id !== a.id && p.id !== b.id && p.categoryId === a.categoryId;
        }).sort(function (x, y) {
          const sx = stats[x.id] ? stats[x.id].count : 0;
          const sy = stats[y.id] ? stats[y.id].count : 0;
          return sy - sx;
        }).slice(0, 3);
        if (!peers.length) return '';
        return '<div class="section-head"><span class="section-title">同品类一键换对手</span></div>'
          + '<div class="pk-suggest-row">'
          + peers.map(function (p) {
            return '<button type="button" class="mini-pill" data-nav="#compare/' + esc(a.id) + '/' + esc(p.id) + '">VS ' + esc(p.name || p.brand) + '</button>';
          }).join('')
          + '</div>';
      })();
  }

  function recordComparisonHtml(own, fields) {
    if (own.length < 2) return '';
    const scored = own.filter(function (r) { return Number(r.score) > 0; });
    const scores = scored.map(function (r) { return Number(r.score); });
    const maxScore = scores.length ? Math.max.apply(null, scores) : null;
    const minScore = scores.length ? Math.min.apply(null, scores) : null;
    const avgScore = scores.length ? (scores.reduce(function (s, n) { return s + n; }, 0) / scores.length).toFixed(1) : '--';
    const chrono = scored.slice().sort(function (a, b) {
      const byAt = String(a.at || '').localeCompare(String(b.at || ''));
      if (byAt !== 0) return byAt;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
    let trend = '待积累';
    if (chrono.length >= 2) {
      const diff = Number(chrono[chrono.length - 1].score) - Number(chrono[0].score);
      if (diff > 0) trend = '较首次 +' + diff;
      else if (diff < 0) trend = '较首次 ' + diff;
      else trend = '与首次持平';
    }

    const rows = own.slice(0, 8).map(function (rec) {
      const params = [];
      fields.forEach(function (field) {
        const v = rec.fields ? rec.fields[field.key] : '';
        if (v !== undefined && v !== null && v !== '' && params.length < 4) {
          params.push(TJ.cleanFieldLabel(field.label) + ' ' + v);
        }
      });
      if (!params.length && rec.price !== null && rec.price !== undefined && rec.price !== '') {
        params.push('¥' + TJ.money(rec.price));
      }
      const pct = Number(rec.score) > 0 ? Math.min(100, Number(rec.score) * 10) : 0;
      return '<div class="cmp-row is-clickable" data-nav="#record/' + esc(rec.id) + '">'
        + '<div class="cmp-top"><span>' + esc(TJ.formatDateTime(rec.at).slice(0, 10)) + '</span>'
        + '<b>' + esc(rec.score || '-') + ' 分</b></div>'
        + '<div class="cmp-track"><div class="cmp-fill" style="width:' + pct + '%"></div></div>'
        + (params.length ? '<small>' + esc(params.join(' · ')) + '</small>' : '')
        + '</div>';
    }).join('');

    const sparkHtml = (function () {
      if (chrono.length < 2) return '';
      const pts = chrono.slice(-10);
      const w = 310;
      const h = 84;
      const padX = 18;
      const padY = 18;
      const minV = Math.max(0, Math.min.apply(null, pts.map(function (r) { return Number(r.score); })) - 1);
      const maxV = Math.min(10, Math.max.apply(null, pts.map(function (r) { return Number(r.score); })) + 0.8);
      const span = Math.max(1, maxV - minV);
      const stepX = (w - padX * 2) / Math.max(1, pts.length - 1);
      const coords = pts.map(function (r, idx) {
        const s = Number(r.score);
        return {
          x: padX + idx * stepX,
          y: padY + (1 - (s - minV) / span) * (h - padY * 2),
          s: s
        };
      });
      const meanNum = pts.reduce(function (sum, r) { return sum + Number(r.score); }, 0) / pts.length;
      const meanY = padY + (1 - (meanNum - minV) / span) * (h - padY * 2);
      const linePts = coords.map(function (c) { return c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ');
      const areaD = 'M' + coords[0].x.toFixed(1) + ',' + (h - padY).toFixed(1) + ' '
        + coords.map(function (c) { return 'L' + c.x.toFixed(1) + ',' + c.y.toFixed(1); }).join(' ')
        + ' L' + coords[coords.length - 1].x.toFixed(1) + ',' + (h - padY).toFixed(1) + ' Z';
      const nodes = coords.map(function (c) {
        return '<circle cx="' + c.x.toFixed(1) + '" cy="' + c.y.toFixed(1) + '" r="3.5" fill="currentColor"/>'
          + '<text x="' + c.x.toFixed(1) + '" y="' + (c.y - 7).toFixed(1) + '" text-anchor="middle" class="cmp-spark-val">' + c.s + '</text>';
      }).join('');
      const firstDate = TJ.formatDateTime(pts[0].at).slice(5, 10);
      const lastDate = TJ.formatDateTime(pts[pts.length - 1].at).slice(5, 10);
      return '<div class="cmp-spark-wrap">'
        + '<svg viewBox="0 0 ' + w + ' ' + h + '" class="cmp-spark-svg" role="img" aria-label="同款历史评分趋势">'
        + '<line x1="' + padX + '" y1="' + meanY.toFixed(1) + '" x2="' + (w - padX) + '" y2="' + meanY.toFixed(1) + '" class="cmp-spark-mean"/>'
        + '<path d="' + areaD + '" fill="currentColor" fill-opacity="0.11"/>'
        + '<polyline points="' + linePts + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
        + nodes
        + '</svg>'
        + '<div class="cmp-spark-foot"><span>' + esc(firstDate) + '</span><span>历史走势 · 虚线均值 ' + meanNum.toFixed(1) + '</span><span>' + esc(lastDate) + '</span></div>'
        + '</div>';
    })();

    return '<div class="section-head"><span class="section-title">多次品鉴对比</span><span class="muted">' + esc(trend) + '</span></div>'
      + '<section class="card cmp-card">'
      + '<div class="cmp-summary">'
      + '<div><strong>' + esc(maxScore !== null ? maxScore : '--') + '</strong><span>最高</span></div>'
      + '<div><strong>' + esc(minScore !== null ? minScore : '--') + '</strong><span>最低</span></div>'
      + '<div><strong>' + esc(avgScore) + '</strong><span>均分</span></div>'
      + '</div>'
      + sparkHtml
      + '<div class="cmp-list">' + rows + '</div>'
      + '</section>';
  }

  function productDetailView(id, state) {
    const item = store.product(id);
    if (!item) return ui.emptyCard('产品不存在', '它可能已被删除。', 'tab', 'library', '回到图鉴');

    const fields = store.fieldsFor(item.categoryId, 'product');
    const recFields = store.fieldsFor(item.categoryId, 'record');
    const own = store.recordsOf(id);
    const ownPurchases = store.purchases().filter(function (entry) { return entry.productId === id; });
    const wished = Boolean(store.wishByProduct(id));
    const avg = store.averageScore(id);
    const color = store.productColor(item);
    const purchaseOpen = Boolean(state && state.purchaseOpenFor === id);
    const editingPurchase = purchaseOpen && state && state.editingPurchaseId
      ? ownPurchases.find(function (entry) { return entry.id === state.editingPurchaseId; }) || null
      : null;

    const sourceRaw = item.sourceType ? item.sourceType + (item.sourceNote ? ' · ' + item.sourceNote : '') : '';
    const sourceHtml = sourceRaw
      ? esc(sourceRaw).replace(/https?:\/\/[^\s)）]+/g, function (url) {
        const cleanUrl = url.replace(/&amp;/g, '&').replace(/[.,;，。；]+$/, '');
        const host = cleanUrl.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
        return '<button type="button" class="source-url-pill" data-act="copy-text" data-text="' + esc(cleanUrl) + '">'
          + esc(host) + ' · 复制</button>';
      })
      : '';
    const unitInfo = TJ.unitPriceInfo ? TJ.unitPriceInfo(item.price, item.currency, item.spec, item.priceUnit) : null;
    const unitPrice = unitInfo && !unitInfo.redundantUnit
      ? (unitInfo.packLabel && unitInfo.hasMeasure !== false ? unitInfo.packLabel + ' · ' + unitInfo.label : unitInfo.label)
      : '';
    const metaSpecs = [
      ui.spec('规格', item.spec),
      ui.spec('参考价', item.price !== null && item.price !== undefined && item.price !== ''
        ? TJ.formatPrice(item.price, item.currency, item.priceUnit) + (unitPrice ? '（约 ' + unitPrice + '）' : '') : ''),
      ui.spec('产地', item.origin),
      ui.spec('渠道', item.channel),
      ui.spec('设计者 / 庄园', item.designer),
      ui.spec('产季', item.harvest),
      ui.spec('包装设计', item.packaging)
    ].filter(Boolean).join('');

    const fieldSpecs = fields.filter(function (field) {
      return TJ.matchesFieldWhen(field, item.fields || {});
    }).map(function (field) {
      return ui.spec(TJ.cleanFieldLabel(field.label), item.fields ? item.fields[field.key] : '');
    }).filter(Boolean).join('');

    const bgSpecs = [
      item.description ? ui.spec('简介 / 备注', item.description, { wide: true }) : '',
      ui.spec('目标场景', item.scenario, { wide: true }),
      ui.spec('取舍', item.tradeoff, { wide: true }),
      sourceRaw ? ui.spec('来源', sourceRaw, { wide: true, html: sourceHtml }) : ''
    ].filter(Boolean).join('');
    const hasBg = Boolean(item.intent || bgSpecs);
    const ingList = TJ.parseIngredients(item.ingredients);

    return ui.backButton()
      + (function () {
        const ct = TJ.colorTheme(color, '#8A5A3C');
        const isSticker = Boolean(item.coverPhotoId && item.coverMode === 'sticker');
        const hasPhotoCover = Boolean(item.coverPhotoId && !isSticker);
        const isIllusHero = !hasPhotoCover && !isSticker;
        const cat = store.category(item.categoryId);
        const profile = cat ? cat.profile : 'generic';
        const form = (item.fields && item.fields.form) || item.packaging || '';
        const heroStyle = hasPhotoCover
          ? 'background-color:' + esc(ct.base)
          : 'background:' + esc(ct.gradient) + ';color:' + esc(ct.ink);
        const heroInk = !hasPhotoCover && ct.isLight ? ' data-ink="dark"' : '';
        const cls = 't-hero' + (hasPhotoCover ? ' has-cover' : '') + (isSticker || isIllusHero ? ' has-sticker' : '');
        return '<section class="' + cls + '" style="' + heroStyle + '"' + heroInk + '>'
          + (hasPhotoCover ? '<img class="hero-cover-img" data-photo-id="' + esc(item.coverPhotoId) + '" alt="">' : '')
          + (isSticker ? '<img class="hero-sticker-img" data-photo-id="' + esc(item.coverPhotoId) + '" alt="">' : '')
          + (isIllusHero ? '<div class="hero-sticker-img hero-sticker-illus">' + ui.coverIcon(profile, color, form, 96) + '</div>' : '');
      })()
      + '<div class="t-hero-top"><span class="eyebrow">' + esc(store.categoryPath(item.categoryId)) + '</span>'
      + (avg ? '<span class="hero-score' + (Number(avg) >= 9 ? ' is-high' : '') + '">' + esc(avg) + '<small>分</small>'
        + (Number(avg) >= 9 ? '<i class="score-seal" aria-hidden="true">典藏</i>' : '')
        + '</span>' : '')
      + '</div>'
      + '<h1>' + esc(item.name) + '</h1>'
      + '<p>' + esc([item.brand, item.designer, item.origin].filter(Boolean).join(' · ')) + '</p>'
      + '</section>'
      + '<div class="cover-manage-line">'
      + '<button type="button" class="cover-manage-pill" data-act="upload-product-cover" data-id="' + esc(id) + '">'
      + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h2l1.4-1.8a1 1 0 0 1 .8-.4h2.6a1 1 0 0 1 .8.4L15.5 5h2A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z"/><circle cx="12" cy="12" r="3.2"/></svg>'
      + '<span>' + (item.coverPhotoId ? '更换封面' : '添加产品封面') + '</span></button>'
      + (item.coverPhotoId
        ? '<button type="button" class="link-btn danger" data-act="clear-product-cover" data-id="' + esc(id) + '">移除</button>'
        : '')
      + '<button type="button" class="link-btn" data-act="duplicate-product" data-id="' + esc(id) + '">复制为新产品</button>'
      + '<button type="button" class="link-btn" data-act="quick-pk" data-id="' + esc(id) + '">同品类 PK</button>'
      + '</div>'
      + '<div class="action-grid action-two-primary">'
      + '<button type="button" class="btn btn-primary" data-act="record-product" data-id="' + esc(id) + '" data-agent-id="product-record-btn">记一次品鉴</button>'
      + '<button type="button" class="btn btn-ghost' + (wished ? ' is-wished' : '') + '" data-act="toggle-wish" data-id="' + esc(id) + '" data-agent-id="product-wish-btn">' + (wished ? '已在想尝' : '＋ 想尝') + '</button>'
      + '<button type="button" class="btn btn-dark" data-act="product-poster" data-id="' + esc(id) + '" data-agent-id="product-poster-btn">生成海报</button>'
      + '<button type="button" class="btn btn-ghost" data-act="edit-product" data-id="' + esc(id) + '" data-agent-id="product-edit-btn">编辑档案</button>'
      + '</div>'
      + (function () {
        const sct = TJ.colorTheme(store.productColor(item), '#8A5A3C');
        return '<button type="button" class="swatch-ribbon is-interactive" data-act="open-product-style-sheet" data-id="' + esc(id) + '" data-agent-id="product-style-btn" aria-label="更换封面或调整卡片主色">'
          + '<i style="background:' + esc(sct.stopA) + '"></i>'
          + '<i style="background:' + esc(sct.base) + '"></i>'
          + '<i style="background:' + esc(sct.stopB) + '"></i>'
          + '<span class="swatch-ribbon-code">' + esc(sct.base.toUpperCase()) + ' · 封面/配色 ›</span>'
          + '</button>';
      })()
      + '<section class="card detail-card">'
      + '<div class="card-head-inline"><h3>特征与参数</h3>'
      + '<button type="button" class="link-btn" data-act="edit-product" data-id="' + esc(id) + '">编辑档案</button>'
      + '</div>'
      + (fieldSpecs ? '<div class="specs">' + fieldSpecs + '</div>' : '')
      + (metaSpecs ? '<div class="specs' + (fieldSpecs ? ' specs-divider' : '') + '">' + metaSpecs + '</div>' : '')
      + (!fieldSpecs && !metaSpecs ? '<p class="muted small-meta">还没有填工艺与参数，点「编辑档案」按品类补全。</p>' : '')
      + ((item.tags || []).length
        ? '<div class="tags t-tags">' + item.tags.map(function (tag) {
          return '<button type="button" class="tag tag-btn" data-act="filter-tag" data-tag="' + esc(tag) + '">' + esc(tag) + '</button>';
        }).join('') + '</div>'
        : '')
      + '</section>'
      + '<section class="card detail-card">'
      + '<div class="card-head-inline"><h3>配料表</h3>'
      + '<button type="button" class="link-btn" data-act="edit-product" data-id="' + esc(id) + '">' + (ingList.length ? '编辑' : '＋ 添加') + '</button>'
      + '</div>'
      + (ingList.length
        ? '<div class="tags">' + ingList.map(function (ing) { return '<span class="tag tag-ingredient">' + esc(ing) + '</span>'; }).join('') + '</div>'
        : '<p class="muted small-meta">填上配料表后，在图鉴「PK 对比」里可一键对比共同项与差异项。</p>')
      + '</section>'
      + (hasBg
        ? '<section class="card detail-card">'
          + '<div class="card-head-inline"><h3>背景与备注</h3>'
          + '<button type="button" class="link-btn" data-act="edit-product" data-id="' + esc(id) + '">编辑</button></div>'
          + (item.intent ? '<p class="pre-text">' + esc(item.intent) + '</p>' : '')
          + (bgSpecs ? '<div class="specs' + (item.intent ? ' specs-divider' : '') + '">' + bgSpecs + '</div>' : '')
          + '</section>'
        : '')
      + (function () {
        const pst = store.pantryStatusOf(item);
        const curStock = pst && pst.stockCount !== null ? pst.stockCount : null;
        const openedLabel = pst && pst.openedAt
          ? ('已开封 ' + pst.daysOpen + ' 天' + (pst.daysLeft !== null ? (pst.daysLeft <= 0 ? ' · 已过赏味' : ' · 剩 ' + pst.daysLeft + ' 天') : ''))
          : '未标记开封';
        return '<div class="section-head"><span class="section-title">囤货与赏味期</span></div>'
          + '<section class="card pantry-card">'
          + '<div class="stock-controls">'
          + '<div><b style="font-size:13px">' + esc(openedLabel) + '</b>'
          + (item.barcode ? '<div class="muted" style="font-size:11px;margin-top:2px">条码 ' + esc(item.barcode) + '</div>' : '')
          + '</div>'
          + '<div class="stock-stepper">'
          + '<button type="button" data-act="stock-delta" data-id="' + esc(id) + '" data-delta="-1" aria-label="减一份">−</button>'
          + '<strong>' + (curStock !== null ? curStock + ' 份' : '未设') + '</strong>'
          + '<button type="button" data-act="stock-delta" data-id="' + esc(id) + '" data-delta="1" aria-label="加一份">＋</button>'
          + '</div></div>'
          + '<div class="cover-manage-line">'
          + '<button type="button" class="mini-pill" data-act="mark-opened" data-id="' + esc(id) + '">' + (pst && pst.openedAt ? '重置为今天开封' : '标记今天开封') + '</button>'
          + '<button type="button" class="link-btn" data-act="edit-product" data-id="' + esc(id) + '">设赏味期 / 条码</button>'
          + '</div></section>';
      })()
      + recordComparisonHtml(own, recFields)
      + '<div class="section-head"><span class="section-title">品鉴记录</span><span class="muted">' + own.length + ' 次</span></div>'
      + (own.length
        ? own.map(function (rec) { return ui.recordRow(rec); }).join('')
        : '<div class="card empty-inline">还没有品鉴记录，点上方「记一次品鉴」。</div>')
      + '<div class="section-head"><span class="section-title">购买记录</span>'
      + '<button type="button" class="section-link link-btn" data-act="toggle-purchase-form" data-id="' + esc(id) + '">'
      + (purchaseOpen ? '收起' : '＋ 记购买') + '</button></div>'
      + (purchaseOpen
        ? '<section class="card form-card purchase-inline-form">'
          + '<div class="two-col">'
          + '<div class="field"><label for="buy-at">日期</label><input id="buy-at" type="date" value="' + esc(editingPurchase ? String(editingPurchase.at || '').slice(0, 10) : TJ.today()) + '"></div>'
          + '<div class="field"><label for="buy-channel">渠道</label><input id="buy-channel" value="' + esc(editingPurchase ? (editingPurchase.channel || '') : (item.channel || '')) + '" placeholder="如：天猫 / 线下店"></div>'
          + '</div>'
          + '<div class="two-col">'
          + '<div class="field"><label for="buy-qty">数量</label><input id="buy-qty" type="number" min="1" step="1" inputmode="numeric" value="' + esc(editingPurchase ? (editingPurchase.quantity || 1) : 1) + '"></div>'
          + '<div class="field"><label for="buy-total">总价（' + esc(editingPurchase ? (editingPurchase.currency || item.currency || 'CNY') : (item.currency || 'CNY')) + '）</label><input id="buy-total" type="number" step="0.01" inputmode="decimal" value="' + esc(editingPurchase && editingPurchase.totalPrice !== null && editingPurchase.totalPrice !== undefined ? editingPurchase.totalPrice : (item.price !== null && item.price !== undefined ? item.price : '')) + '"></div>'
          + '</div>'
          + '<div class="field"><label for="buy-note">备注（可选）</label><input id="buy-note" value="' + esc(editingPurchase ? (editingPurchase.note || '') : '') + '" placeholder="规格、活动价等"></div>'
          + (editingPurchase
            ? '<div class="action-grid"><button type="button" class="btn btn-primary btn-small" data-act="save-purchase" data-id="' + esc(id) + '">保存修改</button>'
              + '<button type="button" class="btn btn-ghost btn-small" data-act="cancel-edit-purchase">取消</button></div>'
            : '<button type="button" class="btn btn-primary btn-small full" data-act="save-purchase" data-id="' + esc(id) + '">保存购买记录</button>')
          + '</section>'
        : '')
      + (ownPurchases.length
        ? ownPurchases.map(function (entry) {
          const qty = Number(entry.quantity || 1);
          const total = Number(entry.totalPrice || 0);
          const unit = qty > 1 && total > 0 ? ' · 均 ' + TJ.formatPrice(total / qty, entry.currency || item.currency) : '';
          return '<div class="card hub-row"><div class="hub-row-main"><b>'
            + esc(TJ.formatDateTime(entry.at).slice(0, 10) + (entry.channel ? ' · ' + entry.channel : ''))
            + '</b><span>' + esc(qty) + ' 件 · '
            + esc(TJ.formatPrice(entry.totalPrice, entry.currency || item.currency))
            + esc(unit)
            + (entry.note ? ' · ' + esc(entry.note) : '')
            + '</span></div>'
            + '<div class="hub-row-actions"><div class="row-sub-actions">'
            + '<button type="button" class="link-btn" data-act="edit-purchase" data-id="' + esc(entry.id) + '" data-product-id="' + esc(id) + '">编辑</button>'
            + '<button type="button" class="link-btn danger" data-act="delete-purchase" data-id="' + esc(entry.id) + '" data-product-id="' + esc(id) + '">移除</button>'
            + '</div></div></div>';
        }).join('')
        : (!purchaseOpen ? '<div class="card empty-inline">暂无购买记录，需要记账时点「＋ 记购买」。</div>' : ''))
      + '<div class="manage-links">'
      + '<button type="button" class="link-btn danger" data-act="delete-product" data-id="' + esc(id) + '">删除这个产品档案</button>'
      + '</div>';
  }

  // ---------- 表单：产品 ----------
  function productFormView(state) {
    const d = state.productDraft;
    const isEdit = Boolean(d.id);
    const cat = store.category(d.categoryId);
    const prof = (cat && TJ.PROFILES[cat.profile]) || TJ.PROFILES.generic;
    const ingPlaceholder = prof.ingredientsPlaceholder || '用顿号或逗号分隔，方便后续 PK 对比配料表';

    return ui.backButton()
      + ui.header(isEdit ? '编辑产品档案' : '新建产品档案', 'PRODUCT', '只填品类和名字就能存，工艺与配料表随选随显。')
      + '<div id="form-error"></div>'
      + '<section class="card form-card">'
      + '<div class="field"><label for="p-category">品类 *</label><select id="p-category">' + ui.categoryOptions(d.categoryId) + '</select></div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="p-brand">品牌 *</label><input id="p-brand" value="' + esc(d.brand) + '" placeholder="如：光明 / 日清"></div>'
      + '<div class="field"><label for="p-name">产品名称 *</label><input id="p-name" value="' + esc(d.name) + '" placeholder="如：致优 / 合味道"></div>'
      + '</div>'
      + '<div id="category-fields" class="category-fields-top">'
      + productCategoryFieldsHtml(d.categoryId, d.fields)
      + '</div>'
      + '<div class="field"><label for="p-ingredients">配料表（推荐填，方便 PK 对比）</label>'
      + '<textarea id="p-ingredients" rows="2" placeholder="' + esc(ingPlaceholder) + '">' + esc(d.ingredients || '') + '</textarea></div>'
      + '<div class="three-col">'
      + '<div class="field"><label for="p-spec">规格</label><input id="p-spec" value="' + esc(d.spec) + '" placeholder="如 1L / 2排4杯"></div>'
      + '<div class="field"><label for="p-price">参考价</label><input id="p-price" type="number" step="0.01" inputmode="decimal" value="' + esc(d.price) + '"></div>'
      + '<div class="field"><label for="p-price-unit">单位</label><input id="p-price-unit" value="' + esc(d.priceUnit) + '" placeholder="如 12盒 / 一排"></div>'
      + '</div>'
      + '<div id="p-unit-price-preview" class="hint price-preview-hint">'
      + esc(TJ.unitPricePreviewText ? TJ.unitPricePreviewText(d.price, d.currency, d.spec, d.priceUnit) : '')
      + '</div>'
      + '<div class="field"><label>图鉴底色</label>' + ui.colorSwatches(d.color || store.categoryColor(d.categoryId), 'p-color', 'pick-product-color') + '</div>'
      + '<div class="field"><label>产品封面（可选）</label>'
      + '<div class="draft-cover-row">'
      + (d.coverPhotoId
        ? (function () {
          const ct = TJ.colorTheme(d.color || store.categoryColor(d.categoryId));
          const st = 'background:' + esc(ct.gradient);
          return '<span class="draft-cover-preview' + (d.coverMode === 'sticker' ? ' is-sticker' : '') + '" style="' + st + '">'
            + '<img data-photo-thumb="' + esc(d.coverPhotoId) + '" alt=""></span>';
        })()
        : '')
      + '<button type="button" class="btn btn-ghost btn-small draft-cover-btn" data-act="upload-product-cover" data-id="' + esc(d.id || '__draft__') + '">'
      + (d.coverPhotoId ? '更换封面 / 白边' : '＋ 导入贴纸或产品图')
      + '</button>'
      + (d.coverPhotoId ? '<button type="button" class="link-btn danger" data-act="clear-product-cover" data-id="' + esc(d.id || '__draft__') + '">移除</button>' : '')
      + '</div>'
      + '</div>'
      + '<div class="field"><label for="p-tags">标签（可选）</label>'
      + '<input id="p-tags" value="' + esc(d.tags) + '" placeholder="逗号分隔，如：清淡，回购，便携"></div>'
      + (!isEdit
        ? '<label class="check wish-check"><input id="p-add-wish" type="checkbox"' + (d.addWish ? ' checked' : '') + '>'
          + '<span>保存后顺便加入「想尝」清单（还没喝/吃过）</span></label>'
        : '')
      + '</section>'
      + '<button type="button" class="btn btn-ghost full toggle-btn" data-act="toggle-product-more">'
      + (d.more ? '收起更多可选信息 ▲' : '更多可选信息（产地、渠道、囤货、条码、备注理念） ▼')
      + '</button>'
      + (d.more
        ? '<section class="card form-card">'
          + '<div class="two-col">'
          + '<div class="field"><label for="p-origin">产地</label><input id="p-origin" value="' + esc(d.origin) + '"></div>'
          + '<div class="field"><label for="p-channel">购买渠道</label><input id="p-channel" value="' + esc(d.channel) + '"></div>'
          + '</div>'
          + '<div class="two-col">'
          + '<div class="field"><label for="p-currency">币种</label><input id="p-currency" value="' + esc(d.currency || 'CNY') + '"></div>'
          + '<div class="field"><label for="p-harvest">产季 / 版本</label><input id="p-harvest" value="' + esc(d.harvest) + '"></div>'
          + '</div>'
          + '<div class="three-col">'
          + '<div class="field"><label for="p-stock">剩余份数</label><input id="p-stock" type="number" min="0" step="1" inputmode="numeric" value="' + esc(d.stockCount === null || d.stockCount === undefined ? '' : d.stockCount) + '" placeholder="如 3"></div>'
          + '<div class="field"><label for="p-shelf-days">赏味期(天)</label><input id="p-shelf-days" type="number" min="1" step="1" inputmode="numeric" value="' + esc(d.shelfDays || '') + '" placeholder="如 30"></div>'
          + '<div class="field"><label for="p-opened-at">开封日</label><input id="p-opened-at" type="date" value="' + esc(d.openedAt || '') + '"></div>'
          + '</div>'
          + '<div class="field"><label for="p-barcode">商品条码（可选，扫码查重用）</label>'
          + '<div class="barcode-input-row"><input id="p-barcode" inputmode="numeric" value="' + esc(d.barcode || '') + '" placeholder="如 6901234567890">'
          + '<button type="button" class="mini-pill" data-act="open-barcode">扫码</button></div></div>'
          + '<div class="field"><label for="p-designer">设计者 / 主理人 / 庄园</label>'
          + '<input id="p-designer" value="' + esc(d.designer) + '" placeholder="选填"></div>'
          + '<div class="field"><label for="p-packaging">包装说明</label><input id="p-packaging" value="' + esc(d.packaging) + '" placeholder="选填"></div>'
          + '<div class="field"><label for="p-description">简介 / 备注</label><textarea id="p-description" placeholder="选填">' + esc(d.description) + '</textarea></div>'
          + '<div class="field"><label for="p-intent">设计理念（选填）</label><textarea id="p-intent" placeholder="选填">' + esc(d.intent) + '</textarea></div>'
          + '<div class="field"><label for="p-scenario">目标场景（选填）</label><input id="p-scenario" value="' + esc(d.scenario) + '"></div>'
          + '<div class="field"><label for="p-tradeoff">取舍（选填）</label><input id="p-tradeoff" value="' + esc(d.tradeoff) + '"></div>'
          + '<div class="two-col">'
          + '<div class="field"><label for="p-source-type">来源类型</label><select id="p-source-type"><option value="">未填</option>'
          + TJ.SOURCE_TYPES.map(function (type) {
            return '<option value="' + esc(type) + '"' + (d.sourceType === type ? ' selected' : '') + '>' + esc(type) + '</option>';
          }).join('')
          + '</select></div>'
          + '<div class="field"><label for="p-source-note">来源说明</label><input id="p-source-note" value="' + esc(d.sourceNote) + '"></div>'
          + '</div>'
          + '<div class="manage-links"><button type="button" class="link-btn" data-act="open-settings" data-tab="schema">管理分类与自定义字段</button></div>'
          + '</section>'
        : '')
      + '<button type="button" class="btn btn-primary full save-btn" data-act="save-product">保存档案</button>';
  }

  function productCategoryFieldsHtml(categoryId, values) {
    const cur = values || {};
    const fields = store.fieldsFor(categoryId, 'product').filter(function (field) {
      return TJ.matchesFieldWhen(field, cur);
    });
    if (!fields.length) {
      return '<div class="empty-inline bare">这个品类还没有专属字段，可在「设置 / 分类」里按需添加。</div>';
    }
    return '<div class="fields-section-title">' + esc(store.categoryName(categoryId)) + '专属特征</div>'
      + fields.map(function (field) {
        return ui.fieldInput(field, cur[field.key], 'pf_');
      }).join('');
  }

  // ---------- 表单：品鉴记录 ----------
  function recordProductPickerHtml(d) {
    const selected = d.productId ? store.product(d.productId) : null;
    if (selected && !d.changingProduct && !d.quickCreate) {
      const ct = TJ.colorTheme(store.productColor(selected), '#8A5A3C');
      const hasCover = Boolean(selected.coverPhotoId);
      const isSticker = hasCover && selected.coverMode === 'sticker';
      const thumbStyle = 'background:' + esc(ct.gradient);
      return '<div class="selected-product" style="border-left-color:' + esc(store.productColor(selected)) + '">'
        + (hasCover
          ? '<span class="selected-product-thumb' + (isSticker ? ' is-sticker' : '') + '" style="' + thumbStyle + '">'
            + '<img data-photo-thumb="' + esc(selected.coverPhotoId) + '" alt=""></span>'
          : '')
        + '<div class="selected-product-main">'
        + ui.badge(selected.categoryId)
        + '<b>' + esc(store.productTitle(selected)) + '</b>'
        + (selected.origin || selected.packaging
          ? '<span>' + esc([selected.packaging, selected.origin].filter(Boolean).join(' · ')) + '</span>' : '')
        + '</div>'
        + '<div class="selected-product-actions">'
        + '<button type="button" class="mini-pill" data-act="upload-product-cover" data-id="' + esc(selected.id) + '">' + (hasCover ? '换封面' : '产品封面') + '</button>'
        + '<button type="button" class="mini-pill" data-act="change-record-product">更换</button>'
        + '</div>'
        + '</div>';
    }

    if (d.quickCreate) {
      return '<div class="quick-create-box">'
        + '<div class="card-head-inline"><b>当场新建产品并记录</b>'
        + '<button type="button" class="link-btn" data-act="cancel-quick-create">改选已有</button></div>'
        + '<div class="field"><label for="qc-category">品类 *</label>'
        + '<select id="qc-category">' + ui.categoryOptions(d.quickCategoryId || 'coffee') + '</select></div>'
        + '<div class="two-col">'
        + '<div class="field"><label for="qc-brand">品牌（可选）</label><input id="qc-brand" value="' + esc(d.quickBrand) + '" placeholder="如：瑞幸 / 自冲"></div>'
        + '<div class="field"><label for="qc-name">产品名 *</label><input id="qc-name" value="' + esc(d.quickName) + '" placeholder="如：生椰拿铁"></div>'
        + '</div>'
        + '<p class="hint">保存品鉴时会自动为你建好这份产品档案。</p>'
        + '</div>';
    }

    return '<div class="picker-box">'
      + '<div class="search picker-search"><span>⌕</span>'
      + '<input id="record-product-search" enterkeyhint="search" value="' + esc(d.productSearch || '') + '" placeholder="搜品牌、产品名或风味">'
      + '<button type="button" id="clear-picker-search" class="link-btn' + (d.productSearch ? '' : ' is-hidden') + '" data-act="clear-picker-search">清除</button>'
      + '</div>'
      + ui.categoryChips(d.categoryFilter || 'all', 'picker-category')
      + '<div id="picker-list">' + recordPickerListHtml(d) + '</div>'
      + '<button type="button" class="btn btn-ghost full btn-small picker-create-btn" data-act="start-quick-create">＋ 没找到？当场新建产品直接记</button>'
      + '</div>';
  }

  function recordPickerListHtml(d) {
    const keyword = String(d.productSearch || '').trim().toLowerCase();
    const filterCat = d.categoryFilter || 'all';
    const lastTimes = store.latestRecordTimeByProduct();
    let list = store.products().filter(function (entry) {
      return store.inCategory(entry.categoryId, filterCat);
    });
    if (keyword) {
      list = list.filter(function (entry) {
        const hay = [
          store.productTitle(entry),
          entry.origin || '',
          entry.designer || '',
          (entry.tags || []).join(' ')
        ].join(' ').toLowerCase();
        return TJ.matchKeywords(hay, keyword);
      });
    }
    list = list.slice().sort(function (a, b) {
      const ta = lastTimes[a.id] || '';
      const tb = lastTimes[b.id] || '';
      if (ta !== tb) return tb.localeCompare(ta);
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });

    const limit = d.showAllProducts || keyword ? list.length : 10;
    const slice = list.slice(0, limit);
    if (!slice.length) {
      return '<div class="empty-inline bare">没找到匹配的产品，点下面按钮当场新建。</div>';
    }
    return '<div class="picker-items">'
      + slice.map(function (entry) {
        const color = store.productColor(entry);
        const recentTag = lastTimes[entry.id] ? '最近记过' : '';
        return '<button type="button" class="picker-item" data-act="pick-record-product" data-id="' + esc(entry.id) + '">'
          + '<span class="picker-dot" style="background:' + esc(color) + '"></span>'
          + '<span class="picker-text"><b>' + esc(store.productTitle(entry)) + '</b>'
          + '<small>' + esc([store.categoryName(entry.categoryId), entry.packaging, recentTag].filter(Boolean).join(' · ')) + '</small></span>'
          + '<span class="picker-go">选择</span></button>';
      }).join('')
      + (list.length > limit
        ? '<button type="button" class="link-btn show-more-btn" data-act="picker-show-all">展开全部 ' + list.length + ' 款</button>'
        : '')
      + '</div>';
  }

  function computeBrewRatio(fields) {
    if (!fields) return '';
    const dose = Number(fields.dose);
    const water = Number(fields.water);
    if (!Number.isFinite(dose) || !Number.isFinite(water) || dose <= 0 || water <= 0) return '';
    const r = water / dose;
    return '1 : ' + (r % 1 ? r.toFixed(1) : String(r));
  }

  function recordCategoryFieldsHtml(d) {
    const prod = d.quickCreate ? null : (d.productId ? store.product(d.productId) : null);
    const categoryId = d.quickCreate
      ? (d.quickCategoryId || 'coffee')
      : store.categoryOfProduct(d.productId);
    if (!categoryId) {
      return '<div class="empty-inline bare">选定产品后，会显示该品类的专属记录项。</div>';
    }
    const prodCtx = prod && prod.fields ? prod.fields : {};
    const fields = store.fieldsFor(categoryId, 'record').filter(function (field) {
      return TJ.matchesFieldWhen(field, prodCtx);
    });
    if (!fields.length) {
      return '<div class="empty-inline bare">该品类暂无需填写的专属记录项。</div>';
    }
    const hasDoseWater = fields.some(function (f) { return f.key === 'dose'; }) && fields.some(function (f) { return f.key === 'water'; });
    const ratio = hasDoseWater ? computeBrewRatio(d.fields) : '';
    const catObj = store.category(categoryId);
    const profKey = catObj ? catObj.profile : 'generic';
    const visKeySet = Object.create(null);
    fields.forEach(function (f) { visKeySet[f.key] = true; });
    const presets = (TJ.BREW_PRESETS && TJ.BREW_PRESETS[profKey] ? TJ.BREW_PRESETS[profKey] : []).filter(function (pr) {
      return Object.keys(pr.fields).filter(function (k) { return visKeySet[k]; }).length >= 2;
    });
    const presetHtml = presets.length
      ? '<div class="brew-preset-row" role="group" aria-label="快捷参数模板">'
        + '<span class="brew-preset-lbl">快捷模板</span>'
        + presets.map(function (pr) {
          return '<button type="button" class="brew-preset-pill" data-act="apply-brew-preset" data-profile="' + esc(profKey) + '" data-preset="' + esc(pr.id) + '">'
            + esc(pr.label) + '</button>';
        }).join('')
        + '</div>'
      : '';
    return '<div class="fields-section-title">' + esc(store.categoryName(categoryId)) + '专属项'
      + (hasDoseWater ? '<span id="brew-ratio-hint" class="ratio-pill' + (ratio ? '' : ' is-hidden') + '">粉水比 ' + esc(ratio) + '</span>' : '')
      + '</div>'
      + presetHtml
      + fields.map(function (field) {
        return ui.fieldInput(field, d.fields ? d.fields[field.key] : '', 'rf_');
      }).join('');
  }

  function recordTimerLabel(d) {
    const prod = d.quickCreate ? null : (d.productId ? store.product(d.productId) : null);
    const categoryId = d.quickCreate
      ? (d.quickCategoryId || 'coffee')
      : store.categoryOfProduct(d.productId);
    if (!categoryId) return '';
    const cat = store.category(categoryId);
    const profileKey = cat ? cat.profile : 'generic';
    const form = prod ? ((prod.fields && prod.fields.form) || prod.packaging || '') : '';
    return TJ.timerLabelFor(profileKey, form);
  }

  function quickNotesHtml(d) {
    const categoryId = d.quickCreate
      ? (d.quickCategoryId || 'coffee')
      : (store.categoryOfProduct(d.productId) || (d.categoryFilter && d.categoryFilter !== 'all' ? d.categoryFilter : ''));
    const cat = categoryId ? store.category(categoryId) : null;
    const profileKey = (cat && TJ.QUICK_NOTES[cat.profile]) ? cat.profile : 'generic';
    const notes = TJ.QUICK_NOTES[profileKey] || TJ.QUICK_NOTES.generic;
    const currentText = String(d.feel || '');
    return notes.map(function (note) {
      const active = currentText.indexOf(note) !== -1;
      return '<button type="button" class="quick-note-pill' + (active ? ' active' : '') + '" data-act="append-quick-note" data-note="' + esc(note) + '">'
        + esc(note) + '</button>';
    }).join('');
  }

  function recordFormView(state) {
    const d = state.recordDraft;
    const isEdit = Boolean(d.id);
    const matchedWish = d.wishId ? store.wish(d.wishId) : (d.productId ? store.wishByProduct(d.productId) : null);

    return ui.backButton()
      + ui.header(isEdit ? '编辑品鉴记录' : '记一次品鉴', 'TASTING', '选产品、打分、点几个标签就能存。')
      + '<div id="form-error"></div>'
      + '<section class="card form-card">'
      + '<div class="field"><label>产品 *</label>' + recordProductPickerHtml(d) + '</div>'
      + '<div class="field"><label>评分 1–10 * <span class="range-value">' + (d.score ? esc(d.score) + ' / 10' : '未选') + '</span></label>'
      + ui.scorePicker(d.score) + '</div>'
      + '<div class="field"><label>再购意愿</label>' + ui.repurchasePicker(d.repurchase) + '</div>'
      + '<div class="field"><label for="r-feel">个人感受</label>'
      + '<div id="quick-notes-wrap" class="template-chips quick-notes-top">' + quickNotesHtml(d) + '</div>'
      + '<textarea id="r-feel" placeholder="这一口让你想到什么？和设计者的预期一致吗？">' + esc(d.feel) + '</textarea></div>'
      + '<div class="field"><label for="r-at">时间 *</label>'
      + '<input id="r-at" type="datetime-local" value="' + esc(d.at || TJ.nowLocal()) + '"></div>'
      + '<div class="field"><label>照片 <span class="upload-count" id="photo-count-pill">' + (d.photos ? d.photos.length : 0) + ' / 3</span></label>'
      + '<button type="button" class="glass-upload-zone" data-act="pick-record-photo">'
      + '<span class="upload-icon-circle">'
      + '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h2l1.4-1.8a1 1 0 0 1 .8-.4h2.6a1 1 0 0 1 .8.4L15.5 5h2A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z"/><circle cx="12" cy="12" r="3.4"/></svg>'
      + '</span>'
      + '<span class="upload-text"><b>添加品鉴照片</b><small>轻点从相册选择或拍照，自动生成轻量缩略图</small></span>'
      + '</button>'
      + '<input id="photo-input" class="sr-file-input" type="file" accept="image/*" multiple>'
      + '<div id="photo-thumbs" class="thumbs"></div></div>'
      + (function () {
        const tLabel = recordTimerLabel(d);
        return '<div id="timer-strip-wrap" class="timer-strip' + (tLabel ? '' : ' is-hidden') + '">'
          + '<div class="timer-left">'
          + '<svg class="timer-ring" viewBox="0 0 36 36" aria-hidden="true">'
          + '<circle class="timer-ring-track" cx="18" cy="18" r="15"/>'
          + '<circle class="timer-ring-fill" id="timer-ring-fill" cx="18" cy="18" r="15" pathLength="100"/>'
          + '</svg>'
          + '<div class="timer-readout"><span class="timer-label" id="brew-timer-label">' + esc(tLabel || '冲煮 / 浸泡计时') + '</span><strong id="brew-timer-display">00:00</strong></div>'
          + '</div>'
          + '<div class="timer-actions">'
          + '<button type="button" class="mini-pill primary" id="brew-timer-toggle" data-act="timer-toggle">开始</button>'
          + '<button type="button" class="mini-pill" data-act="timer-reset">重置</button>'
          + '<button type="button" class="mini-pill" data-act="timer-fill">填入</button>'
          + '</div></div>';
      })()
      + (matchedWish && !isEdit
        ? '<label class="check wish-check"><input id="r-remove-wish" type="checkbox"' + (d.removeWish ? ' checked' : '') + '>'
          + '<span>保存后将此项从「想尝」清单移出</span></label>'
        : '')
      + '</section>'
      + '<button type="button" class="btn btn-ghost full toggle-btn" id="record-more-toggle" data-act="toggle-record-more">'
      + (d.more ? '收起更多字段 ▲' : '展开更多（口味、香气、价格、品类专属项） ▼')
      + '</button>'
      + '<div class="accordion-panel' + (d.more ? ' is-open' : '') + '" id="record-more-panel"><div class="accordion-inner">'
      + '<section class="card form-card">'
      + '<div class="field"><label for="r-taste">口味口感</label><textarea id="r-taste" placeholder="层次、甜咸酸苦、顺滑度">' + esc(d.taste) + '</textarea></div>'
      + '<div class="field"><label for="r-aroma">香气</label><input id="r-aroma" value="' + esc(d.aroma) + '" placeholder="前中后段香气"></div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="r-price">本次价格</label><input id="r-price" type="number" step="0.01" inputmode="decimal" value="' + esc(d.price) + '"></div>'
      + '<div class="field"><label for="r-channel">本次渠道</label><input id="r-channel" value="' + esc(d.channel) + '"></div>'
      + '</div>'
      + '<div id="record-category-fields">' + recordCategoryFieldsHtml(d) + '</div>'
      + '</section>'
      + '</div></div>'
      + '<button type="button" class="btn btn-primary full save-btn" data-act="save-record">保存记录</button>';
  }

  function recordDetailView(id) {
    const item = store.record(id);
    if (!item) return ui.emptyCard('记录不存在', '它可能已被删除。', 'tab', 'records', '回到品鉴');
    const target = store.product(item.productId);
    const prodCtx = target && target.fields ? target.fields : {};
    const fields = target ? store.fieldsFor(target.categoryId, 'record').filter(function (field) {
      return TJ.matchesFieldWhen(field, prodCtx);
    }) : [];
    const cur = target ? target.currency : 'CNY';

    const brewRatio = computeBrewRatio(item.fields);
    const repurKey = item.repurchase || 'maybe';
    const repurBadge = TJ.REPURCHASE[repurKey]
      ? '<span class="repur-pill is-' + esc(repurKey) + '">' + esc(TJ.REPURCHASE[repurKey]) + '</span>'
      : '';
    const detailSpecs = [
      ui.spec('粉水比', brewRatio),
      ui.spec('口味口感', item.taste),
      ui.spec('香气', item.aroma),
      ui.spec('本次价格', item.price !== null && item.price !== undefined && item.price !== ''
        ? TJ.formatPrice(item.price, cur) : ''),
      ui.spec('本次渠道', item.channel)
    ].filter(Boolean).join('');

    const fieldSpecs = fields.map(function (field) {
      return ui.spec(TJ.cleanFieldLabel(field.label), item.fields ? item.fields[field.key] : '');
    }).filter(Boolean).join('');

    let targetThumbHtml = '';
    if (target && target.coverPhotoId) {
      const ct = TJ.colorTheme(store.productColor(target), '#8A5A3C');
      if (target.coverMode === 'sticker') {
        targetThumbHtml = '<span class="record-sticker-thumb" style="background:' + esc(ct.gradient) + '">'
          + '<img data-photo-thumb="' + esc(target.coverPhotoId) + '" alt=""></span>';
      } else {
        targetThumbHtml = '<img class="record-cover-thumb" data-photo-thumb="' + esc(target.coverPhotoId) + '" alt="">';
      }
    }

    let radarHtml = '';
    if (target) {
      const axes = ui.sensoryAxesFor(target.categoryId);
      const filled = axes.filter(function (a) { return Number(item.fields ? item.fields[a.key] : 0) > 0; });
      if (axes.length >= 3 && filled.length >= 3) {
        radarHtml = '<div class="radar-wrap">'
          + ui.flavorRadarSvg(axes, [{ values: item.fields || {}, color: store.productColor(target), opacity: 0.28 }])
          + '</div>';
      }
    }

    return ui.backButton()
      + '<section class="card detail-card">'
      + '<div class="record-detail-head">'
      + targetThumbHtml
      + '<div class="record-detail-title"><div class="hub-overline">' + ui.badge(target ? target.categoryId : '')
      + '<span>' + esc(TJ.formatDateTime(item.at)) + '</span></div>'
      + '<h2>' + esc(store.productTitle(target)) + '</h2>'
      + (repurBadge ? '<div class="record-repur-row">' + repurBadge + '</div>' : '')
      + '</div>'
      + '<div class="t-score' + (Number(item.score) >= 9 ? ' is-high' : '') + '"><span class="score-row-val">' + esc(item.score) + '<small>/10</small></span>'
      + (Number(item.score) >= 9 ? '<i class="score-seal is-inline" aria-hidden="true">极佳</i>' : '')
      + '</div>'
      + '</div>'
      + (item.feel ? '<p class="pre-text record-feel">' + esc(item.feel) + '</p>' : '')
      + radarHtml
      + (detailSpecs ? '<div class="specs">' + detailSpecs + '</div>' : '')
      + (fieldSpecs ? '<div class="specs specs-divider">' + fieldSpecs + '</div>' : '')
      + ((item.photos || []).length
        ? '<div class="photo-list">' + item.photos.map(function (photoId) {
          const isCover = Boolean(target && target.coverPhotoId === photoId);
          return '<div class="photo-tile">'
            + '<button type="button" data-act="view-photo" data-photo-id="' + esc(photoId) + '">'
            + '<img data-photo-id="' + esc(photoId) + '" alt="品鉴照片"></button>'
            + (target
              ? '<div class="photo-tile-actions">'
                + '<button type="button" class="cover-pick-btn' + (isCover ? ' is-on' : '') + '" data-act="set-product-cover" data-product-id="' + esc(target.id) + '" data-photo-id="' + esc(photoId) + '">'
                + (isCover ? '当前封面' : '设为封面') + '</button>'
                + '<button type="button" class="cover-pick-btn" data-act="cutout-record-photo" data-product-id="' + esc(target.id) + '" data-photo-id="' + esc(photoId) + '">贴纸白边</button>'
                + '</div>'
              : '')
            + '</div>';
        }).join('') + '</div>'
        : '')
      + '</section>'
      + '<div class="action-grid">'
      + (target ? '<button type="button" class="btn btn-primary" data-act="record-again" data-id="' + esc(target.id) + '" data-record-id="' + esc(id) + '">按此次参数再记</button>' : '')
      + '<button type="button" class="btn btn-dark" data-act="record-poster" data-id="' + esc(id) + '">生成海报</button>'
      + '</div>'
      + '<div class="detail-tool-row">'
      + '<button type="button" class="detail-tool-btn" data-act="edit-record" data-id="' + esc(id) + '">编辑记录</button>'
      + (target ? '<a class="detail-tool-btn" href="#product/' + esc(target.id) + '">产品档案</a>' : '')
      + '<button type="button" class="detail-tool-btn" data-act="new-record">再记一款</button>'
      + '</div>'
      + '<div class="manage-links">'
      + '<button type="button" class="link-btn danger" data-act="delete-record" data-id="' + esc(id) + '">删除这条记录</button>'
      + '</div>';
  }

  // ---------- 想尝 ----------
  function wishlistView(state) {
    const all = store.wishes();
    const catIds = TJ.unique(all.map(function (item) {
      const target = item.productId ? store.product(item.productId) : null;
      return target ? target.categoryId : item.categoryId;
    }).filter(Boolean));
    const filter = state.wishlistFilter || 'all';
    const sort = state.wishlistSort || 'priority';
    const filtered = all.filter(function (item) {
      if (filter === 'all') return true;
      const target = item.productId ? store.product(item.productId) : null;
      return store.inCategory(target ? target.categoryId : item.categoryId, filter);
    }).slice().sort(function (a, b) {
      if (sort === 'price') {
        const pa = a.targetPrice === null || a.targetPrice === undefined || a.targetPrice === '' ? Infinity : Number(a.targetPrice);
        const pb = b.targetPrice === null || b.targetPrice === undefined || b.targetPrice === '' ? Infinity : Number(b.targetPrice);
        if (pa !== pb) return pa - pb;
      } else if (sort === 'recent') {
        return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      }
      return (Number(a.priority || 2) - Number(b.priority || 2))
        || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    let highCount = 0;
    let cnyBudget = 0;
    let pricedCount = 0;
    const otherBudget = Object.create(null);
    all.forEach(function (item) {
      if (Number(item.priority || 2) === 1) highCount += 1;
      const pVal = Number(item.targetPrice);
      if (item.targetPrice !== null && item.targetPrice !== undefined && item.targetPrice !== '' && Number.isFinite(pVal) && pVal > 0) {
        const target = item.productId ? store.product(item.productId) : null;
        const cur = String((target && target.currency) || 'CNY').toUpperCase();
        if (cur === 'CNY') { cnyBudget += pVal; pricedCount += 1; }
        else { otherBudget[cur] = (otherBudget[cur] || 0) + pVal; }
      }
    });
    const otherBudgetNote = Object.keys(otherBudget).sort().map(function (c) {
      return TJ.formatPrice(otherBudget[c], c);
    }).join(' · ');
    const summaryBar = all.length >= 2
      ? '<div class="wish-summary-bar">'
        + '<span>共 <b>' + all.length + '</b> 项 · 高优先 <b>' + highCount + '</b></span>'
        + (pricedCount || otherBudgetNote
          ? '<span class="wish-budget">预计 ' + (pricedCount ? '<b>¥' + esc(TJ.money(cnyBudget)) + '</b>' : '')
            + (otherBudgetNote ? (pricedCount ? ' + ' : '') + esc(otherBudgetNote) : '') + '</span>'
          : '')
        + '</div>'
      : '';

    return ui.header(
      '想尝',
      'WISHLIST',
      '面、豆、茶、奶、气泡水，先收进这里。',
      '<button type="button" class="btn btn-primary btn-small" data-act="new-wish" data-agent-id="wishlist-new-wish">＋ 新增</button>'
    )
      + summaryBar
      + (catIds.length > 1 ? ui.categoryChips(filter, 'wishlist-category', { onlyIds: catIds }) : '')
      + (all.length
        ? '<div class="result-meta"><span>' + filtered.length + ' 条想尝</span>'
          + '<select id="wishlist-sort" data-agent-id="wishlist-sort">'
          + '<option value="priority"' + (sort === 'priority' ? ' selected' : '') + '>按优先级</option>'
          + '<option value="price"' + (sort === 'price' ? ' selected' : '') + '>按目标价</option>'
          + '<option value="recent"' + (sort === 'recent' ? ' selected' : '') + '>最新添加</option>'
          + '</select></div>'
        : '')
      + '<div class="list-gap">'
      + (filtered.length
        ? filtered.map(function (item) { return ui.wishRow(item); }).join('')
        : ui.emptyCard(
          all.length ? '这个分类下没有想尝' : '清单是空的',
          all.length ? '切换分类看看，或直接新增一条。' : '在图鉴里点「＋ 想尝」，或直接新增一条。',
          'new-wish', '', '＋ 新增想尝', 'bookmark'
        ))
      + '</div>';
  }

  function wishFormView(id) {
    const item = id ? store.wish(id) : null;
    const isEdit = Boolean(item);
    return ui.backButton()
      + ui.header(isEdit ? '编辑想尝' : '新增想尝', 'WISHLIST', '可关联已有产品，也可以先只记名字。')
      + '<div id="form-error"></div>'
      + '<section class="card form-card">'
      + '<div class="field"><label for="w-product">关联产品（可选）</label><select id="w-product"><option value="">不关联（先只记名字）</option>'
      + store.products().map(function (entry) {
        return '<option value="' + esc(entry.id) + '"' + (item && item.productId === entry.id ? ' selected' : '') + '>'
          + esc(store.categoryName(entry.categoryId) + ' · ' + store.productTitle(entry)) + '</option>';
      }).join('')
      + '</select></div>'
      + '<div class="field"><label for="w-category">品类</label><select id="w-category">'
      + ui.categoryOptions(item ? item.categoryId : 'coffee') + '</select></div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="w-brand">品牌</label><input id="w-brand" value="' + esc(item ? item.brand : '') + '"></div>'
      + '<div class="field"><label for="w-name">名称 *</label><input id="w-name" value="' + esc(item ? item.name : '') + '"></div>'
      + '</div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="w-priority">优先级</label><select id="w-priority">'
      + '<option value="1"' + (item && Number(item.priority) === 1 ? ' selected' : '') + '>高优先</option>'
      + '<option value="2"' + (!item || Number(item.priority) === 2 ? ' selected' : '') + '>普通</option>'
      + '<option value="3"' + (item && Number(item.priority) === 3 ? ' selected' : '') + '>备选</option>'
      + '</select></div>'
      + '<div class="field"><label for="w-target">目标价</label>'
      + '<input id="w-target" type="number" step="0.01" inputmode="decimal" value="' + esc(item && item.targetPrice !== null && item.targetPrice !== undefined ? item.targetPrice : '') + '"></div>'
      + '</div>'
      + '<div class="field"><label for="w-note">备注</label>'
      + '<input id="w-note" value="' + esc(item ? item.note : '') + '" placeholder="为什么想试？"></div>'
      + '</section>'
      + '<button type="button" class="btn btn-primary full save-btn" data-act="save-wish" data-id="' + esc(item ? item.id : '') + '">'
      + (isEdit ? '保存修改' : '加入清单') + '</button>'
      + (isEdit
        ? '<div class="manage-links"><button type="button" class="link-btn danger" data-act="delete-wish" data-id="' + esc(item.id) + '">移除这条想尝</button></div>'
        : '');
  }

  // ---------- 设置、分类与备份 ----------
  function settingsView(state) {
    const ordered = store.orderedCategories();
    const custom = store.customFields();
    const allProducts = store.products();
    const countByCat = Object.create(null);
    allProducts.forEach(function (item) {
      countByCat[item.categoryId] = (countByCat[item.categoryId] || 0) + 1;
    });

    const canShare = Boolean(window.TastingNative && window.TastingNative.canShare && window.TastingNative.canShare());
    const editingCat = state.editingCategoryId ? store.category(state.editingCategoryId) : null;
    const editingField = state.editingFieldId
      ? custom.find(function (f) { return f.id === state.editingFieldId; }) || null
      : null;
    const parentOpts = store.orderedCategories().filter(function (entry) {
      return !editingCat || !store.isSelfOrDescendant(editingCat.id, entry.item.id);
    }).map(function (entry) {
      const prefix = entry.depth > 0 ? '　'.repeat(entry.depth) + '· ' : '';
      const sel = editingCat && editingCat.parentId === entry.item.id ? ' selected' : '';
      return '<option value="' + esc(entry.item.id) + '"' + sel + '>' + esc(prefix + entry.item.name) + '</option>';
    }).join('');
    const cfType = editingField ? editingField.type : 'text';

    const themeMode = store.getTheme();
    const paperMode = store.getPaper ? store.getPaper() : 'amber';
    const isDarkActive = document.documentElement.getAttribute('data-theme') === 'dark';
    const activeTab = ['general', 'data', 'schema', 'advanced'].indexOf(state.settingsTab) >= 0 ? state.settingsTab : 'general';
    const tabBar = '<div class="seg-group settings-tab-bar" role="tablist" aria-label="设置分组">'
      + [
        ['general', '外观'],
        ['data', '数据备份'],
        ['schema', '分类字段'],
        ['advanced', '高级更新']
      ].map(function (pair) {
        const on = activeTab === pair[0];
        return '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="seg-btn' + (on ? ' active' : '') + '" data-act="settings-tab" data-value="' + pair[0] + '" data-agent-id="settings-tab-' + pair[0] + '">' + pair[1] + '</button>';
      }).join('')
      + '</div>';

    let tabBody = '';
    if (activeTab === 'general') {
      tabBody = '<div class="section-head"><span class="section-title">外观与纸张色系</span></div>'
      + '<section class="card form-card">'
      + '<div class="seg-group" role="radiogroup" aria-label="明暗模式">'
      + [['auto', '跟随系统'], ['light', '浅色纸感'], ['dark', '深色暗调']].map(function (pair) {
        return '<button type="button" class="seg-btn' + (themeMode === pair[0] ? ' active' : '') + '" data-act="set-theme" data-value="' + pair[0] + '">' + pair[1] + '</button>';
      }).join('')
      + '</div>'
      + '<div class="paper-palette-row' + (isDarkActive ? ' is-dim' : '') + '" role="radiogroup" aria-label="纸张色系">'
      + [
        ['amber', '暖纸琥珀', '#f6efe4', '#c64a2e'],
        ['matcha', '宣纸抹茶', '#eff3ea', '#3b6b4f'],
        ['seasalt', '海盐青雾', '#edf3f7', '#3b6480']
      ].map(function (p) {
        return '<button type="button" class="paper-chip' + (paperMode === p[0] ? ' active' : '') + '" data-act="set-paper" data-value="' + p[0] + '">'
          + '<i class="paper-chip-swatch" style="background:linear-gradient(135deg,' + p[2] + ' 48%,' + p[3] + ' 52%)"></i>'
          + '<span>' + p[1] + '</span></button>';
      }).join('')
      + '</div>'
      + '<p class="hint">' + (isDarkActive ? '当前为深色暗调（熏黑液态玻璃）；切回「浅色纸感」后上方三种纸张色系生效。' : '浅色下可自由切换三种编辑部纸张色系；深色模式采用暖碳黑底与熏黑液态玻璃。') + '</p>'
      + '</section>'
        + '<div class="section-head"><span class="section-title">本机数据概览</span></div>'
      + '<section class="card form-card about-card">'
      + '<div class="specs">'
      + ui.spec('版本', TJ.APP_VERSION)
      + ui.spec('产品档案', allProducts.length + ' 款')
      + ui.spec('品鉴记录', store.records().length + ' 条')
      + ui.spec('想尝清单', store.wishes().length + ' 条')
      + ui.spec('购买记录', store.purchases().length + ' 条')
      + ui.spec('自定义字段', custom.length + ' 个')
      + '</div>'
      + '<p class="hint">包名沿用原本地版，覆盖安装不会清除旧记录。系统返回键已与页内导航同步；外链只复制不跳转。</p>'
      + '</section>'
        + (function () { const speculative = store.speculativeCount(); const enrichOn = store.getIntentEnrichment(); return '<div class="section-head"><span class="section-title">设计理念来源</span></div>'
          + '<section class="card form-card">'
          + '<p class="section-note">内置产品若未填理念，会被自动补全一段「自己推测」的注记。当前共 ' + speculative + ' 款仍是原始推测文案；你改写过的理念不会被清空。自动补全' + (enrichOn ? '已开启' : '已关闭') + '。</p>'
          + '<div class="action-grid">'
          + '<button type="button" class="btn btn-ghost btn-small"' + (speculative ? '' : ' disabled') + ' data-act="clear-speculative-intents">清空原始推测文案</button>'
          + '<button type="button" class="btn btn-ghost btn-small" data-act="toggle-intent-enrich">' + (enrichOn ? '关闭自动补全' : '开启自动补全') + '</button>'
          + '</div>'
          + '</section>'; })();
    } else if (activeTab === 'data') {
      tabBody = '<div class="section-head"><span class="section-title">数据备份与恢复</span></div>'
      + '<section class="card form-card">'
      + '<p class="section-note">' + (canShare
        ? '已接入系统分享，导出时可直接发送到微信、文件管理器或网盘保存。换机或重装前建议做一次备份。'
        : '全部数据保存在本机浏览器/应用存储中，无网络也能用。换机或重装前建议导出备份 JSON。') + '</p>'
      + '<button type="button" class="btn btn-primary full" data-act="export-full-backup">'
      + (canShare ? '分享完整备份（含照片）' : '导出完整备份（含照片）') + '</button>'
      + '<div class="action-grid export-extra">'
      + '<button type="button" class="btn btn-ghost btn-small" data-act="download-backup">' + (canShare ? '文字备份' : '导出文字备份') + '</button>'
      + '<button type="button" class="btn btn-ghost btn-small" data-act="copy-backup">复制 JSON</button>'
      + '</div>'
      + '<div class="export-utility-row">'
      + '<button type="button" class="mini-pill" data-act="export-markdown">Markdown 手记</button>'
      + '<button type="button" class="mini-pill" data-act="export-csv">CSV 表格</button>'
      + '<button type="button" class="mini-pill" data-act="toggle-import">' + (state.showImport ? '收起恢复 ▲' : '从备份恢复 ▼') + '</button>'
      + '</div>'
      + (state.showImport
        ? '<div class="import-box">'
          + '<div class="seg-group import-mode-seg" role="radiogroup" aria-label="导入方式">'
          + '<button type="button" class="seg-btn' + (state.importMode !== 'replace' ? ' active' : '') + '" data-act="set-import-mode" data-value="merge">合并导入</button>'
          + '<button type="button" class="seg-btn' + (state.importMode === 'replace' ? ' active' : '') + '" data-act="set-import-mode" data-value="replace">覆盖恢复</button>'
          + '</div>'
          + '<p class="hint import-mode-hint">' + (state.importMode !== 'replace'
            ? '合并模式保留本机现有记录，仅新增缺失项或更新较新条目。'
            : '覆盖模式会用备份文件完全替换本机文字数据，建议先备份。') + '</p>'
          + '<div class="field"><label>备份文件（支持含照片备份）</label>'
          + '<button type="button" class="glass-file-btn" data-act="pick-backup-file">'
          + '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7a2 2 0 0 1 2-2h4.2l1.8 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/></svg>'
          + '<span id="backup-file-label">轻点选择 .json 备份文件</span>'
          + '</button>'
          + '<input id="backup-file" class="sr-file-input" type="file" accept=".json,application/json"></div>'
          + '<div class="field"><label for="backup-text">或粘贴备份 JSON</label><textarea id="backup-text" placeholder="粘贴导出的 JSON 内容"></textarea></div>'
          + '<button type="button" class="btn btn-dark full" data-act="import-backup">' + (state.importMode !== 'replace' ? '校验并合并' : '校验并覆盖恢复') + '</button>'
          + '</div>'
        : '')
      + '</section>'
        + '<div class="section-head"><span class="section-title">坚果云 WebDAV 云备份</span></div>'
      + (function () {
        const native = window.TastingNative;
        const hasWd = Boolean(native && native.webdavGetState);
        if (!hasWd) {
          return '<section class="card form-card">'
            + '<p class="section-note">坚果云 WebDAV 云备份仅在 Android 安装包内运行（原生 HTTPS 直连 <code>dav.jianguoyun.com</code>，无浏览器跨域限制，应用密码仅存本机私有存储，不入备份）。</p>'
            + '</section>';
        }
        let wd = { configured: false, account: '', hasPassword: false, dir: '品鉴手记备份', lastBackupAt: '', lastBackupName: '', lastBackupSize: 0, autoEnabled: true, lastAutoStatus: '' };
        try { wd = Object.assign(wd, JSON.parse(native.webdavGetState() || '{}')); } catch (err) { /* ignore */ }
        const lastInfo = wd.lastBackupAt
          ? (wd.lastBackupAt + ' · ' + (wd.lastBackupName || '') + (wd.lastBackupSize ? '（' + TJ.formatBytes(wd.lastBackupSize) + '）' : ''))
          : '尚未上传';
        const autoLabel = wd.autoEnabled ? '已开启（每日首启传文字 · 留 7 份）' : '已关闭';
        return '<section class="card form-card">'
          + '<p class="section-note">仅锁死官方域名 <code>dav.jianguoyun.com</code>；应用密码仅保存在本机应用私有目录，不会写入备份或 <code>localStorage</code>。获取路径：坚果云网页版 → 账户信息 → 安全选项 → 第三方应用管理 → 生成应用密码。</p>'
          + '<div class="specs">'
          + ui.spec('连接状态', wd.configured ? ('已配置 · ' + wd.account) : '未配置')
          + ui.spec('上次云备份', lastInfo)
          + (wd.configured ? ui.spec('每日自动备份', autoLabel, { wide: true }) : '')
          + '</div>'
          + (wd.configured && wd.lastAutoStatus ? '<p class="hint">' + esc(wd.lastAutoStatus) + '</p>' : '')
          + '<div class="field"><label for="wd-account">坚果云邮箱</label>'
          + '<input id="wd-account" type="email" autocomplete="username" value="' + esc(wd.account || '') + '" placeholder="your@email.com"></div>'
          + '<div class="two-col">'
          + '<div class="field"><label for="wd-password">应用密码</label>'
          + '<input id="wd-password" type="password" autocomplete="new-password" value="" placeholder="' + (wd.hasPassword ? '已保存，留空不变' : '第三方应用密码') + '"></div>'
          + '<div class="field"><label for="wd-dir">云端目录名</label>'
          + '<input id="wd-dir" value="' + esc(wd.dir || '品鉴手记备份') + '" placeholder="品鉴手记备份"></div>'
          + '</div>'
          + '<div id="webdav-status-box" class="hint ota-status-box"></div>'
          + '<div class="action-grid">'
          + '<button type="button" class="btn btn-primary btn-small" data-act="webdav-save-test">保存并测试连接</button>'
          + '<button type="button" class="btn btn-ghost btn-small"' + (wd.configured ? '' : ' disabled') + ' data-act="webdav-clear">清除凭据</button>'
          + '</div>'
          + (wd.configured
            ? '<div class="action-grid export-extra">'
              + '<button type="button" class="btn btn-ghost btn-small" data-act="webdav-backup-text">备份文字数据</button>'
              + '<button type="button" class="btn btn-dark btn-small" data-act="webdav-backup-full">完整备份（含照片）</button>'
              + '</div>'
              + '<div class="action-grid export-extra">'
              + '<button type="button" class="btn btn-ghost btn-small" data-act="webdav-toggle-auto">' + (wd.autoEnabled ? '关闭每日自动备份' : '开启每日自动备份') + '</button>'
              + '<button type="button" class="btn btn-ghost btn-small" data-act="webdav-list">查看云端备份</button>'
              + '</div>'
              + '<div id="webdav-list-box" class="webdav-list-box"></div>'
            : '')
          + '</section>';
      })()
        + (function () { const snap = store.snapshotInfo(); const auto = store.autoBackupInfo(); const usage = store.storageUsage(); return '<div class="section-head"><span class="section-title">恢复保护与自动备份</span></div>'
          + '<section class="card form-card">'
          + '<p class="section-note">每次导入或恢复前会自动保存一份本机快照；启动时若文字数据有变化，会自动更新一份不含照片的备份。</p>'
          + '<div class="specs">'
          + ui.spec('恢复前快照', snap ? TJ.formatDateTime(snap.savedAt) + '（' + snap.products + ' 款产品 / ' + snap.records + ' 条记录）' : '暂无')
          + ui.spec('自动备份', auto ? TJ.formatDateTime(auto.savedAt) + '（' + auto.products + ' 款产品 / ' + auto.records + ' 条记录）' : '暂无')
          + ui.spec('文字数据占用', TJ.formatBytes(usage.bytes) + ' / 约 5MB（' + usage.percent + '%）')
          + '</div>'
          + (usage.percent >= 70 ? '<p class="hint warn-hint">本机文字存储已用 ' + usage.percent + '%，建议导出备份并清理旧记录，避免写入失败。</p>' : '')
          + (snap && snap.changed ? '<p class="hint warn-hint">快照之后数据有改动，撤销会丢弃这些改动。</p>' : '')
          + '<div class="action-grid">'
          + '<button type="button" class="btn btn-ghost btn-small"' + (snap ? '' : ' disabled') + ' data-act="undo-restore">撤销上次恢复</button>'
          + '<button type="button" class="btn btn-ghost btn-small"' + (auto ? '' : ' disabled') + ' data-act="restore-auto-backup">从自动备份恢复</button>'
          + '</div>'
          + '</section>'; })()
        + '<div class="section-head"><span class="section-title">本机照片存储</span>'
      + '<button type="button" class="section-link link-btn" data-act="refresh-photo-stats">刷新</button></div>'
      + '<section class="card form-card" id="photo-stats-box">' + ui.loadingInline('正在统计本机照片…') + '</section>';
    } else if (activeTab === 'schema') {
      tabBody = '<div class="section-head"><span class="section-title">品类管理</span></div>'
      + '<section class="card form-card">'
      + ordered.map(function (entry) {
        const item = entry.item;
        const cnt = countByCat[item.id] || 0;
        const indent = entry.depth ? 'padding-left:' + (entry.depth * 18) + 'px' : '';
        return '<div class="settings-row" style="' + indent + '">'
          + '<span class="picker-dot" style="background:' + esc(TJ.safeColor(item.color)) + '"></span>'
          + '<div class="settings-row-main"><b>' + esc(item.name) + '</b>'
          + '<span>' + esc((TJ.PROFILES[item.profile] || TJ.PROFILES.generic).label) + '模板 · ' + cnt + ' 款'
          + (item.custom ? ' · 自定义' : '') + '</span></div>'
          + (item.custom
            ? '<div class="row-sub-actions">'
              + '<button type="button" class="link-btn" data-act="edit-category" data-id="' + esc(item.id) + '">编辑</button>'
              + '<button type="button" class="link-btn danger" data-act="delete-category" data-id="' + esc(item.id) + '">删除</button>'
              + '</div>'
            : '')
          + '</div>';
      }).join('')
      + '<div class="inner-divider">' + (editingCat ? '编辑分类：' + esc(editingCat.name) : '新增分类') + '</div>'
      + '<div class="field"><label for="c-name">名称 *</label><input id="c-name" value="' + esc(editingCat ? editingCat.name : '') + '" placeholder="例如：精酿啤酒 / 巧克力"></div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="c-parent">上级分类</label><select id="c-parent"><option value="">作为顶级分类</option>'
      + parentOpts + '</select></div>'
      + '<div class="field"><label for="c-profile">字段模板</label><select id="c-profile">'
      + Object.keys(TJ.PROFILES).map(function (key) {
        const sel = editingCat && editingCat.profile === key ? ' selected' : '';
        return '<option value="' + esc(key) + '"' + sel + '>' + esc(TJ.PROFILES[key].label) + '</option>';
      }).join('') + '</select></div>'
      + '</div>'
      + '<div class="field"><label>颜色</label>' + ui.colorSwatches(editingCat ? editingCat.color : '#8A5A3C', 'c-color', 'pick-category-color') + '</div>'
      + (editingCat
        ? '<div class="action-grid"><button type="button" class="btn btn-primary" data-act="save-category">保存修改</button>'
          + '<button type="button" class="btn btn-ghost" data-act="cancel-edit-category">取消编辑</button></div>'
        : '<button type="button" class="btn btn-ghost full" data-act="save-category">添加分类</button>')
      + '</section>'
        + '<div class="section-head"><span class="section-title">自定义字段</span></div>'
      + '<section class="card form-card">'
      + (custom.length
        ? custom.map(function (field) {
          const typeLabel = TJ.FIELD_TYPES[field.type] || field.type;
          const optsText = field.type === 'select' && field.options && field.options.length
            ? '（' + field.options.join('、') + '）' : '';
          return '<div class="settings-row"><div class="settings-row-main"><b>' + esc(field.label) + '</b>'
            + '<span>' + esc(store.categoryName(field.categoryId)) + ' · '
            + (field.where === 'product' ? '产品档案' : '品鉴记录') + ' · '
            + esc(typeLabel + optsText) + '</span></div>'
            + '<div class="row-sub-actions">'
            + '<button type="button" class="link-btn" data-act="edit-field" data-id="' + esc(field.id) + '">编辑</button>'
            + '<button type="button" class="link-btn danger" data-act="delete-field" data-id="' + esc(field.id) + '">删除</button>'
            + '</div></div>';
        }).join('')
        : '<div class="empty-inline bare">还没有自定义字段。</div>')
      + '<div class="inner-divider">' + (editingField ? '编辑字段：' + esc(editingField.label) : '添加字段') + '</div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="cf-category">所属分类</label><select id="cf-category">' + ui.categoryOptions(editingField ? editingField.categoryId : 'coffee') + '</select></div>'
      + '<div class="field"><label for="cf-where">归属位置</label><select id="cf-where">'
      + '<option value="product"' + (!editingField || editingField.where === 'product' ? ' selected' : '') + '>产品档案</option>'
      + '<option value="record"' + (editingField && editingField.where === 'record' ? ' selected' : '') + '>品鉴记录</option></select></div>'
      + '</div>'
      + '<div class="two-col">'
      + '<div class="field"><label for="cf-label">字段名 *</label><input id="cf-label" value="' + esc(editingField ? editingField.label : '') + '" placeholder="如：研磨度"></div>'
      + '<div class="field"><label for="cf-type">类型</label><select id="cf-type">'
      + '<option value="text"' + (cfType === 'text' ? ' selected' : '') + '>文本</option>'
      + '<option value="number"' + (cfType === 'number' ? ' selected' : '') + '>数字</option>'
      + '<option value="select"' + (cfType === 'select' ? ' selected' : '') + '>下拉选项</option></select></div>'
      + '</div>'
      + '<div class="field" id="cf-options-wrap" style="display:' + (cfType === 'select' ? 'block' : 'none') + '"><label for="cf-options">下拉选项（逗号分隔） *</label>'
      + '<input id="cf-options" value="' + esc(editingField && editingField.options ? editingField.options.join('，') : '') + '" placeholder="例如：冰，常温，热"></div>'
      + (editingField
        ? '<div class="action-grid"><button type="button" class="btn btn-primary" data-act="save-field">保存修改</button>'
          + '<button type="button" class="btn btn-ghost" data-act="cancel-edit-field">取消编辑</button></div>'
        : '<button type="button" class="btn btn-ghost full" data-act="save-field">添加字段</button>')
      + '</section>';
    } else {
      tabBody = (function () {
        if (!TJ.agent) return '';
        const mode = TJ.agent.getMode();
        const logs = TJ.agent.getLog().slice(0, 5);
        const webMcp = !TJ.agent.hasWebMcp()
          ? '容器未内置（仍支持 TJ_AGENT）'
          : (mode === 'off' ? '已关闭（未注册工具）' : (TJ.agent.isWebMcpRegistered && TJ.agent.isWebMcpRegistered() ? '已按当前权限自动注册' : '待启用'));
        return '<div class="section-head"><span class="section-title">AI Agent 操作接口</span>'
          + (logs.length ? '<button type="button" class="section-link link-btn" data-act="agent-clear-log">清空日志</button>' : '')
          + '</div>'
          + '<section class="card form-card">'
          + '<p class="section-note">向同页浏览器 Agent 开放语义节点树（<code>data-agent-id</code>）与受控接口 <code>window.TJ_AGENT</code>；手机外部对话 AI 可用下方工作台复制/粘贴执行。默认只读；写前仅留文字快照，删除照片不可通过快照恢复。</p>'
          + '<div class="seg-group" role="radiogroup" aria-label="AI Agent 权限" data-agent-id="settings-agent-mode">'
          + [['off', '关闭'], ['read', '只读'], ['write', '增改'], ['full', '含删除']].map(function (pair) {
            return '<button type="button" class="seg-btn' + (mode === pair[0] ? ' active' : '') + '" data-act="set-agent-mode" data-value="' + pair[0] + '">' + pair[1] + '</button>';
          }).join('')
          + '</div>'
          + '<div class="specs" style="margin-top:10px">'
          + ui.spec('接口版本', 'v1.0.0 · ' + TJ.agent.modeLabel(mode))
          + ui.spec('WebMCP', webMcp)
          + '</div>'
          + '<div class="action-grid" style="margin-top:10px">'
          + '<button type="button" class="btn btn-dark btn-small" data-act="open-agent-console" data-agent-id="settings-agent-console-btn">AI 指令工作台</button>'
          + '<button type="button" class="btn btn-ghost btn-small" data-act="copy-agent-prompt" data-agent-id="settings-agent-prompt-btn">复制 AI 说明</button>'
          + '</div>'
          + (logs.length
            ? '<div class="agent-log-list">' + logs.map(function (entry) {
              return '<div class="agent-log-row"><span>' + esc(entry.summary) + '</span><time>' + esc(TJ.formatDateTime(entry.at).slice(5, 16)) + '</time></div>';
            }).join('') + '</div>'
            : '<p class="hint">暂无 AI 操作记录。点击「复制 AI 说明」发给豆包/DeepSeek/Claude，再把生成的 JSON 贴进工作台即可批量整理数据。</p>')
          + '</section>';
      })()
        + '<div class="section-head"><span class="section-title">远程更新（GitHub / HTTPS）</span></div>'
      + (function () {
        const hasNativeOta = Boolean(window.TastingNative && window.TastingNative.checkOtaUpdate);
        let otaState = { activeVersion: '', nativeCode: 0, nativeName: TJ.APP_VERSION, manifestUrl: '' };
        if (hasNativeOta && window.TastingNative.getOtaState) {
          try { otaState = Object.assign(otaState, JSON.parse(window.TastingNative.getOtaState() || '{}')); } catch (err) { /* ignore */ }
        }
        const sources = Array.isArray(TJ.OTA_SOURCES) ? TJ.OTA_SOURCES : [{ label: '官方主源', url: TJ.DEFAULT_OTA_URL || '' }];
        const rawSaved = String(store.read(TJ.KEYS.otaUrl, '') || otaState.manifestUrl || TJ.DEFAULT_OTA_URL || '');
        const savedUrl = sources.some(function (s) { return s.url === rawSaved; }) ? rawSaved : sources[0].url;
        if (!hasNativeOta) {
          return '<section class="card form-card">'
            + '<p class="section-note">当前处于浏览器预览环境（已支持实时热刷新），远程热更新仅在 Android 安装包内生效。打包安装后已锁死官方更新源并启用 ECDSA P-256 签名校验。</p>'
            + '</section>';
        }
        const curLabel = otaState.activeVersion
          ? ('热更新 ' + otaState.activeVersion + '（内置 ' + (otaState.nativeName || TJ.APP_VERSION) + '）')
          : ('内置 ' + (otaState.nativeName || TJ.APP_VERSION) + '（原生 ' + (otaState.nativeCode || '?') + '）');
        const mismatch = Boolean(otaState.activeVersion && otaState.activeVersion !== TJ.APP_VERSION);
        return '<section class="card form-card">'
          + '<p class="section-note">原生端已锁死官方更新域并强制校验 ECDSA P-256 清单签名（<code>manifest.sig</code>）与逐文件 SHA-256，防止清单被篡改或误填恶意源；校验失败或启动异常自动回退内置版本。</p>'
          + '<div class="specs">'
          + ui.spec('实际运行', TJ.APP_VERSION)
          + ui.spec('当前资源', curLabel)
          + '</div>'
          + (mismatch ? '<p class="hint warn-hint">检测到资源包标记（' + esc(otaState.activeVersion) + '）与实际运行版本（' + esc(TJ.APP_VERSION) + '）不一致，请点「恢复内置版本」或升级最新 APK。</p>' : '')
          + '<div class="field ota-url-field"><label for="ota-manifest-url">官方更新源（已锁定）</label>'
          + '<select id="ota-manifest-url">'
          + sources.map(function (s) {
            return '<option value="' + esc(s.url) + '"' + (savedUrl === s.url ? ' selected' : '') + '>' + esc(s.label) + '</option>';
          }).join('')
          + '</select></div>'
          + '<div id="ota-status-box" class="hint ota-status-box"></div>'
          + '<div class="action-grid">'
          + '<button type="button" class="btn btn-primary btn-small" data-act="check-ota-update">检查更新</button>'
          + '<button type="button" class="btn btn-ghost btn-small"' + (otaState.activeVersion ? '' : ' disabled') + ' data-act="reset-ota-bundle">恢复内置版本</button>'
          + '</div>'
          + '</section>';
      })()
        + (function () {
        if (!(window.TastingNative && window.TastingNative.getCrashDiagnostics)) return '';
        let diag = null;
        try { diag = JSON.parse(window.TastingNative.getCrashDiagnostics() || 'null'); } catch (err) { diag = null; }
        if (!diag) return '';
        const lines = [
          '设备：' + [diag.brand, diag.model].filter(Boolean).join(' ') + ' · Android ' + (diag.release || '?') + ' (SDK ' + (diag.sdk || '?') + ')',
          '版本：原生 ' + (diag.nativeName || '?') + ' (' + (diag.nativeCode || '?') + ') · 前端 ' + TJ.APP_VERSION + (diag.activeOtaVersion ? ' · OTA ' + diag.activeOtaVersion : ' · 内置资源')
        ];
        let headline = '暂未捕获到异常崩溃记录';
        if (diag.lastUncaught && diag.lastUncaught.summary) {
          headline = '上次 Java 异常：' + String(diag.lastUncaught.summary).slice(0, 60);
          lines.push('', '[Java 未捕获异常 · ' + (diag.lastUncaught.time || '') + ']', diag.lastUncaught.summary);
          if (diag.lastUncaught.stack) lines.push(diag.lastUncaught.stack);
        }
        if (diag.lastRenderGone && diag.lastRenderGone.time) {
          const rgText = (diag.lastRenderGone.didCrash ? '渲染崩溃' : '系统回收') + ' · 次数 ' + (diag.lastRenderGone.count || 1)
            + ' · 优先级 ' + (diag.lastRenderGone.priority || '?') + (diag.lastRenderGone.ota ? ' · OTA ' + diag.lastRenderGone.ota : '');
          if (!diag.lastUncaught) headline = '上次 WebView 退出：' + rgText;
          lines.push('', '[WebView 渲染进程退出 · ' + diag.lastRenderGone.time + ']', rgText);
        }
        const exits = Array.isArray(diag.exitReasons) ? diag.exitReasons : [];
        if (exits.length) {
          lines.push('', '[系统退出原因（近 ' + exits.length + ' 次）]');
          exits.forEach(function (ex, idx) {
            const mem = (ex.pssMb || ex.rssMb) ? (' · 内存 PSS ' + (ex.pssMb || 0) + 'MB / RSS ' + (ex.rssMb || 0) + 'MB') : '';
            const proc = ex.process ? (' [' + ex.process + ']') : '';
            lines.push((idx + 1) + '. ' + (ex.time || '') + ' · ' + (ex.reasonLabel || ex.reason) + proc + ' (status ' + ex.status + ')' + mem);
            if (ex.description) lines.push('   ' + ex.description);
          });
          if (headline === '暂未捕获到异常崩溃记录' && exits[0].reasonLabel) {
            headline = '最近退出：' + exits[0].reasonLabel + (exits[0].time ? '（' + exits[0].time + '）' : '');
          }
        }
        const report = lines.join('\n');
        return '<div class="section-head"><span class="section-title">崩溃与退出诊断</span></div>'
          + '<section class="card form-card">'
          + '<p class="section-note">读取 Android 系统保留的真实退出原因（含原生/GPU 崩溃、内存回收、ANR）与未捕获异常，仅存本机不上传。</p>'
          + '<p class="hint">' + esc(headline) + '</p>'
          + '<pre class="diag-pre">' + esc(report) + '</pre>'
          + '<div class="action-grid">'
          + '<button type="button" class="btn btn-primary btn-small" data-act="copy-text" data-text="' + esc(report) + '">复制诊断报告</button>'
          + '<button type="button" class="btn btn-ghost btn-small" data-act="clear-diag">清除本地记录</button>'
          + '</div>'
          + '</section>';
      })();
    }

    return ui.backButton()
      + ui.header('设置与分类', 'SETTINGS', '按分组管理外观、备份、分类字段与高级功能。')
      + '<div id="form-error"></div>'
      + tabBar
      + tabBody;
  }

  TJ.views = {
    homeView: homeView,
    recordsView: recordsView,
    timelineResults: timelineResults,
    libraryView: libraryView,
    libraryResults: libraryResults,
    compareView: compareView,
    productDetailView: productDetailView,
    productFormView: productFormView,
    productCategoryFieldsHtml: productCategoryFieldsHtml,
    recordFormView: recordFormView,
    recordPickerListHtml: recordPickerListHtml,
    recordCategoryFieldsHtml: recordCategoryFieldsHtml,
    recordTimerLabel: recordTimerLabel,
    quickNotesHtml: quickNotesHtml,
    recordDetailView: recordDetailView,
    wishlistView: wishlistView,
    wishFormView: wishFormView,
    settingsView: settingsView
  };
})(window.TJ);
