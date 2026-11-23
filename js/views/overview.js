/* Momentum — Overview dashboard: today, habits, revenue vs target, next milestone, goals. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const esc = U.esc;

  M.views.overview = {
    wide: true,
    render() {
      const today = U.today();
      const Y = U.year(today);
      const name = S.state.settings.name;
      const overdue = S.tasks.overdue();
      const todays = S.tasks.today();
      const open = overdue.concat(todays);
      const doneToday = S.tasks.doneOn(today);
      const total = open.length + doneToday.length;
      const habits = S.habits.list();
      const habitsDone = habits.filter((h) => h.log[today]).length;
      const rev = S.revenue.stats(Y);
      const rm = S.roadmap.compute();
      const goals = S.goals.list(Y);

      const bits = [];
      bits.push(open.length ? `${U.plural(open.length, 'task')} left today` : total ? 'today’s list is clear' : 'nothing scheduled today');
      if (habits.length) bits.push(`${habitsDone} of ${habits.length} habits done`);
      if (rev.target) bits.push(`${Math.round(rev.pct)}% of the ${Y} revenue target`);
      const summary = bits.join(' · ');

      const paceState = paceStatus(rev);

      return `
        <header class="view-head ov-hero">
          <div>
            <p class="eyebrow">${esc(U.longDate())}</p>
            <h1 class="title">${esc(U.greeting())}${name ? `, ${esc(name)}` : ''}</h1>
            <p class="ov-summary">${esc(summary.charAt(0).toUpperCase() + summary.slice(1))}.</p>
          </div>
          <div class="head-actions"><button class="icon-btn only-mobile" data-act="open-settings" aria-label="Settings">${M.icon('settings')}</button></div>
        </header>

        <div class="ov-grid">
          <section class="card span-7" aria-label="Today">
            <div class="card-head"><h2 class="card-title">${M.icon('today')}Today</h2><a class="link-btn" href="#/today">Open${M.icon('chevR')}</a></div>
            <div class="ov-today-top">
              ${M.h.ring(total ? (doneToday.length / total) * 100 : 0, 'ov-today', { cls: 'md', label: total ? `${Math.round((doneToday.length / total) * 100)}%` : '–', color: 'var(--good-mark)' })}
              <div><div class="ov-big">${doneToday.length} of ${total} done</div><div class="muted small">${overdue.length ? `<span style="color:var(--bad);font-weight:650">${overdue.length} overdue</span> · ` : ''}${todays.length} due today</div></div>
            </div>
            ${open.length
              ? `<ul class="task-list mini-list" style="border:0;box-shadow:none">${open.slice(0, 5).map((t) => M.taskRow(t, { hideToday: true })).join('')}</ul>
                 ${open.length > 5 ? `<a class="link-btn" href="#/today" style="margin-top:6px">+${open.length - 5} more</a>` : ''}`
              : `<p class="muted" style="margin:6px 0 0">All clear. ${doneToday.length ? 'Great work today.' : 'Add tasks from the Today screen.'}</p>`}
          </section>

          <section class="card span-5" aria-label="Habits">
            <div class="card-head"><h2 class="card-title">${M.icon('flame')}Habit streaks</h2><span class="muted small">${habitsDone}/${habits.length} today</span></div>
            ${habits.length
              ? `<div class="habit-lines">${habits.map((h) => {
                  const done = !!h.log[today];
                  const st = S.habits.streak(h);
                  const week = S.habits.lastDays(h, 7).map((d) => `<i class="${d.done ? 'on' : d.scheduled ? '' : 'rest'}"></i>`).join('');
                  return `<button class="habit-line${done ? ' done' : ''}" data-act="habit-toggle" data-id="${h.id}" aria-pressed="${done}" aria-label="${esc(h.name)}, ${st} day streak">
                      <span class="habit-emoji" aria-hidden="true">${esc(h.emoji)}</span>
                      <span class="nm">${esc(h.name)}</span>
                      <span class="week-dots" aria-hidden="true">${week}</span>
                      <span class="streak${st ? ' hot' : ''}" style="min-width:38px;justify-content:flex-end">${M.icon('flame')}${st}</span>
                      <span class="habit-check">${M.icon('check')}</span>
                    </button>`;
                }).join('')}</div>`
              : `<p class="muted">No habits yet. <button class="link-btn" data-act="habits-manage" style="margin:0">Add one</button></p>`}
          </section>

          <a class="card span-7" href="#/revenue" aria-label="Revenue ${Y}">
            <div class="card-head"><h2 class="card-title">${M.icon('trend')}Revenue ${Y}</h2>${rev.target ? M.h.pill(paceState) : ''}</div>
            <div class="rev-mini">
              <div>
                <div class="ov-big" style="font-size:28px">${U.money(rev.ytd, true)}</div>
                <div class="muted small">${rev.target ? `${Math.round(rev.pct)}% of ${U.money(rev.target, true)} target` : 'No target set yet'}</div>
              </div>
              ${M.charts.spark(rev.months, rev.currentMonth)}
            </div>
            ${rev.target ? `<div style="margin-top:14px">${M.h.bar(rev.pct, 'ov-rev', { cls: 'thick', marker: rev.isCurrent ? rev.f * 100 : null, markerLabel: 'Expected by today', label: 'Revenue vs target' })}</div>
              <div class="kv"><span>Gap remaining</span><b>${U.money(rev.gap, true)}</b></div>
              ${rev.isCurrent && rev.gap ? `<div class="kv"><span>Needed per month</span><b>${U.money(rev.neededMonth, true)}</b></div>` : ''}` : ''}
          </a>

          <a class="card span-5" href="#/roadmap" aria-label="Next milestone">
            <div class="card-head"><h2 class="card-title">${M.icon('mountain')}Road to RM100M</h2><span class="muted small">Stage ${rm.currentIndex + 1 || rm.items.length} of ${rm.items.length}</span></div>
            ${rm.current
              ? `<div class="muted small">Next milestone</div>
                 <div class="ov-big" style="font-size:26px">${esc(rm.current.title)}</div>
                 <div class="muted small" style="margin-bottom:12px">${esc(rm.current.summary || '')}${rm.current.targetYear ? ` · target ${rm.current.targetYear}` : ''}</div>
                 ${M.h.bar(rm.current.pct, 'ov-rm', { cls: 'thick', label: 'Progress to next milestone' })}
                 <div class="kv"><span>${rm.current.kind === 'revenue' ? (S.state.settings.roadmapBasis === 'ytd' ? 'Sales this year' : 'Last 12 months') : 'Checklist'}</span><b>${rm.current.kind === 'revenue' ? `${U.money(rm.value, true)} · ${Math.floor(rm.current.pct)}%` : `${rm.current.actionsDone}/${rm.current.actions.length}`}</b></div>`
              : '<div class="ov-big">Every milestone achieved 🎉</div>'}
          </a>

          <section class="card span-12" aria-label="Goals">
            <div class="card-head"><h2 class="card-title">${M.icon('target')}${Y} goals</h2><a class="link-btn" href="#/goals">All goals${M.icon('chevR')}</a></div>
            ${goals.length
              ? `<div class="goal-lines">${goals.map((g) => {
                  const p = S.goals.progress(g);
                  const st = S.goals.status(g);
                  return `<button class="goal-line" data-act="goal-open" data-id="${g.id}">
                      <span class="nm"><i style="background:${g.color}"></i>${esc(g.title)}</span>
                      <span class="pc">${st === 'at-risk' || st === 'overdue' ? `<span style="color:var(--warn)" title="At risk">${M.icon('alert')}</span> ` : ''}${Math.round(p.pct)}%</span>
                      ${M.h.bar(p.pct, 'ovg-' + g.id, { cls: 'thin', color: g.color, label: g.title })}
                    </button>`;
                }).join('')}</div>`
              : `<p class="muted">No goals for ${Y} yet. <a href="#/goals">Set your first goal</a>.</p>`}
          </section>
        </div>`;
    },
  };

  /** ahead · slight · behind — compares year-to-date sales with the straight-line target pace. */
  function paceStatus(st) {
    if (!st.isCurrent || !st.expected) return st.pct >= 100 ? 'ahead' : st.isPast ? 'behind' : 'ahead';
    if (st.pace >= 0) return 'ahead';
    return st.pace / st.expected > -0.1 ? 'slight' : 'behind';
  }
  M.paceStatus = paceStatus;
})();
