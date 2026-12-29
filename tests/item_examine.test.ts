import { describe, expect, it } from 'vitest';
import { getItemExamineLine } from '../src/engine/items';
import type { ItemDef } from '../src/engine/types';

function item(overrides: Partial<ItemDef>): ItemDef {
  return {
    id: 'test_item',
    name: 'Test Item',
    description: 'A plain test item.',
    category: 'resource',
    stackable: true,
    value: 1,
    ...overrides
  };
}

describe('getItemExamineLine', () => {
  it('shows healing for edible and drinkable consumables', () => {
    expect(getItemExamineLine(item({ id: 'bread', name: 'Bread', edible: true, healAmount: 5 }))).toBe(
      'Eat: restores 5 HP'
    );
    expect(
      getItemExamineLine(item({ id: 'potion', name: 'Potion', drinkable: true, healAmount: 11 }))
    ).toBe('Drink: restores 11 HP');
  });

  it('lists potion stat boosts', () => {
    expect(
      getItemExamineLine(
        item({
          id: 'strength_potion',
          name: 'Strength Potion',
          drinkable: true,
          potionBoosts: { strength: 5 }
        })
      )
    ).toBe('Drink: boosts strength +5');
  });

  it('lists equipment bonuses in a compact line', () => {
    expect(
      getItemExamineLine(
        item({
          id: 'sword',
          name: 'Test Sword',
          slot: 'weapon',
          bonuses: { meleeAttack: 4, meleeStrength: 2 }
        })
      )
    ).toBe('Equip: Melee Atk +4 · Melee Str +2');
  });

  it('labels gathering and crafting tools with tier and requirement', () => {
    expect(
      getItemExamineLine(
        item({ id: 'pickaxe', name: 'Test Pickaxe', toolKind: 'pickaxe', toolTier: 3, toolLevelReq: 15 })
      )
    ).toBe('Pickaxe · Tier 3 · Lv 15');
  });

  it('falls back to the examine description when no stats exist', () => {
    expect(getItemExamineLine(item({ id: 'logs', name: 'Logs' }))).toBe('A plain test item.');
  });

  it('returns null when the item has no description or stats', () => {
    expect(getItemExamineLine(item({ description: '' }))).toBeNull();
  });
});