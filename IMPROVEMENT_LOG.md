# Cache Dash — Recursive Self-Improvement Log

## Project Profile
- **Project:** Cache Dash (Capacitor shell: Locus, `com.locus.geocache`)
- **Type:** Outdoor Geocaching & GPS Racing Game / Mobile-First Web App (Vite + Leaflet + Capacitor + IndexedDB)
- **Audience (Assumed):** Outdoor walkers, trail runners, families, and event organizers who want instant, privacy-first, offline-capable geocaching races without accounts or servers.
- **North Star:** *This product wins when the user feels like an explorer holding a crisp, responsive field instrument that turns any neighborhood or trail into an exhilarating, effortless race.*

## Protect What Works (Do Not Sand Off)
1. **100% local, zero-account privacy architecture** — IndexedDB persistence, open `.gcache` JSON import/export with CRC32 verification.
2. **High-contrast Field Instrument visual language** — Daylight & Night Trail themes, crisp Plus Jakarta Sans + JetBrains Mono typography, tactile glass panels, clear WCAG 2.2 AA+ color tokens.
3. **One-screen Quick Scatter & clean thumb-zone bottom dock** — Users can go from blank map to 10 scattered caches and an active race in under 15 seconds.
4. **Hands-free core gameplay loop** — Auto-trigger capture countdown, combo multiplier (2x / 3x), Sequential route mode, Adversary (Hunter) pursuit mode, and Warm/Cold proximity sonar.
5. **Clean mobile ergonomics** — `390x844` layout fits cleanly with zero horizontal overflow and generous touch targets.

---

## Phase 0: Baseline (2026-12-19)

### Measured Metrics
- **Build Status:** `vite build` passes in `136 ms` (after restoring `node_modules` via `npm ci` using bundled Node npm).
- **Automated Tests:** None (`0` test files, no `test` script in `package.json`).
- **Initial Load Time (Dev, 1280x800):** `640 ms`, HTTP `200`, `0` console errors.
- **Production Bundle (`dist/`):**
  - `dist/index.html`: `30.69 kB` (`7.03 kB` gzip)
  - `dist/assets/index-*.css`: `31.92 kB` (`6.42 kB` gzip)
  - `dist/assets/index-*.js`: `273.99 kB` (`83.85 kB` gzip)
  - Total JS/CSS/HTML chunks: `~360 kB`
- **Source Footprint:** `7` core source files (`index.html`, `src/*`), `5,076` lines (`src/main.js` is a `2,708`-line monolith).
- **Identified Waste:**
  - `test_extract/` — `16` tracked files from an abandoned build output, `0` references in codebase.
  - `public/help.html` — `6.8 kB` stale standalone help page, `0` references (`btn-show-help` renders `FAQ.md` via `marked`).
- **External Network Dependencies Violating Offline-First:**
  - `index.html` loads `leaflet.css` from `https://unpkg.com/leaflet@1.9.4/dist/leaflet.css` even though `leaflet` is installed in `node_modules`.
  - `src/main.js` loads default draft marker PNGs from `https://unpkg.com/leaflet@1.9.4/dist/images/*`.

### Verified Bugs & Friction (From Live Browser Walkthrough)
1. **Indoor Test Mode Telemetry & Tether Desync (Critical Gameplay Bug):** Clicking the map in Indoor Test Mode calls `updateUserLocationMarker()` *before* `setStoredHome()`, so the HUD distance/bearing and dashed blue tether line stay frozen on the previous position while the blue player dot moves (`step_22_shot_1.png`).
2. **Marker Popups Occluded by Active HUD / Mission Header (High UX Bug):** Opening a marker popup near the upper center renders behind `#ui-layer` (`z-index: 10`), hiding the cache title, distance, and close button (`step_22_shot_1.png`).
3. **`fitAllCachesOnMap` Ignores Asymmetric Top HUD Padding (Medium UX Bug):** Symmetric padding (`[70, 90]`) leaves upper scattered caches tucked behind the ~160px top Mission Header (`step_4_shot_2.png`).
4. **No Automated Tests & Monolithic `src/main.js` (2,708 lines):** Risky geometry, checksum, import/export, and combo scoring logic have zero automated regression coverage.
5. **No Undo for Single-Cache Deletion & No Volume Control:** Deleting a cache requires a blocking confirmation modal; audio has only a binary on/off switch with no master volume slider.
6. **Capture Moment & Run Telemetry Lack Signature "Wow":** Securing a cache only shows a small toast and plays a basic 3-note chime—no visual capture burst on the map, no live GPS breadcrumb trail of where you walked/ran, and no total distance traveled or personal best tracking.

### Baseline Scorecard (Phase 0)
| # | Dimension | Baseline | Evidence |
|---|-----------|----------|----------|
| 1 | Core value | 7/10 | Core loop works end-to-end (scatter → start → navigate → check in → victory), but Indoor Test Mode telemetry desyncs and Leaflet CSS relies on external `unpkg.com` CDN. |
| 2 | User experience | 6/10 | Fast onboarding (<15s to play), clean mobile layout (`390x844`), but marker popups are occluded by top HUD and `fitBounds` tucks pins under header. |
| 3 | Visual craft | 7/10 | Strong Field Instrument palette, Daylight/Night themes, clear typography; lacks capture feedback motion and route trail polish. |
| 4 | Sound and feedback | 5/10 | WebAudio chimes/sonar/TTS implemented in code, but audio playback is UNVERIFIED in headless browser, no volume control, and no subtle UI feedback. |
| 5 | Performance | 8/10 | `136 ms` Vite build, `640 ms` dev load, `0` console errors; `renderAllSavedPins()` destroys and recreates every marker on every target switch. |
| 6 | Code health | 5/10 | Clean ES modules for `store/export/import/random_caches`, but `src/main.js` is `2,708` lines, `0` automated tests, and `17` unused tracked files (`test_extract/` + `help.html`). |
| 7 | Reliability | 6/10 | Atomic import validation and CRC32 checks exist, but offline-first is broken by `unpkg.com` Leaflet CSS/images and zero edge-case tests. |
| 8 | Accessibility | 7/10 | WCAG 2.2 AA contrast tokens, `aria-live` toasts, `Escape` handling, focus restore; missing modal/drawer focus trapping and keyboard shortcut cues. |
| 9 | Identity | 7/10 | Distinct outdoor tactical instrument feel ("Cache Dash"), though capture/race moments feel static compared to best-in-class fitness/exploration apps. |
| 10 | Wow | 5/10 | Compass dial and Hunter mode are cool concepts, but securing a cache has no memorable visual burst, no live breadcrumb trail, and no run distance/PB telemetry. |

---

## Playbook (Recursive Process Improvements)
- **Baseline Rule:** Always test both desktop (`1280x800`) and mobile (`390x844`) viewports in the live browser and inspect actual screenshots before scoring UX or visual craft.
- **Pass 1 Lesson:** Testing the *interaction claim* of a UI banner ("Tap the map or drag the pin to fine-tune position") exposed a hidden blocking backdrop bug (`#drawer-backdrop` intercepts map clicks and dismisses the Add Cache drawer). **New Playbook Rule:** For every instructional banner or hint in the UI, explicitly test the exact user gesture it promises in the browser.
- **Pass 2 Lesson:** Inspecting the actual `step_88_shot_1.png` screenshot of the new left-docked Cache Designer revealed a 68px horizontal overlap with the centered top Mission Header (`left: 320px` vs drawer `right: 388px`) that functional tests alone didn't fail on. **New Playbook Rule:** Whenever introducing a non-modal floating panel, check its bounding box against *all* persistent HUD chrome at `1280x800` and `390x844`.
- **Pass 3 Lesson:** Fading out persistent header/dock chrome during Cache Designer mode (`body.designer-open`) solved the overlap by *subtraction* rather than complex layout math, improving both desktop and mobile map visibility simultaneously. **New Playbook Rule:** Before adding complex responsive offset math to resolve overlapping overlays, first ask if the conflicting chrome should be hidden while that mode is active.
- **Pass 4 Lesson:** Extracting `src/audio.js` and `filterAndSortCaches()` unlocked direct unit testing for audio clamping/sonar math and Roster filtering while keeping `src/main.js` focused on orchestration. **New Playbook Rule:** Whenever adding a new feature, isolate its pure state/formatting/filtering logic into a side-effect-free module first so unit tests cover edge cases before touching the DOM.
- **Pass 5 Lesson:** Reading the actual Victory & Run History screenshots (`step_157`, `step_163`) caught a micro-copy pluralization flaw (`"1 caches"`) that functional tests never flag. **New Playbook Rule:** Always audit singular/plural copy (`1 cache` vs `2 caches`) on every newly rendered card or modal screenshot.
- **Pass 6 Lesson:** Decoupling `src/ui.js`, `src/audio.js`, `src/gpx.js`, and `src/geo.js` kept every new capability under 150 lines per module with instant `node --test` feedback (`79 ms`). **New Playbook Rule:** Keep new features in focused `<200`-line ES modules with dedicated unit tests rather than growing `src/main.js`.
- **Pass 7 Lesson:** Writing a 5,000-point GPX torture test + 10,000-cache `.gcache` stress test took `18.6 ms` to run and immediately proved that track-only GPX files won't freeze the map with thousands of pins. **New Playbook Rule:** Every file parser or importer must ship with a multi-thousand-item stress test verifying both bounded output and sub-50ms parse time.
- **Pass 8 Lesson:** Live browser verification caught an early `return` inside `DeviceOrientationEvent.requestPermission()` that silently skipped target framing when Chromium exposed a mock `requestPermission()` function. **New Playbook Rule:** Never `return` early from optional hardware-permission checks inside a dual-purpose UI button; run the permission request as a non-blocking side effect and always complete the primary visual action.
- **Pass 9 Lesson:** Syncing `README.md`, `FAQ.md`, `public/sw.js`, and `dist/` in the final pass prevents documentation drift and stale PWA shells from lagging behind shipped code. **New Playbook Rule:** Every run's final pass must verify `README.md`, in-app `FAQ.md`, Service Worker cache version, and production `dist/` build in lockstep.
- **Pass 10–12 Lesson:** Baking `package.json` version + `git rev-parse --short HEAD` into `vite.config.js` (`__APP_VERSION__` / `__GIT_SHA__`) and surfacing it in `#header-version-badge` + `#settings-version-footer` made visual QC against Git instant; pairing each expansive capability (`tiles.js`, `share.js`, `optimizeSequentialRoute`) with a bounded torture test caught edge cases before touching the DOM. **New Playbook Rule:** Always stamp compile-time semantic version + git SHA in the visible UI and bump `package.json` on every user-facing capability pass so QA can verify exact commits in screenshots and builds.
- **Pass 13–15 Lesson:** Adding a non-modal `edit_file` target that appeared twice in `src/store.js` (`request.onsuccess = () => resolve(id);`) briefly duplicated exports until caught immediately by `npm test && npm run build`. **New Playbook Rule:** Always include the enclosing function signature or 2+ unique context lines in `edit_file` targets, and run `npm run build` *after* the final git commit so compile-time `__GIT_SHA__` in `dist/` matches `HEAD` exactly.
- **Pass 16–18 Lesson:** In Pass 17, `edit_file` reported `Applied 11 edits (12 replacements)` — the extra 12th replacement injected `checkedInCount === 1` into `startGameLoop()`, caught immediately by live browser verification (`ReferenceError: checkedInCount is not defined`). **New Playbook Rule:** Immediately inspect `edit_file` output whenever `replacements > edits.length` and revert/narrow any unintended multi-match before running tests or committing.
- **Pass 19–21 Lesson:** Enforcing the Pass 18 Multi-Match Edit Audit rule produced zero duplicate-match defects across all 3 passes (every edit matched 1:1 on the first try), and verifying full JSON backup download (`6,796` bytes) live confirmed end-to-end data portability without touching OS print dialogs. **New Playbook Rule:** For browser-native dialogs that steal focus or cannot be dismissed headlessly (e.g., `window.print()`), verify the generated HTML/CSS via unit tests + confirm trigger button visibility in the live browser without invoking the OS modal.
- **Pass 22–24 Lesson:** Vite immediately flagged `[INEFFECTIVE_DYNAMIC_IMPORT]` when `src/templates.js` statically imported `src/random_caches.js` while `src/main.js` still dynamically imported it; converting to a static import restored a 100% zero-warning build. **New Playbook Rule:** Treat any Vite/bundler warning (including ineffective dynamic imports) as a build regression and eliminate it in the next commit so `npm run build` stays zero-warning.
- **Pass 25–27 Lesson:** Extracting all 9 Leaflet tile/icon factories into `src/map_overlays.js` removed 68 net lines from `src/main.js` with zero visual regression verified live (`step_47_shot_1.png`), while the pure `computePbSplitStatus()` function allowed testing target/ahead/behind/even splits in `0.1 ms` before wiring the HUD. **New Playbook Rule:** Keep visual factory modules (icons, layers, print templates) strictly stateless and parameterized by their runtime dependencies (`L`, `settings`) so they remain trivially extractable and side-effect-free.

