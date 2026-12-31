import { describe, expect, it } from 'vitest';
import {
  CHARTER_FARE_MAX,
  CHARTER_FARE_MIN,
  CHARTER_ROUTES,
  DAWNPORT_HARBOR,
  KINGS_ROAD_CROSSROADS,
  OAKHAVEN_KEEP,
  SPELLBOOK_TELEPORTS,
  attemptCharterTravel,
  attemptSpellbookTeleport,
  canAffordCharterTravel,
  canAffordSpellbookTeleport,
  checkCharterTravelAffordability,
  checkCoins,
  checkRunes,
  checkSpellbookTeleportAffordability,
  consumeSpellbookTeleportRunes,
  getCharterRouteBetween,
  getCharterRouteDirection,
  getSafeLanding,
  getSafeLandingForDestination,
  getSafeLandingForRoute,
  getSpellbookTeleport,
  getTravelLocation,
  resolveSafeLanding,
  spendCharterFare
} from '../src/world/travelNetwork';
import { addItem, countItem, createEmptyInventory, removeItem } from '../src/engine/items';
import { createInitialGameState } from '../src/engine/state';
import { xpForLevel } from '../src/engine/xp';
import type { GameState, InventorySlot } from '../src/engine/types';
import { NavGrid } from '../src/world/NavGrid';
import { WorldCollisionSystem } from '../src/renderer/WorldCollision';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createNavGrid(
  minX = -40,
  maxX = 140,
  minZ = -40,
  maxZ = 80
): NavGrid {
  const worldCollision = new WorldCollisionSystem({ minX, maxX, minZ, maxZ });
  const navGrid = new NavGrid({ minX, maxX, minZ, maxZ, worldCollision });
  navGrid.bake();
  return navGrid;
}

function createNavGridWithBox(
  cx: number,
  cz: number,
  halfW: number,
  halfD: number
): NavGrid {
  const worldCollision = new WorldCollisionSystem({ minX: -40, maxX: 140, minZ: -40, maxZ: 80 });
  worldCollision.addBox(cx, cz, halfW, halfD, 'test_blocker');
  const navGrid = new NavGrid({
    minX: -40,
    maxX: 140,
    minZ: -40,
    maxZ: 80,
    worldCollision
  });
  navGrid.bake();
  return navGrid;
}

function createFullyBlockedNavGrid(): NavGrid {
  const worldCollision = new WorldCollisionSystem({ minX: -10, maxX: 10, minZ: -10, maxZ: 10 });
  worldCollision.addBox(0, 0, 20, 20, 'test_wall');
  const navGrid = new NavGrid({ minX: -10, maxX: 10, minZ: -10, maxZ: 10, worldCollision });
  navGrid.bake();
  return navGrid;
}

function spellState(
  teleportId: string,
  magicLevel: number,
  magicXp = xpForLevel(magicLevel)
): GameState {
  const state = createInitialGameState();
  state.inventory = createEmptyInventory();
  state.skills.magic = { level: magicLevel, xp: magicXp };
  const spell = getSpellbookTeleport(teleportId);
  if (!spell) throw new Error(`Unknown test spell: ${teleportId}`);
  for (const requirement of spell.runeCosts) {
    addItem(state.inventory, requirement.itemId, requirement.quantity);
  }
  return state;
}

function coinState(routeId: string, coins: number): GameState {
  const state = createInitialGameState();
  state.inventory = createEmptyInventory();
  addItem(state.inventory, 'coins', coins);
  state.skills.magic = { level: 20, xp: xpForLevel(20) };
  if (!getCharterRouteDirectionSafe(routeId)) throw new Error(`Unknown test route: ${routeId}`);
  return state;
}

function getCharterRouteDirectionSafe(routeId: string): boolean {
  return CHARTER_ROUTES.some((route) => route.id === routeId);
}

function snapshotCounts(
  inventory: readonly (InventorySlot | null)[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const slot of inventory) {
    if (!slot) continue;
    counts[slot.itemId] = (counts[slot.itemId] ?? 0) + slot.quantity;
  }
  return counts;
}

// ---------------------------------------------------------------------------
// Spellbook teleport definitions
// ---------------------------------------------------------------------------

