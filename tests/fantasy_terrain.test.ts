// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createEmptyEquipment } from '../src/engine/equipment';
import { EquipmentState } from '../src/engine/types';
import {
  applyPlayerAppearance,
  createArticulatedPlayer
} from '../src/renderer/ActorModels';
import { createProceduralTextures, ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import { SceneShell } from '../src/renderer/SceneShell';
import {
  GEAR_TIER_PALETTES,
  GearTierKey,
  TERRAIN_SPLAT_BLEND_CONFIG,
  createDirectionalSignpost,
  createLawnWildflowerField,
  createMagicProjectileTrail,
  createMeleeSlashArc,
  createMossySteppingStones,
  createTieredArmorMesh,
  createTieredShieldMesh,
  createTieredWeaponMesh,
  disposeObject3D,
  resolveGearTier
} from '../src/world/fantasyTerrain';
import {
  applyGlbOverrideIfRegistered,
  clearGlbModelOverrides,
  getGlbModelOverride,
  loadGlbModelWithFallback,
  registerGlbModelOverride,
  syncSculptedPlayerEquipment
} from '../src/world/fantasyCharacters';

function withItems(overrides: Partial<Record<keyof EquipmentState, string | null>>): EquipmentState {
  const eq = createEmptyEquipment();
  for (const [slot, itemId] of Object.entries(overrides) as Array<[keyof EquipmentState, string | null]>) {
    eq[slot] = itemId ? { itemId, quantity: 1 } : null;
  }
  return eq;
}

function countMeshStats(root: THREE.Object3D): { meshes: number; vertices: number; hasNaN: boolean } {
  let meshes = 0;
  let vertices = 0;
  let hasNaN = false;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      meshes++;
      const pos = obj.geometry.attributes.position as THREE.BufferAttribute | undefined;
      if (pos) {
        vertices += pos.count;
        for (let i = 0; i < pos.count * pos.itemSize; i++) {
          if (!Number.isFinite(pos.array[i])) {
            hasNaN = true;
            break;
          }
        }
      }
    }
  });
  return { meshes, vertices, hasNaN };
}

function findPrimaryBladeColor(group: THREE.Group): string | null {
  let found: string | null = null;
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.ExtrudeGeometry) {
      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial && mat.color.getHexString() !== 'e8bc52') {
        found = mat.color.getHexString();
      }
    }
  });
  return found;
}

const ALL_TIERS: GearTierKey[] = ['bronze', 'iron', 'steel', 'mithril', 'adamant', 'rune'];

