/* Soforge 移动端原型 — 产物（图 / 文档 / 数据）、通知与静态正文 */
(function () {
  'use strict';

  const D = window.SoforgeData;
  const { esc, kb, codeView, diffHtml, diffText, diffCount, galleryHtml, DIFF_CH3 } = D;

  const ch3DiffText = diffText(DIFF_CH3);
  const ch3Stat = diffCount(DIFF_CH3);
  const ch3Meta = `${DIFF_CH3.length} 个文件 · +${ch3Stat.add} −${ch3Stat.del}`;

  /* ---------- 正文素材 ---------- */
  const CH3_MD = [
    '# 第 3 章 · 雨夜来客',
    '',
    '第 3 章 · 2,140 字 · 视角 林渡 · 时态 过去',
    '',
    '雨是从铜牌递过来那一刻开始下的。',
    '',
    '沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾，像谁随手划的一道伤口。',
    '',
    '「明天七点。」他说，「船不等人的。」',
    '',
    '林渡没有问船去哪。她知道问了也是白问——上一回她追问，他用整整一章的沉默回答她。',
    '',
    '巷口的灯坏了两盏，剩下的那盏忽明忽暗，把两个人的影子拉得很长，长到能在青砖上叠在一起。',
    '',
    '## 本章伏笔',
    '1. 半枚铜牌 · 编号尾勾',
    '2. 七点的船 · 未说目的地',
    '3. 二楼熄灯 · 有人先走了'
  ].join('\n');

  const CHAR_CARD_MD = [
    '# 角色设定卡 · 沈砚',
    '',
    '由「角色智能体」从第 1–3 章提取 · 待确认',
    '',
    '## 基本',
    '- 姓名：沈砚（走私船调度，自称「跑腿的」）',
    '- 年龄：三十一 · 身高：184 · 惯用手：左',
    '- 标识物：半枚铜牌、伞、被磨掉编号的船票',
    '',
    '## 外形',
    '- 短发，鬓角先白；下颌线硬，说话时不看人看出口',
    '- 深灰防水外套，袖口磨损，内袋缝了一层油布',
    '- 站姿偏侧，重心在后脚——随时能走',
    '',
    '## 性格与口吻',
    '克制、报口令式，句子短；不解释，不道歉。紧张时会去摸伞柄。',
    '',
    '## 关系',
    '- 林渡：互不信任，暂成同盟（第 3 章起）',
    '- 「老七」：未露面，铜牌的另一半在他手上',
    '',
    '---',
    '出图口径：3:4 · 纯色背景 · 概念设计光影'
  ].join('\n');

  const SB_TABLE_ROWS = [
    ['01', '雨巷远景', '林渡立于檐下', '50mm / 全景', '铜牌反光作视觉钩', '4.5s'],
    ['02', '伞尖磕砖', '特写 · 手部', '85mm / 特写', '以声代情，压住台词', '1.8s'],
    ['03', '沈砚背身报时间', '中景 · 过肩', '35mm / 中景', '保留出口在画面内', '3.2s'],
    ['04', '半枚铜牌', '微距', '100mm / 微距', '磨掉的编号只给尾勾', '2.4s'],
    ['05', '灯坏两盏', '空镜', '24mm / 远景', '忽明忽暗作节奏切割', '2.0s'],
    ['06', '影子叠合', '低机位', '35mm / 全景', '情感唯一一次外露', '5.0s'],
    ['07', '二楼熄灯', '仰拍', '50mm / 中景', '第三方视角暗示有人在等', '2.6s'],
    ['08', '雨重新压下来', '收束空镜', '85mm / 特写', '用环境音收尾', '3.5s']
  ];

  const SB_PROMPT_MD = [
    '# 第 2 集 · 逐镜提示词与拍摄理由',
    '',
    '由「分镜统筹智能体」产出 · 8 镜 · 不产出图片',
    '',
    '## 02 · 伞尖磕砖',
    '- 提示词：湿青砖地面特写，伞尖金属触砖瞬间，水花微溅，冷灰主调，侧逆光',
    '- 反向：文字、水印、多余手部',
    '- 拍摄理由：以声代情，避免让角色把情绪说出口',
    '',
    '## 03 · 沈砚背身报时间',
    '- 提示词：深灰防水外套背影，窄巷纵深，坏灯忽明忽暗，画面右侧留出出口',
    '- 拍摄理由：出口常驻画面，维持「随时能走」的人物设定',
    '',
    '## 06 · 影子叠合',
    '- 提示词：低机位长影，两道人影在青砖上交叠，雨丝逆光，冷暖分界在中线',
    '- 拍摄理由：全章唯一一次情感外露，用影子代替动作',
    '',
    '---',
    '交接：镜头 02 / 04 / 06 建议交「原画智能体」接手成图'
  ].join('\n');

  const BREAK_MD = [
    '# 第 3 章 · 爆款拆解结论',
    '',
    '由「剧本统筹智能体」产出 · 设定基线 + 候选清单',
    '',
    '## 三个钩子',
    '1. **半枚铜牌**：信息缺口在第一段就建立，读者必须往下走才知道另一半在谁手上。',
    '2. **七点的船**：给了时间不給地点，制造可执行的悬念——下一章必须兑现。',
    '3. **二楼熄灯**：第三方在场，把二人对峙升级为三角压力。',
    '',
    '## 设定基线',
    '- 视角锁定林渡，全章不得出现沈砚内心描写',
    '- 沈砚口吻：短句、报口令、不解释',
    '- 天气持续，不可在中途放晴（贯穿第 2–4 章）',
    '',
    '## 候选清单（可点名的子智能体）',
    '- 场景：雨巷 · 二楼窗口 → 场景智能体',
    '- 道具：半枚铜牌 → 武器智能体（器物口径复用）',
    '- 人物：沈砚新增细节（伞、油布内袋）→ 角色智能体',
    '',
    '> 风险提示：第 3 章改写了结尾段，与第 4 章开篇衔接需复核。'
  ].join('\n');

  const FRAME_JSON = JSON.stringify({
    set: '第 2 集 · 分镜画面',
    producer: 'agent-artist',
    workflow: 'soforge_artist_single_v2',
    frames: [
      { id: 'EP02-S02', title: '伞尖磕砖', ratio: '16:9', steps: 48, seed: 771204, out: 'ep02-s02.png' },
      { id: 'EP02-S04', title: '半枚铜牌', ratio: '1:1', steps: 48, seed: 771231, out: 'ep02-s04.png' },
      { id: 'EP02-S06', title: '影子叠合', ratio: '16:9', steps: 40, seed: 771288, out: 'ep02-s06.png' }
    ],
    note: '原型内为占位画面，导出的是出图清单而非位图'
  }, null, 2);

  const QUOTA_JSON = JSON.stringify({
    day: '2026-12-17', used: 26, limit: 60, remaining: 34,
    pendingRequest: { count: 12, workflow: 'soforge_visual_xl', ratio: '3:4' },
    breakdown: { 'agent-character': 14, 'agent-ecommerce': 8, 'agent-food': 4 },
    retryCounted: true
  }, null, 2);

  const MATERIAL_ROWS = [
    ['SKU-1102', '保温杯 480ml', '白底主图', '800×800', '缺', 'agent-ecommerce'],
    ['SKU-1102', '保温杯 480ml', '使用场景图', '750×1000', '待补', 'agent-ecommerce'],
    ['SKU-1102', '保温杯 480ml', '卖点图（留文案位）', '750×1000', '缺', 'agent-ecommerce'],
    ['SKU-2044', '焖烧罐 350ml', '白底主图', '800×800', '已备', 'agent-ecommerce'],
    ['SKU-2044', '焖烧罐 350ml', '尺寸对照图', '750×750', '缺', 'agent-furniture']
  ];

  const ECOM_SET = [
    { label: '白底主图', sub: '800×800 · 正面', ratio: '1/1', tone: 'coral', icon: 'cart' },
    { label: '手持场景', sub: '750×1000 · 通勤', ratio: '3/4', tone: 'amber', icon: 'image' },
    { label: '桌面场景', sub: '750×1000 · 办公桌', ratio: '3/4', tone: 'green', icon: 'image' },
    { label: '卖点底图', sub: '文案位留白 · 右上', ratio: '3/4', tone: 'sky', icon: 'external' }
  ];

  const CHAR_LEAD = [
    { label: '角色主图', sub: '3:4 · 1080×1440', ratio: '3/4', tone: 'lime', icon: 'user' },
    { label: '正面', sub: '三视图 · 纯色背景', ratio: '3/4', tone: 'sky', icon: 'user' },
    { label: '侧面', sub: '三视图 · 轮廓', ratio: '3/4', tone: 'violet', icon: 'user' },
    { label: '背面', sub: '三视图 · 外套结构', ratio: '3/4', tone: 'amber', icon: 'user' }
  ];

  const CHAR_DETAIL = [
    { label: '面部特写', sub: '五官 · 下颌线', ratio: '1/1', tone: 'lime', icon: 'user' },
    { label: '袖口磨损', sub: '材质与缝线', ratio: '4/3', tone: 'coral', icon: 'brush' },
    { label: '铜牌', sub: '道具 · 编号尾勾', ratio: '1/1', tone: 'amber', icon: 'blade' }
  ];

  const FOOD_SET = [
    { label: '菜品主图', sub: '4:3 · 俯视 45°', ratio: '4/3', tone: 'amber', icon: 'cup' },
    { label: '汤面特写', sub: '油光与香草', ratio: '1/1', tone: 'coral', icon: 'cup' },
    { label: '套餐场景', sub: '堂食桌面', ratio: '16/9', tone: 'green', icon: 'cup' },
    { label: '外卖容器', sub: '同菜品对照', ratio: '1/1', tone: 'sky', icon: 'cup' }
  ];

  const SB_FRAMES = [
    { label: 'EP02-S01', sub: '50mm · 全景', ratio: '16/9', tone: 'sky', icon: 'clapper' },
    { label: 'EP02-S02', sub: '85mm · 特写', ratio: '16/9', tone: 'violet', icon: 'clapper' },
    { label: 'EP02-S03', sub: '35mm · 过肩', ratio: '16/9', tone: 'lime', icon: 'clapper' }
  ];

  /* ---------- 预览装配 ---------- */
  function docPreview(title, meta, paragraphs) {
    return `<div class="doc-preview"><div class="doc-meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('<i>·</i>')}</div><h2>${esc(title)}</h2>` +
      paragraphs.map((p) => (p.h ? `<h3>${esc(p.h)}</h3>` : p.callout
        ? `<div class="doc-callout"><strong>${esc(p.callout[0])}</strong><p>${esc(p.callout[1])}</p></div>`
        : p.foot
          ? `<div class="doc-foot">${p.foot.map((f) => `<span>${esc(f)}</span>`).join('<span>·</span>')}</div>`
          : `<p>${esc(p.t)}</p>`)).join('') + '</div>';
  }

  function tablePreview(head, rows, caption) {
    return `<div class="table-preview">${caption ? `<div class="table-cap">${esc(caption)}</div>` : ''}<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>` +
      rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';
  }

  const ARTIFACTS_INIT = [
    {
      id: 'art-char-lead', type: 'image', typeLabel: '图', filename: 'char-lead-沈砚.set.json', title: '角色主图 + 三视图 · 沈砚',
      runId: 'char-lead', agent: 'agent-character', meta: '4 帧 · 3:4 · 1080×1440', size: '1.4 KB', time: '6 分钟前',
      previewKind: 'gallery', previewHtml: galleryHtml(CHAR_LEAD), content: JSON.stringify({ set: '沈砚 · 主图与三视图', frames: CHAR_LEAD.map((f) => f.label), ratio: '3:4' }, null, 2),
      mime: 'application/json', path: 'assets/characters/沈砚/lead.set.json'
    },
    {
      id: 'art-char-detail', type: 'image', typeLabel: '图', filename: 'char-detail-沈砚.set.json', title: '服饰纹样细节图 ×3',
      runId: 'char-lead', agent: 'agent-character', meta: '3 帧 · 局部细化', size: '1.1 KB', time: '6 分钟前',
      previewKind: 'gallery', previewHtml: galleryHtml(CHAR_DETAIL), content: JSON.stringify({ set: '沈砚 · 细节设定图', frames: CHAR_DETAIL.map((f) => f.label) }, null, 2),
      mime: 'application/json', path: 'assets/characters/沈砚/detail.set.json'
    },
    {
      id: 'art-char-card', type: 'doc', typeLabel: '文档', filename: '沈砚.md', title: '角色设定卡 · 沈砚',
      runId: 'char-lead', agent: 'agent-character', meta: 'Markdown · 5 节', size: kb(CHAR_CARD_MD), time: '7 分钟前',
      previewKind: 'doc', previewHtml: docPreview('角色设定卡 · 沈砚', ['第 1–3 章提取', '待确认', '角色智能体'], [
        { t: '走私船调度，自称「跑腿的」。说话短句、报口令，不解释也不道歉。' },
        { h: '外形' }, { t: '短发，鬓角先白；深灰防水外套，袖口磨损，内袋缝了一层油布。站姿偏侧，重心在后脚。' },
        { h: '标识物' }, { t: '半枚铜牌、伞、被磨掉编号的船票。' },
        { callout: ['出图口径', '3:4 纯色背景，概念设计光影；细节图在主图上做局部强化。'] },
        { foot: ['3 章提取', '5 节', '置信度 高'] }
      ]), content: CHAR_CARD_MD, mime: 'text/markdown',
      path: 'settings/characters/沈砚.md'
    },
    {
      id: 'art-quota', type: 'data', typeLabel: '数据', filename: 'quota-1217.json', title: '出图额度用量',
      runId: 'char-lead', agent: 'agent-character', meta: 'JSON · 今日 26 / 60', size: kb(QUOTA_JSON), time: '7 分钟前',
      previewKind: 'code', previewHtml: codeView(QUOTA_JSON, 1), content: QUOTA_JSON, mime: 'application/json',
      path: 'runs/char-lead/artifacts/quota-1217.json'
    },
    {
      id: 'art-ch3', type: 'doc', typeLabel: '文档', filename: 'ch03-雨夜来客.md', title: '第 3 章 · 雨夜来客',
      runId: 'novel-ch3', agent: 'agent-novelist', meta: '2,140 字 · 视角 林渡', size: kb(CH3_MD), time: '3 分钟前',
      previewKind: 'doc', previewHtml: docPreview('第 3 章 · 雨夜来客', ['2,140 字', '视角 林渡', '小说创作智能体'], [
        { t: '雨是从铜牌递过来那一刻开始下的。' },
        { t: '沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾。' },
        { t: '「明天七点。」他说，「船不等人的。」林渡没有问船去哪——上一回她追问，他用整整一章的沉默回答她。' },
        { h: '本章伏笔' }, { t: '半枚铜牌 · 七点的船 · 二楼熄灯' },
        { foot: ['2,140 字', '3 处伏笔', '未写盘'] }
      ]), content: CH3_MD, mime: 'text/markdown',
      path: 'chapters/ch03-雨夜来客.md'
    },
    {
      id: 'art-ch3-diff', type: 'doc', typeLabel: '文档', filename: 'ch03-ending.patch', title: '第 3 章结尾段改写 · 待写盘',
      runId: 'novel-ch3', agent: 'agent-novelist', meta: ch3Meta, size: kb(ch3DiffText), time: '2 分钟前',
      previewKind: 'diff', previewHtml: diffHtml(DIFF_CH3), content: ch3DiffText, mime: 'text/x-diff',
      path: 'chapters/ch03-雨夜来客.md'
    },
    {
      id: 'art-sb-table', type: 'data', typeLabel: '数据', filename: 'storyboard-ep02.csv', title: '第 2 集分镜表 · 8 镜',
      runId: 'storyboard-ep02', agent: 'agent-storyboard', meta: 'CSV · 8 镜 · 6 列', size: '1.8 KB', time: '9 分钟前',
      previewKind: 'table',
      previewHtml: tablePreview(['镜', '画面', '景别 / 机位', '镜头', '拍摄理由', '时长'], SB_TABLE_ROWS, '第 2 集 · 雨夜来客'),
      content: ['镜号,画面,景别与机位,镜头,拍摄理由,时长'].concat(SB_TABLE_ROWS.map((r) => r.join(','))).join('\n'),
      mime: 'text/csv', path: 'runs/storyboard-ep02/artifacts/storyboard-ep02.csv'
    },
    {
      id: 'art-sb-prompt', type: 'doc', typeLabel: '文档', filename: 'shot-prompts-ep02.md', title: '逐镜提示词与拍摄理由',
      runId: 'storyboard-ep02', agent: 'agent-storyboard', meta: '8 镜 · 含交接建议', size: kb(SB_PROMPT_MD), time: '9 分钟前',
      previewKind: 'doc', previewHtml: docPreview('第 2 集 · 逐镜提示词', ['8 镜', '不产出图片', '分镜统筹智能体'], [
        { h: '02 · 伞尖磕砖' }, { t: '提示词：湿青砖地面特写，伞尖金属触砖瞬间，水花微溅，冷灰主调，侧逆光。理由：以声代情。' },
        { h: '03 · 沈砚背身报时间' }, { t: '提示词：深灰防水外套背影，窄巷纵深，坏灯忽明忽暗，右侧留出出口。理由：维持「随时能走」。' },
        { callout: ['交接', '镜头 02 / 04 / 06 建议交「原画智能体」接手成图，本智能体不出图。'] },
        { foot: ['8 镜', '3 处待交接'] }
      ]), content: SB_PROMPT_MD, mime: 'text/markdown',
      path: 'runs/storyboard-ep02/artifacts/shot-prompts-ep02.md'
    },
    {
      id: 'art-ecom-set', type: 'image', typeLabel: '图', filename: 'sku1102-详情页.set.json', title: '保温杯详情页配图 ×8',
      runId: 'ecom-detail', agent: 'agent-ecommerce', meta: '8 帧 · 无字底图', size: '1.9 KB', time: '4 分钟前',
      previewKind: 'gallery', previewHtml: galleryHtml(ECOM_SET),
      content: JSON.stringify({ set: 'SKU-1102 详情页配图', frames: ECOM_SET.map((f) => f.label + ' ' + f.sub), textFree: true }, null, 2),
      mime: 'application/json', path: 'assets/sku/SKU-1102/detail.set.json'
    },
    {
      id: 'art-material', type: 'data', typeLabel: '数据', filename: 'material-checklist.csv', title: '素材清单与留白位',
      runId: 'ecom-detail', agent: 'agent-retail-ops', meta: 'CSV · 5 条 · 3 处留白', size: '1.2 KB', time: '4 分钟前',
      previewKind: 'table',
      previewHtml: tablePreview(['SKU', '商品', '素材', '尺寸', '状态', '主力智能体'], MATERIAL_ROWS, '缺主图 6 个 · 已按类目排序'),
      content: ['SKU,商品,素材,尺寸,状态,主力智能体'].concat(MATERIAL_ROWS.map((r) => r.join(','))).join('\n'),
      mime: 'text/csv', path: 'runs/ecom-detail/artifacts/material-checklist.csv'
    },
    {
      id: 'art-frame-ep02', type: 'image', typeLabel: '图', filename: 'ep02-frames.set.json', title: '第 2 集分镜画面 · 3 帧',
      runId: 'art-frame-ep02', agent: 'agent-artist', meta: '3 帧 · 已完成 · 可直接用', size: kb(FRAME_JSON), time: '26 分钟前',
      previewKind: 'gallery', previewHtml: galleryHtml(SB_FRAMES), content: FRAME_JSON, mime: 'application/json',
      path: 'assets/storyboard/EP02/frames.set.json'
    },
    {
      id: 'art-break', type: 'doc', typeLabel: '文档', filename: 'ch03-breakdown.md', title: '第 3 章爆款拆解结论',
      runId: 'script-break', agent: 'agent-script', meta: '3 个钩子 · 设定基线', size: kb(BREAK_MD), time: '48 分钟前',
      previewKind: 'doc', previewHtml: docPreview('第 3 章 · 爆款拆解结论', ['剧本统筹智能体', '设定基线 + 候选清单'], [
        { h: '三个钩子' }, { t: '半枚铜牌（信息缺口）· 七点的船（可执行悬念）· 二楼熄灯（三角压力）' },
        { h: '设定基线' }, { t: '视角锁定林渡；沈砚口吻为短句报口令；雨贯穿第 2–4 章，不可中途放晴。' },
        { callout: ['风险提示', '第 3 章改写了结尾段，与第 4 章开篇衔接需复核。'] },
        { foot: ['3 个钩子', '4 条基线', '3 处交接'] }
      ]), content: BREAK_MD, mime: 'text/markdown',
      path: 'runs/script-break/artifacts/ch03-breakdown.md'
    },
    {
      id: 'art-food-set', type: 'image', typeLabel: '图', filename: 'winter-set.set.json', title: '冬阴功图组 · 4 帧',
      runId: 'food-set', agent: 'agent-food', meta: '4 帧 · 菜名价格后期添加', size: '1.5 KB', time: '刚刚',
      previewKind: 'gallery', previewHtml: galleryHtml(FOOD_SET),
      content: JSON.stringify({ set: '冬季套餐 · 冬阴功', frames: FOOD_SET.map((f) => f.label), textFree: true }, null, 2),
      mime: 'application/json', path: 'assets/menu/winter/冬阴功.set.json'
    }
  ];

  const NOTIFICATIONS_INIT = [
    { id: 'n1', kind: 'approval', title: '需要你审批：推送 8 张配图到店铺草稿箱', body: '「保温杯详情页配图」已通过尺寸与留白位校验，属于外部写入。', time: '14:07', read: false, action: { type: 'approval', id: 'apr-publish' } },
    { id: 'n2', kind: 'approval', title: '需要你审批：批量出图 12 张', body: '「沈砚定妆与三视图」主图已定稿，下一步消耗约今日额度 40%。', time: '14:06', read: false, action: { type: 'approval', id: 'apr-quota' } },
    { id: 'n3', kind: 'approval', title: '需要你审批：覆盖第 3 章结尾段', body: '「第 2 集分镜与镜头口径」请求写盘，旧段落会先备份到 archive。', time: '14:04', read: false, action: { type: 'approval', id: 'apr-overwrite' } },
    { id: 'n4', kind: 'live', title: '小说创作智能体正在写第 3 章', body: '已产出 2,140 字，正在回收「七点的船」这条伏笔，未改动已发布章节。', time: '14:03', read: false, action: { type: 'run', id: 'novel-ch3' } },
    { id: 'n5', kind: 'live', title: '食品智能体出图中 · 6 / 12 张', body: 'ComfyUI 队列 step 28/48，套餐场景图与外卖容器版本排在队尾。', time: '14:01', read: false, action: { type: 'run', id: 'food-set' } },
    { id: 'n6', kind: 'done', title: '第 2 集分镜画面已交付', body: '原画智能体按分镜表出图 3 帧，ep02-frames 可直接用于动态样片。', time: '13:52', read: true, action: { type: 'run', id: 'art-frame-ep02' } },
    { id: 'n7', kind: 'system', title: '运行环境已就绪', body: 'ComfyUI 引擎、模型网关与创作工作区通过健康检查；发布通道处于受限模式。', time: '13:30', read: true, action: { type: 'env', id: 'comfy' } },
    { id: 'n8', kind: 'done', title: '第 3 章拆解结论已生成', body: '剧本统筹智能体收敛出 3 个钩子与 4 条设定基线，ch03-breakdown.md 已交付。', time: '13:16', read: true, action: { type: 'run', id: 'script-break' } }
  ];

  window.SoforgeContent = {
    ARTIFACTS_INIT, NOTIFICATIONS_INIT, tablePreview, docPreview, previewHead,
    CH3_MD, CHAR_CARD_MD, SB_PROMPT_MD, BREAK_MD, FRAME_JSON, QUOTA_JSON,
    SB_TABLE_ROWS, MATERIAL_ROWS, ch3Meta, ch3Stat
  };

  function previewHead(name, meta) {
    return `<div class="artifact-preview-head"><b>${esc(name)}</b><span>${esc(meta)}</span></div>`;
  }
})();
