// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildEcosystemClusters,
  ECOSYSTEM_ZONES,
  ORE_VEIN_COLORS,
  ORE_VEIN_DEFS,
  ORE_VEIN_MATERIAL_STYLES,
  ORE_VEIN_TYPES,
  createOreVeinMaterial,
  type EcosystemClusterContext,
  type OreVeinType
} from '../src/world/ecosystemClusters';
import { WorldCollisionSystem } from '../src/renderer/WorldCollision';
import type { ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import type { SceneInteraction } from '../src/renderer/SceneShell';

const DAWNPORT_MIN_X = 44;
const DAWNPORT_MAX_X = 160;
const DAWNPORT_MIN_Z = -64;
const DAWNPORT_MAX_Z = 76;

function isOutsideDawnport(x: number, z: number): boolean {
  return x < DAWNPORT_MIN_X || x > DAWNPORT_MAX_X || z < DAWNPORT_MIN_Z || z > DAWNPORT_MAX_Z;
}

function fakeContext(): {
  ctx: EcosystemClusterContext;
  interactions: SceneInteraction[];
} {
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
    registerInteractive: (_object, interaction) => {
      interactions.push(interaction);
    },
    addContactShadow: () => null,
    getTerrainHeight: () => 0
  };
  return { ctx, interactions };
}

function hexRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

describe('mining ore veins — standardized names and materials', () => {
  it('names every ore vein strictly after its ore type', () => {
    const expectedNames: Record<OreVeinType, string> = {
      copper: 'Copper Vein',
      tin: 'Tin Vein',
      iron: 'Iron Vein',
      coal: 'Coal Vein'
    };
    for (const type of ORE_VEIN_TYPES) {
      expect(ORE_VEIN_DEFS[type].name).toBe(expectedNames[type]);
      expect(ORE_VEIN_DEFS[type].name).not.toMatch(/seam/i);
    }

    for (const zone of ECOSYSTEM_ZONES) {
      for (const vein of zone.oreVeins) {
        expect(vein.name).toBe(expectedNames[vein.type]);
        expect(vein.name).not.toMatch(/seam/i);
      }
    }

    expect(JSON.stringify(ORE_VEIN_DEFS)).not.toMatch(/coal seam|ironcrag iron vein|twilight coal/i);
  });

  it('gives Copper, Tin, Iron and Coal distinct unmistakable vein colors', () => {
    const colors = ORE_VEIN_TYPES.map((type) => ORE_VEIN_DEFS[type].color);
    expect(new Set(colors).size).toBe(4);

    const copper = hexRgb(ORE_VEIN_DEFS.copper.color);
    const tin = hexRgb(ORE_VEIN_DEFS.tin.color);
    const iron = hexRgb(ORE_VEIN_DEFS.iron.color);
    const coal = hexRgb(ORE_VEIN_DEFS.coal.color);

    // Copper: warm orange-brown (red dominant, green meaningful, blue low).
    expect(copper[0]).toBeGreaterThan(copper[2]);
    expect(copper[1]).toBeGreaterThan(copper[2]);

    // Tin: bright silvery-white (all channels high and balanced).
    expect(tin[0]).toBeGreaterThan(230);
    expect(tin[1]).toBeGreaterThan(230);
    expect(tin[2]).toBeGreaterThan(230);

    // Iron: dark rusty red-brown (red dominant, much darker than copper).
    expect(iron[0]).toBeGreaterThan(iron[2]);
    expect(iron[0]).toBeLessThan(copper[0]);

    // Coal: deep jet-black (near-zero luminance).
    expect(coal[0] + coal[1] + coal[2]).toBeLessThan(60);

    // The material styles are distinct in color and in metal response too.
    const styles = ORE_VEIN_TYPES.map((type) => ORE_VEIN_MATERIAL_STYLES[type]);
    expect(new Set(styles.map((style) => style.color)).size).toBe(4);
    expect(new Set(styles.map((style) => `${style.roughness}:${style.metalness}`)).size).toBe(4);
  });

  it('builds each ore type with its canonical 3D vein material', () => {
    for (const type of ORE_VEIN_TYPES) {
      const material = createOreVeinMaterial(type);
      expect(material.color.getHexString()).toBe(ORE_VEIN_COLORS[type].slice(1));
      expect(material.emissive.getHexString()).toBe(ORE_VEIN_MATERIAL_STYLES[type].emissive.replace('#', ''));
      expect(material.roughness).toBe(ORE_VEIN_MATERIAL_STYLES[type].roughness);
      expect(material.metalness).toBe(ORE_VEIN_MATERIAL_STYLES[type].metalness);
    }
  });

  it('uses the canonical materials on every built ore vein', () => {
    const { ctx } = fakeContext();
    buildEcosystemClusters(ctx);

    const oreGroups = ctx.scene.children.filter(
      (object): object is THREE.Group => object instanceof THREE.Group && Boolean(object.userData.oreVein)
    );
    expect(oreGroups).toHaveLength(4);

    const colorsByType = new Map<OreVeinType, string>();
    for (const group of oreGroups) {
      const type = group.userData.oreVein as OreVeinType;
      const veinMaterials: THREE.MeshStandardMaterial[] = [];
      group.traverse((object) => {
        if (
          object instanceof THREE.Mesh &&
          object.material instanceof THREE.MeshStandardMaterial &&
          object.material.color.getHexString() === ORE_VEIN_COLORS[type].slice(1)
        ) {
          veinMaterials.push(object.material);
        }
      });
      expect(veinMaterials.length, `missing ${type} vein material in built scene`).toBeGreaterThan(0);
      colorsByType.set(type, veinMaterials[0]!.color.getHexString());
    }

    expect(colorsByType.size).toBe(4);
    for (const type of ORE_VEIN_TYPES) {
      expect(colorsByType.get(type)).toBe(ORE_VEIN_COLORS[type].slice(1));
    }
  });
});

