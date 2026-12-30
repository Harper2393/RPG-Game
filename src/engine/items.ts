import { ITEMS_DATA } from '../data/itemsData';
import {
  EQUIPMENT_SLOTS,
  EquipmentState,
  GameEventKind,
  GameState,
  Ingredient,
  InventorySlot,
  ItemDef
} from './types';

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

// ---------------------------------------------------------------------------
// OSRS-style weight system (kilograms).
//
// Every item carries a realistic in-game mass so the run-energy drain can scale
// with what the player is actually wearing/carrying. Weights are per unit:
// stacked ammo/runes/food are tiny, while platebodies, shields and heavy
// weapons are the bulk of a loadout. Items not listed here are treated as
// weightless (currency, quest scrolls, etc.).
// ---------------------------------------------------------------------------

const ITEM_WEIGHTS_KG: Readonly<Record<string, number>> = {
  // Currency & quest misc
  coins: 0.002,
  sealed_dispatch: 0.2,
  sealed_reliquary_relic: 2,
  shrine_relic: 3,
  corrupted_ledger: 0.5,
  royal_seal_stamp: 0.5,

  // Logs
  normal_logs: 6,
  oak_logs: 10,
  willow_logs: 12,
  maple_logs: 14,
  yew_logs: 18,
  magic_logs: 25,

  // Ores (~1–2 kg)
  copper_ore: 1,
  tin_ore: 0.5,
  iron_ore: 1.5,
  coal: 1,
  mithril_ore: 1.5,
  silver_ore: 1,
  gold_ore: 1,
  adamantite_ore: 2,
  runite_ore: 2,

  // Bars (~1–2 kg)
  bronze_bar: 1,
  iron_bar: 1.5,
  steel_bar: 2,
  mithril_bar: 1,
  silver_bar: 1,
  gold_bar: 1,
  adamant_bar: 2,
  rune_bar: 2,

  // Fletching supplies
  arrow_shaft: 0.05,
  feather: 0.01,
  bronze_arrowheads: 0.05,
  iron_arrowheads: 0.06,
  steel_arrowheads: 0.08,
  mithril_arrowheads: 0.07,
  adamant_arrowheads: 0.15,
  rune_arrowheads: 0.2,

  // Ammo (per arrow)
  bronze_arrow: 0.02,
  iron_arrow: 0.03,
  steel_arrow: 0.04,
  mithril_arrow: 0.03,
  adamant_arrow: 0.05,
  rune_arrow: 0.06,

  // Runes
  air_rune: 0.1,
  water_rune: 0.1,
  earth_rune: 0.1,
  fire_rune: 0.1,
  mind_rune: 0.1,
  chaos_rune: 0.5,
  cosmic_rune: 0.2,
  nature_rune: 0.3,
  law_rune: 0.4,
  death_rune: 0.6,
  blood_rune: 0.8,

  // Food & misc resources
  raw_shrimp: 0.15,
  cooked_shrimp: 0.2,
  raw_trout: 0.35,
  cooked_trout: 0.4,
  raw_salmon: 0.55,
  cooked_salmon: 0.6,
  raw_lobster: 1.5,
  cooked_lobster: 1.5,
  burnt_fish: 0.3,
  raw_chicken: 0.4,
  cooked_chicken: 0.45,
  raw_beef: 1,
  cooked_beef: 1.1,
  cowhide: 1.5,
  bones: 0.2,
  wolf_pelt: 2,
  boar_hide: 3,
  wyrm_hide: 6,
  thread: 0.05,

  // Gathering tools (weapons slot when equipped / carried)
  bronze_axe: 1.5,
  iron_axe: 2,
  steel_axe: 3,
  mithril_axe: 1.5,
  bronze_pickaxe: 1.5,
  iron_pickaxe: 2.5,
  steel_pickaxe: 4,
  mithril_pickaxe: 2,
  adamant_axe: 4,
  adamant_pickaxe: 5,
  rune_axe: 5,
  rune_pickaxe: 6,
  small_fishing_net: 1,
  fly_fishing_rod: 1,
  lobster_pot: 3,
  chisel: 1,
  needle: 0.1,

  // Melee weapons (~1–6 kg)
  bronze_dagger: 1,
  bronze_sword: 2,
  bronze_scimitar: 2.5,
  iron_dagger: 1.5,
  iron_sword: 3,
  iron_scimitar: 3,
  steel_dagger: 2,
  steel_sword: 4,
  steel_scimitar: 4.5,
  black_sword: 5,
  black_scimitar: 5.5,
  mithril_dagger: 1.5,
  mithril_sword: 3,
  mithril_scimitar: 3.5,
  adamant_dagger: 2.5,
  adamant_sword: 5,
  adamant_scimitar: 6,
  rune_dagger: 3,
  rune_sword: 6,
  rune_scimitar: 6,
  steel_greatsword: 6,
  mithril_greatsword: 5,
  adamant_greatsword: 6,
  rune_greatsword: 6,

  // Ranged weapons & staves (~1–6 kg)
  shortbow: 1,
  oak_shortbow: 1.5,
  willow_shortbow: 2,
  yew_shortbow: 3,
  maple_shortbow: 2.5,
  magic_longbow: 4,
  apprentice_staff: 2,
  battlestaff: 4,
  elemental_staff: 4,
  eldorian_staff: 5,
  runic_sceptre: 3,

  // Armor — cloth/leather (~1–4 kg)
  leather_cowl: 1,
  leather_body: 2,
  leather_chaps: 1.5,
  hard_leather_body: 4,
  wyrmhide_body: 5,
  wyrmhide_chaps: 4,
  travelers_cape: 1,
  warden_cape: 2,
  mystic_hat: 1,
  mystic_robe_top: 2,
  mystic_robe_bottom: 1.5,

  // Armor — bronze/iron (~4–8 kg)
  wooden_shield: 2,
  bronze_helm: 2,
  bronze_body: 5,
  bronze_legs: 4,
  bronze_shield: 5,
  iron_helm: 3,
  iron_body: 8,
  iron_legs: 6,
  iron_shield: 8,

  // Armor — steel/mithril/adamant/rune platebodies & shields (~8–14 kg)
  steel_helm: 4,
  steel_body: 12,
  steel_legs: 9,
  steel_shield: 12,
  black_helm: 5,
  black_body: 14,
  black_legs: 11,
  black_shield: 14,
  mithril_helm: 4,
  mithril_body: 11,
  mithril_legs: 8,
  mithril_shield: 11,
  adamant_helm: 6,
  adamant_body: 14,
  adamant_legs: 11,
  adamant_shield: 14,
  rune_helm: 7,
  rune_body: 14,
  rune_legs: 12,
  rune_shield: 14,

  // Rings
  iron_ring: 0.1,
  oakhaven_signet: 0.2,
  sapphire_ring: 0.2,
  emerald_ring: 0.3,
  ruby_ring: 0.4,
  diamond_ring: 0.5,

  // Potions
  attack_potion: 0.3,
  strength_potion: 0.3,
  defence_potion: 0.3,
  ranging_potion: 0.35,
  magic_potion: 0.35,
  super_combat_potion: 0.5,
  healing_draught: 0.4,
  elder_elixir: 0.6
};

