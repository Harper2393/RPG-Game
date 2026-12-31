import type { QuestStatus } from '../engine/types';

/* ------------------------------------------------------------------------
 * World Lore & Tavern Rumors — Eldoria: Keep of Oakhaven
 *
 * A standalone, UI/engine-agnostic module. It knows nothing of SceneShell,
 * MusicPlayer, or the game loop: it holds readable lore (books, royal
 * decrees, smuggler manifests, weathered stone inscriptions) placed across
 * Oakhaven Keep's library/bank, the King's Road waystones, and Dawnport
 * Harbor, plus a level- and quest-aware tavern rumor engine and a
 * discovered-lore tracker. Any UI system can consume it.
 * ---------------------------------------------------------------------- */

export type LoreKind = 'book' | 'royal_decree' | 'smuggler_manifest' | 'stone_inscription';

export interface LorePage {
  page: number;
  text: string;
}

export interface LoreEntry {
  id: string;
  title: string;
  kind: LoreKind;
  location: string; // Human-readable place the item can be found (library shelf, notice board, waystone, crate, flotsam…)
  pages: readonly LorePage[];
}

export interface HintKindMap {
  camp: 'Nearby camp / enemy encampment';
  treasure: 'Hidden treasure / concealed cache';
  history: 'Regional history and legends';
  road: 'Road and travel hazards';
}

export type HintKind = keyof HintKindMap;

export interface RumorEntry {
  id: string;
  speaker: string; // Who tells it: tavern keeper, guard, dockworker, townsfolk…
  location: 'tavern' | 'town';
  hintKind: HintKind;
  text: string;
  /** Only characters at or above this level hear the rumor. */
  minLevel?: number;
  /** If set, the rumor is only active while the quest has this status. Missing quests count as 'not_started'. */
  questId?: string;
  questStatus?: QuestStatus;
  /** Lore entries this rumor points at. Once all are discovered, the rumor goes stale (unless repeatable). */
  relatedLoreIds?: readonly string[];
  /** Stays in rotation even after its related lore is discovered. Default false. */
  repeatable?: boolean;
}

export interface RumorContext {
  playerLevel: number;
  /** Quest id -> current status. */
  quests: Record<string, QuestStatus>;
  tracker: LoreTracker;
  /** PRNG returning [0, 1). Defaults to Math.random when omitted. */
  rng?: () => number;
  /** Maximum rumors to return, in shuffled order. Default: all eligible. */
  maxRumors?: number;
}

/* ------------------------------------------------------------------
 * Readable lore: books, decrees, manifests, inscriptions
 * ---------------------------------------------------------------- */

const page = (n: number, text: string): LorePage => ({ page: n, text });

