# Architecture

## Layers

```
data/      Pure content definitions (species, decor, equipment, layouts, customer archetypes)
sim/       Pure simulation over plain GameState. No Phaser, no DOM. Fully unit-testable.
render/    Phaser scenes and renderers. Read GameState; never own gameplay state.
ui/        HTML/CSS screens over the canvas (menus, dialogue, HUD).
input/     Keyboard + gamepad mapped to abstract actions.
game/      GameController: glue between scenes, UI, input, simulation and saves.
dev/       Developer-only tools and fixtures. Never imported statically by public code; compiled out of production builds.
```

Dependency direction: `data <- sim <- (render, ui) <- game`. `sim` must never import from `render`, `ui` or `game`. `render` and `ui` may import `sim` functions to read and mutate state through sim APIs (actions live in sim, e.g. `feedTank`, `completeSale`).

## Key rules

- **GameState is the single source of truth.** It is plain JSON (`src/sim/types.ts`) and is saved verbatim. Systems are stateless functions or small classes operating on it.
- **One fish, one entity.** The tank view's `FishAgent` holds only visual state (position, velocity, animation) and points at the persistent `FishEntity`. No fake fish.
- **Two simulation levels.** Background simulation (`tickTank`, 5-minute steps) updates hunger, health, growth, water for every tank. Detailed behaviour (`FishBehaviour`) runs only for the tank being viewed. While a tank is viewed, `tank.viewActive` is set and fish eat food pellets on contact instead of the background feeding pass. Food quantity stays in `tank.food` either way, so the two levels agree.
- **Data-driven content.** Gameplay reads species fields and tags, never species IDs. Adding a species must not require code changes. The same holds for decor and equipment.
- **Determinism.** Simulation randomness uses the seeded `Rng` whose state is saved (`rngState`). Purely cosmetic randomness uses `visualRng`.
- **No giant managers.** Each system is a module with a narrow API.

## Module map

