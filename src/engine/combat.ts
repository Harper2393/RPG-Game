import { getEnemyDef } from '../data/enemiesData';
import { getSpellDef } from '../data/skillsData';
import { recordBountyKill } from './bounties';
import { getEquipmentBonuses, getEquippedAttackSpeed } from './equipment';
import { addItem, getItemDef, hasItems, logEvent, removeItems } from './items';
import { refreshQuestAutoSteps } from './quests';
import {
  AttackCategory,
  BOOSTABLE_SKILLS,
  CombatStyle,
  EnemyDef,
  GameState,
  GroundLootItem,
  RngFn,
  SpellDef
} from './types';
import { grantSkillXp, roundXp } from './xp';

export const TICK_MS = 600;
export const EAT_COOLDOWN_TICKS = 3;
export const POTION_COOLDOWN_TICKS = 3;
export const BOOST_DECAY_INTERVAL_TICKS = 25;
export const ENEMY_RESPAWN_TICKS = 3;
export const ENEMY_REGEN_INTERVAL_TICKS = 6;
export const GROUND_LOOT_DESPAWN_TICKS = 200;
export const MAX_GROUND_LOOT = 32;

export function calculateEffectiveLevel(level: number, stanceBonus: number, boost = 0): number {
  return Math.max(1, Math.floor(level) + Math.floor(boost) + Math.floor(stanceBonus) + 8);
}

export function decaySkillBoosts(state: GameState): void {
  for (const skill of BOOSTABLE_SKILLS) {
    const val = state.skillBoosts[skill];
    if (val > 0) state.skillBoosts[skill] = val - 1;
    else if (val < 0) state.skillBoosts[skill] = val + 1;
  }
}

export function calculateAttackRoll(effectiveLevel: number, equipmentBonus: number): number {
  return Math.floor(effectiveLevel * (equipmentBonus + 64));
}

export function calculateDefenceRoll(effectiveLevel: number, equipmentBonus: number): number {
  return Math.floor(effectiveLevel * (equipmentBonus + 64));
}

/**
 * Standard OSRS hit chance formula clamped to [0, 1].
 */
export function calculateHitChance(attackRoll: number, defenceRoll: number): number {
  const atk = Math.max(0, attackRoll);
  const def = Math.max(0, defenceRoll);
  if (atk <= 0) return 0;
  let chance: number;
  if (atk > def) {
    chance = 1 - (def + 2) / (2 * (atk + 1));
  } else {
    chance = atk / (2 * (def + 1));
  }
  return Math.max(0, Math.min(1, chance));
}

export function calculateMaxHit(effectiveStrength: number, strengthBonus: number): number {
  return Math.max(1, Math.floor(0.5 + (effectiveStrength * (strengthBonus + 64)) / 640));
}

export function calculateMagicMaxHit(spellMaxHit: number, magicStrengthBonus: number): number {
  return Math.max(1, Math.floor(spellMaxHit * (1 + magicStrengthBonus / 100)));
}

// Early-game tuning: keep the first few minutes of combat snappy without
// changing late-game balance. A low-level starter should land reliably against
// nearby weak enemies, and Bronze weapons need a real minimum hit so a 3–8 HP
// creature does not require a dozen single-damage swings.
const STARTER_ACCURACY_MAX_LEVEL = 20;
const STARTER_ACCURACY_LEVEL_SPAN = 5;
const STARTER_HIT_CHANCE_FLOOR = 0.9999;
const EARLY_GAME_COMBAT_LEVEL = 3;
const BRONZE_MIN_MAX_HIT = 2;

function isBronzeMeleeWeapon(state: GameState): boolean {
  const weapon = state.equipment.weapon ? getItemDef(state.equipment.weapon.itemId) : undefined;
  return Boolean(
    weapon &&
    weapon.id.startsWith('bronze_') &&
    weapon.attackCategory === 'melee' &&
    weapon.slot === 'weapon'
  );
}

function hasStarterWeaponForCategory(
  state: GameState,
  category: AttackCategory
): boolean {
  if (category === 'melee') {
    const weapon = state.equipment.weapon ? getItemDef(state.equipment.weapon.itemId) : undefined;
    return Boolean(weapon && weapon.attackCategory === 'melee' && weapon.slot === 'weapon');
  }
  if (category === 'ranged') {
    const weapon = state.equipment.weapon ? getItemDef(state.equipment.weapon.itemId) : undefined;
    const ammo = state.equipment.ammo;
    return Boolean(weapon && weapon.attackCategory === 'ranged' && ammo && ammo.quantity > 0);
  }
  return Boolean(getSpellDef(state.selectedSpell));
}

/**
 * Applies the early-game accuracy floor and Bronze minimum max hit. Returns the
 * tuned values plus the smallest damage a landed hit may deal.
 */
function tuneStarterCombat(
  state: GameState,
  category: AttackCategory,
  target: EnemyDef | undefined,
  attackRoll: number,
  maxHit: number,
  enemyDefenceRoll: number
): { attackRoll: number; maxHit: number; hitChance: number; minDamage: number } {
  const skillLevel =
    category === 'melee'
      ? state.skills.attack.level
      : category === 'ranged'
        ? state.skills.ranged.level
        : state.skills.magic.level;

  let tunedMaxHit = maxHit;
  let minDamage = 1;
  if (
    target &&
    target.combatLevel <= EARLY_GAME_COMBAT_LEVEL &&
    isBronzeMeleeWeapon(state) &&
    maxHit < BRONZE_MIN_MAX_HIT
  ) {
    tunedMaxHit = BRONZE_MIN_MAX_HIT;
    minDamage = BRONZE_MIN_MAX_HIT;
  }

  let hitChance = target ? calculateHitChance(attackRoll, enemyDefenceRoll) : 1;
  const canUseStarterAccuracy =
    category !== 'magic' && hasStarterWeaponForCategory(state, category);
  if (
    target &&
    canUseStarterAccuracy &&
    skillLevel < STARTER_ACCURACY_MAX_LEVEL &&
    target.combatLevel <= skillLevel + STARTER_ACCURACY_LEVEL_SPAN
  ) {
    hitChance = Math.max(hitChance, STARTER_HIT_CHANCE_FLOOR);
  }

  return { attackRoll, maxHit: tunedMaxHit, hitChance, minDamage };
}

