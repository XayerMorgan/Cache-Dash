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

