// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACTOR_RADIUS, NORTH_WALL_Z, SceneShell } from '../src/renderer/SceneShell';
import type { WorldCollider } from '../src/renderer/WorldCollision';

describe('Navigation: A* pathfinding & anti-spin steering', () => {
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

  function rat() {
    return shell.getMonsterInstance('rat_1')!;
  }

  function startChase(mx: number, mz: number, px: number, pz: number): void {
    const m = rat();
    m.aiState = 'chasing';
    m.leashRadius = 999;
    m.curX = mx;
    m.curZ = mz;
    shell.setPlayerPosition(px, pz);
  }

  // ------------------------------------------------------------------
  // Player A* pathfinding around an obstacle
  // ------------------------------------------------------------------

  it('player A* routes around a keep wall instead of walking into it', () => {
    const smithy = shell
      .getColliders()
      .find((c) => c.kind === 'box' && c.tag === 'smithy_pavilion');
    expect(smithy).not.toBeNull();
    const smithyBox = smithy as Extract<WorldCollider, { kind: 'box' }>;

    // Walk from south of the smithy (z=2) to north of it (z=10) on the same x
    // line, so the direct path cuts through the smithy building. A* must route
    // around the building's east or west side.
    shell.setPlayerPosition(smithyBox.cx, 2.0);
    shell.moveToPosition(smithyBox.cx, 10.0);

    let crossedSmithy = false;
    let minClearance = Infinity;
    for (let i = 0; i < 150; i++) {
      shell.render(100);
      const { x, z } = shell.getPlayerPose();
      minClearance = Math.min(minClearance, distanceToBox(x, z, smithyBox));
      if (z > smithyBox.cz + smithyBox.halfD + 0.5) crossedSmithy = true;
    }

    // Never clipped into the smithy building.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    // Got around the building and reached the north side.
    expect(crossedSmithy).toBe(true);
  });

  it('A* routes around an outdoor tree in open terrain', () => {
    // Relocated Starter Willow at (25.0, 16.5). Walk from north of it to south
    // of it on the same x line so the direct path cuts through the tree.
    const tree = shell
      .getColliders()
      .find((c) => c.kind === 'circle' && c.tag === 'tree' && Math.abs(c.x - 25.0) < 0.6 && Math.abs(c.z - 16.5) < 0.6);
    expect(tree).toBeDefined();
    const treeCol = tree as Extract<WorldCollider, { kind: 'circle' }>;

    shell.setPlayerPosition(25.0, 13.8);
    shell.moveToPosition(25.0, 19.2);

    let crossedTree = false;
    let minTreeClearance = Infinity;
    for (let i = 0; i < 120; i++) {
      shell.render(100);
      const { x, z } = shell.getPlayerPose();
      minTreeClearance = Math.min(minTreeClearance, Math.hypot(x - treeCol.x, z - treeCol.z));
      if (z > treeCol.z + 1.0) crossedTree = true;
    }

    // Never stepped inside the tree collider.
    expect(minTreeClearance).toBeGreaterThanOrEqual(treeCol.radius + ACTOR_RADIUS - 0.05);
    // Got to the south side of the tree (went around it).
    expect(crossedTree).toBe(true);
  });

  // ------------------------------------------------------------------
  // Anti-spin steering for enemies & wandering cows
  // ------------------------------------------------------------------

  it('chasing rat never clips the keep wall and paths around it toward the player', () => {
    const wall = northWallSegment();
    startChase(15.0, -17.5, 15.0, -14.5);
    const m = rat();

    let minClearance = Infinity;
    let maxStep = 0;
    let prevX = m.curX;
    let prevZ = m.curZ;
    for (let i = 0; i < 80; i++) {
      shell.render(100);
      minClearance = Math.min(minClearance, distanceToBox(m.curX, m.curZ, wall));
      maxStep = Math.max(maxStep, Math.hypot(m.curX - prevX, m.curZ - prevZ));
      prevX = m.curX;
      prevZ = m.curZ;
    }

    // Never clipped into the wall collider.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    // Moves in bounded steps (no tunneling or teleporting through the wall).
    expect(maxStep).toBeLessThanOrEqual(3.0);
    // Paths around the wall rather than sitting still: leaves its start column.
    expect(Math.hypot(m.curX - 15.0, m.curZ - (-17.5))).toBeGreaterThan(1.0);
  });

  it('wandering cow never clips the keep wall when its wander target is blocked', () => {
    const cows = shell.getMonsters().filter((m) => m.enemyId === 'meadow_cow');
    expect(cows.length).toBeGreaterThan(0);
    const m = cows[0];

    // Drop the cow right against the north wall so any direct wander target is blocked.
    m.aiState = 'idle';
    m.curX = 14.0;
    m.curZ = -17.5;
    m.homeX = 14.0;
    m.homeZ = -17.5;
    m.navPath = null;
    m.idleSettleTimer = 0;
    m.leashRadius = 999;
    const wall = northWallSegment();

    let minClearance = Infinity;
    let maxStep = 0;
    let prevX = m.curX;
    let prevZ = m.curZ;
    for (let i = 0; i < 80; i++) {
      shell.render(100);
      minClearance = Math.min(minClearance, distanceToBox(m.curX, m.curZ, wall));
      maxStep = Math.max(maxStep, Math.hypot(m.curX - prevX, m.curZ - prevZ));
      prevX = m.curX;
      prevZ = m.curZ;
    }

    // Never clipped into the wall collider.
    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    // Moves in bounded steps (no spinning in place or tunneling).
    expect(maxStep).toBeLessThanOrEqual(3.0);
    // Picks a new walkable wander tile and leaves the blocked starting spot.
    expect(Math.hypot(m.curX - 14.0, m.curZ - (-17.5))).toBeGreaterThan(1.0);
  });

  it('fully blocked enemy holds position and never tunnels through colliders', () => {
    startChase(23.5, -17.0, 21.0, -14.0); // boxed into the north-east corner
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

    expect(minClearance).toBeGreaterThanOrEqual(ACTOR_RADIUS - 0.02);
    expect(maxStep).toBeLessThanOrEqual(3.0);
  });
});
