# Testing

## Commands

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run lint        # eslint src tests
npm test            # vitest unit + simulation tests (node, no browser)
npm run build       # production build to dist/
npm run check       # all of the above, in order. Must pass before a task is done.
```

## Automated tests (`tests/`)

| File | Covers |
| --- | --- |
| `water.test.ts` | Fish-in cycling produces ammonia then nitrite spikes and completes; mature tanks stay stable for a week; overfeeding pollutes; water changes dilute |
| `fish.test.ts` | Species data consistency; growth depends on feeding; eating; shoaling stress; advice suitability; value |
| `customers.test.ts` | Full buy flow (browse, reserve, queue, sale); good and bad advice; arrivals over a day |
| `save.test.ts` | Round trip; rejects future and garbage saves; IndexedDB storage (fake-indexeddb); determinism after reload |
| `balance.test.ts` | A near-perfect bot runs the shop for 21 days: must stay solvent, serve 100+ customers, keep fish alive and improve reputation |
| `plants.test.ts` | Plant growth, cuttings, trimming, stockroom, replanting, plant sales to customers and trade, substrate ownership, multi-tank orders, v1 save migration |
| `breeding.test.ts` | Genetics (dominance, recessive ratios, every morph reachable), livebearer births with parents, cave and plant needs, egg broods and cover, strains and value |
| `order.test.ts` | Order warnings: uncycled tanks, temperature, projected stocking across lines, goldfish with tiny fish, clean orders have no warnings |
| `menu.test.ts` | (happy-dom) Menu selection and wrapping, headers, disabled rows, refresh, resting mouse, nested screen stack, dialogue choices, capped key repeat, typing in text boxes |
| `phenotype.test.ts` | Morphs and traits change looks; albino; male-only tails hidden in females and fry; additive metallic; fry develop; gravid belly paints fuller; siblings differ; painter fills every frame; turn frames narrower; every species paints under 400 ms |
| `floating.test.ts` | Duckweed spreads to carpet the surface; cover shades plants, soaks up nitrate, adds fry cover; scoop to stockroom, move, sell, bin |
| `longrun.test.ts` | 30, 100 and 365 day bot runs with breeding tanks; a 100-day level 4 run with staff; a 100-day staff-only run; invariants checked (see below) |
| `diagnostics.test.ts` | Starter shop reports sensibly and in severity order; dead fish are "dead", a sick fish in clean water is never "toxic", toxic water carries its value, hunger, glass and algae numbers; every fix's preview equals the real action exactly; cover % per species; cave spaces per adult cave dweller |
| `idle.test.ts` | Idle Mode freezes clock, fish, water, growth, pregnancies, customers, staff, wages and rng across days and end-of-day; resumes afterwards; every transaction refused with the Idle Mode message; previews do not mutate; saves exclude the flag and loads resume normal play; staff stand still |
| `floors.test.ts` | Floor registry (unique tank ids, reciprocal stairs, every prop reachable by staff and customers), routes between floors, v2 to v3 save migration, round trip with every floor, expansion requirements and unlocks, a customer walking upstairs and back out of the door |
| `staff.test.ts` | Applicants and wages, wages charged nightly, diagnostics-based job priority, a worker really cleaning a tank, sales staff serving the till, stock proposals from real stock costing nothing until approved, aquascape proposals predicting the real effect, slow skill growth, dismissal, off-duty hours, taking the stairs to an upstairs job, floor assignment, save/load of staff and suggestions, knowledge vs suggestion quality (seeded), no spending without approval over a working day |
| `input.test.ts` | (happy-dom) Run pace is exactly twice walking and grid-only; Shift, keyboard X and on-screen B count as run; B still closes menus; blur, pagehide and a hidden tab release keyboard, touch and gamepad holds (a gamepad button still down is re-adopted without a fresh Back press); two-finger d-pad plus B; d-pad slide changes direction; pointercancel, lost capture and a lift outside the controls release; contextual B label (Run / Back); the "Hold B to run" hint retires after the first run |
| `layout.test.ts` | (happy-dom) Layout at 390x844 and 844x390 (controls below / beside, no overlap), safe areas, immersive and desktop modes, tiny-screen fallback; UI unit keeps text at 18 px and follows text size; backing-pixel cap; store camera closer than the whole floor on phones and whole floor at 960x640; clamped follow; labels follow the camera; tap-to-move paths (4-way, around obstacles, to a prop's interaction tile facing it, every interactable prop on every floor reachable); display preferences defaults, persistence and bad data |
| `protection.test.ts` | Not for sale: protected fish are never sellable, browsing and advice customers never reserve them, protecting a reserved fish releases it and updates the order, a queueing customer left with nothing walks out (not a lost sale), `completeSale` keeps a protected fish even if one reaches a basket and refunds its price, the trade buyer refuses them; bulk results and repeat calls; protection survives moves, save and export/import, older saves load unprotected; protected fish still breed and their fry are for sale |
| `incoming.test.ts` | Incoming livestock per tank (species, quantity, arrival day, order) and the tank after delivery; deliveries clear it; projected stocking includes placed orders and never counts the cart twice; overstock warnings include and name what is already ordered; ordering more of a species already incoming warns with the order, arrival and combined total but still goes through; compatibility sees incoming species; cancelling refunds (full the same day, 75% later), restores supplier stock and clears the tank; save and load keep it; staff stock proposals avoid or warn about tanks already ordered for |
| `scapepreview.test.ts` | Layout score components add up to the score and respect their maxima; for every freshwater decor item at three positions and depths the preview's score equals what really placing it gives, and the preview never changes the tank; changed components sum to the change; provisions come from the habitat numbers (cover %, cave spaces, nitrate); young plants get a grown preview; caps and diminishing returns are flagged; moves are previewed without moving; fish care is reported separately from the score; refusals and money are reported without blocking the preview |
| `tapguard.test.ts` | (happy-dom) No double-tap zoom from the controls: every touch gesture on them is cancelled and ghost clicks never reach the page; rapid taps on B give exactly one press each and B plus a direction still runs; rotation releases held buttons; on the game area and menus a single tap is untouched, a quick second tap is cancelled and its click delivered exactly once, slow taps, swipes (list scrolling) and text fields are left alone, the canvas gets no synthetic click |
| `visuals.test.ts` | (happy-dom) Quality levels never add work at lower levels; Auto steps down after a sustained slow window, ignores the opening seconds and short hitches, never steps up, only in Auto; bounded texture caches keep recent textures and never drop the one in use; reduced motion follows the setting or the device; each new effect follows tank state (mulm with detritus, film needs dirt and a still surface, only healthy lit fed plants pearl, hardscape shade and algae, light ramp) |
| `realism.test.ts` | Near-realistic tank view: world rectangles map through the camera to the optics uniforms (desktop and a scrolled phone camera), land enclosures have no water and get haze, colours as 0..1; detail scale by zoom and quality; Low turns the optics pass off; the caustic generator is deterministic, seamless at the tile edges and sparse; the light map export; every fish species and morph paints soft-edged, distinct sheets at 2x; a 2x sheet is twice the size; the fish texel budget; every land animal and invertebrate morph paints all frames and frog morphs differ; the relief pass keeps silhouettes |
| `marine_retail.test.ts` | Salinity evaporation and RO top-off, salt-mix water changes, SG display, freshwater/marine separation, salinity damage; retail stock space, an equipment customer visiting the basement and paying, bundle preference, bundle stock and margin, equipment advice (right vs plausible wrong), marine kit gated; every species and morph paints a full sheet |

### Long-run simulation

Maintenance validation on 2026-10-03: Node 22.23.3, clean `npm ci`, `BASE_PATH=/TidePool-Aquatics/ npm run check` passed (17 files, 120 tests, production build; suite duration 87.24 seconds on Windows). Pages run 37124004146 previously failed only because the 30-day test took 5.154 seconds against the default five-second timeout. That test now allows 30 seconds, with unchanged seed, days and assertions. Repository checks validates PRs before a main-branch deployment.

`tests/helpers/bot.ts` plays the shop: feeds, maintains, serves, restocks from suppliers, takes cuttings, keeps three tanks (A1 guppies, A5, B1) as breeding tanks (not for sale) and sells surplus to the trade buyer. Every simulated day the test checks: no negative money spiral, no NaN anywhere in water or fish, no negative stock or storage counts, no duplicate or colliding ids, every live fish in an existing tank, tank populations under the cap, pregnancies and broods referring to existing parents, order queue bounded, fry with valid parents.

Run with output: `npx vitest run tests/longrun.test.ts --silent=false`.

Results on 2026-10-03 (seeded, v0.2.0):

| Run | Money (start £400) | Revenue | Customers | Fish bred | Fry eaten | Deaths | Fish records | Save size | Runtime |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 days | £1,060 | £2,135 | 204 | 50 | 11 | 0 | 90 | 111 KB | 1.8 s |
| 100 days | £1,379 | £5,913 | 552 | 69 | 16 | 15 | 90 | 121 KB | 4.9 s |
| 365 days | £5,037 | £24,472 | 2,234 | 153 | 36 | 56 | 175 | 186 KB | 20.6 s |

Balance notes:

- Money grows steadily but slowly (roughly £10 to £15 a day for the bot once established). Income is supply limited: the bot only stocks what suppliers carry, and demand saturation keeps one species from carrying the shop. Human playtests should judge whether mid-game feels too slow; levers are rent (`DAILY_RENT`), demand recovery (`recoverDemand`) and customer rate (`perHour` in `customers.ts`).
- Breeding income is real but not dominant (about 150 bred fish a year from three tanks). Strain bonuses are capped and quality regresses toward the mean, so there is no infinite-money loop; the trade buyer pays 35% of shop value.
- Populations stay bounded (largest tank 23 to 24 fish; cap 70). Save size grows slowly (fish records of sold fish are deleted unless they are parents).
- Maintenance load: the bot does about 2 to 3 chores per tank per week to keep water clean, which matches the intended routine.
- Earlier issue fixed: customer profiles grew without limit (446 after a year, 1 MB saves). Now capped at 80.

Results on 2026-10-03 (v0.4.0):

| Run | Money | Revenue | Customers | Fish bred | Deaths | Fish records | Save size | Runtime |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 30 days | £1,273 | £2,400 | 218 | 66 | 0 | 122 | 141 KB | 2.3 s |
| 100 days | £2,358 | £7,282 | 644 | 102 | 21 | 133 | 161 KB | 6.1 s |
| 365 days | £7,897 | £28,145 | 2,417 | 198 | 76 | 201 | 214 KB | 28 s |
| Level 4, 2 staff, 100 days (start £2,500) | £9,547 | £27,783 | 1,523 | 83 | 28 | 135 | 194 KB | 12.5 s |

- A played level 4 shop with two staff earns roughly three times a level 1 shop, after wages and the extra rent.
- The staff-only run (no player, suggestions approved each morning) is a robustness test: staff keep tanks maintained and serve customers for 100 days without errors, but without a player buying stock a level 4 shop does not pay its way. That is intended: staff help, the player still runs the business.

Simulation code is pure, so prefer adding tests at the `sim/` level. If you change balance numbers, run `npx vitest run tests/balance.test.ts --silent=false` and read the printed summary.

## Browser checks

`scripts/shot.mjs` drives the real game in headless Chromium and takes screenshots:

```bash
npx vite --port 5173 &
node scripts/shot.mjs http://localhost:5173/ out.png '[{"key":"Enter","wait":400},{"type":"Tester"},{"key":"Enter"},{"key":"Enter","wait":1200}]'
```

Steps support `key` (press), `type` (text), `eval` (JS in page; result printed), `wait` (ms) and `shot` (screenshot path). In developer builds (`npm run dev` / `npm run sandbox`; never the public build), `window.__tidepool` exposes the GameController for scripted checks (for example teleporting the player or reading state).

`scripts/gallery.mjs <species> out.png` screenshots the developer morph gallery (every morph and single-trait variant by sex and life stage, and the 11-frame swim/turn strip). Open `#gallery=<species>` in a browser for the same view; Left/Right switches species.

