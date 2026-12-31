// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  createCragBoulderGeo,
  createDisplacedCanopyClusterGeo,
  createEvergreenBoughTierGeo,
  createFlaredRoots,
  createIronBandedBarrel,
  createIronBandedCrate,
  createIronBandedCrateStack,
  createLighthouseLanternCrown,
  createMedievalStreetlamp,
  createOreBoulder,
  createSculptedFountain,
  createSculptedTree,
  createTaperedTwistedTubeGeo,
  type FantasyTreeKind
} from '../src/world/fantasyAssets';
import type { OreVeinType } from '../src/world/ecosystemClusters';
import { SceneShell } from '../src/renderer/SceneShell';

const barkMat = new THREE.MeshStandardMaterial({ color: '#4a3525' });
const foliageMat = new THREE.MeshStandardMaterial({ color: '#3e5430' });
const stoneMat = new THREE.MeshStandardMaterial({ color: '#8f8474' });
const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#6b6256' });
const ironMat = new THREE.MeshStandardMaterial({ color: '#272a33' });
const woodMat = new THREE.MeshStandardMaterial({ color: '#69462a' });
const glowMat = new THREE.MeshStandardMaterial({ color: '#ffd984', emissive: '#ffaa33', emissiveIntensity: 2.0 });

describe('fantasyAssets procedural geometry library', () => {
  it('builds deterministic tapered twisted trunks and flared roots', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.1, 1.0, 0),
      new THREE.Vector3(-0.05, 2.2, 0.05)
    ]);
    const g1 = createTaperedTwistedTubeGeo({ curve, radiusStart: 0.3, radiusEnd: 0.1, seed: 4.2 });
    const g2 = createTaperedTwistedTubeGeo({ curve, radiusStart: 0.3, radiusEnd: 0.1, seed: 4.2 });
    const p1 = g1.attributes.position as THREE.BufferAttribute;
    const p2 = g2.attributes.position as THREE.BufferAttribute;
    expect(p1.count).toBeGreaterThan(80);
    expect(p1.getX(12)).toBeCloseTo(p2.getX(12), 5);
    expect(g1.attributes.normal).toBeDefined();

    const roots = createFlaredRoots(barkMat, 1.1, 2.5, 5);
    expect(roots.name).toBe('flaredRoots');
    expect(roots.children.length).toBe(5);
  });

  it('builds displaced canopy clusters and serrated evergreen tiers (no smooth spheres/cones)', () => {
    const cluster = createDisplacedCanopyClusterGeo(1.0, 3.1, 2, 0.72);
    const cp = cluster.attributes.position as THREE.BufferAttribute;
    const radii: number[] = [];
    for (let i = 0; i < cp.count; i++) {
      radii.push(Math.hypot(cp.getX(i), cp.getY(i), cp.getZ(i)));
    }
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.2);

    const tier = createEvergreenBoughTierGeo(1.4, 1.0, 1.7, 7);
    expect(tier.attributes.position.count).toBeGreaterThan(60);
    expect(tier.attributes.normal).toBeDefined();
  });

  it('creates sculpted trees for all 6 archetypes with roots and willow fronds', () => {
    const kinds: FantasyTreeKind[] = ['oak', 'willow', 'maple', 'yew', 'pine', 'magic'];
    for (const kind of kinds) {
      const tree = createSculptedTree({
        kind,
        scale: 1.05,
        seed: 7.5,
        barkMat,
        foliageMat
      });
      expect(tree.userData.assetType).toBe('sculpted_tree');
      expect(tree.userData.treeKind).toBe(kind);
      expect(tree.getObjectByName('flaredRoots')).toBeDefined();
      let meshCount = 0;
      tree.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThanOrEqual(8);
      if (kind === 'willow') {
        expect(tree.userData.frondCount).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('creates craggy displaced ore boulders with carved mineral veins for Copper, Tin, Iron, and Coal', () => {
    const rockGeo = createCragBoulderGeo(0.95, 5.2, 2, 0.84);
    expect(rockGeo.attributes.position.count).toBeGreaterThan(100);

    const types: OreVeinType[] = ['copper', 'tin', 'iron', 'coal'];
    for (const type of types) {
      const boulder = createOreBoulder({ type, stoneMat, scale: 1.0, seed: 3.1 });
      expect(boulder.userData.assetType).toBe('ore_boulder');
      expect(boulder.userData.oreVein).toBe(type);
      let veinMeshes = 0;
      boulder.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.isOreVein) veinMeshes++;
      });
      expect(veinMeshes).toBeGreaterThanOrEqual(6);
    }
  });

  it('creates wrought-iron medieval streetlamps without spotlight cones', () => {
    const { group, lanternOffset } = createMedievalStreetlamp({
      ironMat,
      woodMat,
      glowMat,
      height: 2.2,
      armReach: 0.45,
      includePointLight: true
    });
    expect(group.userData.assetType).toBe('medieval_streetlamp');
    expect(lanternOffset.x).toBeCloseTo(0.45, 3);
    expect(lanternOffset.y).toBeGreaterThan(1.5);
    let cones = 0;
    let pointLights = 0;
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.ConeGeometry) cones++;
      if (obj instanceof THREE.PointLight) pointLights++;
    });
    expect(cones).toBe(0);
    expect(pointLights).toBe(1);
  });

  it('creates sculpted multi-tier stone fountains, iron-banded barrels/crates, and lighthouse lantern crown', () => {
    const f3 = createSculptedFountain({ stoneMat, darkStoneMat, radius: 2.2, tiers: 3 });
    expect(f3.group.userData.assetType).toBe('sculpted_fountain');
    expect(f3.basinWaterY).toBeGreaterThan(0.35);
    expect(f3.basinWaterDiameter).toBeGreaterThan(3.5);
    expect(f3.upperBowlY).toBeGreaterThan(1.8);

    const barrel = createIronBandedBarrel({ woodMat, ironMat, scale: 1.0 });
    expect(barrel.userData.assetType).toBe('iron_banded_barrel');
    expect(barrel.children.length).toBeGreaterThanOrEqual(6);

    const crate = createIronBandedCrate({ woodMat, ironMat, scale: 1.0 });
    expect(crate.userData.assetType).toBe('iron_banded_crate');
    expect(crate.children.length).toBeGreaterThanOrEqual(15);

    const stack = createIronBandedCrateStack(woodMat, ironMat, 3);
    expect(stack.userData.assetType).toBe('iron_banded_crate_stack');
    expect(stack.children.length).toBe(4);

    const crown = createLighthouseLanternCrown(ironMat, glowMat, 0.96, 1.65);
    expect(crown.userData.assetType).toBe('lighthouse_lantern_crown');
    let cones = 0;
    crown.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.ConeGeometry) cones++;
    });
    expect(cones).toBe(0);
  });
});

