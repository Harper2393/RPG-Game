import { addItem, cloneInventory, getItemDef, logEvent } from './items';
import {
  EQUIPMENT_SLOTS,
  EquipmentBonuses,
  EquipmentSlot,
  EquipmentState,
  GameState,
  InventorySlot,
  SkillsMap,
  ToolKind
} from './types';

export function createEmptyEquipment(): EquipmentState {
  return {
    head: null,
    cape: null,
    body: null,
    legs: null,
    weapon: null,
    shield: null,
    ammo: null,
    ring: null
  };
}

export function createZeroBonuses(): EquipmentBonuses {
  return {
    meleeAttack: 0,
    meleeStrength: 0,
    rangedAttack: 0,
    rangedStrength: 0,
    magicAttack: 0,
    magicStrength: 0,
    meleeDefence: 0,
    rangedDefence: 0,
    magicDefence: 0
  };
}

export function getEquipmentBonuses(equipment: EquipmentState): EquipmentBonuses {
  const total = createZeroBonuses();
  for (const slot of EQUIPMENT_SLOTS) {
    const equipped = equipment[slot];
    if (!equipped) continue;
    const def = getItemDef(equipped.itemId);
    if (!def?.bonuses) continue;
    total.meleeAttack += def.bonuses.meleeAttack ?? 0;
    total.meleeStrength += def.bonuses.meleeStrength ?? 0;
    total.rangedAttack += def.bonuses.rangedAttack ?? 0;
    total.rangedStrength += def.bonuses.rangedStrength ?? 0;
    total.magicAttack += def.bonuses.magicAttack ?? 0;
    total.magicStrength += def.bonuses.magicStrength ?? 0;
    total.meleeDefence += def.bonuses.meleeDefence ?? 0;
    total.rangedDefence += def.bonuses.rangedDefence ?? 0;
    total.magicDefence += def.bonuses.magicDefence ?? 0;
  }
  return total;
}

export function getEquippedAttackSpeed(equipment: EquipmentState): number {
  const weapon = equipment.weapon ? getItemDef(equipment.weapon.itemId) : undefined;
  return weapon?.attackSpeedTicks ?? 4;
}

export interface RequirementCheck {
  ok: boolean;
  reason?: string;
}

export function checkEquipRequirements(
  itemId: string,
  skills: SkillsMap
): RequirementCheck {
  const def = getItemDef(itemId);
  if (!def) {
    return { ok: false, reason: `Unknown item: ${itemId}` };
  }
  if (!def.slot) {
    return { ok: false, reason: `${def.name} cannot be equipped.` };
  }
  if (def.requirements) {
    for (const [skillKey, reqLevel] of Object.entries(def.requirements)) {
      if (reqLevel === undefined) continue;
      const skill = skills[skillKey as keyof SkillsMap];
      if (!skill || skill.level < reqLevel) {
        const label = skillKey.charAt(0).toUpperCase() + skillKey.slice(1);
        return {
          ok: false,
          reason: `Requires ${label} level ${reqLevel} to equip ${def.name}.`
        };
      }
    }
  }
  return { ok: true };
}

export interface EquipResult {
  ok: boolean;
  reason?: string;
  equippedItemId?: string;
  slot?: EquipmentSlot;
  unequippedItems?: InventorySlot[];
}

export function equipItem(state: GameState, inventorySlotIndex: number): EquipResult {
  if (inventorySlotIndex < 0 || inventorySlotIndex >= state.inventory.length) {
    return { ok: false, reason: 'Invalid inventory slot.' };
  }
  const slotEntry = state.inventory[inventorySlotIndex];
  if (!slotEntry) {
    return { ok: false, reason: 'Inventory slot is empty.' };
  }

  const def = getItemDef(slotEntry.itemId);
  if (!def || !def.slot) {
    return {
      ok: false,
      reason: def ? `${def.name} cannot be equipped.` : 'Unknown item.'
    };
  }

  const reqCheck = checkEquipRequirements(def.id, state.skills);
  if (!reqCheck.ok) {
    logEvent(state, 'warning', reqCheck.reason!);
    return { ok: false, reason: reqCheck.reason };
  }

  const targetSlot = def.slot;
  const simInventory = cloneInventory(state.inventory);
  const incoming: InventorySlot = { itemId: slotEntry.itemId, quantity: slotEntry.quantity };
  simInventory[inventorySlotIndex] = null;

  const displaced: InventorySlot[] = [];

  // Stack compatible ammo directly into the equipped ammo slot
  if (targetSlot === 'ammo' && state.equipment.ammo?.itemId === incoming.itemId) {
    state.inventory = simInventory;
    state.equipment.ammo = {
      itemId: incoming.itemId,
      quantity: state.equipment.ammo.quantity + incoming.quantity
    };
    logEvent(state, 'info', `Equipped ${incoming.quantity}x ${def.name}.`);
    return { ok: true, equippedItemId: def.id, slot: targetSlot, unequippedItems: [] };
  }

  const currentInTarget = state.equipment[targetSlot];
  if (currentInTarget) {
    displaced.push({ itemId: currentInTarget.itemId, quantity: currentInTarget.quantity });
  }

  let clearShield = false;
  let clearWeapon = false;

  if (targetSlot === 'weapon' && def.twoHanded && state.equipment.shield) {
    clearShield = true;
    displaced.push({
      itemId: state.equipment.shield.itemId,
      quantity: state.equipment.shield.quantity
    });
  } else if (targetSlot === 'shield' && state.equipment.weapon) {
    const equippedWeaponDef = getItemDef(state.equipment.weapon.itemId);
    if (equippedWeaponDef?.twoHanded) {
      clearWeapon = true;
      displaced.push({
        itemId: state.equipment.weapon.itemId,
        quantity: state.equipment.weapon.quantity
      });
    }
  }

  for (const item of displaced) {
    const placed = addItem(simInventory, item.itemId, item.quantity);
    if (!placed.ok) {
      const reason = 'Not enough inventory space to swap equipment.';
      logEvent(state, 'warning', reason);
      return { ok: false, reason };
    }
  }

  state.inventory = simInventory;
  state.equipment[targetSlot] = incoming;
  if (clearShield) state.equipment.shield = null;
  if (clearWeapon) state.equipment.weapon = null;

  logEvent(state, 'info', `Equipped ${def.name}.`);
  return {
    ok: true,
    equippedItemId: def.id,
    slot: targetSlot,
    unequippedItems: displaced
  };
}