`scripts/reload-test.mjs` verifies that a save survives a page reload in a persistent browser profile.

`scripts/nested-test.mjs <url>` loads a built copy from a nested path (for example `BASE_PATH=/tidepool-aquatics/ npx vite build --outDir /tmp/site/tidepool-aquatics`, then serve `/tmp/site` and open `http://localhost:8099/tidepool-aquatics/`). It fails on any console error, failed request, missing title or version, a new game that does not start, and reports the service worker scope. Verified on 2026-10-03 for an absolute base (`/tidepool-aquatics/`) and a relative build under `/games/deep/tp/`.

Chromium lives at `/opt/pw-browsers/chromium-1194/chrome-linux/chrome` in the agent sandbox; adjust `exe` elsewhere.

## Mobile checks (emulated)

`node scripts/mobile-check.mjs http://localhost:5173/ <outdir>` (needs `npm run dev`) runs Chromium phone emulation (touch, DPR 2) at 390x844 and 844x390 and reports PASS/FAIL for: game rectangle inside the viewport, controls beside or below the game and not over it, touch targets of 44 px or more, no page scroll, smallest UI text 16 px or more, menu lists pan vertically, tap to move reaching a tank or floor tile, the camera following the player closer than the whole floor, world labels tracking the camera, interrupted touches clearing held input, map view showing the whole floor, rotation relayout, and typing in the New Game form with the layout held while the keyboard is up. It saves screenshots. This is emulation: real-device behaviour (iOS Safari bars, real keyboards, notches, performance) still needs a phone. `scripts/mobile-shot.mjs` takes single emulated screenshots.

