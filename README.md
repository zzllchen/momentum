# Momentum

A fast personal planner: **daily tasks & habits → yearly goals → revenue targets → the road to RM100M and IPO**, in one place.
No frameworks, no build step, no accounts — it opens instantly and keeps working offline.

**Live:** <https://zzllchen.github.io/momentum/> (hosted on GitHub Pages from this repo)

## Run it on your laptop

```powershell
node serve.mjs
```

Run it inside this folder, then open <http://localhost:5173>. (Double-clicking `index.html` also works, but offline mode needs the server.)

## Install it on your phone

1. Open <https://zzllchen.github.io/momentum/> on your phone.
   - **iPhone (Safari):** Share → *Add to Home Screen*.
   - **Android (Chrome):** ⋮ → *Install app*.
2. It now opens full-screen like a native app and works without signal.

## Ship an update

1. Bump `VERSION` in `sw.js` (e.g. `momentum-v2`) so phones fetch the new files.
2. Commit and push to `main` — GitHub Pages republishes in about a minute.
3. Open the app twice on your phone (the first open downloads the update, the second shows it).

> Data lives in each browser separately. Your phone and laptop will **not** sync yet — use
> **Settings → Export / Restore** to move data, or add cloud sync (see below).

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

## Backups

Settings → **Export** downloads `momentum-backup-YYYY-MM-DD.json`. **Restore** loads it back.
Browsers can clear site data, so export now and then (monthly is plenty).

## How it's built

```
momentum/
  index.html            app shell
  manifest.webmanifest  PWA install info
  sw.js                 offline cache (bump VERSION when you ship changes)
  serve.mjs             tiny local server
  css/app.css           design tokens (light + dark) and all styles
  js/util.js            dates (local time, never UTC), money formatting
  js/parse.js           quick-add parser + repeat rules
  js/store.js           data store + storage adapter  ← the only place data is read/written
  js/sample.js          demo data (generated relative to today)
  js/ui.js              sheets, toasts, undo, swipe & drag gestures
  js/charts.js          small SVG charts
  js/views/*.js         Today, Overview, Goals, Revenue, Roadmap, Settings
  tools/make-icons.mjs  regenerates the app icons
```

### Data model

One JSON document (`localStorage["momentum:data:v1"]`), versioned with `schemaVersion`:

- `tasks[]` — `id, title, notes, priority (1–4), due, tags[], goalId, recur, done, doneAt, order`
- `habits[]` — `id, name, emoji, days[] (0=Sun), log{ "YYYY-MM-DD": 1 }`
- `goals[]` — `id, title, year, targetDate, mode (milestones | metric | revenue | manual), milestones[], metric{current,target,unit}`
- `revenue` — `targets{ "2026": 1000000 }`, `entries[] { id, date, amount, note }` (month totals are sums of entries)
- `roadmap[]` — `id, title, kind (revenue | checklist), amount, targetYear, notes, actions[]`

Every record has a string `id` plus `createdAt` / `updatedAt`, which is what a sync engine needs.

### Adding cloud sync + login later

`js/store.js` saves through an **adapter** with two methods: `load()` and `save(data)`.
To go multi-device, write a `SupabaseAdapter` (or Firebase / your own API) with the same two methods,
add a sign-in screen, and set `M.store.adapter`. Nothing in the views needs to change.
A natural first step is one row per user holding this JSON; later split into tables
(`tasks`, `habits`, `goals`, `revenue_entries`, `roadmap`) using the ids above.
