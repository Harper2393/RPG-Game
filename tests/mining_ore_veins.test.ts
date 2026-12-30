// @vitest-environment jsdom
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SceneShell } from '../src/renderer/SceneShell';
import type { SceneInteraction } from '../src/renderer/SceneShell';
import type { WorldCollider } from '../src/renderer/WorldCollision';
import type { ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import {
  buildEcosystemClusters,
  ORE_VEIN_DEFS,
  rebakeNavigationGrid,
  type EcosystemClusterContext
} from '../src/world/ecosystemClusters';
import { NavGrid } from '../src/world/NavGrid';
import { WorldCollisionSystem } from '../src/renderer/WorldCollision';

interface InteractiveEntry {
  object: THREE.Object3D;
  interaction: SceneInteraction;
}

interface ShellInternals {
  interactiveObjects: InteractiveEntry[];
  navGrid: NavGrid | null;
}

interface OreNodeExpectation {
  readonly x: number;
  readonly z: number;
  readonly type: 'copper' | 'tin';
}

/**
 * The twelve North-zone (Whisperwood / Ironcrag Ridge) veins. All former
 * iron/coal nodes were converted to copper/tin, and every remaining node uses
 * the canonical ore name and id.
 */
const NORTH_ORE_NODES: readonly OreNodeExpectation[] = [
  { x: 14.5, z: -36.0, type: 'copper' },
  { x: 18.0, z: -43.5, type: 'tin' },
  { x: -15.5, z: -49.0, type: 'copper' },
  { x: 15.5, z: -53.0, type: 'copper' },
  { x: -10.8, z: -50.2, type: 'tin' },
  { x: -18.2, z: -41.0, type: 'copper' },
  { x: 12.2, z: -56.2, type: 'tin' },
  { x: -8.2, z: -56.8, type: 'copper' },
  { x: 10.8, z: -33.2, type: 'tin' },
  { x: -17.8, z: -32.2, type: 'tin' },
  { x: 18.6, z: -49.8, type: 'copper' },
  { x: -12.4, z: -56.0, type: 'tin' }
];

const KEEP_REGION = { minX: -21.5, maxX: 21.5, minZ: -16, maxZ: 15 };
const KINGS_ROAD_REGION = { minX: 24, maxX: 82, minZ: -20, maxZ: 26 };
const NORTH_REGION = { minX: -76, maxX: 76, minZ: -170, maxZ: -18 };

const ORE_REGIONS = [
  ['Oakhaven', KEEP_REGION],
  ["King's Road", KINGS_ROAD_REGION],
  ['Whisperwood/North', NORTH_REGION]
] as const;

function isOreCollider(collider: WorldCollider): boolean {
  return collider.tag === 'ore_rock' || collider.tag === 'ore';
}

function colliderCenter(collider: WorldCollider): { x: number; z: number } {
  return collider.kind === 'box'
    ? { x: collider.cx, z: collider.cz }
    : { x: collider.x, z: collider.z };
}

function inRegion(collider: WorldCollider, region: typeof KEEP_REGION): boolean {
  const { x, z } = colliderCenter(collider);
  return x >= region.minX && x <= region.maxX && z >= region.minZ && z <= region.maxZ;
}

function getOreColliders(shell: SceneShell): WorldCollider[] {
  return shell.getColliders().filter(isOreCollider);
}

function getShellInternals(shell: SceneShell): ShellInternals {
  return shell as unknown as ShellInternals;
}

function findOreColliderAt(shell: SceneShell, x: number, z: number): WorldCollider {
  const matches = getOreColliders(shell).filter((collider) => {
    const center = colliderCenter(collider);
    return Math.abs(center.x - x) < 0.01 && Math.abs(center.z - z) < 0.01;
  });
  expect(matches).toHaveLength(1);
  return matches[0];
}

function findOreInteractionAt(
  shell: SceneShell,
  id: string,
  x: number,
  z: number
): SceneInteraction {
  const matches = getShellInternals(shell).interactiveObjects.filter(
    (entry) =>
      entry.interaction.id === id &&
      Math.abs(entry.object.position.x - x) < 0.01 &&
      Math.abs(entry.object.position.z - z) < 0.01
  );
  expect(matches).toHaveLength(1);
  return matches[0].interaction;
}

function collectStandardMaterials(object: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const materials: THREE.MeshStandardMaterial[] = [];
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const material = child.material;
    if (Array.isArray(material)) {
      for (const entry of material) {
        if (entry instanceof THREE.MeshStandardMaterial) materials.push(entry);
      }
      return;
    }
    if (material instanceof THREE.MeshStandardMaterial) materials.push(material);
  });
  return materials;
}

