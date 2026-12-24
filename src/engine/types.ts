export type CombatSkillId =
  | 'attack'
  | 'strength'
  | 'defence'
  | 'hitpoints'
  | 'ranged'
  | 'magic';

export type GatheringSkillId = 'woodcutting' | 'mining' | 'fishing';
export type ArtisanSkillId = 'cooking' | 'smithing';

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
  'smithing'
] as const;

export const COMBAT_SKILLS: readonly CombatSkillId[] = [
  'attack',
  'strength',
  'defence',
  'hitpoints',
  'ranged',
  'magic'
] as const;

export interface SkillState {
  level: number;
  xp: number;
}

export type SkillsMap = Record<SkillId, SkillState>;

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

export type SpellId = 'wind_strike' | 'water_bolt' | 'fire_blast';

export type ItemCategory =
  | 'currency'
  | 'weapon'
  | 'armor'
  | 'ammo'
  | 'tool'
  | 'resource'
  | 'food'
  | 'rune'
  | 'quest'
  | 'misc';

export type ToolKind = 'axe' | 'pickaxe' | 'net' | 'rod' | 'lobster_pot';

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
  toolKind?: ToolKind;
  toolTier?: number;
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
  outOfSupplyWarning?: string;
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
  tier: 'bronze' | 'iron' | 'steel' | 'mithril';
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
  | { kind: 'smithing'; recipeId: string; ticksElapsed: number; ticksRequired: number };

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
}

export interface QuestProgressState {
  status: QuestStatus;
  stepIndex: number;
  stepKillBaseline: Record<string, number>;
  rewardClaimed: boolean;
}

export interface DialogueChoiceEffect {
  startQuestId?: string;
  advanceQuestId?: string;
  completeQuestId?: string;
  deliverItems?: readonly Ingredient[];
}

export interface DialogueCondition {
  questId: string;
  status: QuestStatus;
  stepIndex?: number;
  requiresItems?: readonly Ingredient[];
  requiresKills?: { enemyId: string; count: number };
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
  | 'heal';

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
  totalDeaths: number;
  totalDamageDealt: number;
}

export interface GameState {
  playerName: string;
  location: string;
  tickCount: number;
  skills: SkillsMap;
  currentHp: number;
  eatCooldownTicks: number;
  combatStyle: CombatStyle;
  selectedSpell: SpellId;
  inventory: (InventorySlot | null)[];
  equipment: EquipmentState;
  activeTask: ActiveTask;
  combat: ActiveCombatState | null;
  quests: Record<string, QuestProgressState>;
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