export const LORE_ARCHIVE: readonly LoreEntry[] = [
  // ------------------------------------------------------------ Keep Library
  {
    id: 'book_chronicles_first_keep',
    title: 'Chronicles of the First Keep',
    kind: 'book',
    location: 'Oakhaven Keep Library — West Shelf',
    pages: [
      page(1, "In the Year of the Ashened Crown, King Edric the Steady rode north from Eldoria's capital to raise a bulwark against the wilds beyond Silverbrook. Where his standard first touched stone, Oakhaven Keep was founded upon an ancient oak's stump, and the oak's heartwood still props the great hall's east beam."),
      page(2, 'The First Keep was little more than a wooden palisade and a watchtower of river stone, garrisoned by twenty men-at-arms and a steward with more ledgers than loyalty. Raiders from the Whisperwood burned it twice before the curtain walls were raised in 892.'),
      page(3, 'Today the keep stands as it has for three centuries: stone upon stone, the King\'s Road running south to Dawnport Harbor, and the watch never sleeping. May its towers outlast the stars.')
    ]
  },
  {
    id: 'book_star_charts_vol_iii',
    title: "Mirabel's Star Charts — Volume III",
    kind: 'book',
    location: 'Oakhaven Keep Library — Lorekeeper\'s Desk',
    pages: [
      page(1, 'The drowned ward beneath the Sunken Shrine wakes on the winter solstice, when the moon of Eldoria sits blind behind cloud. The old rites bind it with air and cosmic runes, or steel it shut with the relic of the Frost Wraith.'),
      page(2, 'Chart: the Sister Stars stand sentinel over the shrine\'s steps. When the northern star bleeds red at dawn, the cultist\'s guard is strongest. Do not descend before the third bell.'),
      page(3, '— Lorekeeper Mirabel. The ward holds. For now.')
    ]
  },
  {
    id: 'book_goblin_wars_whisperwood',
    title: 'The Goblin Wars of Whisperwood',
    kind: 'book',
    location: 'Oakhaven Keep Library — Lower Stacks',
    pages: [
      page(1, 'In the goblin wars, Whisperwood\'s raiders held the bend beyond the timber gate for seven winters. The timber bridge burned, the courier never rode, and the Sealed Dispatch was carried off by Skeleton Archers who nest in the pines.'),
      page(2, 'Scout Veylan tracked the warband\'s bootprints to the crossroads, where the goblins split: one pack to the shrine, one pack to the old watchtower ruins. The road has been restless ever since.'),
      page(3, "Captain Aldric's watch cleared the road in 1029, but the goblins return with every thaw. Keep your voice low beyond the gate; arrows fly far when the mist settles.")
    ]
  },
  // ------------------------------------------------------------- Keep Bank
  {
    id: 'decree_kings_road_edict',
    title: "Royal Decree: The King's Road Edict",
    kind: 'royal_decree',
    location: 'Oakhaven Keep Bank — Notice Board',
    pages: [
      page(1, "BY THE KING'S HAND AND SEAL: Let it be known to all merchants, caravans, and wayfarers that the King's Road from Oakhaven Keep to Dawnport Harbor is henceforth under royal protection. Toll shall be levied only at the King's Waystones, and no independent company may exact coin from travelers under pain of irons."),
      page(2, 'Issued at the Keep Bank on the 14th of Harvest, 1031, by writ of Captain Aldric, Warden of Oakhaven, and countersigned by the Royal Seal. Any ledger, manifest, or letter found bearing false weights shall be surrendered to the Bank.')
    ]
  },
  // -------------------------------------------------------- King's Road waystones
  {
    id: 'inscription_wayfarers_lament',
    title: "The Wayfarer's Lament",
    kind: 'stone_inscription',
    location: "King's Road Waystone — Silverbrook Ford",
    pages: [
      page(1, '(Carved on the road face:) Rest here, traveler, where Silverbrook kneels to the King\'s Road. The water is cold, the ford is deep after rain, and the old watchtower fell to goblin fire in the Year of the Ashened Crown.'),
      page(2, '(Carved on the river face:) Three stones east lies the hollow tree. None who camp beside it after dark wake with their boots still laced.')
    ]
  },
  {
    id: 'inscription_silverbrook_crossing',
    title: 'Waystone Inscription: The Silverbrook Crossing',
    kind: 'stone_inscription',
    location: "King's Road Waystone — Old King's Kneeling",
    pages: [
      page(1, 'Here the King\'s Road kneels to the Silverbrook — low water, old stones, the mossy wayfarer ruin beside the ford. The Sealed Reliquary rests here, ward-bound and waiting.'),
      page(2, 'The door answers only to the old passphrase, spoken in order, with a steel bar laid on the altar. Iron before oak, seal before storm.')
    ]
  },
  // --------------------------------------------------------- Dawnport Harbor
  {
    id: 'manifest_dusk_gull',
    title: "Smuggler's Manifest: The Dusk Gull",
    kind: 'smuggler_manifest',
    location: 'Dawnport Harbor — Locked Warehouse Crate',
    pages: [
      page(1, 'Manifest of the Dusk Gull, out of Dawnport Harbor, bound for the eastern coves. Cargo not entered in the Harbormaster\'s books: black-iron ingots (6), dried nightshade (2 stones), and sealed crates marked with the raven crest — not royal mail.'),
      page(2, 'Landing: the slack tide below the east pier, after the beacon\'s third chime. Watcher: the dockworker with the mended coat. Payment: half in crowns on delivery, half upon the crate\'s return to the hollow tree past Silverbrook Ford.'),
      page(3, 'If this sheet is found on me, burn it and feed the ashes to the harbor gulls. — Capt. Rourke')
    ]
  },
  {
    id: 'manifest_smugglers_confession',
    title: "A Smuggler's Confession",
    kind: 'smuggler_manifest',
    location: 'Dawnport Harbor — Flotsam beside East Pier',
    pages: [
      page(1, 'We ran the Dusk Gull\'s contraband through the east pier\'s shadow after the beacon went dark. The harbor crates hold more than grain: wine from the eastern coves, black iron, and a locked sea-chest I never opened.'),
      page(2, 'The chest stays buried beneath the flotsam beside the pier\'s south rail, weighted with a fisherman\'s sinker. If the watch finds this, I was never here. — \'Salts\'')
    ]
  },
  {
    id: 'book_harbor_tide_ledger',
    title: 'Harbor Tide Ledger, 1032',
    kind: 'book',
    location: 'Dawnport Harbor — Harbormaster\'s Office',
    pages: [
      page(1, 'Tide log for the Year 1032: The east beacon burned bright until the Month of the Frost Moon, when smugglers cut the wick and stole the beacon oil. Two coast smugglers were taken beneath the pier; their ship, the Dusk Gull, ran aground in the fog.'),
      page(2, 'Balances: harbor dues paid by the galleys of Selene\'s Line. The Gilded Anchor owes three cords of oak for beacon timber. Outstanding: the watcher\'s lantern, last seen burning blue.')
    ]
  },
  {
    id: 'decree_harbor_beacon_act',
    title: 'Royal Decree: The Harbor Beacon Act',
    kind: 'royal_decree',
    location: 'Dawnport Harbor — Dockmaster\'s Post',
    pages: [
      page(1, "BY ROYAL DECREE: The Dawnport Beacon shall burn every night from dusk to dawn, tended by the Harbormaster's crew. Timber and provisions for the beacon crew are to be delivered to Innkeeper Bram at The Gilded Anchor, just off the fountain plaza."),
      page(2, 'Any smuggler caught hauling goods beneath the beacon\'s light shall be irons-deep in the hold until trial. Issued by Harbormaster Selene, Dawnport Harbor, under the King\'s Seal.')
    ]
  }
] as const;

