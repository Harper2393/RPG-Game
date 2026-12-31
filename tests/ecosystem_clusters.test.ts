// @vitest-environment jsdom
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GATHERING_NODES_DATA } from '../src/data/skillsData';
import {
  DAWNPORT_MAX_X,
  DAWNPORT_MIN_X,
  KEEP_HALF_X,
  NORTH_WALL_Z,
  SceneShell,
  SOUTH_WALL_Z
} from '../src/renderer/SceneShell';
import { WorldCollisionSystem } from '../src/renderer/WorldCollision';
import type { ProceduralTextureLibrary } from '../src/renderer/ProceduralTextures';
import type { SceneInteraction } from '../src/renderer/SceneShell';
import {
  buildEcosystemClusters,
  ECOSYSTEM_ZONES,
  ORE_VEIN_DEFS,
  ORE_VEIN_TYPES,
  type EcosystemClusterContext,
} from '../src/world/ecosystemClusters';
import { NavGrid } from '../src/world/NavGrid';

const KEEP_MIN_X = -KEEP_HALF_X;
const KEEP_MAX_X = KEEP_HALF_X;
const KEEP_MIN_Z = NORTH_WALL_Z;
const KEEP_MAX_Z = SOUTH_WALL_Z;

function isInsideKeep(x: number, z: number): boolean {
  return x > KEEP_MIN_X && x < KEEP_MAX_X && z > KEEP_MIN_Z && z < KEEP_MAX_Z;
}

function oreTypeFromId(id: string): 'copper' | 'tin' | 'iron' | 'coal' | null {
  if (/copper/i.test(id)) return 'copper';
  if (/tin/i.test(id)) return 'tin';
  if (/iron/i.test(id)) return 'iron';
  if (/coal/i.test(id)) return 'coal';
  return null;
}

function aabbOverlap(
  a: { cx: number; cz: number; halfW: number; halfD: number },
  b: { cx: number; cz: number; halfW: number; halfD: number }
): boolean {
  return (
    Math.abs(a.cx - b.cx) < a.halfW + b.halfW - 1e-6 &&
    Math.abs(a.cz - b.cz) < a.halfD + b.halfD - 1e-6
  );
}

function fakeContext(): {
  ctx: EcosystemClusterContext;
  interactions: SceneInteraction[];
  registered: Array<{ id: string; x: number; z: number }>;
} {
  const interactions: SceneInteraction[] = [];
  const registered: Array<{ id: string; x: number; z: number }> = [];
  const ctx: EcosystemClusterContext = {
    scene: new THREE.Scene(),
    worldCollision: new WorldCollisionSystem({ minX: -170, maxX: 170, minZ: -170, maxZ: 170 }),
    textures: { getFoliage: () => null } as unknown as ProceduralTextureLibrary,
    castShadowMesh: <T extends THREE.Mesh>(m: T): T => {
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    },
    registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => {
      interactions.push(interaction);
      registered.push({
        id: interaction.id ?? '',
        x: object.position.x,
        z: object.position.z
      });
    },
    addContactShadow: () => null,
    getTerrainHeight: () => 0
  };
  return { ctx, interactions, registered };
}