---

## Pass 1: Core Reliability, Offline Bundling & Map Framing (2026-12-19)

### Critique Summary (5 Seats)
- **Confused new user:** Marker popups near the upper map were occluded behind the Active HUD (`step_22_shot_1.png`), and `fitAllCachesOnMap` tucked upper pins behind the top Mission Header (`step_4_shot_2.png`).
- **Impatient expert:** Indoor Test Mode click-to-walk desynced HUD telemetry and tether line because `updateUserLocationMarker()` ran before `setStoredHome()`.
- **Art director:** Draft pin used default `unpkg.com` Leaflet PNGs instead of matching the Field Instrument SVG pin aesthetic.
- **Performance engineer:** `17` unused tracked files (`test_extract/` + `public/help.html`, `60.8 kB`) bloated the repo; `0` automated unit tests existed.
- **Competitor:** Offline-first claim was undermined by external `unpkg.com` Leaflet CSS and marker image dependencies.

### Changes Shipped
1. **Cleanup Commit (`48e72d8`):** Removed `17` unused tracked files (`test_extract/*`, `public/help.html`) — `-336` lines, `-60,832 bytes`.
2. **Core Fixes & Offline Foundation (Pass 1 commit):**
   - Fixed Indoor Test Mode desync in `src/main.js` (`setStoredHome` called before `updateUserLocationMarker`).
   - Fixed Leaflet popup occlusion with asymmetric `autoPanPaddingTopLeft: L.point(16, 200)` and `autoPanPaddingBottomRight: L.point(76, 115)`.
   - Fixed `fitAllCachesOnMap` framing with `paddingTopLeft: [36, 195]` and `paddingBottomRight: [76, 115]`.
   - Bundled `leaflet/dist/leaflet.css` locally in `src/main.js`, removed `unpkg.com` CSS link from `index.html`, and replaced `unpkg.com` default draft marker PNGs with a custom cobalt SVG `L.divIcon` (`.pin-draft`).
   - Extracted pure geospatial, formatting, combo-scoring, and `.gcache` validation logic into `src/geo.js` and added `tests/core.test.js` (`npm test` using zero-dependency `node --test`).

### Verification Evidence
- **Unit Tests:** `8/8` passing in `139.7 ms` (Haversine, 8-sector bearings, imperial/metric formatting, combo windows, deep settings merge, CRC32 round-trip, corrupted/malformed/out-of-range rejection, 500-cache stress scatter).
- **Production Build:** `vite build` passes in `254 ms`; `0` occurrences of `unpkg.com` in `dist/`.
- **Live Browser (`1280x800`):**
  - `fitAllCachesOnMap`: all 10 pins sit at `y=296..523`, zero overlap with top header (`y=12..160`) or bottom dock (`y=718..786`).
  - Indoor Test Mode click: blue player dot, dashed tether line, and HUD (`0.31 mi` → `675 ft · W · 270°`) updated simultaneously within `100 ms`.
  - Upper marker popup (`Trail Node #9`): map auto-panned `223 px` down so popup sits at `y=199.56` with `overlapsHud: false`.
  - **Discovered for Pass 2:** `Add Geocache` drawer backdrop blocks map clicks and centers over the draft pin, contradicting `"Tap the map or drag the pin to fine-tune position."`

### Scorecard After Pass 1
| # | Dimension | Baseline | Pass 1 | Delta | Evidence |
|---|-----------|----------|--------|-------|----------|
| 1 | Core value | 7 | 8 | +1 | Indoor Test Mode sync fixed and verified; 100% offline Leaflet CSS & SVG pins (`0` `unpkg.com` refs). |
| 2 | User experience | 6 | 7 | +1 | Popup auto-pan and `fitBounds` clearance verified via screenshots; Add drawer backdrop issue queued for Pass 2. |
| 3 | Visual craft | 7 | 7 | 0 | Cobalt SVG draft pin added; visual polish pass coming in Pass 2. |
| 4 | Sound and feedback | 5 | 5 | 0 | Unchanged in Pass 1 (targeted in Pass 2/3). |
| 5 | Performance | 8 | 8 | 0 | `254 ms` build, `0` console errors, removed external `unpkg.com` render-blocking CSS. |
| 6 | Code health | 5 | 7 | +2 | `17` dead files removed, `src/geo.js` extracted, `8/8` automated unit tests passing. |
| 7 | Reliability | 6 | 8 | +2 | True offline Leaflet bundling + automated edge-case tests (empty, 500 caches, malformed JSON, bad CRC32, invalid coords). |
| 8 | Accessibility | 7 | 7 | 0 | Unchanged in Pass 1 (targeted in Pass 3). |
| 9 | Identity | 7 | 7 | 0 | Unchanged in Pass 1. |
| 10 | Wow | 5 | 5 | 0 | Targeted in Pass 2. |

---

## Pass 2: Interactive Map Designer, Undo Flow, Live Trail & Capture Burst (2026-12-19)

### Critique Summary (5 Seats)
- **Confused new user:** The `Add Geocache` drawer promised *"Tap the map or drag the pin to fine-tune position"*, yet its full-screen modal backdrop intercepted every map click and closed the drawer.
- **Impatient expert:** Deleting a single cache forced a blocking `"Delete Cache?"` modal instead of instant deletion with Undo.
- **Art director:** Securing a cache only showed a plain bottom toast — no map-space visual celebration or route trail showing where the player actually walked/ran.
- **Performance engineer:** Live breadcrumb tracking needed jitter filtering (`< 15 ft`) so stationary GPS noise never bloats polyline points or inflates distance.
- **Competitor:** Modern outdoor apps show live GPS trails, total distance covered, and master audio volume controls.

### Changes Shipped
1. **Non-Blocking Interactive Cache Designer (`src/style.css`, `src/main.js`, `index.html`):**
   - Left-docked `372px` floating panel on desktop (`>= 768px`) and compact `52dvh` lower sheet on mobile with no blocking backdrop (`aria-modal="false"`).
   - Map remains fully clickable and draggable while designing or editing a cache.
2. **Instant Delete with 6-Second Undo Toast (`src/main.js`, `src/style.css`):**
   - Upgraded `showToast()` to support inline action buttons (`.toast-action-btn`).
   - Deleting a cache removes it immediately and offers a 1-tap `Undo` button to restore it cleanly.
3. **Signature Capture Shockwave & Live GPS Breadcrumb Trail (`src/geo.js`, `src/main.js`, `src/style.css`, `src/store.js`):**
   - Added `appendTrailPoint()` with `15 ft` (`0.0028 mi`) jitter filtering and live emerald polyline (`runTrailLayer`) + distance tracking (`distanceMiles`) shown on Victory screen & Share Results.
   - Added `spawnCaptureBurst()` animated emerald/gold shockwave ring + floating `+pts · combo!` callout on the map and HUD score badge pulse (with `prefers-reduced-motion` support).
4. **Master Audio Volume Control & Refined Palette (`index.html`, `src/store.js`, `src/main.js`):**
   - Added `soundVolume` (`0.7` default) and an **Audio Volume** slider (`10%–100%`) in Rules & Settings, scaling all tones and alarms consistently, plus pitch-varied `playTargetLockTick()`.

### Verification Evidence
- **Unit Tests:** `9/9` passing in `78.3 ms` (added `appendTrailPoint` jitter filtering & distance accumulation tests).
- **Production Build:** `vite build` passes in `255 ms`, `0` console errors.
- **Live Browser (`1280x800`):**
  - Left-docked Cache Designer (`step_88_shot_1.png`): clicking `(850, 420)` kept drawer open, moved cobalt draft pin to `(828, 398)`, and updated Lat/Lng inputs live.
  - Instant Delete & Undo (`step_95_shot_1.png`): deleted `"Pass2 Test Pin"` with zero modal, Undo restored it (`10 → 11 Caches`).
  - Settings Audio Volume slider (`step_103_shot_1.png`): visible at `70%` under Sound Effects.
  - Live GPS Breadcrumb Trail (`step_107_shot_1.png`): green polyline (`#16a34a`) connected all 3 Indoor Test Mode steps while HUD & tether updated live.
  - **Discovered for Pass 3:** Left-docked Cache Designer overlaps the left 68px of the centered top Mission Header (`step_88_shot_1.png`); audio playback itself remains UNVERIFIED in headless browser.