export function getAttackCategoryForStyle(style: CombatStyle): AttackCategory {
  if (style === 'magic_autocast') return 'magic';
  if (style === 'ranged_accurate' || style === 'longrange') return 'ranged';
  return 'melee';
}

export function getStanceBonuses(style: CombatStyle): {
  attack: number;
  strength: number;
  defence: number;
} {
  switch (style) {
    case 'accurate':
      return { attack: 3, strength: 0, defence: 0 };
    case 'aggressive':
      return { attack: 0, strength: 3, defence: 0 };
    case 'defensive':
      return { attack: 0, strength: 0, defence: 3 };
    case 'controlled':
      return { attack: 1, strength: 1, defence: 1 };
    case 'ranged_accurate':
      return { attack: 3, strength: 3, defence: 0 };
    case 'longrange':
      return { attack: 0, strength: 0, defence: 3 };
    case 'magic_autocast':
      return { attack: 0, strength: 0, defence: 0 };
  }
}

export function setCombatStyle(state: GameState, style: CombatStyle): void {
  state.combatStyle = style;
  logEvent(state, 'info', `Combat style switched to ${style.replace('_', ' ')}.`);
}

export function setSelectedSpell(state: GameState, spellId: SpellDef['id']): {
  ok: boolean;
  reason?: string;
} {
  const spell = getSpellDef(spellId);
  if (!spell) return { ok: false, reason: 'Unknown spell.' };
  state.selectedSpell = spell.id;
  logEvent(state, 'info', `Selected spell: ${spell.name}.`);
  return { ok: true };
}

export interface EatResult {
  ok: boolean;
  healed: number;
  newHp: number;
  reason?: string;
}

export function eatFood(state: GameState, slotIndex: number): EatResult {
  if (state.eatCooldownTicks > 0) {
    const reason = `Wait ${state.eatCooldownTicks} tick(s) before eating again.`;
    logEvent(state, 'warning', reason);
    return { ok: false, healed: 0, newHp: state.currentHp, reason };
  }
  if (slotIndex < 0 || slotIndex >= state.inventory.length) {
    return { ok: false, healed: 0, newHp: state.currentHp, reason: 'Invalid inventory slot.' };
  }
  const slot = state.inventory[slotIndex];
  if (!slot) {
    return { ok: false, healed: 0, newHp: state.currentHp, reason: 'Inventory slot is empty.' };
  }
  const def = getItemDef(slot.itemId);
  if (!def || !def.edible || !def.healAmount || def.healAmount <= 0) {
    const reason = `${def?.name ?? 'That item'} cannot be eaten.`;
    logEvent(state, 'warning', reason);
    return { ok: false, healed: 0, newHp: state.currentHp, reason };
  }

  const maxHp = state.skills.hitpoints.level;
  const previousHp = state.currentHp;
  const nextHp = Math.min(maxHp, previousHp + def.healAmount);
  const healed = nextHp - previousHp;

  if (slot.quantity <= 1) {
    state.inventory[slotIndex] = null;
  } else {
    slot.quantity -= 1;
  }
  state.currentHp = nextHp;
  state.eatCooldownTicks = EAT_COOLDOWN_TICKS;

  logEvent(state, 'heal', `Ate ${def.name} (+${healed} HP, now ${nextHp}/${maxHp}).`);
  return { ok: true, healed, newHp: nextHp };
}

export interface DrinkResult {
  ok: boolean;
  healed: number;
  newHp: number;
  boostsApplied: Partial<Record<(typeof BOOSTABLE_SKILLS)[number], number>>;
  reason?: string;
}

export function drinkPotion(state: GameState, slotIndex: number): DrinkResult {
  if (state.potionCooldownTicks > 0) {
    const reason = `Wait ${state.potionCooldownTicks} tick(s) before drinking another potion.`;
    logEvent(state, 'warning', reason);
    return { ok: false, healed: 0, newHp: state.currentHp, boostsApplied: {}, reason };
  }
  if (slotIndex < 0 || slotIndex >= state.inventory.length) {
    return {
      ok: false,
      healed: 0,
      newHp: state.currentHp,
      boostsApplied: {},
      reason: 'Invalid inventory slot.'
    };
  }
  const slot = state.inventory[slotIndex];
  if (!slot) {
    return {
      ok: false,
      healed: 0,
      newHp: state.currentHp,
      boostsApplied: {},
      reason: 'Inventory slot is empty.'
    };
  }
  const def = getItemDef(slot.itemId);
  if (!def || def.category !== 'potion' || !def.drinkable) {
    const reason = `${def?.name ?? 'That item'} cannot be drunk.`;
    logEvent(state, 'warning', reason);
    return { ok: false, healed: 0, newHp: state.currentHp, boostsApplied: {}, reason };
  }

  let healed = 0;
  const maxHp = state.skills.hitpoints.level;
  if (def.healAmount && def.healAmount > 0) {
    const previousHp = state.currentHp;
    const nextHp = Math.min(maxHp, previousHp + def.healAmount);
    healed = nextHp - previousHp;
    state.currentHp = nextHp;
  }

  const boostsApplied: Partial<Record<(typeof BOOSTABLE_SKILLS)[number], number>> = {};
  if (def.potionBoosts) {
    for (const skill of BOOSTABLE_SKILLS) {
      const amount = def.potionBoosts[skill];
      if (amount && amount > 0) {
        // Keep the stronger boost instead of stacking infinitely
        state.skillBoosts[skill] = Math.max(state.skillBoosts[skill], amount);
        boostsApplied[skill] = state.skillBoosts[skill];
      }
    }
  }

  if (slot.quantity <= 1) {
    state.inventory[slotIndex] = null;
  } else {
    slot.quantity -= 1;
  }
  state.potionCooldownTicks = POTION_COOLDOWN_TICKS;

  const parts: string[] = [];
  if (healed > 0) parts.push(`+${healed} HP`);
  for (const [skill, val] of Object.entries(boostsApplied)) {
    parts.push(`${skill} +${val}`);
  }
  logEvent(
    state,
    'heal',
    `Drank ${def.name}${parts.length > 0 ? ` (${parts.join(', ')})` : ''}.`
  );
  return { ok: true, healed, newHp: state.currentHp, boostsApplied };
}

