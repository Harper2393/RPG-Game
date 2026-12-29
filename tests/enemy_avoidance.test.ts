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

  it('steers sideways along a keep wall instead of walking into it', () => {
    const wall = northWallSegment();

    // Rat just outside the north wall, player directly behind it (south of it).
    startChase(15.0, -17.5, 15.0, -14.5);
    const m = rat();
    const beforeX = m.curX;

    shell.render(100);

    // Slid sideways (west) along the wall and did not advance into/through it.
    expect(m.curX).toBeLessThan(beforeX);
    expect(m.curZ).toBeLessThanOrEqual(-16.0); // still north of the wall
    expect(m.aiState).toBe('chasing');

    // Not clipped into the wall collider.
    expect(distanceToBox(m.curX, m.curZ, wall)).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);

    // A steer side was chosen (engaged avoidance rather than stopping dead).
    expect(m.steerSide).not.toBe(0);
  });

  it('keeps a consistent steer side while sliding and never clips through the wall', () => {
    const wall = northWallSegment();

    // Player is inside the keep, west of the wall segment: the rat must round
    // the wall's western end instead of walking through it.
    startChase(15.0, -17.5, -8.0, -14.0);
    const m = rat();

    let minClearance = Infinity;
    const steerSides = new Set<number>();
    for (let i = 0; i < 50; i++) {
      shell.render(100);
      steerSides.add(m.steerSide);
      minClearance = Math.min(minClearance, distanceToBox(m.curX, m.curZ, wall));

      // Never enters the solid wall; if still east of the arch gap, stay north of it.
      if (m.curX > 4.0) {
        expect(m.curZ).toBeLessThanOrEqual(-15.15);
      }
    }

    // Slid west along the wall toward the arch corner.
    expect(m.curX).toBeLessThan(15.0);
    // Never clipped into the collider.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);

    // While blocked it held a single steer side (smooth steering, no oscillation).
    const used = [...steerSides].filter((s) => s !== 0);
    expect(used.length).toBeLessThanOrEqual(1);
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
