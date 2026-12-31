/**
 * Eldoria travel network.
 *
 * Two independent travel systems:
 *
 * 1. Spellbook teleports (OSRS-style): unlocked by Magic level and paid for
 *    with Law/Air/Water/Fire/Earth runes. Each spell defines a safe arrival
 *    point and grants Magic XP.
 * 2. Harbor & Road charters: the Dawnport Charter Ship and King's Road Carriage
 *    connect Oakhaven Keep, King's Road Crossroads and Dawnport Harbor for a
 *    small coin fare. They are the fallback when a player lacks the runes for a
 *    spell.
 *
 * The module is data plus pure helpers. It deliberately does not touch
 * SceneShell/HudController or the engine runtime; `attemptSpellbookTeleport` and
 * `attemptCharterTravel` apply a validated travel to a GameState when a caller
 * wants the full transaction.
 */

import { countItem, logEvent, removeItem, removeItems } from '../engine/items';
import { grantSkillXp } from '../engine/xp';
import type { GameState, Ingredient, InventorySlot } from '../engine/types';
import type { NavGrid, NavWaypoint } from './NavGrid';

// ---------------------------------------------------------------------------
// Travel destinations
// ---------------------------------------------------------------------------

export interface TravelDestination {
  readonly id: string;
  readonly name: string;
  /** Persisted GameState.location string. */
  readonly location: string;
  readonly x: number;
  readonly z: number;
  /** Yaw in radians applied on arrival. */
  readonly rotY: number;
}

export const OAKHAVEN_KEEP: TravelDestination = {
  id: 'oakhaven_keep',
  name: 'Oakhaven Keep',
  location: 'Oakhaven Keep',
  x: 0,
  z: 4.4,
  rotY: Math.PI
};

export const KINGS_ROAD_CROSSROADS: TravelDestination = {
  id: 'kings_road_crossroads',
  name: "King's Road Crossroads",
  location: "King's Road Crossroads",
  // Just off the road's main lane so the arrival is not on top of the
  // highwayman ambush spawn.
  x: 36.5,
  z: -2.5,
  rotY: 0
};

export const DAWNPORT_HARBOR: TravelDestination = {
  id: 'dawnport_harbor',
  name: 'Dawnport Harbor',
  location: 'Dawnport Harbor',
  x: 102,
  z: 6,
  rotY: 0
};

export const TRAVEL_LOCATIONS: readonly TravelDestination[] = [
  OAKHAVEN_KEEP,
  KINGS_ROAD_CROSSROADS,
  DAWNPORT_HARBOR
];

export function getTravelLocation(id: string): TravelDestination | undefined {
  return TRAVEL_LOCATIONS.find((location) => location.id === id);
}

// ---------------------------------------------------------------------------
// Spellbook teleports
// ---------------------------------------------------------------------------

export interface SpellbookTeleportDef {
  id: string;
  name: string;
  description: string;
  /** Minimum Magic level required to cast the spell. */
  magicLevelReq: number;
  /** Magic XP granted on a successful cast. */
  xpReward: number;
  /** Rune costs, consumed atomically on a successful cast. */
  runeCosts: readonly Ingredient[];
  destination: TravelDestination;
}

export const RUNE_DISPLAY_NAMES: Record<string, string> = {
  law_rune: 'Law',
  air_rune: 'Air',
  water_rune: 'Water',
  fire_rune: 'Fire',
  earth_rune: 'Earth'
};

export const SPELLBOOK_TELEPORTS: readonly SpellbookTeleportDef[] = [
  {
    id: 'oakhaven_teleport',
    name: 'Oakhaven Teleport',
    description:
      'Taps the old ley-line anchor beneath the Keep to return to the courtyard.',
    magicLevelReq: 10,
    xpReward: 300,
    runeCosts: [
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'fire_rune', quantity: 1 }
    ],
    destination: OAKHAVEN_KEEP
  },
  {
    id: 'farmstead_crossroads_teleport',
    name: 'Farmstead/Crossroads Teleport',
    description:
      'Sums the farmstead and crossroads ley-marks to open a shortcut along the King\'s Road.',
    magicLevelReq: 15,
    xpReward: 400,
    runeCosts: [
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 2 },
      { itemId: 'earth_rune', quantity: 1 }
    ],
    destination: KINGS_ROAD_CROSSROADS
  },
  {
    id: 'dawnport_teleport',
    name: 'Dawnport Teleport',
    description:
      'Catches the harbor tide-light and arrives on the Dawnport Harbor plaza.',
    magicLevelReq: 20,
    xpReward: 600,
    runeCosts: [
      { itemId: 'law_rune', quantity: 1 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'water_rune', quantity: 1 }
    ],
    destination: DAWNPORT_HARBOR
  }
];

