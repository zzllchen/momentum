/* Momentum — tiny SVG charts (no library): monthly bars, cumulative lines, sparkline. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const C = (M.charts = {});

  function ticks(max, count) {
    const raw = max / (count || 5);
    const mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    const out = [];
    for (let v = 0; v <= Math.ceil(max / step) * step + 1e-9; v += step) out.push(v);
    return out;
  }
  const PAD = { l: 46, r: 12, t: 22, b: 28 };

  // Redraw charts when their container width changes.
  const ro = 'ResizeObserver' in window
    ? new ResizeObserver((entries) => entries.forEach((en) => {
      const el = en.target;
      if (el._draw && Math.abs(el.clientWidth - (el._w || 0)) > 4) el._draw();
    }))
    : null;
  const observed = new Set();
  function mount(el, draw) {
    el._draw = () => {
      el._w = el.clientWidth;
      draw();
    };
    el._draw();
    if (!ro) return;
    observed.forEach((o) => {
      if (!o.isConnected) {
        ro.unobserve(o);
        observed.delete(o);
      }
    });
    ro.observe(el);
    observed.add(el);
  }
  function tooltip(el, html, x, y) {
    let tip = el.querySelector('.chart-tip');
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'chart-tip';
      el.appendChild(tip);
    }
    tip.innerHTML = html;
    tip.hidden = false;
    const w = tip.offsetWidth;
    const left = U.clamp(x, w / 2 + 4, el.clientWidth - w / 2 - 4);
    tip.style.left = left + 'px';
    tip.style.top = Math.max(0, y) + 'px';
  }
  function hideTip(el) {
    const tip = el.querySelector('.chart-tip');
    if (tip) tip.hidden = true;
    el.querySelectorAll('.is-hover').forEach((n) => n.classList.remove('is-hover'));
    const ch = el.querySelector('.crosshair');
    if (ch) ch.style.opacity = 0;
  }
  const row = (cls, label, value) => `<div class="tip-row"><i class="sw ${cls}"></i><span>${label}</span><b>${value}</b></div>`;

  function frame(W, H, top, fmtY) {
    const ih = H - PAD.t - PAD.b;
    const y = (v) => PAD.t + ih - (v / top) * ih;
    return { y, ih, iw: W - PAD.l - PAD.r, fmtY };
  }
  function gridSvg(W, tk, y) {
    return `<g class="grid">${tk.map((t) => `<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}"/>`).join('')}</g>` +
      tk.map((t) => `<text class="axis-label" x="${PAD.l - 8}" y="${y(t) + 4}" text-anchor="end">${U.compact(t)}</text>`).join('');
  }

  /** Monthly revenue columns with the monthly target as a reference line. */
  C.monthly = (el, o) => mount(el, () => {
    const W = el.clientWidth || 600;
    const H = el.clientHeight || 240;
    const mt = o.target / 12;
    const vals = o.values.map((v, i) => (i <= o.currentMonth ? v : null));
    const max = Math.max(mt, ...vals.filter((v) => v != null), 1) * 1.1;
    const tk = ticks(max);
    const f = frame(W, H, tk[tk.length - 1]);
    const band = f.iw / 12;
    const bw = Math.min(24, band * 0.62);
    const narrow = W < 480;
    const base = f.y(0);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Monthly revenue ${o.year}">`;
    s += gridSvg(W, tk, f.y);
    vals.forEach((v, i) => {
      const cx = PAD.l + band * i + band / 2;
      if (v != null && v > 0) {
        const x0 = cx - bw / 2;
        const y0 = f.y(v);
        const r = Math.min(4, base - y0, bw / 2);
        s += `<path class="col${i === o.currentMonth && o.partial ? ' partial' : ''}${o.animate ? ' grow' : ''}" data-i="${i}" style="--d:${i * 30}ms" d="M${x0},${base}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${base}Z"/>`;
      }
      s += `<text class="axis-label${i === o.currentMonth && o.partial ? ' strong' : ''}" x="${cx}" y="${H - 8}" text-anchor="middle">${narrow ? U.MON[i][0] : U.MON[i]}</text>`;
    });
    s += `<line class="baseline" x1="${PAD.l}" x2="${W - PAD.r}" y1="${base}" y2="${base}"/>`;
    // The target value is named in the legend, so the line carries no label that could collide with tall bars.
    if (mt) s += `<line class="ref-line" x1="${PAD.l}" x2="${W - PAD.r}" y1="${f.y(mt)}" y2="${f.y(mt)}"/>`;
    s += '</svg>';
    el.innerHTML = s;
    el.onpointermove = (e) => {
      const r = el.getBoundingClientRect();
      const i = Math.floor((e.clientX - r.left - PAD.l) / band);
      if (i < 0 || i > 11) return hideTip(el);
      el.querySelectorAll('.col').forEach((c) => c.classList.toggle('is-hover', Number(c.dataset.i) === i));
      const v = vals[i];
      const delta = v != null && mt ? v - mt : null;
      tooltip(
        el,
        `<div class="tip-title">${U.MON_LONG[i]} ${o.year}${i === o.currentMonth && o.partial ? ' · so far' : ''}</div>` +
          row('act', 'Actual', v == null ? 'No data yet' : U.money(v)) +
          (mt ? row('tgt', 'Target', U.money(mt)) : '') +
          (delta != null ? `<div class="tip-delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲ +' : '▼ '}${U.money(delta)} vs target</div>` : ''),
        PAD.l + band * i + band / 2,
        Math.min(v != null ? f.y(v) : base, mt ? f.y(mt) : base) - 10
      );
    };
    el.onpointerleave = () => hideTip(el);
  });

  /** Cumulative actual vs. a straight-line target pace. */
  C.cumulative = (el, o) => mount(el, () => {
    const W = el.clientWidth || 600;
    const H = el.clientHeight || 240;
    const last = o.currentMonth;
    const cum = [];
    o.values.forEach((v, i) => {
      if (i <= last) cum.push((cum[i - 1] || 0) + (v || 0));
    });
    const pace = Array.from({ length: 12 }, (_, i) => (o.target * (i + 1)) / 12);
    const max = Math.max(o.target || 0, cum[cum.length - 1] || 0, 1) * 1.08;
    const tk = ticks(max);
    const f = frame(W, H, tk[tk.length - 1]);
    const band = f.iw / 12;
    const x = (i) => PAD.l + band * i + band / 2;
    const narrow = W < 480;
    const pts = (arr) => arr.map((v, i) => `${x(i).toFixed(1)},${f.y(v).toFixed(1)}`).join(' ');
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Cumulative revenue vs target ${o.year}">`;
    s += gridSvg(W, tk, f.y);
    for (let i = 0; i < 12; i++) s += `<text class="axis-label" x="${x(i)}" y="${H - 8}" text-anchor="middle">${narrow ? U.MON[i][0] : U.MON[i]}</text>`;
    s += `<line class="baseline" x1="${PAD.l}" x2="${W - PAD.r}" y1="${f.y(0)}" y2="${f.y(0)}"/>`;
    if (o.target) {
      s += `<polyline class="line-tgt" points="${pts(pace)}"/>`;
      s += `<text class="ref-label" x="${x(11)}" y="${f.y(pace[11]) - 10}" text-anchor="end">Target ${U.compact(o.target)}</text>`;
    }
    if (cum.length) {
      const area = `${x(0)},${f.y(0)} ${pts(cum)} ${x(cum.length - 1)},${f.y(0)}`;
      s += `<polygon class="area-act" points="${area}"/>`;
      s += `<polyline class="line-act${o.animate ? ' draw' : ''}" pathLength="1" points="${pts(cum)}"/>`;
      const lx = x(cum.length - 1);
      const ly = f.y(cum[cum.length - 1]);
      s += `<circle class="dot-act" cx="${lx}" cy="${ly}" r="4.5"/>`;
      const anchor = cum.length > 9 ? 'end' : 'start';
      s += `<text class="end-label" x="${lx + (anchor === 'end' ? -10 : 10)}" y="${ly - 10}" text-anchor="${anchor}">${U.money(cum[cum.length - 1], true)}</text>`;
    }
    s += `<line class="crosshair" x1="0" x2="0" y1="${PAD.t}" y2="${f.y(0)}" style="opacity:0"/>`;
    s += '</svg>';
    el.innerHTML = s;
    el.onpointermove = (e) => {
      const r = el.getBoundingClientRect();
      const i = Math.round((e.clientX - r.left - PAD.l - band / 2) / band);
      if (i < 0 || i > 11) return hideTip(el);
      const ch = el.querySelector('.crosshair');
      ch.setAttribute('x1', x(i));
      ch.setAttribute('x2', x(i));
      ch.style.opacity = 1;
      const a = cum[i];
      const t = pace[i];
      tooltip(
        el,
        `<div class="tip-title">End of ${U.MON_LONG[i]}</div>` +
          row('act', 'Actual', a == null ? 'No data yet' : U.money(a)) +
          (o.target ? row('tgt', 'Target pace', U.money(t)) : '') +
          (a != null && o.target ? `<div class="tip-delta ${a >= t ? 'up' : 'down'}">${a >= t ? '▲ +' : '▼ '}${U.money(a - t)} vs pace</div>` : ''),
        x(i),
        Math.min(a != null ? f.y(a) : f.y(0), o.target ? f.y(t) : f.y(0)) - 12
      );
    };
    el.onpointerleave = () => hideTip(el);
  });

  /** 12-month sparkline: past months in the quiet tone, the current month in the accent. */
  C.spark = (values, current) => {
    const W = 120;
    const H = 36;
    const max = Math.max(...values, 1);
    const bw = W / 12;
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${values
      .map((v, i) => {
        if (i > current) return `<rect class="spark-empty" x="${i * bw + 1.5}" y="${H - 2}" width="${bw - 3}" height="2" rx="1"/>`;
        const h = Math.max(2, (v / max) * (H - 2));
        return `<rect class="${i === current ? 'spark-cur' : 'spark-bar'}" x="${i * bw + 1.5}" y="${H - h}" width="${bw - 3}" height="${h}" rx="1.5"/>`;
      })
      .join('')}</svg>`;
  };
})();
