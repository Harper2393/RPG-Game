import { ENEMIES_DATA } from '../data/enemiesData';
import { QUESTS_DATA } from '../data/questsData';
import { createInitialBountyState } from './bounties';
import { createEmptyEquipment } from './equipment';
import { addItem, createEmptyInventory, logEvent } from './items';
import { CharacterAppearance, GameState, QuestProgressState, WorldEnemyState } from './types';
import { createEmptySkillBoosts, createInitialSkills } from './xp';

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  headgear: 'hair',
  hairStyle: 'swept',
  hairColor: '#6b4423',
  skinColor: '#e2c2a3',
  tunicColor: '#2d5a36',
  capeColor: '#7c1d26',
  gender: 'male'
};

// Default starter spawn: center of the Oakhaven Keep plaza, facing north toward the gate.
export const DEFAULT_PLAYER_X = 0;
export const DEFAULT_PLAYER_Y = 0;
export const DEFAULT_PLAYER_Z = 4.4;
export const DEFAULT_PLAYER_ROT_Y = Math.PI;

export function createInitialWorldEnemies(): Record<string, WorldEnemyState> {
  const map: Record<string, WorldEnemyState> = {};
  for (const enemy of ENEMIES_DATA) {
    map[enemy.id] = {
      enemyId: enemy.id,
      currentHp: enemy.maxHp,
      maxHp: enemy.maxHp,
      inCombat: false
    };
  }
  return map;
}

export function createInitialQuests(): Record<string, QuestProgressState> {
  const quests: Record<string, QuestProgressState> = {};
  for (const quest of QUESTS_DATA) {
    quests[quest.id] = {
      status: 'not_started',
      stepIndex: 0,
      stepKillBaseline: {},
      rewardClaimed: false
    };
  }
  return quests;
}

export function createInitialGameState(playerName = 'Alden'): GameState {
  const skills = createInitialSkills();
  const inventory = createEmptyInventory();
  const equipment = createEmptyEquipment();

  // Starter equipment
  equipment.weapon = { itemId: 'bronze_sword', quantity: 1 };
  equipment.shield = { itemId: 'wooden_shield', quantity: 1 };
  equipment.cape = { itemId: 'travelers_cape', quantity: 1 };
  equipment.ammo = { itemId: 'bronze_arrow', quantity: 25 };

  // Starter supplies for all three pillars
  addItem(inventory, 'coins', 50);
  addItem(inventory, 'bronze_axe', 1);
  addItem(inventory, 'bronze_pickaxe', 1);
  addItem(inventory, 'small_fishing_net', 1);
  addItem(inventory, 'shortbow', 1);
  addItem(inventory, 'apprentice_staff', 1);
  addItem(inventory, 'cooked_shrimp', 4);
  addItem(inventory, 'raw_shrimp', 2);
  addItem(inventory, 'air_rune', 20);
  addItem(inventory, 'mind_rune', 20);

  const state: GameState = {
    playerName,
    appearance: { ...DEFAULT_CHARACTER_APPEARANCE },
    characterCreated: false,
    playerX: DEFAULT_PLAYER_X,
    playerY: DEFAULT_PLAYER_Y,
    playerZ: DEFAULT_PLAYER_Z,
    playerRotY: DEFAULT_PLAYER_ROT_Y,
    location: 'Oakhaven Keep',
    tickCount: 0,
    skills,
    skillBoosts: createEmptySkillBoosts(),
    currentHp: skills.hitpoints.level,
    currentPrayer: 10,
    maxPrayer: 10,
    activePrayers: [],
    prayerDrainAccumulator: 0,
    runEnergy: 100,
    eatCooldownTicks: 0,
    potionCooldownTicks: 0,
    combatStyle: 'accurate',
    selectedSpell: 'wind_strike',
    autoRetaliate: true,
    inventory,
    equipment,
    bank: [],
    groundLoot: [],
    nextLootId: 1,
    activeTask: { kind: 'idle' },
    combat: null,
    worldEnemies: createInitialWorldEnemies(),
    quests: createInitialQuests(),
    bounties: createInitialBountyState(3),
    killCounts: {},
    stats: {
      totalGathered: 0,
      totalCooked: 0,
      totalBurnt: 0,
      totalSmithed: 0,
      totalCrafted: 0,
      totalDeaths: 0,
      totalDamageDealt: 0
    },
    events: [],
    nextEventId: 1
  };

  logEvent(state, 'info', 'Welcome to Eldoria: Keep of Oakhaven.');
  return state;
}
