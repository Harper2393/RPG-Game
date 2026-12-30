// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  KEEP_HALF_X,
  MONSTER_SPAWNS,
  MONSTER_YAW_TURN_SPEED,
  NORTH_WALL_Z,
  SceneShell,
  SOUTH_WALL_Z
} from '../src/renderer/SceneShell';
import { NavGrid, normalizeYawAngle, rotateYawToward, pickWanderTarget } from '../src/world/NavGrid';
import type { WorldCollider } from '../src/renderer/WorldCollision';

function distToCollider(x: number, z: number, c: WorldCollider): number {
  if (c.kind === 'circle') return Math.hypot(x - c.x, z - c.z) - c.radius;
  const cos = Math.cos(c.rotY ?? 0);
  const sin = Math.sin(c.rotY ?? 0);
  const lx = (x - c.cx) * cos - (z - c.cz) * sin;
  const lz = (x - c.cx) * sin + (z - c.cz) * cos;
  const dx = Math.max(Math.abs(lx) - c.halfW, 0);
  const dz = Math.max(Math.abs(lz) - c.halfD, 0);
  return Math.hypot(dx, dz);
}

function navGridOf(shell: SceneShell): NavGrid {
  return (shell as unknown as { navGrid: NavGrid }).navGrid;
}

describe('starter spawns: open ground, wide wander, smooth turning', () => {
  let shell: SceneShell;

  beforeAll(() => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    shell = new SceneShell(container);
  });

  afterAll(() => {
    shell.dispose();
  });

  it('places goblins and field rats outside the keep in open, well-separated ground', () => {
    const roaming = MONSTER_SPAWNS.filter(
      (s) => s.enemyId === 'goblin' || s.enemyId === 'field_rat'
    );
    expect(roaming.length).toBe(8);

    const outsideKeep = (x: number, z: number) =>
      Math.abs(x) > KEEP_HALF_X + 1 ||
      z < NORTH_WALL_Z - 1 ||
      z > SOUTH_WALL_Z + 1;

    const grid = navGridOf(shell);
    for (const spawn of roaming) {
      expect(outsideKeep(spawn.x, spawn.z), spawn.spawnId).toBe(true);
      expect(grid.isWalkable(spawn.x, spawn.z), spawn.spawnId).toBe(true);

      let minClearance = Infinity;
      for (const c of shell.getColliders()) {
        minClearance = Math.min(minClearance, distToCollider(spawn.x, spawn.z, c));
      }
      // Well clear of stone walls, fences, trees and props: no wedging.
      expect(minClearance, spawn.spawnId).toBeGreaterThanOrEqual(2.5);
    }

    for (let i = 0; i < roaming.length; i++) {
      for (let j = i + 1; j < roaming.length; j++) {
        const a = roaming[i];
        const b = roaming[j];
        expect(
          Math.hypot(a.x - b.x, a.z - b.z),
          `${a.spawnId} / ${b.spawnId} should be spread apart`
        ).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('gives goblins, rats and pasture creatures a much larger wander radius', () => {
    for (const spawn of MONSTER_SPAWNS) {
      if (spawn.enemyId === 'goblin') expect(spawn.radius, spawn.spawnId).toBeGreaterThanOrEqual(5);
      if (spawn.enemyId === 'field_rat') expect(spawn.radius, spawn.spawnId).toBeGreaterThanOrEqual(4);
      if (spawn.enemyId === 'chicken' || spawn.enemyId === 'meadow_cow') {
        expect(spawn.radius, spawn.spawnId).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('rotates yaw smoothly toward a waypoint instead of snapping 180 degrees', () => {
    const m = shell.getMonsterInstance('rat_1')!;
    expect(m).toBeDefined();

    m.aiState = 'idle';
    m.idleSettleTimer = 0;
    m.curX = m.homeX;
    m.curZ = m.homeZ;
    // A long route straight behind the rat; the desired facing stays ~180° away.
    m.navPath = Array.from({ length: 24 }, (_, i) => ({
      x: m.homeX,
      z: m.homeZ - 2 - i
    }));
    m.navPathIdx = 0;
    m.rig.root.rotation.y = 0;

    const targetYaw = Math.atan2(0, -2);
    const rotations: number[] = [];
    let maxFrameDelta = 0;
    for (let i = 0; i < 20; i++) {
      shell.render(100);
      const y = m.rig.root.rotation.y;
      if (rotations.length > 0) {
        maxFrameDelta = Math.max(maxFrameDelta, Math.abs(normalizeYawAngle(y - rotations[rotations.length - 1])));
      }
      rotations.push(y);
    }

    // Constant-turn-rate cap: never jumps more than one frame's worth of turning.
    expect(maxFrameDelta).toBeLessThanOrEqual(MONSTER_YAW_TURN_SPEED * 0.1 + 1e-6);
    // It does turn, but only gradually: the first frame is still far from the target.
    expect(Math.abs(normalizeYawAngle(rotations[0] - targetYaw))).toBeGreaterThan(0.5);
    // And it makes real progress toward the new facing over a couple of seconds.
    expect(Math.abs(normalizeYawAngle(rotations[rotations.length - 1] - rotations[0]))).toBeGreaterThan(1.0);
  });

  it('picks wander targets within a forward cone and biases gentle 30-110 degree turns', () => {
    const grid = navGridOf(shell);
    const cx = 0;
    const cz = -25;
    const radius = 6;
    const facing = 0; // +Z
    const maxTurn = (110 * Math.PI) / 180;
    const gentleMin = (30 * Math.PI) / 180;
    let gentle = 0;

    for (let i = 0; i < 200; i++) {
      const target = pickWanderTarget(grid, cx, cz, radius, facing);
      expect(target).not.toBeNull();
      const bearing = Math.atan2(target!.z - cz, target!.x - cx);
      const delta = Math.abs(normalizeYawAngle(bearing - facing));
      expect(delta).toBeLessThanOrEqual(maxTurn + 1e-9);
      if (delta >= gentleMin && delta <= maxTurn) gentle++;
    }
    // The gentle band should be meaningfully preferred over a straight reversal/head-on.
    expect(gentle / 200).toBeGreaterThan(0.25);
  });

  it('pickRandomWalkable keeps the legacy uniform signature and optional attempts argument', () => {
    const grid = navGridOf(shell);
    for (let i = 0; i < 50; i++) {
      const wp = grid.pickRandomWalkable(0, -25, 6, 40);
      expect(wp).not.toBeNull();
      expect(Math.hypot(wp!.x - 0, wp!.z - -25)).toBeLessThanOrEqual(6 + 1e-9);
      expect(grid.isWalkable(wp!.x, wp!.z)).toBe(true);
    }
  });

  it('rotateYawToward takes the short way and never exceeds maxStep', () => {
    const start = 0;
    const target = Math.PI;
    let yaw = start;
    for (let i = 0; i < 10; i++) {
      const next = rotateYawToward(yaw, target, 0.4);
      expect(Math.abs(normalizeYawAngle(next - yaw))).toBeLessThanOrEqual(0.4 + 1e-12);
      yaw = next;
    }
    expect(Math.abs(normalizeYawAngle(yaw - target))).toBeLessThan(1e-9);

    // Crossing the ±π seam should take the short way, not flip through a reversal.
    const partial = rotateYawToward(3.0, -3.0, 0.2);
    expect(Math.abs(normalizeYawAngle(partial - 3.0))).toBeCloseTo(0.2, 10);
    expect(Math.abs(normalizeYawAngle(partial - (-3.0)))).toBeLessThan(0.2);
    // With enough headroom it completes the short way in one step (~0.283 rad,
    // not the ~6 rad long way around).
    const completed = rotateYawToward(3.0, -3.0, 0.5);
    expect(Math.abs(normalizeYawAngle(completed - (-3.0)))).toBeLessThan(1e-12);
  });
});