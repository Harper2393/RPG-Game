// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  createArchedGateway,
  createBlacksmithForge,
  createCastleTower,
  createConcaveGableRoofGeo,
  createCurtainWallSegment,
  createCurvedCanopyGeo,
  createFlaredSpireRoofGeo,
  createHippedRoofGeo,
  createMarketStall,
  createScallopedValanceGeo,
  createSteppedButtressGeo,
  createTimberFramedBuilding,
  createTurnedPostGeo,
  createVoussoirArchGeo
} from '../src/world/fantasyArchitecture';
import {
  ACTOR_RADIUS,
  EAST_ARCH_HALF_W,
  GATE_ARCH_HALF_W,
  KEEP_HALF_X,
  NORTH_WALL_Z,
  SOUTH_ARCH_HALF_W,
  SOUTH_WALL_Z,
  SceneShell
} from '../src/renderer/SceneShell';

const stoneMat = new THREE.MeshStandardMaterial({ color: '#988b78' });
const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#786e62' });
const plasterMat = new THREE.MeshStandardMaterial({ color: '#c7b699' });
const timberMat = new THREE.MeshStandardMaterial({ color: '#69462a' });
const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#442d1b' });
const roofMat = new THREE.MeshStandardMaterial({ color: '#615c75' });
const ironMat = new THREE.MeshStandardMaterial({ color: '#272a33' });
const goldMat = new THREE.MeshStandardMaterial({ color: '#cfa346' });
const glowMat = new THREE.MeshStandardMaterial({ color: '#ffe09c', emissive: '#ffaa38', emissiveIntensity: 2.3 });
const flameMat = new THREE.MeshStandardMaterial({ color: '#ffc66b', emissive: '#ff7b1c', emissiveIntensity: 2.4 });