| Module | Responsibility |
| --- | --- |
| `sim/simulation.ts` | `Simulation`: advances time, steps customers continuously and tanks in fixed steps, handles hour/day boundaries (open, close, midnight costs, deliveries, reports), emits events |
| `sim/time.ts` | TimeSystem: calendar, opening hours, ambient temperature |
| `sim/water.ts` | WaterSystem: nitrogen cycle, temperature, pH, oxygen, algae, filter wear, water changes |
| `sim/fish.ts` | FishSystem: creation, hunger, eating, growth, health, death, value |
| `sim/compat.ts` | Compatibility, stocking capacity, stress targets, suitability checks for advice |
| `sim/aquascape.ts` | AquascapeSystem: cover, caves, provided habitat tags, layout and beauty scores |
| `sim/decorLook.ts` | Which shape a placed plant, rock or piece of wood has, alternating within each kind |
| `sim/tank.ts` | TankSimulation tick plus all player tank actions (feed, maintenance, equipment, decor) |
| `sim/customers.ts` | CustomerSystem and CustomerAI: spawning, pathing, browsing, reservations, queueing, advice, problems, sales, haggling |
| `sim/pathfinding.ts` | Grid BFS |
| `sim/economy.ts` | ShopEconomy: spend/earn, ledger, running costs, player prices |
| `sim/reputation.ts` | ReputationSystem: dimensions, nudges, daily drift |
| `sim/supplier.ts` | SupplierSystem: stock rotation, orders, deliveries, dry goods |
| `sim/progression.ts` | ProgressionSystem: objectives (future: unlocks) |
| `sim/plants.ts` | PlantSystem: growth by light/nutrients/size, cuttings, trimming, stockroom (potted plants, stored decor), plant value and trade sales |
| `sim/breeding.ts` | BreedingSystem: per-method conditions report, pregnancies, egg broods, hatching survival, fry predation vs cover, population caps |
| `sim/genetics.ts` | GeneticsSystem: genotype expression, morph from genes, inheritance, mutation, trait view, strains (eligibility, founding, inheritance) |
| `sim/trade.ts` | Trade buyer: wholesale prices for surplus fish (fry discounted, demand aware) |
| `sim/orderCheck.ts` | Order validation: per line and per tank warnings (cycled, capacity, temperature, pH, hardness, water type, compatibility, group size). Advice only, never blocks |
| `sim/phenotype.ts` | PhenotypeSystem: fish entity (species, morph, genotype, sex, age, size, pregnancy, health, quality, id) to a plain visual description, plus a quantised cache key. Pure; used by the renderer, portraits and the gallery |
| `sim/floating.ts` | FloatingPlantSystem: per-tank surface coverage per floating species, logistic growth, shade, nitrate uptake, fry cover, scoop/store/sell/buy |
| `sim/save.ts` | SaveSystem: versioned serialise/deserialise, migrations, IndexedDB/localStorage/memory storage |
| `sim/tankDiagnostics.ts` | Tank Diagnostics: one structured report per tank (status, scores, issues with severity, value, recommended, affected fish, consequences, actions, help id); `tankAlert` for overworld icons; habitat suggestions |
| `sim/preview.ts` | Action previews: runs a maintenance fix on a `structuredClone` of the state and diffs player-facing metrics (`previewFix`, `previewLine`); `FIXES` maps each fix to its sim function |
| `sim/habitat.ts` | Habitat needs per species (`habitatOf`), cover percent, a tank's combined needs (cover %, cave spaces, open space, sand, wood) |
| `sim/idle.ts` | Idle Mode flag, lock kinds and messages, `idleRefusal` |
| `sim/walker.ts` | Shared movement for customers and staff: paths on a floor grid, multi-floor trips via stairs (`walkTo`, `hopStairs`, `stepPath`) |
| `sim/staff.ts` | StaffSystem: applicants, hiring, roles, wages, skills and practice, job choice from diagnostics, till and advice work, proposals (stock, aquascape) with approval, off-duty hours |
| `sim/expansion.ts` | Shop progression: requirement checks, building an expansion (floor, tanks, unlocks), expansion rent |
| `sim/marine.ts` | Marine water: salinity drift, SG display, top-off, salt-mix water changes, salinity damage |
| `sim/retail.ts` | Equipment retail: stock space, buying in, prices, reservations |
| `sim/playtest.ts` | Builds the plain-text playtest report (no network) |
| `data/floors.ts` | Floor registry (`FLOORS`, `getFloorLayout`, `floorOfTank`, `findProp`, `floorRoute`, `stairsArrival`) |
| `data/expansions.ts` | Shop levels 2 to 4: cost, rent, requirements, unlock list, starting tanks |
| `data/staff.ts` | Personalities (trade-offs), roles, names, lines |
| `data/retail.ts` | Equipment and bundles, stock space, what equipment customers come in for |
| `data/glossary.ts` | Help sections and every glossary entry (body, ranges, affected by, affects) |
| `sim/newGame.ts` | Starter shop factory and `SAVE_VERSION` |
| `data/genetics.ts` | Per-species loci (alleles with dominance ranks) and ordered morph rules |
| `render/res.ts` | `RES` (2), logical 480x320 and canvas 960x640 sizes |
| `render/art/fishPainter.ts` | Paints an 11-frame fish sheet (8 swim, 3 yaw/turn) or a portrait from a Phenotype into pixel buffers. Pure (no Phaser) |
| `render/art/fishArt.ts` | Phaser texture cache for fish sheets: phenotype key, LRU eviction, per-frame painting budget |
| `render/art/plantArt.ts` | Plant architectures (rosette, rhizome, ribbon clumps with runners, stems, moss) built from growth stage and drawn per frame as lit polygons |
| `render/art/hardscapeArt.ts` | Hardscape textures painted into pixel buffers |
| `render/art/substrateArt.ts` | Per-tank contoured substrate textures by grain type, and the contour function decor sits on |
| `render/floatingLayer.ts` | Floating plant mats, roots and shade drawn from coverage |
| `render/lighting.ts` | LightMap (depth falloff, floating shade, canopy/wood/cave boxes) and `waterLook` (tannin / green tint, light colour) |
| `render/quality.ts` | Per-browser visual quality (particles, caustics, shadows, plant animation rate, optics pass, detail cap) and `detailScale` |
| `render/fx/waterOptics.ts` | The water optics PostFX pipeline (shader) on the tank camera; `registerWaterOptics` |
| `render/fx/opticsParams.ts` | Pure: optics inputs from tank state mapped through the camera to shader uniforms |
| `render/fx/opticsHost.ts` | Attaches/detaches the pass per tank view, owns the caustic and light map textures |
| `render/fx/causticTexture.ts` | Pure: tileable caustic network traced through a ripple height field |
| `render/art/relief.ts` | Pure: micro-relief relighting and silhouette anti-aliasing for painted textures |
| `render/art/fishBudget.ts` | Pure: fish sheet texel counting and the texel cap |
| `render/scenes/BootScene.ts` | Generates procedural textures |
| `render/scenes/TitleScene.ts` | Demo aquarium behind the title menu |
| `render/scenes/ShopScene.ts` | Overworld: tiles, props, player grid movement, customers, interaction routing |
| `render/scenes/TankScene.ts` | Inspection view host |
| `render/tankRenderer.ts` | Draws a tank in detail; owns `FishAgent`s, pellets, bubbles, overlays |
| `render/fishBehaviour.ts` | Steering behaviours (cruise, school, feed, hide, rest, sift, graze, gulp, chase, court, dead) |
| `render/overworldTank.ts` | Tiny animated tank in the shop view with status icons |
| `render/art/*` | Procedural pixel art: shop tiles and props, characters, fish, decor |
| `ui/ui.ts` | `UIManager` screen stack, `MenuScreen`, `DialogueScreen` (`say`, `ask`, `confirm`), `PromptScreen` (`prompt`) |
| `ui/menu.ts` | Keyboard/gamepad/mouse menu component |
| `ui/hud.ts` | HUD (date, clock, money, stars, goal, interaction prompt) |
| `ui/screens/*` | Title, pause (settings, save slots, export/import), tank menu (livestock, fish detail, breeding, plants, prices), office PC (save hub, orders, stockroom, stats), till/advice flows, tank view overlay, aquascape editor with previews, day report, help, dev panel |
| `ui/screens/diagnostics.ts` | Tank overview block, issue rows and issue detail screens with predicted effects, Tank Status page with habitat numbers |
| `ui/screens/help.ts` | How to Play, Help sections, glossary entries, `helpLink` (mouse) and `helpItem` (keyboard) |
| `ui/screens/staff.ts` | Staff hub, applicants, employee detail, suggestions list and the in-person Approve / Review / Not now prompt |
| `ui/screens/progression.ts`, `retail.ts`, `playtest.ts`, `locks.ts` | Shop Progression, equipment retail, Copy Playtest Report, Idle Mode menu locks |
| `dev/*` | Developer-only code, compiled out of public builds: `devPanel.ts` (Developer Panel), `gallery.ts` (morph gallery), `sandbox.ts` (deterministic Developer Sandbox fixture and presets), `sandboxScreen.ts` (sandbox navigation and tools). Reach it only via `if (__DEV_TOOLS__) import(...)` |
| `ui/screens/gallery.ts` (moved to `dev/gallery.ts`) | Developer morph gallery (`#gallery=<species>`): every morph and single-trait variant by sex and life stage, plus the swim/turn frame strip |
| `audio/sfx.ts` | Synthesised WebAudio sound effects, per-browser mute |
| `ui/touch.ts` | On-screen controls for coarse pointers: multi-touch, pointer capture, contextual A/B/F labels, placed in the areas the layout reserves |
| `ui/viewport.ts`, `ui/layoutManager.ts` | Responsive layout: game rectangle, safe areas, canvas backing size, UI unit, body classes |
| `ui/displayPrefs.ts` | Per-device text size, font, store camera, tap to move |
| `render/view.ts` | Canvas scale, camera fitting helpers, world label transform |
| `render/tapPath.ts` | Tap-to-move path finding |
| `render/quality.ts` | Quality levels, Auto (adaptive, steps down only) |
| `render/stateVisuals.ts` | Pure mapping from tank state to effects (mulm, surface film, pearling, hardscape tint, light ramp) |
| `render/textureCache.ts` | Bounded caches for per-tank generated textures |
| `input/runHint.ts` | "Hold B to run" prompt until the player first runs (per device, localStorage) |
| `render/walkTiming.ts` | Player step and run times |
| `game/GameController.ts` | Game loop timing, input routing, pause rules, saves, scene transitions |

