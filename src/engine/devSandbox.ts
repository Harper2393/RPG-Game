import { addItem, getItemDef, logEvent } from './items';
import { DEFAULT_PLAYER_ROT_Y, DEFAULT_PLAYER_X, DEFAULT_PLAYER_Z } from './state';
import { MAX_LEVEL, xpForLevel } from './xp';
import { ALL_SKILLS, GameState, SkillId } from './types';

/** URL query parameter that unlocks the Tester Sandbox. */
export const DEV_MODE_PARAM = 'dev';
/** Secret value that must be present in the URL query for the sandbox to unlock. */
export const DEV_MODE_TOKEN = 'eldoria2393';
/** localStorage flag persisted after an unlocked session until Dev Mode is locked. */
export const DEV_MODE_STORAGE_KEY = 'eldoria_dev_mode_v1';

export interface TesterTeleport {
  id: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
  location: string;
}

/** Quick-travel destinations available from the Tester Sandbox. */
export const TESTER_TELEPORTS: readonly TesterTeleport[] = [
  {
    id: 'oakhaven',
    label: 'Oakhaven Keep',
    x: DEFAULT_PLAYER_X,
    z: DEFAULT_PLAYER_Z,
    rotY: DEFAULT_PLAYER_ROT_Y,
    location: 'Oakhaven Keep'
  },
  {
    id: 'road',
    label: "King's Road",
    x: 34.5,
    z: -2.5,
    rotY: 0,
    location: "King's Road"
  },
  {
    id: 'dawnport',
    label: 'Dawnport Harbor',
    x: 102,
    z: 6,
    rotY: 0,
    location: 'Dawnport'
  }
] as const;

export type TesterTeleportId = (typeof TESTER_TELEPORTS)[number]['id'];

export interface DevActionResult {
  ok: boolean;
  reason?: string;
  added?: number;
}

/** Restores HP to its maximum, Run Energy to full and clears consumption cooldowns. */
export function fullRestorePlayer(state: GameState): void {
  state.currentHp = Math.max(1, state.skills.hitpoints.level);
  state.currentPrayer = state.maxPrayer;
  state.prayerDrainAccumulator = 0;
  state.runEnergy = 100;
  state.eatCooldownTicks = 0;
  state.potionCooldownTicks = 0;
}

/**
 * Moves the player to a Tester Sandbox destination and clears active combat so
 * no enemy continues swinging after the teleport.
 */
export function teleportPlayerTo(state: GameState, teleportId: string): DevActionResult {
  const destination = TESTER_TELEPORTS.find((t) => t.id === teleportId);
  if (!destination) return { ok: false, reason: 'Unknown teleport destination.' };
  state.playerX = destination.x;
  state.playerZ = destination.z;
  state.playerRotY = destination.rotY;
  state.location = destination.location;
  state.activeTask = { kind: 'idle' };
  state.combat = null;
  for (const enemy of Object.values(state.worldEnemies)) {
    enemy.inCombat = false;
    enemy.aggroed = false;
    enemy.inAttackRange = false;
  }
  logEvent(state, 'info', `Tester teleport: ${destination.label}.`);
  return { ok: true };
}

/** Adds an item (and quantity) to the player's inventory. */
export function spawnItemInInventory(
  state: GameState,
  itemId: string,
  quantity: number
): DevActionResult {
  if (!getItemDef(itemId)) return { ok: false, reason: `Unknown item: ${itemId}.` };
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, reason: 'Quantity must be a positive integer.' };
  }
  const result = addItem(state.inventory, itemId, qty);
  if (!result.ok) return { ok: false, reason: result.reason ?? 'Not enough inventory space.' };
  logEvent(state, 'info', `Tester spawned ${result.added}x ${getItemDef(itemId)!.name}.`);
  return { ok: true, added: result.added };
}

/** Sets a skill to an exact level 1–99 (and its matching XP). */
export function setSkillLevelExact(
  state: GameState,
  skillId: SkillId,
  level: number
): DevActionResult {
  if (!ALL_SKILLS.includes(skillId)) return { ok: false, reason: 'Unknown skill.' };
  const lvl = Math.floor(level);
  if (!Number.isFinite(lvl) || lvl < 1 || lvl > MAX_LEVEL) {
    return { ok: false, reason: 'Level must be between 1 and 99.' };
  }
  state.skills[skillId].level = lvl;
  state.skills[skillId].xp = xpForLevel(lvl);
  logEvent(state, 'skill', `Tester set ${skillId} to level ${lvl}.`);
  return { ok: true };
}