describe('SceneShell sculpted fantasy asset integration', () => {
  it('mounts sculpted trees, ore boulders, streetlamps, fountains, barrels/crates and removes lighthouse spotlight cone', () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    const shell = new SceneShell(container);

    try {
      const counts: Record<string, number> = {};
      let giantLightCones = 0;
      shell.scene.traverse((obj) => {
        const assetType = obj.userData?.assetType;
        if (typeof assetType === 'string') {
          counts[assetType] = (counts[assetType] ?? 0) + 1;
        }
        if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.ConeGeometry) {
          const params = obj.geometry.parameters;
          if (params && params.height > 10) {
            giantLightCones++;
          }
        }
      });

      expect(counts.sculpted_tree).toBeGreaterThan(20);
      expect(counts.ore_boulder).toBeGreaterThanOrEqual(15);
      expect(counts.medieval_streetlamp).toBeGreaterThan(15);
      expect(counts.sculpted_fountain).toBe(3); // Keep + Dawnport plaza + Dawnport terrace
      expect(counts.iron_banded_barrel).toBeGreaterThanOrEqual(5);
      expect(counts.iron_banded_crate).toBeGreaterThanOrEqual(3);
      expect(counts.iron_banded_crate_stack).toBeGreaterThanOrEqual(4);
      expect(counts.lighthouse_lantern_crown).toBe(1);
      expect(giantLightCones).toBe(0);

      // Verify exact WorldCollision footprints remain intact
      const colliders = shell.worldCollision.getColliders();
      const ids = new Set(colliders.map((c) => c.id).filter(Boolean));
      expect(ids.has('central_fountain')).toBe(true);
      expect(ids.has('dawnport_fountain')).toBe(true);
      expect(ids.has('dawnport_exp_terrace_fountain')).toBe(true);
      expect(ids.has('saltmere_lighthouse')).toBe(true);
      expect(ids.has('waypost_30.5')).toBe(true);
    } finally {
      shell.dispose();
      container.remove();
      spy.mockRestore();
    }
  });
});