export function getSpellbookTeleport(id: string): SpellbookTeleportDef | undefined {
  return SPELLBOOK_TELEPORTS.find((spell) => spell.id === id);
}

// ---------------------------------------------------------------------------
// Harbor & Road charter network
// ---------------------------------------------------------------------------

export type CharterMode = 'ship' | 'carriage';
export type CharterDirection = 'forward' | 'reverse';

export interface CharterRouteDef {
  id: string;
  name: string;
  mode: CharterMode;
  vesselName: string;
  from: TravelDestination;
  to: TravelDestination;
  /** Coin fare in gp. */
  fare: number;
  description: string;
  /** Prompt shown when the player interacts with the vessel/stand. */
  prompt: string;
}

export const CHARTER_FARE_MIN = 25;
export const CHARTER_FARE_MAX = 50;

export const CHARTER_ROUTES: readonly CharterRouteDef[] = [
  {
    id: 'oakhaven_crossroads_carriage',
    name: "Oakhaven Keep ↔ King's Road Crossroads",
    mode: 'carriage',
    vesselName: "King's Road Carriage",
    from: OAKHAVEN_KEEP,
    to: KINGS_ROAD_CROSSROADS,
    fare: 25,
    description:
      'The King\'s Road Carriage hauls passengers along the packed dirt trade road.',
    prompt: "Board the King's Road Carriage to the Crossroads."
  },
  {
    id: 'crossroads_dawnport_carriage',
    name: "King's Road Crossroads ↔ Dawnport Harbor",
    mode: 'carriage',
    vesselName: "King's Road Carriage",
    from: KINGS_ROAD_CROSSROADS,
    to: DAWNPORT_HARBOR,
    fare: 40,
    description:
      'The King\'s Road Carriage continues east along the trade road toward Dawnport.',
    prompt: "Board the King's Road Carriage to Dawnport Harbor."
  },
  {
    id: 'oakhaven_dawnport_charter',
    name: 'Oakhaven Keep ↔ Dawnport Harbor',
    mode: 'ship',
    vesselName: 'Dawnport Charter Ship',
    from: OAKHAVEN_KEEP,
    to: DAWNPORT_HARBOR,
    fare: 50,
    description:
      'The Dawnport Charter Ship sweeps across the Saltmere Cove and river mouths to the harbor.',
    prompt: 'Board the Dawnport Charter Ship for the harbor run.'
  }
];

export function getCharterRoute(id: string): CharterRouteDef | undefined {
  return CHARTER_ROUTES.find((route) => route.id === id);
}

/**
 * Returns the route in the requested direction. Reverse trips reuse the same
 * fare and swap the departure/arrival destinations.
 */
export function getCharterRouteDirection(
  routeId: string,
  direction: CharterDirection = 'forward'
): CharterRouteDef | undefined {
  const route = getCharterRoute(routeId);
  if (!route) return undefined;
  return direction === 'reverse' ? { ...route, from: route.to, to: route.from } : route;
}

/** Looks up a bidirectional route by its two location ids, in either order. */
export function getCharterRouteBetween(
  fromLocationId: string,
  toLocationId: string
): CharterRouteDef | undefined {
  const forward = CHARTER_ROUTES.find(
    (route) => route.from.id === fromLocationId && route.to.id === toLocationId
  );
  if (forward) return forward;

  const reverseRoute = CHARTER_ROUTES.find(
    (route) => route.from.id === toLocationId && route.to.id === fromLocationId
  );
  if (!reverseRoute) return undefined;
  return { ...reverseRoute, from: reverseRoute.to, to: reverseRoute.from };
}

// ---------------------------------------------------------------------------
// Affordability
// ---------------------------------------------------------------------------

export interface RuneAffordability {
  ok: boolean;
  /** Shortfall per rune, e.g. `{ itemId: 'air_rune', quantity: 1 }`. */
  missing: readonly Ingredient[];
}

export interface CoinAffordability {
  ok: boolean;
  have: number;
  missing: number;
}