describe('Spellbook teleport definitions', () => {
  it('defines the three OSRS-style spells with exact Magic requirements and rune costs', () => {
    expect(SPELLBOOK_TELEPORTS).toHaveLength(3);

    const oakhaven = getSpellbookTeleport('oakhaven_teleport');
    expect(oakhaven).toBeDefined();
    expect(oakhaven!.name).toBe('Oakhaven Teleport');
    expect(oakhaven!.magicLevelReq).toBe(10);
    expect(oakhaven!.xpReward).toBe(19);
    expect(oakhaven!.runeCosts).toEqual([
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'fire_rune', quantity: 1 }
    ]);
    expect(oakhaven!.destination).toMatchObject({ x: 0, z: 4.4, location: 'Oakhaven Keep' });

    const farmstead = getSpellbookTeleport('farmstead_crossroads_teleport');
    expect(farmstead).toBeDefined();
    expect(farmstead!.name).toBe('Farmstead/Crossroads Teleport');
    expect(farmstead!.magicLevelReq).toBe(15);
    expect(farmstead!.xpReward).toBe(25);
    expect(farmstead!.runeCosts).toEqual([
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 2 },
      { itemId: 'earth_rune', quantity: 1 }
    ]);
    expect(farmstead!.destination).toMatchObject({
      x: KINGS_ROAD_CROSSROADS.x,
      z: KINGS_ROAD_CROSSROADS.z,
      location: "King's Road Crossroads"
    });

    const dawnport = getSpellbookTeleport('dawnport_teleport');
    expect(dawnport).toBeDefined();
    expect(dawnport!.name).toBe('Dawnport Teleport');
    expect(dawnport!.magicLevelReq).toBe(20);
    expect(dawnport!.xpReward).toBe(31);
    expect(dawnport!.runeCosts).toEqual([
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'water_rune', quantity: 1 }
    ]);
    expect(dawnport!.destination).toMatchObject({ x: 102, z: 6, location: 'Dawnport Harbor' });
  });

  it('uses exactly one Law rune and sensible Air quantities per spell', () => {
    for (const spell of SPELLBOOK_TELEPORTS) {
      const law = spell.runeCosts.find((rune) => rune.itemId === 'law_rune');
      expect(law).toEqual({ itemId: 'law_rune', quantity: 1 });
      const air = spell.runeCosts.find((rune) => rune.itemId === 'air_rune');
      expect(air!.quantity).toBe(spell.id === 'farmstead_crossroads_teleport' ? 2 : 3);
    }
  });

  it('returns undefined for unknown spell ids and requires finite arrival coordinates', () => {
    expect(getSpellbookTeleport('not_a_spell')).toBeUndefined();
    for (const spell of SPELLBOOK_TELEPORTS) {
      expect(Number.isFinite(spell.destination.x)).toBe(true);
      expect(Number.isFinite(spell.destination.z)).toBe(true);
      expect(Number.isFinite(spell.magicLevelReq)).toBe(true);
      expect(spell.xpReward).toBeGreaterThan(0);
      expect(spell.xpReward).toBeGreaterThanOrEqual(5.5);
      expect(spell.xpReward).toBeLessThanOrEqual(35);
      expect(spell.runeCosts.length).toBeGreaterThan(0);
      expect(getTravelLocation(spell.destination.id)).toBe(spell.destination);
    }
  });
});

// ---------------------------------------------------------------------------
// Charter route definitions
// ---------------------------------------------------------------------------

