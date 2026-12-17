/* Soforge 移动端原型 — 工具函数、15 枚内置预设专家、流程模板 */
(function () {
  'use strict';

  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (name, cls) => `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#ic-${name}"></use></svg>`;
  const kb = (text) => (new TextEncoder().encode(String(text)).length / 1024).toFixed(1) + ' KB';

  function codeView(text, start) {
    start = start || 1;
    const rows = String(text).split('\n').map((line, i) => `<div class="code-row"><span class="ln">${start + i}</span><code>${esc(line)}</code></div>`).join('');
    return `<div class="code-view">${rows}</div>`;
  }

  function termHtml(lines) {
    return '<div class="term-view">' + lines.map((l) => l[0] ? `<span class="${l[0]}">${esc(l[1])}</span>` : esc(l[1])).join('\n') + '</div>';
  }

  function listHtml(rows) {
    return '<div class="list-view">' + rows.map((r, i) => `<div class="list-row"><span class="idx">${r.idx || i + 1}</span><b>${esc(r.text)}</b><span class="loc">${esc(r.loc || '')}</span></div>`).join('') + '</div>';
  }

  /* ComfyUI 采样进度行（终端滚动条目的真实形制） */
  function comfyLines(workflow, out, count) {
    return [
      ['dim', '$ comfy queue --workflow ' + workflow + ' --batch ' + count],
      ['', '  12% |##             | step 6/48   eta 00:14'],
      ['', '  58% |######8        | step 28/48  eta 00:06'],
      ['acc', ' 100% |##############| step 48/48'],
      ['ok', '✓ saved ' + out]
    ];
  }

  /* ---------- 生成图占位（离线，无网络图片） ---------- */
  function genFrame(o) {
    return `<figure class="gen-frame" style="--r:${o.ratio || '1/1'}">
      <span class="gen-tile tone-${o.tone || 'lime'}">${ic(o.icon || 'image')}<em>${esc(o.label)}</em></span>
      <figcaption><b>${esc(o.label)}</b><span>${esc(o.sub || '')}</span></figcaption>
    </figure>`;
  }
  function galleryHtml(items) {
    return '<div class="gen-gallery">' + items.map((it) => genFrame(it)).join('') + '</div>';
  }

  function diffCount(files) {
    let add = 0, del = 0;
    files.forEach((f) => f.lines.forEach((l) => { if (l[0] === '+') add++; else if (l[0] === '-') del++; }));
    return { add, del };
  }

  function diffHtml(files) {
    let out = '<div class="diff-view">';
    files.forEach((f) => {
      const c = diffCount([f]);
      out += `<div class="diff-file">${ic('file')}<span>${esc(f.file)}</span><b>+${c.add}</b><i>−${c.del}</i></div>`;
      f.lines.forEach(([s, t]) => {
        const cls = s === '+' ? 'add' : s === '-' ? 'del' : 'ctx';
        out += `<div class="diff-line ${cls}"><span class="sign">${s}</span><code>${esc(t)}</code></div>`;
      });
    });
    return out + '</div>';
  }

  function diffText(files) {
    return files.map((f) => {
      const body = f.lines.map(([s, t]) => s + t).join('\n');
      return `diff --git a/${f.file} b/${f.file}\n--- a/${f.file}\n+++ b/${f.file}\n@@ -1,6 +1,8 @@\n${body}`;
    }).join('\n');
  }

  /* 章节改写 diff（第 3 章结尾段重写） */
  const DIFF_CH3 = [
    { file: 'chapters/ch03-雨夜来客.md', lines: [
      [' ', '## 结尾段'],
      ['-', '沈砚把伞放在门边，转身走了。雨声盖过了一切，谁也没有再开口。'],
      ['-', '他走出巷口时回头看了一眼，二楼的灯已经熄了。'],
      ['+', '沈砚把伞放在门边，伞尖在青砖上磕出一声轻响。'],
      ['+', '「明天的船，七点。」他背对着她报时间，像报一句口令。'],
      ['+', '林渡没有应声。她听见雨重新压下来，把那三个字压进了潮湿里。'],
      [' ', ''],
      [' ', '（本章伏笔：铜牌 · 七点的船 · 二楼熄灯）']
    ] },
    { file: 'settings/characters/沈砚.md', lines: [
      ['-', '出场章节: 1, 2'],
      ['+', '出场章节: 1, 2, 3'],
      ['+', '本章新增细节: 伞、报口令式的说话方式'],
      [' ', '关系: 与林渡互不信任，暂成同盟']
    ] }
  ];

  /* ---------- 15 枚内置预设专家（id / 名称 / 职责取自 packages/harness-agent/src/identity.ts） ---------- */
  const PRESETS = [
    {
      id: 'agent-character', name: '角色智能体', short: '角色', group: 'visual', flow: 'image',
      icon: 'user', tone: 'lime', tier: 'full-access', ratio: '3:4', topic: '角色',
      tagline: '从小说章节提取或从零创作角色设定，调用文生图生成角色主图，并按需生成细节设定图。',
      caps: ['章节提取', '角色主图', '三视图', '细节设定图'],
      output: '设定卡 + 主图 + 三视图 + 细节图',
      tools: { image: true, model: true, files: true, publish: false },
      suggestions: [
        '从第 2 章提取主角设定，出主图与三视图，先不要写回设定库。',
        '从零创作反派角色：给出 3 版外形方向，选定后出主图。',
        '按既有设定补一张服饰纹样细节图，保持脸部不变。'
      ]
    },
    {
      id: 'agent-scene', name: '场景智能体', short: '场景', group: 'visual', flow: 'image',
      icon: 'globe', tone: 'sky', tier: 'full-access', ratio: '16:9', topic: '场景',
      tagline: '从小说章节提取或从零创作场景设定，调用文生图生成场景主图，并按需生成细节设定图。',
      caps: ['世界观场景', '场景主图', '氛围光照', '细节设定图'],
      output: '场景卡 + 主图 + 氛围组图',
      tools: { image: true, model: true, files: true, publish: false },
      suggestions: [
        '为第 3 章的雨巷出一张 16:9 场景主图，末世古风光照。',
        '归纳世界观里的三个标志性场景，各出一张概念图。',
        '基于已有主图补一张建筑材质细节图。'
      ]
    },
    {
      id: 'agent-monster', name: '怪物智能体', short: '怪物', group: 'visual', flow: 'image',
      icon: 'claw', tone: 'violet', tier: 'full-access', ratio: '3:4', topic: '怪物',
      tagline: '从小说章节提取或从零创作怪物设定，调用文生图生成怪物主图，并按需生成细节设定图。',
      caps: ['生物设定', '怪物主图', '形态细节', '体型比例'],
      output: '设定卡 + 主图 + 细节图',
      tools: { image: true, model: true, files: true, publish: false },
      suggestions: [
        '按第 4 章描写出一只雾中巨兽，给主图加鳞甲细节图。',
        '从零设计三种首领怪形态，各出一张立绘再比较。',
        '保持既定风格，补一张怪物与角色的体型比例参照图。'
      ]
    },
    {
      id: 'agent-weapon', name: '武器智能体', short: '武器', group: 'visual', flow: 'image',
      icon: 'blade', tone: 'coral', tier: 'full-access', ratio: '4:3', topic: '武器',
      tagline: '从小说章节提取或从零创作武器设定，调用文生图生成武器主图，并按需生成细节设定图。',
      caps: ['器物设定', '武器主图', '结构解构', '纹样细节'],
      output: '设定卡 + 主图 + 解构图',
      tools: { image: true, model: true, files: true, publish: false },
      suggestions: [
        '给主角的佩剑出主图与结构解构图，标注三处纹样来源。',
        '从章节里提取所有提到兵刃，列出设定候选清单。',
        '按既有设定补一张剑柄缠绳特写。'
      ]
    },
    {
      id: 'agent-vehicle', name: '载具智能体', short: '载具', group: 'visual', flow: 'image',
      icon: 'car', tone: 'amber', tier: 'full-access', ratio: '16:9', topic: '载具',
      tagline: '从小说章节提取或从零创作载具设定，调用文生图生成载具主图，并按需生成细节设定图。',
      caps: ['载具设定', '三视图', '内饰细节', '磨损状态'],
      output: '设定卡 + 主图 + 三视图',
      tools: { image: true, model: true, files: true, publish: false },
      suggestions: [
        '为一艘走私艇出主图与侧/正/背三视图，赛博废土质感。',
        '按章节里的旧卡车设定补一张驾驶室内饰细节图。',
        '给同一载具出干净版与战损版两张对比图。'
      ]
    },
    {
      id: 'agent-ecommerce', name: '电商智能体', short: '电商', group: 'commerce', flow: 'image',
      icon: 'cart', tone: 'coral', tier: 'ask', ratio: '1:1', topic: '商品',
      tagline: '按平台规范与商品类目生成详情页配图：白底主图、场景图与卖点图，无字底图、文案后期添加。',
      caps: ['平台规范', '白底主图', '场景图', '卖点图'],
      output: '白底主图 + 场景图 + 卖点图',
      tools: { image: true, model: true, files: true, publish: true },
      suggestions: [
        '给这款保温杯出 800×800 白底主图与 3 张场景图，先不推店铺。',
        '按类目重拍同一商品的卖点图，留出文案位。',
        '读商品资料生成整套详情页配图清单，交我确认后再出图。'
      ]
    },
    {
      id: 'agent-food', name: '食品智能体', short: '食品', group: 'commerce', flow: 'image',
      icon: 'cup', tone: 'amber', tier: 'ask', ratio: '4:3', topic: '餐品',
      tagline: '为点餐系统生成餐品配图：菜品主图、质感特写与套餐场景图，无字底图、菜名价格后期添加。',
      caps: ['菜品形态', '风味区', '质感特写', '套餐场景'],
      output: '菜品主图 + 质感特写 + 套餐图',
      tools: { image: true, model: true, files: true, publish: true },
      suggestions: [
        '给这款冬阴功出主图与一份质感特写，突出汤面油光。',
        '按冬季套餐出 4 张一组的套餐场景图，留菜名文案位。',
        '同一菜品出堂食与外卖两种容器版本对比。'
      ]
    },
    {
      id: 'agent-furniture', name: '家具智能体', short: '家具', group: 'commerce', flow: 'image',
      icon: 'sofa', tone: 'green', tier: 'ask', ratio: '4:3', topic: '家具',
      tagline: '为家具商品生成配图：白底主图、空间场景图、材质细节与成套系列图，尺寸与文案后期添加。',
      caps: ['空间场景', '材质细节', '成套系列', '白底主图'],
      output: '白底主图 + 空间图 + 材质细节',
      tools: { image: true, model: true, files: true, publish: true },
      suggestions: [
        '给这款三人布艺沙发出白底主图与两张客厅场景图。',
        '按同一空间补一张面料材质特写与一套系列图。',
        '同一沙发出浅灰与赭红两个配色的场景对照图。'
      ]
    },
    {
      id: 'agent-script', name: '剧本统筹智能体', short: '剧本', group: 'orchestration', flow: 'write',
      icon: 'scissors', tone: 'sky', tier: 'ask', ratio: '16:9', topic: '剧本',
      tagline: '拆解小说章节或既有剧本，给出爆款拆解结论、设定基线与候选清单，供可点名的子智能体接手画面；不产出图片。',
      caps: ['章节拆解', '设定基线', '候选清单', '口径交接'],
      output: '拆解简报 + 设定基线 + 候选清单',
      tools: { model: true, files: true, image: false, publish: false },
      suggestions: [
        '拆解第 3 章，给出钩子、反转与设定基线，标注可交接给谁。',
        '按既有剧本列出人物弧线的三处断点。',
        '把前两章合并成一份设定基线，冲突项单列待我裁定。'
      ]
    },
    {
      id: 'agent-storyboard', name: '分镜统筹智能体', short: '分镜', group: 'orchestration', flow: 'write',
      icon: 'clapper', tone: 'violet', tier: 'ask', ratio: '16:9', topic: '分镜',
      tagline: '按创作指令给出设定要点与分镜表，逐镜产出镜头提示词与拍摄理由，供可点名的子智能体接手成图；不产出图片。',
      caps: ['分镜表', '镜头提示词', '拍摄理由', '景别节奏'],
      output: '分镜表 + 逐镜提示词',
      tools: { model: true, files: true, image: false, publish: false },
      suggestions: [
        '把第 3 章结尾段拆成 8 个镜头，给景别与拍摄理由。',
        '按分镜表为每个镜头写一条可直接出图的提示词。',
        '对照既有分镜稿指出节奏拖沓的三处并重排。'
      ]
    },
    {
      id: 'agent-artist', name: '原画智能体', short: '原画', group: 'orchestration', flow: 'image',
      icon: 'brush', tone: 'lime', tier: 'full-access', ratio: '1:1', topic: '单张成图',
      tagline: '先分析一句糙词给出含正向、反向提示词与成图说明的建议卡，确认后出一张能直接用的成图；有改图要求时再改图。',
      caps: ['提示词建议卡', '单张成图', '改图', '构图评审'],
      output: '建议卡 + 单张成图',
      tools: { image: true, model: true, files: false, publish: false },
      suggestions: [
        '「雨夜巷口，撑伞的背影」— 先给建议卡，我确认后再出图。',
        '把这张图的主体从站姿改坐姿，其他保持不变。',
        '同一句需求出两版构图，附取舍理由。'
      ]
    },
    {
      id: 'agent-retail-ops', name: '网店运营智能体', short: '运营', group: 'orchestration', flow: 'ops',
      icon: 'chart', tone: 'green', tier: 'ask', ratio: '1:1', topic: '运营',
      tagline: '读商品资料先定平台与类目，按类目换位判定由哪一员主力交付，产出成套图规范、留白位清单与运营结论；不产出图片。',
      caps: ['平台与类目', '换位判定', '成套图规范', '留白位清单'],
      output: '运营结论 + 素材清单 + 图规范',
      tools: { model: true, files: true, publish: true, image: false },
      suggestions: [
        '读这份商品资料，判定主力交付智能体并列缺项清单。',
        '给这家店的健康餐类目出成套图规范与留白位清单。',
        '对照同类目竞品，给出本周上架优先级结论。'
      ]
    },
    {
      id: 'agent-video-blogger', name: '视频博主智能体', short: '博主', group: 'orchestration', flow: 'write',
      icon: 'camera', tone: 'coral', tier: 'ask', ratio: '9:16', topic: '选题',
      tagline: '读账号现状与热点素材，给出起号路线、选题排期、开场抓手与更新节奏，并把封面口径交给可点名的子智能体；不产出图片。',
      caps: ['起号路线', '选题排期', '开场抓手', '封面口径'],
      output: '起号路线 + 选题排期表',
      tools: { model: true, files: true, image: false, publish: false },
      suggestions: [
        '按这个账号现状给 4 周选题排期，每条配开场抓手。',
        '把第 3 章改写成一条 60 秒口播稿并给封面口径。',
        '对照近期热点，指出选题表里最弱的三条。'
      ]
    },
    {
      id: 'agent-ad-creative', name: '广告创意智能体', short: '广告', group: 'orchestration', flow: 'write',
      icon: 'megaphone', tone: 'amber', tier: 'ask', ratio: '16:9', topic: '广告',
      tagline: '按广告创作指令先定创意概念与主视觉方向，给出广告脚本骨架与逐条画面口径建议，供可点名的子智能体接手成图；不产出图片。',
      caps: ['创意概念', '主视觉方向', '脚本骨架', '画面口径'],
      output: '创意概念 + 脚本骨架 + 画面口径',
      tools: { model: true, files: true, image: false, publish: false },
      suggestions: [
        '为这款保温杯定 3 个创意概念，给主视觉方向与取舍理由。',
        '按选定概念出 15 秒脚本骨架与逐镜画面口径。',
        '把广告口径改得更克制，去掉无法验证的功效表述。'
      ]
    },
    {
      id: 'agent-novelist', name: '小说创作智能体', short: '小说', group: 'orchestration', flow: 'write',
      icon: 'book', tone: 'lime', tier: 'full-access', ratio: '3:4', topic: '章节',
      tagline: '按创作指令先搭世界观基调与人物弧线、故事线，给出开篇样章与设定要点清单，供可点名的子智能体接手设定图；不产出图片。',
      caps: ['世界观基调', '人物弧线', '逐章写作', '设定要点'],
      output: '章节正文 + 设定要点清单',
      tools: { model: true, files: true, image: false, publish: false },
      suggestions: [
        '续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。',
        '先搭世界观基调与人物弧线，再给开篇样章 1,200 字。',
        '把第 2 章结尾改写成更紧的 600 字，附改动说明。'
      ]
    }
  ];

  const PRESET_BY_ID = {};
  PRESETS.forEach((p) => { PRESET_BY_ID[p.id] = p; });

  const PRESET_GROUPS = [
    { id: 'visual', name: '视觉设定', desc: '角色 / 场景 / 怪物 / 武器 / 载具', icon: 'image' },
    { id: 'commerce', name: '商业素材', desc: '电商 / 食品 / 家具配图', icon: 'cart' },
    { id: 'orchestration', name: '内容与统筹', desc: '写作、分镜、创意与运营', icon: 'book' }
  ];

  /* 档位（与内核授权档位一致）：full-access 免应答并记审计 / ask 逐次确认 */
  const TIERS = {
    'full-access': { label: 'full-access', desc: '宿主免应答 · 每次调用仍写审计', tone: 'lime' },
    ask: { label: 'ask', desc: '写盘与出图前逐次确认', tone: 'amber' }
  };

  const TOOLS = {
    image: { name: '文生图', icon: 'image', desc: '调用本机 ComfyUI 出图' },
    model: { name: '模型推理', icon: 'sparkles', desc: '归纳、拆解与写作' },
    files: { name: '工作区写盘', icon: 'file', desc: '写入章节、设定与素材' },
    publish: { name: '外部发布', icon: 'external', desc: '推送到店铺或平台草稿箱' }
  };

  const ENVS = [
    { id: 'comfy', name: 'ComfyUI 引擎', desc: '本机 127.0.0.1:8188 · 采样队列', icon: 'image', status: 'online', statusLabel: '在线' },
    { id: 'model', name: '模型网关', icon: 'sparkles', desc: '已注册 2 个模型 · 1 个默认', status: 'online', statusLabel: '在线' },
    { id: 'workspace', name: '创作工作区', icon: 'folder', desc: '章节与设定库 · 可写', status: 'online', statusLabel: '可写' },
    { id: 'publish', name: '发布通道', icon: 'external', desc: '店铺草稿箱 · 仅授权类目', status: 'limited', statusLabel: '受限' }
  ];

  const WORKSPACES = [
    { id: 'dawn-forge', name: '「黎锻」IP 设定库', desc: '长篇 · 12 章 · 4 位成员共享策略', icon: 'briefcase', end: 'mobile' },
    { id: 'shancha', name: '山茶序 · 食品小店', desc: '电商与菜单素材 · 38 个 SKU', icon: 'cart', end: 'mobile' },
    { id: 'sandbox', name: '演示沙箱', desc: '临时数据 · 不写真实工作区', icon: 'server', end: 'mobile' },
    { id: 'repo-dawn', name: '~/projects/dawn-forge', desc: 'PC · 工程目录 · 章节 md 与设定 yaml', icon: 'folder', end: 'pc' },
    { id: 'docs-setting', name: '~/docs/设定库', desc: 'PC · 文档目录 · 只读索引 2.1 万条', icon: 'book', end: 'pc' }
  ];

  const envOf = (id) => ENVS.find((e) => e.id === id) || ENVS[0];

  /* 每位预设的运行环境候选（推荐项在前） */
  PRESETS.forEach((p) => {
    const ids = p.flow === 'image' ? ['comfy', 'workspace', 'model'] : p.flow === 'ops' ? ['workspace', 'model', 'publish'] : ['workspace', 'model'];
    p.envs = ids.map((e, i) => Object.assign({}, envOf(e), { recommended: i === 0, name: envOf(e).name }));
  });

  /* ---------- 快速开始 / 发起任务默认稿 ---------- */
  const DRAFT_PRESETS = {
    character: { preset: 'agent-character', goal: '从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。' },
    novel: { preset: 'agent-novelist', goal: '续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。' },
    storyboard: { preset: 'agent-storyboard', goal: '把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。' },
    ecommerce: { preset: 'agent-ecommerce', goal: '给这款保温杯出 800×800 白底主图与三张场景图，先不推店铺。' },
    blank: { preset: 'agent-novelist', goal: '' }
  };

  /* ---------- 三条流程模板：声明标签与产物集，逐步模拟脚本见 flows2.js ---------- */
  const FLOWS = {
    image: {
      id: 'image', label: '出图链',
      artifacts: ['gallery', 'setting-card', 'quota']
    },
    write: {
      id: 'write', label: '写作链',
      artifacts: ['chapter', 'diff', 'setting-card']
    },
    ops: {
      id: 'ops', label: '运营链',
      artifacts: ['table', 'material', 'brief']
    }
  };

  window.SoforgeData = {
    esc, ic, kb, codeView, termHtml, listHtml, comfyLines, genFrame, galleryHtml,
    diffHtml, diffText, diffCount, DIFF_CH3,
    PRESETS, PRESET_BY_ID, PRESET_GROUPS, TIERS, TOOLS, ENVS, WORKSPACES, envOf,
    DRAFT_PRESETS, FLOWS
  };
})();