function createFakeEcosystemContext(): {
  ctx: EcosystemClusterContext;
  interactions: SceneInteraction[];
} {
  const interactions: SceneInteraction[] = [];
  const ctx: EcosystemClusterContext = {
    scene: new THREE.Scene(),
    worldCollision: new WorldCollisionSystem({ minX: -170, maxX: 170, minZ: -170, maxZ: 170 }),
    textures: { getFoliage: () => null } as unknown as ProceduralTextureLibrary,
    castShadowMesh: <T extends THREE.Mesh>(mesh: T): T => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    },
    registerInteractive: (_object, interaction) => interactions.push(interaction),
    addContactShadow: () => null,
    getTerrainHeight: () => 0
  };
  return { ctx, interactions };
}

describe('mining ore veins — North/Whisperwood conversions', () => {
  let shell: SceneShell;

  beforeAll(() => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    shell = new SceneShell(container);
  });

  it('converts every former iron/coal North node to a canonical Copper/Tin vein', () => {
    expect(NORTH_ORE_NODES).toHaveLength(12);

    for (const node of NORTH_ORE_NODES) {
      const collider = findOreColliderAt(shell, node.x, node.z);
      expect(collider.id).toBe(`${node.type}_rock`);
      if (collider.kind === 'circle') {
        expect(collider.radius).toBeCloseTo(1.18);
      }

      const interaction = findOreInteractionAt(shell, `${node.type}_rock`, node.x, node.z);
      expect(interaction.type).toBe('gathering');
      expect(interaction.name).toBe(ORE_VEIN_DEFS[node.type].name);
      expect(interaction.name).toBe(node.type === 'copper' ? 'Copper Vein' : 'Tin Vein');
      expect(interaction.name).not.toMatch(/iron|coal/i);
    }
  });

  it('uses the canonical copper/tin materials for every converted North vein', () => {
    for (const node of NORTH_ORE_NODES) {
      const interaction = findOreInteractionAt(shell, `${node.type}_rock`, node.x, node.z);
      const entry = getShellInternals(shell).interactiveObjects.find(
        (candidate) =>
          candidate.interaction.id === `${node.type}_rock` &&
          Math.abs(candidate.object.position.x - node.x) < 0.01 &&
          Math.abs(candidate.object.position.z - node.z) < 0.01
      );
      expect(entry, `missing ore object for ${node.x},${node.z}`).toBeDefined();
      if (!entry) continue;

      const expected = ORE_VEIN_DEFS[node.type];
      const oreMaterial = collectStandardMaterials(entry.object).find(
        (material) => material.color.getHexString() === expected.color.replace('#', '').toLowerCase()
      );
      expect(oreMaterial, `missing ${node.type} ore material at ${node.x},${node.z}`).toBeDefined();
      if (!oreMaterial) continue;

      expect(oreMaterial.color.getHexString()).toBe(expected.color.replace('#', '').toLowerCase());
      expect(oreMaterial.roughness).toBeCloseTo(node.type === 'copper' ? 0.3 : 0.28);
      expect(oreMaterial.metalness).toBeCloseTo(node.type === 'copper' ? 0.72 : 0.78);
      expect(oreMaterial.emissive.getHexString()).toBe(
        node.type === 'copper' ? 'b45309' : '94a3b8'
      );
      expect(oreMaterial.emissiveIntensity).toBeCloseTo(
        node.type === 'copper' ? 0.38 : 0.22
      );
      expect(interaction.id).toBe(`${node.type}_rock`);
    }
  });

  it('keeps zero Iron or Coal ore in Oakhaven, the King\'s Road and Whisperwood', () => {
    const oreColliders = getOreColliders(shell);

    for (const [regionName, region] of ORE_REGIONS) {
      const leaks = oreColliders.filter(
        (collider) => inRegion(collider, region) && /iron|coal/i.test(collider.id ?? '')
      );
      expect(leaks, `${regionName} contains ${leaks.length} Iron/Coal ore colliders`).toHaveLength(0);
    }

    // Verify the registered names for those colliders are clean as well.
    // Ecosystem-owned ore ids are prefixed with their zone id; only the
    // SceneShell-defined ore nodes use the bare ore ids here.
    const bareOreIds = new Set(['copper_rock', 'tin_rock', 'iron_rock', 'coal_rock']);
    for (const collider of oreColliders) {
      if (!bareOreIds.has(collider.id ?? '')) continue;
      const inScope = ORE_REGIONS.some(([, region]) => inRegion(collider, region));
      if (!inScope) continue;
      const { x, z } = colliderCenter(collider);
      const matches = getShellInternals(shell).interactiveObjects.filter(
        (entry) =>
          entry.interaction.id === collider.id &&
          Math.abs(entry.object.position.x - x) < 0.01 &&
          Math.abs(entry.object.position.z - z) < 0.01
      );
      expect(matches).toHaveLength(1);
      expect(/iron|coal/i.test(matches[0].interaction.name ?? '')).toBe(false);
    }
  });

  it('blocks every converted North vein in the NavGrid after the rebake', () => {
    const navGrid = getShellInternals(shell).navGrid;
    expect(navGrid).not.toBeNull();
    if (!navGrid) return;

    for (const node of NORTH_ORE_NODES) {
      expect(
        navGrid.isWalkable(node.x, node.z),
        `North vein ${node.x},${node.z} should block navigation`
      ).toBe(false);
    }

    // The ecosystem-cluster veins are baked by the same rebake.
    expect(navGrid.isWalkable(16.2, 9.6)).toBe(false);
    expect(navGrid.isWalkable(18.2, 11.8)).toBe(false);
    expect(navGrid.isWalkable(152.0, 56.5)).toBe(false);
    expect(navGrid.isWalkable(152.0, 51.0)).toBe(false);
  });
});