export interface DisengageOptions {
  keepAggro?: boolean;
  dropAllAggro?: boolean;
}

/**
 * Persists the active combat enemy's remaining HP back to `state.worldEnemies`
 * BEFORE clearing `state.combat = null`. Never resets damaged HP to maxHp.
 */
export function disengagePlayerCombat(state: GameState, options: DisengageOptions = {}): void {
  if (state.combat) {
    if (!state.worldEnemies) {
      state.worldEnemies = {};
    }
    const { enemyId, spawnId, enemyHp, enemyMaxHp } = state.combat;
    const key = spawnId ?? enemyId;
    const enemyDef = getEnemyDef(enemyId);
    const maxSpeed = Math.max(1, enemyDef?.attackSpeedTicks ?? 4);
    let we = state.worldEnemies[key];
    if (!we) {
      we = {
        enemyId,
        currentHp: enemyHp > 0 ? enemyHp : 0,
        maxHp: enemyMaxHp,
        inCombat: false,
        aggroed: false
      };
      state.worldEnemies[key] = we;
    } else if (enemyHp > 0) {
      we.currentHp = enemyHp;
    }

    if (spawnId && enemyHp > 0 && state.worldEnemies[key]) {
      state.worldEnemies[key].currentHp = enemyHp;
    }

    if (options.keepAggro && we.currentHp > 0) {
      // Preserve existing aggro only. A cancel before the first attack roll
      // must leave a passive enemy completely unaggroed, so never (re-)provoke
      // an enemy that has not yet been struck.
      if (we.aggroed) {
        we.aggroed = true;
        we.inCombat = true;
        we.inAttackRange = we.inAttackRange ?? true;
        const existingCd = state.combat.enemyCooldownTicks;
        we.attackCooldownTicks = Math.max(
          1,
          Math.min(maxSpeed, Number.isFinite(existingCd) && existingCd > 0 ? existingCd : 1)
        );
      }
    } else if (options.dropAllAggro) {
      we.aggroed = false;
      we.inCombat = false;
      we.inAttackRange = false;
      we.attackCooldownTicks = undefined;
    } else {
      we.inCombat = Boolean(we.aggroed);
    }
    state.combat = null;
  }

  if (options.dropAllAggro && state.worldEnemies) {
    for (const we of Object.values(state.worldEnemies)) {
      we.aggroed = false;
      we.inCombat = false;
      we.inAttackRange = false;
      we.attackCooldownTicks = undefined;
    }
  }
}

export function setEnemyPursuitState(
  state: GameState,
  key: string,
  enemyId: string,
  aggroed: boolean,
  inAttackRange: boolean
): void {
  const enemy = getEnemyDef(enemyId);
  if (!state.worldEnemies) {
    state.worldEnemies = {};
  }
  let we = state.worldEnemies[key];
  if (!we) {
    const baseHp = state.worldEnemies[key]?.currentHp;
    const maxHp = enemy?.maxHp ?? 10;
    const initialHp =
      baseHp !== undefined && baseHp > 0 && baseHp < maxHp ? baseHp : maxHp;
    we = {
      enemyId,
      currentHp: initialHp,
      maxHp,
      inCombat: aggroed,
      aggroed,
      inAttackRange
    };
    state.worldEnemies[key] = we;
  } else {
    we.aggroed = aggroed;
    we.inCombat = aggroed;
    we.inAttackRange = inAttackRange;
  }

  if (aggroed && we.currentHp > 0) {
    const maxSpeed = Math.max(1, enemy?.attackSpeedTicks ?? 4);
    if (we.attackCooldownTicks === undefined || we.attackCooldownTicks > maxSpeed) {
      we.attackCooldownTicks = 1;
    }
  } else if (!aggroed) {
    we.attackCooldownTicks = undefined;
  }
}

export function dropEnemyAggro(state: GameState, key: string): void {
  if (!state.worldEnemies) return;
  const we = state.worldEnemies[key];
  if (!we) return;
  we.aggroed = false;
  we.inCombat = false;
  we.inAttackRange = false;
  we.attackCooldownTicks = undefined;
  // Never reset we.currentHp here!
}