## Floors, staff and Idle Mode

- **Floors.** Every layout lives in `data/floors.ts`. `state.player.floor` picks the floor `ShopScene` renders; changing floor restarts the scene so only the active floor is ever drawn. The simulation keeps a walk grid per floor; customers and staff carry `floor` and move between floors with `sim/walker.ts` (stairs props link floors; `floorRoute` finds the chain through built floors). Off-screen floors keep simulating.
- **Diagnostics are the single source of truth** for "what is wrong with this tank". The tank menu, overworld bubbles (`tankAlert`), the tank view status line and maintenance staff all read `diagnoseTank`. Previews never estimate: they run the real action on a cloned state.
- **Idle Mode** (`state.idle`, runtime only) stops `Simulation.advance` and `skipToNextMorning`, refuses `spend`, `earn` and every business action at the sim level, and UI rows built with `locked()` stay visible with the reason. Renderers keep animating (fish do not eat in Idle Mode). A future "Live Simulation" option would add a separate flag that lets `advance` run while the transaction guards stay on.
- **Staff** are persistent entities in `state.staff`, ticked after customers each sim step. They use diagnostics to choose jobs and the same sim actions as the player. Proposals are stored in `state.proposals`; the `proposal` sim event tells the controller to show the in-person prompt when no blocking screen is open.

