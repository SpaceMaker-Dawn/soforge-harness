/* Soforge 移动端原型 — 底部面板（审批 / 修改指令 / 产物 / 专家详情 / 账号 / 暂停 / 策略 / 环境 / 关于 / 会话信息 / 工作区 / 重置） */
(function () {
  'use strict';

  const D = window.SoforgeData, C = window.SoforgeContent;
  const { esc, ic, codeView, ENVS, TIERS, FLOWS, TOOLS } = D;
  const K = window.Soforge, state = K.state;

  function shell(o) {
    const keep = o.keep ? ' style="animation:none"' : '';
    return `<div class="sheet-layer" role="dialog" aria-modal="true" aria-label="${esc(o.label || o.title)}">
      <div class="sheet-backdrop" data-action="close-sheet"${keep}></div>
      <div class="sheet${o.tall ? ' sheet-tall' : ''}"${keep}>
        <div class="sheet-grip"></div>
        <div class="sheet-head">
          <div class="sheet-head-left">
            <span class="sheet-icon${o.iconCls ? ' ' + o.iconCls : ''}"${o.iconType ? ` data-tone="${o.iconType}"` : ''}>${ic(o.icon || 'info')}</span>
            <div class="sheet-head-text">
              ${o.kicker ? `<div class="sheet-kicker">${esc(o.kicker)}</div>` : ''}
              <h2 class="sheet-title">${esc(o.title)}</h2>
            </div>
          </div>
          <button type="button" class="sheet-close" data-action="close-sheet" aria-label="关闭">${ic('x')}</button>
        </div>
        <div class="sheet-scroll">${o.body || ''}</div>
        <div class="sheet-footer">${o.footer || ''}</div>
      </div>
    </div>`;
  }
  function cmdBlock(cmds) {
    return `<div class="cmd-block">${(cmds || []).map((c) => `<div class="cmd-line"><span class="sig">$</span><code>${esc(c)}</code></div>`).join('')}</div>`;
  }
  function typeIcon(type) { return type === 'image' ? 'image' : type === 'data' ? 'data' : 'file'; }
  const toneOfType = (t) => (t === 'image' ? 'lime' : t === 'doc' ? 'sky' : 'amber');
  function toolNames(p) { return Object.keys(p.tools || {}).filter((t) => p.tools[t]).map((t) => TOOLS[t].name); }

  function approvalSheet(sheet, keep) {
    const apr = state.approvals[sheet.id];
    if (!apr || apr.status !== 'pending') return '';
    const run = state.runs[apr.runId];
    const agent = run ? K.agentOf(run) : K.presetOf(null);
    return shell({
      keep: keep, icon: apr.icon || 'shield', kicker: '需要审批 · ' + apr.risk, title: apr.title, label: '审批：' + apr.title,
      body: `<p class="sheet-lead">${esc(apr.reason)}</p>
        <div class="sheet-section"><div class="sheet-label">${ic('terminal')}将执行 ${apr.commands.length} 条命令</div>${cmdBlock(apr.commands)}</div>
        ${apr.paramJson ? `<div class="sheet-section"><div class="sheet-label">${ic('braces')}下发参数</div>${codeView(apr.paramJson, 1)}</div>` : ''}
        <div class="sheet-section"><div class="sheet-label">${ic('alert')}影响范围</div><ul class="impact-list">${apr.impacts.map((t) => `<li>${ic('check-circle')}<span>${esc(t)}</span></li>`).join('')}</ul></div>
        <div class="policy-note">${ic('shield')}<span>${esc(apr.policy)}。批准只对这一次操作生效，后续写盘与出图会再次请求确认。</span></div>
        <div class="sheet-section"><div class="sheet-label">${ic('pulse')}来自会话</div>${run ? `<button type="button" class="run-chip" data-action="open-run" data-id="${esc(run.id)}">${ic(agent.icon)}<span>${esc(agent.name)} · ${esc(run.title)}</span></button>` : ''}</div>`,
      footer: `<button type="button" class="btn btn-primary btn-block" data-action="approval-approve" data-id="${esc(apr.id)}">${ic('check')}<span>${esc(apr.confirmLabel || '允许一次')}</span></button>
        <div class="sheet-footer-row">
          <button type="button" class="btn btn-ghost danger" data-action="approval-reject" data-id="${esc(apr.id)}">${ic('x')}<span>拒绝</span></button>
          <button type="button" class="btn btn-secondary" data-action="approval-modify" data-id="${esc(apr.id)}">${ic('edit')}<span>修改指令</span></button>
        </div>`
    });
  }

  function modifySheet(sheet, keep) {
    const apr = state.approvals[sheet.id];
    if (!apr || apr.status !== 'pending') return '';
    return shell({
      keep: keep, icon: 'edit', iconCls: 'sky', kicker: '修改审批指令', title: '告诉专家怎么改', label: '修改审批指令',
      body: `<p class="sheet-lead">不用直接拒绝。用一句话写清你要的调整，专家会按你的说明继续执行可做的部分，被撤掉的步骤不会执行。</p>
        <textarea id="modify-input" class="sheet-textarea" data-input="modify-input" maxlength="160" placeholder="例如：只出三视图 3 张，细节图等我看完主图再说。">${esc(state.sheetDraft || '')}</textarea>
        <p class="sheet-help">修改只影响这一次操作，不会改变工作区的默认审批策略。</p>
        <div class="policy-note">${ic('shield')}<span>原操作：${esc(apr.title)}<br>${esc((apr.commands || []).join('  ·  '))}</span></div>`,
      footer: `<button type="button" class="btn btn-primary btn-block" data-action="confirm-modify" data-id="${esc(apr.id)}">${ic('check')}<span>按修改执行</span></button>
        <button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">取消</button>`
    });
  }

  function artifactSheet(sheet, keep) {
    const a = K.findArtifact(sheet.id);
    if (!a) return '';
    const run = state.runs[a.runId];
    const agent = K.presetOf(a.agent);
    const kindLabel = { gallery: '成图组', doc: '文档', table: '表格', diff: '改写差异', code: '结构化数据' }[a.previewKind] || '文件';
    return shell({
      keep: keep, tall: true, icon: typeIcon(a.type), iconType: toneOfType(a.type),
      kicker: kindLabel + ' · ' + a.filename, title: a.title, label: '产物：' + a.title,
      body: `<div class="artifact-info">
          <span class="artifact-type-badge type-${a.type === 'image' ? 'image' : a.type}-badge">${esc(a.typeLabel)}</span>
          <span class="meta">${esc(a.size)} · ${esc(a.meta)}</span>
          ${run ? `<button type="button" class="run-chip" data-action="open-run" data-id="${esc(run.id)}">${ic(agent.icon)}<span>${esc(run.title)}</span></button>` : ''}
        </div>
        <div class="artifact-preview">${C.previewHead(a.filename, `${a.meta} · ${a.size}`)}${a.previewHtml || ''}</div>
        ${a.type === 'image' ? `<p class="sheet-help">${ic('info')} 原型内是占位画面，导出的 JSON 是这一组图的出图清单（提示词、比例、序号）。</p>` : ''}`,
      footer: `<div class="sheet-footer-row">
          <button type="button" class="btn btn-secondary" data-action="copy-artifact-path" data-id="${esc(a.id)}">${ic('copy')}<span>复制路径</span></button>
          <button type="button" class="btn btn-primary" data-action="export-artifact" data-id="${esc(a.id)}">${ic('download')}<span>导出文件</span></button>
        </div>`
    });
  }

  function presetSheet(sheet, keep) {
    const p = K.presetOf(sheet.id);
    const tier = TIERS[p.tier] || TIERS.ask;
    const flow = FLOWS[p.flow] || FLOWS.write;
    const row = (k, v) => `<div class="info-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
    return shell({
      keep: keep, tall: true, icon: p.icon, iconType: p.tone, kicker: '预设专家 · ' + p.topic, title: p.name, label: '预设专家：' + p.name,
      body: `<p class="sheet-lead">${esc(p.tagline)}</p>
        <div class="sheet-section"><div class="sheet-label">${ic('sparkles')}能力</div>
          <span class="preset-caps in-sheet">${p.caps.map((c) => `<i>${esc(c)}</i>`).join('')}</span>
        </div>
        <div class="info-table">
          ${row('分组', (D.PRESET_GROUPS.find((g) => g.id === p.group) || {}).name || p.group)}
          ${row('流程模板', flow.label)}
          ${row('默认产出', p.output)}
          ${row('出图比例', p.ratio)}
          ${row('默认档位', tier.label + ' · ' + tier.desc)}
          ${row('工具授权', toolNames(p).join(' / ') || '仅模型推理')}
        </div>
        <div class="sheet-section"><div class="sheet-label">${ic('flask')}可以这样开场</div>
          <div class="goal-suggestions">${p.suggestions.map((s) => `<button type="button" class="suggestion-chip" data-action="preset-suggestion" data-id="${esc(p.id)}" data-text="${esc(s)}">${ic('sparkles')}<span>${esc(s)}</span></button>`).join('')}</div>
        </div>
        <div class="policy-note">${ic('shield')}<span>提示词与写盘路径都在会话时间线里可见；${p.tools && p.tools.image ? '批量出图与外部发布会先请求审批。' : '这位专家不产出图片，交付物是稿件与表格。'}</span></div>`,
      footer: `<button type="button" class="btn btn-primary btn-block" data-action="create-from-preset" data-id="${esc(p.id)}">${ic('plus')}<span>用这位发起任务</span></button>
        <button type="button" class="btn btn-secondary btn-block" data-action="open-presets">继续浏览专家库</button>`
    });
  }

  function accountSheet(keep) {
    const ws = K.currentWorkspace();
    const row = (k, v) => `<div class="info-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
    return shell({
      keep: keep, icon: 'medal', iconCls: 'lime', kicker: 'ACCOUNT', title: 'Lin · 个人版', label: '账号与会员',
      body: `<p class="sheet-lead">真实产品有登录门与会员套餐；本原型只做入口示意，额度与席位均为本地模拟值。</p>
        <div class="sheet-section"><div class="sheet-label">${ic('bolt')}今日出图额度</div>
          <div class="progress-track"><div class="progress-fill" style="width:43%"></div></div>
          <div class="progress-meta"><span>26 / 60 张</span><span>批量任务需审批</span></div>
        </div>
        <div class="info-table">
          ${row('账号', 'lin@soforge.dev')}
          ${row('套餐', '个人版 · 可邀请成员')}
          ${row('当前工作区', ws.name)}
          ${row('成员与席位', '4 位成员 · 2 个空闲席位')}
          ${row('预设专家', D.PRESETS.length + ' 位内置')}
        </div>
        <div class="policy-note">${ic('info')}<span>升级、计费与席位管理在桌面端「设置中心」完成，移动端只保留入口。</span></div>`,
      footer: `<button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">完成</button>`
    });
  }

  function pauseSheet(sheet, keep) {
    const run = state.runs[sheet.id];
    if (!run) return '';
    return shell({
      keep: keep, icon: 'pause', iconCls: 'sky', kicker: 'PAUSE RUN', title: '暂停这次运行？', label: '暂停运行',
      body: `<p class="sheet-lead">暂停后会保留当前时间线、计时与队列位置。你可以随时从会话底部恢复，已生成的产物不会丢失。</p>
        <div class="policy-note">${ic('shield')}<span>等待审批的操作会保持待处理，不会自动执行；暂停期间专家也不会继续提交采样任务或写盘。</span></div>`,
      footer: `<button type="button" class="btn btn-primary btn-block" data-action="confirm-pause" data-id="${esc(run.id)}">${ic('pause')}<span>确认暂停</span></button>
        <button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">继续运行</button>`
    });
  }

  function policySheet(keep) {
    const sel = state.settings.defaultApproval;
    const opt = (value, icon, title, sub) => `<button type="button" class="sheet-option${sel === value ? ' is-selected' : ''}" data-action="select-policy" data-policy="${value}" aria-pressed="${sel === value}">
      <span class="option-icon">${ic(icon)}</span>
      <span class="sheet-option-main"><span class="sheet-option-title">${title}</span><span class="sheet-option-sub">${sub}</span></span>
      <span class="radio-dot">${ic('check')}</span>
    </button>`;
    return shell({
      keep: keep, icon: 'sliders', iconCls: 'neutral', kicker: 'WORKSPACE POLICY', title: '默认审批策略', label: '默认审批策略',
      body: `<p class="sheet-lead">决定新建任务时默认的确认方式。它只影响之后的默认值，不会改变已经在运行或等待审批的会话。</p>
        <div class="sheet-options">
          ${opt('write', 'shield', '写盘前必须审批', '覆盖章节、批量出图、外部发布前都会先停下等你确认。')}
          ${opt('auto', 'bolt', '自动执行（谨慎）', '低风险写入自动完成并记审计；额度与发布类操作仍会拦下。')}
        </div>
        <div class="policy-note">${ic('info')}<span>自动执行适用于受信任的工作区；删除章节与对外发布不会被自动放行。</span></div>`,
      footer: `<button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">完成</button>`
    });
  }

  function envSheet(keep) {
    const test = state.ui.envTest;
    const endHtml = (env) => {
      if (test && test.id === env.id) {
        if (test.status === 'testing') return `<span class="step-meta"><span class="spinner"></span><span>连接中</span></span>`;
        if (test.status === 'ok') return `<span class="status-pill" data-tone="done">${ic('check')}<span>正常</span></span>`;
        if (test.status === 'limited') return `<span class="status-pill" data-tone="amber">${ic('shield')}<span>受限</span></span>`;
      }
      if (env.status === 'online') return `<span class="status-pill" data-tone="done">${ic('check')}<span>${esc(env.statusLabel)}</span></span>`;
      return `<span class="status-pill" data-tone="amber">${ic('shield')}<span>${esc(env.statusLabel)}</span></span>`;
    };
    return shell({
      keep: keep, icon: 'server', iconCls: 'sky', kicker: 'ENVIRONMENTS', title: '运行环境', label: '运行环境',
      body: `<p class="sheet-lead">点击任意环境即可测试连通性与鉴权。发布通道处于受限模式，只允许已授权类目写入草稿箱。</p>
        <div class="sheet-options">
          ${ENVS.map((env) => `<button type="button" class="sheet-option" data-action="test-env" data-env-id="${esc(env.id)}">
            <span class="option-icon">${ic(env.icon)}</span>
            <span class="sheet-option-main"><span class="sheet-option-title mono-title">${esc(env.name)}</span><span class="sheet-option-sub">${esc(env.desc)}</span></span>
            <span class="sheet-option-end">${endHtml(env)}</span>
          </button>`).join('')}
        </div>
        <div class="policy-note">${ic('shield')}<span>测试只检查连通性与鉴权，不会提交采样任务，也不会写入任何文件。</span></div>`,
      footer: `<button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">完成</button>`
    });
  }

  function aboutSheet(keep) {
    const row = (k, v) => `<div class="info-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
    return shell({
      keep: keep, icon: 'mark', iconCls: 'lime', kicker: 'ABOUT soforge', title: 'Soforge — 预设 Agent 专家', label: '关于 Soforge',
      body: `<p class="sheet-lead">Soforge 把 15 位垂类预设专家装进一个手机工作台：发起任务、观察每一步出图与写盘、在覆盖与发布前审批，并把产物留成可直接复用的文件。</p>
        <div class="info-table">
          ${row('版本', 'v0.9.4 · prototype')}
          ${row('视口', '390 × 844 · 移动端')}
          ${row('字体', 'Space Grotesk / Noto Sans SC / JetBrains Mono')}
          ${row('主题', 'Dark / Light · 本地记忆')}
          ${row('数据', '本地模拟 · 零网络请求')}
        </div>
        <div class="policy-note">${ic('info')}<span>这是一个高保真交互原型：运行、审批与通知都在前端计时器里模拟，刷新即回到初始数据。</span></div>`,
      footer: `<button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">关闭</button>`
    });
  }

  function runinfoSheet(sheet, keep) {
    const run = state.runs[sheet.id];
    if (!run) return '';
    const agent = K.agentOf(run);
    const status = K.runStatusMeta(run);
    const tier = TIERS[run.tier || agent.tier] || TIERS.ask;
    const first = (run.artifacts || []).map((id) => K.findArtifact(id)).find(Boolean);
    const row = (k, v) => `<div class="info-row"><span>${esc(k)}</span><span>${esc(v)}</span></div>`;
    const flow = FLOWS[run.flow || agent.flow] || FLOWS.write;
    return shell({
      keep: keep, icon: agent.icon, iconType: agent.tone, kicker: 'SESSION · ' + K.shortOf(run).toUpperCase(), title: run.title, label: '会话信息：' + run.title,
      body: `<div class="info-table">
          ${row('会话 ID', run.id)}
          ${row('预设专家', agent.name + ' · ' + agent.topic)}
          ${row('流程模板', flow.label)}
          ${row('运行环境', run.envLabel || run.env || 'workspace')}
          ${row('审批策略', run.approvalMode === 'auto' ? '自动执行（谨慎）' : '写盘前审批')}
          ${row('授权档位', tier.label)}
          ${row('状态', status.label)}
          ${row('已用时长', K.fmtDur(K.getElapsed(run)))}
          ${row('产物', `${(run.artifacts || []).length} 个文件`)}
          ${row('创建时间', run.createdAtLabel || '刚刚')}
        </div>
        <div class="policy-note">${ic('shield')}<span>${run.approvalMode === 'auto' ? '该会话采用自动执行模式，写盘与出图已记录到审计日志，发布类操作仍会拦下。' : '该会话在覆盖章节、批量出图与对外发布前都会暂停并请求一次确认。'}</span></div>`,
      footer: `<div class="sheet-footer-row">
          <button type="button" class="btn btn-secondary" data-action="copy-run-id" data-id="${esc(run.id)}">${ic('copy')}<span>复制会话 ID</span></button>
          ${first ? `<button type="button" class="btn btn-primary" data-action="open-artifact" data-id="${esc(first.id)}">${ic(typeIcon(first.type))}<span>查看产物</span></button>` : `<button type="button" class="btn btn-secondary" data-action="close-sheet"><span>完成</span></button>`}
        </div>`
    });
  }

  function workspaceSheet(keep) {
    const cur = state.settings.workspace;
    const pool = K.workspacePool();
    return shell({
      keep: keep, icon: 'briefcase', iconCls: 'neutral', kicker: 'WORKSPACES', title: '切换工作空间', label: '切换工作空间',
      body: `<p class="sheet-lead">${K.endLabel()}的 ${pool.length} 个工作空间。工作空间决定共享成员、默认审批策略与可写的目录范围；换端用顶栏的 PC / 手机 开关。切换只影响当前演示视图。</p>
        <div class="sheet-options">
          ${pool.map((w) => `<button type="button" class="sheet-option${cur === w.id ? ' is-selected' : ''}" data-action="select-workspace" data-id="${esc(w.id)}" aria-pressed="${cur === w.id}">
            <span class="option-icon">${ic(w.icon)}</span>
            <span class="sheet-option-main"><span class="sheet-option-title">${esc(w.name)}</span><span class="sheet-option-sub">${esc(w.desc)}</span></span>
            <span class="radio-dot">${ic('check')}</span>
          </button>`).join('')}
        </div>`,
      footer: `<button type="button" class="btn btn-secondary btn-block" data-action="close-sheet">完成</button>`
    });
  }

  function resetSheet(keep) {
    return shell({
      keep: keep, icon: 'alert', iconCls: 'neutral', kicker: 'RESET DEMO', title: '重置演示数据？', label: '重置演示数据',
      body: `<p class="sheet-lead">将清除你在本次原型中创建的任务、审批决定、已读通知与主题偏好，并恢复为初始演示数据。</p>
        <div class="policy-note warn">${ic('alert')}<span>重置后页面会重新加载，此操作无法撤销。</span></div>`,
      footer: `<div class="sheet-footer-row">
          <button type="button" class="btn btn-secondary" data-action="close-sheet">取消</button>
          <button type="button" class="btn btn-danger" data-action="confirm-reset">${ic('refresh')}<span>确认重置</span></button>
        </div>`
    });
  }

  function buildSheet(sheet, keep) {
    switch (sheet.type) {
      case 'approval': return approvalSheet(sheet, keep);
      case 'modify': return modifySheet(sheet, keep);
      case 'artifact': return artifactSheet(sheet, keep);
      case 'preset': return presetSheet(sheet, keep);
      case 'account': return accountSheet(keep);
      case 'pause': return pauseSheet(sheet, keep);
      case 'policy': return policySheet(keep);
      case 'env': return envSheet(keep);
      case 'about': return aboutSheet(keep);
      case 'runinfo': return runinfoSheet(sheet, keep);
      case 'workspace': return workspaceSheet(keep);
      case 'reset': return resetSheet(keep);
      default: return '';
    }
  }

  K.buildSheet = buildSheet;
})();