## Rapid taps and page zoom (emulated)

`node scripts/tap-zoom-check.mjs "http://localhost:5173/?sandbox"` (needs `npm run dev`) sends real touch sequences through the DevTools protocol at B, A, the d-pad, the menu button, the gap between buttons, the game area, the HUD Map button and a pause-menu arrow, in portrait (390x844) and landscape (844x390). It checks each tap gives exactly one action or click, that every touchend within 500 ms of the previous one is cancelled (a cancelled touchend cannot start a double-tap zoom), and that rotating while holding B and a direction releases both.

**Limits.** Headless and headed Chromium in this environment never perform double-tap or pinch zoom themselves (checked on a plain page), so the zoom itself cannot be observed here, only the mechanism that prevents it. Taps arrive 300 to 500 ms apart because the emulator renders slowly. Not yet checked on a real iPhone or Android phone.

## Tank view profiling

Tools (need a developer build, because they drive the game through the developer-only hook): `npm run build:sandbox`, serve `dist-sandbox/` (for example `python3 -m http.server 4175` inside it), then:

- `node scripts/perf-tank.mjs http://localhost:4175/ out.json low,standard,high 8`: desktop 960x640 (DPR 1) and phone 390x844 (DPR 2) on an ordinary tank (A1), a densely planted tank (M6) and a tank at the population cap (Q1, 70 fish). Records open time, frame time, our update time (JS), renderer submit time, heap, texture count and pixels.
- `node scripts/perf-tour.mjs http://localhost:4175/ 2`: opens every tank twice and reports heap and texture counts (bounded caches).
- `node scripts/perf-breakdown.mjs Q1 standard http://localhost:4175/`: update time per section and the slowest frames.

