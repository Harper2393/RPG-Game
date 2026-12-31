import type { WorldCollisionSystem } from '../renderer/WorldCollision';

export interface NavGridOptions {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Grid cell size in world units (OSRS-style tile). Default 0.5. */
  cellSize?: number;
  /** Cell centres within this distance of any collider/water are blocked. Default 0.65. */
  colliderClearance?: number;
  worldCollision: WorldCollisionSystem;
}

export interface NavWaypoint {
  x: number;
  z: number;
}

/** Preferred maximum turn angle (radians) when picking a wander target. ~110°. */
export const DEFAULT_WANDER_MAX_TURN_ANGLE = (110 * Math.PI) / 180;

/** Samples attempted before falling back to the least-reversal walkable tile. */
export const DEFAULT_WANDER_ATTEMPTS = 48;

/** Radius around a candidate that must be walkable for it to count as "open". */
export const DEFAULT_WANDER_OPEN_SPACE_RADIUS = 1.75;

export interface WanderTargetOptions {
  /** Maximum preferred turn angle from the current facing, in radians. */
  maxTurnAngle?: number;
  /** Random samples before falling back to the least-reversal tile. */
  attempts?: number;
  /** Radius around a candidate that must be walkable for it to count as open. */
  openSpaceRadius?: number;
  /** Bias toward gentle 30–110° turns instead of straight-ahead/reversal. */
  biasGentleAngles?: boolean;
}

/**
 * Normalize an angle to (-π, π]. Used to compare facings without wrap jumps.
 */
export function normalizeYawAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Rotate `current` yaw toward `target` by at most `maxStep` radians, taking the
 * short way around the circle. The returned value is continuous (it is never
 * wrapped), so callers can keep accumulating yaw without a 180° snap when the
 * facing crosses the ±π seam.
 */
export function rotateYawToward(current: number, target: number, maxStep: number): number {
  if (!(maxStep > 0)) return current;
  const delta = normalizeYawAngle(target - current);
  if (delta > maxStep) return current + maxStep;
  if (delta < -maxStep) return current - maxStep;
  return current + delta;
}

/**
 * Pick a random walkable cell centre within `radius` of (cx, cz), used by
 * wandering creatures to choose a NavGrid tile to head for.
 *
 * When a facing is supplied the pick is biased toward gentle forward turns:
 * candidates within `maxTurnAngle` (~110°) of the current facing are preferred,
 * with extra weight on the 30–110° "gentle" band, and direct ~180° reversals
 * are avoided. Candidates are also preferred when a small disk around them is
 * clear of colliders, so monsters do not pick targets tucked into corners.
 * If the whole area is blocked or the preferred cone is empty, it falls back to
 * the walkable tile with the smallest reversal angle rather than failing.
 */
export function pickWanderTarget(
  navGrid: NavGrid,
  cx: number,
  cz: number,
  radius: number,
  facingYaw: number,
  options: WanderTargetOptions = {}
): NavWaypoint | null {
  return navGrid.pickRandomWalkableToward(cx, cz, radius, facingYaw, options);
}

/**
 * Unified 2D navigation grid for the entire world.
 *
 * Baked once, after every static collider (buildings, walls, fences, trees,
 * rocks, props, Dawnport expansion) and water probe is registered. Each 0.5u
 * cell centre is marked blocked when it lies within 0.65u of any WorldCollision
 * box/circle or within ~0.65u of water (walkable decks/piers stay walkable).
 *
 * Provides A* tile-waypoint paths used by the player and every NPC/cow/enemy,
 * plus nearest-walkable snapping so a target that falls inside a blocked
 * object is nudged to the closest walkable perimeter tile (OSRS behaviour).
 */
export class NavGrid {
  public readonly minX: number;
  public readonly maxX: number;
  public readonly minZ: number;
  public readonly maxZ: number;
  public readonly cellSize: number;
  public readonly clearance: number;
  public readonly width: number; // cell count along X
  public readonly depth: number; // cell count along Z

  private readonly worldCollision: WorldCollisionSystem;
  private readonly blocked: Uint8Array; // 1 = blocked, 0 = walkable