## Game loop

Phaser's `STEP` event drives `GameController.step`:

1. Poll gamepads.
2. Update the top UI screen (typewriter text etc.).
3. If in game and not paused, `sim.advance(dt * 2 minutes * speed)`.
4. Update the HUD.
5. Show queued day reports once no blocking screen is open.

Scenes render in their own `update` by reading `controller.state`.

`Simulation.advance` steps at most 1 game minute at a time and never across an hour boundary, so open/close/midnight events fire exactly. Tanks tick every 5 game minutes. Dev fast-forward uses the same path.

## Input routing

`InputManager` turns keys and gamepad buttons into `Action`s. On each press the controller offers it to the top UI screen; if no screen consumes it, it goes to `controller.worldInput` (set by the active scene). Movement uses held state, polled by `ShopScene`. Text inputs swallow keys except Enter and Escape.

Running: `ShopScene` asks `input.runHeld()` (the `run` action or a held `back`) only when it starts a step, and `render/walkTiming.ts` halves the step time. B is never consumed as "run": its press still goes to the top screen first, so in menus and the tank view it is Back, and in the store overworld `back` presses do nothing. `controller.walking` (in game, store has input, nothing blocking) drives the touch labels. `InputManager.clearAll()` runs on blur, pagehide and a hidden tab: it empties keyboard, touch and gamepad holds and emits `cleared`; gamepad buttons still physically down are re-adopted on the next poll without a fresh press. Touch controls (`ui/touch.ts`) track each finger by `pointerId` with pointer capture; the d-pad is one zone whose direction follows the finger; pointerup, pointercancel, lostpointercapture, a window-level pointerup and `cleared` all release.

## Resolution and layout

`ui/layoutManager.ts` lays out the page with the pure `computeLayout` (`ui/viewport.ts`): the game rectangle (`#stage`, canvas plus HTML UI) fills the safe area, minus a band below it (portrait) or columns either side (landscape) for touch controls. There is no fixed 3:2 box and no letterboxing. Phaser runs in `Scale.NONE`; the canvas backing store is the game rectangle times `view.k` (device pixel ratio, capped at 2 and at `MAX_BACKING_PIXELS`), resized on window resize, rotation, visual viewport changes and preference changes. While a text field has focus on a touch device the layout is held so the on-screen keyboard does not shrink the game.

Each scene fits its own camera to the canvas (`render/view.ts`):

- **Store:** authored at 480x320 world pixels (16 px tiles). `shopZoom` aims for 2.25 CSS px per world pixel on touch devices and 2 elsewhere (rounded to whole canvas pixels), follows the player with clamping at the floor edges (`clampCentre`), and shows the whole floor when it already fits (the 960x640 desktop window still sees the whole floor) or in map view (`M`, gamepad left stick click, HUD Map button).
- **Tank view:** the 960x640 tank composition (`RES = 2`) fits the canvas. In portrait it sits under the top bar so the fish card and buttons go below it; it publishes `--tank-top` / `--tank-bottom` for the overlay CSS. On touch devices the tank view is immersive: the layout switches to `minimal` controls (its own on-screen buttons) and the tank gets the whole screen.
- **Title:** the demo tank covers the screen.

## UI

