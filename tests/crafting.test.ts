import { describe, expect, it } from 'vitest';
import { craftOne, startCrafting, stepCraftingTick } from '../src/engine/artisan';
import { addItem, countItem, getFreeSlots, removeItem } from '../src/engine/items';
import { createInitialGameState } from '../src/engine/state';
import { xpForLevel } from '../src/engine/xp';

describe('Crafting Skill Progression', () => {
  it('enforces Crafting level requirements and reusable tool checks (needle & chisel)', () => {
    const state = createInitialGameState();
    addItem(state.inventory, 'wolf_pelt', 2);
    addItem(state.inventory, 'thread', 2);
    addItem(state.inventory, 'uncut_sapphire', 1);

    // Level check (leather cowl requires Lv 5)
    expect(craftOne(state, 'craft_leather_cowl').ok).toBe(false);

    state.skills.crafting = { level: 25, xp: xpForLevel(25) };

    // Missing needle tool
    expect(craftOne(state, 'craft_leather_cowl').ok).toBe(false);
    addItem(state.inventory, 'needle', 1);
    const cowl = craftOne(state, 'craft_leather_cowl');
    expect(cowl.ok).toBe(true);
    expect(countItem(state.inventory, 'needle')).toBe(1); // reusable tool not consumed
    expect(countItem(state.inventory, 'thread')).toBe(1); // thread consumed
    expect(countItem(state.inventory, 'leather_cowl')).toBe(1);

    // Missing chisel tool for gem cutting
    expect(craftOne(state, 'cut_sapphire').ok).toBe(false);
    addItem(state.inventory, 'chisel', 1);
    const gem = craftOne(state, 'cut_sapphire');
    expect(gem.ok).toBe(true);
    expect(countItem(state.inventory, 'chisel')).toBe(1); // reusable tool not consumed
    expect(countItem(state.inventory, 'cut_sapphire')).toBe(1);
    expect(state.stats.totalCrafted).toBe(2);
  });

  it('crafts gem jewelry, arrow shafts, and arrows across tiers', () => {
    const state = createInitialGameState();
    state.skills.crafting = { level: 65, xp: xpForLevel(65) };

    // Arrow shafts + rune arrows
    addItem(state.inventory, 'normal_logs', 1);
    expect(craftOne(state, 'craft_arrow_shafts').ok).toBe(true);
    expect(countItem(state.inventory, 'arrow_shaft')).toBe(15);

    addItem(state.inventory, 'feather', 15);
    addItem(state.inventory, 'rune_arrowheads', 15);
    const arrows = craftOne(state, 'craft_rune_arrow');
    expect(arrows.ok).toBe(true);
    expect(countItem(state.inventory, 'rune_arrow')).toBe(15);
    expect(countItem(state.inventory, 'arrow_shaft')).toBe(0);

    // Sapphire ring
    addItem(state.inventory, 'gold_bar', 1);
    addItem(state.inventory, 'cut_sapphire', 1);
    const ring = craftOne(state, 'craft_sapphire_ring');
    expect(ring.ok).toBe(true);
    expect(countItem(state.inventory, 'sapphire_ring')).toBe(1);
    expect(state.skills.crafting.xp).toBeGreaterThan(xpForLevel(65));
  });

  it('stops tick-based crafting cleanly when ingredients run out or inventory cannot fit output', () => {
    const state = createInitialGameState();
    addItem(state.inventory, 'normal_logs', 1);
    // Fill all slots so replacing 1 log with 15 stackable arrow shafts works only if arrow_shaft fits (it replaces the log slot)
    while (getFreeSlots(state.inventory) > 0) {
      addItem(state.inventory, 'copper_ore', 1);
    }

    expect(startCrafting(state, 'craft_arrow_shafts').ok).toBe(true);
    stepCraftingTick(state);
    expect(state.activeTask.kind).toBe('crafting');
    stepCraftingTick(state);
    expect(countItem(state.inventory, 'arrow_shaft')).toBe(15);
    expect(state.activeTask.kind).toBe('idle');

    // Trying to craft leather cowl without space or needle fails cleanly
    removeItem(state.inventory, 'normal_logs', countItem(state.inventory, 'normal_logs'));
    expect(startCrafting(state, 'craft_leather_cowl').ok).toBe(false);
  });
});
