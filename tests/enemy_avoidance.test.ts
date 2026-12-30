// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACTOR_RADIUS, NORTH_WALL_Z, SceneShell } from '../src/renderer/SceneShell';
import type { WorldCollider } from '../src/renderer/WorldCollision';

describe('Enemy sliding obstacle avoidance', () => {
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

  function rat() {
    return shell.getMonsterInstance('rat_1')!;
  }

  /** All solid keep-wall boxes. */
  function keepWalls(): Extract<WorldCollider, { kind: 'box' }>[] {
    return shell
      .getColliders()
      .filter((c): c is Extract<WorldCollider, { kind: 'box' }> => c.kind === 'box' && c.tag === 'keep_wall');
  }

  /** Distance from a point to the closest point on a box collider. */
  function distanceToBox(x: number, z: number, box: Extract<WorldCollider, { kind: 'box' }>): number {
    const closestX = Math.max(box.cx - box.halfW, Math.min(box.cx + box.halfW, x));
    const closestZ = Math.max(box.cz - box.halfD, Math.min(box.cz + box.halfD, z));
    return Math.hypot(x - closestX, z - closestZ);
  }

  function minWallClearance(x: number, z: number): number {
    let min = Infinity;
    for (const box of keepWalls()) {
      min = Math.min(min, distanceToBox(x, z, box));
    }
    return min;
  }

  /** The solid north keep wall segment east of the gatehouse arch. */
  function northWallSegment(): Extract<WorldCollider, { kind: 'box' }> {
    const wall = shell
      .getColliders()
      .find(
        (c) =>
          c.kind === 'box' &&
          c.tag === 'keep_wall' &&
          c.cx > 0 &&
          Math.abs(c.cz - NORTH_WALL_Z) < 0.2
      );
    expect(wall).not.toBeNull();
    return wall as Extract<WorldCollider, { kind: 'box' }>;
  }

  function startChase(mx: number, mz: number, px: number, pz: number): void {
    const m = rat();
    m.aiState = 'chasing';
    m.leashRadius = 999; // never leash-return during the test
    m.curX = mx;
    m.curZ = mz;
    shell.setPlayerPosition(px, pz);
  }

  it('chasing rat never clips the keep wall and moves around it instead of into it', () => {
    const wall = northWallSegment();

    // Rat just outside the north wall, player directly behind it (south of it).
    startChase(15.0, -17.5, 15.0, -14.5);
    const m = rat();
    const beforeX = m.curX;
    const beforeZ = m.curZ;

    for (let i = 0; i < 10; i++) {
      shell.render(100);
    }

    // Still chasing, never entered the solid wall collider.
    expect(m.aiState).toBe('chasing');
    expect(distanceToBox(m.curX, m.curZ, wall)).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    // Moved off the start tile (went around the wall end rather than into it).
    expect(Math.hypot(m.curX - beforeX, m.curZ - beforeZ)).toBeGreaterThan(0.5);
    // Has not crossed through to the player's side of the wall.
    expect(m.curZ).toBeLessThanOrEqual(-15.0);
  });

  it('rat paths around the keep wall toward the arch instead of walking through it', () => {
    const wall = northWallSegment();

    // Player is inside the keep, west of the wall segment: the rat must round
    // the wall toward the arch instead of walking through it.
    startChase(15.0, -17.5, -8.0, -14.0);
    const m = rat();

    let minClearance = Infinity;
    for (let i = 0; i < 40; i++) {
      shell.render(100);
      minClearance = Math.min(minClearance, distanceToBox(m.curX, m.curZ, wall));

      // While still east of the arch gap, stay north of the wall.
      if (m.curX > 4.0) {
        expect(m.curZ).toBeLessThanOrEqual(-15.15);
      }
    }

    // Moved west toward the arch rather than stopping at the wall.
    expect(m.curX).toBeLessThan(15.0);
    // Never clipped into the collider.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
  });

  it('holds position without tunneling when fully blocked by a corner', () => {
    // Rat at the north-east outside corner of the keep, player inside: both the
    // east wall and north wall block the direct path into the corner.
    startChase(22.3, -16.5, 21.0, -14.0);
    const m = rat();

    let minClearance = Infinity;
    let maxStep = 0;
    for (let i = 0; i < 30; i++) {
      const prevX = m.curX;
      const prevZ = m.curZ;
      shell.render(100);
      minClearance = Math.min(minClearance, minWallClearance(m.curX, m.curZ));
      maxStep = Math.max(maxStep, Math.hypot(m.curX - prevX, m.curZ - prevZ));
    }

    // Never clipped into the corner colliders, even when unable to reach the player.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    // Moves in bounded holds/nudges at most (no leaps or teleports through walls).
    expect(maxStep).toBeLessThanOrEqual(3.0);
  });
});
