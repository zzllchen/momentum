/* Momentum — quick-add parser ("Call supplier tmr p1 #sales") and recurrence maths. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;

  const DAYS = {
    sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tues: 2, tue: 2, wednesday: 3, wed: 3,
    thursday: 4, thurs: 4, thur: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
  };
  const MONTHS = {
    january: 0, jan: 0, february: 1, feb: 1, march: 2, mar: 2, april: 3, apr: 3, may: 4, june: 5, jun: 5,
    july: 6, jul: 6, august: 7, aug: 7, september: 8, sept: 8, sep: 8, october: 9, oct: 9,
    november: 10, nov: 10, december: 11, dec: 11,
  };
  const alt = (obj) => Object.keys(obj).sort((a, b) => b.length - a.length).join('|');
  const DAY_ALT = alt(DAYS);
  const FULL_DAY_ALT = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
  const MON_ALT = alt(MONTHS);

  /** Next occurrence of a weekday (0=Sun) on/after `from`. */
  function nextDow(dow, from, includeToday) {
    let diff = (dow - U.dow(from) + 7) % 7;
    if (diff === 0 && !includeToday) diff = 7;
    return U.addDays(from, diff);
  }
  function nextWeekday(from, includeToday) {
    let k = includeToday ? from : U.addDays(from, 1);
    while (U.dow(k) === 0 || U.dow(k) === 6) k = U.addDays(k, 1);
    return k;
  }
  function fromDayMonth(day, month, year) {
    const today = U.today();
    const y = year != null ? (year < 100 ? 2000 + year : year) : U.year(today);
    const d = new Date(y, month, day);
    if (d.getMonth() !== month || d.getDate() !== day) return null;
    let k = U.key(d);
    if (year == null && k < today) k = U.key(new Date(y + 1, month, day));
    return k;
  }

  /** Advance a recurring task's due date to the next occurrence after today. */
  M.nextDue = (from, recur) => {
    const today = U.today();
    const start = from || today;
    // Months/years are counted from the original date so "31st" doesn't drift to "28th" after February.
    if (recur === 'monthly' || recur === 'yearly') {
      const stepMonths = recur === 'yearly' ? 12 : 1;
      let n = 1;
      let k = U.addMonths(start, stepMonths);
      while (k <= today && n < 1200) k = U.addMonths(start, stepMonths * ++n);
      return k;
    }
    const step = (k) => (recur === 'weekly' ? U.addDays(k, 7) : recur === 'weekdays' ? nextWeekday(k, false) : U.addDays(k, 1));
    let k = step(start);
    let guard = 0;
    while (k <= today && guard++ < 4000) k = step(k);
    return k;
  };

  M.RECUR = [
    ['', 'Does not repeat'],
    ['daily', 'Every day'],
    ['weekdays', 'Every weekday'],
    ['weekly', 'Every week'],
    ['monthly', 'Every month'],
    ['yearly', 'Every year'],
  ];
  M.recurLabel = (recur, due) => {
    if (recur === 'weekly' && due) return `Every ${U.DOW[U.dow(due)]}`;
    if (recur === 'monthly' && due) return `Monthly · ${Number(due.slice(8))}${ordinal(Number(due.slice(8)))}`;
    const found = M.RECUR.find((r) => r[0] === recur);
    return found ? found[1] : '';
  };
  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  }

  /**
   * Parse a quick-add line. Recognises:
   *  dates   today · tomorrow/tmr · next week · in 3 days · fri/friday · 25 nov · nov 25 · 25/11 · 2026-12-01
   *  repeat  daily/every day · weekdays · weekly/every monday · monthly · yearly
   *  priority p1–p4 · tags #sales #ops
   */
  M.parseQuickAdd = (input) => {
    const today = U.today();
    const r = { title: '', due: null, priority: 4, tags: [], recur: null, tokens: [] };
    let s = ` ${input} `;
    let recurDow = null;
    const take = (re, fn) => {
      const m = s.match(re);
      if (!m) return false;
      if (fn(m) === false) return false;
      s = s.replace(m[0], ' ');
      return true;
    };

    // Repeat rules first (they may also imply a start date).
    // A date/repeat word must end at whitespace or punctuation (so "today's" stays in the title).
    const E = '(?=[\\s,.;!?])';
    const rx = (src) => new RegExp(src + E, 'i');
    // Bare words like "Daily standup" or "Weekly review" at the very start stay in the title.
    const notFirst = (m) => m.index > 0 || /^\s*every/i.test(m[0]);
    take(rx(`\\severy\\s+(${DAY_ALT})`), (m) => { r.recur = 'weekly'; recurDow = DAYS[m[1].toLowerCase()]; }) ||
      take(rx('\\s(?:every\\s+weekday|weekdays)'), (m) => (notFirst(m) ? void (r.recur = 'weekdays') : false)) ||
      take(rx('\\s(?:every\\s?day|everyday|daily)'), (m) => (notFirst(m) ? void (r.recur = 'daily') : false)) ||
      take(rx('\\s(?:every\\s+week|weekly)'), (m) => (notFirst(m) ? void (r.recur = 'weekly') : false)) ||
      take(rx('\\s(?:every\\s+month|monthly)'), (m) => (notFirst(m) ? void (r.recur = 'monthly') : false)) ||
      take(rx('\\s(?:every\\s+year|yearly|annually)'), (m) => (notFirst(m) ? void (r.recur = 'yearly') : false));

    // Dates: first match wins.
    const dateRules = [
      [rx('\\s(?:today|tod)'), () => today],
      [rx('\\s(?:tomorrow|tmrw|tmr)'), () => U.addDays(today, 1)],
      [rx('\\snext\\s+week'), () => nextDow(1, today, false)],
      [rx('\\snext\\s+month'), () => U.addMonths(today.slice(0, 8) + '01', 1)],
      [rx('\\sin\\s+(\\d{1,3})\\s+(days?|weeks?|months?)'), (m) => {
        const n = Number(m[1]);
        const unit = m[2].toLowerCase();
        return unit.startsWith('day') ? U.addDays(today, n) : unit.startsWith('week') ? U.addDays(today, n * 7) : U.addMonths(today, n);
      }],
      [rx('\\s(\\d{4})-(\\d{2})-(\\d{2})'), (m) => fromDayMonth(Number(m[3]), Number(m[2]) - 1, Number(m[1]))],
      [rx('\\s(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{2,4}))?'), (m) => fromDayMonth(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : null)],
      [rx(`\\s(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON_ALT})`), (m) => fromDayMonth(Number(m[1]), MONTHS[m[2].toLowerCase()], null)],
      [rx(`\\s(${MON_ALT})\\s+(\\d{1,2})(?:st|nd|rd|th)?`), (m) => fromDayMonth(Number(m[2]), MONTHS[m[1].toLowerCase()], null)],
      [rx(`\\s(?:on|by|next|this)\\s+(${DAY_ALT})`), (m) => nextDow(DAYS[m[1].toLowerCase()], today, false)],
      [rx(`\\s(${FULL_DAY_ALT})`), (m) => nextDow(DAYS[m[1].toLowerCase()], today, false)],
      [new RegExp(`\\s(${DAY_ALT})\\s*$`, 'i'), (m) => nextDow(DAYS[m[1].toLowerCase()], today, false)],
    ];
    for (const [re, fn] of dateRules) {
      let found = null;
      if (take(re, (m) => { found = fn(m); return found ? undefined : false; })) {
        r.due = found;
        break;
      }
    }

    take(/\s[pP!]([1-4])(?=\s)/, (m) => { r.priority = Number(m[1]); });

    s = s.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (all, pre, tag) => {
      const t = tag.toLowerCase();
      if (!r.tags.includes(t)) r.tags.push(t);
      return ' ';
    });

    if (r.recur && !r.due) {
      r.due = recurDow != null ? nextDow(recurDow, today, true) : r.recur === 'weekdays' ? nextWeekday(today, true) : today;
    } else if (r.recur && recurDow != null) {
      r.due = nextDow(recurDow, r.due, true);
    }

    r.title = s.replace(/\s+/g, ' ').trim() || String(input).trim();

    if (r.due) r.tokens.push({ kind: 'due', icon: 'calendar', label: U.relDay(r.due) });
    if (r.recur) r.tokens.push({ kind: 'recur', icon: 'repeat', label: M.recurLabel(r.recur, r.due) });
    if (r.priority < 4) r.tokens.push({ kind: `p${r.priority}`, icon: 'flag', label: `P${r.priority}` });
    r.tags.forEach((t) => r.tokens.push({ kind: 'tag', label: `#${t}`, color: U.tagColor(t) }));
    return r;
  };

  M.dates = { nextDow, nextWeekday };
})();
