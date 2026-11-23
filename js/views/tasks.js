/* Momentum — Today / Upcoming / Completed, quick add, habits strip, task & habit sheets. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const V = (M.views = M.views || {});
  const esc = U.esc;

  /* ---------------- Rows & cards ---------------- */
  function taskRow(t, o) {
    const opt = o || {};
    const today = U.today();
    const meta = [];
    if (t.due && !opt.hideDue && !(opt.hideToday && t.due === today)) {
      const cls = !t.done && t.due < today ? 'is-overdue' : t.due === today ? 'is-today' : '';
      meta.push(`<span class="meta ${cls}">${M.icon('calendar')}${esc(U.relDay(t.due))}</span>`);
    }
    if (t.recur) meta.push(`<span class="meta" title="Repeats">${M.icon('repeat')}${esc(M.recurLabel(t.recur, t.due))}</span>`);
    if (t.notes) meta.push(`<span class="meta" title="Has notes">${M.icon('note')}<span class="sr-only">Has notes</span></span>`);
    const goal = t.goalId && S.goals.get(t.goalId);
    if (goal) meta.push(`<span class="meta goal">${M.icon('target')}<span>${esc(goal.title)}</span></span>`);
    t.tags.forEach((tag) => meta.push(`<span class="tag"><i style="background:${U.tagColor(tag)}"></i>${esc(tag)}</span>`));
    const isNew = M.ui.newTaskId === t.id;
    return `<li class="task p${t.priority}${t.done ? ' is-done' : ''}${isNew ? ' is-new' : ''}" data-id="${t.id}"${t.done ? '' : ' data-swipe'}>
      ${t.done ? '' : `<div class="task-swipe" aria-hidden="true"><span class="sw-done">${M.icon('check')}Complete</span><span class="sw-snooze">Snooze${M.icon('calendar')}</span></div>`}
      <div class="task-inner">
        <button class="check" data-act="task-toggle" data-id="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Mark as not done' : 'Complete'}: ${esc(t.title)}">${M.icon('check')}</button>
        <button class="task-main" data-act="task-open" data-id="${t.id}" ${opt.sortable ? 'aria-description="Alt+Arrow keys to reorder"' : ''}>
          <span class="task-title"><span>${esc(t.title)}</span></span>
          ${meta.length ? `<span class="task-meta">${meta.join('')}</span>` : ''}
        </button>
        ${opt.sortable ? `<span class="drag-handle" data-drag title="Drag to reorder">${M.icon('grip')}</span>` : ''}
      </div>
    </li>`;
  }
  M.taskRow = taskRow;

  function habitCard(h) {
    const today = U.today();
    const done = !!h.log[today];
    const streak = S.habits.streak(h);
    const rest = !S.habits.scheduled(h, today);
    const week = S.habits.lastDays(h, 7).map((d) => `<i class="${d.done ? 'on' : d.scheduled ? '' : 'rest'}"></i>`).join('');
    return `<button class="habit${done ? ' done' : ''}${rest ? ' rest' : ''}${M.ui.justDone === h.id ? ' just-done' : ''}" data-act="habit-toggle" data-id="${h.id}" aria-pressed="${done}" aria-label="${esc(h.name)}: ${done ? 'done today' : rest ? 'rest day' : 'not done yet'}, ${streak} day streak">
      <span class="habit-top"><span class="habit-emoji" aria-hidden="true">${esc(h.emoji || '✨')}</span><span class="habit-check">${M.icon('check')}</span></span>
      <span class="habit-name">${esc(h.name)}</span>
      <span class="habit-foot"><span class="streak${streak ? ' hot' : ''}" title="Current streak">${M.icon('flame')}${streak}</span><span class="week-dots" title="Last 7 days">${week}</span></span>
    </button>`;
  }
  M.habitCard = habitCard;

  function habitsSection() {
    const hs = S.habits.list();
    if (!hs.length) {
      return `<section class="section"><div class="section-head"><h2>Habits</h2><span class="spacer"></span><button class="link-btn" data-act="habits-manage">${M.icon('plus')}Add habit</button></div></section>`;
    }
    const done = hs.filter((h) => h.log[U.today()]).length;
    return `<section class="section" aria-label="Habits" style="margin-top:4px">
      <div class="section-head"><h2>Habits</h2><span class="count">${done}/${hs.length}</span><span class="spacer"></span><button class="link-btn" data-act="habits-manage">Edit</button></div>
      <div class="habit-row" id="habit-row" data-keep-scroll>${hs.map(habitCard).join('')}</div>
    </section>`;
  }

  function quickAdd(mode) {
    return `<form class="quickadd" data-submit="quickadd" autocomplete="off">
        ${M.icon('plus', 'qa-plus')}
        <label class="sr-only" for="qa-input">Add a task</label>
        <input id="qa-input" data-input="quickadd" data-keep-value placeholder="${mode === 'today' ? 'Add a task for today…' : 'Add a task…'}" enterkeyhint="done" autocomplete="off" autocapitalize="sentences" spellcheck="true">
        <button type="submit" class="qa-submit" aria-label="Add task">${M.icon('arrowR')}</button>
      </form>
      <div class="qa-preview" id="qa-preview" aria-live="polite"></div>
      <p class="qa-hint">Try <code>tmr</code> <code>fri</code> <code>25 dec</code> <code>p1</code> <code>#sales</code> <code>every mon</code></p>`;
  }

  /* ---------------- View ---------------- */
  V.tasks = {
    render(mode) {
      const today = U.today();
      const overdue = S.tasks.overdue();
      const todays = S.tasks.today();
      const doneToday = S.tasks.doneOn(today);
      const total = overdue.length + todays.length + doneToday.length;
      const openCount = overdue.length + todays.length;
      const titles = { today: 'Today', upcoming: 'Upcoming', completed: 'Completed' };
      const eyebrow = mode === 'today' ? U.longDate() : mode === 'upcoming' ? 'Plan ahead' : 'Your wins';
      const head = `<header class="view-head">
          <div><p class="eyebrow">${esc(eyebrow)}</p><h1 class="title">${titles[mode]}</h1></div>
          <div class="head-actions">
            ${mode === 'today' && total ? `<span title="${doneToday.length} of ${total} done today">${M.h.ring(total ? (doneToday.length / total) * 100 : 0, 'today-ring', { label: `${doneToday.length}/${total}`, cls: 'md', color: 'var(--good-mark)' })}</span>` : ''}
            ${mode === 'completed' && S.tasks.completed().length ? '<button class="btn btn-sm btn-ghost" data-act="clear-completed">Clear all</button>' : ''}
            <button class="icon-btn only-mobile" data-act="open-settings" aria-label="Settings">${M.icon('settings')}</button>
          </div>
        </header>
        <nav class="segmented block only-mobile" aria-label="Task views" style="margin-bottom:18px">
          <a href="#/today" class="${mode === 'today' ? 'on' : ''}">Today${openCount ? ` <span class="n">${openCount}</span>` : ''}</a>
          <a href="#/upcoming" class="${mode === 'upcoming' ? 'on' : ''}">Upcoming</a>
          <a href="#/completed" class="${mode === 'completed' ? 'on' : ''}">Completed</a>
        </nav>`;

      let body = '';
      if (mode === 'today') {
        body += habitsSection();
        body += `<div class="section">${quickAdd('today')}</div>`;
        if (overdue.length) {
          body += `<section class="section"><div class="section-head is-bad"><h2>Overdue</h2><span class="count">${overdue.length}</span><span class="spacer"></span><button class="link-btn" data-act="overdue-today">Move to today</button></div>
            <ul class="task-list" data-list="overdue">${overdue.map((t) => taskRow(t)).join('')}</ul></section>`;
        }
        body += `<section class="section">`;
        if (todays.length) {
          body += `<div class="section-head"><h2>Today</h2><span class="count">${todays.length}</span><span class="spacer"></span><span class="sub only-desktop">Drag to reorder</span></div>
            <ul class="task-list" data-sortable data-list="today">${todays.map((t) => taskRow(t, { sortable: true, hideToday: true })).join('')}</ul>`;
        } else if (!overdue.length) {
          body += doneToday.length
            ? M.h.empty('sparkle', 'You’ve cleared today', `${U.plural(doneToday.length, 'task')} done. Enjoy the momentum — or plan ahead in Upcoming.`, '<a class="btn btn-sm" href="#/upcoming">Plan ahead</a>')
            : M.h.empty('sun', 'A clear day', 'Add your first task above. Try “Call supplier p1 #sales”.');
        }
        if (doneToday.length) {
          body += `<button class="done-toggle" data-act="toggle-done-today" aria-expanded="${M.ui.showDoneToday}">${M.icon('done')}<span>${U.plural(doneToday.length, 'task')} completed today</span>${M.icon('chevD', 'chev')}</button>
            ${M.ui.showDoneToday ? `<ul class="task-list done-list">${doneToday.map((t) => taskRow(t, { hideDue: true })).join('')}</ul>` : ''}`;
        }
        body += '</section>';
      } else if (mode === 'upcoming') {
        body += `<div style="margin-bottom:8px">${quickAdd('upcoming')}</div>`;
        body += upcomingBody();
      } else {
        body += completedBody();
      }
      return head + body;
    },
  };

  function upcomingBody() {
    const today = U.today();
    const up = S.tasks.upcoming();
    const someday = S.tasks.someday();
    const groups = new Map();
    up.forEach((t) => {
      if (!groups.has(t.due)) groups.set(t.due, []);
      groups.get(t.due).push(t);
    });
    let strip = '<div class="week-strip" role="list">';
    for (let i = 0; i < 7; i++) {
      const k = U.addDays(today, i);
      const n = i === 0 ? S.tasks.today().length + S.tasks.overdue().length : (groups.get(k) || []).length;
      const dots = '<i></i>'.repeat(Math.min(n, 3));
      strip += i === 0
        ? `<a class="week-day today" href="#/today" role="listitem" aria-label="Today, ${n} tasks">${U.DOW[U.dow(k)]}<b>${Number(k.slice(8))}</b><span class="dots">${dots}</span></a>`
        : `<button class="week-day" data-act="scroll-to" data-target="d-${k}" role="listitem" aria-label="${U.DOW_LONG[U.dow(k)]}, ${n} tasks" ${n ? '' : 'disabled'}>${U.DOW[U.dow(k)]}<b>${Number(k.slice(8))}</b><span class="dots">${dots}</span></button>`;
    }
    strip += '</div>';
    if (!up.length && !someday.length) return strip + `<div class="section">${M.h.empty('upcoming', 'Nothing planned yet', 'Add a task with a date, like “Send proposal fri” or “Board meeting 15 dec”.')}</div>`;
    let html = strip;
    groups.forEach((list, k) => {
      const diff = U.daysBetween(today, k);
      html += `<div class="date-head" id="d-${k}"><h3>${esc(U.relDay(k))}</h3><span>${diff < 7 ? U.fmtDate(k, { weekday: false }) : U.DOW_LONG[U.dow(k)]}</span></div>
        <ul class="task-list" data-sortable data-list="d-${k}">${list.map((t) => taskRow(t, { sortable: true, hideDue: true })).join('')}</ul>`;
    });
    if (someday.length) {
      html += `<div class="date-head"><h3>No date</h3><span>Anytime</span></div>
        <ul class="task-list" data-sortable data-list="someday">${someday.map((t) => taskRow(t, { sortable: true })).join('')}</ul>`;
    }
    return html;
  }

  function completedBody() {
    const all = S.tasks.completed();
    if (!all.length) return M.h.empty('done', 'No completed tasks yet', 'Tick something off on Today and it will show up here.');
    const weekAgo = U.addDays(U.today(), -6);
    const week = all.filter((t) => U.keyFromIso(t.doneAt) >= weekAgo).length;
    const groups = new Map();
    all.slice(0, 400).forEach((t) => {
      const k = U.keyFromIso(t.doneAt);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    });
    let html = `<p class="muted" style="margin:0 2px 4px">${U.plural(week, 'task')} completed in the last 7 days.</p>`;
    groups.forEach((list, k) => {
      html += `<div class="date-head"><h3>${esc(U.relDay(k))}</h3><span>${U.fmtDate(k)} · ${list.length}</span></div>
        <ul class="task-list done-list">${list.map((t) => taskRow(t, { hideDue: true })).join('')}</ul>`;
    });
    return html;
  }

  /* ---------------- Task actions (also used by swipe gestures) ---------------- */
  function collapse(row, cb) {
    row.style.height = row.offsetHeight + 'px';
    row.classList.add('collapsing');
    void row.offsetHeight;
    row.style.height = '0px';
    row.style.opacity = '0';
    setTimeout(cb, 290);
  }
  M.tasksUI = {
    complete(id, row, viaSwipe) {
      const t = S.tasks.get(id);
      if (!t || t.done) return;
      const snap = S.snapshot();
      U.haptic();
      const finish = () => {
        S.tasks.complete(id);
        const after = S.tasks.get(id);
        M.toast(t.recur && after ? `Done · repeats ${U.relDay(after.due)}` : 'Task completed', { undo: () => S.restore(snap) });
      };
      if (!row || U.reducedMotion()) return finish();
      row.classList.add('completing');
      setTimeout(() => collapse(row, finish), viaSwipe ? 0 : 480);
    },
    snooze(id, row) {
      const t = S.tasks.get(id);
      if (!t) return;
      const today = U.today();
      const next = t.due && t.due >= today ? U.addDays(t.due, 1) : U.addDays(today, 1);
      const snap = S.snapshot();
      const fin = () => {
        S.tasks.moveTo([id], next);
        M.toast(`Moved to ${U.relDay(next)}`, { undo: () => S.restore(snap) });
      };
      if (row) collapse(row, fin);
      else fin();
    },
  };

  M.focusQuickAdd = () => {
    const r = M.app.route();
    if (r !== 'today' && r !== 'upcoming') {
      location.hash = '#/today';
      setTimeout(() => {
        const el = document.getElementById('qa-input');
        if (el) el.focus();
      }, 60);
      return;
    }
    const el = document.getElementById('qa-input');
    if (el) {
      el.focus();
      el.scrollIntoView({ block: 'center', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
    }
  };

  let lastPreview = '';
  M.on.input.quickadd = (el) => {
    const form = el.closest('.quickadd');
    if (form) form.classList.toggle('has-value', !!el.value.trim());
    const prev = document.getElementById('qa-preview');
    if (!prev) return;
    const r = el.value.trim() ? M.parseQuickAdd(el.value) : null;
    const html = r
      ? r.tokens.map((tok) => `<span class="token ${tok.kind}">${tok.icon ? M.icon(tok.icon) : `<i style="background:${tok.color}"></i>`}${esc(tok.label)}</span>`).join('')
      : '';
    if (html !== lastPreview || prev.innerHTML !== html) {
      prev.innerHTML = html;
      lastPreview = html;
    }
  };
  M.on.submit.quickadd = (form) => {
    const input = form.querySelector('input');
    const raw = input.value.trim();
    if (!raw) return;
    const r = M.parseQuickAdd(raw);
    const route = M.app.route();
    const due = r.due || (route === 'today' ? U.today() : null);
    input.value = '';
    form.classList.remove('has-value');
    const prev = document.getElementById('qa-preview');
    if (prev) prev.innerHTML = '';
    lastPreview = '';
    const id = U.uid();
    M.ui.newTaskId = id;
    S.tasks.add({ id, title: r.title, due, priority: r.priority, tags: r.tags, recur: r.recur }, 'top');
    setTimeout(() => {
      if (M.ui.newTaskId === id) M.ui.newTaskId = null;
    }, 900);
    const visibleHere = route === 'today' ? due && due <= U.today() : !(due && due <= U.today());
    if (!visibleHere) M.toast(`Added to ${due ? U.relDay(due) : 'No date'}`, { action: { label: 'Open', run: () => M.openTask(id) } });
  };

  Object.assign(M.on.click, {
    'task-toggle': (el) => {
      const id = el.dataset.id;
      const t = S.tasks.get(id);
      if (!t) return;
      if (t.done) {
        const snap = S.snapshot();
        S.tasks.uncomplete(id);
        M.toast('Marked as not done', { undo: () => S.restore(snap) });
      } else {
        M.tasksUI.complete(id, el.closest('.task'));
      }
    },
    'task-open': (el) => {
      // Opened from inside a goal sheet → closing the task returns to that goal.
      const goalId = M.sheet.id === 'goal' && el.closest('.sheet') ? M.ui.sheetGoalId : null;
      M.openTask(el.dataset.id, goalId ? (replaced) => !replaced && M.openGoal(goalId) : null);
    },
    'overdue-today': () => {
      const ids = S.tasks.overdue().map((t) => t.id);
      const snap = S.snapshot();
      S.tasks.moveTo(ids, U.today());
      M.toast(`${U.plural(ids.length, 'task')} moved to today`, { undo: () => S.restore(snap) });
    },
    'toggle-done-today': () => {
      M.ui.showDoneToday = !M.ui.showDoneToday;
      M.app.refresh();
    },
    'habit-toggle': (el) => {
      const id = el.dataset.id;
      const h = S.habits.get(id);
      if (!h) return;
      const wasDone = !!h.log[U.today()];
      M.ui.justDone = wasDone ? null : id;
      if (!wasDone) U.haptic();
      S.habits.toggle(id);
      setTimeout(() => {
        if (M.ui.justDone === id) M.ui.justDone = null;
      }, 700);
    },
    'habits-manage': () => M.openHabits(),
    'scroll-to': (el) => {
      const t = document.getElementById(el.dataset.target);
      if (t) t.scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    },
    'clear-completed': async () => {
      const n = S.tasks.completed().length;
      const ok = await M.confirm({ title: 'Clear completed tasks?', message: `This removes ${U.plural(n, 'completed task')}. You can undo straight after.`, confirm: 'Clear', danger: true });
      if (!ok) return;
      const snap = S.snapshot();
      S.tasks.clearCompleted();
      M.toast('Completed tasks cleared', { undo: () => S.restore(snap) });
    },
    'sheet-close': () => M.sheet.close(),
  });

  /* ---------------- Task detail sheet ---------------- */
  M.openTask = (id, onClose) => M.sheet.open({ id: 'task', label: 'Task details', render: () => taskSheet(id), onClose });

  function taskSheet(id) {
    const t = S.tasks.get(id);
    if (!t) return null;
    const today = U.today();
    const dueChips = [
      ['Today', today],
      ['Tomorrow', U.addDays(today, 1)],
      ['Next week', M.dates.nextDow(1, today, false)],
      ['No date', ''],
    ];
    const cy = U.year(today);
    const goals = S.goals.list().filter((g) => g.year >= cy - 1 || g.id === t.goalId);
    const suggestions = S.tasks.allTags().filter((x) => !t.tags.includes(x)).slice(0, 8);
    const stamp = t.done && t.doneAt ? `Completed ${U.relDay(U.keyFromIso(t.doneAt)).toLowerCase()}` : `Added ${U.relDay(U.keyFromIso(t.createdAt)).toLowerCase()}`;
    return `
      <div class="sheet-head">
        <span class="task p${t.priority}${t.done ? ' is-done' : ''}" style="display:contents">
          <button class="check" data-act="sheet-task-toggle" data-id="${t.id}" aria-pressed="${t.done}" aria-label="${t.done ? 'Mark as not done' : 'Complete task'}">${M.icon('check')}</button>
        </span>
        <label class="sr-only" for="ts-title">Task title</label>
        <textarea id="ts-title" class="title-input" rows="1" data-autogrow data-change="task-field" data-field="title" data-id="${t.id}" placeholder="Task name">${esc(t.title)}</textarea>
        <button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button>
      </div>
      <label class="sr-only" for="ts-notes">Notes</label>
      <textarea id="ts-notes" class="notes-input" rows="2" data-autogrow data-change="task-field" data-field="notes" data-id="${t.id}" placeholder="Notes, links, details…">${esc(t.notes)}</textarea>
      <div class="field-grid">
        <div class="field full">
          <span class="field-label">Due date</span>
          <div class="chip-row">
            ${dueChips.map(([l, v]) => `<button class="chip${(t.due || '') === v ? ' on' : ''}" data-act="task-due" data-id="${t.id}" data-v="${v}" aria-pressed="${(t.due || '') === v}">${l}</button>`).join('')}
            <input type="date" class="input" id="ts-due" style="width:auto;height:34px;font-size:14px;border-radius:99px" value="${t.due || ''}" data-change="task-field" data-field="due" data-id="${t.id}" aria-label="Pick a date">
          </div>
        </div>
        <div class="field full">
          <span class="field-label">Priority</span>
          <div class="prio-row">${[1, 2, 3, 4].map((p) => `<button class="prio p${p}${t.priority === p ? ' on' : ''}" data-act="task-prio" data-id="${t.id}" data-v="${p}" aria-pressed="${t.priority === p}" title="${['', 'Urgent', 'High', 'Medium', 'None'][p]}">${M.icon('flag')}P${p}</button>`).join('')}</div>
        </div>
        <div class="field">
          <label for="ts-recur">Repeat</label>
          <select class="input" id="ts-recur" data-change="task-field" data-field="recur" data-id="${t.id}">${M.RECUR.map(([v, l]) => `<option value="${v}"${(t.recur || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="ts-goal">Goal</label>
          <select class="input" id="ts-goal" data-change="task-field" data-field="goalId" data-id="${t.id}"><option value="">No goal</option>${goals.map((g) => `<option value="${g.id}"${t.goalId === g.id ? ' selected' : ''}>${esc(g.title)}</option>`).join('')}</select>
        </div>
        <div class="field full">
          <label for="ts-tag">Tags</label>
          <div class="tag-editor">
            ${t.tags.map((tag) => `<span class="tag-chip"><i style="background:${U.tagColor(tag)}"></i>${esc(tag)}<button data-act="task-tag-remove" data-id="${t.id}" data-tag="${esc(tag)}" aria-label="Remove tag ${esc(tag)}">${M.icon('x')}</button></span>`).join('')}
            <input id="ts-tag" placeholder="${t.tags.length ? 'Add tag' : 'Add a tag and press Enter'}" data-enter="task-tag-add" data-id="${t.id}" autocomplete="off" autocapitalize="off" enterkeyhint="done">
          </div>
          ${suggestions.length ? `<div class="chip-row" style="margin-top:6px">${suggestions.map((tag) => `<button class="chip" data-act="task-tag-add" data-id="${t.id}" data-tag="${esc(tag)}"><i style="background:${U.tagColor(tag)}"></i>${esc(tag)}</button>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="sheet-foot">
        <button class="btn btn-ghost danger" data-act="task-delete" data-id="${t.id}">${M.icon('trash')}Delete</button>
        <span class="grow">${esc(stamp)}</span>
        <button class="btn btn-primary" data-act="sheet-close">Done</button>
      </div>`;
  }

  M.on.change['task-field'] = (el) => {
    const t = S.tasks.get(el.dataset.id);
    if (!t) return;
    const f = el.dataset.field;
    let v = el.value;
    if (f === 'title') {
      v = v.replace(/\s+/g, ' ').trim();
      if (!v) {
        el.value = t.title;
        return;
      }
    }
    if (f === 'due' || f === 'recur' || f === 'goalId') v = v || null;
    if (t[f] === v) return;
    S.tasks.update(t.id, { [f]: v });
  };
  const addTag = (id, raw) => {
    const t = S.tasks.get(id);
    const v = String(raw || '').trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-');
    if (!t || !v || t.tags.includes(v)) return;
    S.tasks.update(id, { tags: t.tags.concat(v) });
  };
  M.on.enter['task-tag-add'] = (el) => {
    const v = el.value;
    el.value = '';
    addTag(el.dataset.id, v);
  };
  Object.assign(M.on.click, {
    'task-due': (el) => S.tasks.update(el.dataset.id, { due: el.dataset.v || null }),
    'task-prio': (el) => S.tasks.update(el.dataset.id, { priority: Number(el.dataset.v) }),
    'task-tag-add': (el) => addTag(el.dataset.id, el.dataset.tag),
    'task-tag-remove': (el) => {
      const t = S.tasks.get(el.dataset.id);
      if (t) S.tasks.update(t.id, { tags: t.tags.filter((x) => x !== el.dataset.tag) });
    },
    'sheet-task-toggle': (el) => {
      const t = S.tasks.get(el.dataset.id);
      if (!t) return;
      const snap = S.snapshot();
      if (t.done) {
        S.tasks.uncomplete(t.id);
        return;
      }
      U.haptic();
      el.closest('.task').classList.add('completing');
      setTimeout(() => {
        M.sheet.close();
        S.tasks.complete(t.id);
        const after = S.tasks.get(t.id);
        M.toast(t.recur && after ? `Done · repeats ${U.relDay(after.due)}` : 'Task completed', { undo: () => S.restore(snap) });
      }, 380);
    },
    'task-delete': (el) => {
      const t = S.tasks.get(el.dataset.id);
      if (!t) return;
      const snap = S.snapshot();
      M.sheet.close();
      S.tasks.remove(t.id);
      M.toast('Task deleted', { undo: () => S.restore(snap) });
    },
  });

  /* ---------------- Habits sheet ---------------- */
  M.openHabits = () => M.sheet.open({ id: 'habits', label: 'Edit habits', render: habitsSheet });
  function habitsSheet() {
    const hs = S.habits.list();
    const order = [1, 2, 3, 4, 5, 6, 0];
    return `
      <div class="sheet-head"><h2>Habits</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button></div>
      <p class="muted small" style="margin:-6px 0 6px">Tick habits off on the Today screen. A streak counts consecutive scheduled days — rest days don’t break it.</p>
      ${hs
        .map((h, i) => `<div class="habit-edit">
          <input class="input emoji-input" id="he-e-${h.id}" value="${esc(h.emoji)}" maxlength="8" data-change="habit-field" data-field="emoji" data-id="${h.id}" aria-label="Emoji for ${esc(h.name)}">
          <input class="input" id="he-n-${h.id}" value="${esc(h.name)}" data-change="habit-field" data-field="name" data-id="${h.id}" aria-label="Habit name">
          <div class="tools">
            <button class="icon-btn sm" data-act="habit-move" data-id="${h.id}" data-dir="-1" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${M.icon('up')}</button>
            <button class="icon-btn sm" data-act="habit-move" data-id="${h.id}" data-dir="1" aria-label="Move down" ${i === hs.length - 1 ? 'disabled' : ''}>${M.icon('down')}</button>
            <button class="icon-btn sm" data-act="habit-delete" data-id="${h.id}" aria-label="Delete ${esc(h.name)}">${M.icon('trash')}</button>
          </div>
          <div class="days-row" role="group" aria-label="Scheduled days">${order.map((d) => `<button class="day-tog${h.days.includes(d) ? ' on' : ''}" data-act="habit-day" data-id="${h.id}" data-d="${d}" aria-pressed="${h.days.includes(d)}" aria-label="${U.DOW_LONG[d]}">${U.DOW[d][0]}</button>`).join('')}</div>
          <div class="stats-line">${S.habits.streak(h)}-day streak · best ${S.habits.best(h)} · ${h.days.length === 7 ? 'every day' : h.days.length === 5 && !h.days.includes(0) && !h.days.includes(6) ? 'weekdays' : U.plural(h.days.length, 'day') + ' a week'}</div>
        </div>`)
        .join('')}
      <form class="add-row" data-submit="habit-add" style="margin-top:16px">
        <label class="sr-only" for="he-new">New habit</label>
        <input class="input" id="he-new" name="name" placeholder="New habit, e.g. Drink 2L water" autocomplete="off">
        <button class="btn btn-primary" type="submit">${M.icon('plus')}Add</button>
      </form>`;
  }
  M.on.change['habit-field'] = (el) => {
    const v = el.value.trim();
    if (!v) return M.sheet.refresh();
    S.habits.update(el.dataset.id, { [el.dataset.field]: v });
  };
  M.on.submit['habit-add'] = (form) => {
    const input = form.querySelector('input');
    const name = input.value.trim();
    if (!name) return;
    input.value = '';
    S.habits.add({ name, emoji: '✨' });
  };
  Object.assign(M.on.click, {
    'habit-move': (el) => S.habits.move(el.dataset.id, Number(el.dataset.dir)),
    'habit-day': (el) => {
      const h = S.habits.get(el.dataset.id);
      if (!h) return;
      const d = Number(el.dataset.d);
      const days = h.days.includes(d) ? h.days.filter((x) => x !== d) : h.days.concat(d).sort();
      if (!days.length) return M.toast('A habit needs at least one day');
      S.habits.update(h.id, { days });
    },
    'habit-delete': async (el) => {
      const h = S.habits.get(el.dataset.id);
      if (!h) return;
      const ok = await M.confirm({ title: `Delete “${h.name}”?`, message: 'Its streak history will be removed too.', confirm: 'Delete', danger: true });
      if (!ok) return;
      const snap = S.snapshot();
      S.habits.remove(h.id);
      M.toast('Habit deleted', { undo: () => S.restore(snap) });
    },
  });
})();