export function startCombat(
  state: GameState,
  enemyId: string,
  spawnId?: string
): { ok: boolean; reason?: string } {
  const enemy = getEnemyDef(enemyId);
  if (!enemy) {
    return { ok: false, reason: `Unknown enemy: ${enemyId}` };
  }
  state.location = enemy.location;

  if (!state.worldEnemies) {
    state.worldEnemies = {};
  }
  const key = spawnId ?? enemyId;
  let worldEnemy = state.worldEnemies[key];
  if (!worldEnemy) {
    const fallback = state.worldEnemies[enemyId];
    const startHp =
      fallback && fallback.currentHp > 0 && fallback.currentHp < enemy.maxHp
        ? fallback.currentHp
        : enemy.maxHp;
    worldEnemy = {
      enemyId: enemy.id,
      currentHp: startHp,
      maxHp: enemy.maxHp,
      // A selected target is not yet aggroed. Aggression (chase + retaliation)
      // is triggered only on the player's first attack roll, see
      // performPlayerAttack. Tapping to attack or walking into range must not
      // provoke a passive enemy.
      inCombat: false,
      aggroed: false,
      inAttackRange: true,
      attackCooldownTicks: Math.min(2, Math.max(1, enemy.attackSpeedTicks))
    };
    state.worldEnemies[key] = worldEnemy;
  } else {
    if (worldEnemy.currentHp <= 0) {
      worldEnemy.currentHp = enemy.maxHp;
    }
    worldEnemy.inAttackRange = true;
    // Re-entering combat must not (re-)provoke a passive enemy. Preserve
    // existing aggro only when the enemy was already provoked; otherwise make
    // the unaggroed state explicit.
    if (worldEnemy.aggroed !== true) {
      worldEnemy.aggroed = false;
      worldEnemy.inCombat = false;
    }
    worldEnemy.attackCooldownTicks = Math.max(
      1,
      Math.min(enemy.attackSpeedTicks, worldEnemy.attackCooldownTicks ?? 2)
    );
  }

  state.combat = {
    enemyId: enemy.id,
    enemyHp: worldEnemy.currentHp,
    enemyMaxHp: enemy.maxHp,
    playerCooldownTicks: 1,
    enemyCooldownTicks: worldEnemy.attackCooldownTicks ?? 2,
    respawnDelayTicks: 0,
    spawnId
  };
  state.activeTask = {
    kind: 'combat',
    enemyId: enemy.id,
    ticksElapsed: 0,
    ticksRequired: getPlayerAttackSpeed(state)
  };
  logEvent(state, 'combat', `Engaged ${enemy.name} (Lv ${enemy.combatLevel}).`);
  return { ok: true };
}

export function stopActiveTask(state: GameState): void {
  if (state.activeTask.kind !== 'idle' || state.combat !== null) {
    disengagePlayerCombat(state, { keepAggro: true });
    state.activeTask = { kind: 'idle' };
    logEvent(state, 'info', 'Stopped current activity.');
  }
}

export function getPlayerAttackSpeed(state: GameState): number {
  const category = getAttackCategoryForStyle(state.combatStyle);
  if (category === 'magic') {
    const spell = getSpellDef(state.selectedSpell);
    return spell?.attackSpeedTicks ?? 5;
  }
  const baseSpeed = getEquippedAttackSpeed(state.equipment);
  if (category === 'ranged' && state.combatStyle === 'longrange') {
    return baseSpeed + 1;
  }
  return baseSpeed;
}

export function getCombatPreview(state: GameState, enemyId?: string): {
  category: AttackCategory;
  maxHit: number;
  hitChance: number;
  attackRoll: number;
  enemyDefenceRoll: number;
} {
  const category = getAttackCategoryForStyle(state.combatStyle);
  const stance = getStanceBonuses(state.combatStyle);
  const bonuses = getEquipmentBonuses(state.equipment);
  const target = enemyId
    ? getEnemyDef(enemyId)
    : state.combat
      ? getEnemyDef(state.combat.enemyId)
      : undefined;

  let attackRoll: number;
  let maxHit: number;
  let enemyDefenceRoll = 0;

  if (category === 'melee') {
    const effAtk = calculateEffectiveLevel(
      state.skills.attack.level,
      stance.attack,
      state.skillBoosts.attack
    );
    const effStr = calculateEffectiveLevel(
      state.skills.strength.level,
      stance.strength,
      state.skillBoosts.strength
    );
    attackRoll = calculateAttackRoll(effAtk, bonuses.meleeAttack);
    maxHit = calculateMaxHit(effStr, bonuses.meleeStrength);
    if (target) {
      enemyDefenceRoll = calculateDefenceRoll(
        calculateEffectiveLevel(target.stats.defence, 0),
        target.bonuses.meleeDefence
      );
    }
  } else if (category === 'ranged') {
    const effRngAtk = calculateEffectiveLevel(
      state.skills.ranged.level,
      stance.attack,
      state.skillBoosts.ranged
    );
    const effRngStr = calculateEffectiveLevel(
      state.skills.ranged.level,
      stance.strength,
      state.skillBoosts.ranged
    );
    attackRoll = calculateAttackRoll(effRngAtk, bonuses.rangedAttack);
    maxHit = calculateMaxHit(effRngStr, bonuses.rangedStrength);
    if (target) {
      enemyDefenceRoll = calculateDefenceRoll(
        calculateEffectiveLevel(target.stats.defence, 0),
        target.bonuses.rangedDefence
      );
    }
  } else {
    const effMag = calculateEffectiveLevel(
      state.skills.magic.level,
      stance.attack,
      state.skillBoosts.magic
    );
    attackRoll = calculateAttackRoll(effMag, bonuses.magicAttack);
    const spell = getSpellDef(state.selectedSpell);
    maxHit = spell ? calculateMagicMaxHit(spell.maxHit, bonuses.magicStrength) : 1;
    if (target) {
      enemyDefenceRoll = calculateDefenceRoll(
        calculateEffectiveLevel(target.stats.magic, 0),
        target.bonuses.magicDefence
      );
    }
  }

  if (state.activePrayers?.includes('clarity_of_thought')) {
    attackRoll = Math.floor(attackRoll * 1.15);
  }
  if (state.activePrayers?.includes('burst_of_strength')) {
    maxHit = Math.max(1, Math.floor(maxHit * 1.15));
  }

  const tuned = tuneStarterCombat(
    state,
    category,
    target,
    attackRoll,
    maxHit,
    enemyDefenceRoll
  );

  return {
    category,
    maxHit: tuned.maxHit,
    hitChance: tuned.hitChance,
    attackRoll: tuned.attackRoll,
    enemyDefenceRoll
  };
}

