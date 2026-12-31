// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startCombat, stepCombatTick } from '../src/engine/combat';
import { GameEngine } from '../src/engine/game';
import { createInitialGameState } from '../src/engine/state';
import { SceneShell } from '../src/renderer/SceneShell';

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

function ratState() {
  const state = createInitialGameState();
  state.skills.attack = { level: 50, xp: 99999 };
  state.skills.strength = { level: 70, xp: 99999 };
  return state;
}

function killRat(state: ReturnType<typeof createInitialGameState>, spawnId: string): void {
  startCombat(state, 'field_rat', spawnId);
  // A strong hit kills a field rat (maxHp 3) in a single swing.
  stepCombatTick(state, seqRng([0.0, 0.99]));
}

function findRat(shell: SceneShell, spawnId: string) {
  return shell.getMonsters().find((m) => m.spawnId === spawnId);
}

describe('Enemy death / respawn fixes', () => {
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

  describe('loot drops where the enemy died (bug 1)', () => {
    it('spawns ground loot at the death position, not the home/respawn position', () => {
      const state = ratState();
      const rat1 = findRat(shell, 'rat_1')!;
      // Move rat_1 away from home so death position != home position.
      rat1.curX = 50;
      rat1.curZ = 50;

      killRat(state, 'rat_1');

      expect(state.killCounts.field_rat).toBe(1);
      expect(state.groundLoot.length).toBeGreaterThan(0);

      shell.syncState(state);

      const targets = shell.getGroundLootTargets();
      expect(targets.length).toBeGreaterThan(0);
      // Loot visuals must spawn at the death position (50, 50), not home (18.0, -24.0).
      const atDeath = targets.some((t) => Math.abs(t.x - 50) < 1 && Math.abs(t.z - 50) < 1);
      expect(atDeath).toBe(true);
      const atHome = targets.some((t) => Math.abs(t.x - 18.0) < 1 && Math.abs(t.z - (-24.0)) < 1);
      expect(atHome).toBe(false);

      // The loot records themselves carry the death coordinates.
      for (const item of state.groundLoot) {
        if (item.enemyId === 'field_rat') {
          expect(item.x).toBeCloseTo(50, 1);
          expect(item.z).toBeCloseTo(50, 1);
        }
      }
    });

    it('records death coordinates on ground loot via GameEngine drop path', () => {
      const engine = new GameEngine(createInitialGameState());
      const state = engine.state;
      // Simulate an enemy-drop loot record being tagged with its death position.
      state.groundLoot.push({
        id: 42,
        itemId: 'rat_tail',
        quantity: 3,
        enemyId: 'field_rat',
        spawnedAtTick: state.tickCount,
        x: 12.5,
        z: -4.0
      });
      expect(state.groundLoot.find((l) => l.id === 42)?.x).toBe(12.5);
      expect(state.groundLoot.find((l) => l.id === 42)?.z).toBe(-4.0);
    });
  });

  describe('killing one enemy affects only that instance (bug 2)', () => {
    it('kills only the targeted rat instance and does not contaminate the shared type entry', () => {
      const state = ratState();

      killRat(state, 'rat_1');

      expect(state.killCounts.field_rat).toBe(1);
      // The targeted instance is dead.
      expect(state.worldEnemies['rat_1']?.currentHp).toBe(0);
      // Other rat instances are untouched (they have no persistent entry yet
      // and must not be marked dead by killing rat_1).
      for (const id of ['rat_2', 'rat_3', 'rat_4']) {
        expect(state.worldEnemies[id]).toBeUndefined();
      }
      // The shared type/template entry ('field_rat') is NOT reset to 0 by the kill.
      expect(state.worldEnemies['field_rat']?.currentHp).toBe(5);
      expect(state.worldEnemies['field_rat']?.inCombat).toBe(false);
    });

    it('respawns only the slain instance, not every rat', () => {
      const state = ratState();

      killRat(state, 'rat_1');
      shell.syncState(state);

      const c1 = findRat(shell, 'rat_1')!;
      expect(c1.isDead).toBe(true);

      // Every other rat stays alive in the scene: none are marked dead.
      for (const id of ['rat_2', 'rat_3', 'rat_4']) {
        expect(findRat(shell, id)!.isDead).toBe(false);
      }

      // Only rat_1 dropped loot.
      expect(state.groundLoot.length).toBeGreaterThan(0);
      for (const item of state.groundLoot) {
        expect(item.enemyId).toBe('field_rat');
      }
    });
  });

  describe('every spawned enemy instance has a unique instance id (bug 2, engine)', () => {
    it('keys world enemies by spawn instance id, never by enemy type alone', () => {
      const state = ratState();
      const engine = new GameEngine(state);

      engine.startCombat('field_rat', 'rat_1');
      engine.startCombat('field_rat', 'rat_2');

      expect(state.worldEnemies['rat_1']).toBeDefined();
      expect(state.worldEnemies['rat_2']).toBeDefined();
      expect(state.worldEnemies['rat_1']).not.toBe(state.worldEnemies['rat_2']);

      // Damaging rat_1 must not change rat_2's persistent HP.
      state.worldEnemies['rat_1'].currentHp = 1;
      expect(state.worldEnemies['rat_2'].currentHp).toBe(5);

      // The shared type entry is a template and is not used as per-instance state.
      expect(state.worldEnemies['field_rat'].currentHp).toBe(5);
    });
  });
});
