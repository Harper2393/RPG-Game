import { EnemyDef } from '../engine/types';

export const ENEMIES_DATA: readonly EnemyDef[] = [
  {
    id: 'field_rat',
    name: 'Field Rat',
    combatLevel: 3,
    maxHp: 8,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 2, strength: 2, defence: 2, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 0,
      rangedDefence: 0,
      magicDefence: 0
    },
    loot: [
      { itemId: 'coins', minQty: 3, maxQty: 12, chance: 0.9 },
      { itemId: 'raw_shrimp', minQty: 1, maxQty: 1, chance: 0.45 },
      { itemId: 'air_rune', minQty: 3, maxQty: 6, chance: 0.3 }
    ],
    location: 'Granary Cellar',
    color: '#7a6855'
  },
  {
    id: 'goblin_raider',
    name: 'Goblin Raider',
    combatLevel: 11,
    maxHp: 18,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 9, strength: 8, defence: 8, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 4,
      strengthBonus: 4,
      meleeDefence: 5,
      rangedDefence: 3,
      magicDefence: -2
    },
    loot: [
      { itemId: 'coins', minQty: 10, maxQty: 28, chance: 0.95 },
      { itemId: 'bronze_arrow', minQty: 4, maxQty: 10, chance: 0.4 },
      { itemId: 'mind_rune', minQty: 2, maxQty: 5, chance: 0.35 },
      { itemId: 'bronze_dagger', minQty: 1, maxQty: 1, chance: 0.12 },
      { itemId: 'copper_ore', minQty: 1, maxQty: 1, chance: 0.25 }
    ],
    location: 'Whisperwood Road',
    color: '#5a7338'
  },
  {
    id: 'skeleton_archer',
    name: 'Skeleton Archer',
    combatLevel: 22,
    maxHp: 28,
    attackSpeedTicks: 4,
    attackCategory: 'ranged',
    stats: { attack: 14, strength: 12, defence: 16, ranged: 20, magic: 1 },
    bonuses: {
      attackBonus: 12,
      strengthBonus: 8,
      meleeDefence: 10,
      rangedDefence: 16,
      magicDefence: 4
    },
    loot: [
      { itemId: 'coins', minQty: 22, maxQty: 55, chance: 0.95 },
      { itemId: 'iron_arrow', minQty: 5, maxQty: 14, chance: 0.55 },
      { itemId: 'water_rune', minQty: 3, maxQty: 7, chance: 0.35 },
      { itemId: 'chaos_rune', minQty: 1, maxQty: 3, chance: 0.2 },
      { itemId: 'sealed_dispatch', minQty: 1, maxQty: 1, chance: 0.4 }
    ],
    location: 'Whisperwood Road',
    color: '#c9bfae'
  },
  {
    id: 'dark_cultist',
    name: 'Dark Cultist',
    combatLevel: 34,
    maxHp: 42,
    attackSpeedTicks: 5,
    attackCategory: 'magic',
    stats: { attack: 18, strength: 15, defence: 24, ranged: 12, magic: 30 },
    bonuses: {
      attackBonus: 16,
      strengthBonus: 12,
      meleeDefence: 16,
      rangedDefence: 22,
      magicDefence: 26
    },
    loot: [
      { itemId: 'coins', minQty: 40, maxQty: 95, chance: 0.95 },
      { itemId: 'fire_rune', minQty: 5, maxQty: 12, chance: 0.5 },
      { itemId: 'chaos_rune', minQty: 2, maxQty: 5, chance: 0.45 },
      { itemId: 'cooked_trout', minQty: 1, maxQty: 1, chance: 0.35 },
      { itemId: 'steel_dagger', minQty: 1, maxQty: 1, chance: 0.08 }
    ],
    location: 'Sunken Shrine',
    color: '#4f3a36'
  },
  {
    id: 'ironcrag_guard',
    name: 'Ironcrag Guard',
    combatLevel: 48,
    maxHp: 64,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 36, strength: 34, defence: 38, ranged: 18, magic: 12 },
    bonuses: {
      attackBonus: 26,
      strengthBonus: 24,
      meleeDefence: 34,
      rangedDefence: 28,
      magicDefence: 14
    },
    loot: [
      { itemId: 'coins', minQty: 75, maxQty: 160, chance: 1.0 },
      { itemId: 'steel_arrow', minQty: 8, maxQty: 18, chance: 0.4 },
      { itemId: 'mithril_ore', minQty: 1, maxQty: 1, chance: 0.3 },
      { itemId: 'cooked_lobster', minQty: 1, maxQty: 1, chance: 0.3 },
      { itemId: 'iron_helm', minQty: 1, maxQty: 1, chance: 0.12 }
    ],
    location: 'Ironcrag Outpost',
    color: '#5a6069'
  }
];

export function getEnemyDef(id: string): EnemyDef | undefined {
  return ENEMIES_DATA.find((e) => e.id === id);
}
