export interface CircleCollider {
  kind: 'circle';
  id?: string;
  tag: string;
  x: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  kind: 'box';
  id?: string;
  tag: string;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotY?: number;
}

export type WorldCollider = CircleCollider | BoxCollider;

export interface DeckEntryZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WalkableDeck {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  deckY: number;
  /** Areas where actors are allowed to step between the deck and shore/terrain. */
  entryZones: DeckEntryZone[];
}

export interface ResolveMovementResult {
  x: number;
  z: number;
  blocked: boolean;
  hitTag?: string;
}

export interface WorldCollisionOptions {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Returns true if the world point (x, z) is underwater/blocked when off any walkable deck. */
  isTerrainWater?: (x: number, z: number) => boolean;
}

const MAX_SUBSTEP = 0.18;

export class WorldCollisionSystem {
  public readonly minX: number;
  public readonly maxX: number;
  public readonly minZ: number;
  public readonly maxZ: number;

  private readonly colliders: WorldCollider[] = [];
  private readonly decks: WalkableDeck[] = [];
  private readonly isTerrainWaterFn: (x: number, z: number) => boolean;

  constructor(options: WorldCollisionOptions) {
    this.minX = options.minX;
    this.maxX = options.maxX;
    this.minZ = options.minZ;
    this.maxZ = options.maxZ;
    this.isTerrainWaterFn = options.isTerrainWater ?? (() => false);
  }

  public addCircle(x: number, z: number, radius: number, tag: string, id?: string): CircleCollider {
    const col: CircleCollider = {
      kind: 'circle',
      id,
      tag,
      x,
      z,
      radius: Math.max(0.05, radius)
    };
    this.colliders.push(col);
    return col;
  }

  public addBox(
    cx: number,
    cz: number,
    halfW: number,
    halfD: number,
    tag: string,
    rotY = 0,
    id?: string
  ): BoxCollider {
    const col: BoxCollider = {
      kind: 'box',
      id,
      tag,
      cx,
      cz,
      halfW: Math.max(0.04, halfW),
      halfD: Math.max(0.04, halfD),
      rotY
    };
    this.colliders.push(col);
    return col;
  }

  public addWalkableDeck(deck: WalkableDeck): WalkableDeck {
    this.decks.push(deck);
    return deck;
  }

  public getColliders(): readonly WorldCollider[] {
    return this.colliders;
  }

  public getWalkableDecks(): readonly WalkableDeck[] {
    return this.decks;
  }

  public clear(): void {
    this.colliders.length = 0;
    this.decks.length = 0;
  }

  public findWalkableDeck(x: number, z: number, pad = 0): WalkableDeck | null {
    for (let i = 0; i < this.decks.length; i++) {
      const d = this.decks[i];
      if (x >= d.minX - pad && x <= d.maxX + pad && z >= d.minZ - pad && z <= d.maxZ + pad) {
        return d;
      }
    }
    return null;
  }

  public isOnWalkableDeck(x: number, z: number): boolean {
    return this.findWalkableDeck(x, z, 0) !== null;
  }