describe('Charter route definitions', () => {
  it('defines a ship and carriage network with fares inside the 25-50 gp band', () => {
    expect(CHARTER_ROUTES).toHaveLength(3);

    const oakhavenCrossroads = CHARTER_ROUTES.find(
      (route) => route.id === 'oakhaven_crossroads_carriage'
    );
    expect(oakhavenCrossroads).toMatchObject({
      mode: 'carriage',
      vesselName: "King's Road Carriage",
      fare: 25
    });
    expect(oakhavenCrossroads!.from).toBe(OAKHAVEN_KEEP);
    expect(oakhavenCrossroads!.to).toBe(KINGS_ROAD_CROSSROADS);

    const crossroadsDawnport = CHARTER_ROUTES.find(
      (route) => route.id === 'crossroads_dawnport_carriage'
    );
    expect(crossroadsDawnport).toMatchObject({
      mode: 'carriage',
      vesselName: "King's Road Carriage",
      fare: 40
    });
    expect(crossroadsDawnport!.from).toBe(KINGS_ROAD_CROSSROADS);
    expect(crossroadsDawnport!.to).toBe(DAWNPORT_HARBOR);

    const oakhavenDawnport = CHARTER_ROUTES.find(
      (route) => route.id === 'oakhaven_dawnport_charter'
    );
    expect(oakhavenDawnport).toMatchObject({
      mode: 'ship',
      vesselName: 'Dawnport Charter Ship',
      fare: 50
    });
    expect(oakhavenDawnport!.from).toBe(OAKHAVEN_KEEP);
    expect(oakhavenDawnport!.to).toBe(DAWNPORT_HARBOR);
  });

  it('keeps every fare an integer between 25 and 50 gp and every endpoint valid', () => {
    for (const route of CHARTER_ROUTES) {
      expect(Number.isInteger(route.fare)).toBe(true);
      expect(route.fare).toBeGreaterThanOrEqual(CHARTER_FARE_MIN);
      expect(route.fare).toBeLessThanOrEqual(CHARTER_FARE_MAX);
      expect(getTravelLocation(route.from.id)).toBe(route.from);
      expect(getTravelLocation(route.to.id)).toBe(route.to);
      expect(route.prompt.length).toBeGreaterThan(0);
      expect(route.description.length).toBeGreaterThan(0);
    }
  });

  it('resolves routes in both directions and by location pair', () => {
    const reversed = getCharterRouteDirection('oakhaven_dawnport_charter', 'reverse');
    expect(reversed).toBeDefined();
    expect(reversed!.from).toBe(DAWNPORT_HARBOR);
    expect(reversed!.to).toBe(OAKHAVEN_KEEP);
    expect(reversed!.fare).toBe(50);

    const reverseDefault = getCharterRouteDirection('oakhaven_dawnport_charter');
    expect(reverseDefault!.from).toBe(OAKHAVEN_KEEP);

    const backward = getCharterRouteBetween('dawnport_harbor', 'oakhaven_keep');
    expect(backward).toBeDefined();
    expect(backward!.from).toBe(DAWNPORT_HARBOR);
    expect(backward!.to).toBe(OAKHAVEN_KEEP);
    expect(backward!.fare).toBe(50);

    expect(getCharterRouteBetween('oakhaven_keep', 'dawnport_harbor')!.id).toBe(
      'oakhaven_dawnport_charter'
    );
    expect(getCharterRouteBetween('nowhere', 'oakhaven_keep')).toBeUndefined();
    expect(getCharterRouteDirection('not_a_route')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Affordability checks
// ---------------------------------------------------------------------------

describe('Affordability checks', () => {
  it('checks rune requirements and reports per-rune shortfalls', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'law_rune', 1);
    addItem(inventory, 'air_rune', 2);
    addItem(inventory, 'fire_rune', 1);

    const ok = checkRunes(inventory, [
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'fire_rune', quantity: 1 }
    ]);
    expect(ok.ok).toBe(false);
    expect(ok.missing).toEqual([{ itemId: 'air_rune', quantity: 1 }]);

    addItem(inventory, 'air_rune', 1);
    expect(checkRunes(inventory, [
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'fire_rune', quantity: 1 }
    ]).ok).toBe(true);
  });

  it('checks coin affordability and missing amounts', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'coins', 24);
    expect(checkCoins(inventory, 25)).toEqual({ ok: false, have: 24, missing: 1 });
    expect(checkCoins(inventory, 24)).toEqual({ ok: true, have: 24, missing: 0 });
    expect(checkCoins(inventory, 0)).toEqual({ ok: true, have: 24, missing: 0 });
    expect(checkCoins(inventory, -1).ok).toBe(false);
    expect(checkCoins(inventory, Number.NaN).ok).toBe(false);
  });

  it('validates Magic level and runes for spellbook teleports', () => {
    const ready = spellState('oakhaven_teleport', 10);
    const readyCheck = checkSpellbookTeleportAffordability(ready, 'oakhaven_teleport');
    expect(readyCheck.ok).toBe(true);
    expect(readyCheck.missingRunes).toEqual([]);
    expect(readyCheck.magicLevel).toBe(10);
    expect(readyCheck.magicLevelReq).toBe(10);
    expect(readyCheck.fare).toBe(0);

    const underLevel = spellState('oakhaven_teleport', 9);
    const underLevelCheck = checkSpellbookTeleportAffordability(underLevel, 'oakhaven_teleport');
    expect(underLevelCheck.ok).toBe(false);
    expect(underLevelCheck.magicLevel).toBe(9);
    expect(underLevelCheck.magicLevelReq).toBe(10);

    const missingRunes = spellState('oakhaven_teleport', 20);
    removeItem(missingRunes.inventory, 'air_rune', 1);
    const missingCheck = checkSpellbookTeleportAffordability(missingRunes, 'oakhaven_teleport');
    expect(missingCheck.ok).toBe(false);
    expect(missingCheck.missingRunes).toEqual([{ itemId: 'air_rune', quantity: 1 }]);

    expect(checkSpellbookTeleportAffordability(ready, 'not_a_spell').ok).toBe(false);
  });

  it('validates charter coin fares', () => {
    const affordable = coinState('oakhaven_crossroads_carriage', 25);
    const affordableCheck = checkCharterTravelAffordability(
      affordable,
      'oakhaven_crossroads_carriage'
    );
    expect(affordableCheck.ok).toBe(true);
    expect(affordableCheck.missingCoins).toBe(0);
    expect(affordableCheck.fare).toBe(25);

    const broke = coinState('oakhaven_crossroads_carriage', 24);
    const brokeCheck = checkCharterTravelAffordability(broke, 'oakhaven_crossroads_carriage');
    expect(brokeCheck.ok).toBe(false);
    expect(brokeCheck.missingCoins).toBe(1);
    expect(brokeCheck.fare).toBe(25);

    expect(checkCharterTravelAffordability(affordable, 'not_a_route').ok).toBe(false);
  });

  it('exposes boolean affordability wrappers', () => {
    expect(canAffordSpellbookTeleport(spellState('oakhaven_teleport', 10), 'oakhaven_teleport')).toBe(
      true
    );
    expect(canAffordSpellbookTeleport(spellState('oakhaven_teleport', 9), 'oakhaven_teleport')).toBe(
      false
    );
    expect(canAffordCharterTravel(coinState('oakhaven_crossroads_carriage', 25), 'oakhaven_crossroads_carriage')).toBe(
      true
    );
    expect(canAffordCharterTravel(coinState('oakhaven_crossroads_carriage', 24), 'oakhaven_crossroads_carriage')).toBe(
      false
    );
  });
});

