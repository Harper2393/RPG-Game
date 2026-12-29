import { EnemyDef } from '../engine/types';

export const ENEMIES_DATA: readonly EnemyDef[] = [
  {
    id: 'chicken',
    name: 'Chicken',
    combatLevel: 1,
    maxHp: 3,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 1, strength: 1, defence: 1, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 0,
      rangedDefence: 0,
      magicDefence: 0
    },
    loot: [
      { itemId: 'feather', minQty: 5, maxQty: 15, chance: 1.0 },
      { itemId: 'raw_chicken', minQty: 1, maxQty: 1, chance: 0.9 },
      { itemId: 'bones', minQty: 1, maxQty: 1, chance: 1.0 }
    ],
    location: 'Oakhaven Pasture',
    color: '#e8dec8'
  },
  {
    id: 'field_rat',
    name: 'Field Rat',
    combatLevel: 2,
    maxHp: 5,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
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
    id: 'goblin',
    name: 'Goblin',
    combatLevel: 3,
    maxHp: 6,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 3, strength: 3, defence: 2, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 0,
      rangedDefence: 0,
      magicDefence: 0
    },
    loot: [
      { itemId: 'coins', minQty: 4, maxQty: 14, chance: 0.92 },
      { itemId: 'bones', minQty: 1, maxQty: 1, chance: 1.0 },
      { itemId: 'mind_rune', minQty: 2, maxQty: 5, chance: 0.3 },
      { itemId: 'bronze_dagger', minQty: 1, maxQty: 1, chance: 0.1 }
    ],
    location: 'Oakhaven Outskirts',
    color: '#5f7d3a'
  },
  {
    id: 'meadow_cow',
    name: 'Pasture Cow',
    combatLevel: 3,
    maxHp: 8,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 2, strength: 2, defence: 2, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 0,
      rangedDefence: 0,
      magicDefence: 0
    },
    loot: [
      { itemId: 'raw_beef', minQty: 1, maxQty: 1, chance: 1.0 },
      { itemId: 'cowhide', minQty: 1, maxQty: 1, chance: 1.0 },
      { itemId: 'bones', minQty: 1, maxQty: 1, chance: 1.0 }
    ],
    location: 'Oakhaven Pasture',
    color: '#f0ece4'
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
    aggressive: true,
    aggroRadius: 4,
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
    aggressive: true,
    aggroRadius: 6,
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
    aggressive: true,
    aggroRadius: 4,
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
    aggressive: true,
    aggroRadius: 3.5,
    location: 'Ironcrag Outpost',
    color: '#5a6069'
  },
  {
    id: 'dire_wolf',
    name: 'Dire Wolf',
    combatLevel: 18,
    maxHp: 24,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 16, strength: 14, defence: 14, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 8,
      strengthBonus: 6,
      meleeDefence: 8,
      rangedDefence: 10,
      magicDefence: 2
    },
    loot: [
      { itemId: 'wolf_pelt', minQty: 1, maxQty: 1, chance: 0.8 },
      { itemId: 'coins', minQty: 14, maxQty: 36, chance: 0.85 },
      { itemId: 'feather', minQty: 5, maxQty: 12, chance: 0.45 },
      { itemId: 'uncut_sapphire', minQty: 1, maxQty: 1, chance: 0.18 },
      { itemId: 'boar_hide', minQty: 1, maxQty: 1, chance: 0.12 }
    ],
    location: 'Whisperwood Edge',
    color: '#6e6a63'
  },
  {
    id: 'highway_bandit',
    name: 'Highway Bandit',
    combatLevel: 29,
    maxHp: 38,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 24, strength: 22, defence: 20, ranged: 10, magic: 1 },
    bonuses: {
      attackBonus: 14,
      strengthBonus: 12,
      meleeDefence: 14,
      rangedDefence: 12,
      magicDefence: 4
    },
    loot: [
      { itemId: 'coins', minQty: 32, maxQty: 78, chance: 0.95 },
      { itemId: 'corrupted_ledger', minQty: 1, maxQty: 1, chance: 0.45 },
      { itemId: 'boar_hide', minQty: 1, maxQty: 1, chance: 0.4 },
      { itemId: 'thread', minQty: 2, maxQty: 5, chance: 0.35 },
      { itemId: 'attack_potion', minQty: 1, maxQty: 1, chance: 0.2 },
      { itemId: 'steel_dagger', minQty: 1, maxQty: 1, chance: 0.1 }
    ],
    aggressive: true,
    aggroRadius: 4,
    location: 'King’s Road',
    color: '#6e4736'
  },
  {
    id: 'mire_serpent',
    name: 'Mire Serpent',
    combatLevel: 41,
    maxHp: 52,
    attackSpeedTicks: 4,
    attackCategory: 'ranged',
    stats: { attack: 26, strength: 24, defence: 30, ranged: 34, magic: 18 },
    bonuses: {
      attackBonus: 20,
      strengthBonus: 18,
      meleeDefence: 22,
      rangedDefence: 28,
      magicDefence: 18
    },
    loot: [
      { itemId: 'coins', minQty: 55, maxQty: 120, chance: 0.95 },
      { itemId: 'raw_salmon', minQty: 1, maxQty: 2, chance: 0.45 },
      { itemId: 'uncut_emerald', minQty: 1, maxQty: 1, chance: 0.24 },
      { itemId: 'nature_rune', minQty: 3, maxQty: 7, chance: 0.4 },
      { itemId: 'cosmic_rune', minQty: 2, maxQty: 6, chance: 0.35 },
      { itemId: 'healing_draught', minQty: 1, maxQty: 1, chance: 0.2 }
    ],
    location: 'Saltmere Fen',
    color: '#3f5f46'
  },
  {
    id: 'frost_wraith',
    name: 'Frost Wraith',
    combatLevel: 56,
    maxHp: 74,
    attackSpeedTicks: 5,
    attackCategory: 'magic',
    stats: { attack: 32, strength: 28, defence: 40, ranged: 22, magic: 48 },
    bonuses: {
      attackBonus: 32,
      strengthBonus: 26,
      meleeDefence: 32,
      rangedDefence: 38,
      magicDefence: 44
    },
    loot: [
      { itemId: 'coins', minQty: 95, maxQty: 210, chance: 0.95 },
      { itemId: 'shrine_relic', minQty: 1, maxQty: 1, chance: 0.45 },
      { itemId: 'death_rune', minQty: 4, maxQty: 9, chance: 0.42 },
      { itemId: 'law_rune', minQty: 3, maxQty: 6, chance: 0.35 },
      { itemId: 'uncut_ruby', minQty: 1, maxQty: 1, chance: 0.22 },
      { itemId: 'magic_potion', minQty: 1, maxQty: 1, chance: 0.18 },
      { itemId: 'mystic_hat', minQty: 1, maxQty: 1, chance: 0.08 }
    ],
    aggressive: true,
    aggroRadius: 4,
    location: 'Sunken Shrine',
    color: '#5a7882'
  },
  {
    id: 'adamant_golem',
    name: 'Adamant Golem',
    combatLevel: 68,
    maxHp: 96,
    attackSpeedTicks: 5,
    attackCategory: 'melee',
    stats: { attack: 52, strength: 54, defence: 58, ranged: 16, magic: 18 },
    bonuses: {
      attackBonus: 38,
      strengthBonus: 36,
      meleeDefence: 54,
      rangedDefence: 48,
      magicDefence: 20
    },
    loot: [
      { itemId: 'coins', minQty: 140, maxQty: 310, chance: 1.0 },
      { itemId: 'adamantite_ore', minQty: 1, maxQty: 2, chance: 0.5 },
      { itemId: 'adamant_bar', minQty: 1, maxQty: 1, chance: 0.25 },
      { itemId: 'adamant_arrow', minQty: 8, maxQty: 20, chance: 0.35 },
      { itemId: 'uncut_diamond', minQty: 1, maxQty: 1, chance: 0.16 },
      { itemId: 'super_combat_potion', minQty: 1, maxQty: 1, chance: 0.15 },
      { itemId: 'adamant_helm', minQty: 1, maxQty: 1, chance: 0.09 }
    ],
    aggressive: true,
    aggroRadius: 3,
    location: 'Deepcrag Cavern',
    color: '#3f5b48'
  },
  {
    id: 'cinder_wyrm',
    name: 'Cinder Wyrm',
    combatLevel: 82,
    maxHp: 122,
    attackSpeedTicks: 4,
    attackCategory: 'ranged',
    stats: { attack: 60, strength: 58, defence: 64, ranged: 68, magic: 42 },
    bonuses: {
      attackBonus: 46,
      strengthBonus: 44,
      meleeDefence: 56,
      rangedDefence: 62,
      magicDefence: 44
    },
    loot: [
      { itemId: 'coins', minQty: 220, maxQty: 460, chance: 1.0 },
      { itemId: 'wyrm_hide', minQty: 1, maxQty: 2, chance: 0.72 },
      { itemId: 'fire_rune', minQty: 12, maxQty: 28, chance: 0.5 },
      { itemId: 'blood_rune', minQty: 5, maxQty: 12, chance: 0.38 },
      { itemId: 'rune_arrow', minQty: 8, maxQty: 18, chance: 0.3 },
      { itemId: 'ruby_ring', minQty: 1, maxQty: 1, chance: 0.1 },
      { itemId: 'adamant_scimitar', minQty: 1, maxQty: 1, chance: 0.08 }
    ],
    location: 'Ashen Caldera',
    color: '#8f4328'
  },
  {
    id: 'elder_runelord',
    name: 'Elder Runelord',
    combatLevel: 96,
    maxHp: 150,
    attackSpeedTicks: 5,
    attackCategory: 'magic',
    stats: { attack: 64, strength: 60, defence: 72, ranged: 50, magic: 82 },
    bonuses: {
      attackBonus: 56,
      strengthBonus: 52,
      meleeDefence: 62,
      rangedDefence: 66,
      magicDefence: 74
    },
    loot: [
      { itemId: 'coins', minQty: 360, maxQty: 720, chance: 1.0 },
      { itemId: 'runite_ore', minQty: 1, maxQty: 1, chance: 0.45 },
      { itemId: 'rune_bar', minQty: 1, maxQty: 1, chance: 0.28 },
      { itemId: 'blood_rune', minQty: 8, maxQty: 18, chance: 0.55 },
      { itemId: 'death_rune', minQty: 8, maxQty: 18, chance: 0.5 },
      { itemId: 'elder_elixir', minQty: 1, maxQty: 1, chance: 0.2 },
      { itemId: 'rune_sword', minQty: 1, maxQty: 1, chance: 0.09 },
      { itemId: 'eldorian_staff', minQty: 1, maxQty: 1, chance: 0.07 }
    ],
    location: 'Highgate Sanctum',
    color: '#34585c'
  },
  {
    id: 'coastal_crab',
    name: 'Sandclaw Crab',
    combatLevel: 3,
    maxHp: 8,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 3, strength: 3, defence: 4, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 0,
      strengthBonus: 0,
      meleeDefence: 4,
      rangedDefence: 3,
      magicDefence: -1
    },
    loot: [
      { itemId: 'coins', minQty: 6, maxQty: 18, chance: 0.9 },
      { itemId: 'raw_shrimp', minQty: 1, maxQty: 2, chance: 0.55 },
      { itemId: 'raw_trout', minQty: 1, maxQty: 1, chance: 0.28 },
      { itemId: 'uncut_sapphire', minQty: 1, maxQty: 1, chance: 0.1 }
    ],
    location: 'Saltmere Cove',
    color: '#c95c3f'
  },
  {
    id: 'young_wolf',
    name: 'Young Wolf',
    combatLevel: 6,
    maxHp: 12,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 6, strength: 7, defence: 5, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 2,
      strengthBonus: 2,
      meleeDefence: 2,
      rangedDefence: 2,
      magicDefence: 0
    },
    loot: [
      { itemId: 'wolf_pelt', minQty: 1, maxQty: 1, chance: 0.65 },
      { itemId: 'bones', minQty: 1, maxQty: 1, chance: 1.0 },
      { itemId: 'coins', minQty: 5, maxQty: 16, chance: 0.85 }
    ],
    location: 'Oakhaven Outskirts',
    color: '#80796d'
  },
  {
    id: 'road_highwayman',
    name: 'Road Highwayman',
    combatLevel: 7,
    maxHp: 15,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 7, strength: 8, defence: 6, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 4,
      strengthBonus: 4,
      meleeDefence: 4,
      rangedDefence: 3,
      magicDefence: 0
    },
    loot: [
      { itemId: 'coins', minQty: 8, maxQty: 22, chance: 0.92 },
      { itemId: 'thread', minQty: 1, maxQty: 3, chance: 0.35 },
      { itemId: 'feather', minQty: 3, maxQty: 8, chance: 0.3 },
      { itemId: 'bronze_sword', minQty: 1, maxQty: 1, chance: 0.1 }
    ],
    location: 'Silverbrook Road',
    color: '#5c4230'
  },
  {
    id: 'coast_smuggler',
    name: 'Coast Smuggler',
    combatLevel: 9,
    maxHp: 18,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    aggressive: false,
    stats: { attack: 9, strength: 10, defence: 8, ranged: 1, magic: 1 },
    bonuses: {
      attackBonus: 6,
      strengthBonus: 26,
      meleeDefence: 5,
      rangedDefence: 4,
      magicDefence: 1
    },
    loot: [
      { itemId: 'coins', minQty: 12, maxQty: 30, chance: 0.95 },
      { itemId: 'cooked_shrimp', minQty: 1, maxQty: 2, chance: 0.4 },
      { itemId: 'bronze_arrow', minQty: 4, maxQty: 10, chance: 0.35 },
      { itemId: 'iron_ore', minQty: 1, maxQty: 1, chance: 0.2 }
    ],
    location: 'Saltmere Cove',
    color: '#4d3a4a'
  },
  {
    id: 'cove_pirate',
    name: 'Saltmere Corsair',
    combatLevel: 25,
    maxHp: 34,
    attackSpeedTicks: 4,
    attackCategory: 'melee',
    stats: { attack: 21, strength: 19, defence: 18, ranged: 8, magic: 1 },
    bonuses: {
      attackBonus: 13,
      strengthBonus: 11,
      meleeDefence: 12,
      rangedDefence: 10,
      magicDefence: 4
    },
    loot: [
      { itemId: 'coins', minQty: 28, maxQty: 68, chance: 0.95 },
      { itemId: 'bronze_scimitar', minQty: 1, maxQty: 1, chance: 0.14 },
      { itemId: 'cooked_salmon', minQty: 1, maxQty: 1, chance: 0.35 },
      { itemId: 'gold_ore', minQty: 1, maxQty: 1, chance: 0.22 },
      { itemId: 'law_rune', minQty: 1, maxQty: 3, chance: 0.25 }
    ],
    aggressive: true,
    aggroRadius: 3.5,
    location: 'Saltmere Cove',
    color: '#6b2a34'
  }
];

export function getEnemyDef(id: string): EnemyDef | undefined {
  return ENEMIES_DATA.find((e) => e.id === id);
}
