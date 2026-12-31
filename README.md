# Cache Dash (Locus)

Cache Dash is a privacy-first, offline geocaching and outdoor racing app. The Capacitor shell is named **Locus** (`com.locus.geocache`). GPS, maps, scores, and missions stay on the device in IndexedDB. There is no account and no backend.

## Features

- Non-blocking interactive map designer with drag-to-place pins, instant Delete + Undo, 1-tap **Starter Course Templates** (Family Park Hunt, 5K Trail Loop, Guided Audio Tour, Hunter Escape Sprint), or custom Quick Scatter courses
- **Classic Race Mode** (hands-free check-in, animated capture shockwaves, 2x/3x combos, **5x Time-Limited Hot Drops**, Personal Bests) AND **Guided Audio Tour Mode** (relaxed Waypoint Story Cards with offline **Read Aloud**)
- Pre-race **Course Stats & Walk/Jog Time Estimator** chip right in the Mission Header
- Tactical HUD with interactive compass dial (iOS compass calibration + 1-tap target framing), distance, dashed target line, live walked/remaining route telemetry, **PB Ghost Split** pace comparison (`-14s vs PB`), and GPS breadcrumb trail
- Local **Course Library** (save and switch between multiple courses in 1 tap) and **Run History** in IndexedDB with 1-tap map trail preview and standard **GPX 1.1** route export
- Live Roster search and status filtering (`All / Left / Done`), optional sequential routes with 1-tap **Smart Route Optimizer** (2-opt shortest path + Undo), Daylight/Night themes, and imperial or metric units
- Street, satellite, and topographic maps (100% offline-bundled Leaflet CSS & SVG pins) plus 1-tap **Offline Backcountry Map Pack** tile pre-caching
- Adversary mode (Stalker, Hunter, Slayer), master volume control, and warm/cold proximity sonar with optional local text-to-speech
- Indoor test mode: click the map to walk a course without GPS
- Offline **Inline SVG QR Code** share card, **Printable Trail Cue Sheet** (1-page paper backup with QR + clues + WGS84 coordinates), **Unified Import Hub** (file picker, paste share link, and native camera QR scanner), checksummed `.gcache` import/export, and standard `.gpx` 1.1 waypoint/track import via picker or drag-and-drop
- CRC32-verified **Full Local Profile Backup & Restore** (caches, saved courses, run history, Personal Bests, settings) plus explicit **OFFLINE** status indicator
- Visible build version & git-SHA QC badge (`v2.0.0 · <sha>`) in the header and settings footer
- Desktop keyboard shortcuts (`A` Add, `R` Roster, `F` Fit All, `M` Map Style, `N` Next Target, `?` Field Guide, `Esc` Close)

## Tech stack

- [Vite](https://vite.dev/) for the web app
- [Leaflet](https://leafletjs.com/) for the map
- [Capacitor](https://capacitorjs.com/) 8 for Android and iOS shells
- Local persistence via IndexedDB (`LocusDB`)

## Run and build (web)

Requires Node.js and npm.

```bash
npm ci
npm test          # run unit & torture tests (node --test)
npm run dev       # local dev server
npm run build     # production build
npm run preview   # serve the production build
```

`npm run build` runs `vite build` and writes the site to **`dist/`**. That directory is the publish folder for a Netlify deploy (`npm run build`, publish `dist`). `public/_redirects` is copied into `dist` so client routes fall back to `index.html`.

## Android

After a web build, sync the Capacitor project and open it in Android Studio (Android SDK required):

```bash
npm run build
npx cap sync android
npx cap open android
```

From Android Studio, run the `app` configuration on a device or emulator. A debug APK can also be built with the Gradle wrapper once the SDK is installed:

```bash
cd android && ./gradlew assembleDebug
```

The iOS project under `ios/` syncs the same way (`npx cap sync ios`) and needs Xcode on macOS.

## Map tiles

| Style | Source |
| --- | --- |
| Street | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors |
| Satellite | Tiles © [Esri](https://www.esri.com/) — World Imagery |
| Topographic | © [OpenTopoMap](https://opentopomap.org/) (OSM data) |

The default map view (`39.09, -96.71`) is a generic continental-US center used only until GPS or a saved course is available. It is not a home location.

## License

[MIT](LICENSE) © 2026 Matthew Jett Hall
