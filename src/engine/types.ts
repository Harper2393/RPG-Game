import type { BountyContract, BountyActiveContract, BountyState } from '../data/bountyContractsData';
import type { PrayerId } from '../data/prayersData';

export type { BountyContract, BountyActiveContract, BountyState };
export type { PrayerId };

export type CombatSkillId =
  | 'attack'
  | 'strength'
  | 'defence'
  | 'hitpoints'
  | 'ranged'
  | 'magic';

export type BoostableSkillId = 'attack' | 'strength' | 'defence' | 'ranged' | 'magic';

export type GatheringSkillId = 'woodcutting' | 'mining' | 'fishing';
export type ArtisanSkillId = 'cooking' | 'smithing' | 'crafting';

export type SkillId = CombatSkillId | GatheringSkillId | ArtisanSkillId;

export const ALL_SKILLS: readonly SkillId[] = [
  'attack',
  'strength',
  'defence',
  'hitpoints',
  'ranged',
  'magic',
  'woodcutting',
  'mining',
  'fishing',
  'cooking',
  'smithing',
  'crafting'
] as const;

export const COMBAT_SKILLS: readonly CombatSkillId[] = [
  'attack',
  'strength',
  'defence',
  'hitpoints',
  'ranged',
  'magic'
] as const;

export const BOOSTABLE_SKILLS: readonly BoostableSkillId[] = [
  'attack',
  'strength',
  'defence',
  'ranged',
  'magic'
] as const;

export interface SkillState {
  level: number;
  xp: number;
}

export type SkillsMap = Record<SkillId, SkillState>;
export type SkillBoostsMap = Record<BoostableSkillId, number>;

export type EquipmentSlot =
  | 'head'
  | 'cape'
  | 'body'
  | 'legs'
  | 'weapon'
  | 'shield'
  | 'ammo'
  | 'ring';

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = [
  'head',
  'cape',
  'body',
  'legs',
  'weapon',
  'shield',
  'ammo',
  'ring'
] as const;

export interface EquipmentBonuses {
  meleeAttack: number;
  meleeStrength: number;
  rangedAttack: number;
  rangedStrength: number;
  magicAttack: number;
  magicStrength: number;
  meleeDefence: number;
  rangedDefence: number;
  magicDefence: number;
}

export type CombatStyle =
  | 'accurate'
  | 'aggressive'
  | 'defensive'
  | 'controlled'
  | 'ranged_accurate'
  | 'longrange'
  | 'magic_autocast';

export type AttackCategory = 'melee' | 'ranged' | 'magic';

export type SpellId =
  | 'wind_strike'
  | 'water_bolt'
  | 'fire_blast'
  | 'earth_wave'
  | 'eldorian_surge';

export type ItemCategory =
  | 'currency'
  | 'weapon'
  | 'armor'
  | 'ammo'
  | 'tool'
  | 'resource'
  | 'food'
  | 'potion'
  | 'rune'
  | 'quest'
  | 'misc';

export type ToolKind = 'axe' | 'pickaxe' | 'net' | 'rod' | 'lobster_pot' | 'chisel' | 'needle';

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  stackable: boolean;
  value: number;
  slot?: EquipmentSlot;
  twoHanded?: boolean;
  attackCategory?: AttackCategory;
  attackSpeedTicks?: number;
  requirements?: Partial<Record<SkillId, number>>;
  bonuses?: Partial<EquipmentBonuses>;
  healAmount?: number;
  edible?: boolean;
  drinkable?: boolean;
  potionBoosts?: Partial<Record<BoostableSkillId, number>>;
  toolKind?: ToolKind;
  toolTier?: number;
  toolLevelReq?: number;
  allowedAmmoIds?: readonly string[];
  ammoTier?: number;
}

export interface InventorySlot {
  itemId: string;
  quantity: number;
}

export type EquipmentState = Record<EquipmentSlot, InventorySlot | null>;

export interface LootDrop {
  itemId: string;
  minQty: number;
  maxQty: number;
  chance: number;
}