**Limits.** These run in headless Chromium with SwiftShader, which rasterises WebGL on the CPU (two cores here). Whole-frame times (100 to 200 ms) are dominated by that software rasteriser and say nothing about a phone or a desktop GPU; every frame counts as "slow" there, so slow-frame counts are not meaningful. Our own CPU costs (update, renderer submit) and memory are meaningful as before/after comparisons on the same machine. p95 and heap are noisy between runs (shared CPU, GC timing). No real-device measurements were made.

### Aquarium visuals pass (2026-10-03), before → after

Same machine, same builds apart from this change, 8-second steady windows.

| Quality | Viewport | Tank (fish) | Update mean ms | Update p95 ms | Render submit ms | Open ms | Textures |
|---|---|---|---|---|---|---|---|
| low | desktop | A1 ordinary (7) | 1.07 → 1.01 | 2 → 2.4 | 1.52 → 1.54 | 176 → 177 | 84 → 82 |
| low | desktop | M6 densely planted (23) | 2.21 → 2.14 | 4.1 → 4.4 | 4.15 → 4.89 | 150 → 171 | 96 → 98 |
| low | desktop | Q1 population cap (70) | 6.91 → 7.02 | 20.9 → 24.1 | 8.12 → 8.94 | 138 → 161 | 146 → 147 |
| low | phone | A1 ordinary (7) | 1.12 → 1.05 | 2.2 → 2.2 | 1.46 → 1.47 | 218 → 220 | 82 → 84 |
| low | phone | M6 densely planted (23) | 2.1 → 1.63 | 4.9 → 3 | 4.03 → 4.27 | 182 → 186 | 100 → 101 |
| low | phone | Q1 population cap (70) | 4.48 → 3.73 | 8.6 → 10.1 | 7.92 → 8.02 | 174 → 187 | 146 → 148 |
| standard | desktop | A1 ordinary (7) | 1.52 → 1.06 | 2.6 → 2.8 | 1.76 → 1.62 | 198 → 179 | 80 → 81 |
| standard | desktop | M6 densely planted (23) | 4.23 → 2.42 | 6.2 → 4.1 | 5.23 → 4.94 | 168 → 145 | 98 → 101 |
| standard | desktop | Q1 population cap (70) | 10.39 → 6.99 | 22.5 → 25.1 | 8.3 → 8.68 | 176 → 152 | 143 → 148 |
| standard | phone | A1 ordinary (7) | 1.43 → 1.03 | 2.4 → 2 | 1.57 → 1.61 | 204 → 200 | 82 → 85 |
| standard | phone | M6 densely planted (23) | 3.67 → 2.3 | 6.6 → 4.5 | 4.52 → 4.62 | 211 → 209 | 99 → 101 |
| standard | phone | Q1 population cap (70) | 7.09 → 6.08 | 19.6 → 23.2 | 7.9 → 9.01 | 226 → 180 | 145 → 149 |
| high | desktop | A1 ordinary (7) | 1.41 → 1.47 | 2.6 → 3.4 | 1.53 → 1.64 | 164 → 175 | 82 → 85 |
| high | desktop | M6 densely planted (23) | 3.84 → 4.18 | 6.5 → 8.3 | 4.65 → 4.9 | 192 → 171 | 96 → 100 |
| high | desktop | Q1 population cap (70) | 10.2 → 10.03 | 24.2 → 22.1 | 8.21 → 8.4 | 157 → 184 | 143 → 148 |
| high | phone | A1 ordinary (7) | 1.4 → 1.35 | 2.6 → 2.5 | 1.64 → 1.49 | 220 → 220 | 84 → 85 |
| high | phone | M6 densely planted (23) | 3.46 → 3.71 | 5.8 → 6.4 | 4.53 → 4.67 | 206 → 220 | 98 → 100 |
| high | phone | Q1 population cap (70) | 7.44 → 8.61 | 19.4 → 26.8 | 8.42 → 8.49 | 210 → 216 | 145 → 147 |


