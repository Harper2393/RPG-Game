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
});
