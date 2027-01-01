/* ============================================================================
 * SoForge Harness · 设计稿演示数据（Phase 3）
 * 内联数据：file:// 双击打开时不能依赖 fetch 本地 JSON。
 * 所有 key 用 kebab-case（界面用交付单元 key 指代，不用序号 —— 见 baseline §1）。
 * ========================================================================== */
window.SF_DEMO = {
  workspace: { name: '铁砧工坊', sessions: 4 },

  /* 20 个交付单元：key 稳定，title 中文 */
  units: [
    { key: 'brief-scope', title: '读任务说明，划出交付边界' },
    { key: 'tone-study', title: '定下晨昏双色板与主光方向' },
    { key: 'silhouette-set', title: '四个主剪影的轮廓探索' },
    { key: 'forge-hero', title: '主视觉：铁砧工坊的晨光构图' },
    { key: 'forge-hero-alt', title: '主视觉备选：夜炉侧逆光' },
    { key: 'apprentice-turn', title: '学徒三视图' },
    { key: 'apprentice-hand', title: '学徒手部特写与握锤姿势' },
    { key: 'anvil-detail', title: '铁砧与夹具材质细节' },
    { key: 'tool-wall', title: '工具墙排列与磨损层次' },
    { key: 'spark-pass', title: '火星与热流的分层合成' },
    { key: 'dust-pass', title: '浮尘与环境光散射' },
    { key: 'color-lock', title: '双色板回填与色偏校正' },
    { key: 'stage-export', title: '导出 20 张主图的目录结构' },
    { key: 'naming-pass', title: '资产命名规范与索引表' },
    { key: 'contact-sheet', title: '联络表排版（4×5）' },
    { key: 'review-pass', title: '逐张自检：越界与重复' },
    { key: 'archive-zip', title: '打包与校验和' },
    { key: 'manifest', title: '交付清单生成' },
    { key: 'notes', title: '已知缺陷与复现说明' },
    { key: 'handoff', title: '交接说明与下一轮建议' }
  ],

  /* 终态单元的 conclusion（只对终态单元显示） */
  conclusions: {
    'tone-study': '双色板锁在暖 3200K／冷 5600K 两端，中间只留一档过渡色。',
    'forge-hero': '晨光版定为最终主视觉：暖侧压到 3200K，冷侧保留钢青反射，铁砧高光未裁边。',
    'anvil-detail': '铁砧边缘做了三档磨损，夹具只保留两种材质，避免与主体抢对比。',
    'contact-sheet': '4×5 联络表已排版，行距与序号统一，越界图已剔除。',
    'handoff': '下一轮建议先补学徒的手部姿势，再统一输出 4K。'
  },

  failedNote: '未能完成：上游色板未锁定，输出了两张半成品。',

  samples: [
    '为一套铁匠工坊主题画 20 张主视觉资产图',
    '把上季度的角色设定整理成可交付的素材清单',
    '检查交付目录里缺了哪些单元'
  ],

  presets: [
    { name: '图像资产', note: '按交付单元出图与归档' },
    { name: '分镜脚本', note: '把任务拆成可拍摄的镜头' },
    { name: '设定整理', note: '把散落设定收成参考表' },
    { name: '素材质检', note: '逐张核对越界与重复' },
    { name: '文案撰写', note: '写交付说明与交接稿' },
    { name: '本地批处理', note: '跑脚本、改文件名、打包' },
    { name: '检索归档', note: '在工作区里找东西' }
  ],

  skills: [
    { name: '参考图对齐', note: '把输入图锁成参考底座' },
    { name: '双色板约束', note: '限制暖冷两端色温' },
    { name: '越界写入防护', note: '只能写到工作区内' },
    { name: '联络表排版', note: '按网格拼图并编号' },
    { name: '命名规范校验', note: '按规则改文件名' },
    { name: '打包与校验和', note: '压缩并生成 sha256' },
    { name: '章节导入', note: '从长文里切章节做输入' },
    { name: '交付清单生成', note: '汇总成最终交付清单' }
  ],

  sessions: {
    running: [
      { id: 's1', title: '铁砧工坊 · 20 张主视觉资产', sig: 'running', current: true },
      { id: 's2', title: '学徒三视图与手部特写', sig: 'awaiting' }
    ],
    today: [
      { id: 's3', title: '上季度角色设定整理', sig: '' },
      { id: 's4', title: '工具墙材质比对', sig: '' }
    ],
    week: [
      { id: 's5', title: '联络表排版返工', sig: '' },
      { id: 's6', title: '交付目录缺件检查', sig: '' }
    ],
    earlier: [
      { id: 's7', title: '命名规范第一版', sig: '' },
      { id: 's8', title: '夜炉侧逆光试验', sig: '' }
    ]
  },

  tierLabel: {
    'ask-every-time': '每次询问',
    'auto-approve': '自动审批',
    'full-access': '完全访问'
  },

  planPhaseLabel: {
    planning: '规划中',
    review: '待评审',
    locked: '已批准'
  }
};
