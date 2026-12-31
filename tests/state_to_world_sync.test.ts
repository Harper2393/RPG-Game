// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '../src/engine/state';
import { SceneShell } from '../src/renderer/SceneShell';
import { startCombat } from '../src/engine/combat';
import { stepCombatTick } from '../src/engine/combat';

function seqRng(values: number[]): () => number {
  let i = 0;
  return () => values[i++] ?? 1;
}

function makeShell() {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
  document.body.appendChild(container);
  const shell = new SceneShell(container);
  return { shell, container };
}

describe('state-to-world player sync', () => {
  it('relocates the live mesh on charter travel, clears targets and snaps camera', () => {
    const { shell, container } = makeShell();
    try {
      const state = createInitialGameState();
      shell.syncState(state); // prime

      state.playerX = 100;
      state.playerZ = 50;
      state.playerRotY = 0;
      shell.syncState(state); // charter travel mutates state in place
      const after = shell.getPlayerPose();

      expect(after.x).toBeCloseTo(100, 4);
      expect(after.z).toBeCloseTo(50, 4);
      expect(after.rotY).toBeCloseTo(0, 4);
      expect((shell as any).isPlayerWalking).toBe(false);
      expect((shell as any).moveWaypoints).toEqual([]);
      expect((shell as any).targetedSpawnId).toBeNull();
    } finally {
      shell.dispose();
      container.remove();
    }
  });

  it('relocates the live mesh to Oakhaven Keep on death respawn', () => {
    const { shell, container } = makeShell();
    try {
      const state = createInitialGameState();
      shell.syncState(state); // prime lastSyncedTotalDeaths

      // Move the player away from the keep first.
      state.playerX = 50;
      state.playerZ = 60;
      shell.syncState(state);
      expect(shell.getPlayerPose().x).toBeCloseTo(50, 4);

      // Kill the player: totalDeaths 0 -> 1, location -> Oakhaven Keep,
      // currentHp restored to max, playerX/Z left at the death spot.
      state.currentHp = 1;
      startCombat(state, 'ironcrag_guard');
      state.worldEnemies['ironcrag_guard']!.aggroed = true;
      state.worldEnemies['ironcrag_guard']!.inCombat = true;
      state.combat!.playerCooldownTicks = 99;
      state.combat!.enemyCooldownTicks = 1;
      stepCombatTick(state, seqRng([0.0, 0.99]));
      expect(state.currentHp).toBe(state.skills.hitpoints.level);
      expect(state.stats.totalDeaths).toBe(1);
      expect(state.location).toBe('Oakhaven Keep');
      // playerX/Z still at the death spot (engine does not move them on death)
      expect(state.playerX).toBeCloseTo(50, 4);

      shell.syncState(state); // respawn
      const pose = shell.getPlayerPose();
      expect(pose.x).toBeCloseTo(0, 4);
      expect(pose.z).toBeCloseTo(4.4, 4);
      // state position kept in sync with the mesh
      expect(state.playerX).toBeCloseTo(0, 4);
      expect(state.playerZ).toBeCloseTo(4.4, 4);
      expect((shell as any).targetedSpawnId).toBeNull();
    } finally {
      shell.dispose();
      container.remove();
    }
  });

  it('syncs the held 3D weapon mesh to the equipped weapon on save load', () => {
    const { shell, container } = makeShell();
    try {
      const state = createInitialGameState();
      shell.syncState(state);
      // Fresh characters start equipped (e.g. bronze sword); the important part
      // is that swapping the equipped weapon re-syncs the held 3D mesh.
      expect(shell.getPlayerEquipmentVisual().weaponItemId).not.toBeNull();

      // equip a sword
      state.equipment.weapon = { itemId: 'iron_sword', quantity: 1 } as any;
      shell.syncState(state);
      expect(shell.getPlayerEquipmentVisual().swordVisible).toBe(true);

      // simulate save-load: swap to a bow
      state.equipment.weapon = { itemId: 'magic_longbow', quantity: 1 } as any;
      shell.syncState(state);
      const visual = shell.getPlayerEquipmentVisual();
      expect(visual.weaponItemId).toBe('magic_longbow');
      expect(visual.bowVisible).toBe(true);
      expect(visual.swordVisible).toBe(false);
    } finally {
      shell.dispose();
      container.remove();
    }
  });
});
