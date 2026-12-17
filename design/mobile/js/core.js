/* Soforge prototype — state, utilities, render shell, navigation, sheets, theme */
(function () {
  'use strict';

  const D = window.SoforgeData, C = window.SoforgeContent, R = window.SoforgeRuns;
  const { esc, ic, kb, codeView, diffHtml, diffText, diffCount, galleryHtml, PRESET_BY_ID, PRESETS, TOOLS, ENVS, WORKSPACES } = D;
  const STORAGE_KEY = 'soforge-mobile-prefs';

  function loadPrefs() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) { return {}; } }
  const prefs = loadPrefs();
  const copy = (o) => JSON.parse(JSON.stringify(o));

  const state = {
    route: { name: 'home' },
    history: [],
    runs: copy(R.RUNS_INIT),
    runOrder: R.RUN_ORDER_INIT.slice(),
    approvals: copy(R.APPROVALS_INIT),
    approvalHandlers: {},
    artifacts: C.ARTIFACTS_INIT.map((a) => Object.assign({}, a)),
    notifications: C.NOTIFICATIONS_INIT.map((n) => Object.assign({}, n, { action: Object.assign({}, n.action) })),
    settings: {
      theme: prefs.theme === 'light' ? 'light' : 'dark',
      motion: prefs.motion === 'reduced' ? 'reduced' : 'normal',
      defaultApproval: 'write',
      notify: true,
      quotaAlert: true,
      workspace: 'dawn-forge',
      end: prefs.end === 'pc' ? 'pc' : 'mobile'
    },
    taskFilter: 'all',
    artifactFilter: 'all',
    inboxFilter: 'pending',
    presetGroup: 'all',
    presetQuery: '',
    sheet: null,
    sheetDraft: '',
    toast: null,
    drafts: {},
    createDraft: null,
    ui: { animatedSteps: new Set(), newCount: 0, createError: false, envTest: null, seq: 0 }
  };

  /* 端偏好从 localStorage 回读，工作区不持久化：若默认工作区不属于该端候选池，落到该端首枚 */
  if (!workspacePool().some((w) => w.id === state.settings.workspace)) state.settings.workspace = workspacePool()[0].id;

  function pad(n) { return String(n).padStart(2, '0'); }
  function fmtDur(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }
  function getElapsed(run) {
    return run.elapsed + (run.timerStartedAt ? (Date.now() - run.timerStartedAt) / 1000 : 0);
  }
  function startElapsed(run) { if (!run.timerStartedAt) run.timerStartedAt = Date.now(); }
  function stopElapsed(run) {
    if (run.timerStartedAt) { run.elapsed += Math.floor((Date.now() - run.timerStartedAt) / 1000); run.timerStartedAt = null; }
  }
  function pendingApprovals() { return Object.values(state.approvals).filter((a) => a.status === 'pending'); }
  function pendingApprovalForRun(runId) { return pendingApprovals().find((a) => a.runId === runId) || null; }
  function unreadCount() { return state.notifications.filter((n) => !n.read).length; }
  function isRunDone(run) { return run.status === 'completed' && run.outcome !== 'stopped'; }
  function stats() {
    const runs = state.runOrder.map((id) => state.runs[id]).filter(Boolean);
    return {
      running: runs.filter((r) => r.status === 'running').length,
      pending: pendingApprovals().length,
      done: runs.filter(isRunDone).length,
      total: runs.length
    };
  }
  function findArtifact(id) { return state.artifacts.find((a) => a.id === id) || null; }
  function agentOf(run) { return PRESET_BY_ID[run.agent] || PRESETS[0]; }
  function shortOf(run) {
    const s = String(run.id || '').replace(/[^a-z0-9]/gi, '');
    return s.slice(-4) || 'run1';
  }
  function runStatusMeta(run) {
    if (run.status === 'running') return { label: '运行中', tone: 'lime', icon: 'pulse' };
    if (run.status === 'waiting_approval') return { label: '待审批', tone: 'amber', icon: 'shield' };
    if (run.status === 'paused') return { label: '已暂停', tone: 'neutral', icon: 'pause' };
    if (run.status === 'stopped' || run.outcome === 'stopped') return { label: '已停止', tone: 'neutral', icon: 'stop' };
    return { label: '已完成', tone: 'done', icon: 'check' };
  }
  function currentEnd() { return state.settings.end === 'pc' ? 'pc' : 'mobile'; }
  function endLabel(end) { return (end || currentEnd()) === 'pc' ? 'PC 端' : '手机端'; }
  function workspacePool(end) {
    const e = end || currentEnd();
    const pool = WORKSPACES.filter((w) => (w.end || 'mobile') === e);
    return pool.length ? pool : WORKSPACES.slice(0, 1);
  }
  function currentWorkspace() { const pool = workspacePool(); return pool.find((w) => w.id === state.settings.workspace) || pool[0]; }
  function toast(text, iconName) {
    state.toast = { text: text, icon: iconName || 'check' };
    renderToast();
    if (toast._timer) clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { state.toast = null; renderToast(); }, 2400);
  }
  function renderToast() {
    const root = document.getElementById('toast-root');
    if (!root) return;
    root.innerHTML = state.toast ? `<div class="toast" role="status">${ic(state.toast.icon)}<span>${esc(state.toast.text)}</span></div>` : '';
  }
  function addNotification(n) {
    const item = Object.assign({ id: 'n-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100), time: '刚刚', read: false }, n);
    state.notifications.unshift(item);
    return item;
  }
  function markNotifForApprovalRead(aprId) {
    state.notifications.forEach((n) => { if (n.action && n.action.type === 'approval' && n.action.id === aprId) n.read = true; });
  }
  function markAllRead() { state.notifications.forEach((n) => { n.read = true; }); }

  /* ---------- 运行产物工厂（按流程模板产出 图 / 文档 / 数据） ---------- */
  function framesOf(p) {
    const ratio = String(p.ratio || '1/1').replace(':', '/');
    const base = { tone: p.tone, icon: p.icon, ratio };
    const tag = p.short || p.name;
    return [
      Object.assign({}, base, { label: tag + ' · 主图', sub: '已定稿' }),
      Object.assign({}, base, { label: tag + ' · 正面', sub: '三视图' }),
      Object.assign({}, base, { label: tag + ' · 侧面', sub: '三视图' }),
      Object.assign({}, base, { label: tag + ' · 局部', sub: '细节强化' })
    ];
  }
  function docArt(run, p, o) {
    const short = shortOf(run);
    return {
      id: 'art-' + short + '-' + o.key, type: 'doc', typeLabel: '文档', filename: o.filename, title: o.title,
      runId: run.id, agent: p.id, meta: o.meta, size: kb(o.md), time: '刚刚',
      previewKind: 'doc', previewHtml: C.docPreview(o.title, o.head, o.paras), content: o.md,
      mime: 'text/markdown', path: `runs/${short}/artifacts/${o.filename}`
    };
  }
  const ART_BUILDERS = {
    gallery: (run, p) => {
      const short = shortOf(run);
      const items = framesOf(p);
      return {
        id: 'art-' + short + '-gallery', type: 'image', typeLabel: '图', filename: short + '-frames.set.json',
        title: p.name + ' · 成图组', runId: run.id, agent: p.id,
        meta: `${items.length} 帧 · ${p.ratio || '1/1'} · ComfyUI 采样`, size: '1.3 KB', time: '刚刚',
        previewKind: 'gallery', previewHtml: galleryHtml(items),
        content: JSON.stringify({ set: p.name + ' · 成图组', ratio: p.ratio, frames: items.map((f) => f.label), note: '原型内为占位画面，导出的是出图清单而非位图。' }, null, 2),
        mime: 'application/json', path: `runs/${short}/artifacts/frames.set.json`
      };
    },
    'setting-card': (run, p) => docArt(run, p, {
      key: 'card', filename: `${p.short || 'preset'}-${shortOf(run)}.md`, title: p.name + ' · 设定卡',
      meta: 'Markdown · 4 节 · 待确认',
      head: ['本次运行归纳', '待确认', p.name],
      paras: [
        { t: (p.tagline || '').replace(/[。.]$/, '') + '。以下条目由本轮上下文归纳，未写回设定库前不影响既有人物卡。' },
        { h: '口径' }, { t: `出图比例 ${p.ratio || '按预设'}；默认档位 ${p.tier}；可调用工具 ${(p.output || []).length} 类。` },
        { callout: ['建议', '先确认主图与正向提示词，再批量出图；批量任务会走额度审批。'] },
        { foot: ['4 节', '本轮生成', '未写盘'] }
      ],
      md: ['# ' + p.name + ' · 设定卡', '', (p.tagline || ''), '', '## 口径', '', `出图比例 ${p.ratio || '按预设'}；默认档位 ${p.tier}。`, '', '> 建议：先确认主图，再批量出图。', '', '---', '本轮生成 · 未写盘'].join('\n')
    }),
    quota: (run, p) => {
      const short = shortOf(run);
      return {
        id: 'art-' + short + '-quota', type: 'data', typeLabel: '数据', filename: 'quota-' + short + '.json',
        title: '出图额度用量', runId: run.id, agent: p.id, meta: 'JSON · 今日 26 / 60', size: kb(C.QUOTA_JSON), time: '刚刚',
        previewKind: 'code', previewHtml: codeView(C.QUOTA_JSON, 1), content: C.QUOTA_JSON, mime: 'application/json',
        path: `runs/${short}/artifacts/quota.json`
      };
    },
    chapter: (run, p) => docArt(run, p, {
      key: 'chapter', filename: 'ch-draft-' + shortOf(run) + '.md', title: (run.title || '章节') + ' · 草稿',
      meta: 'Markdown · 2,140 字 · 未写盘',
      head: ['本轮续写', '沿用既有视角', p.name],
      paras: [
        { t: '雨是从铜牌递过来那一刻开始下的。' },
        { t: '沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾。' },
        { h: '本章伏笔' }, { t: '半枚铜牌 · 七点的船 · 二楼熄灯' },
        { foot: ['2,140 字', '3 处伏笔', '待写盘'] }
      ],
      md: C.CH3_MD
    }),
    diff: (run, p) => {
      const short = shortOf(run);
      const st = diffCount(D.DIFF_CH3);
      const text = diffText(D.DIFF_CH3);
      return {
        id: 'art-' + short + '-diff', type: 'doc', typeLabel: '文档', filename: 'ch-ending.patch',
        title: '结尾段改写 · 待写盘', runId: run.id, agent: p.id, meta: `Diff · +${st.add} −${st.del}`, size: kb(text), time: '刚刚',
        previewKind: 'diff', previewHtml: diffHtml(D.DIFF_CH3), content: text, mime: 'text/x-diff',
        path: 'chapters/ch03-雨夜来客.md'
      };
    },
    table: (run, p) => {
      const short = shortOf(run);
      const rows = C.SB_TABLE_ROWS;
      return {
        id: 'art-' + short + '-table', type: 'data', typeLabel: '数据', filename: 'shotlist-' + short + '.json',
        title: '分镜表 · ' + rows.length + ' 镜', runId: run.id, agent: p.id, meta: `表格 · ${rows.length} 行 · 6 列`, size: kb(JSON.stringify(rows)), time: '刚刚',
        previewKind: 'table', previewHtml: C.tablePreview(['镜', '画面', '景别 / 机位', '镜头', '拍摄理由', '时长'], rows, '本轮产出'),
        content: JSON.stringify(rows.map((r) => ({ shot: r[0], frame: r[1], shotSize: r[2], lens: r[3], reason: r[4], duration: r[5] })), null, 2),
        mime: 'application/json', path: `runs/${short}/artifacts/shotlist.json`
      };
    },
    material: (run, p) => {
      const short = shortOf(run);
      const rows = C.MATERIAL_ROWS;
      return {
        id: 'art-' + short + '-material', type: 'data', typeLabel: '数据', filename: 'materials-' + short + '.csv',
        title: '素材清单 · 缺主图统计', runId: run.id, agent: p.id, meta: `表格 · ${rows.length} 行 · 待补 2 项`, size: kb('1'), time: '刚刚',
        previewKind: 'table', previewHtml: C.tablePreview(['SKU', '商品', '素材', '尺寸', '状态', '主力智能体'], rows, '按类目排序'),
        content: ['sku,goods,material,size,status,agent'].concat(rows.map((r) => r.join(','))).join('\n'),
        mime: 'text/csv', path: `runs/${short}/artifacts/materials.csv`
      };
    },
    brief: (run, p) => docArt(run, p, {
      key: 'brief', filename: 'run-log-' + shortOf(run) + '.md', title: (run.title || '运行') + ' · 运行简报',
      meta: 'Markdown · 3 条结论 · 已留档',
      head: ['2026.12.17 · 周四', p.name, '自动生成'],
      paras: [
        { t: run.goal || run.title },
        { h: '执行摘要' },
        { t: '工作流已按工作区策略完成，写入与外部操作均记录到审计日志，可按原参数复跑。' },
        { callout: ['运行说明', '下一次可沿用同一预设与权限配置；改口径请在发起任务的第 ④ 步调整。'] },
        { foot: ['3 条结论', '已留档', '可复用'] }
      ],
      md: ['# ' + (run.title || '运行'), '', '2026.12.17 · 周四 · 自动生成', '', '任务目标：' + (run.goal || run.title), '', '## 执行摘要', '', '1. 工作流已按工作区策略完成。', '2. 写入与外部操作均记录到审计日志。', '3. 结果已归档，可按同一预设复跑。', '', '> 运行说明：下一次沿用同一权限配置。', '', '---', '3 条结论 · 已留档'].join('\n')
    })
  };
  function createRunArtifacts(run) {
    if (run._artifactsDone) return run.artifacts || [];
    run._artifactsDone = true;
    const p = agentOf(run);
    const flow = D.FLOWS[run.flow || p.flow] || D.FLOWS.write;
    const ids = [];
    (flow.artifacts || []).forEach((token) => {
      const build = ART_BUILDERS[token];
      if (!build) return;
      const art = build(run, p);
      if (!art || state.artifacts.some((a) => a.id === art.id)) return;
      state.artifacts.unshift(art);
      ids.push(art.id);
    });
    run.artifacts = ids;
    return ids;
  }

  function buildScreen() {
    switch (state.route.name) {
      case 'tasks': return K.buildTasks();
      case 'artifacts': return K.buildArtifacts();
      case 'settings': return K.buildSettings();
      case 'create': return K.buildCreate();
      case 'run': return K.buildRun();
      case 'notifications': return K.buildNotifications();
      case 'inbox': return K.buildInbox();
      case 'presets': return K.buildPresets();
      default: return K.buildHome();
    }
  }

  function render(opts) {
    opts = opts || {};
    const app = document.getElementById('app'), viewport = document.getElementById('viewport');
    if (!app || !viewport) return;
    const active = document.activeElement;
    const focusId = active && active.id && app.contains(active) && active.closest('#viewport') ? active.id : null;
    let selStart = null, selEnd = null;
    if (focusId && typeof active.selectionStart === 'number') { selStart = active.selectionStart; selEnd = active.selectionEnd; }
    const prevRoot = viewport.querySelector('.scroll-root');
    const prevScroll = prevRoot ? prevRoot.scrollTop : 0;
    const wasNear = prevRoot ? (prevRoot.scrollHeight - prevRoot.scrollTop - prevRoot.clientHeight < 130) : true;
    state.ui.newCount = 0;
    viewport.innerHTML = buildScreen();
    app.dataset.route = state.route.name;
    const root = viewport.querySelector('.scroll-root');
    if (root) {
      if (opts.scroll === 'top' || opts.routeChanged) root.scrollTop = 0;
      else if (opts.scroll === 'bottom') root.scrollTop = root.scrollHeight;
      else if (typeof opts.scroll === 'number') root.scrollTop = opts.scroll;
      else if (opts.followNearBottom && wasNear) root.scrollTop = root.scrollHeight;
      else root.scrollTop = prevScroll;
    }
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) {
        try {
          el.focus({ preventScroll: true });
          if (selStart != null && typeof el.setSelectionRange === 'function') el.setSelectionRange(selStart, selEnd);
        } catch (e) { /* ignore */ }
      }
    }
    updateStageThemeBtn();
    if (state.route.name === 'run' && state.route.focus) {
      const sid = state.route.focus;
      delete state.route.focus;
      requestAnimationFrame(() => scrollToStep(sid));
    }
  }
  function refresh(opts) { render(opts || {}); }

  function scrollToStep(stepId, flash) {
    const el = document.querySelector(`#viewport [data-step-id="${stepId}"]`);
    const root = document.querySelector('#viewport .scroll-root');
    if (!el || !root) return false;
    const er = el.getBoundingClientRect(), rr = root.getBoundingClientRect();
    root.scrollTop += (er.top - rr.top) - Math.max(16, (root.clientHeight - er.height) / 2);
    if (flash !== false) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1000); }
    return true;
  }
  function scrollToApproval(aprId) {
    const apr = state.approvals[aprId];
    if (!apr) return;
    if (!scrollToStep(apr.stepId)) refresh({ scroll: 'bottom' });
  }

  function navigate(name, params) {
    if (state.sheet) closeSheet();
    const cur = { name: state.route.name };
    if (state.route.id !== undefined) cur.id = state.route.id;
    state.history.push(cur);
    state.route = Object.assign({ name: name }, params || {});
    render({ routeChanged: true, scroll: 'top' });
  }
  function setTab(name) {
    if (state.sheet) closeSheet();
    state.history = [];
    state.route = { name: name };
    render({ routeChanged: true, scroll: 'top' });
  }
  function goBack() {
    if (state.sheet) { closeSheet(); return; }
    const prev = state.history.pop();
    if (prev) { state.route = prev; render({ routeChanged: true, scroll: 'top' }); }
    else setTab('home');
  }

  function openSheet(sheet) {
    state.sheet = sheet;
    if (sheet.type === 'modify') {
      const apr = state.approvals[sheet.id];
      state.sheetDraft = apr ? apr.modifyDefault : '';
    }
    if (sheet.type === 'env') state.ui.envTest = null;
    renderSheet();
  }
  function closeSheet() {
    state.sheet = null; state.sheetDraft = ''; state.ui.envTest = null;
    renderSheet();
  }
  function renderSheet(opts) {
    opts = opts || {};
    const root = document.getElementById('sheet-root'), app = document.getElementById('app');
    if (!root || !app) return;
    if (!state.sheet) { root.innerHTML = ''; app.classList.remove('has-sheet'); return; }
    const prevSc = root.querySelector('.sheet-scroll');
    const prevScroll = prevSc ? prevSc.scrollTop : 0;
    root.innerHTML = K.buildSheet(state.sheet, !!opts.keep);
    app.classList.add('has-sheet');
    const sc = root.querySelector('.sheet-scroll');
    if (sc) {
      if (opts.scroll === 'bottom') sc.scrollTop = sc.scrollHeight;
      else if (opts.keep) sc.scrollTop = prevScroll;
    }
  }
  function openApproval(id) {
    const apr = state.approvals[id];
    if (!apr) return;
    if (apr.status === 'pending') { openSheet({ type: 'approval', id: id }); return; }
    if (state.route.name === 'run' && state.route.id === apr.runId) { closeSheet(); scrollToStep(apr.stepId); }
    else { closeSheet(); navigate('run', { id: apr.runId, focus: apr.stepId }); }
  }
  function openArtifact(id) { if (findArtifact(id)) openSheet({ type: 'artifact', id: id }); }
  function openRun(id) {
    if (!state.runs[id]) return;
    if (state.route.name === 'run' && state.route.id === id) { if (state.sheet) closeSheet(); return; }
    closeSheet();
    navigate('run', { id: id });
  }
  function openNotification(id) {
    const n = state.notifications.find((x) => x.id === id);
    if (!n) return;
    n.read = true;
    const act = n.action || {};
    if (act.type === 'approval') { refresh(); openApproval(act.id); }
    else if (act.type === 'run') { closeSheet(); navigate('run', { id: act.id }); }
    else if (act.type === 'env') { closeSheet(); setTab('settings'); openSheet({ type: 'env', focus: act.id }); }
    else refresh();
  }

  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme: state.settings.theme, motion: state.settings.motion, end: currentEnd() })); } catch (e) { /* ignore */ }
  }
  function updateStageThemeBtn() {
    const btn = document.getElementById('stage-theme-btn');
    if (!btn) return;
    const light = state.settings.theme === 'light';
    btn.innerHTML = `${ic(light ? 'moon' : 'sun')}<span>${light ? '切换深色主题' : '切换浅色主题'}</span>`;
  }
  function applyTheme() {
    document.documentElement.dataset.theme = state.settings.theme;
    document.documentElement.dataset.motion = state.settings.motion;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.settings.theme === 'light' ? '#f1f3ea' : '#080b09');
    savePrefs();
    updateStageThemeBtn();
  }
  function setTheme(theme) {
    if (theme !== 'dark' && theme !== 'light') return;
    if (state.settings.theme === theme) return;
    state.settings.theme = theme;
    applyTheme();
    if (state.route.name === 'settings') refresh();
  }
  function toggleTheme() {
    setTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
  }
  function resetDemo() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    location.reload();
  }

  function copyText(text, okMsg) {
    const done = () => toast(okMsg || '已复制', 'copy');
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (e) { return false; }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => { if (fallback()) done(); else toast('复制失败，请手动选择', 'alert'); });
    } else if (fallback()) done(); else toast('复制失败，请手动选择', 'alert');
  }
  function exportArtifact(id) {
    const a = findArtifact(id);
    if (!a) return;
    try {
      const blob = new Blob([a.content || ''], { type: (a.mime || 'text/plain') + ';charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = a.filename;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已开始导出 ' + a.filename, 'download');
    } catch (e) { toast('导出失败，请重试', 'alert'); }
  }
  function testEnv(envId) {
    const env = ENVS.find((e) => e.id === envId);
    if (!env) return;
    if (state.ui.envTest && state.ui.envTest.status === 'testing') return;
    state.ui.envTest = { id: envId, status: 'testing' };
    renderSheet({ keep: true });
    setTimeout(() => {
      const ok = env.status === 'online';
      state.ui.envTest = { id: envId, status: ok ? 'ok' : 'limited' };
      if (state.sheet && state.sheet.type === 'env') renderSheet({ keep: true });
      if (ok) toast(env.name + ' 连接正常 · ' + (env.id === 'comfy' ? '24ms · 队列空闲' : '11ms · 模型可用'), 'check');
      else toast(env.name + ' 受限：仅允许已授权类目推送', 'alert');
    }, 650);
  }

  const K = window.Soforge = {
    state: state, prefs: prefs, STORAGE_KEY: STORAGE_KEY,
    fmtDur, getElapsed, startElapsed, stopElapsed, pendingApprovals, pendingApprovalForRun, unreadCount, isRunDone, stats,
    findArtifact, agentOf, shortOf, runStatusMeta, currentWorkspace, currentEnd, endLabel, workspacePool, toast, renderToast, addNotification, markNotifForApprovalRead, markAllRead,
    createRunArtifacts,
    render, refresh, scrollToStep, scrollToApproval, navigate, setTab, goBack,
    openSheet, closeSheet, renderSheet, openApproval, openArtifact, openRun, openNotification,
    savePrefs, updateStageThemeBtn, applyTheme, setTheme, toggleTheme, resetDemo, copyText, exportArtifact, testEnv
  };
})();
