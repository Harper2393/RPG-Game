import { describe, expect, it } from 'vitest';
import { equipItem, getEquipmentBonuses, unequipItem } from '../src/engine/equipment';
import {
  INVENTORY_SIZE,
  addItem,
  countItem,
  createEmptyInventory,
  dropItemFromSlot,
  findItemSlot,
  getFreeSlots
} from '../src/engine/items';
import { createInitialGameState } from '../src/engine/state';
import { xpForLevel } from '../src/engine/xp';

describe('28-Slot Inventory & Equipment Rules', () => {
  it('enforces 28-slot limit while stacking coins, arrows, and runes', () => {
    const inv = createEmptyInventory();
    expect(inv.length).toBe(INVENTORY_SIZE);

    expect(addItem(inv, 'coins', 100).ok).toBe(true);
    expect(addItem(inv, 'coins', 250).ok).toBe(true);
    expect(countItem(inv, 'coins')).toBe(350);
    expect(getFreeSlots(inv)).toBe(27);

    expect(addItem(inv, 'bronze_arrow', 50).ok).toBe(true);
    expect(addItem(inv, 'bronze_arrow', 20).ok).toBe(true);
    expect(getFreeSlots(inv)).toBe(26);

    // Fill remaining 26 slots with non-stackable logs
    expect(addItem(inv, 'normal_logs', 26).ok).toBe(true);
    expect(getFreeSlots(inv)).toBe(0);

    // Reject additional non-stackable item
    expect(addItem(inv, 'normal_logs', 1).ok).toBe(false);

    // Existing stackable items still fit in their existing slot
    expect(addItem(inv, 'coins', 10).ok).toBe(true);
    expect(countItem(inv, 'coins')).toBe(360);

    const dropRes = dropItemFromSlot(inv, findItemSlot(inv, 'normal_logs'));
    expect(dropRes.ok).toBe(true);
    expect(getFreeSlots(inv)).toBe(1);
  });

  it('enforces skill level requirements for tiered gear, bows, and staffs', () => {
    const state = createInitialGameState();
    addItem(state.inventory, 'iron_sword', 1);
    addItem(state.inventory, 'steel_body', 1);
    addItem(state.inventory, 'black_sword', 1);
    addItem(state.inventory, 'mithril_helm', 1);
    addItem(state.inventory, 'oak_shortbow', 1);
    addItem(state.inventory, 'willow_shortbow', 1);
    addItem(state.inventory, 'battlestaff', 1);

    // Iron is Lv 1 Attack (equips on a fresh character)
    expect(equipItem(state, findItemSlot(state.inventory, 'iron_sword')).ok).toBe(true);
    // Higher tiers are locked at Lv 1
    expect(equipItem(state, findItemSlot(state.inventory, 'steel_body')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'black_sword')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'mithril_helm')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'oak_shortbow')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'willow_shortbow')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'battlestaff')).ok).toBe(false);

    state.skills.attack = { level: 10, xp: xpForLevel(10) };
    state.skills.defence = { level: 20, xp: xpForLevel(20) };
    state.skills.ranged = { level: 5, xp: xpForLevel(5) };
    state.skills.magic = { level: 20, xp: xpForLevel(20) };

    expect(equipItem(state, findItemSlot(state.inventory, 'steel_body')).ok).toBe(true);
    expect(equipItem(state, findItemSlot(state.inventory, 'black_sword')).ok).toBe(true);
    expect(equipItem(state, findItemSlot(state.inventory, 'mithril_helm')).ok).toBe(true);
    expect(equipItem(state, findItemSlot(state.inventory, 'oak_shortbow')).ok).toBe(true);
    expect(equipItem(state, findItemSlot(state.inventory, 'willow_shortbow')).ok).toBe(false);
    expect(equipItem(state, findItemSlot(state.inventory, 'battlestaff')).ok).toBe(true);

    state.skills.ranged = { level: 20, xp: xpForLevel(20) };
    expect(equipItem(state, findItemSlot(state.inventory, 'willow_shortbow')).ok).toBe(true);
  });

  it('unequips shield for 2H bow and rejects 2H swap when inventory lacks room', () => {
    const state = createInitialGameState();
    expect(state.equipment.weapon?.itemId).toBe('bronze_sword');
    expect(state.equipment.shield?.itemId).toBe('wooden_shield');

    // Fill inventory completely (0 free slots)
    while (getFreeSlots(state.inventory) > 0) {
      addItem(state.inventory, 'normal_logs', 1);
    }

    // Equipping shortbow (2H) would free 1 slot (itself) but needs 2 slots for sword + shield
    const bowSlot = findItemSlot(state.inventory, 'shortbow');
    const rejected = equipItem(state, bowSlot);
    expect(rejected.ok).toBe(false);
    expect(state.equipment.weapon?.itemId).toBe('bronze_sword');
    expect(state.equipment.shield?.itemId).toBe('wooden_shield');

    // Drop 1 log so there is 1 free slot (+ bow slot = 2 slots for sword + shield)
    dropItemFromSlot(state.inventory, findItemSlot(state.inventory, 'normal_logs'));
    const swapped = equipItem(state, findItemSlot(state.inventory, 'shortbow'));
    expect(swapped.ok).toBe(true);
    expect(state.equipment.weapon?.itemId).toBe('shortbow');
    expect(state.equipment.shield).toBeNull();
    expect(countItem(state.inventory, 'bronze_sword')).toBe(1);
    expect(countItem(state.inventory, 'wooden_shield')).toBe(1);

    // Re-equipping a shield unequips the 2H bow
    const shieldRes = equipItem(state, findItemSlot(state.inventory, 'wooden_shield'));
    expect(shieldRes.ok).toBe(true);
    expect(state.equipment.shield?.itemId).toBe('wooden_shield');
    expect(state.equipment.weapon).toBeNull();
    expect(countItem(state.inventory, 'shortbow')).toBe(1);
  });

  it('aggregates offensive and defensive bonuses accurately and handles unequip', () => {
    const state = createInitialGameState();
    // Starter gear: bronze_sword (+6 atk, +6 str), wooden_shield (+6 mDef, +5 rDef),
    // travelers_cape (+2 all def), bronze_arrow (+7 rStr)
    const bonuses = getEquipmentBonuses(state.equipment);
    expect(bonuses.meleeAttack).toBe(6);
    expect(bonuses.meleeStrength).toBe(6);
    expect(bonuses.rangedStrength).toBe(7);
    expect(bonuses.meleeDefence).toBe(8);
    expect(bonuses.rangedDefence).toBe(7);
    expect(bonuses.magicDefence).toBe(2);

    expect(unequipItem(state, 'weapon').ok).toBe(true);
    expect(getEquipmentBonuses(state.equipment).meleeAttack).toBe(0);
  });
});