export interface GroundLootItem {
  id: number;
  itemId: string;
  quantity: number;
  enemyId?: string;
  spawnedAtTick: number;
  /** World X where the loot dropped (the enemy's death position), when known. */
  x?: number;
  /** World Z where the loot dropped (the enemy's death position), when known. */
  z?: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  combatLevel: number;
  maxHp: number;
  attackSpeedTicks: number;
  attackCategory: AttackCategory;
  stats: {
    attack: number;
    strength: number;
    defence: number;
    ranged: number;
    magic: number;
  };
  bonuses: {
    attackBonus: number;
    strengthBonus: number;
    meleeDefence: number;
    rangedDefence: number;
    magicDefence: number;
  };
  loot: readonly LootDrop[];
  xpBonusMultiplier?: number;
  aggressive?: boolean;
  aggroRadius?: number;
  location: string;
  color: string;
}

export interface ActiveCombatState {
  enemyId: string;
  enemyHp: number;
  enemyMaxHp: number;
  playerCooldownTicks: number;
  enemyCooldownTicks: number;
  respawnDelayTicks: number;
  spawnId?: string;
}

export type GatheringSkillNodeKind = 'woodcutting' | 'mining' | 'fishing';

export interface GatheringNodeDef {
  id: string;
  skill: GatheringSkillNodeKind;
  name: string;
  levelReq: number;
  xp: number;
  itemId: string;
  requiredTool: ToolKind;
  baseTicks: number;
  successChanceBase: number;
  location: string;
}

export interface CookingRecipeDef {
  id: string;
  name: string;
  rawItemId: string;
  cookedItemId: string;
  burntItemId: string;
  levelReq: number;
  stopBurnLevel: number;
  baseBurnChance: number;
  xp: number;
  ticks: number;
}

export interface Ingredient {
  itemId: string;
  quantity: number;
}

export interface SmithingRecipeDef {
  id: string;
  name: string;
  kind: 'smelt' | 'forge';
  levelReq: number;
  xp: number;
  ticks: number;
  ingredients: readonly Ingredient[];
  outputItemId: string;
  outputQuantity: number;
  tier: 'bronze' | 'iron' | 'silver' | 'steel' | 'mithril' | 'gold' | 'adamant' | 'rune';
}

export interface CraftingRecipeDef {
  id: string;
  name: string;
  category: 'leather' | 'gem' | 'jewelry' | 'fletching' | 'magic';
  levelReq: number;
  xp: number;
  ticks: number;
  requiredTool?: ToolKind;
  ingredients: readonly Ingredient[];
  outputItemId: string;
  outputQuantity: number;
}

export interface ShopStockEntry {
  itemId: string;
}

export interface ShopDef {
  id: string;
  name: string;
  ownerName: string;
  description: string;
  location: string;
  buyMultiplier: number;
  sellMultiplier: number;
  stock: readonly ShopStockEntry[];
}

export interface SpellDef {
  id: SpellId;
  name: string;
  levelReq: number;
  baseCastXp: number;
  maxHit: number;
  runes: readonly Ingredient[];
  attackSpeedTicks: number;
}

export type ActiveTask =
  | { kind: 'idle' }
  | { kind: 'combat'; enemyId: string; ticksElapsed: number; ticksRequired: number }
  | { kind: 'gathering'; nodeId: string; ticksElapsed: number; ticksRequired: number }
  | { kind: 'cooking'; recipeId: string; ticksElapsed: number; ticksRequired: number }
  | { kind: 'smithing'; recipeId: string; ticksElapsed: number; ticksRequired: number }
  | { kind: 'crafting'; recipeId: string; ticksElapsed: number; ticksRequired: number };

export type QuestStatus = 'not_started' | 'in_progress' | 'completed';

export type QuestObjectiveDef =
  | { kind: 'talk'; npcId: string; label: string }
  | { kind: 'items'; items: readonly Ingredient[]; consumeOnComplete?: boolean; label: string }
  | { kind: 'kill'; enemyId: string; count: number; label: string }
  | { kind: 'skill'; skill: SkillId; level: number; label: string };

export interface QuestStepDef {
  stepIndex: number;
  title: string;
  description: string;
  objectives: readonly QuestObjectiveDef[];
  completeOnNpcId?: string;
}

