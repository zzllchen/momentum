/* Momentum — yearly goals with progress, milestones, numeric targets and linked tasks. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const esc = U.esc;
  const MODES = [
    ['milestones', 'Milestones'],
    ['metric', 'Number'],
    ['revenue', 'Revenue'],
    ['manual', 'Manual %'],
  ];
  const CATEGORIES = ['Business', 'Sales', 'Team', 'Finance', 'Marketing', 'Personal', 'Health', 'Learning'];

  M.views.goals = {
    render() {
      const today = U.today();
      const Y = M.ui.goalYear || U.year(today);
      const goals = S.goals.list(Y);
      const stats = goals.map((g) => ({ g, p: S.goals.progress(g).pct, st: S.goals.status(g) }));
      const avg = stats.length ? U.sum(stats.map((s) => s.p)) / stats.length : 0;
      const count = (k) => stats.filter((s) => s.st === k).length;
      return `
        <header class="view-head">
          <div><p class="eyebrow">Yearly goals</p><h1 class="title">Goals</h1></div>
          <div class="head-actions">
            <div class="stepper" role="group" aria-label="Year">
              <button data-act="goal-year" data-d="-1" aria-label="Previous year">${M.icon('chevL')}</button><span>${Y}</span><button data-act="goal-year" data-d="1" aria-label="Next year">${M.icon('chevR')}</button>
            </div>
            <button class="btn btn-primary" data-act="goal-new" aria-label="New goal">${M.icon('plus')}<span class="only-desktop">New goal</span></button>
            <button class="icon-btn only-mobile" data-act="open-settings" aria-label="Settings">${M.icon('settings')}</button>
          </div>
        </header>
        ${goals.length
          ? `<div class="card goal-summary">
              ${M.h.ring(avg, 'goals-avg-' + Y, { cls: 'lg', label: `${Math.round(avg)}%` })}
              <div class="facts">
                <div class="fact"><b>${goals.length}</b><span>Goals</span></div>
                <div class="fact"><b>${count('done')}</b><span>Achieved</span></div>
                <div class="fact"><b>${count('on-track')}</b><span>On track</span></div>
                <div class="fact"><b>${count('at-risk') + count('overdue')}</b><span>Need attention</span></div>
              </div>
            </div>
            <div class="goal-grid">${stats.map((s) => goalCard(s.g)).join('')}</div>`
          : M.h.empty('target', `No goals for ${Y} yet`, 'Set 3–6 goals that would make this year a success, then break each one into milestones.', '<button class="btn btn-primary" data-act="goal-new">' + M.icon('plus') + 'New goal</button>')}`;
    },
  };

  function goalCard(g) {
    const p = S.goals.progress(g);
    const st = S.goals.status(g);
    const daysLeft = U.daysBetween(U.today(), g.targetDate);
    const when = st === 'done' ? 'Done' : daysLeft < 0 ? `${-daysLeft}d overdue` : daysLeft === 0 ? 'Due today' : `${daysLeft}d left`;
    const openTasks = S.tasks.forGoal(g.id).filter((t) => !t.done).length;
    let extra = '';
    if (g.mode === 'milestones' && g.milestones.length) {
      extra = `<ul class="ms-list">${g.milestones.slice(0, 6).map((m) => `<li class="ms${m.done ? ' done' : ''}">
          <button class="ms-check" data-act="ms-toggle" data-id="${g.id}" data-mid="${m.id}" aria-pressed="${m.done}" aria-label="${m.done ? 'Undo' : 'Complete'}: ${esc(m.title)}"><span>${M.icon('check')}</span></button>
          <span class="ms-text">${esc(m.title)}</span></li>`).join('')}</ul>
        ${g.milestones.length > 6 ? `<button class="link-btn" data-act="goal-open" data-id="${g.id}">+${g.milestones.length - 6} more</button>` : ''}`;
    } else if (g.mode === 'metric') {
      extra = `<div style="display:flex;align-items:center;gap:10px">
          <button class="icon-btn sm bordered" data-act="goal-step" data-id="${g.id}" data-d="-1" aria-label="Decrease">−</button>
          <span class="num" style="font-weight:700">${U.num(g.metric.current)}</span><span class="muted small">of ${U.num(g.metric.target)} ${esc(g.metric.unit || '')}</span>
          <button class="icon-btn sm bordered" data-act="goal-step" data-id="${g.id}" data-d="1" aria-label="Increase">+</button>
        </div>`;
    } else if (g.mode === 'revenue') {
      extra = `<a class="link-btn" href="#/revenue" style="align-self:flex-start">${M.icon('trend')}Open revenue tracker</a>`;
    }
    return `<article class="card goal-card" style="--gc:${g.color}">
        <div class="goal-top"><span class="goal-cat"><i></i>${esc(g.category || 'Goal')}</span>${M.h.pill(st)}</div>
        <button class="goal-title" data-act="goal-open" data-id="${g.id}">${esc(g.title || 'Untitled goal')}</button>
        <div class="goal-progress">${M.h.bar(p.pct, 'g-' + g.id, { color: g.color, label: `${g.title} progress` })}<span class="goal-pct">${Math.round(p.pct)}%</span></div>
        <div class="goal-sub"><span>${g.mode === 'metric' ? '' : esc(p.label)}</span><span>by ${U.fmtDate(g.targetDate, { weekday: false, year: false })} · ${when}</span></div>
        ${extra}
        <div class="goal-foot"><span>${openTasks ? U.plural(openTasks, 'open task') : 'No open tasks'}</span><button class="link-btn" data-act="goal-open" data-id="${g.id}">Details${M.icon('chevR')}</button></div>
      </article>`;
  }

  /* ---------------- Goal sheet ---------------- */
  M.openGoal = (id, isNew) =>
    M.sheet.open({
      id: 'goal',
      label: 'Goal details',
      render: () => goalSheet(id),
      focus: isNew ? '#gs-title' : null,
      onClose: () => {
        const g = S.goals.get(id);
        if (g && !g.title.trim()) S.goals.remove(id);
      },
    });

  function goalSheet(id) {
    const g = S.goals.get(id);
    if (!g) return null;
    M.ui.sheetGoalId = id;
    const p = S.goals.progress(g);
    const tasks = S.tasks.forGoal(g.id).sort((a, b) => Number(a.done) - Number(b.done) || S.byOrder(a, b));
    let modeFields = '';
    if (g.mode === 'milestones') {
      modeFields = `<div class="field full"><span class="field-label">Milestones</span>
          <ul class="ms-list" style="--gc:${g.color}">${g.milestones.map((m) => `<li class="ms${m.done ? ' done' : ''}">
              <button class="ms-check" data-act="ms-toggle" data-id="${g.id}" data-mid="${m.id}" aria-pressed="${m.done}" aria-label="${m.done ? 'Undo' : 'Complete'} milestone"><span>${M.icon('check')}</span></button>
              <input class="ms-input" id="ms-${m.id}" value="${esc(m.title)}" data-change="ms-rename" data-id="${g.id}" data-mid="${m.id}" aria-label="Milestone name">
              <button class="icon-btn sm" data-act="ms-delete" data-id="${g.id}" data-mid="${m.id}" aria-label="Delete milestone">${M.icon('x')}</button>
            </li>`).join('')}</ul>
          <div class="add-row"><input class="input" id="gs-ms-new" placeholder="Add a milestone and press Enter" data-enter="ms-add" data-id="${g.id}" autocomplete="off" enterkeyhint="done"></div>
        </div>`;
    } else if (g.mode === 'metric') {
      modeFields = `
        <div class="field"><label for="gs-cur">Current</label><input class="input" id="gs-cur" inputmode="decimal" value="${g.metric.current}" data-change="goal-metric" data-field="current" data-id="${g.id}"></div>
        <div class="field"><label for="gs-tgt">Target</label><input class="input" id="gs-tgt" inputmode="decimal" value="${g.metric.target}" data-change="goal-metric" data-field="target" data-id="${g.id}"></div>
        <div class="field full"><label for="gs-unit">Unit</label><input class="input" id="gs-unit" value="${esc(g.metric.unit || '')}" placeholder="e.g. customers, orders, books" data-change="goal-metric" data-field="unit" data-id="${g.id}"></div>`;
    } else if (g.mode === 'revenue') {
      const st = S.revenue.stats(g.year);
      modeFields = `<div class="field full"><p class="muted" style="margin:0">Progress follows your ${g.year} revenue target in the Revenue tracker — currently <b style="color:var(--text)">${U.money(st.ytd)}</b> of <b style="color:var(--text)">${st.target ? U.money(st.target) : 'no target set'}</b>. <a href="#/revenue" data-act="sheet-close-nav" data-href="#/revenue">Open Revenue</a></p></div>`;
    } else {
      modeFields = `<div class="field full"><label for="gs-manual">Progress: <b id="gs-manual-v" style="color:var(--text)">${Math.round(g.manual || 0)}%</b></label>
          <input type="range" id="gs-manual" min="0" max="100" step="5" value="${g.manual || 0}" data-input="goal-manual-live" data-change="goal-manual" data-id="${g.id}"></div>`;
    }
    return `
      <div class="sheet-head">
        <label class="sr-only" for="gs-title">Goal</label>
        <textarea id="gs-title" class="title-input" rows="1" data-autogrow data-change="goal-field" data-field="title" data-id="${g.id}" placeholder="What do you want to achieve?">${esc(g.title)}</textarea>
        <button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button>
      </div>
      <div class="goal-progress" style="margin:0 0 20px">${M.h.bar(p.pct, 'gs-' + g.id, { color: g.color, cls: 'thick', label: 'Goal progress' })}<span class="goal-pct">${Math.round(p.pct)}%</span></div>
      <div class="field-grid">
        <div class="field"><label for="gs-cat">Category</label><input class="input" id="gs-cat" list="gs-cats" value="${esc(g.category || '')}" data-change="goal-field" data-field="category" data-id="${g.id}"><datalist id="gs-cats">${CATEGORIES.map((c) => `<option value="${c}">`).join('')}</datalist></div>
        <div class="field"><label for="gs-date">Target date</label><input type="date" class="input" id="gs-date" value="${g.targetDate}" data-change="goal-field" data-field="targetDate" data-id="${g.id}"></div>
        <div class="field full"><span class="field-label">Colour</span><div class="swatches">${U.GOAL_COLORS.map((c) => `<button class="swatch${g.color === c ? ' on' : ''}" style="--c:${c}" data-act="goal-color" data-id="${g.id}" data-v="${c}" aria-pressed="${g.color === c}" aria-label="Colour">${M.icon('check')}</button>`).join('')}</div></div>
        <div class="field full"><span class="field-label">Track progress by</span>
          <div class="segmented block sm" role="group">${MODES.map(([v, l]) => `<button class="${g.mode === v ? 'on' : ''}" data-act="goal-mode" data-id="${g.id}" data-v="${v}" aria-pressed="${g.mode === v}">${l}</button>`).join('')}</div>
        </div>
        ${modeFields}
      </div>
      <div class="sheet-section"><h3>Notes</h3>
        <textarea class="input" id="gs-notes" data-autogrow data-change="goal-field" data-field="notes" data-id="${g.id}" placeholder="Why this matters and what success looks like…">${esc(g.notes || '')}</textarea>
      </div>
      <div class="sheet-section"><h3>Linked tasks <span>${tasks.filter((t) => !t.done).length} open</span></h3>
        ${tasks.length ? `<ul class="task-list" style="margin-bottom:10px">${tasks.slice(0, 12).map((t) => M.taskRow(t)).join('')}</ul>` : ''}
        <form class="add-row" data-submit="goal-task-add" data-id="${g.id}">
          <label class="sr-only" for="gs-task">Add a task for this goal</label>
          <input class="input" id="gs-task" placeholder="Add a task, e.g. Call bank fri p2" autocomplete="off" enterkeyhint="done">
          <button class="btn" type="submit">${M.icon('plus')}Add</button>
        </form>
      </div>
      <div class="sheet-foot">
        <button class="btn btn-ghost danger" data-act="goal-delete" data-id="${g.id}">${M.icon('trash')}Delete</button>
        <span class="grow"></span>
        <button class="btn btn-primary" data-act="sheet-close">Done</button>
      </div>`;
  }

  M.on.change['goal-field'] = (el) => {
    const g = S.goals.get(el.dataset.id);
    if (!g) return;
    const f = el.dataset.field;
    let v = el.value;
    if (f === 'title') v = v.replace(/\s+/g, ' ').trim();
    if (f === 'targetDate' && !v) return M.sheet.refresh();
    if (g[f] === v) return;
    S.goals.update(g.id, { [f]: v });
  };
  M.on.change['goal-metric'] = (el) => {
    const f = el.dataset.field;
    if (f === 'unit') return S.goals.setMetric(el.dataset.id, { unit: el.value.trim() });
    const n = U.parseAmount(el.value);
    if (isNaN(n)) return M.sheet.refresh();
    S.goals.setMetric(el.dataset.id, { [f]: n });
  };
  M.on.input['goal-manual-live'] = (el) => {
    const out = document.getElementById('gs-manual-v');
    if (out) out.textContent = el.value + '%';
  };
  M.on.change['goal-manual'] = (el) => S.goals.update(el.dataset.id, { manual: Number(el.value) });
  M.on.change['ms-rename'] = (el) => S.goals.renameMilestone(el.dataset.id, el.dataset.mid, el.value);
  M.on.enter['ms-add'] = (el) => {
    const v = el.value.trim();
    if (!v) return;
    el.value = '';
    S.goals.addMilestone(el.dataset.id, v);
  };
  M.on.submit['goal-task-add'] = (form) => {
    const input = form.querySelector('input');
    const raw = input.value.trim();
    if (!raw) return;
    input.value = '';
    const r = M.parseQuickAdd(raw);
    S.tasks.add({ title: r.title, due: r.due, priority: r.priority, tags: r.tags, recur: r.recur, goalId: form.dataset.id }, 'bottom');
  };

  Object.assign(M.on.click, {
    'goal-year': (el) => {
      M.ui.goalYear = (M.ui.goalYear || U.year(U.today())) + Number(el.dataset.d);
      M.app.refresh(true);
    },
    'goal-new': () => {
      const Y = M.ui.goalYear || U.year(U.today());
      const g = S.goals.add({ year: Y, startDate: Y === U.year(U.today()) ? U.today() : `${Y}-01-01`, targetDate: `${Y}-12-31` });
      M.openGoal(g.id, true);
    },
    'goal-open': (el) => M.openGoal(el.dataset.id),
    'goal-color': (el) => S.goals.update(el.dataset.id, { color: el.dataset.v }),
    'goal-mode': (el) => S.goals.update(el.dataset.id, { mode: el.dataset.v }),
    'goal-step': (el) => {
      const g = S.goals.get(el.dataset.id);
      if (g) S.goals.setMetric(g.id, { current: Math.max(0, (Number(g.metric.current) || 0) + Number(el.dataset.d)) });
    },
    'ms-toggle': (el) => {
      const g = S.goals.get(el.dataset.id);
      const m = g && g.milestones.find((x) => x.id === el.dataset.mid);
      if (m && !m.done) U.haptic();
      S.goals.toggleMilestone(el.dataset.id, el.dataset.mid);
      const after = S.goals.get(el.dataset.id);
      if (after && S.goals.progress(after).pct >= 100 && m && !m.done) M.toast(`Goal achieved: ${after.title} 🎉`);
    },
    'ms-delete': (el) => S.goals.removeMilestone(el.dataset.id, el.dataset.mid),
    'goal-delete': async (el) => {
      const g = S.goals.get(el.dataset.id);
      if (!g) return;
      const ok = await M.confirm({ title: 'Delete this goal?', message: `“${g.title || 'Untitled goal'}” will be removed. Linked tasks stay, just unlinked.`, confirm: 'Delete', danger: true });
      if (!ok) return;
      const snap = S.snapshot();
      M.sheet.close();
      S.goals.remove(g.id);
      M.toast('Goal deleted', { undo: () => S.restore(snap) });
    },
    'sheet-close-nav': (el) => {
      M.sheet.close();
      location.hash = el.dataset.href;
    },
  });
})();