describe('Phase 2 ecosystem clusters — data & placement', () => {
  it('standardizes ore definitions on the four OSRS ores with skillsData-aligned levels/XP', () => {
    expect([...ORE_VEIN_TYPES].sort()).toEqual(['coal', 'copper', 'iron', 'tin']);
    const dataById = new Map(GATHERING_NODES_DATA.map((node) => [node.id, node]));
    for (const type of ORE_VEIN_TYPES) {
      const def = ORE_VEIN_DEFS[type];
      const data = dataById.get(def.nodeId);
      expect(data, `missing gathering node ${def.nodeId}`).toBeDefined();
      expect(data!.levelReq).toBe(def.levelReq);
      expect(data!.xp).toBe(def.xp);
      expect(data!.itemId).toBe(def.itemId);
      expect(data!.requiredTool).toBe(def.requiredTool);
    }
    expect(ORE_VEIN_DEFS.copper.levelReq).toBe(1);
    expect(ORE_VEIN_DEFS.copper.xp).toBe(17.5);
    expect(ORE_VEIN_DEFS.iron.levelReq).toBe(15);
    expect(ORE_VEIN_DEFS.iron.xp).toBe(35);
    expect(ORE_VEIN_DEFS.coal.levelReq).toBe(30);
    expect(ORE_VEIN_DEFS.coal.xp).toBe(50);
  });

  it('keeps Oakhaven starter ore to Copper/Tin and puts Iron/Coal in the outside-Dawnport quarry', () => {
    const keepZone = ECOSYSTEM_ZONES.find((zone) => zone.id === 'oakhaven_starter_grove')!;
    expect(keepZone).toBeDefined();
    for (const vein of keepZone.oreVeins) {
      expect(['copper', 'tin']).toContain(vein.type);
    }

    const dawnport = ECOSYSTEM_ZONES.find((zone) => zone.id === 'dawnport_coastal_quarry');
    expect(dawnport).toBeDefined();
    expect(dawnport!.oreVeins.map((vein) => vein.type).sort()).toEqual(['copper', 'tin']);

    // The Iron/Coal rocky quarry is strictly outside the Dawnport 2x footprint
    // (x ∈ [44,160], z ∈ [-64,76]).
    const ironCoalQuarry = ECOSYSTEM_ZONES.find((zone) => zone.id === 'ironcrag_iron_coal_quarry');
    expect(ironCoalQuarry).toBeDefined();
    expect(ironCoalQuarry!.oreVeins.map((vein) => vein.type).sort()).toEqual(['coal', 'iron']);
    for (const vein of ironCoalQuarry!.oreVeins) {
      const outsideDawnport =
        vein.x < DAWNPORT_MIN_X ||
        vein.x > DAWNPORT_MAX_X ||
        vein.z < -64 ||
        vein.z > 76;
      expect(outsideDawnport, `Iron/Coal vein (${vein.x}, ${vein.z}) must be outside Dawnport`).toBe(true);
    }

    // All six new ore veins use Axis-aligned WorldCollision boxes (no circles).
    const oreBoxes = ECOSYSTEM_ZONES.flatMap((zone) =>
      zone.oreVeins.map((vein) => ({
        zoneId: zone.id,
        cx: vein.x,
        cz: vein.z,
        halfW: vein.halfW ?? 0,
        halfD: vein.halfD ?? 0
      }))
    );
    expect(oreBoxes).toHaveLength(6);
    for (const vein of oreBoxes) {
      expect(vein.halfW).toBeGreaterThan(0);
      expect(vein.halfD).toBeGreaterThan(0);
    }
    for (let i = 0; i < oreBoxes.length; i++) {
      for (let j = i + 1; j < oreBoxes.length; j++) {
        expect(aabbOverlap(oreBoxes[i], oreBoxes[j])).toBe(false);
      }
    }
  });

  it('builds groves, quarry boulders and a complete build manifest', () => {
    const { ctx, interactions } = fakeContext();
    const manifest = buildEcosystemClusters(ctx);

    expect(manifest.zones).toHaveLength(ECOSYSTEM_ZONES.length);
    // Starter grove Copper/Tin veins sit on Smithy SE cobblestone courtyard and are
    // filtered by cobblestone keepout; Dawnport quarry (2) + Ironcrag quarry (2) remain.
    expect(manifest.oreVeins).toHaveLength(4);
    expect(manifest.trees.length).toBe(ECOSYSTEM_ZONES.reduce((sum, zone) => sum + zone.trees.length, 0));
    expect(manifest.boulders.length).toBe(ECOSYSTEM_ZONES.reduce((sum, zone) => sum + zone.boulders.length, 0));

    const starter = manifest.zones.find((zone) => zone.id === 'oakhaven_starter_grove')!;
    expect(starter.oreVeinCount).toBe(2);
    expect(starter.treeCount).toBeGreaterThanOrEqual(8);
    expect(starter.boulderCount).toBe(0);

    // Starter grove Copper/Tin veins sit on Smithy SE cobblestone courtyard and are
    // filtered by cobblestone keepout — none appear in the manifest.
    const starterManifestVeins = manifest.oreVeins.filter(
      (v) => v.zoneId === 'oakhaven_starter_grove'
    );
    expect(starterManifestVeins).toHaveLength(0);
    expect(starter.boulderCount).toBe(0);

    const quarryManifest = manifest.zones.find((zone) => zone.id === 'dawnport_coastal_quarry')!;
    expect(quarryManifest.oreVeinCount).toBe(2);
    expect(quarryManifest.treeCount).toBe(0);
    expect(quarryManifest.boulderCount).toBe(4);

    const ironCoalManifest = manifest.zones.find((zone) => zone.id === 'ironcrag_iron_coal_quarry')!;
    expect(ironCoalManifest).toBeDefined();
    expect(ironCoalManifest.oreVeinCount).toBe(2);
    expect(ironCoalManifest.treeCount).toBe(0);
    expect(ironCoalManifest.boulderCount).toBe(5);

    // Every ore vein is registered through the gathering interaction path.
    const oreInteractions = interactions.filter((entry) => /_rock$/.test(entry.id ?? ''));
    expect(oreInteractions.length).toBeGreaterThanOrEqual(4);
    for (const type of ORE_VEIN_TYPES) {
      expect(oreInteractions.some((entry) => entry.id === `${type}_rock`)).toBe(true);
    }

    // All six new ore boxes are separated (no overlapping collision volumes).
    const zoneById = new Map(ECOSYSTEM_ZONES.map((zone) => [zone.id, zone]));
    for (const entry of manifest.oreVeins) {
      const zone = zoneById.get(entry.zoneId)!;
      const placement = zone.oreVeins.find(
        (vein) => vein.type === entry.type && vein.x === entry.x && vein.z === entry.z
      )!;
      expect(placement.halfW).toBeGreaterThan(0);
      expect(placement.halfD).toBeGreaterThan(0);
    }

    // The manifest exposes per-ore level/XP/color used by the world UI.
    for (const entry of manifest.oreVeins) {
      const def = ORE_VEIN_DEFS[entry.type];
      expect(entry.levelReq).toBe(def.levelReq);
      expect(entry.xp).toBe(def.xp);
      expect(entry.color).toBe(def.color);
      expect(entry.nodeId).toBe(def.nodeId);
    }
  });
});