Summary: at Standard (the level Auto starts at), mean update time fell 30 to 43% on the planted and capped tanks (plants now redraw at 30 Hz in staggered buckets) while adding pearling, mulm, surface film, hardscape shading and the light ramp. High adds reflections and more pearls for roughly the old High cost. Renderer submit and open time are unchanged within noise. Tour (24 tanks, twice): substrate textures held 24 before, now capped at 6 (plus 6 mulm); heap stays about 70 MB.

### Near-realistic tank view (2026-10-04), before → after

`perf-tank.mjs` now waits until every animal's sheet is painted (sprites become visible once painted) plus one second before the steady window (`SETTLE_MS`, default 40 s), so texture painting is not counted as steady-state cost, and it reports the median. Both builds were measured with this method on the same machine (one CPU, headless Chromium, SwiftShader), 8-second windows. "Settle" is how long until every animal was painted.

| Quality | Viewport | Tank (fish) | Update mean ms | Update median ms | Update p95 ms | Render submit ms | Open ms | Settle s | Heap MB | Texture MP |
|---|---|---|---|---|---|---|---|---|---|---|
| standard | desktop | A1 ordinary (7) | 1.69 → 2.15 | 1.1 → 1.5 | 4.1 → 5.3 | 2.85 → 7.36 | 353 → 864 | 0.0 → 3.7 | 43.9 → 59.6 | 5.27 → 5.1 |
| standard | desktop | M6 densely planted (23) | 4.04 → 3.35 | 3.7 → 3.2 | 6.6 → 6.8 | 7.41 → 6.5 | 317 → 679 | 0.0 → 5.8 | 76.8 → 71.3 | 5.2 → 5.06 |
| standard | desktop | Q1 population cap (70) | 5.64 → 5.69 | 5.3 → 4.9 | 11.5 → 13.9 | 11.99 → 10.71 | 273 → 565 | 11.6 → 28.3 | 92.3 → 59 | 7.53 → 7.41 |
| standard | phone | A1 ordinary (7) | 1.44 → 1.9 | 1.1 → 1.5 | 3.3 → 4.1 | 2.59 → 7.96 | 442 → 863 | 0.0 → 4.3 | 46.1 → 52.8 | 5.27 → 5.1 |
| standard | phone | M6 densely planted (23) | 3.68 → 3.64 | 3.3 → 3.5 | 7.3 → 7 | 7.26 → 5.7 | 426 → 794 | 0.0 → 7.3 | 61.1 → 56.8 | 5.2 → 5.06 |
| standard | phone | Q1 population cap (70) | 5.71 → 5.7 | 4.9 → 5.1 | 15.1 → 15.1 | 12.08 → 9.8 | 366 → 590 | 7.6 → 32.1 | 81.6 → 60.3 | 7.76 → 7.41 |
| low | desktop | A1 ordinary (7) | 1.47 → 1.45 | 1 → 1 | 3.8 → 2.6 | 2.34 → 6.69 | 392 → 824 | 0.0 → 2.0 | 44.6 → 62.2 | 5.27 → 5.03 |
| low | desktop | M6 densely planted (23) | 3.44 → 2.65 | 2.4 → 1.9 | 9.2 → 4.9 | 6.72 → 5.39 | 311 → 664 | 0.0 → 2.8 | 48.7 → 67.7 | 5.32 → 5.02 |
| low | desktop | Q1 population cap (70) | 5.39 → 4.14 | 4.1 → 2.6 | 6.4 → 13.3 | 10.36 → 8.79 | 325 → 579 | 10.0 → 17.7 | 93.6 → 63.1 | 7.64 → 7.34 |
| low | phone | A1 ordinary (7) | 1.54 → 1.37 | 1 → 0.9 | 4.2 → 3.3 | 2.58 → 6.74 | 420 → 863 | 0.0 → 0.5 | 42.7 → 43.4 | 5.44 → 5.01 |
| low | phone | M6 densely planted (23) | 2.56 → 2.53 | 2.3 → 1.8 | 5.2 → 6.1 | 5.88 → 5.51 | 418 → 734 | 0.0 → 0.8 | 64.5 → 72.4 | 5.22 → 5 |
| low | phone | Q1 population cap (70) | 4.82 → 3.6 | 4.1 → 2.5 | 10 → 8.3 | 11.3 → 8.26 | 374 → 452 | 6.5 → 11.8 | 95.8 → 64.3 | 7.59 → 7.34 |
| high | desktop | A1 ordinary (7) | 2.28 → 4.61 | 1.9 → 3.2 | 4.5 → 15 | 2.66 → 9.89 | 364 → 858 | 0.0 → 4.2 | 51.5 → 61.3 | 5.19 → 4.89 |
| high | desktop | M6 densely planted (23) | 5.77 → 5.33 | 4.9 → 4.8 | 9.2 → 12.4 | 6.84 → 5.61 | 379 → 697 | 0.0 → 5.8 | 81.7 → 52.2 | 5.27 → 5.06 |
| high | desktop | Q1 population cap (70) | 7.6 → 7.04 | 6.2 → 6 | 22.3 → 14 | 13.01 → 9.65 | 300 → 570 | 11.2 → 30.3 | 66.1 → 91.2 | 7.53 → 7.41 |
| high | phone | A1 ordinary (7) | 1.92 → 3.35 | 1.5 → 2.8 | 4.7 → 15 | 2.47 → 8.06 | 475 → 931 | 0.0 → 4.8 | 49.7 → 50.9 | 5.17 → 4.96 |
| high | phone | M6 densely planted (23) | 5.52 → 5.09 | 4.8 → 5.1 | 10.4 → 9.5 | 6.78 → 5.58 | 423 → 759 | 0.0 → 6.3 | 79.1 → 78.5 | 5.32 → 5.06 |
| high | phone | Q1 population cap (70) | 8.51 → 8.52 | 7.3 → 6.1 | 13.9 → 24.5 | 11.79 → 10.25 | 426 → 493 | 8.0 → 34.0 | 102.6 → 85.2 | 7.51 → 7.41 |

