/* Soforge 移动端原型 — 运行队列、审批流转（出图 / 写盘 / 发布） */
(function () {
  'use strict';

  const D = window.SoforgeData;
  const { termHtml, codeView } = D;
  const K = window.Soforge;
  const state = K.state;

  function onRunChanged(runId) {
    const r = state.route;
    if (r.name === 'run') {
      if (r.id === runId) K.refresh({ followNearBottom: true });
      return;
    }
    if (r.name === 'create') return;
    K.refresh();
  }

  function enqueue(runId, delay, fn) {
    const run = state.runs[runId];
    if (!run) return;
    run.queue = run.queue || [];
    run.queue.push({ delay: delay, fn: fn });
    pump(runId);
  }
  function prependQueue(runId, delay, fn) {
    const run = state.runs[runId];
    if (!run) return;
    run.queue = run.queue || [];
    if (run._timer) { clearTimeout(run._timer); run._timer = null; }
    run.queue.unshift({ delay: delay, fn: fn });
    pump(runId);
  }
  function pump(runId) {
    const run = state.runs[runId];
    if (!run) return;
    run.queue = run.queue || [];
    if (run.status !== 'running' || run._timer || !run.queue.length) return;
    const item = run.queue[0];
    run._timer = setTimeout(() => {
      run._timer = null;
      if (state.runs[runId] !== run || run.status !== 'running') return;
      const idx = run.queue.indexOf(item);
      if (idx >= 0) run.queue.splice(idx, 1);
      try { item.fn(); } catch (err) { console.error(err); }
      pump(runId);
    }, item.delay);
  }

  function nextStepId(run) {
    run.seq = (run.seq || 0) + 1;
    return run.id + '-s' + run.seq;
  }
  function addStep(run, step) {
    if (!step.id) step.id = nextStepId(run);
    run.steps.push(step);
    return step;
  }
  function addPromptStep(run, text, followup) {
    return addStep(run, { type: 'prompt', at: '现在', label: followup ? '追加指令 · LIN' : '任务指令 · LIN', text: text, followup: !!followup });
  }

  function completeRun(run, outcome) {
    run.status = outcome === 'stopped' ? 'stopped' : 'completed';
    run.outcome = outcome;
    K.stopElapsed(run);
  }

  function beginResolution(aprId, status, note) {
    const apr = state.approvals[aprId];
    const run = state.runs[apr.runId];
    apr.status = status;
    apr.resolvedAt = '刚刚';
    if (note) apr.note = note;
    K.markNotifForApprovalRead(aprId);
    if (run.status === 'paused') { run.status = 'running'; run.pausedFrom = null; K.startElapsed(run); }
    else if (!run.timerStartedAt) K.startElapsed(run);
    return { apr: apr, run: run };
  }

  /* ---------- 通用收尾 ---------- */
  function ensureArtifacts(run) {
    if (!(run.artifacts || []).length) K.createRunArtifacts(run);
    return (run.artifacts || []).slice();
  }
  function finishRun(run, cfg) {
    run.doneSteps = run.totalSteps;
    completeRun(run, cfg.outcome || 'done');
    if (cfg.ticker) run.ticker = cfg.ticker;
    addStep(run, {
      type: 'summary', tone: cfg.neutral ? 'neutral' : 'success', kicker: cfg.kicker || 'DELIVERED',
      title: cfg.title, desc: cfg.desc, metrics: cfg.metrics || [], artifacts: ensureArtifacts(run)
    });
    if (cfg.quickReplies) run.quickReplies = cfg.quickReplies;
    if (run.notify !== false && cfg.notifyBody !== null) {
      K.addNotification({
        kind: cfg.neutral ? 'system' : 'done', title: (cfg.notifyTitle || '任务完成：') + run.title,
        body: cfg.notifyBody || ('「' + run.title + '」已完成并交付产物。'), action: { type: 'run', id: run.id }
      });
    }
    onRunChanged(run.id);
  }

  /* ---------- 审批放行后的分支（cfg 决定工具链文案） ---------- */
  function approveFlow(aprId, cfg) {
    const res = beginResolution(aprId, 'approved');
    const run = res.run;
    run.status = 'running';
    let s1 = null, s2 = null;

    enqueue(run.id, 420, function () {
      s1 = addStep(run, { type: 'tool', tool: cfg.step1.tool, summary: cfg.step1.start, state: 'active', open: false, body: cfg.step1.json ? codeView(cfg.step1.json, 1) : termHtml(cfg.step1.lines) });
      run.ticker = cfg.step1.ticker;
      onRunChanged(run.id);
    });
    enqueue(run.id, 1500, function () {
      if (s1) { s1.state = 'done'; s1.meta = cfg.step1.meta; s1.summary = cfg.step1.done; }
      run.doneSteps = Math.min(run.totalSteps, Math.max(run.doneSteps, 1) + 1);
      if (cfg.step2) {
        s2 = addStep(run, { type: 'tool', tool: cfg.step2.tool, summary: cfg.step2.start, state: 'active', open: false, body: termHtml(cfg.step2.lines) });
        run.ticker = cfg.step2.ticker;
      } else if (cfg.tickerMid) run.ticker = cfg.tickerMid;
      onRunChanged(run.id);
    });
    if (cfg.step2) {
      enqueue(run.id, 1200, function () {
        if (s2) { s2.state = 'done'; s2.meta = cfg.step2.meta; s2.summary = cfg.step2.done; }
        run.doneSteps = Math.min(run.totalSteps, run.doneSteps + 1);
        if (cfg.tickerMid) run.ticker = cfg.tickerMid;
        onRunChanged(run.id);
      });
    }
    enqueue(run.id, cfg.finalDelay || 900, function () { finishRun(run, cfg); });
  }

  function rejectFlow(aprId, cfg) {
    const res = beginResolution(aprId, 'rejected');
    const run = res.run;
    const rj = cfg.reject || {};
    run.ticker = rj.ticker || '<span class="prompt">■</span><span class="cmd">已停止 · 现场保留</span>';
    finishRun(run, {
      outcome: 'stopped', neutral: true, ticker: run.ticker, kicker: rj.kicker || 'STOPPED',
      title: rj.title || '已按你的决定停下', desc: rj.desc || '没有执行这一步，已生成的产物与现场都保留着。',
      metrics: rj.metrics || [{ icon: 'shield', text: '未执行' }, { icon: 'folder', text: run.envLabel || '工作区' }],
      quickReplies: rj.quickReplies || ['调整目标后重试', '查看已有产物'],
      notifyTitle: '已停止：', notifyBody: '「' + run.title + '」按你的决定停止在审批前，未执行该操作。'
    });
  }

  function modifyFlow(aprId, note, cfg) {
    const res = beginResolution(aprId, 'modified', note);
    const run = res.run;
    const mv = cfg.modify || {};
    run.status = 'running';
    addPromptStep(run, '按你的修改执行：' + note, true);
    onRunChanged(run.id);
    let step = null;
    enqueue(run.id, 520, function () {
      step = addStep(run, { type: 'tool', tool: mv.tool || cfg.step1.tool, summary: mv.start || ('按说明调整：' + note), state: 'active', open: false, body: termHtml(mv.lines || [['dim', '$ ' + ((cfg.step1.command || '') || 'soforge run')], ['ok', '✓ 已按修改说明调整执行范围']]) });
      run.ticker = mv.ticker || cfg.step1.ticker;
      onRunChanged(run.id);
    });
    enqueue(run.id, 1250, function () {
      if (step) { step.state = 'done'; step.meta = mv.meta || '0.8s'; step.summary = mv.done || '已按修改执行'; }
      run.doneSteps = Math.min(run.totalSteps, run.doneSteps + 1);
      finishRun(run, {
        outcome: 'modified', ticker: mv.tickerDone || cfg.tickerMid || run.ticker, kicker: mv.kicker || 'MODIFIED',
        title: mv.title || '已按修改完成', desc: '按照你的说明：' + note + '。' + (mv.desc || cfg.desc || '被撤掉的步骤没有执行。'),
        metrics: mv.metrics || cfg.metrics || [], quickReplies: mv.quickReplies || ['查看产物', '继续原计划'],
        notifyBody: '「' + run.title + '」已按你的修改说明完成。'
      });
    });
  }

  function registerApproval(aprId, cfg) {
    state.approvalHandlers[aprId] = {
      approve: function () { approveFlow(aprId, cfg); },
      modify: function (note) { modifyFlow(aprId, note, cfg); },
      reject: function () { rejectFlow(aprId, cfg); }
    };
  }

  function createApproval(run, data) {
    const id = 'apr-' + K.shortOf(run) + '-' + (++state.ui.seq);
    const apr = {
      id: id, runId: run.id, stepId: nextStepId(run), status: 'pending', resolvedAt: '', note: '',
      risk: data.risk, riskLabel: data.riskLabel, icon: data.icon, title: data.title, reason: data.reason,
      commands: data.commands || [], paramJson: data.paramJson || '', confirmLabel: data.confirmLabel || '允许一次',
      modifyDefault: data.modifyDefault || '', impacts: data.impacts || [],
      policy: data.policy || '写盘与外部发布前必须确认 · 来自工作区策略', createdAt: '刚刚'
    };
    state.approvals[id] = apr;
    addStep(run, { id: apr.stepId, type: 'approval', approvalId: id });
    run.status = 'waiting_approval';
    if (data.ticker) run.ticker = data.ticker;
    K.addNotification({
      kind: 'approval', title: '需要你审批：' + data.title,
      body: '「' + run.title + '」' + (data.notifyBody || '等待你的确认。'),
      action: { type: 'approval', id: id }
    });
    return apr;
  }

  /* ---------- 三枚种子审批的放行分支 ---------- */
  const SEED_CFG = {
    'apr-quota': {
      kicker: 'DELIVERED · 出图', title: '12 张成图已入库',
      desc: '按同一组提示词完成 12 张采样，主图与三视图已写入素材目录，额度用量同步更新到 quota-1217.json。',
      metrics: [{ icon: 'image', text: '12 张 · 3:4' }, { icon: 'bolt', text: '额度 26 → 38 / 60' }, { icon: 'clock', text: '采样 2.4s/张' }],
      quickReplies: ['挑 3 张做细节图', '把主图设成默认版本'],
      notifyBody: '「沈砚定妆与三视图」批量出图完成，12 张已入库。',
      step1: {
        tool: 'comfy · 批量出图', command: 'comfy queue --workflow soforge_visual_xl --batch 12',
        start: '提交 12 个采样任务', meta: '28.8s', done: '12 / 12 张采样完成',
        ticker: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="cmd">采样 6/12…</span>',
        lines: [
          ['dim', '$ comfy queue --workflow soforge_visual_xl --batch 12 --ratio 3:4'],
          ['', '  25% |###          | step 12/48  eta 00:11'],
          ['', '  71% |#######7     | step 34/48  eta 00:04'],
          ['acc', ' 100% |##############| step 48/48'],
          ['ok', '✓ 12 images saved → assets/characters/沈砚/batch-01']
        ]
      },
      step2: {
        tool: 'write · 素材清单', start: '写入 frames.set.json', meta: '0.4s', done: 'frames.set.json · 16 帧登记',
        ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">登记素材清单…</span>',
        lines: [['dim', '$ write assets/characters/沈砚/frames.set.json'], ['ok', '✓ 16 帧已登记 · 主图 1 / 三视图 3 / 细节图 12']]
      },
      tickerMid: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="ok">✓ 12 saved</span>',
      modify: {
        tool: 'comfy · 批量出图', start: '按说明缩减为 3 张三视图', done: '3 / 3 张采样完成', meta: '7.2s',
        lines: [['dim', '$ comfy queue --workflow soforge_visual_xl --batch 3 --view turnaround'], ['ok', '✓ 3 张三视图完成 · 细节图任务已取消']],
        ticker: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="cmd">采样 3 张…</span>',
        tickerDone: '<span class="prompt">&gt;</span><span class="mid">comfy</span><span class="ok">✓ 3 saved</span>',
        title: '已按修改出 3 张三视图', desc: '细节图的 9 个任务没有提交，额度按实际用量 3 张计。',
        metrics: [{ icon: 'image', text: '3 张三视图' }, { icon: 'bolt', text: '额度 26 → 29 / 60' }, { icon: 'x', text: '细节图未提交' }],
        quickReplies: ['看完主图再补细节图', '把三视图设为定稿']
      },
      reject: {
        kicker: 'STOPPED · 出图', title: '已停在批量出图前',
        desc: '没有提交这 12 个采样任务，额度保持不变。主图与设定卡已生成，可以随时换个口径重试。',
        metrics: [{ icon: 'shield', text: '未消耗额度' }, { icon: 'image', text: '主图 2 张已保留' }],
        quickReplies: ['改成先出 3 张', '换个提示词再来一次']
      }
    },
    'apr-overwrite': {
      kicker: 'DELIVERED · 写盘', title: '结尾段已覆盖写盘',
      desc: '第 3 章结尾段 14 行已按新镜序改写，旧段落备份到 archive/，人物卡里的本章引用同步更新。',
      metrics: [{ icon: 'file', text: 'ch03 · 14 行' }, { icon: 'branch', text: 'archive 已备份' }, { icon: 'clock', text: '写盘 0.3s' }],
      quickReplies: ['回滚到旧结尾', '按新镜序再改前两段'],
      notifyBody: '「第 2 集分镜与镜头口径」已按批准写盘，旧稿已备份。',
      step1: {
        tool: 'write · 章节', command: 'write chapters/ch03-雨夜来客.md --section ending',
        start: '覆盖结尾段 14 行', meta: '0.3s', done: '结尾段已写入 · 2,072 字',
        ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">写盘中…</span>',
        lines: [['dim', '$ write chapters/ch03-雨夜来客.md --section ending --backup archive/'], ['', '  diff: +9 −5 lines'], ['ok', '✓ 已写入 · 旧段落备份 archive/ch03-2026-12-17.md']]
      },
      step2: {
        tool: 'write · 人物卡', start: '同步沈砚卡的本章引用', meta: '0.2s', done: 'settings/characters/沈砚.md · 1 处更新',
        ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">更新人物卡…</span>',
        lines: [['dim', '$ write settings/characters/沈砚.md --ref ch03'], ['ok', '✓ 引用已更新 · 章节编号未改']]
      },
      tickerMid: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="ok">✓ 2 files</span>',
      modify: {
        tool: 'write · 备选稿', start: '另存备选稿，不动正文', done: 'ch03-雨夜来客.alt.md 已写入', meta: '0.3s',
        lines: [['dim', '$ write chapters/ch03-雨夜来客.alt.md'], ['ok', '✓ 正文未改动 · 备选稿另存成功']],
        ticker: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="cmd">另存备选稿…</span>',
        tickerDone: '<span class="prompt">&gt;</span><span class="mid">write</span><span class="ok">✓ alt saved</span>',
        title: '已另存为备选稿', desc: '第 3 章正文一个字没动，新结尾另存为 alt 稿等你比对。',
        metrics: [{ icon: 'file', text: '备选稿 1 份' }, { icon: 'shield', text: '正文未覆盖' }],
        quickReplies: ['把备选稿和正文并排看差异', '确认后再覆盖正文']
      },
      reject: {
        kicker: 'STOPPED · 写盘', title: '已停在写盘前',
        desc: '没有覆盖第 3 章结尾段。分镜表与提示词稿已生成，正文保持原样。',
        metrics: [{ icon: 'shield', text: '正文未改动' }, { icon: 'file', text: '分镜表已保留' }],
        quickReplies: ['只改分镜不改正文', '看看差异再决定']
      }
    },
    'apr-publish': {
      kicker: 'DELIVERED · 发布', title: '8 张配图已进草稿箱',
      desc: '配图与文案留白位按 800×800 / 750×1000 两档推送至店铺草稿箱，未直接上架，推送记录已写入审计日志。',
      metrics: [{ icon: 'external', text: '8 个素材条目' }, { icon: 'shield', text: '仅草稿箱' }, { icon: 'clock', text: '推送 1.2s' }],
      quickReplies: ['再推 3 张场景图', '把这套口径用到下一个 SKU'],
      notifyBody: '「保温杯详情页配图」已推送到店铺草稿箱，待商家二次确认。',
      step1: {
        tool: 'publish · 草稿箱', command: 'publish push --shop shancha --sku SKU-1102 --set detail-8',
        start: '推送 8 个素材条目', meta: '1.2s', done: '8 / 8 已写入草稿箱',
        ticker: '<span class="prompt">&gt;</span><span class="mid">publish</span><span class="cmd">推送中…</span>',
        lines: [['dim', '$ publish push --shop shancha --sku SKU-1102 --set detail-8 --draft-only'], ['', '  uploading 5 / 8…'], ['acc', '→ 草稿箱可见 · 未上架'], ['ok', '✓ 8 assets pushed · audit log written']]
      },
      tickerMid: '<span class="prompt">&gt;</span><span class="mid">publish</span><span class="ok">✓ draft-only</span>',
      modify: {
        tool: 'publish · 草稿箱', start: '按说明只推 3 张白底主图', done: '3 / 3 已写入草稿箱', meta: '0.6s',
        lines: [['dim', '$ publish push --shop shancha --sku SKU-1102 --set lead-3 --draft-only'], ['ok', '✓ 场景图保留在本地 · 未上传']],
        ticker: '<span class="prompt">&gt;</span><span class="mid">publish</span><span class="cmd">推送 3 张…</span>',
        tickerDone: '<span class="prompt">&gt;</span><span class="mid">publish</span><span class="ok">✓ 3 pushed</span>',
        title: '已按修改推送 3 张', desc: '只推送了 3 张白底主图，5 张场景图留在工作区等你确认。',
        metrics: [{ icon: 'external', text: '3 个条目' }, { icon: 'shield', text: '场景图未上传' }],
        quickReplies: ['看完数据再推场景图', '把这套口径用到下一个 SKU']
      },
      reject: {
        kicker: 'STOPPED · 发布', title: '已停在发布前',
        desc: '没有向店铺草稿箱写入任何素材。配图与文案位已校验完成，随时可以再推。',
        metrics: [{ icon: 'shield', text: '未对外发布' }, { icon: 'image', text: '8 张配图已保留' }],
        quickReplies: ['改尺寸后重新推送', '先只推主图']
      }
    }
  };

  function registerSeedHandlers() {
    Object.keys(SEED_CFG).forEach(function (id) { if (state.approvals[id]) registerApproval(id, SEED_CFG[id]); });
  }

  window.SoforgeFlows = {
    onRunChanged, enqueue, prependQueue, pump, nextStepId, addStep, addPromptStep, completeRun, beginResolution,
    finishRun, ensureArtifacts, approveFlow, rejectFlow, modifyFlow, registerApproval, createApproval, registerSeedHandlers
  };
})();
