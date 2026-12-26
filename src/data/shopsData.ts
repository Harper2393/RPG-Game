import { ShopDef } from '../engine/types';

export const SHOPS_DATA: readonly ShopDef[] = [
  {
    id: 'oakhaven_general',
    name: 'Oakhaven General & Artisan Supply',
    ownerName: 'Garrick',
    description: 'Tools, thread, feathers, rations, and everyday provisions for keep artisans.',
    location: 'Market Stall',
    buyMultiplier: 1.25,
    sellMultiplier: 0.5,
    stock: [
      { itemId: 'chisel' },
      { itemId: 'needle' },
      { itemId: 'thread' },
      { itemId: 'feather' },
      { itemId: 'arrow_shaft' },
      { itemId: 'bronze_axe' },
      { itemId: 'bronze_pickaxe' },
      { itemId: 'small_fishing_net' },
      { itemId: 'fly_fishing_rod' },
      { itemId: 'lobster_pot' },
      { itemId: 'cooked_shrimp' },
      { itemId: 'cooked_trout' },
      { itemId: 'healing_draught' }
    ]
  },
  {
    id: 'torins_armory',
    name: "Torin's Armory & Fletching",
    ownerName: 'Torin',
    description: 'Forged iron and steel arms, shields, bows, and fletched arrows.',
    location: 'Oakhaven Forge',
    buyMultiplier: 1.3,
    sellMultiplier: 0.52,
    stock: [
      { itemId: 'iron_sword' },
      { itemId: 'steel_sword' },
      { itemId: 'iron_helm' },
      { itemId: 'iron_body' },
      { itemId: 'iron_shield' },
      { itemId: 'leather_body' },
      { itemId: 'oak_shortbow' },
      { itemId: 'willow_shortbow' },
      { itemId: 'maple_shortbow' },
      { itemId: 'bronze_arrow' },
      { itemId: 'iron_arrow' },
      { itemId: 'steel_arrow' }
    ]
  },
  {
    id: 'veylans_emporium',
    name: "Veylan's Arcane & Alchemical Emporium",
    ownerName: 'Veylan',
    description: 'Runestones, channeling staves, combat tonics, and restorative elixirs.',
    location: 'Gate Archway',
    buyMultiplier: 1.35,
    sellMultiplier: 0.48,
    stock: [
      { itemId: 'air_rune' },
      { itemId: 'water_rune' },
      { itemId: 'earth_rune' },
      { itemId: 'fire_rune' },
      { itemId: 'mind_rune' },
      { itemId: 'cosmic_rune' },
      { itemId: 'chaos_rune' },
      { itemId: 'death_rune' },
      { itemId: 'blood_rune' },
      { itemId: 'apprentice_staff' },
      { itemId: 'battlestaff' },
      { itemId: 'attack_potion' },
      { itemId: 'strength_potion' },
      { itemId: 'defence_potion' },
      { itemId: 'ranging_potion' },
      { itemId: 'magic_potion' },
      { itemId: 'super_combat_potion' },
      { itemId: 'healing_draught' },
      { itemId: 'elder_elixir' }
    ]
  },
  {
    id: 'dawnport_chandlery',
    name: 'Dawnport Harbor Chandlery',
    ownerName: 'Harbormaster Selene',
    description: 'Maritime rope, fishing tackle, ship rations, and artisan supplies for seafarers.',
    location: 'Dawnport Harbor',
    buyMultiplier: 1.25,
    sellMultiplier: 0.52,
    stock: [
      { itemId: 'small_fishing_net' },
      { itemId: 'fly_fishing_rod' },
      { itemId: 'lobster_pot' },
      { itemId: 'cooked_chicken' },
      { itemId: 'cooked_beef' },
      { itemId: 'cooked_salmon' },
      { itemId: 'cooked_lobster' },
      { itemId: 'thread' },
      { itemId: 'needle' },
      { itemId: 'chisel' },
      { itemId: 'feather' }
    ]
  },
  {
    id: 'dawnport_armory',
    name: 'Dawnport Black-Iron Armory',
    ownerName: 'Master Artisan Corin',
    description: 'Harbor-forged Black guard plate, steel blades, mithril kits, and sturdy bows.',
    location: 'Dawnport Harbor',
    buyMultiplier: 1.28,
    sellMultiplier: 0.52,
    stock: [
      { itemId: 'black_sword' },
      { itemId: 'black_scimitar' },
      { itemId: 'black_helm' },
      { itemId: 'black_body' },
      { itemId: 'black_legs' },
      { itemId: 'black_shield' },
      { itemId: 'steel_axe' },
      { itemId: 'steel_pickaxe' },
      { itemId: 'mithril_sword' },
      { itemId: 'shortbow' },
      { itemId: 'oak_shortbow' },
      { itemId: 'willow_shortbow' },
      { itemId: 'maple_shortbow' },
      { itemId: 'steel_arrow' },
      { itemId: 'mithril_arrow' }
    ]
  }
];

export function getShopDef(shopId: string): ShopDef | undefined {
  return SHOPS_DATA.find((s) => s.id === shopId);
}