export function unequipItem(state: GameState, slot: EquipmentSlot): EquipResult {
  const equipped = state.equipment[slot];
  if (!equipped) {
    return { ok: false, reason: `No item equipped in ${slot}.` };
  }
  const placed = addItem(state.inventory, equipped.itemId, equipped.quantity);
  if (!placed.ok) {
    const reason = 'Inventory is full. Free a slot before unequipping.';
    logEvent(state, 'warning', reason);
    return { ok: false, reason };
  }
  const def = getItemDef(equipped.itemId);
  state.equipment[slot] = null;
  logEvent(state, 'info', `Unequipped ${def?.name ?? equipped.itemId}.`);
  return {
    ok: true,
    slot,
    unequippedItems: [{ itemId: equipped.itemId, quantity: equipped.quantity }]
  };
}

/**
 * Returns the skill level required to use a tool of the given kind for gathering.
 */
export function getToolGatheringSkill(toolKind: ToolKind): 'woodcutting' | 'mining' | null {
  if (toolKind === 'axe') return 'woodcutting';
  if (toolKind === 'pickaxe') return 'mining';
  return null;
}

/**
 * Finds the highest-tier usable tool of the requested kind across equipped slots and inventory.
 * Respects `def.toolLevelReq` for axes (Woodcutting) and pickaxes (Mining).
 */
export function findBestTool(
  state: GameState,
  toolKind: ToolKind
): { itemId: string; tier: number } | null {
  let best: { itemId: string; tier: number } | null = null;
  const reqSkill = getToolGatheringSkill(toolKind);
  const playerSkillLevel = reqSkill ? state.skills[reqSkill].level : Infinity;

  const inspect = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def || def.toolKind !== toolKind) return;
    const reqLevel = def.toolLevelReq ?? 1;
    if (reqSkill && playerSkillLevel < reqLevel) return;
    const tier = def.toolTier ?? 1;
    if (!best || tier > best.tier) {
      best = { itemId: def.id, tier };
    }
  };

  for (const slot of EQUIPMENT_SLOTS) {
    const equipped = state.equipment[slot];
    if (equipped) inspect(equipped.itemId);
  }
  for (const slot of state.inventory) {
    if (slot) inspect(slot.itemId);
  }
  return best;
}

/**
 * If the player owns at least one tool of `toolKind` but lacks the gathering skill
 * level for all of them, returns the lowest-level locked tool so callers can emit a clear warning.
 */
export function findLockedToolHint(
  state: GameState,
  toolKind: ToolKind
): { itemId: string; name: string; skill: 'woodcutting' | 'mining'; levelReq: number } | null {
  const reqSkill = getToolGatheringSkill(toolKind);
  if (!reqSkill) return null;
  const playerSkillLevel = state.skills[reqSkill].level;
  let lowest: { itemId: string; name: string; skill: 'woodcutting' | 'mining'; levelReq: number } | null = null;

  const inspect = (itemId: string) => {
    const def = getItemDef(itemId);
    if (!def || def.toolKind !== toolKind) return;
    const levelReq = def.toolLevelReq ?? 1;
    if (playerSkillLevel >= levelReq) return;
    if (!lowest || levelReq < lowest.levelReq) {
      lowest = { itemId: def.id, name: def.name, skill: reqSkill, levelReq };
    }
  };

  for (const slot of EQUIPMENT_SLOTS) {
    const equipped = state.equipment[slot];
    if (equipped) inspect(equipped.itemId);
  }
  for (const slot of state.inventory) {
    if (slot) inspect(slot.itemId);
  }
  return lowest;
}
