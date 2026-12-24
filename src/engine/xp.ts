import { SkillId, SkillState, SkillsMap } from './types';

export const MAX_LEVEL = 99;
export const STARTING_HITPOINTS_LEVEL = 10;

/**
 * Precomputed OSRS-style exponential XP table for levels 1..99.
 * XP(L) = floor((1/4) * sum_{l=1..L-1} floor(l + 300 * 2^(l/7)))
 * XP(1) = 0, XP(2) = 83, XP(10) = 1154, XP(99) = 13034431.
 */
function buildXpTable(): readonly number[] {
  const table: number[] = new Array(MAX_LEVEL + 1).fill(0);
  let cumulative = 0;
  for (let level = 1; level < MAX_LEVEL; level++) {
    cumulative += Math.floor(level + 300 * Math.pow(2, level / 7));
    table[level + 1] = Math.floor(cumulative / 4);
  }
  return Object.freeze(table);
}

export const XP_TABLE: readonly number[] = buildXpTable();
export const MAX_XP = XP_TABLE[MAX_LEVEL];

export function xpForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return XP_TABLE[clamped];
}

export function levelForXp(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 1;
  for (let level = MAX_LEVEL; level >= 1; level--) {
    if (xp >= XP_TABLE[level]) return level;
  }
  return 1;
}

export function xpToNextLevel(xp: number): number {
  const currentLevel = levelForXp(xp);
  if (currentLevel >= MAX_LEVEL) return 0;
  return Math.max(0, XP_TABLE[currentLevel + 1] - xp);
}

export function levelProgress(xp: number): number {
  const currentLevel = levelForXp(xp);
  if (currentLevel >= MAX_LEVEL) return 1;
  const start = XP_TABLE[currentLevel];
  const end = XP_TABLE[currentLevel + 1];
  const span = end - start;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (xp - start) / span));
}

export function calculateCombatLevel(skills: Pick<
  SkillsMap,
  'attack' | 'strength' | 'defence' | 'hitpoints' | 'ranged' | 'magic'
>): number {
  const base = 0.25 * (skills.defence.level + skills.hitpoints.level);
  const melee = 0.325 * (skills.attack.level + skills.strength.level);
  const ranged = 0.325 * Math.floor(skills.ranged.level * 1.5);
  const magic = 0.325 * Math.floor(skills.magic.level * 1.5);
  return Math.floor(base + Math.max(melee, ranged, magic));
}

export interface XpGainResult {
  skill: SkillId;
  xpAdded: number;
  newXp: number;
  oldLevel: number;
  newLevel: number;
  leveledUp: boolean;
}

export function roundXp(value: number): number {
  return Math.round(value * 100) / 100;
}

export function grantSkillXp(
  skills: SkillsMap,
  skill: SkillId,
  amount: number
): XpGainResult {
  const entry: SkillState = skills[skill];
  const oldLevel = entry.level;
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      skill,
      xpAdded: 0,
      newXp: entry.xp,
      oldLevel,
      newLevel: oldLevel,
      leveledUp: false
    };
  }
  const previousXp = entry.xp;
  const nextXp = Math.min(MAX_XP, roundXp(previousXp + amount));
  entry.xp = nextXp;
  const newLevel = levelForXp(nextXp);
  entry.level = newLevel;
  return {
    skill,
    xpAdded: roundXp(nextXp - previousXp),
    newXp: nextXp,
    oldLevel,
    newLevel,
    leveledUp: newLevel > oldLevel
  };
}

export function createEmptySkillBoosts() {
  return {
    attack: 0,
    strength: 0,
    defence: 0,
    ranged: 0,
    magic: 0
  };
}

export function createInitialSkills(): SkillsMap {
  const hpXp = xpForLevel(STARTING_HITPOINTS_LEVEL);
  return {
    attack: { level: 1, xp: 0 },
    strength: { level: 1, xp: 0 },
    defence: { level: 1, xp: 0 },
    hitpoints: { level: STARTING_HITPOINTS_LEVEL, xp: hpXp },
    ranged: { level: 1, xp: 0 },
    magic: { level: 1, xp: 0 },
    woodcutting: { level: 1, xp: 0 },
    mining: { level: 1, xp: 0 },
    fishing: { level: 1, xp: 0 },
    cooking: { level: 1, xp: 0 },
    smithing: { level: 1, xp: 0 },
    crafting: { level: 1, xp: 0 }
  };
}