HTML screens sit in `#ui` over the game rectangle. `--px` is the UI unit: the UI is authored in units of a 480x320 screen as `calc(var(--px) * n)`, but the unit is no longer tied to the canvas. `uiUnit` keeps body text at 18 CSS px or more (2 px per unit on phones, growing with large windows as before) times the text-size preference, and `--min-text` (16 px) floors every smaller text style. Body classes from the layout (`has-touch`, `portrait` / `landscape`, `compact`, `font-readable`) switch the responsive rules: on compact screens menus become sheets (bottom sheet in portrait, full-height panel in landscape), the HUD compacts, touch targets are at least 44 x 44. Scroll containers allow vertical panning; the stage itself does not scroll. Blocking screens pause time. World labels (bubbles, name tags) are positioned with `setLabelPos` through the store camera's transform, so they track the camera at any zoom.

Display preferences (text size, pixel or readable font, store camera, tap to move) are per device in localStorage (`ui/displayPrefs.ts`), never in the save. They are in Settings on the title screen, the pause menu and the office PC.

Tap to move (`render/tapPath.ts`): a touch or pen tap on the store walks the player along the shortest 4-way path on the same walk grid as the keyboard (to a prop's interaction tile, facing it). Tapping what you already face uses it. Any held direction, a blocking screen or a blocked step cancels the walk. Mouse clicks do not move the player. Fonts are bundled (`@fontsource/jersey-10` body, `@fontsource/tiny5` logo); there are no runtime network requests.

### Menu and input rules (one system for every menu)

- `InputManager` is created once. Keys map to actions; non-direction keys never auto-repeat; held arrows repeat no faster than `KEY_REPEAT_MIN_MS` (70 ms). Text inputs swallow everything except Enter and Escape.
- `UIManager` is a strict stack. Only the top screen receives actions; screens underneath never react. Closing a screen returns input to the one below with its selection unchanged.
- `Menu` is the only list component. Headers are never selectable. Disabled rows can be highlighted (so their hint explains why) but never run. Refreshing keeps the selected index (clamped). Exactly one row has `.selected`.
- Mouse selection only follows real pointer movement (coordinates compared), so rows re-rendering or scrolling under a resting cursor cannot steal the selection. The list scrolls itself (no `scrollIntoView`), and the hint line has a fixed height so rows never shift when hints change.
- Panel bodies have a capped height and scroll; Q / E (gamepad bumpers) scroll long details such as the fish card.
- Phaser scene event emitters survive stop/start, so scenes add listeners with `once(SHUTDOWN)` and remove WAKE/SLEEP listeners on shutdown.
- Tests: `tests/menu.test.ts` (happy-dom) covers selection, headers, disabled rows, refresh, resting mouse, nested stacks, dialogue choices, key repeat and typing.

## Recipes

**Add a species:** add an entry to `src/data/species.ts` following `SPECIES_SCHEMA.md`. Set `starter: true` to sell it at Riverside, or add it to a supplier's `species`. The renderer draws it from `body` and morph colours. Run `npm test` (the species consistency test checks ranges).

**Add decor:** add to `DECOR` in `src/data/catalog.ts` with an `art` key. For a new art key, add a case in `render/art/decorArt.ts` (`ensureHardscapeTexture` or `buildPlant`).

**Add a UI screen:** prefer `c.ui.menu({ title, items, body })`. For custom input, implement `Screen` (`el`, `blocking`, `handle`). Long flows can be written as async functions with `await c.ui.say(...)` and `await c.ui.ask(...)`.

**Add a player action:** implement it in `sim/` returning `ActionResult { ok, message, minutes }`, then call it through `controller.perform(result)` so time advances and feedback is shown.

**Change GameState:** follow `SAVE_SCHEMA.md` (bump `SAVE_VERSION`, add a migration, add a test).

**Add a floor:** add a `FloorLayout` to `data/floors.ts` (tiles, props, stairs props with `to` pointing at a neighbour floor, and a matching stairs prop on that floor), register it in `FLOORS`, add a theme in `render/art/shopArt.ts` if needed, and an expansion in `data/expansions.ts` that unlocks it. Tank prop ids must be unique across floors. `tests/floors.test.ts` checks stairs are reciprocal and every prop is reachable.

**Add a diagnostic:** add an `add({...})` block in `diagnoseTank` with a stable id, severity, icon, numbers and at least one action (a `fix` from `FIXES` for things that can be done in one step, or a `nav` to a screen). Add a glossary entry and set `help`. Add a test in `tests/diagnostics.test.ts`.

**Add a staff behaviour:** add a task kind in `StaffTask`, a `start...` function that walks there with `walkTo`, and a `work...` function in `tickStaff`. Use existing sim actions so the effect is identical to the player doing it. Never spend money without a proposal.

## Fish rendering architecture

Decision (2026-10-03): **procedural phenotype painting with cached sheets**, rather than layered Phaser sprites or palette swaps.

- Why not layered sprites: a fish would need 6 to 10 sprite objects (body, pattern layers, fins, eye), multiplied by up to 70 fish, each animated in sync; batching and depth sorting get expensive and turns are hard to fake.
- Why not palette swaps: they cannot change silhouette (tail shape, fin length, dorsal, wen, telescope eyes, gravid belly, juvenile proportions), which the genetics need.
- Chosen: `phenotypeOf(fish)` (pure, testable) produces everything visible; `paintFishSheet` composites the layers in software once per distinct look; `fishArt` caches sheets by a quantised key so identical-looking fish share one texture and a growing fish repaints only at a few size steps. One sprite per fish keeps rendering cheap; the painting cost (about 8 to 40 ms per sheet) is spread with a per-frame budget.
- Adding a species needs data only (body shape, caudal, features, morphs, genetics with allele visuals). Adding a new kind of visual trait means one `VisualMod` field, its phenotype rule and its painter layer.

Two simulation levels still apply: the persistent fish, plants and floating cover live in GameState; the tank view only renders the active tank, rebuilding its light map twice a second and painting textures on demand.

## Build targets

- `npm run build`: static multi-file site in `dist/` with PWA manifest and service worker (`public/sw.js`). The base path is relative (`./`) unless `BASE_PATH` is set (the GitHub Pages workflow sets `/<repo>/`). The `tidepool-sw-version` Vite plugin stamps the worker with a unique build id and the list of built files: every deploy installs into a fresh cache named per scope (`tidepool-<scope>-<id>`), precaches the game for offline play and deletes old caches on activate. Pages and unhashed files are network first; hashed `assets/` are cache first. Saves live in IndexedDB and are never touched by updates.
- `npm run build:artifact`: single-file build reshaped for the hosted claude.ai artifact (`dist-artifact/`).
- `npm run build:single`: one self-contained HTML (`dist-single/index.html`) for hosts that want a single file. Service worker registration is skipped in this mode.
- Desktop/Steam/mobile packaging later can wrap `dist/` (Electron, Tauri or Capacitor) without code changes; keep the game free of server dependencies.

## Added in 0.8

| Module | Responsibility |
| --- | --- |
| `src/sim/customer/` | A customer visit: `context` (prices, movement, queue), `browse`, `advice`, `till`. `customers.ts` spawns and updates them and re-exports the rest. |
| `src/sim/proposals.ts` | What staff would buy next, approvals and the restocking allowance. |
| `src/sim/collection.ts`, `lineage.ts`, `visitor.ts`, `comingUp.ts` | Collection rewards, family records, the travelling dealer, and the list of things to look forward to. |
| `src/game/guide.ts` | Where the first-day arrow points. |
| `src/render/shopLife.ts`, `art/shopRoom.ts`, `miniTank.ts` | Shop light, shadows and reactions; room dressing; tanks as seen from the shop floor. |
| `src/render/tankCamera.ts`, `tank/room.ts` | Zoom, pan and follow; the room and cabinet around the tank. |
| `src/render/swim.ts`, `strip.ts`, `gait.ts` | Body bending, the mesh it is drawn with, and how each species carries itself. |
| `src/render/tank/` | Everything drawn in a tank that is not alive: backdrop, scenery layers, plants, surface, equipment, glass. |

The cut-out scenery in `src/render/tank/art/` is generated: `scripts/art/import_sheets.py` prepares the 0.8.1 picture set (thickets, front leaves, floating plants, equipment, cork, moss and sandstone walls, and the second decoration sheets `flora2` and `scape2`), and `scripts/art/make_layers.py` cuts the rest from existing art. Decoration shapes are listed in `cutouts` and `alternatives` in `render/art/aquariumArt.ts`; an alternative can be limited to the settings it suits, so mossy rock never appears in a marine or desert tank.