What the numbers say:

- **Our update cost (JavaScript per frame) is about the same as before on the planted and capped tanks** (M6 and Q1 within about ±0.5 ms at Standard, lower at Low), and up to 0.5 ms higher on the ordinary tank (the optics inputs are computed every frame); A1 at High rose more (2.3 to 4.6 ms on desktop, p95 15 ms) and is worth a look on hardware. The vertex-shaded plants first made dense planted tanks much costlier (M6 at Low rose from about 3.4 to 8.6 ms); one light sample per leaf, colours computed once per spine point into a reused buffer and fewer segments on short leaves brought it back.
- **Opening a tank takes about twice as long the first time** (caustic network, relit walls, shaded grains are generated once per session; revisits reuse them).
- **No more long frames from painting.** Sheets are painted one animation frame per step inside the 10 ms budget; before, a large sheet could take one 90 ms frame on this machine.
- **Painting a sheet costs about 1.3x what it did** (lighting, iridescence, anti-aliasing), so busy tanks take longer until every fish has appeared ("Settle"). On this machine frames are slow, so that wait is exaggerated; on a device running at 30 to 60 fps it is roughly 1.3x the old wait.
- **"Render submit" includes the optics pass**, which SwiftShader rasterises on the CPU here. On a GPU the pass is one full-screen draw.
- Heap and texture memory are within noise; phones paint at detail 1, so phone texture memory does not grow.

**Limits.** No real phone or desktop GPU was available. The 30 fps target on a mid-range phone in the tank view, and Auto stepping down on weak devices, are designed for (Low drops the optics pass, detail stays 1 on phones, painting is spread across frames) but not measured on hardware. Please check on a phone: open Q1 and M6 at Auto and watch the quality label in Settings.

### Functional checks (2026-10-04)

`node scripts/realism-check.mjs <url> <outdir>` (developer build) checks that Standard attaches the optics pass and Low does not (older rays and caustics shown instead), that with WebGL disabled the game falls back to Canvas and M6, V1 and R2 open without errors, that reduced motion reaches the tank view, that tapping a fish on a phone selects it, that aquascape ghost previews draw for a plant, a rock and a coral, and night views of M6, V1 and R2. Result on 2026-10-04: 13/13 passed.

### Visual review (2026-10-04)

`scripts/tank-shots.mjs <url> <outdir> <prefix> [tanks] [viewports] [quality]` opens tanks in a developer build and saves full and canvas-only screenshots at desktop 960x640, large 1440x900, phone 390x844 and phone landscape 844x390; `CLOSEUP=4 SPECIES=neon_tetra` adds a camera close-up. Before and after shots of M6, V1, R2, T1, P1, F1 and Q1 are in the review zip delivered with the branch (not committed). Judged from those screenshots, not from tests alone. Painter dumps at large sizes (fish 200 px, critters 160 px) were used to judge anatomy.

