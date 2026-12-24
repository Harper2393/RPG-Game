import {
  CookingRecipeDef,
  GatheringNodeDef,
  SmithingRecipeDef,
  SpellDef
} from '../engine/types';

export const SPELLS_DATA: readonly SpellDef[] = [
  {
    id: 'wind_strike',
    name: 'Wind Strike',
    levelReq: 1,
    baseCastXp: 5.5,
    maxHit: 4,
    runes: [
      { itemId: 'air_rune', quantity: 1 },
      { itemId: 'mind_rune', quantity: 1 }
    ],
    attackSpeedTicks: 5
  },
  {
    id: 'water_bolt',
    name: 'Water Bolt',
    levelReq: 15,
    baseCastXp: 16.5,
    maxHit: 10,
    runes: [
      { itemId: 'water_rune', quantity: 2 },
      { itemId: 'air_rune', quantity: 2 },
      { itemId: 'chaos_rune', quantity: 1 }
    ],
    attackSpeedTicks: 5
  },
  {
    id: 'fire_blast',
    name: 'Fire Blast',
    levelReq: 30,
    baseCastXp: 34.5,
    maxHit: 16,
    runes: [
      { itemId: 'fire_rune', quantity: 3 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'chaos_rune', quantity: 2 }
    ],
    attackSpeedTicks: 5
  }
];

export function getSpellDef(id: string): SpellDef | undefined {
  return SPELLS_DATA.find((s) => s.id === id);
}

export const GATHERING_NODES_DATA: readonly GatheringNodeDef[] = [
  // Woodcutting
  {
    id: 'normal_tree',
    skill: 'woodcutting',
    name: 'Courtyard Pine',
    levelReq: 1,
    xp: 25,
    itemId: 'normal_logs',
    requiredTool: 'axe',
    baseTicks: 4,
    successChanceBase: 0.72,
    location: 'Oakhaven Grove'
  },
  {
    id: 'oak_tree',
    skill: 'woodcutting',
    name: 'Oak Tree',
    levelReq: 15,
    xp: 37.5,
    itemId: 'oak_logs',
    requiredTool: 'axe',
    baseTicks: 5,
    successChanceBase: 0.62,
    location: 'Oakhaven Grove'
  },
  {
    id: 'willow_tree',
    skill: 'woodcutting',
    name: 'Willow Tree',
    levelReq: 30,
    xp: 67.5,
    itemId: 'willow_logs',
    requiredTool: 'axe',
    baseTicks: 5,
    successChanceBase: 0.56,
    location: 'Riverbank'
  },
  {
    id: 'yew_tree',
    skill: 'woodcutting',
    name: 'Ancient Yew',
    levelReq: 45,
    xp: 125,
    itemId: 'yew_logs',
    requiredTool: 'axe',
    baseTicks: 6,
    successChanceBase: 0.45,
    location: 'Whisperwood Edge'
  },

  // Mining
  {
    id: 'copper_rock',
    skill: 'mining',
    name: 'Copper Vein',
    levelReq: 1,
    xp: 17.5,
    itemId: 'copper_ore',
    requiredTool: 'pickaxe',
    baseTicks: 4,
    successChanceBase: 0.75,
    location: 'Oakhaven Quarry'
  },
  {
    id: 'tin_rock',
    skill: 'mining',
    name: 'Tin Vein',
    levelReq: 1,
    xp: 17.5,
    itemId: 'tin_ore',
    requiredTool: 'pickaxe',
    baseTicks: 4,
    successChanceBase: 0.75,
    location: 'Oakhaven Quarry'
  },
  {
    id: 'iron_rock',
    skill: 'mining',
    name: 'Iron Vein',
    levelReq: 15,
    xp: 35,
    itemId: 'iron_ore',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.6,
    location: 'Oakhaven Quarry'
  },
  {
    id: 'coal_rock',
    skill: 'mining',
    name: 'Coal Seam',
    levelReq: 30,
    xp: 50,
    itemId: 'coal',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.52,
    location: 'Ironcrag Shaft'
  },
  {
    id: 'mithril_rock',
    skill: 'mining',
    name: 'Mithril Vein',
    levelReq: 45,
    xp: 80,
    itemId: 'mithril_ore',
    requiredTool: 'pickaxe',
    baseTicks: 6,
    successChanceBase: 0.42,
    location: 'Ironcrag Shaft'
  },

  // Fishing
  {
    id: 'shrimp_spot',
    skill: 'fishing',
    name: 'Shrimp Shallows',
    levelReq: 1,
    xp: 15,
    itemId: 'raw_shrimp',
    requiredTool: 'net',
    baseTicks: 4,
    successChanceBase: 0.78,
    location: 'Oakhaven Dock'
  },
  {
    id: 'trout_spot',
    skill: 'fishing',
    name: 'Trout Rapids',
    levelReq: 15,
    xp: 50,
    itemId: 'raw_trout',
    requiredTool: 'rod',
    baseTicks: 5,
    successChanceBase: 0.64,
    location: 'Oakhaven Dock'
  },
  {
    id: 'salmon_spot',
    skill: 'fishing',
    name: 'Salmon Weir',
    levelReq: 25,
    xp: 70,
    itemId: 'raw_salmon',
    requiredTool: 'rod',
    baseTicks: 5,
    successChanceBase: 0.56,
    location: 'Riverbank'
  },
  {
    id: 'lobster_spot',
    skill: 'fishing',
    name: 'Lobster Cove',
    levelReq: 40,
    xp: 90,
    itemId: 'raw_lobster',
    requiredTool: 'lobster_pot',
    baseTicks: 6,
    successChanceBase: 0.48,
    location: 'Saltmere Cove'
  }
];