### Scorecard After Pass 2
| # | Dimension | Baseline | Pass 1 | Pass 2 | Delta | Evidence |
|---|-----------|----------|--------|--------|-------|----------|
| 1 | Core value | 7 | 8 | 9 | +1 | Interactive map pin placement actually works as advertised; live GPS trail + distance tracking added. |
| 2 | User experience | 6 | 7 | 8 | +1 | Instant delete + Undo verified; non-blocking designer verified (68px header overlap queued for Pass 3). |
| 3 | Visual craft | 7 | 7 | 8 | +1 | Live emerald trail, capture shockwave & floating score callout, clean left-docked studio panel. |
| 4 | Sound and feedback | 5 | 5 | 5 | 0 | Master volume slider (`70%`) and pitch-varied lock ticks shipped & UI-verified; audible output UNVERIFIED in headless browser (capped at 5 per Rule 2). |
| 5 | Performance | 8 | 8 | 8 | 0 | `255 ms` build, `0` console errors, O(1) incremental `addLatLng` trail with 15 ft jitter filter. |
| 6 | Code health | 5 | 7 | 7 | 0 | `9/9` unit tests passing in `78 ms`; `appendTrailPoint` extracted into pure `src/geo.js`. |
| 7 | Reliability | 6 | 8 | 8 | 0 | Undo recovery prevents accidental single-cache loss; jitter filter protects distance math. |
| 8 | Accessibility | 7 | 7 | 7 | 0 | `aria-modal="false"` on non-blocking designer, `prefers-reduced-motion` on capture animations; focus trapping queued for Pass 3. |
| 9 | Identity | 7 | 7 | 8 | +1 | Live route trail + cobalt studio pin + capture shockwave give unmistakable tactical field-instrument identity. |
| 10 | Wow | 5 | 5 | 8 | +3 | Live green GPS trail painting behind you + animated capture shockwave & floating score pop. |

---

## Pass 3: Studio Designer Clearance, WCAG Focus Trap, Shortcuts & Personal Bests (2026-12-19)

### Critique Summary (5 Seats)
- **Confused new user:** Left-docked Cache Designer overlapped the left 68px of the top Mission Header (`step_88_shot_1.png`), clipping `"CACHE DASH"`.
- **Impatient expert:** `Tab` focus escaped behind open modal dialogs (`#custom-modal`, `#settings-drawer`, `#roster-drawer`), and desktop had no quick keyboard shortcuts.
- **Art director:** Clearing persistent chrome while designing creates a calm, unobstructed studio map workspace; adding a gold `★ NEW PERSONAL BEST!` banner rewards replay.
- **Performance engineer:** Service Worker cache name (`cachedash-offline-v3`) needed a version bump (`v4`) so returning PWA users receive the offline-bundled Leaflet CSS and Pass 1–3 updates cleanly.
- **Competitor:** WCAG 2.1.2 dialog focus trapping and per-course Personal Best tracking are table stakes for best-in-class outdoor racing apps.

### Changes Shipped
1. **Unobstructed Studio Designer Workspace (`src/style.css`, `src/main.js`):**
   - Added `body.designer-open` state that cleanly fades out `#narrative-container` and `#pre-game-dock` while placing/editing a cache (`0` overlap on desktop and mobile).
2. **WCAG Dialog Focus Trap & Desktop Keyboard Shortcuts (`src/main.js`):**
   - Implemented `Tab` / `Shift+Tab` focus wrapping for `#custom-modal`, `#settings-drawer`, and `#roster-drawer`.
   - Added single-key shortcuts (`a` Add, `r` Roster, `f` Fit All, `m` Map Style, `?` Field Guide) ignored whenever typing in form inputs or inside open dialogs.
   - Fixed Undo toast action click ordering so the restored confirmation toast displays reliably.
3. **Local Personal Best Tracking & PWA Cache Bump (`src/geo.js`, `src/main.js`, `index.html`, `src/style.css`, `public/sw.js`, `tests/core.test.js`):**
   - Added order-independent `computeCourseKey()` and `evaluatePersonalBest()` in `src/geo.js` with local `locus_pbs` persistence.
   - Added gold `PB: ...` chip in Mission Header and `★ NEW PERSONAL BEST!` banner on Victory modal + Share Results text.
   - Bumped Service Worker `CACHE_NAME` to `'cachedash-offline-v4'`.

### Verification Evidence
- **Unit Tests:** `10/10` passing in `103.4 ms` (added Personal Best course-key & score/time tie-breaker tests).
- **Production Build:** `vite build` passes in `371 ms`, `0` console errors.
- **Live Browser (`1280x800` & `390x844`):**
  - Pressing `a` opened left-docked Cache Designer with top header & bottom dock faded cleanly (`step_115_shot_1.png`, zero overlap); `Escape` restored them.
  - WCAG Focus Trap verified inside `#settings-drawer` (`Shift+Tab` wrapped from `Close settings` → `Delete All Caches`, `Tab` wrapped back, `focusInDrawer = 1` throughout).
  - End-to-end 1-cache race completion verified gold `★ NEW PERSONAL BEST!` banner + `Distance` stat card on Victory modal (`step_121_shot_1.png`) and gold `PB: 10 pts · 0m 4s` chip in Mission Header (`step_121_shot_2.png`).
  - Mobile `390x844` Cache Designer verified non-blocking bottom sheet with unobstructed upper map and visible cobalt draft pin (`final_step_124.png`).

### Final Scorecard (End of Run — 3 Passes)
| # | Dimension | Baseline | Pass 1 | Pass 2 | Pass 3 | Net | Evidence |
|---|-----------|----------|--------|--------|--------|-----|----------|
| 1 | Core value | 7 | 8 | 9 | 9 | +2 | Offline Leaflet, fixed Indoor Test Mode sync, working interactive map designer, live GPS trail + PB replay loop. |
| 2 | User experience | 6 | 7 | 8 | 9 | +3 | Unoccluded popups, asymmetric `fitBounds`, non-blocking studio designer (`0` overlap), instant delete + Undo, desktop shortcuts. |
| 3 | Visual craft | 7 | 7 | 8 | 9 | +2 | Clean studio designer clearance, live emerald trail, capture shockwave & score pop, gold PB banner & chip (`step_115`, `step_121`). |
| 4 | Sound and feedback | 5 | 5 | 5 | 5 | 0 | Volume slider (`10–100%`) & pitch-varied lock ticks shipped; audible output remains UNVERIFIED in headless browser (capped at 5 per Rule 2). |
| 5 | Performance | 8 | 8 | 8 | 8 | 0 | `371 ms` build, `0` console errors, `15 ft` trail jitter filter, SW bumped to `v4`. |
| 6 | Code health | 5 | 7 | 7 | 8 | +3 | `17` unused files removed (`-60.8 kB`), `src/geo.js` pure domain module extracted, `10/10` unit tests passing in `103 ms`. |
| 7 | Reliability | 6 | 8 | 8 | 9 | +3 | True offline Leaflet CSS/SVG pins (`0` `unpkg.com`), SW `v4`, Undo recovery, 10 automated edge-case tests. |
| 8 | Accessibility | 7 | 7 | 7 | 9 | +2 | Verified WCAG dialog focus trap (`Tab`/`Shift+Tab`), `Escape` restore, `aria-modal="false"` on map designer, `prefers-reduced-motion`, AA+ tokens. |
| 9 | Identity | 7 | 7 | 8 | 9 | +2 | Cohesive Field Instrument identity across map pins, studio designer, live route trail, and PB victory celebration. |
| 10 | Wow | 5 | 5 | 8 | 9 | +4 | Live GPS breadcrumb trail + capture shockwave burst + `★ NEW PERSONAL BEST!` victory loop. |

### Next Run — Top 3 Targets
1. **Modularize `src/main.js` (~2,850 lines):** Split audio engine (`src/audio.js`), map/overlays (`src/map.js`), and UI drawers/modals (`src/ui.js`) + optimize `renderAllSavedPins()` to diff/update markers incrementally instead of tearing down all markers on target switch.
2. **Real-Device Audio & Compass Verification + Roster Search/Filter:** Manually verify WebAudio chimes, sonar, and TTS on real desktop/mobile speakers, and add a search/filter bar to Roster for large 25+ cache courses.
3. **Run History Log & GPX Export:** Store completed run summaries (date, score, time, distance, route) in IndexedDB so players can review past runs or export their trail as standard `.gpx`.

---

## Pass 4 (Run 2): Audio Module Extraction, Incremental Marker Diffing & Roster Search/Filter (2026-12-20)

### Critique Summary (5 Seats)
- **Confused new user:** With 15+ caches in the Roster, there was no search input or status filter (`All` / `Left` / `Done`) to isolate remaining targets during a race.
- **Performance engineer:** `renderAllSavedPins()` tore down and recreated every Leaflet marker DOM node on every target lock or capture, causing unnecessary DOM thrashing on larger courses; audio synthesis/sonar/TTS logic was still tangled inside `src/main.js`.
- **Competitor:** Large city hunts need instant Roster search/filtering and flicker-free marker state transitions.

### Changes Shipped
1. **Extracted `src/audio.js`:** Isolated WebAudio synthesis, master volume clamping (`getMasterVolume`), proximity sonar math (`computeSonarParams`), local TTS, and sonar scheduling from `src/main.js`.
2. **Incremental Marker Diffing (`src/main.js`):** Upgraded `renderAllSavedPins()` to diff markers in-place by visual key (`completed|target|faded|seqOrIcon`), removing only deleted IDs, updating `setIcon`/`setLatLng`/`dragging` only when changed, and resolving live cache state dynamically in popups and handlers.
3. **Roster Live Search & Status Filter (`index.html`, `src/style.css`, `src/geo.js`, `src/main.js`):** Added `Search caches or clues…` input + `All | Left | Done` segmented filter backed by pure `filterAndSortCaches()` and a 1-click `Reset Filter` empty state.

### Verification Evidence
- **Unit Tests:** `12/12` passing in `84.3 ms` (added `filterAndSortCaches` and `computeSonarParams`/`getMasterVolume` tests).
- **Production Build:** `vite build` passes in `268 ms`, `0` console errors.
- **Live Browser (`1280x800`):**
  - Scattered 15 caches (`16` total), opened Roster via `r` (`step_132_shot_1.png`), verified search `#12` → 1 match, `nonexistentxyz` → `"No Matching Caches"` + `"Reset Filter"` restore.
  - During active race, verified `Done` (1 secured) and `Left` (15 remaining, `step_143_shot_1.png`) filters plus smooth incremental target lock switching (`🎯`).

