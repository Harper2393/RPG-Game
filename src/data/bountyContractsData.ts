import { Ingredient } from '../engine/types';

export interface BountyContractTemplate {
  enemyId: string;
  targetName: string;
  minPlayerCombatLevel: number;
  maxPlayerCombatLevel?: number;
  enemyCombatLevel: number;
  location: string;
  minKills: number;
  maxKills: number;
  baseCoinsPerKill: number;
  possibleRewardItems: readonly {
    itemId: string;
    minQuantity: number;
    maxQuantity: number;
  }[];
}

export const BOUNTY_TEMPLATES: readonly BountyContractTemplate[] = [
  // Low tier (Combat Level 1 - 6)
  {
    enemyId: 'chicken',
    targetName: 'Chicken',
    minPlayerCombatLevel: 1,
    maxPlayerCombatLevel: 8,
    enemyCombatLevel: 1,
    location: 'Oakhaven Pasture',
    minKills: 5,
    maxKills: 10,
    baseCoinsPerKill: 8,
    possibleRewardItems: [
      { itemId: 'cooked_shrimp', minQuantity: 3, maxQuantity: 6 },
      { itemId: 'bronze_arrow', minQuantity: 15, maxQuantity: 30 },
      { itemId: 'feather', minQuantity: 20, maxQuantity: 40 }
    ]
  },
  {
    enemyId: 'field_rat',
    targetName: 'Giant Rat',
    minPlayerCombatLevel: 1,
    maxPlayerCombatLevel: 12,
    enemyCombatLevel: 2,
    location: 'Granary Cellar',
    minKills: 5,
    maxKills: 10,
    baseCoinsPerKill: 10,
    possibleRewardItems: [
      { itemId: 'cooked_shrimp', minQuantity: 4, maxQuantity: 8 },
      { itemId: 'bronze_dagger', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'air_rune', minQuantity: 15, maxQuantity: 25 }
    ]
  },
  {
    enemyId: 'coastal_crab',
    targetName: 'Sandclaw Crab',
    minPlayerCombatLevel: 1,
    maxPlayerCombatLevel: 14,
    enemyCombatLevel: 3,
    location: 'Dawnport Sands',
    minKills: 5,
    maxKills: 10,
    baseCoinsPerKill: 12,
    possibleRewardItems: [
      { itemId: 'cooked_shrimp', minQuantity: 5, maxQuantity: 10 },
      { itemId: 'bronze_sword', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'bronze_helm', minQuantity: 1, maxQuantity: 1 }
    ]
  },
  {
    enemyId: 'goblin',
    targetName: 'Goblin',
    minPlayerCombatLevel: 1,
    maxPlayerCombatLevel: 16,
    enemyCombatLevel: 3,
    location: 'Goblin Woods',
    minKills: 6,
    maxKills: 12,
    baseCoinsPerKill: 14,
    possibleRewardItems: [
      { itemId: 'bronze_sword', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'bronze_arrow', minQuantity: 25, maxQuantity: 50 },
      { itemId: 'cooked_shrimp', minQuantity: 6, maxQuantity: 12 }
    ]
  },

  // Mid tier (Combat Level 5 - 20)
  {
    enemyId: 'road_highwayman',
    targetName: 'Road Highwayman',
    minPlayerCombatLevel: 5,
    enemyCombatLevel: 7,
    location: "King's Road",
    minKills: 5,
    maxKills: 12,
    baseCoinsPerKill: 22,
    possibleRewardItems: [
      { itemId: 'cooked_trout', minQuantity: 4, maxQuantity: 8 },
      { itemId: 'iron_sword', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'iron_arrow', minQuantity: 25, maxQuantity: 50 },
      { itemId: 'attack_potion', minQuantity: 1, maxQuantity: 2 }
    ]
  },
  {
    enemyId: 'coast_smuggler',
    targetName: 'Coast Smuggler',
    minPlayerCombatLevel: 6,
    enemyCombatLevel: 9,
    location: "Smuggler's Cove",
    minKills: 5,
    maxKills: 12,
    baseCoinsPerKill: 26,
    possibleRewardItems: [
      { itemId: 'cooked_trout', minQuantity: 5, maxQuantity: 10 },
      { itemId: 'iron_scimitar', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'strength_potion', minQuantity: 1, maxQuantity: 2 }
    ]
  },
  {
    enemyId: 'goblin_raider',
    targetName: 'Goblin Raider',
    minPlayerCombatLevel: 8,
    enemyCombatLevel: 11,
    location: 'Goblin Stronghold',
    minKills: 6,
    maxKills: 14,
    baseCoinsPerKill: 30,
    possibleRewardItems: [
      { itemId: 'cooked_trout', minQuantity: 6, maxQuantity: 12 },
      { itemId: 'iron_platebody', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'iron_arrow', minQuantity: 40, maxQuantity: 80 }
    ]
  },

  // High tier (Combat Level 12+)
  {
    enemyId: 'dire_wolf',
    targetName: 'Dire Wolf',
    minPlayerCombatLevel: 12,
    enemyCombatLevel: 18,
    location: 'Whispering Pines',
    minKills: 6,
    maxKills: 15,
    baseCoinsPerKill: 40,
    possibleRewardItems: [
      { itemId: 'cooked_salmon', minQuantity: 6, maxQuantity: 12 },
      { itemId: 'steel_sword', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'defence_potion', minQuantity: 1, maxQuantity: 2 }
    ]
  },
  {
    enemyId: 'skeleton_archer',
    targetName: 'Skeleton Archer',
    minPlayerCombatLevel: 14,
    enemyCombatLevel: 22,
    location: 'Old Crypt',
    minKills: 6,
    maxKills: 15,
    baseCoinsPerKill: 48,
    possibleRewardItems: [
      { itemId: 'cooked_salmon', minQuantity: 8, maxQuantity: 15 },
      { itemId: 'steel_helm', minQuantity: 1, maxQuantity: 1 },
      { itemId: 'iron_arrow', minQuantity: 50, maxQuantity: 100 }
    ]
  }
];