/** Every place name appearing in LORE_ARCHIVE, grouped by region. */
export const LORE_LOCATIONS = {
  keepLibrary: ['Oakhaven Keep Library — West Shelf', 'Oakhaven Keep Library — Lorekeeper\'s Desk', 'Oakhaven Keep Library — Lower Stacks'],
  keepBank: ['Oakhaven Keep Bank — Notice Board'],
  kingsRoad: ["King's Road Waystone — Silverbrook Ford", "King's Road Waystone — Old King's Kneeling"],
  dawnportHarbor: [
    'Dawnport Harbor — Locked Warehouse Crate',
    'Dawnport Harbor — Flotsam beside East Pier',
    'Dawnport Harbor — Harbormaster\'s Office',
    'Dawnport Harbor — Dockmaster\'s Post'
  ]
} as const;

/** Look up a readable lore entry by id. */
export function getLoreEntry(id: string): LoreEntry | undefined {
  return LORE_ARCHIVE.find((entry) => entry.id === id);
}

/** List all lore entries, optionally filtered by kind. */
export function listLore(kind?: LoreKind): readonly LoreEntry[] {
  if (kind) {
    return LORE_ARCHIVE.filter((entry) => entry.kind === kind);
  }
  return LORE_ARCHIVE;
}

/* ------------------------------------------------------------------
 * Discovered-lore tracker helper
 * ---------------------------------------------------------------- */

export class LoreTracker {
  private readonly discovered = new Set<string>();
  private readonly discoveredAt = new Map<string, number>();

  /** Mark a lore entry as discovered. Returns true if this was a first discovery. */
  discover(id: string, tick?: number): boolean {
    if (this.discovered.has(id)) {
      return false;
    }
    this.discovered.add(id);
    if (tick !== undefined) {
      this.discoveredAt.set(id, tick);
    }
    return true;
  }

