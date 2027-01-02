/* 品鉴手记 — 常量与品类模板配置 */
window.TJ = window.TJ || {};

(function (TJ) {
  TJ.APP_VERSION = '2.13.3-local';
  TJ.OTA_SOURCES = [
    { label: 'GitHub Raw（主源，已验证可用）', url: 'https://raw.githubusercontent.com/Good2233/tasting-journal-ota/main/manifest.json' },
    { label: 'GitHub Pages（备源）', url: 'https://good2233.github.io/tasting-journal-ota/manifest.json' }
  ];
  TJ.DEFAULT_OTA_URL = TJ.OTA_SOURCES[0].url;

  // 再记一次时沿用的「制作/采购参数」键（评分与感官分不沿用，防止误存旧分）
  TJ.INHERIT_PARAM_KEYS = ['brew', 'dose', 'water', 'temp', 'time', 'vessel'];

  // 快捷冲煮 / 泡煮参数模板（仅填当前产品可见的字段）
  TJ.BREW_PRESETS = {
    coffee: [
      { id: 'pour_15', label: '手冲 1:15', fields: { brew: '手冲', dose: '15', water: '225', temp: '92', time: '2分30秒' } },
      { id: 'ice_pour', label: '冰手冲', fields: { brew: '手冲', dose: '16', water: '150', temp: '93', time: '2分10秒' } },
      { id: 'espresso', label: '意式 1:2', fields: { brew: '意式', dose: '18', water: '36', temp: '93', time: '28秒' } },
      { id: 'cold_brew', label: '冷萃', fields: { brew: '冷萃', dose: '15', water: '240', time: '12小时' } }
    ],
    noodle: [
      { id: 'boil_4', label: '浓香煮面', fields: { cookMethod: '煮', time: '4分' } },
      { id: 'steep_3', label: '标准泡面', fields: { cookMethod: '泡', time: '3分' } },
      { id: 'dry_mix', label: '干拌沥水', fields: { cookMethod: '拌', time: '3分30秒' } }
    ],
    tea: [
      { id: 'gongfu', label: '功夫热泡', fields: { temp: '100', time: '15秒', vessel: '盖碗' } },
      { id: 'cup_green', label: '杯泡绿茶', fields: { temp: '85', time: '2分', vessel: '玻璃杯' } },
      { id: 'tea_cold', label: '冷泡', fields: { temp: '4', time: '8小时', vessel: '冷泡瓶' } }
    ]
  };

  // 严格沿用既有存储键，确保覆盖安装后老数据完整保留。
  TJ.KEYS = {
    categories: 'tasting_categories_v1',
    customFields: 'tasting_custom_fields_v1',
    products: 'tasting_products_v1',
    records: 'tasting_records_v1',
    wishlist: 'tasting_wishlist_v1',
    purchases: 'tasting_purchases_v1',
    migrated: 'tasting_migrated_v1',
    enriched: 'tasting_enriched_v2',
    enrichedIntents: 'tasting_enriched_v3',
    recordDraft: 'tasting_record_draft_v1',
    editRecordDraft: 'tasting_edit_record_draft_v1',
    productDraft: 'tasting_product_draft_v1',
    lastRoute: 'tasting_last_route_v1',
    theme: 'tasting_theme_v1',
    backupMeta: 'tasting_backup_meta_v1',
    snapshot: 'tasting_snapshot_v1',
    autoBackup: 'tasting_autobackup_v1',
    intentEnrich: 'tasting_intent_enrich_v1',
    otaUrl: 'tasting_ota_url_v1'
  };

  TJ.PHOTO_DBS = ['tasting-journal-photos', 'noodle-journal-photos', 'coffee-journal-photos'];

  TJ.TABS = [
    { id: 'home', label: '首页', symbol: '◎' },
    { id: 'records', label: '品鉴', symbol: '▤' },
    { id: 'library', label: '图鉴', symbol: '⌕' },
    { id: 'wishlist', label: '想尝', symbol: '＋' }
  ];

  TJ.DEFAULT_CATEGORIES = [
    { id: 'drink', name: '饮品', parentId: '', profile: 'generic', color: '#647F9C' },
    { id: 'coffee', name: '咖啡', parentId: 'drink', profile: 'coffee', color: '#8A5A3C' },
    { id: 'tea', name: '茶', parentId: 'drink', profile: 'tea', color: '#568164' },
    { id: 'dairy', name: '乳品', parentId: 'drink', profile: 'dairy', color: '#B99351' },
    { id: 'soda', name: '碳酸饮料', parentId: 'drink', profile: 'soda', color: '#556F63' },
    { id: 'drink-other', name: '其他饮品', parentId: 'drink', profile: 'generic', color: '#6D6A91' },
    { id: 'food', name: '食品', parentId: '', profile: 'generic', color: '#C64A2E' },
    { id: 'noodle', name: '泡面', parentId: 'food', profile: 'noodle', color: '#C64A2E' },
    { id: 'food-other', name: '其他食品', parentId: 'food', profile: 'generic', color: '#9B7047' }
  ];

  TJ.PROFILES = {
    generic: { label: '通用', productFields: [], recordFields: [] },
    noodle: {
      label: '泡面',
      ingredientsPlaceholder: '例：小麦粉、棕榈油、食盐、脱水蔬菜、香辛料…（用顿号或逗号分隔）',
      timerLabel: '泡 / 煮计时',
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['袋面', '杯面', '碗面', '拌面', '桶面'] },
        { key: 'noodleTech', label: '面饼工艺', type: 'select', options: ['油炸面饼', '非油炸热风', '非油炸蒸煮', 'FD 冻干面', '半干鲜面', '乌冬湿面'] },
        { key: 'soupType', label: '汤型 / 味型', type: 'text' },
        { key: 'spice', label: '辣度 0-5', type: 'select', options: ['0', '1', '2', '3', '4', '5'] },
        { key: 'salt', label: '咸度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'seasoning', label: '料包配置', type: 'text' }
      ],
      recordFields: [
        { key: 'cookMethod', label: '做法', type: 'select', options: ['煮', '泡', '拌'] },
        { key: 'time', label: '泡 / 煮时间', type: 'text' },
        { key: 'soup', label: '汤底 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'noodle', label: '面条 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'topping', label: '配料 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    coffee: {
      label: '咖啡',
      ingredientsPlaceholder: '例：阿拉比卡咖啡豆 / 咖啡粉、水、生牛乳…',
      timerLabel: '萃取 / 冲煮计时',
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['咖啡豆', '咖啡粉', '挂耳', '冻干 / 速溶', '胶囊', '即饮'] },
        { key: 'roast', label: '烘焙度', type: 'select', options: ['极浅烘', '浅烘', '中浅烘', '中烘', '中深烘', '深烘'], when: { excludeForm: ['即饮'] } },
        { key: 'process', label: '处理法', type: 'text', when: { form: ['咖啡豆', '豆', '咖啡粉', '挂耳', '胶囊'] } },
        { key: 'variety', label: '豆种', type: 'text', when: { form: ['咖啡豆', '豆', '咖啡粉', '挂耳'] } },
        { key: 'extractTech', label: '提取 / 干燥工艺', type: 'select', options: ['冻干工艺', '喷雾干燥', '冷萃提取', '闪萃浓缩', '超高压提取'], when: { form: ['冻干 / 速溶', '即饮', '胶囊'] } },
        { key: 'caffeine', label: '咖啡因', type: 'select', options: ['含咖啡因', '低因', '无因'] }
      ],
      recordFields: [
        { key: 'brew', label: '冲煮 / 冲调', type: 'select', options: ['手冲', '意式', '爱乐压', '法压', '摩卡壶', '冷萃', '热水冲调', '冰水直溶', '即饮'] },
        { key: 'grind', label: '研磨粗细', type: 'select', options: ['极细', '细', '中细', '中', '中粗', '粗'], when: { form: ['咖啡豆', '豆'] } },
        { key: 'dose', label: '粉量 g', type: 'number', when: { excludeForm: ['即饮'] } },
        { key: 'water', label: '水量 / 奶量 ml', type: 'number', when: { excludeForm: ['即饮'] } },
        { key: 'temp', label: '水温 ℃', type: 'number', when: { excludeForm: ['即饮'] } },
        { key: 'time', label: '萃取 / 冲煮时间', type: 'text', when: { form: ['咖啡豆', '豆', '咖啡粉', '挂耳', '胶囊'] } },
        { key: 'aroma', label: '香气 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'acidity', label: '酸质 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'sweetness', label: '甜感 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'body', label: '醇厚 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'balance', label: '平衡 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    tea: {
      label: '茶',
      ingredientsPlaceholder: '例：水、乌龙茶、维生素 C、碳酸氢钠…',
      timerLabel: '浸泡计时',
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['散茶', '茶包', '冷泡包', '原叶瓶装', '奶茶'] },
        { key: 'teaType', label: '茶类', type: 'select', options: ['绿茶', '红茶', '乌龙', '白茶', '黑茶', '花草茶', '奶茶'] },
        { key: 'ferment', label: '发酵度', type: 'select', options: ['不发酵', '轻发酵', '半发酵', '全发酵', '后发酵'], when: { excludeForm: ['奶茶'] } },
        { key: 'teaCraft', label: '制茶 / 灌装工艺', type: 'select', options: ['炒青', '蒸青', '轻焙火', '炭焙 / 足火', '晒青', '拼配', '无菌冷灌'] },
        { key: 'sugar', label: '含糖', type: 'select', options: ['无糖', '低糖', '含糖'], when: { form: ['原叶瓶装', '奶茶'] } }
      ],
      recordFields: [
        { key: 'temp', label: '水温 ℃', type: 'number', when: { excludeForm: ['原叶瓶装'] } },
        { key: 'time', label: '浸泡时间', type: 'text', when: { excludeForm: ['原叶瓶装'] } },
        { key: 'vessel', label: '器皿', type: 'text', when: { excludeForm: ['原叶瓶装'] } },
        { key: 'aroma', label: '香气 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'aftertaste', label: '回甘 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'body', label: '醇厚 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    dairy: {
      label: '乳品',
      ingredientsPlaceholder: '例：生牛乳（纯牛奶配料越短越干净）',
      timerLabel: '',
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['鲜牛奶', '纯牛奶', '酸奶', '调制乳', '厚乳 / 奶油', '奶酪'] },
        { key: 'sterilize', label: '杀菌工艺', type: 'select', options: ['巴氏杀菌', 'ESL 超巴氏', 'UHT 超高温灭菌', '低温发酵', '其他'] },
        { key: 'milkTech', label: '浓缩 / 过滤工艺', type: 'select', options: ['常规工艺', 'RO 反渗透浓缩', 'UF 超滤提纯', 'NF 纳滤浓缩', '膜过滤锁鲜', '闪蒸脱气', '脱乳糖水解'] },
        { key: 'milkSource', label: '奶源 / 牛种', type: 'text' },
        { key: 'protein', label: '蛋白质 (g/100ml)', type: 'text' },
        { key: 'fat', label: '乳脂 (g/100ml)', type: 'text' },
        { key: 'lactose', label: '乳糖', type: 'select', options: ['常规', '0 乳糖', '低乳糖'] }
      ],
      recordFields: [
        { key: 'temp', label: '饮用温度', type: 'select', options: ['冷藏冰饮', '常温', '温热'] },
        { key: 'aroma', label: '奶香 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'smooth', label: '顺滑 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'sweetness', label: '清甜 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'freshness', label: '清爽 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    soda: {
      label: '碳酸饮料',
      ingredientsPlaceholder: '例：水、二氧化碳、柠檬酸、赤藓糖醇…',
      timerLabel: '',
      productFields: [
        { key: 'form', label: '包装形态', type: 'select', options: ['易拉罐', '塑料瓶', '玻璃瓶'] },
        { key: 'sugar', label: '含糖', type: 'select', options: ['含糖', '无糖', '低糖'] },
        { key: 'sweetener', label: '代糖 / 甜味剂', type: 'text' },
        { key: 'fizzType', label: '气泡工艺', type: 'select', options: ['强气碳酸', '细密微泡', '充氮绵密', '含气苏打'] }
      ],
      recordFields: [
        { key: 'temp', label: '饮用温度', type: 'select', options: ['冰镇', '加冰', '常温'] },
        { key: 'fizz', label: '气泡强度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'sweet', label: '甜度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'freshness', label: '清爽 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    }
  };

  function normFormAlias(v) {
    const s = String(v || '').trim();
    if (s === '豆') return '咖啡豆';
    return s;
  }

  TJ.matchesFieldWhen = function (field, values) {
    const rule = field && field.when;
    if (!rule) return true;
    const rawForm = values && values.form ? String(values.form).trim() : '';
    const normForm = normFormAlias(rawForm);
    // 尚未选择形态时，默认展示通用字段，避免刚进表单看不见关键项
    if (!rawForm) return true;
    if (Array.isArray(rule.form) && rule.form.length) {
      const ok = rule.form.some(function (f) {
        return f === rawForm || normFormAlias(f) === normForm;
      });
      if (!ok) return false;
    }
    if (Array.isArray(rule.excludeForm) && rule.excludeForm.length) {
      const blocked = rule.excludeForm.some(function (f) {
        return f === rawForm || normFormAlias(f) === normForm;
      });
      if (blocked) return false;
    }
    return true;
  };

  TJ.timerLabelFor = function (profileKey, form) {
    const prof = TJ.PROFILES[profileKey] || TJ.PROFILES.generic;
    if (!prof || !prof.timerLabel) return '';
    const f = normFormAlias(form);
    if (profileKey === 'coffee' && (f === '即饮' || f === '冻干 / 速溶')) return '';
    if (profileKey === 'tea' && f === '原叶瓶装') return '';
    return prof.timerLabel;
  };

  TJ.parseIngredients = function (text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    // 切分顶层顿号/逗号/分号/换行，保留括号内部的说明不被拆碎
    const out = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      if (ch === '(' || ch === '（' || ch === '[') depth += 1;
      else if ((ch === ')' || ch === '）' || ch === ']') && depth > 0) depth -= 1;
      if (depth === 0 && (ch === '、' || ch === '，' || ch === ',' || ch === '；' || ch === ';' || ch === '\n')) {
        const token = cur.replace(/^[·•\-\s]+/, '').replace(/[。；;，,、\s]+$/, '').trim();
        if (token && out.indexOf(token) === -1) out.push(token);
        cur = '';
      } else {
        cur += ch;
      }
    }
    const last = cur.replace(/^[·•\-\s]+/, '').replace(/[。；;，,、\s]+$/, '').trim();
    if (last && out.indexOf(last) === -1) out.push(last);
    return out;
  };

  TJ.unitPriceInfo = function (price, currency, specText, priceUnit) {
    const p = Number(price);
    if (!Number.isFinite(p) || p <= 0) return null;

    const CN_DIGIT = { '零': 0, '一': 1, '二': 2, '两': 2, '俩': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    const parseCnNum = function (token) {
      if (!token) return NaN;
      if (token === '半') return 0.5;
      if (/^\d+(?:\.\d+)?$/.test(token)) return Number(token);
      if (token.indexOf('点') !== -1) {
        const parts = token.split('点');
        const intPart = parts[0] ? parseCnNum(parts[0]) : 0;
        let fracStr = '';
        for (let i = 0; i < parts[1].length; i += 1) {
          const d = CN_DIGIT[parts[1][i]];
          if (d === undefined) return NaN;
          fracStr += String(d);
        }
        return intPart + Number('0.' + (fracStr || '0'));
      }
      let total = 0;
      let cur = 0;
      for (let i = 0; i < token.length; i += 1) {
        const ch = token[i];
        if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
        else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
        else if (Object.prototype.hasOwnProperty.call(CN_DIGIT, ch)) { cur = CN_DIGIT[ch]; }
        else return NaN;
      }
      return total + cur;
    };

    const BASE_Q = '盒|瓶|罐|听|袋|包|杯|桶|支|根|片|枚|块|个|件|条|套|份|组|卷|板|颗|粒|砖';
    const GROUP_Q = '排|列|提|联|连|箱|扎|捆|束|串|托|摞|叠|层|格|兜|手|打';
    const ALL_Q = BASE_Q + '|' + GROUP_Q;
    const MASS_U = 'kg|公斤|千克|市斤|斤|公升|升|毫升|ml|两|克|g|l';
    const UNIT_RE = new RegExp('([零一二两俩三四五六七八九十百半]+(?:点[零一二三四五六七八九]+)?)(?=(?:' + MASS_U + '|' + ALL_Q + '))', 'gi');
    const normalize = function (raw) {
      return String(raw || '')
        .replace(/[（(]/g, '*').replace(/[）)]/g, '')
        .replace(/×|x|X|✕/g, '*')
        .replace(/每(?:排|列|提|盒|瓶|罐|听|袋|包|杯|桶|箱|打|扎|捆|组|层|板)/g, '*')
        .replace(/内含|包含|合计|共含|共|装/g, '*')
        .replace(UNIT_RE, function (m) {
          const n = parseCnNum(m);
          return Number.isFinite(n) && n > 0 ? String(n) : m;
        })
        // 如 12盒/箱 -> 12盒；保留 1L/盒 里的容量
        .replace(new RegExp('(\\d+(?:\\.\\d+)?(?:' + ALL_Q + '))\\s*/\\s*(?:' + GROUP_Q + ')', 'g'), '$1')
        .replace(/\/(?:盒|瓶|罐|听|袋|包|杯|桶|支|根|片|枚|块|个|件|条|套|份|组)/g, '')
        .replace(/\s+/g, '')
        .replace(/\*+/g, '*')
        .replace(/^\*|\*$/g, '');
    };

    const parsePackInfo = function (raw) {
      const s = normalize(raw);
      if (!s) return null;
      const baseRe = new RegExp('^(?:' + BASE_Q + ')$');
      const groupRe = new RegExp('^(?:' + GROUP_Q + ')$');
      const tokRe = new RegExp('(\\d+(?:\\.\\d+)?)(?:(' + MASS_U + ')|(' + ALL_Q + '))?', 'gi');
      let measure = null;
      const factors = [];
      let m;
      while ((m = tokRe.exec(s)) !== null) {
        const val = Number(m[1]);
        if (!Number.isFinite(val) || val <= 0) continue;
        if (m[2]) {
          const u = m[2].toLowerCase();
          let mult = 1;
          let baseUnit = '100g';
          if (u === 'kg' || u === '公斤' || u === '千克') { mult = 1000; baseUnit = '100g'; }
          else if (u === '斤' || u === '市斤') { mult = 500; baseUnit = '100g'; }
          else if (u === '两') { mult = 50; baseUnit = '100g'; }
          else if (u === 'g' || u === '克') { mult = 1; baseUnit = '100g'; }
          else if (u === 'l' || u === '升' || u === '公升') { mult = 1000; baseUnit = '100ml'; }
          else if (u === 'ml' || u === '毫升') { mult = 1; baseUnit = '100ml'; }
          measure = { qty: val * mult, baseUnit: baseUnit };
        } else {
          const q = m[3] || '';
          // 如「6连包 / 4联杯」中连/联只是修饰词，跳过重复计数并保留后面真正的容器字
          if (q === '打') {
            factors.push({ count: val * 12, q: '打', isGroup: true, isDozen: true });
          } else if (q === '连' || q === '联') {
            factors.push({ count: val, q: '', isGroup: true, isChain: true });
          } else {
            factors.push({ count: val, q: q, isGroup: groupRe.test(q), isBase: baseRe.test(q) });
          }
        }
      }
      // 补抓「4联包 / 6连杯」紧随的容器字作为 leafUnit
      const chainLeaf = s.match(new RegExp('[连联](' + BASE_Q + ')'));
      let count = 1;
      let leafUnit = chainLeaf ? chainLeaf[1] : '';
      let groupUnit = '';
      let groupCount = 1;
      let hasExplicitMul = s.indexOf('*') !== -1 || factors.length > 1;
      for (let i = 0; i < factors.length; i += 1) {
        count *= factors[i].count;
        if (factors[i].isBase) leafUnit = factors[i].q;
        else if (factors[i].isGroup && !factors[i].isChain && !factors[i].isDozen) {
          groupUnit = factors[i].q;
          groupCount = factors[i].count;
        }
      }
      // 单独「排 / 提 / 列 / 箱」无数字时也标记为分组词，方便提示用户补全每排数量
      const bareGroupMatch = !factors.length && !measure ? s.match(new RegExp('(' + GROUP_Q + ')')) : null;
      if (bareGroupMatch && bareGroupMatch[1] === '打') {
        count = 12;
        hasExplicitMul = true;
      }
      const unexpandedGroup = (bareGroupMatch && bareGroupMatch[1] !== '打' ? bareGroupMatch[1] : '')
        || (!leafUnit && groupUnit && factors.length === 1 && !factors[0].isDozen ? groupUnit : '');
      return {
        rawNorm: s,
        measure: measure,
        count: count,
        leafUnit: leafUnit,
        groupUnit: groupUnit,
        groupCount: groupCount,
        hasExplicitMul: hasExplicitMul,
        hasFactors: factors.length > 0,
        unexpandedGroup: unexpandedGroup
      };
    };

    const specP = parsePackInfo(specText);
    const unitP = parsePackInfo(priceUnit);
    const sym = TJ.CURRENCY_SYMBOLS[String(currency || 'CNY').toUpperCase()] || '¥';
    const fmt = function (v) { return v >= 10 ? v.toFixed(1) : v.toFixed(2); };
    const fmtTotalMeasure = function (qty, baseUnit) {
      if (baseUnit === '100ml') {
        if (qty >= 1000) return (qty % 1000 === 0 ? (qty / 1000) : Number((qty / 1000).toFixed(2))) + ' L';
        return Math.round(qty) + ' ml';
      }
      if (qty >= 1000) return (qty % 1000 === 0 ? (qty / 1000) : Number((qty / 1000).toFixed(2))) + ' kg';
      return Math.round(qty) + ' g';
    };

    let measure = null;
    let packCount = 1;
    let packUnit = '';
    let ambiguousGroup = '';
    let redundantUnit = false;

    if (unitP && unitP.measure) {
      // 单位本身自带容量/重量（如咖啡 100g / 227g）时，标价即为该单位价格
      measure = unitP.measure;
      packCount = unitP.count || 1;
      packUnit = unitP.leafUnit || '';
      redundantUnit = Boolean(!unitP.hasExplicitMul && Math.abs(measure.qty - 100) < 0.001 && packCount === 1);
    } else if (specP && specP.measure) {
      measure = specP.measure;
      packCount = specP.count || 1;
      packUnit = specP.leafUnit || '';
      if (unitP && unitP.hasFactors) {
        if (unitP.groupUnit && specP.groupUnit && unitP.groupUnit === specP.groupUnit && specP.groupCount > 0) {
          // 如 单位=2排 + 规格=1排6罐×330ml -> 放大 2/1 倍 = 12罐
          const ratio = unitP.groupCount / specP.groupCount;
          if (ratio > 1) packCount = Math.round(packCount * ratio);
        } else if (unitP.groupUnit && !specP.groupUnit && specP.count > 1 && unitP.leafUnit === '') {
          // 如 单位=2排 + 规格=4杯×100g -> 2 × 4 = 8杯
          packCount = unitP.count * specP.count;
        } else if (!specP.hasExplicitMul && unitP.count > 1) {
          // 如 单位=12盒（或一打 / 1排6瓶） + 规格=1L -> 12 × 1L
          packCount = unitP.count;
          if (unitP.leafUnit) packUnit = unitP.leafUnit;
        } else if (specP.count === 1 && unitP.count > 1) {
          packCount = unitP.count;
          if (unitP.leafUnit) packUnit = unitP.leafUnit;
        }
      }
      if (unitP && unitP.unexpandedGroup && !unitP.leafUnit && packCount === 1) {
        ambiguousGroup = unitP.unexpandedGroup;
      }
      // 只有单个容器单位但单位为「1排6瓶」等已展开结构时补齐容器名
      if (!packUnit && packCount > 1 && unitP && unitP.leafUnit) packUnit = unitP.leafUnit;
      if (!packUnit && packCount > 1) packUnit = '件';
    } else {
      // 无容量/重量时，若能解析出多件总数（如 1排6盒 / 12盒 / 一打），也折算单件价
      const cntSrc = (specP && specP.count > 1) ? specP : ((unitP && unitP.count > 1) ? unitP : null);
      if (!cntSrc) return null;
      const totalCnt = (specP && unitP && unitP.groupUnit && !specP.groupUnit && specP.count > 1 && !unitP.leafUnit)
        ? unitP.count * specP.count
        : cntSrc.count;
      const pUnit = cntSrc.leafUnit || (specP && specP.leafUnit) || (unitP && unitP.leafUnit) || '件';
      const perPack = p / totalCnt;
      const pLabel = sym + fmt(perPack) + ' / ' + pUnit;
      return {
        per100: null,
        hasMeasure: false,
        baseUnit: '',
        packCount: totalCnt,
        packUnit: pUnit,
        packLabel: pLabel,
        label: pLabel,
        summary: '共 ' + totalCnt + ' ' + pUnit,
        note: '',
        redundantUnit: false
      };
    }

    const totalQty = measure.qty * packCount;
    const per100 = (p / totalQty) * 100;
    const label = sym + fmt(per100) + ' / ' + measure.baseUnit;
    const packLabel = packCount > 1 ? (sym + fmt(p / packCount) + ' / ' + (packUnit || '件')) : '';
    const totalStr = fmtTotalMeasure(totalQty, measure.baseUnit);
    const summary = packCount > 1
      ? ('共 ' + packCount + ' ' + (packUnit || '件') + '（' + totalStr + '）')
      : ('按 ' + totalStr + ' 折算');
    const note = ambiguousGroup
      ? ('如「' + ambiguousGroup + '」含多件，请写如 1' + ambiguousGroup + '6盒 或规格填 6×' + totalStr.replace(/\s+/g, ''))
      : '';
    return {
      per100: per100,
      hasMeasure: true,
      baseUnit: measure.baseUnit,
      packCount: packCount,
      packUnit: packUnit,
      packLabel: packLabel,
      label: label,
      summary: summary,
      note: note,
      redundantUnit: redundantUnit
    };
  };

  TJ.unitPriceLabel = function (price, currency, specText, priceUnit) {
    const info = TJ.unitPriceInfo(price, currency, specText, priceUnit);
    if (!info) return '';
    return (info.packLabel && info.hasMeasure !== false) ? (info.packLabel + ' · ' + info.label) : info.label;
  };

  TJ.unitPricePreviewText = function (price, currency, specText, priceUnit) {
    const p = Number(price);
    if (!Number.isFinite(p) || p <= 0 || (!String(specText || '').trim() && !String(priceUnit || '').trim())) return '';
    const info = TJ.unitPriceInfo(price, currency, specText, priceUnit);
    if (!info) return '暂无法折算：可填容量/重量（如 1L / 250ml / 2排×4杯）或件数（如 1排6盒 / 一打）';
    const parts = [info.packLabel && info.hasMeasure !== false ? (info.packLabel + ' · ' + info.label) : info.label];
    let text = '智能折算：' + info.summary + ' → 约 ' + parts[0];
    if (info.note) text += '（' + info.note + '）';
    return text;
  };

  TJ.SOURCE_TYPES = ['官方', '访谈', '包装文案', '自己推测'];
  TJ.REPURCHASE = { yes: '会再购', maybe: '看情况', no: '不再购' };
  TJ.PRIORITY_LABELS = { 1: '高优先', 2: '普通', 3: '备选' };
  TJ.FIELD_TYPES = { text: '文本', number: '数字', select: '下拉选项' };
  TJ.CURRENCY_SYMBOLS = { CNY: '¥', HKD: 'HK$', TWD: 'NT$', USD: '$', JPY: 'JP¥', EUR: '€' };
  TJ.QUICK_NOTES = {
    coffee: ['花香', '柑橘', '热带果', '坚果', '可可', '焦糖', '酸亮', '甜感好', '醇厚', '干净', '尾韵长'],
    noodle: ['汤浓', '鲜香', '清淡', '偏咸', '香辣', '重辣', '面筋道', '挂汤', '油腻', '配料足'],
    tea: ['兰香', '清鲜', '回甘', '微涩', '醇和', '焙火香', '花果香', '耐泡'],
    dairy: ['奶香足', '顺滑', '清爽', '偏甜', '微腥', '浓郁', '适口'],
    soda: ['杀口', '绵密', '爽冽', '偏甜', '微酸', '果香', '回苦'],
    generic: ['惊艳', '平衡', '清爽', '浓郁', '偏甜', '偏咸', '层次好', '性价比高']
  };
  TJ.INTENT_TEMPLATES = [
    { label: '解决什么问题', text: '想解决的问题：' },
    { label: '目标场景', text: '适合人群与场景：' },
    { label: '核心取舍', text: '取舍在于：' },
    { label: '三行模板', text: '想解决的问题：\n适合人群与场景：\n取舍在于：' }
  ];
  // 精选低饱和暖调画册色盘（15 色：均匀覆盖 360° 色相环 + 2 中性色，避免黄绿/橙黄挤向琥珀）
  TJ.EDITORIAL_PALETTE = [
    { hex: '#9E3E2E', name: '铁锈红', h: 9, neutral: false },
    { hex: '#B05D38', name: '焙橙陶', h: 18, neutral: false },
    { hex: '#A97E3C', name: '陈金琥珀', h: 36, neutral: false },
    { hex: '#8E7F3E', name: '青芥黄', h: 49, neutral: false },
    { hex: '#647441', name: '苔藓绿', h: 79, neutral: false },
    { hex: '#4D6F4B', name: '竹叶青', h: 117, neutral: false },
    { hex: '#3F6C58', name: '松烟绿', h: 153, neutral: false },
    { hex: '#3A646B', name: '鸦青黛', h: 189, neutral: false },
    { hex: '#475E79', name: '雾灰蓝', h: 212, neutral: false },
    { hex: '#565A7D', name: '暮山蓝紫', h: 234, neutral: false },
    { hex: '#6B5578', name: '烟熏梅紫', h: 278, neutral: false },
    { hex: '#78526C', name: '暮莓紫', h: 319, neutral: false },
    { hex: '#7F4C5A', name: '干枯玫瑰', h: 344, neutral: false },
    { hex: '#7C5338', name: '深烘焦咖', h: 24, neutral: true },
    { hex: '#49423E', name: '暖炭褐', h: 22, neutral: true }
  ];
  TJ.CATEGORY_PALETTE_ORDER = {
    coffee: ['#7C5338', '#49423E', '#647441', '#3A646B', '#9E3E2E', '#475E79'],
    dairy: ['#475E79', '#3A646B', '#647441', '#A97E3C', '#7C5338', '#6B5578'],
    noodle: ['#9E3E2E', '#B05D38', '#49423E', '#8E7F3E', '#7F4C5A', '#4D6F4B'],
    tea: ['#4D6F4B', '#3F6C58', '#647441', '#3A646B', '#8E7F3E', '#49423E'],
    soda: ['#3A646B', '#475E79', '#565A7D', '#6B5578', '#9E3E2E', '#4D6F4B'],
    generic: ['#475E79', '#7C5338', '#4D6F4B', '#9E3E2E', '#8E7F3E', '#6B5578']
  };
  TJ.COLOR_SWATCHES = [
    '#9E3E2E', '#B05D38', '#A97E3C', '#8E7F3E', '#647441', '#4D6F4B',
    '#3F6C58', '#3A646B', '#475E79', '#565A7D', '#6B5578', '#78526C',
    '#7F4C5A', '#7C5338', '#49423E'
  ];
})(window.TJ);