export function getGatheringNodeDef(id: string): GatheringNodeDef | undefined {
  return GATHERING_NODES_DATA.find((n) => n.id === id);
}

export const COOKING_RECIPES_DATA: readonly CookingRecipeDef[] = [
  {
    id: 'cook_shrimp',
    name: 'Cook Shrimp',
    rawItemId: 'raw_shrimp',
    cookedItemId: 'cooked_shrimp',
    burntItemId: 'burnt_fish',
    levelReq: 1,
    stopBurnLevel: 34,
    baseBurnChance: 0.4,
    xp: 30,
    ticks: 3
  },
  {
    id: 'cook_trout',
    name: 'Cook Trout',
    rawItemId: 'raw_trout',
    cookedItemId: 'cooked_trout',
    burntItemId: 'burnt_fish',
    levelReq: 15,
    stopBurnLevel: 49,
    baseBurnChance: 0.45,
    xp: 70,
    ticks: 3
  },
  {
    id: 'cook_salmon',
    name: 'Cook Salmon',
    rawItemId: 'raw_salmon',
    cookedItemId: 'cooked_salmon',
    burntItemId: 'burnt_fish',
    levelReq: 25,
    stopBurnLevel: 58,
    baseBurnChance: 0.48,
    xp: 90,
    ticks: 3
  },
  {
    id: 'cook_lobster',
    name: 'Cook Lobster',
    rawItemId: 'raw_lobster',
    cookedItemId: 'cooked_lobster',
    burntItemId: 'burnt_fish',
    levelReq: 40,
    stopBurnLevel: 74,
    baseBurnChance: 0.52,
    xp: 120,
    ticks: 3
  }
];

export function getCookingRecipeDef(id: string): CookingRecipeDef | undefined {
  return COOKING_RECIPES_DATA.find((r) => r.id === id);
}