  /** Whether the entry has been discovered. */
  isDiscovered(id: string): boolean {
    return this.discovered.has(id);
  }

  /** Tick at which the entry was discovered, if recorded. */
  getDiscoveredAt(id: string): number | undefined {
    return this.discoveredAt.get(id);
  }

  /** All discovered entry ids. */
  discoveredIds(): readonly string[] {
    return [...this.discovered];
  }

  /** Number of distinct discoveries. */
  discoveryCount(): number {
    return this.discovered.size;
  }

  /** Archive entries discovered so far. */
  discoveredEntries(): readonly LoreEntry[] {
    return LORE_ARCHIVE.filter((entry) => this.discovered.has(entry.id));
  }

  /** Archive entries not yet discovered. */
  undiscoveredEntries(): readonly LoreEntry[] {
    return LORE_ARCHIVE.filter((entry) => !this.discovered.has(entry.id));
  }

  /** Reset the tracker (e.g. for a new playthrough). */
  clear(): void {
    this.discovered.clear();
    this.discoveredAt.clear();
  }
}

/** Free-function helper: mark lore as discovered on a tracker. */
export function discoverLore(tracker: LoreTracker, id: string, tick?: number): boolean {
  return tracker.discover(id, tick);
}

/* ------------------------------------------------------------------
 * Tavern rumor engine — level- and quest-aware hints
 * ---------------------------------------------------------------- */

// Rumor table: tavern keepers (Bram, Selene) and townsfolk (guards,
// dockworkers, merchants, maids). Each rumor is active only while its
// level and quest conditions hold, and goes stale once the lore it
// points at has been discovered — so talking to locals always surfaces
// fresh, contextual hints about camps, treasure, and history.
export const TAVERN_RUMORS: readonly RumorEntry[] = [
  {
    id: 'rumor_whisperwood_goblins',
    speaker: 'City Guard',
    location: 'town',
    hintKind: 'camp',
    minLevel: 8,
    questId: 'shadows_whisperwood',
    questStatus: 'in_progress',
    relatedLoreIds: ['book_goblin_wars_whisperwood'],
    text: "Goblin raiders hold the bend beyond the timber gate on the Whisperwood Road. I'd not travel it after dark without a blade at your hip — and Scout Veylan wants the road cleared."
  },
  {
    id: 'rumor_reliquary_river',
    speaker: 'Innkeeper Bram',
    location: 'tavern',
    hintKind: 'treasure',
    questId: 'the_sealed_reliquary',
    questStatus: 'in_progress',
    relatedLoreIds: ['inscription_silverbrook_crossing', 'decree_kings_road_edict'],
    text: "The Sealed Reliquary rests where the King's Road kneels to the Silverbrook, beside the mossy wayfarer ruin. My ledger recalls the old passphrase: iron before oak, seal before storm. Bring a steel bar when you go."
  },
  {
    id: 'rumor_shrine_cultist',
    speaker: 'Lorekeeper Mirabel',
    location: 'town',
    hintKind: 'camp',
    minLevel: 12,
    questId: 'sunken_shrine',
    questStatus: 'in_progress',
    relatedLoreIds: ['book_star_charts_vol_iii'],
    text: 'A dark cultist guards the flooded doorway of the Sunken Shrine. The northern star bleeds red at dawn — that is when the ward is weakest, and when the guard is strongest.'
  },
  {
    id: 'rumor_shrine_drowned_ward',
    speaker: 'Lorekeeper Mirabel',
    location: 'town',
    hintKind: 'history',
    questId: 'sunken_shrine',
    questStatus: 'completed',
    text: 'The Sunken Shrine\'s ward was bound in my time. The Frost Wraith sleeps beneath the flooded steps, and the relic sits quiet on my desk. Old business, finally laid to rest.'
  },
  {
    id: 'rumor_coast_smugglers',
    speaker: 'Dockworker',
    location: 'town',
    hintKind: 'camp',
    questId: 'dawnport_beacon',
    questStatus: 'in_progress',
    text: 'Coast smugglers haunt the eastern road beneath the dark beacon, cutting supply wagons before they reach the Gilded Anchor. Harbormaster Selene wants them cleared before the tide turns.'
  },
  {
    id: 'rumor_beacon_dark',
    speaker: 'Harbormaster Selene',
    location: 'tavern',
    hintKind: 'camp',
    questId: 'dawnport_beacon',
    questStatus: 'not_started',
    text: 'Our harbor beacon has gone dark since the smugglers moved onto the eastern road. Find Innkeeper Bram at The Gilded Anchor with oak logs and cooked chicken for the crew, then help me relight it.'
  },
  {
    id: 'rumor_kings_road_bandits',
    speaker: 'Townsfolk',
    location: 'town',
    hintKind: 'road',
    questId: 'kings_road_contraband',
    questStatus: 'in_progress',
    text: 'Highway bandits are taxing wagons along the King\'s Road again, and Merchant Garrick\'s ledger was taken in the last ambush. Captain Aldric wants the Corrupted Ledger back — for the Watch, or for Garrick\'s vault.'
  },
  {
    id: 'rumor_granary_rats',
    speaker: 'Townsfolk',
    location: 'town',
    hintKind: 'camp',
    minLevel: 3,
    questId: 'hearth_of_oakhaven',
    questStatus: 'in_progress',
    text: 'Something gnaws at the granary cellar beneath the keep — field rats by the dozen, and the Hearthkeeper\'s kettle still needs kindling and shrimp before the watch can eat.'
  },
  {
    id: 'rumor_smuggler_cache',
    speaker: 'Tavern Maid',
    location: 'tavern',
    hintKind: 'treasure',
    minLevel: 10,
    relatedLoreIds: ['manifest_dusk_gull', 'manifest_smugglers_confession'],
    text: 'The Dusk Gull\'s contraband still lies beneath the Dawnport Harbor pier — black iron, nightshade, and a locked sea-chest weighted with a sinker, hidden in the flotsam beside the south rail. No one honest has claimed it.'
  },
  {
    id: 'rumor_old_watchtower',
    speaker: 'Townsfolk',
    location: 'town',
    hintKind: 'history',
    minLevel: 5,
    text: 'The old watchtower atop the keep walls fell to goblin fire centuries ago, and its stones still overlook the Whisperwood Road. Shepherds say lights flicker there on moonless nights.'
  }
] as const;