  private isInDeckEntryZone(deck: WalkableDeck, x: number, z: number, pad = 0.05): boolean {
    for (let i = 0; i < deck.entryZones.length; i++) {
      const ez = deck.entryZones[i];
      if (x >= ez.minX - pad && x <= ez.maxX + pad && z >= ez.minZ - pad && z <= ez.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns true if placing an actor centered at (x, z) with given radius would enter water
   * while outside any walkable wooden deck/bridge.
   */
  public isWaterBlocked(x: number, z: number, radius = 0.35): boolean {
    if (this.findWalkableDeck(x, z, 0.02)) return false;
    if (this.isTerrainWaterFn(x, z)) return true;
    const probe = Math.max(0.05, radius * 0.72);
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const px = x + Math.cos(ang) * probe;
      const pz = z + Math.sin(ang) * probe;
      if (this.findWalkableDeck(px, pz, 0.02)) continue;
      if (this.isTerrainWaterFn(px, pz)) return true;
    }
    return false;
  }

  private circleBoxOverlap(
    x: number,
    z: number,
    radius: number,
    box: BoxCollider
  ): { overlap: boolean; pushX: number; pushZ: number } {
    const rot = box.rotY ?? 0;
    const dx = x - box.cx;
    const dz = z - box.cz;

    let lx = dx;
    let lz = dz;
    let cosR = 1;
    let sinR = 0;
    if (Math.abs(rot) > 1e-4) {
      cosR = Math.cos(rot);
      sinR = Math.sin(rot);
      // Transform world delta into box local space (inverse Y rotation)
      lx = dx * cosR - dz * sinR;
      lz = dx * sinR + dz * cosR;
    }

    const clampedX = Math.max(-box.halfW, Math.min(box.halfW, lx));
    const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, lz));
    const diffX = lx - clampedX;
    const diffZ = lz - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq >= radius * radius) {
      return { overlap: false, pushX: 0, pushZ: 0 };
    }

