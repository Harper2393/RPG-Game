import { describe, expect, it } from 'vitest';
import {
  BOOST_DECAY_INTERVAL_TICKS,
  POTION_COOLDOWN_TICKS,
  drinkPotion,
  getCombatPreview
} from '../src/engine/combat';
import { GameEngine } from '../src/engine/game';
import { addItem, findItemSlot } from '../src/engine/items';
import { createInitialGameState } from '../src/engine/state';

describe('Potions & Active Stat Boosts', () => {
  it('boosts combat effective levels, attack roll, and max hit when drinking stat potions', () => {
    const state = createInitialGameState();
    const before = getCombatPreview(state, 'goblin_raider');

    addItem(state.inventory, 'super_combat_potion', 1);
    const slot = findItemSlot(state.inventory, 'super_combat_potion');
    const drank = drinkPotion(state, slot);
    expect(drank.ok).toBe(true);
    expect(state.skillBoosts.attack).toBe(7);
    expect(state.skillBoosts.strength).toBe(7);
    expect(state.skillBoosts.defence).toBe(7);
    expect(state.potionCooldownTicks).toBe(POTION_COOLDOWN_TICKS);
    expect(state.inventory[slot]).toBeNull();

    const after = getCombatPreview(state, 'goblin_raider');
    expect(after.attackRoll).toBeGreaterThan(before.attackRoll);
    expect(after.maxHit).toBeGreaterThan(before.maxHit);
  });

  it('enforces 3-tick potion cooldown and caps hybrid/healing potions at maxHp', () => {
    const state = createInitialGameState();
    const engine = new GameEngine(state);
    state.currentHp = 4;
    addItem(state.inventory, 'healing_draught', 1);
    addItem(state.inventory, 'elder_elixir', 1);

    const healRes = engine.drink(findItemSlot(state.inventory, 'healing_draught'));
    expect(healRes.ok).toBe(true);
    expect(healRes.healed).toBe(6); // capped at maxHp 10
    expect(state.currentHp).toBe(10);

    // Immediately drinking again fails due to 3-tick cooldown
    const blocked = engine.drink(findItemSlot(state.inventory, 'elder_elixir'));
    expect(blocked.ok).toBe(false);

    engine.tick(POTION_COOLDOWN_TICKS);
    expect(state.potionCooldownTicks).toBe(0);

    state.currentHp = 2;
    const elixir = engine.drink(findItemSlot(state.inventory, 'elder_elixir'));
    expect(elixir.ok).toBe(true);
    expect(elixir.healed).toBe(8);
    expect(state.currentHp).toBe(10);
    expect(state.skillBoosts.ranged).toBe(6);
    expect(state.skillBoosts.magic).toBe(6);
  });

  it('decays active combat boosts toward 0 by 1 every 25 ticks', () => {
    const state = createInitialGameState();
    const engine = new GameEngine(state);
    addItem(state.inventory, 'attack_potion', 1);
    engine.drink(findItemSlot(state.inventory, 'attack_potion'));
    expect(state.skillBoosts.attack).toBe(4);

    engine.tick(BOOST_DECAY_INTERVAL_TICKS - 1);
    expect(state.skillBoosts.attack).toBe(4);

    engine.tick(1);
    expect(state.skillBoosts.attack).toBe(3);

    engine.tick(BOOST_DECAY_INTERVAL_TICKS * 5);
    expect(state.skillBoosts.attack).toBe(0);
  });

  it('rejects non-potion items cleanly', () => {
    const state = createInitialGameState();
    const res = drinkPotion(state, findItemSlot(state.inventory, 'cooked_shrimp'));
    expect(res.ok).toBe(false);
    expect(state.potionCooldownTicks).toBe(0);
  });
});
