/* Momentum — Road to RM100M & IPO: stage hero, log-scale journey, milestone timeline with notes & key actions. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const esc = U.esc;

  // Journey scale: RM100K → RM100M on a log axis across 0–88%; IPO sits at the end.
  const pos = (v) => (v <= 1e5 ? 0 : U.clamp((Math.log10(v / 1e5) / 3) * 88, 0, 88));
  // 1M, 10M, 100M are "major" ticks; others (5M, 50M) hide their label on narrow screens.
  const minor = (v) => Math.abs(Math.log10(v) - Math.round(Math.log10(v))) > 0.01;
  const short = (v) => U.compact(v);

  M.views.roadmap = {
    render() {
      const Y = U.year(U.today());
      const rm = S.roadmap.compute();
      const cur = rm.current;
      const basis = S.state.settings.roadmapBasis;
      const n = rm.items.length;
      const stageNo = cur ? rm.currentIndex + 1 : n;
      const valueLabel = basis === 'ytd' ? `Sales ${Y} to date` : 'Sales, last 12 months';

      let heroTitle = 'Every milestone achieved 🎉';
      let figs = '';
      if (cur) {
        heroTitle = cur.kind === 'revenue' ? `Building to ${cur.title}` : `Preparing for ${cur.title}`;
        const left = cur.kind === 'revenue' ? Math.max(0, cur.amount - rm.value) : cur.actions.length - cur.actionsDone;
        figs = `
          <div class="rm-fig"><span class="lbl">${valueLabel}</span><strong>${U.money(rm.value, true)}</strong></div>
          <div class="rm-fig"><span class="lbl">Next milestone</span><strong>${esc(cur.title)} · ${Math.floor(cur.pct)}%</strong>${M.h.bar(cur.pct, 'rm-hero-bar', { cls: 'thin', label: 'Progress to next milestone' })}</div>
          <div class="rm-fig"><span class="lbl">${cur.kind === 'revenue' ? 'Still to grow' : 'Actions left'}</span><strong>${cur.kind === 'revenue' ? U.money(left, true) : left}</strong><span class="sm">${cur.targetYear ? `Target ${cur.targetYear}` : ''}</span></div>`;
      }

      const revItems = rm.items.filter((m) => m.kind === 'revenue' && m.amount);
      const checklist = rm.items.find((m) => m.kind !== 'revenue');
      const journey = `<div class="journey" aria-hidden="true">
          <div class="journey-track"><span class="journey-fill" data-p="${pos(rm.value).toFixed(2)}" data-k="rm-journey"></span></div>
          ${revItems.map((m) => `<span class="journey-mark${m.achieved ? ' hit' : ''}" style="left:${pos(m.amount)}%"></span><span class="journey-label${m.achieved ? ' hit' : ''}${minor(m.amount) ? ' minor' : ''}" style="left:${pos(m.amount)}%">${short(m.amount)}</span>`).join('')}
          ${checklist ? `<span class="journey-mark ipo${checklist.achieved ? ' hit' : ''}" style="left:100%">${M.icon('building')}</span><span class="journey-label" style="left:100%">IPO</span>` : ''}
          <span class="journey-you" data-p="${pos(rm.value).toFixed(2)}" data-k="rm-you" style="left:calc(var(--p) * 1%)"><span>You · ${short(rm.value)}</span></span>
        </div>`;

      const items = rm.items.map((m, i) => milestoneItem(m, i, rm, Y)).join('');

      return `
        <header class="view-head">
          <div><p class="eyebrow">Long-term journey</p><h1 class="title">Road to RM100M</h1></div>
          <div class="head-actions"><button class="icon-btn only-mobile" data-act="open-settings" aria-label="Settings">${M.icon('settings')}</button></div>
        </header>

        <section class="rm-hero" aria-label="Current stage">
          <p class="eyebrow">Current stage · ${stageNo} of ${n}</p>
          <h2>${esc(heroTitle)}</h2>
          <div class="rm-figs">${figs}</div>
          ${journey}
        </section>

        <div class="rm-controls">
          <div class="section-head" style="margin:0"><h2 class="lg">Milestones</h2></div>
          <div class="segmented sm" role="group" aria-label="Measure progress by">
            <button class="${basis !== 'ytd' ? 'on' : ''}" data-act="rm-basis" data-v="ttm" aria-pressed="${basis !== 'ytd'}">Last 12 months</button>
            <button class="${basis === 'ytd' ? 'on' : ''}" data-act="rm-basis" data-v="ytd" aria-pressed="${basis === 'ytd'}">This year</button>
          </div>
        </div>
        <ol class="timeline">${items}</ol>
        <div class="add-milestone">
          <button class="btn btn-sm" data-act="rm-add" data-kind="revenue">${M.icon('plus')}Revenue milestone</button>
          <button class="btn btn-sm btn-ghost" data-act="rm-add" data-kind="checklist">${M.icon('plus')}Checklist milestone</button>
        </div>`;
    },
  };

  function milestoneItem(m, i, rm, Y) {
    const open = M.ui.openMilestones[m.id] != null ? M.ui.openMilestones[m.id] : m.status === 'current';
    const node = m.status === 'achieved' ? M.icon('check') : m.kind !== 'revenue' ? M.icon('building') : String(i + 1);
    const sub = [m.summary, m.targetYear ? `target ${m.targetYear}` : ''].filter(Boolean).join(' · ');
    let progress = '';
    if (m.status === 'current' || (m.kind !== 'revenue' && m.actions.length && m.status !== 'achieved')) {
      const right = m.kind === 'revenue' ? `${U.money(rm.value, true)} of ${U.money(m.amount, true)}` : `${m.actionsDone} of ${m.actions.length} done`;
      progress = `<div class="tl-progress">${M.h.bar(m.pct, 'rm-' + m.id, { label: `${m.title} progress` })}<div class="kv"><span>${Math.floor(m.pct)}% there</span><b>${right}</b></div></div>`;
    }
    if (m.kind === 'revenue' && !m.achieved && m.targetYear && m.targetYear > Y && rm.value > 0) {
      const years = m.targetYear - Y;
      const cagr = Math.pow(m.amount / rm.value, 1 / years) - 1;
      const line = `Needs ~${Math.round(cagr * 100)}% growth a year to reach by ${m.targetYear}`;
      progress = progress
        ? progress.replace('</div></div>', `</div><div class="kv"><span>${line}</span></div></div>`)
        : `<div class="tl-progress"><div class="kv" style="margin-top:0"><span>${line}</span></div></div>`;
    }
    return `<li class="tl-item is-${m.status}">
        <div class="tl-node" aria-hidden="true">${node}</div>
        <div class="tl-card">
          <button class="tl-head" data-act="rm-toggle" data-id="${m.id}" aria-expanded="${open}">
            <div><span class="tl-title">${esc(m.title)}</span>${sub ? `<span class="tl-sub">${esc(sub)}</span>` : ''}</div>
            ${M.h.pill(m.status)}${M.icon('chevD', 'chev')}
          </button>
          ${progress}
          ${open ? milestoneBody(m) : ''}
        </div>
      </li>`;
  }

  function milestoneBody(m) {
    return `<div class="tl-body">
        <div class="field">
          <label for="rm-notes-${m.id}">Notes</label>
          <textarea class="input" id="rm-notes-${m.id}" rows="2" data-autogrow data-change="rm-field" data-field="notes" data-id="${m.id}" placeholder="What does this stage look like? What has to be true?">${esc(m.notes || '')}</textarea>
        </div>
        <div class="field">
          <span class="field-label">Key actions · ${m.actionsDone}/${m.actions.length}</span>
          <ul class="action-list">${m.actions.map((a) => `<li class="ms action${a.done ? ' done' : ''}" style="--gc:var(--good-mark)">
              <button class="ms-check" data-act="rm-action" data-id="${m.id}" data-aid="${a.id}" aria-pressed="${a.done}" aria-label="${a.done ? 'Undo' : 'Complete'}: ${esc(a.text)}"><span>${M.icon('check')}</span></button>
              <span class="ms-text">${esc(a.text)}</span>
              <button class="icon-btn sm x" data-act="rm-action-del" data-id="${m.id}" data-aid="${a.id}" aria-label="Remove action">${M.icon('x')}</button>
            </li>`).join('')}</ul>
          <input class="input" id="rm-new-${m.id}" placeholder="Add a key action and press Enter" data-enter="rm-action-add" data-id="${m.id}" autocomplete="off" enterkeyhint="done">
        </div>
        <div class="tl-edit">
          <div class="field"><label for="rm-t-${m.id}">Name</label><input class="input" id="rm-t-${m.id}" value="${esc(m.title)}" data-change="rm-field" data-field="title" data-id="${m.id}"></div>
          <div class="field"><label for="rm-y-${m.id}">Target year</label><input class="input" id="rm-y-${m.id}" inputmode="numeric" value="${m.targetYear || ''}" data-change="rm-year" data-id="${m.id}"></div>
          ${m.kind === 'revenue' ? `<div class="field"><label for="rm-a-${m.id}">Annual sales (${esc(U.cur())})</label><input class="input" id="rm-a-${m.id}" inputmode="decimal" value="${U.num(m.amount)}" data-change="rm-amount" data-id="${m.id}"></div>` : ''}
          <div class="field${m.kind === 'revenue' ? '' : ' full'}"><label for="rm-s-${m.id}">Description</label><input class="input" id="rm-s-${m.id}" value="${esc(m.summary || '')}" data-change="rm-field" data-field="summary" data-id="${m.id}"></div>
        </div>
        <div style="display:flex;justify-content:flex-end"><button class="btn btn-sm btn-ghost danger" data-act="rm-delete" data-id="${m.id}">${M.icon('trash')}Remove milestone</button></div>
      </div>`;
  }

  M.on.change['rm-field'] = (el) => {
    const v = el.dataset.field === 'title' ? el.value.trim() : el.value;
    if (el.dataset.field === 'title' && !v) return M.app.refresh();
    S.roadmap.update(el.dataset.id, { [el.dataset.field]: v });
  };
  M.on.change['rm-year'] = (el) => {
    const y = parseInt(el.value, 10);
    if (!y || y < 2000 || y > 2100) return M.app.refresh();
    S.roadmap.update(el.dataset.id, { targetYear: y });
  };
  M.on.change['rm-amount'] = (el) => {
    const v = U.parseAmount(el.value);
    if (!v || isNaN(v)) return M.app.refresh();
    S.roadmap.update(el.dataset.id, { amount: Math.round(v) });
  };
  M.on.enter['rm-action-add'] = (el) => {
    const v = el.value.trim();
    if (!v) return;
    el.value = '';
    S.roadmap.addAction(el.dataset.id, v);
  };
  Object.assign(M.on.click, {
    'rm-toggle': (el) => {
      const id = el.dataset.id;
      M.ui.openMilestones[id] = el.getAttribute('aria-expanded') !== 'true';
      M.app.refresh();
    },
    'rm-basis': (el) => {
      if (S.state.settings.roadmapBasis === el.dataset.v) return;
      S.setSettings({ roadmapBasis: el.dataset.v });
    },
    'rm-action': (el) => {
      const m = S.roadmap.get(el.dataset.id);
      const a = m && m.actions.find((x) => x.id === el.dataset.aid);
      if (a && !a.done) U.haptic();
      S.roadmap.toggleAction(el.dataset.id, el.dataset.aid);
    },
    'rm-action-del': (el) => {
      const snap = S.snapshot();
      S.roadmap.removeAction(el.dataset.id, el.dataset.aid);
      M.toast('Action removed', { undo: () => S.restore(snap) });
    },
    'rm-add': (el) => {
      const kind = el.dataset.kind;
      const maxAmt = Math.max(0, ...S.state.roadmap.filter((m) => m.kind === 'revenue').map((m) => Number(m.amount) || 0));
      const amount = kind === 'revenue' ? (maxAmt ? maxAmt * 2 : 1e6) : null;
      const m = S.roadmap.add({ kind, amount, title: kind === 'revenue' ? `RM${U.compact(amount)}` : 'New milestone', summary: '' });
      M.ui.openMilestones[m.id] = true;
      M.app.refresh();
      setTimeout(() => {
        const input = document.getElementById(`rm-t-${m.id}`);
        if (input) {
          input.scrollIntoView({ block: 'center', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
          input.focus({ preventScroll: true });
          input.select();
        }
      }, 50);
    },
    'rm-delete': async (el) => {
      const m = S.roadmap.get(el.dataset.id);
      if (!m) return;
      const ok = await M.confirm({ title: `Remove ${m.title}?`, message: 'Its notes and key actions will be removed too.', confirm: 'Remove', danger: true });
      if (!ok) return;
      const snap = S.snapshot();
      S.roadmap.remove(m.id);
      M.toast('Milestone removed', { undo: () => S.restore(snap) });
    },
  });
})();