export interface BountyContract {
  id: string;
  targetEnemyId: string;
  targetName: string;
  targetCombatLevel: number;
  location: string;
  requiredKills: number;
  rewardCoins: number;
  rewardItems: readonly Ingredient[];
}

export interface BountyActiveContract {
  contract: BountyContract;
  currentKills: number;
  completed: boolean;
  claimed: boolean;
}

export interface BountyState {
  availableContracts: BountyContract[];
  activeContract: BountyActiveContract | null;
  completedTotal: number;
}

/**
 * Generates level-scaled bounty contracts for a given player combat level.
 */
export function generateBountyContracts(
  playerCombatLevel: number,
  count = 3,
  randomFn = Math.random
): BountyContract[] {
  // Find templates suitable for the player's level
  let eligible = BOUNTY_TEMPLATES.filter((t) => {
    if (playerCombatLevel < t.minPlayerCombatLevel) return false;
    if (t.maxPlayerCombatLevel && playerCombatLevel > t.maxPlayerCombatLevel + 8) return false;
    return true;
  });

  if (eligible.length === 0) {
    eligible = [...BOUNTY_TEMPLATES];
  }

  // Shuffle or pick distinct templates
  const shuffled = [...eligible].sort(() => randomFn() - 0.5);
  const selectedTemplates = shuffled.slice(0, Math.min(count, shuffled.length));

  return selectedTemplates.map((template, idx) => {
    const killSpread = template.maxKills - template.minKills;
    const requiredKills =
      template.minKills + Math.floor(randomFn() * (killSpread + 1));
    const rewardCoins =
      requiredKills * template.baseCoinsPerKill + Math.floor(randomFn() * 10);

    const rewardItems: Ingredient[] = [];
    if (template.possibleRewardItems.length > 0) {
      const itemChoice =
        template.possibleRewardItems[
          Math.floor(randomFn() * template.possibleRewardItems.length)
        ];
      const qtySpread = itemChoice.maxQuantity - itemChoice.minQuantity;
      const quantity =
        itemChoice.minQuantity + Math.floor(randomFn() * (qtySpread + 1));
      rewardItems.push({ itemId: itemChoice.itemId, quantity });
    }

    return {
      id: `bounty_${template.enemyId}_${Date.now()}_${idx}_${Math.floor(randomFn() * 1000)}`,
      targetEnemyId: template.enemyId,
      targetName: template.targetName,
      targetCombatLevel: template.enemyCombatLevel,
      location: template.location,
      requiredKills,
      rewardCoins,
      rewardItems
    };
  });
}