describe('Phase 4: Terrain Storytelling, Tiered 3D Gear, Combat VFX & GLTFLoader Hook', () => {
  let textures: ProceduralTextureLibrary;

  beforeAll(() => {
    textures = createProceduralTextures();
  });

  afterEach(() => {
    clearGlbModelOverrides();
    vi.restoreAllMocks();
  });

  afterAll(() => {
    textures.dispose();
  });

  describe('Terrain Splat Blending', () => {
    it('uses widened feathered smoothstep ranges and organic FBM breakup with zero seam regressions', () => {
      const cobbleWidth =
        TERRAIN_SPLAT_BLEND_CONFIG.cobbleFeather[1] - TERRAIN_SPLAT_BLEND_CONFIG.cobbleFeather[0];
      const dirtWidth =
        TERRAIN_SPLAT_BLEND_CONFIG.dirtFeather[1] - TERRAIN_SPLAT_BLEND_CONFIG.dirtFeather[0];
      const mossWidth =
        TERRAIN_SPLAT_BLEND_CONFIG.mossFeather[1] - TERRAIN_SPLAT_BLEND_CONFIG.mossFeather[0];
      const beachWidth =
        TERRAIN_SPLAT_BLEND_CONFIG.southBeachRange[1] - TERRAIN_SPLAT_BLEND_CONFIG.southBeachRange[0];

      expect(cobbleWidth).toBeGreaterThanOrEqual(2.0);
      expect(dirtWidth).toBeGreaterThanOrEqual(2.6);
      expect(mossWidth).toBeGreaterThanOrEqual(2.2);
      expect(beachWidth).toBeGreaterThanOrEqual(11.0);
      expect(TERRAIN_SPLAT_BLEND_CONFIG.cobbleFbmWeight).toBeGreaterThan(0.8);
      expect(TERRAIN_SPLAT_BLEND_CONFIG.dirtFbmWeight).toBeGreaterThan(1.0);

      // Verify compiled terrain shader hook preserves tp_terrain_splat_v1 and injects feathered ranges
      const container = document.createElement('div');
      Object.defineProperty(container, 'clientWidth', { value: 844 });
      Object.defineProperty(container, 'clientHeight', { value: 390 });
      const shell = new SceneShell(container);
      try {
        const ground = shell.scene.getObjectByName('terrain') as THREE.Mesh;
        expect(ground).toBeDefined();
        const tMat = ground.material as THREE.MeshStandardMaterial;
        expect(tMat.customProgramCacheKey()).toContain('tp_terrain_splat_v1');

        const mockShader = {
          uniforms: {} as Record<string, { value: unknown }>,
          vertexShader: '#include <begin_vertex>',
          fragmentShader: '#include <color_fragment>\n#include <roughnessmap_fragment>'
        };
        tMat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
        expect(mockShader.fragmentShader).toContain('smoothstep(-0.85, 1.35');
        expect(mockShader.fragmentShader).toContain('smoothstep(-0.95, 1.95');
        expect(mockShader.fragmentShader).toContain('smoothstep(-0.80, 1.65');
        expect(mockShader.fragmentShader).toContain('riverMask = smoothstep');

        // Confirm Phase 4 landmarks, stepping stones & lawn wildflowers are wired into the scene
        const lawnFlowers = shell.scene.getObjectByName('lawnWildflowerField') as THREE.InstancedMesh;
        expect(lawnFlowers).toBeDefined();
        expect(lawnFlowers.count).toBeGreaterThan(100);
        expect((lawnFlowers.material as THREE.MeshStandardMaterial).side).toBe(THREE.FrontSide);

        const signposts: THREE.Object3D[] = [];
        const stones: THREE.Object3D[] = [];
        shell.scene.traverse((obj) => {
          if (obj.userData?.terrainProp === 'signpost' && obj instanceof THREE.Group) signposts.push(obj);
          if (obj.userData?.terrainProp === 'stepping_stone' && obj instanceof THREE.Group) stones.push(obj);
        });
        expect(signposts.length).toBeGreaterThanOrEqual(4);
        expect(stones.length).toBeGreaterThanOrEqual(5);
      } finally {
        shell.dispose();
      }
    });
  });

  describe('Directional Signposts', () => {
    it('falls back cleanly without throwing in null-canvas jsdom environments', () => {
      const post = createDirectionalSignpost({
        arms: [
          { label: 'Oakhaven Keep', direction: Math.PI },
          { label: "King's Road", direction: 0 },
          { label: 'Dawnport', direction: 0.35 }
        ]
      });

      expect(post.userData.terrainProp).toBe('signpost');
      expect(post.userData.labels).toEqual(['Oakhaven Keep', "King's Road", 'Dawnport']);
      expect(post.userData.usesCanvasLabels).toBe(false);
      const stats = countMeshStats(post);
      expect(stats.meshes).toBeGreaterThanOrEqual(10);
      expect(stats.hasNaN).toBe(false);
      disposeObject3D(post);
    });

    it('renders crisp canvas-textured labels when a 2D canvas context is available', () => {
      const fillTextCalls: string[] = [];
      const mockCtx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        fillRect: vi.fn(),
        strokeRect: vi.fn(),
        fillText: vi.fn((txt: string) => {
          fillTextCalls.push(txt);
        })
      };
      const origCreate = document.createElement.bind(document);
      vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: ElementCreationOptions) => {
        const el = origCreate(tag, options);
        if (tag.toLowerCase() === 'canvas') {
          vi.spyOn(el as HTMLCanvasElement, 'getContext').mockReturnValue(mockCtx as never);
        }
        return el;
      });

      const post = createDirectionalSignpost({
        arms: [
          { label: 'Oakhaven Keep', direction: Math.PI },
          { label: "King's Road", direction: -0.2 },
          { label: 'Dawnport', direction: 0.1 }
        ]
      });

      expect(post.userData.usesCanvasLabels).toBe(true);
      expect(fillTextCalls).toContain('Oakhaven Keep');
      expect(fillTextCalls).toContain("King's Road");
      expect(fillTextCalls).toContain('Dawnport');

      const frontLabels: THREE.Mesh[] = [];
      const backLabels: THREE.Mesh[] = [];
      post.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.signFace === 'front') frontLabels.push(obj);
        if (obj instanceof THREE.Mesh && obj.userData?.signFace === 'back') backLabels.push(obj);
      });
      expect(frontLabels.length).toBe(3);
      expect(backLabels.length).toBe(3);
      for (const bl of backLabels) {
        expect(bl.rotation.y).toBeCloseTo(Math.PI, 5);
        expect(bl.position.z).toBeLessThan(0);
      }
      for (const fl of frontLabels) {
        expect(fl.rotation.y).toBeCloseTo(0, 5);
        expect(fl.position.z).toBeGreaterThan(0);
      }
      disposeObject3D(post);
    });
  });

  describe('Mossy Stepping Stones & Lawn Wildflower Field', () => {
    it('creates non-blocking mossy stepping stone slabs flush to terrain with finite geometry', () => {
      const stones = createMossySteppingStones({
        points: [
          [22.4, -0.5],
          [23.3, 0.25],
          [24.2, -0.35]
        ],
        getHeight: (x) => x * 0.01,
        seed: 77
      });

      expect(stones.userData.terrainProp).toBe('stepping_stone');
      const stats = countMeshStats(stones);
      expect(stats.meshes).toBeGreaterThanOrEqual(6);
      expect(stats.hasNaN).toBe(false);

      // Verify raycast is disabled (non-blocking)
      const hits: THREE.Intersection[] = [];
      stones.raycast(new THREE.Raycaster(), hits);
      expect(hits.length).toBe(0);
      stones.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mHits: THREE.Intersection[] = [];
          obj.raycast(new THREE.Raycaster(), mHits);
          expect(mHits.length).toBe(0);
        }
      });
      disposeObject3D(stones);
    });

    it('creates FrontSide upward-biased wildflower clusters that strictly respect exclusions', () => {
      const isExcluded = (x: number, z: number, y: number) =>
        y < 0 || Math.abs(x) < 3.0 || (x > 8 && x < 14 && z > -2 && z < 4);

      const field = createLawnWildflowerField({
        regions: [{ minX: -12, maxX: 18, minZ: -6, maxZ: 8, count: 80 }],
        getHeight: () => 0.12,
        isExcluded,
        seed: 2026
      });

      expect(field.name).toBe('lawnWildflowerField');
      expect(field.count).toBeGreaterThan(20);
      const mat = field.material as THREE.MeshStandardMaterial;
      expect(mat.side).toBe(THREE.FrontSide);

      // Every vertex normal must be upward-biased (never flipped downward to black)
      const norms = field.geometry.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < norms.count; i++) {
        expect(norms.getY(i)).toBeGreaterThan(0.7);
      }

      // Every placed instance must satisfy the exclusion filter
      const placedPoints = field.userData.placedPoints as Array<[number, number]>;
      expect(placedPoints.length).toBe(field.count);
      for (const [px, pz] of placedPoints) {
        expect(isExcluded(px, pz, 0.12)).toBe(false);
      }

      const stats = countMeshStats(field);
      expect(stats.hasNaN).toBe(false);
      disposeObject3D(field);
    });
  });

  describe('Tiered 3D Equipment (Bronze, Iron, Steel, Mithril, Adamant, Rune)', () => {
    it('resolves all 6 tiers with painterly matte/satin PBR parameters', () => {
      for (let i = 0; i < ALL_TIERS.length; i++) {
        const tier = ALL_TIERS[i];
        const pal = resolveGearTier(`${tier}_sword`);
        expect(pal.key).toBe(tier);
        expect(pal.rank).toBe(i + 1);
        expect(pal.roughness).toBeGreaterThanOrEqual(0.78);
        expect(pal.metalness).toBeLessThanOrEqual(0.4);
      }
      expect(GEAR_TIER_PALETTES.bronze.metal).toBe('#b07645');
      expect(GEAR_TIER_PALETTES.iron.metal).toBe('#82888f');
      expect(GEAR_TIER_PALETTES.steel.metal).toBe('#c4ccd4');
      expect(GEAR_TIER_PALETTES.mithril.metal).toBe('#3f63b5');
      expect(GEAR_TIER_PALETTES.adamant.metal).toBe('#3d7550');
      expect(GEAR_TIER_PALETTES.rune.metal).toBe('#38bfd4');
    });

    it('builds progressively richer sculpted silhouettes across all 6 weapon, shield & armor tiers', () => {
      const swordVerts: number[] = [];
      const shieldMeshes: number[] = [];
      const helmMeshes: number[] = [];
      const bodyMeshes: number[] = [];
      const legsMeshes: number[] = [];

      const expectedHex: Record<GearTierKey, string> = {
        bronze: 'b07645',
        iron: '82888f',
        steel: 'c4ccd4',
        mithril: '3f63b5',
        adamant: '3d7550',
        rune: '38bfd4'
      };

      for (const tier of ALL_TIERS) {
        const sword = createTieredWeaponMesh(`${tier}_sword`);
        expect(findPrimaryBladeColor(sword)).toBe(expectedHex[tier]);
        const sStats = countMeshStats(sword);
        expect(sStats.hasNaN).toBe(false);
        swordVerts.push(sStats.vertices);
        disposeObject3D(sword);

        const shield = createTieredShieldMesh(`${tier}_shield`);
        const shStats = countMeshStats(shield);
        expect(shStats.hasNaN).toBe(false);
        shieldMeshes.push(shStats.meshes);
        disposeObject3D(shield);

        const helm = createTieredArmorMesh('head', `${tier}_helm`);
        const hStats = countMeshStats(helm);
        expect(hStats.hasNaN).toBe(false);
        helmMeshes.push(hStats.meshes);
        disposeObject3D(helm);

        const body = createTieredArmorMesh('body', `${tier}_body`);
        const bStats = countMeshStats(body);
        expect(bStats.hasNaN).toBe(false);
        bodyMeshes.push(bStats.meshes);
        disposeObject3D(body);

        const legs = createTieredArmorMesh('legs', `${tier}_legs`);
        const lStats = countMeshStats(legs);
        expect(lStats.hasNaN).toBe(false);
        legsMeshes.push(lStats.meshes);
        disposeObject3D(legs);
      }

      // Higher tiers must have strictly richer geometry/mesh complexity than lower tiers
      expect(swordVerts[5]).toBeGreaterThan(swordVerts[0]);
      expect(new Set(swordVerts).size).toBeGreaterThanOrEqual(4);
      expect(shieldMeshes[5]).toBeGreaterThan(shieldMeshes[0]);
      expect(helmMeshes[5]).toBeGreaterThan(helmMeshes[0]);
      expect(bodyMeshes[5]).toBeGreaterThan(bodyMeshes[0]);
      expect(legsMeshes[5]).toBeGreaterThan(legsMeshes[0]);
    });

    it('syncs sculpted tiered equipment cleanly across all 6 player rig sockets', () => {
      const rig = createArticulatedPlayer(textures);
      applyPlayerAppearance(rig, {
        headgear: 'hair',
        hairStyle: 'long',
        hairColor: '#6b4423',
        tunicColor: '#2d5a36',
        capeColor: '#7c1d26',
        skinColor: '#e2c2a3',
        gender: 'male'
      });

      syncSculptedPlayerEquipment(
        rig,
        withItems({
          weapon: 'rune_sword',
          shield: 'rune_shield',
          head: 'rune_helm',
          body: 'rune_body',
          legs: 'rune_legs',
          cape: 'warden_cape'
        })
      );

      expect(rig.swordGroup.visible).toBe(true);
      expect(rig.shieldGroup.visible).toBe(true);
      expect(rig.headSocket.children.length).toBe(1);
      expect(rig.torsoSocket.children.length).toBe(1);
      expect(rig.legsSocket.children.length).toBe(1);
      expect(rig.leftLegArmorGroup.children.length).toBe(1);
      expect(rig.rightLegArmorGroup.children.length).toBe(1);
      expect(rig.capeSocket.children.length).toBe(1);
      expect(rig.hairGroup.visible).toBe(false);
      expect(rig.capeMesh).not.toBeNull();
      expect(findPrimaryBladeColor(rig.swordGroup)).toBe('38bfd4');

      // 2H bow hides shield and sword automatically
      syncSculptedPlayerEquipment(rig, withItems({ weapon: 'oak_shortbow', shield: 'rune_shield' }));
      expect(rig.bowGroup.visible).toBe(true);
      expect(rig.nockedArrow).not.toBeNull();
      expect(rig.swordGroup.visible).toBe(false);
      expect(rig.shieldGroup.visible).toBe(false);
      expect(rig.hairGroup.visible).toBe(true);

      // Staff mounts orb
      syncSculptedPlayerEquipment(rig, withItems({ weapon: 'battlestaff' }));
      expect(rig.staffGroup.visible).toBe(true);
      expect(rig.staffOrb).not.toBeNull();
      expect(rig.bowGroup.visible).toBe(false);

      // Unarmed clears everything cleanly
      syncSculptedPlayerEquipment(rig, createEmptyEquipment());
      expect(rig.staffGroup.visible).toBe(false);
      expect(rig.swordGroup.children.length).toBe(0);
      expect(rig.equippedWeaponKind).toBe('unarmed');
    });
  });

  describe('Combat VFX (Melee Slash Arc & Magic Projectile Trail)', () => {
    it('sweeps melee slash arc across facing direction, completes cleanly, and disposes', () => {
      const arc = createMeleeSlashArc({
        itemId: 'rune_sword',
        origin: new THREE.Vector3(2, 0, 3),
        facingYaw: Math.PI * 0.25,
        duration: 0.26
      });

      const stats = countMeshStats(arc.mesh);
      expect(stats.hasNaN).toBe(false);
      const startYaw = arc.mesh.rotation.y;
      expect(arc.update(0.1)).toBe(true);
      expect(arc.progress()).toBeCloseTo(0.1 / 0.26, 4);
      expect(arc.mesh.rotation.y).not.toBeCloseTo(startYaw, 2);

      // Complete and verify fade-out return false
      expect(arc.update(0.2)).toBe(false);
      expect(arc.progress()).toBe(1);

      const geoSpy = vi.spyOn(arc.mesh.geometry, 'dispose');
      const matSpy = vi.spyOn(arc.mesh.material as THREE.Material, 'dispose');
      arc.dispose();
      expect(geoSpy).toHaveBeenCalledTimes(1);
      expect(matSpy).toHaveBeenCalledTimes(1);
    });

    it('updates magic projectile ribbon trail in world space with zero NaN and disposes cleanly', () => {
      const trail = createMagicProjectileTrail({
        color: '#38bdf8',
        coreColor: '#e0f2fe',
        segments: 10,
        width: 0.22
      });

      trail.update(0.016, new THREE.Vector3(0, 1.2, 0), new THREE.Vector3(0, 0, 0));
      trail.update(0.016, new THREE.Vector3(0.5, 1.4, 0.2), new THREE.Vector3(0.5, 0.2, 0.2));
      trail.update(0.016, new THREE.Vector3(1.1, 1.5, 0.4), new THREE.Vector3(0.6, 0.1, 0.2));

      const stats = countMeshStats(trail.group);
      expect(stats.hasNaN).toBe(false);
      expect(stats.meshes).toBeGreaterThanOrEqual(5); // ribbon + 4 sparkle cores

      expect(() => trail.dispose()).not.toThrow();
    });
  });

  describe('GLTFLoader (.glb) Override Hook', () => {
    it('returns procedural fallback immediately when no override is registered', async () => {
      const fallback = new THREE.Group();
      fallback.name = 'proceduralHero';
      expect(getGlbModelOverride('player')).toBeUndefined();

      const res = await loadGlbModelWithFallback(undefined, () => fallback);
      expect(res.source).toBe('procedural');
      expect(res.object).toBe(fallback);

      const host = new THREE.Group();
      const swapped = await applyGlbOverrideIfRegistered(host, 'player');
      expect(swapped).toBe(false);
      expect(host.children.length).toBe(0);
    });

    it('falls back gracefully on failed .glb load with zero unhandled rejections', async () => {
      const fallback = new THREE.Group();
      fallback.name = 'fallbackHero';
      const failingLoader = () => ({
        loadAsync: async () => {
          throw new Error('404 Not Found');
        }
      });

      const res = await loadGlbModelWithFallback('/models/missing.glb', () => fallback, {
        loaderFactory: failingLoader
      });
      expect(res.source).toBe('procedural');
      expect(res.object).toBe(fallback);
      expect(res.error).toBeDefined();

      registerGlbModelOverride('goblin', '/models/missing-goblin.glb');
      const host = new THREE.Group();
      const procChild = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
      host.add(procChild);
      const applied = await applyGlbOverrideIfRegistered(host, 'goblin', {
        loaderFactory: failingLoader
      });
      expect(applied).toBe(false);
      expect(procChild.visible).toBe(true);
    });

    it('swaps in loaded .glb scene cleanly when loader resolves while keeping contact shadows', async () => {
      const glbScene = new THREE.Group();
      const glbMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial());
      glbScene.add(glbMesh);

      registerGlbModelOverride('player', '/models/hero.glb');
      const host = new THREE.Group();
      const procBody = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
      shadow.userData.isContactShadow = true;
      host.add(procBody, shadow);

      const applied = await applyGlbOverrideIfRegistered(host, 'player', {
        loaderFactory: () => ({
          loadAsync: async () => ({ scene: glbScene })
        })
      });

      expect(applied).toBe(true);
      expect(host.userData.modelSource).toBe('glb');
      expect(procBody.visible).toBe(false);
      expect(shadow.visible).toBe(true);
      expect(host.getObjectByName('glbOverrideModel')).toBe(glbScene);
      disposeObject3D(host, true);
    });
  });
});
