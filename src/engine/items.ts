import { ITEMS_DATA } from '../data/itemsData';
import { GameEventKind, GameState, Ingredient, InventorySlot, ItemDef } from './types';

export const INVENTORY_SIZE = 28;
export const MAX_EVENTS = 80;

const ITEM_MAP: ReadonlyMap<string, ItemDef> = new Map(
  ITEMS_DATA.map((item) => [item.id, item])
);

export const ALL_ITEMS: readonly ItemDef[] = ITEMS_DATA;

export function getItemDef(itemId: string): ItemDef | undefined {
  return ITEM_MAP.get(itemId);
}

export function isValidItemId(itemId: string): boolean {
  return ITEM_MAP.has(itemId);
}

/**
 * OSRS-style inventory action resolved for a single tap on a backpack slot.
 *
 * 'eat' / 'drink' / 'equip' are verbs the GameEngine implements, so the HUD
 * can execute them on one tap. 'bury' (bones) and 'read' (quest notes /
 * clues) are OSRS primaries this build has no engine verbs for yet; callers
 * treat them as "no executable primary" and fall back to select + action bar.
 *
 * null means the item has no usable action at all (Drop only) — e.g. Thread,
 * Water Rune, Iron Bar — so tapping it must select the item and reveal the
 * action bar, never drop it.
 */
export type ItemAction = 'eat' | 'drink' | 'equip' | 'bury' | 'read' | null;

export function getPrimaryItemAction(itemId: string): ItemAction {
  const def = getItemDef(itemId);
  if (!def) return null;
  if (def.edible && def.healAmount && def.healAmount > 0) return 'eat';
  if (def.drinkable) return 'drink';
  if (def.slot) return 'equip';
  if (def.id === 'bones') return 'bury';
  if (def.category === 'quest') return 'read';
  return null;
}

/**
 * Compact one-line stat/examine subtitle for an item, shown under its full
 * name in selection headers (Backpack action bar, Choose Option menu).
 * Returns a stat line when the item has usable stats (healing, potion
 * boosts, equipment bonuses, tool tier), otherwise the examine description,
 * or null when there is nothing to add.
 */
export function getItemExamineLine(def: ItemDef): string | null {
  const parts: string[] = [];

  if (def.edible && def.healAmount && def.healAmount > 0) {
    parts.push(`Eat: restores ${def.healAmount} HP`);
  } else if (def.drinkable && def.healAmount && def.healAmount > 0) {
    parts.push(`Drink: restores ${def.healAmount} HP`);
  }
  if (def.potionBoosts) {
    const boosts = Object.entries(def.potionBoosts)
      .map(([skill, amount]) => `${skill} +${amount}`)
      .join(', ');
    if (boosts) parts.push(`Drink: boosts ${boosts}`);
  }
  if (def.slot && def.bonuses) {
    const b = def.bonuses;
    const stats: string[] = [];
    if (b.meleeAttack) stats.push(`Melee Atk +${b.meleeAttack}`);
    if (b.meleeStrength) stats.push(`Melee Str +${b.meleeStrength}`);
    if (b.rangedAttack) stats.push(`Ranged Atk +${b.rangedAttack}`);
    if (b.rangedStrength) stats.push(`Ranged Str +${b.rangedStrength}`);
    if (b.magicAttack) stats.push(`Magic Atk +${b.magicAttack}`);
    if (b.magicStrength) stats.push(`Magic Str +${b.magicStrength}`);
    if (b.meleeDefence) stats.push(`Melee Def +${b.meleeDefence}`);
    if (b.rangedDefence) stats.push(`Ranged Def +${b.rangedDefence}`);
    if (b.magicDefence) stats.push(`Magic Def +${b.magicDefence}`);
    if (stats.length) parts.push(`Equip: ${stats.join(' · ')}`);
  }
  if (def.toolKind) {
    const kind = `${def.toolKind.charAt(0).toUpperCase()}${def.toolKind.slice(1)}`;
    parts.push(`${kind} · Tier ${def.toolTier ?? 1}${def.toolLevelReq ? ` · Lv ${def.toolLevelReq}` : ''}`);
  }

  if (parts.length) return parts.join(' · ');
  if (def.description) return def.description;
  return null;
}

export function createEmptyInventory(): (InventorySlot | null)[] {
  return new Array<InventorySlot | null>(INVENTORY_SIZE).fill(null);
}

export function getFreeSlots(inventory: readonly (InventorySlot | null)[]): number {
  let count = 0;
  for (let i = 0; i < inventory.length; i++) {
    if (inventory[i] === null) count++;
  }
  return count;
}

export function countItem(
  inventory: readonly (InventorySlot | null)[],
  itemId: string
): number {
  let total = 0;
  for (let i = 0; i < inventory.length; i++) {
    const slot = inventory[i];
    if (slot && slot.itemId === itemId) total += slot.quantity;
  }
  return total;
}

