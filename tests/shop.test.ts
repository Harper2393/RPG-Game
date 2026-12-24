import { describe, expect, it } from 'vitest';
import { ITEMS_DATA } from '../src/data/itemsData';
import { SHOPS_DATA } from '../src/data/shopsData';
import { addItem, countItem, findItemSlot, getFreeSlots } from '../src/engine/items';
import {
  buyFromShop,
  getShopBuyPrice,
  getShopSellPrice,
  sellToShop
} from '../src/engine/shop';
import { createInitialGameState } from '../src/engine/state';

describe('Shop & Trading System', () => {
  it('enforces sellPrice < buyPrice (no infinite-gold arbitrage) on every item across all shops', () => {
    for (const shop of SHOPS_DATA) {
      for (const stock of shop.stock) {
        const buy = getShopBuyPrice(shop.id, stock.itemId);
        const sell = getShopSellPrice(shop.id, stock.itemId);
        expect(buy).toBeGreaterThan(0);
        expect(sell).toBeLessThan(buy);
      }
      for (const item of ITEMS_DATA) {
        const sell = getShopSellPrice(shop.id, item.id);
        if (item.category === 'currency' || item.category === 'quest' || item.value <= 0) {
          expect(sell).toBe(0);
        } else {
          const buyRef = Math.max(2, Math.ceil(item.value * shop.buyMultiplier));
          expect(sell).toBeGreaterThan(0);
          expect(sell).toBeLessThan(buyRef);
        }
      }
    }
  });

  it('buys stocked items, deducts Gold, rejects unstocked items, insufficient Gold, and full inventory', () => {
    const state = createInitialGameState();
    const startCoins = countItem(state.inventory, 'coins');
    const chiselPrice = getShopBuyPrice('oakhaven_general', 'chisel');

    // Unstocked item rejected
    expect(buyFromShop(state, 'oakhaven_general', 'rune_sword', 1).ok).toBe(false);
    // Invalid qty rejected
    expect(buyFromShop(state, 'oakhaven_general', 'chisel', 0).ok).toBe(false);
    // Insufficient gold rejected
    expect(buyFromShop(state, 'veylans_emporium', 'elder_elixir', 1).ok).toBe(false);

    // Valid buy
    const bought = buyFromShop(state, 'oakhaven_general', 'chisel', 1);
    expect(bought.ok).toBe(true);
    expect(countItem(state.inventory, 'chisel')).toBe(1);
    expect(countItem(state.inventory, 'coins')).toBe(startCoins - chiselPrice);

    // Full inventory with leftover coins rejects buying non-stackable item
    addItem(state.inventory, 'coins', 500);
    while (getFreeSlots(state.inventory) > 0) {
      addItem(state.inventory, 'normal_logs', 1);
    }
    expect(buyFromShop(state, 'oakhaven_general', 'needle', 1).ok).toBe(false);

    // Spending ENTIRE coin stack frees the coin slot for a non-stackable purchase
    const needlePrice = getShopBuyPrice('oakhaven_general', 'needle');
    state.inventory[findItemSlot(state.inventory, 'coins')] = {
      itemId: 'coins',
      quantity: needlePrice
    };
    const exactBuy = buyFromShop(state, 'oakhaven_general', 'needle', 1);
    expect(exactBuy.ok).toBe(true);
    expect(countItem(state.inventory, 'coins')).toBe(0);
    expect(countItem(state.inventory, 'needle')).toBe(1);
  });

  it('sells items atomically, rejects currency/quest items, and handles coin slot space on full inventory', () => {
    const state = createInitialGameState();
    addItem(state.inventory, 'shrine_relic', 1);

    // Reject selling currency and quest items
    expect(sellToShop(state, 'oakhaven_general', findItemSlot(state.inventory, 'coins'), 1).ok).toBe(false);
    expect(sellToShop(state, 'oakhaven_general', findItemSlot(state.inventory, 'shrine_relic'), 1).ok).toBe(false);

    // Full inventory with 0 coins: selling a full non-stackable item slot frees room for coins
    state.inventory = Array.from({ length: 28 }, () => ({ itemId: 'normal_logs', quantity: 1 }));
    const logSell = getShopSellPrice('oakhaven_general', 'normal_logs');
    const sold = sellToShop(state, 'oakhaven_general', 0, 1);
    expect(sold.ok).toBe(true);
    expect(countItem(state.inventory, 'coins')).toBe(logSell);
    expect(countItem(state.inventory, 'normal_logs')).toBe(27);

    // Full inventory with 0 coins: selling only 1 of a stackable item fails because no slot exists for coins
    state.inventory[0] = { itemId: 'feather', quantity: 5 };
    expect(sellToShop(state, 'oakhaven_general', 0, 1).ok).toBe(false);
    expect(countItem(state.inventory, 'feather')).toBe(5);
  });
});