export interface AffordabilityResult {
  ok: boolean;
  missingRunes: readonly Ingredient[];
  missingCoins: number;
  coins: number;
  fare: number;
  magicLevel: number;
  magicLevelReq: number;
}

export function checkRunes(
  inventory: readonly (InventorySlot | null)[],
  requirements: readonly Ingredient[]
): RuneAffordability {
  const missing = requirements
    .map((requirement) => {
      const owned = countItem(inventory, requirement.itemId);
      if (owned >= requirement.quantity) return null;
      return {
        itemId: requirement.itemId,
        quantity: requirement.quantity - owned
      };
    })
    .filter((requirement): requirement is Ingredient => requirement !== null);

  return { ok: missing.length === 0, missing };
}

export function checkCoins(
  inventory: readonly (InventorySlot | null)[],
  amount: number
): CoinAffordability {
  const coins = countItem(inventory, 'coins');
  if (!Number.isFinite(amount) || amount < 0) {
    return { ok: false, have: coins, missing: Number.MAX_SAFE_INTEGER };
  }
  const cost = Math.floor(amount);
  return {
    ok: coins >= cost,
    have: coins,
    missing: Math.max(0, cost - coins)
  };
}

function affordabilityResult(
  ok: boolean,
  missingRunes: readonly Ingredient[],
  missingCoins: number,
  coins: number,
  fare: number,
  magicLevel: number,
  magicLevelReq: number
): AffordabilityResult {
  return {
    ok,
    missingRunes,
    missingCoins,
    coins,
    fare,
    magicLevel,
    magicLevelReq
  };
}

/** Validates Magic level and rune costs for a spellbook teleport. */
export function checkSpellbookTeleportAffordability(
  state: GameState,
  teleportId: string
): AffordabilityResult {
  const spell = getSpellbookTeleport(teleportId);
  const coins = countItem(state.inventory, 'coins');
  const magicLevel = state.skills.magic.level;

  if (!spell) {
    return affordabilityResult(false, [], 0, coins, 0, magicLevel, 0);
  }

  const runeCheck = checkRunes(state.inventory, spell.runeCosts);
  return affordabilityResult(
    runeCheck.ok && magicLevel >= spell.magicLevelReq,
    runeCheck.missing,
    0,
    coins,
    0,
    magicLevel,
    spell.magicLevelReq
  );
}

/** Validates the coin fare for a charter route (either direction). */
export function checkCharterTravelAffordability(
  state: GameState,
  routeId: string
): AffordabilityResult {
  const route = getCharterRoute(routeId);
  const coins = countItem(state.inventory, 'coins');
  const magicLevel = state.skills.magic.level;

  if (!route) {
    return affordabilityResult(false, [], 0, coins, 0, magicLevel, 0);
  }

  const coinCheck = checkCoins(state.inventory, route.fare);
  return affordabilityResult(
    coinCheck.ok,
    [],
    coinCheck.missing,
    coins,
    route.fare,
    magicLevel,
    0
  );
}

export function canAffordSpellbookTeleport(
  state: GameState,
  teleportId: string
): boolean {
  return checkSpellbookTeleportAffordability(state, teleportId).ok;
}

export function canAffordCharterTravel(state: GameState, routeId: string): boolean {
  return checkCharterTravelAffordability(state, routeId).ok;
}

// ---------------------------------------------------------------------------
// Consumption (atomic; nothing is removed when a requirement is missing)
// ---------------------------------------------------------------------------

/** Removes a spell's rune costs. Returns false without touching inventory on failure. */
export function consumeSpellbookTeleportRunes(
  inventory: (InventorySlot | null)[],
  teleportId: string
): boolean {
  const spell = getSpellbookTeleport(teleportId);
  if (!spell) return false;
  return removeItems(inventory, spell.runeCosts);
}

/** Removes a charter's coin fare. Returns false without touching inventory on failure. */
export function spendCharterFare(
  inventory: (InventorySlot | null)[],
  routeId: string
): boolean {
  const route = getCharterRoute(routeId);
  if (!route) return false;
  if (!Number.isInteger(route.fare) || route.fare <= 0) return false;
  return removeItem(inventory, 'coins', route.fare);
}

// ---------------------------------------------------------------------------
// Safe NavGrid landings
// ---------------------------------------------------------------------------

export const DEFAULT_LANDING_SEARCH_RADIUS = 8;