describe('fantasyArchitecture procedural geometry builders', () => {
  it('builds valid non-degenerate helper geometries with normals', () => {
    const geos = [
      createSteppedButtressGeo(0.7, 3.2, 0.9),
      createFlaredSpireRoofGeo(2.0, 3.4, 12),
      createConcaveGableRoofGeo(4.0, 2.0, 6.0),
      createHippedRoofGeo(6.0, 4.0, 2.4),
      createVoussoirArchGeo(2.0, 2.6, 1.5, 8, true),
      createVoussoirArchGeo(2.0, 2.6, 1.5, 8, false),
      createTurnedPostGeo(2.3, 0.07),
      createCurvedCanopyGeo(0.55, 1.8, 0.28),
      createScallopedValanceGeo(2.8, 0.22, 7)
    ];
    for (const g of geos) {
      expect(g.attributes.position.count).toBeGreaterThan(12);
      expect(g.attributes.normal).toBeDefined();
    }
  });

  it('creates sculpted curtain wall segments grounded at y=0 for both X and Z axes', () => {
    const wallX = createCurtainWallSegment({
      length: 18.3,
      height: 4.4,
      thickness: 1.5,
      axis: 'x',
      stoneMat,
      darkStoneMat
    });
    expect(wallX.userData.archType).toBe('curtain_wall');
    wallX.updateMatrixWorld(true);
    const boxX = new THREE.Box3().setFromObject(wallX);
    expect(boxX.min.y).toBeCloseTo(0, 1);
    expect(boxX.max.x - boxX.min.x).toBeGreaterThanOrEqual(18.2);
    expect(boxX.max.y).toBeGreaterThan(4.4);

    const wallZ = createCurtainWallSegment({
      length: 12.8,
      height: 3.8,
      thickness: 1.5,
      axis: 'z',
      stoneMat,
      darkStoneMat
    });
    wallZ.updateMatrixWorld(true);
    const boxZ = new THREE.Box3().setFromObject(wallZ);
    expect(boxZ.max.z - boxZ.min.z).toBeGreaterThanOrEqual(12.7);
  });

  it('creates castle watchtowers with battered plinth, pilasters, windows, parapet, spire, finial, and pennant', () => {
    const tower = createCastleTower({
      radius: 2.0,
      height: 6.6,
      roofHeight: 3.6,
      stoneMat,
      darkStoneMat,
      roofMat,
      windowGlowMat: glowMat,
      metalMat: ironMat,
      goldMat,
      hasSpire: true,
      hasBanner: true,
      hasPennant: true,
      windowCount: 2,
      pilasterCount: 4
    });
    expect(tower.userData.archType).toBe('castle_tower');
    let meshCount = 0;
    tower.traverse((o) => {
      if (o instanceof THREE.Mesh) meshCount++;
    });
    expect(meshCount).toBeGreaterThanOrEqual(25);
    tower.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(tower);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeGreaterThan(10.0);
  });

  it('creates arched gateways keeping the walkable opening unobstructed', () => {
    for (const archStyle of ['pointed', 'rounded'] as const) {
      const gw = createArchedGateway({
        openingWidth: 6.4,
        openingHeight: 4.8,
        depth: 2.0,
        stoneMat,
        darkStoneMat,
        woodMat: timberMat,
        darkWoodMat: darkTimberMat,
        ironMat,
        archStyle,
        hasSidePilasters: true,
        hasPortcullis: true,
        hasOpenGateDoors: true,
        hasParapetCrest: true,
        bannerColor: '#7c242b'
      });
      expect(gw.userData.archType).toBe('arched_gateway');
      gw.updateMatrixWorld(true);

      // No mesh vertex inside the central walkable corridor [-2.5, +2.5] x [0.2, 2.0]
      let vertexInOpening = 0;
      const v = new THREE.Vector3();
      gw.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const pos = obj.geometry.attributes.position as THREE.BufferAttribute | undefined;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
          if (v.x > -2.5 && v.x < 2.5 && v.y > 0.2 && v.y < 2.0 && v.z > -0.8 && v.z < 0.8) {
            vertexInOpening++;
          }
        }
      });
      expect(vertexInOpening).toBe(0);
    }
  });

  it('creates Tudor timber-framed and dressed-stone buildings across all roof styles', () => {
    for (const roofStyle of ['gable', 'hipped', 'steep_spire'] as const) {
      const bldg = createTimberFramedBuilding({
        width: 6.0,
        depth: 4.4,
        height: 4.2,
        stories: 2,
        roofStyle,
        doorSide: 'front',
        hasChimney: true,
        hasAwning: true,
        hasWindows: true,
        hasJetty: true,
        wallStyle: roofStyle === 'steep_spire' ? 'dressed_stone' : 'timber_plaster',
        stoneMat,
        darkStoneMat,
        plasterMat,
        timberMat,
        darkTimberMat,
        roofMat,
        ironMat,
        windowGlowMat: glowMat
      });
      expect(bldg.userData.archType).toBe('timber_building');
      bldg.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bldg);
      expect(box.min.y).toBeCloseTo(0, 1);
      expect(box.max.y).toBeGreaterThan(5.8);
      let meshCount = 0;
      bldg.traverse((o) => {
        if (o instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThan(20);
    }
  });

  it('creates sculpted blacksmith forges with glowing flame bed and articulated bellows', () => {
    const depth = 1.6;
    const forge = createBlacksmithForge({
      width: 2.0,
      depth,
      height: 2.2,
      facing: '+z',
      stoneMat,
      darkStoneMat,
      woodMat: timberMat,
      darkWoodMat: darkTimberMat,
      ironMat,
      flameMat,
      hasBellows: true
    });
    expect(forge.userData.archType).toBe('blacksmith_forge');
    expect(forge.getObjectByName('forgeBellows')).toBeDefined();
    let flameZ = -Infinity;
    forge.traverse((o) => {
      if (o.userData?.isForgeFlame) flameZ = o.position.z;
    });
    // Must sit cleanly in front of the sloped body front face (zFront >= depth * 0.43)
    expect(flameZ).toBeGreaterThan(depth * 0.5);
    forge.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(forge);
    expect(box.min.y).toBeCloseTo(0, 1);

    // Verify hipped roof soffit normals point downward (-Y)
    const hip = createHippedRoofGeo(6.0, 4.0, 2.4);
    const nAttr = hip.attributes.normal as THREE.BufferAttribute;
    let downCount = 0;
    for (let i = 0; i < nAttr.count; i++) {
      if (nAttr.getY(i) < -0.9) downCount++;
    }
    expect(downCount).toBe(6); // 2 triangles * 3 vertices
  });

  it('creates sculpted medieval market stalls with turned posts, curved canopies, scalloped valances, and display crates', () => {
    const stall = createMarketStall({
      width: 2.6,
      depth: 1.4,
      height: 2.35,
      canopyColor: '#782a2a',
      stripeColor: '#cfc0a4',
      woodMat: timberMat,
      darkWoodMat: darkTimberMat,
      ironMat,
      glowMat,
      hasDisplayCrates: true,
      hasSideDrape: true,
      hasLanternHook: true
    });
    expect(stall.userData.archType).toBe('market_stall');
    let lathePosts = 0;
    stall.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.LatheGeometry) lathePosts++;
    });
    expect(lathePosts).toBe(4);
    stall.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(stall);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeGreaterThan(2.5);
  });
});