  constructor(options: NavGridOptions) {
    this.minX = options.minX;
    this.maxX = options.maxX;
    this.minZ = options.minZ;
    this.maxZ = options.maxZ;
    this.cellSize = options.cellSize ?? 0.5;
    this.clearance = options.colliderClearance ?? 0.65;
    this.worldCollision = options.worldCollision;

    this.width = Math.ceil((this.maxX - this.minX) / this.cellSize);
    this.depth = Math.ceil((this.maxZ - this.minZ) / this.cellSize);
    this.blocked = new Uint8Array(this.width * this.depth);
  }

  private idx(ix: number, iy: number): number {
    return iy * this.width + ix;
  }

  /** Clamp a world coordinate to the grid and return its cell index. */
  public worldToCellX(x: number): number {
    return Math.max(0, Math.min(this.width - 1, Math.floor((x - this.minX) / this.cellSize)));
  }

  public worldToCellZ(z: number): number {
    return Math.max(0, Math.min(this.depth - 1, Math.floor((z - this.minZ) / this.cellSize)));
  }

  /** Cell centre world X / Z for a cell index. */
  public cellToWorldX(ix: number): number {
    return this.minX + (ix + 0.5) * this.cellSize;
  }

  public cellToWorldZ(iy: number): number {
    return this.minZ + (iy + 0.5) * this.cellSize;
  }

  public isBlockedCell(ix: number, iy: number): boolean {
    return (
      ix < 0 || ix >= this.width || iy < 0 || iy >= this.depth || !!this.blocked[this.idx(ix, iy)]
    );
  }

  public isBlockedWorld(x: number, z: number): boolean {
    return this.isBlockedCell(this.worldToCellX(x), this.worldToCellZ(z));
  }

  public isWalkable(x: number, z: number): boolean {
    return !this.isBlockedWorld(x, z);
  }