export interface LandingSearchOptions {
  /** Maximum search distance from the requested point, in world units. */
  maxSearchRadius?: number;
}

export interface SafeLanding extends NavWaypoint {
  readonly safe: true;
  /** True when the requested coordinates themselves are walkable. */
  readonly matchedExact: boolean;
  /** Distance in world units from the requested point to the landing. */
  readonly distance: number;
}

/**
 * Finds a walkable landing near (x, z) on a baked NavGrid. If the exact point
 * is blocked, expands in rings and returns the nearest walkable cell centre.
 * Returns null when nothing walkable exists within `maxSearchRadius`.
 */
export function resolveSafeLanding(
  navGrid: NavGrid,
  x: number,
  z: number,
  options: LandingSearchOptions = {}
): SafeLanding | null {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  if (x < navGrid.minX || x > navGrid.maxX || z < navGrid.minZ || z > navGrid.maxZ) {
    return null;
  }

  if (navGrid.isWalkable(x, z)) {
    return { x, z, safe: true, matchedExact: true, distance: 0 };
  }

  const maxRadius = Math.max(0, options.maxSearchRadius ?? DEFAULT_LANDING_SEARCH_RADIUS);
  const maxRing = Math.ceil(maxRadius / navGrid.cellSize);
  const centerIX = navGrid.worldToCellX(x);
  const centerIZ = navGrid.worldToCellZ(z);

  let best: SafeLanding | null = null;
  for (let ring = 1; ring <= maxRing; ring++) {
    for (let ix = centerIX - ring; ix <= centerIX + ring; ix++) {
      for (let iz = centerIZ - ring; iz <= centerIZ + ring; iz++) {
        // Only the outer ring of the current radius: inner rings were checked.
        if (Math.abs(ix - centerIX) !== ring && Math.abs(iz - centerIZ) !== ring) continue;
        if (navGrid.isBlockedCell(ix, iz)) continue;

        const wx = navGrid.cellToWorldX(ix);
        const wz = navGrid.cellToWorldZ(iz);
        const distance = Math.hypot(wx - x, wz - z);
        if (!best || distance < best.distance) {
          best = { x: wx, z: wz, safe: true, matchedExact: false, distance };
        }
      }
    }
    if (best) break;
  }

  return best;
}

/** Convenience wrapper returning just the safe `{ x, z }` coordinates. */
export function getSafeLanding(
  navGrid: NavGrid,
  x: number,
  z: number,
  options: LandingSearchOptions = {}
): NavWaypoint | null {
  const landing = resolveSafeLanding(navGrid, x, z, options);
  return landing ? { x: landing.x, z: landing.z } : null;
}

export function getSafeLandingForDestination(
  navGrid: NavGrid,
  destination: TravelDestination,
  options?: LandingSearchOptions
): NavWaypoint | null {
  return getSafeLanding(navGrid, destination.x, destination.z, options);
}

export function getSafeLandingForRoute(
  navGrid: NavGrid,
  route: CharterRouteDef,
  options?: LandingSearchOptions
): NavWaypoint | null {
  return getSafeLanding(navGrid, route.to.x, route.to.z, options);
}

// ---------------------------------------------------------------------------
// Full travel transactions
// ---------------------------------------------------------------------------

export interface SpellbookTeleportResult {
  ok: boolean;
  reason?: string;
  teleport?: SpellbookTeleportDef;
  landing?: NavWaypoint;
  xpGained: number;
  leveledUp: boolean;
  magicLevel: number;
}

export interface CharterTravelResult {
  ok: boolean;
  reason?: string;
  route?: CharterRouteDef;
  landing?: NavWaypoint;
  farePaid: number;
}

function resolveAttemptLanding(
  navGrid: NavGrid | undefined,
  x: number,
  z: number
): SafeLanding | null {
  // Without a NavGrid there is no collision data to validate against, so the
  // authored destination is used directly. Callers that can supply the live
  // grid should, so arrivals are verified against real colliders/water.
  if (!navGrid) return { x, z, safe: true, matchedExact: true, distance: 0 };
  return resolveSafeLanding(navGrid, x, z);
}

/**
 * Validates a spellbook teleport (Magic level + runes + safe landing), consumes
 * the runes, grants Magic XP and moves the player. On any failure nothing is
 * consumed and the position is unchanged.
 */
