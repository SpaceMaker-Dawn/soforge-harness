/* Soforge 移动端原型 — 三条流程模拟、追加指令、运行控制、发起任务、演示与启动 */
(function () {
  'use strict';

  const D = window.SoforgeData;
  const { esc, termHtml, listHtml, comfyLines, PRESET_BY_ID, PRESETS, TOOLS, DRAFT_PRESETS, FLOWS } = D;
  const K = window.Soforge, F = window.SoforgeFlows;
  const state = K.state;

  function changed(run) { F.onRunChanged(run.id); }
  function tk(mid, txt) { return '<span class="prompt">&gt;</span><span class="mid">' + mid + '</span><span class="cmd">' + esc(txt) + '</span>'; }
  function tkOk(mid, txt) { return '<span class="prompt">&gt;</span><span class="mid">' + mid + '</span><span class="ok">✓ ' + esc(txt) + '</span>'; }

  /* ---------- 出图链（视觉设定 / 商业素材 / 原画分镜画面） ---------- */
  function simulateImageRun(run, d) {
    d = d || {};
    const approval = d.approval || run.approvalMode || 'write';
    const p = K.presetOf(run.agent);
    const short = K.shortOf(run);
    const wf = 'soforge_' + (p.group === 'commerce' ? 'commerce' : 'visual') + '_xl';
    const ratio = p.ratio || '3:4';

    const thinkA = F.addStep(run, { type: 'thinking', title: '分析需求', scope: '主体 × 构图 × 风格 × 光线', state: 'active', open: true, bodyHtml: '' });
    run.ticker = tk('model', '分析创作意图…');
    changed(run);

    F.enqueue(run.id, 850, function () {
      thinkA.state = 'done'; thinkA.duration = '1.4s'; thinkA.open = false;
      thinkA.bodyHtml = '先判定画面主体与投放对象，把原话里的意图保留进<b>正向提示词</b>，再列反向提示词与成图说明。<b>确认后才回填 ComfyUI 起图</b>，不会把原话逐字塞进正向框。';
      const card = F.addStep(run, {
        type: 'tool', tool: 'model · 建议卡', summary: '正向 3 组 / 反向 1 组 / 总结 1 条', state: 'active', open: true,
        body: listHtml([
          { idx: 'P+', text: '角色立绘 · 概念设计光影 · 纯色背景', loc: 'POSITIVE' },
          { idx: 'P+', text: p.topic + ' · ' + ratio + ' 构图 · 主视觉居中', loc: 'POSITIVE' },
          { idx: 'P+', text: '三视图（正 / 侧 / 背）同批派生', loc: 'POSITIVE' },
          { idx: 'P−', text: '文字, 水印, 多余手指, 低密度背景', loc: 'NEGATIVE' },
          { idx: 'Σ', text: '先出主图 2 张，定稿后再批量', loc: 'SUMMARY' }
        ])
      });
      run.ticker = tk('model', '生成建议卡…');
      changed(run);

      F.enqueue(run.id, 900, function () {
        card.state = 'done'; card.meta = '2.1s'; card.summary = '建议卡已给出 · 按默认口径起图';
        run.doneSteps = Math.max(run.doneSteps, 1);
        const lead = F.addStep(run, {
          type: 'tool', tool: 'comfy · 主图', summary: 'comfy 出图·主图 2/2 张', state: 'active', open: false,
          body: termHtml(comfyLines(wf, short + '-lead.png', 2))
        });
        run.ticker = tk('comfy', '主图采样 step 6/48…');
        changed(run);

        F.enqueue(run.id, 1100, function () {
          lead.state = 'done'; lead.meta = '4.8s'; lead.summary = 'comfy 出图·主图 2/2 张 · ' + ratio;
          run.doneSteps = Math.max(run.doneSteps, 2);
          run.ticker = tkOk('comfy', '主图 2 张已入库');
          changed(run);

          F.enqueue(run.id, 500, function () {
            if (approval === 'auto') { autoImageFinish(run, wf, ratio, short); return; }
            const apr = F.createApproval(run, {
              risk: 'MEDIUM · 额度消耗', riskLabel: '额度消耗', icon: 'bolt',
              title: '批量出图 12 张（三视图 + 细节图）',
              reason: '主图已定稿。下一步按同一组提示词提交 12 个采样任务，约占今日出图额度 40%，失败重试同样计入额度。',
              commands: ['comfy queue --workflow ' + wf + ' --batch 12 --ratio ' + ratio],
              paramJson: JSON.stringify({ workflow: wf, batch: 12, steps: 48, cfg: 6.5, ratio: ratio, negative: '文字, 水印, 多余手指' }, null, 2),
              confirmLabel: '允许出图', modifyDefault: '先出三视图 3 张，细节图等我看完再说。',
              impacts: ['向本机 ComfyUI 提交 12 个采样任务', '消耗出图额度并写入用量记录', '产物写入素材目录，不影响已归档设定卡'],
              notifyBody: '主图已定稿，批量出图 12 张等你确认。',
              ticker: tk('comfy', '等待审批 · 额度消耗')
            });
            F.registerApproval(apr.id, imageCfg(wf, ratio, short));
            run.quickReplies = ['先只出三视图', '换个光线再来一组'];
            changed(run);
          });
        });
      });
    });
  }

  function imageCfg(wf, ratio, short) {
    return {
      kicker: 'DELIVERED · 出图', title: '批量出图已完成',
      desc: '12 张采样全部入库，主图 + 三视图 + 细节图已登记到 ' + short + '-frames.set.json，额度用量同步更新。',
      metrics: [{ icon: 'image', text: '12 张 · ' + ratio }, { icon: 'bolt', text: '额度 +12 / 60' }, { icon: 'clock', text: '耗时 ' + '≈29s' }],
      quickReplies: ['挑 3 张做细节图', '把主图设成默认版本'],
      step1: {
        tool: 'comfy · 批量出图', start: '提交 12 个采样任务', meta: '28.8s', done: '12 / 12 张采样完成',
        ticker: tk('comfy', '采样 6/12…'), json: JSON.stringify({ workflow: wf, batch: 12, steps: 48, ratio: ratio, seed: 'fixed:771204' }, null, 2)
      },
      step2: {
        tool: 'write · 素材清单', start: '登记 frames.set.json', meta: '0.4s', done: 'frames.set.json · 14 帧登记',
        ticker: tk('write', '登记素材清单…'),
        lines: [['dim', '$ write assets/' + short + '/frames.set.json'], ['ok', '✓ 主图 1 / 三视图 3 / 细节图 10 已登记']]
      },
      tickerMid: tkOk('comfy', '12 saved'),
      finalDelay: 900,
      modify: {
        tool: 'comfy · 批量出图', start: '按说明缩减为 3 张三视图', done: '3 / 3 张采样完成', meta: '7.2s',
        lines: [['dim', '$ comfy queue --workflow ' + wf + ' --batch 3 --view turnaround'], ['ok', '✓ 3 张三视图完成 · 细节图任务未提交']],
        ticker: tk('comfy', '采样 3 张…'), tickerDone: tkOk('comfy', '3 saved'),
        title: '已按修改出 3 张', desc: '细节图的批量任务没有提交，额度按实际用量计。',
        metrics: [{ icon: 'image', text: '3 张三视图' }, { icon: 'bolt', text: '额度 +3 / 60' }, { icon: 'x', text: '细节图未提交' }],
        quickReplies: ['看完主图再补细节图', '把三视图设为定稿']
      },
      reject: {
        kicker: 'STOPPED · 出图', title: '已停在批量出图前',
        desc: '没有提交这 12 个采样任务，额度保持不变。主图已生成，可以随时换个口径重试。',
        metrics: [{ icon: 'shield', text: '未消耗额度' }, { icon: 'image', text: '主图 2 张已保留' }],
        quickReplies: ['改成先出 3 张', '换个提示词再来一次']
      }
    };
  }

  function autoImageFinish(run, wf, ratio, short) {
    const batch = F.addStep(run, {
      type: 'tool', tool: 'comfy · 小批量', summary: '自动执行 · 仅出 4 张', state: 'active', open: false,
      body: termHtml(comfyLines(wf, short + '-set.png', 4))
    });
    run.ticker = tk('comfy', '自动执行 · 4 张…');
    changed(run);
    F.enqueue(run.id, 1200, function () {
      batch.state = 'done'; batch.meta = '9.6s'; batch.summary = 'comfy 出图·4/4 张 · ' + ratio;
      F.ensureArtifacts(run);
      F.finishRun(run, {
        ticker: tkOk('comfy', '4 saved · auto'), kicker: 'AUTO · 出图', title: '已按自动执行出 4 张',
        desc: '自动执行（谨慎）只放行了 4 张的小批量；超过阈值的批量出图与外部发布仍会停下来等你确认。每一步已写入审计日志。',
        metrics: [{ icon: 'image', text: '4 张 · ' + ratio }, { icon: 'shield', text: '批量任务未提交' }, { icon: 'clock', text: '耗时 ' + K.fmtDur(K.getElapsed(run)) }],
        quickReplies: ['按这套口径再出 8 张', '把其中两张设为定稿']
      });
    });
  }

  /* ---------- 写作链（内容统筹类专家） ---------- */
  function simulateWriteRun(run, d) {
    d = d || {};
    const approval = d.approval || run.approvalMode || 'write';
    const p = K.presetOf(run.agent);
    const short = K.shortOf(run);

    const thinkA = F.addStep(run, { type: 'thinking', title: '读取上下文', scope: '已发布章节 × 设定基线', state: 'active', open: true, bodyHtml: '' });
    run.ticker = tk('read', '读取章节与设定…');
    changed(run);

    F.enqueue(run.id, 800, function () {
      thinkA.state = 'done'; thinkA.duration = '1.1s'; thinkA.open = false;
      thinkA.bodyHtml = '先读取已发布章节与设定基线，确认视角、时态与人物口吻，再列出本章必须回收的伏笔与不能改动的既成事实。';
      const induct = F.addStep(run, {
        type: 'tool', tool: 'model · 设定归纳', summary: 'model·人物与伏笔归纳 12 条', state: 'active', open: false,
        body: listHtml([
          { idx: '01', text: '沈砚：走私船调度，说话短句、报口令', loc: '人物卡' },
          { idx: '02', text: '半枚铜牌 · 编号被磨掉一半', loc: '标识物' },
          { idx: '03', text: '七点的船 · 第 2 章埋下未回收', loc: '伏笔' },
          { idx: '04', text: '二楼熄灯 · 结尾须与第 4 章接上', loc: '约束' }
        ])
      });
      run.ticker = tk('model', '归纳设定与伏笔…');
      changed(run);

      F.enqueue(run.id, 950, function () {
        induct.state = 'done'; induct.meta = '2.6s'; induct.summary = '归纳 12 条 · 4 条硬约束';
        run.doneSteps = Math.max(run.doneSteps, 1);
        const write = F.addStep(run, {
          type: 'tool', tool: 'write · 章节', summary: 'write·第 3 章 2,140 字', state: 'active', open: false,
          body: termHtml([['dim', '$ write chapters/ch03-雨夜来客.md --draft'], ['', '  续写 1,284 字…'], ['', '  回收伏笔 2 / 3'], ['acc', '  视角一致 · 时态一致'], ['ok', '✓ 草稿已生成 · 未写盘']])
        });
        run.ticker = tk('write', '第 3 章 2,140 字…');
        changed(run);

        F.enqueue(run.id, 1100, function () {
          write.state = 'done'; write.meta = '6.4s'; write.summary = 'write·第 3 章 2,140 字 · 草稿';
          run.doneSteps = Math.max(run.doneSteps, 2);
          F.addStep(run, {
            type: 'tool', tool: 'read · 一致性', summary: '对照设定基线自检 · 0 处冲突', state: 'done', meta: '0.9s', open: false,
            body: termHtml([['dim', '$ check --against settings/characters'], ['ok', '✓ 人物口吻一致 · 未使用禁用称谓']])
          });
          run.ticker = tkOk('check', '一致性通过');
          F.ensureArtifacts(run);
          changed(run);

          F.enqueue(run.id, 500, function () {
            if (approval === 'auto') { autoWriteFinish(run, short); return; }
            const apr = F.createApproval(run, {
              risk: 'MEDIUM · 覆盖写入', riskLabel: '覆盖写入', icon: 'file',
              title: '覆盖第 3 章结尾段',
              reason: '新写法与现有结尾不同。写盘会覆盖既有段落，旧版本先备份到 archive/，但章节编号与已发布记录不变。',
              commands: ['write chapters/ch03-雨夜来客.md --section ending --backup archive/'],
              paramJson: JSON.stringify({ target: 'chapters/ch03-雨夜来客.md', section: '结尾段', lines: '48-61', backup: 'archive/ch03-2026-12-17.md' }, null, 2),
              confirmLabel: '允许写盘', modifyDefault: '另存为备选稿，不要覆盖正文。',
              impacts: ['覆盖结尾段共 14 行正文', '旧段落备份到 archive/ 目录', p.name.indexOf('分镜') >= 0 ? '同步更新分镜表的镜序引用' : '同步更新人物卡中的本章引用'],
              notifyBody: '第 3 章结尾段已备好，覆盖写盘等你确认。',
              ticker: tk('write', '等待审批 · 覆盖写入')
            });
            F.registerApproval(apr.id, writeCfg(short, p));
            run.quickReplies = ['只改最后三段', '先给我看差异'];
            changed(run);
          });
        });
      });
    });
  }

  function writeCfg(short, p) {
    return {
      kicker: 'DELIVERED · 写盘', title: '结尾段已写盘',
      desc: '结尾段 14 行已按新写法覆盖，旧稿备份到 archive/，' + p.name + '的产出与人物卡引用保持一致。',
      metrics: [{ icon: 'file', text: 'ch03 · 14 行' }, { icon: 'branch', text: 'archive 已备份' }, { icon: 'clock', text: '耗时 ' + '6.4s' }],
      quickReplies: ['回滚到旧结尾', '按新写法继续第 4 章'],
      step1: {
        tool: 'write · 章节', start: '覆盖结尾段 14 行', meta: '0.3s', done: '结尾段已写入 · 2,072 字',
        ticker: tk('write', '写盘中…'),
        lines: [['dim', '$ write chapters/ch03-雨夜来客.md --section ending --backup archive/'], ['', '  diff: +9 −5 lines'], ['ok', '✓ 已写入 · 旧段落备份 archive/ch03-2026-12-17.md']]
      },
      step2: {
        tool: 'write · 设定', start: '同步设定卡引用', meta: '0.2s', done: '设定卡 1 处更新',
        ticker: tk('write', '更新设定卡…'),
        lines: [['dim', '$ write settings/characters --ref ch03'], ['ok', '✓ 引用已更新 · 章节编号未改']]
      },
      tickerMid: tkOk('write', '2 files'),
      finalDelay: 800,
      modify: {
        tool: 'write · 备选稿', start: '另存备选稿，不动正文', done: 'ch03-' + short + '.alt.md 已写入', meta: '0.3s',
        lines: [['dim', '$ write chapters/ch03-雨夜来客.alt.md'], ['ok', '✓ 正文未改动 · 备选稿另存成功']],
        ticker: tk('write', '另存备选稿…'), tickerDone: tkOk('write', 'alt saved'),
        title: '已另存为备选稿', desc: '正文一个字没动，新稿另存等你比对。',
        metrics: [{ icon: 'file', text: '备选稿 1 份' }, { icon: 'shield', text: '正文未覆盖' }],
        quickReplies: ['把两份并排看差异', '确认后再覆盖正文']
      },
      reject: {
        kicker: 'STOPPED · 写盘', title: '已停在写盘前',
        desc: '没有覆盖正文。草稿与差异已生成为产物，可以随时换个要求重试。',
        metrics: [{ icon: 'shield', text: '正文未改动' }, { icon: 'file', text: '草稿已保留' }],
        quickReplies: ['只改前两段', '看看差异再决定']
      }
    };
  }

  function autoWriteFinish(run, short) {
    const alt = F.addStep(run, {
      type: 'tool', tool: 'write · 备选稿', summary: '自动执行 · 另存不改正文', state: 'active', open: false,
      body: termHtml([['dim', '$ write chapters/ch03-' + short + '.alt.md'], ['ok', '✓ 已另存 · 正文保持不变']])
    });
    run.ticker = tk('write', '自动另存备选稿…');
    changed(run);
    F.enqueue(run.id, 1000, function () {
      alt.state = 'done'; alt.meta = '0.3s'; alt.summary = '备选稿已写入 · 正文未覆盖';
      F.ensureArtifacts(run);
      F.finishRun(run, {
        ticker: tkOk('write', 'alt saved · auto'), kicker: 'AUTO · 写盘', title: '已按自动执行另存',
        desc: '自动执行（谨慎）不会覆盖既有章节：新内容另存为备选稿，确认后再合并进正文。全程写入审计日志。',
        metrics: [{ icon: 'file', text: '备选稿 1 份' }, { icon: 'shield', text: '正文未覆盖' }, { icon: 'clock', text: '耗时 ' + K.fmtDur(K.getElapsed(run)) }],
        quickReplies: ['把备选稿覆盖到正文', '再出一版更短的结尾']
      });
    });
  }

  /* ---------- 运营链（商业与运营类专家） ---------- */
  function simulateOpsRun(run, d) {
    d = d || {};
    const approval = d.approval || run.approvalMode || 'write';
    const p = K.presetOf(run.agent);
    const short = K.shortOf(run);

    const thinkA = F.addStep(run, { type: 'thinking', title: '定平台与类目', scope: '平台规范 × 主力专家判定', state: 'active', open: true, bodyHtml: '' });
    run.ticker = tk('model', '确定平台与类目…');
    changed(run);

    F.enqueue(run.id, 800, function () {
      thinkA.state = 'done'; thinkA.duration = '1.2s'; thinkA.open = false;
      thinkA.bodyHtml = '先按商品资料确定投放平台与类目，再判定由哪一位专家主力交付，列出必须留白的位置与尺寸档位。';
      const read = F.addStep(run, {
        type: 'tool', tool: 'read · 商品资料', summary: '读取 38 个 SKU · 缺主图 6 个', state: 'active', open: false,
        body: listHtml([
          { idx: '1', text: '保温杯 500ml · 缺白底主图', loc: 'SKU-1102' },
          { idx: '2', text: '随行杯 350ml · 缺场景图', loc: 'SKU-1108' },
          { idx: '3', text: '礼盒装 · 详情页无文案留白位', loc: 'SKU-1131' }
        ])
      });
      run.ticker = tk('read', '读取素材现状…');
      changed(run);

      F.enqueue(run.id, 900, function () {
        read.state = 'done'; read.meta = '1.4s'; read.summary = '38 个 SKU · 6 个缺主图';
        run.doneSteps = Math.max(run.doneSteps, 1);
        const spec = F.addStep(run, {
          type: 'tool', tool: 'model · 图规范', summary: '成套图规范 5 条 · 留白位 3 处', state: 'active', open: false,
          body: termHtml([['dim', '$ spec --platform taobao --ratio 1:1,3:4'], ['', '  主图 800×800 · 白底 · 无边框'], ['', '  场景图 750×1000 · 文案留白占下 1/3'], ['ok', '✓ 规范 5 条 · 留白位 3 处']])
        });
        run.ticker = tk('model', '生成成套图规范…');
        changed(run);

        F.enqueue(run.id, 1000, function () {
          spec.state = 'done'; spec.meta = '1.8s'; spec.summary = '图规范已定稿 · 5 条';
          run.doneSteps = Math.max(run.doneSteps, 2);
          const gen = F.addStep(run, {
            type: 'tool', tool: 'comfy · 场景图', summary: 'comfy 出图·8 张配图', state: 'active', open: false,
            body: termHtml(comfyLines('soforge_commerce_xl', short + '-detail-8.png', 8))
          });
          run.ticker = tk('comfy', '配图采样…');
          changed(run);

          F.enqueue(run.id, 1200, function () {
            gen.state = 'done'; gen.meta = '19.4s'; gen.summary = 'comfy 出图·8/8 张 · 校验通过';
            run.doneSteps = Math.max(run.doneSteps, 3);
            F.ensureArtifacts(run);
            run.ticker = tkOk('comfy', '8 saved');
            changed(run);

            F.enqueue(run.id, 500, function () {
              const apr = F.createApproval(run, {
                risk: 'HIGH · 外部发布', riskLabel: '外部发布', icon: 'external',
                title: '推送 8 张配图到店铺草稿箱',
                reason: '配图与文案留白位已校验。写入草稿箱后商家侧可见，撤回需要平台侧手工处理，因此按外部发布对待。' + (approval === 'auto' ? ' 即使采用自动执行策略，发布类操作仍会拦下确认。' : ''),
                commands: ['publish push --shop shancha --sku SKU-1102 --set detail-8 --draft-only'],
                paramJson: JSON.stringify({ shop: 'shancha', sku: 'SKU-1102', assets: 8, target: '草稿箱', autoOnline: false }, null, 2),
                confirmLabel: '允许推送', modifyDefault: '只推送 3 张白底主图，场景图先留在本地。',
                impacts: ['向店铺草稿箱写入 8 个素材条目', '不会直接上架，需商家二次确认', '推送记录写入审计日志'],
                notifyBody: '配图已校验，推送草稿箱等你确认。',
                ticker: tk('publish', '等待审批 · 外部发布')
              });
              F.registerApproval(apr.id, opsCfg(short, p));
              run.quickReplies = ['只推主图 3 张', '先导出清单给我看'];
              changed(run);
            });
          });
        });
      });
    });
  }

  function opsCfg(short, p) {
    return {
      kicker: 'DELIVERED · 发布', title: '配图已进草稿箱',
      desc: '8 张配图按两档尺寸推送至店铺草稿箱，未直接上架；' + p.name + '同时把素材清单写入产物。',
      metrics: [{ icon: 'external', text: '8 个素材条目' }, { icon: 'shield', text: '仅草稿箱' }, { icon: 'clock', text: '推送 1.2s' }],
      quickReplies: ['再推 3 张场景图', '把这套口径用到下一个 SKU'],
      step1: {
        tool: 'publish · 草稿箱', start: '推送 8 个素材条目', meta: '1.2s', done: '8 / 8 已写入草稿箱',
        ticker: tk('publish', '推送中…'),
        lines: [['dim', '$ publish push --shop shancha --sku SKU-1102 --set detail-8 --draft-only'], ['', '  uploading 5 / 8…'], ['acc', '→ 草稿箱可见 · 未上架'], ['ok', '✓ 8 assets pushed · audit log written']]
      },
      tickerMid: tkOk('publish', 'draft-only'),
      finalDelay: 800,
      modify: {
        tool: 'publish · 草稿箱', start: '按说明只推 3 张主图', done: '3 / 3 已写入草稿箱', meta: '0.6s',
        lines: [['dim', '$ publish push --shop shancha --sku SKU-1102 --set lead-3 --draft-only'], ['ok', '✓ 场景图保留在本地 · 未上传']],
        ticker: tk('publish', '推送 3 张…'), tickerDone: tkOk('publish', '3 pushed'),
        title: '已按修改推送 3 张', desc: '只推送了白底主图，其余配图留在 ' + short + ' 的产物里。',
        metrics: [{ icon: 'external', text: '3 个条目' }, { icon: 'shield', text: '场景图未上传' }],
        quickReplies: ['看完数据再推场景图', '同一口径批量复用到下一批']
      },
      reject: {
        kicker: 'STOPPED · 发布', title: '已停在发布前',
        desc: '没有向店铺草稿箱写入任何素材。配图与清单已生成，随时可以再推。',
        metrics: [{ icon: 'shield', text: '未对外发布' }, { icon: 'image', text: '8 张配图已保留' }],
        quickReplies: ['改尺寸后重新推送', '先只推主图']
      }
    };
  }

  /* ---------- 追加指令 ---------- */
  function scheduleTempFinish(run) {
    const runId = run.id;
    const t = setTimeout(function () {
      if (state.runs[runId] !== run || run.status !== 'running' || !run._tempFollow) return;
      const prev = run._tempFollow;
      delete run._tempFollow;
      run.status = prev.prevStatus || 'completed';
      run.outcome = prev.prevOutcome || 'done';
      K.stopElapsed(run);
      K.refresh({});
    }, 650);
    (run._followTimers = run._followTimers || []).push(t);
  }

  function sendFollowup(runId, rawText) {
    const run = state.runs[runId];
    if (!run) return;
    const text = String(rawText == null ? (state.drafts[runId] || '') : rawText).trim();
    if (run.status === 'paused') { K.toast('运行已暂停，恢复后再追加指令', 'pause'); return; }
    if (!text) { K.toast('先输入一条指令', 'edit'); return; }
    const prevStatus = run.status;
    state.drafts[runId] = '';
    F.addPromptStep(run, text, true);
    const think = F.addStep(run, {
      type: 'thinking', title: '理解追加指令', scope: text.length > 18 ? text.slice(0, 18) + '…' : text,
      duration: '', state: 'active', open: true, bodyHtml: ''
    });
    if (prevStatus === 'completed' || prevStatus === 'stopped') {
      run._tempFollow = { prevStatus: prevStatus, prevOutcome: run.outcome };
      run.status = 'running';
      run.outcome = null;
      run.timerStartedAt = Date.now();
    }
    K.refresh({ scroll: 'bottom' });
    const body = prevStatus === 'waiting_approval'
      ? '已记下这条约束。当前仍在等待你的审批；它不会改变已提交的审批内容，批准后我会按新约束继续。'
      : prevStatus === 'running'
        ? '已收到。已把它加入当前计划，接下来会优先按这条指令调整出图口径或写法。'
        : '已收到。这是一次已交付的任务：我会保留现有产物，并在需要时基于这条指令继续处理。';
    const t1 = setTimeout(function () {
      if (state.runs[runId] !== run) return;
      think.state = 'done'; think.duration = '0.7s'; think.open = true;
      think.bodyHtml = '<p>' + esc(body) + '</p>';
      K.refresh({ followNearBottom: true });
      if (run._tempFollow && run.status === 'running') scheduleTempFinish(run);
    }, 700);
    (run._followTimers = run._followTimers || []).push(t1);
  }

  function toggleStep(runId, stepId) {
    const run = state.runs[runId];
    if (!run) return;
    const step = (run.steps || []).find(function (s) { return s.id === stepId; });
    if (!step) return;
    step.open = !step.open;
    K.refresh();
  }

  /* ---------- 暂停 / 恢复 ---------- */
  function pauseRun(runId) {
    const run = state.runs[runId];
    if (!run) return;
    if (run.status !== 'running' && run.status !== 'waiting_approval') { K.toast('当前状态无法暂停', 'info'); return; }
    if (state.sheet) K.closeSheet();
    run.pausedFrom = run.status;
    K.stopElapsed(run);
    run.status = 'paused';
    if (run._timer) { clearTimeout(run._timer); run._timer = null; }
    K.refresh({});
    K.toast('已暂停运行 · 现场已保留', 'pause');
  }

  function resumeRun(runId) {
    const run = state.runs[runId];
    if (!run || run.status !== 'paused') return;
    run.status = run.pausedFrom || 'running';
    delete run.pausedFrom;
    if (run.status !== 'completed') K.startElapsed(run);
    F.pump(run.id);
    if (run._tempFollow && run.status === 'running') scheduleTempFinish(run);
    K.refresh({ followNearBottom: true });
    K.toast('已恢复运行', 'play');
  }

  function composerMain(runId) {
    const run = state.runs[runId];
    if (!run) return;
    if (run.status === 'running' || run.status === 'waiting_approval') { K.openSheet({ type: 'pause', id: runId }); return; }
    if (run.status === 'paused') { resumeRun(runId); return; }
    const first = (run.artifacts || []).map(function (id) { return K.findArtifact(id); }).find(Boolean);
    if (first) { K.openArtifact(first.id); return; }
    K.setTab('artifacts');
    K.toast('这个任务还没有产物', 'box');
  }

  /* ---------- 审批入口 ---------- */
  function afterDecision(runId) {
    const r = state.route;
    if (r.name === 'run' && r.id === runId) K.refresh({ scroll: 'bottom' });
    else K.refresh();
  }
  function needHandler(id) {
    const apr = state.approvals[id];
    if (!apr || apr.status !== 'pending') return null;
    const handler = state.approvalHandlers[id];
    if (!handler) return null;
    if (state.sheet && state.sheet.id === id) K.closeSheet();
    return { apr: apr, handler: handler };
  }
  function approveApproval(id) {
    const ctx = needHandler(id);
    if (!ctx) return;
    ctx.handler.approve();
    K.toast('已允许一次 · ' + ctx.apr.riskLabel + '，专家继续执行', 'check');
    afterDecision(ctx.apr.runId);
  }
  function rejectApproval(id) {
    const ctx = needHandler(id);
    if (!ctx) return;
    ctx.handler.reject();
    K.toast('已拒绝这次操作 · 现场保留', 'stop');
    afterDecision(ctx.apr.runId);
  }
  function modifyApproval(id, note) {
    const ctx = needHandler(id);
    if (!ctx) return;
    const text = String(note == null ? (state.sheetDraft || '') : note).trim() || ctx.apr.modifyDefault;
    ctx.handler.modify(text);
    K.toast('已按你的修改执行', 'edit');
    afterDecision(ctx.apr.runId);
  }

  /* ---------- 发起任务 ---------- */
  function draftTools(p) {
    const tools = {};
    Object.keys(TOOLS).forEach(function (t) { tools[t] = !!(p.tools && p.tools[t]); });
    return tools;
  }
  function makeDraft(key) {
    const preset = DRAFT_PRESETS[key] || { preset: key, goal: '' };
    const p = PRESET_BY_ID[preset.preset] || PRESETS[0];
    return {
      agent: p.id, goal: preset.goal || '', env: (p.envs[0] && p.envs[0].id) || 'workspace',
      tools: draftTools(p), approval: state.settings.defaultApproval === 'auto' ? 'auto' : 'write',
      tier: p.tier, notify: true
    };
  }
  function openCreate(key) {
    state.createDraft = makeDraft(key || 'blank');
    state.ui.createError = false;
    if (state.route.name === 'create') K.render({ routeChanged: true, scroll: 'top' });
    else K.navigate('create');
  }
  function createFromPreset(presetId) {
    const p = PRESET_BY_ID[presetId];
    if (!p) return;
    K.closeSheet();
    openCreate(p.id);
  }
  function setCreateAgent(agentId) {
    const d = state.createDraft, a = PRESET_BY_ID[agentId];
    if (!d || !a || d.agent === agentId) return;
    d.agent = a.id;
    d.tools = draftTools(a);
    d.tier = a.tier;
    if (!a.envs.some(function (e) { return e.id === d.env; })) d.env = (a.envs[0] && a.envs[0].id) || d.env;
    K.refresh();
  }
  function setCreateEnv(envId) {
    const d = state.createDraft;
    if (!d || d.env === envId) return;
    d.env = envId;
    K.refresh();
  }
  function setCreateTier(tier) {
    const d = state.createDraft;
    if (!d || !D.TIERS[tier] || d.tier === tier) return;
    d.tier = tier;
    if (tier === 'full-access') d.approval = 'auto';
    K.refresh();
  }
  function toggleTool(tool) {
    const d = state.createDraft;
    if (!d || !TOOLS[tool]) return;
    d.tools[tool] = !d.tools[tool];
    K.refresh();
  }
  function setCreateApproval(mode) {
    const d = state.createDraft;
    if (!d) return;
    d.approval = mode === 'auto' ? 'auto' : 'write';
    K.refresh();
  }
  function toggleCreateNotify() {
    const d = state.createDraft;
    if (!d) return;
    d.notify = !d.notify;
    K.refresh();
  }
  function pickSuggestion(text, presetId) {
    if (presetId && (!state.createDraft || state.createDraft.agent !== presetId)) openCreate(presetId);
    const cur = state.createDraft;
    if (!cur) return;
    cur.goal = String(text || '');
    state.ui.createError = false;
    if (presetId) K.closeSheet();
    K.refresh();
    const el = document.getElementById('goal-input');
    if (el) {
      el.value = state.createDraft.goal;
      el.focus({ preventScroll: true });
      try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* ignore */ }
    }
  }
  function launchCreate() {
    const d = state.createDraft || makeDraft('blank');
    state.createDraft = d;
    const goal = String(d.goal || '').trim();
    if (!goal) {
      state.ui.createError = true;
      K.refresh();
      const el = document.getElementById('goal-input');
      if (el) el.focus();
      K.toast('先写下任务目标', 'alert');
      return;
    }
    state.ui.createError = false;
    const p = PRESET_BY_ID[d.agent] || PRESETS[0];
    const flow = FLOWS[d.flow || p.flow] || FLOWS.write;
    const env = D.envOf(d.env || (p.envs[0] && p.envs[0].id) || 'workspace');
    const clean = goal.replace(/[。\.!\！?？；;，,、\s]+$/g, '');
    const title = clean.length > 16 ? clean.slice(0, 16) + '…' : (clean || '新任务');
    const id = 'run-' + Date.now().toString(36) + Math.floor(Math.random() * 90 + 10);
    const run = {
      id: id, title: title, agent: p.id, flow: flow.id, env: env.id, envLabel: env.name,
      approvalMode: d.approval === 'auto' ? 'auto' : 'write', tier: d.tier || p.tier,
      status: 'running', outcome: null,
      elapsed: 0, doneSteps: 0, totalSteps: flow.id === 'ops' ? 6 : 6, goal: goal,
      createdAtLabel: '刚刚', timeDivider: '今天 · 刚刚',
      ticker: tk(flow.id === 'image' ? 'comfy' : 'model', '启动中…'),
      quickReplies: [], artifacts: [], steps: [], notify: d.notify !== false,
      queue: [], _timer: null, _followTimers: [], seq: 0, timerStartedAt: Date.now(), _create: true
    };
    state.runs[id] = run;
    state.runOrder.unshift(id);
    F.addPromptStep(run, goal, false);
    state.createDraft = null;
    state.history = [{ name: 'home' }];
    state.route = { name: 'run', id: id };
    K.render({ routeChanged: true, scroll: 'top' });
    K.toast('任务已启动 · ' + p.name + ' 开始执行', 'sparkles');
    if (flow.id === 'image') simulateImageRun(run, { approval: run.approvalMode });
    else if (flow.id === 'ops') simulateOpsRun(run, { approval: run.approvalMode });
    else simulateWriteRun(run, { approval: run.approvalMode });
  }

  /* ---------- 设置动作 ---------- */
  function toggleMotion() {
    state.settings.motion = state.settings.motion === 'reduced' ? 'normal' : 'reduced';
    K.applyTheme();
    K.refresh();
    K.toast(state.settings.motion === 'reduced' ? '已减少动效' : '已恢复完整动效', 'sparkles');
  }
  function toggleSetting(key, label) {
    if (key !== 'notify' && key !== 'quotaAlert') return;
    state.settings[key] = !state.settings[key];
    K.refresh();
    K.toast((label || '设置') + (state.settings[key] ? '已开启' : '已关闭'), state.settings[key] ? 'check' : 'info');
  }
  function selectPolicy(mode) {
    if (mode !== 'write' && mode !== 'auto') return;
    state.settings.defaultApproval = mode;
    K.closeSheet();
    K.refresh();
    K.toast(mode === 'auto' ? '默认策略：自动执行（谨慎）' : '默认策略：写盘前审批', 'shield');
  }
  function selectWorkspace(id) {
    const ws = K.workspacePool().find(function (w) { return w.id === id; });
    if (!ws) return;
    state.settings.workspace = id;
    K.closeSheet();
    K.refresh();
    K.toast('已切换到 ' + ws.name, 'briefcase');
  }
  /* 端开关：只换工作区候选池并落到该端首枚，不筛选运行 / 统计 / 审批；端偏好与主题同处持久化 */
  function selectEnd(end) {
    const next = end === 'pc' ? 'pc' : 'mobile';
    if (K.currentEnd() === next) return;
    state.settings.end = next;
    const first = K.workspacePool(next)[0];
    state.settings.workspace = first.id;
    K.savePrefs();
    K.closeSheet();
    K.refresh();
    K.toast(K.endLabel(next) + ' · ' + first.name, 'briefcase');
  }
  /* ---------- 预设专家库筛选（原地更新，避免输入框丢焦点） ---------- */
  function paintPresetResults() {
    const box = document.getElementById('preset-results');
    const count = document.getElementById('preset-count');
    if (!box || !count) return false;
    const r = K.presetResults();
    box.innerHTML = r.html;
    count.textContent = r.count;
    const g = state.presetGroup || 'all';
    document.querySelectorAll('.filter-chip[data-group]').forEach(function (chip) {
      const on = chip.getAttribute('data-group') === g;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
    const clear = document.querySelector('.search-clear');
    if (clear) clear.hidden = !String(state.presetQuery || '').trim();
    const input = document.getElementById('preset-search');
    const q = String(state.presetQuery || '');
    if (input && input.value !== q) input.value = q;
    return true;
  }
  function setPresetGroup(group) {
    state.presetGroup = group || 'all';
    if (!paintPresetResults()) K.refresh();
  }
  function setPresetQuery(text) {
    state.presetQuery = String(text || '');
    if (!paintPresetResults()) K.refresh();
  }
  function copyArtifactPath(id) {
    const a = K.findArtifact(id);
    if (a) K.copyText(a.path, '已复制文件路径');
  }
  function markAllRead() {
    if (K.unreadCount() === 0) return;
    K.markAllRead();
    K.refresh();
    K.toast('已全部标为已读', 'check');
  }

  /* ---------- 舞台快速预览 ---------- */
  function handleDemo(kind) {
    if (kind === 'theme') {
      K.toggleTheme();
      if (state.route.name === 'settings') K.refresh();
      return;
    }
    if (kind === 'home') { K.setTab('home'); return; }
    if (kind === 'presets') { K.setTab('home'); K.navigate('presets'); return; }
    if (kind === 'run') {
      if (state.sheet) K.closeSheet();
      state.history = [{ name: 'home' }];
      state.route = { name: 'run', id: 'novel-ch3' };
      K.render({ routeChanged: true, scroll: 'top' });
      return;
    }
    if (kind === 'approval') {
      if (state.sheet) K.closeSheet();
      const pend = K.pendingApprovals();
      const target = pend.find(function (a) { return a.id === 'apr-publish'; }) || pend[0] || state.approvals['apr-publish'];
      state.history = [{ name: 'home' }];
      state.route = { name: 'run', id: target.runId };
      K.render({ routeChanged: true, scroll: 'top' });
      requestAnimationFrame(function () {
        if (target.status === 'pending') K.openApproval(target.id);
        else K.scrollToApproval(target.id);
      });
      return;
    }
    if (kind === 'create') { openCreate('character'); return; }
    if (kind === 'artifacts') { K.setTab('artifacts'); return; }
    if (kind === 'notifications') { K.navigate('notifications'); return; }
    if (kind === 'settings') { K.setTab('settings'); return; }
    if (kind === 'env') { K.setTab('settings'); K.openSheet({ type: 'env' }); return; }
  }

  /* ---------- 启动 ---------- */
  function initCore() {
    F.registerSeedHandlers();
    Object.keys(state.runs).forEach(function (id) {
      const run = state.runs[id];
      run.queue = []; run._timer = null; run._followTimers = []; run.seq = 100;
      (run.steps || []).forEach(function (s) { state.ui.animatedSteps.add(s.id); });
      if ((run.status === 'running' || run.status === 'waiting_approval') && !run.timerStartedAt) run.timerStartedAt = Date.now();
    });
    K.applyTheme();
    K.render({ scroll: 'top' });
    setInterval(function () {
      document.querySelectorAll('[data-elapsed]').forEach(function (el) {
        const run = state.runs[el.getAttribute('data-elapsed')];
        if (run) el.textContent = K.fmtDur(K.getElapsed(run));
      });
    }, 1000);
  }

  Object.assign(F, {
    simulateImageRun: simulateImageRun, simulateWriteRun: simulateWriteRun, simulateOpsRun: simulateOpsRun,
    sendFollowup: sendFollowup, toggleStep: toggleStep, pauseRun: pauseRun, resumeRun: resumeRun, composerMain: composerMain,
    approveApproval: approveApproval, rejectApproval: rejectApproval, modifyApproval: modifyApproval, afterDecision: afterDecision,
    makeDraft: makeDraft, openCreate: openCreate, createFromPreset: createFromPreset, setCreateAgent: setCreateAgent,
    setCreateEnv: setCreateEnv, setCreateTier: setCreateTier, toggleTool: toggleTool, setCreateApproval: setCreateApproval,
    toggleCreateNotify: toggleCreateNotify, pickSuggestion: pickSuggestion, launchCreate: launchCreate,
    toggleMotion: toggleMotion, toggleSetting: toggleSetting, selectPolicy: selectPolicy, selectWorkspace: selectWorkspace, selectEnd: selectEnd,
    setPresetGroup: setPresetGroup, setPresetQuery: setPresetQuery, copyArtifactPath: copyArtifactPath, markAllRead: markAllRead,
    handleDemo: handleDemo, initCore: initCore
  });
  K.initCore = initCore;
})();
