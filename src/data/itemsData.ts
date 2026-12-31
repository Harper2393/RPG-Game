import { ItemDef } from '../engine/types';

export const ITEMS_DATA: readonly ItemDef[] = [
  // Currency & Quest
  {
    id: 'coins',
    name: 'Gold Coins',
    description: 'Royal Oakhaven crowns traded across Eldoria.',
    category: 'currency',
    stackable: true,
    value: 1
  },
  {
    id: 'sealed_dispatch',
    name: 'Sealed Dispatch',
    description: 'A wax-sealed parchment bearing the raven crest of the Whisperwood scouts.',
    category: 'quest',
    stackable: false,
    value: 0
  },
  {
    id: 'sealed_reliquary_relic',
    name: 'Sealed Reliquary Relic',
    description: 'An ancient relic recovered from the Sealed Reliquary of Oakhaven, humming with dormant ward-power.',
    category: 'quest',
    stackable: false,
    value: 0
  },
  {
    id: 'cellar_provisions',
    name: 'Cellar Provisions',
    description: 'Carefully preserved rations gathered from the deep shelves of Oakhaven Cellar.',
    category: 'quest',
    stackable: false,
    value: 0
  },
  {
    id: 'vintage_cellar_wine',
    name: 'Vintage Cellar Wine',
    description: 'A dark-glass bottle of aged vintage wine salvaged from the keep’s cellar rack.',
    category: 'quest',
    stackable: false,
    value: 0
  },

  // Logs
  {
    id: 'normal_logs',
    name: 'Logs',
    description: 'Dry timber cut from common courtyard pines.',
    category: 'resource',
    stackable: false,
    value: 4
  },
  {
    id: 'oak_logs',
    name: 'Oak Logs',
    description: 'Dense heartwood from Oakhaven oaks.',
    category: 'resource',
    stackable: false,
    value: 16
  },
  {
    id: 'willow_logs',
    name: 'Willow Logs',
    description: 'Supple river willow timber ideal for bowyers.',
    category: 'resource',
    stackable: false,
    value: 32
  },
  {
    id: 'maple_logs',
    name: 'Maple Logs',
    description: 'Warm amber-grained maple timber prized for crafting.',
    category: 'resource',
    stackable: false,
    value: 45
  },
  {
    id: 'yew_logs',
    name: 'Yew Logs',
    description: 'Fine dark yew timber prized by master archers.',
    category: 'resource',
    stackable: false,
    value: 80
  },
  {
    id: 'magic_logs',
    name: 'Magic Logs',
    description: 'Luminous blue timber humming with eldritch energy.',
    category: 'resource',
    stackable: false,
    value: 160
  },

  // Ores
  {
    id: 'copper_ore',
    name: 'Copper Ore',
    description: 'A heavy chunk of greenish-brown copper ore.',
    category: 'resource',
    stackable: false,
    value: 6
  },
  {
    id: 'tin_ore',
    name: 'Tin Ore',
    description: 'A pale metallic ore smelted with copper into bronze.',
    category: 'resource',
    stackable: false,
    value: 6
  },
  {
    id: 'iron_ore',
    name: 'Iron Ore',
    description: 'Rough ironstone hauled from the quarry seam.',
    category: 'resource',
    stackable: false,
    value: 18
  },
  {
    id: 'coal',
    name: 'Coal',
    description: 'Clean-burning anthracite for hot smithing fires.',
    category: 'resource',
    stackable: false,
    value: 30
  },
  {
    id: 'mithril_ore',
    name: 'Mithril Ore',
    description: 'Lustrous slate-blue ore from deep mountain veins.',
    category: 'resource',
    stackable: false,
    value: 95
  },

  // Bars
  {
    id: 'bronze_bar',
    name: 'Bronze Bar',
    description: 'A warm ingot alloyed from copper and tin.',
    category: 'resource',
    stackable: false,
    value: 18
  },
  {
    id: 'iron_bar',
    name: 'Iron Bar',
    description: 'A sturdy bar of forged Oakhaven iron.',
    category: 'resource',
    stackable: false,
    value: 40
  },
  {
    id: 'steel_bar',
    name: 'Steel Bar',
    description: 'Tempered steel ready for the watchman anvil.',
    category: 'resource',
    stackable: false,
    value: 90
  },
  {
    id: 'mithril_bar',
    name: 'Mithril Bar',
    description: 'Light yet unyielding mithril metal.',
    category: 'resource',
    stackable: false,
    value: 240
  },

  // Arrowheads
  {
    id: 'bronze_arrowheads',
    name: 'Bronze Arrowheads',
    description: 'Hammered bronze tips ready to fletch into arrows.',
    category: 'resource',
    stackable: true,
    value: 2
  },
  {
    id: 'iron_arrowheads',
    name: 'Iron Arrowheads',
    description: 'Sharp iron tips forged for hunting arrows.',
    category: 'resource',
    stackable: true,
    value: 5
  },
  {
    id: 'steel_arrowheads',
    name: 'Steel Arrowheads',
    description: 'Bodkin steel points capable of piercing mail.',
    category: 'resource',
    stackable: true,
    value: 12
  },
  {
    id: 'mithril_arrowheads',
    name: 'Mithril Arrowheads',
    description: 'Featherweight mithril arrowheads.',
    category: 'resource',
    stackable: true,
    value: 28
  },

  // Arrows (Ammo)
  {
    id: 'bronze_arrow',
    name: 'Bronze Arrow',
    description: 'Fletched ash shaft tipped with bronze.',
    category: 'ammo',
    stackable: true,
    value: 3,
    slot: 'ammo',
    ammoTier: 1,
    bonuses: { rangedStrength: 7 }
  },
  {
    id: 'iron_arrow',
    name: 'Iron Arrow',
    description: 'Sturdy iron-tipped arrow.',
    category: 'ammo',
    stackable: true,
    value: 8,
    slot: 'ammo',
    ammoTier: 2,
    bonuses: { rangedStrength: 10 }
  },
  {
    id: 'steel_arrow',
    name: 'Steel Arrow',
    description: 'Balanced steel arrow for long-range volleys.',
    category: 'ammo',
    stackable: true,
    value: 16,
    slot: 'ammo',
    ammoTier: 3,
    bonuses: { rangedStrength: 16 }
  },
  {
    id: 'mithril_arrow',
    name: 'Mithril Arrow',
    description: 'Masterwork mithril-tipped arrow.',
    category: 'ammo',
    stackable: true,
    value: 34,
    slot: 'ammo',
    ammoTier: 4,
    bonuses: { rangedStrength: 22 }
  },

  // Runes
  {
    id: 'air_rune',
    name: 'Air Rune',
    description: 'Runestone hummed with a brisk mountain wind.',
    category: 'rune',
    stackable: true,
    value: 4
  },
  {
    id: 'water_rune',
    name: 'Water Rune',
    description: 'Cool slate rune bound to river currents.',
    category: 'rune',
    stackable: true,
    value: 5
  },
  {
    id: 'earth_rune',
    name: 'Earth Rune',
    description: 'Dense ochre stone etched with bedrock sigils.',
    category: 'rune',
    stackable: true,
    value: 5
  },
  {
    id: 'fire_rune',
    name: 'Fire Rune',
    description: 'Ember-warm rune drawn from hearth ash.',
    category: 'rune',
    stackable: true,
    value: 6
  },
  {
    id: 'mind_rune',
    name: 'Mind Rune',
    description: 'Focusing glyph used in apprentice strike spells.',
    category: 'rune',
    stackable: true,
    value: 5
  },
  {
    id: 'chaos_rune',
    name: 'Chaos Rune',
    description: 'Volatile sigil powering bolt and blast incantations.',
    category: 'rune',
    stackable: true,
    value: 35
  },

  // Raw & Cooked & Burnt Fish
  {
    id: 'raw_shrimp',
    name: 'Raw Shrimp',
    description: 'Freshly netted river shrimp. Needs cooking.',
    category: 'resource',
    stackable: false,
    value: 5
  },
  {
    id: 'cooked_shrimp',
    name: 'Cooked Shrimp',
    description: 'Savory grilled shrimp. Restores 3 HP.',
    category: 'food',
    stackable: false,
    value: 10,
    edible: true,
    healAmount: 3
  },
  {
    id: 'raw_trout',
    name: 'Raw Trout',
    description: 'Speckled freshwater trout. Needs cooking.',
    category: 'resource',
    stackable: false,
    value: 18
  },
  {
    id: 'cooked_trout',
    name: 'Cooked Trout',
    description: 'Herb-roasted trout. Restores 7 HP.',
    category: 'food',
    stackable: false,
    value: 30,
    edible: true,
    healAmount: 7
  },
  {
    id: 'raw_salmon',
    name: 'Raw Salmon',
    description: 'Fat river salmon caught near the keep weir.',
    category: 'resource',
    stackable: false,
    value: 28
  },
  {
    id: 'cooked_salmon',
    name: 'Cooked Salmon',
    description: 'Crisp seared salmon fillet. Restores 9 HP.',
    category: 'food',
    stackable: false,
    value: 48,
    edible: true,
    healAmount: 9
  },
  {
    id: 'raw_lobster',
    name: 'Raw Lobster',
    description: 'Heavy-shelled coastal lobster.',
    category: 'resource',
    stackable: false,
    value: 60
  },
  {
    id: 'cooked_lobster',
    name: 'Cooked Lobster',
    description: 'Butter-basted lobster. Restores 12 HP.',
    category: 'food',
    stackable: false,
    value: 95,
    edible: true,
    healAmount: 12
  },
  {
    id: 'burnt_fish',
    name: 'Burnt Fish',
    description: 'Charred beyond eating. No nutrition remains.',
    category: 'misc',
    stackable: false,
    value: 1,
    edible: false
  },
  {
    id: 'raw_chicken',
    name: 'Raw Chicken',
    description: 'Plucked poultry ready for a cooking fire.',
    category: 'resource',
    stackable: false,
    value: 4
  },
  {
    id: 'cooked_chicken',
    name: 'Cooked Chicken',
    description: 'Golden roasted chicken. Restores 3 HP.',
    category: 'food',
    stackable: false,
    value: 8,
    edible: true,
    healAmount: 3
  },
  {
    id: 'raw_beef',
    name: 'Raw Beef',
    description: 'Fresh cut of pasture beef. Needs cooking.',
    category: 'resource',
    stackable: false,
    value: 6
  },
  {
    id: 'cooked_beef',
    name: 'Cooked Meat',
    description: 'Savory grilled beef. Restores 4 HP.',
    category: 'food',
    stackable: false,
    value: 12,
    edible: true,
    healAmount: 4
  },
  {
    id: 'cowhide',
    name: 'Cowhide',
    description: 'Supple untanned hide stripped from a pasture cow.',
    category: 'resource',
    stackable: false,
    value: 14
  },
  {
    id: 'bones',
    name: 'Bones',
    description: 'Sun-bleached creature bones.',
    category: 'misc',
    stackable: false,
    value: 2
  },

  // Gathering Tools
  {
    id: 'bronze_axe',
    name: 'Bronze Axe',
    description: 'A dependable hatchet for felling timber.',
    category: 'tool',
    stackable: false,
    value: 24,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 1,
    toolLevelReq: 1,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 4, meleeStrength: 5 }
  },
  {
    id: 'iron_axe',
    name: 'Iron Axe',
    description: 'A keen iron hatchet that bites faster into oak.',
    category: 'tool',
    stackable: false,
    value: 64,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 2,
    toolLevelReq: 1,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 8, meleeStrength: 9 }
  },
  {
    id: 'steel_axe',
    name: 'Steel Axe',
    description: 'Well-balanced steel woodcutter axe.',
    category: 'tool',
    stackable: false,
    value: 180,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 3,
    toolLevelReq: 6,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 14, meleeStrength: 15 }
  },
  {
    id: 'mithril_axe',
    name: 'Mithril Axe',
    description: 'Light mithril blade that fells yew with ease.',
    category: 'tool',
    stackable: false,
    value: 460,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 4,
    toolLevelReq: 21,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 22, meleeStrength: 22 }
  },
  {
    id: 'bronze_pickaxe',
    name: 'Bronze Pickaxe',
    description: 'Basic mining pick for surface seams.',
    category: 'tool',
    stackable: false,
    value: 24,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 1,
    toolLevelReq: 1,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 4, meleeStrength: 4 }
  },
  {
    id: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    description: 'Forged iron pickaxe suited to denser ore.',
    category: 'tool',
    stackable: false,
    value: 72,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 2,
    toolLevelReq: 1,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 8, meleeStrength: 8 }
  },
  {
    id: 'steel_pickaxe',
    name: 'Steel Pickaxe',
    description: 'Strong steel pick for coal and iron veins.',
    category: 'tool',
    stackable: false,
    value: 200,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 3,
    toolLevelReq: 6,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 13, meleeStrength: 13 }
  },
  {
    id: 'mithril_pickaxe',
    name: 'Mithril Pickaxe',
    description: 'A prized mithril mining pick.',
    category: 'tool',
    stackable: false,
    value: 520,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 4,
    toolLevelReq: 21,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 20, meleeStrength: 20 }
  },
  {
    id: 'small_fishing_net',
    name: 'Small Fishing Net',
    description: 'Woven hemp net for shallow river shrimp.',
    category: 'tool',
    stackable: false,
    value: 10,
    toolKind: 'net',
    toolTier: 1
  },
  {
    id: 'fly_fishing_rod',
    name: 'Fly Fishing Rod',
    description: 'Ash rod for catching trout and salmon.',
    category: 'tool',
    stackable: false,
    value: 32,
    toolKind: 'rod',
    toolTier: 2
  },
  {
    id: 'lobster_pot',
    name: 'Lobster Pot',
    description: 'Slatted timber trap built for lobsters.',
    category: 'tool',
    stackable: false,
    value: 60,
    toolKind: 'lobster_pot',
    toolTier: 3
  },

  // Melee Weapons — Bronze (1), Iron (1), Steel (5), Black (10), Mithril (20)
  {
    id: 'bronze_dagger',
    name: 'Bronze Dagger',
    description: 'Quick sidearm hammered from bronze.',
    category: 'weapon',
    stackable: false,
    value: 20,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 4, meleeStrength: 3 }
  },
  {
    id: 'bronze_sword',
    name: 'Bronze Sword',
    description: 'Standard militia blade of Oakhaven.',
    category: 'weapon',
    stackable: false,
    value: 32,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 6, meleeStrength: 6 }
  },
  {
    id: 'bronze_scimitar',
    name: 'Bronze Scimitar',
    description: 'Curved slashing blade with a brisk swing.',
    category: 'weapon',
    stackable: false,
    value: 44,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 7, meleeStrength: 8 }
  },
  {
    id: 'iron_dagger',
    name: 'Iron Dagger',
    description: 'Keen iron dirk.',
    category: 'weapon',
    stackable: false,
    value: 48,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 7, meleeStrength: 6 }
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    description: 'Reliable footman sword forged in iron.',
    category: 'weapon',
    stackable: false,
    value: 76,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 11, meleeStrength: 10 }
  },
  {
    id: 'iron_scimitar',
    name: 'Iron Scimitar',
    description: 'Balanced iron sabre favored by outriders.',
    category: 'weapon',
    stackable: false,
    value: 105,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 1 },
    bonuses: { meleeAttack: 13, meleeStrength: 14 }
  },
  {
    id: 'steel_dagger',
    name: 'Steel Dagger',
    description: 'Fine steel stiletto.',
    category: 'weapon',
    stackable: false,
    value: 110,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 12, meleeStrength: 10 }
  },
  {
    id: 'steel_sword',
    name: 'Steel Sword',
    description: 'Tempered broadsword of the Keep Watch.',
    category: 'weapon',
    stackable: false,
    value: 170,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 18, meleeStrength: 17 }
  },
  {
    id: 'steel_scimitar',
    name: 'Steel Scimitar',
    description: 'Keen curved steel blade.',
    category: 'weapon',
    stackable: false,
    value: 230,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 21, meleeStrength: 22 }
  },
  {
    id: 'black_sword',
    name: 'Black Sword',
    description: 'Obsidian-darkened guard sword forged for Oakhaven sentries.',
    category: 'weapon',
    stackable: false,
    value: 245,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 10 },
    bonuses: { meleeAttack: 22, meleeStrength: 21 }
  },
  {
    id: 'black_scimitar',
    name: 'Black Scimitar',
    description: 'Curved dark-iron blade prized by Dawnport corsair hunters.',
    category: 'weapon',
    stackable: false,
    value: 320,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 10 },
    bonuses: { meleeAttack: 25, meleeStrength: 27 }
  },
  {
    id: 'mithril_dagger',
    name: 'Mithril Dagger',
    description: 'Razor-edged mithril dagger.',
    category: 'weapon',
    stackable: false,
    value: 280,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 18, meleeStrength: 16 }
  },
  {
    id: 'mithril_sword',
    name: 'Mithril Sword',
    description: 'Gleaming mithril arming sword.',
    category: 'weapon',
    stackable: false,
    value: 420,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 26, meleeStrength: 25 }
  },
  {
    id: 'mithril_scimitar',
    name: 'Mithril Scimitar',
    description: 'Swift blue-steel scimitar of high renown.',
    category: 'weapon',
    stackable: false,
    value: 560,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 30, meleeStrength: 32 }
  },

  // Ranged Bows (Two-handed)
  {
    id: 'shortbow',
    name: 'Shortbow',
    description: 'Simple two-handed hunting bow strung for novice archers.',
    category: 'weapon',
    stackable: false,
    value: 24,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 1 },
    bonuses: { rangedAttack: 8 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow']
  },
  {
    id: 'oak_shortbow',
    name: 'Oak Shortbow',
    description: 'Two-handed hunting bow strung from seasoned oak.',
    category: 'weapon',
    stackable: false,
    value: 50,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 5 },
    bonuses: { rangedAttack: 14 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow']
  },
  {
    id: 'willow_shortbow',
    name: 'Willow Shortbow',
    description: 'Flexible two-handed bow made of river willow.',
    category: 'weapon',
    stackable: false,
    value: 160,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 20 },
    bonuses: { rangedAttack: 24 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow', 'steel_arrow']
  },
  {
    id: 'yew_shortbow',
    name: 'Yew Shortbow',
    description: 'Deadly two-handed war bow bent from old yew.',
    category: 'weapon',
    stackable: false,
    value: 980,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 40 },
    bonuses: { rangedAttack: 50 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow', 'adamant_arrow']
  },

  // Magic Staffs
  {
    id: 'apprentice_staff',
    name: 'Apprentice Staff',
    description: 'Oaken staff capped with a focus ring for casting.',
    category: 'weapon',
    stackable: false,
    value: 60,
    slot: 'weapon',
    attackCategory: 'magic',
    attackSpeedTicks: 5,
    requirements: { magic: 1 },
    bonuses: { magicAttack: 10, magicStrength: 2 }
  },
  {
    id: 'battlestaff',
    name: 'Oakhaven Battlestaff',
    description: 'Iron-bound channeling staff carved with old wardings.',
    category: 'weapon',
    stackable: false,
    value: 280,
    slot: 'weapon',
    attackCategory: 'magic',
    attackSpeedTicks: 5,
    requirements: { magic: 20 },
    bonuses: { magicAttack: 20, magicStrength: 6 }
  },

  // Armor & Accessories
  {
    id: 'wooden_shield',
    name: 'Wooden Shield',
    description: 'Round ash buckler rimmed with bronze nails.',
    category: 'armor',
    stackable: false,
    value: 18,
    slot: 'shield',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 6, rangedDefence: 5 }
  },
  {
    id: 'bronze_helm',
    name: 'Bronze Helm',
    description: 'Open-faced bronze helm.',
    category: 'armor',
    stackable: false,
    value: 26,
    slot: 'head',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 5, rangedDefence: 4, magicDefence: -1 }
  },
  {
    id: 'bronze_body',
    name: 'Bronze Platebody',
    description: 'Heavy bronze breastplate protecting the torso.',
    category: 'armor',
    stackable: false,
    value: 68,
    slot: 'body',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 14, rangedDefence: 12, magicDefence: -4 }
  },
  {
    id: 'bronze_legs',
    name: 'Bronze Platelegs',
    description: 'Articulated bronze greaves.',
    category: 'armor',
    stackable: false,
    value: 44,
    slot: 'legs',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 9, rangedDefence: 8, magicDefence: -2 }
  },
  {
    id: 'bronze_shield',
    name: 'Bronze Kiteshield',
    description: 'Tear-shaped shield hammered in bronze.',
    category: 'armor',
    stackable: false,
    value: 40,
    slot: 'shield',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 11, rangedDefence: 10, magicDefence: -1 }
  },

  {
    id: 'iron_helm',
    name: 'Iron Helm',
    description: 'Riveted iron kettle helm.',
    category: 'armor',
    stackable: false,
    value: 64,
    slot: 'head',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 9, rangedDefence: 8, magicDefence: -1 }
  },
  {
    id: 'iron_body',
    name: 'Iron Platebody',
    description: 'Solid iron cuirass worn by the town guard.',
    category: 'armor',
    stackable: false,
    value: 160,
    slot: 'body',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 22, rangedDefence: 18, magicDefence: -6 }
  },
  {
    id: 'iron_legs',
    name: 'Iron Platelegs',
    description: 'Tempered iron leg plates.',
    category: 'armor',
    stackable: false,
    value: 110,
    slot: 'legs',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 15, rangedDefence: 13, magicDefence: -4 }
  },
  {
    id: 'iron_shield',
    name: 'Iron Kiteshield',
    description: 'Stout iron tower shield.',
    category: 'armor',
    stackable: false,
    value: 96,
    slot: 'shield',
    requirements: { defence: 1 },
    bonuses: { meleeDefence: 17, rangedDefence: 15, magicDefence: -2 }
  },

  {
    id: 'steel_helm',
    name: 'Steel Helm',
    description: 'Visored helm of watchman steel.',
    category: 'armor',
    stackable: false,
    value: 145,
    slot: 'head',
    requirements: { defence: 5 },
    bonuses: { meleeDefence: 14, rangedDefence: 12, magicDefence: -2 }
  },
  {
    id: 'steel_body',
    name: 'Steel Platebody',
    description: 'Fine steel plate bearing the keep crest.',
    category: 'armor',
    stackable: false,
    value: 360,
    slot: 'body',
    requirements: { defence: 5 },
    bonuses: { meleeDefence: 32, rangedDefence: 27, magicDefence: -8 }
  },
  {
    id: 'steel_legs',
    name: 'Steel Platelegs',
    description: 'Layered steel tassets and greaves.',
    category: 'armor',
    stackable: false,
    value: 245,
    slot: 'legs',
    requirements: { defence: 5 },
    bonuses: { meleeDefence: 23, rangedDefence: 19, magicDefence: -5 }
  },
  {
    id: 'steel_shield',
    name: 'Steel Kiteshield',
    description: 'Heavy steel kiteshield built to stop arrows.',
    category: 'armor',
    stackable: false,
    value: 215,
    slot: 'shield',
    requirements: { defence: 5 },
    bonuses: { meleeDefence: 25, rangedDefence: 22, magicDefence: -3 }
  },

  {
    id: 'black_helm',
    name: 'Black Helm',
    description: 'Obsidian-tinted helm issued to Oakhaven Watch captains.',
    category: 'armor',
    stackable: false,
    value: 220,
    slot: 'head',
    requirements: { defence: 10 },
    bonuses: { meleeDefence: 17, rangedDefence: 15, magicDefence: -1 }
  },
  {
    id: 'black_body',
    name: 'Black Platebody',
    description: 'Blackened plate cuirass favored by harbor wardens.',
    category: 'armor',
    stackable: false,
    value: 520,
    slot: 'body',
    requirements: { defence: 10 },
    bonuses: { meleeDefence: 38, rangedDefence: 32, magicDefence: -4 }
  },
  {
    id: 'black_legs',
    name: 'Black Platelegs',
    description: 'Dark-forged leg plates protecting against slashing strikes.',
    category: 'armor',
    stackable: false,
    value: 360,
    slot: 'legs',
    requirements: { defence: 10 },
    bonuses: { meleeDefence: 27, rangedDefence: 23, magicDefence: -2 }
  },
  {
    id: 'black_shield',
    name: 'Black Kiteshield',
    description: 'Heavy obsidian-lacquered shield bearing the Dawnport compass.',
    category: 'armor',
    stackable: false,
    value: 310,
    slot: 'shield',
    requirements: { defence: 10 },
    bonuses: { meleeDefence: 30, rangedDefence: 26, magicDefence: -1 }
  },

  {
    id: 'mithril_helm',
    name: 'Mithril Helm',
    description: 'Crested mithril helm.',
    category: 'armor',
    stackable: false,
    value: 350,
    slot: 'head',
    requirements: { defence: 20 },
    bonuses: { meleeDefence: 20, rangedDefence: 18, magicDefence: 1 }
  },
  {
    id: 'mithril_body',
    name: 'Mithril Platebody',
    description: 'Blue-sheen mithril plate armor.',
    category: 'armor',
    stackable: false,
    value: 880,
    slot: 'body',
    requirements: { defence: 20 },
    bonuses: { meleeDefence: 44, rangedDefence: 38, magicDefence: 2 }
  },
  {
    id: 'mithril_legs',
    name: 'Mithril Platelegs',
    description: 'Nimble mithril leg armor.',
    category: 'armor',
    stackable: false,
    value: 590,
    slot: 'legs',
    requirements: { defence: 20 },
    bonuses: { meleeDefence: 32, rangedDefence: 27, magicDefence: 1 }
  },
  {
    id: 'mithril_shield',
    name: 'Mithril Kiteshield',
    description: 'Balanced shield forged from pure mithril.',
    category: 'armor',
    stackable: false,
    value: 510,
    slot: 'shield',
    requirements: { defence: 20 },
    bonuses: { meleeDefence: 35, rangedDefence: 30, magicDefence: 2 }
  },

  // Capes & Rings
  {
    id: 'travelers_cape',
    name: "Traveler's Cloak",
    description: 'Oiled wool cloak dyed in Oakhaven forest green.',
    category: 'armor',
    stackable: false,
    value: 25,
    slot: 'cape',
    bonuses: { meleeDefence: 2, rangedDefence: 2, magicDefence: 2 }
  },
  {
    id: 'warden_cape',
    name: 'Warden Mantle',
    description: 'Heavy woolen mantle trimmed with burnished brass.',
    category: 'armor',
    stackable: false,
    value: 150,
    slot: 'cape',
    requirements: { defence: 10 },
    bonuses: { meleeDefence: 6, rangedDefence: 6, magicDefence: 6 }
  },
  {
    id: 'iron_ring',
    name: 'Iron Band',
    description: 'Plain forged ring worn for luck.',
    category: 'armor',
    stackable: false,
    value: 30,
    slot: 'ring',
    bonuses: { meleeDefence: 1, meleeStrength: 1 }
  },
  {
    id: 'oakhaven_signet',
    name: 'Oakhaven Signet',
    description: 'Brass seal ring awarded to defenders of the Keep.',
    category: 'armor',
    stackable: false,
    value: 220,
    slot: 'ring',
    bonuses: { meleeAttack: 2, meleeStrength: 2, rangedAttack: 2, magicAttack: 2, magicDefence: 3 }
  },

  // === Phase 1.5 Expansion ===

  // Additional Ores & Bars
  {
    id: 'silver_ore',
    name: 'Silver Ore',
    description: 'Lustrous pale ore prized by Oakhaven artisans.',
    category: 'resource',
    stackable: false,
    value: 35
  },
  {
    id: 'gold_ore',
    name: 'Gold Ore',
    description: 'Rich yellow vein ore suited to fine rings and settings.',
    category: 'resource',
    stackable: false,
    value: 75
  },
  {
    id: 'adamantite_ore',
    name: 'Adamantite Ore',
    description: 'Moss-green mountain ore of extraordinary hardness.',
    category: 'resource',
    stackable: false,
    value: 190
  },
  {
    id: 'runite_ore',
    name: 'Runite Ore',
    description: 'Rare teal ore resonating with dormant elder power.',
    category: 'resource',
    stackable: false,
    value: 420
  },
  {
    id: 'silver_bar',
    name: 'Silver Bar',
    description: 'Refined silver ingot for wards and elemental staves.',
    category: 'resource',
    stackable: false,
    value: 70
  },
  {
    id: 'gold_bar',
    name: 'Gold Bar',
    description: 'Pure gold ingot cast for signets and gem rings.',
    category: 'resource',
    stackable: false,
    value: 150
  },
  {
    id: 'adamant_bar',
    name: 'Adamant Bar',
    description: 'Heavy dark-green ingot tempered for high-tier arms.',
    category: 'resource',
    stackable: false,
    value: 460
  },
  {
    id: 'rune_bar',
    name: 'Rune Bar',
    description: 'Gleaming teal ingot prized across all Eldoria.',
    category: 'resource',
    stackable: false,
    value: 1100
  },

  // Greatswords (2H) — Steel & Mithril
  {
    id: 'steel_greatsword',
    name: 'Steel Greatsword',
    description: 'Two-handed steel claymore issued to keep champions.',
    category: 'weapon',
    stackable: false,
    value: 310,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'melee',
    attackSpeedTicks: 6,
    requirements: { attack: 5 },
    bonuses: { meleeAttack: 26, meleeStrength: 34 }
  },
  {
    id: 'mithril_greatsword',
    name: 'Mithril Greatsword',
    description: 'Swift two-handed mithril blade capable of cleaving mail.',
    category: 'weapon',
    stackable: false,
    value: 760,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'melee',
    attackSpeedTicks: 6,
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 38, meleeStrength: 48 }
  },

  // Adamant Tier (Lv 30)
  {
    id: 'adamant_axe',
    name: 'Adamant Axe',
    description: 'Heavy adamant hatchet that bites deeply into yew.',
    category: 'tool',
    stackable: false,
    value: 980,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 5,
    toolLevelReq: 31,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 30, meleeStrength: 31 }
  },
  {
    id: 'adamant_pickaxe',
    name: 'Adamant Pickaxe',
    description: 'Hardened adamant mining pick for adamantite seams.',
    category: 'tool',
    stackable: false,
    value: 1120,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 5,
    toolLevelReq: 31,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 28, meleeStrength: 28 }
  },
  {
    id: 'adamant_dagger',
    name: 'Adamant Dagger',
    description: 'Dark-green dirk capable of slipping between rivets.',
    category: 'weapon',
    stackable: false,
    value: 620,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 25, meleeStrength: 23 }
  },
  {
    id: 'adamant_sword',
    name: 'Adamant Sword',
    description: 'Balanced arming sword forged from adamantite.',
    category: 'weapon',
    stackable: false,
    value: 920,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 36, meleeStrength: 35 }
  },
  {
    id: 'adamant_scimitar',
    name: 'Adamant Scimitar',
    description: 'Curved adamant sabre renowned for relentless strikes.',
    category: 'weapon',
    stackable: false,
    value: 1240,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 42, meleeStrength: 44 }
  },
  {
    id: 'adamant_greatsword',
    name: 'Adamant Greatsword',
    description: 'Crushing two-handed adamant blade.',
    category: 'weapon',
    stackable: false,
    value: 1680,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'melee',
    attackSpeedTicks: 6,
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 52, meleeStrength: 66 }
  },
  {
    id: 'adamant_helm',
    name: 'Adamant Helm',
    description: 'Full-cheek adamant war helm.',
    category: 'armor',
    stackable: false,
    value: 760,
    slot: 'head',
    requirements: { defence: 30 },
    bonuses: { meleeDefence: 28, rangedDefence: 25, magicDefence: 1 }
  },
  {
    id: 'adamant_body',
    name: 'Adamant Platebody',
    description: 'Thick adamant breastplate wrought at high heat.',
    category: 'armor',
    stackable: false,
    value: 1920,
    slot: 'body',
    requirements: { defence: 30 },
    bonuses: { meleeDefence: 60, rangedDefence: 52, magicDefence: 1 }
  },
  {
    id: 'adamant_legs',
    name: 'Adamant Platelegs',
    description: 'Layered adamant greaves built for vanguard marches.',
    category: 'armor',
    stackable: false,
    value: 1280,
    slot: 'legs',
    requirements: { defence: 30 },
    bonuses: { meleeDefence: 44, rangedDefence: 37, magicDefence: 0 }
  },
  {
    id: 'adamant_shield',
    name: 'Adamant Kiteshield',
    description: 'Bulwark shield of dense green adamant.',
    category: 'armor',
    stackable: false,
    value: 1120,
    slot: 'shield',
    requirements: { defence: 30 },
    bonuses: { meleeDefence: 48, rangedDefence: 42, magicDefence: 2 }
  },

  // Rune Tier (Lv 40)
  {
    id: 'rune_axe',
    name: 'Rune Axe',
    description: 'Legendary teal woodcutting axe.',
    category: 'tool',
    stackable: false,
    value: 2400,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'axe',
    toolTier: 6,
    toolLevelReq: 41,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 42, meleeStrength: 44 }
  },
  {
    id: 'rune_pickaxe',
    name: 'Rune Pickaxe',
    description: 'Masterwork runite pickaxe capable of splitting runite veins.',
    category: 'tool',
    stackable: false,
    value: 2700,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 5,
    toolKind: 'pickaxe',
    toolTier: 6,
    toolLevelReq: 41,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 38, meleeStrength: 39 }
  },
  {
    id: 'rune_dagger',
    name: 'Rune Dagger',
    description: 'Humming runite dagger with a razor edge.',
    category: 'weapon',
    stackable: false,
    value: 1450,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 36, meleeStrength: 33 }
  },
  {
    id: 'rune_sword',
    name: 'Rune Sword',
    description: 'Noble blade forged from runite.',
    category: 'weapon',
    stackable: false,
    value: 2150,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 50, meleeStrength: 49 }
  },
  {
    id: 'rune_scimitar',
    name: 'Rune Scimitar',
    description: 'Peerless curved runite blade of Oakhaven legends.',
    category: 'weapon',
    stackable: false,
    value: 2900,
    slot: 'weapon',
    attackCategory: 'melee',
    attackSpeedTicks: 4,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 58, meleeStrength: 62 }
  },
  {
    id: 'rune_greatsword',
    name: 'Rune Greatsword',
    description: 'Two-handed runite greatsword etched with elder sigils.',
    category: 'weapon',
    stackable: false,
    value: 3900,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'melee',
    attackSpeedTicks: 6,
    requirements: { attack: 40 },
    bonuses: { meleeAttack: 72, meleeStrength: 90 }
  },
  {
    id: 'rune_helm',
    name: 'Rune Helm',
    description: 'Runite crest helm offering supreme protection.',
    category: 'armor',
    stackable: false,
    value: 1850,
    slot: 'head',
    requirements: { defence: 40 },
    bonuses: { meleeDefence: 39, rangedDefence: 35, magicDefence: 4 }
  },
  {
    id: 'rune_body',
    name: 'Rune Platebody',
    description: 'Cuirass of tempered runite worn by royal wardens.',
    category: 'armor',
    stackable: false,
    value: 4400,
    slot: 'body',
    requirements: { defence: 40 },
    bonuses: { meleeDefence: 82, rangedDefence: 72, magicDefence: 5 }
  },
  {
    id: 'rune_legs',
    name: 'Rune Platelegs',
    description: 'Runite greaves balanced to feel weightless in battle.',
    category: 'armor',
    stackable: false,
    value: 3000,
    slot: 'legs',
    requirements: { defence: 40 },
    bonuses: { meleeDefence: 60, rangedDefence: 52, magicDefence: 4 }
  },
  {
    id: 'rune_shield',
    name: 'Rune Kiteshield',
    description: 'Tower shield cast in glowing teal runite.',
    category: 'armor',
    stackable: false,
    value: 2600,
    slot: 'shield',
    requirements: { defence: 40 },
    bonuses: { meleeDefence: 66, rangedDefence: 58, magicDefence: 6 }
  },

  // Fletching Supplies, Higher Arrows, Bows & Ranged Armor
  {
    id: 'arrow_shaft',
    name: 'Arrow Shaft',
    description: 'Straight whittled pine shaft ready for fletching.',
    category: 'resource',
    stackable: true,
    value: 2
  },
  {
    id: 'feather',
    name: 'Feather',
    description: 'Light fletching plume used to stabilize arrows.',
    category: 'resource',
    stackable: true,
    value: 3
  },
  {
    id: 'adamant_arrowheads',
    name: 'Adamant Arrowheads',
    description: 'Heavy dark-green arrowheads forged at the anvil.',
    category: 'resource',
    stackable: true,
    value: 60
  },
  {
    id: 'rune_arrowheads',
    name: 'Rune Arrowheads',
    description: 'Armor-splitting teal arrowheads.',
    category: 'resource',
    stackable: true,
    value: 140
  },
  {
    id: 'adamant_arrow',
    name: 'Adamant Arrow',
    description: 'Heavy arrow tipped with adamantite.',
    category: 'ammo',
    stackable: true,
    value: 75,
    slot: 'ammo',
    ammoTier: 5,
    bonuses: { rangedStrength: 31 }
  },
  {
    id: 'rune_arrow',
    name: 'Rune Arrow',
    description: 'Masterwork arrow tipped with runite.',
    category: 'ammo',
    stackable: true,
    value: 175,
    slot: 'ammo',
    ammoTier: 6,
    bonuses: { rangedStrength: 44 }
  },
  {
    id: 'maple_shortbow',
    name: 'Maple Shortbow',
    description: 'Seasoned two-handed maple bow tuned for mithril arrows.',
    category: 'weapon',
    stackable: false,
    value: 440,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 30 },
    bonuses: { rangedAttack: 36 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow']
  },
  {
    id: 'magic_longbow',
    name: 'Elder Magic Longbow',
    description: 'Spell-bent two-handed warbow firing up to rune arrows.',
    category: 'weapon',
    stackable: false,
    value: 2600,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 5,
    requirements: { ranged: 50 },
    bonuses: { rangedAttack: 74, rangedStrength: 10 },
    allowedAmmoIds: [
      'bronze_arrow',
      'iron_arrow',
      'steel_arrow',
      'mithril_arrow',
      'adamant_arrow',
      'rune_arrow'
    ]
  },
  {
    id: 'leather_cowl',
    name: 'Leather Cowl',
    description: 'Stitched wolf-pelt hood favored by scouts.',
    category: 'armor',
    stackable: false,
    value: 45,
    slot: 'head',
    requirements: { defence: 1, ranged: 1 },
    bonuses: { rangedAttack: 3, meleeDefence: 3, rangedDefence: 5, magicDefence: 2 }
  },
  {
    id: 'leather_body',
    name: 'Leather Jerkin',
    description: 'Supple hide tunic stitched for quick drawing.',
    category: 'armor',
    stackable: false,
    value: 90,
    slot: 'body',
    requirements: { defence: 1, ranged: 1 },
    bonuses: { rangedAttack: 6, meleeDefence: 7, rangedDefence: 11, magicDefence: 4 }
  },
  {
    id: 'leather_chaps',
    name: 'Leather Chaps',
    description: 'Fitted hide leg guards worn on the trail.',
    category: 'armor',
    stackable: false,
    value: 70,
    slot: 'legs',
    requirements: { defence: 1, ranged: 1 },
    bonuses: { rangedAttack: 4, meleeDefence: 5, rangedDefence: 8, magicDefence: 3 }
  },
  {
    id: 'hard_leather_body',
    name: 'Hard Leather Brigandine',
    description: 'Boar-hide jerkin boiled in wax for resilience.',
    category: 'armor',
    stackable: false,
    value: 260,
    slot: 'body',
    requirements: { defence: 10, ranged: 10 },
    bonuses: { rangedAttack: 12, meleeDefence: 14, rangedDefence: 20, magicDefence: 10 }
  },
  {
    id: 'wyrmhide_body',
    name: 'Wyrmhide Coat',
    description: 'Scaled hide coat cured from a cinder wyrm.',
    category: 'armor',
    stackable: false,
    value: 1650,
    slot: 'body',
    requirements: { defence: 40, ranged: 40 },
    bonuses: { rangedAttack: 28, meleeDefence: 34, rangedDefence: 48, magicDefence: 26 }
  },
  {
    id: 'wyrmhide_chaps',
    name: 'Wyrmhide Chaps',
    description: 'Tough draconic hide leg armor resistant to arrow fire.',
    category: 'armor',
    stackable: false,
    value: 1120,
    slot: 'legs',
    requirements: { defence: 40, ranged: 40 },
    bonuses: { rangedAttack: 18, meleeDefence: 24, rangedDefence: 34, magicDefence: 18 }
  },

  // Additional Runes & Magic Gear
  {
    id: 'cosmic_rune',
    name: 'Cosmic Rune',
    description: 'Pale star-etched rune used in shrine bindings.',
    category: 'rune',
    stackable: true,
    value: 28
  },
  {
    id: 'nature_rune',
    name: 'Nature Rune',
    description: 'Verdant glyph pulsing with forest vitality.',
    category: 'rune',
    stackable: true,
    value: 45
  },
  {
    id: 'law_rune',
    name: 'Law Rune',
    description: 'Balanced silver-ink rune of order and passage.',
    category: 'rune',
    stackable: true,
    value: 55
  },
  {
    id: 'death_rune',
    name: 'Death Rune',
    description: 'Obsidian glyph channeling grave-cold wave magic.',
    category: 'rune',
    stackable: true,
    value: 85
  },
  {
    id: 'blood_rune',
    name: 'Blood Rune',
    description: 'Crimson stone fueling potent elder surge spells.',
    category: 'rune',
    stackable: true,
    value: 140
  },
  {
    id: 'mystic_hat',
    name: 'Mystic Hat',
    description: 'Wide-brimmed scholar hat braided with amber thread.',
    category: 'armor',
    stackable: false,
    value: 520,
    slot: 'head',
    requirements: { magic: 30 },
    bonuses: { magicAttack: 10, magicStrength: 3, magicDefence: 12 }
  },
  {
    id: 'mystic_robe_top',
    name: 'Mystic Robe Top',
    description: 'Heavy woven tunic lined with arcane copper wire.',
    category: 'armor',
    stackable: false,
    value: 960,
    slot: 'body',
    requirements: { magic: 30 },
    bonuses: { magicAttack: 22, magicStrength: 6, magicDefence: 24, meleeDefence: 10 }
  },
  {
    id: 'mystic_robe_bottom',
    name: 'Mystic Robe Skirt',
    description: 'Sturdy arcane vestment woven for long vigils.',
    category: 'armor',
    stackable: false,
    value: 740,
    slot: 'legs',
    requirements: { magic: 30 },
    bonuses: { magicAttack: 16, magicStrength: 4, magicDefence: 18, meleeDefence: 8 }
  },
  {
    id: 'elemental_staff',
    name: 'Elemental Staff',
    description: 'Silver-bound willow staff attuning air, earth, and fire.',
    category: 'weapon',
    stackable: false,
    value: 680,
    slot: 'weapon',
    attackCategory: 'magic',
    attackSpeedTicks: 5,
    requirements: { magic: 30 },
    bonuses: { magicAttack: 28, magicStrength: 10 }
  },
  {
    id: 'eldorian_staff',
    name: 'Eldorian Greatstaff',
    description: 'Gold-inlaid yew staff crowned with a cut ruby.',
    category: 'weapon',
    stackable: false,
    value: 1950,
    slot: 'weapon',
    attackCategory: 'magic',
    attackSpeedTicks: 5,
    requirements: { magic: 45 },
    bonuses: { magicAttack: 40, magicStrength: 16 }
  },
  {
    id: 'runic_sceptre',
    name: 'Runic Sceptre',
    description: 'Relic sceptre hummed with ancient elder magic.',
    category: 'weapon',
    stackable: false,
    value: 3400,
    slot: 'weapon',
    attackCategory: 'magic',
    attackSpeedTicks: 4,
    requirements: { magic: 55 },
    bonuses: { magicAttack: 54, magicStrength: 22 }
  },

  // Potions (category: 'potion')
  {
    id: 'attack_potion',
    name: 'Attack Potion',
    description: 'Sharpened herbal tonic. Boosts Attack by +4.',
    category: 'potion',
    stackable: false,
    value: 45,
    drinkable: true,
    potionBoosts: { attack: 4 }
  },
  {
    id: 'strength_potion',
    name: 'Strength Potion',
    description: 'Fiery root draught. Boosts Strength by +4.',
    category: 'potion',
    stackable: false,
    value: 48,
    drinkable: true,
    potionBoosts: { strength: 4 }
  },
  {
    id: 'defence_potion',
    name: 'Defence Potion',
    description: 'Ironbark infusion. Boosts Defence by +4.',
    category: 'potion',
    stackable: false,
    value: 45,
    drinkable: true,
    potionBoosts: { defence: 4 }
  },
  {
    id: 'ranging_potion',
    name: 'Ranging Potion',
    description: 'Hawkeye distillate. Boosts Ranged by +5.',
    category: 'potion',
    stackable: false,
    value: 85,
    drinkable: true,
    potionBoosts: { ranged: 5 }
  },
  {
    id: 'magic_potion',
    name: 'Magic Potion',
    description: 'Starlight vial. Boosts Magic by +5.',
    category: 'potion',
    stackable: false,
    value: 90,
    drinkable: true,
    potionBoosts: { magic: 5 }
  },
  {
    id: 'super_combat_potion',
    name: 'Super Combat Potion',
    description: 'Warden blend. Boosts Attack, Strength, and Defence by +7.',
    category: 'potion',
    stackable: false,
    value: 240,
    drinkable: true,
    potionBoosts: { attack: 7, strength: 7, defence: 7 }
  },
  {
    id: 'healing_draught',
    name: 'Healing Draught',
    description: 'Potent red-sage tonic. Restores 14 HP.',
    category: 'potion',
    stackable: false,
    value: 110,
    drinkable: true,
    healAmount: 14
  },
  {
    id: 'elder_elixir',
    name: 'Elder Elixir',
    description: 'Rare golden cordial. Restores 18 HP and boosts all combat stats by +6.',
    category: 'potion',
    stackable: false,
    value: 480,
    drinkable: true,
    healAmount: 18,
    potionBoosts: { attack: 6, strength: 6, defence: 6, ranged: 6, magic: 6 }
  },

  // Crafting Tools & Materials
  {
    id: 'chisel',
    name: 'Chisel',
    description: 'Steel-edged gem cutter used to facet uncut stones.',
    category: 'tool',
    stackable: false,
    value: 22,
    toolKind: 'chisel',
    toolTier: 1
  },
  {
    id: 'needle',
    name: 'Needle',
    description: 'Fine bone-eye sewing needle for working hides.',
    category: 'tool',
    stackable: false,
    value: 14,
    toolKind: 'needle',
    toolTier: 1
  },
  {
    id: 'thread',
    name: 'Thread',
    description: 'Spool of waxed linen cord consumed when stitching armor.',
    category: 'resource',
    stackable: true,
    value: 4
  },
  {
    id: 'wolf_pelt',
    name: 'Wolf Pelt',
    description: 'Thick grey pelt stripped from a dire wolf.',
    category: 'resource',
    stackable: false,
    value: 28
  },
  {
    id: 'boar_hide',
    name: 'Boar Hide',
    description: 'Tough bristled hide suited for boiled brigandines.',
    category: 'resource',
    stackable: false,
    value: 65
  },
  {
    id: 'wyrm_hide',
    name: 'Wyrm Hide',
    description: 'Heat-scarred scaled leather dropped by cinder wyrms.',
    category: 'resource',
    stackable: false,
    value: 340
  },

  // Uncut & Cut Gems
  {
    id: 'uncut_sapphire',
    name: 'Uncut Sapphire',
    description: 'Cloudy blue mineral ready for a chisel.',
    category: 'resource',
    stackable: false,
    value: 45
  },
  {
    id: 'cut_sapphire',
    name: 'Sapphire',
    description: 'Faceted deep-blue gemstone.',
    category: 'resource',
    stackable: false,
    value: 95
  },
  {
    id: 'uncut_emerald',
    name: 'Uncut Emerald',
    description: 'Rough forest-green crystal found in damp caverns.',
    category: 'resource',
    stackable: false,
    value: 90
  },
  {
    id: 'cut_emerald',
    name: 'Emerald',
    description: 'Gleaming cut emerald jewel.',
    category: 'resource',
    stackable: false,
    value: 190
  },
  {
    id: 'uncut_ruby',
    name: 'Uncut Ruby',
    description: 'Warm ember-hearted raw stone.',
    category: 'resource',
    stackable: false,
    value: 175
  },
  {
    id: 'cut_ruby',
    name: 'Ruby',
    description: 'Cut crimson jewel radiating warmth.',
    category: 'resource',
    stackable: false,
    value: 360
  },
  {
    id: 'uncut_diamond',
    name: 'Uncut Diamond',
    description: 'Rare translucent stone of unmatched hardness.',
    category: 'resource',
    stackable: false,
    value: 390
  },
  {
    id: 'cut_diamond',
    name: 'Diamond',
    description: 'Flawlessly faceted diamond.',
    category: 'resource',
    stackable: false,
    value: 780
  },

  // Crafted Gem Rings
  {
    id: 'sapphire_ring',
    name: 'Sapphire Ring',
    description: 'Gold band set with a clear blue sapphire.',
    category: 'armor',
    stackable: false,
    value: 320,
    slot: 'ring',
    bonuses: { magicAttack: 4, magicDefence: 5, rangedDefence: 2 }
  },
  {
    id: 'emerald_ring',
    name: 'Emerald Ring',
    description: 'Gold band gleaming with a forest emerald.',
    category: 'armor',
    stackable: false,
    value: 520,
    slot: 'ring',
    bonuses: { rangedAttack: 5, rangedStrength: 3, meleeDefence: 4 }
  },
  {
    id: 'ruby_ring',
    name: 'Ruby Ring',
    description: 'Gold band housing a fiery cut ruby.',
    category: 'armor',
    stackable: false,
    value: 820,
    slot: 'ring',
    bonuses: { meleeAttack: 5, meleeStrength: 6, magicStrength: 3 }
  },
  {
    id: 'diamond_ring',
    name: 'Diamond Ring',
    description: 'Masterwork sovereign band set with a diamond.',
    category: 'armor',
    stackable: false,
    value: 1450,
    slot: 'ring',
    bonuses: {
      meleeAttack: 7,
      meleeStrength: 7,
      rangedAttack: 7,
      magicAttack: 7,
      meleeDefence: 6,
      rangedDefence: 6,
      magicDefence: 6
    }
  },

  // Quest 4 & 5 Artifacts
  {
    id: 'shrine_relic',
    name: 'Sunken Shrine Relic',
    description: 'Tarnished bronze astrolabe humming with ancient wardings.',
    category: 'quest',
    stackable: false,
    value: 0
  },
  {
    id: 'corrupted_ledger',
    name: 'Corrupted Ledger',
    description: 'Ink-stained account book naming highway smugglers.',
    category: 'quest',
    stackable: false,
    value: 0
  },
  {
    id: 'royal_seal_stamp',
    name: 'Royal Seal Stamp',
    description: 'Heavy brass signet stamp entrusted to sworn agents of the Keep.',
    category: 'armor',
    stackable: false,
    value: 450,
    slot: 'ring',
    bonuses: { meleeAttack: 4, meleeStrength: 4, rangedAttack: 4, magicAttack: 4, meleeDefence: 5 }
  }
];
