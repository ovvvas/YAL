# YAL — یل

Offline-first, bilingual (Persian RTL / English LTR) functional fitness, CrossFit, and bodyweight training Progressive Web App.

## Features

- **Appearance & Localization**: Light/Dark/AMOLED/System themes, 6 accent presets, text scaling, instant Persian (`fa` RTL) and English (`en` LTR) switching, numeral styles, and metric/imperial units.
- **Timing Engine**: Drift-free monotonic-clock Stopwatch, Countdown, For Time, AMRAP, EMOM, Tabata, and Custom Interval modes with Web Audio cues and wake lock.
- **Equipment & Exercise Library**: 12 core equipment items, 57 bilingual exercises, search/filtering, and custom exercise CRUD.
- **WODs & Quick Workout Generator**: 18 curated WODs across categories plus a balanced equipment-aware Quick Workout Generator connected directly to the timer.
- **9 Challenge Engines**: Deck of Pain, Juarez Valley, Ladder Up/Down, Mike Tyson Squats, Greasing the Groove (persistent daily board), Wave After Wave, Five Hundred, Persian Push-up (auto-plank countdown), and Seven Trials (Haft Khan).
- **Dashboard & Profile**: Daily Challenge rotation, weekly calendar (Jalali/Gregorian), duration ring, progress trend SVG chart, completed challenge PRs, BMI trend chart, weight log CRUD, and searchable unified history.
- **Offline PWA & Portable Backups**: Service worker precaching, in-app install prompt, versioned v2 JSON export/import with SHA-256 checksum, Merge/Replace restore with rollback snapshot, v1→v2 schema migration, and factory reset.

## Local Development

```bash
npm install
npm run dev
```

## Checks & Build

```bash
npm run lint   # TypeScript type check
npm test       # Unit tests (48 tests across 10 suites)
npm run build  # Production build + PWA service worker in dist/
```

## Deploy to GitHub Pages

1. Push this repository to GitHub on the `main` branch.
2. In your repository **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` workflow automatically runs type checks, unit tests, builds with the right `VITE_BASE_PATH`, and deploys to GitHub Pages.
