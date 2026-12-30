// @vitest-environment jsdom
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { GATHERING_NODES_DATA } from '../src/data/skillsData';
import {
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
  createOreMaterial,
  createOreMaterials,
  ECOSYSTEM_ZONES,
  ORE_VEIN_COLORS,
  ORE_VEIN_DEFS,
  ORE_VEIN_NAMES,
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

  it('exposes the canonical ore colors, names and a distinct per-ore material factory', () => {
    expect(ORE_VEIN_COLORS).toEqual({
      copper: '#b45309',
      tin: '#f8fafc',
      iron: '#9a3412',
      coal: '#0b0b0f'
    });
    expect(ORE_VEIN_NAMES).toEqual({
      copper: 'Copper Vein',
      tin: 'Tin Vein',
      iron: 'Iron Vein',
      coal: 'Coal Vein'
    });
    for (const type of ORE_VEIN_TYPES) {
      expect(ORE_VEIN_DEFS[type].color).toBe(ORE_VEIN_COLORS[type]);
      expect(ORE_VEIN_DEFS[type].name).toBe(ORE_VEIN_NAMES[type]);
    }

    const materials = ORE_VEIN_TYPES.map((type) => createOreMaterial(type));
    const hexes = materials.map((material) => `#${material.color.getHexString()}`);
    expect(hexes).toEqual(ORE_VEIN_TYPES.map((type) => ORE_VEIN_COLORS[type]));
    expect(new Set(hexes).size).toBe(ORE_VEIN_TYPES.length);

    const record = createOreMaterials();
    for (const type of ORE_VEIN_TYPES) {
      expect(record[type].color.getHexString()).toBe(ORE_VEIN_COLORS[type].slice(1));
    }
    expect(new Set(Object.values(record)).size).toBe(ORE_VEIN_TYPES.length);
  });

  it('keeps Oakhaven starter ore to Copper/Tin and moves Iron/Coal to a separate West quarry', () => {
    const oakhavenZones = ECOSYSTEM_ZONES.filter((zone) => zone.region === 'oakhaven');
    expect(oakhavenZones.length).toBeGreaterThan(0);
    for (const zone of oakhavenZones) {
      for (const vein of zone.oreVeins) {
        expect(['copper', 'tin']).toContain(vein.type);
      }
    }

    // The inner Dawnport coastal crag is Copper/Tin only.
    const quarry = ECOSYSTEM_ZONES.find((zone) => zone.id === 'dawnport_coastal_quarry');
    expect(quarry).toBeDefined();
    expect(quarry!.oreVeins.map((vein) => vein.type).sort()).toEqual(['copper', 'tin']);
    expect(quarry!.oreVeins.some((vein) => vein.type === 'iron' || vein.type === 'coal')).toBe(false);

    // The grouped higher-tier ore lives in a separate West quarry strictly
    // outside Dawnport's 2x land box (x ∈ [44,160], z ∈ [-64,76]).
    const westQuarry = ECOSYSTEM_ZONES.find((zone) => zone.id === 'west_rocky_quarry');
    expect(westQuarry).toBeDefined();
    expect(westQuarry!.oreVeins.map((vein) => vein.type).sort()).toEqual(['coal', 'iron']);
    const ironVein = westQuarry!.oreVeins.find((vein) => vein.type === 'iron')!;
    expect(ironVein.x).toBe(0);
    expect(ironVein.z).toBe(-66);
    for (const vein of westQuarry!.oreVeins) {
      const outsideDawnport = vein.x < 44 || vein.x > 160 || vein.z < -64 || vein.z > 76;
      expect(outsideDawnport, `${vein.type} must sit outside the Dawnport 2x footprint`).toBe(true);
      expect(Math.hypot(vein.x, vein.z + 66)).toBeLessThan(12);
    }

    // Every higher-tier ecosystem ore is confined to that single West quarry.
    const higherTierZones = ECOSYSTEM_ZONES.filter((zone) =>
      zone.oreVeins.some((vein) => vein.type === 'iron' || vein.type === 'coal')
    );
    expect(higherTierZones.map((zone) => zone.id)).toEqual(['west_rocky_quarry']);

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
    expect(manifest.oreVeins).toHaveLength(6);
    expect(manifest.trees.length).toBe(ECOSYSTEM_ZONES.reduce((sum, zone) => sum + zone.trees.length, 0));
    expect(manifest.boulders.length).toBe(ECOSYSTEM_ZONES.reduce((sum, zone) => sum + zone.boulders.length, 0));

    const starter = manifest.zones.find((zone) => zone.id === 'oakhaven_starter_grove')!;
    expect(starter.oreVeinCount).toBe(2);
    expect(starter.treeCount).toBeGreaterThanOrEqual(8);
    expect(starter.boulderCount).toBe(0);

    const quarryManifest = manifest.zones.find((zone) => zone.id === 'dawnport_coastal_quarry')!;
    expect(quarryManifest.oreVeinCount).toBe(2);
    expect(quarryManifest.treeCount).toBe(0);
    expect(quarryManifest.boulderCount).toBe(4);

    const westManifest = manifest.zones.find((zone) => zone.id === 'west_rocky_quarry')!;
    expect(westManifest.oreVeinCount).toBe(2);
    expect(westManifest.treeCount).toBe(0);
    expect(westManifest.boulderCount).toBe(4);

    // Every ore vein is registered through the gathering interaction path.
    const oreInteractions = interactions.filter((entry) => /_rock$/.test(entry.id ?? ''));
    expect(oreInteractions.length).toBeGreaterThanOrEqual(6);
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
      expect(entry.color).toBe(ORE_VEIN_COLORS[entry.type]);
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

    // Starter Copper/Tin replace the removed Iron/Coal at the deeper alcove.
    const starterCopper = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'oakhaven_starter_grove_copper_rock'
    );
    const starterTin = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'oakhaven_starter_grove_tin_rock'
    );
    expect(starterCopper).toBeDefined();
    expect(starterTin).toBeDefined();
    if (starterCopper?.kind === 'box') {
      expect(starterCopper.cx).toBeCloseTo(16.2);
      expect(starterCopper.cz).toBeCloseTo(9.6);
      expect(starterCopper.halfW).toBeCloseTo(1.05);
      expect(starterCopper.halfD).toBeCloseTo(1.05);
    }
    if (starterTin?.kind === 'box') {
      expect(starterTin.cx).toBeCloseTo(18.2);
      expect(starterTin.cz).toBeCloseTo(11.8);
      expect(starterTin.halfW).toBeCloseTo(1.05);
      expect(starterTin.halfD).toBeCloseTo(1.05);
    }

    // Inner Dawnport crag: Copper/Tin only (Iron/Coal moved to the West quarry).
    const expectedQuarry: Array<{ type: 'copper' | 'tin' | 'iron' | 'coal'; x: number; z: number }> = [
      { type: 'copper', x: 149.5, z: 53.5 },
      { type: 'tin', x: 154.0, z: 54.0 }
    ];
    for (const expected of expectedQuarry) {
      const vein = colliders.find(
        (c) =>
          c.tag === 'ore_rock' &&
          c.kind === 'box' &&
          c.id === `dawnport_coastal_quarry_${expected.type}_rock`
      );
      expect(vein, `missing Dawnport ${expected.type} vein`).toBeDefined();
      if (vein?.kind === 'box') {
        expect(vein.cx).toBeCloseTo(expected.x);
        expect(vein.cz).toBeCloseTo(expected.z);
        expect(vein.halfW).toBeCloseTo(1.15);
        expect(vein.halfD).toBeCloseTo(1.15);
      }
    }

    // The West Outskirts Iron/Coal crag sits around (0, -66), outside Dawnport.
    const expectedWestQuarry: Array<{ type: 'copper' | 'tin' | 'iron' | 'coal'; x: number; z: number }> = [
      { type: 'iron', x: 0, z: -66 },
      { type: 'coal', x: 0, z: -69.5 }
    ];
    for (const expected of expectedWestQuarry) {
      const vein = colliders.find(
        (c) =>
          c.tag === 'ore_rock' &&
          c.kind === 'box' &&
          c.id === `west_rocky_quarry_${expected.type}_rock`
      );
      expect(vein, `missing West ${expected.type} vein`).toBeDefined();
      if (vein?.kind === 'box') {
        expect(vein.cx).toBeCloseTo(expected.x);
        expect(vein.cz).toBeCloseTo(expected.z);
        expect(vein.halfW).toBeCloseTo(1.15);
        expect(vein.halfD).toBeCloseTo(1.15);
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
        id.startsWith('west_rocky_quarry_')
      );
    });
    expect(newOreBoxes).toHaveLength(6);
    for (let i = 0; i < newOreBoxes.length; i++) {
      for (let j = i + 1; j < newOreBoxes.length; j++) {
        const a = newOreBoxes[i];
        const b = newOreBoxes[j];
        if (a.kind !== 'box' || b.kind !== 'box') continue;
        expect(aabbOverlap(a, b)).toBe(false);
      }
    }
  });

  it('keeps Iron/Coal out of the keep and King\'s Road corridor while retaining the West quarry', () => {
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
    // The expanded Dawnport land footprint (2x) plus its east pier deck.
    const inDawnportFootprint = (c: (typeof colliders)[number]) => {
      const { x, z } = center(c);
      return (
        (x >= 44 && x <= 160 && z >= -64 && z <= 76) ||
        (x >= 150 && x <= 170 && z >= 0 && z <= 12)
      );
    };
    const outsideDawnportFootprint = (c: (typeof colliders)[number]) => !inDawnportFootprint(c);

    expect(ores.filter((c) => inKeep(c) && isHighTier(c))).toHaveLength(0);
    expect(ores.filter((c) => onKingsRoad(c) && isHighTier(c))).toHaveLength(0);
    expect(ores.filter((c) => inDawnportFootprint(c) && isHighTier(c))).toHaveLength(0);

    // The inner Dawnport crag is Copper/Tin only.
    const dawnportOres = ores.filter((c) => (c.id ?? '').startsWith('dawnport_coastal_quarry_'));
    expect(dawnportOres).toHaveLength(2);
    const dawnportIds = dawnportOres.map((c) => c.id ?? '');
    expect(dawnportIds.some((id) => id.endsWith('_copper_rock'))).toBe(true);
    expect(dawnportIds.some((id) => id.endsWith('_tin_rock'))).toBe(true);
    expect(dawnportIds.some((id) => id.endsWith('_iron_rock') || id.endsWith('_coal_rock'))).toBe(false);

    // The grouped Iron/Coal quarry lives outside Dawnport and the starter corridor.
    const quarryIron = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'west_rocky_quarry_iron_rock'
    );
    const quarryCoal = colliders.find(
      (c) => c.tag === 'ore_rock' && c.kind === 'box' && c.id === 'west_rocky_quarry_coal_rock'
    );
    expect(quarryIron).toBeDefined();
    expect(quarryCoal).toBeDefined();
    expect(quarryIron && outsideDawnportFootprint(quarryIron)).toBe(true);
    expect(quarryCoal && outsideDawnportFootprint(quarryCoal)).toBe(true);
    expect(quarryIron && onKingsRoad(quarryIron)).toBe(false);
    expect(quarryCoal && onKingsRoad(quarryCoal)).toBe(false);
  });

  it('places starter tree clusters/oak grove and the Dawnport/West quarry crag boulders', () => {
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

    const westBoulders = colliders.filter(
      (c) => c.tag === 'boulder' && (c.id ?? '').startsWith('west_rocky_quarry_boulder_')
    );
    expect(westBoulders).toHaveLength(4);
  });

  it('rebakes the NavGrid after cluster registration so quarry veins block navigation', () => {
    const navGrid = (shell as unknown as { navGrid: NavGrid | null }).navGrid;
    expect(navGrid).not.toBeNull();
    if (!navGrid) return;
    const colliders = shell.getColliders();

    // If the grid had been baked before the ecosystem clusters, these ore
    // centres would still read as walkable. The explicit rebake blocks them.
    expect(navGrid.isWalkable(16.2, 9.6)).toBe(false);
    expect(navGrid.isWalkable(18.2, 11.8)).toBe(false);
    expect(navGrid.isWalkable(149.5, 53.5)).toBe(false);
    expect(navGrid.isWalkable(154.0, 54.0)).toBe(false);
    expect(navGrid.isWalkable(0, -66)).toBe(false);
    expect(navGrid.isWalkable(0, -69.5)).toBe(false);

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

    // The West Iron/Coal crag is baked into the same grid too: its approach
    // route stays clear of both veins and the surrounding crag boulders.
    const westApproach = navGrid.findPath(8, -58, -8, -74);
    expect(westApproach).not.toBeNull();
    expect(westApproach!.length).toBeGreaterThan(2);
    for (const waypoint of westApproach!) {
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