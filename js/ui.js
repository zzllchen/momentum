/* Momentum — UI plumbing: event delegation, sheets, dialogs, toasts, animations, swipe & drag gestures. */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;

  /* Handlers registered by views: data-act (click), data-change, data-input, data-submit, data-enter (Enter key). */
  M.on = { click: {}, change: {}, input: {}, submit: {}, enter: {} };
  M.ui = { revYear: null, revChart: 'monthly', goalYear: null, showDoneToday: false, openMilestones: {}, newTaskId: null, focusTaskId: null };

  /* ---------------- Re-render helpers ---------------- */
  /** Re-render `root` without losing focus, caret, typed text or horizontal scroll. */
  M.preserve = (root, fn) => {
    const a = document.activeElement;
    const id = a && a.id && root.contains(a) ? a.id : null;
    let sel = null;
    if (id) {
      try {
        sel = [a.selectionStart, a.selectionEnd];
      } catch (e) {
        sel = null;
      }
    }
    const scrolls = [...root.querySelectorAll('[data-keep-scroll]')].map((el) => [el.id, el.scrollLeft, el.scrollTop]);
    const values = [...root.querySelectorAll('[data-keep-value]')].map((el) => [el.id, el.value]);
    fn();
    values.forEach(([vid, v]) => {
      const el = document.getElementById(vid);
      if (el && v) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    scrolls.forEach(([sid, l, t]) => {
      const el = document.getElementById(sid);
      if (el) {
        el.scrollLeft = l;
        el.scrollTop = t;
      }
    });
    if (id) {
      const n = document.getElementById(id);
      if (n && n !== document.activeElement) {
        n.focus({ preventScroll: true });
        if (sel && sel[0] != null) {
          try {
            n.setSelectionRange(sel[0], sel[1]);
          } catch (e) {
            /* not a text field */
          }
        }
      }
    }
  };

  /** Progress fills ([data-p]) animate from their previous value (or 0 on a fresh screen). */
  const animCache = new Map();
  M.afterRender = (root, fresh) => {
    const els = [...root.querySelectorAll('[data-p]')];
    const still = U.reducedMotion();
    els.forEach((el) => {
      const target = Number(el.dataset.p) || 0;
      const k = el.dataset.k;
      let from = target;
      if (!still) from = fresh ? 0 : k && animCache.has(k) ? animCache.get(k) : target;
      el.style.setProperty('--p', from);
      if (k) animCache.set(k, target);
    });
    if (els.length && !still) {
      void root.offsetWidth;
      requestAnimationFrame(() => els.forEach((el) => el.style.setProperty('--p', Number(el.dataset.p) || 0)));
    }
    root.querySelectorAll('textarea[data-autogrow]').forEach(autogrow);
  };
  function autogrow(el) {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  }

  /* ---------------- Toast ---------------- */
  M.toast = (msg, opts) => {
    const o = opts || {};
    const root = document.getElementById('toast-root');
    root.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${U.esc(msg)}</span>${o.undo ? '<button type="button">Undo</button>' : ''}${o.action ? `<button type="button" data-a>${U.esc(o.action.label)}</button>` : ''}`;
    let timer;
    const close = () => {
      clearTimeout(timer);
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    };
    if (o.undo) el.querySelector('button').onclick = () => { o.undo(); close(); };
    if (o.action) el.querySelector('[data-a]').onclick = () => { o.action.run(); close(); };
    root.appendChild(el);
    timer = setTimeout(close, o.duration || 4500);
  };

  /* ---------------- Confirm dialog ---------------- */
  M.confirm = (o) =>
    new Promise((resolve) => {
      const root = document.getElementById('dialog-root');
      root.innerHTML = `<div class="dialog-backdrop"></div>
        <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-m">
          <h3 id="dlg-t">${U.esc(o.title)}</h3>
          ${o.message ? `<p id="dlg-m">${U.esc(o.message)}</p>` : ''}
          <div class="dialog-actions">
            <button type="button" class="btn" data-r="0">${U.esc(o.cancel || 'Cancel')}</button>
            <button type="button" class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" data-r="1">${U.esc(o.confirm || 'Confirm')}</button>
          </div>
        </div>`;
      // Closing without choosing returns `o.dismiss` (false unless the caller asks for something else).
      const dismissed = 'dismiss' in o ? o.dismiss : false;
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          done(dismissed);
        }
      };
      const done = (v) => {
        root.innerHTML = '';
        document.removeEventListener('keydown', onKey, true);
        resolve(v);
      };
      root.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => done(b.dataset.r === '1')));
      root.querySelector('.dialog-backdrop').onclick = () => done(dismissed);
      document.addEventListener('keydown', onKey, true);
      root.querySelector('[data-r="1"]').focus();
    });

  /* ---------------- Sheet: bottom sheet on phones, centred dialog on larger screens ---------------- */
  let cur = null;
  M.sheet = {
    get isOpen() {
      return !!cur;
    },
    get id() {
      return cur && cur.cfg.id;
    },
    open(cfg) {
      if (cur) this.close(true);
      const root = document.getElementById('sheet-root');
      const back = document.createElement('div');
      back.className = 'sheet-backdrop';
      const sh = document.createElement('div');
      sh.className = 'sheet' + (cfg.wide ? ' wide' : '');
      sh.setAttribute('role', 'dialog');
      sh.setAttribute('aria-modal', 'true');
      sh.setAttribute('aria-label', cfg.label || 'Details');
      sh.innerHTML = '<div class="sheet-grab" aria-hidden="true"><span></span></div><div class="sheet-body"></div>';
      root.append(back, sh);
      cur = { cfg, back, sh, body: sh.querySelector('.sheet-body'), prevFocus: document.activeElement };
      back.addEventListener('click', () => M.sheet.close());
      bindSheetDrag(sh);
      this.refresh(true);
      document.documentElement.classList.add('sheet-open');
      requestAnimationFrame(() => {
        back.classList.add('open');
        sh.classList.add('open');
      });
      if (cfg.focus) {
        setTimeout(() => {
          const f = cur && cur.body.querySelector(cfg.focus);
          if (f) {
            f.focus({ preventScroll: true });
            if (f.select && cfg.selectText) f.select();
          }
        }, 80);
      } else {
        sh.setAttribute('tabindex', '-1');
        sh.focus({ preventScroll: true });
      }
    },
    refresh(fresh) {
      if (!cur) return;
      const html = cur.cfg.render();
      if (html == null) {
        this.close();
        return;
      }
      const top = cur.body.scrollTop;
      M.preserve(cur.body, () => {
        cur.body.innerHTML = html;
      });
      cur.body.scrollTop = top;
      M.afterRender(cur.body, !!fresh);
    },
    close(immediate) {
      if (!cur) return;
      const a = document.activeElement;
      if (a && cur.sh.contains(a) && a.blur) a.blur(); // commits a pending "change"
      if (!cur) return;
      const c = cur;
      cur = null;
      c.back.classList.remove('open');
      c.sh.classList.remove('open');
      c.sh.style.transform = '';
      document.documentElement.classList.remove('sheet-open');
      const rm = () => {
        c.back.remove();
        c.sh.remove();
      };
      if (immediate) rm();
      else setTimeout(rm, 320);
      if (c.prevFocus && c.prevFocus.focus && document.contains(c.prevFocus)) c.prevFocus.focus({ preventScroll: true });
      // Runs last so it may open another sheet (e.g. "back" to the goal a task came from).
      try {
        if (c.cfg.onClose) c.cfg.onClose(immediate);
      } catch (e) {
        console.error(e);
      }
    },
  };
  // Drag the grab handle down to dismiss (phones).
  function bindSheetDrag(sh) {
    const grab = sh.querySelector('.sheet-grab');
    let y0 = null;
    let dy = 0;
    grab.addEventListener('pointerdown', (e) => {
      y0 = e.clientY;
      dy = 0;
      sh.style.transition = 'none';
      grab.setPointerCapture(e.pointerId);
    });
    grab.addEventListener('pointermove', (e) => {
      if (y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      sh.style.transform = `translateY(${dy}px)`;
    });
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      sh.style.transition = '';
      if (dy > 90) M.sheet.close();
      else sh.style.transform = '';
    };
    grab.addEventListener('pointerup', end);
    grab.addEventListener('pointercancel', end);
  }

  /* ---------------- Event delegation ---------------- */
  let suppressClickUntil = 0;
  document.addEventListener(
    'click',
    (e) => {
      if (Date.now() < suppressClickUntil && e.target.closest('.task')) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = M.on.click[el.dataset.act];
    if (fn) {
      e.preventDefault();
      fn(el, e);
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (el && M.on.change[el.dataset.change]) M.on.change[el.dataset.change](el, e);
  });
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches && el.matches('textarea[data-autogrow]')) autogrow(el);
    if (el.dataset && el.dataset.input && M.on.input[el.dataset.input]) M.on.input[el.dataset.input](el, e);
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-submit]');
    if (!form) return;
    e.preventDefault();
    const fn = M.on.submit[form.dataset.submit];
    if (fn) fn(form, e);
  });
  document.addEventListener('focusin', (e) => {
    if (e.target.matches && e.target.matches('.cell-input, [data-select-on-focus]')) setTimeout(() => e.target.select && e.target.select(), 0);
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    const typing = t.matches && t.matches('input, textarea, select, [contenteditable]');
    if (e.key === 'Enter' && t.dataset && t.dataset.enter && !e.isComposing) {
      e.preventDefault();
      const fn = M.on.enter[t.dataset.enter];
      if (fn) fn(t, e);
      return;
    }
    if (e.key === 'Enter' && t.matches && t.matches('textarea.title-input')) {
      e.preventDefault();
      t.blur();
      return;
    }
    if (e.key === 'Enter' && t.matches && t.matches('.cell-input')) {
      t.blur();
      return;
    }
    if (e.key === 'Escape') {
      if (M.sheet.isOpen) {
        e.preventDefault();
        M.sheet.close();
      } else if (typing) t.blur();
      return;
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && t.closest && t.closest('.task-list[data-sortable] .task')) {
      e.preventDefault();
      moveByKey(t.closest('.task'), e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'n' || e.key === 'q') && !M.sheet.isOpen) {
      e.preventDefault();
      if (M.focusQuickAdd) M.focusQuickAdd();
    }
  });

  function moveByKey(row, dir) {
    const list = row.parentElement;
    const ids = [...list.querySelectorAll(':scope > .task')].map((r) => r.dataset.id);
    const i = ids.indexOf(row.dataset.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    M.ui.focusTaskId = row.dataset.id;
    M.store.tasks.reorder(ids);
  }

  /* ---------------- Gestures: swipe a task (right = complete, left = tomorrow) and drag to reorder ---------------- */
  let g = null;
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const handle = e.target.closest('[data-drag]');
    if (handle) {
      startDrag(e, handle.closest('.task'));
      return;
    }
    const row = e.target.closest('.task[data-swipe]');
    if (row && !e.target.closest('input, textarea, select')) g = { type: 'pending', row, x0: e.clientX, y0: e.clientY, id: e.pointerId };
  });
  document.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (g.type === 'drag') {
      g.lastY = e.clientY;
      updateDrag();
      return;
    }
    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (g.type === 'pending') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        g = null;
        return;
      }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      g.type = 'swipe';
      g.inner = g.row.querySelector('.task-inner');
      g.inner.style.transition = 'none';
      g.row.classList.add('swiping');
      try {
        g.row.setPointerCapture(e.pointerId);
      } catch (err) {
        /* ignore */
      }
    }
    const w = g.row.offsetWidth;
    const x = Math.abs(dx) > w * 0.6 ? Math.sign(dx) * (w * 0.6 + (Math.abs(dx) - w * 0.6) * 0.3) : dx;
    g.dx = x;
    g.inner.style.transform = `translateX(${x}px)`;
    g.row.classList.toggle('swipe-left', x < 0);
    const armed = Math.abs(x) > Math.min(110, w * 0.3);
    if (armed !== g.armed) {
      g.armed = armed;
      g.row.classList.toggle('armed', armed);
      if (armed) U.haptic();
    }
  });
  const endPointer = (e, cancelled) => {
    if (!g || (e && e.pointerId !== g.id)) return;
    const st = g;
    g = null;
    if (st.type === 'drag') return endDrag(st, cancelled);
    if (st.type !== 'swipe') return;
    suppressClickUntil = Date.now() + 350;
    st.inner.style.transition = '';
    if (st.armed && !cancelled) {
      const dir = st.dx > 0 ? 1 : -1;
      st.inner.style.transform = `translateX(${dir * (st.row.offsetWidth + 20)}px)`;
      setTimeout(() => (dir > 0 ? M.tasksUI.complete(st.row.dataset.id, st.row, true) : M.tasksUI.snooze(st.row.dataset.id, st.row)), 170);
    } else {
      st.inner.style.transform = '';
      setTimeout(() => st.row.classList.remove('swiping', 'swipe-left', 'armed'), 250);
    }
  };
  document.addEventListener('pointerup', (e) => endPointer(e, false));
  document.addEventListener('pointercancel', (e) => endPointer(e, true));

  function startDrag(e, row) {
    if (!row) return;
    e.preventDefault();
    const list = row.parentElement;
    const rows = [...list.querySelectorAll(':scope > .task')];
    const idx = rows.indexOf(row);
    const sy = window.scrollY;
    g = {
      type: 'drag', id: e.pointerId, row, list, rows, idx, target: idx, lastY: e.clientY, startY: e.clientY + sy,
      rects: rows.map((r) => {
        const b = r.getBoundingClientRect();
        return { top: b.top + sy, h: b.height };
      }),
    };
    g.h = g.rects[idx].h;
    list.classList.add('is-sorting');
    row.classList.add('dragging');
    try {
      row.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    U.haptic();
    const tick = () => {
      if (!g || g.type !== 'drag') return;
      const edge = 80;
      const bottomEdge = window.innerHeight - edge - (window.innerWidth < 900 ? 64 : 0);
      let v = 0;
      if (g.lastY < edge) v = -Math.ceil((edge - g.lastY) / 6);
      else if (g.lastY > bottomEdge) v = Math.ceil((g.lastY - bottomEdge) / 6);
      if (v) {
        window.scrollBy(0, v);
        updateDrag();
      }
      g.raf = requestAnimationFrame(tick);
    };
    g.raf = requestAnimationFrame(tick);
  }
  function updateDrag() {
    const s = g;
    const first = s.rects[0];
    const last = s.rects[s.rects.length - 1];
    const me = s.rects[s.idx];
    let dy = s.lastY + window.scrollY - s.startY;
    dy = U.clamp(dy, first.top - me.top - 6, last.top + last.h - (me.top + me.h) + 6);
    s.row.style.transform = `translateY(${dy}px)`;
    const center = me.top + me.h / 2 + dy;
    let t = 0;
    s.rects.forEach((r, i) => {
      if (i !== s.idx && r.top + r.h / 2 < center) t++;
    });
    s.target = t;
    s.rows.forEach((r, i) => {
      if (i === s.idx) return;
      let shift = 0;
      if (s.idx < t && i > s.idx && i <= t) shift = -s.h;
      else if (s.idx > t && i >= t && i < s.idx) shift = s.h;
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }
  function endDrag(s, cancelled) {
    cancelAnimationFrame(s.raf);
    suppressClickUntil = Date.now() + 300;
    const { idx, target, rects, row } = s;
    let finalDy = 0;
    if (!cancelled && target > idx) finalDy = rects[target].top + rects[target].h - (rects[idx].top + s.h);
    else if (!cancelled && target < idx) finalDy = rects[target].top - rects[idx].top;
    row.style.transition = 'transform .18s cubic-bezier(.2,.8,.2,1)';
    row.style.transform = `translateY(${finalDy}px)`;
    if (cancelled) s.rows.forEach((r) => r !== row && (r.style.transform = ''));
    setTimeout(() => {
      s.list.classList.remove('is-sorting');
      row.classList.remove('dragging');
      s.rows.forEach((r) => {
        r.style.transform = '';
        r.style.transition = '';
      });
      if (!cancelled && target !== idx) {
        const ids = s.rows.map((r) => r.dataset.id);
        const [moved] = ids.splice(idx, 1);
        ids.splice(target, 0, moved);
        M.store.tasks.reorder(ids);
      }
    }, 190);
  }

  /* ---------------- Small render helpers shared by views ---------------- */
  M.h = {
    bar(p, key, opts) {
      const o = opts || {};
      return `<div class="bar${o.cls ? ' ' + o.cls : ''}" ${o.color ? `style="--bar:${o.color}"` : ''} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}" ${o.label ? `aria-label="${U.esc(o.label)}"` : ''}><span class="bar-fill" data-p="${U.clamp(p, 0, 100).toFixed(2)}" data-k="${key}"></span>${o.marker != null ? `<span class="bar-marker" style="left:${U.clamp(o.marker, 0, 100)}%" title="${U.esc(o.markerLabel || '')}"></span>` : ''}</div>`;
    },
    ring(p, key, opts) {
      const o = opts || {};
      return `<span class="ring-wrap ${o.cls || ''}" ${o.color ? `style="--ring:${o.color}"` : ''}><svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle class="ring-track" cx="18" cy="18" r="15"/><circle class="ring-fill" cx="18" cy="18" r="15" pathLength="100" data-p="${U.clamp(p, 0, 100).toFixed(2)}" data-k="${key}"/></svg>${o.label != null ? `<span class="ring-label">${o.label}</span>` : ''}</span>`;
    },
    pill(status) {
      const map = {
        done: ['good', 'done', 'Achieved'],
        'on-track': ['good', 'trend', 'On track'],
        'at-risk': ['warn', 'alert', 'At risk'],
        overdue: ['bad', 'alert', 'Overdue'],
        ahead: ['good', 'up', 'Ahead of pace'],
        slight: ['warn', 'down', 'Slightly behind'],
        behind: ['bad', 'down', 'Behind pace'],
        achieved: ['good', 'check', 'Achieved'],
        current: ['accent', 'flag', 'In progress'],
        upcoming: ['', 'circle', 'Upcoming'],
      };
      const [cls, icon, label] = map[status] || ['', 'circle', status];
      return `<span class="pill ${cls}">${M.icon(icon)}${label}</span>`;
    },
    empty(icon, title, text, action) {
      return `<div class="empty"><div class="empty-icon">${M.icon(icon)}</div><h3>${U.esc(title)}</h3>${text ? `<p>${U.esc(text)}</p>` : ''}${action || ''}</div>`;
    },
  };
})();
