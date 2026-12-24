import { SHOPS_DATA, getShopDef } from '../data/shopsData';
import { addItem, cloneInventory, countItem, getItemDef, logEvent, removeItem } from './items';
import { GameState, ShopDef } from './types';

export function getShopList(): readonly ShopDef[] {
  return SHOPS_DATA;
}

export function getShopBuyPrice(shopId: string, itemId: string): number {
  const shop = getShopDef(shopId);
  const item = getItemDef(itemId);
  if (!shop || !item) return 0;
  if (!shop.stock.some((s) => s.itemId === itemId)) return 0;
  if (item.value <= 0) return 0;
  return Math.max(2, Math.ceil(item.value * shop.buyMultiplier));
}

export function getShopSellPrice(shopId: string, itemId: string): number {
  const shop = getShopDef(shopId);
  const item = getItemDef(itemId);
  if (!shop || !item) return 0;
  if (item.category === 'currency' || item.category === 'quest' || item.value <= 0) {
    return 0;
  }
  const referenceBuyPrice = Math.max(2, Math.ceil(item.value * shop.buyMultiplier));
  const computed = Math.max(1, Math.floor(item.value * shop.sellMultiplier));
  return Math.min(referenceBuyPrice - 1, computed);
}

export interface ShopTradeResult {
  ok: boolean;
  reason?: string;
  totalCoins: number;
  itemId?: string;
  quantity?: number;
}

export function buyFromShop(
  state: GameState,
  shopId: string,
  itemId: string,
  quantity = 1
): ShopTradeResult {
  const shop = getShopDef(shopId);
  if (!shop) {
    return { ok: false, reason: `Unknown shop: ${shopId}`, totalCoins: 0 };
  }
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, reason: 'Quantity must be a positive integer.', totalCoins: 0 };
  }
  if (!shop.stock.some((s) => s.itemId === itemId)) {
    return { ok: false, reason: `${shop.name} does not stock that item.`, totalCoins: 0 };
  }
  const item = getItemDef(itemId);
  if (!item) {
    return { ok: false, reason: `Unknown item: ${itemId}`, totalCoins: 0 };
  }
  const unitPrice = getShopBuyPrice(shopId, itemId);
  if (unitPrice <= 0) {
    return { ok: false, reason: `${item.name} is not for sale.`, totalCoins: 0 };
  }
  const totalCost = unitPrice * qty;
  const availableCoins = countItem(state.inventory, 'coins');
  if (availableCoins < totalCost) {
    const reason = `Need ${totalCost} Gold to buy ${qty}x ${item.name} (have ${availableCoins}).`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, totalCoins: 0 };
  }

  // Simulate coin deduction first so spending the entire coin stack frees a slot
  const sim = cloneInventory(state.inventory);
  if (!removeItem(sim, 'coins', totalCost)) {
    return { ok: false, reason: 'Insufficient Gold.', totalCoins: 0 };
  }
  const added = addItem(sim, itemId, qty);
  if (!added.ok) {
    const reason = 'Not enough inventory space for that purchase.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason, totalCoins: 0 };
  }

  state.inventory = sim;
  logEvent(state, 'shop', `Bought ${qty}x ${item.name} for ${totalCost} Gold.`);
  return { ok: true, totalCoins: totalCost, itemId, quantity: qty };
}

export function sellToShop(
  state: GameState,
  shopId: string,
  slotIndex: number,
  quantity = 1
): ShopTradeResult {
  const shop = getShopDef(shopId);
  if (!shop) {
    return { ok: false, reason: `Unknown shop: ${shopId}`, totalCoins: 0 };
  }
  if (slotIndex < 0 || slotIndex >= state.inventory.length) {
    return { ok: false, reason: 'Invalid inventory slot.', totalCoins: 0 };
  }
  const slot = state.inventory[slotIndex];
  if (!slot) {
    return { ok: false, reason: 'Inventory slot is empty.', totalCoins: 0 };
  }
  const item = getItemDef(slot.itemId);
  if (!item) {
    return { ok: false, reason: 'Unknown item.', totalCoins: 0 };
  }
  if (item.category === 'currency' || item.category === 'quest' || item.value <= 0) {
    const reason = `${item.name} cannot be sold.`;
    logEvent(state, 'warning', reason);
    return { ok: false, reason, totalCoins: 0 };
  }
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0 || qty > slot.quantity) {
    return { ok: false, reason: 'Invalid sell quantity.', totalCoins: 0 };
  }

  const unitSell = getShopSellPrice(shopId, item.id);
  if (unitSell <= 0) {
    return { ok: false, reason: `${item.name} cannot be sold here.`, totalCoins: 0 };
  }
  const totalPayout = unitSell * qty;

  // Simulate slot removal before adding coins (selling whole slot frees room for coins)
  const sim = cloneInventory(state.inventory);
  const simSlot = sim[slotIndex]!;
  if (qty >= simSlot.quantity) {
    sim[slotIndex] = null;
  } else {
    simSlot.quantity -= qty;
  }
  const coinsFit = addItem(sim, 'coins', totalPayout);
  if (!coinsFit.ok) {
    const reason = 'Free an inventory slot to hold the Gold payout.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason, totalCoins: 0 };
  }

  state.inventory = sim;
  logEvent(state, 'shop', `Sold ${qty}x ${item.name} for ${totalPayout} Gold.`);
  return { ok: true, totalCoins: totalPayout, itemId: item.id, quantity: qty };
}
