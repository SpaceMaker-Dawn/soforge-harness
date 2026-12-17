/* Soforge prototype — event delegation & boot */
(function () {
  'use strict';

  const K = window.Soforge, F = window.SoforgeFlows, state = K.state;

  function onClick(e) {
    const demo = e.target.closest ? e.target.closest('[data-demo]') : null;
    if (demo) {
      F.handleDemo(demo.getAttribute('data-demo'));
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el || el.disabled) return;
    const act = el.getAttribute('data-action');
    const id = el.getAttribute('data-id');
    switch (act) {
      case 'go-back': K.goBack(); break;
      case 'set-tab': K.setTab(el.getAttribute('data-tab')); break;
      case 'open-notifications': K.navigate('notifications'); break;
      case 'open-inbox': K.navigate('inbox'); break;
      case 'open-settings': K.setTab('settings'); break;
      case 'open-workspace': K.openSheet({ type: 'workspace' }); break;
      case 'open-policy': K.openSheet({ type: 'policy' }); break;
      case 'open-env-sheet': K.openSheet({ type: 'env' }); break;
      case 'open-about': K.openSheet({ type: 'about' }); break;
      case 'open-reset': K.openSheet({ type: 'reset' }); break;
      case 'confirm-reset': K.resetDemo(); break;
      case 'open-run': K.openRun(id); break;
      case 'open-runinfo': K.openSheet({ type: 'runinfo', id: id }); break;
      case 'open-create': F.openCreate(el.getAttribute('data-preset')); break;
      case 'open-presets': K.navigate('presets'); break;
      case 'open-preset': K.openSheet({ type: 'preset', id: id }); break;
      case 'open-preset-group': F.setPresetGroup(el.getAttribute('data-group')); break;
      case 'clear-preset-query': F.setPresetQuery(''); break;
      case 'create-from-preset': F.createFromPreset(id); break;
      case 'preset-suggestion': F.pickSuggestion(el.getAttribute('data-text'), id); break;
      case 'open-account': K.openSheet({ type: 'account' }); break;
      case 'open-task-filter':
        state.taskFilter = el.getAttribute('data-filter') || 'all';
        K.refresh();
        break;
      case 'open-artifact-filter':
        state.artifactFilter = el.getAttribute('data-filter') || 'all';
        K.refresh();
        break;
      case 'inbox-filter':
        state.inboxFilter = el.getAttribute('data-filter') || 'pending';
        K.refresh();
        break;
      case 'open-artifact': K.openArtifact(id); break;
      case 'open-approval': K.openApproval(id); break;
      case 'open-approval-detail': K.openSheet({ type: 'approval', id: id }); break;
      case 'approval-approve': F.approveApproval(id); break;
      case 'approval-reject': F.rejectApproval(id); break;
      case 'approval-modify': K.openSheet({ type: 'modify', id: id }); break;
      case 'confirm-modify': F.modifyApproval(id, state.sheetDraft); break;
      case 'composer-main': F.composerMain(id); break;
      case 'confirm-pause': F.pauseRun(id); break;
      case 'quick-reply': F.sendFollowup(id, el.getAttribute('data-text')); break;
      case 'toggle-step': F.toggleStep(el.getAttribute('data-run'), el.getAttribute('data-step')); break;
      case 'jump-approval': K.scrollToApproval(id); break;
      case 'close-sheet': K.closeSheet(); break;
      case 'select-theme': K.setTheme(el.getAttribute('data-theme')); break;
      case 'toggle-motion': F.toggleMotion(); break;
      case 'toggle-notify': F.toggleSetting('notify', '任务完成通知'); break;
      case 'toggle-quota': F.toggleSetting('quotaAlert', '额度消耗提醒'); break;
      case 'select-policy': F.selectPolicy(el.getAttribute('data-policy')); break;
      case 'test-env': K.testEnv(el.getAttribute('data-env-id')); break;
      case 'select-workspace': F.selectWorkspace(id); break;
      case 'select-end': F.selectEnd(el.getAttribute('data-end')); break;
      case 'copy-run-id': K.copyText(id, '已复制会话 ID'); break;
      case 'copy-artifact-path': F.copyArtifactPath(id); break;
      case 'export-artifact': K.exportArtifact(id); break;
      case 'mark-all-read': F.markAllRead(); break;
      case 'open-notification': K.openNotification(id); break;
      case 'create-agent': F.setCreateAgent(el.getAttribute('data-agent')); break;
      case 'create-env': F.setCreateEnv(el.getAttribute('data-env')); break;
      case 'toggle-tool': F.toggleTool(el.getAttribute('data-tool')); break;
      case 'create-approval': F.setCreateApproval(el.getAttribute('data-mode')); break;
      case 'create-tier': F.setCreateTier(el.getAttribute('data-tier')); break;
      case 'toggle-create-notify': F.toggleCreateNotify(); break;
      case 'pick-suggestion': F.pickSuggestion(el.getAttribute('data-text')); break;
      case 'launch-create': F.launchCreate(); break;
      default: break;
    }
  }

  function onInput(e) {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const kind = el.getAttribute('data-input');
    if (kind === 'run-composer') {
      const rid = el.getAttribute('data-run-id');
      state.drafts[rid] = el.value;
      const form = el.closest('form');
      const btn = form ? form.querySelector('.send-btn') : null;
      if (btn) btn.classList.toggle('is-ready', !!el.value.trim());
    } else if (kind === 'goal-input') {
      const d = state.createDraft;
      if (!d) return;
      d.goal = el.value;
      state.ui.createError = false;
      const card = el.closest('.goal-card');
      if (card) {
        card.classList.remove('has-error');
        const count = card.querySelector('.goal-foot span');
        if (count) count.textContent = el.value.length + '/240';
        const err = card.querySelector('.goal-error');
        if (err) err.remove();
        const sug = card.querySelector('.goal-suggestions');
        if (sug) sug.classList.toggle('is-hidden', !!el.value.trim());
      }
    } else if (kind === 'modify-input') {
      state.sheetDraft = el.value;
    } else if (kind === 'preset-search') {
      F.setPresetQuery(el.value);
    }
  }

  function onSubmit(e) {
    const form = e.target;
    if (!form || form.getAttribute('data-form') !== 'composer') return;
    e.preventDefault();
    const rid = form.getAttribute('data-id');
    const input = form.querySelector('#run-composer');
    F.sendFollowup(rid, input ? input.value : state.drafts[rid]);
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if (state.sheet) { K.closeSheet(); return; }
      const r = state.route.name;
      if (r !== 'home' && r !== 'tasks' && r !== 'artifacts' && r !== 'settings') K.goBack();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      const el = e.target;
      if (!el || !el.id) return;
      if (el.id === 'goal-input') { e.preventDefault(); F.launchCreate(); }
      else if (el.id === 'run-composer') {
        e.preventDefault();
        const form = el.closest('form');
        if (form && typeof form.requestSubmit === 'function') form.requestSubmit();
      }
    }
  }

  function boot() {
    F.initCore();
  }

  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('keydown', onKeydown);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
