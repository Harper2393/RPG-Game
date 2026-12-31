export type {
  BountyActiveContract,
  BountyContract
} from '../data/bountyContractsData';
import {
  BountyState,
  generateBountyContracts
} from '../data/bountyContractsData';
import { addItem, canFitItems, getItemDef, logEvent } from './items';
import { GameState, Ingredient } from './types';
import { calculateCombatLevel } from './xp';

export function createInitialBountyState(combatLevel = 3): BountyState {
  return {
    availableContracts: generateBountyContracts(combatLevel, 3),
    activeContract: null,
    completedTotal: 0
  };
}

export function acceptBountyContract(
  state: GameState,
  contractId: string
): { ok: boolean; reason?: string } {
  if (!state.bounties) {
    state.bounties = createInitialBountyState(calculateCombatLevel(state.skills));
  }
  if (state.bounties.activeContract && !state.bounties.activeContract.claimed) {
    return {
      ok: false,
      reason: 'You already have an active bounty contract. Complete or abandon it first.'
    };
  }

  const contract = state.bounties.availableContracts.find((c) => c.id === contractId);
  if (!contract) {
    return { ok: false, reason: 'Contract not found on the Bounty Board.' };
  }

  // Remove contract from available
  state.bounties.availableContracts = state.bounties.availableContracts.filter(
    (c) => c.id !== contractId
  );

  state.bounties.activeContract = {
    contract,
    currentKills: 0,
    completed: false,
    claimed: false
  };

  logEvent(
    state,
    'info',
    `Accepted bounty contract: Hunt ${contract.requiredKills} ${contract.targetName}s at ${contract.location}.`
  );

  return { ok: true };
}

export function abandonBountyContract(
  state: GameState
): { ok: boolean; reason?: string } {
  if (!state.bounties?.activeContract) {
    return { ok: false, reason: 'No active bounty contract to abandon.' };
  }

  const name = state.bounties.activeContract.contract.targetName;
  state.bounties.activeContract = null;
  logEvent(state, 'info', `Abandoned bounty contract for ${name}.`);

  return { ok: true };
}

export function rerollBountyContracts(
  state: GameState
): { ok: boolean } {
  if (!state.bounties) {
    state.bounties = createInitialBountyState(calculateCombatLevel(state.skills));
  }
  const combatLevel = calculateCombatLevel(state.skills);
  state.bounties.availableContracts = generateBountyContracts(combatLevel, 3);
  logEvent(state, 'info', 'The Bounty Board has been refreshed with new contracts.');
  return { ok: true };
}

export function recordBountyKill(state: GameState, enemyId: string): void {
  if (!state.bounties?.activeContract) return;
  const active = state.bounties.activeContract;
  if (active.completed || active.claimed) return;

  if (active.contract.targetEnemyId === enemyId) {
    active.currentKills += 1;
    if (active.currentKills >= active.contract.requiredKills) {
      active.currentKills = active.contract.requiredKills;
      active.completed = true;
      logEvent(
        state,
        'info',
        `Bounty complete! Slain ${active.currentKills}/${active.contract.requiredKills} ${active.contract.targetName}s. Return to the Bounty Board to claim your reward.`
      );
    } else {
      logEvent(
        state,
        'combat',
        `Bounty progress: ${active.currentKills}/${active.contract.requiredKills} ${active.contract.targetName}s slain.`
      );
    }
  }
}

export function claimBountyReward(
  state: GameState
): {
  ok: boolean;
  reason?: string;
  rewardCoins?: number;
  rewardItems?: readonly Ingredient[];
} {
  if (!state.bounties?.activeContract) {
    return { ok: false, reason: 'No active bounty contract.' };
  }
  const active = state.bounties.activeContract;
  if (!active.completed) {
    return { ok: false, reason: 'Contract objectives not yet completed.' };
  }
  if (active.claimed) {
    return { ok: false, reason: 'Reward has already been claimed.' };
  }

  const requiredSlots: { itemId: string; quantity: number }[] = [];
  if (active.contract.rewardCoins > 0) {
    requiredSlots.push({ itemId: 'coins', quantity: active.contract.rewardCoins });
  }
  for (const item of active.contract.rewardItems) {
    requiredSlots.push({ itemId: item.itemId, quantity: item.quantity });
  }

  if (!canFitItems(state.inventory, requiredSlots)) {
    logEvent(state, 'warning', 'Inventory full — cannot claim bounty rewards.');
    return {
      ok: false,
      reason: 'Inventory is full! Free up space before claiming your reward.'
    };
  }

  if (active.contract.rewardCoins > 0) {
    addItem(state.inventory, 'coins', active.contract.rewardCoins);
  }
  for (const item of active.contract.rewardItems) {
    addItem(state.inventory, item.itemId, item.quantity);
  }

  active.claimed = true;
  state.bounties.completedTotal = (state.bounties.completedTotal ?? 0) + 1;

  const itemNames = active.contract.rewardItems.map((it) => {
    const def = getItemDef(it.itemId);
    return `${it.quantity}x ${def?.name ?? it.itemId}`;
  });
  const rewardParts: string[] = [];
  if (active.contract.rewardCoins > 0) rewardParts.push(`${active.contract.rewardCoins} Coins`);
  rewardParts.push(...itemNames);

  logEvent(
    state,
    'info',
    `Claimed bounty reward: ${rewardParts.join(' and ')}!`
  );

  const claimedCoins = active.contract.rewardCoins;
  const claimedItems = [...active.contract.rewardItems];

  // Clear active contract
  state.bounties.activeContract = null;

  // Replenish board if empty
  const combatLevel = calculateCombatLevel(state.skills);
  if (state.bounties.availableContracts.length < 3) {
    state.bounties.availableContracts = generateBountyContracts(combatLevel, 3);
  }

  return {
    ok: true,
    rewardCoins: claimedCoins,
    rewardItems: claimedItems
  };
}