## Developer Sandbox

`npm run sandbox` (or the "Developer Sandbox" item on the title screen of a developer build) starts `createSandbox()` from `src/dev/sandbox.ts`: seed 4242, all floors bought through `buyExpansion`, every tank matured, empty expansion tanks stocked, five presets applied (planted M6, breeding Q2, coldwater U5, marine M1, performance Q1 at 70 fish), four staff hired through `hireApplicant`, £100,000, 8 of every retail item, 30 of every dry good, every decor item and potted plant in the stockroom, and every species in supplier stock. It is byte-identical every time (tested). `tests/devsandbox.test.ts` covers determinism, unlocks, healthy tanks over three simulated days, preset rules, and save separation.

Public build isolation: `npm run check` ends with `scripts/verify-public-build.mjs dist`, which fails if the bundle contains the Developer Panel, sandbox, morph gallery or `__tidepool` console API. `npm run build:artifact` runs it on the single-file build too.

## Developer panel

Available only in developer builds (`npm run dev`, `npm run sandbox`). Press backtick (or F9) in game. It never appears in normal play, and any use sets `flags.devUsed` in the save.

Money (add, zero), time (hour, day, week, skip to opening), tank (target selector, instant cycle, ammonia spike, nitrate, pH, temperature, filth, algae bloom, filter and heater failure, clean all), fish (spawn any species, age, set health, feed or starve, inspect genetics), customers (spawn by goal, spawn many, patience), progression (reputation, complete goals, build the next expansion with requirements met, hire one of each role, stock the retail racks). Visual genetics: choose sex and stage (fry, juvenile, adult, gravid) and spawn; spawn a morph sampler (every morph and trait, both sexes); spawn 10 adult siblings from a pair; age fry +10 days; randomise genes; pick a trait locus and allele and apply it to the chosen species in the tank; open the morph gallery. Breeding: force pregnancy or spawn (due in one hour), create 6 fry, make tank fish breeding-ready, trigger a mutation. Uses the chosen species when a pair is present.

### Tank view performance (v0.3.0, historical)

Measured CPU time of `TankRenderer.update` (headless Chromium, software GL, 120L tank with floating plants): 8 fish 2.5 ms, 28 fish 2.3 ms, 78 fish 2.6 ms per frame (max 4 to 8 ms). Painting a fish sheet costs 8 to 40 ms and is budgeted at 10 ms per frame. GPU fill rate is the limit in software GL only.

Long-run after the visual pass: 30 days £1,123; 100 days £2,315; 365 days £6,720, 192 bred, save 212 KB.

## Manual verification checklist (vertical slice)

Run through this after any change touching gameplay flow:

1. Title shows a live aquarium; New Game accepts names; the intro letter appears.
2. Walk around with keyboard; collision with tanks, counter, shelves and walls works.
3. Face a tank: prompt shows; Z opens the tank menu; F feeds.
4. View Tank: fish swim, school, sift; E cycles the selection; F drops food that fish chase and eat; X returns to the shop.
5. Water Test shows readings with plain-language notes; Maintenance actions change values and cost time.
6. Aquascape: place, move and remove decor; score updates; substrate change reloads the view.
7. Customers enter, browse, show thought bubbles, queue at the till; "?" customers come to you for advice.
8. Serve at the till from behind the counter: ring up, discount, add-on, haggling.
9. Office PC: order livestock (arrives next opening), stockroom purchases, accounts, reputation, goals.
10. End the day: daily report, autosave, deliveries.
11. Office PC: Save game shows "Game saved." and the HUD indicator; reload the page, Continue restores the game. Load, Export and Import work from the PC.
13. Tank menu > Breeding explains conditions; Livestock > fish shows family and traits (Q / E scroll); Name a strain is offered only for F2+ shop-bred lines.
14. Aquascape: substrate/background previews restore on Cancel; plants show growth stages; cuttings appear in the stockroom.
16. Tank view: fish of the same species look different (sex, size, traits); gravid females are fuller; fry are small, pale and translucent; fish turn through yaw frames; corys sift with puffs; plecos cling to the back glass; Z on a selected fish opens its details with a portrait.
17. Floating plants: buy a portion of duckweed from Aquascape (preview shows on the surface), watch it spread over days, scoop half to the stockroom, float it in another tank, sell the rest.
15. Order livestock to two tanks in one order; warnings show for an uncycled or full tank and the order can still be placed.
12. Production build (`npm run build && npx vite preview`) behaves the same.

## Definition of done

A feature is done when it works in the playable game, not when the code exists:

- `npm run check` passes.
- The relevant manual checklist steps were exercised (screenshots for visual changes).
- Docs updated (`TASKS.md` status, `DECISIONS.md` for choices, schema docs if data changed).
- The main branch is left playable.