/** Weight of a single unit of an item in kilograms (0 when unlisted). */
export function getItemWeightKg(itemId: string): number {
  return ITEM_WEIGHTS_KG[itemId] ?? 0;
}

/** Total kilograms held in the inventory (counts stacked quantities). */
export function getInventoryWeightKg(
  inventory: readonly (InventorySlot | null)[]
): number {
  let total = 0;
  for (const slot of inventory) {
    if (!slot) continue;
    total += getItemWeightKg(slot.itemId) * slot.quantity;
  }
  return total;
}

/** Total kilograms of equipped armor/weapons/shields/etc. */
export function getEquippedWeightKg(equipment: EquipmentState): number {
  let total = 0;
  for (const slot of EQUIPMENT_SLOTS) {
    const entry = equipment[slot];
    if (!entry) continue;
    total += getItemWeightKg(entry.itemId) * entry.quantity;
  }
  return total;
}

export interface WeightSummary {
  /** Weight of everything in the backpack. */
  carriedKg: number;
  /** Weight of everything currently equipped. */
  equippedKg: number;
  /** carriedKg + equippedKg — the figure used for run-energy drain. */
  totalKg: number;
}

/** Full carried weight breakdown for a game state. */
export function getWeightSummary(
  inventory: readonly (InventorySlot | null)[],
  equipment: EquipmentState
): WeightSummary {
  const carriedKg = getInventoryWeightKg(inventory);
  const equippedKg = getEquippedWeightKg(equipment);
  return { carriedKg, equippedKg, totalKg: carriedKg + equippedKg };
}

/** Convenience: total worn + carried weight for a live game state. */
export function getTotalCarriedWeightKg(state: GameState): number {
  return getWeightSummary(state.inventory, state.equipment).totalKg;
}

/** Format a weight for HUD display, e.g. "14.5 kg". */
export function formatWeightKg(kg: number): string {
  return `${kg.toFixed(1)} kg`;
}