/** Validate a rumor against level, quest state, and discovered-lore freshness. */
function rumorIsActive(rumor: RumorEntry, ctx: RumorContext): boolean {
  if (rumor.minLevel !== undefined && ctx.playerLevel < rumor.minLevel) {
    return false;
  }
  if (rumor.questId !== undefined) {
    const status = ctx.quests[rumor.questId] ?? 'not_started';
    if (status !== rumor.questStatus) {
      return false;
    }
  }
  if (!rumor.repeatable && rumor.relatedLoreIds?.length) {
    const allKnown = rumor.relatedLoreIds.every((id) => ctx.tracker.isDiscovered(id));
    if (allKnown) {
      return false;
    }
  }
  return true;
}

/** Shuffle in place with the provided PRNG (Fisher-Yates). */
function shuffleRumors<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Return the tavern rumors a local should share right now: eligible by the
 * character's level and active quests, shuffled, and trimmed to maxRumors.
 * Rumors whose related lore is already discovered go stale, so repeat
 * conversations surface fresh hints until the local lore is exhausted.
 */
export function getTavernRumors(ctx: RumorContext): readonly RumorEntry[] {
  const rng = ctx.rng ?? Math.random;
  const eligible = TAVERN_RUMORS.filter((rumor) => rumorIsActive(rumor, ctx));
  const shuffled = shuffleRumors(eligible, rng);
  if (ctx.maxRumors !== undefined) {
    return shuffled.slice(0, Math.max(0, ctx.maxRumors));
  }
  return shuffled;
}

/** All rumor ids in the table, for UI option lists or introspection. */
export function listRumorIds(): readonly string[] {
  return TAVERN_RUMORS.map((rumor) => rumor.id);
}

/** Look up a rumor entry by id. */
export function getRumor(id: string): RumorEntry | undefined {
  return TAVERN_RUMORS.find((rumor) => rumor.id === id);
}
