// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getEnemyDef } from '../src/data/enemiesData';
import {
  dropEnemyAggro,
  setAutoRetaliate,
  setEnemyPursuitState,
  startCombat,
  stopActiveTask
} from '../src/engine/combat';
import { GameEngine } from '../src/engine/game';
import { createInitialGameState } from '../src/engine/state';
import {
  SceneShell,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  getTerrainHeight,
  isOnCoastalDock
} from '../src/renderer/SceneShell';

describe('Bugfix & Map Expansion Regression Tests', () => {
  describe('1. Persistent Enemy HP across disengage, task-switch, and 10-tile leash', () => {
    it('does NOT reset enemy HP on stopActiveTask, startGathering, or dropEnemyAggro, and regens +1 HP / 6 ticks only after aggro drops', () => {
      const engine = new GameEngine(createInitialGameState(), () => 0.01);
      const ratDef = getEnemyDef('field_rat')!;

      // Engage rat_1 and damage it
      engine.startCombat('field_rat', 'rat_1');
      engine.state.combat!.enemyHp = ratDef.maxHp - 4;
      // Under delayed-aggro semantics the enemy is provoked only once the
      // player's first attack roll lands. Simulate that provocation so that
      // fleeing mid-engagement keeps its aggro (keepAggro preserves existing
      // aggro but never creates it from an unprovoked state).
      engine.state.worldEnemies['rat_1'].aggroed = true;
      engine.state.worldEnemies['rat_1'].inCombat = true;

      // 1) Flee / stopActiveTask
      engine.stopTask();
      expect(engine.state.combat).toBeNull();
      expect(engine.state.activeTask.kind).toBe('idle');
      expect(engine.state.worldEnemies['rat_1'].currentHp).toBe(ratDef.maxHp - 4);
      expect(engine.state.worldEnemies['rat_1'].aggroed).toBe(true);
      expect(engine.state.worldEnemies['rat_1'].inCombat).toBe(true);

      // While still aggroed, 6 ticks must NOT regenerate HP
      for (let i = 0; i < 6; i++) {
        engine.tick();
      }
      expect(engine.state.worldEnemies['rat_1'].currentHp).toBe(ratDef.maxHp - 4);

      // 2) Re-engage & switch task to gathering (normal_tree)
      engine.startCombat('field_rat', 'rat_1');
      expect(engine.state.combat!.enemyHp).toBe(ratDef.maxHp - 4);
      engine.state.combat!.enemyHp = 2;
      engine.startGathering('normal_tree');
      expect(engine.state.combat).toBeNull();
      expect(engine.state.worldEnemies['rat_1'].currentHp).toBe(2);

      // 3) 10-tile leash drop clears aggro/inCombat WITHOUT resetting HP
      engine.dropEnemyAggro('rat_1');
      expect(engine.state.worldEnemies['rat_1'].aggroed).toBe(false);
      expect(engine.state.worldEnemies['rat_1'].inCombat).toBe(false);
      expect(engine.state.worldEnemies['rat_1'].currentHp).toBe(2);

      // Now out of combat: wait until next tickCount % 6 === 0 boundary + 6 ticks -> +1 HP
      const startHp = engine.state.worldEnemies['rat_1'].currentHp;
      const ticksToBoundary = (6 - (engine.state.tickCount % 6)) % 6;
      const waitTicks = ticksToBoundary === 0 ? 6 : ticksToBoundary;
      for (let i = 0; i < waitTicks; i++) {
        engine.tick();
      }
      expect(engine.state.worldEnemies['rat_1'].currentHp).toBe(startHp + 1);
    });
  });

  describe('2. Chasing enemies keep swinging independently while player flees', () => {
    it('deals damage and emits combat events while activeTask is idle, then stops once leashed', () => {
      const state = createInitialGameState();
      // Deterministic rng = 0.01 ensures hits land
      const engine = new GameEngine(state, () => 0.01);
      // Auto-Retaliate is off here so this test isolates the
      // "chasing enemy swings while the player flees" behavior; auto-re-engage
      // is covered by tests/combat.test.ts.
      setAutoRetaliate(engine.state, false);
      const startHp = engine.state.currentHp;
      const startEvents = engine.state.events.length;

      startCombat(engine.state, 'goblin_raider', 'goblin_1');
      setEnemyPursuitState(engine.state, 'goblin_1', 'goblin_raider', true, true);
      stopActiveTask(engine.state);
      expect(engine.state.activeTask.kind).toBe('idle');
      expect(engine.state.combat).toBeNull();

      // Advance enough ticks for chasing goblin to swing
      for (let i = 0; i < 6; i++) {
        engine.tick();
      }

      const newEvents = engine.state.events.slice(startEvents);
      const hitOrMiss = newEvents.some(
        (e) => e.kind === 'combat' && (e.message.includes('hits you') || e.message.includes('misses you'))
      );
      expect(hitOrMiss).toBe(true);
      expect(engine.state.currentHp).toBeLessThanOrEqual(startHp);

      // Leash drops aggro -> no more combat attacks after further ticks
      dropEnemyAggro(engine.state, 'goblin_1');
      const countAfterLeash = engine.state.events.length;
      for (let i = 0; i < 10; i++) {
        engine.tick();
      }
      const postLeashCombat = engine.state.events
        .slice(countAfterLeash)
        .filter((e) => e.kind === 'combat');
      expect(postLeashCombat.length).toBe(0);
    });
  });

  describe('3. Expanded 128x128 world bounds, Saltmere Cove & Whisperwood/Ironcrag Ridge', () => {
    let container: HTMLDivElement;
    let shell: SceneShell;

    beforeAll(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
      document.body.appendChild(container);
      shell = new SceneShell(container);
    });

    afterAll(() => {
      shell.dispose();
      container.remove();
    });

    it('exports >= 120x120 world bounds and allows walking south onto docks and north into Ironcrag Ridge', () => {
      expect(WORLD_MAX_X - WORLD_MIN_X).toBeGreaterThanOrEqual(120);
      expect(WORLD_MAX_Z - WORLD_MIN_Z).toBeGreaterThanOrEqual(120);

      // Coastal dock walkability check
      expect(isOnCoastalDock(0, 44)).toBe(true);
      expect(isOnCoastalDock(-10, 43.5)).toBe(true);
      expect(isOnCoastalDock(10, 45.5)).toBe(true);
      expect(isOnCoastalDock(28, 48)).toBe(false);
      expect(getTerrainHeight(28, 48)).toBeLessThan(-0.22);

      // Move player south onto Saltmere Cove main dock (z > 38)
      shell.moveToPosition(0, 44);
      for (let i = 0; i < 200; i++) {
        shell.render(100);
      }
      const southState = shell.getCameraState();
      expect(southState.playerZ).toBeGreaterThan(38);

      // Move player north through Gatehouse into Whisperwood & Ironcrag Ridge (z < -38)
      shell.moveToPosition(0, -45);
      for (let i = 0; i < 320; i++) {
        shell.render(100);
      }
      const northState = shell.getCameraState();
      expect(northState.playerZ).toBeLessThan(-38);
    });

    it('populates North Zone with high-level monsters each having unique spawnId and 10-tile leashRadius', () => {
      const monsters = shell.getMonsters();
      const northMonsters = monsters.filter((m) => m.homeZ < -14);
      expect(northMonsters.length).toBeGreaterThanOrEqual(5);

      const ids = new Set<string>();
      for (const m of monsters) {
        expect(ids.has(m.spawnId)).toBe(false);
        ids.add(m.spawnId);
        expect(m.leashRadius).toBe(10.0);
      }
      const northTypes = new Set(northMonsters.map((m) => m.enemyId));
      expect(northTypes.has('dire_wolf')).toBe(true);
      expect(northTypes.has('skeleton_archer')).toBe(true);
      expect(northTypes.has('highway_bandit')).toBe(true);
      expect(northTypes.has('dark_cultist')).toBe(true);
      expect(northTypes.has('ironcrag_guard')).toBe(true);
    });
  });

  describe('4. Long-press / contextmenu prevents default and opens Choose Option', () => {
    let container: HTMLDivElement;
    let shell: SceneShell;

    beforeAll(() => {
      container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
      Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
      document.body.appendChild(container);
      shell = new SceneShell(container);
    });

    afterAll(() => {
      shell.dispose();
      container.remove();
    });

    it('calls preventDefault on selectstart/contextmenu and opens Choose Option with Walk here', () => {
      const dom = shell.getDomElement();
      const selEvt = new Event('selectstart', { bubbles: true, cancelable: true });
      dom.dispatchEvent(selEvt);
      expect(selEvt.defaultPrevented).toBe(true);

      const ctxEvt = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 320,
        clientY: 190
      });
      dom.dispatchEvent(ctxEvt);
      expect(ctxEvt.defaultPrevented).toBe(true);
      expect(shell.isContextMenuOpen()).toBe(true);

      const menuEl = shell.getContextMenuElement()!;
      expect(menuEl.textContent).toContain('Choose Option');
      expect(menuEl.textContent).toContain('Walk here');
      expect(menuEl.textContent).toContain('Cancel');

      shell.closeContextMenu();
    });
  });
});