function awardDamageXp(
  state: GameState,
  style: CombatStyle,
  damage: number,
  spell?: SpellDef
): void {
  if (style === 'magic_autocast' && spell) {
    const magicXp = roundXp(spell.baseCastXp + 2 * damage);
    const mRes = grantSkillXp(state.skills, 'magic', magicXp);
    if (mRes.leveledUp) logEvent(state, 'skill', `Magic leveled up to ${mRes.newLevel}!`);
  } else if (damage > 0) {
    if (style === 'accurate') {
      const res = grantSkillXp(state.skills, 'attack', 4 * damage);
      if (res.leveledUp) logEvent(state, 'skill', `Attack leveled up to ${res.newLevel}!`);
    } else if (style === 'aggressive') {
      const res = grantSkillXp(state.skills, 'strength', 4 * damage);
      if (res.leveledUp) logEvent(state, 'skill', `Strength leveled up to ${res.newLevel}!`);
    } else if (style === 'defensive') {
      const res = grantSkillXp(state.skills, 'defence', 4 * damage);
      if (res.leveledUp) logEvent(state, 'skill', `Defence leveled up to ${res.newLevel}!`);
    } else if (style === 'controlled') {
      const each = roundXp(1.33 * damage);
      for (const s of ['attack', 'strength', 'defence'] as const) {
        const res = grantSkillXp(state.skills, s, each);
        if (res.leveledUp) logEvent(state, 'skill', `${s} leveled up to ${res.newLevel}!`);
      }
    } else if (style === 'ranged_accurate') {
      const res = grantSkillXp(state.skills, 'ranged', 4 * damage);
      if (res.leveledUp) logEvent(state, 'skill', `Ranged leveled up to ${res.newLevel}!`);
    } else if (style === 'longrange') {
      const rRes = grantSkillXp(state.skills, 'ranged', 2 * damage);
      const dRes = grantSkillXp(state.skills, 'defence', 2 * damage);
      if (rRes.leveledUp) logEvent(state, 'skill', `Ranged leveled up to ${rRes.newLevel}!`);
      if (dRes.leveledUp) logEvent(state, 'skill', `Defence leveled up to ${dRes.newLevel}!`);
    }
  }

  if (damage > 0) {
    const hpXp = roundXp(1.33 * damage);
    const hpRes = grantSkillXp(state.skills, 'hitpoints', hpXp);
    if (hpRes.leveledUp) {
      logEvent(state, 'skill', `Hitpoints leveled up to ${hpRes.newLevel}!`);
    }
  }
}

function pushGroundLoot(state: GameState, item: GroundLootItem): void {
  state.groundLoot.push(item);
  if (state.groundLoot.length > MAX_GROUND_LOOT) {
    state.groundLoot.splice(0, state.groundLoot.length - MAX_GROUND_LOOT);
  }
}

export function pickupGroundLoot(
  state: GameState,
  lootId: number
): { ok: boolean; item?: GroundLootItem; reason?: string } {
  const idx = state.groundLoot.findIndex((entry) => entry.id === lootId);
  if (idx === -1) {
    return { ok: false, reason: 'Loot is no longer on the ground.' };
  }
  const loot = state.groundLoot[idx];
  const added = addItem(state.inventory, loot.itemId, loot.quantity);
  if (!added.ok) {
    logEvent(state, 'warning', 'Inventory full — cannot pick up loot.');
    return { ok: false, reason: 'Inventory full.' };
  }
  state.groundLoot.splice(idx, 1);
  const itemDef = getItemDef(loot.itemId);
  logEvent(state, 'loot', `Looted ${loot.quantity}x ${itemDef?.name ?? loot.itemId}.`);
  refreshQuestAutoSteps(state);
  return { ok: true, item: loot };
}

export function setAutoRetaliate(state: GameState, enabled: boolean): void {
  state.autoRetaliate = enabled;
  logEvent(state, 'info', `Auto-retaliate ${enabled ? 'enabled' : 'disabled'}.`);
}

export function triggerEnemyAggro(
  state: GameState,
  enemyId: string,
  _rng?: RngFn
): { retaliated: boolean } {
  const enemy = getEnemyDef(enemyId);
  if (!enemy) return { retaliated: false };
  if (!state.worldEnemies) {
    state.worldEnemies = {};
  }
  const we = state.worldEnemies[enemyId];
  if (we && we.currentHp > 0) {
    we.aggroed = true;
    we.inCombat = true;
    we.inAttackRange = true;
    we.attackCooldownTicks = Math.max(
      1,
      Math.min(enemy.attackSpeedTicks, we.attackCooldownTicks ?? 1)
    );
  }
  if (state.activeTask.kind === 'idle') {
    if (state.autoRetaliate) {
      startCombat(state, enemyId);
      return { retaliated: true };
    }
    logEvent(state, 'combat', `${enemy.name} attacks you!`);
    return { retaliated: false };
  }
  return { retaliated: false };
}

function handleEnemyDeath(state: GameState, enemy: EnemyDef, rng: RngFn): void {
  state.killCounts[enemy.id] = (state.killCounts[enemy.id] ?? 0) + 1;
  logEvent(
    state,
    'combat',
    `Defeated ${enemy.name}! (Total slain: ${state.killCounts[enemy.id]})`
  );

  for (const drop of enemy.loot) {
    if (rng() < drop.chance) {
      const qty =
        drop.minQty === drop.maxQty
          ? drop.minQty
          : drop.minQty + Math.floor(rng() * (drop.maxQty - drop.minQty + 1));
      const lootItem: GroundLootItem = {
        id: state.nextLootId++,
        itemId: drop.itemId,
        quantity: qty,
        enemyId: enemy.id,
        spawnedAtTick: state.tickCount
      };
      pushGroundLoot(state, lootItem);
      const itemDef = getItemDef(drop.itemId);
      logEvent(
        state,
        'loot',
        `Dropped ${qty}x ${itemDef?.name ?? drop.itemId} on the ground.`
      );
    }
  }

  refreshQuestAutoSteps(state);
  recordBountyKill(state, enemy.id);

  if (state.worldEnemies) {
    const key = state.combat?.spawnId ?? enemy.id;
    const clearDead = (we: GameState['worldEnemies'][string] | undefined) => {
      if (!we) return;
      we.currentHp = 0;
      we.inCombat = false;
      we.aggroed = false;
      we.inAttackRange = false;
      we.attackCooldownTicks = undefined;
    };
    clearDead(state.worldEnemies[key]);
    if (!state.combat?.spawnId) {
      clearDead(state.worldEnemies[enemy.id]);
    }
  }

  if (state.combat) {
    state.combat.enemyHp = 0;
    // Clear the player's active combat target and pending attack task. A slain
    // enemy must not remain the player's combat target: when it respawns the
    // player must manually re-target it instead of resuming auto-attacks on it.
    disengagePlayerCombat(state);
    state.activeTask = { kind: 'idle' };
  }
}

