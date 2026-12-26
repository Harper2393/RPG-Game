import { ITEMS_DATA } from './itemsData';
import {
  COOKING_RECIPES_DATA,
  CRAFTING_RECIPES_DATA,
  GATHERING_NODES_DATA,
  SMITHING_RECIPES_DATA,
  SPELLS_DATA
} from './skillsData';
import { ALL_SKILLS, ItemDef, SkillId } from '../engine/types';

export interface SkillUnlockEntry {
  level: number;
  title: string;
  category: string;
  description: string;
  requirements?: string;
  xp?: number | string;
  itemIds?: readonly string[];
  nodeId?: string;
  recipeId?: string;
  spellId?: string;
  isMastery?: boolean;
}

export interface SkillGuideDef {
  skillId: SkillId;
  skillName: string;
  tagline: string;
  primaryAttribute: string;
  entries: readonly SkillUnlockEntry[];
}

function getItemById(id: string): ItemDef | undefined {
  return ITEMS_DATA.find((item) => item.id === id);
}

function formatIngredientList(ingredients: readonly { itemId: string; quantity: number }[]): string {
  return ingredients
    .map((ing) => `${ing.quantity}x ${getItemById(ing.itemId)?.name ?? ing.itemId}`)
    .join(' + ');
}

function sortEntries(entries: SkillUnlockEntry[]): SkillUnlockEntry[] {
  return [...entries].sort((a, b) => {
    if (a.level !== b.level) return a.level - b.level;
    if (Boolean(a.isMastery) !== Boolean(b.isMastery)) return a.isMastery ? 1 : -1;
    return a.title.localeCompare(b.title);
  });
}

function formatOtherReqs(item: ItemDef, primarySkill: SkillId): string {
  const parts: string[] = [];
  if (item.requirements) {
    for (const [k, v] of Object.entries(item.requirements)) {
      if (v === undefined) continue;
      if (k === primarySkill) {
        parts.push(`Level ${v} ${k.charAt(0).toUpperCase() + k.slice(1)}`);
      } else {
        parts.push(`Level ${v} ${k.charAt(0).toUpperCase() + k.slice(1)}`);
      }
    }
  }
  return parts.join(', ');
}

