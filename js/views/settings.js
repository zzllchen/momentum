/* Momentum — settings sheet: theme, name, currency, backup export/import, reset. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const esc = U.esc;

  M.openSettings = () => M.sheet.open({ id: 'settings', label: 'Settings', render: settingsSheet });

  function settingsSheet() {
    const st = S.state;
    const theme = st.settings.theme || 'system';
    const lastExport = st.meta.lastExport ? U.relDay(U.keyFromIso(st.meta.lastExport)).toLowerCase() : 'never';
    const counts = `${U.plural(st.tasks.length, 'task')}, ${U.plural(st.habits.length, 'habit')}, ${U.plural(st.goals.length, 'goal')}, ${U.plural(st.revenue.entries.length, 'sales entry', 'sales entries')}`;
    const themes = [
      ['system', 'monitor', 'System'],
      ['light', 'sun', 'Light'],
      ['dark', 'moon', 'Dark'],
    ];
    return `
      <div class="sheet-head"><h2>Settings</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button></div>

      <div class="sheet-section" style="margin-top:4px"><h3>Appearance</h3>
        <div class="setting-row"><div class="lbl"><b>Theme</b><span>Follow your device or choose one</span></div>
          <div class="segmented sm" role="group" aria-label="Theme">${themes.map(([v, ic, l]) => `<button class="${theme === v ? 'on' : ''}" data-act="set-theme" data-v="${v}" aria-pressed="${theme === v}">${M.icon(ic)}<span class="only-desktop">${l}</span><span class="sr-only only-mobile">${l}</span></button>`).join('')}</div>
        </div>
      </div>

      <div class="sheet-section"><h3>Personal</h3>
        <div class="setting-row"><label class="lbl" for="set-name"><b>Your name</b><span>Used in the greeting</span></label><input class="input" id="set-name" value="${esc(st.settings.name)}" data-change="setting" data-field="name" autocomplete="given-name"></div>
        <div class="setting-row"><label class="lbl" for="set-cur"><b>Currency</b><span>Shown before every amount</span></label><input class="input" id="set-cur" value="${esc(st.settings.currency)}" maxlength="4" style="width:90px" data-change="setting" data-field="currency"></div>
      </div>

      <div class="sheet-section"><h3>Your data</h3>
        <div class="setting-row"><div class="lbl"><b>${M.icon('database')} Saved on this device</b><span>${esc(counts)}. Saves automatically as you go.</span></div></div>
        <div class="setting-row"><div class="lbl"><b>Export a backup</b><span>Downloads a .json file · last backup ${esc(lastExport)}</span></div><button class="btn btn-sm" data-act="export">${M.icon('download')}Export</button></div>
        <div class="setting-row"><div class="lbl"><b>Restore from backup</b><span>Replaces what’s here with a backup file</span></div><label class="btn btn-sm" tabindex="0">${M.icon('upload')}Import<input type="file" accept="application/json,.json" hidden data-change="import"></label></div>
        <div class="setting-row"><div class="lbl"><b>Start fresh</b><span>Clears tasks, habits, goals and sales. Keeps the roadmap milestones.</span></div><button class="btn btn-sm btn-ghost danger" data-act="start-fresh">Clear</button></div>
        <div class="setting-row"><div class="lbl"><b>Sample data</b><span>Replace everything with the demo content</span></div><button class="btn btn-sm btn-ghost" data-act="load-sample">Load</button></div>
      </div>

      <div class="sheet-section"><h3>Tips</h3>
        <p class="muted small" style="margin:0;line-height:1.7">
          Swipe a task <b>right</b> to complete, <b>left</b> to snooze a day. Drag the ⋮⋮ handle to reorder.<br>
          Keyboard: <b>N</b> new task · <b>Esc</b> close · <b>Alt + ↑/↓</b> move a task.<br>
          On your phone, use “Add to Home Screen” to install Momentum as an app.
        </p>
      </div>
      <p class="muted small" style="text-align:center;margin:22px 0 0">Momentum · v1 · your data never leaves this browser</p>`;
  }

  M.applyTheme = () => {
    const t = (S.state && S.state.settings.theme) || 'system';
    const root = document.documentElement;
    if (t === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    let meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta) {
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = dark ? '#0c0c0f' : '#f6f6f8';
  };

  M.on.change.setting = (el) => {
    const f = el.dataset.field;
    const v = el.value.trim();
    if (f === 'currency' && !v) return M.sheet.refresh();
    S.setSettings({ [f]: v });
  };
  M.on.change.import = (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let data;
      try {
        data = JSON.parse(reader.result);
      } catch (e) {
        data = null;
      }
      el.value = '';
      if (!S.isValid(data)) return M.toast('That file isn’t a Momentum backup');
      const ok = await M.confirm({ title: 'Restore this backup?', message: `It contains ${U.plural(data.tasks.length, 'task')} and ${U.plural(data.goals.length, 'goal')}. Your current data will be replaced.`, confirm: 'Restore' });
      if (!ok) return;
      const snap = S.snapshot();
      S.replace(data);
      M.applyTheme();
      M.toast('Backup restored', { undo: () => S.restore(snap) });
    };
    reader.readAsText(file);
  };

  Object.assign(M.on.click, {
    'open-settings': () => M.openSettings(),
    'set-theme': (el) => {
      S.setSettings({ theme: el.dataset.v });
      M.applyTheme();
    },
    'cycle-theme': () => {
      const order = ['system', 'light', 'dark'];
      const next = order[(order.indexOf(S.state.settings.theme || 'system') + 1) % 3];
      S.setSettings({ theme: next });
      M.applyTheme();
      M.toast(`Theme: ${next[0].toUpperCase() + next.slice(1)}`);
    },
    export: () => {
      S.state.meta.lastExport = U.now();
      S.flush();
      const blob = new Blob([JSON.stringify(S.state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `momentum-backup-${U.today()}.json`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1000);
      M.sheet.refresh();
      M.toast('Backup downloaded');
    },
    'start-fresh': async () => {
      const ok = await M.confirm({ title: 'Start fresh?', message: 'This clears all tasks, habits, goals and sales entries (including the sample data). Roadmap milestones stay. Export a backup first if you want to keep anything.', confirm: 'Clear everything', danger: true });
      if (!ok) return;
      const snap = S.snapshot();
      const fresh = S.defaults();
      fresh.settings = Object.assign({}, S.state.settings);
      fresh.roadmap = M.sample.roadmap(false);
      S.replace(fresh);
      M.sheet.close();
      M.toast('All clear — a fresh start', { undo: () => S.restore(snap) });
    },
    'load-sample': async () => {
      const ok = await M.confirm({ title: 'Load sample data?', message: 'Your current data will be replaced with the demo content.', confirm: 'Load sample' });
      if (!ok) return;
      const snap = S.snapshot();
      const theme = S.state.settings.theme;
      const data = M.sample.create();
      data.settings.theme = theme;
      S.replace(data);
      M.sheet.close();
      M.toast('Sample data loaded', { undo: () => S.restore(snap) });
    },
  });
})();