    let lPushX = 0;
    let lPushZ = 0;

    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const pen = radius - dist;
      lPushX = (diffX / dist) * pen;
      lPushZ = (diffZ / dist) * pen;
    } else {
      // Center lies inside the box: push out along nearest edge
      const penX = box.halfW + radius - Math.abs(lx);
      const penZ = box.halfD + radius - Math.abs(lz);
      if (penX < penZ) {
        lPushX = lx >= 0 ? penX : -penX;
      } else {
        lPushZ = lz >= 0 ? penZ : -penZ;
      }
    }

    if (Math.abs(rot) > 1e-4) {
      const wPushX = lPushX * cosR + lPushZ * sinR;
      const wPushZ = -lPushX * sinR + lPushZ * cosR;
      return { overlap: true, pushX: wPushX, pushZ: wPushZ };
    }
    return { overlap: true, pushX: lPushX, pushZ: lPushZ };
  }

  public isPointBlockedByCollider(x: number, z: number, radius = 0.35): string | null {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.kind === 'circle') {
        const dx = x - c.x;
        const dz = z - c.z;
        const minD = c.radius + radius;
        if (dx * dx + dz * dz < minD * minD - 1e-6) {
          return c.tag;
        }
      } else {
        const res = this.circleBoxOverlap(x, z, radius, c);
        if (res.overlap) {
          return c.tag;
        }
      }
    }
    return null;
  }

  public isPointWalkable(x: number, z: number, radius = 0.55): boolean {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return false;
    if (this.isWaterBlocked(x, z, radius)) return false;
    if (this.isPointBlockedByCollider(x, z, radius) !== null) return false;
    return true;
  }

  /**
   * True if the line segment from (x1, z1) to (x2, z2) stays walkable for an
   * actor of the given radius, sampled at regular intervals. Used by A* path
   * smoothing / corner-cutting checks so a smoothed path never cuts through a
   * wall, fence, rock, tree, or building corner.
   */
  public isSegmentWalkable(x1: number, z1: number, x2: number, z2: number, radius = 0.55): boolean {
    if (!this.isPointWalkable(x1, z1, radius) || !this.isPointWalkable(x2, z2, radius)) return false;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return true;
    const step = Math.min(0.25, Math.max(0.05, radius * 0.5));
    const steps = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.isPointWalkable(x1 + dx * t, z1 + dz * t, radius)) return false;
    }
    return true;
  }

  private pushOutOfColliders(
    x: number,
    z: number,
    radius: number
  ): { x: number; z: number; hit: boolean; hitTag?: string } {
    let cx = x;
    let cz = z;
    let hit = false;
    let hitTag: string | undefined;

    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (c.kind === 'circle') {
          const dx = cx - c.x;
          const dz = cz - c.z;
          const distSq = dx * dx + dz * dz;
          const minD = c.radius + radius;
          if (distSq < minD * minD) {
            const dist = Math.sqrt(distSq);
            if (dist > 1e-6) {
              const pen = minD - dist + 0.001;
              cx += (dx / dist) * pen;
              cz += (dz / dist) * pen;
            } else {
              cx += minD + 0.001;
            }
            hit = true;
            hitTag = hitTag ?? c.tag;
            moved = true;
          }
        } else {
          const res = this.circleBoxOverlap(cx, cz, radius, c);
          if (res.overlap) {
            cx += res.pushX * 1.01;
            cz += res.pushZ * 1.01;
            hit = true;
            hitTag = hitTag ?? c.tag;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    return { x: cx, z: cz, hit, hitTag };
  }

  private isDeckTransitionAllowed(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
    const fromDeck = this.findWalkableDeck(fromX, fromZ, 0.04);
    const toDeck = this.findWalkableDeck(toX, toZ, 0.04);

    if (fromDeck && toDeck) return true;
    if (!fromDeck && !toDeck) return true;

    if (fromDeck && !toDeck) {
      // Leaving a deck onto terrain is only permitted inside an open entry zone
      return (
        this.isInDeckEntryZone(fromDeck, fromX, fromZ, 0.35) &&
        this.isInDeckEntryZone(fromDeck, toX, toZ, 0.45)
      );
    }

    if (!fromDeck && toDeck) {
      // Entering a deck from terrain is only permitted inside an open entry zone
      return (
        this.isInDeckEntryZone(toDeck, toX, toZ, 0.35) &&
        this.isInDeckEntryZone(toDeck, fromX, fromZ, 0.45)
      );
    }

    return true;
  }

  private singleStep(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    actorRadius: number
  ): ResolveMovementResult {
    const clampedX = Math.max(this.minX, Math.min(this.maxX, toX));
    const clampedZ = Math.max(this.minZ, Math.min(this.maxZ, toZ));
    let blocked = clampedX !== toX || clampedZ !== toZ;
    let hitTag: string | undefined = blocked ? 'world_bound' : undefined;

    // 1. Try direct candidate with collider push-out
    const pushed = this.pushOutOfColliders(clampedX, clampedZ, actorRadius);
    let candX = Math.max(this.minX, Math.min(this.maxX, pushed.x));
    let candZ = Math.max(this.minZ, Math.min(this.maxZ, pushed.z));
    if (pushed.hit) {
      blocked = true;
      hitTag = hitTag ?? pushed.hitTag;
    }

    const deckOk = this.isDeckTransitionAllowed(fromX, fromZ, candX, candZ);
    const waterOk = !this.isWaterBlocked(candX, candZ, actorRadius);

    if (deckOk && waterOk) {
      // Also guard against pushing *through* a deck edge into water
      return { x: candX, z: candZ, blocked, hitTag };
    }

    // 2. Slide along X only
    const slideXPush = this.pushOutOfColliders(clampedX, fromZ, actorRadius);
    const sx = Math.max(this.minX, Math.min(this.maxX, slideXPush.x));
    const sz = Math.max(this.minZ, Math.min(this.maxZ, slideXPush.z));
    if (
      this.isDeckTransitionAllowed(fromX, fromZ, sx, sz) &&
      !this.isWaterBlocked(sx, sz, actorRadius)
    ) {
      return {
        x: sx,
        z: sz,
        blocked: true,
        hitTag: !deckOk ? 'deck_rail' : 'water'
      };
    }

    // 3. Slide along Z only
    const slideZPush = this.pushOutOfColliders(fromX, clampedZ, actorRadius);
    const zx = Math.max(this.minX, Math.min(this.maxX, slideZPush.x));
    const zz = Math.max(this.minZ, Math.min(this.maxZ, slideZPush.z));
    if (
      this.isDeckTransitionAllowed(fromX, fromZ, zx, zz) &&
      !this.isWaterBlocked(zx, zz, actorRadius)
    ) {
      return {
        x: zx,
        z: zz,
        blocked: true,
        hitTag: !deckOk ? 'deck_rail' : 'water'
      };
    }

    return {
      x: fromX,
      z: fromZ,
      blocked: true,
      hitTag: !deckOk ? 'deck_rail' : 'water'
    };
  }

  /**
   * Sub-stepped movement resolution preventing tunneling through thin rails, walls, boulders,
   * and water boundaries.
   */
  public resolveMovement(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    actorRadius = 0.35
  ): ResolveMovementResult {
    const totalDx = toX - fromX;
    const totalDz = toZ - fromZ;
    const dist = Math.hypot(totalDx, totalDz);

    if (dist < 1e-6) {
      return { x: fromX, z: fromZ, blocked: false };
    }

    const steps = Math.max(1, Math.ceil(dist / MAX_SUBSTEP));
    const stepDx = totalDx / steps;
    const stepDz = totalDz / steps;
    let cx = fromX;
    let cz = fromZ;
    let anyBlocked = false;
    let lastTag: string | undefined;

    for (let i = 1; i <= steps; i++) {
      const targetX = cx + stepDx;
      const targetZ = cz + stepDz;
      const stepRes = this.singleStep(cx, cz, targetX, targetZ, actorRadius);
      if (stepRes.blocked) {
        anyBlocked = true;
        lastTag = stepRes.hitTag ?? lastTag;
      }
      if (Math.hypot(stepRes.x - cx, stepRes.z - cz) < 1e-5 && stepRes.blocked) {
        cx = stepRes.x;
        cz = stepRes.z;
        break;
      }
      cx = stepRes.x;
      cz = stepRes.z;
    }

    return { x: cx, z: cz, blocked: anyBlocked, hitTag: lastTag };
  }

  /**
   * Computes a walkable stand position outside any collider overlapping (targetX, targetZ),
   * approaching from (fromX, fromZ).
   */
  public findStandPointOutside(
    targetX: number,
    targetZ: number,
    fromX: number,
    fromZ: number,
    actorRadius = 0.35,
    extraClearance = 0.35
  ): { x: number; z: number } {
    let dirX = fromX - targetX;
    let dirZ = fromZ - targetZ;
    const dLen = Math.hypot(dirX, dirZ);
    if (dLen > 1e-4) {
      dirX /= dLen;
      dirZ /= dLen;
    } else {
      dirX = 0;
      dirZ = 1;
    }

    // Check if any collider overlaps the target point
    let bestRadius = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.kind === 'circle') {
        const dist = Math.hypot(targetX - c.x, targetZ - c.z);
        if (dist <= c.radius + 0.5) {
          bestRadius = Math.max(bestRadius, dist + c.radius + actorRadius + extraClearance);
        }
      } else {
        const res = this.circleBoxOverlap(targetX, targetZ, 0.35, c);
        if (res.overlap) {
          const approxR = Math.max(c.halfW, c.halfD) + actorRadius + extraClearance;
          bestRadius = Math.max(bestRadius, approxR);
        }
      }
    }

    if (bestRadius <= 0) {
      if (this.isPointWalkable(targetX, targetZ, actorRadius)) {
        return { x: targetX, z: targetZ };
      }
      bestRadius = actorRadius + extraClearance + 0.6;
    }

    // Try along the approach direction first, then fan out in angles
    const baseAngle = Math.atan2(dirZ, dirX);
    const angleOffsets = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, 2.35, -2.35, Math.PI];
    for (const rMult of [1.0, 1.25, 1.55]) {
      const r = bestRadius * rMult;
      for (const offset of angleOffsets) {
        const ang = baseAngle + offset;
        const px = Math.max(this.minX, Math.min(this.maxX, targetX + Math.cos(ang) * r));
        const pz = Math.max(this.minZ, Math.min(this.maxZ, targetZ + Math.sin(ang) * r));
        if (this.isPointWalkable(px, pz, actorRadius)) {
          return { x: px, z: pz };
        }
      }
    }

    return {
      x: Math.max(this.minX, Math.min(this.maxX, targetX + dirX * bestRadius)),
      z: Math.max(this.minZ, Math.min(this.maxZ, targetZ + dirZ * bestRadius))
    };
  }
}