export function attemptSpellbookTeleport(
  state: GameState,
  teleportId: string,
  navGrid?: NavGrid
): SpellbookTeleportResult {
  const spell = getSpellbookTeleport(teleportId);
  if (!spell) {
    return {
      ok: false,
      reason: `Unknown teleport spell: ${teleportId}.`,
      xpGained: 0,
      leveledUp: false,
      magicLevel: state.skills.magic.level
    };
  }

  const affordability = checkSpellbookTeleportAffordability(state, spell.id);
  if (!affordability.ok) {
    const missing = affordability.missingRunes
      .map((rune) => `${rune.quantity} ${RUNE_DISPLAY_NAMES[rune.itemId] ?? rune.itemId} Rune`)
      .join(', ');
    const parts: string[] = [];
    if (affordability.magicLevel < spell.magicLevelReq) {
      parts.push(
        `You need Magic level ${spell.magicLevelReq} to cast ${spell.name} (you have ${affordability.magicLevel}).`
      );
    }
    if (affordability.missingRunes.length > 0) {
      parts.push(`You lack the runes for ${spell.name}: ${missing || 'unknown requirements'}.`);
    }
    const reason = parts.join(' ');
    logEvent(state, 'warning', reason);
    return {
      ok: false,
      reason,
      xpGained: 0,
      leveledUp: false,
      magicLevel: affordability.magicLevel
    };
  }

  const landing = resolveAttemptLanding(
    navGrid,
    spell.destination.x,
    spell.destination.z
  );
  if (!landing) {
    const reason = `${spell.name} has no safe landing near ${spell.destination.name}.`;
    logEvent(state, 'warning', reason);
    return {
      ok: false,
      reason,
      teleport: spell,
      xpGained: 0,
      leveledUp: false,
      magicLevel: state.skills.magic.level
    };
  }

  // Re-check immediately before consuming so a concurrent inventory change
  // cannot result in a free teleport.
  if (!consumeSpellbookTeleportRunes(state.inventory, spell.id)) {
    const reason = 'Could not consume the teleport runes.';
    logEvent(state, 'warning', reason);
    return {
      ok: false,
      reason,
      teleport: spell,
      xpGained: 0,
      leveledUp: false,
      magicLevel: state.skills.magic.level
    };
  }

  const xp = grantSkillXp(state.skills, 'magic', spell.xpReward);
  state.playerX = landing.x;
  state.playerZ = landing.z;
  state.location = spell.destination.location;
  state.playerRotY = spell.destination.rotY;
  logEvent(state, 'info', `You cast ${spell.name} and arrive at ${spell.destination.name}.`);

  return {
    ok: true,
    teleport: spell,
    landing: { x: landing.x, z: landing.z },
    xpGained: xp.xpAdded,
    leveledUp: xp.leveledUp,
    magicLevel: state.skills.magic.level
  };
}

/**
 * Validates a charter fare and safe arrival, spends the coins and moves the
 * player. On any failure nothing is consumed and the position is unchanged.
 */
export function attemptCharterTravel(
  state: GameState,
  routeId: string,
  navGrid?: NavGrid,
  direction: CharterDirection = 'forward'
): CharterTravelResult {
  const route = getCharterRouteDirection(routeId, direction);
  if (!route) {
    return { ok: false, reason: `Unknown charter route: ${routeId}.`, farePaid: 0 };
  }

  const affordability = checkCharterTravelAffordability(state, route.id);
  if (!affordability.ok) {
    const reason = `You need ${affordability.missingCoins} gp for the ${route.vesselName} to ${route.to.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, farePaid: 0 };
  }

  const landing = resolveAttemptLanding(
    navGrid,
    route.to.x,
    route.to.z
  );
  if (!landing) {
    const reason = `The ${route.vesselName} has no safe arrival at ${route.to.name}.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, route, farePaid: 0 };
  }

  // Re-check immediately before spending so a concurrent inventory change
  // cannot result in a free charter.
  if (!spendCharterFare(state.inventory, route.id)) {
    const reason = 'Could not collect the charter fare.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason, route, farePaid: 0 };
  }

  state.playerX = landing.x;
  state.playerZ = landing.z;
  state.location = route.to.location;
  state.playerRotY = route.to.rotY;
  logEvent(state, 'info', `You travel by the ${route.vesselName} to ${route.to.name}.`);

  return {
    ok: true,
    route,
    landing: { x: landing.x, z: landing.z },
    farePaid: route.fare
  };
}