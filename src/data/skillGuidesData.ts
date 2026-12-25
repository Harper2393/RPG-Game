import { SkillId } from '../engine/types';

export interface SkillUnlockEntry {
  level: number;
  title: string;
  category: string;
  description: string;
  requirements?: string;
  xp?: number | string;
}

export interface SkillGuideDef {
  skillId: SkillId;
  skillName: string;
  tagline: string;
  primaryAttribute: string;
  entries: readonly SkillUnlockEntry[];
}

export const SKILL_GUIDES_DATA: Record<SkillId, SkillGuideDef> = {
  attack: {
    skillId: 'attack',
    skillName: 'Attack',
    tagline: 'Dictates melee accuracy and weapon equipment tiers.',
    primaryAttribute: 'Melee Accuracy',
    entries: [
      {
        level: 1,
        title: 'Bronze & Iron Weaponry',
        category: 'Weapons',
        description: 'Daggers, swords, scimitars, battleaxes, maces, and 2h broadswords.',
        requirements: 'Level 1 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 5,
        title: 'Steel Weaponry',
        category: 'Weapons',
        description: 'Hardened steel blades delivering solid early-game accuracy.',
        requirements: 'Level 5 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 10,
        title: 'Black & Oakhaven Guard Blades',
        category: 'Weapons',
        description: 'Military-grade forged steel alloy used by town sentries.',
        requirements: 'Level 10 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 20,
        title: 'Mithril Weaponry',
        category: 'Weapons',
        description: 'Lightweight celestial metal with superior balance and swing speed.',
        requirements: 'Level 20 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 30,
        title: 'Adamant Weaponry',
        category: 'Weapons',
        description: 'Heavy greenish adamantine alloy capable of punching through chitin.',
        requirements: 'Level 30 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 40,
        title: 'Rune Weaponry',
        category: 'Weapons',
        description: 'Standard masterwork weapons across Eldoria: scimitars, 2h swords, maces.',
        requirements: 'Level 40 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 50,
        title: 'Granite & Ancient Broadswords',
        category: 'Weapons',
        description: 'Heavy granite hammers and cursed Whisperwood relic blades.',
        requirements: 'Level 50 Attack, 50 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 60,
        title: 'Dragon Weaponry',
        category: 'Weapons',
        description: 'Red orichalcum blades forged in volcanic heat: Daggers, Scimitars, Longswords.',
        requirements: 'Level 60 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 70,
        title: 'Abyssal Whip & Barrows Arms',
        category: 'Weapons',
        description: 'Living spine lash of the Nether and Dharok the Wretched greataxes.',
        requirements: 'Level 70 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 75,
        title: 'Ancient Godswords & Elder Blades',
        category: 'Weapons',
        description: 'Armadyl, Bandos, Saradomin, and Zamorak titan greatswords.',
        requirements: 'Level 75 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 85,
        title: 'Ghrazi Rapier & Scythe of Vitur',
        category: 'Weapons',
        description: 'Vampyric blood weapons with unmatched thrust and sweeping cleaves.',
        requirements: 'Level 85 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 99,
        title: "Champion's Blade & Attack Skillcape",
        category: 'Mastery',
        description: 'Bestows maximum melee hit chance across all combat styles.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  strength: {
    skillId: 'strength',
    skillName: 'Strength',
    tagline: 'Scales physical power and maximum melee damage output.',
    primaryAttribute: 'Melee Max Hit',
    entries: [
      {
        level: 1,
        title: 'Barehand & Bronze Bludgeoning',
        category: 'Brawling',
        description: 'Determines base damage calculation for all melee weapons.',
        requirements: 'Level 1 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 5,
        title: 'Iron Warhammers & Cleave Stance',
        category: 'Heavy Weapons',
        description: 'Unlocks crushing attacks capable of dazing armored beasts.',
        requirements: 'Level 5 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 15,
        title: 'Barbarian Grapple & Power Strike',
        category: 'Feats',
        description: 'Increases base melee max hit by +2 across all weapons.',
        requirements: 'Level 15 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 30,
        title: 'Adamant 2H Crushing Cleave',
        category: 'Heavy Weapons',
        description: 'Wield massive two-handed sweeps with bone-shattering force.',
        requirements: 'Level 30 Strength, 30 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 50,
        title: 'Granite Maul (Special Smash)',
        category: 'Special Weapons',
        description: 'Instantly discharges consecutive crushing strikes without tick delay.',
        requirements: 'Level 50 Strength, 50 Attack',
        xp: '4 XP per damage dealt'
      },
      {
        level: 60,
        title: 'Dragon Battleaxe & War Cry',
        category: 'Special Weapons',
        description: 'Unleashes a fearsome shout draining combat stats to surge Strength by +20%.',
        requirements: 'Level 60 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 70,
        title: "Dharok's Greataxe Scaling",
        category: 'Special Armor/Weapons',
        description: 'Deals catastrophic damage as current Hitpoints drop toward 0.',
        requirements: 'Level 70 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 75,
        title: 'Elder Warhammer',
        category: 'Crush Mastery',
        description: 'Crushes target armor rating by 30% on successful hits.',
        requirements: 'Level 75 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 85,
        title: 'Torva Plate Brawn & Colosseum Mauls',
        category: 'Titan Gear',
        description: 'Requires monumental physical bulk to bear ancient volcanic armor.',
        requirements: 'Level 85 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 99,
        title: "Titan's Might & Strength Skillcape",
        category: 'Mastery',
        description: 'Guarantees highest physical damage rolls and unlimited stamina.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  defence: {
    skillId: 'defence',
    skillName: 'Defence',
    tagline: 'Deflects incoming enemy strikes and unlocks high-tier armor.',
    primaryAttribute: 'Damage Mitigation',
    entries: [
      {
        level: 1,
        title: 'Bronze & Iron Plate Armor',
        category: 'Armor',
        description: 'Basic helms, chainbodies, platelegs, and wooden round shields.',
        requirements: 'Level 1 Defence',
        xp: '4 XP per damage (Defensive style)'
      },
      {
        level: 5,
        title: 'Steel Armor & Kiteshields',
        category: 'Armor',
        description: 'Hardened steel plating protecting vital organs from slashing blows.',
        requirements: 'Level 5 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 10,
        title: 'Black Plate Armor',
        category: 'Armor',
        description: 'Oakhaven Watch black mail offering strong early crush resistance.',
        requirements: 'Level 10 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 20,
        title: 'Mithril Plate Armor & Large Shields',
        category: 'Armor',
        description: 'Lightweight forged blue mail with excellent magic and ranged deflection.',
        requirements: 'Level 20 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 30,
        title: 'Adamant Plate Armor',
        category: 'Armor',
        description: 'Heavy green plate armor worn by vanguard knights.',
        requirements: 'Level 30 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 40,
        title: 'Rune Armor & Green Dragonhide Body',
        category: 'Armor',
        description: 'Masterwork azure platebody, legs, and agile dragonscale cuirasses.',
        requirements: 'Level 40 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 50,
        title: 'Granite Body & Tower Shields',
        category: 'Armor',
        description: 'Solid carved stone cuirasses impervious to ranged arrows and beast claws.',
        requirements: 'Level 50 Defence, 50 Strength',
        xp: '4 XP per damage'
      },
      {
        level: 60,
        title: 'Dragon Armor & Square Shields',
        category: 'Armor',
        description: 'Ancient red dragon metal forged to withstand volcanic dragon breath.',
        requirements: 'Level 60 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 70,
        title: 'Barrows Crypt Armor Sets',
        category: 'Armor',
        description: 'Torag, Guthan, Dharok, and Verac haunted plate armor with set bonuses.',
        requirements: 'Level 70 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 75,
        title: 'Elysian, Spectral & Arcane Spirit Shields',
        category: 'Bulwarks',
        description: 'Absorbs up to 25% of all incoming damage before HP subtraction.',
        requirements: 'Level 75 Defence, 70 Prayer',
        xp: '4 XP per damage'
      },
      {
        level: 85,
        title: 'Justiciar & Torva Heavy Plate',
        category: 'Raid Armor',
        description: 'Impenetrable paladin armor turning mortal strikes into glancing sparks.',
        requirements: 'Level 85 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 99,
        title: 'Aegis of Eldoria & Defence Skillcape',
        category: 'Mastery',
        description: 'Passive auto-deflect and permanent ring of recoil protection.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  hitpoints: {
    skillId: 'hitpoints',
    skillName: 'Hitpoints',
    tagline: 'Total vital essence and survivability against lethal strikes.',
    primaryAttribute: 'Maximum Health Pool',
    entries: [
      {
        level: 10,
        title: 'Base Vitality',
        category: 'Survival',
        description: 'Every adventurer awakens in Eldoria with 10 Hitpoints (1,154 XP).',
        requirements: 'Level 10 Hitpoints',
        xp: '1.33 XP per combat damage dealt'
      },
      {
        level: 20,
        title: 'Hearty Constitution',
        category: 'Survival',
        description: 'Withstand vicious cellar rats, wolves, and goblin raids safely.',
        requirements: 'Level 20 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 30,
        title: 'Tavern Brawler Endurance',
        category: 'Survival',
        description: 'Endure poison bites and wild arrow volleys with comfortable buffer.',
        requirements: 'Level 30 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 40,
        title: "Knight's Resilience",
        category: 'Survival',
        description: 'Survive heavy 2h counter-attacks from highway bandits.',
        requirements: 'Level 40 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 50,
        title: 'Half-Century Health Milestone',
        category: 'Milestone',
        description: '50 base HP; rapid out-of-combat recovery triggers every 6 ticks.',
        requirements: 'Level 50 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 60,
        title: 'Heroic Vitality',
        category: 'Survival',
        description: 'Tanks heavy boss special attacks without threat of instant knockout.',
        requirements: 'Level 60 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 70,
        title: "Champion's Vigour",
        category: 'Milestone',
        description: 'Optimal threshold for delving into Sunken Shrines and Barrows crypts.',
        requirements: 'Level 70 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 80,
        title: 'Colossus Fortitude',
        category: 'Survival',
        description: 'Survive catastrophic volcanic explosions and dragonfire blasts.',
        requirements: 'Level 80 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 90,
        title: 'Immortal Bloodline',
        category: 'Survival',
        description: 'Virtually immune to sudden burst damage when consuming high-tier food.',
        requirements: 'Level 90 Hitpoints',
        xp: '1.33 XP per damage'
      },
      {
        level: 99,
        title: 'Peerless Life Force & HP Skillcape',
        category: 'Mastery',
        description: 'Doubles out-of-combat HP regeneration speed (1 HP every 3 ticks).',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  ranged: {
    skillId: 'ranged',
    skillName: 'Ranged',
    tagline: 'Archery accuracy, long-range fire, and dragonhide armor.',
    primaryAttribute: 'Ranged Accuracy & Distance',
    entries: [
      {
        level: 1,
        title: 'Shortbow & Bronze Arrows',
        category: 'Bows & Ammo',
        description: 'Simple yew-less bow and bronze-tipped arrows (6 tile range).',
        requirements: 'Level 1 Ranged',
        xp: '4 XP per damage dealt'
      },
      {
        level: 1,
        title: 'Leather Cowl, Body, Chaps & Vambraces',
        category: 'Leather Gear',
        description: 'Supple tanned hide granting positive ranged attack bonuses.',
        requirements: 'Level 1 Ranged',
        xp: 'Passive gear'
      },
      {
        level: 15,
        title: 'Oak Shortbow & Iron Arrows',
        category: 'Bows & Ammo',
        description: 'Taut oak stave firing iron-tipped arrows up to max hit 7.',
        requirements: 'Level 15 Ranged',
        xp: '4 XP per damage'
      },
      {
        level: 20,
        title: 'Studded Leather & Coif',
        category: 'Leather Gear',
        description: 'Metal-studded leather providing balanced melee and ranged defence.',
        requirements: 'Level 20 Ranged, 20 Defence',
        xp: 'Passive gear'
      },
      {
        level: 30,
        title: 'Willow Shortbow & Steel Arrows',
        category: 'Bows & Ammo',
        description: 'River willow wood offering fast snap and high ranged accuracy.',
        requirements: 'Level 30 Ranged',
        xp: '4 XP per damage'
      },
      {
        level: 40,
        title: 'Maple Shortbow & Green Dragonhide',
        category: 'Bows & Ammo / Armor',
        description: 'Mithril arrow compatibility and Green dhide body, chaps, and vambraces.',
        requirements: 'Level 40 Ranged, 40 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 50,
        title: 'Yew Shortbow & Blue Dragonhide',
        category: 'Bows & Ammo / Armor',
        description: 'Adamant arrow compatibility and resilient Blue dhide dragon scales.',
        requirements: 'Level 50 Ranged, 50 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 60,
        title: 'Magic Shortbow & Red Dragonhide',
        category: 'Bows & Ammo / Armor',
        description: 'Fires Rune arrows with rapid double-shot special attack.',
        requirements: 'Level 60 Ranged, 60 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 70,
        title: "Karil's Crossbow & Black Dragonhide",
        category: 'Bows & Ammo / Armor',
        description: 'Bolt-racks firing at 3-tick rapid speed; pinnacle non-degrading dhide.',
        requirements: 'Level 70 Ranged, 70 Defence',
        xp: '4 XP per damage'
      },
      {
        level: 75,
        title: 'Toxic Blowpipe & Twisted Bow',
        category: 'Mythic Bows',
        description: 'Venomous dart speed machine and magic-scaling long-range titan bow.',
        requirements: 'Level 75 Ranged',
        xp: '4 XP per damage'
      },
      {
        level: 85,
        title: 'Bow of Faerdhinen & Masori Raiment',
        category: 'Crystal & Sun Gear',
        description: 'Elven crystal bow firing concentrated sunbeams with zero arrow cost.',
        requirements: 'Level 85 Ranged',
        xp: '4 XP per damage'
      },
      {
        level: 99,
        title: 'Sun-Seeker Longbow & Ranged Skillcape',
        category: 'Mastery',
        description: 'Equipped with Ava accumulator effect, saving 80% of all fired ammo.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  magic: {
    skillId: 'magic',
    skillName: 'Magic',
    tagline: 'Arcane elemental incantations, teleports, and enchanted staves.',
    primaryAttribute: 'Magic Accuracy & Spell Tier',
    entries: [
      {
        level: 1,
        title: 'Wind Strike',
        category: 'Combat Spell',
        description: '1 Air Rune + 1 Mind Rune. Max Hit: 4.',
        requirements: 'Level 1 Magic, Apprentice Staff',
        xp: '5.5 Base XP + 2 XP/dmg'
      },
      {
        level: 15,
        title: 'Water Bolt',
        category: 'Combat Spell',
        description: '2 Water Runes + 2 Air Runes + 1 Chaos Rune. Max Hit: 10.',
        requirements: 'Level 15 Magic',
        xp: '16.5 Base XP + 2 XP/dmg'
      },
      {
        level: 25,
        title: 'Oakhaven Citadel Teleport',
        category: 'Utility Spell',
        description: 'Instantly transports the caster to the central Keep fountain.',
        requirements: 'Level 25 Magic (1 Law, 3 Air, 1 Fire Rune)',
        xp: '35.0 XP'
      },
      {
        level: 30,
        title: 'Fire Blast',
        category: 'Combat Spell',
        description: '3 Fire Runes + 3 Air Runes + 2 Chaos Runes. Max Hit: 16.',
        requirements: 'Level 30 Magic',
        xp: '34.5 Base XP + 2 XP/dmg'
      },
      {
        level: 45,
        title: 'Earth Wave',
        category: 'Combat Spell',
        description: '4 Earth Runes + 3 Air Runes + 1 Death Rune. Max Hit: 22.',
        requirements: 'Level 45 Magic',
        xp: '48.0 Base XP + 2 XP/dmg'
      },
      {
        level: 55,
        title: 'High Level Alchemy',
        category: 'Utility Spell',
        description: 'Converts gathered equipment and resources into pure gold coins.',
        requirements: 'Level 55 Magic (1 Nature Rune, 5 Fire Runes)',
        xp: '65.0 XP'
      },
      {
        level: 62,
        title: 'Eldorian Surge',
        category: 'Combat Spell',
        description: '5 Fire + 4 Air + 2 Blood + 1 Death Rune. Max Hit: 30.',
        requirements: 'Level 62 Magic, Master Staff',
        xp: '68.0 Base XP + 2 XP/dmg'
      },
      {
        level: 70,
        title: "Ahrim's Robes & Ancient Burst",
        category: 'Crypt Magic',
        description: 'Channel multi-target ice and blood bursts freezing foes in place.',
        requirements: 'Level 70 Magic, 70 Defence',
        xp: '75.0 Base XP'
      },
      {
        level: 85,
        title: 'Teleblock & Ice Barrage',
        category: 'Ancient Magicks',
        description: 'Freeze targets solid for 20 seconds; prevents magical escape.',
        requirements: 'Level 85 Magic (4 Death, 2 Blood, 6 Water Runes)',
        xp: '90.0 Base XP'
      },
      {
        level: 95,
        title: "Shadow of Tumeken & Ancient Sceptre",
        category: 'Relic Staves',
        description: 'Triples magic damage bonus and fires piercing solar beam torrents.',
        requirements: 'Level 95 Magic',
        xp: '110.0 Base XP'
      },
      {
        level: 99,
        title: 'Archmage Mastery & Magic Skillcape',
        category: 'Mastery',
        description: 'Grants unlimited spellbook swaps and five daily free teleports.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  woodcutting: {
    skillId: 'woodcutting',
    skillName: 'Woodcutting',
    tagline: 'Harvests timber logs from ancient forests and orchards.',
    primaryAttribute: 'Chopping Tick Speed & Log Yield',
    entries: [
      {
        level: 1,
        title: 'Normal Trees (Courtyard Pine)',
        category: 'Trees',
        description: 'Soft pine logs used for starter fires, shafts, and campfires.',
        requirements: 'Bronze Axe (or better)',
        xp: '25.0 XP / log'
      },
      {
        level: 1,
        title: 'Iron Axe Wielding',
        category: 'Tools',
        description: 'Improves swing speed and reduces chop ticks by 10%.',
        requirements: 'Level 1 Woodcutting, Level 1 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 6,
        title: 'Steel Axe Wielding',
        category: 'Tools',
        description: 'Sharp tempered edge accelerating timber harvesting by 20%.',
        requirements: 'Level 6 Woodcutting, Level 5 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 15,
        title: 'Oak Trees',
        category: 'Trees',
        description: 'Dense heartwood used for bows, sturdy shields, and building.',
        requirements: 'Level 15 Woodcutting, Axe',
        xp: '37.5 XP / log'
      },
      {
        level: 21,
        title: 'Mithril Axe Wielding',
        category: 'Tools',
        description: 'Lightweight celestial metal reducing chop delay by 30%.',
        requirements: 'Level 21 Woodcutting, Level 20 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 30,
        title: 'Willow Trees',
        category: 'Trees',
        description: 'Supple riverbank willow branches optimal for fast fletching.',
        requirements: 'Level 30 Woodcutting, Axe',
        xp: '67.5 XP / log'
      },
      {
        level: 31,
        title: 'Adamant Axe Wielding',
        category: 'Tools',
        description: 'Heavy green alloy cleaving through thick bark effortlessly.',
        requirements: 'Level 31 Woodcutting, Level 30 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 41,
        title: 'Rune Axe Wielding',
        category: 'Tools',
        description: 'The standard masterwork timber axe; 50% faster than Bronze.',
        requirements: 'Level 41 Woodcutting, Level 40 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 45,
        title: 'Teak & Maple Trees',
        category: 'Trees',
        description: 'Exotic hardwoods prized by furniture makers and royal bowyers.',
        requirements: 'Level 45 Woodcutting, Axe',
        xp: '100.0 XP / log'
      },
      {
        level: 60,
        title: 'Yew Trees',
        category: 'Trees',
        description: 'Prized flexible dark heartwood essential for high-tier longbows.',
        requirements: 'Level 60 Woodcutting, Axe',
        xp: '175.0 XP / log'
      },
      {
        level: 61,
        title: 'Dragon Axe Wielding',
        category: 'Tools',
        description: 'Ancient red orichalcum axe with +3 Woodcutting boost shout.',
        requirements: 'Level 61 Woodcutting, Level 60 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 75,
        title: 'Magic Trees',
        category: 'Trees',
        description: 'Luminous blue staves hum with magical energy and high trade value.',
        requirements: 'Level 75 Woodcutting, Axe',
        xp: '250.0 XP / log'
      },
      {
        level: 90,
        title: 'Redwood Trees',
        category: 'Trees',
        description: 'Colossal ancient redwoods yielding the densest timber in Eldoria.',
        requirements: 'Level 90 Woodcutting, Axe',
        xp: '380.0 XP / log'
      },
      {
        level: 99,
        title: 'Forest Master & Woodcutting Skillcape',
        category: 'Mastery',
        description: 'Provides a passive +10% chance to yield dual logs on every chop.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  mining: {
    skillId: 'mining',
    skillName: 'Mining',
    tagline: 'Excavates raw mineral ores and precious gems from rock veins.',
    primaryAttribute: 'Excavation Speed & Ore Yield',
    entries: [
      {
        level: 1,
        title: 'Copper & Tin Ore',
        category: 'Ores',
        description: 'Primary components smelted together to forge Bronze bars.',
        requirements: 'Bronze Pickaxe (or better)',
        xp: '17.5 XP / ore'
      },
      {
        level: 1,
        title: 'Iron Pickaxe Wielding',
        category: 'Tools',
        description: '10% faster rock strike recovery than basic bronze.',
        requirements: 'Level 1 Mining, Level 1 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 6,
        title: 'Steel Pickaxe Wielding',
        category: 'Tools',
        description: 'Durable pick breaking through hard rock with 20% speed bonus.',
        requirements: 'Level 6 Mining, Level 5 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 15,
        title: 'Iron Ore',
        category: 'Ores',
        description: 'Heavy reddish ore; primary building block of warrior plate.',
        requirements: 'Level 15 Mining, Pickaxe',
        xp: '35.0 XP / ore'
      },
      {
        level: 20,
        title: 'Silver Ore',
        category: 'Ores',
        description: 'Gleaming white veins mined for holy holy symbols and tiaras.',
        requirements: 'Level 20 Mining, Pickaxe',
        xp: '40.0 XP / ore'
      },
      {
        level: 21,
        title: 'Mithril Pickaxe Wielding',
        category: 'Tools',
        description: 'Lightweight pick capable of fracturing dense coal and iron.',
        requirements: 'Level 21 Mining, Level 20 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 30,
        title: 'Coal Veins',
        category: 'Ores',
        description: 'Vital carbon fuel needed to smelt Steel, Mithril, Adamant, and Rune.',
        requirements: 'Level 30 Mining, Pickaxe',
        xp: '50.0 XP / ore'
      },
      {
        level: 31,
        title: 'Adamant Pickaxe Wielding',
        category: 'Tools',
        description: 'Heavy green pickaxe cleaving dense mineral strata.',
        requirements: 'Level 31 Mining, Level 30 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 40,
        title: 'Gold Ore',
        category: 'Ores',
        description: 'Precious yellow ore essential for jewelry, rings, and amulets.',
        requirements: 'Level 40 Mining, Pickaxe',
        xp: '65.0 XP / ore'
      },
      {
        level: 41,
        title: 'Rune Pickaxe Wielding',
        category: 'Tools',
        description: 'Masterwork pickaxe; 50% faster swing cadence than Bronze.',
        requirements: 'Level 41 Mining, Level 40 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 55,
        title: 'Mithril Ore',
        category: 'Ores',
        description: 'Blue crystalline rock veins buried deep in mountain caverns.',
        requirements: 'Level 55 Mining, Pickaxe',
        xp: '80.0 XP / ore'
      },
      {
        level: 61,
        title: 'Dragon Pickaxe Wielding',
        category: 'Tools',
        description: 'Fierce red pickaxe with +3 Mining boost special attack shout.',
        requirements: 'Level 61 Mining, Level 60 Attack',
        xp: 'Tool Equip'
      },
      {
        level: 70,
        title: 'Adamantite Ore',
        category: 'Ores',
        description: 'Super-dense green mineral rock required for vanguard weaponry.',
        requirements: 'Level 70 Mining, Pickaxe',
        xp: '95.0 XP / ore'
      },
      {
        level: 85,
        title: 'Runite Ore',
        category: 'Ores',
        description: 'Legendary glowing azure veins; rarest mineral found on Eldoria.',
        requirements: 'Level 85 Mining, Pickaxe',
        xp: '125.0 XP / ore'
      },
      {
        level: 92,
        title: 'Amethyst Crystals',
        category: 'Gems',
        description: 'Flawless deep purple crystals chipped into broad arrowheads.',
        requirements: 'Level 92 Mining, Pickaxe',
        xp: '240.0 XP / crystal'
      },
      {
        level: 99,
        title: 'Master Miner & Mining Skillcape',
        category: 'Mastery',
        description: 'Provides a +5% chance to extract double ores on any successful mine.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  fishing: {
    skillId: 'fishing',
    skillName: 'Fishing',
    tagline: 'Catches freshwater and oceanic fish to sustain combat endurance.',
    primaryAttribute: 'Bite Rate & Catch Yield',
    entries: [
      {
        level: 1,
        title: 'Raw Shrimp',
        category: 'Net Fishing',
        description: 'Shallow pond crustacean caught in large batches.',
        requirements: 'Small Fishing Net',
        xp: '10.0 XP / catch'
      },
      {
        level: 5,
        title: 'Raw Sardine & Herring',
        category: 'Bait Fishing',
        description: 'Small river fish caught along coastlines and docks.',
        requirements: 'Fishing Rod + Fishing Bait',
        xp: '20.0 - 30.0 XP / catch'
      },
      {
        level: 15,
        title: 'Raw Trout',
        category: 'Fly Fishing',
        description: 'Fast-swimming river salmonid caught in rapids.',
        requirements: 'Fly Fishing Rod + Feathers',
        xp: '50.0 XP / catch'
      },
      {
        level: 25,
        title: 'Raw Pike',
        category: 'Bait Fishing',
        description: 'Predatory freshwater fish found in weeded river bends.',
        requirements: 'Fishing Rod + Fishing Bait',
        xp: '60.0 XP / catch'
      },
      {
        level: 30,
        title: 'Raw Salmon',
        category: 'Fly Fishing',
        description: 'Rich pink flesh fish; primary mid-level training catch.',
        requirements: 'Fly Fishing Rod + Feathers',
        xp: '70.0 XP / catch'
      },
      {
        level: 40,
        title: 'Raw Lobster',
        category: 'Pot Fishing',
        description: 'Heavily armored sea crustaceans caught in submerged cages.',
        requirements: 'Lobster Pot',
        xp: '90.0 XP / catch'
      },
      {
        level: 50,
        title: 'Raw Swordfish',
        category: 'Harpoon',
        description: 'Fast open-sea billfish speared from dock heads.',
        requirements: 'Harpoon',
        xp: '100.0 XP / catch'
      },
      {
        level: 62,
        title: 'Raw Monkfish',
        category: 'Net Fishing',
        description: 'Deep coastal fish providing balanced speed and healing.',
        requirements: 'Small Fishing Net (Swan Colony)',
        xp: '120.0 XP / catch'
      },
      {
        level: 76,
        title: 'Raw Shark',
        category: 'Harpoon',
        description: 'Fierce apex predator speared from deep oceanic trenches.',
        requirements: 'Harpoon',
        xp: '110.0 XP / catch'
      },
      {
        level: 85,
        title: 'Raw Sea Turtle',
        category: 'Net Trawling',
        description: 'Huge hard-shelled marine reptiles caught in deep waters.',
        requirements: 'Trawler Net',
        xp: '175.0 XP / catch'
      },
      {
        level: 90,
        title: 'Raw Manta Ray',
        category: 'Deep Sea',
        description: 'Pinnacle oceanic stingray yielding 22 HP when roasted.',
        requirements: 'Trawler Net',
        xp: '200.0 XP / catch'
      },
      {
        level: 99,
        title: 'Master Angler & Fishing Skillcape',
        category: 'Mastery',
        description: 'Unlimited teleports to the Fishing Guild dock and +5% catch speed.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  cooking: {
    skillId: 'cooking',
    skillName: 'Cooking',
    tagline: 'Prepares raw meat, fish, and baked delicacies to heal wounds in battle.',
    primaryAttribute: 'Burn Reduction & Healing Tiers',
    entries: [
      {
        level: 1,
        title: 'Cooked Meat & Shrimp',
        category: 'Basic Cooking',
        description: 'Heals 3 HP. Roasts on ranges or open fires (Base burn rate 34%).',
        requirements: 'Cooking Range or Fire',
        xp: '30.0 XP (Stop-burn: Lv 34)'
      },
      {
        level: 5,
        title: 'Cooked Herring',
        category: 'Fish',
        description: 'Heals 5 HP. Standard sustenance for early dungeon delvers.',
        requirements: 'Cooking Range or Fire',
        xp: '50.0 XP (Stop-burn: Lv 41)'
      },
      {
        level: 15,
        title: 'Cooked Trout',
        category: 'Fish',
        description: 'Heals 7 HP. Fast, dependable food for low-level wilderness training.',
        requirements: 'Cooking Range or Fire',
        xp: '70.0 XP (Stop-burn: Lv 50)'
      },
      {
        level: 25,
        title: 'Cooked Salmon',
        category: 'Fish',
        description: 'Heals 9 HP. Premier training food through mid-game combat.',
        requirements: 'Cooking Range or Fire',
        xp: '90.0 XP (Stop-burn: Lv 58)'
      },
      {
        level: 30,
        title: 'Apple Pie & Cooked Tuna',
        category: 'Baking & Fish',
        description: 'Heals 10 HP. Two-slice pie baked in stone bread ovens.',
        requirements: 'Cooking Range or Fire',
        xp: '100.0 XP (Stop-burn: Lv 64)'
      },
      {
        level: 40,
        title: 'Cooked Lobster',
        category: 'Fish',
        description: 'Heals 12 HP. The timeless staple of Eldorian castle sieges and PvP.',
        requirements: 'Cooking Range or Fire',
        xp: '120.0 XP (Stop-burn: Lv 74)'
      },
      {
        level: 45,
        title: 'Cooked Swordfish',
        category: 'Fish',
        description: 'Heals 14 HP. Thick steaks sustaining knights through dragon hunts.',
        requirements: 'Cooking Range or Fire',
        xp: '140.0 XP (Stop-burn: Lv 81)'
      },
      {
        level: 62,
        title: 'Cooked Monkfish',
        category: 'Fish',
        description: 'Heals 16 HP. Premium high-efficiency combat nourishment.',
        requirements: 'Cooking Range or Fire',
        xp: '150.0 XP (Stop-burn: Lv 90)'
      },
      {
        level: 80,
        title: 'Cooked Shark',
        category: 'Fish',
        description: 'Heals 20 HP. Essential nourishment for tanking colossal boss hits.',
        requirements: 'Cooking Range or Fire',
        xp: '210.0 XP (Stop-burn: Lv 99)'
      },
      {
        level: 85,
        title: 'Cooked Sea Turtle',
        category: 'Fish',
        description: 'Heals 21 HP. Rare banquet delicacy reserved for high-stakes raids.',
        requirements: 'Cooking Range or Fire',
        xp: '212.0 XP (Stop-burn: Lv 99)'
      },
      {
        level: 91,
        title: 'Cooked Manta Ray',
        category: 'Fish',
        description: 'Heals 22 HP. Highest single-item healing sustenance in Eldoria.',
        requirements: 'Cooking Range or Fire',
        xp: '216.0 XP (Stop-burn: Lv 99)'
      },
      {
        level: 99,
        title: 'Grand Feast & Cooking Skillcape',
        category: 'Mastery',
        description: 'Permanently eliminates burning food on any fire or range across the realm.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  smithing: {
    skillId: 'smithing',
    skillName: 'Smithing',
    tagline: 'Smelts raw ores into metal ingots and forges lethal weapons and armor.',
    primaryAttribute: 'Smelting & Anvil Forging Tiers',
    entries: [
      {
        level: 1,
        title: 'Bronze Bar Smelting',
        category: 'Smelting',
        description: 'Combine 1 Copper Ore + 1 Tin Ore at a roaring furnace.',
        requirements: 'Furnace',
        xp: '6.25 XP / bar'
      },
      {
        level: 1,
        title: 'Bronze Weaponry & Armor Forging',
        category: 'Forging',
        description: 'Daggers (1 bar), Swords (1), Battleaxes (3), Platebodies (5).',
        requirements: 'Anvil + Hammer',
        xp: '12.5 - 62.5 XP'
      },
      {
        level: 15,
        title: 'Iron Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Iron Ore (50% base yield, or 100% with Ring of Forging).',
        requirements: 'Furnace',
        xp: '12.5 XP / bar'
      },
      {
        level: 15,
        title: 'Iron Weapons & Plate Armor',
        category: 'Forging',
        description: 'Forge iron scimitars, warhammers, kiteshields, and platelegs.',
        requirements: 'Anvil + Hammer',
        xp: '25.0 - 125.0 XP'
      },
      {
        level: 20,
        title: 'Silver Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Silver Ore into precious malleable crafting ingots.',
        requirements: 'Furnace',
        xp: '13.7 XP / bar'
      },
      {
        level: 30,
        title: 'Steel Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Iron Ore + 2 Coal into hardened steel ingots.',
        requirements: 'Furnace',
        xp: '17.5 XP / bar'
      },
      {
        level: 30,
        title: 'Steel Weaponry & Plate Armor',
        category: 'Forging',
        description: 'Forge steel scimitars, longswords, platebodies, and kiteshields.',
        requirements: 'Anvil + Hammer',
        xp: '37.5 - 187.5 XP'
      },
      {
        level: 40,
        title: 'Gold Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Gold Ore into pure yellow bullion (56.2 XP with Gauntlets).',
        requirements: 'Furnace',
        xp: '22.5 XP / bar'
      },
      {
        level: 50,
        title: 'Mithril Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Mithril Ore + 4 Coal into celestial blue metal ingots.',
        requirements: 'Furnace',
        xp: '30.0 XP / bar'
      },
      {
        level: 50,
        title: 'Mithril Weapons & Plate Armor',
        category: 'Forging',
        description: 'Forge mithril scimitars, platebodies, and full helms.',
        requirements: 'Anvil + Hammer',
        xp: '50.0 - 250.0 XP'
      },
      {
        level: 70,
        title: 'Adamant Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Adamantite Ore + 6 Coal into heavy green ingots.',
        requirements: 'Furnace',
        xp: '37.5 XP / bar'
      },
      {
        level: 70,
        title: 'Adamant Weapons & Plate Armor',
        category: 'Forging',
        description: 'Forge adamant 2h swords, scimitars, platebodies, and kiteshields.',
        requirements: 'Anvil + Hammer',
        xp: '62.5 - 312.5 XP'
      },
      {
        level: 85,
        title: 'Runite Bar Smelting',
        category: 'Smelting',
        description: 'Smelt 1 Runite Ore + 8 Coal into legendary azure ingots.',
        requirements: 'Furnace',
        xp: '50.0 XP / bar'
      },
      {
        level: 85,
        title: 'Rune Weapons & Plate Armor',
        category: 'Forging',
        description: 'Forge Rune scimitars (Lv 90), 2H swords (Lv 99), and Platebodies (Lv 99).',
        requirements: 'Anvil + Hammer',
        xp: '75.0 - 375.0 XP'
      },
      {
        level: 99,
        title: 'Master Blacksmith & Smithing Skillcape',
        category: 'Mastery',
        description: 'Acts as a portable hammer and bestows +1 bar conservation chance.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  },

  crafting: {
    skillId: 'crafting',
    skillName: 'Crafting',
    tagline: 'Shapes tanned hides into armor and cuts rough gems into magical jewelry.',
    primaryAttribute: 'Leatherworking & Gemological Jewelry',
    entries: [
      {
        level: 1,
        title: 'Leather Cowl',
        category: 'Leatherworking',
        description: 'Stitch soft tanned cowhide into light ranged headgear.',
        requirements: 'Needle & Thread + 1 Soft Leather',
        xp: '14.0 XP'
      },
      {
        level: 1,
        title: 'Cut Opal',
        category: 'Gem Cutting',
        description: 'Chisel cloudy white raw opal into polished semi-precious gem.',
        requirements: 'Chisel + Uncut Opal',
        xp: '15.0 XP'
      },
      {
        level: 5,
        title: 'Gold Ring & Necklace',
        category: 'Jewelry',
        description: 'Pour molten gold into jewelry moulds at the furnace.',
        requirements: 'Furnace + Ring/Necklace Mould + Gold Bar',
        xp: '15.0 - 20.0 XP'
      },
      {
        level: 7,
        title: 'Leather Body',
        category: 'Leatherworking',
        description: 'Stitch 1 Soft Leather into agile archery torso armor.',
        requirements: 'Needle & Thread + 1 Soft Leather',
        xp: '25.0 XP'
      },
      {
        level: 9,
        title: 'Leather Chaps',
        category: 'Leatherworking',
        description: 'Craft flexible leather leg guards granting ranged accuracy.',
        requirements: 'Needle & Thread + 1 Soft Leather',
        xp: '27.0 XP'
      },
      {
        level: 13,
        title: 'Cut Sapphire',
        category: 'Gem Cutting',
        description: 'Chisel deep azure raw gemstone into faceted jewel.',
        requirements: 'Chisel + Uncut Sapphire',
        xp: '50.0 XP'
      },
      {
        level: 20,
        title: 'Sapphire Ring & Necklace',
        category: 'Jewelry',
        description: 'Forge sapphire jewelry enchantable into Rings of Recoil.',
        requirements: 'Furnace + Cut Sapphire + Gold Bar',
        xp: '40.0 - 55.0 XP'
      },
      {
        level: 24,
        title: 'Sapphire Amulet',
        category: 'Jewelry',
        description: 'Strung amulet enchantable into Amulet of Magic (+10 Magic Atk).',
        requirements: 'Gold Bar + Sapphire + Ball of Wool',
        xp: '65.0 XP'
      },
      {
        level: 27,
        title: 'Cut Emerald',
        category: 'Gem Cutting',
        description: 'Chisel radiant green emerald into faceted royal jewel.',
        requirements: 'Chisel + Uncut Emerald',
        xp: '67.5 XP'
      },
      {
        level: 31,
        title: 'Emerald Amulet',
        category: 'Jewelry',
        description: 'Enchantable into Amulet of Defence (+7 all defences).',
        requirements: 'Gold Bar + Emerald + Ball of Wool',
        xp: '70.0 XP'
      },
      {
        level: 34,
        title: 'Cut Ruby',
        category: 'Gem Cutting',
        description: 'Chisel fiery crimson ruby into precision gemstone.',
        requirements: 'Chisel + Uncut Ruby',
        xp: '85.0 XP'
      },
      {
        level: 40,
        title: 'Ruby Amulet',
        category: 'Jewelry',
        description: 'Enchantable into Amulet of Strength (+10 Melee Strength!).',
        requirements: 'Gold Bar + Ruby + Ball of Wool',
        xp: '100.0 XP'
      },
      {
        level: 43,
        title: 'Cut Diamond',
        category: 'Gem Cutting',
        description: 'Chisel sparkling clear diamond with flawless clarity.',
        requirements: 'Chisel + Uncut Diamond',
        xp: '107.5 XP'
      },
      {
        level: 50,
        title: 'Diamond Amulet',
        category: 'Jewelry',
        description: 'Enchantable into Amulet of Power (+6 to all attack & defence stats).',
        requirements: 'Gold Bar + Diamond + Ball of Wool',
        xp: '150.0 XP'
      },
      {
        level: 57,
        title: 'Green Dragonhide Vambraces & Body',
        category: 'Dragonhide',
        description: 'Sew tough reptilian hide into puncture-proof ranger armor.',
        requirements: 'Needle & Thread + Green Dragon Leather',
        xp: '62.0 - 186.0 XP'
      },
      {
        level: 67,
        title: 'Blue Dragonhide Armor',
        category: 'Dragonhide',
        description: 'Resilient blue dragon leather resisting magic spells and arrows.',
        requirements: 'Needle & Thread + Blue Dragon Leather',
        xp: '70.0 - 210.0 XP'
      },
      {
        level: 73,
        title: 'Red Dragonhide Armor',
        category: 'Dragonhide',
        description: 'Flame-cured dragon leather with supreme archery bonuses.',
        requirements: 'Needle & Thread + Red Dragon Leather',
        xp: '78.0 - 234.0 XP'
      },
      {
        level: 79,
        title: 'Black Dragonhide Armor',
        category: 'Dragonhide',
        description: 'Pinnacle non-degrading ranged armor across all of Eldoria.',
        requirements: 'Needle & Thread + Black Dragon Leather',
        xp: '86.0 - 258.0 XP'
      },
      {
        level: 85,
        title: 'Cut Onyx & Fury Amulet',
        category: 'Obsidian Jewelry',
        description: 'Black volcanic gemstone forged into the legendary Amulet of Fury.',
        requirements: 'Gold Bar + Cut Onyx + Ball of Wool',
        xp: '167.5 XP'
      },
      {
        level: 99,
        title: 'Master Artisan & Crafting Skillcape',
        category: 'Mastery',
        description: 'Unlimited teleports to the Crafting Guild bank and zero thread consumption.',
        requirements: '13,034,431 XP (Level 99)',
        xp: 'Max Mastery'
      }
    ]
  }
};

export function getSkillGuide(skillId: SkillId): SkillGuideDef | undefined {
  return SKILL_GUIDES_DATA[skillId];
}