export const SMITHING_RECIPES_DATA: readonly SmithingRecipeDef[] = [
  // Smelting
  {
    id: 'smelt_bronze_bar',
    name: 'Smelt Bronze Bar',
    kind: 'smelt',
    levelReq: 1,
    xp: 12.5,
    ticks: 3,
    ingredients: [
      { itemId: 'copper_ore', quantity: 1 },
      { itemId: 'tin_ore', quantity: 1 }
    ],
    outputItemId: 'bronze_bar',
    outputQuantity: 1,
    tier: 'bronze'
  },
  {
    id: 'smelt_iron_bar',
    name: 'Smelt Iron Bar',
    kind: 'smelt',
    levelReq: 15,
    xp: 25,
    ticks: 3,
    ingredients: [{ itemId: 'iron_ore', quantity: 1 }],
    outputItemId: 'iron_bar',
    outputQuantity: 1,
    tier: 'iron'
  },
  {
    id: 'smelt_steel_bar',
    name: 'Smelt Steel Bar',
    kind: 'smelt',
    levelReq: 30,
    xp: 35,
    ticks: 4,
    ingredients: [
      { itemId: 'iron_ore', quantity: 1 },
      { itemId: 'coal', quantity: 2 }
    ],
    outputItemId: 'steel_bar',
    outputQuantity: 1,
    tier: 'steel'
  },
  {
    id: 'smelt_mithril_bar',
    name: 'Smelt Mithril Bar',
    kind: 'smelt',
    levelReq: 45,
    xp: 60,
    ticks: 4,
    ingredients: [
      { itemId: 'mithril_ore', quantity: 1 },
      { itemId: 'coal', quantity: 4 }
    ],
    outputItemId: 'mithril_bar',
    outputQuantity: 1,
    tier: 'mithril'
  },

  // Forging — Bronze
  {
    id: 'forge_bronze_dagger',
    name: 'Bronze Dagger',
    kind: 'forge',
    levelReq: 1,
    xp: 12.5,
    ticks: 3,
    ingredients: [{ itemId: 'bronze_bar', quantity: 1 }],
    outputItemId: 'bronze_dagger',
    outputQuantity: 1,
    tier: 'bronze'
  },
  {
    id: 'forge_bronze_arrowheads',
    name: 'Bronze Arrowheads (x15)',
    kind: 'forge',
    levelReq: 3,
    xp: 12.5,
    ticks: 3,
    ingredients: [{ itemId: 'bronze_bar', quantity: 1 }],
    outputItemId: 'bronze_arrowheads',
    outputQuantity: 15,
    tier: 'bronze'
  },
  {
    id: 'forge_bronze_sword',
    name: 'Bronze Sword',
    kind: 'forge',
    levelReq: 4,
    xp: 25,
    ticks: 4,
    ingredients: [{ itemId: 'bronze_bar', quantity: 2 }],
    outputItemId: 'bronze_sword',
    outputQuantity: 1,
    tier: 'bronze'
  },
  {
    id: 'forge_bronze_shield',
    name: 'Bronze Kiteshield',
    kind: 'forge',
    levelReq: 8,
    xp: 37.5,
    ticks: 4,
    ingredients: [{ itemId: 'bronze_bar', quantity: 3 }],
    outputItemId: 'bronze_shield',
    outputQuantity: 1,
    tier: 'bronze'
  },
  {
    id: 'forge_bronze_body',
    name: 'Bronze Platebody',
    kind: 'forge',
    levelReq: 12,
    xp: 62.5,
    ticks: 5,
    ingredients: [{ itemId: 'bronze_bar', quantity: 5 }],
    outputItemId: 'bronze_body',
    outputQuantity: 1,
    tier: 'bronze'
  },

  // Forging — Iron
  {
    id: 'forge_iron_dagger',
    name: 'Iron Dagger',
    kind: 'forge',
    levelReq: 15,
    xp: 25,
    ticks: 3,
    ingredients: [{ itemId: 'iron_bar', quantity: 1 }],
    outputItemId: 'iron_dagger',
    outputQuantity: 1,
    tier: 'iron'
  },
  {
    id: 'forge_iron_arrowheads',
    name: 'Iron Arrowheads (x15)',
    kind: 'forge',
    levelReq: 18,
    xp: 25,
    ticks: 3,
    ingredients: [{ itemId: 'iron_bar', quantity: 1 }],
    outputItemId: 'iron_arrowheads',
    outputQuantity: 15,
    tier: 'iron'
  },
  {
    id: 'forge_iron_sword',
    name: 'Iron Sword',
    kind: 'forge',
    levelReq: 19,
    xp: 50,
    ticks: 4,
    ingredients: [{ itemId: 'iron_bar', quantity: 2 }],
    outputItemId: 'iron_sword',
    outputQuantity: 1,
    tier: 'iron'
  },
  {
    id: 'forge_iron_helm',
    name: 'Iron Helm',
    kind: 'forge',
    levelReq: 22,
    xp: 50,
    ticks: 4,
    ingredients: [{ itemId: 'iron_bar', quantity: 2 }],
    outputItemId: 'iron_helm',
    outputQuantity: 1,
    tier: 'iron'
  },
  {
    id: 'forge_iron_body',
    name: 'Iron Platebody',
    kind: 'forge',
    levelReq: 27,
    xp: 125,
    ticks: 5,
    ingredients: [{ itemId: 'iron_bar', quantity: 5 }],
    outputItemId: 'iron_body',
    outputQuantity: 1,
    tier: 'iron'
  },

  // Forging — Steel
  {
    id: 'forge_steel_arrowheads',
    name: 'Steel Arrowheads (x15)',
    kind: 'forge',
    levelReq: 31,
    xp: 37.5,
    ticks: 3,
    ingredients: [{ itemId: 'steel_bar', quantity: 1 }],
    outputItemId: 'steel_arrowheads',
    outputQuantity: 15,
    tier: 'steel'
  },
  {
    id: 'forge_steel_sword',
    name: 'Steel Sword',
    kind: 'forge',
    levelReq: 34,
    xp: 75,
    ticks: 4,
    ingredients: [{ itemId: 'steel_bar', quantity: 2 }],
    outputItemId: 'steel_sword',
    outputQuantity: 1,
    tier: 'steel'
  },
  {
    id: 'forge_steel_shield',
    name: 'Steel Kiteshield',
    kind: 'forge',
    levelReq: 38,
    xp: 112.5,
    ticks: 4,
    ingredients: [{ itemId: 'steel_bar', quantity: 3 }],
    outputItemId: 'steel_shield',
    outputQuantity: 1,
    tier: 'steel'
  },
  {
    id: 'forge_steel_body',
    name: 'Steel Platebody',
    kind: 'forge',
    levelReq: 42,
    xp: 187.5,
    ticks: 5,
    ingredients: [{ itemId: 'steel_bar', quantity: 5 }],
    outputItemId: 'steel_body',
    outputQuantity: 1,
    tier: 'steel'
  },

  // Forging — Mithril
  {
    id: 'forge_mithril_arrowheads',
    name: 'Mithril Arrowheads (x15)',
    kind: 'forge',
    levelReq: 46,
    xp: 50,
    ticks: 3,
    ingredients: [{ itemId: 'mithril_bar', quantity: 1 }],
    outputItemId: 'mithril_arrowheads',
    outputQuantity: 15,
    tier: 'mithril'
  },
  {
    id: 'forge_mithril_sword',
    name: 'Mithril Sword',
    kind: 'forge',
    levelReq: 50,
    xp: 100,
    ticks: 4,
    ingredients: [{ itemId: 'mithril_bar', quantity: 2 }],
    outputItemId: 'mithril_sword',
    outputQuantity: 1,
    tier: 'mithril'
  },
  {
    id: 'forge_mithril_body',
    name: 'Mithril Platebody',
    kind: 'forge',
    levelReq: 58,
    xp: 250,
    ticks: 5,
    ingredients: [{ itemId: 'mithril_bar', quantity: 5 }],
    outputItemId: 'mithril_body',
    outputQuantity: 1,
    tier: 'mithril'
  }
];

export function getSmithingRecipeDef(id: string): SmithingRecipeDef | undefined {
  return SMITHING_RECIPES_DATA.find((r) => r.id === id);
}
