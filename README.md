# Eldoria: Keep of Oakhaven

A medieval high-fantasy 3D browser and mobile RPG built with TypeScript, Vite, Three.js, and Capacitor.

## Lore & Setting

On the northern border of the realm of **Eldoria** stands the **Keep of Oakhaven** — a weathered stone fortress perched beside the Whisperwood Road. For generations its watch kept the mountain pass open between the river docks, the quarry veins, and the capital roads. Now goblin warbands raid the supply caravans, bandits hold the King's Road, skeletal archers patrol the pines, and ancient wards stir beneath the Sunken Shrine.

Key figures within the courtyard:
- **Elara (Hearthkeeper)** — tends the central courtyard fire and feeds the garrison.
- **Torin (Master Smith)** — works the forge and runs Torin's Armory & Fletching.
- **Captain Aldric (Warden of Oakhaven)** — commands the rampart watch at the keep gate.
- **Veylan (Whisperwood Scout)** — tracks raiders and sells arcane runes, staves, and potions.
- **Lorekeeper Mirabel (Keeper of Seals)** — preserves Eldorian shrine lore in the Keep Library.
- **Merchant Garrick (Quartermaster)** — operates the General & Artisan Supply stall.

## Architecture: Headless Engine vs 3D Shell

All gameplay logic lives in pure TypeScript under `src/engine/` and pure definitions under `src/data/`, with **zero** `three`, DOM, or `localStorage` dependencies. RNG (`rng: () => number`) and persistence (`StorageLike`) are injectable so every rule runs deterministically under Node/Vitest.

- `src/data/` — 171 items (`itemsData.ts`), 12 tiered enemies (`enemiesData.ts`), gathering/artisan/crafting/spell definitions (`skillsData.ts`), 3 Oakhaven shops (`shopsData.ts`), 5 quests and 6 NPC dialogue trees (`questsData.ts`).
- `src/engine/` — XP curve (`xp.ts`), 28-slot inventory (`items.ts`), 8-slot equipment (`equipment.ts`), tick combat & potions (`combat.ts`), gathering (`gathering.ts`), cooking/smithing/crafting (`artisan.ts`), shops & atomic trading (`shop.ts`), branching multi-step quests (`quests.ts`), initial state (`state.ts`), versioned persistence (`persistence.ts`), and `GameEngine` orchestrator (`game.ts`).
- `src/renderer/SceneShell.ts` — Low-poly Three.js Oakhaven Keep courtyard (844/390 default aspect ratio, warm daylight & torch lighting, task-synced station camera and animated knight/enemy proxies) with graceful fallback when WebGL is unavailable.
- `src/platform/orientation.ts` — Capacitor `ScreenOrientation.lock({ orientation: 'landscape' })` on native devices, safe web fallback, and `isPortraitViewport(width, height)`.
- `src/ui/` — Vanilla CSS (`styles.css`) and touch-optimized HUD (`HudController.ts`) calibrated for an `844x390` landscape viewport with a portrait rotate-device overlay.

## Content Scale (Phase 1.5)

- **171 Unique Items** across Bronze (Lv 1), Iron (Lv 10), Steel (Lv 20), Mithril (Lv 30), Adamant (Lv 40), and Rune (Lv 50) tiers, plus silver/gold ores & bars, 2H greatswords, bows (`oak` to `magic_longbow`), leather/hide ranged armor (`leather` to `wyrmhide`), 10 rune types, mystic robes & staves, 8 potions (`attack`, `strength`, `defence`, `ranging`, `magic`, `super_combat`, `healing_draught`, `elder_elixir`), crafting tools (`chisel`, `needle`, `thread`), hides, uncut/cut gems, gem rings, and quest artifacts.
- **12 Tiered Enemies** spanning Combat Levels 3 to 96 across melee, ranged, and magic with **unique drop tables**: Field Rat, Goblin Raider, Dire Wolf, Skeleton Archer, Highway Bandit, Dark Cultist, Mire Serpent, Ironcrag Guard, Frost Wraith, Adamant Golem, Cinder Wyrm, and Elder Runelord.
- **3 Oakhaven Shops** with pure `sellPrice < buyPrice` no-arbitrage pricing and atomic buy/sell transactions: Oakhaven General & Artisan Supply, Torin's Armory & Fletching, and Veylan's Arcane & Alchemical Emporium.

## Skills (12 Total)

