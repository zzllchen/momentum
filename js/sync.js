/*
 * Momentum — sync between your devices through your own Cloudflare server.
 *
 * Sign-in uses passkeys (Face ID / fingerprint / Windows Hello). The first device is set up with a
 * private setup code; after that each device just signs in.
 * Every record carries `updatedAt`; the newest version of a record wins (on the server and here).
 * The server hands out a running number (`rev`) so each device only downloads what changed.
 * When Momentum is opened somewhere without the server (GitHub Pages, `node serve.mjs`) sync stays off.
 */
(function () {
  'use strict';
  const M = window.M;
  const U = M.util;
  const S = M.store;
  const K = { rev: 'momentum:sync:rev', pushed: 'momentum:sync:pushed', at: 'momentum:sync:at', on: 'momentum:sync:on' };
  const ls = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, String(v));
      } catch (e) {
        /* private mode: sync still works, it just re-sends more */
      }
    },
    del(k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {
        /* ignore */
      }
    },
  };

  const Y = (M.sync = {
    state: { status: 'checking', at: Number(ls.get(K.at)) || null, message: '' },
    server: null, // { available, ready, signedIn, hasPasskeys }
  });
  const listeners = new Set();
  Y.onChange = (fn) => listeners.add(fn);
  const emit = (patch) => {
    Object.assign(Y.state, patch);
    listeners.forEach((fn) => fn(Y.state));
    return Y.state;
  };
  const on = () => !!ls.get(K.on);
  const setCursor = (rev, pushed) => {
    ls.set(K.rev, rev);
    ls.set(K.pushed, pushed);
  };

  /* ---------------- Server calls ---------------- */
  async function post(path, data) {
    const r = await fetch(`./api/${path}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || `Error ${r.status}`), { status: r.status });
    return j;
  }
  Y.status = async () => {
    try {
      const r = await fetch('./api/auth/status', { credentials: 'include', cache: 'no-store' });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) Y.server = { available: false };
      else Y.server = Object.assign({ available: true }, await r.json());
    } catch (e) {
      Y.server = { available: false, offline: !navigator.onLine };
    }
    return Y.server;
  };

  /* ---------------- Passkeys (WebAuthn) ---------------- */
  const b64u = {
    toBuf: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)).buffer,
    fromBuf: (b) => {
      const a = new Uint8Array(b);
      let s = '';
      for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
      return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
  };
  const credIds = (list) => (list || []).map((c) => Object.assign({}, c, { id: b64u.toBuf(c.id) }));
  const common = (cred) => ({
    id: cred.id,
    rawId: b64u.fromBuf(cred.rawId),
    type: cred.type,
    authenticatorAttachment: cred.authenticatorAttachment || undefined,
    clientExtensionResults: cred.getClientExtensionResults ? cred.getClientExtensionResults() : {},
  });
  async function createPasskey(o) {
    const publicKey = Object.assign({}, o, {
      challenge: b64u.toBuf(o.challenge),
      user: Object.assign({}, o.user, { id: b64u.toBuf(o.user.id) }),
      excludeCredentials: credIds(o.excludeCredentials),
    });
    delete publicKey.hints;
    const cred = await navigator.credentials.create({ publicKey });
    const r = cred.response;
    return Object.assign(common(cred), {
      response: { clientDataJSON: b64u.fromBuf(r.clientDataJSON), attestationObject: b64u.fromBuf(r.attestationObject), transports: r.getTransports ? r.getTransports() : [] },
    });
  }
  async function usePasskey(o) {
    const publicKey = Object.assign({}, o, { challenge: b64u.toBuf(o.challenge), allowCredentials: credIds(o.allowCredentials) });
    delete publicKey.hints;
    const cred = await navigator.credentials.get({ publicKey });
    const r = cred.response;
    return Object.assign(common(cred), {
      response: {
        clientDataJSON: b64u.fromBuf(r.clientDataJSON),
        authenticatorData: b64u.fromBuf(r.authenticatorData),
        signature: b64u.fromBuf(r.signature),
        userHandle: r.userHandle ? b64u.fromBuf(r.userHandle) : undefined,
      },
    });
  }
  const friendly = (e) => (/NotAllowed|cancel|timed out|abort/i.test(`${e && e.name} ${e && e.message}`) ? 'Cancelled — try again when you’re ready.' : (e && e.message) || String(e));

  Y.supported = () => !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  Y.guessDeviceName = () => {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android phone';
    if (/Windows/.test(ua)) return 'Windows laptop';
    if (/Mac/.test(ua)) return 'Mac';
    return 'This device';
  };
  /** Add a passkey for this device (needs the setup code unless already signed in), then sync. */
  Y.registerDevice = async (setupCode, deviceName) => {
    try {
      const { challengeId, options } = await post('auth/register/options', { setupCode });
      const response = await createPasskey(options);
      await post('auth/register/verify', { challengeId, response, deviceName: deviceName || Y.guessDeviceName() });
    } catch (e) {
      throw new Error(friendly(e));
    }
    await Y.status();
    return Y.firstSync();
  };
  Y.signIn = async () => {
    try {
      const { challengeId, options } = await post('auth/login/options');
      const response = await usePasskey(options);
      await post('auth/login/verify', { challengeId, response });
    } catch (e) {
      throw new Error(friendly(e));
    }
    await Y.status();
    return Y.firstSync();
  };
  /** Signing out pauses sync; this device stays linked, so signing back in just catches up. */
  Y.signOut = async () => {
    await post('auth/logout').catch(() => {});
    await Y.status();
    return emit({ status: 'signin', message: '' });
  };
  /** Unlink this device completely (next sign-in asks how to combine data again). */
  Y.forget = () => {
    ls.del(K.on);
    setCursor(0, 0);
  };
  Y.devices = () =>
    fetch('./api/auth/devices', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { devices: [] }))
      .then((j) => j.devices || [])
      .catch(() => []);
  Y.removeDevice = (id) => post('auth/devices/remove', { id });

  /* ---------------- Sync ---------------- */
  let running = null;
  Y.syncNow = () => {
    if (!running) running = doSync().finally(() => (running = null));
    return running;
  };
  const send = (since, changes) =>
    fetch('./api/sync', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ since, changes }) });

  async function doSync() {
    if (!navigator.onLine) return emit({ status: 'offline' });
    emit({ status: 'syncing' });
    const since = Number(ls.get(K.rev)) || 0;
    const pushedAt = Number(ls.get(K.pushed)) || 0;
    const startedAt = Date.now();
    const changes = S.syncCollect(pushedAt);
    let res;
    try {
      res = await send(since, changes);
    } catch (e) {
      return emit({ status: navigator.onLine ? 'error' : 'offline', message: 'Couldn’t reach the sync server.' });
    }
    if (res.status === 404 || res.status === 405) return emit({ status: 'unavailable' });
    if (res.status === 401 || res.status === 403) return emit({ status: 'signin', message: 'Your sign-in expired.' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return emit({ status: 'error', message: `Sync failed (error ${res.status}).` });
    const body = await res.json();
    S.syncApply(body.changes);
    setCursor(body.rev, startedAt);
    ls.set(K.at, Date.now());
    return emit({ status: 'ok', at: Date.now(), message: '' });
  }

  /**
   * First sync on a device. If your account already has data from another device and this device has
   * its own (e.g. the sample data), ask before mixing them.
   */
  Y.firstSync = async () => {
    if (on()) return Y.syncNow();
    emit({ status: 'syncing' });
    let res;
    try {
      res = await send(0, []);
    } catch (e) {
      return emit({ status: 'error', message: 'Couldn’t reach the sync server.' });
    }
    if (!res.ok) return emit({ status: res.status === 401 ? 'signin' : 'error', message: res.status === 401 ? '' : `Sync failed (error ${res.status}).` });
    const body = await res.json();
    const remote = (body.changes || []).filter((c) => !c.deleted && c.t !== 'kv').length;
    const adopt = () => {
      S.adoptRemote(body.changes);
      setCursor(body.rev, Date.now());
      ls.set(K.on, 1);
      ls.set(K.at, Date.now());
      M.toast('Synced — this device now shows your data from your other devices');
      return emit({ status: 'ok', at: Date.now(), message: '' });
    };
    if (remote && !S.hasData()) return adopt();
    if (remote) {
      const choice = await M.confirm({
        title: 'Use your synced data here?',
        message: `Your account already has ${U.plural(remote, 'item')} from your other devices. Replace what’s on this device with them (recommended), or keep both — keeping both can create duplicates, like two copies of the sample tasks.`,
        confirm: 'Use synced data',
        cancel: 'Keep both',
        dismiss: null,
      });
      if (choice === null) return emit({ status: 'paused', message: 'Sync is paused until you choose how to combine your data.' });
      if (choice) return adopt();
    }
    // Empty account (this is your first device) or "keep both": send everything, take everything.
    setCursor(0, 0);
    ls.set(K.on, 1);
    const st = await Y.syncNow();
    if (st.status === 'ok' && !remote) M.toast('Sync is on — this device’s data is now in your account');
    return st;
  };

  /** Decide what to do when the app opens. */
  Y.init = async () => {
    const srv = await Y.status();
    if (!srv.available) return emit({ status: on() && srv.offline ? 'offline' : 'unavailable' });
    if (!srv.ready) return emit({ status: 'unavailable', message: 'The sync server isn’t fully set up yet.' });
    if (!srv.signedIn) return emit({ status: 'signin', message: '' });
    return on() ? Y.syncNow() : Y.firstSync();
  };

  // Send changes a moment after you make them, and catch up whenever the app comes back to the front.
  let timer = null;
  S.subscribe(() => {
    if (S.applyingRemote || !on() || !['ok', 'error', 'offline', 'syncing'].includes(Y.state.status)) return;
    clearTimeout(timer);
    timer = setTimeout(Y.syncNow, 1500);
  });
  const catchUp = () => on() && Y.state.status !== 'signin' && Y.state.status !== 'unavailable' && Y.syncNow();
  window.addEventListener('online', catchUp);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && catchUp());
  setInterval(() => document.visibilityState === 'visible' && catchUp(), 5 * 60 * 1000);

  /** Short label for the status indicator. */
  Y.label = () => {
    const s = Y.state;
    switch (s.status) {
      case 'ok': return { cls: 'ok', text: 'Synced', title: s.at ? `Last synced ${ago(s.at)}` : 'Synced' };
      case 'syncing': return { cls: 'busy', text: 'Syncing…', title: 'Syncing with your other devices' };
      case 'offline': return { cls: 'idle', text: 'Offline', title: 'Changes are saved here and will sync when you’re back online' };
      case 'signin': return { cls: 'warn', text: 'Sign in to sync', title: 'Open Settings to sign in' };
      case 'paused':
      case 'error': return { cls: 'warn', text: 'Sync issue', title: s.message || 'Open Settings for details' };
      default: return { cls: S.saveError ? 'error' : 'ok', text: S.saveError ? 'Not saved' : 'Saved locally', title: 'Everything is saved in this browser' };
    }
  };
  function ago(t) {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return U.relDay(U.key(new Date(t))).toLowerCase();
  }
  Y.ago = ago;
})();
