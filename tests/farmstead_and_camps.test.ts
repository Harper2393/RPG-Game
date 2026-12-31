// @vitest-environment jsdom
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENEMIES_DATA } from '../src/data/enemiesData';
import { startCombat, stepCombatTick } from '../src/engine/combat';
import { createInitialGameState } from '../src/engine/state';
import type { ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import { SceneShell, type SceneInteraction, KEEP_HALF_X, NORTH_WALL_Z, SOUTH_WALL_Z } from '../src/renderer/SceneShell';
import { WorldCollisionSystem, type WorldCollider } from '../src/renderer/WorldCollision';
import {
  ALLOWED_CAMP_ENEMY_IDS,
  buildEcosystemClusters,
  CAMP_MONSTER_SPAWNS,
  FARMSTEAD_SPEC,
  WORLD_CAMP_SPECS,
  type CampMonsterSpawnSpec,
  type EcosystemAmbientNpcSpec,
  type EcosystemClusterContext
} from '../src/world/ecosystemClusters';
import { NavGrid } from '../src/world/NavGrid';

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

function fakeContext(): {
  ctx: EcosystemClusterContext;
  spawnedNpcs: EcosystemAmbientNpcSpec[];
  interactions: SceneInteraction[];
} {
  const spawnedNpcs: EcosystemAmbientNpcSpec[] = [];
  const interactions: SceneInteraction[] = [];
  const ctx: EcosystemClusterContext = {
    scene: new THREE.Scene(),
    worldCollision: new WorldCollisionSystem({ minX: -170, maxX: 170, minZ: -170, maxZ: 170 }),
    textures: { getFoliage: () => null } as unknown as ProceduralTextureLibrary,
    castShadowMesh: <T extends THREE.Mesh>(m: T): T => {
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    },
    registerInteractive: (_object: THREE.Object3D, interaction: SceneInteraction) => {
      interactions.push(interaction);
    },
    addContactShadow: () => null,
    getTerrainHeight: () => 0,
    spawnAmbientNpc: (spec) => {
      spawnedNpcs.push(spec);
    }
  };
  return { ctx, spawnedNpcs, interactions };
}

function seqRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx += 1;
    return val;
  };
}

