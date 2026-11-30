/* Momentum — realistic sample data, generated relative to today so it always looks "live". */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;

  // Small seeded random generator so the sample looks the same every time.
  function rng(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const WEEKDAYS = [1, 2, 3, 4, 5];
  const scheduled = (days, k) => days.includes(U.dow(k));

  function habitLog(days, streak, doneToday, rate, seed) {
    const r = rng(seed);
    const log = {};
    const today = U.today();
    if (doneToday) log[today] = 1;
    let k = U.addDays(today, -1);
    for (let n = 0; n < streak; k = U.addDays(k, -1)) {
      if (scheduled(days, k)) {
        log[k] = 1;
        n++;
      }
    }
    while (!scheduled(days, k)) k = U.addDays(k, -1);
    k = U.addDays(k, -1); // the missed day that ended the previous run
    for (let i = 0; i < 75; i++, k = U.addDays(k, -1)) {
      if (scheduled(days, k) && r() < rate) log[k] = 1;
    }
    return log;
  }

  function roadmap(withContent) {
    const y = U.year(U.today());
    const c = (v) => (withContent ? v : []);
    const n = (v) => (withContent ? v : '');
    const a = (text, done) => ({ id: U.uid(), text, done: !!done });
    return [
      {
        title: 'RM1M', summary: 'First RM1 million year', kind: 'revenue', amount: 1e6, targetYear: y,
        notes: n('Prove repeatable demand. Focus on distributors that reorder every month and keep cash flow positive.'),
        actions: c([a('Lock in 3 anchor distributors', true), a('Launch online store', true), a('Close December above RM120K'), a('Hire a second sales executive')]),
      },
      {
        title: 'RM5M', summary: 'Regional scale', kind: 'revenue', amount: 5e6, targetYear: y + 2,
        notes: n('Expand beyond the Klang Valley. Systemise operations so growth does not depend on me.'),
        actions: c([a('Cover Northern and Southern regions'), a('Move to an ERP with monthly management accounts'), a('Build a 10-person team with 2 managers'), a('Secure a trade-financing line')]),
      },
      {
        title: 'RM10M', summary: 'National brand', kind: 'revenue', amount: 1e7, targetYear: y + 3,
        notes: n('Second product line and first export market.'),
        actions: c([a('Launch second product line'), a('Enter first export market (Singapore)'), a('Hire a finance manager / CFO')]),
      },
      {
        title: 'RM50M', summary: 'Regional player', kind: 'revenue', amount: 5e7, targetYear: y + 6,
        notes: n('Presence in three ASEAN markets; consider a strategic acquisition.'),
        actions: c([a('Operate in 3 ASEAN markets'), a('Evaluate a strategic acquisition'), a('Appoint independent board advisors')]),
      },
      {
        title: 'RM100M', summary: 'RM100 million in annual sales', kind: 'revenue', amount: 1e8, targetYear: y + 8,
        notes: n('Sustained profitable growth with a strong management bench.'),
        actions: c([a('Consistent multi-year profit track record'), a('Second-line leadership in every function')]),
      },
      {
        title: 'IPO ready', summary: 'Listing on Bursa Malaysia', kind: 'checklist', amount: null, targetYear: y + 9,
        notes: n('ACE or Main Market. Confirm the current listing requirements with a principal adviser well in advance.'),
        actions: c([
          a('Clean, cloud-based bookkeeping', true),
          a('3+ years of audited accounts'),
          a('Appoint a principal adviser / sponsor'),
          a('Corporate restructuring & clean cap table'),
          a('Board with independent directors & audit committee'),
          a('Internal controls & risk management framework'),
        ]),
      },
    ].map((m, i) => Object.assign({ id: 'rm-' + ['1m', '5m', '10m', '50m', '100m', 'ipo'][i], order: i, createdAt: U.now(), updatedAt: U.now() }, m)); // fixed ids so two devices never duplicate the template
  }

  function create() {
    const today = U.today();
    const Y = U.year(today);
    const curMonth = U.month(today);
    const day = Number(today.slice(8));
    const d = (n) => U.addDays(today, n);
    const at = (daysAgo, hour) => {
      const x = U.parseKey(d(-daysAgo));
      x.setHours(hour, 15);
      return x.toISOString();
    };
    let order = 0;
    const s = M.store.defaults();
    s.meta.sample = true;
    s.settings.name = 'ZL';

    /* ---------- Goals ---------- */
    const goal = (f) => Object.assign({ id: U.uid(), notes: '', year: Y, startDate: `${Y}-01-01`, targetDate: `${Y}-12-31`, manual: 0, milestones: [], metric: { current: 0, target: 0, unit: '' }, order: s.goals.length, createdAt: U.now(), updatedAt: U.now() }, f);
    const ms = (title, done) => ({ id: U.uid(), title, done: !!done, doneAt: done ? U.now() : null });
    const gRevenue = goal({ title: `Hit RM1M revenue in ${Y}`, category: 'Business', color: '#5b5bd6', mode: 'revenue', notes: 'Linked to the Revenue tracker — updates automatically as sales are logged.' });
    const gTeam = goal({ title: 'Build a core team of 5', category: 'Team', color: '#1baf7a', mode: 'metric', metric: { current: 4, target: 5, unit: 'people' }, notes: 'Sales exec, ops coordinator, part-time accounts.' });
    const gOnline = goal({ title: 'Reach 100 online orders a month', category: 'Sales', color: '#2a78d6', mode: 'metric', metric: { current: 64, target: 100, unit: 'orders' }, notes: 'Current: 64 orders last month.' });
    const gInvestor = goal({
      title: 'Get investor-ready', category: 'Finance', color: '#eda100', mode: 'milestones', targetDate: `${Y}-12-31`,
      milestones: [ms('Move bookkeeping to cloud accounting', true), ms('Appoint external auditor', true), ms('Pitch deck v2 with this year’s numbers'), ms('Monthly management accounts'), ms('Set up a data room')],
    });
    const gTrademark = goal({ title: 'Register company trademark (MyIPO)', category: 'Business', color: '#e87ba4', mode: 'milestones', targetDate: `${Y}-09-30`, milestones: [ms('Trademark search', true), ms('File application', true), ms('Respond to examiner', true), ms('Registration granted', true)] });
    const gRun = goal({ title: 'Run a 10K race', category: 'Health', color: '#eb6834', mode: 'milestones', startDate: `${Y}-08-01`, targetDate: `${Y}-12-14`, milestones: [ms('Run 3K without stopping', true), ms('Run 5K under 32 min', true), ms('Run 8K', true), ms('Race day — 10K')] });
    const gRead = goal({ title: 'Read 24 books', category: 'Personal', color: '#6250d6', mode: 'metric', metric: { current: 21, target: 24, unit: 'books' } });
    s.goals = [gRevenue, gTeam, gOnline, gInvestor, gTrademark, gRun, gRead];

    /* ---------- Tasks ---------- */
    const task = (f) => Object.assign({ id: U.uid(), notes: '', priority: 4, due: null, tags: [], goalId: null, recur: null, done: false, doneAt: null, order: order++, createdAt: at(3, 9), updatedAt: U.now() }, f);
    s.tasks = [
      // Today
      task({ title: 'Follow up quotation with Klang Valley distributor', priority: 1, due: today, tags: ['sales'], goalId: gRevenue.id, notes: 'Quote #Q-2291 sent last Tuesday. Offer 2% early-payment discount if they confirm this week.' }),
      task({ title: 'Reply to supplier on Q1 pricing', priority: 2, due: today, tags: ['ops'] }),
      task({ title: 'Review cash flow for the month', priority: 2, due: today, tags: ['finance'], recur: 'monthly' }),
      task({ title: 'Record 2 product demo videos for Instagram', priority: 3, due: today, tags: ['marketing'], goalId: gOnline.id }),
      task({ title: 'Weekly team check-in (15 min)', priority: 3, due: today, tags: ['team'], recur: 'weekly' }),
      task({ title: 'Clear inbox to zero', due: today, tags: ['admin'] }),
      // Overdue
      task({ title: 'Update pitch deck with Q3 numbers', priority: 2, due: d(-1), tags: ['finance'], goalId: gInvestor.id }),
      task({ title: 'Renew domain & email hosting', priority: 3, due: d(-2), tags: ['admin'] }),
      // Upcoming
      task({ title: 'Lunch meeting with potential reseller (Penang)', priority: 2, due: d(1), tags: ['sales'] }),
      task({ title: 'Draft hiring post for sales executive', priority: 3, due: d(2), tags: ['team'], goalId: gTeam.id }),
      task({ title: 'Finalise next year’s budget & revenue target', priority: 1, due: d(3), tags: ['strategy', 'finance'] }),
      task({ title: 'Prepare SST return documents', priority: 2, due: d(5), tags: ['finance'] }),
      task({ title: 'Visit Shah Alam warehouse', due: d(6), tags: ['ops'] }),
      task({ title: 'Book auditor meeting for year-end accounts', priority: 3, due: d(9), tags: ['finance'], goalId: gInvestor.id }),
      task({ title: 'Launch year-end promo campaign', priority: 2, due: d(12), tags: ['marketing'], goalId: gRevenue.id }),
      task({ title: 'Long run — 9K', due: d(4), tags: ['health'], goalId: gRun.id }),
      // Someday
      task({ title: 'Compare ERP options (SQL Account vs AutoCount)', tags: ['ops'], notes: 'Need: multi-location stock, e-Invoice ready, mobile sales app.' }),
      task({ title: 'Write down the 5-year vision on one page', tags: ['strategy'] }),
      // Completed
      task({ title: 'Plan top 3 priorities for the week', done: true, doneAt: at(0, 8), due: today, tags: ['strategy'] }),
      task({ title: 'Send invoice INV-1042', done: true, doneAt: at(0, 10), due: today, priority: 2, tags: ['finance'] }),
      task({ title: 'Close deal with Ipoh retailer', done: true, doneAt: at(1, 16), due: d(-1), priority: 1, tags: ['sales'], goalId: gRevenue.id }),
      task({ title: 'Publish customer case study', done: true, doneAt: at(1, 11), due: d(-1), tags: ['marketing'] }),
      task({ title: 'Submit EPF & SOCSO contributions', done: true, doneAt: at(3, 14), due: d(-3), priority: 2, tags: ['finance'] }),
      task({ title: 'Interview ops coordinator candidate', done: true, doneAt: at(4, 15), due: d(-4), tags: ['team'], goalId: gTeam.id }),
      task({ title: 'Set up WhatsApp Business catalogue', done: true, doneAt: at(6, 20), due: d(-6), tags: ['marketing'] }),
    ];

    /* ---------- Habits ---------- */
    const habit = (name, emoji, days, streak, doneToday, rate, seed) => ({
      id: U.uid(), name, emoji, days, log: habitLog(days, streak, doneToday, rate, seed), order: s.habits.length, archived: false, createdAt: U.now(), updatedAt: U.now(),
    });
    s.habits.push(habit('Plan the day', '🎯', ALL_DAYS, 23, true, 0.85, 11));
    s.habits.push(habit('5 sales follow-ups', '📞', WEEKDAYS, 9, false, 0.75, 22));
    s.habits.push(habit('Exercise 30 min', '💪', ALL_DAYS, 5, false, 0.6, 33));
    s.habits.push(habit('Read 20 pages', '📚', ALL_DAYS, 12, true, 0.7, 44));
    s.habits.push(habit('Review the numbers', '📊', WEEKDAYS, 3, false, 0.65, 55));

    /* ---------- Revenue (RM) ---------- */
    const prev = [28, 31, 35, 33, 38, 41, 44, 46, 49, 52, 58, 66];
    const cur = [62, 58, 71, 69, 76, 81, 78, 88, 92, 97, 101, 118];
    const notes = ['Distributor orders — Klang Valley', 'Online store (website & marketplace)', 'Corporate client — Penang', 'Retail partners — Johor', 'Repeat order — Ipoh retailer', 'Project supply — office fit-out'];
    const entry = (date, amount, note) => ({ id: U.uid(), date, amount, note, createdAt: U.now(), updatedAt: U.now() });
    const mk = (y, m, dd) => `${y}-${String(m + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    prev.forEach((k, m) => s.revenue.entries.push(entry(mk(Y - 1, m, U.daysInMonth(Y - 1, m)), k * 1000, 'Monthly sales total')));
    for (let m = 0; m <= curMonth; m++) {
      const dim = U.daysInMonth(Y, m);
      const partial = m === curMonth ? day / dim : 1;
      const total = Math.round((cur[m] * 1000 * partial) / 100) * 100;
      const splits = [0.52, 0.3, 0.18];
      const days = m === curMonth ? [Math.max(1, Math.round(day * 0.3)), Math.max(1, Math.round(day * 0.65)), day] : [7, 16, 25];
      let used = 0;
      splits.forEach((p, i) => {
        const amt = i === splits.length - 1 ? total - used : Math.round((total * p) / 100) * 100;
        used += amt;
        if (amt > 0) s.revenue.entries.push(entry(mk(Y, m, Math.min(days[i], dim)), amt, notes[(m + i * 2) % notes.length]));
      });
    }
    s.revenue.targets[Y - 1] = 500000;
    s.revenue.targets[Y] = 1000000;
    s.revenue.targets[Y + 1] = 2500000;

    /* ---------- Roadmap ---------- */
    s.roadmap = roadmap(true);
    return s;
  }

  M.sample = { create, roadmap };
})();