### Combat (6)
- **Attack**, **Strength**, **Defence**, **Hitpoints** (starts at Level 10 / 1,154 XP, `maxHp = hitpointsLevel`), **Ranged**, **Magic**.
- Discrete `600ms` tick loop (`TICK_MS = 600`) supporting `tick(n)` and real-time `advanceTime(deltaMs)`.
- OSRS-style exponential XP curve (Levels 1–99, `XP(1)=0`, `XP(2)=83`, `XP(10)=1154`, `XP(99)=13,034,431`).
- Styles: Melee (`accurate`, `aggressive`, `defensive`, `controlled`), Ranged (`ranged_accurate`, `longrange` with arrow compatibility and consumption), Magic (`magic_autocast` with Wind Strike, Water Bolt, Fire Blast, Earth Wave, and Eldorian Surge).
- Food healing (`eatFood`) and potions (`drinkPotion`) each enforce a 3-tick cooldown. Active potion stat boosts (`skillBoosts`) feed directly into `calculateEffectiveLevel` for accuracy/max-hit/defence rolls and decay by 1 toward 0 every 25 ticks. Defeated players respawn safely at Oakhaven Keep at full HP.

### Gathering (3)
- **Woodcutting** — Courtyard Pine (Lv 1), Oak (Lv 15), Willow (Lv 30), Ancient Yew (Lv 45) with axe checks and speed bonuses.
- **Mining** — Copper (Lv 1), Tin (Lv 1), Iron (Lv 15), Silver (Lv 20), Coal (Lv 30), Gold (Lv 40), Mithril (Lv 45), Adamantite (Lv 60), Runite (Lv 75) with pickaxe checks.
- **Fishing** — Shrimp (Lv 1), Trout (Lv 15), Salmon (Lv 25), Lobster (Lv 40) with net/rod/pot checks.

### Artisan (3)
- **Cooking** — Shrimp (+3 HP), Trout (+7 HP), Salmon (+9 HP), Lobster (+12 HP) with level-scaled burn curves reaching 0% at each recipe's stop-burn level.
- **Smithing** — Smelting Bronze, Iron, Silver, Steel, Gold, Mithril, Adamant, and Rune bars and forging weapons, armor, greatswords, and arrowheads across all metal tiers.
- **Crafting** — Arrow fletching (logs → shafts → Bronze..Rune arrows), leather/hide armor (reusable `needle` + `thread`), gem cutting (reusable `chisel`), gem jewelry (`gold_bar` + cut gems), and elemental/Eldorian staves.

## Multi-Step Quests (5 Total)

1. **Hearth of Oakhaven** (Elara) — Gather logs & cooked shrimp, clear Field Rats from the granary.
2. **Blades for the Watch** (Torin) — Smelt Bronze Bars and forge a Bronze Dagger for the militia.
3. **Shadows on the Whisperwood Road** (Captain Aldric & Veylan) — Speak with Veylan, defeat Goblin Raiders, recover the Sealed Dispatch from Skeleton Archers, and return it to Aldric.
4. **The Sunken Shrine of Eldoria** (Lorekeeper Mirabel) — Clear a Dark Cultist, then branch into **Scholar** (Magic Lv 15, cosmic & air rune binding) or **Warden** (defeat Frost Wraith & recover Sunken Shrine Relic) with distinct rewards.
5. **King's Road Contraband** (Merchant Garrick & Captain Aldric) — Drive off Highway Bandits, seize the Corrupted Ledger, and branch into **Law** (deliver to Captain Aldric) or **Broker** (strike a private deal with Garrick) with distinct rewards.

## Orientation Lock & Mobile Config

`capacitor.config.ts` targets:
- `appId`: `com.harper2393.rpggame`
- `appName`: `Eldoria: Realms of Valor`
- `webDir`: `dist`
- `plugins.ScreenOrientation.orientation`: `landscape`

`public/manifest.webmanifest` enforces `"orientation": "landscape"` and `"display": "fullscreen"`, while `index.html` uses `viewport-fit=cover`.

## Persistence

Game state persists under `eldoria_rpg_save_v1` (version `1`) with strict schema validation covering all 12 skills (with backwards-compatible defaulting for `crafting`), `skillBoosts`, HP, 28-slot inventory, 8 equipment slots, quest progress & `branch`, kill counts, combat style/spell, stats (including `totalCrafted`), and save timestamp. Corrupt or incompatible payloads safely fall back to a fresh state.

## Scripts

- `npm run dev` — Start Vite development server
- `npm run build` — Type-check (`tsc --noEmit`) and build production bundle (`vite build`)
- `npm run preview` — Preview production build locally
- `npm test` — Run all Vitest unit and jsdom HUD test suites (`vitest run`)