describe('Phase 2 ecosystem clusters — SceneShell wiring', () => {
  let shell: SceneShell;

  beforeAll(() => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 844, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 390, configurable: true });
    document.body.appendChild(container);
    shell = new SceneShell(container);
  });

  it('registers the new ore veins as boxes and keeps Iron/Coal out of Oakhaven Keep', () => {
    const colliders = shell.getColliders();
    const isBoxOre = (c: (typeof colliders)[number]) =>
      (c.tag === 'ore_rock' || c.tag === 'ore') && c.kind === 'box';

    // Starter Copper/Tin veins sit on Smithy SE cobblestone courtyard and are
    // filtered by cobblestone keepout — they must NOT appear as colliders.
    const starterCopper = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'oakhaven_starter_grove_copper_rock'
    );
    const starterTin = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'oakhaven_starter_grove_tin_rock'
    );
    expect(starterCopper).toBeUndefined();
    expect(starterTin).toBeUndefined();

    // Dawnport crag is Copper/Tin only; Iron/Coal live in the Ironcrag quarry.
    const expectedQuarry: Array<{ type: 'copper' | 'tin' | 'iron' | 'coal'; x: number; z: number }> = [
      { type: 'copper', x: 149.5, z: 53.5 },
      { type: 'tin', x: 154.0, z: 54.0 },
      { type: 'iron', x: -3.5, z: -66.0 },
      { type: 'coal', x: 3.5, z: -66.0 }
    ];
    const quarryPrefix = (type: string) =>
      type === 'iron' || type === 'coal' ? 'ironcrag_iron_coal_quarry_' : 'dawnport_coastal_quarry_';
    for (const expected of expectedQuarry) {
      const vein = colliders.find(
        (c) =>
          c.tag === 'ore_rock' &&
          c.kind === 'box' &&
          c.id === `${quarryPrefix(expected.type)}${expected.type}_rock`
      );
      expect(vein, `missing ${expected.type} vein`).toBeDefined();
      if (vein?.kind === 'box') {
        expect(vein.cx).toBeCloseTo(expected.x);
        expect(vein.cz).toBeCloseTo(expected.z);
        expect(vein.halfW).toBeCloseTo(expected.type === 'iron' || expected.type === 'coal' ? 1.25 : 1.15);
        expect(vein.halfD).toBeCloseTo(expected.type === 'iron' || expected.type === 'coal' ? 1.25 : 1.15);
      }
    }

    // No Iron/Coal ore collider may sit inside the Oakhaven Keep bounds.
    const keepOre = colliders.filter(
      (c) =>
        (c.tag === 'ore_rock' || c.tag === 'ore') &&
        isInsideKeep(c.kind === 'circle' ? c.x : c.cx, c.kind === 'circle' ? c.z : c.cz)
    );
    expect(keepOre.length).toBeGreaterThanOrEqual(2);
    for (const c of keepOre) {
      expect(['copper', 'tin']).toContain(oreTypeFromId(c.id ?? ''));
    }

    // All six new ore boxes are separated (no overlapping collision volumes).
    const newOreBoxes = colliders.filter(isBoxOre).filter((c) => {
      const id = c.id ?? '';
      return (
        id.startsWith('oakhaven_starter_grove_') ||
        id.startsWith('dawnport_coastal_quarry_') ||
        id.startsWith('ironcrag_iron_coal_quarry_')
      );
    });
    expect(newOreBoxes).toHaveLength(4);
    for (let i = 0; i < newOreBoxes.length; i++) {
      for (let j = i + 1; j < newOreBoxes.length; j++) {
        const a = newOreBoxes[i];
        const b = newOreBoxes[j];
        if (a.kind !== 'box' || b.kind !== 'box') continue;
        expect(aabbOverlap(a, b)).toBe(false);
      }
    }
  });

  it('keeps Iron/Coal out of the keep, King\'s Road and Whisperwood, with the quarry outside Dawnport', () => {
    const colliders = shell.getColliders();
    const ores = colliders.filter((c) => c.tag === 'ore_rock' || c.tag === 'ore');
    const center = (c: (typeof colliders)[number]) => ({
      x: c.kind === 'box' ? c.cx : c.x,
      z: c.kind === 'box' ? c.cz : c.z
    });
    const isHighTier = (c: (typeof colliders)[number]) => {
      const type = oreTypeFromId(c.id ?? '');
      return type === 'iron' || type === 'coal';
    };
    const inKeep = (c: (typeof colliders)[number]) => {
      const { x, z } = center(c);
      return x > -21.5 && x < 21.5 && z > -16 && z < 15;
    };
    // The full Oakhaven -> Silverbrook -> Dawnport approach corridor.
    const onKingsRoad = (c: (typeof colliders)[number]) => {
      const { x, z } = center(c);
      return x > 24 && x < 82 && z > -20 && z < 26;
    };
    // Whisperwood forest floor (the northern woods above the Ironcrag outer ridge).
    const inWhisperwood = (c: (typeof colliders)[number]) => {
      const { x, z } = center(c);
      return x > -35 && x < 35 && z > -58 && z < -20;
    };

    expect(ores.filter((c) => inKeep(c) && isHighTier(c))).toHaveLength(0);
    expect(ores.filter((c) => onKingsRoad(c) && isHighTier(c))).toHaveLength(0);
    expect(ores.filter((c) => inWhisperwood(c) && isHighTier(c))).toHaveLength(0);

    // The Iron/Coal rocky quarry exists outside Dawnport and keeps its higher-tier ore.
    const quarryIron = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'ironcrag_iron_coal_quarry_iron_rock'
    );
    const quarryCoal = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'ironcrag_iron_coal_quarry_coal_rock'
    );
    expect(quarryIron).toBeDefined();
    expect(quarryCoal).toBeDefined();
    for (const quarry of [quarryIron, quarryCoal]) {
      if (!quarry) continue;
      const { x, z } = center(quarry);
      expect(onKingsRoad(quarry)).toBe(false);
      expect(x < DAWNPORT_MIN_X || x > DAWNPORT_MAX_X || z < -64 || z > 76).toBe(true);
    }
  });

  it('places starter tree clusters/oak grove and the Dawnport quarry crag boulders', () => {
    const colliders = shell.getColliders();
    const starterTrees = colliders.filter(
      (c) => c.tag === 'tree' && (c.id ?? '').startsWith('oakhaven_starter_grove_')
    );
    expect(starterTrees.length).toBe(10);
    const starterOaks = starterTrees.filter((c) => (c.id ?? '').includes('_oak_'));
    expect(starterOaks.length).toBe(7);
    const starterWillows = starterTrees.filter((c) => (c.id ?? '').includes('_willow_'));
    expect(starterWillows.length).toBe(2);
    const starterPines = starterTrees.filter((c) => (c.id ?? '').includes('_pine_'));
    expect(starterPines.length).toBe(1);

    const quarryBoulders = colliders.filter(
      (c) => c.tag === 'boulder' && (c.id ?? '').startsWith('dawnport_coastal_quarry_boulder_')
    );
    expect(quarryBoulders).toHaveLength(4);
  });

  it('rebakes the NavGrid after cluster registration so quarry veins block navigation', () => {
    const navGrid = (shell as unknown as { navGrid: NavGrid | null }).navGrid;
    expect(navGrid).not.toBeNull();
    if (!navGrid) return;
    const colliders = shell.getColliders();

    // Starter grove veins sit on cobblestone and are filtered, so they don't block NavGrid.
    // Dawnport quarry + Ironcrag quarry veins do block navigation.
    expect(navGrid.isWalkable(16.2, 9.6)).toBe(true);
    expect(navGrid.isWalkable(18.2, 11.8)).toBe(true);
    expect(navGrid.isWalkable(149.5, 53.5)).toBe(false);
    expect(navGrid.isWalkable(-3.5, -66.0)).toBe(false);
    expect(navGrid.isWalkable(3.5, -66.0)).toBe(false);

    // A short-world route survives the new groves and stays walkable.
    const path = navGrid.findPath(8, 8, 40, 20);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(2);
    for (const waypoint of path!) {
      expect(navGrid.isWalkable(waypoint.x, waypoint.z)).toBe(true);
    }

    // The Dawnport quarry is baked into the same grid: approach paths reach it
    // without entering any ore volume.
    const quarryApproach = navGrid.findPath(130, 55, 145, 52);
    expect(quarryApproach).not.toBeNull();
    expect(quarryApproach!.length).toBeGreaterThan(2);
    for (const waypoint of quarryApproach!) {
      expect(navGrid.isWalkable(waypoint.x, waypoint.z)).toBe(true);
    }

    // The starter Copper/Tin pair remains reachable from the keep courtyard.
    const starterPath = navGrid.findPath(8, 8, 16.2, 9.6);
    expect(starterPath).not.toBeNull();
    expect(starterPath!.length).toBeGreaterThan(0);
    // The final waypoint is snapped to the walkable rim of the vein box.
    const last = starterPath![starterPath!.length - 1];
    expect(navGrid.isWalkable(last.x, last.z)).toBe(true);

    const centerOf = (c: (typeof colliders)[number]) =>
      c.kind === 'box' ? { x: c.cx, z: c.cz } : { x: c.x, z: c.z };

    // Willow and Maple grove trunks and the quarry crag boulders are baked in.
    const groveZoneIds = [
      'silverbrook_river_willows',
      'dawnport_coastal_willows',
      'kings_road_maple_groves'
    ];
    for (const zoneId of groveZoneIds) {
      const groveTrees = colliders.filter(
        (c) => c.tag === 'tree' && (c.id ?? '').startsWith(`${zoneId}_`)
      );
      expect(groveTrees.length).toBeGreaterThan(0);
      for (const tree of groveTrees) {
        const { x, z } = centerOf(tree);
        expect(navGrid.isWalkable(x, z)).toBe(false);
      }
    }
    const quarryBoulders = colliders.filter((c) =>
      (c.id ?? '').startsWith('dawnport_coastal_quarry_boulder_')
    );
    expect(quarryBoulders).toHaveLength(4);
    for (const boulder of quarryBoulders) {
      const { x, z } = centerOf(boulder);
      expect(navGrid.isWalkable(x, z)).toBe(false);
    }
  });
});