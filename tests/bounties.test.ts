// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { BOUNTY_TEMPLATES, generateBountyContracts } from '../src/data/bountyContractsData';
import {
  acceptBountyContract,
  abandonBountyContract,
  claimBountyReward,
  createInitialBountyState,
  recordBountyKill,
  rerollBountyContracts
} from '../src/engine/bounties';
import { startCombat, stepCombatTick } from '../src/engine/combat';
import { GameEngine } from '../src/engine/game';
import { countItem } from '../src/engine/items';
import { createMemoryStorage, loadGame, saveGame } from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import { ALL_SKILLS, GameState } from '../src/engine/types';
import { HudController } from '../src/ui/HudController';

describe('Bounty Contracts System (Part A)', () => {
  let state: GameState;
  let engine: GameEngine;

  beforeEach(() => {
    state = createInitialGameState();
    engine = new GameEngine(state);
  });

  describe('Roster Coverage & Level-Scaled Offerings', () => {
    it('covers all 8 target enemy types in bounty templates with valid rewards', () => {
      const targetEnemyIds = new Set(BOUNTY_TEMPLATES.map((t) => t.enemyId));
      const requiredTargets = [
        'chicken',
        'field_rat',
        'goblin',
        'goblin_raider',
        'skeleton_archer',
        'dire_wolf',
        'road_highwayman',
        'coast_smuggler',
        'coastal_crab'
      ];

      for (const requiredId of requiredTargets) {
        expect(targetEnemyIds.has(requiredId)).toBe(true);
      }

      // Check all templates have valid reward coins and reward items
      for (const t of BOUNTY_TEMPLATES) {
        expect(t.baseCoinsPerKill).toBeGreaterThan(0);
        expect(t.minKills).toBeGreaterThan(0);
        expect(t.maxKills).toBeGreaterThanOrEqual(t.minKills);
        expect(Array.isArray(t.possibleRewardItems)).toBe(true);
      }
    });

    it('scales contract offerings by player combat level', () => {
      // Low level player (combat level 3)
      const lowLevelContracts = generateBountyContracts(3, 3);
      expect(lowLevelContracts).toHaveLength(3);
      for (const contract of lowLevelContracts) {
        expect(contract.targetCombatLevel).toBeLessThanOrEqual(15);
      }

      // Higher level player (combat level 35)
      const highLevelContracts = generateBountyContracts(35, 3);
      expect(highLevelContracts).toHaveLength(3);
      const higherTierTargets = highLevelContracts.map((c) => c.targetEnemyId);
      // High level offerings should include challenging enemies
      const hasChallenging = higherTierTargets.some((id) =>
        ['skeleton_archer', 'dire_wolf', 'coast_smuggler', 'goblin_raider'].includes(id)
      );
      expect(hasChallenging).toBe(true);
    });

    it('strictly DOES NOT add a Slayer skill anywhere in the game', () => {
      // Must have exactly 12 skills
      expect(ALL_SKILLS).toHaveLength(12);
      expect(ALL_SKILLS.includes('slayer' as any)).toBe(false);
      expect(ALL_SKILLS.includes('bounty' as any)).toBe(false);

      // Game state skills must not contain slayer
      expect((state.skills as any).slayer).toBeUndefined();
      expect((state.skills as any).bounty).toBeUndefined();

      // No contract templates should give slayer experience
      for (const t of BOUNTY_TEMPLATES) {
        expect((t as any).xpReward).toBeUndefined();
        expect((t as any).slayerXp).toBeUndefined();
      }
    });
  });

  describe('Contract Lifecycle: Accept, Abandon, Reroll', () => {
    it('initializes bounty state with available contracts and no active contract', () => {
      const initial = createInitialBountyState(3);
      expect(initial.availableContracts.length).toBe(3);
      expect(initial.activeContract).toBeNull();
      expect(initial.completedTotal).toBe(0);
    });

    it('accepts an available contract and moves it to activeContract', () => {
      const contract = state.bounties.availableContracts[0];
      const res = acceptBountyContract(state, contract.id);
      expect(res.ok).toBe(true);

      expect(state.bounties.activeContract).not.toBeNull();
      expect(state.bounties.activeContract?.contract.id).toBe(contract.id);
      expect(state.bounties.activeContract?.currentKills).toBe(0);
      expect(state.bounties.activeContract?.completed).toBe(false);

      // Contract removed from available list
      expect(state.bounties.availableContracts.some((c) => c.id === contract.id)).toBe(false);
    });

    it('rejects accepting a second contract while one is active', () => {
      const first = state.bounties.availableContracts[0];
      acceptBountyContract(state, first.id);

      const second = state.bounties.availableContracts[0];
      const res = acceptBountyContract(state, second.id);
      expect(res.ok).toBe(false);
      expect(res.reason).toMatch(/already have an active bounty contract/i);
    });

    it('abandons an active contract cleanly', () => {
      const contract = state.bounties.availableContracts[0];
      acceptBountyContract(state, contract.id);
      expect(state.bounties.activeContract).not.toBeNull();

      const res = abandonBountyContract(state);
      expect(res.ok).toBe(true);
      expect(state.bounties.activeContract).toBeNull();
    });

    it('rerolls available contracts on the board', () => {
      const originalIds = state.bounties.availableContracts.map((c) => c.id);
      const res = rerollBountyContracts(state);
      expect(res.ok).toBe(true);
      expect(state.bounties.availableContracts).toHaveLength(3);
      const newIds = state.bounties.availableContracts.map((c) => c.id);
      expect(newIds.join(',')).not.toBe(originalIds.join(','));
    });
  });

  describe('Automatic Kill Tracking & Combat Integration', () => {
    it('records kill progress for matching target enemy only', () => {
      const contract = {
        id: 'test_chicken_contract',
        targetEnemyId: 'chicken',
        targetName: 'Chicken',
        targetCombatLevel: 1,
        location: 'Oakhaven Farmlands',
        requiredKills: 3,
        rewardCoins: 50,
        rewardItems: []
      };
      state.bounties.activeContract = {
        contract,
        currentKills: 0,
        completed: false,
        claimed: false
      };

      // Kill non-matching enemy (field_rat)
      recordBountyKill(state, 'field_rat');
      expect(state.bounties.activeContract.currentKills).toBe(0);

      // Kill matching enemy (chicken)
      recordBountyKill(state, 'chicken');
      expect(state.bounties.activeContract.currentKills).toBe(1);
      expect(state.bounties.activeContract.completed).toBe(false);

      recordBountyKill(state, 'chicken');
      expect(state.bounties.activeContract.currentKills).toBe(2);
      expect(state.bounties.activeContract.completed).toBe(false);

      // Final kill completes contract
      recordBountyKill(state, 'chicken');
      expect(state.bounties.activeContract.currentKills).toBe(3);
      expect(state.bounties.activeContract.completed).toBe(true);

      // Extra kills do not exceed required
      recordBountyKill(state, 'chicken');
      expect(state.bounties.activeContract.currentKills).toBe(3);
    });

    it('automatically increments active bounty kill progress when enemy dies in combat', () => {
      const contract = {
        id: 'test_chicken_contract_combat',
        targetEnemyId: 'chicken',
        targetName: 'Chicken',
        targetCombatLevel: 1,
        location: 'Oakhaven Farmlands',
        requiredKills: 1,
        rewardCoins: 100,
        rewardItems: []
      };
      state.bounties.activeContract = {
        contract,
        currentKills: 0,
        completed: false,
        claimed: false
      };

      // Start combat against chicken with high player strength so chicken dies quickly
      state.skills.strength.level = 99;
      state.skills.attack.level = 99;
      startCombat(state, 'chicken');
      expect(state.combat).not.toBeNull();

      // Enemy has 3 HP; reduce enemy HP to 1 and player cooldown to 0 so next hit kills it
      state.combat!.enemyHp = 1;
      state.combat!.playerCooldownTicks = 0;

      // Deterministic roll that hits
      const deterministicRng = () => 0.1;
      stepCombatTick(state, deterministicRng);

      // Enemy died: active contract kill should be incremented and completed
      expect(state.bounties.activeContract.currentKills).toBe(1);
      expect(state.bounties.activeContract.completed).toBe(true);

      // Events should mention bounty completion
      const completionMsg = state.events.some((e) => e.message.includes('Bounty complete'));
      expect(completionMsg).toBe(true);
    });
  });

  describe('Reward Claiming & Inventory Space Safety', () => {
    it('refuses to claim if contract objectives are not completed', () => {
      state.bounties.activeContract = {
        contract: {
          id: 'test_contract_incomplete',
          targetEnemyId: 'field_rat',
          targetName: 'Giant Rat',
          targetCombatLevel: 2,
          location: 'Oakhaven Cellars',
          requiredKills: 5,
          rewardCoins: 80,
          rewardItems: [{ itemId: 'cheese', quantity: 2 }]
        },
        currentKills: 2,
        completed: false,
        claimed: false
      };

      const res = claimBountyReward(state);
      expect(res.ok).toBe(false);
      expect(res.reason).toMatch(/not yet completed/i);
    });

    it('claims coins and item rewards successfully when completed', () => {
      const initialCoins = countItem(state.inventory, 'coins');
      state.bounties.activeContract = {
        contract: {
          id: 'test_contract_complete',
          targetEnemyId: 'field_rat',
          targetName: 'Giant Rat',
          targetCombatLevel: 2,
          location: 'Oakhaven Cellars',
          requiredKills: 2,
          rewardCoins: 120,
          rewardItems: [{ itemId: 'iron_dagger', quantity: 1 }]
        },
        currentKills: 2,
        completed: true,
        claimed: false
      };

      const res = claimBountyReward(state);
      expect(res.ok).toBe(true);
      expect(res.rewardCoins).toBe(120);
      expect(countItem(state.inventory, 'coins')).toBe(initialCoins + 120);
      expect(countItem(state.inventory, 'iron_dagger')).toBe(1);

      // Active contract should be cleared and completedTotal incremented
      expect(state.bounties.activeContract).toBeNull();
      expect(state.bounties.completedTotal).toBe(1);
    });

    it('prevents claiming when inventory is full and preserves rewards safely', () => {
      // Fill inventory with coins in slot 0 + 27 non-stackable swords (total 28 full slots)
      state.inventory = [
        { itemId: 'coins', quantity: 50 }
      ];
      for (let i = 1; i < 28; i++) {
        state.inventory.push({
          itemId: 'bronze_sword',
          quantity: 1
        });
      }

      state.bounties.activeContract = {
        contract: {
          id: 'test_full_inv_contract',
          targetEnemyId: 'goblin',
          targetName: 'Goblin',
          targetCombatLevel: 3,
          location: 'Goblin Ambush Camp',
          requiredKills: 5,
          rewardCoins: 200,
          rewardItems: [{ itemId: 'iron_sword', quantity: 1 }]
        },
        currentKills: 5,
        completed: true,
        claimed: false
      };

      // Claiming must fail safely due to full inventory (iron_sword needs a free slot)
      const res = claimBountyReward(state);
      expect(res.ok).toBe(false);
      expect(res.reason).toMatch(/inventory is full/i);
      expect(state.bounties.activeContract).not.toBeNull();
      expect(state.bounties.activeContract?.claimed).toBe(false);

      // Free one slot by making slot 27 null
      state.inventory[27] = null;

      // Claiming now succeeds
      const res2 = claimBountyReward(state);
      expect(res2.ok).toBe(true);
      expect(countItem(state.inventory, 'iron_sword')).toBe(1);
      expect(state.bounties.activeContract).toBeNull();
    });
  });

  describe('Persistence & Backwards Compatibility', () => {
    it('round-trips bounty state through serialization and deserialization', () => {
      state.bounties.activeContract = {
        contract: {
          id: 'test_save_contract',
          targetEnemyId: 'dire_wolf',
          targetName: 'Dire Wolf',
          targetCombatLevel: 18,
          location: 'Whisperwood Deep',
          requiredKills: 4,
          rewardCoins: 450,
          rewardItems: [{ itemId: 'wolf_pelt', quantity: 2 }]
        },
        currentKills: 3,
        completed: false,
        claimed: false
      };
      state.bounties.completedTotal = 7;

      const storage = createMemoryStorage();
      const saveRes = saveGame(state, storage);
      expect(saveRes.ok).toBe(true);

      const loadRes = loadGame(storage);
      expect(loadRes.ok).toBe(true);
      const loaded = loadRes.state;

      expect(loaded.bounties).toBeDefined();
      expect(loaded.bounties.completedTotal).toBe(7);
      expect(loaded.bounties.activeContract).not.toBeNull();
      expect(loaded.bounties.activeContract?.contract.id).toBe('test_save_contract');
      expect(loaded.bounties.activeContract?.currentKills).toBe(3);
      expect(loaded.bounties.activeContract?.completed).toBe(false);
      expect(loaded.bounties.availableContracts.length).toBeGreaterThan(0);
    });

    it('hydrates gracefully when loading a legacy save without bounties data', () => {
      const storage = createMemoryStorage();
      saveGame(state, storage);

      // Strip bounties from storage payload
      const rawPayload = JSON.parse(storage.getItem('eldoria_rpg_save_v1')!);
      delete rawPayload.bounties;
      storage.setItem('eldoria_rpg_save_v1', JSON.stringify(rawPayload));

      const loadRes = loadGame(storage);
      expect(loadRes.ok).toBe(true);
      const loaded = loadRes.state;

      expect(loaded.bounties).toBeDefined();
      expect(loaded.bounties.availableContracts.length).toBe(3);
      expect(loaded.bounties.activeContract).toBeNull();
      expect(loaded.bounties.completedTotal).toBe(0);
    });
  });

  describe('Bounty Board HUD Integration', () => {
    it('switches to Bounty Board subtab in Quests drawer and interacts with contracts', () => {
      const root = document.createElement('div');
      document.body.appendChild(root);
      state.characterCreated = true;
      const storage = createMemoryStorage();
      new HudController({ root, engine, storage });

      // Open Quests tab
      const questTabBtn = root.querySelector('button[data-tab="quests"]') as HTMLButtonElement;
      expect(questTabBtn).not.toBeNull();
      questTabBtn.click();

      // Check subtab switcher buttons exist
      const storySubTabBtn = root.querySelector('button[data-action="quest-subtab-story"]') as HTMLButtonElement;
      const bountySubTabBtn = root.querySelector('button[data-action="quest-subtab-bounties"]') as HTMLButtonElement;
      expect(storySubTabBtn).not.toBeNull();
      expect(bountySubTabBtn).not.toBeNull();

      // Click Bounty Board subtab
      bountySubTabBtn.click();
      expect(root.querySelector('.bounty-board-panel')).not.toBeNull();

      // Accept buttons should be rendered for available contracts
      const acceptBtns = root.querySelectorAll('button[data-action="accept-bounty"]');
      expect(acceptBtns.length).toBe(3);

      // Accept first contract
      (acceptBtns[0] as HTMLButtonElement).click();
      expect(state.bounties.activeContract).not.toBeNull();

      // Now active contract card should be visible
      expect(root.querySelector('.bounty-card.is-active-contract')).not.toBeNull();
      expect(root.querySelector('.bounty-progress-bar')).not.toBeNull();
      expect(root.querySelector('button[data-action="abandon-bounty"]')).not.toBeNull();

      // Complete the contract
      state.bounties.activeContract!.currentKills = state.bounties.activeContract!.contract.requiredKills;
      state.bounties.activeContract!.completed = true;

      // Re-render subtab
      const currentBountySubTabBtn = root.querySelector('button[data-action="quest-subtab-bounties"]') as HTMLButtonElement;
      expect(currentBountySubTabBtn).not.toBeNull();
      currentBountySubTabBtn.click();

      // Claim button should be visible
      const claimBtn = root.querySelector('button[data-action="claim-bounty"]') as HTMLButtonElement;
      expect(claimBtn).not.toBeNull();
      claimBtn.click();

      // Contract claimed: active contract should be cleared
      expect(state.bounties.activeContract).toBeNull();
    });
  });
});
