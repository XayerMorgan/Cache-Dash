# Cache Dash — Field Guide

Welcome to **Cache Dash**, a privacy-first, offline-capable geocaching and outdoor racing app. All GPS tracking, maps, and scores run locally on your device.

---

## Gameplay Basics

### How do I play?
1. Enable Location Services on your device (or toggle **Indoor Test Mode** in **Rules & Settings** to click-to-walk indoors).
2. Tap **Add** in the bottom dock to drop custom caches, or tap **Scatter** to pick a 1-tap **Starter Course Template** (Family Park Hunt, 5K Trail Loop, Guided Audio Tour, Hunter Escape Sprint) or generate a custom random course.
3. Tap **Start** to launch the Tactical HUD.
4. Follow the rotating compass arrow, bearing, and dashed target tether line to each golden beacon.
5. Walk within the **Auto-Trigger Distance** (default **75 ft / 23 m**) to trigger the hands-free capture countdown, or tap the green **Check In** banner when within 150 ft.

### Scoring & Combos
Every cache has a custom point value. Fast captures chain into live score multipliers shown in the HUD:
- **Base Points:** Standard capture value.
- **2x Combo:** Captured within **90 seconds** of the previous cache.
- **3x Combo:** Captured within **45 seconds** of the previous cache.
- **5x Hot Drops:** Time-limited 3-minute golden bonus beacons (`+50 pts`) that can spawn nearby during active races (toggleable in **Rules & Settings**).

### Guided Audio Tour Mode
Switch **Activity Mode** to **Tour** inside **Rules & Settings** to hide points, combos, and timers. Arriving at each stop opens a **Waypoint Story Card** with an offline **Read Aloud** button and **Next Stop** progression.

### Sequential Mode & Smart Route Optimizer
Enable **Enforce Sequential Order** inside **Rules & Settings** to turn your map into a numbered route (`1 → 2 → 3`) with dashed trail connectors. You can reorder stops anytime in the **Roster** drawer—or tap **Optimize** to automatically reorder stops into the shortest path (with 1-tap Undo).

---

## Maps, Sharing & Open `.gcache` / `.gpx` Formats

### Sharing, QR Codes & Saved Course Library
- Tap the **Export** button in the top bar to scan/download an offline **QR Code**, **Print / Save PDF Trail Sheet** (1-page paper backup with QR code and clue table), **Copy Shareable Link (Zero-Server)** (`#course=...`), or save a checksum-verified `.gcache` file.
- Open **Rules & Settings → Backup, Reset & Data** to **Backup All Data** or **Restore Backup** (exports/restores your entire local profile with CRC32 verification).
- Open **Roster → Saved** to save your current course to your local **Course Library** and switch between multiple courses in one tap.
- Tap **Import** (or **drag and drop** a file onto the map) to open the **Import Course** hub: pick any `.gcache` / `.json` / `.gpx` file, paste a friend's `#course=...` share link, or scan a QR code on supported browsers. Cache Dash restores the mission title, story, sequential rules, and frames the map automatically.

### Map Styles, Themes & Offline Map Pack
- Use the right-hand rail to cycle between **Street**, **Satellite**, and **Topographic** maps, toggle **Follow Location**, or **Fit All Caches**.
- Switch between **Daylight** and **Night** themes or **ft / mi** and **m / km** inside **Rules & Settings**, or tap **Cache Course Tiles Offline** to pre-download map tiles around your course for zero-signal trails.

---

## Adversary Mode (The Hunter)

Tap **Hunter** in the bottom dock to activate a hostile pursuer during active races:
- **Stalker:** ~3 mph (brisk walking pace)
- **Hunter:** ~6 mph (jogging pace)
- **Slayer:** ~12 mph (sprint / cycling pace)

If The Hunter closes within **500 ft**, your HUD flashes red and emits a proximity alarm. If it catches you within **30 ft**, the run ends immediately.

---

## Field Audio, History & Privacy

- **Warm / Cold Proximity Sonar:** Toggle the speaker icon in the active HUD (or in Settings) for an audio sonar ping that speeds up and rises in pitch as you get closer. Adjust master **Audio Volume** in **Rules & Settings**.
- **Local Voice Announcements:** Optional offline text-to-speech reads cache names and clues when you arrive.
- **Run History, Personal Bests, PB Ghost Splits & GPX Export:** Completed runs are saved locally in the **History** tab inside **Roster**. Preview past GPS trails directly on the map, race against your live **PB Ghost Split** (`-14s vs PB` / `On PB pace`) in the Active HUD, or export any recorded trail as a standard `.gpx` file.
- **Active HUD Quick Actions:** Tap the **target name** (or press `N`) in Free Roam to cycle to the next remaining cache. Tap the **compass dial** to frame both yourself and the active target (and calibrate live compass sensors on iOS Safari).
- **Desktop Keyboard Shortcuts:** Press `A` to add a cache, `R` for Roster, `F` to fit all caches, `M` to cycle map layers, `N` for next target during a race, `?` for this guide, and `Esc` to close panels.
- **100% Local Privacy:** Zero cloud tracking or servers. Everything stays in your browser's local `IndexedDB`.