### Scorecard After Pass 4
| # | Dimension | Pass 3 | Pass 4 | Delta | Evidence |
|---|-----------|--------|--------|-------|----------|
| 1 | Core value | 9 | 9 | 0 | Maintained; large-course navigation improved via Roster filtering. |
| 2 | User experience | 9 | 9 | 0 | Live search + `All/Left/Done` + 1-click Reset Filter verified (`step_132`, `step_143`). |
| 3 | Visual craft | 9 | 9 | 0 | Compact filter strip matches segmented control design tokens cleanly. |
| 4 | Sound and feedback | 5 | 5 | 0 | Sonar & volume math unit-tested in `src/audio.js`; audible output still UNVERIFIED in headless browser. |
| 5 | Performance | 8 | 9 | +1 | Incremental marker diffing eliminates full-layer DOM teardown on target switch/capture; `268 ms` build. |
| 6 | Code health | 8 | 9 | +1 | `src/audio.js` extracted, `filterAndSortCaches` pure, `12/12` unit tests passing in `84 ms`. |
| 7 | Reliability | 9 | 9 | 0 | Dynamic cache lookups inside diffed marker popups prevent stale-closure bugs. |
| 8 | Accessibility | 9 | 9 | 0 | `aria-label` on search input and status filter group. |
| 9 | Identity | 9 | 9 | 0 | Consistent Field Instrument styling. |
| 10 | Wow | 9 | 9 | 0 | Targeted in Pass 5 (Run History & `.gpx` trail export). |

---

## Pass 5 (Run 2): Local Run History (`LocusDB` v3) & GPX 1.1 Route Export (2026-12-20)

### Critique Summary (5 Seats)
- **Confused new user:** After dismissing the Victory modal, completed run stats and route trails vanished except for the header `PB:` chip.
- **Impatient expert:** Outdoor runners had no way to export their recorded GPS breadcrumb trail as standard `.gpx` for Strava, Garmin, or AllTrails.
- **Art director:** Adding a `Caches | Run History` tab switcher inside the existing Roster drawer avoids adding another dock button while keeping history 1 tap away.
- **Performance engineer:** Storing completed run summaries in a dedicated IndexedDB `runs` object store (`LocusDB` v3) keeps `localStorage` small and preserves 100% offline privacy.

### Changes Shipped
1. **Pure GPX 1.1 Exporter (`src/gpx.js`):** Added `buildGpxDocument()` (XML-escaped GPX 1.1 with `<wpt>` waypoints and `<trk><trkseg><trkpt>` route points) and `downloadGpxFile()`.
2. **IndexedDB Run History (`src/store.js`):** Upgraded `LocusDB` to v3 with `runs` object store (`loadRunHistory`, `saveRunRecord`, `deleteRunRecord`).
3. **Victory GPX Button & Roster Run History Tab (`index.html`, `src/style.css`, `src/main.js`):**
   - Automatically records completed runs (score, time, distance, combo, PB status, trail, waypoints) on course completion.
   - Added **Export GPX** button side-by-side with **Share Results** on the Victory modal.
   - Added **Caches | Run History** tab switcher in Roster with 1-tap `GPX` export and instant `×` Delete with Undo.

### Verification Evidence
- **Unit Tests:** `13/13` passing in `85.5 ms` (added `buildGpxDocument` XML escaping, waypoints, trackpoints, and empty-trail tests).
- **Production Build:** `vite build` passes in `152 ms`, `0` console errors.
- **Live Browser (`1280x800`):**
  - Completed 1-cache course with 2-step trail (`0.46 mi`), verified Victory modal (`step_157_shot_1.png`) with `Share Results` + `Export GPX`, and verified `find_the_hidden_treasures_around_town.gpx` (`603` bytes) downloaded cleanly.
  - Verified **Run History** tab (`step_163_shot_1.png`) displays `★ PB · 10 pts · 0m 14s · 0.46 mi · 1x combo` + `GPX` + `×`, and verified instant delete + Undo restore (`"Run restored"` toast).

