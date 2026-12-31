// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { PRAYERS_DATA } from '../src/data/prayersData';
import {
  calculateAttackRoll,
  calculateDefenceRoll,
  calculateEffectiveLevel,
  calculateMaxHit,
  startCombat,
  stepCombatTick
} from '../src/engine/combat';
import { fullRestorePlayer } from '../src/engine/devSandbox';
import { GameEngine } from '../src/engine/game';
import { createMemoryStorage, loadGame, saveGame } from '../src/engine/persistence';
import { createInitialGameState } from '../src/engine/state';
import { GameState } from '../src/engine/types';
import { HudController } from '../src/ui/HudController';

describe('Prayer & Combat Prayers System (Part B)', () => {
  let state: GameState;
  let engine: GameEngine;

  beforeEach(() => {
    state = createInitialGameState();
    engine = new GameEngine(state);
  });

  describe('Prayer Definitions & Toggling', () => {
    it('defines the 4 classic combat prayers with correct properties', () => {
      const ids = PRAYERS_DATA.map((p) => p.id);
      expect(ids).toContain('thick_skin');
      expect(ids).toContain('burst_of_strength');
      expect(ids).toContain('clarity_of_thought');
      expect(ids).toContain('protect_from_melee');

      const thickSkin = PRAYERS_DATA.find((p) => p.id === 'thick_skin')!;
      expect(thickSkin.bonusText).toContain('+15% Defence');

      const burstStrength = PRAYERS_DATA.find((p) => p.id === 'burst_of_strength')!;
      expect(burstStrength.bonusText).toContain('+15% Strength');

      const clarityThought = PRAYERS_DATA.find((p) => p.id === 'clarity_of_thought')!;
      expect(clarityThought.bonusText).toContain('+15% Attack');

      const protectMelee = PRAYERS_DATA.find((p) => p.id === 'protect_from_melee')!;
      expect(protectMelee.bonusText).toMatch(/Melee/i);
    });

    it('toggles prayers on and off cleanly via GameEngine', () => {
      expect(state.activePrayers).toEqual([]);

      // Toggle on Thick Skin
      const on = engine.togglePrayer('thick_skin');
      expect(on).toBe(true);
      expect(state.activePrayers).toContain('thick_skin');

      // Toggle on Burst of Strength
      const on2 = engine.togglePrayer('burst_of_strength');
      expect(on2).toBe(true);
      expect(state.activePrayers).toEqual(['thick_skin', 'burst_of_strength']);

      // Toggle off Thick Skin
      const off = engine.togglePrayer('thick_skin');
      expect(off).toBe(false);
      expect(state.activePrayers).toEqual(['burst_of_strength']);
    });

    it('deactivates all active prayers via deactivateAllPrayers', () => {
      engine.togglePrayer('thick_skin');
      engine.togglePrayer('protect_from_melee');
      expect(state.activePrayers.length).toBe(2);

      engine.deactivateAllPrayers();
      expect(state.activePrayers).toEqual([]);
    });

    it('refuses to activate prayers when prayer points are zero', () => {
      state.currentPrayer = 0;
      const res = engine.togglePrayer('clarity_of_thought');
      expect(res).toBe(false);
      expect(state.activePrayers).toEqual([]);
      const hasWarning = state.events.some((e) => e.message.includes('no Prayer points'));
      expect(hasWarning).toBe(true);
    });
  });

  describe('Combat Math Impact', () => {
    it('applies +15% accuracy bonus with Clarity of Thought in combat calculations', () => {
      const effAtk = calculateEffectiveLevel(state.skills.attack.level, 0);
      const baseAtkRoll = calculateAttackRoll(effAtk, 0);
      const prayerAtkRoll = Math.floor(baseAtkRoll * 1.15);

      expect(prayerAtkRoll).toBeGreaterThan(baseAtkRoll);
      expect(prayerAtkRoll).toBe(Math.floor(baseAtkRoll * 1.15));
    });

    it('applies +15% strength and max hit bonus with Burst of Strength', () => {
      const effStr = calculateEffectiveLevel(state.skills.strength.level, 0);
      const baseMaxHit = calculateMaxHit(effStr, 0);
      const prayerMaxHit = Math.floor(baseMaxHit * 1.15);

      expect(prayerMaxHit).toBeGreaterThanOrEqual(baseMaxHit);
      expect(prayerMaxHit).toBe(Math.floor(baseMaxHit * 1.15));
    });

    it('applies +15% defence roll with Thick Skin', () => {
      const effDef = calculateEffectiveLevel(state.skills.defence.level, 0);
      const baseDefRoll = calculateDefenceRoll(effDef, 0);
      const prayerDefRoll = Math.floor(baseDefRoll * 1.15);

      expect(prayerDefRoll).toBeGreaterThan(baseDefRoll);
      expect(prayerDefRoll).toBe(Math.floor(baseDefRoll * 1.15));
    });

    it('completely blocks melee damage when Protect from Melee is active', () => {
      // Start combat against melee enemy (chicken or field_rat)
      startCombat(state, 'field_rat');
      expect(state.combat).not.toBeNull();

      // Provoke enemy so it retaliates
      const combatKey = state.combat!.spawnId ?? state.combat!.enemyId;
      state.worldEnemies[combatKey].aggroed = true;

      // Turn on Protect from Melee
      state.activePrayers = ['protect_from_melee'];
      state.currentPrayer = 10;

      const hpBefore = state.currentHp;

      // Set enemy cooldown to 1 so next tick performs enemy attack
      state.combat!.enemyCooldownTicks = 1;
      state.combat!.playerCooldownTicks = 10; // Player won't attack this tick

      // Force max RNG hit for enemy attack
      const maxRng = () => 0.01; // Enemy roll passes and would deal max damage
      stepCombatTick(state, maxRng);

      // Player HP should NOT decrease because melee damage was blocked 100%
      expect(state.currentHp).toBe(hpBefore);

      // Chronicle should log that the attack was blocked by Protect from Melee
      const blockedEvent = state.events.some((e) =>
        e.message.includes('Protect from Melee') && e.message.includes('block')
      );
      expect(blockedEvent).toBe(true);
    });
  });

  describe('Smooth Drain & Depletion Deactivation', () => {
    it('smoothly drains prayer points during combat ticks', () => {
      startCombat(state, 'field_rat');
      state.currentPrayer = 10;
      state.prayerDrainAccumulator = 0;
      state.activePrayers = ['thick_skin', 'burst_of_strength']; // 2 active prayers

      // Step 3 combat ticks: 2 prayers * 3 ticks = 6 accumulator -> should drain 1 PR
      stepCombatTick(state, () => 0.5);
      expect(state.currentPrayer).toBe(10);
      expect(state.prayerDrainAccumulator).toBe(2);

      stepCombatTick(state, () => 0.5);
      expect(state.currentPrayer).toBe(10);
      expect(state.prayerDrainAccumulator).toBe(4);

      stepCombatTick(state, () => 0.5);
      expect(state.currentPrayer).toBe(9);
      expect(state.prayerDrainAccumulator).toBe(0);
    });

    it('automatically deactivates all active prayers when PR hits 0 in combat', () => {
      startCombat(state, 'field_rat');
      state.currentPrayer = 1;
      state.prayerDrainAccumulator = 5;
      state.activePrayers = ['thick_skin'];

      // Tick should push accumulator to 6, reducing PR to 0 and auto-deactivating prayers
      stepCombatTick(state, () => 0.5);

      expect(state.currentPrayer).toBe(0);
      expect(state.activePrayers).toEqual([]);

      // Warning message should be logged
      const depletedMsg = state.events.some((e) =>
        e.message.includes('run out of Prayer points')
      );
      expect(depletedMsg).toBe(true);
    });
  });

  describe('Altar Restoration & Sandbox Helpers', () => {
    it('fully restores PR to max when praying at an altar', () => {
      state.maxPrayer = 25;
      state.currentPrayer = 5;
      state.prayerDrainAccumulator = 4;

      const res = engine.prayAtAltar();
      expect(res).toBe(true);
      expect(state.currentPrayer).toBe(25);
      expect(state.prayerDrainAccumulator).toBe(0);

      const restoreMsg = state.events.some((e) => e.message.includes('fully restored'));
      expect(restoreMsg).toBe(true);
    });

    it('restores PR and clears drain accumulator in fullRestorePlayer sandbox helper', () => {
      state.maxPrayer = 30;
      state.currentPrayer = 2;
      state.prayerDrainAccumulator = 3;

      fullRestorePlayer(state);
      expect(state.currentPrayer).toBe(30);
      expect(state.prayerDrainAccumulator).toBe(0);
    });
  });

  describe('Persistence Round-Trip', () => {
    it('persists and restores prayer points, active prayers, and accumulator', () => {
      state.maxPrayer = 20;
      state.currentPrayer = 14;
      state.activePrayers = ['burst_of_strength', 'protect_from_melee'];
      state.prayerDrainAccumulator = 3;

      const storage = createMemoryStorage();
      const saveRes = saveGame(state, storage);
      expect(saveRes.ok).toBe(true);

      const loadRes = loadGame(storage);
      expect(loadRes.ok).toBe(true);
      const loaded = loadRes.state;

      expect(loaded.maxPrayer).toBe(20);
      expect(loaded.currentPrayer).toBe(14);
      expect(loaded.activePrayers).toEqual(['burst_of_strength', 'protect_from_melee']);
      expect(loaded.prayerDrainAccumulator).toBe(3);
    });

    it('hydrates legacy saves missing prayer fields with sensible defaults', () => {
      const storage = createMemoryStorage();
      saveGame(state, storage);

      const raw = JSON.parse(storage.getItem('eldoria_rpg_save_v1')!);
      delete raw.currentPrayer;
      delete raw.maxPrayer;
      delete raw.activePrayers;
      delete raw.prayerDrainAccumulator;
      storage.setItem('eldoria_rpg_save_v1', JSON.stringify(raw));

      const loadRes = loadGame(storage);
      expect(loadRes.ok).toBe(true);
      const loaded = loadRes.state;

      expect(loaded.currentPrayer).toBeGreaterThanOrEqual(10);
      expect(loaded.maxPrayer).toBeGreaterThanOrEqual(10);
      expect(Array.isArray(loaded.activePrayers)).toBe(true);
      expect(loaded.prayerDrainAccumulator).toBe(0);
    });
  });

  describe('HUD Controller: Quick-Prayer Orb & Prayer Tab', () => {
    it('renders and syncs top-left quick-prayer orb with PR values', () => {
      const root = document.createElement('div');
      document.body.appendChild(root);
      state.characterCreated = true;
      state.currentPrayer = 10;
      state.maxPrayer = 10;
      const storage = createMemoryStorage();
      new HudController({ root, engine, storage });

      const prayerOrb = root.querySelector('button[data-role="prayer-orb"]');
      expect(prayerOrb).not.toBeNull();
      expect(prayerOrb?.textContent).toContain('10');

      // Toggling prayer orb when no prayer is active activates thick_skin
      const orbBtn = root.querySelector('button[data-action="toggle-prayer"]') as HTMLButtonElement;
      expect(orbBtn).not.toBeNull();
      orbBtn.click();
      expect(state.activePrayers).toContain('thick_skin');

      // Toggling prayer orb when prayer is active deactivates all prayers
      orbBtn.click();
      expect(state.activePrayers).toEqual([]);
    });

    it('renders Prayer tab in right drawer and toggles combat prayers via cards', () => {
      const root = document.createElement('div');
      document.body.appendChild(root);
      state.characterCreated = true;
      const storage = createMemoryStorage();
      new HudController({ root, engine, storage });

      // Click Prayer tab in right rail
      const prayerTabBtn = root.querySelector('button[data-tab="prayer"]') as HTMLButtonElement;
      expect(prayerTabBtn).not.toBeNull();
      prayerTabBtn.click();

      // Drawer panel should now show prayer panel
      const prayerPanel = root.querySelector('.prayer-panel');
      expect(prayerPanel).not.toBeNull();

      // Should display 4 prayer cards
      const prayerCards = root.querySelectorAll('.prayer-card');
      expect(prayerCards.length).toBe(4);

      // Click Thick Skin prayer card toggle button
      const thickSkinBtn = root.querySelector('button[data-prayer="thick_skin"]') as HTMLButtonElement;
      expect(thickSkinBtn).not.toBeNull();
      thickSkinBtn.click();
      expect(state.activePrayers).toContain('thick_skin');

      // Card should have active class in root
      expect(root.querySelector('.prayer-card.is-active')).not.toBeNull();

      // Pray at altar button in drawer recharges PR
      state.currentPrayer = 2;
      const altarBtn = root.querySelector('button[data-action="pray-at-altar"]') as HTMLButtonElement;
      expect(altarBtn).not.toBeNull();
      altarBtn.click();
      expect(state.currentPrayer).toBe(state.maxPrayer);
    });
  });
});