// ---------------------------------------------------------------------------
// Atomic consumption
// ---------------------------------------------------------------------------

describe('Consumption helpers', () => {
  it('consumes exactly the spell rune costs and leaves unrelated items alone', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'law_rune', 3);
    addItem(inventory, 'air_rune', 7);
    addItem(inventory, 'fire_rune', 2);
    addItem(inventory, 'coins', 100);

    expect(consumeSpellbookTeleportRunes(inventory, 'oakhaven_teleport')).toBe(true);
    expect(countItem(inventory, 'law_rune')).toBe(2);
    expect(countItem(inventory, 'air_rune')).toBe(4);
    expect(countItem(inventory, 'fire_rune')).toBe(1);
    expect(countItem(inventory, 'coins')).toBe(100);
  });

  it('consumes nothing when a rune requirement is missing', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'law_rune', 1);
    addItem(inventory, 'air_rune', 2);
    addItem(inventory, 'fire_rune', 1);
    const before = snapshotCounts(inventory);

    expect(consumeSpellbookTeleportRunes(inventory, 'oakhaven_teleport')).toBe(false);
    expect(snapshotCounts(inventory)).toEqual(before);
  });

  it('spends exactly the charter fare and leaves other items alone', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'coins', 100);
    addItem(inventory, 'law_rune', 5);

    expect(spendCharterFare(inventory, 'oakhaven_crossroads_carriage')).toBe(true);
    expect(countItem(inventory, 'coins')).toBe(75);
    expect(countItem(inventory, 'law_rune')).toBe(5);
  });

  it('does not spend a fare when coins are insufficient or the route is unknown', () => {
    const inventory = createEmptyInventory();
    addItem(inventory, 'coins', 24);
    const before = snapshotCounts(inventory);

    expect(spendCharterFare(inventory, 'oakhaven_crossroads_carriage')).toBe(false);
    expect(snapshotCounts(inventory)).toEqual(before);

    expect(spendCharterFare(inventory, 'not_a_route')).toBe(false);
    expect(snapshotCounts(inventory)).toEqual(before);
  });
});

// ---------------------------------------------------------------------------
// Safe NavGrid landings
// ---------------------------------------------------------------------------