export function findItemSlot(
  inventory: readonly (InventorySlot | null)[],
  itemId: string
): number {
  for (let i = 0; i < inventory.length; i++) {
    if (inventory[i]?.itemId === itemId) return i;
  }
  return -1;
}

export function cloneInventory(
  inventory: readonly (InventorySlot | null)[]
): (InventorySlot | null)[] {
  return inventory.map((slot) => (slot ? { itemId: slot.itemId, quantity: slot.quantity } : null));
}

export interface AddItemResult {
  ok: boolean;
  added: number;
  reason?: string;
}

export function addItem(
  inventory: (InventorySlot | null)[],
  itemId: string,
  quantity = 1
): AddItemResult {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, added: 0, reason: `Unknown item: ${itemId}` };
  }
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, added: 0, reason: 'Quantity must be positive.' };
  }

  if (def.stackable) {
    const existingIdx = findItemSlot(inventory, itemId);
    if (existingIdx !== -1) {
      const slot = inventory[existingIdx]!;
      slot.quantity += qty;
      return { ok: true, added: qty };
    }
    const emptyIdx = inventory.indexOf(null);
    if (emptyIdx === -1) {
      return { ok: false, added: 0, reason: 'Inventory is full.' };
    }
    inventory[emptyIdx] = { itemId, quantity: qty };
    return { ok: true, added: qty };
  }

  const free = getFreeSlots(inventory);
  if (free < qty) {
    return { ok: false, added: 0, reason: 'Inventory is full.' };
  }
  let remaining = qty;
  for (let i = 0; i < inventory.length && remaining > 0; i++) {
    if (inventory[i] === null) {
      inventory[i] = { itemId, quantity: 1 };
      remaining--;
    }
  }
  return { ok: true, added: qty };
}

export function removeItem(
  inventory: (InventorySlot | null)[],
  itemId: string,
  quantity = 1
): boolean {
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return false;
  if (countItem(inventory, itemId) < qty) return false;

  let remaining = qty;
  for (let i = 0; i < inventory.length && remaining > 0; i++) {
    const slot = inventory[i];
    if (!slot || slot.itemId !== itemId) continue;
    if (slot.quantity <= remaining) {
      remaining -= slot.quantity;
      inventory[i] = null;
    } else {
      slot.quantity -= remaining;
      remaining = 0;
    }
  }
  return true;
}

export function hasItems(
  inventory: readonly (InventorySlot | null)[],
  requirements: readonly Ingredient[]
): boolean {
  for (const req of requirements) {
    if (countItem(inventory, req.itemId) < req.quantity) return false;
  }
  return true;
}

/**
 * Atomically checks and removes all requested items. Leaves inventory untouched on failure.
 */
export function removeItems(
  inventory: (InventorySlot | null)[],
  requirements: readonly Ingredient[]
): boolean {
  if (!hasItems(inventory, requirements)) return false;
  for (const req of requirements) {
    removeItem(inventory, req.itemId, req.quantity);
  }
  return true;
}

export function canFitItems(
  inventory: readonly (InventorySlot | null)[],
  items: readonly Ingredient[]
): boolean {
  const sim = cloneInventory(inventory);
  for (const entry of items) {
    if (!addItem(sim, entry.itemId, entry.quantity).ok) return false;
  }
  return true;
}

export function canExchangeItems(
  inventory: readonly (InventorySlot | null)[],
  consume: readonly Ingredient[],
  produce: readonly Ingredient[]
): boolean {
  const sim = cloneInventory(inventory);
  if (!removeItems(sim, consume)) return false;
  for (const entry of produce) {
    if (!addItem(sim, entry.itemId, entry.quantity).ok) return false;
  }
  return true;
}

export function dropItemFromSlot(
  inventory: (InventorySlot | null)[],
  slotIndex: number,
  quantity?: number
): { ok: boolean; dropped?: InventorySlot; reason?: string } {
  if (slotIndex < 0 || slotIndex >= inventory.length) {
    return { ok: false, reason: 'Invalid inventory slot.' };
  }
  const slot = inventory[slotIndex];
  if (!slot) {
    return { ok: false, reason: 'Slot is empty.' };
  }
  const amount =
    quantity === undefined ? slot.quantity : Math.max(0, Math.min(slot.quantity, Math.floor(quantity)));
  if (amount <= 0) {
    return { ok: false, reason: 'Nothing to drop.' };
  }
  const dropped: InventorySlot = { itemId: slot.itemId, quantity: amount };
  if (amount >= slot.quantity) {
    inventory[slotIndex] = null;
  } else {
    slot.quantity -= amount;
  }
  return { ok: true, dropped };
}

export function logEvent(state: GameState, kind: GameEventKind, message: string): void {
  state.events.push({
    id: state.nextEventId++,
    tick: state.tickCount,
    kind,
    message
  });
  if (state.events.length > MAX_EVENTS) {
    state.events.splice(0, state.events.length - MAX_EVENTS);
  }
}
