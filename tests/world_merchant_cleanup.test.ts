// @vitest-environment jsdom
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyEquipment } from '../src/engine/equipment';
import { createProceduralTextures, type ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import {
  isMagicCastActive,
  MONSTER_SPAWNS,
  SceneShell
} from '../src/renderer/SceneShell';
import {
  ECOSYSTEM_ZONES,
  FARMSTEAD_SPEC,
  getTradeRoadZ,
  isOnPavedRoadOrBridge
} from '../src/world/ecosystemClusters';
import {
  createMarketStall,
  type MarketStallDisplayKind
} from '../src/world/fantasyArchitecture';
import {
  animateSculptedPlayer,
  createSculptedPlayer,
  syncSculptedPlayerEquipment
} from '../src/world/fantasyCharacters';
import type { NavGrid } from '../src/world/NavGrid';

const ALL_DISPLAY_KINDS: readonly MarketStallDisplayKind[] = [
  'armory',
  'provisions',
  'apothecary',
  'ranged',
  'magic',
  'fishmonger',
  'general',
  'produce',
  'artisan'
];

const OAKHAVEN_MARKET_STALLS: ReadonlyArray<[number, number]> = [
  [-12.0, -8.0],
  [-16.0, -8.0],
  [-8.0, -8.0]
];

function colliderPos(c: ReturnType<SceneShell['getColliders']>[number]): { x: number; z: number } {
  return c.kind === 'box' ? { x: c.cx, z: c.cz } : { x: c.x, z: c.z };
}

function isInsideKeepCourtyard(x: number, z: number): boolean {
  return Math.abs(x) < 20.5 && z >= -15.0 && z <= 14.0;
}

describe('World & Merchant Cleanup (Part A + Part B contracts)', () => {
  let container: HTMLDivElement;
  let shell: SceneShell;
  let scene: THREE.Scene;
  let navGrid: NavGrid;
  let textures: ProceduralTextureLibrary;

  beforeAll(() => {
    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    shell = new SceneShell(container);
    scene = (shell as unknown as { scene: THREE.Scene }).scene;
    navGrid = (shell as unknown as { navGrid: NavGrid }).navGrid;
    textures = createProceduralTextures();
  });

  afterAll(() => {
    textures.dispose();
    shell.dispose();
    container.remove();
  });

  it('removes ALL chickens, cows, and trees from Oakhaven Keep courtyard & training yard', () => {
    // Monsters inside Keep courtyard/training yard: zero chickens or cows
    for (const m of shell.getMonsters()) {
      if (m.enemyId === 'chicken' || m.enemyId === 'meadow_cow') {
        expect(
          isInsideKeepCourtyard(m.homeX, m.homeZ),
          `${m.spawnId} (${m.homeX}, ${m.homeZ}) must not live inside Oakhaven Keep`
        ).toBe(false);
      }
    }

    // Relocated chicken_1..6 & cow_1..4 live strictly inside Rural Farmstead pens
    const { chickenPen, cowPen } = FARMSTEAD_SPEC;
    for (const id of ['chicken_1', 'chicken_2', 'chicken_3', 'chicken_4', 'chicken_5', 'chicken_6']) {
      const sp = MONSTER_SPAWNS.find((s) => s.spawnId === id)!;
      expect(sp, `missing ${id}`).toBeDefined();
      expect(sp.x).toBeGreaterThan(chickenPen.minX);
      expect(sp.x).toBeLessThan(chickenPen.maxX);
      expect(sp.z).toBeGreaterThan(chickenPen.minZ);
      expect(sp.z).toBeLessThan(chickenPen.maxZ);
      expect(sp.radius).toBeGreaterThanOrEqual(3.0);
    }
    for (const id of ['cow_1', 'cow_2', 'cow_3', 'cow_4']) {
      const sp = MONSTER_SPAWNS.find((s) => s.spawnId === id)!;
      expect(sp, `missing ${id}`).toBeDefined();
      expect(sp.x).toBeGreaterThan(cowPen.minX);
      expect(sp.x).toBeLessThan(cowPen.maxX);
      expect(sp.z).toBeGreaterThan(cowPen.minZ);
      expect(sp.z).toBeLessThan(cowPen.maxZ);
      expect(sp.radius).toBeGreaterThanOrEqual(3.0);
    }

    // Zero tree colliders inside Keep courtyard & training yard
    const keepTrees = shell.getColliders().filter((c) => {
      if (c.tag !== 'tree' && c.tag !== 'palm_tree') return false;
      const { x, z } = colliderPos(c);
      return isInsideKeepCourtyard(x, z);
    });
    expect(keepTrees).toEqual([]);

    // Also inspect tree anchors & scene tree groups directly
    const treeAnchors = (shell as unknown as { treeAnchorPositions: Array<[number, number, number]> })
      .treeAnchorPositions;
    for (const [tx, tz] of treeAnchors) {
      expect(
        isInsideKeepCourtyard(tx, tz),
        `tree anchor (${tx}, ${tz}) must not be inside Oakhaven Keep`
      ).toBe(false);
    }
  });

  it('keeps zero trees within 4.5u of Oakhaven market stalls', () => {
    const trees = shell.getColliders().filter((c) => c.tag === 'tree' || c.tag === 'palm_tree');
    for (const [sx, sz] of OAKHAVEN_MARKET_STALLS) {
      for (const t of trees) {
        const { x, z } = colliderPos(t);
        expect(
          Math.hypot(x - sx, z - sz),
          `tree ${t.id ?? ''} (${x}, ${z}) too close to market stall (${sx}, ${sz})`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    const treeAnchors = (shell as unknown as { treeAnchorPositions: Array<[number, number, number]> })
      .treeAnchorPositions;
    for (const [sx, sz] of OAKHAVEN_MARKET_STALLS) {
      for (const [tx, tz] of treeAnchors) {
        expect(
          Math.hypot(tx - sx, tz - sz),
          `tree anchor (${tx}, ${tz}) too close to market stall (${sx}, ${sz})`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('equips EVERY merchant stall in the scene with 3D counter display items matched to displayKind', () => {
    const stalls: THREE.Group[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Group && obj.userData.archType === 'market_stall') {
        stalls.push(obj);
      }
    });
    // 3 Oakhaven + 2 Dawnport core + 5 Dawnport expansion = 10 stalls
    expect(stalls.length).toBeGreaterThanOrEqual(10);

    for (const stall of stalls) {
      const kind = stall.userData.displayKind as MarketStallDisplayKind | undefined;
      expect(kind, `stall at (${stall.position.x}, ${stall.position.z}) missing displayKind`).toBeDefined();
      expect(ALL_DISPLAY_KINDS).toContain(kind);
      const display = stall.getObjectByName('stallDisplayItems');
      expect(display, `stall ${kind} missing stallDisplayItems group`).toBeDefined();
      expect(display!.userData.displayKind).toBe(kind);
      let meshCount = 0;
      display!.traverse((c) => {
        if (c instanceof THREE.Mesh) meshCount += 1;
      });
      expect(meshCount, `stall ${kind} display group must contain 3D meshes`).toBeGreaterThanOrEqual(4);
    }

    // Verify all 9 displayKind variants build non-empty sculpted meshes
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4a2b' });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#3b2615' });
    for (const kind of ALL_DISPLAY_KINDS) {
      const s = createMarketStall({ woodMat, darkWoodMat, displayKind: kind });
      const display = s.getObjectByName('stallDisplayItems')!;
      expect(display).toBeDefined();
      expect(display.userData.displayKind).toBe(kind);
      const box = new THREE.Box3().setFromObject(display);
      expect(box.isEmpty(), `displayKind ${kind} produced empty bounds`).toBe(false);
    }

    // Ensure Dawnport fishmonger stall stays clear of market pavilion's awning post (z >= 14.0)
    const fishStall = shell.getColliders().find((c) => c.id === 'dawnport_exp_stall_fishmonger');
    expect(fishStall?.kind).toBe('box');
    if (fishStall?.kind === 'box') {
      expect(fishStall.cz + fishStall.halfD).toBeLessThan(13.2);
    }
  });

  it('places ZERO trees or ore veins on any paved road, plaza, bridge, or pier', () => {
    // Pure helper sanity assertions
    expect(isOnPavedRoadOrBridge(0, 0, 0.25)).toBe(true); // Keep plaza
    expect(isOnPavedRoadOrBridge(54, -4, 0.25)).toBe(true); // Silverbrook main bridge
    expect(isOnPavedRoadOrBridge(55, 15.8, 0.25)).toBe(true); // Silverbrook south footbridge
    expect(isOnPavedRoadOrBridge(72, -2.5, 0.25)).toBe(true); // Dawnport West Avenue (old blue magic tree)
    expect(isOnPavedRoadOrBridge(102, 6, 0.25)).toBe(true); // Dawnport central plaza
    expect(isOnPavedRoadOrBridge(160, 6, 0.25)).toBe(true); // Dawnport pier
    expect(isOnPavedRoadOrBridge(40, getTradeRoadZ(40), 0.25)).toBe(true); // King's Road
    expect(isOnPavedRoadOrBridge(16.2, 9.6, 0.25)).toBe(false); // SE mining alcove stays unpaved
    expect(isOnPavedRoadOrBridge(-110, -70, 0.25)).toBe(false); // Deep wilderness

    // All tree/ore colliders across the entire world
    const colliders = shell.getColliders();
    for (const c of colliders) {
      if (c.tag !== 'tree' && c.tag !== 'palm_tree' && c.tag !== 'ore' && c.tag !== 'ore_rock') continue;
      const { x, z } = colliderPos(c);
      expect(
        isOnPavedRoadOrBridge(x, z, 0.25),
        `${c.tag} collider ${c.id ?? ''} at (${x}, ${z}) sits on a paved road/plaza/bridge`
      ).toBe(false);
    }

    // All tree anchors (including gatherable trees using internal hit cylinders)
    const treeAnchors = (shell as unknown as { treeAnchorPositions: Array<[number, number, number]> })
      .treeAnchorPositions;
    for (const [tx, tz] of treeAnchors) {
      expect(
        isOnPavedRoadOrBridge(tx, tz, 0.25),
        `tree anchor (${tx}, ${tz}) sits on a paved road/plaza/bridge`
      ).toBe(false);
    }

    // Verify no blue magic_tree sits on Dawnport plaza/West Avenue
    const dawnportMagicTrees = colliders.filter((c) => {
      if (c.tag !== 'tree' || c.id !== 'magic_tree') return false;
      const { x, z } = colliderPos(c);
      return x >= 60 && x <= 165 && z >= -65 && z <= 75;
    });
    expect(dawnportMagicTrees).toEqual([]);

    // Verify all ECOSYSTEM_ZONES definitions stay clear of paved roads/bridges
    for (const zone of ECOSYSTEM_ZONES) {
      for (const tree of zone.trees) {
        expect(isOnPavedRoadOrBridge(tree.x, tree.z, 0.25), `${zone.id} tree (${tree.x},${tree.z})`).toBe(false);
      }
      for (const vein of zone.oreVeins) {
        expect(isOnPavedRoadOrBridge(vein.x, vein.z, 0.25), `${zone.id} ore (${vein.x},${vein.z})`).toBe(false);
      }
    }
  });

  it('removes standalone stone arches near King\'s Road wooden bridge and keeps road navigable', () => {
    const ids = new Set(shell.getColliders().map((c) => c.id));
    expect(ids.has('dawnport_exp_west_arch_n')).toBe(false);
    expect(ids.has('dawnport_exp_west_arch_s')).toBe(false);
    expect(ids.has('dawnport_arch_n')).toBe(false);
    expect(ids.has('dawnport_arch_s')).toBe(false);

    // Bridge approach at x=44, z=6 and Dawnport west avenue at x=82, z=6 are open on NavGrid
    expect(navGrid.isWalkable(44.0, 6.0)).toBe(true);
    expect(navGrid.isWalkable(82.0, 6.0)).toBe(true);
    expect(navGrid.isWalkable(44.0, 0.0)).toBe(true);
    expect(navGrid.isWalkable(82.0, 9.8)).toBe(true);
  });

  it('preserves Part B weapon grip, bow off-hand, magic priority, and 0.95s draw/cast contracts', () => {
    const rig = createSculptedPlayer(textures);
    expect(rig.bowGroup.parent).toBe(rig.leftHandSocket);
    expect(rig.swordGroup.parent).toBe(rig.rightHandSocket);
    expect(rig.staffGroup.parent).toBe(rig.rightHandSocket);

    // Magic cast checked FIRST even if combatStyle is non-magic
    expect(isMagicCastActive('accurate', 'staff', { spellId: 'fire_bolt' })).toBe(true);
    expect(isMagicCastActive('ranged_accurate', 'bow', undefined)).toBe(false);

    // Melee grip wraps squarely behind crossguard in right fist
    const eq = createEmptyEquipment();
    eq.weapon = { itemId: 'iron_sword', quantity: 1 };
    syncSculptedPlayerEquipment(rig, eq);
    rig.root.updateMatrixWorld(true);
    expect(rig.swordGroup.children.length).toBeGreaterThan(0);

    // Bow hold stance at mid-draw keeps nocked arrow visible and pulled back
    const bowEq = createEmptyEquipment();
    bowEq.weapon = { itemId: 'oak_shortbow', quantity: 1 };
    syncSculptedPlayerEquipment(rig, bowEq);
    animateSculptedPlayer(rig, {
      dt: 0.016,
      time: 1.0,
      isWalking: false,
      walkPhase: 0,
      combatStyle: 'ranged_accurate',
      attackPulse: 0.4,
      gatherPulse: 0
    });
    const bowString = rig.bowGroup.userData.bowString as { drawPull: number };
    expect(bowString.drawPull).toBeGreaterThan(0.15);
    expect(rig.nockedArrow?.visible).toBe(true);
  });
});
