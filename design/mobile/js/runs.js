/* Soforge 移动端原型 — 演示运行会话与待审批 */
(function () {
  'use strict';

  const D = window.SoforgeData, C = window.SoforgeContent;
  const { esc, codeView, termHtml, listHtml, diffHtml, comfyLines, DIFF_CH3 } = D;

  const APPROVALS_INIT = {
    'apr-quota': {
      id: 'apr-quota', runId: 'char-lead', stepId: 'cl-6', status: 'pending', resolvedAt: '', note: '',
      risk: 'MEDIUM · 额度消耗', riskLabel: '额度消耗', icon: 'bolt',
      title: '批量出图 12 张（三视图 + 细节图）',
      reason: '主图已定稿。下一步会按同一组提示词批量提交 12 张采样任务，约占今日出图额度 40%，失败重试同样计入额度。',
      commands: ['comfy queue --workflow soforge_visual_xl --batch 12 --ratio 3:4'],
      paramJson: JSON.stringify({ workflow: 'soforge_visual_xl', batch: 12, steps: 48, cfg: 6.5, ratio: '3:4', seed: 'fixed:771204', negative: '文字, 水印, 多余手指' }, null, 2),
      confirmLabel: '允许出图',
      modifyDefault: '先出三视图 3 张，细节图等我看完主图再说。',
      impacts: ['向本机 ComfyUI 提交 12 个采样任务', '写入 quota-1217.json 的用量记录', '产物写入素材目录，不影响已归档设定卡'],
      policy: '额度消耗前必须确认 · 来自工作区策略',
      createdAt: '14:06'
    },
    'apr-overwrite': {
      id: 'apr-overwrite', runId: 'storyboard-ep02', stepId: 'sb-5', status: 'pending', resolvedAt: '', note: '',
      risk: 'MEDIUM · 覆盖写入', riskLabel: '覆盖写入', icon: 'file',
      title: '覆盖第 3 章结尾段',
      reason: '分镜重排后，第 3 章结尾段的叙述与新镜序不一致。写盘会覆盖既有段落，旧版本先备份到 archive/。',
      commands: ['write chapters/ch03-雨夜来客.md --section ending --backup archive/ch03-2026-12-17.md'],
      paramJson: JSON.stringify({ target: 'chapters/ch03-雨夜来客.md', section: '结尾段', lines: '48-61', backup: 'archive/ch03-2026-12-17.md', keepChapterNo: true }, null, 2),
      confirmLabel: '允许写盘',
      modifyDefault: '另存为第 3 章备选稿，不要覆盖正文。',
      impacts: ['覆盖结尾段共 14 行正文', '旧段落备份到 archive/ 目录', '同步更新人物卡中的本章引用'],
      policy: '覆盖既有章节前必须确认 · 来自工作区策略',
      createdAt: '14:04'
    },
    'apr-publish': {
      id: 'apr-publish', runId: 'ecom-detail', stepId: 'ec-5', status: 'pending', resolvedAt: '', note: '',
      risk: 'HIGH · 外部发布', riskLabel: '外部发布', icon: 'external',
      title: '推送 8 张配图到店铺草稿箱',
      reason: '配图与文案留白位已校验。写入草稿箱后商家侧可见，撤回需要平台侧手工处理，因此按外部发布对待。',
      commands: ['publish push --shop shancha --sku SKU-1102 --set detail-8 --draft-only'],
      paramJson: JSON.stringify({ shop: 'shancha', sku: 'SKU-1102', assets: 8, target: '草稿箱', autoOnline: false, sizes: ['800×800', '750×1000'] }, null, 2),
      confirmLabel: '允许推送',
      modifyDefault: '只推送 3 张白底主图，场景图先留在本地。',
      impacts: ['向店铺草稿箱写入 8 个素材条目', '不会直接上架，需商家二次确认', '推送记录写入审计日志'],
      policy: '外部发布前必须确认 · 来自发布通道策略',
      createdAt: '14:07'
    }
  };

  const RUNS_INIT = {
    'novel-ch3': {
      id: 'novel-ch3', title: '续写第 3 章 · 雨夜来客', agent: 'agent-novelist', env: 'workspace', envLabel: '「黎锻」IP 设定库',
      approvalMode: 'write', status: 'running', outcome: null,
      elapsed: 96, doneSteps: 3, totalSteps: 6,
      goal: '续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。',
      createdAtLabel: '今天 14:03', timeDivider: '今天 · 14:03',
      ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">第 3 章 2,140 字 · 回收伏笔中…</span>',
      quickReplies: ['把结尾再收紧 200 字', '不要改动第 2 章的任何一句'],
      artifacts: ['art-ch3', 'art-ch3-diff'],
      steps: [
        { id: 'nc-1', type: 'prompt', at: '14:03', label: '创作指令', text: '续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。' },
        { id: 'nc-2', type: 'thinking', title: '读取上下文', scope: '已发布章节 × 设定基线', duration: '1.1s', state: 'done', open: false, bodyHtml: '先读取第 1–2 章与设定基线，锁定视角为林渡、时态为过去；沈砚的台词一律短句、不解释。本章必须回收「铜牌」并埋下「七点的船」。' },
        { id: 'nc-3', type: 'tool', tool: 'model · 设定归纳', summary: 'model·人物与伏笔归纳 12 条', meta: '2.4s', state: 'done', open: false, body: listHtml([
          { text: '沈砚：报口令式说话，重心在后脚', loc: '第 1、2 章' },
          { text: '铜牌：编号被磨掉，只剩尾勾', loc: '第 1 章埋 · 本章须回收' },
          { text: '老七：未露面，持另一半铜牌', loc: '待引入' },
          { text: '雨：贯穿第 2–4 章，不可中途放晴', loc: '基线约束' }
        ]) },
        { id: 'nc-4', type: 'tool', tool: 'write · 章节', summary: 'write·第 3 章 2,140 字', meta: '18.6s', state: 'done', open: true, body: codeView(C.CH3_MD.split('\n').slice(0, 14).join('\n'), 1) },
        { id: 'nc-5', type: 'thinking', title: '收敛结尾段', scope: '正在重写最后三段', duration: '', state: 'active', open: true, bodyHtml: '结尾段目前把情绪说破了。改用「伞尖磕砖」的声响收束，把「七点的船」留在最后一句台词里，段数从 6 段压到 3 段。' },
        { id: 'nc-6', type: 'tool', tool: 'model · 自检', summary: '口吻与伏笔自检 · 4 / 4 通过', meta: '1.3s', state: 'done', open: false, body: termHtml([
          ['dim', '$ check --chapter 3 --against settings/baseline.yaml'],
          ['ok', '✓ 视角一致（全程林渡）'],
          ['ok', '✓ 沈砚台词 7 句，均为短句且无解释'],
          ['ok', '✓ 铜牌 / 七点的船 / 二楼熄灯 三处伏笔已落'],
          ['acc', '! 结尾段与已写版本差异 14 行 · 需确认后写盘']
        ]) }
      ]
    },
    'char-lead': {
      id: 'char-lead', title: '沈砚定妆 · 主图与三视图', agent: 'agent-character', env: 'comfy', envLabel: 'ComfyUI · soforge_visual_xl',
      approvalMode: 'write', status: 'waiting_approval', outcome: null,
      elapsed: 168, doneSteps: 4, totalSteps: 8,
      goal: '从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。',
      createdAtLabel: '今天 14:02', timeDivider: '今天 · 14:02',
      ticker: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="cmd">等待确认 · 批量 12 张</span>',
      quickReplies: ['先只出三视图', '把外套改成深灰，其他别动'],
      artifacts: ['art-char-card', 'art-quota'],
      steps: [
        { id: 'cl-1', type: 'prompt', at: '14:02', label: '创作指令', text: '从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。' },
        { id: 'cl-2', type: 'thinking', title: '分析需求', scope: '主体 × 构图 × 风格 × 光线', duration: '1.6s', state: 'done', open: false, bodyHtml: '先读第 2 章里关于沈砚的全部描写，判定主体为「完整人物形象」，构图用全身正面，风格锁定概念设计光影、纯色背景。<b>按契约先给建议卡，确认后才回填 ComfyUI 起图。</b>' },
        { id: 'cl-3', type: 'tool', tool: 'model · 建议卡', summary: '正向 3 组 / 反向 1 组 / 成图说明 1 条', meta: '2.1s', state: 'done', open: true, body: codeView([
          '正向 1  完整人物形象，深灰防水外套，袖口磨损，短发鬓角先白',
          '正向 2  侧身站姿，重心在后脚，左手握伞，纯色背景',
          '正向 3  概念设计光影，体积光，人物立绘，3:4',
          '反向    文字, 水印, 多余手指, 面部变形, 复杂背景',
          '说明    主图定气质，三视图只换角度不换服饰与光线'
        ].join('\n'), 1) },
        { id: 'cl-4', type: 'tool', tool: 'comfy · 主图', summary: 'comfy 出图·主图 2/2 张', meta: '31.4s', state: 'done', open: false, body: termHtml(comfyLines('soforge_visual_xl', '00021-lead.png  (1080×1440)', 2)) },
        { id: 'cl-5', type: 'tool', tool: 'write · 设定卡', summary: 'settings/characters/沈砚.md · 5 节', meta: '0.9s', state: 'done', open: false, body: codeView(C.CHAR_CARD_MD.split('\n').slice(0, 12).join('\n'), 1) },
        { id: 'cl-6', type: 'approval', approvalId: 'apr-quota' }
      ]
    },
    'storyboard-ep02': {
      id: 'storyboard-ep02', title: '第 2 集分镜与镜头口径', agent: 'agent-storyboard', env: 'workspace', envLabel: '「黎锻」IP 设定库',
      approvalMode: 'write', status: 'waiting_approval', outcome: null,
      elapsed: 214, doneSteps: 3, totalSteps: 6,
      goal: '把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。',
      createdAtLabel: '今天 13:58', timeDivider: '今天 · 13:58',
      ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">等待确认 · 覆盖结尾段</span>',
      quickReplies: ['镜 06 再短一点', '先别写盘，只给我分镜表'],
      artifacts: ['art-sb-table', 'art-sb-prompt'],
      steps: [
        { id: 'sb-1', type: 'prompt', at: '13:58', label: '创作指令', text: '把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。' },
        { id: 'sb-2', type: 'thinking', title: '按叙事节拍切分', scope: '8 镜 · 总时长 25s', duration: '1.8s', state: 'done', open: false, bodyHtml: '以「递牌—报时—离场」三个节拍切镜，保留两处空镜作节奏切割；本智能体<b>不产出图片</b>，画面口径交给可点名的子智能体。' },
        { id: 'sb-3', type: 'tool', tool: 'model · 分镜表', summary: '分镜表 8 镜 · 6 列', meta: '3.2s', state: 'done', open: true, body: C.tablePreview(['镜', '画面', '景别 / 机位', '镜头', '拍摄理由', '时长'], C.SB_TABLE_ROWS, '第 2 集 · 雨夜来客') },
        { id: 'sb-4', type: 'tool', tool: 'write · 提示词', summary: 'shot-prompts-ep02.md · 8 条', meta: '1.1s', state: 'done', open: false, body: codeView(C.SB_PROMPT_MD.split('\n').slice(0, 10).join('\n'), 1) },
        { id: 'sb-5', type: 'approval', approvalId: 'apr-overwrite' }
      ]
    },
    'ecom-detail': {
      id: 'ecom-detail', title: '保温杯详情页配图', agent: 'agent-ecommerce', env: 'comfy', envLabel: 'ComfyUI · 电商白底模板',
      approvalMode: 'write', status: 'waiting_approval', outcome: null,
      elapsed: 74, doneSteps: 3, totalSteps: 6,
      goal: '给 SKU-1102 出 800×800 白底主图与三张场景图，先不推店铺。',
      createdAtLabel: '今天 14:01', timeDivider: '今天 · 14:01',
      ticker: '<span class="prompt">&gt;</span><span class="mid">publish</span><span class="cmd">等待确认 · 8 张入草稿箱</span>',
      quickReplies: ['先只推白底主图', '场景图换成办公桌环境'],
      artifacts: ['art-ecom-set', 'art-material'],
      steps: [
        { id: 'ec-1', type: 'prompt', at: '14:01', label: '创作指令', text: '给 SKU-1102 出 800×800 白底主图与三张场景图，先不推店铺。' },
        { id: 'ec-2', type: 'thinking', title: '定平台与类目', scope: '平台规范 × 留白位', duration: '1.5s', state: 'done', open: false, bodyHtml: '按保温杯类目确定主图规范：白底、主体占画面 78%、无文字。场景图统一留出右上文案位，尺寸 750×1000。' },
        { id: 'ec-3', type: 'tool', tool: 'comfy · 白底主图', summary: 'comfy 出图·白底主图 3/3 张', meta: '22.8s', state: 'done', open: false, body: termHtml(comfyLines('soforge_ecom_white', 'sku1102-main-01.png  (800×800)', 3)) },
        { id: 'ec-4', type: 'tool', tool: 'comfy · 场景图', summary: 'comfy 出图·场景与卖点 5/5 张', meta: '40.2s', state: 'done', open: true, body: termHtml(comfyLines('soforge_ecom_scene', 'sku1102-scene-05.png  (750×1000)', 5)) },
        { id: 'ec-5', type: 'approval', approvalId: 'apr-publish' }
      ]
    },
    'food-set': {
      id: 'food-set', title: '冬季套餐 · 菜品配图', agent: 'agent-food', env: 'comfy', envLabel: 'ComfyUI · 餐品质感模板',
      approvalMode: 'write', status: 'running', outcome: null,
      elapsed: 58, doneSteps: 2, totalSteps: 5,
      goal: '给这款冬阴功出主图与质感特写，再补一组套餐场景，菜名价格后期添加。',
      createdAtLabel: '今天 14:01', timeDivider: '今天 · 14:01',
      ticker: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="cmd">step 28/48 · 6 / 12 张</span>',
      quickReplies: ['汤面油光再强一档', '外卖容器版本用纸质'],
      artifacts: ['art-food-set'],
      steps: [
        { id: 'fs-1', type: 'prompt', at: '14:01', label: '创作指令', text: '给这款冬阴功出主图与质感特写，再补一组套餐场景，菜名价格后期添加。' },
        { id: 'fs-2', type: 'thinking', title: '定风味区与容器', scope: '泰式 · 堂食 + 外卖', duration: '1.3s', state: 'done', open: false, bodyHtml: '先按菜品形态确定俯视 45° 主视角，质感特写走汤面油光与香草；套餐场景保留桌面负空间给菜名文案位。' },
        { id: 'fs-3', type: 'tool', tool: 'comfy · 菜品主图', summary: 'comfy 出图·主图与特写 4/4 张', meta: '26.5s', state: 'done', open: true, body: termHtml(comfyLines('soforge_food_texture', 'winter-冬阴功-main.png  (1200×900)', 4)) },
        { id: 'fs-4', type: 'thinking', title: '补套餐与外卖版本', scope: '正在出图 8 张', duration: '', state: 'active', open: true, bodyHtml: '同一菜品分堂食与外卖两套容器出图，保证口味一致；外卖版本使用纸质容器并在画面右侧留价格位。' }
      ]
    },
    'art-frame-ep02': {
      id: 'art-frame-ep02', title: '第 2 集分镜画面成图', agent: 'agent-artist', env: 'comfy', envLabel: 'ComfyUI · 单张成图',
      approvalMode: 'write', status: 'completed', outcome: 'done',
      elapsed: 244, doneSteps: 4, totalSteps: 4,
      goal: '按分镜表接手镜头 02 / 04 / 06，出三张能直接用的画面。',
      createdAtLabel: '26 分钟前', timeDivider: '今天 · 13:46',
      ticker: '<span class="prompt">&gt;</span><span class="cmd">ep02-frames</span><span class="ok">✓ 3 帧已交付</span>',
      quickReplies: ['镜 04 换成更近的景别', '把三帧的色温统一'],
      artifacts: ['art-frame-ep02'],
      steps: [
        { id: 'af-1', type: 'prompt', at: '13:46', label: '创作指令', text: '按分镜表接手镜头 02 / 04 / 06，出三张能直接用的画面。' },
        { id: 'af-2', type: 'thinking', title: '读分镜口径', scope: '3 镜 · 景别与理由', duration: '1.2s', state: 'done', open: false, bodyHtml: '逐镜读取拍摄理由，把「以声代情」「维持随时能走」翻译成画面约束；建议卡只补反向词与画幅，不改主体。' },
        { id: 'af-3', type: 'tool', tool: 'comfy · 单张成图', summary: 'comfy 出图·3 帧 / 0 重跑', meta: '52.1s', state: 'done', open: false, body: termHtml(comfyLines('soforge_artist_single_v2', 'ep02-s02 / s04 / s06', 3)) },
        { id: 'af-4', type: 'tool', tool: 'read · 一致性', summary: '与角色主图比对 · 服饰一致', meta: '1.4s', state: 'done', open: false, body: listHtml([
          { text: '外套色值与主图差 ΔE 1.8', loc: '通过' },
          { text: '伞与铜牌形制对齐人物卡', loc: '通过' },
          { text: '镜 06 影子方向与光源不符', loc: '已修正' }
        ]) },
        { id: 'af-5', type: 'summary', tone: 'success', kicker: 'COMPLETED · 原画', title: '分镜画面已交付',
          desc: '按分镜表出图 3 帧，色温与角色主图统一，可直接用于动态样片。出图清单已保存为 ep02-frames.set.json。',
          metrics: [{ icon: 'image', text: '3 帧' }, { icon: 'check', text: '一致性通过' }, { icon: 'clock', text: '4 分 04 秒' }],
          artifacts: ['art-frame-ep02'] }
      ]
    },
    'script-break': {
      id: 'script-break', title: '第 3 章爆款拆解', agent: 'agent-script', env: 'workspace', envLabel: '「黎锻」IP 设定库',
      approvalMode: 'write', status: 'completed', outcome: 'done',
      elapsed: 182, doneSteps: 3, totalSteps: 3,
      goal: '拆解第 3 章，给出钩子、设定基线与可交接的候选清单。',
      createdAtLabel: '48 分钟前', timeDivider: '今天 · 13:16',
      ticker: '<span class="prompt">&gt;</span><span class="cmd">ch03-breakdown.md</span><span class="ok">✓ 已交付</span>',
      quickReplies: ['把钩子压成一页提纲', '补一条与第 4 章的衔接检查'],
      artifacts: ['art-break'],
      steps: [
        { id: 'sc-1', type: 'prompt', at: '13:16', label: '创作指令', text: '拆解第 3 章，给出钩子、设定基线与可交接的候选清单。' },
        { id: 'sc-2', type: 'tool', tool: 'read · 章节', summary: '读取 3 章 · 8,420 字', meta: '1.7s', state: 'done', open: false, body: listHtml([
          { text: '第 1 章 · 铜牌首次出现', loc: '埋点' },
          { text: '第 2 章 · 沈砚口吻定型', loc: '基线' },
          { text: '第 3 章 · 结尾段改写未写盘', loc: '风险' }
        ]) },
        { id: 'sc-3', type: 'tool', tool: 'model · 拆解', summary: '收敛 3 个钩子 · 4 条基线', meta: '3.8s', state: 'done', open: false, body: codeView(C.BREAK_MD.split('\n').slice(0, 12).join('\n'), 1) },
        { id: 'sc-4', type: 'summary', tone: 'success', kicker: 'COMPLETED · 剧本', title: '拆解结论已生成',
          desc: '已给出 3 个钩子、4 条设定基线与 3 处可交接清单，并标出第 3 章结尾段与第 4 章的衔接风险。',
          metrics: [{ icon: 'scissors', text: '3 个钩子' }, { icon: 'shield', text: '1 处风险' }, { icon: 'clock', text: '3 分 02 秒' }],
          artifacts: ['art-break'] }
      ]
    }
  };

  window.SoforgeRuns = {
    APPROVALS_INIT: APPROVALS_INIT,
    RUNS_INIT: RUNS_INIT,
    RUN_ORDER_INIT: ['novel-ch3', 'char-lead', 'storyboard-ep02', 'ecom-detail', 'food-set', 'art-frame-ep02', 'script-break']
  };
})();
