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
    id: 'yew_logs',
    name: 'Yew Logs',
    description: 'Fine dark yew timber prized by master archers.',
    category: 'resource',
    stackable: false,
    value: 80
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
    requirements: { attack: 10 },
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
    requirements: { attack: 20 },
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
    requirements: { attack: 30 },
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
    requirements: { attack: 10 },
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
    requirements: { attack: 20 },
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
    requirements: { attack: 30 },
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

  // Melee Weapons — Bronze (1), Iron (10), Steel (20), Mithril (30)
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
    requirements: { attack: 10 },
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
    requirements: { attack: 10 },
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
    requirements: { attack: 10 },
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
    requirements: { attack: 20 },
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
    requirements: { attack: 20 },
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
    requirements: { attack: 20 },
    bonuses: { meleeAttack: 21, meleeStrength: 22 }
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
    requirements: { attack: 30 },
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
    requirements: { attack: 30 },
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
    requirements: { attack: 30 },
    bonuses: { meleeAttack: 30, meleeStrength: 32 }
  },

  // Ranged Bows (Two-handed)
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
    requirements: { ranged: 1 },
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
    requirements: { ranged: 15 },
    bonuses: { rangedAttack: 24 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow', 'steel_arrow']
  },
  {
    id: 'yew_shortbow',
    name: 'Yew Shortbow',
    description: 'Deadly two-handed war bow bent from old yew.',
    category: 'weapon',
    stackable: false,
    value: 440,
    slot: 'weapon',
    twoHanded: true,
    attackCategory: 'ranged',
    attackSpeedTicks: 4,
    requirements: { ranged: 30 },
    bonuses: { rangedAttack: 38 },
    allowedAmmoIds: ['bronze_arrow', 'iron_arrow', 'steel_arrow', 'mithril_arrow']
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
    requirements: { defence: 10 },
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
    requirements: { defence: 10 },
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
    requirements: { defence: 10 },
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
    requirements: { defence: 10 },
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
    requirements: { defence: 20 },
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
    requirements: { defence: 20 },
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
    requirements: { defence: 20 },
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
    requirements: { defence: 20 },
    bonuses: { meleeDefence: 25, rangedDefence: 22, magicDefence: -3 }
  },

  {
    id: 'mithril_helm',
    name: 'Mithril Helm',
    description: 'Crested mithril helm.',
    category: 'armor',
    stackable: false,
    value: 350,
    slot: 'head',
    requirements: { defence: 30 },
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
    requirements: { defence: 30 },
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
    requirements: { defence: 30 },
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
    requirements: { defence: 30 },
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
  }
];