function handlePlayerDeath(state: GameState): void {
  state.stats.totalDeaths += 1;
  state.currentHp = state.skills.hitpoints.level;
  state.location = 'Oakhaven Keep';
  disengagePlayerCombat(state, { dropAllAggro: true });
  state.activeTask = { kind: 'idle' };
  state.eatCooldownTicks = 0;
  logEvent(
    state,
    'warning',
    'You were knocked out and respawned safely at Oakhaven Keep at full HP.'
  );
}

function performPlayerAttack(state: GameState, enemy: EnemyDef, rng: RngFn): boolean {
  const category = getAttackCategoryForStyle(state.combatStyle);
  const stance = getStanceBonuses(state.combatStyle);
  const bonuses = getEquipmentBonuses(state.equipment);
  let spellUsed: SpellDef | undefined;

  if (category === 'ranged') {
    const weapon = state.equipment.weapon ? getItemDef(state.equipment.weapon.itemId) : undefined;
    if (!weapon || weapon.attackCategory !== 'ranged') {
      const warn = 'Equip a bow to use Ranged combat.';
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      logEvent(state, 'warning', warn);
      return false;
    }
    const ammo = state.equipment.ammo;
    if (!ammo || ammo.quantity <= 0) {
      const warn = 'Out of arrows! Combat halted.';
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      logEvent(state, 'warning', warn);
      return false;
    }
    if (weapon.allowedAmmoIds && !weapon.allowedAmmoIds.includes(ammo.itemId)) {
      const ammoDef = getItemDef(ammo.itemId);
      const warn = `${ammoDef?.name ?? ammo.itemId} is incompatible with ${weapon.name}.`;
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      logEvent(state, 'warning', warn);
      return false;
    }
    // Consume 1 arrow per attack
    if (ammo.quantity <= 1) {
      state.equipment.ammo = null;
    } else {
      ammo.quantity -= 1;
    }
  } else if (category === 'magic') {
    const spell = getSpellDef(state.selectedSpell);
    if (!spell) {
      logEvent(state, 'warning', 'No spell selected.');
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      return false;
    }
    if (state.skills.magic.level < spell.levelReq) {
      const warn = `Requires Magic level ${spell.levelReq} to cast ${spell.name}.`;
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      logEvent(state, 'warning', warn);
      return false;
    }
    if (!hasItems(state.inventory, spell.runes)) {
      const warn = `Out of runes for ${spell.name}! Combat halted.`;
      state.activeTask = { kind: 'idle' };
      state.combat = null;
      logEvent(state, 'warning', warn);
      return false;
    }
    removeItems(state.inventory, spell.runes);
    spellUsed = spell;
  }

  let attackRoll: number;
  let maxHit: number;
  let enemyDefRoll: number;

  if (category === 'melee') {
    attackRoll = calculateAttackRoll(
      calculateEffectiveLevel(state.skills.attack.level, stance.attack, state.skillBoosts.attack),
      bonuses.meleeAttack
    );
    maxHit = calculateMaxHit(
      calculateEffectiveLevel(
        state.skills.strength.level,
        stance.strength,
        state.skillBoosts.strength
      ),
      bonuses.meleeStrength
    );
    enemyDefRoll = calculateDefenceRoll(
      calculateEffectiveLevel(enemy.stats.defence, 0),
      enemy.bonuses.meleeDefence
    );
  } else if (category === 'ranged') {
    attackRoll = calculateAttackRoll(
      calculateEffectiveLevel(state.skills.ranged.level, stance.attack, state.skillBoosts.ranged),
      bonuses.rangedAttack
    );
    maxHit = calculateMaxHit(
      calculateEffectiveLevel(
        state.skills.ranged.level,
        stance.strength,
        state.skillBoosts.ranged
      ),
      bonuses.rangedStrength
    );
    enemyDefRoll = calculateDefenceRoll(
      calculateEffectiveLevel(enemy.stats.defence, 0),
      enemy.bonuses.rangedDefence
    );
  } else {
    attackRoll = calculateAttackRoll(
      calculateEffectiveLevel(state.skills.magic.level, 0, state.skillBoosts.magic),
      bonuses.magicAttack
    );
    maxHit = calculateMagicMaxHit(spellUsed!.maxHit, bonuses.magicStrength);
    enemyDefRoll = calculateDefenceRoll(
      calculateEffectiveLevel(enemy.stats.magic, 0),
      enemy.bonuses.magicDefence
    );
  }

  if (state.activePrayers?.includes('clarity_of_thought')) {
    attackRoll = Math.floor(attackRoll * 1.15);
  }
  if (state.activePrayers?.includes('burst_of_strength')) {
    maxHit = Math.max(1, Math.floor(maxHit * 1.15));
  }

  // Provocation: the enemy becomes aggroed (and will retaliate) only on the
  // player's first actual attack roll, whether it hits or misses. Selecting
  // the target or walking into range does not by itself aggro a passive enemy.
  const combatKey = state.combat!.spawnId ?? state.combat!.enemyId;
  if (state.worldEnemies?.[combatKey]?.aggroed !== true) {
    setEnemyPursuitState(state, combatKey, enemy.id, true, true);
  }

  // Early-game tuning: reliable accuracy vs nearby weak enemies and a real
  // minimum hit for Bronze weapons, so Lv2–3 prey do not take forever to drop.
  const tuned = tuneStarterCombat(
    state,
    category,
    enemy,
    attackRoll,
    maxHit,
    enemyDefRoll
  );

  const hitChance = tuned.hitChance;
  const hit = rng() < hitChance;
  const rolledDamage = hit
    ? Math.max(1, Math.floor(rng() * (tuned.maxHit + 1)))
    : 0;
  const damage = hit ? Math.max(tuned.minDamage, rolledDamage) : 0;

  if (hit && damage > 0) {
    state.combat!.enemyHp = Math.max(0, state.combat!.enemyHp - damage);
    if (state.worldEnemies) {
      const key = state.combat!.spawnId ?? state.combat!.enemyId;
      if (state.worldEnemies[key]) {
        state.worldEnemies[key].currentHp = state.combat!.enemyHp;
      }
    }
    state.stats.totalDamageDealt += damage;
    logEvent(
      state,
      'combat',
      `You hit ${enemy.name} for ${damage} (${state.combat!.enemyHp}/${enemy.maxHp} HP left).`
    );
  } else {
    logEvent(state, 'combat', `You miss ${enemy.name}.`);
  }

  awardDamageXp(state, state.combatStyle, damage, spellUsed);

  if (state.combat && state.combat.enemyHp <= 0) {
    handleEnemyDeath(state, enemy, rng);
    return true;
  }
  return false;
}

