/*
 * Momentum — data store.
 *
 * All reads/writes go through this module. Persistence is delegated to an
 * "adapter" with two methods, load() and save(data). Today that is
 * LocalAdapter (browser localStorage). A cloud adapter (Supabase, Firebase,
 * your own API) can implement the same interface later — every entity
 * already has a string id plus createdAt/updatedAt for syncing.
 */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const KEY = 'momentum:data:v1';
  const THEME_KEY = 'momentum:theme';
  const SCHEMA = 1;

  const LocalAdapter = {
    name: 'This device (browser storage)',
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        console.warn('Momentum: could not read saved data', e);
        return null;
      }
    },
    save(data) {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        localStorage.setItem(THEME_KEY, data.settings.theme || 'system');
        return true;
      } catch (e) {
        console.warn('Momentum: save failed', e);
        return false;
      }
    },
  };

  const S = (M.store = { state: null, adapter: LocalAdapter, saveError: false, KEY });
  const listeners = new Set();
  S.subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  const notify = () => listeners.forEach((fn) => fn());

  let saveTimer = null;
  S.flush = () => {
    clearTimeout(saveTimer);
    saveTimer = null;
    S.saveError = !S.adapter.save(S.state);
  };
  /** Call after every mutation: persists (debounced) and re-renders. */
  S.commit = () => {
    S.state.meta.updatedAt = U.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(S.flush, 150);
    notify();
  };
  const flushIfPending = () => saveTimer && S.flush();
  window.addEventListener('pagehide', flushIfPending);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushIfPending());
  // Keep two open tabs in sync.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      S.state = migrate(JSON.parse(e.newValue));
      notify();
    } catch (err) {
      /* ignore malformed */
    }
  });

  S.defaults = () => ({
    schemaVersion: SCHEMA,
    meta: { createdAt: U.now(), updatedAt: U.now(), sample: false },
    settings: { name: '', currency: 'RM', theme: 'system', roadmapBasis: 'ttm' },
    tasks: [],
    habits: [],
    goals: [],
    revenue: { targets: {}, targetsAt: {}, entries: [] },
    roadmap: [],
    tombstones: [], // { t, id, at } — remembers deletions so they reach your other devices
  });

  function migrate(d) {
    const base = S.defaults();
    d.schemaVersion = d.schemaVersion || SCHEMA;
    d.meta = Object.assign(base.meta, d.meta);
    d.settings = Object.assign(base.settings, d.settings);
    ['tasks', 'habits', 'goals', 'roadmap', 'tombstones'].forEach((k) => {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    d.revenue = Object.assign({ targets: {}, targetsAt: {}, entries: [] }, d.revenue);
    if (!d.revenue.targetsAt) d.revenue.targetsAt = {};
    // Forget deletions older than a year.
    const cutoff = Date.now() - 365 * 864e5;
    d.tombstones = d.tombstones.filter((tb) => tb && tb.t && tb.id && (Date.parse(tb.at) || 0) > cutoff);
    d.tasks.forEach((t) => {
      t.tags = Array.isArray(t.tags) ? t.tags : [];
      t.priority = t.priority || 4;
    });
    d.habits.forEach((h) => {
      h.log = h.log || {};
      h.days = Array.isArray(h.days) && h.days.length ? h.days : [0, 1, 2, 3, 4, 5, 6];
    });
    d.goals.forEach((g) => {
      g.milestones = g.milestones || [];
      g.metric = g.metric || { current: 0, target: 0, unit: '' };
    });
    d.roadmap.forEach((m) => {
      m.actions = m.actions || [];
    });
    return d;
  }

  S.isValid = (d) => !!d && typeof d === 'object' && Array.isArray(d.tasks) && Array.isArray(d.goals) && d.revenue && typeof d.revenue === 'object';

  S.init = () => {
    const saved = S.adapter.load();
    S.state = migrate(saved && S.isValid(saved) ? saved : M.sample.create());
    if (!saved) S.flush();
  };
  /* ---------- Sync bookkeeping ---------- */
  const COLS = {
    tasks: (s) => s.tasks,
    habits: (s) => s.habits,
    goals: (s) => s.goals,
    roadmap: (s) => s.roadmap,
    entries: (s) => s.revenue.entries,
  };
  const SYNCED_SETTINGS = ['name', 'currency', 'roadmapBasis']; // theme stays per device
  const ms = (iso) => Date.parse(iso) || 0;
  const iso = (n) => new Date(n).toISOString();
  function bury(state, t, id, at) {
    const tb = state.tombstones.find((x) => x.t === t && x.id === id);
    if (tb) tb.at = at;
    else state.tombstones.push({ t, id, at });
  }
  /**
   * Replacing data wholesale (Undo, import, start fresh, sample data) must still sync correctly:
   * anything that differs from before is re-stamped "now", anything that disappeared is recorded as deleted.
   */
  function reconcile(prev, next) {
    const now = U.now();
    next.tombstones = (prev.tombstones || []).slice();
    Object.entries(COLS).forEach(([t, get]) => {
      const before = new Map(get(prev).map((x) => [x.id, JSON.stringify(x)]));
      const present = new Set();
      get(next).forEach((x) => {
        present.add(x.id);
        if (before.get(x.id) !== JSON.stringify(x)) x.updatedAt = now;
      });
      before.forEach((_, id) => !present.has(id) && bury(next, t, id, now));
      next.tombstones = next.tombstones.filter((tb) => !(tb.t === t && present.has(tb.id)));
    });
    const changed = SYNCED_SETTINGS.some((k) => prev.settings[k] !== next.settings[k]);
    next.settings.updatedAt = changed ? now : prev.settings.updatedAt;
    const years = new Set([...Object.keys(prev.revenue.targets), ...Object.keys(next.revenue.targets)]);
    years.forEach((y) => {
      const a = Number(prev.revenue.targets[y]) || 0;
      const b = Number(next.revenue.targets[y]) || 0;
      next.revenue.targetsAt[y] = a !== b ? now : prev.revenue.targetsAt[y];
      if (!next.revenue.targetsAt[y]) delete next.revenue.targetsAt[y];
    });
    return next;
  }

  S.replace = (data) => {
    S.state = reconcile(S.state, migrate(data));
    S.flush();
    notify();
  };
  S.snapshot = () => JSON.stringify(S.state);
  S.restore = (snap) => {
    S.state = reconcile(S.state, migrate(JSON.parse(snap)));
    S.commit();
  };
  S.setSettings = (patch) => {
    if (SYNCED_SETTINGS.some((k) => k in patch && patch[k] !== S.state.settings[k])) S.state.settings.updatedAt = U.now();
    Object.assign(S.state.settings, patch);
    S.commit();
  };
  S.hasData = () => Object.values(COLS).some((get) => get(S.state).length > 0);

  /** Everything changed after `sinceMs`, in the server's format. Unstamped settings/targets count as "oldest" (1). */
  S.syncCollect = (sinceMs) => {
    const out = [];
    Object.entries(COLS).forEach(([t, get]) =>
      get(S.state).forEach((x) => {
        const u = ms(x.updatedAt) || 1;
        if (u > sinceMs) out.push({ t, id: x.id, data: x, updatedAt: u, deleted: 0 });
      })
    );
    S.state.tombstones.forEach((tb) => {
      const u = ms(tb.at);
      if (u > sinceMs) out.push({ t: tb.t, id: tb.id, data: {}, updatedAt: u, deleted: 1 });
    });
    const st = S.state.settings;
    const su = ms(st.updatedAt) || 1;
    if (su > sinceMs) out.push({ t: 'kv', id: 'settings', data: Object.fromEntries(SYNCED_SETTINGS.map((k) => [k, st[k]])), updatedAt: su, deleted: 0 });
    Object.keys(S.state.revenue.targets).forEach((y) => {
      const u = ms(S.state.revenue.targetsAt[y]) || 1;
      if (u > sinceMs) out.push({ t: 'kv', id: `target:${y}`, data: { amount: Number(S.state.revenue.targets[y]) || 0 }, updatedAt: u, deleted: 0 });
    });
    return out;
  };

  /** Apply changes from the server: for each record the newest version wins. Returns how many were applied. */
  S.syncApply = (changes) => {
    let n = 0;
    (changes || []).forEach((c) => {
      const when = Number(c.updatedAt) || 0;
      if (c.t === 'kv') {
        n += applyKv(c, when);
        return;
      }
      const get = COLS[c.t];
      if (!get || typeof c.id !== 'string') return;
      const arr = get(S.state);
      const i = arr.findIndex((x) => x.id === c.id);
      const tb = S.state.tombstones.find((x) => x.t === c.t && x.id === c.id);
      const local = Math.max(i >= 0 ? ms(arr[i].updatedAt) : 0, tb ? ms(tb.at) : 0);
      if (local >= when) return;
      if (c.deleted) {
        if (i >= 0) arr.splice(i, 1);
        bury(S.state, c.t, c.id, iso(when));
      } else {
        const item = Object.assign({}, c.data, { id: c.id, updatedAt: iso(when) });
        if (i >= 0) arr[i] = item;
        else arr.push(item);
        if (tb) S.state.tombstones = S.state.tombstones.filter((x) => x !== tb);
      }
      n++;
    });
    if (n) {
      S.state = migrate(S.state);
      S.applyingRemote = true;
      try {
        S.commit();
      } finally {
        S.applyingRemote = false;
      }
    }
    return n;
  };
  function applyKv(c, when) {
    if (c.id === 'settings') {
      if (ms(S.state.settings.updatedAt) >= when) return 0;
      SYNCED_SETTINGS.forEach((k) => c.data && c.data[k] != null && (S.state.settings[k] = c.data[k]));
      S.state.settings.updatedAt = iso(when);
      return 1;
    }
    const m = /^target:(\d{4})$/.exec(c.id);
    if (!m) return 0;
    const r = S.state.revenue;
    if (ms(r.targetsAt[m[1]]) >= when) return 0;
    if (c.deleted) delete r.targets[m[1]];
    else r.targets[m[1]] = Number(c.data && c.data.amount) || 0;
    r.targetsAt[m[1]] = iso(when);
    return 1;
  }
  /** First sign-in on a device that should take the synced data instead of its own. */
  S.adoptRemote = (changes) => {
    const keep = { settings: S.state.settings, meta: S.state.meta };
    const fresh = S.defaults();
    fresh.settings = Object.assign({}, keep.settings, { updatedAt: undefined });
    fresh.meta = Object.assign({}, keep.meta, { sample: false });
    Object.keys(fresh.revenue.targets).forEach((y) => delete fresh.revenue.targets[y]);
    S.state = fresh;
    S.syncApply(changes);
    S.flush();
    notify();
  };

  const stamp = (o) => {
    o.updatedAt = U.now();
    return o;
  };
  const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || String(a.createdAt).localeCompare(String(b.createdAt));
  S.byOrder = byOrder;

  /* ================= Tasks ================= */
  const T = (S.tasks = {});
  T.all = () => S.state.tasks;
  T.get = (id) => S.state.tasks.find((t) => t.id === id);
  T.open = () => S.state.tasks.filter((t) => !t.done);
  T.today = () => T.open().filter((t) => t.due === U.today()).sort(byOrder);
  T.overdue = () => {
    const today = U.today();
    return T.open()
      .filter((t) => t.due && t.due < today)
      .sort((a, b) => a.due.localeCompare(b.due) || byOrder(a, b));
  };
  T.upcoming = () => {
    const today = U.today();
    return T.open()
      .filter((t) => t.due && t.due > today)
      .sort((a, b) => a.due.localeCompare(b.due) || byOrder(a, b));
  };
  T.someday = () => T.open().filter((t) => !t.due).sort(byOrder);
  T.completed = () => S.state.tasks.filter((t) => t.done).sort((a, b) => String(b.doneAt).localeCompare(String(a.doneAt)));
  T.doneOn = (key) => T.completed().filter((t) => t.doneAt && U.keyFromIso(t.doneAt) === key);
  T.forGoal = (goalId) => S.state.tasks.filter((t) => t.goalId === goalId);
  T.allTags = () => {
    const counts = {};
    S.state.tasks.forEach((t) => !t.done && t.tags.forEach((g) => (counts[g] = (counts[g] || 0) + 1)));
    return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
  };

  T.add = (fields, position) => {
    const orders = S.state.tasks.filter((t) => !t.done).map((t) => t.order || 0);
    const order = !orders.length ? 0 : position === 'bottom' ? Math.max(...orders) + 1 : Math.min(...orders) - 1;
    const t = Object.assign(
      { id: U.uid(), title: '', notes: '', priority: 4, due: null, tags: [], goalId: null, recur: null, done: false, doneAt: null, order, createdAt: U.now(), updatedAt: U.now() },
      fields
    );
    S.state.tasks.push(t);
    S.commit();
    return t;
  };
  T.update = (id, patch) => {
    const t = T.get(id);
    if (!t) return;
    Object.assign(t, patch);
    if (t.recur && !t.due) t.due = U.today();
    stamp(t);
    S.commit();
  };
  /** Completing a repeating task logs a done copy and rolls the original forward. */
  T.complete = (id) => {
    const t = T.get(id);
    if (!t || t.done) return;
    if (t.recur) {
      S.state.tasks.push(Object.assign({}, t, { id: U.uid(), tags: t.tags.slice(), recur: null, done: true, doneAt: U.now(), recurOf: t.id, createdAt: U.now(), updatedAt: U.now() }));
      t.due = M.nextDue(t.due || U.today(), t.recur);
      stamp(t);
    } else {
      t.done = true;
      t.doneAt = U.now();
      stamp(t);
    }
    S.commit();
  };
  T.uncomplete = (id) => {
    const t = T.get(id);
    if (!t) return;
    t.done = false;
    t.doneAt = null;
    stamp(t);
    S.commit();
  };
  T.remove = (id) => {
    S.state.tasks = S.state.tasks.filter((t) => t.id !== id);
    bury(S.state, 'tasks', id, U.now());
    S.commit();
  };
  T.moveTo = (ids, due) => {
    ids.forEach((id) => {
      const t = T.get(id);
      if (t) stamp(Object.assign(t, { due }));
    });
    S.commit();
  };
  /** Persist a manual order for a visible list. */
  T.reorder = (ids) => {
    ids.forEach((id, i) => {
      const t = T.get(id);
      if (t && t.order !== i) stamp(Object.assign(t, { order: i }));
    });
    S.commit();
  };
  T.clearCompleted = () => {
    const now = U.now();
    S.state.tasks.filter((t) => t.done).forEach((t) => bury(S.state, 'tasks', t.id, now));
    S.state.tasks = S.state.tasks.filter((t) => !t.done);
    S.commit();
  };

  /* ================= Habits ================= */
  const H = (S.habits = {});
  H.list = () => S.state.habits.filter((h) => !h.archived).sort(byOrder);
  H.get = (id) => S.state.habits.find((h) => h.id === id);
  H.scheduled = (h, key) => !h.days || h.days.length === 7 || h.days.includes(U.dow(key));
  H.toggle = (id, key) => {
    const h = H.get(id);
    if (!h) return;
    const k = key || U.today();
    if (h.log[k]) delete h.log[k];
    else h.log[k] = 1;
    stamp(h);
    S.commit();
  };
  /** Consecutive scheduled days done. Today only counts once ticked; unticked today doesn't break it. */
  H.streak = (h) => {
    let k = U.today();
    if (!h.log[k]) k = U.addDays(k, -1);
    let n = 0;
    for (let i = 0; i < 3660; i++) {
      if (!H.scheduled(h, k)) {
        k = U.addDays(k, -1);
        continue;
      }
      if (!h.log[k]) break;
      n++;
      k = U.addDays(k, -1);
    }
    return n;
  };
  H.best = (h) => {
    const keys = Object.keys(h.log).sort();
    if (!keys.length) return 0;
    let best = 0;
    let run = 0;
    for (let k = keys[0], today = U.today(); k <= today; k = U.addDays(k, 1)) {
      if (!H.scheduled(h, k)) continue;
      if (h.log[k]) best = Math.max(best, ++run);
      else if (k !== today) run = 0;
    }
    return best;
  };
  H.lastDays = (h, n) => {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const k = U.addDays(U.today(), -i);
      out.push({ key: k, done: !!h.log[k], scheduled: H.scheduled(h, k) });
    }
    return out;
  };
  H.add = (fields) => {
    const h = Object.assign({ id: U.uid(), name: 'New habit', emoji: '✨', days: [0, 1, 2, 3, 4, 5, 6], log: {}, order: S.state.habits.length, archived: false, createdAt: U.now(), updatedAt: U.now() }, fields);
    S.state.habits.push(h);
    S.commit();
    return h;
  };
  H.update = (id, patch) => {
    const h = H.get(id);
    if (h) {
      Object.assign(h, patch);
      stamp(h);
      S.commit();
    }
  };
  H.remove = (id) => {
    S.state.habits = S.state.habits.filter((h) => h.id !== id);
    bury(S.state, 'habits', id, U.now());
    S.commit();
  };
  H.move = (id, dir) => {
    const list = H.list();
    const i = list.findIndex((h) => h.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((h, idx) => h.order !== idx && stamp(Object.assign(h, { order: idx })));
    S.commit();
  };

  /* ================= Goals ================= */
  const G = (S.goals = {});
  G.list = (year) => S.state.goals.filter((g) => !year || g.year === year).sort(byOrder);
  G.get = (id) => S.state.goals.find((g) => g.id === id);
  G.years = () => {
    const ys = new Set(S.state.goals.map((g) => g.year));
    ys.add(U.year(U.today()));
    return [...ys].sort();
  };
  G.progress = (g) => {
    let pct = 0;
    let label = '';
    if (g.mode === 'milestones') {
      const n = g.milestones.length;
      const d = g.milestones.filter((m) => m.done).length;
      pct = n ? (d / n) * 100 : 0;
      label = n ? `${d} of ${n} milestones` : 'Add milestones to track progress';
    } else if (g.mode === 'metric') {
      const { current = 0, target = 0, unit = '' } = g.metric || {};
      pct = target ? (current / target) * 100 : 0;
      label = `${U.num(current)} / ${U.num(target)}${unit ? ' ' + unit : ''}`;
    } else if (g.mode === 'revenue') {
      const st = R.stats(g.year);
      pct = st.target ? (st.ytd / st.target) * 100 : 0;
      label = st.target ? `${U.money(st.ytd, true)} of ${U.money(st.target, true)} · from Revenue` : `Set a ${g.year} revenue target`;
    } else {
      pct = Number(g.manual) || 0;
      label = 'Manual progress';
    }
    return { pct: U.clamp(pct, 0, 100), label };
  };
  /** done · overdue · on-track · at-risk (progress vs. time elapsed toward the target date). */
  G.status = (g) => {
    const { pct } = G.progress(g);
    if (pct >= 100) return 'done';
    const today = U.today();
    const end = g.targetDate || `${g.year}-12-31`;
    if (end < today) return 'overdue';
    const start = g.startDate || `${g.year}-01-01`;
    const total = Math.max(1, U.daysBetween(start, end));
    const expected = U.clamp((U.daysBetween(start, today) / total) * 100, 0, 100);
    return pct + 10 >= expected ? 'on-track' : 'at-risk';
  };
  G.add = (fields) => {
    const year = (fields && fields.year) || U.year(U.today());
    const g = Object.assign(
      {
        id: U.uid(), title: '', notes: '', category: 'Business', color: U.GOAL_COLORS[S.state.goals.length % U.GOAL_COLORS.length],
        year, startDate: `${year}-01-01`, targetDate: `${year}-12-31`, mode: 'milestones', metric: { current: 0, target: 10, unit: '' },
        manual: 0, milestones: [], order: S.state.goals.length, createdAt: U.now(), updatedAt: U.now(),
      },
      fields
    );
    S.state.goals.push(g);
    S.commit();
    return g;
  };
  G.update = (id, patch) => {
    const g = G.get(id);
    if (!g) return;
    Object.assign(g, patch);
    if (patch.targetDate) g.year = U.year(patch.targetDate);
    stamp(g);
    S.commit();
  };
  G.setMetric = (id, patch) => {
    const g = G.get(id);
    if (!g) return;
    g.metric = Object.assign({}, g.metric, patch);
    stamp(g);
    S.commit();
  };
  G.remove = (id) => {
    S.state.goals = S.state.goals.filter((g) => g.id !== id);
    bury(S.state, 'goals', id, U.now());
    S.state.tasks.forEach((t) => {
      if (t.goalId === id) stamp(Object.assign(t, { goalId: null }));
    });
    S.commit();
  };
  G.addMilestone = (id, title) => {
    const g = G.get(id);
    if (!g || !title.trim()) return;
    g.milestones.push({ id: U.uid(), title: title.trim(), done: false, doneAt: null });
    stamp(g);
    S.commit();
  };
  G.toggleMilestone = (id, mid) => {
    const g = G.get(id);
    const m = g && g.milestones.find((x) => x.id === mid);
    if (!m) return;
    m.done = !m.done;
    m.doneAt = m.done ? U.now() : null;
    stamp(g);
    S.commit();
  };
  G.renameMilestone = (id, mid, title) => {
    const g = G.get(id);
    const m = g && g.milestones.find((x) => x.id === mid);
    if (!m || !title.trim()) return;
    m.title = title.trim();
    stamp(g);
    S.commit();
  };
  G.removeMilestone = (id, mid) => {
    const g = G.get(id);
    if (!g) return;
    g.milestones = g.milestones.filter((x) => x.id !== mid);
    stamp(g);
    S.commit();
  };

  /* ================= Revenue ================= */
  const R = (S.revenue = {});
  R.target = (y) => Number(S.state.revenue.targets[y]) || 0;
  R.setTarget = (y, v) => {
    S.state.revenue.targets[y] = Math.max(0, Math.round(v));
    S.state.revenue.targetsAt[y] = U.now();
    S.commit();
  };
  R.entries = (y) =>
    S.state.revenue.entries
      .filter((e) => !y || U.year(e.date) === y)
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  R.months = (y) => {
    const out = new Array(12).fill(0);
    S.state.revenue.entries.forEach((e) => {
      if (U.year(e.date) === y) out[U.month(e.date)] += Number(e.amount) || 0;
    });
    return out;
  };
  R.ytd = (y) => U.sum(R.months(y));
  R.years = () => {
    const ys = new Set([U.year(U.today())]);
    S.state.revenue.entries.forEach((e) => ys.add(U.year(e.date)));
    Object.keys(S.state.revenue.targets).forEach((y) => ys.add(Number(y)));
    return [...ys].sort();
  };
  /** Trailing 12 months: this month (to date) plus the 11 before it. */
  R.ttm = () => {
    const today = U.today();
    const start = U.addMonths(today.slice(0, 8) + '01', -11);
    return U.sum(S.state.revenue.entries.filter((e) => e.date >= start && e.date <= today).map((e) => Number(e.amount) || 0));
  };
  R.addEntry = (fields) => {
    const e = Object.assign({ id: U.uid(), date: U.today(), amount: 0, note: '', createdAt: U.now(), updatedAt: U.now() }, fields);
    S.state.revenue.entries.push(e);
    S.commit();
    return e;
  };
  R.removeEntry = (id) => {
    S.state.revenue.entries = S.state.revenue.entries.filter((e) => e.id !== id);
    bury(S.state, 'entries', id, U.now());
    S.commit();
  };
  /** Editing a month total records the difference as an adjustment entry, so history stays intact. */
  R.setMonth = (y, m, value) => {
    const diff = Math.round(value) - R.months(y)[m];
    if (!diff) return;
    const today = U.today();
    const isCurrent = U.year(today) === y && U.month(today) === m;
    const date = isCurrent ? today : `${y}-${String(m + 1).padStart(2, '0')}-${String(U.daysInMonth(y, m)).padStart(2, '0')}`;
    R.addEntry({ date, amount: diff, note: 'Month total adjusted', adjustment: true });
  };
  R.stats = (y) => {
    const months = R.months(y);
    const ytd = U.sum(months);
    const target = R.target(y);
    const today = U.today();
    const cy = U.year(today);
    const isCurrent = y === cy;
    const f = y < cy ? 1 : y > cy ? 0 : U.dayOfYear(today) / U.daysInYear(y);
    const expected = target * f;
    const daysLeft = isCurrent ? U.daysInYear(y) - U.dayOfYear(today) + 1 : y > cy ? U.daysInYear(y) : 0;
    const gap = Math.max(0, target - ytd);
    const monthsLeft = daysLeft / (U.daysInYear(y) / 12);
    return {
      year: y, months, ytd, target, f, expected, daysLeft, gap,
      pct: target ? (ytd / target) * 100 : 0,
      pace: ytd - expected,
      projected: f > 0 ? ytd / f : 0,
      avgMonth: f > 0 ? ytd / (f * 12) : 0,
      neededMonth: monthsLeft > 0 ? gap / Math.max(monthsLeft, 1 / 12) : 0,
      isCurrent, isPast: y < cy, isFuture: y > cy, currentMonth: isCurrent ? U.month(today) : y < cy ? 11 : -1,
    };
  };

  /* ================= Roadmap ================= */
  const RM = (S.roadmap = {});
  RM.list = () =>
    S.state.roadmap.slice().sort((a, b) => {
      const av = a.kind === 'revenue' ? Number(a.amount) || 0 : Infinity;
      const bv = b.kind === 'revenue' ? Number(b.amount) || 0 : Infinity;
      return av - bv || byOrder(a, b);
    });
  RM.get = (id) => S.state.roadmap.find((m) => m.id === id);
  RM.basisValue = () => (S.state.settings.roadmapBasis === 'ytd' ? R.ytd(U.year(U.today())) : R.ttm());
  RM.compute = () => {
    const value = RM.basisValue();
    let currentFound = false;
    const items = RM.list().map((m) => {
      const actionsDone = m.actions.filter((a) => a.done).length;
      let pct;
      let achieved;
      if (m.kind === 'revenue') {
        pct = m.amount ? U.clamp((value / m.amount) * 100, 0, 100) : 0;
        achieved = !!m.amount && value >= m.amount;
      } else {
        pct = m.actions.length ? (actionsDone / m.actions.length) * 100 : 0;
        achieved = m.actions.length > 0 && actionsDone === m.actions.length;
      }
      let status = 'upcoming';
      if (achieved) status = 'achieved';
      else if (!currentFound) {
        status = 'current';
        currentFound = true;
      }
      return Object.assign({}, m, { pct, achieved, status, actionsDone });
    });
    const currentIndex = items.findIndex((m) => m.status === 'current');
    return { value, items, current: items[currentIndex] || null, currentIndex, achievedCount: items.filter((m) => m.achieved).length };
  };
  RM.add = (fields) => {
    const m = Object.assign({ id: U.uid(), title: 'New milestone', kind: 'revenue', amount: 0, targetYear: U.year(U.today()) + 1, summary: '', notes: '', actions: [], order: S.state.roadmap.length, createdAt: U.now(), updatedAt: U.now() }, fields);
    S.state.roadmap.push(m);
    S.commit();
    return m;
  };
  RM.update = (id, patch) => {
    const m = RM.get(id);
    if (m) {
      Object.assign(m, patch);
      stamp(m);
      S.commit();
    }
  };
  RM.remove = (id) => {
    S.state.roadmap = S.state.roadmap.filter((m) => m.id !== id);
    bury(S.state, 'roadmap', id, U.now());
    S.commit();
  };
  RM.addAction = (id, text) => {
    const m = RM.get(id);
    if (!m || !text.trim()) return;
    m.actions.push({ id: U.uid(), text: text.trim(), done: false });
    stamp(m);
    S.commit();
  };
  RM.toggleAction = (id, aid) => {
    const m = RM.get(id);
    const a = m && m.actions.find((x) => x.id === aid);
    if (!a) return;
    a.done = !a.done;
    stamp(m);
    S.commit();
  };
  RM.removeAction = (id, aid) => {
    const m = RM.get(id);
    if (!m) return;
    m.actions = m.actions.filter((x) => x.id !== aid);
    stamp(m);
    S.commit();
  };
})();
