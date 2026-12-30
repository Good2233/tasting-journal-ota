/* 品鉴手记 — 常量与品类模板配置 */
window.TJ = window.TJ || {};

(function (TJ) {
  TJ.APP_VERSION = '2.1.2-local';
  TJ.OTA_SOURCES = [
    { label: 'GitHub Raw（主源，已验证可用）', url: 'https://raw.githubusercontent.com/Good2233/tasting-journal-ota/main/manifest.json' },
    { label: 'GitHub Pages（备源）', url: 'https://good2233.github.io/tasting-journal-ota/manifest.json' }
  ];
  TJ.DEFAULT_OTA_URL = TJ.OTA_SOURCES[0].url;

  // 再记一次时沿用的「制作/采购参数」键（评分与感官分不沿用，防止误存旧分）
  TJ.INHERIT_PARAM_KEYS = ['brew', 'dose', 'water', 'temp', 'time', 'vessel'];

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
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['杯面', '袋面', '拌面'] },
        { key: 'soupType', label: '汤型', type: 'text' },
        { key: 'spice', label: '辣度 0-5', type: 'select', options: ['0', '1', '2', '3', '4', '5'] },
        { key: 'salt', label: '咸度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ],
      recordFields: [
        { key: 'soup', label: '汤底 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'noodle', label: '面条 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'topping', label: '配料 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    coffee: {
      label: '咖啡',
      productFields: [
        { key: 'form', label: '形态', type: 'select', options: ['豆', '挂耳', '胶囊', '即饮'] },
        { key: 'process', label: '处理法', type: 'text' },
        { key: 'variety', label: '品种', type: 'text' },
        { key: 'roast', label: '烘焙度', type: 'select', options: ['极浅烘', '浅烘', '中浅烘', '中烘', '中深烘', '深烘'] }
      ],
      recordFields: [
        { key: 'brew', label: '冲煮方式', type: 'select', options: ['手冲', '爱乐压', '法压', '摩卡壶', '意式', '冷萃', '即饮'] },
        { key: 'dose', label: '粉量 g', type: 'number' },
        { key: 'water', label: '水量 g', type: 'number' },
        { key: 'temp', label: '水温 ℃', type: 'number' },
        { key: 'aroma', label: '香气 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'acidity', label: '酸质 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'sweetness', label: '甜感 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'body', label: '醇厚 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'balance', label: '平衡 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    },
    tea: {
      label: '茶',
      productFields: [
        { key: 'teaType', label: '茶类', type: 'select', options: ['绿茶', '红茶', '乌龙', '白茶', '黑茶', '花草茶', '奶茶'] },
        { key: 'ferment', label: '发酵度', type: 'select', options: ['不发酵', '轻发酵', '半发酵', '全发酵', '后发酵'] }
      ],
      recordFields: [
        { key: 'temp', label: '水温 ℃', type: 'number' },
        { key: 'time', label: '浸泡时间', type: 'text' },
        { key: 'vessel', label: '器皿', type: 'text' }
      ]
    },
    dairy: {
      label: '乳品',
      productFields: [
        { key: 'sterilize', label: '杀菌方式', type: 'select', options: ['巴氏', 'UHT', 'ESL', '其他'] },
        { key: 'protein', label: '蛋白质', type: 'text' },
        { key: 'fat', label: '乳脂', type: 'text' }
      ],
      recordFields: [
        { key: 'temp', label: '饮用温度', type: 'select', options: ['冰', '常温', '温热'] }
      ]
    },
    soda: {
      label: '碳酸饮料',
      productFields: [
        { key: 'sugar', label: '含糖', type: 'select', options: ['含糖', '无糖', '低糖'] }
      ],
      recordFields: [
        { key: 'fizz', label: '气泡强度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] },
        { key: 'sweet', label: '甜度 1-5', type: 'select', options: ['1', '2', '3', '4', '5'] }
      ]
    }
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
  TJ.COLOR_SWATCHES = [
    '#C64A2E', '#9F3A2D', '#D96D43', '#B7793F', '#C9963B', '#8A5A3C',
    '#6B4A35', '#49423E', '#568164', '#3D6B59', '#647F9C', '#4A6482',
    '#6D6A91', '#8C5B6E', '#A66A3F', '#9B7047', '#C9A56A', '#7A8678'
  ];
})(window.TJ);