  /**
   * Bake the grid from all currently registered WorldCollision colliders and
   * water. Idempotent: safe to re-bake if the world changes.
   */
  public bake(): this {
    const blocked = this.blocked;
    blocked.fill(0);
    const clr = this.clearance;
    const clrSq = clr * clr;
    const colliders = this.worldCollision.getColliders();

    // ------------------------------------------------------------------
    // 1. Static colliders: buildings, walls, fences, trees, rocks, props.
    //    A cell centre is blocked when its distance to the collider shape
    //    (box or circle) is <= clearance.
    // ------------------------------------------------------------------
    for (let c = 0; c < colliders.length; c++) {
      const col = colliders[c];
      if (col.kind === 'circle') {
        const r = col.radius + clr;
        const rSq = r * r;
        const ix0 = this.worldToCellX(col.x - r);
        const ix1 = this.worldToCellX(col.x + r);
        const iy0 = this.worldToCellZ(col.z - r);
        const iy1 = this.worldToCellZ(col.z + r);
        for (let iy = iy0; iy <= iy1; iy++) {
          const cz = this.cellToWorldZ(iy);
          const dz = cz - col.z;
          for (let ix = ix0; ix <= ix1; ix++) {
            const cx = this.cellToWorldX(ix);
            const dx = cx - col.x;
            if (dx * dx + dz * dz <= rSq) blocked[this.idx(ix, iy)] = 1;
          }
        }
      } else {
        const rot = col.rotY ?? 0;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const ex0 = col.cx - col.halfW - clr;
        const ex1 = col.cx + col.halfW + clr;
        const ez0 = col.cz - col.halfD - clr;
        const ez1 = col.cz + col.halfD + clr;
        const ix0 = this.worldToCellX(ex0);
        const ix1 = this.worldToCellX(ex1);
        const iy0 = this.worldToCellZ(ez0);
        const iy1 = this.worldToCellZ(ez1);
        for (let iy = iy0; iy <= iy1; iy++) {
          const cz = this.cellToWorldZ(iy);
          for (let ix = ix0; ix <= ix1; ix++) {
            const cx = this.cellToWorldX(ix);
            // Point-to-box distance, in box-local space when rotated.
            let lx = cx - col.cx;
            let lz = cz - col.cz;
            if (Math.abs(rot) > 1e-4) {
              lx = (cx - col.cx) * cosR - (cz - col.cz) * sinR;
              lz = (cx - col.cx) * sinR + (cz - col.cz) * cosR;
            }
            const dx = Math.max(Math.abs(lx) - col.halfW, 0);
            const dz = Math.max(Math.abs(lz) - col.halfD, 0);
            if (dx * dx + dz * dz <= clrSq) blocked[this.idx(ix, iy)] = 1;
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. Water: any cell within ~0.65u of water is blocked, except cells on
    //    walkable decks/piers (isWaterBlocked returns false there).
    //    Only water-prone regions are probed to keep the bake fast.
    // ------------------------------------------------------------------
    this.bakeWater(blocked);

    return this;
  }

  private bakeWater(blocked: Uint8Array): void {
    const width = this.width;
    const regions: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
      // Saltmere Cove ocean / beach drop-off (|x| <= 68, z > 31).
      { minX: -68, maxX: 68, minZ: 31, maxZ: this.maxZ },
      // Silverbrook River channel (x ~= 54).
      { minX: 45, maxX: 64, minZ: -116, maxZ: 76 },
      // Eastern Harbor Sea (x > 160.5).
      { minX: 160, maxX: this.maxX, minZ: -65, maxZ: 77 },
      // Courtyard mill pond.
      { minX: -20, maxX: -6, minZ: 3, maxZ: 13 }
    ];

    for (const reg of regions) {
      const ix0 = this.worldToCellX(reg.minX);
      const ix1 = this.worldToCellX(reg.maxX);
      const iy0 = this.worldToCellZ(reg.minZ);
      const iy1 = this.worldToCellZ(reg.maxZ);
      for (let iy = iy0; iy <= iy1; iy++) {
        const cz = this.cellToWorldZ(iy);
        const base = iy * width;
        for (let ix = ix0; ix <= ix1; ix++) {
          if (blocked[base + ix]) continue;
          const cx = this.cellToWorldX(ix);
          // radius 0.9 => feelers reach ~0.648u, i.e. within 0.65u of water.
          if (this.worldCollision.isWaterBlocked(cx, cz, 0.9)) {
            blocked[base + ix] = 1;
          }
        }
      }
    }
  }

  /**
   * Nearest walkable cell centre to (x, z), searched in expanding rings.
   * Used to snap a target that lies inside a blocked object to the closest
   * walkable perimeter tile (OSRS behaviour). Returns null if nothing is
   * walkable within ~6 units.
   */
  public snapToWalkable(x: number, z: number): NavWaypoint | null {
    const cx = this.worldToCellX(x);
    const cy = this.worldToCellZ(z);
    if (!this.isBlockedCell(cx, cy)) {
      // Already walkable: keep the exact point (no cell-center snapping).
      return { x, z };
    }
    const maxRing = Math.ceil(6.0 / this.cellSize);
    for (let r = 1; r <= maxRing; r++) {
      for (let ix = cx - r; ix <= cx + r; ix++) {
        for (const iy of [cy - r, cy + r]) {
          if (ix >= 0 && ix < this.width && iy >= 0 && iy < this.depth && !this.blocked[this.idx(ix, iy)]) {
            return { x: this.cellToWorldX(ix), z: this.cellToWorldZ(iy) };
          }
        }
      }
      for (let iy = cy - r + 1; iy <= cy + r - 1; iy++) {
        for (const ix of [cx - r, cx + r]) {
          if (ix >= 0 && ix < this.width && iy >= 0 && iy < this.depth && !this.blocked[this.idx(ix, iy)]) {
            return { x: this.cellToWorldX(ix), z: this.cellToWorldZ(iy) };
          }
        }
      }
    }
    return null;
  }

  /**
   * A* over the grid from (startX, startZ) to (endX, endZ). Start and end are
   * snapped to the nearest walkable cell when they fall in blocked cells.
   * Returns waypoints (cell centres) from start to end inclusive, or null when
   * no route exists within the node budget.
   */
  public findPath(startX: number, startZ: number, endX: number, endZ: number): NavWaypoint[] | null {
    const width = this.width;
    const depth = this.depth;
    const cs = this.cellSize;
    const blocked = this.blocked;

    const start = this.snapToWalkable(startX, startZ);
    const end = this.snapToWalkable(endX, endZ);
    if (!start || !end) return null;

    const sx = this.worldToCellX(start.x);
    const sy = this.worldToCellZ(start.z);
    const ex = this.worldToCellX(end.x);
    const ey = this.worldToCellZ(end.z);

    if (sx === ex && sy === ey) {
      return [{ x: start.x, z: start.z }];
    }

    const nodeCap = 2500;
    const g = new Float32Array(width * depth);
    g.fill(Infinity);
    const parent = new Int32Array(width * depth);
    parent.fill(-1);
    const closed = new Uint8Array(width * depth);

    const h = (ix: number, iy: number) => Math.hypot((ix - ex) * cs, (iy - ey) * cs);

    type Node = { ix: number; iy: number; g: number; f: number };
    const open: Node[] = [{ ix: sx, iy: sy, g: 0, f: h(sx, sy) }];
    g[sy * width + sx] = 0;
    let goal: Node | null = null;
    let popped = 0;

    while (open.length > 0) {
      // Pop the open node with the lowest f (open set stays small).
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      const ckey = cur.iy * width + cur.ix;
      if (closed[ckey]) continue;
      closed[ckey] = 1;
      popped += 1;
      if (popped > nodeCap) return null;

      if (cur.ix === ex && cur.iy === ey) {
        goal = cur;
        break;
      }

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cur.ix + dx;
          const ny = cur.iy + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= depth) continue;
          const nkey = ny * width + nx;
          if (closed[nkey] || blocked[nkey]) continue;
          // Never cut diagonally through a corner: both cardinal neighbours
          // of the step must be walkable.
          if (dx !== 0 && dy !== 0) {
            if (
              blocked[cur.iy * width + nx] ||
              blocked[ny * width + cur.ix]
            ) {
              continue;
            }
          }
          const stepCost = Math.hypot(dx, dy) * cs;
          const ng = cur.g + stepCost;
          if (ng >= g[nkey]) continue;
          g[nkey] = ng;
          parent[nkey] = ckey;
          open.push({ ix: nx, iy: ny, g: ng, f: ng + h(nx, ny) });
        }
      }
    }

    if (!goal) return null;

    // Reconstruct the path from goal back to start.
    const path: NavWaypoint[] = [];
    let key = goal.iy * width + goal.ix;
    for (let safety = 0; safety < 10000; safety++) {
      const ix = key % width;
      const iy = (key - ix) / width;
      path.push({ x: this.cellToWorldX(ix), z: this.cellToWorldZ(iy) });
      if (ix === sx && iy === sy) break;
      const p = parent[key];
      if (p < 0) return null;
      key = p;
    }
    path.reverse();
    return path;
  }

