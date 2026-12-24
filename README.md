# Eldoria: Keep of Oakhaven

A medieval high-fantasy 3D browser and mobile RPG built with TypeScript, Vite, Three.js, and Capacitor.

## Lore & Setting

On the northern border of the realm of **Eldoria** stands the **Keep of Oakhaven** — a weathered stone fortress perched beside the Whisperwood Road. For generations its watch kept the mountain pass open between the river docks, the copper-and-iron quarry, and the capital roads. Now goblin warbands raid the supply caravans, skeletal archers patrol the pines, and the hearth fires burn low.

Key figures within the courtyard:
- **Elara (Hearthkeeper)** — tends the central courtyard fire and feeds the garrison.
- **Torin (Master Smith)** — works the forge and anvil arming the militia.
- **Captain Aldric (Warden of Oakhaven)** — commands the rampart watch at the keep gate.
- **Veylan (Whisperwood Scout)** — tracks goblin raiders and undead pickets beyond the wall.

## Architecture: Headless Engine vs 3D Shell

All gameplay logic lives in pure TypeScript under `src/engine/` and pure definitions under `src/data/`, with **zero** `three` or DOM dependencies. RNG (`rng: () => number`) and persistence (`StorageLike`) are injectable so every rule runs deterministically under Node/Vitest.

- `src/data/` — Item catalog (`itemsData.ts`), enemies (`enemiesData.ts`), gathering/artisan/spell definitions (`skillsData.ts`), quests and NPC dialogue trees (`questsData.ts`).
- `src/engine/` — XP curve (`xp.ts`), 28-slot inventory (`items.ts`), 8-slot equipment (`equipment.ts`), tick combat (`combat.ts`), gathering (`gathering.ts`), artisan crafting (`artisan.ts`), multi-step quests (`quests.ts`), initial state (`state.ts`), versioned persistence (`persistence.ts`), and `GameEngine` orchestrator (`game.ts`).
- `src/renderer/SceneShell.ts` — Low-poly Three.js Oakhaven Keep courtyard (844/390 default aspect ratio, warm daylight & torch lighting, task-synced station camera and animated knight/enemy proxies) with graceful fallback when WebGL is unavailable.
- `src/platform/orientation.ts` — Capacitor `ScreenOrientation.lock({ orientation: 'landscape' })` on native devices, safe web fallback, and `isPortraitViewport(width, height)`.
- `src/ui/` — Vanilla CSS (`styles.css`) and touch-optimized HUD (`HudController.ts`) calibrated for an `844x390` landscape viewport with a portrait rotate-device overlay.

## Skills (11 Total)

### Combat (6)
- **Attack**, **Strength**, **Defence**, **Hitpoints** (starts at Level 10 / 1,154 XP, `maxHp = hitpointsLevel`), **Ranged**, **Magic**.
- Discrete `600ms` tick loop (`TICK_MS = 600`) supporting `tick(n)` and real-time `advanceTime(deltaMs)`.
- OSRS-style exponential XP curve (Levels 1–99, `XP(1)=0`, `XP(2)=83`, `XP(10)=1154`, `XP(99)=13,034,431`).
- Styles: Melee (`accurate`, `aggressive`, `defensive`, `controlled`), Ranged (`ranged_accurate`, `longrange` with arrow compatibility and consumption), Magic (`magic_autocast` with Wind Strike, Water Bolt, Fire Blast and rune consumption).
- Food healing enforces a 3-tick eat cooldown. Defeated players respawn safely at Oakhaven Keep at full HP.

### Gathering (3)
- **Woodcutting** — Courtyard Pine (Lv 1), Oak (Lv 15), Willow (Lv 30), Ancient Yew (Lv 45) with axe checks and speed bonuses.
- **Mining** — Copper (Lv 1), Tin (Lv 1), Iron (Lv 15), Coal (Lv 30), Mithril (Lv 45) with pickaxe checks.
- **Fishing** — Shrimp (Lv 1), Trout (Lv 15), Salmon (Lv 25), Lobster (Lv 40) with net/rod/pot checks.

### Artisan (2)
- **Cooking** — Shrimp (+3 HP), Trout (+7 HP), Salmon (+9 HP), Lobster (+12 HP) with level-scaled burn curves reaching 0% at each recipe's stop-burn level.
- **Smithing** — Smelting Bronze (Lv 1), Iron (Lv 15), Steel (Lv 30), Mithril (Lv 45) bars and forging daggers, swords, shields, helms, platebodies, and arrowheads.

## Multi-Step Quests

1. **Hearth of Oakhaven** (Elara) — Gather logs & cooked shrimp, clear Field Rats from the granary.
2. **Blades for the Watch** (Torin) — Smelt Bronze Bars and forge a Bronze Dagger for the militia.
3. **Shadows on the Whisperwood Road** (Captain Aldric & Veylan) — Speak with Veylan, defeat Goblin Raiders, recover the Sealed Dispatch from Skeleton Archers, and return it to Aldric.

## Orientation Lock & Mobile Config

`capacitor.config.ts` targets:
- `appId`: `com.harper2393.rpggame`
- `appName`: `Eldoria: Realms of Valor`
- `webDir`: `dist`
- `plugins.ScreenOrientation.orientation`: `landscape`

`public/manifest.webmanifest` enforces `"orientation": "landscape"` and `"display": "fullscreen"`, while `index.html` uses `viewport-fit=cover`.

## Persistence

Game state persists under `eldoria_rpg_save_v1` (version `1`) with strict schema validation covering skills, HP, 28-slot inventory, 8 equipment slots, quest progress, kill counts, combat style/spell, stats, and save timestamp. Corrupt or incompatible payloads safely fall back to a fresh state.

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Type-check (`tsc --noEmit`) and build production bundle (`vite build`)
- `npm run preview` — Preview production build locally
- `npm test` — Run all Vitest unit and jsdom HUD test suites (`vitest run`)