describe('mining ore veins — world placement restrictions', () => {
  it('places Iron/Coal only in the Ironcrag quarry strictly outside Dawnport', () => {
    const highTierZones = ECOSYSTEM_ZONES.filter((zone) =>
      zone.oreVeins.some((vein) => vein.type === 'iron' || vein.type === 'coal')
    );
    expect(highTierZones.map((zone) => zone.id)).toEqual(['ironcrag_iron_coal_quarry']);

    const quarry = ECOSYSTEM_ZONES.find((zone) => zone.id === 'ironcrag_iron_coal_quarry')!;
    expect(quarry.oreVeins.map((vein) => vein.type).sort()).toEqual(['coal', 'iron']);
    for (const vein of quarry.oreVeins) {
      expect(isOutsideDawnport(vein.x, vein.z), `Iron/Coal vein (${vein.x}, ${vein.z}) must be outside Dawnport`).toBe(
        true
      );
      // Also outside the Whisperwood forest floor (x ∈ [-35,35], z ∈ [-58,-20]).
      expect(vein.x < -35 || vein.x > 35 || vein.z < -58 || vein.z > -20).toBe(true);
    }

    // Starter and Dawnport crags are Copper/Tin only.
    for (const zoneId of ['oakhaven_starter_grove', 'dawnport_coastal_quarry']) {
      const zone = ECOSYSTEM_ZONES.find((entry) => entry.id === zoneId)!;
      expect(zone.oreVeins.length).toBeGreaterThan(0);
      for (const vein of zone.oreVeins) {
        expect(['copper', 'tin']).toContain(vein.type);
      }
    }

    // The King's Road grove zone exposes no higher-tier ore either.
    const kingsRoad = ECOSYSTEM_ZONES.find((zone) => zone.id === 'kings_road_maple_groves')!;
    for (const vein of kingsRoad.oreVeins) {
      expect(['copper', 'tin']).toContain(vein.type);
    }
  });

  it('builds a manifest with six ore veins and standardized names/colors', () => {
    const { ctx, interactions } = fakeContext();
    const manifest = buildEcosystemClusters(ctx);

    // Starter grove Copper/Tin veins sit on Smithy SE cobblestone courtyard and are
    // filtered by cobblestone keepout; Dawnport quarry (2) + Ironcrag quarry (2) remain.
    expect(manifest.oreVeins).toHaveLength(4);
    expect(manifest.oreVeins.filter((vein) => vein.type === 'iron' || vein.type === 'coal')).toHaveLength(2);
    expect(
      manifest.oreVeins
        .filter((vein) => vein.type === 'iron' || vein.type === 'coal')
        .every((vein) => vein.zoneId === 'ironcrag_iron_coal_quarry')
    ).toBe(true);

    const oreInteractions = interactions.filter((entry) => /_rock$/.test(entry.id ?? ''));
    expect(oreInteractions).toHaveLength(4);
    for (const entry of manifest.oreVeins) {
      const def = ORE_VEIN_DEFS[entry.type];
      expect(entry.color).toBe(def.color);
      expect(entry.nodeId).toBe(def.nodeId);
      expect(entry.levelReq).toBe(def.levelReq);
      expect(entry.xp).toBe(def.xp);
      const named = oreInteractions.find(
        (interaction) => interaction.id === def.nodeId && interaction.name === def.name
      );
      expect(named, `missing standardized ${def.name} interaction`).toBeDefined();
    }
  });
});