describe('Farmstead, inland camps & Dawnport coast — declarative specs & build manifest', () => {
  it('builds all 8 sites with unique collider IDs and spawns Farmer Rowan', () => {
    const { ctx, spawnedNpcs } = fakeContext();
    const manifest = buildEcosystemClusters(ctx);

    const expectedSites = [
      'farmstead',
      'goblin_camp',
      'ruined_barrow',
      'wolf_den',
      'rat_warren',
      'kings_road_ambush',
      'smugglers_cove',
      'tide_flats'
    ];
    expect(manifest.sites.map((s) => s.id).sort()).toEqual([...expectedSites].sort());

    const seenColliderIds = new Set<string>();
    for (const site of manifest.sites) {
      expect(site.propCount, site.id).toBeGreaterThan(0);
      expect(site.colliderIds.length, site.id).toBeGreaterThan(0);
      for (const cid of site.colliderIds) {
        expect(seenColliderIds.has(cid), `duplicate collider id ${cid}`).toBe(false);
        seenColliderIds.add(cid);
      }
    }

    expect(manifest.farmerNpcId).toBe('oakhaven_farmer_rowan');
    expect(spawnedNpcs).toHaveLength(1);
    expect(spawnedNpcs[0].id).toBe('oakhaven_farmer_rowan');
    expect(spawnedNpcs[0].name).toBe('Farmer Rowan');
  });

  it('uses ONLY allowed existing enemy IDs and unique spawn IDs', () => {
    const allowed = new Set<string>(ALLOWED_CAMP_ENEMY_IDS);
    const dataIds = new Set(ENEMIES_DATA.map((e) => e.id));
    const spawnIds = new Set<string>();

    for (const s of CAMP_MONSTER_SPAWNS) {
      expect(allowed.has(s.enemyId), `disallowed enemyId ${s.enemyId}`).toBe(true);
      expect(dataIds.has(s.enemyId), `missing enemy data for ${s.enemyId}`).toBe(true);
      expect(spawnIds.has(s.spawnId), `duplicate spawnId ${s.spawnId}`).toBe(false);
      spawnIds.add(s.spawnId);
    }

    // Every site in FARMSTEAD_SPEC + WORLD_CAMP_SPECS has at least 2 spawns
    for (const siteId of [FARMSTEAD_SPEC.id, ...WORLD_CAMP_SPECS.map((s) => s.id)]) {
      const spawns = CAMP_MONSTER_SPAWNS.filter((s) => s.siteId === siteId);
      expect(spawns.length, `site ${siteId} spawns`).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps both pasture gates wide (>= 3.0u clear) and roam radii strictly inside their pens', () => {
    for (const pen of [FARMSTEAD_SPEC.cowPen, FARMSTEAD_SPEC.chickenPen]) {
      const postToPost = pen.gateZMax - pen.gateZMin;
      expect(postToPost - 0.32, `${pen.id} clear gate width`).toBeGreaterThanOrEqual(3.0);
      expect(pen.gateClearWidth, `${pen.id} declared clear gate width`).toBeGreaterThanOrEqual(3.0);

      const penSpawns = CAMP_MONSTER_SPAWNS.filter(
        (s) => s.siteId === 'farmstead' && s.enemyId === pen.animalType
      );
      expect(penSpawns.length).toBeGreaterThanOrEqual(3);

      for (const s of penSpawns) {
        expect(s.radius, s.spawnId).toBeGreaterThanOrEqual(3.0);
        // Stay strictly inside the fenced perimeter
        expect(s.x - s.radius, `${s.spawnId} west`).toBeGreaterThan(pen.minX + 0.25);
        expect(s.x + s.radius, `${s.spawnId} east`).toBeLessThan(pen.maxX - 0.25);
        expect(s.z - s.radius, `${s.spawnId} north`).toBeGreaterThan(pen.minZ + 0.25);
        expect(s.z + s.radius, `${s.spawnId} south`).toBeLessThan(pen.maxZ - 0.25);
        // Stay strictly clear of the recessed water trough box
        const tr = pen.trough;
        const dx = Math.max(Math.abs(s.x - tr.x) - tr.halfW, 0);
        const dz = Math.max(Math.abs(s.z - tr.z) - tr.halfD, 0);
        expect(Math.hypot(dx, dz), `${s.spawnId} clear of trough`).toBeGreaterThanOrEqual(s.radius - 0.25);
      }
    }
  });
});

describe('Farmstead, inland camps & Dawnport coast — SceneShell integration', () => {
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

  it('mounts every camp/pen monster with unique spawnIds on dry, unobstructed, NavGrid-walkable ground', () => {
    const monsters = shell.getMonsters();
    const allIds = new Set<string>();
    for (const m of monsters) {
      expect(allIds.has(m.spawnId), `duplicate SceneShell spawnId ${m.spawnId}`).toBe(false);
      allIds.add(m.spawnId);
    }

    const colliders = shell.getColliders();
    const wc = shell.getWorldCollision();
    const navGrid = (shell as unknown as { navGrid: NavGrid }).navGrid;
    expect(navGrid).toBeDefined();

    for (const spec of CAMP_MONSTER_SPAWNS) {
      const live = monsters.find((m) => m.spawnId === spec.spawnId);
      expect(live, `missing mounted monster ${spec.spawnId}`).toBeDefined();
      expect(live!.enemyId).toBe(spec.enemyId);
      expect(live!.homeX).toBeCloseTo(spec.x);
      expect(live!.homeZ).toBeCloseTo(spec.z);
      expect(wc.isWaterBlocked(spec.x, spec.z, 0.45), `${spec.spawnId} must be dry land`).toBe(false);

      let minClearance = Infinity;
      for (const c of colliders) {
        minClearance = Math.min(minClearance, distToCollider(spec.x, spec.z, c));
      }
      expect(minClearance, `${spec.spawnId} collider clearance`).toBeGreaterThanOrEqual(0.65);
      expect(navGrid.isWalkable(spec.x, spec.z), `${spec.spawnId} NavGrid walkable`).toBe(true);
    }
  });

  it('registers all 8 site colliders uniquely and keeps pasture gates open & walkable', () => {
    const colliders = shell.getColliders();
    const idCount = new Map<string, number>();
    for (const c of colliders) {
      if (!c.id) continue;
      idCount.set(c.id, (idCount.get(c.id) ?? 0) + 1);
    }

    // Spot-check key structural colliders from every site
    const requiredIds = [
      'farmstead_farmhouse',
      'farmstead_hay_stack_nw',
      'farmstead_hay_stack_sw',
      'farmstead_cow_pen_trough',
      'farmstead_chicken_pen_trough',
      'farmstead_chicken_coop',
      'goblin_camp_campfire',
      'goblin_camp_tent_w',
      'goblin_camp_barricade_nw',
      'ruined_barrow_tower',
      'ruined_barrow_arch_w',
      'ruined_barrow_arch_e',
      'ruined_barrow_crypt',
      'wolf_den_crag_2',
      'wolf_den_log',
      'rat_warren_wall_n',
      'rat_warren_barrel',
      'rat_warren_mound_0',
      'kings_road_wagon',
      'kings_road_spill_crates',
      'kings_road_spill_barrel',
      'smugglers_cove_crates',
      'smugglers_cove_shelter',
      'smugglers_cove_mooring',
      'smugglers_cove_campfire',
      'tide_flats_driftwood_0',
      'tide_flats_stone_0'
    ];
    for (const id of requiredIds) {
      expect(idCount.get(id), `expected unique collider ${id}`).toBe(1);
    }

    // Both pasture gates must be unobstructed & NavGrid-walkable straight through
    const wc = shell.getWorldCollision();
    const navGrid = (shell as unknown as { navGrid: NavGrid }).navGrid;
    for (const pen of [FARMSTEAD_SPEC.cowPen, FARMSTEAD_SPEC.chickenPen]) {
      const gateMidZ = (pen.gateZMin + pen.gateZMax) * 0.5;
      expect(navGrid.isWalkable(pen.minX, gateMidZ), `${pen.id} gate center walkable`).toBe(true);
      const step = wc.resolveMovement(pen.minX - 2.2, gateMidZ, pen.minX + 2.2, gateMidZ, 0.45);
      expect(step.blocked, `${pen.id} gate passable`).toBe(false);
      expect(step.x).toBeGreaterThan(pen.minX + 1.8);
    }

    // Structure centers themselves must be blocked in NavGrid (proving post-cluster rebake)
    expect(navGrid.isWalkable(FARMSTEAD_SPEC.farmhouse.x, FARMSTEAD_SPEC.farmhouse.z)).toBe(false);
    // The Goblin Encampment moved deep into the wilds: old site near the farmstead is open,
    // the new campfire location is blocked.
    expect(navGrid.isWalkable(-44.0, -42.0)).toBe(true);
    const fire = colliders.find((c) => c.id === 'goblin_camp_campfire' && c.kind === 'circle');
    expect(fire).toBeDefined();
    if (fire?.kind === 'circle') {
      expect(fire.x).toBeCloseTo(-110.0);
      expect(fire.z).toBeCloseTo(-70.0);
      expect(navGrid.isWalkable(fire.x, fire.z)).toBe(false);
    }
    expect(navGrid.isWalkable(-110.0, -70.0)).toBe(false); // Goblin campfire (new wilds location)
    expect(navGrid.isWalkable(40.5, -8.2)).toBe(false); // Overturned King's Road wagon
    expect(navGrid.isWalkable(156.2, -55.4)).toBe(false); // Smuggler crate stack
  });

  it("keeps King's Road main corridor passable past the overturned ambush wagon", () => {
    const wc = shell.getWorldCollision();
    const navGrid = (shell as unknown as { navGrid: NavGrid }).navGrid;

    // Road center near x=40.5 sits around z=-3.4 (keep lane z in [-5.2, -1.5] clear)
    for (const x of [36.0, 38.0, 40.5, 42.5, 44.5]) {
      expect(navGrid.isWalkable(x, -3.4), `King's Road walkable at (${x}, -3.4)`).toBe(true);
    }
    const move = wc.resolveMovement(35.0, -3.2, 46.0, -3.8, 0.45);
    expect(move.blocked, "King's Road corridor must not be blocked").toBe(false);
    expect(move.x).toBeGreaterThan(45.5);

    const path = navGrid.findPath(33.0, -2.8, 48.0, -4.0);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    for (const wp of path!) {
      expect(navGrid.isWalkable(wp.x, wp.z)).toBe(true);
    }
  });

  /** Distance from a point to the farmstead fence rectangle (pens sit inside it). */
  function distToFarmstead(x: number, z: number): number {
    const b = FARMSTEAD_SPEC.bounds;
    const dx = Math.max(b.minX - x, 0, x - b.maxX);
    const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
    return Math.hypot(dx, dz);
  }

  it('keeps every hostile camp spawn well clear of the farmstead, pens, and keep gates', () => {
    // North/south gate arches plus the east/west gatehouse positions on the keep walls.
    const gates = [
      { x: 0, z: NORTH_WALL_Z },
      { x: 0, z: SOUTH_WALL_Z },
      { x: KEEP_HALF_X, z: -0.5 },
      { x: -KEEP_HALF_X, z: -0.5 }
    ];
    const hostile = CAMP_MONSTER_SPAWNS.filter(
      (s) => s.enemyId !== 'meadow_cow' && s.enemyId !== 'chicken'
    );
    expect(hostile.length).toBeGreaterThan(0);
    for (const s of hostile) {
      // Spawn point itself is outside an 8-unit buffer around the whole farmstead.
      expect(distToFarmstead(s.x, s.z), `${s.spawnId} clear of farmstead`).toBeGreaterThanOrEqual(8.0);
      // Even at the edge of its roam radius it cannot reach the farmstead fence.
      expect(distToFarmstead(s.x, s.z) - s.radius, `${s.spawnId} roam clear of farmstead`).toBeGreaterThanOrEqual(
        5.0
      );
      // And well clear of every Oakhaven Keep gate.
      for (const g of gates) {
        expect(
          Math.hypot(s.x - g.x, s.z - g.z),
          `${s.spawnId} clear of keep gate`
        ).toBeGreaterThanOrEqual(8.0);
      }
    }
  });

  it('spaces camp spawns apart so enemies patrol without clumping', () => {
    const bySite = new Map<string, CampMonsterSpawnSpec[]>();
    for (const s of CAMP_MONSTER_SPAWNS) {
      if (s.enemyId === 'meadow_cow' || s.enemyId === 'chicken') continue;
      const arr = bySite.get(s.siteId) ?? [];
      arr.push(s);
      bySite.set(s.siteId, arr);
    }
    expect([...bySite.keys()].sort()).toEqual([
      'goblin_camp',
      'kings_road_ambush',
      'rat_warren',
      'ruined_barrow',
      'smugglers_cove',
      'tide_flats',
      'wolf_den'
    ].sort());
    const spacedSites = new Set([
      'goblin_camp',
      'ruined_barrow',
      'wolf_den',
      'rat_warren',
      'kings_road_ambush',
      'smugglers_cove'
    ]);
    for (const siteId of spacedSites) {
      const spawns = bySite.get(siteId) ?? [];
      expect(spawns.length, `site ${siteId} has spawns`).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < spawns.length; i++) {
        for (let j = i + 1; j < spawns.length; j++) {
          const a = spawns[i];
          const b = spawns[j];
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          expect(d, `${siteId}: ${a.spawnId} vs ${b.spawnId}`).toBeGreaterThanOrEqual(a.radius + b.radius + 0.5);
        }
      }
    }
  });

  it('spawns Farmer Rowan near the Oakhaven Farmstead on walkable ground', () => {
    const ambient = (shell as unknown as { ambientNpcs: Array<{ id: string; homeX: number; homeZ: number; radius: number }> }).ambientNpcs;
    const rowan = ambient.find((n) => n.id === 'oakhaven_farmer_rowan');
    expect(rowan).toBeDefined();
    expect(rowan!.homeX).toBeCloseTo(FARMSTEAD_SPEC.farmerNpc.x);
    expect(rowan!.homeZ).toBeCloseTo(FARMSTEAD_SPEC.farmerNpc.z);

    const navGrid = (shell as unknown as { navGrid: NavGrid }).navGrid;
    expect(navGrid.isWalkable(rowan!.homeX, rowan!.homeZ)).toBe(true);
  });

  it('keeps Dawnport coast sites clear of city avenues and off the water', () => {
    const wc = shell.getWorldCollision();
    const coastSpawns = CAMP_MONSTER_SPAWNS.filter(
      (s) => s.siteId === 'smugglers_cove' || s.siteId === 'tide_flats'
    );
    expect(coastSpawns).toHaveLength(5);
    for (const s of coastSpawns) {
      // East Avenue occupies x in [135, 145]; east wall starts at x >= 158.8
      expect(s.x, `${s.spawnId} east of East Avenue`).toBeGreaterThan(145.5);
      expect(s.x, `${s.spawnId} west of east wall`).toBeLessThan(158.0);
      // South Cross Avenue occupies z in [37, 47]
      const onSouthCross = s.z >= 37 && s.z <= 47;
      expect(onSouthCross, `${s.spawnId} off South Cross Avenue`).toBe(false);
      // North Cross Avenue occupies z in [-35, -25]
      const onNorthCross = s.z >= -35 && s.z <= -25;
      expect(onNorthCross, `${s.spawnId} off North Cross Avenue`).toBe(false);
      expect(wc.isWaterBlocked(s.x, s.z, 0.45), `${s.spawnId} on dry land`).toBe(false);
    }
  });

  it('supports OSRS fresh-spawn death & home-coordinate respawn on camp/pen spawns', () => {
    const state = createInitialGameState();
    state.skills.attack = { level: 50, xp: 99999 };
    state.skills.strength = { level: 70, xp: 99999 };

    const farmChicken = shell.getMonsters().find((m) => m.spawnId === 'farm_chicken_1')!;
    expect(farmChicken).toBeDefined();
    // Move away from home before killing
    farmChicken.curX = -46.0;
    farmChicken.curZ = 10.0;

    startCombat(state, 'chicken', 'farm_chicken_1');
    stepCombatTick(state, seqRng([0.0, 0.99]));
    expect(state.killCounts.chicken).toBeGreaterThanOrEqual(1);

    shell.syncState(state);
    expect(state.worldEnemies['farm_chicken_1']?.currentHp).toBe(0);
    expect(state.worldEnemies['farm_chicken_2']).toBeUndefined();
    expect(farmChicken.isDead).toBe(true);
    expect(farmChicken.rig.root.visible).toBe(false);
    expect(farmChicken.respawnTimer).toBeGreaterThan(0);

    const prevGen = farmChicken.spawnGeneration;
    // Fast-forward past the low-level (~15s) respawn timer through the live render loop
    farmChicken.respawnTimer = 0.05;
    shell.render(100);

    expect(farmChicken.isDead).toBe(false);
    expect(farmChicken.rig.root.visible).toBe(true);
    expect(farmChicken.curX).toBeCloseTo(farmChicken.homeX);
    expect(farmChicken.curZ).toBeCloseTo(farmChicken.homeZ);
    expect(farmChicken.spawnGeneration).toBe(prevGen + 1);
    expect(farmChicken.respawnTimer).toBe(-1);
  });
});
