// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  EAT_COOLDOWN_TICKS,
  TICK_MS,
  calculateAttackRoll,
  calculateDefenceRoll,
  calculateEffectiveLevel,
  calculateHitChance,
  calculateMaxHit,
  eatFood,
  getCombatPreview,
  pickupGroundLoot,
  setAutoRetaliate,
  setCombatStyle,
  setSelectedSpell,
  startCombat,
  stepChasingEnemiesTick,
  stepCombatTick,
  stopActiveTask,
  triggerEnemyAggro
} from '../src/engine/combat';
import { equipItem } from '../src/engine/equipment';
import { GameEngine } from '../src/engine/game';
import { addItem, countItem, findItemSlot } from '../src/engine/items';
import { SceneShell } from '../src/renderer/SceneShell';
import { createInitialGameState } from '../src/engine/state';
import { xpForLevel } from '../src/engine/xp';

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

describe('Tick-Based Combat', () => {
  function engineAt(pos: { x: number; y: number; z: number }, rng = () => 0.0) {
    const state = createInitialGameState();
    state.playerX = pos.x;
    state.playerY = pos.y;
    state.playerZ = pos.z;
    return { state, engine: new GameEngine(state, rng) };
  }

  it('computes OSRS accuracy, attack/defence rolls, hit chance, and max hit formulas', () => {
    const effAtk = calculateEffectiveLevel(20, 3);
    expect(effAtk).toBe(31);

    const atkRoll = calculateAttackRoll(effAtk, 18);
    const defRoll = calculateDefenceRoll(calculateEffectiveLevel(10, 0), 5);
    expect(atkRoll).toBe(31 * 82);
    expect(defRoll).toBe(18 * 69);

    // atk > def formula: 1 - (def + 2) / (2 * (atk + 1))
    const hiChance = calculateHitChance(atkRoll, defRoll);
    expect(hiChance).toBeCloseTo(1 - (defRoll + 2) / (2 * (atkRoll + 1)), 6);

    // atk <= def formula: atk / (2 * (def + 1))
    const loChance = calculateHitChance(500, 2000);
    expect(loChance).toBeCloseTo(500 / (2 * 2001), 6);

    expect(calculateHitChance(0, 100)).toBe(0);
    expect(calculateHitChance(999999, 0)).toBeGreaterThan(0.99);
    expect(calculateHitChance(999999, 0)).toBeLessThanOrEqual(1);

    expect(calculateMaxHit(calculateEffectiveLevel(1, 0), 6)).toBe(
      Math.max(1, Math.floor(0.5 + (9 * 70) / 640))
    );
    expect(calculateMaxHit(calculateEffectiveLevel(60, 3), 64)).toBe(
      Math.floor(0.5 + (71 * 128) / 640)
    );
  });

  it('supports melee styles and awards Attack, Strength, Defence, Controlled, and Hitpoints XP', () => {
    const styles = [
      { style: 'accurate', expectedSkill: 'attack' },
      { style: 'aggressive', expectedSkill: 'strength' },
      { style: 'defensive', expectedSkill: 'defence' }
    ] as const;

    for (const { style, expectedSkill } of styles) {
      const state = createInitialGameState();
      state.skills.attack = { level: 30, xp: xpForLevel(30) };
      state.skills.strength = { level: 30, xp: xpForLevel(30) };
      setCombatStyle(state, style);
      const startSkillXp = state.skills[expectedSkill].xp;
      const startHpXp = state.skills.hitpoints.xp;

      startCombat(state, 'field_rat');
      stepCombatTick(state, seqRng([0.0, 0.99, 0.99]));

      expect(state.stats.totalDamageDealt).toBeGreaterThan(0);
      expect(state.skills[expectedSkill].xp).toBeCloseTo(
        startSkillXp + 4 * state.stats.totalDamageDealt,
        2
      );
      expect(state.skills.hitpoints.xp).toBeCloseTo(
        startHpXp + 1.33 * state.stats.totalDamageDealt,
        2
      );
    }

    const controlled = createInitialGameState();
    controlled.skills.attack = { level: 25, xp: xpForLevel(25) };
    controlled.skills.strength = { level: 25, xp: xpForLevel(25) };
    const atkBefore = controlled.skills.attack.xp;
    const strBefore = controlled.skills.strength.xp;
    const defBefore = controlled.skills.defence.xp;
    setCombatStyle(controlled, 'controlled');
    startCombat(controlled, 'goblin_raider');
    stepCombatTick(controlled, seqRng([0.0, 0.99, 0.99]));
    expect(controlled.skills.attack.xp).toBeGreaterThan(atkBefore);
    expect(controlled.skills.strength.xp).toBeGreaterThan(strBefore);
    expect(controlled.skills.defence.xp).toBeGreaterThan(defBefore);
  });

  it('consumes compatible arrows in Ranged combat and halts when out of ammo', () => {
    const state = createInitialGameState();
    const bowSlot = findItemSlot(state.inventory, 'shortbow');
    expect(equipItem(state, bowSlot).ok).toBe(true);
    state.equipment.ammo = { itemId: 'bronze_arrow', quantity: 1 };
    setCombatStyle(state, 'ranged_accurate');

    startCombat(state, 'goblin_raider');
    stepCombatTick(state, seqRng([0.0, 0.5, 0.99]));
    expect(state.equipment.ammo).toBeNull();
    expect(state.skills.ranged.xp).toBeGreaterThan(0);

    // Next player attack after cooldown with no arrows should halt combat safely
    state.combat!.playerCooldownTicks = 1;
    stepCombatTick(state, seqRng([0.0, 0.5, 0.99]));
    expect(state.activeTask.kind).toBe('idle');
    expect(state.combat).toBeNull();
    expect(state.events.some((e) => e.message.toLowerCase().includes('out of arrows'))).toBe(true);
  });

  it('rejects incompatible arrow tiers for Oak Shortbow', () => {
    const state = createInitialGameState();
    const bowSlot = findItemSlot(state.inventory, 'shortbow');
    equipItem(state, bowSlot);
    state.equipment.ammo = { itemId: 'mithril_arrow', quantity: 10 };
    setCombatStyle(state, 'ranged_accurate');

    startCombat(state, 'field_rat');
    stepCombatTick(state, seqRng([0.0, 0.5]));
    expect(state.activeTask.kind).toBe('idle');
    expect(state.events.some((e) => e.message.toLowerCase().includes('incompatible'))).toBe(true);
  });

  it('consumes runes on Magic casts, grants base cast XP even on miss, and checks Magic level', () => {
    const state = createInitialGameState();
    const airBefore = countItem(state.inventory, 'air_rune');
    const mindBefore = countItem(state.inventory, 'mind_rune');
    setCombatStyle(state, 'magic_autocast');
    setSelectedSpell(state, 'wind_strike');

    startCombat(state, 'field_rat');
    // Force a miss (rng=0.99) — Wind Strike still consumes runes and awards baseCastXp (5.5)
    stepCombatTick(state, seqRng([0.99, 0.99]));
    expect(countItem(state.inventory, 'air_rune')).toBe(airBefore - 1);
    expect(countItem(state.inventory, 'mind_rune')).toBe(mindBefore - 1);
    expect(state.skills.magic.xp).toBeCloseTo(5.5, 2);

    // Selecting higher-tier spell without Magic level halts cast safely
    setSelectedSpell(state, 'fire_blast');
    state.combat!.playerCooldownTicks = 1;
    stepCombatTick(state, seqRng([0.0, 0.99]));
    expect(state.activeTask.kind).toBe('idle');
    expect(state.events.some((e) => e.message.includes('Requires Magic level 30'))).toBe(true);
  });

  it('halts Magic combat cleanly when required runes run out', () => {
    const state = createInitialGameState();
    setCombatStyle(state, 'magic_autocast');
    setSelectedSpell(state, 'wind_strike');

    // Clear all mind runes so Wind Strike cannot be cast
    state.inventory = state.inventory.map((slot) =>
      slot?.itemId === 'mind_rune' ? null : slot
    );

    startCombat(state, 'field_rat');
    stepCombatTick(state, seqRng([0.0, 0.99]));
    expect(state.activeTask.kind).toBe('idle');
    expect(state.combat).toBeNull();
    expect(state.events.some((e) => e.message.toLowerCase().includes('out of runes'))).toBe(true);
  });

  it('heals with food up to maxHp and enforces a 3-tick eat cooldown', () => {
    const state = createInitialGameState();
    state.currentHp = 8;
    const shrimpSlot = findItemSlot(state.inventory, 'cooked_shrimp');
    expect(shrimpSlot).toBeGreaterThanOrEqual(0);

    const first = eatFood(state, shrimpSlot);
    expect(first.ok).toBe(true);
    expect(first.healed).toBe(2); // clamped to maxHp=10 even though shrimp heals 3
    expect(state.currentHp).toBe(10);
    expect(state.eatCooldownTicks).toBe(EAT_COOLDOWN_TICKS);

    // Immediately eating again fails due to cooldown
    const nextSlot = findItemSlot(state.inventory, 'cooked_shrimp');
    const blocked = eatFood(state, nextSlot);
    expect(blocked.ok).toBe(false);

    // Advance 3 ticks via GameEngine real-time advanceTime
    const engine = new GameEngine(state);
    expect(engine.advanceTime(TICK_MS * 3)).toBe(3);
    expect(state.eatCooldownTicks).toBe(0);

    state.currentHp = 5;
    const second = eatFood(state, nextSlot);
    expect(second.ok).toBe(true);
    expect(second.healed).toBe(3);
    expect(state.currentHp).toBe(8);
  });

  it('kills enemies, drops ground loot, picks it up, increments kill count, and respawns enemy', () => {
    const state = createInitialGameState();
    state.skills.attack = { level: 50, xp: xpForLevel(50) };
    state.skills.strength = { level: 70, xp: xpForLevel(70) };
    const coinsBefore = countItem(state.inventory, 'coins');

    startCombat(state, 'field_rat');
    stepCombatTick(state, seqRng([0.0, 0.99, 0.0, 0.0]));

    expect(state.killCounts.field_rat).toBe(1);
    expect(state.groundLoot.length).toBeGreaterThan(0);
    expect(countItem(state.inventory, 'coins')).toBe(coinsBefore);
    // The slain enemy is no longer the player's combat target and the combat
    // task is cleared: it must be manually re-targeted when it respawns instead
    // of the player resuming auto-attacks on it.
    expect(state.combat).toBeNull();
    expect(state.activeTask.kind).toBe('idle');
    // The world enemy stays dead (HP 0) until the player re-engages.
    expect(state.worldEnemies['field_rat']?.currentHp).toBe(0);
    expect(state.worldEnemies['field_rat']?.inCombat).toBe(false);

    // Full inventory rejects picking up non-stackable loot safely
    const fullState = createInitialGameState();
    fullState.inventory = fullState.inventory.map((_, idx) => ({ itemId: 'bronze_sword', quantity: 1 + (idx * 0) }));
    fullState.groundLoot.push({ id: 1, itemId: 'bronze_dagger', quantity: 1, spawnedAtTick: 0 });
    const rejected = pickupGroundLoot(fullState, 1);
    expect(rejected.ok).toBe(false);
    expect(fullState.groundLoot.length).toBe(1);

    // Picking up dropped loot transfers to inventory and clears groundLoot
    const ids = state.groundLoot.map((l) => l.id);
    for (const id of ids) {
      expect(pickupGroundLoot(state, id).ok).toBe(true);
    }
    expect(state.groundLoot.length).toBe(0);
    expect(countItem(state.inventory, 'coins')).toBeGreaterThan(coinsBefore);

    // Stepping ticks no longer auto-resumes combat on the dead enemy.
    stepCombatTick(state, seqRng([0.5]));
    expect(state.combat).toBeNull();
    expect(state.activeTask.kind).toBe('idle');

    // Re-engaging the enemy restores it to full HP (engine-side respawn on re-target).
    startCombat(state, 'field_rat');
    expect(state.combat?.enemyHp).toBe(5);
    stopActiveTask(state);
  });

  it('defaults autoRetaliate to true and honors triggerEnemyAggro toggle', () => {
    const state = createInitialGameState();
    expect(state.autoRetaliate).toBe(true);

    const engaged = triggerEnemyAggro(state, 'field_rat');
    expect(engaged.retaliated).toBe(true);
    expect(state.activeTask.kind).toBe('combat');

    const calm = createInitialGameState();
    setAutoRetaliate(calm, false);
    expect(calm.autoRetaliate).toBe(false);
    const ignored = triggerEnemyAggro(calm, 'goblin_raider');
    expect(ignored.retaliated).toBe(false);
    expect(calm.activeTask.kind).toBe('idle');
    expect(calm.events.some((e) => e.message.includes('attacks you'))).toBe(true);
  });

  it('auto-retaliates when an aggroed enemy attacks an idle player', () => {
    const state = createInitialGameState();
    expect(state.autoRetaliate).toBe(true);
    state.worldEnemies['field_rat'] = {
      enemyId: 'field_rat',
      currentHp: 5,
      maxHp: 5,
      inCombat: true,
      aggroed: true,
      inAttackRange: true,
      attackCooldownTicks: 1
    };

    // Enemy's cooldown is ready and it is in attack range: it strikes the idle
    // player, and Auto-Retaliate makes the player strike back.
    stepChasingEnemiesTick(state, seqRng([0.0]));
    expect(state.activeTask.kind).toBe('combat');
    expect(state.combat?.enemyId).toBe('field_rat');

    // With Auto-Retaliate off the player takes the hit but does not fight back.
    const calm = createInitialGameState();
    setAutoRetaliate(calm, false);
    calm.worldEnemies['field_rat'] = {
      enemyId: 'field_rat',
      currentHp: 5,
      maxHp: 5,
      inCombat: true,
      aggroed: true,
      inAttackRange: true,
      attackCooldownTicks: 1
    };
    stepChasingEnemiesTick(calm, seqRng([0.0]));
    expect(calm.activeTask.kind).toBe('idle');
    expect(calm.combat).toBeNull();
  });

  it('respawns player safely at Oakhaven Keep at full HP on death', () => {
    const state = createInitialGameState();
    state.currentHp = 1;
    addItem(state.inventory, 'coins', 5);
    startCombat(state, 'ironcrag_guard');
    // Enemies only retaliate once provoked by the player's first attack roll.
    // Simulate that provocation so the guard's counter-attack can fire here.
    state.worldEnemies['ironcrag_guard']!.aggroed = true;
    state.worldEnemies['ironcrag_guard']!.inCombat = true;
    state.combat!.playerCooldownTicks = 99;
    state.combat!.enemyCooldownTicks = 1;

    // Force enemy hit with max roll
    stepCombatTick(state, seqRng([0.0, 0.99]));
    expect(state.stats.totalDeaths).toBe(1);
    expect(state.currentHp).toBe(state.skills.hitpoints.level);
    expect(state.location).toBe('Oakhaven Keep');
    expect(state.activeTask.kind).toBe('idle');
    expect(state.combat).toBeNull();
  });

  describe('Delayed aggression on first attack roll', () => {
    function combatState() {
      const state = createInitialGameState();
      state.skills.attack = { level: 30, xp: xpForLevel(30) };
      state.skills.strength = { level: 30, xp: xpForLevel(30) };
      setCombatStyle(state, 'accurate');
      return state;
    }

    it('does not aggro a passive enemy on select; aggroes on the first attack roll (hit)', () => {
      const state = combatState();
      startCombat(state, 'field_rat');

      const key = 'field_rat';
      expect(state.activeTask.kind).toBe('combat');
      // Selection / entering combat must not provoke a passive enemy.
      expect(state.worldEnemies[key]?.aggroed).toBe(false);
      expect(state.worldEnemies[key]?.inCombat).toBe(false);

      // First attack roll (a hit) provokes aggression.
      stepCombatTick(state, seqRng([0.0, 0.99]));
      expect(state.worldEnemies[key]!.aggroed).toBe(true);
      expect(state.worldEnemies[key]!.inCombat).toBe(true);
    });

    it('provokes aggression on a missed first attack roll too', () => {
      const state = combatState();
      // Strip attack bonuses and use a defensive stance so the roll reliably misses.
      state.skills.attack = { level: 1, xp: 0 };
      state.equipment.weapon = null;
      state.equipment.shield = null;
      state.equipment.cape = null;
      setCombatStyle(state, 'defensive');

      startCombat(state, 'field_rat');
      expect(state.worldEnemies['field_rat']?.aggroed).toBe(false);

      // rng = 0.99 is above the hit chance -> a miss, but it still provokes.
      stepCombatTick(state, seqRng([0.99, 0.99]));
      expect(
        state.events.some((e) => e.message.includes('You miss'))
      ).toBe(true);
      expect(state.worldEnemies['field_rat']!.aggroed).toBe(true);
      expect(state.worldEnemies['field_rat']!.inCombat).toBe(true);
    });

    it('does not retaliate before the first attack roll, then retaliates after', () => {
      const state = combatState();
      state.skills.defence = { level: 1, xp: 0 };
      // Strip defence gear so a weak field_rat can hit back reliably.
      state.equipment.weapon = null;
      state.equipment.shield = null;
      state.equipment.cape = null;
      state.currentHp = state.skills.hitpoints.level;

      startCombat(state, 'field_rat');
      const key = 'field_rat';
      const hpBefore = state.currentHp;
      expect(state.worldEnemies[key]?.aggroed).toBe(false);

      // Tick 1: the first attack roll executes, but the enemy must not
      // retaliate before it has been provoked.
      stepCombatTick(state, seqRng([0.0]));
      expect(state.currentHp).toBe(hpBefore); // no pre-roll retaliation
      expect(state.worldEnemies[key]!.aggroed).toBe(true);

      // Tick 2: now aggroed and cooldown expired -> enemy retaliation lands.
      state.combat!.enemyCooldownTicks = 0;
      stepCombatTick(state, seqRng([0.0, 0.0]));
      expect(state.currentHp).toBeLessThan(hpBefore);
    });

    it('leaves a passive enemy completely unaggroed when cancelled before the first swing', () => {
      const state = combatState();
      startCombat(state, 'field_rat');

      const key = 'field_rat';
      expect(state.activeTask.kind).toBe('combat');
      expect(state.worldEnemies[key]?.aggroed).toBe(false);

      // Player walks away / cancels before the first swing lands (no ticks run).
      stopActiveTask(state);

      expect(state.activeTask.kind).toBe('idle');
      expect(state.combat).toBeNull();
      // No attack roll ever executed -> enemy remains completely unaggroed.
      expect(state.worldEnemies[key]?.aggroed).toBe(false);
      expect(state.worldEnemies[key]?.inCombat).toBe(false);
    });

    it('still runs normal combat: the player damages the enemy on the first swing', () => {
      const state = combatState();
      state.skills.attack = { level: 50, xp: xpForLevel(50) };
      state.skills.strength = { level: 70, xp: xpForLevel(70) };

      startCombat(state, 'field_rat');
      const hpBefore = state.combat!.enemyHp;
      // rng = 0.0 hits and deals minimum damage (1) without killing, so
      // handleEnemyDeath does not clear the aggro that the first roll set.
      stepCombatTick(state, seqRng([0.0, 0.0]));
      expect(state.combat!.enemyHp).toBeLessThan(hpBefore);
      expect(state.worldEnemies['field_rat']?.aggroed).toBe(true);
    });
  });

  describe('Strict 3D tile-distance combat gating', () => {
    it('never deals melee damage when the target is out of weapon range (~1.8 tiles)', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      // ~28 tiles away: far outside melee range.
      engine.setEnemyPosition('field_rat', 20, 0, 20);
      engine.startCombat('field_rat');

      const hpBefore = state.combat!.enemyHp;
      const dmgBefore = state.stats.totalDamageDealt;
      engine.tick(1);

      expect(state.combat!.enemyHp).toBe(hpBefore);
      expect(state.stats.totalDamageDealt).toBe(dmgBefore);
      expect(state.combat).not.toBeNull(); // combat stays active, paused until in range
    });

    it('deals melee damage when the target is within weapon range (~1.8 tiles)', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      state.skills.attack = { level: 50, xp: xpForLevel(50) };
      state.skills.strength = { level: 70, xp: xpForLevel(70) };
      // ~1.4 tiles away: inside melee range.
      engine.setEnemyPosition('field_rat', 1, 0, 1);
      engine.startCombat('field_rat');

      const hpBefore = state.combat!.enemyHp;
      engine.tick(1);

      expect(state.combat!.enemyHp).toBeLessThan(hpBefore);
      expect(state.stats.totalDamageDealt).toBeGreaterThan(0);
    });

    it('never deals ranged damage when the target is out of weapon range (~7 tiles)', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      state.equipment.weapon = { itemId: 'shortbow', quantity: 1 };
      state.equipment.ammo = { itemId: 'bronze_arrow', quantity: 5 };
      setCombatStyle(state, 'ranged_accurate');
      // ~28 tiles away: far outside ranged range.
      engine.setEnemyPosition('goblin_raider', 20, 0, 20);
      engine.startCombat('goblin_raider');

      const hpBefore = state.combat!.enemyHp;
      const ammoBefore = state.equipment.ammo!.quantity;
      const dmgBefore = state.stats.totalDamageDealt;
      engine.tick(1);

      expect(state.combat!.enemyHp).toBe(hpBefore);
      expect(state.equipment.ammo!.quantity).toBe(ammoBefore); // no arrow consumed
      expect(state.stats.totalDamageDealt).toBe(dmgBefore);
    });

    it('deals ranged damage and consumes an arrow when the target is within weapon range (~7 tiles)', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      state.equipment.weapon = { itemId: 'shortbow', quantity: 1 };
      state.equipment.ammo = { itemId: 'bronze_arrow', quantity: 5 };
      setCombatStyle(state, 'ranged_accurate');
      // ~1.4 tiles away: inside ranged range.
      engine.setEnemyPosition('goblin_raider', 1, 0, 1);
      engine.startCombat('goblin_raider');

      const hpBefore = state.combat!.enemyHp;
      const ammoBefore = state.equipment.ammo!.quantity;
      engine.tick(1);

      expect(state.combat!.enemyHp).toBeLessThan(hpBefore);
      expect(state.equipment.ammo!.quantity).toBe(ammoBefore - 1);
      expect(state.skills.ranged.xp).toBeGreaterThan(0);
    });

    it('does not let an out-of-range enemy retaliate while the player is in combat', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      state.skills.defence = { level: 1, xp: 0 };
      state.equipment.weapon = null;
      state.equipment.shield = null;
      state.equipment.cape = null;
      state.currentHp = state.skills.hitpoints.level;
      // Aggroed enemy ready to strike, but out of range.
      state.worldEnemies['field_rat'] = {
        enemyId: 'field_rat',
        currentHp: 5,
        maxHp: 5,
        inCombat: true,
        aggroed: true,
        inAttackRange: false,
        attackCooldownTicks: 0
      };
      state.combat = {
        enemyId: 'field_rat',
        enemyHp: 5,
        enemyMaxHp: 5,
        playerCooldownTicks: 1,
        enemyCooldownTicks: 0,
        respawnDelayTicks: 0,
        spawnId: 'field_rat'
      };
      state.activeTask = {
        kind: 'combat',
        enemyId: 'field_rat',
        ticksElapsed: 0,
        ticksRequired: 1
      };
      engine.setEnemyPosition('field_rat', 20, 0, 20);

      const hpBefore = state.currentHp;
      engine.tick(1);

      expect(state.currentHp).toBe(hpBefore); // no out-of-range retaliation
      expect(state.combat).not.toBeNull(); // still engaged, paused until in range
    });

    it('does not let an out-of-range enemy attack an idle player', () => {
      const state = createInitialGameState();
      state.worldEnemies['field_rat'] = {
        enemyId: 'field_rat',
        currentHp: 5,
        maxHp: 5,
        inCombat: true,
        aggroed: true,
        inAttackRange: false,
        attackCooldownTicks: 1
      };
      state.currentHp = state.skills.hitpoints.level;
      const hpBefore = state.currentHp;

      stepChasingEnemiesTick(state, () => 0.0);

      expect(state.currentHp).toBe(hpBefore);
      expect(state.activeTask.kind).toBe('idle');
    });
  });

  describe('Enemy death wipes combat target and aggro state', () => {
    it('wipes the player combat target and the slain enemy aggro on death', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      state.skills.attack = { level: 50, xp: xpForLevel(50) };
      state.skills.strength = { level: 70, xp: xpForLevel(70) };
      engine.setEnemyPosition('field_rat', 1, 0, 1);
      engine.startCombat('field_rat');

      // Wound to 1 HP so the next swing kills it.
      state.combat!.enemyHp = 1;
      state.worldEnemies['field_rat']!.currentHp = 1;
      engine.tick(1);

      // The slain enemy is no longer the player's combat target.
      expect(state.combat).toBeNull();
      expect(state.activeTask.kind).toBe('idle');
      // Enemy aggro/combat state is wiped.
      const we = state.worldEnemies['field_rat'];
      expect(we!.currentHp).toBe(0);
      expect(we!.aggroed).toBe(false);
      expect(we!.inCombat).toBe(false);
      expect(we!.inAttackRange).toBe(false);
    });

    it('keeps a killed field rat passive so it never re-engages on respawn', () => {
      const { state, engine } = engineAt({ x: 0, y: 0, z: 0 });
      engine.setEnemyPosition('field_rat', 1, 0, 1);
      engine.startCombat('field_rat');

      state.combat!.enemyHp = 1;
      state.worldEnemies['field_rat'].currentHp = 1;
      engine.tick(1); // kill it

      expect(state.combat).toBeNull();
      expect(state.activeTask.kind).toBe('idle');
      expect(state.worldEnemies['field_rat'].currentHp).toBe(0);
      expect(state.worldEnemies['field_rat'].aggroed).toBe(false);
      expect(state.worldEnemies['field_rat'].inCombat).toBe(false);

      // Respawn at full HP must remain passive; aggro is not restored.
      state.worldEnemies['field_rat'].currentHp = state.worldEnemies['field_rat'].maxHp;
      expect(state.worldEnemies['field_rat'].aggroed).toBe(false);
      expect(state.worldEnemies['field_rat'].inCombat).toBe(false);

      // Selecting/respawning a field rat does not pre-aggro it; only the first
      // attack roll provokes aggression.
      engine.startCombat('field_rat');
      expect(state.worldEnemies['field_rat'].aggroed).toBe(false);
      expect(state.worldEnemies['field_rat'].inCombat).toBe(false);
      expect(state.combat!.enemyHp).toBe(state.worldEnemies['field_rat'].maxHp);
    });
  });

  describe('Death / respawn lifecycle (OSRS instance identity)', () => {
    it('a killed field rat respawns with a fresh instance id and zero combat/aggro', () => {
      const container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
      document.body.appendChild(container);
      const shell = new SceneShell(container);

      try {
        const state = createInitialGameState();
        state.playerX = 0;
        state.playerY = 0;
        state.playerZ = 0;
        state.skills.attack = { level: 50, xp: xpForLevel(50) };
        state.skills.strength = { level: 70, xp: xpForLevel(70) };
        const engine = new GameEngine(state, seqRng([0.0, 0.99]));
        engine.setEnemyPosition('rat_1', 1, 0, 1); // in melee range of the player at (0, 0, 0)

        // First life: stable spawn id, generation 0.
        const before = shell.getMonsterInstance('rat_1')!;
        expect(before.spawnId).toBe('rat_1');
        expect(before.spawnGeneration).toBe(0);
        expect(before.instanceId).toBe('rat_1');

        engine.startCombat('field_rat', 'rat_1');
        engine.tick(1); // lethal hit: field rat maxHp is 3

        // Death wipes the player's combat target and the slain enemy's aggro.
        expect(state.combat).toBeNull();
        expect(state.activeTask.kind).toBe('idle');
        expect(state.worldEnemies['rat_1']!.currentHp).toBe(0);
        expect(state.worldEnemies['rat_1']!.aggroed).toBe(false);
        expect(state.worldEnemies['rat_1']!.inCombat).toBe(false);

        // Scene marks it dead and starts the level-scaled respawn timer.
        shell.syncState(state);
        const dying = shell.getMonsterInstance('rat_1')!;
        expect(dying.isDead).toBe(true);
        expect(dying.respawnTimer).toBeGreaterThan(0);

        // Advance the scene render loop past the field rat's ~15s respawn timer.
        let resurrected = dying;
        for (let i = 0; i < 300 && resurrected.isDead; i++) {
          shell.render(100);
          resurrected = shell.getMonsterInstance('rat_1')!;
        }
        expect(resurrected.isDead).toBe(false);

        // Respawn: fresh instance identity at home coords, wiped aggro.
        expect(resurrected.spawnGeneration).toBe(1);
        expect(resurrected.instanceId).not.toBe('rat_1');
        expect(resurrected.instanceId).toBe('rat_1:gen1');
        expect(resurrected.curX).toBeCloseTo(18.0);
        expect(resurrected.curZ).toBeCloseTo(-24.0);

        // Zero combat / aggro on the new life: passive field rat never re-engages.
        const we = state.worldEnemies['rat_1']!;
        expect(we.currentHp).toBe(we.maxHp);
        expect(we.aggroed).toBe(false);
        expect(we.inCombat).toBe(false);
        expect(we.inAttackRange).toBe(false);
        expect(we.attackCooldownTicks).toBeUndefined();
        expect(state.combat).toBeNull();
        expect(state.activeTask.kind).toBe('idle');
        expect(shell.getTargetState().targetedSpawnId).toBeNull();
      } finally {
        shell.dispose();
        container.remove();
      }
    });
  });

  describe('Early-game combat pacing', () => {
    function ticksToKill(enemyId: string): number {
      const state = createInitialGameState();
      setCombatStyle(state, 'accurate');
      startCombat(state, enemyId);
      let ticks = 0;
      while (state.combat && state.combat.enemyHp > 0 && ticks < 200) {
        stepCombatTick(state, () => 0.5);
        ticks += 1;
      }
      return ticks;
    }

    it('drops Lv2–3 enemies in roughly 6–10 seconds with starter Bronze gear', () => {
      for (const enemyId of ['field_rat', 'goblin', 'meadow_cow']) {
        const seconds = ticksToKill(enemyId) * (TICK_MS / 1000);
        // 2–3 hits at 2.4s per Bronze swing, plus the opening tick.
        expect(seconds, enemyId).toBeGreaterThanOrEqual(5);
        expect(seconds, enemyId).toBeLessThanOrEqual(10);
      }
    });

    it('gives Bronze a minimum max hit and reliable accuracy vs early enemies', () => {
      const state = createInitialGameState();
      setCombatStyle(state, 'accurate');
      const preview = getCombatPreview(state, 'field_rat');
      expect(preview.maxHit).toBe(2);
      expect(preview.hitChance).toBeGreaterThan(0.99);
    });

    it('keeps late-game Bronze on the standard max hit and accuracy formulas', () => {
      const state = createInitialGameState();
      const preview = getCombatPreview(state, 'goblin_raider');
      expect(preview.maxHit).toBe(1);
      expect(preview.hitChance).toBeLessThan(0.99);
    });
  });
});