describe('mining ore veins — NavGrid rebake after buildEcosystemClusters', () => {
  it('rebakes so the grouped Dawnport quarry and starter Copper/Tin block navigation', () => {
    const { ctx } = createFakeEcosystemContext();
    const navGrid = new NavGrid({
      minX: -170,
      maxX: 170,
      minZ: -170,
      maxZ: 170,
      cellSize: 0.5,
      colliderClearance: 0.65,
      worldCollision: ctx.worldCollision
    });

    // Bake before the ecosystem clusters exist: the quarry centers must be open.
    navGrid.bake();
    expect(navGrid.isWalkable(152.0, 56.5)).toBe(true);
    expect(navGrid.isWalkable(152.0, 51.0)).toBe(true);

    buildEcosystemClusters(ctx);
    rebakeNavigationGrid(navGrid);

    // The rebake must include the new ore boxes and grove props.
    expect(navGrid.isWalkable(152.0, 56.5)).toBe(false);
    expect(navGrid.isWalkable(152.0, 51.0)).toBe(false);
    expect(navGrid.isWalkable(16.2, 9.6)).toBe(false);
    expect(navGrid.isWalkable(18.2, 11.8)).toBe(false);

    // A route around the grouped quarry still exists.
    const path = navGrid.findPath(140, 55, 160, 45);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    for (const waypoint of path!) {
      expect(navGrid.isWalkable(waypoint.x, waypoint.z)).toBe(true);
    }
  });
});