import { describe, expect, it } from 'vitest';
import { ENEMIES_DATA } from '../src/data/enemiesData';
import { ITEMS_DATA } from '../src/data/itemsData';
import { NPCS_DATA, QUESTS_DATA, getNpcDef } from '../src/data/questsData';
import { SHOPS_DATA } from '../src/data/shopsData';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  GATHERING_NODES_DATA,
  SMITHING_RECIPES_DATA,
  SPELLS_DATA
} from '../src/data/skillsData';
import { getItemDef } from '../src/engine/items';
import { getShopBuyPrice, getShopSellPrice } from '../src/engine/shop';

describe('Phase 1.5 Data Integrity', () => {
  it('meets content count thresholds with unique IDs across items, enemies, shops, and quests', () => {
    expect(ITEMS_DATA.length).toBeGreaterThanOrEqual(120);
    const itemIds = new Set(ITEMS_DATA.map((i) => i.id));
    expect(itemIds.size).toBe(ITEMS_DATA.length);

    expect(ENEMIES_DATA.length).toBeGreaterThanOrEqual(10);
    const enemyIds = new Set(ENEMIES_DATA.map((e) => e.id));
    expect(enemyIds.size).toBe(ENEMIES_DATA.length);

    expect(SHOPS_DATA.length).toBeGreaterThanOrEqual(3);
    expect(QUESTS_DATA.length).toBeGreaterThanOrEqual(5);
    expect(NPCS_DATA.length).toBeGreaterThanOrEqual(6);
    expect(SPELLS_DATA.length).toBeGreaterThanOrEqual(5);
  });

  it('gives every enemy a unique drop table referencing valid items', () => {
    const signatures = new Set<string>();
    for (const enemy of ENEMIES_DATA) {
      expect(enemy.loot.length).toBeGreaterThan(0);
      const dropIds: string[] = [];
      for (const drop of enemy.loot) {
        expect(getItemDef(drop.itemId), `Missing loot item ${drop.itemId} on ${enemy.id}`).toBeDefined();
        expect(drop.minQty).toBeGreaterThan(0);
        expect(drop.maxQty).toBeGreaterThanOrEqual(drop.minQty);
        expect(drop.chance).toBeGreaterThan(0);
        expect(drop.chance).toBeLessThanOrEqual(1);
        dropIds.push(drop.itemId);
      }
      const sig = [...dropIds].sort().join('|');
      expect(signatures.has(sig), `Duplicate drop table on ${enemy.id}`).toBe(false);
      signatures.add(sig);
    }
  });

  it('validates all item refs across bows, recipes, spells, shops, and quests', () => {
    for (const item of ITEMS_DATA) {
      if (item.allowedAmmoIds) {
        for (const ammoId of item.allowedAmmoIds) {
          expect(getItemDef(ammoId), `Bad ammo ${ammoId} on ${item.id}`).toBeDefined();
        }
      }
    }

    for (const node of GATHERING_NODES_DATA) {
      expect(getItemDef(node.itemId)).toBeDefined();
    }
    for (const recipe of COOKING_RECIPES_DATA) {
      expect(getItemDef(recipe.rawItemId)).toBeDefined();
      expect(getItemDef(recipe.cookedItemId)).toBeDefined();
      expect(getItemDef(recipe.burntItemId)).toBeDefined();
    }
    for (const recipe of SMITHING_RECIPES_DATA) {
      expect(getItemDef(recipe.outputItemId)).toBeDefined();
      for (const ing of recipe.ingredients) {
        expect(getItemDef(ing.itemId)).toBeDefined();
      }
    }
    for (const recipe of CRAFTING_RECIPES_DATA) {
      expect(getItemDef(recipe.outputItemId)).toBeDefined();
      for (const ing of recipe.ingredients) {
        expect(getItemDef(ing.itemId)).toBeDefined();
      }
    }
    for (const spell of SPELLS_DATA) {
      for (const rune of spell.runes) {
        expect(getItemDef(rune.itemId)).toBeDefined();
      }
    }
    for (const shop of SHOPS_DATA) {
      for (const stock of shop.stock) {
        expect(getItemDef(stock.itemId)).toBeDefined();
        expect(getShopBuyPrice(shop.id, stock.itemId)).toBeGreaterThan(0);
        expect(getShopSellPrice(shop.id, stock.itemId)).toBeLessThan(
          getShopBuyPrice(shop.id, stock.itemId)
        );
      }
    }
    for (const quest of QUESTS_DATA) {
      expect(getNpcDef(quest.giverNpcId)).toBeDefined();
      for (const item of quest.rewards.items) {
        expect(getItemDef(item.itemId)).toBeDefined();
      }
      if (quest.branchRewards) {
        for (const reward of Object.values(quest.branchRewards)) {
          for (const item of reward.items) {
            expect(getItemDef(item.itemId)).toBeDefined();
          }
        }
      }
    }
    for (const npc of NPCS_DATA) {
      expect(npc.nodes[npc.initialNodeId]).toBeDefined();
      for (const node of Object.values(npc.nodes)) {
        for (const choice of node.choices) {
          if (choice.nextNodeId) {
            expect(npc.nodes[choice.nextNodeId], `Missing node ${choice.nextNodeId} in ${npc.id}`).toBeDefined();
          }
          if (choice.effect?.deliverItems) {
            for (const ing of choice.effect.deliverItems) {
              expect(getItemDef(ing.itemId)).toBeDefined();
            }
          }
        }
      }
    }
  });
});