### Scorecard After Pass 5
| # | Dimension | Pass 4 | Pass 5 | Delta | Evidence |
|---|-----------|--------|--------|-------|----------|
| 1 | Core value | 9 | 10 | +1 | Complete outdoor race lifecycle: design → race → live trail → Personal Best → local Run History → standard `.gpx` export. |
| 2 | User experience | 9 | 9 | 0 | Zero extra dock clutter; Run History + GPX + Undo integrated cleanly inside Roster. |
| 3 | Visual craft | 9 | 9 | 0 | Clean `Caches | Run History` tab bar & trophy cards (`step_157`, `step_163`); singular `"1 cache"` polish queued for Pass 6. |
| 4 | Sound and feedback | 5 | 5 | 0 | Audible playback remains UNVERIFIED in headless browser (capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `152 ms` Vite build, `0` console errors. |
| 6 | Code health | 9 | 9 | 0 | Pure `src/gpx.js` module + `13/13` passing unit tests. |
| 7 | Reliability | 9 | 9 | 0 | Clean IndexedDB v2→v3 migration verified live; Undo recovery on run deletion. |
| 8 | Accessibility | 9 | 9 | 0 | `role="tablist"`, `role="tab"`, `aria-selected`, and labeled GPX/delete controls. |
| 9 | Identity | 9 | 9 | 0 | Unmistakable offline-first tactical field instrument. |
| 10 | Wow | 9 | 10 | +1 | Exporting your actual live-recorded GPS race trail as a real `.gpx` file straight from an offline browser app. |

---

## Pass 6 (Run 2): Run History Trail Preview, `src/ui.js` Extraction & Field Guide Polish (2026-12-20)

### Critique Summary (5 Seats)
- **Confused new user:** `"1 caches"` appeared on Victory modal and Run History cards; desktop shortcuts and Run History/GPX features were undocumented in the in-app Field Guide (`FAQ.md`).
- **Impatient expert:** Run History let you export `.gpx` but didn't let you visually preview a past run's recorded GPS trail directly on the map.
- **Performance engineer:** Extracting accessible UI primitives (`escapeHtml`, `showToast`, `showCustomModal`, `dismissActiveModal`, `showGpsPill`/`hideGpsPill`) into `src/ui.js` reduces `src/main.js` complexity; SW cache needed bump to `v5`.

### Changes Shipped
1. **Visual Trail Preview from Run History (`src/main.js`):** Added a 1-tap `Trail` button on Run History cards (when `run.trail.length >= 2`) that renders the past run's dotted blue route polyline (`#2563eb`), frames it cleanly below the top header, and offers a `Clear` toast action (auto-cleared on new race start).
2. **Extracted `src/ui.js` & SW `v5` (`src/ui.js`, `src/main.js`, `public/sw.js`, `tests/core.test.js`):** Decoupled UI primitives from `src/main.js` (`-140` net lines in `src/main.js`), added `escapeHtml` unit tests, and bumped Service Worker `CACHE_NAME` to `'cachedash-offline-v5'`.
3. **Micro-Copy & Field Guide Polish (`src/main.js`, `FAQ.md`):** Fixed singular/plural `"1 cache"` copy on Victory modal and Run History cards; updated `FAQ.md` with Run History, GPX Export, Personal Bests, Audio Volume, and Desktop Keyboard Shortcuts.

### Verification Evidence
- **Unit Tests:** `14/14` passing in `79.4 ms`.
- **Production Build:** `vite build` passes in `169 ms`, `0` console errors.
- **Live Browser (`1280x800`):**
  - Run History tab (`step_169_shot_1.png`): verified `1 cache` singular grammar and `Trail` button next to `GPX` and `×`.
  - Clicking `Trail` (`step_171_shot_1.png`): verified blue dotted trail polyline (`#2563eb`) rendered cleanly below top banner + `"Previewing trail: ..."` toast with `Clear` button; clicking `Clear` removed the polyline cleanly.
  - Pressing `?` opened updated Field Guide mentioning Run History, GPX Export, and Desktop Keyboard Shortcuts; `Escape` closed cleanly.

### Final Scorecard (End of Run 2 — 6 Total Passes)
| # | Dimension | Run 1 End (Pass 3) | Run 2 End (Pass 6) | Net (Run 2) | Evidence |
|---|-----------|--------------------|--------------------|-------------|----------|
| 1 | Core value | 9 | 10 | +1 | End-to-end offline race lifecycle: design → race → live trail → PB → Run History → map trail preview → `.gpx` export. |
| 2 | User experience | 9 | 10 | +1 | Roster live search + `All/Left/Done`, 1-tap Trail preview + Clear, Run History + Undo, singular grammar, updated Field Guide. |
| 3 | Visual craft | 9 | 9 | 0 | Clean `Caches | Run History` tabs, search/filter strip, dotted cobalt trail preview, trophy cards. |
| 4 | Sound and feedback | 5 | 5 | 0 | Audio math & volume clamping unit-tested in `src/audio.js`; audible speaker playback remains UNVERIFIED in headless browser (capped at 5 per Rule 2). |
| 5 | Performance | 8 | 9 | +1 | Incremental marker diffing eliminates full-layer DOM teardown on target switch; `169 ms` Vite build, `0` console errors. |
| 6 | Code health | 8 | 9 | +1 | Extracted `src/audio.js`, `src/gpx.js`, `src/ui.js`; `14/14` unit tests passing in `79 ms`. |
| 7 | Reliability | 9 | 9 | 0 | IndexedDB `LocusDB` v3 migration verified live, SW `v5`, Undo on cache & run deletion, dynamic popup cache lookup. |
| 8 | Accessibility | 9 | 9 | 0 | `role="tablist"`/`role="tab"`, `aria-selected`, labeled search/filter/history actions, WCAG focus trap. |
| 9 | Identity | 9 | 9 | 0 | Cohesive offline Field Instrument identity throughout. |
| 10 | Wow | 9 | 10 | +1 | Live GPS trail + capture shockwave + Personal Best + visual Run History trail replay + standard `.gpx` export. |

### Next Run — Top 3 Targets
1. **Real-Device Audio, Haptics & Compass Calibration Pass:** Verify WebAudio chimes, sonar, TTS, and `DeviceOrientationEvent` compass heading on physical mobile hardware (and add an iOS 13+ `DeviceOrientationEvent.requestPermission()` prompt button in the HUD for Safari users).
2. **GPX Import Support (`.gpx` → Cache Course):** Complement `.gpx` export by letting users import any `.gpx` waypoint file (from AllTrails, Gaia, or Geocaching) directly into Cache Dash as a playable course.
3. **Extract `src/map.js` from `src/main.js`:** Separate Leaflet layer/overlay/marker management into `src/map.js` to bring `src/main.js` under ~1,500 lines.



---

## Pass 7 (Run 3, Anchor `d4b799d`): GPX 1.1 Course Import, Drag-and-Drop Overlay & Torture Tests (2026-12-20)

### Verify Command (Apples-to-Apples Baseline)
`node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" test && npm run build`

### Five-Seat Critique & Hypotheses
1. **Pain Killer (GPX Import):** Adding `parseGpxToCaches()` in `src/gpx.js` + `.gpx` support in `src/import.js` will let users load `<wpt>`, `<rtept>`, and auto-downsampled `<trkpt>` GPX files directly into playable courses (verified by unit round-trip/torture tests + live browser upload).
2. **UX & Wow (Drag-and-Drop Overlay):** Adding a drag-and-drop overlay (`#file-drop-overlay`) on `#app` for `.gcache` / `.json` / `.gpx` files cuts import friction to 1 gesture without interfering with map drag.
3. **Foundation (Torture Tests):** Adding 5,000-point GPX downsampling and 10,000-cache `.gcache` validation stress tests in `tests/core.test.js` proves resilience under hostile/huge payloads.

### Verification Evidence
- **Unit & Torture Tests:** `16/16` passing in `105.3 ms` (5,000-point GPX downsampled to 20 sequential waypoints + 10,000-cache `.gcache` validated in `18.6 ms`).
- **Production Build:** `vite build` passes in `150 ms`, `0` console errors.
- **Live Browser (`1280x800`):** Uploaded `sample_trail.gpx` into `#locus-file-import` -> toast `"Loaded 3 caches from GPX!"`, Mission Header updated to `"Creekside GPX Loop"` (`3 Caches · 30 pts · Story`), all 3 waypoints framed cleanly below top header (`y=327..698`), clicking pin opened unoccluded popup `"North Trailhead · 10 pts · Look behind the wooden signpost."` (`final_step_181.png`).

### Scorecard After Pass 7
- Core Value: `10/10`, UX & Flow: `10/10`, Resilience & Data Safety: `9 -> 10/10` (+1: 5,000-point GPX downsampling + 10,000-cache stress validation + drag-and-drop GPX/JSON import verified). All other dimensions held steady.


---

## Pass 8 (Run 3): Interactive Compass Dial, iOS Permission, Free Roam Target Cycling & Pure Adversary Physics (2026-12-20)

### Five-Seat Critique & Hypotheses
1. **Pain Killer (iOS Compass Permission + 1-Tap Framing):** Upgrading `#hud-compass-dial` to an interactive `<button>` (`#btn-hud-compass`) that requests iOS 13+ `DeviceOrientationEvent.requestPermission()` once and always frames `[player, target]` fixes iOS compass calibration and adds 1-tap target framing.
2. **Foundation (`src/icons.js` + `stepAdversaryPosition`):** Extracting `CACHE_ICONS` to `src/icons.js` and pure `stepAdversaryPosition()` to `src/geo.js` makes Hunter pursuit speeds (3/6/12 mph) and the 30 ft catch radius deterministically unit-testable.
3. **UX & Flow (1-Tap Target Cycling):** Making the HUD target pill clickable (`#btn-hud-cycle-target`) plus adding desktop hotkey `N` reduces Free Roam target switching from 3 taps to 1 tap.

### Verification Evidence (Caught & Fixed Early-Return Bug!)
- **Unit Tests:** `17/17` passing in `86.4 ms` (added `stepAdversaryPosition` speed & 30 ft catch tests).
- **Live Browser (`1280x800`):**
  - Clicking `#btn-hud-cycle-target` and pressing `n` cycled cleanly through all 3 GPX targets with `"Target locked: ..."` toasts.
  - Initial Check 4 caught an early `return` after `DeviceOrientationEvent.requestPermission()` that skipped framing on the first tap; fixed immediately and re-verified (`final_step_202.png`): single click on `#btn-hud-compass` immediately showed `"Framed target: Creek Crossing"` and framed both player (`x=764, y=408`) and target (`x=440, y=442`) with `0` console errors. *(Physical iPhone hardware compass sensor itself remains `UNVERIFIED (hardware-only)`.)*


---

## Pass 9 (Run 3 Final): Rapid-Click Guards, Docs/Help Sync, SW v6 & Production Artifact Sync (2026-12-20)

### Changes Shipped
1. **Re-Entrancy Guards (`src/main.js`):** Added `isStartingRace` and `isSavingCache` async guards to prevent duplicate cache creation or double-start race conditions on rapid double-clicks.
2. **Docs & In-App Help 100% Sync (`README.md`, `FAQ.md`, `public/sw.js`):** Updated `README.md` and in-app Field Guide (`FAQ.md`) to cover GPX 1.1 import/export, drag-and-drop course loading, Run History & Trail preview, Personal Bests, interactive compass dial, Free Roam `N` target cycling, and `npm test`. Bumped Service Worker `CACHE_NAME` to `'cachedash-offline-v6'`.

### Final Run 3 Verification & Scorecard (Anchor `d4b799d` -> `HEAD`)
- **Verify Command:** `17/17` unit & torture tests passing (`< 100 ms`), `vite build` passes in `< 200 ms`, `0` `unpkg.com` refs in `dist/`, `0` console errors across live browser checks.
- **Distributable Artifacts:** Web `dist/` bundle rebuilt and verified against `HEAD`. Native Capacitor Android (`android/`) and iOS (`ios/`) binaries are `UNVERIFIED (missing toolchain — requires Android Studio/Gradle SDK & macOS Xcode)`.

| # | Dimension | Run 3 Baseline (`d4b799d`) | Run 3 Final | Delta | Hard Evidence |
|---|-----------|----------------------------|-------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Full `.gcache` + `.gpx` 1.1 round-trip import/export, drag-and-drop, live trail, PB, Run History, interactive compass. |
| 2 | UX & Flow | 10 | 10 | 0 | 1-tap drag-and-drop import, 1-tap / `N` target cycling, 1-tap compass target framing, synced `FAQ.md` & `README.md`. |
| 3 | Visual Craft | 9 | 9 | 0 | Crisp cobalt drag-and-drop overlay, interactive compass hover/active feedback, unoccluded GPX popups (`final_step_181.png`, `final_step_202.png`). |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker playback remains `UNVERIFIED (headless-blocked)` (capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `144–206 ms` Vite build, `15 ms` for 5k-point GPX + 10k-cache torture test, incremental marker diffing. |
| 6 | Code & Asset Health | 9 | 9 | 0 | Extracted `src/icons.js`, `src/gpx.js`, `src/audio.js`, `src/ui.js`, `src/geo.js`; `17/17` unit & torture tests passing. |
| 7 | Resilience & Data Safety | 9 | 10 | +1 | 5,000-point GPX downsampling, 10,000-cache stress validation, rapid double-click guards (`isStartingRace`/`isSavingCache`), SW `v6`. |
| 8 | Accessibility | 9 | 9 | 0 | Interactive `<button>` for HUD target cycle & compass dial, WCAG focus trap, `aria-label`s, reduced-motion support. |
| 9 | Identity | 9 | 9 | 0 | Cohesive offline Field Instrument identity across every surface. |
| 10 | Signature Wow | 10 | 10 | 0 | Drag-and-drop GPX/gcache → live trail + capture shockwave + interactive compass framing + PB + Run History trail replay & GPX export. |

### Next Run Targets
1. **Real-Hardware Audio, Haptics & iOS/Android Capacitor Verification:** Test WebAudio chimes/sonar/TTS, `DeviceOrientationEvent` live compass on iPhone Safari, and build/sync Capacitor Android APK (`npx cap sync android && ./gradlew assembleDebug`).
2. **Extract `src/map.js`:** Separate Leaflet map init, tile layers, overlays, and marker diffing from `src/main.js` (~2,600 lines) to bring `src/main.js` under ~1,500 lines.
3. **Offline Map Tile Pre-Cacher (Area Download):** Let users pre-fetch map tiles for their current course bounding box into the Service Worker cache before heading into zero-signal backcountry trails.


---

## Pass 10 (Run 4, Anchor `b99c395`): Visible Version QC Badge (`v1.4.0 · <sha>`) & Offline Backcountry Tile Pre-Cacher (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **QC & Governance (Visible Version Number):** Injecting `__APP_VERSION__` (`package.json`) and `__GIT_SHA__` (`git rev-parse --short HEAD`) via `vite.config.js` into `#header-version-badge`, `#settings-version-footer`, and `window.__CACHEDASH_BUILD__` gives instant visual verification of the exact Git commit and build version.
2. **Vertical Expansive Leap (Offline Backcountry Map Pack):** Adding pure `src/tiles.js` (`latLngToTileXY`, `computeCourseTileUrls` capped at 96 tiles, `precacheTiles` with progress & `AbortController` cancel) turns Cache Dash into a true zero-signal backcountry instrument, verified by unit/torture tests (continental bounding box cap) and live caching of `22 / 22` street tiles in the browser.

### Verification Evidence
- **Unit & Torture Tests:** `18/18` passing in `130.9 ms` (`computeCourseTileUrls` continental-box torture test strictly capped at `64`).
- **Production Build:** `vite build` passes in `294 ms` (`geocache@1.4.0`), `0` console errors.
- **Live Browser (`1280x800`):** Verified `#header-version-badge` (`v1.4.0 · b99c395`), Settings footer (`Cache Dash v1.4.0 · b99c395 · 100% Local Offline`), and live `Cache Course Tiles Offline` completing `Ready offline: 22 / 22 street tiles cached.` (`final_step_210.png`).


---

## Pass 11 (Run 4, `v1.4.1`): Zero-Server Shareable Course Links (`#course=...`) (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **Lateral Expansive Leap (Zero-Server Shareable Links):** Encoding compact course JSON (goal, story, sequential flag, timer, trigger radius, and caches) into a base64url URL hash (`src/share.js`) lets players share a full course via a single clickable URL with zero server or account, verified by unit/torture tests (Unicode/emoji round-trip, corrupted/oversized token rejection) and live browser `#course=...` import.

### Verification Evidence
- **Unit Tests:** `19/19` passing in `139.9 ms`.
- **Production Build:** `vite build` passes in `283 ms` (`geocache@1.4.1`), `0` console errors.
- **Live Browser (`1280x800`):**
  - Export modal displayed `Copy Shareable Link (Zero-Server)` -> clicked -> toast `"Shareable course link copied to clipboard!"`.
  - Navigating to `#course=...` opened `"Import Shared Course?"` modal (`Shared Park Dash`, `2 caches`) -> clicking `Load Course` updated Mission Header (`2 Caches · 75 pts · Sequential · 15m Limit`), drew dashed green sequential route connecting numbered pins `1` and `2`, and cleared `window.location.hash` (`final_step_218.png`).


---

## Pass 12 (Run 4 Final, `v1.5.0`): 1-Tap Smart Route Optimizer (2-Opt TSP) & Full Docs/Version Sync (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **Vertical Expansive Leap (Smart Route Optimizer):** Adding pure Nearest-Neighbor + 2-opt TSP refinement (`optimizeSequentialRoute` in `src/geo.js`) + an `Optimize` button in Cache Roster (with distance-saved readout and instant `Undo`) eliminates chaotic zig-zag sequential routes in `< 5 ms`.
2. **Version QC & Docs Sync (`v1.5.0`):** Bumping `package.json` to `1.5.0` and syncing `README.md` + `FAQ.md` ensures docs, visible QC badge, and `dist/` bundle match `HEAD` 100%.

### Verification Evidence
- **Unit & Torture Tests:** `20/20` passing in `200.7 ms` (`optimizeSequentialRoute` verified >=40% savings on zig-zag test + 100-cache TSP stress test in `4.5 ms`).
- **Production Build:** `vite build` passes in `289 ms` (`geocache@1.5.0`), `0` console errors.
- **Live Browser (`1280x800`):** Scattered 10 caches (`12` total), opened Roster (`r`), clicked `Optimize` -> green toast `"Route optimized: 11.28 mi → 6.07 mi (-46%)"` (`step_234_shot_1.png`) -> clicked `Undo` -> `"Previous route order restored"` cleanly restored original sequence.

### Final Run 4 Scorecard (Anchor `b99c395` -> `v1.5.0`)
| # | Dimension | Run 4 Baseline (`b99c395`) | Run 4 Final (`v1.5.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Now includes Offline Backcountry Map Pack (`22/22` tiles verified), Zero-Server Shareable Links (`#course=...`), and 2-opt Smart Route Optimizer (`-46%` verified). |
| 2 | UX & Flow | 10 | 10 | 0 | 1-tap `Optimize` + Undo, 1-click `Copy Shareable Link`, 1-tap `Cache Course Tiles Offline` with progress/cancel, visible `v1.5.0 · <sha>` QC pill. |
| 3 | Visual Craft | 9 | 9 | 0 | Clean header version pill, settings footer, offline pack progress bar, crisp Roster `Optimize` chip. |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker output remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `289 ms` Vite build, `4.5 ms` 100-cache 2-opt TSP optimization, `96`-tile cap on offline precacher, `0` console errors. |
| 6 | Code & Asset Health | 9 | 10 | +1 | Modular ES architecture (`geo.js`, `tiles.js`, `share.js`, `gpx.js`, `audio.js`, `ui.js`, `icons.js`), `20/20` unit & torture tests passing in `201 ms`. |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | `AbortController` tile cancellation, oversized/tampered share-token rejection, continental tile-cap guard, instant Undo on route optimization, SW `v7`. |
| 8 | Accessibility | 9 | 9 | 0 | Labeled buttons, WCAG dialog focus trap, keyboard shortcuts, reduced-motion support. |
| 9 | Identity | 9 | 10 | +1 | Visible build QC stamp + zero-server share links + backcountry tile pack + smart route optimizer cement category-defining offline field instrument identity. |
| 10 | Signature Wow | 10 | 10 | 0 | Shortening an 11.28 mi zig-zag course to 6.07 mi (-46%) in 1 tap with instant Undo, then texting it as a zero-server URL link! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, Haptics & Capacitor Android/iOS Native Build:** Verify speaker audio/sonar/TTS and iOS compass on physical hardware; build & QC native Android APK (`npx cap sync android && ./gradlew assembleDebug`, currently `UNVERIFIED (missing toolchain)`).
2. **Bold Lateral Bet — Offline QR Code Generator for Shareable Course Links:** Render a crisp inline SVG QR code right inside the Export modal alongside `Copy Shareable Link` so a race organizer at a trailhead can hold up their phone and let 10 friends scan the course instantly with zero cell signal!
3. **Bold Vertical Bet — Live Course Elevation & Terrain Profile (or Offline Guided Audio Tour Mode):** Add a non-racing **Guided Tour Mode** (from `IDEAS.md`) where arriving at a waypoint automatically opens rich story/historical narration with local TTS playback and photo-free chapter progress.


---

## Pass 13 (Run 5, Anchor `cd353f3`, `v1.5.1`): Offline Guided Audio Tour Mode (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **Bold Vertical Leap (Guided Audio Tour Mode):** Adding `playMode: 'race' | 'tour'` in Settings + `src/share.js` transforms Cache Dash from a race-only timer into a calm, interactive walking museum/park audio tour: hides points/combos/Hunter stress, updates HUD & labels (`Stops`, `Guided Tour`, `Tour`, `End Tour`), and opens a **Waypoint Story Card** (`Stop X of N`) with **🔊 Read Aloud** and **Next Stop →** upon arrival.

### Verification Evidence
- **Unit Tests:** `20/20` passing in `131.1 ms` (verified `playMode: 'tour'` round-trips through `encodeCourseToShareToken` / `decodeCourseFromShareToken`).
- **Production Build:** `vite build` passes in `187 ms` (`geocache@1.5.1`), `0` console errors.
- **Live Browser (`1280x800`):** Switched to `Tour` in Settings -> header showed `12 Stops · Guided Tour · Seq · 15m Limit` (points hidden), Active HUD showed `Guided Tour` & `End Tour`, arriving at Stop #1 opened `"Stop 1 of 12: Fountain Node"` Waypoint Story Card with `🔊 Read Aloud` and `Next Stop →` (`step_265_shot_1.png`).


---

## Pass 14 (Run 5, `v1.5.2`): Offline Inline SVG QR Code Share Card (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **Bold Lateral Leap (Offline QR Code Distribution):** Adding `src/qr.js` (backed by lightweight zero-dep `qrcode-generator`) inside the `"Share & Export Course"` modal lets a trailhead organizer hold up their phone and let friends scan the zero-server `#course=...` QR code offline, or download a printable vector `_qr.svg` poster badge.

### Verification Evidence
- **Unit Tests:** `21/21` passing in `106.8 ms` (`generateQrSvg` verified inline SVG output + empty/oversized `>1800` char rejection).
- **Production Build:** `vite build` passes in `148 ms` (`geocache@1.5.2`), `0` console errors.
- **Live Browser (`1280x800`):** Clicked `#btn-sync` -> `"Share & Export Course"` modal rendered crisp `158x158` inline `<svg>` QR code inside `#export-qr-card` (`step_277_shot_1.png`), clicking `Download QR (.svg)` triggered `shared_park_dash_qr.svg` (`image/svg+xml`) and showed `"Saved shared_park_dash_qr.svg"` toast.


---

## Pass 15 (Run 5 Final, `v1.6.0`): Local Multi-Course Library (`LocusDB` v4) & Full `v1.6.0` Release Sync (2026-12-20)

### Six-Seat Critique & Hypotheses
1. **Foundation & UX Leap (Local Multi-Course Library):** Upgrading `LocusDB` to v4 (`courses` store in `src/store.js`) and adding a 3rd tab **`Saved`** inside Cache Roster (`Caches | Saved | History`) lets players save, switch between, and delete+Undo multiple local courses (tours, sprints, neighborhood hunts) in 1 tap without file juggling.
2. **Release Sync (`v1.6.0`):** Bumping `package.json` to `1.6.0`, SW & tile cache to `cachedash-offline-v8`, and syncing `README.md` + `FAQ.md` brings docs, PWA cache, and `dist/` bundle 100% into lockstep.

### Verification Evidence
- **Unit & Torture Tests:** `22/22` passing in `110.8 ms` (added `createCourseSnapshot` check-in stripping & rule preservation test).
- **Production Build:** `vite build` passes in `145 ms` (`geocache@1.6.0`), `0` console errors.
- **Live Browser (`1280x800`):**
  - Clean `LocusDB` v3 -> v4 upgrade with `0` console errors.
  - Roster 3-tab bar (`Caches | Saved | History`) -> `Saved` tab -> `+ Save Current Course (12 caches)` created card (`Shared Park Dash · 12 caches · Race · Sequential`, `step_289_shot_1.png`).
  - Clicked `×` -> removed immediately + Undo toast -> clicked `Undo` -> restored (`Restored "Shared Park Dash"`) -> clicked `Load` -> closed Roster + `"Loaded \"Shared Park Dash\"!"` toast.

### Final Run 5 Scorecard (Anchor `cd353f3` -> `v1.6.0`)
| # | Dimension | Run 5 Baseline (`cd353f3`) | Run 5 Final (`v1.6.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Now supports **Race Mode + Guided Audio Tour Mode**, **Offline SVG QR Code** trailhead sharing, and **Local Multi-Course Library** (`LocusDB` v4). |
| 2 | UX & Flow | 10 | 10 | 0 | 3-tab Roster (`Caches | Saved | History`), 1-tap course save/load + Undo, inline scannable QR card, Waypoint Story Cards with Read Aloud. |
| 3 | Visual Craft | 9 | 10 | +1 | Crisp inline SVG QR share card (`step_277_shot_1.png`), clean 3-tab Roster bar, calm Tour HUD & Story Cards (`step_265_shot_1.png`). |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker & TTS playback remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `145 ms` Vite build, `4.0 ms` SVG QR generation, `110.8 ms` for all 22 unit & torture tests, `0` console errors. |
| 6 | Code & Asset Health | 10 | 10 | 0 | Clean modular architecture (`geo.js`, `tiles.js`, `share.js`, `qr.js`, `gpx.js`, `audio.js`, `ui.js`, `icons.js`), `22/22` tests passing, 1 tiny zero-dep MIT package (`qrcode-generator`). |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | Verified `LocusDB` v3->v4 migration, QR density cap (`1800` chars), Undo recovery on saved courses, runs, caches, and route optimization, SW `v8`. |
| 8 | Accessibility | 9 | 9 | 0 | Dynamic `aria-label` on Tour/Race buttons, `role="img"` on QR SVG, `role="tablist"`/`role="tab"`, WCAG focus trap, reduced-motion support. |
| 9 | Identity | 10 | 10 | 0 | Unmistakable offline-first outdoor instrument spanning Races, Guided Audio Tours, QR distribution, and Local Course Library. |
| 10 | Signature Wow | 10 | 10 | 0 | Holding up an offline-generated SVG QR code at a trailhead so friends scan and launch your Guided Audio Tour or Race with zero server! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, TTS & Capacitor Native Android/iOS QC:** Verify WebAudio chimes, sonar, offline `speechSynthesis`, iOS compass permission, and build/QC the native Android APK (`npx cap sync android && ./gradlew assembleDebug`, currently `UNVERIFIED (missing toolchain)`).
2. **Bold Lateral Bet — Built-In Camera QR Scanner (Import Course by Scanning QR):** Pair our Pass 14 QR Code generator with an offline in-app QR scanner (`BarcodeDetector` API with clean fallback) so players can scan a friend's trailhead QR code directly inside Cache Dash.
3. **Bold Vertical Bet — Extract `src/map.js` + Course Elevation/Stats Summary Card:** Separate Leaflet map/overlay/marker management out of `src/main.js` into `src/map.js` and add a pre-race Course Stats readout (total sequential route length, estimated walk/jog time, and bounding area).


---

## Run 6 (Passes 16–18, Anchor `f41eaf7` -> `v1.7.0`): Course Stats Estimator, 5x Hot Drops & Unified Import Hub (2026-12-20)

### Changes Shipped Across Passes 16–18
1. **Pass 16 (`f9b6617`, `v1.6.1`) — Pre-Race Course Stats & Walk/Jog Time Estimator:**
   - Added pure `computeCourseStats()` in `src/geo.js` and `#meta-route-chip` in the Mission Header (`11.28 mi · 3h 46m walk` / `0.62 mi · 12m walk`, with walk & jog tooltip estimates).
2. **Pass 17 (`ad51877` + fix in `v1.7.0`, `v1.6.2`) — Time-Limited 5x Hot Drop Bonus Caches:**
   - Added `createHotDropWaypoint()` & `getHotDropRemainingSeconds()` in `src/geo.js`, toggleable `#toggle-hot-drops` in Settings, pulsing `.pin-hotdrop` (`5x`) map beacon, clickable `#hot-drop-badge` (`🔥 5x · 3:00`) in the Active HUD, auto-proximity claim, and `+50 pts` `5x!` capture burst.
   - *Verification Gate Catch:* Live browser verification caught a `ReferenceError: checkedInCount is not defined` inside `startGameLoop()` from an extra `edit_file` match; fixed immediately and re-verified (`0` console errors, timer ticking, `#hot-drop-badge` + `.pin-hotdrop` live, `+50 pts` claim verified in `step_316_shot_1.png`).
3. **Pass 18 (`v1.7.0`) — Unified Import Hub (File Picker + Paste Share Link/Token + Native Camera QR Scanner) & Full Sync:**
   - Added `extractShareTokenFromInput()` in `src/share.js` and upgraded `#btn-import-map` to a unified `"Import Course"` modal supporting `.gcache`/`.gpx` files, pasting `#course=...` share links or raw tokens, and native `BarcodeDetector` camera QR scanning (when supported).
   - Bumped `package.json` to `1.7.0`, Service Worker & tile cache to `cachedash-offline-v9`, and synced `README.md` + `FAQ.md` 100%.

### Verification Evidence (Run 6 Final)
- **Unit & Torture Tests:** `24/24` passing in `137.7 ms`.
- **Production Build:** `vite build` passes in `213 ms` (`geocache@1.7.0`), rebuilt post-commit so `dist/` stamps exact `v1.7.0 · <HEAD>`.
- **Live Browser (`1280x800`):**
  - `#meta-route-chip` verified (`11.28 mi · 3h 46m walk` -> `0.62 mi · 12m walk`).
  - Unified Import Hub (`step_300_shot_1.png`) pasted `#course=...` URL and loaded `Shared Park Dash` (`2 caches`) cleanly.
  - 5x Hot Drop re-verification (`step_316_shot_1.png`): HUD countdown ticked cleanly, `#hot-drop-badge` (`🔥 5x · 3:00`) + `.pin-hotdrop` spawned after cache #1, clicking badge opened popup -> `Claim +50 pts` updated score (`25 -> 75 / 75 pts`) with `0` console errors.

### Final Run 6 Scorecard (Anchor `f41eaf7` -> `v1.7.0`)
| # | Dimension | Run 6 Baseline (`f41eaf7`) | Run 6 Final (`v1.7.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Added Pre-Race Course Stats Estimator, Time-Limited 5x Hot Drops, and Unified Import Hub (file + paste link + camera QR). |
| 2 | UX & Flow | 10 | 10 | 0 | Instant pre-race distance/walk time chip, 1-tap `#hot-drop-badge` pan-to, unified Import modal (`step_300`, `step_316`). |
| 3 | Visual Craft | 10 | 10 | 0 | Fiery gold-orange `5x` beacon & HUD pill, clean Import Course modal, synced typography/tokens. |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker/TTS playback remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `213 ms` Vite build, `137.7 ms` for all 24 unit & torture tests, `0` console errors. |
| 6 | Code & Asset Health | 10 | 10 | 0 | Pure `computeCourseStats`, `createHotDropWaypoint`, `getHotDropRemainingSeconds`, `extractShareTokenFromInput`; `24/24` tests passing. |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | Live browser gate caught & fixed `startGameLoop` multi-match bug before shipping; SW bumped to `v9`. |
| 8 | Accessibility | 9 | 9 | 0 | Interactive `<button>` for `#hot-drop-badge`, labeled Import inputs, WCAG focus trap, reduced-motion support. |
| 9 | Identity | 10 | 10 | 0 | Category-leading offline-first outdoor racing & tour field instrument (`v1.7.0`). |
| 10 | Signature Wow | 10 | 10 | 0 | Spawning a fiery 3-minute 5x Hot Drop mid-race + pasting/scanning a zero-server QR course link in 1 tap! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, Camera QR & Capacitor Native Android/iOS Build:** Verify speaker audio/sonar/TTS, iPhone Safari compass, live camera QR scanning, and build/QC the native Android APK (`npx cap sync android && ./gradlew assembleDebug`, currently `UNVERIFIED (missing toolchain)`).
2. **Modularize `src/map.js`:** Extract Leaflet map init, tile layers, overlays, and incremental marker diffing out of `src/main.js` into `src/map.js` to bring `src/main.js` under ~1,800 lines.
3. **Bold Lateral Bet — Offline Printable Course Cue Sheet / Trail Map Card:** Add a 1-tap **Print Trail Sheet** (`window.print()` with dedicated `@media print` stylesheet) that outputs a clean paper backup card showing the course title, QR code, numbered clue table, and coordinates for battery-free outdoor events.


---

## Run 7 (Passes 19–21, Anchor `a03e57a` -> `v1.8.0`): Printable Trail Cue Sheet, Full Local Profile Backup/Restore & Offline State (2026-12-20)

### Changes Shipped Across Passes 19–21
1. **Pass 19 (`b15b37f`, `v1.7.1`) — Offline Printable Trail Cue Sheet (`src/print.js` + `@media print`):**
   - Added pure `buildPrintableCueSheetHtml()` generating a clean 1-page paper backup with Course Title, Story, Mode/Route Stats, embedded SVG QR code, numbered Clue & WGS84 Coordinates table, and Found checkboxes (`Print / Save PDF Trail Sheet` button inside `"Share & Export Course"` modal).
2. **Pass 20 (`3aaf738`, `v1.7.2`) — CRC32 Full Local Profile Backup & Restore + Explicit `OFFLINE` Badge:**
   - Added `src/backup.js` (`buildFullBackupPayload`, `parseAndValidateFullBackup`) to export/restore all local IndexedDB collections (`caches`, `runs`, `courses`, `settings`) + Personal Bests with CRC32 checksum verification (`Backup All Data` & `Restore Backup` in Settings).
   - Added `#offline-status-badge` (`OFFLINE`) in Mission Header responding to `navigator.onLine` + `online`/`offline` events.
3. **Pass 21 (`v1.8.0`) — Docs, SW `v10` & Release Sync:**
   - Bumped `package.json` to `1.8.0`, Service Worker & tile precacher to `cachedash-offline-v10`, synced `README.md` + `FAQ.md`, and rebuilt `dist/` post-commit so `v1.8.0 · <HEAD>` matches Git 100%.

### Verification Evidence (Run 7 Final)
- **Unit & Torture Tests:** `26/26` passing in `186.1 ms` (added `buildPrintableCueSheetHtml` HTML-escaping/Tour-vs-Race tests and `buildFullBackupPayload`/`parseAndValidateFullBackup` CRC32 round-trip & tamper rejection tests).
- **Live Browser (`1280x800`):**
  - Verified `"Print / Save PDF Trail Sheet"` button inside `"Share & Export Course"` modal (OS print dialog itself not invoked headlessly per Rule 1).
  - Verified `"Backup, Reset & Data"` section in Settings (`step_328.png`) and clicked `"Backup All Data"` -> downloaded `cachedash_full_backup_2026-12-21.json` (`6,796` bytes) + `"Saved full backup..."` toast with `0` console errors.

### Final Run 7 Scorecard (Anchor `a03e57a` -> `v1.8.0`)
| # | Dimension | Run 7 Baseline (`a03e57a`) | Run 7 Final (`v1.8.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Now includes Printable Trail Cue Sheet (battery-free paper backup) + Full Local Profile Backup/Restore + explicit `OFFLINE` state. |
| 2 | UX & Flow | 10 | 10 | 0 | 1-tap `Print / Save PDF Trail Sheet`, 1-tap `Backup All Data` (`6,796` B verified), explicit `OFFLINE` header badge. |
| 3 | Visual Craft | 10 | 10 | 0 | Dedicated `@media print` 1-page field sheet typography & QR layout + clean `Backup, Reset & Data` card (`step_328.png`). |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker/TTS playback remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 9 | 9 | 0 | `233 ms` Vite build, `186.1 ms` for all 26 unit & torture tests, `0` console errors. |
| 6 | Code & Asset Health | 10 | 10 | 0 | Added pure `src/print.js` and `src/backup.js`; `26/26` unit & torture tests passing, zero new npm dependencies. |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | Complete CRC32-verified device-to-device profile backup & atomic restore + explicit `offline`/`online` UI state + SW `v10`. |
| 8 | Accessibility | 9 | 9 | 0 | `aria-hidden="true"` on hidden print container, WCAG focus trap, keyboard shortcuts, reduced-motion support. |
| 9 | Identity | 10 | 10 | 0 | Complete offline-first outdoor field instrument from digital HUD to printable paper backup (`v1.8.0`). |
| 10 | Signature Wow | 10 | 10 | 0 | Printing a 1-page battery-free Trail Cue Sheet with embedded scannable QR code & WGS84 coordinates straight from an offline web app! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, Camera QR, Print Preview & Native Capacitor Build:** Verify speaker audio/sonar/TTS, physical iPhone Safari compass, live camera QR scanning, printed PDF output, and build/QC the native Android APK (`npx cap sync android && ./gradlew assembleDebug`, currently `UNVERIFIED (missing toolchain)`).
2. **Modularize `src/map.js`:** Extract Leaflet map initialization, tile layers, overlays, and incremental marker diffing from `src/main.js` into `src/map.js`.
3. **Bold Lateral Bet — Local Course Templates Pack (Instant 1-Tap Presets):** Add a small built-in **Starter Templates** picker in Welcome/Scatter ("5K Trail Loop", "Family Park Scavenger Hunt", "Historic Walking Tour") that pre-configures mode, radius, scatter pattern, and sample story notes in 1 tap.


---

## Run 8 (Passes 22–24, Anchor `25e6c29` -> `v1.9.0`): 1-Tap Starter Course Templates, Live Walked/Remaining Route HUD & Zero-Warning Build (2026-12-30)

### Changes Shipped Across Passes 22–24
1. **Pass 22 (`1baec77`, `v1.8.1`) — 1-Tap Starter Course Templates (`src/templates.js`):**
   - Added 4 curated offline presets (`Family Park Hunt`, `5K Trail Loop`, `Guided Audio Tour`, `Hunter Escape Sprint`) in a 2×2 grid at the top of the Quick Scatter modal. Sequential templates automatically run the 2-opt route optimizer into a zero-crossover loop.
2. **Pass 23 (`c809ebc`, `v1.8.2`) — Live Walked & Remaining Route HUD Pill + Zero-Warning Build:**
   - Added pure `computeRemainingRouteMiles()` in `src/geo.js` and `#hud-route-telemetry` (`0 ft · 5.73 mi left`) right in the Active HUD strip.
   - Resolved Vite `[INEFFECTIVE_DYNAMIC_IMPORT]` warning on `src/random_caches.js` by unifying static imports.
3. **Pass 24 (`v1.9.0`) — Full Docs, SW `v11` & Release Sync:**
   - Bumped `package.json` to `1.9.0`, Service Worker & tile precacher to `cachedash-offline-v11`, synced `README.md` + `FAQ.md`, and rebuilt `dist/` post-commit so `v1.9.0 · <HEAD>` matches Git 100%.

### Verification Evidence (Run 8 Final)
- **Unit & Torture Tests:** `28/28` passing in `139.4 ms` (added `buildTemplateCourse` and `computeRemainingRouteMiles` tests).
- **Production Build:** `vite build` passes in `172 ms` with **0 warnings** (`geocache@1.9.0`).
- **Live Browser (`1280x800`):**
  - Quick Scatter displayed the 2×2 `"1-Tap Starter Templates"` grid (`step_6_shot_1.png`); clicking `5K Trail Loop` generated a smooth, zero-crossover 12-stop optimized loop (`step_6_shot_2.png`) with `"5K Trail Checkpoint Loop"` (`12 Caches · 240 pts · Sequential · 5.73 mi · 1h 55m walk · 45m Limit · Story`).
  - Starting the race displayed `#hud-route-telemetry` (`0 ft · 5.73 mi left`) beside `0 / 240 pts` (`step_8_shot_1.png`) with `0` console errors.

### Final Run 8 Scorecard (Anchor `25e6c29` -> `v1.9.0`)
| # | Dimension | Run 8 Baseline (`25e6c29`) | Run 8 Final (`v1.9.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Instant 1-tap Starter Templates (auto-optimized loops, Tour, Hunter Sprint) + live walked/remaining route HUD. |
| 2 | UX & Flow | 10 | 10 | 0 | First-time user goes from blank map to an optimized 12-stop 5K trail loop in 2 clicks (`Scatter` -> `5K Trail Loop`). |
| 3 | Visual Craft | 10 | 10 | 0 | Zero-crossover 12-stop optimized loop (`step_6_shot_2.png`) + balanced `#hud-route-telemetry` pill (`step_8_shot_1.png`). |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker/TTS playback remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 9 | 10 | +1 | `172 ms` **zero-warning** Vite build, `139.4 ms` for all 28 unit & torture tests, `0` console errors. |
| 6 | Code & Asset Health | 10 | 10 | 0 | Added pure `src/templates.js`, eliminated Vite dynamic-import warning, `28/28` tests passing. |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | Template validation + SW bumped to `v11` + zero-warning production bundle. |
| 8 | Accessibility | 9 | 9 | 0 | Semantic template buttons, tooltips on live route telemetry, WCAG focus trap, reduced-motion support. |
| 9 | Identity | 10 | 10 | 0 | Unmistakable offline-first outdoor racing & tour field instrument (`v1.9.0`). |
| 10 | Signature Wow | 10 | 10 | 0 | 1-tap `5K Trail Loop` generating an instant, zero-crossover 12-stop optimized route around your GPS with live remaining-distance telemetry! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, Camera QR, Print Preview & Native Capacitor Android/iOS QC:** Verify speaker audio/sonar/TTS, physical iPhone Safari compass, live camera QR scanning, printed PDF output, and build/QC the native Android APK (`npx cap sync android && ./gradlew assembleDebug`, currently `UNVERIFIED (missing toolchain)`).
2. **Modularize `src/map.js`:** Extract Leaflet map initialization, tile layers, overlays, and incremental marker diffing out of `src/main.js` into `src/map.js`.
3. **Bold Vertical Bet — Split-Time Ghost / Pace Comparison Against Personal Best:** When re-running a course with an existing Personal Best, display a live ahead/behind split indicator (`-14s ahead of PB` / `+8s behind PB`) in the Active HUD!


---

## Run 9 (Passes 25–27, Anchor `9b1d6cf` -> `v2.0.0`): Live PB Ghost Split HUD, `src/map_overlays.js` Refactor & `v2.0.0` Milestone Release (2026-12-30)

### Changes Shipped Across Passes 25–27
1. **Pass 25 (`9c6f027`, `v1.9.1`) — Live Split-Time Ghost / Pace Comparison Against Personal Best:**
   - Added pure `computePbSplitStatus()` in `src/geo.js` and `#hud-pb-split` in the Active HUD (`PB 0m 34s` before first capture, then live `-14s vs PB` emerald / `On PB pace` / `+8s vs PB` crimson).
2. **Pass 26 (`2afc094`, `v1.9.2`) — Architectural Refactor (`src/map_overlays.js`):**
   - Extracted all Leaflet base tile layers and 8 Field Instrument SVG `L.divIcon` factories (`createBaseMapLayers`, `createCustomCacheIcon`, `createCompletedCacheIcon`, `createSequentialCacheIcon`, `createDraftPinIcon`, `createUserDotIcon`, `createAdversaryIcon`, `createHotDropIcon`, `createCaptureBurstIcon`) out of `src/main.js` (`-68` net lines in `src/main.js`).
3. **Pass 27 (`v2.0.0`) — Milestone Release Sync:**
   - Bumped `package.json` to **`2.0.0`**, Service Worker & tile precacher to `cachedash-offline-v12`, synced `README.md` + `FAQ.md`, and rebuilt `dist/` post-commit so **`v2.0.0 · <HEAD>`** matches Git 100%.

### Verification Evidence (Run 9 Final)
- **Unit & Torture Tests:** `29/29` passing in `117.9 ms` (added `computePbSplitStatus` target/ahead/behind/even tests).
- **Production Build:** `vite build` passes in `159 ms` with **0 warnings** (`geocache@2.0.0`).
- **Live Browser (`1280x800`):**
  - Imported 2-cache `Shared Park Dash`, completed Run 1 to establish `PB: 175 pts · 0m 34s`, clicked `Play Again`.
  - Verified `#hud-pb-split` initially displayed `PB 0m 34s` and updated live after cache #1 to `+3s vs PB` -> `+8s vs PB` (`step_47_shot_1.png`), with all refactored `src/map_overlays.js` pins, beacons, and overlays rendering cleanly and `0` console errors.

### Final Run 9 Scorecard (Anchor `9b1d6cf` -> `v2.0.0`)
| # | Dimension | Run 9 Baseline (`9b1d6cf`) | Run 9 Final (`v2.0.0`) | Delta | Hard Evidence |
|---|-----------|----------------------------|------------------------|-------|---------------|
| 1 | Core Value | 10 | 10 | 0 | Full offline outdoor racing & audio-tour suite now featuring live PB Ghost Split racing (`-14s vs PB` / `+3s vs PB`). |
| 2 | UX & Flow | 10 | 10 | 0 | Live PB target & split updates automatically on course replays with zero configuration (`step_47_shot_1.png`). |
| 3 | Visual Craft | 10 | 10 | 0 | Color-coded PB Ghost Split badge (emerald ahead / amber target / crimson behind) + cohesive `src/map_overlays.js` factories. |
| 4 | Sound & Feedback | 5 | 5 | 0 | Audio math unit-tested; audible speaker/TTS playback remains `UNVERIFIED (headless-blocked)` (hard-capped at 5). |
| 5 | Performance | 10 | 10 | 0 | `159 ms` zero-warning Vite build, `117.9 ms` for all 29 unit & torture tests, `0` console errors. |
| 6 | Code & Asset Health | 10 | 10 | 0 | Extracted `src/map_overlays.js` (`-68` net lines in `src/main.js`), 11 focused ES modules, `29/29` tests passing. |
| 7 | Resilience & Data Safety | 10 | 10 | 0 | SW bumped to `v12`, zero-warning bundle, 29 automated regression & stress tests. |
| 8 | Accessibility | 9 | 9 | 0 | Text-first PB split labels (`+3s vs PB`, `On PB pace`) never rely on color alone; WCAG focus trap & reduced-motion intact. |
| 9 | Identity | 10 | 10 | 0 | Complete `v2.0.0` offline-first tactical outdoor field instrument. |
| 10 | Signature Wow | 10 | 10 | 0 | Racing your own Personal Best ghost split live on the HUD across an auto-optimized 5K loop! |

### Next Run Targets & Bold Bets
1. **Real-Hardware Audio, Camera QR, Print Preview & Native Capacitor Android/iOS Build:** Verify speaker audio/sonar/TTS, physical iPhone Safari compass, live camera QR scanning, printed PDF output, and run `npx cap sync android && cd android && ./gradlew assembleDebug` once Android SDK is installed (`UNVERIFIED (missing toolchain)`).
2. **Bold Vertical Bet — Offline Elevation / Climb Profile via Optional GPX `<ele>` Tags:** Parse `<ele>` elevation values when importing `.gpx` tracks and show total elevation gain (`+420 ft`) in the Course Stats chip & Printable Cue Sheet!
3. **Bold Lateral Bet — Team / Relay Handoff Mode:** Allow a 2-to-4 player local pass-the-phone relay where each captured cache hands off to the next runner and tracks per-leg split times on the Victory screen.
