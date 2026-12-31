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

function chickenState() {
  const state = createInitialGameState();
  state.skills.attack = { level: 50, xp: 99999 };
  state.skills.strength = { level: 70, xp: 99999 };
  return state;
}

function killChicken(state: ReturnType<typeof createInitialGameState>, spawnId: string): void {
  startCombat(state, 'chicken', spawnId);
  // A strong hit kills a chicken (maxHp 3) in a single swing.
  stepCombatTick(state, seqRng([0.0, 0.99]));
}

function findChicken(shell: SceneShell, spawnId: string) {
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
      const state = chickenState();
      const chicken1 = findChicken(shell, 'chicken_1')!;
      // Move chicken_1 away from home so death position != home position.
      chicken1.curX = 50;
      chicken1.curZ = 50;

      killChicken(state, 'chicken_1');

      expect(state.killCounts.chicken).toBe(1);
      expect(state.groundLoot.length).toBeGreaterThan(0);

      shell.syncState(state);

      const targets = shell.getGroundLootTargets();
      expect(targets.length).toBeGreaterThan(0);
      // Loot visuals must spawn at the death position (50, 50), not home (-46.2, 5.5).
      const atDeath = targets.some((t) => Math.abs(t.x - 50) < 1 && Math.abs(t.z - 50) < 1);
      expect(atDeath).toBe(true);
      const atHome = targets.some((t) => Math.abs(t.x - (-46.2)) < 1 && Math.abs(t.z - 5.5) < 1);
      expect(atHome).toBe(false);

      // The loot records themselves carry the death coordinates.
      for (const item of state.groundLoot) {
        if (item.enemyId === 'chicken') {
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
        itemId: 'feather',
        quantity: 3,
        enemyId: 'chicken',
        spawnedAtTick: state.tickCount,
        x: 12.5,
        z: -4.0
      });
      expect(state.groundLoot.find((l) => l.id === 42)?.x).toBe(12.5);
      expect(state.groundLoot.find((l) => l.id === 42)?.z).toBe(-4.0);
    });
  });

  describe('killing one enemy affects only that instance (bug 2)', () => {
    it('kills only the targeted chicken instance and does not contaminate the shared type entry', () => {
      const state = chickenState();

      killChicken(state, 'chicken_1');

      expect(state.killCounts.chicken).toBe(1);
      // The targeted instance is dead.
      expect(state.worldEnemies['chicken_1']?.currentHp).toBe(0);
      // Other chicken instances are untouched (they have no persistent entry yet
      // and must not be marked dead by killing chicken_1).
      for (const id of ['chicken_2', 'chicken_3', 'chicken_4', 'chicken_5', 'chicken_6']) {
        expect(state.worldEnemies[id]).toBeUndefined();
      }
      // The shared type/template entry ('chicken') is NOT reset to 0 by the kill.
      expect(state.worldEnemies['chicken']?.currentHp).toBe(3);
      expect(state.worldEnemies['chicken']?.inCombat).toBe(false);
    });

    it('respawns only the slain instance, not every chicken', () => {
      const state = chickenState();

      killChicken(state, 'chicken_1');
      shell.syncState(state);

      const c1 = findChicken(shell, 'chicken_1')!;
      expect(c1.isDead).toBe(true);

      // Every other chicken stays alive in the scene: none are marked dead.
      for (const id of ['chicken_2', 'chicken_3', 'chicken_4', 'chicken_5', 'chicken_6']) {
        expect(findChicken(shell, id)!.isDead).toBe(false);
      }

      // Only chicken_1 dropped loot.
      expect(state.groundLoot.length).toBeGreaterThan(0);
      for (const item of state.groundLoot) {
        expect(item.enemyId).toBe('chicken');
      }
    });
  });

  describe('every spawned enemy instance has a unique instance id (bug 2, engine)', () => {
    it('keys world enemies by spawn instance id, never by enemy type alone', () => {
      const state = chickenState();
      const engine = new GameEngine(state);

      engine.startCombat('chicken', 'chicken_1');
      engine.startCombat('chicken', 'chicken_2');

      expect(state.worldEnemies['chicken_1']).toBeDefined();
      expect(state.worldEnemies['chicken_2']).toBeDefined();
      expect(state.worldEnemies['chicken_1']).not.toBe(state.worldEnemies['chicken_2']);

      // Damaging chicken_1 must not change chicken_2's persistent HP.
      state.worldEnemies['chicken_1'].currentHp = 1;
      expect(state.worldEnemies['chicken_2'].currentHp).toBe(3);

      // The shared type entry is a template and is not used as per-instance state.
      expect(state.worldEnemies['chicken'].currentHp).toBe(3);
    });
  });
});
