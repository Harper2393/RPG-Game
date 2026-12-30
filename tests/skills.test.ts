import { describe, expect, it } from 'vitest';
import { getCookingRecipeDef } from '../src/data/skillsData';
import {
  calculateBurnChance,
  cookOne,
  forgeOne,
  smeltOne
} from '../src/engine/artisan';
import {
  computeGatheringTicks,
  startGathering,
  stepGatheringTick
} from '../src/engine/gathering';
import { addItem, countItem, getFreeSlots, removeItem } from '../src/engine/items';
import { createInitialGameState } from '../src/engine/state';
import { GATHERING_NODES_DATA, getGatheringNodeDef } from '../src/data/skillsData';
import { xpForLevel } from '../src/engine/xp';

describe('Gathering & Artisan Skills', () => {
  it('enforces level requirements and tool checks for Woodcutting, Mining, and Fishing', () => {
    const state = createInitialGameState();

    // Level checks
    expect(startGathering(state, 'oak_tree').ok).toBe(false);
    expect(startGathering(state, 'iron_rock').ok).toBe(false);
    expect(startGathering(state, 'trout_spot').ok).toBe(false);

    // Missing tool checks
    removeItem(state.inventory, 'bronze_axe', 1);
    expect(startGathering(state, 'normal_tree').ok).toBe(false);
    removeItem(state.inventory, 'bronze_pickaxe', 1);
    expect(startGathering(state, 'copper_rock').ok).toBe(false);
    removeItem(state.inventory, 'small_fishing_net', 1);
    expect(startGathering(state, 'shrimp_spot').ok).toBe(false);
  });

  it('gives higher-tier tools a tick speed bonus and stops cleanly when inventory is full', () => {
    const normalTree = getGatheringNodeDef('normal_tree')!;
    expect(computeGatheringTicks(normalTree, 1)).toBe(4);
    expect(computeGatheringTicks(normalTree, 2)).toBe(3);
    expect(computeGatheringTicks(normalTree, 4)).toBe(2);

    const state = createInitialGameState();
    // Fill all but 1 slot
    while (getFreeSlots(state.inventory) > 1) {
      addItem(state.inventory, 'normal_logs', 1);
    }
    expect(getFreeSlots(state.inventory)).toBe(1);

    expect(startGathering(state, 'normal_tree').ok).toBe(true);
    const logsBefore = countItem(state.inventory, 'normal_logs');

    // Run 4 ticks with guaranteed success rng() = 0.0
    for (let i = 0; i < 4; i++) {
      stepGatheringTick(state, () => 0.0);
    }

    expect(countItem(state.inventory, 'normal_logs')).toBe(logsBefore + 1);
    expect(state.skills.woodcutting.xp).toBe(25);
    expect(getFreeSlots(state.inventory)).toBe(0);
    expect(state.activeTask.kind).toBe('idle');
  });

  it('decreases Cooking burn chance to 0% at stop-burn level and grants 0 XP for burnt fish', () => {
    const shrimp = getCookingRecipeDef('cook_shrimp')!;
    expect(calculateBurnChance(shrimp, 1)).toBeGreaterThan(0);
    expect(calculateBurnChance(shrimp, 20)).toBeLessThan(calculateBurnChance(shrimp, 1));
    expect(calculateBurnChance(shrimp, shrimp.stopBurnLevel)).toBe(0);
    expect(calculateBurnChance(shrimp, 99)).toBe(0);

    const state = createInitialGameState();
    // Force burn with rng() = 0.0
    const burntRes = cookOne(state, 'cook_shrimp', () => 0.0);
    expect(burntRes.ok).toBe(true);
    expect(burntRes.burnt).toBe(true);
    expect(burntRes.outputItemId).toBe('burnt_fish');
    expect(burntRes.xpGained).toBe(0);
    expect(state.skills.cooking.xp).toBe(0);

    // Force success with rng() = 0.99
    const cookedRes = cookOne(state, 'cook_shrimp', () => 0.99);
    expect(cookedRes.ok).toBe(true);
    expect(cookedRes.burnt).toBe(false);
    expect(cookedRes.outputItemId).toBe('cooked_shrimp');
    expect(cookedRes.xpGained).toBe(30);
    expect(state.skills.cooking.xp).toBe(30);

    // Level check for trout
    addItem(state.inventory, 'raw_trout', 1);
    expect(cookOne(state, 'cook_trout', () => 0.99).ok).toBe(false);
  });

  it('smelts ores into bars and forges weapons, armor, and arrowheads across tiers', () => {
    const state = createInitialGameState();
    expect(smeltOne(state, 'smelt_bronze_bar').ok).toBe(false); // missing ores

    addItem(state.inventory, 'copper_ore', 2);
    addItem(state.inventory, 'tin_ore', 2);
    const bar1 = smeltOne(state, 'smelt_bronze_bar');
    const bar2 = smeltOne(state, 'smelt_bronze_bar');
    expect(bar1.ok).toBe(true);
    expect(bar2.ok).toBe(true);
    expect(countItem(state.inventory, 'bronze_bar')).toBe(2);

    // Forge bronze arrowheads (requires Smithing Lv 3)
    expect(forgeOne(state, 'forge_bronze_arrowheads').ok).toBe(false);

    state.skills.smithing = { level: 35, xp: xpForLevel(35) };
    const arrows = forgeOne(state, 'forge_bronze_arrowheads');
    expect(arrows.ok).toBe(true);
    expect(countItem(state.inventory, 'bronze_arrowheads')).toBe(15);

    // Smelt steel bar requires 1 iron_ore + 2 coal
    addItem(state.inventory, 'iron_ore', 1);
    addItem(state.inventory, 'coal', 2);
    const steel = smeltOne(state, 'smelt_steel_bar');
    expect(steel.ok).toBe(true);
    expect(countItem(state.inventory, 'steel_bar')).toBe(1);

    // Mithril smelting requires Smithing Lv 45
    expect(smeltOne(state, 'smelt_mithril_bar').ok).toBe(false);
  });

  it('standardizes every mining ore node to Copper, Tin, Iron, or Coal', () => {
    const validNodes = new Set(['copper_rock', 'tin_rock', 'iron_rock', 'coal_rock']);
    const validOres = new Set(['copper_ore', 'tin_ore', 'iron_ore', 'coal']);
    const miningNodes = GATHERING_NODES_DATA.filter((n) => n.skill === 'mining');

    expect(miningNodes.length).toBeGreaterThan(0);

    for (const node of miningNodes) {
      expect(validNodes.has(node.id), `Unexpected mining node: ${node.id}`).toBe(true);
      expect(validOres.has(node.itemId), `Unexpected ore item for ${node.id}: ${node.itemId}`).toBe(true);
      expect(node.requiredTool).toBe('pickaxe');
      expect(node.levelReq).toBeGreaterThanOrEqual(1);
      expect(node.xp).toBeGreaterThan(0);
    }

    // All four standardized ores are defined
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'copper_rock')).toBe(true);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'tin_rock')).toBe(true);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'iron_rock')).toBe(true);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'coal_rock')).toBe(true);

    // No non-standard rock types remain defined
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'silver_rock')).toBe(false);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'gold_rock')).toBe(false);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'mithril_rock')).toBe(false);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'adamantite_rock')).toBe(false);
    expect(GATHERING_NODES_DATA.some((n) => n.id === 'runite_rock')).toBe(false);
  });
});