describe('Safe NavGrid landings', () => {
  it('returns the exact coordinates when they are walkable', () => {
    const navGrid = createNavGrid();
    const landing = resolveSafeLanding(navGrid, 10, 10);
    expect(landing).toMatchObject({ x: 10, z: 10, safe: true, matchedExact: true, distance: 0 });
    expect(getSafeLanding(navGrid, 10, 10)).toEqual({ x: 10, z: 10 });
  });

  it('snaps around a blocker to the nearest walkable cell centre', () => {
    const navGrid = createNavGridWithBox(0, 4.4, 0.6, 0.6);
    const landing = resolveSafeLanding(navGrid, 0, 4.4);

    expect(landing).not.toBeNull();
    expect(landing!.matchedExact).toBe(false);
    expect(landing!.distance).toBeGreaterThan(0);
    expect(landing!.distance).toBeLessThanOrEqual(3);
    expect(navGrid.isWalkable(landing!.x, landing!.z)).toBe(true);
    expect(getSafeLanding(navGrid, 0, 4.4)).toEqual({ x: landing!.x, z: landing!.z });
    expect(getSafeLandingForDestination(navGrid, OAKHAVEN_KEEP)).toEqual({
      x: landing!.x,
      z: landing!.z
    });
  });

  it('returns null when the destination and search radius contain no walkable cell', () => {
    const navGrid = createFullyBlockedNavGrid();
    expect(resolveSafeLanding(navGrid, 0, 0)).toBeNull();
    expect(getSafeLanding(navGrid, 0, 0)).toBeNull();
    expect(resolveSafeLanding(navGrid, 0, 0, { maxSearchRadius: 20 })).toBeNull();
  });

  it('returns null for non-finite or out-of-bounds requests', () => {
    const navGrid = createNavGrid();
    expect(resolveSafeLanding(navGrid, Number.NaN, 0)).toBeNull();
    expect(resolveSafeLanding(navGrid, 0, Number.POSITIVE_INFINITY)).toBeNull();
    expect(resolveSafeLanding(navGrid, 10000, 10000)).toBeNull();
  });

  it('resolves a safe arrival for every spell destination and charter destination', () => {
    const navGrid = createNavGrid();
    for (const spell of SPELLBOOK_TELEPORTS) {
      const landing = getSafeLandingForDestination(navGrid, spell.destination);
      expect(landing).not.toBeNull();
      expect(navGrid.isWalkable(landing!.x, landing!.z)).toBe(true);
    }
    for (const route of CHARTER_ROUTES) {
      const landing = getSafeLandingForRoute(navGrid, route);
      expect(landing).not.toBeNull();
      expect(navGrid.isWalkable(landing!.x, landing!.z)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Spellbook teleport transactions
// ---------------------------------------------------------------------------

describe('attemptSpellbookTeleport', () => {
  it('casts a spell, consumes runes, grants XP and moves to the safe landing', () => {
    const state = spellState('oakhaven_teleport', 10);
    state.playerX = 12;
    state.playerZ = -7;
    state.location = "King's Road";

    const result = attemptSpellbookTeleport(state, 'oakhaven_teleport', createNavGrid());

    expect(result.ok).toBe(true);
    expect(result.teleport?.id).toBe('oakhaven_teleport');
    expect(result.landing).toEqual({ x: 0, z: 4.4 });
    expect(state.playerX).toBe(0);
    expect(state.playerZ).toBe(4.4);
    expect(state.location).toBe('Oakhaven Keep');
    expect(state.playerRotY).toBe(Math.PI);
    expect(countItem(state.inventory, 'law_rune')).toBe(0);
    expect(countItem(state.inventory, 'air_rune')).toBe(0);
    expect(countItem(state.inventory, 'fire_rune')).toBe(0);
    expect(result.xpGained).toBe(19);
    // 1154 XP (level 10) + 19 stays at level 10 (1173 XP).
    expect(result.leveledUp).toBe(false);
    expect(result.magicLevel).toBe(10);
    expect(state.skills.magic.level).toBe(10);
    expect(state.skills.magic.xp).toBe(1173);
  });

  it('grants XP and levels up Magic when the reward crosses a threshold', () => {
    const state = spellState(
      'farmstead_crossroads_teleport',
      15,
      xpForLevel(16) - 10
    );

    const result = attemptSpellbookTeleport(
      state,
      'farmstead_crossroads_teleport',
      createNavGrid()
    );

    expect(result.ok).toBe(true);
    expect(result.leveledUp).toBe(true);
    expect(result.xpGained).toBe(25);
    expect(state.skills.magic.level).toBe(16);
    expect(state.skills.magic.xp).toBeGreaterThanOrEqual(xpForLevel(16));
    expect(state.playerX).toBe(KINGS_ROAD_CROSSROADS.x);
    expect(state.playerZ).toBe(KINGS_ROAD_CROSSROADS.z);
  });

  it('rejects an under-qualified caster without consuming runes or moving', () => {
    const state = spellState('oakhaven_teleport', 9);
    state.playerX = 12;
    state.playerZ = -7;
    state.location = "King's Road";
    const before = snapshotCounts(state.inventory);

    const result = attemptSpellbookTeleport(state, 'oakhaven_teleport', createNavGrid());

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Magic level 10');
    expect(result.xpGained).toBe(0);
    expect(result.leveledUp).toBe(false);
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
    expect(state.location).toBe("King's Road");
  });

  it('rejects missing runes without partial consumption or movement', () => {
    const state = spellState('oakhaven_teleport', 20);
    removeItem(state.inventory, 'air_rune', 1);
    state.playerX = 12;
    state.playerZ = -7;
    const before = snapshotCounts(state.inventory);

    const result = attemptSpellbookTeleport(state, 'oakhaven_teleport', createNavGrid());

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('lack the runes');
    expect(result.reason).toContain('Air Rune');
    expect(result.xpGained).toBe(0);
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });

  it('fails without consuming anything when the destination has no safe landing', () => {
    const state = spellState('oakhaven_teleport', 20);
    state.playerX = 12;
    state.playerZ = -7;
    const before = snapshotCounts(state.inventory);

    const result = attemptSpellbookTeleport(
      state,
      'oakhaven_teleport',
      createFullyBlockedNavGrid()
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('no safe landing');
    expect(result.xpGained).toBe(0);
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });

  it('fails for unknown spells without side effects', () => {
    const state = spellState('oakhaven_teleport', 20);
    state.playerX = 12;
    state.playerZ = -7;
    const before = snapshotCounts(state.inventory);

    const result = attemptSpellbookTeleport(state, 'not_a_spell', createNavGrid());

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Unknown teleport spell');
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });

  it('uses the authored destination when no NavGrid is supplied', () => {
    const state = spellState('dawnport_teleport', 20);
    const result = attemptSpellbookTeleport(state, 'dawnport_teleport');

    expect(result.ok).toBe(true);
    expect(result.landing).toEqual({ x: DAWNPORT_HARBOR.x, z: DAWNPORT_HARBOR.z });
    expect(state.playerX).toBe(DAWNPORT_HARBOR.x);
    expect(state.playerZ).toBe(DAWNPORT_HARBOR.z);
    expect(state.location).toBe('Dawnport Harbor');
    expect(countItem(state.inventory, 'water_rune')).toBe(0);
  });

  it('casts every spell at its minimum Magic level into a walkable landing', () => {
    const navGrid = createNavGrid();
    for (const spell of SPELLBOOK_TELEPORTS) {
      const state = spellState(spell.id, spell.magicLevelReq);
      const result = attemptSpellbookTeleport(state, spell.id, navGrid);
      expect(result.ok).toBe(true);
      expect(result.landing).toEqual({ x: spell.destination.x, z: spell.destination.z });
      expect(navGrid.isWalkable(result.landing!.x, result.landing!.z)).toBe(true);
    }
  });

  it('uses the nearest walkable landing when the exact arrival point is blocked', () => {
    const state = spellState('oakhaven_teleport', 20);
    const navGrid = createNavGridWithBox(0, 4.4, 0.6, 0.6);

    const result = attemptSpellbookTeleport(state, 'oakhaven_teleport', navGrid);

    expect(result.ok).toBe(true);
    expect(result.landing).toBeDefined();
    expect(result.landing).not.toEqual({ x: 0, z: 4.4 });
    expect(navGrid.isWalkable(result.landing!.x, result.landing!.z)).toBe(true);
    expect(Math.hypot(result.landing!.x, result.landing!.z - 4.4)).toBeLessThanOrEqual(3);
    expect(state.playerX).toBe(result.landing!.x);
    expect(state.playerZ).toBe(result.landing!.z);
    expect(countItem(state.inventory, 'air_rune')).toBe(0);
  });

  it('fails when the NavGrid does not cover the destination', () => {
    const state = spellState('dawnport_teleport', 20);
    state.playerX = 12;
    state.playerZ = -7;
    const smallGrid = createNavGrid(-5, 5, -5, 5);

    const result = attemptSpellbookTeleport(state, 'dawnport_teleport', smallGrid);

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('no safe landing');
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });
});

// ---------------------------------------------------------------------------
// Charter travel transactions
// ---------------------------------------------------------------------------

describe('attemptCharterTravel', () => {
  it('charges the fare and moves to the route destination', () => {
    const state = coinState('oakhaven_crossroads_carriage', 25);
    state.playerX = 0;
    state.playerZ = 4.4;
    state.location = 'Oakhaven Keep';

    const result = attemptCharterTravel(
      state,
      'oakhaven_crossroads_carriage',
      createNavGrid()
    );

    expect(result.ok).toBe(true);
    expect(result.route?.id).toBe('oakhaven_crossroads_carriage');
    expect(result.farePaid).toBe(25);
    expect(result.landing).toEqual({ x: KINGS_ROAD_CROSSROADS.x, z: KINGS_ROAD_CROSSROADS.z });
    expect(countItem(state.inventory, 'coins')).toBe(0);
    expect(state.playerX).toBe(KINGS_ROAD_CROSSROADS.x);
    expect(state.playerZ).toBe(KINGS_ROAD_CROSSROADS.z);
    expect(state.location).toBe("King's Road Crossroads");
  });

  it('rejects an insufficient fare without spending coins or moving', () => {
    const state = coinState('crossroads_dawnport_carriage', 39);
    state.playerX = 12;
    state.playerZ = -7;
    state.location = "King's Road Crossroads";
    const before = snapshotCounts(state.inventory);

    const result = attemptCharterTravel(
      state,
      'crossroads_dawnport_carriage',
      createNavGrid()
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('1 gp');
    expect(result.farePaid).toBe(0);
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(countItem(state.inventory, 'coins')).toBe(39);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
    expect(state.location).toBe("King's Road Crossroads");
  });

  it('supports reverse charter direction with the same fare', () => {
    const state = coinState('oakhaven_dawnport_charter', 50);
    const result = attemptCharterTravel(
      state,
      'oakhaven_dawnport_charter',
      createNavGrid(),
      'reverse'
    );

    expect(result.ok).toBe(true);
    expect(result.route?.from).toBe(DAWNPORT_HARBOR);
    expect(result.route?.to).toBe(OAKHAVEN_KEEP);
    expect(result.farePaid).toBe(50);
    expect(countItem(state.inventory, 'coins')).toBe(0);
    expect(state.playerX).toBe(OAKHAVEN_KEEP.x);
    expect(state.playerZ).toBe(OAKHAVEN_KEEP.z);
    expect(state.location).toBe('Oakhaven Keep');
  });

  it('does not spend coins or move when the destination has no safe landing', () => {
    const state = coinState('oakhaven_crossroads_carriage', 100);
    state.playerX = 12;
    state.playerZ = -7;
    const before = snapshotCounts(state.inventory);

    const result = attemptCharterTravel(
      state,
      'oakhaven_crossroads_carriage',
      createFullyBlockedNavGrid()
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('no safe arrival');
    expect(result.farePaid).toBe(0);
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });

  it('fails for unknown routes without side effects', () => {
    const state = coinState('oakhaven_crossroads_carriage', 100);
    state.playerX = 12;
    state.playerZ = -7;
    const before = snapshotCounts(state.inventory);

    const result = attemptCharterTravel(state, 'not_a_route', createNavGrid());

    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Unknown charter route');
    expect(snapshotCounts(state.inventory)).toEqual(before);
    expect(state.playerX).toBe(12);
    expect(state.playerZ).toBe(-7);
  });

  it('uses the authored destination when no NavGrid is supplied', () => {
    const state = coinState('crossroads_dawnport_carriage', 40);
    const result = attemptCharterTravel(state, 'crossroads_dawnport_carriage');

    expect(result.ok).toBe(true);
    expect(result.landing).toEqual({ x: DAWNPORT_HARBOR.x, z: DAWNPORT_HARBOR.z });
    expect(state.playerX).toBe(DAWNPORT_HARBOR.x);
    expect(state.playerZ).toBe(DAWNPORT_HARBOR.z);
    expect(state.location).toBe('Dawnport Harbor');
    expect(countItem(state.inventory, 'coins')).toBe(0);
  });
});