## Manual checks for v0.4.0

- Tank menu: overview at the top (overall status, five scores, top issues); an issue opens with numbers, affected fish, consequences and actions with predicted effects; "Help: ..." rows open the glossary.
- Overworld bubble matches the top issue (make a fish sick in clean water: pink +, not red !).
- H, F1, gamepad LT and the ? button open Help; H again closes it.
- Idle Mode from the pause menu: badge "IDLE MODE · BUSINESS PAUSED", clock frozen, every buy/sell/feed/maintain/order/price row shows "Idle Mode" and the reason, tank view UI fades after 6 s (any key or mouse movement brings it back), Hide UI works, Resume Business restores everything.
- Build each expansion via the dev panel; take the stairs; customers and staff appear on the floors they are on; marine tank shows salinity as SG in the water test and the diagnostics.
- Hire staff; a stock clerk walks up with a suggestion: Approve / Review / Not now.
- Copy Playtest Report copies text (or shows it to copy by hand).


## Reef & Invertebrates floor (2026-10-04)

- `tests/reef.test.ts`: expansion builds reef systems with the right equipment and every starting coral comfortable; light and flow by height on the rock; bleaching up high under strong light and starving on the sand; stony corals use alkalinity and calcium, soft corals barely; low alkalinity damage and the dosing fix in diagnostics; dose amounts, stock use and preview equality; dosing pump holds alkalinity and stops without stock; water change chemistry with and without salt; stinging by genus; fragging rules, frag rack separation and frag prices; level and water-type gating; aquascape coral preview equals the real assessment; save/load; coral death with a logged cause.
- `tests/inverts.test.ts`: predation rules and logged predation over time; order warnings for shrimp into a goldfish tank; shell erosion naming and the minerals issue; cleaner shrimp lowering fish stress; grazing weight; brackish-larvae breeding block.
- Visual review (Chromium, SwiftShader, sandbox `?sandbox`): reef floor overworld, R1/R2 reef tanks day and night, F1 cherry shrimp tank, Reef care, coral card, frag rack, aquascape coral placement at 960x640, 844x390 and 390x844. Emulation only, not a real device.

## Vivariums, terrariums and paludariums (2026-10-04)

- `tests/terrarium.test.ts`: the level 6 expansion builds each habitat with its climate and room temperature; habitat refusal for moves, orders and decor (land decor only in enclosures, aquatic plants only in water); climate over time (mister keeps a vivarium humid, open vents dry it, the terrarium stays dry, the basking spot is hot by day only); per-animal issues with numbers and damage (too dry, no basking spot, tarantula rivals); feeding uses the right feeder and calcium dust and refuses when out of stock; the paludarium pool reaches amphibians but not land-only animals, and pool fish get fish food while toads get crickets; stocking by enclosure space; diagnostics, fix previews, staff jobs and spot cleaning; realistic breeding blocks; save/load; the sandbox enclosures stay alive for a week with staff (no deaths, no losses with sales off).
- Visual review (Chromium, SwiftShader, sandbox `?sandbox`): vivarium floor overworld; V1 to V3, T1, T2, P1, P2 enclosures; feeding with live feeders; a paludarium at night; a neglected vivarium with mould and condensation; tank menu, Climate check, equipment and maintenance; aquascape placement on a paludarium bank at 960x640, 844x390 and 390x844. Emulation only, not a real device.

## Observation and progression checks, 12 December 2026

Type checking, lint and all 255 tests passed using a single Vitest worker. Both the static and standalone builds passed verify-public-build. The graphics sheet test exceeded its five-second limit in an earlier run under load. Keep rendering benchmarks separate from browser checks when using software graphics.

After npm run build:single, run `CHROME=/path/to/chromium node scripts/observation-check.mjs /tmp/observation` with a WebGL 2 capable Chromium. Inspect the 1152×720 and 390×844 views, the exported photo and the transition back to New Game. In the sandbox also check a planted tank, a reef, a goldfish, shrimp, a frog and a gecko. Test tap selection and look for clipping when another animal crosses the selected one.

Physical phone performance, long-term player earnings through all four new sites and cross-browser PNG downloads still need playtesting. Completing stage 9 to unlock stage 10 requires records with photographs from the 3D viewer.

## Phone startup and observation, 0.7.1

Test in an ordinary tab with WebGL disabled, then repeat on a physical iPhone in Safari. Check that the loading screen clears, Explore in 3D shows the neon tetra, Species switches between the four habitat types, Tank returns to the shoal and Back restores the title. Check New Game and opening the shop. On the title screen, Species and Tour must leave shop saves and the journal unchanged. This build keeps the separate Layout view for devices supporting WebGL 2.
