/* Soforge 移动端原型 — 屏构建器（工作台 / 任务 / 预设专家库 / 产物 / 设置 / 发起 / 运行 / 通知 / 收件箱） */
(function () {
  'use strict';

  const D = window.SoforgeData, C = window.SoforgeContent;
  const { esc, ic, TOOLS, ENVS, WORKSPACES, PRESETS, PRESET_BY_ID, PRESET_GROUPS, TIERS, FLOWS } = D;
  const K = window.Soforge, state = K.state;

  /* ---------- 公共片段 ---------- */
  function presetOf(id) { return PRESET_BY_ID[id] || PRESETS[0]; }
  function badge(agentId, size) {
    const a = presetOf(agentId);
    return `<span class="agent-badge${size ? ' ' + size : ''}" data-tone="${a.tone}" aria-hidden="true">${ic(a.icon)}</span>`;
  }
  function pill(run) {
    const m = K.runStatusMeta(run);
    const lead = (m.tone === 'lime' || m.tone === 'amber') ? '<span class="status-dot"></span>' : ic(m.icon);
    return `<span class="status-pill" data-tone="${m.tone}">${lead}<span>${m.label}</span></span>`;
  }
  function tabbar(active) {
    const item = (id, icon, label) => `<button type="button" class="tab-item${active === id ? ' is-active' : ''}" data-action="set-tab" data-tab="${id}"${active === id ? ' aria-current="page"' : ''}>${ic(icon)}<span>${label}</span></button>`;
    return `<nav class="tabbar" aria-label="主导航">
      ${item('home', 'home', '工作台')}
      ${item('tasks', 'tasks', '任务')}
      <div class="tab-fab-wrap"><button type="button" class="tab-fab" data-action="open-create" data-preset="blank" aria-label="发起新任务">${ic('plus')}</button><span class="tab-fab-label">新建</span></div>
      ${item('artifacts', 'box', '产物')}
      ${item('settings', 'sliders', '设置')}
      <div class="home-indicator" aria-hidden="true"></div>
    </nav>`;
  }
  function typeIcon(type) { return type === 'image' ? 'image' : type === 'data' ? 'data' : 'file'; }
  function emptyState(icon, title, text, btn) {
    return `<div class="empty-state"><span class="empty-icon">${ic(icon)}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn || ''}</div>`;
  }
  function sumOf(p) {
    const first = String(p.tagline || '').split('；')[0].split('。')[0];
    return first.length > 30 ? first.slice(0, 30) + '…' : first;
  }
  function tierPill(p) {
    const t = TIERS[p.tier] || TIERS.ask;
    return `<span class="tier-pill" data-tone="${t.tone}">${ic('shield')}<span>${t.label}</span></span>`;
  }

  const QUICK = [
    { key: 'character', preset: 'agent-character', title: '主角定妆 + 三视图', text: '视觉设定 · 从章节提取设定再出图' },
    { key: 'novel', preset: 'agent-novelist', title: '续写下一章', text: '内容统筹 · 章节正文与设定要点' },
    { key: 'storyboard', preset: 'agent-storyboard', title: '把章节拆成分镜', text: '分镜统筹 · 镜序、提示词与拍摄理由' },
    { key: 'ecommerce', preset: 'agent-ecommerce', title: '商品成套配图', text: '商业素材 · 主图与场景留白位' },
    { key: 'blank', preset: 'agent-novelist', title: '从空白开始', text: '自己写目标，再挑一位专家' }
  ];

  /* ---------- 工作台 ---------- */
  function buildHome() {
    const stats = K.stats();
    const ws = K.currentWorkspace();
    const end = K.currentEnd();
    const unread = K.unreadCount();
    const all = state.runOrder.map((id) => state.runs[id]).filter(Boolean);
    const hero = all.find((r) => r.status === 'running') || all.find((r) => r.status === 'paused') || all.find((r) => r.status === 'waiting_approval') || all[0];
    const pendingAprs = Object.values(state.approvals).filter((a) => a.status === 'pending');
    const pending = pendingAprs.length;
    const libPreview = ['agent-character', 'agent-novelist', 'agent-storyboard', 'agent-ecommerce', 'agent-artist'].map((id) => presetOf(id));

    let heroHtml = '';
    if (hero) {
      const agent = K.agentOf(hero);
      const done = Math.min(hero.doneSteps, hero.totalSteps);
      const pct = Math.round((done / Math.max(1, hero.totalSteps)) * 100);
      const fill = hero.status === 'waiting_approval' ? ' amber' : '';
      const kicker = (hero.status === 'running' ? 'LIVE' : hero.status === 'waiting_approval' ? 'WAITING' : hero.status === 'paused' ? 'PAUSED' : 'READY')
        + ' · ' + agent.name + ' · ' + (FLOWS[hero.flow || agent.flow] || FLOWS.write).label;
      const ticker = hero.status === 'paused' ? '<span class="prompt">■</span><span class="cmd">已暂停 · 现场保留</span>' : (hero.ticker || '');
      const apr = K.pendingApprovalForRun(hero.id);
      heroHtml = `<div class="run-hero">
        <button type="button" class="run-hero-main" data-action="open-run" data-id="${hero.id}">
          <div class="run-hero-top">${badge(hero.agent)}<div class="run-hero-title"><div class="run-hero-kicker">${esc(kicker)}</div><h3>${esc(hero.title)}</h3></div>${pill(hero)}</div>
          <p class="run-hero-obj">${esc(hero.goal)}</p>
          <div class="progress-track"><div class="progress-fill${fill}" style="width:${pct}%"></div></div>
          <div class="progress-meta"><span>${done}/${hero.totalSteps} 步</span><span>已运行 <span data-elapsed="${hero.id}">${K.fmtDur(K.getElapsed(hero))}</span></span></div>
          <div class="terminal-ticker">${ticker}</div>
        </button>
        ${apr && hero.status === 'waiting_approval' ? `<button type="button" class="hero-approval" data-action="open-approval" data-id="${apr.id}">${ic('shield')}<span>${esc(apr.title)} · 等待你的确认</span>${ic('chevron-right', 'tail')}</button>` : ''}
      </div>`;
    }

    const approvalHtml = pending > 0 ? pendingAprs.map((apr) => {
      const r = state.runs[apr.runId];
      const ag = r ? K.agentOf(r) : PRESETS[0];
      return `<button type="button" class="approval-row" data-action="open-approval" data-id="${apr.id}">
        <span class="approval-icon">${ic(apr.icon)}</span>
        <span class="approval-row-main"><span class="approval-row-title">${esc(apr.title)}</span><span class="approval-row-sub"><b>${esc(apr.riskLabel)}</b> · ${esc(ag.name)}${r ? ' · ' + esc(r.title) : ''}</span></span>
        ${ic('chevron-right')}
      </button>`;
    }).join('') : `<div class="empty-inline">${ic('check-circle')}<span>没有待审批的操作，专家在写盘、批量出图或发布前会提醒你。</span></div>`;

    const quickHtml = QUICK.map((q) => `<button type="button" class="quick-card" data-action="open-create" data-preset="${q.key}">
      ${badge(q.preset)}<span class="quick-plus">${ic('plus')}</span>
      <h4>${esc(q.title)}</h4><p>${esc(q.text)}</p>
    </button>`).join('');

    const presetHtml = libPreview.map((p) => `<button type="button" class="quick-card" data-action="open-preset" data-id="${p.id}">
      ${badge(p.id)}
      <h4>${esc(p.name)}</h4><p>${esc(p.topic)} · ${esc(sumOf(p))}</p>
    </button>`).join('') + `<button type="button" class="quick-card" data-action="open-presets">
      <span class="quick-plus">${ic('grid')}</span>
      <h4>浏览专家库</h4><p>15 位内置预设 · 按领域分组</p>
    </button>`;

    const recent = all.slice(0, 4);
    const recentHtml = recent.map((r) => {
      const ag = K.agentOf(r);
      const m = K.runStatusMeta(r);
      const cls = r.status === 'waiting_approval' ? 'amber' : (K.isRunDone(r) ? 'done-mark' : '');
      return `<button type="button" class="task-row" data-action="open-run" data-id="${r.id}">
        ${badge(r.agent, 'sm')}
        <span class="task-row-main"><span class="task-row-title">${esc(r.title)}</span><span class="task-row-sub">${esc(ag.name)} · ${esc(r.createdAtLabel || '刚刚')}</span></span>
        <span class="task-row-end"><span class="${cls}">${esc(m.label)}</span>${ic('chevron-right')}</span>
      </button>`;
    }).join('');

    return `<div class="screen screen-home">
      <div class="home-top">
        <div class="brand-lockup">
          <span class="brand-mark">${ic('mark')}</span>
          <span class="brand-name">soforge</span>
          <div class="mini-seg" role="group" aria-label="切换端工作区">
            <button type="button" class="${end === 'pc' ? 'is-active' : ''}" data-action="select-end" data-end="pc" aria-pressed="${end === 'pc'}">PC</button>
            <button type="button" class="${end === 'mobile' ? 'is-active' : ''}" data-action="select-end" data-end="mobile" aria-pressed="${end === 'mobile'}">手机</button>
          </div>
        </div>
        <div class="home-top-actions">
          <button type="button" class="icon-btn" data-action="open-notifications" aria-label="通知中心，${unread} 条未读">${ic('bell')}${unread > 0 ? `<span class="badge-count">${unread}</span>` : ''}</button>
          <button type="button" class="avatar-btn" data-action="open-settings" aria-label="设置">L</button>
        </div>
      </div>
      <div class="scroll-root has-tab">
        <div class="greeting">
          <div class="eyebrow">12月17日 · 周四 · 工作台</div>
          <div class="greeting-top">
            <h1>下午好，Lin</h1>
            <button type="button" class="workspace-btn" data-action="open-workspace" aria-label="切换工作区（当前 ${esc(ws.name)} · ${K.endLabel(end)}）">${ic(ws.icon)}<span>${esc(ws.name)}</span>${ic('chevron-down')}</button>
          </div>
          <p>${pending > 0 ? `<strong>${pending} 项审批</strong>等你确认 · ${stats.running} 个任务运行中` : `${stats.running} 个任务运行中 · 今日已完成 ${stats.done} 项`}</p>
        </div>
        <div class="stat-strip">
          <div class="stat-cell"><div class="stat-val">${stats.running}<small>个</small></div><div class="stat-label"><span class="stat-dot lime"></span>运行中</div></div>
          <div class="stat-cell"><div class="stat-val">${stats.pending}<small>项</small></div><div class="stat-label"><span class="stat-dot amber"></span>待审批</div></div>
          <div class="stat-cell"><div class="stat-val">${stats.done}<small>个</small></div><div class="stat-label"><span class="stat-dot green"></span>已完成</div></div>
        </div>
        <div class="section-head"><h2 class="section-title">正在运行</h2><span class="eyebrow">${hero && hero.status === 'running' ? 'LIVE NOW' : 'UP NEXT'}</span></div>
        ${heroHtml}
        <div class="section-head"><h2 class="section-title">待你处理 <span class="section-count warn">${pending}</span></h2>${pending > 0 ? `<button type="button" class="link-btn" data-action="open-inbox">收件箱${ic('chevron-right')}</button>` : ''}</div>
        ${approvalHtml}
        <div class="section-head"><h2 class="section-title">快速开始</h2><span class="eyebrow">TEMPLATES</span></div>
        <div class="quick-scroll">${quickHtml}</div>
        <div class="section-head"><h2 class="section-title">预设专家库</h2><button type="button" class="link-btn" data-action="open-presets">全部 ${PRESETS.length} 位${ic('chevron-right')}</button></div>
        <div class="quick-scroll">${presetHtml}</div>
        <div class="section-head"><h2 class="section-title">最近任务</h2><button type="button" class="link-btn" data-action="set-tab" data-tab="tasks">全部 ${all.length}${ic('chevron-right')}</button></div>
        <div class="task-list">${recentHtml}</div>
      </div>
      ${tabbar('home')}
    </div>`;
  }

  /* ---------- 任务 ---------- */
  function buildTasks() {
    const all = state.runOrder.map((id) => state.runs[id]).filter(Boolean);
    const isActive = (r) => r.status === 'running' || r.status === 'paused';
    const counts = {
      all: all.length,
      running: all.filter(isActive).length,
      approval: all.filter((r) => r.status === 'waiting_approval').length,
      done: all.filter((r) => K.isRunDone(r)).length
    };
    const f = state.taskFilter || 'all';
    const list = f === 'running' ? all.filter(isActive)
      : f === 'approval' ? all.filter((r) => r.status === 'waiting_approval')
        : f === 'done' ? all.filter((r) => K.isRunDone(r)) : all;
    const seg = [
      ['all', '全部', counts.all], ['running', '运行中', counts.running],
      ['approval', '待审批', counts.approval], ['done', '已完成', counts.done]
    ].map(([key, label, n]) => `<button type="button" class="seg-btn${f === key ? ' is-active' : ''}" data-action="open-task-filter" data-filter="${key}" role="tab" aria-selected="${f === key}">${label}<b>${n}</b></button>`).join('');

    const cards = list.map((r) => {
      const ag = K.agentOf(r);
      const waiting = r.status === 'waiting_approval';
      const stepText = waiting ? '等待审批' : (r.status === 'running' ? '运行中' : K.runStatusMeta(r).label);
      return `<button type="button" class="task-card" data-action="open-run" data-id="${r.id}">
        ${badge(r.agent, 'md')}
        <span class="task-card-main">
          <span class="task-card-top"><span class="task-card-title">${esc(r.title)}</span>${pill(r)}</span>
          <p class="task-card-obj">${esc(r.goal)}</p>
          <span class="task-card-meta"><span>${esc(ag.name)}</span><i></i><span>${esc(r.envLabel || r.env)}</span><i></i><span class="${waiting ? 'amber' : ''}">${esc(stepText)}</span></span>
        </span>
        ${ic('chevron-right')}
      </button>`;
    }).join('');

    const body = list.length ? cards : emptyState('tasks', '这里还没有任务', '换个筛选条件看看，或从预设专家库挑一位开始一件新任务。', `<button type="button" class="btn btn-primary" data-action="open-create" data-preset="character">${ic('plus')}<span>发起任务</span></button>`);

    return `<div class="screen screen-tasks">
      <div class="scroll-root has-tab"><div class="page-pad">
        <div class="page-heading">
          <div><h1>任务</h1><p>所有会话按最近活动排序，点开即可回到创作现场。</p></div>
          <span class="heading-count"><b>${all.length}</b> 个会话</span>
        </div>
        <div class="seg-control" role="tablist" aria-label="任务筛选">${seg}</div>
        ${body}
      </div></div>
      ${tabbar('tasks')}
    </div>`;
  }

  /* ---------- 预设专家库 ---------- */
  function presetMatches(p, q) {
    return !q || [p.name, p.topic, p.tagline, p.output, p.caps.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
  }
  function presetList() {
    const g = state.presetGroup || 'all';
    const q = String(state.presetQuery || '').trim().toLowerCase();
    return PRESETS.filter((p) => (g === 'all' || p.group === g) && presetMatches(p, q));
  }
  function presetResults() {
    const list = presetList();
    const cards = list.map((p) => `<button type="button" class="preset-card" data-action="open-preset" data-id="${p.id}">
      <span class="preset-card-top">${badge(p.id, 'md')}${tierPill(p)}</span>
      <h3>${esc(p.name)}</h3>
      <p class="preset-domain">${esc(p.topic)} · ${(FLOWS[p.flow] || FLOWS.write).label} · ${p.ratio}</p>
      <p class="preset-sum">${esc(sumOf(p))}</p>
      <span class="preset-caps">${p.caps.map((c) => `<i>${esc(c)}</i>`).join('')}</span>
      <span class="preset-foot">${esc(p.output)}${ic('chevron-right')}</span>
    </button>`).join('');
    const html = list.length
      ? `<div class="preset-grid">${cards}</div>`
      : emptyState('search', '没有匹配的专家', '换个关键词，或切回「全部」看看这 15 位内置预设。');
    return { html: html, count: list.length };
  }

  function buildPresets() {
    const g = state.presetGroup || 'all';
    const counts = { all: PRESETS.length };
    PRESET_GROUPS.forEach((grp) => { counts[grp.id] = PRESETS.filter((p) => p.group === grp.id).length; });

    const chips = [['all', '全部']].concat(PRESET_GROUPS.map((grp) => [grp.id, grp.name])).map(([key, label]) =>
      `<button type="button" class="filter-chip${g === key ? ' is-active' : ''}" data-action="open-preset-group" data-group="${key}" aria-pressed="${g === key}">${label}<b>${counts[key]}</b></button>`).join('');

    const results = presetResults();

    return `<div class="screen screen-presets">
      <div class="topbar">
        <button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button>
        <div class="topbar-title left"><h1>预设专家库</h1><p>${PRESETS.length} 位内置垂类专家</p></div>
        <span class="topbar-spacer"></span>
      </div>
      <div class="scroll-root">
        <div class="page-pad">
          <div class="page-heading">
            <div><h1>挑一位专家</h1><p>每位专家锁定自己的产出物与工具集，写盘、批量出图与外部发布都会先找你确认。</p></div>
            <span class="heading-count"><b id="preset-count">${results.count}</b> 位</span>
          </div>
          <div class="search-field">${ic('search')}<input id="preset-search" data-input="preset-search" type="search" autocomplete="off" placeholder="搜名字、领域或能力" value="${esc(state.presetQuery || '')}"><button type="button" class="search-clear" data-action="clear-preset-query" aria-label="清空搜索"${state.presetQuery ? '' : ' hidden'}>${ic('x')}</button></div>
          <div class="filter-chips" role="group" aria-label="专家分组">${chips}</div>
          <div id="preset-results">${results.html}</div>
        </div>
      </div>
    </div>`;
  }

  /* ---------- 产物 ---------- */
  function thumbHtml(a) {
    if (a.previewKind === 'gallery' || a.type === 'image') {
      return `<div class="file-thumb"><div class="thumb-gallery">${'<i></i><i></i>'.repeat(2)}<i class="accent"></i></div><span class="thumb-badge">${ic('image')}</span></div>`;
    }
    if (a.previewKind === 'table' || a.type === 'data') {
      return `<div class="file-thumb"><div class="thumb-table">${'<i></i>'.repeat(18)}</div><span class="thumb-badge">${ic('data')}</span></div>`;
    }
    if (a.previewKind === 'diff') {
      return `<div class="file-thumb"><div class="thumb-code">
        <span class="key"></span><span style="width:78%"></span><span class="del" style="width:62%"></span><span class="add" style="width:86%"></span><span style="width:54%"></span><span class="key" style="width:42%"></span>
      </div></div>`;
    }
    return `<div class="file-thumb"><div class="thumb-lines">
      <i style="width:58%"></i><i style="width:92%"></i><i style="width:80%"></i><i class="accent" style="width:46%"></i><i style="width:86%"></i><i style="width:64%"></i>
    </div></div>`;
  }

  function buildArtifacts() {
    const all = state.artifacts;
    const counts = { all: all.length, image: 0, doc: 0, data: 0 };
    all.forEach((a) => { if (counts[a.type] !== undefined) counts[a.type]++; });
    const f = state.artifactFilter || 'all';
    let list = f === 'all' ? all.slice() : all.filter((a) => a.type === f);
    let featured = null;
    if (f === 'all' || f === 'image') {
      const hit = list.find((a) => a.previewKind === 'gallery');
      if (hit) { featured = hit; list = list.filter((a) => a.id !== hit.id); }
    }
    const chips = [['all', '全部'], ['image', '图'], ['doc', '文档'], ['data', '数据']].map(([key, label]) =>
      `<button type="button" class="filter-chip${f === key ? ' is-active' : ''}" data-action="open-artifact-filter" data-filter="${key}" aria-pressed="${f === key}">${label}<b>${counts[key]}</b></button>`).join('');

    let featuredHtml = '';
    if (featured) {
      const ag = presetOf(featured.agent);
      featuredHtml = `<button type="button" class="featured-artifact" data-action="open-artifact" data-id="${featured.id}">
        <span class="artifact-feature-main">
          <span class="artifact-type-badge type-${featured.type}-badge">${esc(featured.typeLabel)}</span>
          <h3>${esc(featured.title)}</h3>
          <p>${esc(featured.meta)} · 点开可导出清单</p>
          <span class="featured-meta"><span>${esc(ag.name)}</span><i>·</i><span>${esc(featured.time)}</span><i>·</i><span>${esc(featured.size)}</span></span>
        </span>
        <span class="featured-thumb"><span class="mini-frames">
          <i style="--r:3/4"></i><i style="--r:3/4"></i><i class="accent" style="--r:3/4"></i>
        </span></span>
      </button>`;
    }

    const cards = list.map((a) => {
      const ag = presetOf(a.agent);
      return `<button type="button" class="file-card" data-action="open-artifact" data-id="${a.id}">
        ${thumbHtml(a)}
        <span class="file-name">${esc(a.filename)}</span>
        <h3 class="file-title">${esc(a.title)}</h3>
        <div class="file-meta"><span>${esc(ag.name)}</span><span>${esc(a.time)}</span></div>
      </button>`;
    }).join('');

    let grid = '';
    if (list.length) grid = `<div class="file-grid${featured ? '' : ' first'}">${cards}</div>`;
    else if (!featured) grid = emptyState('box', '还没有这类产物', '专家完成任务后，成图组、章节稿件与素材清单会出现在这里。', `<button type="button" class="btn btn-primary" data-action="open-create" data-preset="novel">${ic('plus')}<span>发起任务</span></button>`);

    return `<div class="screen screen-artifacts">
      <div class="scroll-root has-tab"><div class="page-pad">
        <div class="page-heading">
          <div><h1>产物</h1><p>预设专家交付的文件，点开即可预览、复制路径或导出。</p></div>
          <span class="heading-count"><b>${all.length}</b> 个文件</span>
        </div>
        <div class="filter-chips" role="group" aria-label="产物类型">${chips}</div>
        ${featuredHtml}
        ${grid}
      </div></div>
      ${tabbar('artifacts')}
    </div>`;
  }

  /* ---------- 设置 ---------- */
  function buildSettings() {
    const s = state.settings;
    const ws = K.currentWorkspace();
    const unread = K.unreadCount();
    const pending = K.pendingApprovals().length;
    const themeOpt = (value, title, sub) => `<button type="button" class="theme-option${s.theme === value ? ' is-active' : ''}" data-action="select-theme" data-theme="${value}" aria-pressed="${s.theme === value}">
      <span class="theme-swatch ${value}"></span>
      <span class="theme-option-main"><span class="theme-option-title">${title}</span><span class="theme-option-sub">${sub}</span></span>
      ${ic('check')}
    </button>`;
    const envRows = ENVS.map((env) => `<button type="button" class="srow" data-action="open-env-sheet" data-env-id="${env.id}">
      <span class="row-icon">${ic(env.icon)}</span>
      <span class="row-main"><span class="row-title mono-title">${esc(env.name)}</span><span class="row-sub">${esc(env.desc)}</span></span>
      <span class="status-pill" data-tone="${env.status === 'online' ? 'done' : 'amber'}">${ic(env.status === 'online' ? 'check' : 'shield')}<span>${esc(env.statusLabel)}</span></span>
      ${ic('chevron-right', 'chev')}
    </button>`).join('');

    return `<div class="screen screen-settings">
      <div class="scroll-root has-tab"><div class="page-pad">
        <div class="page-heading"><div><h1>设置</h1><p>偏好、审批策略与运行环境。</p></div></div>
        <button type="button" class="profile-card" data-action="open-account" aria-label="账号与会员">
          <span class="profile-avatar">L</span>
          <span class="profile-main"><span class="profile-name">Lin <span class="profile-tag">TEAM</span></span><span class="profile-sub">个人版 · 出图额度 26 / 60 · ${esc(ws.name)}</span></span>
          ${ic('chevron-right')}
        </button>
        <div class="settings-group">
          <div class="settings-group-title"><span>外观</span><span>APPEARANCE</span></div>
          <div class="settings-card">
            <div class="theme-seg">${themeOpt('dark', '深色', '低光 · 默认')}${themeOpt('light', '浅色', '日光 · 高对比')}</div>
            <div class="setting-line">
              <div class="setting-line-main"><div class="setting-line-title">减少动效</div><div class="setting-line-sub">关闭入场、脉冲与过渡动画</div></div>
              <button type="button" class="switch" role="switch" aria-checked="${s.motion === 'reduced'}" aria-label="减少动效" data-action="toggle-motion"></button>
            </div>
          </div>
        </div>
        <div class="settings-group">
          <div class="settings-group-title"><span>审批与通知</span><span>POLICY</span></div>
          <div class="settings-card">
            <button type="button" class="srow" data-action="open-policy">
              <span class="row-icon">${ic('shield')}</span>
              <span class="row-main"><span class="row-title">默认审批策略</span><span class="row-sub">新任务在写盘、批量出图或对外发布前的确认方式</span></span>
              <span class="row-value">${s.defaultApproval === 'auto' ? '自动执行谨慎' : '写盘前审批'}</span>${ic('chevron-right', 'chev')}
            </button>
            <div class="srow">
              <span class="row-icon">${ic('bolt')}</span>
              <span class="row-main"><span class="row-title">额度消耗提醒</span><span class="row-sub">单次任务预计用量超过 30% 时先问我</span></span>
              <button type="button" class="switch" role="switch" aria-checked="${!!s.quotaAlert}" aria-label="额度消耗提醒" data-action="toggle-quota"></button>
            </div>
            <div class="srow">
              <span class="row-icon">${ic('sparkles')}</span>
              <span class="row-main"><span class="row-title">任务完成通知</span><span class="row-sub">完成后推送结果与产物链接</span></span>
              <button type="button" class="switch" role="switch" aria-checked="${s.notify}" aria-label="任务完成通知" data-action="toggle-notify"></button>
            </div>
            <button type="button" class="srow" data-action="open-notifications">
              <span class="row-icon">${ic('bell')}</span>
              <span class="row-main"><span class="row-title">通知中心</span><span class="row-sub">审批、运行与环境消息</span></span>
              <span class="row-value">${unread > 0 ? unread + ' 条未读' : '全部已读'}</span>${ic('chevron-right', 'chev')}
            </button>
            <button type="button" class="srow" data-action="open-inbox">
              <span class="row-icon">${ic('inbox')}</span>
              <span class="row-main"><span class="row-title">待办收件箱</span><span class="row-sub">审批请求与决策记录</span></span>
              <span class="row-value">${pending} 项待处理</span>${ic('chevron-right', 'chev')}
            </button>
          </div>
        </div>
        <div class="settings-group">
          <div class="settings-group-title"><span>运行环境</span><span>${ENVS.length} ENVS</span></div>
          <div class="settings-card">${envRows}</div>
        </div>
        <div class="settings-group">
          <div class="settings-group-title"><span>工作区与专家</span><span>SCOPE</span></div>
          <div class="settings-card">
            <button type="button" class="srow" data-action="open-workspace">
              <span class="row-icon">${ic('briefcase')}</span>
              <span class="row-main"><span class="row-title">当前工作区</span><span class="row-sub">章节与设定库、成员共享策略</span></span>
              <span class="row-value">${esc(ws.name)}</span>${ic('chevron-right', 'chev')}
            </button>
            <button type="button" class="srow" data-action="open-presets">
              <span class="row-icon">${ic('grid')}</span>
              <span class="row-main"><span class="row-title">预设专家库</span><span class="row-sub">按领域分组的内置预设与默认档位</span></span>
              <span class="row-value">${PRESETS.length} 位</span>${ic('chevron-right', 'chev')}
            </button>
            <button type="button" class="srow" data-action="open-account">
              <span class="row-icon">${ic('medal')}</span>
              <span class="row-main"><span class="row-title">账号与会员</span><span class="row-sub">登录门在本原型内为示意，出图额度按套餐计</span></span>
              <span class="row-value">个人版</span>${ic('chevron-right', 'chev')}
            </button>
          </div>
        </div>
        <div class="settings-group">
          <div class="settings-group-title"><span>数据与关于</span><span>GENERAL</span></div>
          <div class="settings-card">
            <button type="button" class="srow is-danger" data-action="open-reset">
              <span class="row-icon danger">${ic('refresh')}</span>
              <span class="row-main"><span class="row-title">重置演示数据</span><span class="row-sub">恢复到初始任务、审批与设置</span></span>${ic('chevron-right', 'chev')}
            </button>
            <button type="button" class="srow" data-action="open-about">
              <span class="row-icon info">${ic('info')}</span>
              <span class="row-main"><span class="row-title">关于 Soforge</span><span class="row-sub">预设 Agent 专家 · 移动端设计原型</span></span>
              <span class="row-value">v0.9.4</span>${ic('chevron-right', 'chev')}
            </button>
          </div>
        </div>
        <p class="settings-version">soforge · 预设 AGENT 专家 · MOBILE PROTOTYPE · 0.9.4</p>
      </div></div>
      ${tabbar('settings')}
    </div>`;
  }

  /* ---------- 发起任务 ---------- */
  function buildCreate() {
    if (!state.createDraft) state.createDraft = window.SoforgeFlows.makeDraft('blank');
    const d = state.createDraft;
    const agent = presetOf(d.agent);
    const envs = agent.envs || [];
    if (!envs.some((e) => e.id === d.env) && envs[0]) d.env = envs[0].id;
    const enabled = Object.keys(agent.tools).filter((t) => agent.tools[t]);
    const toolCount = enabled.filter((t) => d.tools && d.tools[t]).length;
    const err = !!state.ui.createError;
    const goalHint = agent.flow === 'image'
      ? '例如：从第 2 章提取主角设定，出主图与三视图，先不要写回设定库。'
      : agent.flow === 'ops'
        ? '例如：给这款保温杯出 800×800 白底主图与三张场景图，先不推店铺。'
        : '例如：续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。';

    const agentCards = PRESETS.map((p) => `<button type="button" class="agent-card${p.id === d.agent ? ' is-selected' : ''}" data-action="create-agent" data-agent="${p.id}" aria-pressed="${p.id === d.agent}">
      <span class="agent-badge" data-tone="${p.tone}" aria-hidden="true">${ic(p.icon)}</span>
      <span class="agent-check">${ic('check')}</span>
      <h3>${p.name}</h3><p>${p.topic}</p>
    </button>`).join('');

    const envRows = envs.map((e) => `<button type="button" class="option-row${e.id === d.env ? ' is-selected' : ''}" data-action="create-env" data-env="${e.id}" aria-pressed="${e.id === d.env}">
      <span class="option-icon">${ic(e.icon)}</span>
      <span class="option-main"><span class="option-title">${esc(e.name)}${e.recommended ? '<span class="recommend">推荐</span>' : ''}</span><span class="option-sub">${esc(e.desc)}</span></span>
      <span class="radio-dot">${ic('check')}</span>
    </button>`).join('');

    const toolChips = enabled.map((t) => `<button type="button" class="tool-chip${d.tools && d.tools[t] ? ' is-on' : ''}" data-action="toggle-tool" data-tool="${t}" aria-pressed="${!!(d.tools && d.tools[t])}">
      <span class="tool-check">${ic('check')}</span>${ic(TOOLS[t].icon)}<span>${TOOLS[t].name}</span>
    </button>`).join('');

    const suggestions = agent.suggestions.map((s) => `<button type="button" class="suggestion-chip" data-action="pick-suggestion" data-text="${esc(s)}">${ic('sparkles')}<span>${esc(s)}</span></button>`).join('');
    const tierDesc = (TIERS[d.tier] || TIERS.ask).desc;

    return `<div class="screen screen-create">
      <div class="topbar create-top">
        <button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button>
        <div class="topbar-title left"><h1>发起任务</h1><p>选一位预设专家，写清目标与权限</p></div>
      </div>
      <div class="scroll-root create-scroll">
        <div class="create-intro">
          <div class="eyebrow">NEW RUN · 4 STEPS</div>
          <h2>把创作现场交给预设专家</h2>
          <p>它会读取工作区上下文、调用模型与本机 ComfyUI，并在写盘、批量出图、外部发布前把决定权交回给你。</p>
        </div>
        <section class="form-section">
          <div class="form-label-row"><h3 class="form-label"><span class="num">01</span>选择预设专家</h3><span class="form-hint">${agent.name} · ${(FLOWS[agent.flow] || FLOWS.write).label}</span></div>
          <div class="agent-grid">${agentCards}</div>
          <div class="agent-detail">${ic('info')}<span><b>${agent.name}</b> · ${esc(agent.tagline)}</span></div>
        </section>
        <section class="form-section">
          <div class="form-label-row"><label class="form-label" for="goal-input"><span class="num">02</span>任务目标</label><span class="form-hint">写清范围与禁区</span></div>
          <div class="goal-card${err ? ' has-error' : ''}">
            <textarea id="goal-input" data-input="goal-input" rows="3" maxlength="240" placeholder="${esc(goalHint)}">${esc(d.goal)}</textarea>
            <div class="goal-foot"><span>${d.goal.length}/240</span><span><kbd>⌘</kbd> + <kbd>Enter</kbd> 启动</span></div>
          </div>
          ${err ? `<div class="goal-error">${ic('alert')}<span>先写下任务目标，专家才知道要交付什么。</span></div>` : ''}
          <div class="goal-suggestions${d.goal ? ' is-hidden' : ''}">${suggestions}</div>
        </section>
        <section class="form-section">
          <div class="form-label-row"><h3 class="form-label"><span class="num">03</span>运行环境</h3><span class="form-hint">${envs.length} 个可用</span></div>
          <div class="option-list">${envRows}</div>
        </section>
        <section class="form-section">
          <div class="form-label-row"><h3 class="form-label"><span class="num">04</span>工具与权限</h3><span class="form-hint">最小权限</span></div>
          <div class="settings-card">
            <div class="tool-chips">${toolChips}</div>
            <div class="setting-line">
              <div class="setting-line-main"><div class="setting-line-title">审批策略</div><div class="setting-line-sub">${d.approval === 'auto' ? '低风险写盘自动执行并记审计' : '写盘、出图、发布前逐次确认'}</div></div>
              <div class="mini-seg" role="group" aria-label="审批策略">
                <button type="button" class="${d.approval !== 'auto' ? 'is-active' : ''}" data-action="create-approval" data-mode="write" aria-pressed="${d.approval !== 'auto'}">逐次确认</button>
                <button type="button" class="${d.approval === 'auto' ? 'is-active' : ''}" data-action="create-approval" data-mode="auto" aria-pressed="${d.approval === 'auto'}">自动执行谨慎</button>
              </div>
            </div>
            <div class="setting-line">
              <div class="setting-line-main"><div class="setting-line-title">授权档位</div><div class="setting-line-sub">${esc(tierDesc)}</div></div>
              <div class="mini-seg" role="group" aria-label="授权档位">
                <button type="button" class="${d.tier !== 'ask' ? 'is-active' : ''}" data-action="create-tier" data-tier="full-access" aria-pressed="${d.tier !== 'ask'}">full-access</button>
                <button type="button" class="${d.tier === 'ask' ? 'is-active' : ''}" data-action="create-tier" data-tier="ask" aria-pressed="${d.tier === 'ask'}">ask</button>
              </div>
            </div>
            <div class="setting-line">
              <div class="setting-line-main"><div class="setting-line-title">完成后通知</div><div class="setting-line-sub">交付后推送到通知中心</div></div>
              <button type="button" class="switch" role="switch" aria-checked="${!!d.notify}" aria-label="完成后通知" data-action="toggle-create-notify"></button>
            </div>
          </div>
        </section>
      </div>
      <div class="create-dock">
        <div class="create-summary-line"><span>${agent.name}</span><i></i><span>${esc(d.env)}</span><i></i><span>${toolCount}/${enabled.length} 个工具</span><i></i><span>${d.approval === 'auto' ? '自动执行谨慎' : '逐次确认'}</span><i></i><span>${esc(d.tier)}</span></div>
        <button type="button" class="btn btn-primary create-cta" data-action="launch-create">${ic('sparkles')}<span>启动 ${agent.name} · 开始运行</span></button>
      </div>
    </div>`;
  }

  /* ---------- 通知中心 ---------- */
  const NOTIF_ICON = { approval: 'shield', done: 'check-circle', live: 'pulse', system: 'server' };
  function buildNotifications() {
    const unread = K.unreadCount();
    const items = state.notifications.map((n) => `<button type="button" class="notif-item ${n.read ? 'is-read' : 'is-unread'}" data-action="open-notification" data-id="${n.id}">
      <span class="notif-icon ${n.kind}">${ic(NOTIF_ICON[n.kind] || 'bell')}</span>
      <span class="notif-main">
        <span class="notif-top"><span class="notif-title">${esc(n.title)}</span>${n.read ? '' : '<span class="unread-dot" aria-label="未读"></span>'}</span>
        <span class="notif-body">${esc(n.body)}</span>
        <span class="notif-time">${ic('clock')}<span>${esc(n.time)}</span></span>
      </span>
      ${ic('chevron-right', 'notif-chevron')}
    </button>`).join('');

    const body = state.notifications.length ? `<div class="notif-list">${items}</div>`
      : emptyState('bell', '暂时没有通知', '任务完成、需要审批或环境变化时，会在这里提醒你。');

    return `<div class="screen screen-notifications">
      <div class="topbar">
        <button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button>
        <div class="topbar-title left"><h1>通知中心</h1><p>审批、运行与环境消息</p></div>
        <span class="topbar-spacer"></span>
      </div>
      <div class="scroll-root">
        <div class="notif-toolbar">
          <span>${unread > 0 ? `<b>${unread}</b> 条未读` : '全部已读'}</span>
          <button type="button" class="link-btn" data-action="mark-all-read"${unread === 0 ? ' disabled' : ''}>${ic('check')}全部标为已读</button>
        </div>
        ${body}
      </div>
    </div>`;
  }

  /* ---------- 待办收件箱 ---------- */
  function aprScore(apr) {
    if (!apr.createdAt || apr.createdAt === '刚刚') return 9999;
    const m = /^(\d{1,2}):(\d{2})$/.exec(apr.createdAt);
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : 0;
  }
  function resolvedChip(status) {
    const map = { approved: ['approved', 'check', '已允许'], rejected: ['rejected', 'x', '已拒绝'], modified: ['modified', 'edit', '已修改'] };
    const m = map[status] || map.approved;
    return `<span class="resolved-chip ${m[0]}">${ic(m[1])}<span>${m[2]}</span></span>`;
  }
  function renderInboxCard(apr) {
    const run = state.runs[apr.runId];
    const agent = run ? K.agentOf(run) : PRESETS[0];
    const pending = apr.status === 'pending';
    const top = pending
      ? `<span class="status-pill" data-tone="amber">${ic('shield')}<span>等待审批</span></span>`
      : resolvedChip(apr.status);
    const extra = pending
      ? `<p class="inbox-reason">${esc(agent.name)} 请求执行 ${apr.commands.length} 条命令 · ${esc(apr.riskLabel)}</p><div class="inbox-cmd">${esc(apr.commands[0] || '')}</div>`
      : (apr.note ? `<div class="inbox-note">${esc(apr.note)}</div>` : '');
    return `<article class="inbox-card ${pending ? 'is-pending' : 'is-resolved'}">
      <div class="inbox-card-top">${top}<span class="inbox-time">${esc(apr.createdAt || '刚刚')}</span></div>
      <h3 class="inbox-title">${esc(apr.title)}</h3>
      <p class="inbox-sub">${esc(apr.reason)}</p>
      ${extra}
      <div class="inbox-foot">
        <div class="inbox-agent">${badge(agent.id, 'sm')}<span>${esc(agent.name)}${run ? ' · ' + esc(run.title) : ''}</span></div>
        <button type="button" class="inbox-open${pending ? '' : ' secondary'}" data-action="open-approval" data-id="${apr.id}">${pending ? '去审批' : '查看会话'}${ic('chevron-right')}</button>
      </div>
    </article>`;
  }
  function buildInbox() {
    const all = Object.values(state.approvals);
    const pend = all.filter((a) => a.status === 'pending').sort((a, b) => aprScore(b) - aprScore(a));
    const done = all.filter((a) => a.status !== 'pending').sort((a, b) => aprScore(b) - aprScore(a));
    const counts = { pending: pend.length, resolved: done.length, all: all.length };
    const f = state.inboxFilter || 'pending';
    const list = f === 'resolved' ? done : f === 'all' ? pend.concat(done) : pend;
    const seg = [['pending', '待处理', counts.pending], ['resolved', '已处理', counts.resolved], ['all', '全部', counts.all]].map(([key, label, n]) =>
      `<button type="button" class="seg-btn${f === key ? ' is-active' : ''}" data-action="inbox-filter" data-filter="${key}" role="tab" aria-selected="${f === key}">${label}<b>${n}</b></button>`).join('');
    const body = list.length ? list.map(renderInboxCard).join('')
      : emptyState('inbox', f === 'pending' ? '没有待处理的审批' : '这里还没有记录', f === 'pending' ? '专家请求写盘、批量出图或对外发布时会出现在这里，并由你决定是否放行。' : '处理过的审批会保留在这里，方便回看当时的决定与说明。', `<button type="button" class="btn btn-primary" data-action="open-create" data-preset="character">${ic('plus')}<span>发起任务</span></button>`);

    return `<div class="screen screen-inbox">
      <div class="topbar">
        <button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button>
        <div class="topbar-title left"><h1>待办收件箱</h1><p>审批与决策记录</p></div>
        <span class="topbar-spacer"></span>
      </div>
      <div class="scroll-root">
        <div class="seg-control" role="tablist" aria-label="审批筛选">${seg}</div>
        <div class="inbox-list">${body}</div>
      </div>
    </div>`;
  }

  /* ---------- 运行会话 ---------- */
  const TOOL_ICONS = { comfy: 'image', write: 'file', model: 'sparkles', read: 'search', publish: 'external', export: 'download' };
  function stepIcon(step) {
    if (step.icon) return step.icon;
    const key = String(step.tool || '').split(' ')[0].toLowerCase();
    return TOOL_ICONS[key] || 'terminal';
  }

  function renderStep(run, step) {
    const isNew = !state.ui.animatedSteps.has(step.id);
    let styleAttr = '';
    if (isNew) {
      state.ui.animatedSteps.add(step.id);
      styleAttr = ` style="--enter-delay:${state.ui.newCount++ * 70}ms"`;
    }
    const idAttr = esc(step.id);
    const runAttr = esc(run.id);
    let nodeCls = '', nodeIcon = 'terminal', main = '';

    if (step.type === 'prompt') {
      nodeCls = 'prompt'; nodeIcon = 'user';
      main = `<div class="prompt-bubble${step.followup ? ' followup' : ''}">
        <div class="prompt-meta"><b>${esc(step.label || '任务指令 · LIN')}</b><span>${esc(step.at || '刚刚')}</span></div>
        <p class="prompt-text">${esc(step.text || '')}</p>
      </div>`;
    } else if (step.type === 'thinking') {
      const active = step.state === 'active';
      nodeCls = 'think'; nodeIcon = 'sparkles';
      const body = step.bodyHtml || (step.body ? `<p>${esc(step.body)}</p>` : '');
      const inner = body || (active ? '<span class="thinking-dots" aria-label="思考中"><i></i><i></i><i></i></span>' : '');
      main = `<button type="button" class="think-head" data-action="toggle-step" data-run="${runAttr}" data-step="${idAttr}" aria-expanded="${step.open ? 'true' : 'false'}">
          <span class="think-label"><b>${esc(step.title || '思考')}</b>${step.scope ? `<span class="scope">${esc(step.scope)}</span>` : ''}</span>
          <span class="step-meta">${active ? '<span class="spinner"></span><span>推理中</span>' : `<span>${esc(step.duration || '')}</span>`}${ic('chevron-down', 'chev')}</span>
        </button>
        <div class="think-body${step.open ? '' : ' is-collapsed'}">${inner}</div>`;
    } else if (step.type === 'tool') {
      const active = step.state === 'active';
      nodeCls = 'tool'; nodeIcon = stepIcon(step);
      const open = !!step.open;
      const summary = step.summaryHtml || esc(step.summary || '');
      main = `<div class="tool-card${open ? ' is-open' : ''}${active ? ' is-loading' : ''}">
        <button type="button" class="tool-head" data-action="toggle-step" data-run="${runAttr}" data-step="${idAttr}" aria-expanded="${open ? 'true' : 'false'}">
          <span class="tool-head-top"><span class="tool-name">${esc(step.tool || 'tool')}</span><span class="step-meta">${active ? '<span class="spinner"></span><span>运行中</span>' : `<span>${esc(step.meta || '')}</span>`}${ic('chevron-down', 'chev')}</span></span>
          <span class="tool-summary">${summary}</span>
        </button>
        ${step.body ? `<div class="tool-body${open ? '' : ' is-collapsed'}">${step.body}</div>` : ''}
      </div>`;
    } else if (step.type === 'approval') {
      const apr = state.approvals[step.approvalId];
      if (!apr) return '';
      nodeCls = 'approval'; nodeIcon = 'shield';
      if (apr.status === 'pending') {
        const paused = run.status === 'paused';
        const codeLines = (apr.paramJson ? String(apr.paramJson).split('\n') : apr.commands || []).map((l) => `<div class="cmd-line"><span class="sig">${apr.paramJson ? ' ' : '$'}</span><code>${esc(l)}</code></div>`).join('');
        main = `<div class="approval-card">
          <div class="approval-top"><span class="risk-pill">${ic('alert')}<span>${esc(apr.risk)}</span></span><span class="approval-time">${esc(apr.createdAt || '刚刚')}</span></div>
          <h3>${esc(apr.title)}</h3>
          <p class="approval-reason">${esc(apr.reason)}</p>
          <div class="cmd-block">${codeLines}</div>
          <div class="approval-policy">${ic('shield')}<span>${esc(apr.policy)}</span></div>
          ${paused
            ? `<div class="approval-paused"><span>运行已暂停，恢复后才能处理这次审批</span><button type="button" data-action="composer-main" data-id="${runAttr}">恢复运行</button></div>`
            : `<div class="approval-actions">
                <button type="button" class="btn btn-ghost danger" data-action="approval-reject" data-id="${esc(apr.id)}">${ic('x')}<span>拒绝</span></button>
                <button type="button" class="btn btn-secondary" data-action="approval-modify" data-id="${esc(apr.id)}">${ic('edit')}<span>修改指令</span></button>
                <button type="button" class="btn btn-primary" data-action="approval-approve" data-id="${esc(apr.id)}">${ic('check')}<span>${esc(apr.confirmLabel || '允许一次')}</span></button>
              </div>
              <button type="button" class="approval-more" data-action="open-approval-detail" data-id="${esc(apr.id)}">查看完整影响与授权范围${ic('chevron-right')}</button>`}
        </div>`;
      } else {
        const map = {
          approved: { icon: 'check-circle', label: '已允许一次' },
          rejected: { icon: 'stop', label: '已拒绝' },
          modified: { icon: 'edit', label: '已按修改执行' }
        };
        const r = map[apr.status] || map.approved;
        const modCls = apr.status === 'rejected' ? ' rejected' : apr.status === 'modified' ? ' modified' : '';
        main = `<div class="approval-card resolved${modCls}">
          <div class="resolved-head">${ic(r.icon)}<span>${apr.status === 'approved' ? '已允许一次 · ' + esc(apr.riskLabel) : r.label}</span><time>${esc(apr.resolvedAt || '刚刚')}</time></div>
          <h3>${esc(apr.title)}</h3>
          ${apr.note ? `<p class="resolved-note">${esc(apr.note)}</p>` : ''}
        </div>`;
      }
    } else if (step.type === 'summary') {
      const neutral = step.tone === 'neutral';
      nodeCls = 'summary' + (neutral ? ' neutral' : '');
      nodeIcon = neutral ? 'stop' : 'check';
      const metrics = (step.metrics || []).length ? `<div class="metric-row">${step.metrics.map((m) => `<span class="metric-pill">${ic(m.icon || 'check')}<span>${esc(m.text)}</span></span>`).join('')}</div>` : '';
      const arts = (step.artifacts || []).map((id) => K.findArtifact(id)).filter(Boolean);
      const artHtml = arts.length ? `<div class="summary-artifacts">${arts.map((a) => `<button type="button" class="artifact-link" data-action="open-artifact" data-id="${esc(a.id)}">${ic(typeIcon(a.type))}<span>${esc(a.title)}</span>${ic('chevron-right', 'tail')}</button>`).join('')}</div>` : '';
      main = `<div class="summary-card${neutral ? ' neutral' : ''}">
        <div class="summary-kicker">${ic(neutral ? 'stop' : 'check-circle')}<span>${esc(step.kicker || 'DELIVERED')}</span></div>
        <h3>${esc(step.title || '')}</h3>
        <p>${esc(step.desc || '')}</p>
        ${metrics}${artHtml}
      </div>`;
    }
    if (!main) return '';
    return `<div class="tl-item${isNew ? ' is-new' : ''}" data-step-id="${idAttr}"${styleAttr}>
      <div class="tl-rail"><span class="tl-node ${nodeCls}">${ic(nodeIcon)}</span></div>
      <div class="tl-main">${main}</div>
    </div>`;
  }

  function buildRun() {
    const run = state.runs[state.route.id];
    if (!run) {
      return `<div class="screen"><div class="topbar"><button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button><div class="topbar-title left"><h1>会话不存在</h1><p>返回任务列表继续</p></div></div><div class="scroll-root"><div class="empty-state"><span class="empty-icon">${ic('alert')}</span><h3>找不到这个会话</h3><p>它可能已被重置。返回任务列表重新选择。</p><button type="button" class="btn btn-primary" data-action="set-tab" data-tab="tasks">查看任务</button></div></div></div>`;
    }
    const agent = K.agentOf(run);
    const pending = K.pendingApprovalForRun(run.id);
    const done = Math.min(run.doneSteps, run.totalSteps);
    let rail = '';
    for (let i = 0; i < run.totalSteps; i++) {
      let c = '';
      if (i < done) c = 'done';
      else if ((run.status === 'running' || run.status === 'waiting_approval') && i === done) c = 'current';
      rail += `<i class="${c}"></i>`;
    }
    const paused = run.status === 'paused';
    const finished = run.status === 'completed' || run.status === 'stopped';
    const draft = state.drafts[run.id] || '';
    const placeholder = paused ? '恢复运行后可追加指令'
      : finished ? '追加要求，让专家继续处理…'
        : run.status === 'waiting_approval' ? '补充约束，批准生效后执行…' : '追加指令，不会打断当前步骤…';
    const quick = (!paused && run.quickReplies && run.quickReplies.length) ? `<div class="quick-replies">${run.quickReplies.map((q) => `<button type="button" class="quick-reply" data-action="quick-reply" data-id="${esc(run.id)}" data-text="${esc(q)}">${ic('sparkles')}<span>${esc(q)}</span></button>`).join('')}</div>` : '';
    const mainIcon = paused ? 'play' : finished ? 'folder' : 'pause';
    const mainLabel = paused ? '恢复运行' : finished ? '查看产物' : '暂停运行';

    return `<div class="screen screen-run route-enter">
      <div class="topbar">
        <button type="button" class="back-btn" data-action="go-back" aria-label="返回">${ic('chevron-left')}</button>
        <div class="run-title-wrap"><h1>${esc(run.title)}</h1><p><i></i><span>${esc(agent.name)} · ${esc(run.envLabel || run.env)}</span></p></div>
        <button type="button" class="icon-btn" data-action="open-runinfo" data-id="${esc(run.id)}" aria-label="会话信息">${ic('more')}</button>
      </div>
      <div class="run-status-strip">
        <div class="rss-top">${pill(run)}<span class="rss-steps">关键步骤 ${done}/${run.totalSteps}</span><span class="rss-elapsed">${ic('clock')}<span data-elapsed="${esc(run.id)}">${K.fmtDur(K.getElapsed(run))}</span></span></div>
        <div class="seg-rail" aria-hidden="true">${rail}</div>
      </div>
      <div class="scroll-root run-scroll">
        ${run.status === 'waiting_approval' && pending ? `<button type="button" class="jump-banner" data-action="jump-approval" data-id="${esc(pending.id)}">${ic('shield')}<span>有 1 项操作等待你的审批：${esc(pending.title)}</span>${ic('chevron-down')}</button>` : ''}
        <div class="time-divider">${esc(run.timeDivider || '今天 · 刚刚')}</div>
        <div class="timeline">${run.steps.map((s) => renderStep(run, s)).join('')}</div>
      </div>
      ${paused ? `<div class="paused-banner">${ic('pause')}<span>运行已暂停，现场与计时已保留</span><button type="button" data-action="composer-main" data-id="${esc(run.id)}">恢复运行</button></div>` : ''}
      <div class="composer-dock">
        ${quick}
        <div class="composer-row">
          <button type="button" class="composer-btn${paused ? ' is-play' : ''}" data-action="composer-main" data-id="${esc(run.id)}" aria-label="${mainLabel}">${ic(mainIcon)}</button>
          <form class="composer-form" data-form="composer" data-id="${esc(run.id)}">
            <input id="run-composer" data-input="run-composer" data-run-id="${esc(run.id)}" type="text" autocomplete="off" enterkeyhint="send" placeholder="${esc(placeholder)}" value="${esc(draft)}"${paused ? ' disabled' : ''}>
            <button type="submit" class="send-btn${draft.trim() ? ' is-ready' : ''}" aria-label="发送指令">${ic('arrow-up')}</button>
          </form>
        </div>
      </div>
    </div>`;
  }

  Object.assign(K, {
    presetOf, sumOf, presetResults,
    buildHome: buildHome, buildTasks: buildTasks, buildPresets: buildPresets, buildArtifacts: buildArtifacts, buildSettings: buildSettings,
    buildCreate: buildCreate, buildRun: buildRun, buildNotifications: buildNotifications, buildInbox: buildInbox,
    renderStep: renderStep
  });
})();
