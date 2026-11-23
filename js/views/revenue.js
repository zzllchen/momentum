/* Momentum — revenue & sales tracker: target, pace, charts, month table, sales log. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const esc = U.esc;

  M.views.revenue = {
    wide: true,
    render() {
      const today = U.today();
      const Y = M.ui.revYear || U.year(today);
      const st = S.revenue.stats(Y);
      const status = st.isFuture ? null : st.isPast ? (st.pct >= 100 ? 'achieved' : 'behind') : M.paceStatus(st);
      const mt = st.target / 12;
      const best = st.months.reduce((b, v, i) => (v > st.months[b] ? i : b), 0);

      const tiles = [
        ['Achieved', st.target ? `${Math.round(st.pct)}%` : '—', st.target ? 'of annual target' : 'Set a target'],
        ['Gap remaining', U.money(st.gap, true), st.target ? (st.gap ? (st.daysLeft ? `${U.plural(st.daysLeft, 'day')} left` : 'Target missed') : 'Target hit 🎉') : '—'],
        st.isCurrent
          ? ['Needed / month', st.gap ? U.money(st.neededMonth, true) : '—', st.gap ? 'to hit the target' : 'Already there']
          : ['Best month', st.ytd ? U.money(st.months[best], true) : '—', st.ytd ? U.MON_LONG[best] : 'No sales logged'],
        st.isCurrent
          ? ['Projected year-end', U.money(st.projected, true), st.target ? `${Math.round((st.projected / st.target) * 100)}% of target at this pace` : 'at the current pace']
          : ['Avg / month', U.money(st.ytd / 12, true), `${Y}`],
      ];

      let cum = 0;
      const rows = st.months.map((v, i) => {
        const future = st.isFuture || (st.isCurrent && i > st.currentMonth);
        const current = st.isCurrent && i === st.currentMonth;
        cum += v;
        const delta = v - mt;
        const deltaCell = future || !st.target
          ? '<span class="muted">—</span>'
          : current
            ? `<span class="muted">${Math.round((v / mt) * 100)}% so far</span>`
            : `<span class="${delta >= 0 ? 'var-up' : 'var-down'}">${delta >= 0 ? '▲ +' : '▼ −'}${U.compact(Math.abs(delta))}</span>`;
        return `<tr class="${current ? 'is-current' : ''}${future ? ' is-future' : ''}">
            <td>${U.MON[i]}</td>
            <td>${future ? '—' : `<label class="sr-only" for="rev-m-${i}">${U.MON_LONG[i]} sales</label><input class="cell-input" id="rev-m-${i}" inputmode="decimal" value="${U.num(v)}" data-change="rev-month" data-m="${i}">`}</td>
            <td class="hide-sm">${st.target ? U.num(mt) : '—'}</td>
            <td>${deltaCell}</td>
            <td class="hide-sm">${future || !st.target ? '—' : `${Math.round((cum / st.target) * 100)}%`}</td>
          </tr>`;
      });

      const entries = S.revenue.entries(Y);
      const shown = M.ui.revShowAll ? entries : entries.slice(0, 8);
      const chartMode = M.ui.revChart;

      return `
        <header class="view-head">
          <div><p class="eyebrow">Revenue & sales</p><h1 class="title">Revenue</h1></div>
          <div class="head-actions">
            <div class="stepper" role="group" aria-label="Year">
              <button data-act="rev-year" data-d="-1" aria-label="Previous year">${M.icon('chevL')}</button><span>${Y}</span><button data-act="rev-year" data-d="1" aria-label="Next year">${M.icon('chevR')}</button>
            </div>
            <button class="btn btn-primary" data-act="rev-log">${M.icon('plus')}<span>Log sale</span></button>
            <button class="icon-btn only-mobile" data-act="open-settings" aria-label="Settings">${M.icon('settings')}</button>
          </div>
        </header>

        <section class="card rev-hero" aria-label="Progress against target">
          <div class="rev-hero-top">
            <div>
              <div class="hero-label">${st.isCurrent ? `${Y} year to date` : `${Y} total`}</div>
              <div class="hero-figure">${U.money(st.ytd)}</div>
              <div class="hero-sub">${st.target
                ? `<b>${Math.round(st.pct)}%</b> of <button class="target-btn" data-act="rev-target" aria-label="Edit ${Y} target">${U.money(st.target)} target${M.icon('edit')}</button>`
                : `<button class="btn btn-sm" data-act="rev-target">${M.icon('target')}Set a ${Y} target</button>`}</div>
            </div>
            ${status && st.target ? M.h.pill(status) : ''}
          </div>
          ${st.target ? `<div class="pace">
              ${M.h.bar(st.pct, 'rev-' + Y, { cls: 'thick', marker: st.isCurrent ? st.f * 100 : null, markerLabel: 'Expected by today', label: 'Revenue achieved vs target' })}
              <div class="pace-legend">
                <span>${st.isCurrent ? (st.pace >= 0 ? `${U.money(st.pace, true)} ahead of pace` : `${U.money(-st.pace, true)} behind pace`) : `${U.money(st.ytd, true)} of ${U.money(st.target, true)}`}</span>
                ${st.isCurrent ? `<span class="key"><i></i>Expected today ${U.money(st.expected, true)}</span>` : ''}
              </div>
            </div>` : ''}
        </section>

        <div class="stats section" style="margin-top:14px">
          ${tiles.map(([l, v, s]) => `<div class="stat"><div class="stat-label">${l}</div><div class="stat-value">${v}</div><div class="stat-sub">${esc(s)}</div></div>`).join('')}
        </div>

        <section class="card chart-card section" style="margin-top:14px" aria-label="Revenue chart">
          <div class="card-head">
            <h2 class="card-title">${chartMode === 'monthly' ? 'Monthly revenue' : 'Cumulative revenue'}</h2>
            <div class="segmented sm" role="group" aria-label="Chart type">
              <button class="${chartMode === 'monthly' ? 'on' : ''}" data-act="rev-chart" data-v="monthly" aria-pressed="${chartMode === 'monthly'}">Monthly</button>
              <button class="${chartMode === 'cumulative' ? 'on' : ''}" data-act="rev-chart" data-v="cumulative" aria-pressed="${chartMode === 'cumulative'}">Cumulative</button>
            </div>
          </div>
          <div class="legend">${chartMode === 'monthly'
            ? `<span><i class="sw-col"></i>Actual</span>${st.target ? `<span><i class="sw-ref"></i>Monthly target · ${U.money(mt, true)}</span>` : ''}`
            : `<span><i class="sw-line"></i>Actual (running total)</span>${st.target ? '<span><i class="sw-ref"></i>Target pace</span>' : ''}`}</div>
          <div class="chart" id="rev-chart"></div>
        </section>

        <div class="rev-grid section" style="margin-top:14px">
          <section class="card" aria-label="Sales by month">
            <div class="card-head"><h2 class="card-title">Sales by month</h2><span class="muted small">Tap an amount to edit</span></div>
            <div class="table-wrap">
              <table class="mtable">
                <thead><tr><th>Month</th><th>Actual (${esc(U.cur())})</th><th class="hide-sm">Target</th><th>vs target</th><th class="hide-sm">Cumulative</th></tr></thead>
                <tbody>${rows.join('')}</tbody>
                <tfoot><tr><td>Total</td><td>${U.num(st.ytd)}</td><td class="hide-sm">${st.target ? U.num(st.target) : '—'}</td><td>${st.target ? `${Math.round(st.pct)}%` : '—'}</td><td class="hide-sm"></td></tr></tfoot>
              </table>
            </div>
          </section>
          <section class="card" aria-label="Recent sales">
            <div class="card-head"><h2 class="card-title">Sales log</h2><button class="link-btn" data-act="rev-log">${M.icon('plus')}Log sale</button></div>
            ${shown.length
              ? `<ul class="entries">${shown.map((e) => `<li class="entry">
                    <div class="date"><b>${Number(e.date.slice(8))}</b>${U.MON[U.month(e.date)]}</div>
                    <div class="note${e.adjustment ? ' adj' : ''}">${esc(e.note || 'Sale')}</div>
                    <div class="amt${e.amount < 0 ? ' neg' : ''}">${e.amount < 0 ? '−' : ''}${U.money(Math.abs(e.amount), true)}</div>
                    <button class="icon-btn sm" data-act="rev-entry-del" data-id="${e.id}" aria-label="Delete entry">${M.icon('trash')}</button>
                  </li>`).join('')}</ul>
                 ${entries.length > 8 ? `<button class="link-btn" data-act="rev-show-all" style="margin-top:12px">${M.ui.revShowAll ? 'Show less' : `Show all ${entries.length}`}</button>` : ''}`
              : `<p class="muted" style="margin:0">No sales logged for ${Y}. Tap “Log sale” after each deal, or type monthly totals into the table.</p>`}
          </section>
        </div>`;
    },
    mount(root, fresh) {
      const el = root.querySelector('#rev-chart');
      if (!el) return;
      const Y = M.ui.revYear || U.year(U.today());
      const st = S.revenue.stats(Y);
      const o = { values: st.months, target: st.target, currentMonth: st.currentMonth, year: Y, partial: st.isCurrent, animate: fresh || M.ui.revChartChanged };
      M.ui.revChartChanged = false;
      (M.ui.revChart === 'cumulative' ? M.charts.cumulative : M.charts.monthly)(el, o);
    },
  };

  /* ---------------- Sheets ---------------- */
  M.openLogSale = () => M.sheet.open({ id: 'sale', label: 'Log a sale', render: saleSheet, focus: '#sale-amt' });
  function saleSheet() {
    const notes = [...new Set(S.revenue.entries().filter((e) => !e.adjustment && e.note).map((e) => e.note))].slice(0, 12);
    return `
      <div class="sheet-head"><h2>Log a sale</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button></div>
      <form data-submit="sale-save" autocomplete="off">
        <label class="sr-only" for="sale-amt">Amount</label>
        <div class="amount-field"><span>${esc(U.cur())}</span><input id="sale-amt" name="amount" inputmode="decimal" placeholder="0" autocomplete="off" enterkeyhint="done"></div>
        <div class="quick-amts" style="margin:12px 0 20px">${[1000, 5000, 10000, 50000].map((a) => `<button type="button" class="chip" data-act="sale-quick" data-v="${a}">+${U.compact(a)}</button>`).join('')}</div>
        <div class="field-grid">
          <div class="field"><label for="sale-date">Date</label><input type="date" class="input" id="sale-date" name="date" value="${U.today()}"></div>
          <div class="field"><label for="sale-note">Client or note</label><input class="input" id="sale-note" name="note" list="sale-notes" placeholder="e.g. Distributor order — Klang"><datalist id="sale-notes">${notes.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div>
        </div>
        <div class="sheet-foot"><span class="grow">Tip: type 12k or 1.2m</span><button type="button" class="btn btn-ghost" data-act="sheet-close">Cancel</button><button class="btn btn-primary" type="submit">Save sale</button></div>
      </form>`;
  }
  M.on.submit['sale-save'] = (form) => {
    const amt = U.parseAmount(form.amount.value);
    if (!amt || isNaN(amt)) {
      form.amount.focus();
      M.toast('Enter an amount, e.g. 12000 or 12k');
      return;
    }
    const date = form.date.value || U.today();
    const snap = S.snapshot();
    M.sheet.close();
    S.revenue.addEntry({ date, amount: Math.round(amt), note: form.note.value.trim() });
    const Y = M.ui.revYear || U.year(U.today());
    M.toast(`Logged ${U.money(amt)}${U.year(date) !== Y ? ` in ${U.year(date)}` : ''}`, { undo: () => S.restore(snap) });
  };

  M.openTarget = (Y) => M.sheet.open({ id: 'target', label: 'Revenue target', render: () => targetSheet(Y), focus: '#tgt-amt', selectText: true });
  function targetSheet(Y) {
    const cur = S.revenue.target(Y);
    const prev = S.revenue.ytd(Y - 1);
    const sugg = prev ? [1.5, 2, 3].map((x) => Math.round((prev * x) / 10000) * 10000) : [];
    return `
      <div class="sheet-head"><h2>${Y} revenue target</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">${M.icon('x')}</button></div>
      <form data-submit="target-save" data-y="${Y}" autocomplete="off">
        <label class="sr-only" for="tgt-amt">Annual target</label>
        <div class="amount-field"><span>${esc(U.cur())}</span><input id="tgt-amt" name="amount" inputmode="decimal" value="${cur ? U.num(cur) : ''}" placeholder="1,000,000" data-input="target-live"></div>
        <p class="muted small" id="tgt-live" style="margin:8px 0 14px">${cur ? `≈ ${U.money(cur / 12)} per month · ${U.money(cur / 52)} per week` : 'Your annual sales target. The tracker splits it evenly across 12 months.'}</p>
        ${sugg.length ? `<div class="field"><span class="field-label">Based on ${Y - 1} (${U.money(prev, true)})</span><div class="chip-row">${sugg.map((v, i) => `<button type="button" class="chip" data-act="target-pick" data-v="${v}">${['1.5×', '2×', '3×'][i]} · ${U.money(v, true)}</button>`).join('')}</div></div>` : ''}
        <div class="sheet-foot"><span class="grow"></span><button type="button" class="btn btn-ghost" data-act="sheet-close">Cancel</button><button class="btn btn-primary" type="submit">Save target</button></div>
      </form>`;
  }
  M.on.input['target-live'] = (el) => {
    const v = U.parseAmount(el.value);
    const out = document.getElementById('tgt-live');
    if (out && v > 0) out.textContent = `≈ ${U.money(v / 12)} per month · ${U.money(v / 52)} per week`;
  };
  M.on.submit['target-save'] = (form) => {
    const v = U.parseAmount(form.amount.value);
    if (isNaN(v) || v < 0) return M.toast('Enter a target, e.g. 1,000,000 or 1m');
    const Y = Number(form.dataset.y);
    const snap = S.snapshot();
    M.sheet.close();
    S.revenue.setTarget(Y, v);
    M.toast(`${Y} target set to ${U.money(v, true)}`, { undo: () => S.restore(snap) });
  };

  M.on.change['rev-month'] = (el) => {
    const Y = M.ui.revYear || U.year(U.today());
    const m = Number(el.dataset.m);
    const v = U.parseAmount(el.value);
    if (isNaN(v) || v < 0) {
      el.value = U.num(S.revenue.months(Y)[m]);
      return M.toast('Enter a number, e.g. 85000 or 85k');
    }
    if (Math.round(v) === S.revenue.months(Y)[m]) {
      el.value = U.num(v);
      return;
    }
    const snap = S.snapshot();
    S.revenue.setMonth(Y, m, v);
    M.toast(`${U.MON_LONG[m]} set to ${U.money(v)}`, { undo: () => S.restore(snap) });
  };

  Object.assign(M.on.click, {
    'rev-year': (el) => {
      M.ui.revYear = (M.ui.revYear || U.year(U.today())) + Number(el.dataset.d);
      M.ui.revShowAll = false;
      M.app.refresh(true);
    },
    'rev-chart': (el) => {
      if (M.ui.revChart === el.dataset.v) return;
      M.ui.revChart = el.dataset.v;
      M.ui.revChartChanged = true;
      M.app.refresh();
    },
    'rev-show-all': () => {
      M.ui.revShowAll = !M.ui.revShowAll;
      M.app.refresh();
    },
    'rev-log': () => M.openLogSale(),
    'rev-target': () => M.openTarget(M.ui.revYear || U.year(U.today())),
    'sale-quick': (el) => {
      const input = document.getElementById('sale-amt');
      const cur = U.parseAmount(input.value) || 0;
      input.value = U.num(cur + Number(el.dataset.v));
      input.focus();
    },
    'target-pick': (el) => {
      const input = document.getElementById('tgt-amt');
      input.value = U.num(Number(el.dataset.v));
      M.on.input['target-live'](input);
    },
    'rev-entry-del': (el) => {
      const snap = S.snapshot();
      S.revenue.removeEntry(el.dataset.id);
      M.toast('Entry deleted', { undo: () => S.restore(snap) });
    },
  });
})();
