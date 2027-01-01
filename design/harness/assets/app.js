/* ============================================================================
 * SoForge Harness · 设计稿评审台脚本（Phase 3，原生 JS，零依赖，file:// 可直接跑）
 * ----------------------------------------------------------------------------
 * 结构：
 *   · 状态 S（场景 / 主题 / 视口 / 各演示态）由 URL 参数初始化，控件点击后重渲染
 *   · 画框（.frame）按真实 px 布局，缩放只作用于外层 transform
 *   · 演示面板（.bench-panel）与工具条（.bench）属于评审台，不是产品界面
 * ========================================================================== */
(function () {
  'use strict';

  var D = window.SF_DEMO;

  /* ------------------------------ 图标（内联 SVG） ------------------------------ */
  var P = {
    sigil: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M12 8.4l4.2 2.3v4.6L12 17.6l-4.2-2.3v-4.6z"/>',
    chevDown: '<path d="M6 9.5l6 5.5 6-5.5"/>',
    chevRight: '<path d="M9.5 6l6 6-6 6"/>',
    chevUp: '<path d="M6 14.5l6-5.5 6 5.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sparkle: '<path d="M12 4l1.9 5.1L19 11l-5.1 1.9L12 18l-1.9-5.1L5 11l5.1-1.9z"/>',
    shield: '<path d="M12 3.5l7 2.8v5.9c0 3.9-2.9 6.3-7 8.3-4.1-2-7-4.4-7-8.3V6.3z"/>',
    model: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2.6M12 17.9v2.6M3.5 12h2.6M17.9 12h2.6M6 6l1.9 1.9M16.1 16.1L18 18M18 6l-1.9 1.9M7.9 16.1L6 18"/>',
    send: '<path d="M5 12h13M12.5 6l6 6-6 6"/>',
    stop: '<rect x="7.5" y="7.5" width="9" height="9" rx="1.6"/>',
    dots: '<circle cx="6" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.15" fill="currentColor" stroke="none"/>',
    close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    minimize: '<path d="M6 12h12"/>',
    maximize: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    search: '<circle cx="11" cy="11" r="6.2"/><path d="M19.6 19.6L15.2 15.2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.4M12 18.1v2.4M3.5 12h2.4M18.1 12h2.4M6 6l1.7 1.7M16.3 16.3L18 18M18 6l-1.7 1.7M7.7 16.3L6 18"/>',
    check: '<path d="M5.2 12.6l4.4 4.4L18.8 7.6"/>',
    dash: '<path d="M6 12h12"/>',
    circle: '<circle cx="12" cy="12" r="6.4"/>',
    half: '<path d="M12 4.6a7.4 7.4 0 0 1 0 14.8z" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="7.4"/>',
    alert: '<path d="M12 4.6l8.4 14.8H3.6z"/><path d="M12 10.2v4.2"/><circle cx="12" cy="16.6" r=".8" fill="currentColor" stroke="none"/>',
    folder: '<path d="M4 7.6A1.6 1.6 0 0 1 5.6 6h3.6l2 2.6h7.2A1.6 1.6 0 0 1 20 10.2v7.2a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 17.4z"/>',
    refresh: '<path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.3M19.4 4.6V10H14"/>',
    clock: '<circle cx="12" cy="12" r="7.8"/><path d="M12 8v4.4l3 1.9"/>',
    panelLeft: '<rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2"/><path d="M9.6 4.6v14.8"/>',
    dot: '<circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5.6" y="10.6" width="12.8" height="9" rx="2"/><path d="M8.6 10.6V8.2a3.4 3.4 0 0 1 6.8 0v2.4"/>',
    arrowRight: '<path d="M5 12h13M12.5 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H6M11.5 6l-6 6 6 6"/>'
  };

  function ic(name, size) {
    var s = size || 16;
    return (
      '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" aria-hidden="true" ' +
      'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (P[name] || '') + '</svg>'
    );
  }

  /* --------------------------------- 状态 --------------------------------- */
  var S = {
    /* 评审台 */
    scene: 'welcome',       /* welcome | session | done | settings | approval */
    theme: 'ironcore',
    vp: '1320x860',
    zoom: 'fit',            /* fit | 1 */
    chrome: '1',            /* 0 = 只留画框（精确 px 截图） */
    panel: '1',
    /* 产品演示态 */
    empty: 'B',             /* A | B | C */
    task: 'running',        /* idle | running | awaiting | done | aborted | unknown */
    flavor: 'all',          /* all | failed | skipped */
    kind: 'longtask',       /* longtask | plan | todo | delivery */
    plan: 'locked',         /* null | planning | review | locked */
    approval: 'safe',       /* safe | danger | cancelled | unavailable */
    tier: 'ask-every-time',
    budget: 'estimate',     /* estimate | over | limit */
    ctx: 'off',             /* off | warn | danger */
    composer: 'default',    /* default | no-model | no-workspace | running */
    emit: 'online',         /* online | offline | standby */
    rail: 'open',
    taskOpen: 'auto',       /* auto | 1 | 0 */
    reduce: '0',
    sec: 'model',
    tab: 'defaults',
    sampleText: '',         /* 空态点示例任务后填入输入区的文本 */
    planReview: false,      /* 计划评审弹窗（plan-review-dialog） */
    /* 运行时交互态（不进 URL 也可） */
    modalOpen: false,
    decision: '',           /* allowed-once | allowed-session | rejected */
    tierConfirm: false,
    tierJustSet: '',
    palette: false,
    menu: '',
    planWarn: '0'
  };

  function fromURL() {
    var q;
    try {
      q = new URLSearchParams(location.search);
    } catch (e) {
      return;
    }
    Object.keys(S).forEach(function (k) {
      if (q.has(k)) {
        var v = q.get(k);
        if (v !== null && v !== '') S[k] = v;
      }
    });
    /* 布尔态归一（URL 里是字符串） */
    S.modalOpen = (S.modalOpen === true || String(S.modalOpen) === '1' || String(S.modalOpen) === 'true');
    S.planReview = (S.planReview === true || String(S.planReview) === '1' || String(S.planReview) === 'true');

    S.palette = (S.palette === true || String(S.palette) === '1');

    /* 场景默认值：只在 URL 没显式给对应键时生效，便于直接截图 */
    if (!q.has('composer')) {
      if (S.scene === 'session' || S.scene === 'approval') S.composer = 'running';
      if (S.scene === 'settings') S.composer = 'no-model';
    }
    if (S.scene === 'session' && !q.has('task')) S.task = 'awaiting';
    if (S.scene === 'approval') {
      if (!q.has('task')) S.task = 'awaiting';
      if (!q.has('modal')) S.modalOpen = true;
    }
    if (S.scene === 'done') {
      if (!q.has('task')) S.task = 'done';
      if (!q.has('taskOpen')) S.taskOpen = '1';
    }
    if (S.scene === 'settings') {
      if (!q.has('sec')) S.sec = 'model';
      if (!q.has('tab')) S.tab = 'roster';
    }

    /* 计划评审深链：plan=review 默认展开评审弹窗（除非显式 planReview=0） */
    if (S.plan === 'review' && !q.has('planReview')) S.planReview = true;

    /* 旧深链兼容（UX-SPEC §3.3）：旧分区 id 落到新 rail 项与页签，不再出现空白壳页。
       必须放在场景默认值之后，避免被 settings 默认 tab=roster 覆盖 */
    var LEGACY_SEC = {
      agents: ['agent-presets', 'roster'],
      'agent-presets': ['agent-presets', 'default'],
      tools: ['skills', 'defaults'],
      workflows: ['skills', 'binding'],
      language: ['appearance', null]
    };
    if (LEGACY_SEC[S.sec]) {
      var lm = LEGACY_SEC[S.sec];
      S.sec = lm[0];
      if (lm[1] && !q.has('tab')) S.tab = lm[1];
    }
  }

  /* ------------------------------- 小工具 -------------------------------- */
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var TASK_WORD = {
    idle: '未开始', running: '进行中', awaiting: '待审批',
    done: '已完成', aborted: '已中止', unknown: '未记录'
  };

  var UNIT_ICON = { pending: 'circle', running: 'half', done: 'check', skipped: 'dash', failed: 'alert' };
  var UNIT_WORD = { pending: '待执行', running: '进行中', done: '已完成', skipped: '已跳过', failed: '失败' };

  function isTerminal(t) {
    return t === 'done' || t === 'aborted';
  }

  /* 单元状态分布：done 只计 done，skipped/failed 不计入 done（UX-03 的红线） */
  function unitStatuses(t) {
    var n = D.units.length;
    var a = [];
    var i;
    if (t === 'idle') {
      for (i = 0; i < n; i++) a.push('pending');
    } else if (t === 'running') {
      for (i = 0; i < n; i++) a.push(i < 6 ? 'done' : i === 7 ? 'running' : 'pending');
      a[6] = 'skipped';
    } else if (t === 'awaiting') {
      for (i = 0; i < n; i++) a.push(i < 7 ? 'done' : i === 8 ? 'running' : 'pending');
      a[7] = 'skipped';
    } else if (t === 'aborted') {
      for (i = 0; i < n; i++) a.push(i < 9 ? 'done' : 'pending');
      a[9] = 'skipped';
    } else if (t === 'done') {
      if (S.flavor === 'failed') {
        for (i = 0; i < n; i++) a.push('done');
        a[9] = 'failed';
        a[15] = 'skipped';
        a[18] = 'failed';
      } else if (S.flavor === 'skipped') {
        for (i = 0; i < n; i++) a.push('done');
        a[15] = 'skipped';
        a[18] = 'skipped';
      } else {
        for (i = 0; i < n; i++) a.push('done');
      }
    } else {
      return null;
    }
    return a;
  }

  function countOf(list) {
    var c = { done: 0, failed: 0, skipped: 0, pending: 0, running: 0 };
    list.forEach(function (s) { c[s] = (c[s] || 0) + 1; });
    return c;
  }

  /* ============================== 窗口栏 ============================== */
  function winbar() {
    var narrow = S.vp.indexOf('1024') === 0;
    var brand = narrow
      ? '<span class="win-brand-text">HARNESS</span>'
      : '<span class="win-brand-text">SOFORGE <span class="thin">HARNESS</span></span>';
    var engWord = { online: '在线', offline: '离线', standby: '待机' }[S.emit];
    return '' +
      '<div class="winbar">' +
        '<div class="win-brand">' +
          '<span class="win-brand-mark">' + ic('sigil', 20) + '</span>' + brand +
        '</div>' +
        '<div class="win-gap"></div>' +
        '<button class="eng-btn" type="button" data-testid="engine-status" data-engine="' + S.emit + '" ' +
          'data-act="goto-connection" title="引擎连接（点开设置）" aria-label="引擎' + engWord + '，打开引擎连接设置">' +
          '<span class="eng-dot" aria-hidden="true"></span><span>' + engWord + '</span>' +
        '</button>' +
        '<button class="icon-btn" type="button" data-testid="cmd-palette-open" data-act="open-palette" ' +
          'aria-label="命令面板 ⌘K" title="命令面板 ⌘K">' + ic('search', 16) + '</button>' +
        '<div class="win-ctrls">' +
          '<button class="win-ctrl" type="button" data-ctrl="min" aria-label="最小化" title="最小化">' + ic('minimize', 16) + '</button>' +
          '<button class="win-ctrl" type="button" data-ctrl="max" aria-label="最大化" title="最大化">' + ic('maximize', 16) + '</button>' +
          '<button class="win-ctrl" type="button" data-ctrl="close" aria-label="关闭" title="关闭">' + ic('close', 16) + '</button>' +
        '</div>' +
      '</div>';
  }

  /* ================================ 左栏 ================================ */
  function railHTML() {
    if (S.rail === 'collapsed') return '';
    var noWs = S.empty === 'A' && S.scene === 'welcome';
    var top;
    if (noWs) {
      top = '<button class="rail-add" type="button" data-testid="rail-add-workspace" data-act="add-workspace">' +
        ic('plus', 16) + '<span>添加工作区</span></button>';
    } else {
      top = '' +
        '<div class="menu-wrap mw-block">' +
          '<button class="ws-select" type="button" data-testid="rail-workspace-select" aria-haspopup="menu" ' +
            'aria-expanded="' + (S.menu === 'ws') + '" data-act="menu:ws">' +
            '<span class="ws-select-name">' + esc(D.workspace.name) + '</span>' +
            '<span class="ws-select-count">' + D.workspace.sessions + ' 个会话</span>' +
            ic('chevDown', 14) +
          '</button>' +
          (S.menu === 'ws' ? wsMenu() : '') +
        '</div>' +
        '<button class="rail-new" type="button" data-testid="rail-new-session" data-act="new-session">' +
          ic('plus', 16) + '<span>新会话</span>' +
        '</button>';
    }

    return '' +
      '<aside class="rail" data-collapsed="0" aria-label="左栏">' +
        '<div class="rail-top">' + top + '</div>' +
        '<div class="rail-list">' + railList(noWs) + '</div>' +
        '<div class="rail-foot">' +
          '<span class="avatar" aria-hidden="true">铁</span>' +
          '<span class="account-meta">' +
            '<span class="account-name">本地工作区</span>' +
            '<span class="account-mail">未登录 · 仅本机</span>' +
          '</span>' +
          '<button class="foot-btn" type="button" data-act="goto-settings" aria-label="打开设置 ⌘," title="设置 ⌘,">' +
            ic('gear', 14) + '<span>设置</span>' +
          '</button>' +
        '</div>' +
      '</aside>';
  }

  function wsMenu() {
    return '' +
      '<div class="menu" role="menu" data-testid="rail-workspace-menu" style="width:100%">' +
        '<button class="menu-item" type="button" role="menuitemradio" aria-checked="true" data-act="noop">' +
          '<span class="rail-sig" data-kind="running"><span class="run-dot" aria-hidden="true"></span></span>' +
          esc(D.workspace.name) + '<span class="mi-desc">' + D.workspace.sessions + ' 个会话</span>' +
        '</button>' +
        '<button class="menu-item" type="button" role="menuitemradio" aria-checked="false" data-act="noop">' +
          '素材库<span class="mi-desc">2 个会话</span>' +
        '</button>' +
        '<div class="menu-sep"></div>' +
        '<button class="menu-item" type="button" role="menuitem" data-act="noop">已封存（1）</button>' +
        '<button class="menu-item" type="button" role="menuitem" data-act="add-workspace">＋ 添加工作区</button>' +
        '<button class="menu-item" type="button" role="menuitem" data-act="noop">管理工作区…</button>' +
      '</div>';
  }

  function railList(noWs) {
    if (noWs) return '';
    var populated = S.scene === 'session' || S.scene === 'done' || S.scene === 'approval' || S.empty === 'C';
    if (!populated) {
      return '<div class="rail-empty">该工作区还没有会话</div>';
    }
    if (S.empty === 'C' && S.scene === 'welcome') {
      return '<div class="rail-group">今天</div>' +
        '<button class="rail-item" type="button" aria-current="true" data-act="noop">' +
        '<span class="rail-item-title">新会话</span></button>';
    }
    var groups = [
      { label: '进行中', key: 'running' },
      { label: '今天', key: 'today' },
      { label: '近 7 天', key: 'week' },
      { label: '更早', key: 'earlier' }
    ];
    return groups.map(function (g) {
      var items = D.sessions[g.key] || [];
      if (!items.length) return '';
      var rows = items.map(function (s) {
        var sig = '';
        if (s.sig === 'running') {
          sig = '<span class="rail-sig" data-kind="running" role="status" aria-label="正在运行">' +
            '<span class="run-dot" aria-hidden="true"></span></span>';
        } else if (s.sig === 'awaiting') {
          sig = '<span class="rail-sig" data-kind="awaiting" data-testid="rail-session-awaiting" ' +
            'role="status" aria-label="等待你批准">' + ic('alert', 12) + '<span>待审批</span></span>';
        }
        return '<button class="rail-item" type="button" ' + (s.current ? 'aria-current="true"' : '') +
          ' data-act="noop"><span class="rail-item-title">' + esc(s.title) + '</span>' + sig + '</button>';
      }).join('');
      return '<div class="rail-group">' + g.label + '</div>' + rows;
    }).join('');
  }

  /* ============================== 舞台头 ============================== */
  function stageTitle() {
    if (S.scene === 'welcome') {
      if (S.empty === 'A') return '还没有工作区';
      return S.empty === 'C' ? '未命名会话' : '新会话';
    }
    if (S.scene === 'done') return '铁砧工坊 · 20 张主视觉资产';
    if (S.scene === 'approval') return '学徒三视图与手部特写';
    return '铁砧工坊 · 20 张主视觉资产';
  }

  function stageStatus() {
    if (S.scene === 'welcome') return null;
    if (S.task === 'running') return { word: '生成中', tone: 'accent' };
    if (S.task === 'awaiting') return { word: '等待审批', tone: 'warning' };
    if (S.task === 'done') {
      return S.flavor === 'failed'
        ? { word: '已完成', tone: 'danger' }
        : { word: '已完成', tone: 'success' };
    }
    if (S.task === 'aborted') return { word: '已中止', tone: 'neutral' };
    return null;
  }

  function planChip() {
    var phase = S.plan === 'null' ? null : S.plan;
    var mainBtn = '';
    if (!phase) {
      mainBtn = '<button class="plan-main" type="button" data-testid="stage-plan-enter" data-act="plan:enter" ' +
        'aria-label="进入规划" title="进入规划">' +
        ic('sparkle', 14) + '<span class="lbl">进入规划</span></button>';
    } else if (phase === 'planning') {
      mainBtn = '<button class="plan-main" type="button" data-testid="stage-plan-exit" data-act="plan:exit" ' +
        'aria-label="退出规划" title="退出规划">' +
        ic('arrowLeft', 14) + '<span class="lbl">退出规划</span></button>';
    } else if (phase === 'review') {
      mainBtn = '<button class="plan-main" type="button" data-testid="stage-plan-review" data-act="plan:review" ' +
        'aria-label="查看评审" title="查看评审">' +
        ic('check', 14) + '<span class="lbl">查看评审</span></button>';
    } else {
      mainBtn = '<button class="plan-main" type="button" data-testid="stage-plan-replan" data-act="plan:replan" ' +
        'aria-label="重新规划" title="重新规划">' +
        ic('refresh', 14) + '<span class="lbl">重新规划</span></button>';
    }
    var chip = '';
    if (phase) {
      var tone = phase === 'locked' ? 'chip-success' : phase === 'review' ? 'chip-warning' : 'chip-info';
      chip = '<span class="chip ' + tone + '" data-testid="stage-plan-chip">' + D.planPhaseLabel[phase] + '</span>';
    }
    return '<div class="stage-head-right" data-testid="stage-plan-actions">' +
      chip + mainBtn + overflowMenuForStage(phase) + '</div>';
  }

  function overflowMenuForStage(phase) {
    var items = [];
    items.push('<button class="menu-item" type="button" role="menuitem" data-act="noop">查看计划</button>');
    if (phase && phase !== 'planning') {
      items.push('<button class="menu-item" type="button" role="menuitem" data-testid="stage-plan-exit" data-act="plan:exit">退出规划</button>');
    }
    if (phase !== 'locked') {
      items.push('<button class="menu-item" type="button" role="menuitem" data-testid="stage-plan-replan" data-act="plan:replan">重新规划</button>');
    }
    items.push('<div class="menu-sep"></div>');
    items.push('<button class="menu-item" type="button" role="menuitem" data-act="toggle-task">' +
      (isCardOpen() ? '折叠任务卡' : '展开任务卡') + '</button>');
    return '' +
      '<div class="menu-wrap">' +
        '<button class="icon-btn" type="button" data-testid="stage-overflow" aria-haspopup="menu" ' +
          'aria-expanded="' + (S.menu === 'stage') + '" data-act="menu:stage" aria-label="更多" title="更多">' +
          ic('dots', 16) +
        '</button>' +
        (S.menu === 'stage' ? '<div class="menu" role="menu" data-align="right">' + items.join('') + '</div>' : '') +
      '</div>';
  }

  function stageHead() {
    var st = stageStatus();
    var collapseLabel = S.rail === 'collapsed' ? '展开侧栏 ⌘B' : '折叠侧栏 ⌘B';
    var chipHTML = st
      ? '<span class="chip chip-' + st.tone + '" data-testid="stage-status-chip">' + st.word + '</span>'
      : '';
    var mini = '';
    if (S.scene !== 'welcome' && S.task !== 'unknown' && S.task !== 'idle') {
      var list = unitStatuses(S.task) || [];
      var c = countOf(list);
      var pct = list.length ? Math.round((c.done / list.length) * 100) : 0;
      var tone = S.task === 'done' && S.flavor === 'failed' ? 'danger' : S.task === 'done' ? 'success' : 'accent';
      mini = '<div class="mini-progress" data-testid="stage-task-progress" data-tone="' + tone + '" aria-hidden="true">' +
        '<i style="width:' + pct + '%"></i></div>';
    }
    return '' +
      '<div class="stage-head">' +
        '<button class="icon-btn" type="button" data-testid="rail-collapse" data-act="toggle-rail" ' +
          'aria-label="' + collapseLabel + '" aria-expanded="' + (S.rail !== 'collapsed') + '" title="' + collapseLabel + '">' +
          ic('panelLeft', 16) +
        '</button>' +
        '<span class="stage-title" data-testid="stage-title">' + esc(stageTitle()) + '</span>' +
        chipHTML +
        '<div class="win-gap"></div>' +
        mini +
        (S.scene === 'welcome' ? '' : planChip()) +
      '</div>';
  }

  /* ============================== 空态 ============================== */
  function emptyStage() {
    var v = S.empty;
    var samples = D.samples.map(function (t, i) {
      return '<button class="sample" type="button" data-testid="empty-stage-sample" data-act="use-sample" ' +
        'data-sample="' + i + '">' + esc(t) + '</button>';
    }).join('');

    if (v === 'A') {
      return '' +
        '<div class="empty">' +
          '<span class="empty-mark">' + ic('folder', 22) + '</span>' +
          '<h1 class="empty-title">先添加一个工作区</h1>' +
          '<p class="empty-desc">会话与产出都保存在工作区目录里。添加之后就能新建会话，把任务交给一个 Agent 预设。</p>' +
          '<div class="empty-cta-row">' +
            '<button class="btn btn-primary btn-lg" type="button" data-testid="empty-stage-cta" data-act="add-workspace">添加工作区</button>' +
          '</div>' +
        '</div>';
    }
    if (v === 'C') {
      return '' +
        '<div class="empty">' +
          '<span class="empty-mark">' + ic('sparkle', 22) + '</span>' +
          '<h1 class="empty-title">先选一枚 Agent 预设</h1>' +
          '<p class="empty-desc">它决定这一轮由谁来做、按什么策略推进。选好之后在下方描述任务即可。</p>' +
          '<div class="empty-cta-row">' +
            '<button class="btn btn-primary btn-lg" type="button" data-testid="empty-stage-cta" data-act="pick-preset">选择 Agent 预设</button>' +
          '</div>' +
          '<div class="samples">' + samples + '</div>' +
        '</div>';
    }
    return '' +
      '<div class="empty">' +
        '<span class="empty-mark">' + ic('sparkle', 22) + '</span>' +
        '<h1 class="empty-title">把一件事说明白，交给一个 Agent 预设</h1>' +
        '<p class="empty-desc">选一个 Agent 预设，交给它一件长任务：它会按交付单元推进，最后给你一份交付清单。</p>' +
        '<div class="empty-cta-row">' +
          '<button class="btn btn-primary btn-lg" type="button" data-testid="empty-stage-cta" data-act="new-session">新建会话</button>' +
        '</div>' +
        '<button class="link-inline" type="button" data-act="goto-presets">查看 Agent 预设</button>' +
        '<div class="samples">' + samples + '</div>' +
      '</div>';
  }

  /* ============================== 会话流 ============================== */
  function userMsg(text) {
    return '<div class="msg-user">' + esc(text) + '</div>';
  }

  function agentTurn(o) {
    return '' +
      '<article class="turn">' +
        '<div class="turn-head">' +
          '<span class="turn-name">' + esc(o.name) + '</span>' +
          '<span class="turn-time">' + esc(o.time) + '</span>' +
          '<button class="icon-btn" type="button" data-act="noop" aria-label="更多：复制 / 重试 / 查看事件" title="更多">' +
            ic('dots', 16) + '</button>' +
        '</div>' +
        '<div class="turn-body">' + o.body + '</div>' +
      '</article>';
  }

  function deliverBlock() {
    var rows = [
      ['forge-hero', '主视觉：铁砧工坊的晨光构图'],
      ['apprentice-turn', '学徒三视图'],
      ['anvil-detail', '铁砧与夹具材质细节'],
      ['contact-sheet', '联络表排版（4×5）'],
      ['manifest', '交付清单生成']
    ].map(function (r) {
      return '<div class="deliver-row"><span class="k">' + r[0] + '</span>' +
        '<span class="t">' + esc(r[1]) + '</span>' +
        '<span class="chip chip-success">已完成</span></div>';
    }).join('');
    return '<p>20 个交付单元已收口，交付清单如下（写在 <code>outputs/images/forge-assets/</code>）：</p>' +
      '<div class="deliver">' + rows + '</div>';
  }

  function approvalArea() {
    if (S.decision) {
      var map = {
        'allowed-once': ['success', '已允许一次'],
        'allowed-session': ['success', '本会话内已允许'],
        'rejected': ['danger', '已拒绝']
      };
      var m = map[S.decision];
      return '<div class="outcome" role="status" data-tone="' + m[0] + '" data-testid="tool-approval-outcome">' +
        ic(m[0] === 'success' ? 'check' : 'close', 14) + '<span>' + m[1] + '</span></div>';
    }
    if (S.approval === 'cancelled') {
      return '<div class="outcome" role="status" data-tone="" data-testid="tool-approval-cancelled">' +
        ic('dash', 14) + '<span>本次调用已取消</span></div>';
    }
    if (S.approval === 'unavailable') {
      return '<div class="outcome" role="status" data-tone="" data-testid="tool-approval-unavailable">' +
        ic('alert', 14) + '<span>该工具当前不可用，本次调用未执行</span></div>';
    }
    if (S.task !== 'awaiting') return '';
    return '' +
      '<div class="approval-bar" data-testid="approval-bar" role="status" aria-live="polite" ' +
        'aria-label="等待你批准：写入 outputs/images/forge-assets/forge-hero.png">' +
        '<span class="chip chip-warning"><span class="chip-dot" aria-hidden="true"></span>待审批</span>' +
        '<span class="approval-bar-text" title="等待你批准：写入 outputs/images/forge-assets/forge-hero.png">等待你批准：写入 <code>outputs/images/forge-assets/forge-hero.png</code></span>' +
        '<span class="approval-bar-actions">' +
          '<button class="tiny-btn" type="button" data-act="decide:allowed-once">仅本次</button>' +
          '<button class="tiny-btn" type="button" data-act="decide:allowed-session">本次会话</button>' +
          '<button class="tiny-btn tiny-btn-danger" type="button" data-act="decide:rejected">拒绝</button>' +
          '<button class="tiny-btn" type="button" data-testid="approval-bar-detail" data-act="open-approval">查看详情</button>' +
        '</span>' +
      '</div>';
  }

  function messages() {
    var out = [];
    out.push('<div class="day-sep">今天 14:20</div>');
    out.push(userMsg('为一套铁匠工坊主题画 20 张主视觉资产图：晨昏双色板、学徒三视图、铁砧与夹具细节，最后给交付清单。'));
    out.push(agentTurn({
      name: '图像资产',
      time: '14:21',
      body: '<p>收到。我先把它拆成 20 个交付单元：锁双色板 → 出主视觉 → 补细节 → 统一打包，完成时给你一份交付清单。</p>' +
        '<ul><li>规划里只产出计划，不执行交付单元</li><li>预算按 20 轮 × 600 字／单元估算，只提示不阻断</li></ul>'
    }));
    out.push(approvalArea());
    out.push('<div class="plan-stack" data-testid="session-plan-stack">' + taskCard() + '</div>');
    if (S.scene === 'done') {
      out.push(agentTurn({ name: '图像资产', time: '14:52', body: deliverBlock() }));
    }
    return out.join('');
  }

  /* ============================== 任务卡 ============================== */
  function isCardOpen() {
    if (S.task === 'unknown') return false;
    if (S.taskOpen === 'auto') return !isTerminal(S.task);
    return S.taskOpen === '1';
  }

  function taskCard() {
    if (S.task === 'unknown') {
      return '<p class="hintline" data-testid="long-task-unknown">本会话未记录任务进度</p>';
    }
    var list = unitStatuses(S.task);
    var total = list.length;
    var c = countOf(list);
    var done = c.done;
    var open = isCardOpen();
    var terminal = isTerminal(S.task);
    var failed = c.failed;
    var skipped = c.skipped;

    var tone = 'accent';
    var fillWord = '';
    if (S.task === 'done') {
      if (failed > 0) { tone = 'danger'; fillWord = failed + ' 项失败'; }
      else if (skipped > 0) { tone = 'success'; fillWord = skipped + ' 项跳过'; }
      else { tone = 'success'; fillWord = '已全部完成'; }
    } else if (S.task === 'aborted') {
      tone = 'neutral'; fillWord = '已中止';
    }

    var head = '' +
      '<header class="taskhead">' +
        '<span class="state-dot" aria-hidden="true"></span>' +
        '<span class="task-title">长任务</span>' +
        '<span class="task-state-word">' + TASK_WORD[S.task] + '</span>' +
        headSub(failed, skipped) +
        '<span class="task-count tnum" data-testid="long-task-count" aria-label="已完成 ' + done + ' 项，共 ' + total + ' 项">' +
          done + ' / ' + total +
        '</span>' +
        '<button class="icon-btn" type="button" data-testid="task-card-toggle" data-act="toggle-task" ' +
          'aria-expanded="' + open + '" aria-controls="task-card-body" ' +
          'aria-label="' + (open ? '折叠长任务卡' : '展开长任务卡') + '" title="' + (open ? '折叠' : '展开') + '">' +
          ic(open ? 'chevUp' : 'chevDown', 16) +
        '</button>' +
      '</header>';

    var body = '';
    if (open) {
      var pct = total ? Math.round((done / total) * 100) : 0;
      body += '<div class="bar" role="progressbar" data-testid="long-task-bar" data-tone="' + tone + '" ' +
        'aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + done + '" ' +
        'aria-valuetext="' + done + '/' + total + ' 单元已完成"><i style="width:' + pct + '%"></i></div>';

      if (S.task === 'running' || S.task === 'awaiting') {
        var curIdx = list.indexOf('running');
        var cur = curIdx >= 0 ? D.units[curIdx] : null;
        if (cur) {
          body += '<div class="current-row" data-testid="long-task-current">' +
            '<span class="chip chip-accent">进行中</span>' +
            '<span class="current-title">' + esc(cur.title) + '</span>' +
            '<span class="unit-key">' + cur.key + '</span>' +
            '</div>';
        }
      }

      if (S.kind === 'plan') body += planSeg();
      else if (S.kind === 'todo') body += todoSeg();
      else body += unitsList(list);
    }

    var summary = '';
    if (terminal) {
      summary = '<div class="tasksummary" data-testid="long-task-summary">' +
        '<span class="tasksummary-label">交付清单 · ' + total + ' 项</span>' +
        (tone === 'danger'
          ? '<span class="tasksummary-note" data-testid="long-task-failed-note">含 ' + failed + ' 项未通过</span>'
          : (S.task === 'done' && skipped > 0 && failed === 0
            ? '<span class="chip chip-success" data-testid="long-task-finished" data-tone="success">已完成</span>' +
              '<span class="tasksummary-note" data-testid="long-task-skipped-note">' + skipped + ' 项跳过</span>'
            : '<span class="chip chip-' + (tone === 'success' ? 'success' : 'neutral') +
              '" data-testid="long-task-finished" data-tone="' + tone + '">' + fillWord + '</span>')) +
        (S.task === 'aborted'
          ? '<span class="hintline">保留已完成单元</span>'
          : '') +
        '</div>';
    }

    return '<article class="taskcard" data-testid="long-task-card" data-task-kind="' + S.kind + '" ' +
      'data-state="' + S.task + '" data-flavor="' + S.flavor + '" ' +
      'data-done="' + done + '" data-total="' + total + '" data-current="' + (list.indexOf('running') >= 0 ? 'true' : 'false') + '" ' +
      'data-finished="' + (terminal ? 'true' : 'false') + '" aria-label="长任务进度">' +
      head +
      '<div id="task-card-body" class="taskbody">' +
        body +
        (terminal ? summary : '') +
      '</div>' +
    '</article>';
  }

  /* 终态副标：紧跟状态词，不改状态词本身（§6.1）——failed>0 绝不绿。
     只保留一枚 chip：danger 时放卡头（折叠时也看得到失败），其余放摘要行，避免同屏两枚同义红 chip。 */
  function headSub(failed, skipped) {
    if (S.task !== 'done') return '';
    if (failed > 0) {
      return '<span class="chip chip-danger" data-testid="long-task-finished" data-tone="danger">' + failed + ' 项失败</span>';
    }
    return '';
  }

  function unitsList(list) {
    var rows = D.units.map(function (u, i) {
      var st = list[i];
      var concl = (st === 'done' || st === 'failed') && D.conclusions[u.key]
        ? '<p class="unit-conclusion" data-testid="long-task-unit-conclusion">' + esc(D.conclusions[u.key]) + '</p>'
        : (st === 'failed' ? '<p class="unit-conclusion" data-testid="long-task-unit-conclusion">' + esc(D.failedNote) + '</p>' : '');
      return '<li class="unit-wrap" data-testid="long-task-unit" data-unit-key="' + u.key + '" ' +
        'data-unit-status="' + st + '" aria-label="' + esc(u.title) + '，' + UNIT_WORD[st] + '">' +
        '<div class="unit">' +
          '<span class="unit-ic" aria-hidden="true">' + ic(UNIT_ICON[st], 16) + '</span>' +
          '<span class="unit-title">' + esc(u.title) + '</span>' +
          '<span class="unit-key">' + u.key + '</span>' +
        '</div>' + concl +
      '</li>';
    }).join('');
    return '<ul class="units" aria-label="交付单元状态">' + rows + '</ul>';
  }

  function planSeg() {
    var phase = S.plan === 'null' ? 'planning' : S.plan;
    var hint = phase === 'locked'
      ? '计划已批准，修改需重新规划。<button class="link-btn" type="button" data-act="plan:replan">重新规划</button>'
      : '规划中只能编辑这份计划；批准后才会按计划执行。';
    return '' +
      '<section class="seg" data-testid="plan-card">' +
        '<div class="seg-head">' +
          '<span class="seg-title">计划</span>' +
          '<span class="chip chip-' + (phase === 'locked' ? 'success' : 'warning') + '" data-testid="plan-phase-chip">' +
            D.planPhaseLabel[phase] + '</span>' +
        '</div>' +
        (S.planWarn === '1'
          ? '<div class="hintline-danger" role="alert" data-testid="plan-title-warning">计划缺少标题：先写一句标题再保存或提交。</div>'
          : '') +
        '<p class="hintline" data-testid="plan-readonly-hint">' + hint + '</p>' +
        '<div class="seg-body">' +
          '<p>1. 锁双色板与主光方向（不产出成图）。</p>' +
          '<p>2. 按单元出主视觉，每单元给一句结论。</p>' +
          '<p>3. 统一打包、生成交付清单并交接。</p>' +
        '</div>' +
        '<div class="seg-actions">' +
          '<button class="btn" type="button" data-testid="plan-save" data-act="noop" ' +
            (S.planWarn === '1' ? 'disabled ' : '') + '>保存草稿</button>' +
          '<button class="btn btn-primary" type="button" data-testid="plan-submit" data-act="noop" ' +
            (S.planWarn === '1' ? 'disabled ' : '') + '>提交评审</button>' +
          '<button class="btn btn-ghost" type="button" data-testid="plan-open-review" data-act="open-plan-review">打开评审</button>' +
        '</div>' +
      '</section>';
  }

  function todoSeg() {
    var items = [
      ['先锁双色板', 'done'],
      ['出 20 张主视觉', 'running'],
      ['补学徒三视图', 'pending'],
      ['统一打包与清单', 'pending']
    ].map(function (it) {
      var mark = it[1] === 'done' ? 'check' : it[1] === 'running' ? 'half' : 'circle';
      return '<li class="todo-item" data-testid="todo-item">' +
        '<span class="mark" aria-hidden="true">' + ic(mark, 16) + '</span>' +
        '<span>' + it[0] + '</span></li>';
    }).join('');
    return '' +
      '<section class="seg" data-testid="todo-card">' +
        '<div class="seg-head">' +
          '<span class="seg-title">待办</span>' +
          '<span class="chip chip-neutral" data-testid="todo-count">1 / 4</span>' +
        '</div>' +
        '<p class="seg-body" data-testid="todo-goal">目标：20 张主视觉资产 + 一份交付清单。</p>' +
        '<ul class="units">' + items + '</ul>' +
      '</section>';
  }

  /* ============================== 输入区 ============================== */
  function budgetText() {
    if (S.budget === 'over') {
      return '预计 13 400 字符 ≈ 23 个交付单元（预算 20 轮 × 600 字／单元 = 12 000 字符）';
    }
    if (S.budget === 'limit') {
      return '本预设预算 20 轮 × 600 字／单元 = 12 000 字符';
    }
    return '预计 4 800 字符 ≈ 8 个交付单元（预算 20 轮 × 600 字／单元 = 12 000 字符）';
  }

  /* 授权档位播报：放在 composer 之外（.composer-dock 内、composer 之上），不撑高输入区、不让文本域抖动 */
  function tierAnnounceHTML() {
    if (!S.tierJustSet) return '';
    var text = {
      'ask-every-time': '已切到「每次询问」：工具调用一律先询问。',
      'auto-approve': '已切到「自动审批」：仅在工具声明需确认时询问。',
      'full-access': '已切到「完全访问」：工具调用授权不再询问；凭据、数据迁移与部署红线不受影响。'
    }[S.tierJustSet] || '';
    if (!text) return '';
    return '<p class="hintline tier-announce" data-testid="auth-tier-announce" role="status" aria-live="polite">' +
      text + '</p>';
  }

  function composerHTML() {
    var c = S.composer;
    if (S.empty === 'A' && S.scene === 'welcome') c = 'no-workspace';
    var running = c === 'running';
    var noModel = c === 'no-model';
    var noWs = c === 'no-workspace';

    var notice = '';
    if (noWs) {
      notice = '<div class="inline-notice" data-testid="composer-inline-notice" role="status" aria-live="polite">' +
        '<span>先添加工作区，才能发送。</span>' +
        '<button class="link-btn" type="button" data-act="add-workspace">添加工作区</button></div>';
    } else if (noModel) {
      notice = '<div class="inline-notice" data-testid="composer-inline-notice" role="status" aria-live="polite">' +
        '<span>先配置模型，Agent 预设才能开始。</span>' +
        '<button class="link-btn" type="button" data-act="goto-model">去配置</button></div>';
    } else if (running) {
      /* 运行中不再加说明行：状态已在舞台头 chip 与任务卡上表达（一状态最多两处） */
      notice = '';
    }

    /* 空态（welcome）是「还没开始」：不挂附件、不出预算行，输入区回到基线高度（Q-01/F-03） */
    var idleScene = S.scene === 'welcome';

    var attach = (noWs || idleScene)
      ? ''
      : '<span class="attach-chip" data-testid="attach-document-row">' +
          '<span class="name">参考图 · 保留晨昏双色板</span>' +
          '<button class="x" type="button" data-act="noop" aria-label="移除附件">' + ic('close', 11) + '</button>' +
        '</span>';

    var budget = (noWs || idleScene)
      ? ''
      : '<span class="budget" data-testid="composer-budget-hint" data-state="' + S.budget + '" ' +
        (S.budget === 'limit' ? 'data-degraded="1" ' : '') +
        'role="status" aria-live="polite">' + esc(budgetText()) + '</span>';

    var ctxUsage = '';
    if (S.ctx !== 'off') {
      var pct = S.ctx === 'danger' ? 91 : 72;
      ctxUsage = '<span class="ctx-usage" data-testid="composer-context-usage" ' +
        'data-tone="' + (S.ctx === 'danger' ? 'danger' : 'warn') + '" ' +
        'title="本会话上下文占用" aria-label="上下文占用 ' + pct + '%">' +
        '<span class="mbar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' +
        '<span class="tnum">' + pct + '%</span></span>';
    }

    var over = S.budget === 'over'
      ? '<p class="problem" data-testid="composer-budget-problem" role="status" aria-live="polite">' +
        '本轮估算已超预算上限 12 000 字符，仅提示不阻断；运行中由 Agent 自行收敛。</p>'
      : '';

    /* 底条恰好 6 个槽位：＋ / Agent 预设 chip / 授权档位 chip / ⋯ / 模型 chip / 发送 */
    var seatLocked = S.scene === 'session' || S.scene === 'done' || S.scene === 'approval';
    var seat = seatLocked
      ? '<button class="cbtn" type="button" data-testid="agent-seat" data-role="locked" ' +
          'title="该会话已绑定 Agent 预设" aria-label="已绑定 Agent 预设：图像资产，只读">' +
          ic('sparkle', 14) + '<span class="lbl">图像资产</span><span class="sr-only" data-testid="agent-seat-locked"></span></button>'
      : '<button class="cbtn" type="button" data-testid="agent-seat" data-tone="ghost-accent" data-act="menu:preset" ' +
          'aria-haspopup="menu" aria-expanded="' + (S.menu === 'preset') + '">' +
          ic('sparkle', 14) + '<span class="lbl">选择 Agent 预设</span></button>';

    var tier = S.tier;
    var tierTone = tier === 'full-access' ? 'danger' : tier === 'auto-approve' ? 'warning' : '';
    var tierChip = '<div class="menu-wrap">' +
      '<button class="cbtn" type="button" data-testid="auth-tier-chip" data-tier="' + tier + '" ' +
        (tierTone ? 'data-tone="' + tierTone + '" ' : '') +
        'aria-haspopup="menu" aria-expanded="' + (S.menu === 'auth') + '" data-act="menu:auth">' +
        ic('shield', 14) + '<span class="lbl">' + D.tierLabel[tier] + '</span>' + ic('chevDown', 12) +
      '</button>' +
      (S.menu === 'auth' ? authMenu() : '') +
    '</div>';

    var overflow = '<div class="menu-wrap">' +
      '<button class="cbtn" type="button" data-role="icon" data-testid="composer-overflow" ' +
        'aria-haspopup="menu" aria-expanded="' + (S.menu === 'overflow') + '" data-act="menu:overflow" ' +
        'aria-label="更多输入选项" title="更多">' + ic('dots', 16) +
        (S.plan !== 'null' ? '<span class="dot" data-testid="composer-overflow-dot" aria-hidden="true"></span>' : '') +
      '</button>' +
      (S.menu === 'overflow' ? overflowMenu() : '') +
    '</div>';

    var model = noModel
      ? '<button class="cbtn" type="button" data-testid="composer-model-chip" data-tone="ghost-accent" data-act="goto-model">' +
          ic('model', 14) + '<span class="lbl">配置模型</span></button>'
      : '<button class="cbtn" type="button" data-testid="composer-model-chip" data-shrink="1" ' +
          'aria-haspopup="menu" aria-expanded="' + (S.menu === 'model') + '" data-act="menu:model">' +
          ic('model', 14) + '<span class="lbl">图像模型<span class="lbl-tail"> · 本地</span></span>' + ic('chevDown', 12) + '</button>';

    var sendDisabled = noWs || noModel;
    var send = running
      ? '<button class="send" type="button" data-mode="stop" data-testid="composer-stop" data-act="stop" ' +
          'aria-label="停止运行" title="停止运行">' + ic('stop', 16) + '</button>'
      : '<button class="send" type="button" data-testid="composer-send" data-act="send" ' +
          (sendDisabled ? 'disabled ' : '') +
          'aria-label="发送任务" title="发送（Enter）">' + ic('send', 16) + '</button>';

    var addBtn = '<div class="menu-wrap">' +
      '<button class="cbtn" type="button" data-role="icon" data-testid="composer-add-menu" ' +
        'aria-haspopup="menu" aria-expanded="' + (S.menu === 'add') + '" data-act="menu:add" ' +
        'aria-label="添加引用或指令" title="添加">' + ic('plus', 16) + '</button>' +
      (S.menu === 'add' ? addMenu() : '') +
    '</div>';

    /* 空态不预填（示例任务 chip 点击后才填入） */
    var draft = S.sampleText || '';

    return '' +
      '<div class="composer">' +
        notice +
        ((attach || budget || ctxUsage)
          ? '<div class="composer-ctx">' + attach + budget + ctxUsage + '</div>'
          : '') +
        '<textarea class="composer-input" aria-label="任务描述" ' +
          'placeholder="描述要交给 Agent 的任务；Enter 发送，Shift+Enter 换行">' + esc(draft) + '</textarea>' +
        over +
        '<div class="composer-bar">' + addBtn +
          '<div class="menu-wrap"><span data-testid="composer-agent-chip">' +
            seat +
            (S.menu === 'preset' ? presetMenu() : '') +
          '</span></div>' +
          tierChip + overflow +
          '<div class="spacer"></div>' +
          model + send +
        '</div>' +
      '</div>';
  }

  function authMenu() {
    var rows = ['ask-every-time', 'auto-approve', 'full-access'].map(function (t) {
      var desc = t === 'ask-every-time' ? '每次都要确认' : t === 'auto-approve' ? '只有声明需确认的工具才问' : '跳过所有确认';
      return '<button class="menu-item" type="button" role="menuitemradio" data-testid="auth-tier-row" ' +
        'data-tier="' + t + '" aria-checked="' + (S.tier === t) + '" data-act="tier:' + t + '">' +
        '<span>' + D.tierLabel[t] + '</span>' +
        (S.tier === t ? '<span class="mi-desc" data-testid="auth-tier-current">当前</span>' : '<span class="mi-desc">' + desc + '</span>') +
        '</button>';
    }).join('');

    var confirm = S.tierConfirm
      ? '<div class="menu-confirm" data-testid="auth-tier-confirm">' +
          '<p>完全访问会跳过后续所有工具确认，包括删除与越界写入。确定切换吗？</p>' +
          '<div class="row">' +
            '<button class="btn" type="button" data-testid="auth-tier-confirm-cancel" data-act="tier-cancel">取消</button>' +
            '<button class="btn btn-danger" type="button" data-testid="auth-tier-confirm-ok" data-act="tier-ok">确认切换</button>' +
          '</div>' +
        '</div>'
      : '';

    var runHint = (S.composer === 'running' && S.tier !== 'ask-every-time' && !S.tierConfirm)
      ? '<p class="hintline" data-testid="auth-tier-run-hint">本次运行已开始，新档位自下一次工具调用起生效。</p>'
      : '';

    return '<div class="menu" role="menu" data-testid="auth-tier-menu">' + rows + confirm + runHint + '</div>';
  }

  function overflowMenu() {
    var items = [
      '<button class="menu-item" type="button" role="menuitem" data-testid="composer-count" data-act="noop">' +
        '生成张数<span class="mi-desc">4 张</span></button>',
      '<button class="menu-item" type="button" role="menuitemcheckbox" data-testid="composer-plan-toggle" ' +
        'aria-checked="' + (S.plan === 'planning') + '" data-act="plan:enter">' +
        '规划模式<span class="mi-desc">' + (S.plan === 'planning' ? '已开' : '关闭') + '</span></button>',
      '<div class="menu-sep"></div>',
      '<button class="menu-item" type="button" role="menuitem" data-testid="composer-open-folder" data-act="noop">' +
        '打开工作区目录</button>',
      '<button class="menu-item" type="button" role="menuitem" data-testid="composer-refresh-branch" data-act="noop">' +
        '刷新分支</button>',
      '<div class="menu-sep"></div>',
      '<button class="menu-item" type="button" role="menuitem" data-act="goto-model">模型设置…</button>'
    ];
    return '<div class="menu" role="menu" data-align="right">' + items.join('') + '</div>';
  }

  function addMenu() {
    return '<div class="menu" role="menu">' +
      '<button class="menu-item" type="button" role="menuitem" data-act="noop">附件…</button>' +
      '<button class="menu-item" type="button" role="menuitem" data-act="noop">图片…</button>' +
      '<button class="menu-item" type="button" role="menuitem" data-testid="composer-chapter-import" data-act="noop">' +
        '导入章节</button>' +
      '</div>';
  }

  function presetMenu() {
    return '<div class="menu" role="menu">' +
      D.presets.map(function (p, i) {
        return '<button class="menu-item" type="button" role="menuitemradio" aria-checked="' + (i === 0) + '" ' +
          'data-act="noop"><span>' + esc(p.name) + '</span><span class="mi-desc">' + esc(p.note) + '</span></button>';
      }).join('') +
      '</div>';
  }

  /* ============================== 弹窗 / 层 ============================== */
  function layersHTML() {
    var out = '';
    if (S.modalOpen) out += dialogHTML();
    if (S.planReview) out += planReviewHTML();
    if (S.palette) out += paletteHTML();
    return out;
  }

  function planReviewHTML() {
    var warn = S.planWarn === '1';
    var body = (warn ? '' : '# 铁匠工坊主视觉资产\n') +
      '- [ ] 锁晨昏双色板（tone-study）\n' +
      '- [ ] 20 张主视觉资产，含主视觉与备选（forge-hero / forge-hero-alt / …）\n' +
      '- [ ] 学徒三视图与手部特写（apprentice-turn）\n' +
      '- [ ] 统一打包与交付清单（manifest）';
    return '' +
      '<div class="layer">' +
        '<div class="scrim" data-act="plan-keep" aria-hidden="true"></div>' +
        '<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="plan-review-title" ' +
          'aria-describedby="plan-review-fact" data-testid="plan-review-dialog">' +
          '<div class="dialog-head">' +
            '<h2 class="dialog-title" id="plan-review-title">计划评审</h2>' +
            '<button class="icon-btn" type="button" data-act="plan-keep" aria-label="关闭（继续规划）" title="关闭">' +
              ic('close', 16) +
            '</button>' +
          '</div>' +
          '<div class="fact" id="plan-review-fact">' +
            '<div class="fact-tool">待评审计划</div>' +
            '<pre class="fact-args plan-preview">' + esc(body) + '</pre>' +
          '</div>' +
          (warn
            ? '<div class="risk" data-testid="plan-review-title-warning">缺少标题：计划正文首行必须是「# 标题」</div>'
            : '') +
          '<div class="dialog-actions">' +
            '<button class="btn btn-primary" type="button" data-testid="plan-review-approve" data-act="plan-approve">批准</button>' +
            '<button class="btn" type="button" data-testid="plan-review-keep" data-act="plan-keep">继续规划</button>' +
          '</div>' +
          '<p class="dialog-foot">批准后进入已批准态；Esc 返回继续规划</p>' +
        '</div>' +
      '</div>';
  }

  function dialogHTML() {
    var danger = S.approval === 'danger';
    var tool = danger ? 'delete_path' : 'write_file';
    var args = danger
      ? '{\n  "path": "outputs/images/2024-11-05-old-drafts/",\n  "recursive": true\n}'
      : '{\n  "path": "outputs/images/forge-assets/forge-hero.png",\n  "mode": "create"\n}';
    var armed = danger && S.tierConfirm === 'armed';

    return '' +
      '<div class="layer">' +
        '<div class="scrim" data-act="close-modal" aria-hidden="true"></div>' +
        '<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="approval-title" ' +
          'aria-describedby="approval-fact" data-testid="tool-approval-dialog" ' +
          'data-variant="' + (danger ? 'danger' : 'safe') + '">' +
          '<div class="dialog-head">' +
            '<h2 class="dialog-title" id="approval-title">需要你确认</h2>' +
            '<button class="icon-btn" type="button" data-act="decide:rejected" aria-label="关闭（等于拒绝）" title="关闭">' +
              ic('close', 16) +
            '</button>' +
          '</div>' +
          '<div class="fact" id="approval-fact">' +
            '<div class="fact-tool">' + tool + '</div>' +
            '<pre class="fact-args">' + esc(args) + '</pre>' +
            '<div class="scope" data-outside="' + (danger ? '1' : '0') + '">' +
              (danger ? ic('alert', 14) : ic('folder', 14)) +
              '<span>' + (danger ? '作用域：工作区外（越界）' : '作用域：工作区内') + '</span>' +
            '</div>' +
          '</div>' +
          (danger
            ? '<div class="risk" id="approval-risk" data-testid="tool-approval-reason">' +
                '不可撤销：将递归删除 41 个文件，且目录在当前工作区边界之外。' +
              '</div>' +
              '<p class="hintline" data-testid="approval-risk-note">越界与删除类操作每次调用都需单独确认，不能设为本次会话允许。</p>'
            : '') +
          '<div class="dialog-actions">' +
            /* 危险变体权重互换（DESIGN-TOKENS §7.8 / UXA-10）：拒绝升主按钮，允许一次降次按钮，armed 才显 danger 描边 */
            '<button class="btn' + (danger ? (armed ? ' btn-armed' : '') : ' btn-primary') + '" type="button" ' +
              'data-testid="tool-approval-allow-once" data-confirm-pending="' + (armed ? 'true' : 'false') + '" ' +
              'data-act="approve"' + (danger ? ' aria-describedby="approval-risk"' : '') + '>' +
              (armed ? '再次点击确认' : '允许一次') +
            '</button>' +
            (danger
              ? '<button class="btn" type="button" data-testid="tool-approval-allow-session" data-act="noop" disabled ' +
                  'title="越界与删除类操作不支持会话级放行">本会话内允许</button>'
              : '<button class="btn" type="button" data-testid="tool-approval-allow-session" data-act="approve-session">' +
                  '本会话内允许</button>') +
            '<button class="' + (danger ? 'btn btn-primary' : 'btn btn-ghost') + '" type="button" ' +
              'data-testid="tool-approval-reject" data-act="decide:rejected">' +
              '拒绝</button>' +
          '</div>' +
          '<p class="dialog-foot">按 Esc 结束本次调用</p>' +
        '</div>' +
      '</div>';
  }

  function paletteHTML() {
    var items = [
      ['会话', ['铁砧工坊 · 20 张主视觉资产', '学徒三视图与手部特写', '交付目录缺件检查']],
      ['Agent 预设', ['图像资产', '分镜脚本', '素材质检']],
      ['设置项', ['模型', '引擎连接', '授权与安全']]
    ].map(function (g) {
      return '<div class="palette-group">' + g[0] + '</div>' +
        g[1].map(function (t, i) {
          return '<button class="menu-item" type="button" role="menuitem" data-testid="cmd-palette-item" ' +
            'data-act="noop"' + (i === 0 && g[0] === '会话' ? ' aria-current="true"' : '') + '>' +
            ic('arrowRight', 14) + '<span>' + esc(t) + '</span></button>';
        }).join('');
    }).join('');
    return '' +
      '<div class="palette">' +
        '<div class="scrim" data-act="close-palette" aria-hidden="true"></div>' +
        '<div class="palette-box" role="dialog" aria-modal="true" aria-label="命令面板" data-testid="cmd-palette">' +
          '<input class="palette-input" type="search" data-testid="cmd-palette-input" ' +
            'placeholder="搜索会话、预设与设置项" aria-label="搜索会话、预设与设置项" />' +
          items +
        '</div>' +
      '</div>';
  }

  /* ============================== 设置中心 ============================== */
  var NAV = [
    { group: '开始用', items: [
      { id: 'agent-presets', label: 'Agent 预设' },
      { id: 'skills', label: '技能' },
      { id: 'prompts', label: '提示词预设' }
    ] },
    { group: '怎么跑', items: [
      { id: 'model', label: '模型', status: 'warn', statusText: '尚未配置模型' },
      { id: 'connection', label: '引擎连接', status: 'warn', statusText: '引擎未连接', fromEngine: true },
      { id: 'auth', label: '授权与安全' }
    ] },
    { group: '看与感', items: [
      { id: 'appearance', label: '外观' },
      { id: 'shortcuts', label: '快捷键' },
      { id: 'general', label: '通用' }
    ] },
    { group: '扩展', items: [{ id: 'plugins', label: '扩展与插件' }] },
    { group: '关于', items: [
      { id: 'about', label: '关于' },
      { id: 'profile', label: '个人资料' }
    ] }
  ];

  function settingsScreen() {
    return '<div class="setbody">' + settingsRail() + settingsMain() + '</div>';
  }

  function settingsRail() {
    var groups = NAV.map(function (g) {
      var rows = g.items.map(function (it) {
        var status = '';
        if (it.id === 'model' && S.composer === 'no-model') {
          status = '<span class="nav-status" data-testid="settings-nav-status" data-status="warn" ' +
            'data-nav-id="model" title="尚未配置模型"></span>';
        } else if (it.id === 'model' && S.scene === 'settings') {
          status = '<span class="nav-status" data-testid="settings-nav-status" data-status="warn" ' +
            'data-nav-id="model" title="尚未配置模型"></span>';
        } else if (it.fromEngine && S.emit !== 'online') {
          status = '<span class="nav-status" data-testid="settings-nav-status" data-status="warn" ' +
            'data-nav-id="connection" title="引擎未连接"></span>';
        }
        var aria = it.label + (status ? '，' + (it.id === 'model' ? '尚未配置模型' : '引擎未连接') : '');
        return '<button class="set-nav" type="button" data-act="sec:' + it.id + '" ' +
          'aria-label="' + aria + '"' + (S.sec === it.id ? ' aria-current="page"' : '') + '>' +
          '<span class="nav-label">' + it.label + '</span>' + status + '</button>';
      }).join('');
      return '<div class="set-group"><div class="set-group-title">' + g.group + '</div>' + rows + '</div>';
    }).join('');

    return '' +
      '<aside class="setrail" aria-label="设置导航">' +
        '<button class="set-back" type="button" data-act="back-workspace">' + ic('arrowLeft', 14) + '返回工作区</button>' +
        '<input class="set-search" type="search" placeholder="搜索设置" aria-label="搜索设置" />' +
        groups +
      '</aside>';
  }

  function settingsMain() {
    var sec = S.sec;
    if (sec === 'model') return pageModel();
    if (sec === 'skills') return pageSkills();
    if (sec === 'agent-presets') return pagePresets();
    if (sec === 'auth') return pageAuth();
    var plain = {
      prompts: ['提示词预设', '把常用的开口方式存成预设，空态里的示例任务也来自这里。'],
      connection: ['引擎连接', '出图类任务需要引擎在线；纯文本回合不受影响。'],
      appearance: ['外观', '主题、界面字号与界面密度。'],
      shortcuts: ['快捷键', '键盘完成全流程，不用指针也能做到。'],
      general: ['通用', '启动、托盘与本地数据。'],
      plugins: ['扩展与插件', '已安装扩展的运行状态。'],
      about: ['关于', 'SoForge Harness 桌面端。'],
      profile: ['个人资料', '账号与同步。']
    }[sec] || ['设置', ''];
    return '' +
      '<main class="setmain">' +
        '<div class="setcontent">' +
          '<h1 class="set-title">' + plain[0] + '</h1>' +
          '<p class="set-desc">' + plain[1] + '</p>' +
          '<div class="card" data-spec-note="1"><h2 class="card-title">' + plain[0] + '</h2>' +
            '<p class="card-desc">该页的具体设置项不在本轮设计稿范围内，此处只示意标题、分组与卡片规范。</p>' +
          '</div>' +
        '</div>' +
      '</main>';
  }

  function pageModel() {
    return '' +
      '<main class="setmain"><div class="setcontent">' +
        '<h1 class="set-title">模型</h1>' +
        '<p class="set-desc">「谁来做」是 Agent 预设，「用什么模型」在这里定。未配置时 Agent 链会被拦住；只做直通出图的轮次不受影响。</p>' +
        '<section class="card">' +
          '<h2 class="card-title">当前模型</h2>' +
          '<p class="card-desc">还没有配置模型。左侧「模型」旁的黄点就在提示这件事，配好之后黄点会自动消失。</p>' +
          '<div class="row">' +
            '<div class="row-main">' +
              '<span class="row-label">文字模型</span>' +
              '<span class="row-note">决定任务拆解与交付清单的生成质量</span>' +
            '</div>' +
            '<div class="row-ctl"><button class="btn btn-primary" type="button" data-act="noop">选择模型</button></div>' +
          '</div>' +
          '<div class="row">' +
            '<div class="row-main">' +
              '<span class="row-label">图像模型</span>' +
              '<span class="row-note">走本地引擎，未连通时出图类提交不静默排队</span>' +
            '</div>' +
            '<div class="row-ctl"><span class="select"><span class="lbl">图像模型 · 本地</span>' + ic('chevDown', 14) + '</span></div>' +
          '</div>' +
        '</section>' +
        '<section class="card">' +
          '<h2 class="card-title">默认参数</h2>' +
          '<p class="card-desc">这些值会作为新会话的初值，单个会话里可以覆盖。</p>' +
          '<div class="row">' +
            '<div class="row-main"><span class="row-label">单轮字数上限</span>' +
              '<span class="row-note">与预算提示同一口径，只提示不阻断</span></div>' +
            '<div class="row-ctl"><input class="input" value="600" aria-label="单轮字数上限" /></div>' +
          '</div>' +
          '<div class="row">' +
            '<div class="row-main"><span class="row-label">生成张数</span>' +
              '<span class="row-note">仅直通出图时生效</span></div>' +
            '<div class="row-ctl"><span class="select"><span class="lbl">4 张</span>' + ic('chevDown', 14) + '</span></div>' +
          '</div>' +
        '</section>' +
      '</div></main>';
  }

  function tabsHTML(tabs, active) {
    return '<div class="tabs" role="tablist" data-testid="settings-tabs">' +
      tabs.map(function (t) {
        return '<button class="tab" type="button" role="tab" data-testid="settings-tab" ' +
          'data-tab="' + t.id + '" aria-selected="' + (t.id === active) + '" data-act="tab:' + t.id + '">' +
          t.label + '</button>';
      }).join('') + '</div>';
  }

  function pageSkills() {
    var tabs = [
      { id: 'roster', label: '技能清单' },
      { id: 'defaults', label: '默认参数与草稿' },
      { id: 'binding', label: '模板绑定（只读）' }
    ];
    var active = tabs.some(function (t) { return t.id === S.tab; }) ? S.tab : 'roster';
    var body;
    if (active === 'defaults') {
      body = '<section class="card">' +
        '<h2 class="card-title">默认参数与草稿</h2>' +
        '<p class="card-desc">技能装载时的默认参数；会话内可逐条覆盖。带参深链（sec=tools）会直接落到这个页签。</p>' +
        '<div class="row"><div class="row-main"><span class="row-label">参考图对齐 · 权重</span>' +
          '<span class="row-note">越高越贴参考图，过高会丢构图</span></div>' +
          '<div class="row-ctl"><span class="select"><span class="lbl">0.65</span>' + ic('chevDown', 14) + '</span></div></div>' +
        '<div class="row"><div class="row-main"><span class="row-label">越界写入防护</span>' +
          '<span class="row-note">强制开启，只能写到工作区内</span></div>' +
          '<div class="row-ctl"><button class="switch" type="button" role="switch" aria-checked="true" ' +
            'aria-label="越界写入防护"><i></i></button></div></div>' +
        '<div class="row"><div class="row-main"><span class="row-label">命名规范校验</span>' +
          '<span class="row-note">导出前自动改名并生成索引表</span></div>' +
          '<div class="row-ctl"><button class="switch" type="button" role="switch" aria-checked="true" ' +
            'aria-label="命名规范校验"><i></i></button></div></div>' +
        '</section>';
    } else if (active === 'binding') {
      body = '<section class="card">' +
        '<h2 class="card-title">模板绑定（只读）</h2>' +
        '<p class="card-desc">技能与模板的绑定关系由目录包提供，这里只能看。</p>' +
        '<div class="kv">' +
          '<span class="k">contact-sheet</span><span class="v">联络表 4×5 网格 · 编号右下</span>' +
          '<span class="k">archive-zip</span><span class="v">zip + sha256 清单</span>' +
          '<span class="k">stage-export</span><span class="v">outputs/images/&lt;会话段&gt;/</span>' +
        '</div>' +
        '</section>';
    } else {
      body = '<section class="card" data-testid="skills-panel">' +
        '<h2 class="card-title">技能清单</h2>' +
        '<p class="card-desc">技能是声明式能力包：不会自己跑，只在交任务时被装载。</p>' +
        D.skills.map(function (s, i) {
          return '<div class="row"><div class="row-main"><span class="row-label">' + esc(s.name) + '</span>' +
            '<span class="row-note">' + esc(s.note) + '</span></div>' +
            '<div class="row-ctl"><button class="switch" type="button" role="switch" ' +
              'aria-checked="' + (i < 6) + '" aria-label="启用 ' + esc(s.name) + '"><i></i></button></div></div>';
        }).join('') +
        '</section>';
    }
    return '' +
      '<main class="setmain"><div class="setcontent">' +
        '<h1 class="set-title">技能</h1>' +
        '<p class="set-desc">技能是声明式能力包：不会自己跑，只在交任务时被装载。清单、默认参数与只读的模板绑定，都在这一页的三个页签里。</p>' +
        tabsHTML(tabs, active) +
        body +
      '</div></main>';
  }

  function pagePresets() {
    var tabs = [
      { id: 'roster', label: '预设名单与启停' },
      { id: 'default', label: '默认与本工作区' }
    ];
    var active = tabs.some(function (t) { return t.id === S.tab; }) ? S.tab : 'roster';
    var body;
    if (active === 'default') {
      body = '<section class="card">' +
        '<h2 class="card-title">默认与本工作区</h2>' +
        '<p class="card-desc">新会话默认用哪一枚预设。启停就在本页的「预设名单与启停」里，不用跳到别的页。</p>' +
        '<div class="row"><div class="row-main"><span class="row-label">本工作区默认预设</span>' +
          '<span class="row-note">生效来源：工作区设置</span></div>' +
          '<div class="row-ctl"><span class="select" data-testid="preset-roots"><span class="lbl">图像资产</span>' +
            ic('chevDown', 14) + '</span></div></div>' +
        '<div class="row"><div class="row-main"><span class="row-label">目录预设包</span>' +
          '<span class="row-note">来自工作区的预设目录（只读）</span></div>' +
          '<div class="row-ctl"><span class="hintline" data-testid="preset-packages-list">2 个条目 · 1 个已信任</span></div></div>' +
        '</section>';
    } else {
      body = '<section class="card">' +
        '<h2 class="card-title">预设名单与启停</h2>' +
        '<p class="card-desc">7 枚内置 Agent 预设。停用后它不再出现在会话的选择器里。</p>' +
        '<div class="row"><div class="row-main"><span class="row-label">已启用</span></div>' +
          '<div class="row-ctl"><span class="hintline" data-testid="agent-preset-count">7 / 7</span></div></div>' +
        '<div class="preset-grid" data-testid="agent-preset-list">' +
          D.presets.map(function (p) {
            return '<div class="preset-item"><div class="row-main"><span class="pn">' + esc(p.name) + '</span>' +
              '<span class="pd">' + esc(p.note) + '</span></div>' +
              '<button class="switch" type="button" role="switch" aria-checked="true" ' +
                'aria-label="启用 ' + esc(p.name) + '"><i></i></button></div>';
          }).join('') +
        '</div>' +
        '<div class="row">' +
          '<button class="btn" type="button" data-act="noop" data-testid="agent-preset-reset-default">恢复内置默认</button></div>' +
        '</section>';
    }
    return '' +
      '<main class="setmain"><div class="setcontent">' +
        '<h1 class="set-title">Agent 预设</h1>' +
        '<p class="set-desc">Agent 预设是唯一可以叫「Agent」的类目：一次长任务就是某一枚预设的一次运行。</p>' +
        tabsHTML(tabs, active) + body +
      '</div></main>';
  }

  function pageAuth() {
    var opts = [
      ['ask-every-time', '每次询问', '每次工具调用都要你点一下。默认档。'],
      ['auto-approve', '自动审批', '只有声明需要确认的工具才问，其余直接执行。'],
      ['full-access', '完全访问', '跳过所有确认，包括删除与越界写入。需二次确认。']
    ];
    return '' +
      '<main class="setmain"><div class="setcontent">' +
        '<h1 class="set-title">授权与安全</h1>' +
        '<p class="set-desc">默认授权档位决定工具调用是逐次确认还是直接执行；危险操作永远默认不聚焦确认。</p>' +
        '<section class="card">' +
          '<h2 class="card-title">默认授权档位</h2>' +
          '<p class="card-desc">作用域内的只读与写入。</p>' +
          '<div class="tier-list" data-testid="settings-default-tier">' +
            opts.map(function (o) {
              return '<button class="tier-opt" type="button" role="radio" aria-checked="' + (S.tier === o[0]) + '" ' +
                'data-act="tier:' + o[0] + '">' +
                '<span class="radio" aria-hidden="true"></span>' +
                '<span class="tx"><span class="row-label">' + o[1] + '</span>' +
                '<span class="row-note">' + o[2] + '</span></span>' +
              '</button>';
            }).join('') +
          '</div>' +
        '</section>' +
        '<section class="card">' +
          '<h2 class="card-title">外部确认策略</h2>' +
          '<p class="card-desc">只读徽标：当调用会碰到工作区外的路径时，本产品要求外部确认。</p>' +
          '<div class="row"><div class="row-main"><span class="row-label">越界写入</span>' +
            '<span class="row-note">只能经原生对话框例外，且会明说边界</span></div>' +
            '<div class="row-ctl"><span class="chip chip-warning">需确认</span></div></div>' +
        '</section>' +
        '<section class="card card-danger">' +
          '<h2 class="card-title">危险操作</h2>' +
          '<p class="card-desc">删除工作区、清空本地数据都需二次确认，且默认焦点不在确认按钮上。</p>' +
          '<div class="row"><div class="row-main"><span class="row-label">清空本地会话数据</span>' +
            '<span class="row-note">不可撤销</span></div>' +
            '<div class="row-ctl"><button class="btn btn-danger" type="button" data-act="noop">清空…</button></div></div>' +
        '</section>' +
      '</div></main>';
  }

  /* ============================== 画框 ============================== */
  function frameHTML() {
    var inner;
    if (S.scene === 'settings') {
      inner = winbar() + settingsScreen();
    } else if (S.scene === 'welcome') {
      inner = winbar() +
        '<div class="appbody">' + railHTML() +
          '<main class="stage">' + stageHead() +
            '<div class="stage-body">' + emptyStage() + '</div>' +
            '<div class="composer-dock">' + tierAnnounceHTML() + composerHTML() + '</div>' +
          '</main>' +
        '</div>';
    } else {
      inner = winbar() +
        '<div class="appbody">' + railHTML() +
          '<main class="stage">' + stageHead() +
            '<div class="stage-body"><div class="thread">' + messages() + '</div></div>' +
            '<div class="composer-dock">' + tierAnnounceHTML() + composerHTML() + '</div>' +
          '</main>' +
        '</div>';
    }
    return '<div class="frame" data-sf-viewport="' + S.vp + '">' +
      '<button class="skip-link" type="button" data-testid="skip-to-composer" data-act="skip">跳到输入区</button>' +
      inner + layersHTML() + '</div>';
  }

  /* ============================== 评审台 ============================== */
  var PANEL = [
    { label: '空态（EmptyStage）', key: 'empty', opts: [['A', 'A 无工作区'], ['B', 'B 有工作区'], ['C', 'C 空会话']] },
    { label: '长任务卡', key: 'task', opts: [['idle', '未开始'], ['running', '进行中'], ['awaiting', '待审批'], ['done', '已完成'], ['aborted', '已中止'], ['unknown', '未知']] },
    { label: '终态副标', key: 'flavor', opts: [['all', '全部完成'], ['failed', '含失败'], ['skipped', '含跳过']] },
    { label: '卡内区块', key: 'kind', opts: [['longtask', '长任务'], ['plan', '计划'], ['todo', '待办'], ['delivery', '交付清单']] },
    { label: '计划相位', key: 'plan', opts: [['null', '无计划'], ['planning', '规划中'], ['review', '待评审'], ['locked', '已批准']] },
    { label: '审批', key: 'approval', opts: [['safe', '非危险'], ['danger', '危险'], ['cancelled', '已取消'], ['unavailable', '不可用']] },
    { label: '授权档位', key: 'tier', opts: [['ask-every-time', '每次询问'], ['auto-approve', '自动审批'], ['full-access', '完全访问']] },
    { label: '预算提示', key: 'budget', opts: [['estimate', '估算'], ['over', '越界'], ['limit', '退化']] },
    { label: '上下文占用', key: 'ctx', opts: [['off', '<70% 隐藏'], ['warn', '72%'], ['danger', '91%']] },
    { label: '输入区', key: 'composer', opts: [['default', '默认'], ['no-model', '未配置模型'], ['no-workspace', '无工作区'], ['running', '运行中']] },
    { label: '引擎', key: 'emit', opts: [['online', '在线'], ['offline', '离线'], ['standby', '待机']] },
    { label: '设置页', key: 'sec', opts: [['model', '模型'], ['skills', '技能'], ['agent-presets', 'Agent 预设'], ['auth', '授权与安全'], ['tools', '旧链 tools→技能']] },
    { label: '技能页签', key: 'tab', opts: [['roster', '技能清单'], ['defaults', '默认参数'], ['binding', '模板绑定']] },
    { label: '左栏', key: 'rail', opts: [['open', '展开'], ['collapsed', '折叠']] },
    { label: '任务卡展开', key: 'taskOpen', opts: [['auto', 'auto（终态折叠）'], ['1', '展开'], ['0', '折叠']] },
    { label: '计划缺标题', key: 'planWarn', opts: [['0', '关'], ['1', '开（plan-title-warning）']] },
    { label: '减弱动效', key: 'reduce', opts: [['0', '关'], ['1', '开']] }
  ];

  function panelHTML() {
    return PANEL.map(function (set) {
      var chips = set.opts.map(function (o) {
        return '<button class="pchip" type="button" data-act="panel" data-k="' + set.key + '" ' +
          'data-v="' + o[0] + '" aria-pressed="' + (String(S[set.key]) === o[0]) + '">' + o[1] + '</button>';
      }).join('');
      return '<div class="pset"><div class="pset-title">' + set.label + '</div>' +
        '<div class="pchips">' + chips + '</div></div>';
    }).join('') +
      '<p class="pnote">面板只改「当前场景」的状态：切场景时（空态/设置）会自动跟随。审批态可在会话里用状态条的「查看详情」直接开弹窗。</p>';
  }

  var SCENES = [
    ['welcome', '空态'],
    ['session', '会话进行中'],
    ['done', '会话完成'],
    ['settings', '设置中心'],
    ['approval', '审批弹窗']
  ];
  var THEMES = [['ironcore', 'ironcore'], ['nexus', 'nexus'], ['daylight', 'daylight']];
  var VPS = [['1320x860', '1320×860'], ['1024x700', '1024×700']];

  function benchHTML() {
    function group(label, act, pairs, cur) {
      return '<span class="bench-label">' + label + '</span><div class="bgroup">' +
        pairs.map(function (p) {
          return '<button class="bseg" type="button" data-act="' + act + '" data-v="' + p[0] + '" ' +
            'aria-pressed="' + (cur() === p[0]) + '">' + p[1] + '</button>';
        }).join('') + '</div>';
    }
    return '<div class="bench-brand">' +
        '<span class="bench-k">SoForge Harness · 设计稿</span>' +
        '<span class="bench-sub">桌面端交互优化 Phase 3 · 真实 px 渲染</span>' +
      '</div>' +
      group('场景', 'scene', SCENES, function () { return S.scene; }) +
      group('主题', 'theme', THEMES, function () { return S.theme; }) +
      group('视口', 'vp', VPS, function () { return S.vp; }) +
      group('缩放', 'zoom', [['fit', '适应窗口'], ['1', '1:1']], function () { return S.zoom; }) +
      '<button class="bfab" type="button" data-act="panel-toggle" aria-expanded="' + (S.panel !== '0') + '">' +
        '演示态' + (S.panel !== '0' ? ' · 开' : '') + '</button>';
  }

  /* ============================== 渲染 ============================== */
  var host, benchEl, panelEl;

  function snapshotFocus() {
    var a = document.activeElement;
    if (!a || !a.closest || !a.closest('.frame')) return null;
    if (a.dataset && a.dataset.testid) return '[data-testid="' + a.dataset.testid + '"]';
    if (a.dataset && a.dataset.act) return '[data-act="' + a.dataset.act + '"]';
    if (a.classList && a.classList.contains('composer-input')) return '.composer-input';
    return null;
  }

  function layoutFrame() {
    var frame = host.firstElementChild;
    if (!frame) return;
    var wh = S.vp.split('x');
    var w = parseInt(wh[0], 10) || 1320;
    var h = parseInt(wh[1], 10) || 860;
    var bare = S.chrome === '0';
    var k = 1;
    if (!bare && S.zoom === 'fit') {
      var canvas = document.querySelector('.bench-canvas');
      var availW = canvas.clientWidth - 40;
      var availH = canvas.clientHeight - 40;
      k = Math.min(availW / w, availH / h);
      k = Math.max(0.35, Math.min(1, k));
    }
    host.style.width = Math.round(w * k) + 'px';
    host.style.height = Math.round(h * k) + 'px';
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.transform = 'scale(' + k + ')';
  }

  function render() {
    var html = document.documentElement;
    html.dataset.theme = S.theme;
    html.dataset.sfReduce = S.reduce;
    document.body.classList.toggle('is-bare', S.chrome === '0');

    var prev = snapshotFocus();
    panelEl.hidden = S.panel === '0';
    host.innerHTML = frameHTML();
    layoutFrame();

    panelEl.innerHTML = panelHTML();
    benchEl.innerHTML = benchHTML();

    /* 滚动区归位：不让每次点击都跳到顶部 */
    var sc = document.querySelector('.stage-body');
    if (sc && lastScroll != null) sc.scrollTop = lastScroll;

    if (S.focusAfter) {
      var t = document.querySelector(S.focusAfter);
      S.focusAfter = '';
      if (t) { t.focus({ preventScroll: true }); audit(); return; }
    }
    if (prev) {
      var p = document.querySelector(prev);
      if (p) { p.focus({ preventScroll: true }); audit(); return; }
    }
    if (S.modalOpen || S.planReview) focusDialogDefault();
    audit();
  }

  /* 自检探针：?audit=1 时把溢出/焦点/尺寸度量写进 DOM，供无头浏览器抓取（不影响界面） */
  function audit() {
    if (!/[?&]audit=1/.test(location.search)) return;
    var old = document.getElementById('sf-audit');
    if (old) old.remove();
    var frame = document.querySelector('.frame');
    var sb = document.querySelector('.stage-body');
    var th = document.querySelector('.thread');
    var hd = document.querySelector('.stage-head');
    var rail = document.querySelector('.rail');
    var dlg = document.querySelector('.dialog');
    var setmain = document.querySelector('.setmain');
    var ids = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-testid]'), function (el) {
      ids.push(el.getAttribute('data-testid'));
    });
    var res = {
      innerW: window.innerWidth,
      docScrollW: document.documentElement.scrollWidth,
      docScrollH: document.documentElement.scrollHeight,
      frameClientW: frame ? frame.clientWidth : 0,
      frameScrollW: frame ? frame.scrollWidth : 0,
      frameClientH: frame ? frame.clientHeight : 0,
      frameScrollH: frame ? frame.scrollHeight : 0,
      railW: rail ? rail.offsetWidth : 0,
      stageBodyOverX: sb ? sb.scrollWidth - sb.clientWidth : null,
      threadOverX: th ? th.scrollWidth - th.clientWidth : null,
      headOverX: hd ? hd.scrollWidth - hd.clientWidth : null,
      headTitleOverX: (function () {
        var t = document.querySelector('[data-testid="stage-title"]');
        return t ? t.scrollWidth - t.clientWidth : null;
      })(),
      setmainOverX: setmain ? setmain.scrollWidth - setmain.clientWidth : null,
      dialogW: dlg ? dlg.offsetWidth : null,
      dialogOverX: dlg ? dlg.scrollWidth - dlg.clientWidth : null,
      composerH: (function () {
        var c = document.querySelector('.composer');
        return c ? c.offsetHeight : null;
      })(),
      active: document.activeElement
        ? (document.activeElement.getAttribute('data-testid') || document.activeElement.tagName)
        : 'none',
      testids: ids.join(',')
    };
    var pre = document.createElement('pre');
    pre.id = 'sf-audit';
    pre.textContent = JSON.stringify(res);
    document.body.appendChild(pre);
  }

  var lastScroll = null;

  function focusDialogDefault() {
    if (S.planReview) {
      var pr = document.querySelector('[data-testid="plan-review-dialog"]');
      if (!pr) return;
      var pk = pr.querySelector('[data-testid="plan-review-keep"]');
      if (pk) pk.focus({ preventScroll: true });
      return;
    }
    var dlg = document.querySelector('[data-testid="tool-approval-dialog"]');
    if (!dlg) return;
    var danger = S.approval === 'danger';
    var target = dlg.querySelector(danger
      ? '[data-testid="tool-approval-reject"]'
      : '[data-testid="tool-approval-allow-once"]');
    if (target) target.focus({ preventScroll: true });
  }

  /* ============================== 交互 ============================== */
  function rememberScroll() {
    var sc = document.querySelector('.stage-body');
    lastScroll = sc ? sc.scrollTop : null;
  }

  function go(scene) {
    S.scene = scene;
    S.menu = '';
    S.palette = false;
    if (scene === 'approval') {
      S.task = 'awaiting';
      S.modalOpen = true;
      S.approval = S.approval === 'danger' ? 'danger' : 'safe';
      S.focusAfter = S.approval === 'danger'
        ? '[data-testid="tool-approval-reject"]'
        : '[data-testid="tool-approval-allow-once"]';
    } else {
      S.modalOpen = false;
    }
    if (scene === 'done') {
      S.task = 'done';
      S.taskOpen = '1';
      S.decision = '';
    }
    if (scene === 'session') {
      if (S.task === 'unknown' || S.task === 'done') S.task = 'running';
      if (S.taskOpen === 'auto') S.taskOpen = 'auto';
      S.decision = '';
      S.composer = 'running';
    }
    if (scene === 'welcome') {
      S.composer = 'default';
      S.decision = '';
    }
    if (scene === 'settings') S.composer = 'no-model';
  }

  function decide(v) {
    S.decision = v;
    S.modalOpen = false;
    S.tierConfirm = '';
    S.approval = S.approval === 'danger' ? 'danger' : 'safe';
    S.task = 'running';
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    rememberScroll();
    if (!el) {
      if (S.menu) { S.menu = ''; render(); }
      return;
    }
    var act = el.dataset.act;

    if (act === 'scene') { go(el.dataset.v); render(); return; }
    if (act === 'theme') { S.theme = el.dataset.v; render(); return; }
    if (act === 'vp') { S.vp = el.dataset.v; render(); return; }
    if (act === 'zoom') { S.zoom = el.dataset.v; render(); return; }
    if (act === 'panel-toggle') { S.panel = S.panel === '0' ? '1' : '0'; render(); layoutFrame(); return; }

    if (act === 'panel') {
      var k = el.dataset.k, v = el.dataset.v;
      S[k] = v;
      S.menu = '';
      if (k === 'sec') {
        /* 旧深链 id 兼容（UX-SPEC §3.3）：tools→skills(defaults) / agents→agent-presets(roster) / workflows→skills(binding) */
        if (v === 'tools') { S.sec = 'skills'; S.tab = 'defaults'; }
        else if (v === 'agents') { S.sec = 'agent-presets'; S.tab = 'roster'; }
        else if (v === 'workflows') { S.sec = 'skills'; S.tab = 'binding'; }
      }
      if (k === 'empty') S.scene = 'welcome';
      if (k === 'sec' || k === 'tab') S.scene = 'settings';
      if ((k === 'task' || k === 'kind' || k === 'flavor' || k === 'plan') && (S.scene === 'welcome' || S.scene === 'settings')) {
        S.scene = 'session';
        if (S.task !== 'running') S.composer = S.task === 'done' ? 'default' : S.composer;
      }
      if (k === 'approval') {
        if (S.scene === 'welcome' || S.scene === 'settings') S.scene = 'session';
        S.decision = '';
        S.task = 'awaiting';
        S.modalOpen = v === 'safe' || v === 'danger';
      }
      render();
      return;
    }

    if (act.indexOf('menu:') === 0) {
      var m = act.slice(5);
      S.menu = S.menu === m ? '' : m;
      S.palette = false;
      S.focusAfter = null;
      render();
      if (S.menu) {
        var first = document.querySelector('.menu .menu-item');
        if (first) first.focus({ preventScroll: true });
      }
      return;
    }

    if (act.indexOf('sec:') === 0) { S.sec = act.slice(4); S.scene = 'settings'; S.menu = ''; render(); return; }
    if (act.indexOf('tab:') === 0) { S.tab = act.slice(4); S.menu = ''; render(); return; }
    if (act.indexOf('plan:') === 0) {
      var p = act.slice(5);
      S.plan = p === 'enter' ? 'planning' : p === 'exit' ? 'null' : p === 'review' ? 'review' : 'planning';
      S.menu = '';
      if (p === 'review') {
        S.planReview = true;
        S.focusAfter = '[data-testid="plan-review-keep"]';
      }
      render();
      return;
    }
    if (act === 'open-plan-review') {
      S.plan = 'review';
      S.planReview = true;
      S.menu = '';
      S.focusAfter = '[data-testid="plan-review-keep"]';
      render();
      return;
    }
    if (act === 'plan-approve') {
      S.plan = 'locked';
      S.planReview = false;
      S.focusAfter = '[data-testid="stage-plan-replan"]';
      render();
      return;
    }
    if (act === 'plan-keep') {
      /* 显式提交「继续规划」：相位回到 planning、焦点落主按钮 */
      S.plan = 'planning';
      S.planReview = false;
      S.focusAfter = '[data-testid="stage-plan-exit"]';
      render();
      return;
    }
    if (act.indexOf('tier:') === 0) {
      var t = act.slice(5);
      if (t === 'full-access' && S.tier !== 'full-access') {
        S.tierConfirm = true;
        S.focusAfter = '[data-testid="auth-tier-confirm-cancel"]';
        render();
        return;
      }
      S.tier = t;
      S.tierConfirm = false;
      S.menu = '';
      S.tierJustSet = t;
      render();
      return;
    }
    if (act === 'tier-cancel') { S.tierConfirm = false; S.focusAfter = '[data-testid="auth-tier-chip"]'; render(); return; }
    if (act === 'tier-ok') {
      S.tier = 'full-access';
      S.tierConfirm = false;
      S.menu = '';
      S.tierJustSet = 'full-access';
      render();
      return;
    }

    if (act === 'toggle-rail') {
      S.rail = S.rail === 'collapsed' ? 'open' : 'collapsed';
      S.menu = '';
      render();
      if (S.rail === 'collapsed') {
        var f = document.querySelector('[data-testid="rail-collapse"]');
        if (f) f.focus({ preventScroll: true });
      }
      return;
    }
    if (act === 'toggle-task') { S.taskOpen = isCardOpen() ? '0' : '1'; S.menu = ''; render(); return; }
    if (act === 'open-approval') {
      S.modalOpen = true;
      S.focusAfter = S.approval === 'danger'
        ? '[data-testid="tool-approval-reject"]'
        : '[data-testid="tool-approval-allow-once"]';
      S.menu = '';
      render();
      return;
    }
    if (act === 'close-modal') { decide('rejected'); render(); return; }
    if (act === 'close-palette') { S.palette = false; render(); return; }
    if (act === 'open-palette') {
      S.palette = true;
      S.focusAfter = '[data-testid="cmd-palette-input"]';
      S.menu = '';
      render();
      return;
    }
    if (act === 'approve') {
      if (S.approval === 'danger' && S.tierConfirm !== 'armed') {
        S.tierConfirm = 'armed';
        S.focusAfter = '[data-testid="tool-approval-allow-once"]';
        render();
        return;
      }
      decide('allowed-once');
      render();
      return;
    }
    if (act === 'approve-session') { decide('allowed-session'); render(); return; }
    if (act.indexOf('decide:') === 0) { decide(act.slice(7)); render(); return; }

    if (act === 'goto-settings') { S.scene = 'settings'; S.sec = S.sec || 'model'; render(); return; }
    if (act === 'goto-connection') { S.scene = 'settings'; S.sec = 'connection'; render(); return; }
    if (act === 'goto-model') { S.scene = 'settings'; S.sec = 'model'; render(); return; }
    if (act === 'goto-presets') { S.scene = 'settings'; S.sec = 'agent-presets'; S.tab = 'roster'; render(); return; }
    if (act === 'back-workspace') { go(S.empty === 'A' ? 'welcome' : 'session'); render(); return; }
    if (act === 'new-session') {
      S.scene = 'welcome';
      S.empty = S.empty === 'A' ? 'A' : 'C';
      S.composer = 'default';
      render();
      return;
    }
    if (act === 'add-workspace') {
      S.empty = 'B';
      S.scene = 'welcome';
      S.menu = '';
      render();
      return;
    }
    if (act === 'pick-preset') { S.menu = 'preset'; S.focusAfter = null; render(); return; }
    if (act === 'use-sample') {
      S.scene = 'welcome';
      if (S.empty === 'B' || S.empty === 'C') {
        var si = parseInt(el.dataset.sample, 10);
        S.sampleText = isNaN(si) ? '' : (D.samples[si] || '');
        S.composer = 'default';
        S.focusAfter = '.composer-input';
        render();
        return;
      }
      render();
      return;
    }
    if (act === 'send') { S.composer = 'running'; S.scene = 'session'; S.task = 'running'; render(); return; }
    if (act === 'stop') { S.composer = 'default'; render(); return; }
    if (act === 'skip') {
      var ta2 = document.querySelector('.composer-input');
      if (ta2) ta2.focus({ preventScroll: true });
      return;
    }
    if (act === 'noop') { S.menu = ''; render(); return; }

    render();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (S.palette) { S.palette = false; render(); return; }
      if (S.menu) { S.menu = ''; S.tierConfirm = false; render(); return; }
      if (S.planReview) {
        /* Esc 只关窗、不替用户提交：相位留在 review，焦点回触发按钮 */
        S.planReview = false;
        S.focusAfter = '[data-testid="stage-plan-review"]';
        render();
        return;
      }
      if (S.modalOpen) {
        if (S.approval === 'danger' && S.tierConfirm === 'armed') {
          S.tierConfirm = false;
          S.focusAfter = '[data-testid="tool-approval-reject"]';
          render();
          return;
        }
        decide('rejected');
        render();
        return;
      }
      return;
    }
    if (e.key === 'Tab' && S.modalOpen) {
      var dlg = document.querySelector('[data-testid="tool-approval-dialog"]');
      if (!dlg) return;
      var items = Array.prototype.slice.call(dlg.querySelectorAll('button:not([disabled])'));
      if (!items.length) return;
      var i = items.indexOf(document.activeElement);
      e.preventDefault();
      var next = e.shiftKey
        ? (i <= 0 ? items.length - 1 : i - 1)
        : (i === -1 || i === items.length - 1 ? 0 : i + 1);
      items[next].focus({ preventScroll: true });
      return;
    }
    if (e.key === 'Tab' && S.planReview) {
      var pr = document.querySelector('[data-testid="plan-review-dialog"]');
      if (!pr) return;
      var pitems = Array.prototype.slice.call(pr.querySelectorAll('button:not([disabled])'));
      if (!pitems.length) return;
      var pi = pitems.indexOf(document.activeElement);
      e.preventDefault();
      var pn = e.shiftKey
        ? (pi <= 0 ? pitems.length - 1 : pi - 1)
        : (pi === -1 || pi === pitems.length - 1 ? 0 : pi + 1);
      pitems[pn].focus({ preventScroll: true });
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      var ae = document.activeElement;
      if (ae && ae.classList && ae.classList.contains('composer-input')) {
        e.preventDefault();
        var sendBtn = document.querySelector('[data-testid="composer-send"]');
        if (sendBtn && !sendBtn.disabled) sendBtn.click();
        return;
      }
    }
    if (e.key === 'Tab' && S.palette) {
      var box = document.querySelector('[data-testid="cmd-palette"]');
      if (!box) return;
      var its = Array.prototype.slice.call(box.querySelectorAll('button, input'));
      if (!its.length) return;
      var j = its.indexOf(document.activeElement);
      e.preventDefault();
      var nx = e.shiftKey ? (j <= 0 ? its.length - 1 : j - 1) : (j === -1 || j === its.length - 1 ? 0 : j + 1);
      its[nx].focus({ preventScroll: true });
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      S.palette = true;
      S.menu = '';
      S.focusAfter = '[data-testid="cmd-palette-input"]';
      render();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      S.rail = S.rail === 'collapsed' ? 'open' : 'collapsed';
      render();
      return;
    }
  });

  window.addEventListener('resize', function () { layoutFrame(); });

  /* ============================== 启动 ============================== */
  function boot() {
    host = document.getElementById('frame-host');
    benchEl = document.getElementById('bench');
    panelEl = document.getElementById('bench-panel');
    fromURL();
    render();
    /* ?sim=menu:auth,tier:full-access —— 按顺序触发指定 data-act 元素，供无头浏览器验证交互路径 */
    var sim = '';
    try {
      sim = new URLSearchParams(location.search).get('sim') || '';
    } catch (e2) {
      sim = '';
    }
    if (sim) {
      sim.split(',').forEach(function (a) {
        var el = document.querySelector('[data-act="' + a.trim() + '"]');
        if (el) el.click();
      });
    }
    window.__SF = { S: S, render: render, go: go };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