describe('SceneShell fantasy architecture integration', () => {
  it('mounts sculpted architecture across Oakhaven Keep and Dawnport while preserving all colliders and passable gates', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);

    try {
      const counts: Record<string, number> = {};
      shell.scene.traverse((obj) => {
        const archType = obj.userData?.archType;
        if (typeof archType === 'string') {
          counts[archType] = (counts[archType] ?? 0) + 1;
        }
      });

      // Keep (7) + Dawnport perimeter (6) = 13 curtain walls
      expect(counts.curtain_wall).toBeGreaterThanOrEqual(13);
      // Keep corners (4) + North gate (2) + East gate (2) + South gate (2) + Dawnport corners (4) + Keep gate (2) + LH plinth (1) = 17
      expect(counts.castle_tower).toBeGreaterThanOrEqual(17);
      // Keep N/E (2) + expansion interior/terrace (2) = 4 (standalone King's Road/west arches removed)
      expect(counts.arched_gateway).toBeGreaterThanOrEqual(4);
      // Bank + Tavern + Guildhall + cottages/buildings in Dawnport expansion
      expect(counts.timber_building).toBeGreaterThanOrEqual(24);
      // Oakhaven smithy + Dawnport main furnace + Artisan Quarter furnace
      expect(counts.blacksmith_forge).toBe(3);
      // Oakhaven (3) + Dawnport core (2) + Dawnport expansion (5)
      expect(counts.market_stall).toBe(10);

      // Verify zero regressions to WorldCollision IDs & footprints
      const col = shell.getWorldCollision();
      const ids = new Set(col.getColliders().map((c) => c.id).filter(Boolean));
      const requiredIds = [
        'north_wall_w',
        'north_wall_e',
        'west_wall',
        'east_wall_n',
        'east_wall_s',
        'south_wall_w',
        'south_wall_e',
        'tower_nw',
        'tower_ne',
        'tower_sw',
        'tower_se',
        'guildhall_bank',
        'bank_teller',
        'smelt_bronze_bar',
        'oakhaven_general',
        'market_bakery',
        'market_potions',
        'dawnport_tavern',
        'dawnport_guildhall',
        'dawnport_furnace',
        'dawnport_lighthouse',
        'dawnport_chandlery',
        'dawnport_armory',
        'dawnport_exp_tower_nw',
        'dawnport_exp_tower_ne',
        'dawnport_exp_tower_sw',
        'dawnport_exp_tower_se',
        'dawnport_exp_keep_gatehouse',
        'dawnport_exp_keep_tower_w',
        'dawnport_exp_keep_tower_e',
        'dawnport_exp_north_wall_w',
        'dawnport_exp_north_wall_e',
        'dawnport_exp_south_wall_w',
        'dawnport_exp_south_wall_e',
        'dawnport_exp_east_wall_n',
        'dawnport_exp_east_wall_s',
        'dawnport_exp_market_pavilion',
        'dawnport_exp_artisan_furnace',
        'dawnport_exp_stall_fishmonger',
        'dawnport_exp_stall_general',
        'dawnport_exp_stall_produce',
        'dawnport_exp_stall_market_west',
        'dawnport_exp_stall_artisan',
        'dawnport_exp_cottage_1',
        'dawnport_exp_cottage_13'
      ];
      for (const id of requiredIds) {
        expect(ids.has(id)).toBe(true);
      }

      // Verify passable Oakhaven Keep gatehouse openings
      expect(GATE_ARCH_HALF_W).toBeGreaterThanOrEqual(3.2);
      expect(EAST_ARCH_HALF_W).toBeGreaterThanOrEqual(3.2);
      expect(SOUTH_ARCH_HALF_W).toBeGreaterThanOrEqual(3.2);

      const northPass = col.resolveMovement(0, NORTH_WALL_Z + 3, 0, NORTH_WALL_Z - 3, ACTOR_RADIUS);
      expect(northPass.blocked).toBe(false);
      // Note: pre-existing oakhaven_plaque prop sits at (20.0, 0.0); gate opening |z| <= 3.2 is passable on both sides
      const eastPassS = col.resolveMovement(KEEP_HALF_X - 3, 1.8, KEEP_HALF_X + 3, 1.8, ACTOR_RADIUS);
      const eastPassN = col.resolveMovement(KEEP_HALF_X - 3, -1.8, KEEP_HALF_X + 3, -1.8, ACTOR_RADIUS);
      expect(eastPassS.blocked).toBe(false);
      expect(eastPassN.blocked).toBe(false);
      const southPass = col.resolveMovement(0, SOUTH_WALL_Z - 3, 0, SOUTH_WALL_Z + 3, ACTOR_RADIUS);
      expect(southPass.blocked).toBe(false);
    } finally {
      shell.dispose();
      container.remove();
      spy.mockRestore();
    }
  });
});
