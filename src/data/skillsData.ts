import {
  CookingRecipeDef,
  CraftingRecipeDef,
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
  },
  {
    id: 'earth_wave',
    name: 'Earth Wave',
    levelReq: 45,
    baseCastXp: 48,
    maxHit: 22,
    runes: [
      { itemId: 'earth_rune', quantity: 4 },
      { itemId: 'air_rune', quantity: 3 },
      { itemId: 'death_rune', quantity: 1 }
    ],
    attackSpeedTicks: 5
  },
  {
    id: 'eldorian_surge',
    name: 'Eldorian Surge',
    levelReq: 62,
    baseCastXp: 68,
    maxHit: 30,
    runes: [
      { itemId: 'fire_rune', quantity: 5 },
      { itemId: 'air_rune', quantity: 4 },
      { itemId: 'blood_rune', quantity: 2 },
      { itemId: 'death_rune', quantity: 1 }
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
    id: 'maple_tree',
    skill: 'woodcutting',
    name: 'Maple Tree',
    levelReq: 35,
    xp: 90,
    itemId: 'maple_logs',
    requiredTool: 'axe',
    baseTicks: 5,
    successChanceBase: 0.5,
    location: 'Whisperwood Grove'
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
  {
    id: 'magic_tree',
    skill: 'woodcutting',
    name: 'Magic Tree',
    levelReq: 75,
    xp: 250,
    itemId: 'magic_logs',
    requiredTool: 'axe',
    baseTicks: 7,
    successChanceBase: 0.32,
    location: 'Silverbrook Valley'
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
    id: 'silver_rock',
    skill: 'mining',
    name: 'Silver Vein',
    levelReq: 20,
    xp: 40,
    itemId: 'silver_ore',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.55,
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
    id: 'gold_rock',
    skill: 'mining',
    name: 'Gold Vein',
    levelReq: 40,
    xp: 65,
    itemId: 'gold_ore',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.46,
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
  {
    id: 'adamantite_rock',
    skill: 'mining',
    name: 'Adamantite Vein',
    levelReq: 60,
    xp: 105,
    itemId: 'adamantite_ore',
    requiredTool: 'pickaxe',
    baseTicks: 6,
    successChanceBase: 0.36,
    location: 'Deepcrag Cavern'
  },
  {
    id: 'runite_rock',
    skill: 'mining',
    name: 'Runite Vein',
    levelReq: 75,
    xp: 145,
    itemId: 'runite_ore',
    requiredTool: 'pickaxe',
    baseTicks: 7,
    successChanceBase: 0.3,
    location: 'Highgate Ridge'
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
    id: 'cook_chicken',
    name: 'Cook Chicken',
    rawItemId: 'raw_chicken',
    cookedItemId: 'cooked_chicken',
    burntItemId: 'burnt_fish',
    levelReq: 1,
    stopBurnLevel: 30,
    baseBurnChance: 0.35,
    xp: 30,
    ticks: 3
  },
  {
    id: 'cook_beef',
    name: 'Cook Beef',
    rawItemId: 'raw_beef',
    cookedItemId: 'cooked_beef',
    burntItemId: 'burnt_fish',
    levelReq: 1,
    stopBurnLevel: 32,
    baseBurnChance: 0.38,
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
    id: 'smelt_silver_bar',
    name: 'Smelt Silver Bar',
    kind: 'smelt',
    levelReq: 20,
    xp: 28,
    ticks: 3,
    ingredients: [{ itemId: 'silver_ore', quantity: 1 }],
    outputItemId: 'silver_bar',
    outputQuantity: 1,
    tier: 'silver'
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
    id: 'smelt_gold_bar',
    name: 'Smelt Gold Bar',
    kind: 'smelt',
    levelReq: 40,
    xp: 45,
    ticks: 4,
    ingredients: [{ itemId: 'gold_ore', quantity: 1 }],
    outputItemId: 'gold_bar',
    outputQuantity: 1,
    tier: 'gold'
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
  {
    id: 'smelt_adamant_bar',
    name: 'Smelt Adamant Bar',
    kind: 'smelt',
    levelReq: 60,
    xp: 85,
    ticks: 5,
    ingredients: [
      { itemId: 'adamantite_ore', quantity: 1 },
      { itemId: 'coal', quantity: 6 }
    ],
    outputItemId: 'adamant_bar',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'smelt_rune_bar',
    name: 'Smelt Rune Bar',
    kind: 'smelt',
    levelReq: 75,
    xp: 120,
    ticks: 5,
    ingredients: [
      { itemId: 'runite_ore', quantity: 1 },
      { itemId: 'coal', quantity: 8 }
    ],
    outputItemId: 'rune_bar',
    outputQuantity: 1,
    tier: 'rune'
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
    id: 'forge_steel_greatsword',
    name: 'Steel Greatsword',
    kind: 'forge',
    levelReq: 36,
    xp: 112.5,
    ticks: 5,
    ingredients: [{ itemId: 'steel_bar', quantity: 3 }],
    outputItemId: 'steel_greatsword',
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
    id: 'forge_mithril_greatsword',
    name: 'Mithril Greatsword',
    kind: 'forge',
    levelReq: 53,
    xp: 150,
    ticks: 5,
    ingredients: [{ itemId: 'mithril_bar', quantity: 3 }],
    outputItemId: 'mithril_greatsword',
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
  },

  // Forging — Adamant
  {
    id: 'forge_adamant_dagger',
    name: 'Adamant Dagger',
    kind: 'forge',
    levelReq: 61,
    xp: 62.5,
    ticks: 4,
    ingredients: [{ itemId: 'adamant_bar', quantity: 1 }],
    outputItemId: 'adamant_dagger',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_arrowheads',
    name: 'Adamant Arrowheads (x15)',
    kind: 'forge',
    levelReq: 63,
    xp: 62.5,
    ticks: 3,
    ingredients: [{ itemId: 'adamant_bar', quantity: 1 }],
    outputItemId: 'adamant_arrowheads',
    outputQuantity: 15,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_sword',
    name: 'Adamant Sword',
    kind: 'forge',
    levelReq: 65,
    xp: 125,
    ticks: 4,
    ingredients: [{ itemId: 'adamant_bar', quantity: 2 }],
    outputItemId: 'adamant_sword',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_scimitar',
    name: 'Adamant Scimitar',
    kind: 'forge',
    levelReq: 67,
    xp: 125,
    ticks: 4,
    ingredients: [{ itemId: 'adamant_bar', quantity: 2 }],
    outputItemId: 'adamant_scimitar',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_greatsword',
    name: 'Adamant Greatsword',
    kind: 'forge',
    levelReq: 69,
    xp: 187.5,
    ticks: 5,
    ingredients: [{ itemId: 'adamant_bar', quantity: 3 }],
    outputItemId: 'adamant_greatsword',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_helm',
    name: 'Adamant Helm',
    kind: 'forge',
    levelReq: 70,
    xp: 125,
    ticks: 4,
    ingredients: [{ itemId: 'adamant_bar', quantity: 2 }],
    outputItemId: 'adamant_helm',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_shield',
    name: 'Adamant Kiteshield',
    kind: 'forge',
    levelReq: 72,
    xp: 187.5,
    ticks: 5,
    ingredients: [{ itemId: 'adamant_bar', quantity: 3 }],
    outputItemId: 'adamant_shield',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_legs',
    name: 'Adamant Platelegs',
    kind: 'forge',
    levelReq: 73,
    xp: 187.5,
    ticks: 5,
    ingredients: [{ itemId: 'adamant_bar', quantity: 3 }],
    outputItemId: 'adamant_legs',
    outputQuantity: 1,
    tier: 'adamant'
  },
  {
    id: 'forge_adamant_body',
    name: 'Adamant Platebody',
    kind: 'forge',
    levelReq: 74,
    xp: 312.5,
    ticks: 5,
    ingredients: [{ itemId: 'adamant_bar', quantity: 5 }],
    outputItemId: 'adamant_body',
    outputQuantity: 1,
    tier: 'adamant'
  },

  // Forging — Rune
  {
    id: 'forge_rune_dagger',
    name: 'Rune Dagger',
    kind: 'forge',
    levelReq: 76,
    xp: 80,
    ticks: 4,
    ingredients: [{ itemId: 'rune_bar', quantity: 1 }],
    outputItemId: 'rune_dagger',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_arrowheads',
    name: 'Rune Arrowheads (x15)',
    kind: 'forge',
    levelReq: 78,
    xp: 80,
    ticks: 3,
    ingredients: [{ itemId: 'rune_bar', quantity: 1 }],
    outputItemId: 'rune_arrowheads',
    outputQuantity: 15,
    tier: 'rune'
  },
  {
    id: 'forge_rune_sword',
    name: 'Rune Sword',
    kind: 'forge',
    levelReq: 80,
    xp: 160,
    ticks: 4,
    ingredients: [{ itemId: 'rune_bar', quantity: 2 }],
    outputItemId: 'rune_sword',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_scimitar',
    name: 'Rune Scimitar',
    kind: 'forge',
    levelReq: 82,
    xp: 160,
    ticks: 4,
    ingredients: [{ itemId: 'rune_bar', quantity: 2 }],
    outputItemId: 'rune_scimitar',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_greatsword',
    name: 'Rune Greatsword',
    kind: 'forge',
    levelReq: 85,
    xp: 240,
    ticks: 5,
    ingredients: [{ itemId: 'rune_bar', quantity: 3 }],
    outputItemId: 'rune_greatsword',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_helm',
    name: 'Rune Helm',
    kind: 'forge',
    levelReq: 86,
    xp: 160,
    ticks: 4,
    ingredients: [{ itemId: 'rune_bar', quantity: 2 }],
    outputItemId: 'rune_helm',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_shield',
    name: 'Rune Kiteshield',
    kind: 'forge',
    levelReq: 88,
    xp: 240,
    ticks: 5,
    ingredients: [{ itemId: 'rune_bar', quantity: 3 }],
    outputItemId: 'rune_shield',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_legs',
    name: 'Rune Platelegs',
    kind: 'forge',
    levelReq: 90,
    xp: 240,
    ticks: 5,
    ingredients: [{ itemId: 'rune_bar', quantity: 3 }],
    outputItemId: 'rune_legs',
    outputQuantity: 1,
    tier: 'rune'
  },
  {
    id: 'forge_rune_body',
    name: 'Rune Platebody',
    kind: 'forge',
    levelReq: 92,
    xp: 400,
    ticks: 6,
    ingredients: [{ itemId: 'rune_bar', quantity: 5 }],
    outputItemId: 'rune_body',
    outputQuantity: 1,
    tier: 'rune'
  }
];

export function getSmithingRecipeDef(id: string): SmithingRecipeDef | undefined {
  return SMITHING_RECIPES_DATA.find((r) => r.id === id);
}

export const CRAFTING_RECIPES_DATA: readonly CraftingRecipeDef[] = [
  // Arrow Crafting / Fletching
  {
    id: 'craft_arrow_shafts',
    name: 'Whittle Arrow Shafts (x15)',
    category: 'fletching',
    levelReq: 1,
    xp: 10,
    ticks: 2,
    ingredients: [{ itemId: 'normal_logs', quantity: 1 }],
    outputItemId: 'arrow_shaft',
    outputQuantity: 15
  },
  {
    id: 'craft_bronze_arrow',
    name: 'Bronze Arrows (x15)',
    category: 'fletching',
    levelReq: 1,
    xp: 18,
    ticks: 2,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'bronze_arrowheads', quantity: 15 }
    ],
    outputItemId: 'bronze_arrow',
    outputQuantity: 15
  },
  {
    id: 'craft_iron_arrow',
    name: 'Iron Arrows (x15)',
    category: 'fletching',
    levelReq: 12,
    xp: 35,
    ticks: 2,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'iron_arrowheads', quantity: 15 }
    ],
    outputItemId: 'iron_arrow',
    outputQuantity: 15
  },
  {
    id: 'craft_steel_arrow',
    name: 'Steel Arrows (x15)',
    category: 'fletching',
    levelReq: 25,
    xp: 55,
    ticks: 3,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'steel_arrowheads', quantity: 15 }
    ],
    outputItemId: 'steel_arrow',
    outputQuantity: 15
  },
  {
    id: 'craft_mithril_arrow',
    name: 'Mithril Arrows (x15)',
    category: 'fletching',
    levelReq: 38,
    xp: 80,
    ticks: 3,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'mithril_arrowheads', quantity: 15 }
    ],
    outputItemId: 'mithril_arrow',
    outputQuantity: 15
  },
  {
    id: 'craft_adamant_arrow',
    name: 'Adamant Arrows (x15)',
    category: 'fletching',
    levelReq: 50,
    xp: 115,
    ticks: 3,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'adamant_arrowheads', quantity: 15 }
    ],
    outputItemId: 'adamant_arrow',
    outputQuantity: 15
  },
  {
    id: 'craft_rune_arrow',
    name: 'Rune Arrows (x15)',
    category: 'fletching',
    levelReq: 62,
    xp: 165,
    ticks: 3,
    ingredients: [
      { itemId: 'arrow_shaft', quantity: 15 },
      { itemId: 'feather', quantity: 15 },
      { itemId: 'rune_arrowheads', quantity: 15 }
    ],
    outputItemId: 'rune_arrow',
    outputQuantity: 15
  },

  // Leather & Hide Armor (reusable needle + thread)
  {
    id: 'craft_leather_cowl',
    name: 'Leather Cowl',
    category: 'leather',
    levelReq: 5,
    xp: 24,
    ticks: 3,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'wolf_pelt', quantity: 1 },
      { itemId: 'thread', quantity: 1 }
    ],
    outputItemId: 'leather_cowl',
    outputQuantity: 1
  },
  {
    id: 'craft_leather_body',
    name: 'Leather Jerkin',
    category: 'leather',
    levelReq: 10,
    xp: 45,
    ticks: 3,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'wolf_pelt', quantity: 2 },
      { itemId: 'thread', quantity: 1 }
    ],
    outputItemId: 'leather_body',
    outputQuantity: 1
  },
  {
    id: 'craft_leather_chaps',
    name: 'Leather Chaps',
    category: 'leather',
    levelReq: 14,
    xp: 48,
    ticks: 3,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'wolf_pelt', quantity: 2 },
      { itemId: 'thread', quantity: 1 }
    ],
    outputItemId: 'leather_chaps',
    outputQuantity: 1
  },
  {
    id: 'craft_hard_leather_body',
    name: 'Hard Leather Brigandine',
    category: 'leather',
    levelReq: 24,
    xp: 78,
    ticks: 4,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'boar_hide', quantity: 2 },
      { itemId: 'thread', quantity: 1 }
    ],
    outputItemId: 'hard_leather_body',
    outputQuantity: 1
  },
  {
    id: 'craft_wyrmhide_chaps',
    name: 'Wyrmhide Chaps',
    category: 'leather',
    levelReq: 48,
    xp: 145,
    ticks: 4,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'wyrm_hide', quantity: 1 },
      { itemId: 'thread', quantity: 2 }
    ],
    outputItemId: 'wyrmhide_chaps',
    outputQuantity: 1
  },
  {
    id: 'craft_wyrmhide_body',
    name: 'Wyrmhide Coat',
    category: 'leather',
    levelReq: 52,
    xp: 210,
    ticks: 5,
    requiredTool: 'needle',
    ingredients: [
      { itemId: 'wyrm_hide', quantity: 2 },
      { itemId: 'thread', quantity: 2 }
    ],
    outputItemId: 'wyrmhide_body',
    outputQuantity: 1
  },

  // Gem Cutting (reusable chisel)
  {
    id: 'cut_sapphire',
    name: 'Cut Sapphire',
    category: 'gem',
    levelReq: 18,
    xp: 50,
    ticks: 2,
    requiredTool: 'chisel',
    ingredients: [{ itemId: 'uncut_sapphire', quantity: 1 }],
    outputItemId: 'cut_sapphire',
    outputQuantity: 1
  },
  {
    id: 'cut_emerald',
    name: 'Cut Emerald',
    category: 'gem',
    levelReq: 27,
    xp: 68,
    ticks: 2,
    requiredTool: 'chisel',
    ingredients: [{ itemId: 'uncut_emerald', quantity: 1 }],
    outputItemId: 'cut_emerald',
    outputQuantity: 1
  },
  {
    id: 'cut_ruby',
    name: 'Cut Ruby',
    category: 'gem',
    levelReq: 34,
    xp: 85,
    ticks: 2,
    requiredTool: 'chisel',
    ingredients: [{ itemId: 'uncut_ruby', quantity: 1 }],
    outputItemId: 'cut_ruby',
    outputQuantity: 1
  },
  {
    id: 'cut_diamond',
    name: 'Cut Diamond',
    category: 'gem',
    levelReq: 43,
    xp: 112,
    ticks: 2,
    requiredTool: 'chisel',
    ingredients: [{ itemId: 'uncut_diamond', quantity: 1 }],
    outputItemId: 'cut_diamond',
    outputQuantity: 1
  },

  // Gem Jewelry
  {
    id: 'craft_sapphire_ring',
    name: 'Sapphire Ring',
    category: 'jewelry',
    levelReq: 20,
    xp: 62,
    ticks: 3,
    ingredients: [
      { itemId: 'gold_bar', quantity: 1 },
      { itemId: 'cut_sapphire', quantity: 1 }
    ],
    outputItemId: 'sapphire_ring',
    outputQuantity: 1
  },
  {
    id: 'craft_emerald_ring',
    name: 'Emerald Ring',
    category: 'jewelry',
    levelReq: 30,
    xp: 86,
    ticks: 3,
    ingredients: [
      { itemId: 'gold_bar', quantity: 1 },
      { itemId: 'cut_emerald', quantity: 1 }
    ],
    outputItemId: 'emerald_ring',
    outputQuantity: 1
  },
  {
    id: 'craft_ruby_ring',
    name: 'Ruby Ring',
    category: 'jewelry',
    levelReq: 40,
    xp: 110,
    ticks: 3,
    ingredients: [
      { itemId: 'gold_bar', quantity: 1 },
      { itemId: 'cut_ruby', quantity: 1 }
    ],
    outputItemId: 'ruby_ring',
    outputQuantity: 1
  },
  {
    id: 'craft_diamond_ring',
    name: 'Diamond Ring',
    category: 'jewelry',
    levelReq: 55,
    xp: 165,
    ticks: 4,
    ingredients: [
      { itemId: 'gold_bar', quantity: 1 },
      { itemId: 'cut_diamond', quantity: 1 }
    ],
    outputItemId: 'diamond_ring',
    outputQuantity: 1
  },

  // Magic Staves
  {
    id: 'craft_elemental_staff',
    name: 'Elemental Staff',
    category: 'magic',
    levelReq: 35,
    xp: 98,
    ticks: 4,
    ingredients: [
      { itemId: 'willow_logs', quantity: 1 },
      { itemId: 'silver_bar', quantity: 1 },
      { itemId: 'air_rune', quantity: 2 }
    ],
    outputItemId: 'elemental_staff',
    outputQuantity: 1
  },
  {
    id: 'craft_eldorian_staff',
    name: 'Eldorian Greatstaff',
    category: 'magic',
    levelReq: 58,
    xp: 185,
    ticks: 5,
    ingredients: [
      { itemId: 'yew_logs', quantity: 1 },
      { itemId: 'gold_bar', quantity: 1 },
      { itemId: 'cut_ruby', quantity: 1 }
    ],
    outputItemId: 'eldorian_staff',
    outputQuantity: 1
  }
];

export function getCraftingRecipeDef(id: string): CraftingRecipeDef | undefined {
  return CRAFTING_RECIPES_DATA.find((r) => r.id === id);
}