export interface QuestRewardDef {
  coins: number;
  xp: Partial<Record<SkillId, number>>;
  items: readonly Ingredient[];
}

export interface QuestDef {
  id: string;
  title: string;
  summary: string;
  giverNpcId: string;
  steps: readonly QuestStepDef[];
  rewards: QuestRewardDef;
  branchRewards?: Record<string, QuestRewardDef>;
}

export interface QuestProgressState {
  status: QuestStatus;
  stepIndex: number;
  stepKillBaseline: Record<string, number>;
  rewardClaimed: boolean;
  branch?: string;
}

export interface DialogueChoiceEffect {
  startQuestId?: string;
  advanceQuestId?: string;
  completeQuestId?: string;
  deliverItems?: readonly Ingredient[];
  setQuestBranch?: { questId: string; branch: string };
}

export interface DialogueCondition {
  questId: string;
  status: QuestStatus;
  stepIndex?: number;
  requiresItems?: readonly Ingredient[];
  requiresKills?: { enemyId: string; count: number };
  requiresBranch?: string;
  requiresSkill?: { skill: SkillId; level: number };
}

export interface DialogueChoiceDef {
  id: string;
  label: string;
  nextNodeId?: string;
  condition?: DialogueCondition;
  effect?: DialogueChoiceEffect;
  close?: boolean;
}

export interface DialogueNodeDef {
  id: string;
  speaker: string;
  text: string;
  choices: readonly DialogueChoiceDef[];
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  location: string;
  description: string;
  initialNodeId: string;
  nodes: Record<string, DialogueNodeDef>;
}

export type GameEventKind =
  | 'info'
  | 'combat'
  | 'loot'
  | 'skill'
  | 'quest'
  | 'warning'
  | 'heal'
  | 'shop'
  | 'bank';

export interface GameEvent {
  id: number;
  tick: number;
  kind: GameEventKind;
  message: string;
}

export interface GameStats {
  totalGathered: number;
  totalCooked: number;
  totalBurnt: number;
  totalSmithed: number;
  totalCrafted: number;
  totalDeaths: number;
  totalDamageDealt: number;
}

export type HeadgearStyle = 'hood' | 'helm' | 'hair';
export type HairStyle =
  | 'swept'
  | 'shaggy'
  | 'side_part'
  | 'short'
  | 'long'
  | 'ponytail'
  | 'twin_braids'
  | 'top_knot'
  | 'wavy_curls';
export type Gender = 'male' | 'female';

export interface CharacterAppearance {
  headgear: HeadgearStyle;
  hairStyle: HairStyle;
  hairColor: string;
  tunicColor: string;
  capeColor: string;
  skinColor: string;
  gender: Gender;
}

export interface WorldEnemyState {
  enemyId: string;
  currentHp: number;
  maxHp: number;
  inCombat?: boolean;
  aggroed?: boolean;
  inAttackRange?: boolean;
  attackCooldownTicks?: number;
}

export interface GameState {
  playerName: string;
  appearance: CharacterAppearance;
  characterCreated: boolean;
  // Persisted world position (x, y, z) and facing rotation (radians, y-axis).
  playerX: number;
  playerY: number;
  playerZ: number;
  playerRotY: number;
  location: string;
  tickCount: number;
  skills: SkillsMap;
  skillBoosts: SkillBoostsMap;
  currentHp: number;
  currentPrayer: number;
  maxPrayer: number;
  activePrayers: PrayerId[];
  prayerDrainAccumulator: number;
  runEnergy: number;
  eatCooldownTicks: number;
  potionCooldownTicks: number;
  combatStyle: CombatStyle;
  selectedSpell: SpellId;
  autoRetaliate: boolean;
  inventory: (InventorySlot | null)[];
  equipment: EquipmentState;
  bank: InventorySlot[];
  groundLoot: GroundLootItem[];
  nextLootId: number;
  activeTask: ActiveTask;
  combat: ActiveCombatState | null;
  worldEnemies: Record<string, WorldEnemyState>;
  quests: Record<string, QuestProgressState>;
  bounties: BountyState;
  killCounts: Record<string, number>;
  stats: GameStats;
  events: GameEvent[];
  nextEventId: number;
}

export type RngFn = () => number;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