/**
 * Computes an enemy's exact maximum hit using the same formula as `performEnemyAttack`.
 */
export function getEnemyMaxHit(enemy: EnemyDef): number {
  if (enemy.attackCategory === 'ranged') {
    return calculateMaxHit(
      calculateEffectiveLevel(enemy.stats.ranged, 0),
      enemy.bonuses.strengthBonus
    );
  }
  if (enemy.attackCategory === 'magic') {
    return calculateMaxHit(
      calculateEffectiveLevel(enemy.stats.magic, 0),
      enemy.bonuses.strengthBonus
    );
  }
  return calculateMaxHit(
    calculateEffectiveLevel(enemy.stats.strength, 0),
    enemy.bonuses.strengthBonus
  );
}

function performEnemyAttack(state: GameState, enemy: EnemyDef, rng: RngFn): void {
  const bonuses = getEquipmentBonuses(state.equipment);
  const stance = getStanceBonuses(state.combatStyle);
  const playerDefEff = calculateEffectiveLevel(
    state.skills.defence.level,
    stance.defence,
    state.skillBoosts.defence
  );

  let enemyAtkRoll: number;
  let playerDefRoll: number;
  let enemyMaxHit: number;

  if (enemy.attackCategory === 'ranged') {
    enemyAtkRoll = calculateAttackRoll(
      calculateEffectiveLevel(enemy.stats.ranged, 0),
      enemy.bonuses.attackBonus
    );
    playerDefRoll = calculateDefenceRoll(playerDefEff, bonuses.rangedDefence);
    enemyMaxHit = calculateMaxHit(
      calculateEffectiveLevel(enemy.stats.ranged, 0),
      enemy.bonuses.strengthBonus
    );
  } else if (enemy.attackCategory === 'magic') {
    enemyAtkRoll = calculateAttackRoll(
      calculateEffectiveLevel(enemy.stats.magic, 0),
      enemy.bonuses.attackBonus
    );
    const effMagicDef = Math.floor(
      (state.skills.magic.level + state.skillBoosts.magic) * 0.7 +
        (state.skills.defence.level + state.skillBoosts.defence) * 0.3
    );
    playerDefRoll = calculateDefenceRoll(
      calculateEffectiveLevel(effMagicDef, stance.defence),
      bonuses.magicDefence
    );
    enemyMaxHit = calculateMaxHit(
      calculateEffectiveLevel(enemy.stats.magic, 0),
      enemy.bonuses.strengthBonus
    );
  } else {
    enemyAtkRoll = calculateAttackRoll(
      calculateEffectiveLevel(enemy.stats.attack, 0),
      enemy.bonuses.attackBonus
    );
    playerDefRoll = calculateDefenceRoll(playerDefEff, bonuses.meleeDefence);
    enemyMaxHit = calculateMaxHit(
      calculateEffectiveLevel(enemy.stats.strength, 0),
      enemy.bonuses.strengthBonus
    );
  }

  if (state.activePrayers?.includes('thick_skin')) {
    playerDefRoll = Math.floor(playerDefRoll * 1.15);
  }

  if (enemy.attackCategory === 'melee' && state.activePrayers?.includes('protect_from_melee')) {
    logEvent(
      state,
      'combat',
      `Your Protect from Melee prayer completely blocks ${enemy.name}'s attack.`
    );
    return;
  }

  const hitChance = calculateHitChance(enemyAtkRoll, playerDefRoll);
  const hit = rng() < hitChance;
  const damage = hit ? Math.max(1, Math.floor(rng() * (enemyMaxHit + 1))) : 0;

  if (hit && damage > 0) {
    state.currentHp = Math.max(0, state.currentHp - damage);
    logEvent(
      state,
      'combat',
      `${enemy.name} hits you for ${damage} (${state.currentHp}/${state.skills.hitpoints.level} HP).`
    );
    if (state.currentHp <= 0) {
      handlePlayerDeath(state);
    }
  } else {
    logEvent(state, 'combat', `${enemy.name}'s attack misses you.`);
  }
}

