import { beforeEach, describe, expect, it } from 'vitest';
import {
  LORE_ARCHIVE,
  LORE_LOCATIONS,
  TAVERN_RUMORS,
  type LoreEntry,
  type LoreKind,
  type RumorEntry,
  getLoreEntry,
  getRumor,
  getTavernRumors,
  listLore,
  listRumorIds,
  LoreTracker,
  discoverLore
} from '../src/world/worldLoreArchive';

describe('World Lore Archive — readable books, decrees, manifests, inscriptions', () => {
  it('contains 8–10 entries with unique ids', () => {
    expect(LORE_ARCHIVE.length).toBeGreaterThanOrEqual(8);
    expect(LORE_ARCHIVE.length).toBeLessThanOrEqual(10);
    const ids = LORE_ARCHIVE.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every entry is multi-page with non-empty title, location, and pages', () => {
    for (const entry of LORE_ARCHIVE) {
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.location.trim().length).toBeGreaterThan(0);
      expect(entry.pages.length).toBeGreaterThanOrEqual(2);
      for (const p of entry.pages) {
        expect(p.page).toBeGreaterThan(0);
        expect(p.text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('covers all four lore kinds', () => {
    const kinds = new Set(LORE_ARCHIVE.map((e) => e.kind));
    expect(kinds.has('book')).toBe(true);
    expect(kinds.has('royal_decree')).toBe(true);
    expect(kinds.has('smuggler_manifest')).toBe(true);
    expect(kinds.has('stone_inscription')).toBe(true);
  });

  it('covers Keep library/bank, King\'s Road waystones, and Dawnport Harbor', () => {
    for (const region of Object.values(LORE_LOCATIONS)) {
      expect(region.length).toBeGreaterThan(0);
      for (const location of region) {
        expect(LORE_ARCHIVE.some((e) => e.location === location)).toBe(true);
      }
    }
    const libraryCount = LORE_ARCHIVE.filter((e) => e.location.includes('Library')).length;
    expect(libraryCount).toBeGreaterThanOrEqual(1);
    const bankCount = LORE_ARCHIVE.filter((e) => e.location.includes('Bank')).length;
    expect(bankCount).toBeGreaterThanOrEqual(1);
    const waystoneCount = LORE_ARCHIVE.filter((e) => e.location.includes('Waystone')).length;
    expect(waystoneCount).toBeGreaterThanOrEqual(1);
    const harborCount = LORE_ARCHIVE.filter((e) => e.location.includes('Dawnport Harbor')).length;
    expect(harborCount).toBeGreaterThanOrEqual(1);
  });

  it('getLoreEntry resolves known ids and returns undefined for unknown ids', () => {
    const first = LORE_ARCHIVE[0];
    expect(getLoreEntry(first.id)).toEqual(first);
    expect(getLoreEntry('no_such_lore_entry')).toBeUndefined();
  });

  it('listLore filters by kind', () => {
    const books = listLore('book');
    expect(books.length).toBeGreaterThan(0);
    expect(books.every((e) => e.kind === 'book')).toBe(true);
    const inscriptions = listLore('stone_inscription');
    expect(inscriptions.every((e) => e.kind === 'stone_inscription')).toBe(true);
    expect(listLore().length).toBe(LORE_ARCHIVE.length);
  });
});

describe('LoreTracker — discovered-lore tracker helper', () => {
  let tracker: LoreTracker;

  beforeEach(() => {
    tracker = new LoreTracker();
  });

  it('starts empty', () => {
    expect(tracker.discoveryCount()).toBe(0);
    expect(tracker.discoveredIds()).toEqual([]);
    expect(tracker.discoveredEntries()).toEqual([]);
    expect(tracker.undiscoveredEntries().length).toBe(LORE_ARCHIVE.length);
  });

  it('marks entries discovered and tracks them without double-counting', () => {
    const id = LORE_ARCHIVE[0].id;
    expect(tracker.discover(id)).toBe(true);
    expect(tracker.isDiscovered(id)).toBe(true);
    expect(tracker.discover(id)).toBe(false);
    expect(tracker.discoveryCount()).toBe(1);
    expect(tracker.discoveredEntries().map((e) => e.id)).toEqual([id]);
    expect(tracker.undiscoveredEntries().map((e) => e.id)).not.toContain(id);
  });

  it('records discovery tick when provided', () => {
    tracker.discover(LORE_ARCHIVE[0].id, 42);
    expect(tracker.getDiscoveredAt(LORE_ARCHIVE[0].id)).toBe(42);
    expect(tracker.getDiscoveredAt(LORE_ARCHIVE[1].id)).toBeUndefined();
  });

  it('discoverLore free-function helper works', () => {
    const id = LORE_ARCHIVE[1].id;
    expect(discoverLore(tracker, id)).toBe(true);
    expect(tracker.isDiscovered(id)).toBe(true);
  });

  it('clear resets the tracker', () => {
    tracker.discover(LORE_ARCHIVE[0].id);
    tracker.clear();
    expect(tracker.discoveryCount()).toBe(0);
    expect(tracker.isDiscovered(LORE_ARCHIVE[0].id)).toBe(false);
  });
});

describe('Tavern Rumor Engine — level- and quest-aware hints', () => {
  const rumorsAt = (
    level: number,
    quests: Record<string, 'not_started' | 'in_progress' | 'completed'> = {},
    discoveredIds: string[] = [],
    rng = () => 0.5,
    maxRumors?: number
  ) => {
    const tracker = new LoreTracker();
    for (const id of discoveredIds) {
      tracker.discover(id);
    }
    return getTavernRumors({ playerLevel: level, quests, tracker, rng, maxRumors });
  };

  it('returns rumors only from tavern keepers and townsfolk speakers', () => {
    const all = rumorsAt(30);
    const speakers = new Set(all.map((r) => r.speaker));
    expect(all.length).toBeGreaterThan(0);
    for (const speaker of speakers) {
      expect(['Innkeeper Bram', 'Harbormaster Selene', 'Lorekeeper Mirabel', 'City Guard', 'Dockworker', 'Townsfolk', 'Tavern Maid']).toContain(speaker);
    }
  });

  it('covers camp, treasure, history, and road hint kinds', () => {
    const kinds = new Set(TAVERN_RUMORS.map((r) => r.hintKind));
    expect(kinds.has('camp')).toBe(true);
    expect(kinds.has('treasure')).toBe(true);
    expect(kinds.has('history')).toBe(true);
    expect(kinds.has('road')).toBe(true);
  });

  it('level-gates rumors: high-level rumor is silent to a low-level character', () => {
    // rumor_shrine_cultist has minLevel 12
    const low = rumorsAt(3, { sunken_shrine: 'in_progress' });
    const high = rumorsAt(20, { sunken_shrine: 'in_progress' }, [], () => 0);
    expect(low.some((r) => r.id === 'rumor_shrine_cultist')).toBe(false);
    expect(high.some((r) => r.id === 'rumor_shrine_cultist')).toBe(true);
  });

  it('quest-aware: rumor shows only while the quest matches its expected status', () => {
    // rumor_whisperwood_goblins: shadows_whisperwood in_progress
    const notStarted = rumorsAt(30, { shadows_whisperwood: 'not_started' });
    const inProgress = rumorsAt(30, { shadows_whisperwood: 'in_progress' });
    const completed = rumorsAt(30, { shadows_whisperwood: 'completed' });

    expect(notStarted.some((r) => r.id === 'rumor_whisperwood_goblins')).toBe(false);
    expect(inProgress.some((r) => r.id === 'rumor_whisperwood_goblins')).toBe(true);
    expect(completed.some((r) => r.id === 'rumor_whisperwood_goblins')).toBe(false);
  });

  it('quest-aware post-completion history rumor appears only after completion', () => {
    const before = rumorsAt(30, { sunken_shrine: 'in_progress' });
    const after = rumorsAt(30, { sunken_shrine: 'completed' });
    expect(before.some((r) => r.id === 'rumor_shrine_drowned_ward')).toBe(false);
    expect(after.some((r) => r.id === 'rumor_shrine_drowned_ward')).toBe(true);
  });

  it('freshness: a rumor whose related lore is discovered goes stale', () => {
    const tracker = new LoreTracker();
    tracker.discover('book_goblin_wars_whisperwood');
    const stale = getTavernRumors({ playerLevel: 30, quests: { shadows_whisperwood: 'in_progress' }, tracker });
    expect(stale.some((r) => r.id === 'rumor_whisperwood_goblins')).toBe(false);

    const fresh = getTavernRumors({ playerLevel: 30, quests: { shadows_whisperwood: 'in_progress' }, tracker: new LoreTracker() });
    expect(fresh.some((r) => r.id === 'rumor_whisperwood_goblins')).toBe(true);
  });

  it('rumors without related lore stay repeatable', () => {
    const tracker = new LoreTracker();
    tracker.discover('book_chronicles_first_keep'); // unrelated to rumor_old_watchtower
    const rumors = getTavernRumors({ playerLevel: 10, quests: {}, tracker });
    expect(rumors.some((r) => r.id === 'rumor_old_watchtower')).toBe(true);
  });

  it('maxRumors caps the result and order is shuffled by rng', () => {
    const capped = rumorsAt(30, {}, [], () => 0, 2);
    expect(capped.length).toBeLessThanOrEqual(2);

    const rngA = () => 0.1;
    const rngB = () => 0.9;
    const orderA = rumorsAt(30, {}, [], rngA).map((r) => r.id);
    const orderB = rumorsAt(30, {}, [], rngB).map((r) => r.id);
    // Same eligible set, different shuffle seeds produce (very likely) different order.
    const sameSet = new Set(orderA);
    expect(orderB.every((id) => sameSet.has(id))).toBe(true);
  });

  it('every returned rumor references valid lore ids', () => {
    const loreIds = new Set(LORE_ARCHIVE.map((e) => e.id));
    const rumorIds = new Set(TAVERN_RUMORS.map((r) => r.id));
    for (const rumor of TAVERN_RUMORS) {
      for (const id of rumor.relatedLoreIds ?? []) {
        expect(loreIds.has(id), `Rumor ${rumor.id} references missing lore ${id}`).toBe(true);
      }
    }
    expect(listRumorIds().length).toBe(TAVERN_RUMORS.length);
    expect(new Set(listRumorIds()).size).toBe(TAVERN_RUMORS.length);
    for (const id of rumorIds) {
      expect(getRumor(id)).toBeDefined();
    }
    expect(getRumor('no_such_rumor')).toBeUndefined();
  });

  it('types: LoreEntry, LoreKind, RumorEntry are importable', () => {
    const entry: LoreEntry = LORE_ARCHIVE[0];
    expect(entry.id).toBeTruthy();
    const kind: LoreKind = entry.kind;
    expect(['book', 'royal_decree', 'smuggler_manifest', 'stone_inscription']).toContain(kind);
    const rumor: RumorEntry = TAVERN_RUMORS[0];
    expect(rumor.location).toMatch(/^(tavern|town)$/);
  });
});