function buildEquipEntriesForSkill(skillId: SkillId): SkillUnlockEntry[] {
  const items = ITEMS_DATA.filter((item) => item.slot && item.requirements?.[skillId] !== undefined);
  const grouped = new Map<string, { level: number; category: string; items: ItemDef[] }>();

  for (const item of items) {
    const level = item.requirements![skillId]!;
    const isTool = item.category === 'tool' && (item.toolKind === 'axe' || item.toolKind === 'pickaxe');
    const isWeapon = item.category === 'weapon' || isTool;
    let tierLabel = 'Equipment';
    if (skillId === 'attack') {
      if (item.id.startsWith('bronze_')) tierLabel = 'Bronze';
      else if (item.id.startsWith('iron_')) tierLabel = 'Iron';
      else if (item.id.startsWith('steel_')) tierLabel = 'Steel';
      else if (item.id.startsWith('black_')) tierLabel = 'Black';
      else if (item.id.startsWith('mithril_')) tierLabel = 'Mithril';
      else if (item.id.startsWith('adamant_')) tierLabel = 'Adamant';
      else if (item.id.startsWith('rune_')) tierLabel = 'Rune';
      else tierLabel = item.name;
    } else if (skillId === 'defence') {
      if (item.id.startsWith('bronze_')) tierLabel = 'Bronze Armor';
      else if (item.id.startsWith('iron_')) tierLabel = 'Iron Armor';
      else if (item.id.startsWith('steel_')) tierLabel = 'Steel Armor';
      else if (item.id.startsWith('black_')) tierLabel = 'Black Armor';
      else if (item.id.startsWith('mithril_')) tierLabel = 'Mithril Armor';
      else if (item.id.startsWith('adamant_')) tierLabel = 'Adamant Armor';
      else if (item.id.startsWith('rune_')) tierLabel = 'Rune Armor';
      else if (item.id.startsWith('leather_')) tierLabel = 'Leather Armor';
      else if (item.id.startsWith('wyrmhide_')) tierLabel = 'Wyrmhide Armor';
      else tierLabel = item.name;
    } else if (skillId === 'ranged') {
      if (item.id.startsWith('leather_')) tierLabel = 'Leather Gear';
      else if (item.id.startsWith('wyrmhide_')) tierLabel = 'Wyrmhide Gear';
      else tierLabel = item.name;
    } else if (skillId === 'magic') {
      if (item.id.startsWith('mystic_')) tierLabel = 'Mystic Vestments';
      else tierLabel = item.name;
    }

    const category = isTool ? 'Tools' : isWeapon ? 'Weapons' : 'Armor';
    const key = `${level}|${category}|${tierLabel}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      grouped.set(key, { level, category, items: [item] });
    }
  }

  const entries: SkillUnlockEntry[] = [];
  for (const [, group] of grouped) {
    const names = group.items.map((i) => i.name).join(', ');
    const sample = group.items[0];
    let title = names;
    if (skillId === 'attack') {
      if (sample.id.startsWith('bronze_')) title = group.category === 'Tools' ? 'Bronze Axe & Pickaxe' : 'Bronze Weaponry';
      else if (sample.id.startsWith('iron_')) title = group.category === 'Tools' ? 'Iron Axe & Pickaxe' : 'Iron Weaponry';
      else if (sample.id.startsWith('steel_')) title = group.category === 'Tools' ? 'Steel Axe & Pickaxe' : 'Steel Weaponry';
      else if (sample.id.startsWith('black_')) title = 'Black Weaponry';
      else if (sample.id.startsWith('mithril_')) title = group.category === 'Tools' ? 'Mithril Axe & Pickaxe' : 'Mithril Weaponry';
      else if (sample.id.startsWith('adamant_')) title = group.category === 'Tools' ? 'Adamant Axe & Pickaxe' : 'Adamant Weaponry';
      else if (sample.id.startsWith('rune_')) title = group.category === 'Tools' ? 'Rune Axe & Pickaxe' : 'Rune Weaponry';
    } else if (skillId === 'defence') {
      if (sample.id.startsWith('bronze_')) title = 'Bronze Armor';
      else if (sample.id.startsWith('iron_')) title = 'Iron Armor';
      else if (sample.id.startsWith('steel_')) title = 'Steel Armor';
      else if (sample.id.startsWith('black_')) title = 'Black Armor';
      else if (sample.id.startsWith('mithril_')) title = 'Mithril Armor';
      else if (sample.id.startsWith('adamant_')) title = 'Adamant Armor';
      else if (sample.id.startsWith('rune_')) title = 'Rune Armor';
      else if (sample.id.startsWith('leather_')) title = 'Leather Armor';
      else if (sample.id.startsWith('wyrmhide_')) title = 'Wyrmhide Armor';
    } else if (skillId === 'ranged') {
      if (sample.id.startsWith('leather_')) title = 'Leather Gear';
      else if (sample.id.startsWith('wyrmhide_')) title = 'Wyrmhide Gear';
    } else if (skillId === 'magic') {
      if (sample.id.startsWith('mystic_')) title = 'Mystic Robes';
    }

    entries.push({
      level: group.level,
      title,
      category: group.category,
      description: names,
      requirements: formatOtherReqs(sample, skillId) || `Level ${group.level} ${skillId.charAt(0).toUpperCase() + skillId.slice(1)}`,
      xp: skillId === 'attack' || skillId === 'ranged' ? '4 XP per damage dealt' : skillId === 'defence' ? '4 XP per damage (Defensive)' : 'Passive gear',
      itemIds: group.items.map((i) => i.id)
    });
  }

  return entries;
}

function buildGatheringToolEntries(toolKind: 'axe' | 'pickaxe', skillId: 'woodcutting' | 'mining'): SkillUnlockEntry[] {
  const skillLabel = skillId === 'woodcutting' ? 'Woodcutting' : 'Mining';
  return ITEMS_DATA.filter((item) => item.toolKind === toolKind).map((tool) => {
    const levelReq = tool.toolLevelReq ?? 1;
    const attackReq = tool.requirements?.attack ?? 1;
    return {
      level: levelReq,
      title: `${tool.name}`,
      category: 'Tools',
      description: tool.description,
      requirements: `Level ${levelReq} ${skillLabel} (Equip: Attack ${attackReq})`,
      xp: `Tier ${tool.toolTier ?? 1} tool`,
      itemIds: [tool.id]
    };
  });
}

function buildGatheringNodeEntries(skillId: 'woodcutting' | 'mining' | 'fishing'): SkillUnlockEntry[] {
  const skillLabel = skillId.charAt(0).toUpperCase() + skillId.slice(1);
  return GATHERING_NODES_DATA.filter((n) => n.skill === skillId).map((node) => ({
    level: node.levelReq,
    title: node.name,
    category: skillId === 'woodcutting' ? 'Trees' : skillId === 'mining' ? 'Ores' : 'Fishing Spots',
    description: `${getItemById(node.itemId)?.name ?? node.itemId} — ${node.location}`,
    requirements: `Level ${node.levelReq} ${skillLabel}, ${node.requiredTool.replace('_', ' ')}`,
    xp: `${node.xp} XP`,
    nodeId: node.id,
    itemIds: [node.itemId]
  }));
}

function buildCookingEntries(): SkillUnlockEntry[] {
  return COOKING_RECIPES_DATA.map((r) => ({
    level: r.levelReq,
    title: r.name,
    category: 'Cooking',
    description: `Turns ${getItemById(r.rawItemId)?.name ?? r.rawItemId} into ${getItemById(r.cookedItemId)?.name ?? r.cookedItemId} (stops burning at Lv ${r.stopBurnLevel}).`,
    requirements: `Level ${r.levelReq} Cooking`,
    xp: `${r.xp} XP`,
    recipeId: r.id,
    itemIds: [r.cookedItemId]
  }));
}

function buildSmithingEntries(): SkillUnlockEntry[] {
  return SMITHING_RECIPES_DATA.map((r) => ({
    level: r.levelReq,
    title: r.name,
    category: r.kind === 'smelt' ? 'Smelting' : 'Forging',
    description: `Ingredients: ${formatIngredientList(r.ingredients)} -> ${r.outputQuantity}x ${getItemById(r.outputItemId)?.name ?? r.outputItemId}.`,
    requirements: `Level ${r.levelReq} Smithing`,
    xp: `${r.xp} XP`,
    recipeId: r.id,
    itemIds: [r.outputItemId]
  }));
}

function buildCraftingEntries(): SkillUnlockEntry[] {
  return CRAFTING_RECIPES_DATA.map((r) => ({
    level: r.levelReq,
    title: r.name,
    category: r.category.charAt(0).toUpperCase() + r.category.slice(1),
    description: `Ingredients: ${formatIngredientList(r.ingredients)} -> ${r.outputQuantity}x ${getItemById(r.outputItemId)?.name ?? r.outputItemId}.`,
    requirements: `Level ${r.levelReq} Crafting${r.requiredTool ? `, ${r.requiredTool}` : ''}`,
    xp: `${r.xp} XP`,
    recipeId: r.id,
    itemIds: [r.outputItemId]
  }));
}

function buildMagicSpellEntries(): SkillUnlockEntry[] {
  return SPELLS_DATA.map((spell) => ({
    level: spell.levelReq,
    title: spell.name,
    category: 'Combat Spell',
    description: `${formatIngredientList(spell.runes)}. Max Hit: ${spell.maxHit}.`,
    requirements: `Level ${spell.levelReq} Magic`,
    xp: `${spell.baseCastXp} Base XP + 2 XP/dmg`,
    spellId: spell.id
  }));
}

function masteryEntry(title: string, description: string): SkillUnlockEntry {
  return {
    level: 99,
    title,
    category: 'Mastery',
    description,
    requirements: '13,034,431 XP (Level 99)',
    xp: 'Max Mastery',
    isMastery: true
  };
}

export const SKILL_GUIDES_DATA: Record<SkillId, SkillGuideDef> = {
  attack: {
    skillId: 'attack',
    skillName: 'Attack',
    tagline: 'Dictates melee accuracy and weapon equipment tiers.',
    primaryAttribute: 'Melee Accuracy',
    entries: sortEntries([
      ...buildEquipEntriesForSkill('attack'),
      masteryEntry("Champion's Blade & Attack Skillcape", 'Maximum melee hit chance across all styles.')
    ])
  },

  strength: {
    skillId: 'strength',
    skillName: 'Strength',
    tagline: 'Scales physical power and maximum melee damage output.',
    primaryAttribute: 'Melee Max Hit',
    entries: sortEntries([
      {
        level: 1,
        title: 'Base Melee Power',
        category: 'Combat Scaling',
        description: 'Increases melee maximum hit for all swords, scimitars, axes, and greatswords.',
        requirements: 'Level 1 Strength',
        xp: '4 XP per damage dealt (Aggressive)'
      },
      {
        level: 10,
        title: 'Heavy Strike Scaling',
        category: 'Combat Scaling',
        description: 'Consistent max-hit gains with Bronze, Iron, and Steel melee weapons.',
        requirements: 'Level 10 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 25,
        title: 'Veteran Might',
        category: 'Combat Scaling',
        description: 'Powers cleanly through Dire Wolves and Highway Bandits.',
        requirements: 'Level 25 Strength',
        xp: '4 XP per damage dealt'
      },
      {
        level: 40,
        title: 'Warlord Force',
        category: 'Combat Scaling',
        description: 'High physical damage output suited for Adamant and Rune armaments.',
        requirements: 'Level 40 Strength',
        xp: '4 XP per damage dealt'
      },
      masteryEntry("Titan's Might & Strength Skillcape", 'Peak physical damage scaling across Eldoria.')
    ])
  },

  defence: {
    skillId: 'defence',
    skillName: 'Defence',
    tagline: 'Deflects incoming enemy strikes and unlocks higher-tier armor.',
    primaryAttribute: 'Damage Mitigation',
    entries: sortEntries([
      ...buildEquipEntriesForSkill('defence'),
      masteryEntry('Aegis of Eldoria & Defence Skillcape', 'Peak armor and melee/ranged/magic mitigation.')
    ])
  },

  hitpoints: {
    skillId: 'hitpoints',
    skillName: 'Hitpoints',
    tagline: 'Total vital essence and survivability against lethal strikes.',
    primaryAttribute: 'Maximum Health Pool',
    entries: sortEntries([
      {
        level: 10,
        title: 'Base Vitality',
        category: 'Survival',
        description: 'Every adventurer begins with 10 Hitpoints (1,154 XP).',
        requirements: 'Level 10 Hitpoints',
        xp: '1.33 XP per combat damage dealt'
      },
      {
        level: 20,
        title: 'Hearty Constitution',
        category: 'Survival',
        description: 'Withstand stepping-stone wolves, smugglers, and Whisperwood ambushes.',
        requirements: 'Level 20 Hitpoints',
        xp: '1.33 XP per damage dealt'
      },
      {
        level: 35,
        title: 'Outrider Endurance',
        category: 'Survival',
        description: 'Endure sustained combat across Silverbrook Valley and Saltmere Cove.',
        requirements: 'Level 35 Hitpoints',
        xp: '1.33 XP per damage dealt'
      },
      {
        level: 50,
        title: 'Half-Century Milestone',
        category: 'Milestone',
        description: '50 base HP pool for delving into Sunken Shrine and Ironcrag Outpost.',
        requirements: 'Level 50 Hitpoints',
        xp: '1.33 XP per damage dealt'
      },
      masteryEntry('Peerless Life Force & HP Skillcape', 'Maximum Hitpoints pool across all of Eldoria.')
    ])
  },

  ranged: {
    skillId: 'ranged',
    skillName: 'Ranged',
    tagline: 'Archery accuracy, bow tiers, and leather/wyrmhide armor.',
    primaryAttribute: 'Ranged Accuracy & Distance',
    entries: sortEntries([
      ...buildEquipEntriesForSkill('ranged'),
      masteryEntry('Sun-Seeker Longbow & Ranged Skillcape', 'Peak archery accuracy and ranged max hit.')
    ])
  },

  magic: {
    skillId: 'magic',
    skillName: 'Magic',
    tagline: 'Arcane elemental spells, staves, and mystic vestments.',
    primaryAttribute: 'Magic Accuracy & Spell Tier',
    entries: sortEntries([
      ...buildMagicSpellEntries(),
      ...buildEquipEntriesForSkill('magic'),
      masteryEntry('Archmage Mastery & Magic Skillcape', 'Peak spell accuracy and arcane defense.')
    ])
  },

  woodcutting: {
    skillId: 'woodcutting',
    skillName: 'Woodcutting',
    tagline: 'Harvests timber logs from forests, groves, and Silverbrook Valley.',
    primaryAttribute: 'Chopping Speed & Log Tier',
    entries: sortEntries([
      ...buildGatheringNodeEntries('woodcutting'),
      ...buildGatheringToolEntries('axe', 'woodcutting'),
      masteryEntry('Forest Master & Woodcutting Skillcape', 'Mastery of every timber grove in Eldoria.')
    ])
  },

  mining: {
    skillId: 'mining',
    skillName: 'Mining',
    tagline: 'Excavates raw mineral ores from quarry seams and mountain veins.',
    primaryAttribute: 'Excavation Speed & Ore Tier',
    entries: sortEntries([
      ...buildGatheringNodeEntries('mining'),
      ...buildGatheringToolEntries('pickaxe', 'mining'),
      masteryEntry('Deep Quarry Master & Mining Skillcape', 'Mastery of every ore seam across Eldoria.')
    ])
  },

  fishing: {
    skillId: 'fishing',
    skillName: 'Fishing',
    tagline: 'Catches raw seafood at coastal piers, rivers, and Dawnport docks.',
    primaryAttribute: 'Catch Speed & Fish Tier',
    entries: sortEntries([
      ...buildGatheringNodeEntries('fishing'),
      masteryEntry('Harbor Angler & Fishing Skillcape', 'Mastery of every river weir and harbor dock.')
    ])
  },

  cooking: {
    skillId: 'cooking',
    skillName: 'Cooking',
    tagline: 'Prepares raw fish and meats into restorative rations.',
    primaryAttribute: 'Burn Reduction & Food Tier',
    entries: sortEntries([
      ...buildCookingEntries(),
      masteryEntry('Master Chef & Cooking Skillcape', 'Zero burn rate on every culinary recipe.')
    ])
  },

  smithing: {
    skillId: 'smithing',
    skillName: 'Smithing',
    tagline: 'Smelts ores into bars and forges weapons, armor, and arrowheads.',
    primaryAttribute: 'Metalworking Tier',
    entries: sortEntries([
      ...buildSmithingEntries(),
      masteryEntry('Grand Forgemaster & Smithing Skillcape', 'Mastery of smelting and anvil smithing.')
    ])
  },

  crafting: {
    skillId: 'crafting',
    skillName: 'Crafting',
    tagline: 'Fletches arrows, stitches hide armor, cuts gems, and binds staves.',
    primaryAttribute: 'Artisan Tier',
    entries: sortEntries([
      ...buildCraftingEntries(),
      masteryEntry('Master Artisan & Crafting Skillcape', 'Mastery of leatherwork, fletching, and gems.')
    ])
  }
};

export function getSkillGuide(skillId: SkillId): SkillGuideDef | undefined {
  return SKILL_GUIDES_DATA[skillId];
}

export interface SkillGuidesSyncReport {
  ok: boolean;
  errors: string[];
}

/**
 * Verifies that every referenced item, gathering node, recipe, and spell in `SKILL_GUIDES_DATA`
 * matches its exact data-layer level requirement, and that every playable equippable item with
 * skill requirements, gathering node, cooking/smithing/crafting recipe, and spell is represented.
 */
export function validateSkillGuidesSync(): SkillGuidesSyncReport {
  const errors: string[] = [];

  for (const skill of ALL_SKILLS) {
    const guide = SKILL_GUIDES_DATA[skill];
    if (!guide) {
      errors.push(`Missing guide for skill ${skill}`);
      continue;
    }

    for (const entry of guide.entries) {
      if (entry.isMastery) continue;

      if (entry.nodeId) {
        const node = GATHERING_NODES_DATA.find((n) => n.id === entry.nodeId);
        if (!node) errors.push(`[${skill}] Unknown nodeId ${entry.nodeId}`);
        else if (node.levelReq !== entry.level) {
          errors.push(`[${skill}] Node ${entry.nodeId} level mismatch: guide=${entry.level} data=${node.levelReq}`);
        }
      }

      if (entry.spellId) {
        const spell = SPELLS_DATA.find((s) => s.id === entry.spellId);
        if (!spell) errors.push(`[${skill}] Unknown spellId ${entry.spellId}`);
        else if (spell.levelReq !== entry.level) {
          errors.push(`[${skill}] Spell ${entry.spellId} level mismatch: guide=${entry.level} data=${spell.levelReq}`);
        }
      }

      if (entry.recipeId) {
        const cook = COOKING_RECIPES_DATA.find((r) => r.id === entry.recipeId);
        const smith = SMITHING_RECIPES_DATA.find((r) => r.id === entry.recipeId);
        const craft = CRAFTING_RECIPES_DATA.find((r) => r.id === entry.recipeId);
        const recipe = cook ?? smith ?? craft;
        if (!recipe) errors.push(`[${skill}] Unknown recipeId ${entry.recipeId}`);
        else if (recipe.levelReq !== entry.level) {
          errors.push(`[${skill}] Recipe ${entry.recipeId} level mismatch: guide=${entry.level} data=${recipe.levelReq}`);
        }
      }

      if (entry.itemIds && !entry.nodeId && !entry.recipeId) {
        for (const itemId of entry.itemIds) {
          const item = getItemById(itemId);
          if (!item) {
            errors.push(`[${skill}] Unknown itemId ${itemId}`);
            continue;
          }
          if (skill === 'woodcutting' && item.toolKind === 'axe') {
            const expected = item.toolLevelReq ?? 1;
            if (entry.level !== expected) {
              errors.push(`[woodcutting] Tool ${itemId} level mismatch: guide=${entry.level} data=${expected}`);
            }
          } else if (skill === 'mining' && item.toolKind === 'pickaxe') {
            const expected = item.toolLevelReq ?? 1;
            if (entry.level !== expected) {
              errors.push(`[mining] Tool ${itemId} level mismatch: guide=${entry.level} data=${expected}`);
            }
          } else if (item.requirements?.[skill] !== undefined) {
            const expected = item.requirements[skill]!;
            if (entry.level !== expected) {
              errors.push(`[${skill}] Item ${itemId} level mismatch: guide=${entry.level} data=${expected}`);
            }
          }
        }
      }
    }
  }

  // Ensure every equippable item with a skill requirement appears in that skill's guide
  for (const item of ITEMS_DATA) {
    if (item.slot && item.requirements) {
      for (const [skillKey, reqLevel] of Object.entries(item.requirements)) {
        if (reqLevel === undefined) continue;
        const skill = skillKey as SkillId;
        const guide = SKILL_GUIDES_DATA[skill];
        const found = guide.entries.some((e) => e.level === reqLevel && e.itemIds?.includes(item.id));
        if (!found) {
          errors.push(`[${skill}] Missing equippable item ${item.id} at level ${reqLevel}`);
        }
      }
    }
    if (item.toolKind === 'axe') {
      const req = item.toolLevelReq ?? 1;
      if (!SKILL_GUIDES_DATA.woodcutting.entries.some((e) => e.level === req && e.itemIds?.includes(item.id))) {
        errors.push(`[woodcutting] Missing axe ${item.id} at level ${req}`);
      }
    }
    if (item.toolKind === 'pickaxe') {
      const req = item.toolLevelReq ?? 1;
      if (!SKILL_GUIDES_DATA.mining.entries.some((e) => e.level === req && e.itemIds?.includes(item.id))) {
        errors.push(`[mining] Missing pickaxe ${item.id} at level ${req}`);
      }
    }
  }

  // Ensure every gathering node, spell, and recipe appears
  for (const node of GATHERING_NODES_DATA) {
    if (!SKILL_GUIDES_DATA[node.skill].entries.some((e) => e.nodeId === node.id && e.level === node.levelReq)) {
      errors.push(`[${node.skill}] Missing node ${node.id} at level ${node.levelReq}`);
    }
  }
  for (const spell of SPELLS_DATA) {
    if (!SKILL_GUIDES_DATA.magic.entries.some((e) => e.spellId === spell.id && e.level === spell.levelReq)) {
      errors.push(`[magic] Missing spell ${spell.id} at level ${spell.levelReq}`);
    }
  }
  for (const r of COOKING_RECIPES_DATA) {
    if (!SKILL_GUIDES_DATA.cooking.entries.some((e) => e.recipeId === r.id && e.level === r.levelReq)) {
      errors.push(`[cooking] Missing recipe ${r.id} at level ${r.levelReq}`);
    }
  }
  for (const r of SMITHING_RECIPES_DATA) {
    if (!SKILL_GUIDES_DATA.smithing.entries.some((e) => e.recipeId === r.id && e.level === r.levelReq)) {
      errors.push(`[smithing] Missing recipe ${r.id} at level ${r.levelReq}`);
    }
  }
  for (const r of CRAFTING_RECIPES_DATA) {
    if (!SKILL_GUIDES_DATA.crafting.entries.some((e) => e.recipeId === r.id && e.level === r.levelReq)) {
      errors.push(`[crafting] Missing recipe ${r.id} at level ${r.levelReq}`);
    }
  }

  return { ok: errors.length === 0, errors };
}
