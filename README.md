# Momentum

A fast personal planner: **daily tasks & habits → yearly goals → revenue targets → the road to RM100M and IPO**, in one place.
The app itself has no frameworks and no build step — it opens instantly and keeps working offline.
Optional **sync between your devices** runs on your own Cloudflare account, with passkey sign-in (Face ID / fingerprint / Windows Hello).

- **With sync:** Cloudflare Pages (address shown after `npm run deploy`)
- **Without sync:** <https://zzllchen.github.io/momentum/> (GitHub Pages copy — data stays on each device)

## Everyday use

| Do this | How |
|---|---|
| Add a task | Type in the box and press Enter. `Call supplier tmr p1 #sales` sets the date, priority and tag. |
| Dates | `today` `tmr` `fri` `next week` `in 3 days` `25 dec` `25/12` |
| Repeat | `daily` `weekdays` `every mon` `weekly` `monthly` `yearly` |
| Complete | Tap the circle, or swipe the task **right** |
| Snooze a day | Swipe the task **left** |
| Reorder | Drag the ⋮⋮ handle (or `Alt + ↑/↓` on a keyboard) |
| Edit details | Tap the task — notes, due date, priority, repeat, goal, tags |
| Habits | Tap a habit card to tick today; streaks skip your rest days |
| Log a sale | Revenue → **Log sale** (`12k`, `1.2m` work), or type month totals into the table |
| Undo | Every complete/delete/edit shows an **Undo** toast |
| Keyboard | `N` new task · `Esc` close |

## Install it on your phone

Open the app's address on your phone, then:
- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** ⋮ → *Install app*.

## Sync between your devices

1. **First device:** Settings → *Sync across devices* → enter your **setup code** → *Set up*. Your phone or laptop creates a passkey and everything on this device goes up to your account.
2. **Each other device:** same steps. If it already has data (for example the sample data), Momentum asks whether to **use your synced data** (recommended) or keep both.
3. After that it's automatic: changes sync a moment after you make them, when the app comes back to the front, and every 5 minutes. Offline changes wait and sync later.
4. The sidebar (laptop) shows *Synced / Syncing… / Offline / Sign in to sync*. On a phone, an amber dot on the Settings button means sync needs attention.

How it works: every record (task, habit, goal, sale, milestone, setting) has an `updatedAt` time and the **newest version wins**.
Deletions are remembered for a year, so a task deleted on your phone also disappears from your laptop. Undo, import, *Start fresh* and *Sample data* all sync too.
Settings → Devices lists your passkeys; remove a lost phone there.

## Deploy (Cloudflare, with sync)

One-time setup, run inside this folder (`wrangler` uses your Cloudflare login):

```powershell
npm install
npx wrangler d1 create momentum
```

Copy the `database_id` it prints into `wrangler.toml`, then:

```powershell
npm run db:migrate
npx wrangler pages project create momentum --production-branch main
npx wrangler pages secret put SESSION_SECRET --project-name momentum
npx wrangler pages secret put SETUP_CODE --project-name momentum
npm run deploy
```

- `SESSION_SECRET`: paste any long random text (it signs your sign-in cookie).
- `SETUP_CODE`: a private code only you know — it's what lets a new device join. Keep it somewhere safe.

**Shipping an update:** `npm run deploy`. The offline cache version is stamped automatically, so phones pick up the new version the next time they open the app.

**Moving from the GitHub Pages copy:** there, Settings → *Export*; on the Cloudflare address, Settings → *Restore from backup*, then turn on sync.

## Run it on your laptop

- Quick, no sync: `node serve.mjs` → <http://localhost:5173>
- With the sync server: create `.dev.vars` containing `SESSION_SECRET=…` and `SETUP_CODE=…`, then
  `npm run db:migrate:local` and `npm run pages:dev` → <http://localhost:8789>

## Backups

Settings → **Export** downloads `momentum-backup-YYYY-MM-DD.json`. **Restore** loads it back.
With sync on, your data also lives in your Cloudflare database — but a monthly export is still a good habit.

## How it's built

```
momentum/
  index.html            app shell
  manifest.webmanifest  PWA install info
  sw.js                 offline cache (never caches /api)
  css/app.css           design tokens (light + dark) and all styles
  js/util.js            dates (local time, never UTC), money formatting
  js/parse.js           quick-add parser + repeat rules
  js/store.js           data store, deletion records, sync merge  ← the only place data is changed
  js/sync.js            sync engine + passkey sign-in (no libraries)
  js/sample.js          demo data (generated relative to today)
  js/ui.js              sheets, toasts, undo, swipe & drag gestures
  js/charts.js          small SVG charts
  js/views/*.js         Today, Overview, Goals, Revenue, Roadmap, Settings
  functions/api/        Cloudflare Pages Functions: sync.ts, auth/[[path]].ts (passkeys)
  server/auth.ts        signed session cookie helpers
  migrations/           D1 database schema
  tools/build.mjs       copies the app into dist/ and stamps the cache version
  tools/make-icons.mjs  regenerates the app icons
  serve.mjs             tiny local server (no sync)
```

### Data model

On each device: one JSON document (`localStorage["momentum:data:v1"]`), versioned with `schemaVersion`:

- `tasks[]` — `id, title, notes, priority (1–4), due, tags[], goalId, recur, done, doneAt, order`
- `habits[]` — `id, name, emoji, days[] (0=Sun), log{ "YYYY-MM-DD": 1 }`
- `goals[]` — `id, title, year, targetDate, mode (milestones | metric | revenue | manual), milestones[], metric{current,target,unit}`
- `revenue` — `targets{ "2026": 1000000 }` + `targetsAt`, `entries[] { id, date, amount, note }` (month totals are sums of entries)
- `roadmap[]` — `id, title, kind (revenue | checklist), amount, targetYear, notes, actions[]`
- `tombstones[]` — `{ t, id, at }` deletions waiting to reach your other devices

On the server (D1): one `records` row per item (`owner, t, id, data, updated_at, deleted, rev`). The theme stays per device.