export function stepCombatTick(state: GameState, rng: RngFn = Math.random): void {
  if (!state.combat || state.activeTask.kind !== 'combat') return;

  const enemy = getEnemyDef(state.combat.enemyId);
  if (!enemy) {
    state.combat = null;
    state.activeTask = { kind: 'idle' };
    return;
  }

  if (state.combat.respawnDelayTicks > 0) {
    state.combat.respawnDelayTicks -= 1;
    state.activeTask.ticksElapsed = ENEMY_RESPAWN_TICKS - state.combat.respawnDelayTicks;
    state.activeTask.ticksRequired = ENEMY_RESPAWN_TICKS;
    if (state.combat.respawnDelayTicks <= 0) {
      state.combat.enemyHp = enemy.maxHp;
      if (state.worldEnemies) {
        const key = state.combat.spawnId ?? enemy.id;
        if (state.worldEnemies[key]) {
          state.worldEnemies[key].currentHp = enemy.maxHp;
          state.worldEnemies[key].inCombat = true;
        }
      }
      state.combat.playerCooldownTicks = 1;
      state.combat.enemyCooldownTicks = 2;
      logEvent(state, 'combat', `A fresh ${enemy.name} approaches.`);
    }
    return;
  }

  // Smooth prayer drain during combat
  if (state.activePrayers && state.activePrayers.length > 0) {
    state.prayerDrainAccumulator = (state.prayerDrainAccumulator ?? 0) + state.activePrayers.length;
    while (state.prayerDrainAccumulator >= 6 && state.currentPrayer > 0) {
      state.currentPrayer -= 1;
      state.prayerDrainAccumulator -= 6;
    }
    if (state.currentPrayer <= 0) {
      state.currentPrayer = 0;
      state.activePrayers = [];
      state.prayerDrainAccumulator = 0;
      logEvent(
        state,
        'info',
        'You have run out of Prayer points! All prayers have been deactivated.'
      );
    }
  }

  const playerSpeed = getPlayerAttackSpeed(state);
  state.combat.playerCooldownTicks -= 1;
  state.combat.enemyCooldownTicks -= 1;
  state.activeTask.ticksRequired = playerSpeed;
  state.activeTask.ticksElapsed = Math.max(0, playerSpeed - state.combat.playerCooldownTicks);

  // The enemy only retaliates once it has been provoked by the player's first
  // attack roll. Before that, its cooldown ticks down but it does not strike.
  const combatKey = state.combat.spawnId ?? state.combat.enemyId;
  const worldEnemy = state.worldEnemies?.[combatKey];
  const enemyAggroed = worldEnemy?.aggroed === true;

  if (state.combat.playerCooldownTicks <= 0) {
    state.combat.playerCooldownTicks = playerSpeed;
    const killed = performPlayerAttack(state, enemy, rng);
    if (killed || !state.combat) return;
  }

  if (
    state.combat &&
    state.combat.enemyCooldownTicks <= 0 &&
    state.combat.enemyHp > 0 &&
    enemyAggroed
  ) {
    state.combat.enemyCooldownTicks = enemy.attackSpeedTicks;
    if (state.worldEnemies) {
      const key = state.combat.spawnId ?? state.combat.enemyId;
      if (state.worldEnemies[key]) {
        state.worldEnemies[key].attackCooldownTicks = enemy.attackSpeedTicks;
      }
    }
    performEnemyAttack(state, enemy, rng);
  } else if (state.combat && state.worldEnemies) {
    const key = state.combat.spawnId ?? state.combat.enemyId;
    if (state.worldEnemies[key]) {
      state.worldEnemies[key].attackCooldownTicks = state.combat.enemyCooldownTicks;
    }
  }
}

/**
 * Independent 0.6s tick loop for aggroed/chasing world enemies so they keep
 * swinging on schedule whenever in attack range — even while the player is
 * walking/fleeing (`state.activeTask.kind === 'idle'`).
 * Skips the enemy already processed by `stepCombatTick` on this same tick.
 */
export function stepChasingEnemiesTick(state: GameState, rng: RngFn = Math.random): void {
  if (!state.worldEnemies) return;
  const activeKey =
    state.activeTask.kind === 'combat' && state.combat
      ? (state.combat.spawnId ?? state.combat.enemyId)
      : null;

  for (const [key, we] of Object.entries(state.worldEnemies)) {
    if (activeKey && key === activeKey) {
      continue;
    }
    if (!we.aggroed || we.currentHp <= 0) {
      continue;
    }
    const enemy = getEnemyDef(we.enemyId);
    if (!enemy) continue;

    const currentCd = we.attackCooldownTicks ?? 1;
    const nextCd = currentCd - 1;
    we.attackCooldownTicks = nextCd;

    if (we.inAttackRange !== false && nextCd <= 0) {
      we.attackCooldownTicks = Math.max(1, enemy.attackSpeedTicks);
      // Auto-retaliate: an enemy that strikes an idle player with Auto-Retaliate
      // enabled is immediately engaged in return — the player targets and
      // attacks back instead of only taking the hit.
      if (state.autoRetaliate && state.activeTask.kind === 'idle' && state.currentHp > 0) {
        triggerEnemyAggro(state, we.enemyId, rng);
      }
      performEnemyAttack(state, enemy, rng);
      if (state.currentHp <= 0 || !we.aggroed) {
        return;
      }
    }
  }
}

/**
 * Regenerates 1 HP every 6 game ticks (3.6s) for each genuinely out-of-combat
 * world enemy (`!inCombat && !aggroed`) until they reach their maximum HP.
 */
export function stepEnemyRegeneration(state: GameState): void {
  if (!state.worldEnemies) return;
  const activeEnemyId =
    state.activeTask.kind === 'combat' && state.combat ? state.combat.enemyId : null;
  const activeSpawnId =
    state.activeTask.kind === 'combat' && state.combat ? state.combat.spawnId : null;

  for (const [key, enemyState] of Object.entries(state.worldEnemies)) {
    if (activeSpawnId && key === activeSpawnId) {
      continue;
    }
    if (!activeSpawnId && activeEnemyId && (key === activeEnemyId || enemyState.enemyId === activeEnemyId)) {
      continue;
    }
    if (enemyState.inCombat || enemyState.aggroed) {
      continue;
    }
    if (enemyState.currentHp > 0 && enemyState.currentHp < enemyState.maxHp) {
      enemyState.currentHp = Math.min(enemyState.maxHp, enemyState.currentHp + 1);
    }
  }
}
