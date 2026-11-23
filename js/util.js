/* Momentum — shared helpers: ids, escaping, local dates, number formatting. */
(function () {
  'use strict';
  const M = (window.M = window.M || {});
  const U = (M.util = {});

  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  U.now = () => new Date().toISOString();

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  U.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  U.sum = (arr) => arr.reduce((a, b) => a + (b || 0), 0);
  U.plural = (n, word, many) => `${n} ${n === 1 ? word : many || word + 's'}`;

  /* ---------- Dates: local "YYYY-MM-DD" keys (never UTC, so +08:00 is safe) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  U.key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  U.today = () => U.key(new Date());
  U.parseKey = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  U.addDays = (k, n) => {
    const d = U.parseKey(k);
    d.setDate(d.getDate() + n);
    return U.key(d);
  };
  U.addMonths = (k, n) => {
    const d = U.parseKey(k);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return U.key(d);
  };
  /** Whole days from a to b (b - a). */
  U.daysBetween = (a, b) => Math.round((U.parseKey(b) - U.parseKey(a)) / 864e5);
  U.dow = (k) => U.parseKey(k).getDay();
  U.year = (k) => Number(k.slice(0, 4));
  U.month = (k) => Number(k.slice(5, 7)) - 1;
  U.daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
  U.daysInYear = (y) => (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365);
  U.dayOfYear = (k) => U.daysBetween(`${k.slice(0, 4)}-01-01`, k) + 1;
  U.keyFromIso = (iso) => U.key(new Date(iso));

  U.DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  U.DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  U.MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  U.MON_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /** "Mon, 23 Nov" (adds the year when it isn't this year). */
  U.fmtDate = (k, opts) => {
    const o = Object.assign({ weekday: true, year: 'auto' }, opts);
    const d = U.parseKey(k);
    let s = `${d.getDate()} ${U.MON[d.getMonth()]}`;
    if (o.weekday) s = `${U.DOW[d.getDay()]}, ${s}`;
    if (o.year === true || (o.year === 'auto' && d.getFullYear() !== new Date().getFullYear())) s += ` ${d.getFullYear()}`;
    return s;
  };
  /** "Today", "Tomorrow", "Yesterday", "Friday", or "7 Dec". */
  U.relDay = (k) => {
    const diff = U.daysBetween(U.today(), k);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return U.DOW_LONG[U.dow(k)];
    return U.fmtDate(k, { weekday: false });
  };
  U.longDate = (k) => {
    const d = U.parseKey(k || U.today());
    return `${U.DOW_LONG[d.getDay()]}, ${d.getDate()} ${U.MON_LONG[d.getMonth()]}`;
  };
  U.greeting = () => {
    const h = new Date().getHours();
    return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };

  /* ---------- Numbers & money ---------- */
  const nf = new Intl.NumberFormat('en-MY', { maximumFractionDigits: 0 });
  U.num = (n) => nf.format(Math.round(n || 0));
  U.compact = (n) => {
    const a = Math.abs(n || 0);
    const sign = n < 0 ? '-' : '';
    const f = (v, s) => sign + (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100) + s;
    if (a >= 1e9) return f(a / 1e9, 'B');
    if (a >= 1e6) return f(a / 1e6, 'M');
    if (a >= 1e3) return f(a / 1e3, 'K');
    return sign + Math.round(a);
  };
  U.cur = () => (M.store && M.store.state && M.store.state.settings.currency) || 'RM';
  /** money(1234567) → "RM 1,234,567"; money(1234567, true) → "RM 1.23M" */
  U.money = (n, compact) => `${U.cur()} ${compact ? U.compact(n) : U.num(n)}`;
  /** Accepts "12000", "12,000", "RM 12k", "1.2m". Returns NaN when unreadable. */
  U.parseAmount = (s) => {
    if (typeof s === 'number') return s;
    const clean = String(s || '').trim().toLowerCase().replace(/,/g, '').replace(/^[a-z$\s]+/, '');
    const m = clean.match(/^(-?\d*\.?\d+)\s*([km])?$/);
    if (!m) return NaN;
    let v = parseFloat(m[1]);
    if (m[2] === 'k') v *= 1e3;
    if (m[2] === 'm') v *= 1e6;
    return v;
  };

  U.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  /* Tag colours: fixed categorical order, picked by a stable hash of the tag name. */
  const TAG_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#0ca30c', '#6250d6', '#e34948'];
  U.tagColor = (name) => {
    let h = 0;
    for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return TAG_COLORS[h % TAG_COLORS.length];
  };
  U.GOAL_COLORS = ['#5b5bd6', '#2a78d6', '#1baf7a', '#eda100', '#eb6834', '#e87ba4', '#e34948', '#0ca30c'];

  U.reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  U.haptic = () => {
    try {
      if (navigator.vibrate) navigator.vibrate(8);
    } catch (e) {
      /* not supported */
    }
  };
})();
