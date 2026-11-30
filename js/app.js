/* Momentum — app shell: routing, navigation (sidebar + bottom tabs), boot, service worker. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;

  const ROUTES = {
    today: ['tasks', 'today', 'Today'],
    upcoming: ['tasks', 'upcoming', 'Upcoming'],
    completed: ['tasks', 'completed', 'Completed'],
    overview: ['overview', null, 'Overview'],
    goals: ['goals', null, 'Goals'],
    revenue: ['revenue', null, 'Revenue'],
    roadmap: ['roadmap', null, 'Road to RM100M'],
  };
  const TABS = [
    ['today', 'today', 'Today', ['today', 'upcoming', 'completed']],
    ['overview', 'grid', 'Overview'],
    ['goals', 'target', 'Goals'],
    ['revenue', 'trend', 'Revenue'],
    ['roadmap', 'mountain', 'Roadmap'],
  ];
  let lastDay = U.today();

  M.app = {
    route() {
      const r = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
      return ROUTES[r] ? r : 'today';
    },
    render(fresh) {
      const r = this.route();
      const [name, mode, title] = ROUTES[r];
      const view = M.views[name];
      const root = document.getElementById('view');
      root.className = 'view' + (view.wide ? ' wide' : '');
      M.preserve(root, () => {
        root.innerHTML = view.render(mode);
      });
      if (fresh && !U.reducedMotion()) {
        void root.offsetWidth;
        root.classList.add('enter');
      }
      M.afterRender(root, fresh);
      if (view.mount) view.mount(root, fresh);
      if (M.ui.focusTaskId) {
        const b = root.querySelector(`.task[data-id="${M.ui.focusTaskId}"] .task-main`);
        if (b) b.focus();
        M.ui.focusTaskId = null;
      }
      renderNav(r);
      document.title = `${title} · Momentum`;
    },
    refresh(fresh) {
      this.render(!!fresh);
    },
  };

  function renderNav(r) {
    const overdue = S.tasks.overdue().length;
    const todayN = S.tasks.today().length + overdue;
    const upN = S.tasks.upcoming().length;
    const rm = S.roadmap.compute();
    const theme = S.state.settings.theme || 'system';
    const item = (id, icon, label, count, alert) =>
      `<a class="nav-item${r === id ? ' active' : ''}" href="#/${id}"${r === id ? ' aria-current="page"' : ''}>${M.icon(icon)}<span>${label}</span>${count ? `<span class="count${alert ? ' alert' : ''}">${count}</span>` : ''}</a>`;
    document.getElementById('sidebar').innerHTML = `
      <div class="brand"><img src="icons/icon.svg" alt="" width="28" height="28">Momentum</div>
      <nav aria-label="Main">
        <div class="nav-label">Tasks</div>
        ${item('today', 'today', 'Today', todayN, overdue > 0)}
        ${item('upcoming', 'upcoming', 'Upcoming', upN)}
        ${item('completed', 'done', 'Completed')}
        <div class="nav-label">Plan</div>
        ${item('overview', 'grid', 'Overview')}
        ${item('goals', 'target', 'Goals')}
        ${item('revenue', 'trend', 'Revenue')}
        ${item('roadmap', 'mountain', 'Road to RM100M')}
      </nav>
      ${rm.current ? `<a class="side-mini" href="#/roadmap"><div class="lbl">Next milestone</div><div class="val"><span>${U.esc(rm.current.title)}</span><span>${Math.floor(rm.current.pct)}%</span></div>${M.h.bar(rm.current.pct, 'side-rm', { cls: 'thin', label: 'Next milestone progress' })}</a>` : ''}
      <div class="sidebar-foot">
        ${syncBadge()}
        <button class="icon-btn" data-act="cycle-theme" aria-label="Theme: ${theme}" title="Theme: ${theme}">${M.icon(theme === 'dark' ? 'moon' : theme === 'light' ? 'sun' : 'monitor')}</button>
        <button class="icon-btn" data-act="open-settings" aria-label="Settings" title="Settings & backup">${M.icon('settings')}</button>
      </div>`;
    M.afterRender(document.getElementById('sidebar'), false);
    document.getElementById('tabbar').innerHTML = TABS.map(([id, icon, label, also]) => {
      const active = (also || [id]).includes(r);
      const badge = id === 'today' && todayN ? `<span class="badge${overdue ? '' : ' neutral'}">${todayN}</span>` : '';
      return `<a class="tab${active ? ' active' : ''}" href="#/${id}"${active ? ' aria-current="page"' : ''}>${M.icon(icon)}<span>${label}</span>${badge}</a>`;
    }).join('');
  }

  function syncBadge() {
    const l = M.sync.label();
    return `<button class="save-state ${l.cls}" data-act="open-settings" title="${U.esc(l.title)}"><i></i>${U.esc(l.text)}</button>`;
  }
  /** Update only the status indicators (never re-render the screen mid-drag just for a sync tick). */
  function updateSyncBadge() {
    const el = document.querySelector('#sidebar .save-state');
    if (el) el.outerHTML = syncBadge();
    document.documentElement.dataset.sync = M.sync.label().cls;
    if (M.sheet.id === 'settings') M.sheet.refresh();
  }

  function boot() {
    S.init();
    M.applyTheme();
    S.subscribe(() => {
      M.app.render(false);
      M.sheet.refresh();
    });
    window.addEventListener('hashchange', () => {
      if (M.sheet.isOpen) M.sheet.close(true);
      M.app.render(true);
      window.scrollTo(0, 0);
    });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', M.applyTheme);
    // Roll over to a new day if the app stays open past midnight.
    const dayCheck = () => {
      if (U.today() !== lastDay) {
        lastDay = U.today();
        M.app.render(false);
      }
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && dayCheck());
    setInterval(dayCheck, 60000);

    M.app.render(true);
    M.sync.onChange(updateSyncBadge);
    M.sync.init();

    if (S.state.meta.sample && !S.state.meta.welcomed) {
      S.state.meta.welcomed = true;
      S.flush();
      setTimeout(() => M.toast('You’re looking at sample data — clear it any time in Settings.', { duration: 7000, action: { label: 'Settings', run: () => M.openSettings() } }), 900);
    }

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW registration failed', e)));
    }
    // Ask the browser not to evict our data once installed as an app.
    if (navigator.storage && navigator.storage.persist && window.matchMedia('(display-mode: standalone)').matches) {
      navigator.storage.persist().catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