  /**
   * Pick a random walkable cell centre within `radius` of (cx, cz), used by
   * wandering creatures to choose a NavGrid tile to head for.
   *
   * Uniform random pick (unchanged behavior). For a facing-aware, gentle-turn
   * biased pick use `pickRandomWalkableToward` / `pickWanderTarget`.
   */
  public pickRandomWalkable(
    cx: number,
    cz: number,
    radius: number,
    attempts: number = 25
  ): NavWaypoint | null {
    return this.pickRandomWalkableUnbiased(cx, cz, radius, attempts);
  }

  private pickRandomWalkableUnbiased(
    cx: number,
    cz: number,
    radius: number,
    attempts: number = 25
  ): NavWaypoint | null {
    const cix = this.worldToCellX(cx);
    const ciy = this.worldToCellZ(cz);
    const rCell = Math.ceil(radius / this.cellSize);
    const radiusSq = radius * radius;
    const span = 2 * rCell + 1;
    for (let i = 0; i < attempts; i++) {
      const ix = cix + (Math.floor(Math.random() * span) - rCell);
      const iy = ciy + (Math.floor(Math.random() * span) - rCell);
      if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.depth) continue;
      if (this.blocked[this.idx(ix, iy)]) continue;
      const wx = this.cellToWorldX(ix);
      const wz = this.cellToWorldZ(iy);
      if ((wx - cx) * (wx - cx) + (wz - cz) * (wz - cz) > radiusSq) continue;
      return { x: wx, z: wz };
    }
    return null;
  }

  private hasOpenSpace(x: number, z: number, radius: number): boolean {
    if (radius <= 0) return true;
    const r2 = radius * radius;
    const step = Math.min(0.5, Math.max(0.25, radius / 3));
    for (let dz = -radius; dz <= radius + 1e-9; dz += step) {
      for (let dx = -radius; dx <= radius + 1e-9; dx += step) {
        if (dx * dx + dz * dz > r2) continue;
        if (this.isBlockedWorld(x + dx, z + dz)) return false;
      }
    }
    return true;
  }

  /**
   * Pick a random walkable cell within `radius`, biased toward gentle forward
   * turns from `facingYaw` and toward targets with open ground around them.
   * Falls back to the least-reversal walkable tile if no forward candidate exists.
   */
  public pickRandomWalkableToward(
    cx: number,
    cz: number,
    radius: number,
    facingYaw: number,
    options: WanderTargetOptions = {}
  ): NavWaypoint | null {
    const maxTurn = options.maxTurnAngle ?? DEFAULT_WANDER_MAX_TURN_ANGLE;
    const attempts = Math.max(8, options.attempts ?? DEFAULT_WANDER_ATTEMPTS);
    const openRadius = options.openSpaceRadius ?? DEFAULT_WANDER_OPEN_SPACE_RADIUS;
    const gentleBias = options.biasGentleAngles ?? true;
    const gentleMin = (30 * Math.PI) / 180;

    interface Candidate {
      wp: NavWaypoint;
      delta: number;
      open: boolean;
      weight: number;
    }

    const cix = this.worldToCellX(cx);
    const ciy = this.worldToCellZ(cz);
    const rCell = Math.ceil(radius / this.cellSize);
    const radiusSq = radius * radius;
    const span = 2 * rCell + 1;
    const forward: Candidate[] = [];
    const any: Candidate[] = [];

    for (let i = 0; i < attempts; i++) {
      const ix = cix + (Math.floor(Math.random() * span) - rCell);
      const iy = ciy + (Math.floor(Math.random() * span) - rCell);
      if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.depth) continue;
      if (this.blocked[this.idx(ix, iy)]) continue;
      const wx = this.cellToWorldX(ix);
      const wz = this.cellToWorldZ(iy);
      if ((wx - cx) * (wx - cx) + (wz - cz) * (wz - cz) > radiusSq) continue;

      const delta = normalizeYawAngle(Math.atan2(wz - cz, wx - cx) - facingYaw);
      const absDelta = Math.abs(delta);
      const candidate: Candidate = {
        wp: { x: wx, z: wz },
        delta,
        open: absDelta <= maxTurn && this.hasOpenSpace(wx, wz, openRadius),
        weight: 1
      };
      any.push(candidate);
      if (absDelta <= maxTurn) {
        if (gentleBias) {
          // Gentle 30–110° turns get a bonus; straight-ahead stays allowed.
          candidate.weight += absDelta >= gentleMin ? 2 : 0.5;
        }
        forward.push(candidate);
      }
    }

    const chooseWeighted = (list: Candidate[]): NavWaypoint | null => {
      let total = 0;
      for (const c of list) total += c.weight;
      if (total <= 0) return null;
      let roll = Math.random() * total;
      for (const c of list) {
        roll -= c.weight;
        if (roll <= 0) return c.wp;
      }
      return list[list.length - 1].wp;
    };

    const openForward = forward.filter((c) => c.open);
    if (openForward.length > 0) return chooseWeighted(openForward);
    if (forward.length > 0) return chooseWeighted(forward);

    // Fully enclosed / no forward candidate: take the least reversal available
    // so the creature still moves instead of wedging in place.
    let best = any[0];
    for (const c of any) {
      if (Math.abs(c.delta) < Math.abs(best.delta)) best = c;
    }
    return best ? best.wp : null;
  }
}
