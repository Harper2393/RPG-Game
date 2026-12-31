import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import { applyTwilightShader } from '../renderer/TwilightShader';
import { createTimberFramedBuilding } from './fantasyArchitecture';
import { createIronBandedBarrel, createIronBandedCrateStack } from './fantasyAssets';
import type { NavGrid } from './NavGrid';

/**
 * Phase 2 — Grouped Skilling Groves & Mining Quarries.
 *
 * This module is the single place that owns Phase 2 ecosystem placement:
 *   - Oakhaven Keep starter alcove: Copper + Tin only (no Iron/Coal in the keep).
 *   - Dawnport outskirts coastal quarry: Copper + Tin only.
 *   - Ironcrag Ridge rocky quarry: Iron + Coal, strictly outside Dawnport.
 *   - Silverbrook river + Dawnport coastal Willow groves.
 *   - King's Road / Dawnport approach Maple groves.
 *
 * Iron/Coal are never placed in the Keep, the King's Road corridor, or
 * Whisperwood; they exist only in the Ironcrag Ridge rocky quarry north of the
 * Dawnport footprint. Copper/Tin are the only ores in the starter and King's
 * Road areas. All ore veins use the four standardized OSRS-tier ores with
 * distinct unmistakable vein materials, Mining level/XP data matching
 * src/data/skillsData.ts, a grounded contact shadow, an axis-aligned
 * WorldCollision AABB, and registration through the normal gathering path.
 *
 * SceneShell calls buildEcosystemClusters() before its final NavGrid bake, then
 * rebakes the grid with rebakeNavigationGrid() so every new collider is baked
 * into the same A-star/wander navigation data used by players, NPCs and monsters.
 */

export type OreVeinType = 'copper' | 'tin' | 'iron' | 'coal';
export type TreeKind = 'oak' | 'willow' | 'maple' | 'pine' | 'yew';

/**
 * Canonical vein palette. The four colors are deliberately far apart in hue,
 * value and saturation so Copper, Tin, Iron and Coal read as different rocks
 * even in silhouette or at a distance.
 */
export const ORE_VEIN_COLORS: Readonly<Record<OreVeinType, string>> = {
  copper: '#b45309', // warm orange-brown
  tin: '#f8fafc', // bright silvery-white
  iron: '#9a3412', // dark rusty red-brown
  coal: '#0b0b0f' // deep jet-black
};

export interface OreVeinMaterialStyle {
  readonly color: string;
  readonly emissive: string;
  readonly emissiveIntensity: number;
  readonly roughness: number;
  readonly metalness: number;
}

/** Per-ore material response layered on top of the canonical vein color. */
export const ORE_VEIN_MATERIAL_STYLES: Readonly<Record<OreVeinType, OreVeinMaterialStyle>> = {
  copper: {
    color: ORE_VEIN_COLORS.copper,
    emissive: '#7c2d12',
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.8
  },
  tin: {
    color: ORE_VEIN_COLORS.tin,
    emissive: '#cbd5e1',
    emissiveIntensity: 0.16,
    roughness: 0.18,
    metalness: 0.9
  },
  iron: {
    color: ORE_VEIN_COLORS.iron,
    emissive: '#450a0a',
    emissiveIntensity: 0.3,
    roughness: 0.44,
    metalness: 0.55
  },
  coal: {
    color: ORE_VEIN_COLORS.coal,
    emissive: '#1a1a1f',
    emissiveIntensity: 0.12,
    roughness: 0.94,
    metalness: 0.02
  }
};

export function createOreVeinMaterial(type: OreVeinType): THREE.MeshStandardMaterial {
  const style = ORE_VEIN_MATERIAL_STYLES[type];
  return new THREE.MeshStandardMaterial({
    color: style.color,
    emissive: style.emissive,
    emissiveIntensity: style.emissiveIntensity,
    roughness: style.roughness,
    metalness: style.metalness
  });
}

export interface OreVeinDef {
  readonly type: OreVeinType;
  readonly nodeId: string;
  readonly name: string;
  /** Distinct crystalline vein color shared by the ore meshes. */
  readonly color: string;
  readonly levelReq: number;
  readonly xp: number;
  readonly itemId: string;
  readonly requiredTool: 'pickaxe';
  readonly baseTicks: number;
  readonly successChanceBase: number;
  readonly location: string;
}

/**
 * Canonical ore progression, kept aligned with GATHERING_NODES_DATA in
 * src/data/skillsData.ts so world placement and engine rules cannot drift.
 */
export const ORE_VEIN_DEFS: Readonly<Record<OreVeinType, OreVeinDef>> = {
  copper: {
    type: 'copper',
    nodeId: 'copper_rock',
    name: 'Copper Vein',
    color: ORE_VEIN_COLORS.copper,
    levelReq: 1,
    xp: 17.5,
    itemId: 'copper_ore',
    requiredTool: 'pickaxe',
    baseTicks: 4,
    successChanceBase: 0.75,
    location: 'Oakhaven Quarry'
  },
  tin: {
    type: 'tin',
    nodeId: 'tin_rock',
    name: 'Tin Vein',
    color: ORE_VEIN_COLORS.tin,
    levelReq: 1,
    xp: 17.5,
    itemId: 'tin_ore',
    requiredTool: 'pickaxe',
    baseTicks: 4,
    successChanceBase: 0.75,
    location: 'Oakhaven Quarry'
  },
  iron: {
    type: 'iron',
    nodeId: 'iron_rock',
    name: 'Iron Vein',
    color: ORE_VEIN_COLORS.iron,
    levelReq: 15,
    xp: 35,
    itemId: 'iron_ore',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.6,
    location: 'Ironcrag Quarry'
  },
  coal: {
    type: 'coal',
    nodeId: 'coal_rock',
    name: 'Coal Vein',
    color: ORE_VEIN_COLORS.coal,
    levelReq: 30,
    xp: 50,
    itemId: 'coal',
    requiredTool: 'pickaxe',
    baseTicks: 5,
    successChanceBase: 0.52,
    location: 'Ironcrag Quarry'
  }
};

export const ORE_VEIN_TYPES: readonly OreVeinType[] = ['copper', 'tin', 'iron', 'coal'];

export function getOreVeinDef(type: OreVeinType): OreVeinDef {
  return ORE_VEIN_DEFS[type];
}

export function isOreVeinType(value: string): value is OreVeinType {
  return value === 'copper' || value === 'tin' || value === 'iron' || value === 'coal';
}

export interface OreVeinPlacement {
  readonly type: OreVeinType;
  readonly x: number;
  readonly z: number;
  /** Display name for the long-press / hover label. */
  readonly name?: string;
  /** Half-extents of the WorldCollision AABB. Defaults to a 3.0 x 3.0 crag. */
  readonly halfW?: number;
  readonly halfD?: number;
}

export interface TreePlacement {
  readonly kind: TreeKind;
  readonly x: number;
  readonly z: number;
  readonly scale?: number;
  /** Oak/Willow/Maple are gathering nodes by default; pines/yews are scenery. */
  readonly gathering?: boolean;
  readonly name?: string;
  /** Override the gathering node id (defaults by kind). */
  readonly nodeId?: string;
}

export interface BoulderPlacement {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly name?: string;
}

export interface EcosystemZoneSpec {
  readonly id: string;
  readonly name: string;
  readonly region: 'oakhaven' | 'dawnport-outskirts';
  readonly oreVeins: readonly OreVeinPlacement[];
  readonly trees: readonly TreePlacement[];
  readonly boulders: readonly BoulderPlacement[];
}

/**
 * Phase 2 cluster layout. Coordinates are authored against the flattened
 * Oakhaven courtyard (y=0) and the Dawnport 2x ward (y=0), so every prop
 * seats cleanly on terrain.
 */
export const ECOSYSTEM_ZONES: readonly EcosystemZoneSpec[] = [
  {
    id: 'oakhaven_starter_grove',
    name: 'Oakhaven Keep — Starter Rocky Mining Alcove',
    region: 'oakhaven',
    // Starter rule: Copper and Tin only. Higher-tier ore is confined to the
    // Ironcrag Ridge rocky quarry, outside Dawnport.
    oreVeins: [
      { type: 'copper', x: 16.2, z: 9.6, halfW: 1.05, halfD: 1.05, name: 'Copper Vein' },
      { type: 'tin', x: 18.2, z: 11.8, halfW: 1.05, halfD: 1.05, name: 'Tin Vein' }
    ],
    trees: [
      // Relocated strictly outside Oakhaven Keep walls (zero trees inside courtyard,
      // training yard, or next to NW market stalls) while preserving all 10 starter
      // woodcutting nodes (7 oak, 2 willow, 1 pine).
      { kind: 'oak', x: -26.5, z: -18.5, name: 'Starter Oak' },
      { kind: 'willow', x: 25.0, z: 16.5, name: 'Starter Willow' },
      { kind: 'pine', x: -25.0, z: -25.5, scale: 1.0, gathering: false, name: 'Starter Pine' },
      { kind: 'oak', x: 32.0, z: 19.5, scale: 0.95, name: 'Starter Grove Oak' },
      { kind: 'willow', x: -25.0, z: 16.5, name: 'Starter Riparian Willow' },
      { kind: 'oak', x: 28.5, z: -18.5, name: 'Starter Canopy Oak' },
      { kind: 'oak', x: 31.5, z: -20.5, scale: 1.05, name: 'Oak Grove Elder' },
      { kind: 'oak', x: 33.0, z: -16.5, name: 'Oak Grove Canopy' },
      { kind: 'oak', x: -30.5, z: -20.5, scale: 0.95, name: 'Oak Grove Branch' },
      { kind: 'oak', x: -28.0, z: -23.0, scale: 0.95, name: 'Oak Grove Path' }
    ],
    boulders: []
  },
  {
    id: 'dawnport_coastal_quarry',
    name: 'Dawnport Outskirts — Coastal Quarry',
    region: 'dawnport-outskirts',
    // Copper/Tin coastal crag. Iron/Coal live only in the Ironcrag Ridge
    // rocky quarry north of the Dawnport footprint.
    oreVeins: [
      { type: 'copper', x: 149.5, z: 53.5, halfW: 1.15, halfD: 1.15, name: 'Copper Vein' },
      { type: 'tin', x: 154.0, z: 54.0, halfW: 1.15, halfD: 1.15, name: 'Tin Vein' }
    ],
    trees: [],
    boulders: [
      { x: 146.5, z: 57.0, radius: 1.5, name: 'Quarry Crag West' },
      { x: 157.0, z: 57.5, radius: 1.5, name: 'Quarry Crag East' },
      { x: 149.0, z: 61.0, radius: 1.4, name: 'Quarry Crag North' },
      { x: 157.0, z: 50.5, radius: 1.4, name: 'Quarry Crag South' }
    ]
  },
  {
    id: 'ironcrag_iron_coal_quarry',
    name: 'Ironcrag Ridge — Iron & Coal Rocky Quarry',
    region: 'oakhaven',
    // Strictly outside the Dawnport 2x footprint (x ∈ [44,160], z ∈ [-64,76]):
    // this is the only place in the world where Iron or Coal can be mined.
    oreVeins: [
      { type: 'iron', x: -3.5, z: -66.0, halfW: 1.25, halfD: 1.25, name: 'Iron Vein' },
      { type: 'coal', x: 3.5, z: -66.0, halfW: 1.25, halfD: 1.25, name: 'Coal Vein' }
    ],
    trees: [],
    boulders: [
      { x: -8.5, z: -63.0, radius: 1.8, name: 'Quarry Crag West' },
      { x: 8.5, z: -63.0, radius: 1.8, name: 'Quarry Crag East' },
      { x: -7.5, z: -70.0, radius: 1.6, name: 'Quarry Crag North' },
      { x: 7.5, z: -70.0, radius: 1.6, name: 'Quarry Crag South' },
      { x: 0.0, z: -73.0, radius: 1.7, name: 'Quarry Crag Far' }
    ]
  },
  {
    id: 'silverbrook_river_willows',
    name: 'Silverbrook Riverside Willow Grove',
    region: 'dawnport-outskirts',
    oreVeins: [],
    trees: [
      { kind: 'willow', x: 45.5, z: -30, name: 'Northbank Willow' },
      { kind: 'willow', x: 46.2, z: -26, scale: 1.05, name: 'Riverside Willow' },
      { kind: 'willow', x: 47.0, z: -22, scale: 0.95, name: 'Riverbend Willow' },
      { kind: 'willow', x: 45.8, z: -18, name: 'Willow Bend' },
      { kind: 'willow', x: 58.5, z: -30, scale: 1.0, name: 'Eastbank Willow' },
      { kind: 'willow', x: 58.5, z: -24, scale: 0.95, name: 'Eastbank Reach' },
      { kind: 'willow', x: 44.0, z: 22.0, name: 'Southbank Willow' },
      { kind: 'willow', x: 49.0, z: 22, name: 'Willow Reach' },
      { kind: 'willow', x: 47.0, z: 28, scale: 0.95, name: 'Willow Bend South' }
    ],
    boulders: []
  },
  {
    id: 'dawnport_coastal_willows',
    name: 'Dawnport Coastal Willow Grove',
    region: 'dawnport-outskirts',
    oreVeins: [],
    trees: [
      { kind: 'willow', x: 46.0, z: 38, name: 'Cliff Willow' },
      { kind: 'willow', x: 48.0, z: 43, name: 'Shore Willow' },
      { kind: 'willow', x: 50.5, z: 49, scale: 0.95, name: 'Bay Willow' }
    ],
    boulders: []
  },
  {
    id: 'kings_road_maple_groves',
    name: "King's Road & Dawnport Approach Maple Groves",
    region: 'dawnport-outskirts',
    oreVeins: [],
    trees: [
      { kind: 'maple', x: 28, z: -12, name: "King's Road Grove Maple" },
      { kind: 'maple', x: 30, z: -10, scale: 1.05, name: "King's Road North Maple" },
      { kind: 'maple', x: 31, z: -14, name: 'Roadside Maple' },
      { kind: 'maple', x: 26, z: 8, name: 'Valley Approach Maple' },
      { kind: 'maple', x: 29, z: 13, name: "King's Road South Maple" },
      { kind: 'maple', x: 34.5, z: 6.2, name: 'King\'s Road Crossing Maple' },
      { kind: 'maple', x: 34, z: 14, name: 'Dawnport Approach Maple' },
      { kind: 'maple', x: 40, z: -20, scale: 1.05, name: 'North Road Maple' },
      { kind: 'maple', x: 42, z: 20.5, name: 'Dawnport Gate Maple' },
      { kind: 'maple', x: 46, z: 26, name: 'Harbor Approach Maple' }
    ],
    boulders: []
  }
];

export interface EcosystemAmbientNpcSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  robe: string;
  trim: string;
  speed: number;
  radius: number;
  phase: number;
}

export interface EcosystemClusterContext {
  scene: THREE.Scene;
  worldCollision: WorldCollisionSystem;
  textures: ProceduralTextureLibrary;
  castShadowMesh: (mesh: THREE.Mesh, receive?: boolean) => THREE.Mesh;
  registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => void;
  addContactShadow: (x: number, z: number, scale: number) => THREE.Mesh | null;
  getTerrainHeight: (x: number, z: number) => number;
  /** Shared wind uniform from SceneShell, when available (optional sway). */
  windTimeUniform?: { value: number };
  /** Optional hook to spawn wandering ambient NPCs (e.g. Oakhaven Farmer Rowan). */
  spawnAmbientNpc?: (spec: EcosystemAmbientNpcSpec) => void;
  /** Optional hook to add soft emissive glow halos around campfires and lanterns. */
  addGlowHalo?: (pos: THREE.Vector3, colorHex: string, baseScale?: number, phase?: number) => void;
}

export interface BuiltSiteManifest {
  id: string;
  name: string;
  x: number;
  z: number;
  propCount: number;
  colliderIds: string[];
}

export interface EcosystemBuildManifest {
  zones: Array<{
    id: string;
    name: string;
    region: EcosystemZoneSpec['region'];
    oreVeinCount: number;
    treeCount: number;
    boulderCount: number;
  }>;
  oreVeins: Array<{
    id: string;
    zoneId: string;
    type: OreVeinType;
    nodeId: string;
    x: number;
    z: number;
    levelReq: number;
    xp: number;
    color: string;
  }>;
  trees: Array<{
    id: string;
    zoneId: string;
    kind: TreeKind;
    gathering: boolean;
    nodeId: string | null;
    x: number;
    z: number;
  }>;
  boulders: Array<{ id: string; zoneId: string; x: number; z: number; radius: number }>;
  sites: BuiltSiteManifest[];
  farmerNpcId: string | null;
}

interface BuilderContext extends EcosystemClusterContext {
  barkMat: THREE.MeshStandardMaterial;
  stoneMat: THREE.MeshStandardMaterial;
  foliage: {
    oak: THREE.MeshStandardMaterial;
    willow: THREE.MeshStandardMaterial;
    maple: THREE.MeshStandardMaterial;
    pine: THREE.MeshStandardMaterial;
    yew: THREE.MeshStandardMaterial;
  };
  ore: Record<OreVeinType, THREE.MeshStandardMaterial>;
}

const bowedCardGeo = (() => {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i);
    const v = pos.getY(i);
    pos.setZ(i, -(u * u + v * v) * 0.42);
    n.set(u * 0.9, v * 0.9, 1).normalize();
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  geo.computeVertexNormals();
  return geo;
})();

function createTaperedTubeGeo(
  curve: THREE.CatmullRomCurve3,
  tubularSegs: number,
  rStart: number,
  rEnd: number,
  radialSegs: number
): THREE.TubeGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegs, rStart, radialSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const ringSize = radialSegs + 1;
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const center = curve.getPointAt(t);
    const rScale = THREE.MathUtils.lerp(1, rEnd / Math.max(0.001, rStart), t);
    for (let j = 0; j < ringSize; j++) {
      const idx = i * ringSize + j;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * rScale,
        center.y + (pos.getY(idx) - center.y) * rScale,
        center.z + (pos.getZ(idx) - center.z) * rScale
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createCragRockGeometry(radius: number, seed: number, detail = 2): THREE.IcosahedronGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 2.1 + seed) *
      Math.cos(v.y * 1.7 - seed * 0.7) *
      Math.sin(v.z * 2.3 + seed * 1.3);
    v.multiplyScalar(1 + n * 0.16);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function addTreeRoots(
  group: THREE.Group,
  scale: number,
  seed: number,
  barkMat: THREE.MeshStandardMaterial,
  castShadowMesh: (mesh: THREE.Mesh, receive?: boolean) => THREE.Mesh
): void {
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + seed * 0.45;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.16 * scale, 0.44 * scale, Math.sin(ang) * 0.16 * scale),
      new THREE.Vector3(Math.cos(ang + 0.16) * 0.44 * scale, 0.13 * scale, Math.sin(ang + 0.16) * 0.44 * scale),
      new THREE.Vector3(Math.cos(ang + 0.28) * 0.72 * scale, -0.08 * scale, Math.sin(ang + 0.28) * 0.72 * scale)
    ]);
    group.add(castShadowMesh(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.082 * scale, 8, false), barkMat)));
  }
}

function createTreeMaterials(ctx: EcosystemClusterContext): BuilderContext['foliage'] {
  const make = (
    kind: 'oak' | 'pine' | 'willow' | 'yew',
    tint: string,
    swayAmp: number,
    swaySpeed: number,
    forceTint = false
  ): THREE.MeshStandardMaterial => {
    const tex = ctx.textures.getFoliage(kind);
    const mat = new THREE.MeshStandardMaterial({
      color: tex && !forceTint ? '#ffffff' : tint,
      roughness: 0.82,
      side: THREE.DoubleSide,
      depthWrite: true,
      ...(tex && !forceTint ? { map: tex, alphaTest: 0.28, transparent: true } : {})
    });
    applyTwilightShader(mat, {
      rimStrength: 0.54,
      shadowStrength: 0.38,
      celSpecular: 0.14,
      ...(ctx.windTimeUniform
        ? { windSway: { amplitude: swayAmp, speed: swaySpeed, timeUniform: ctx.windTimeUniform } }
        : {})
    });
    return mat;
  };

  return {
    oak: make('oak', '#5c8a3d', 0.05, 1.5),
    willow: make('willow', '#6b8e50', 0.065, 1.85),
    maple: make('oak', '#e0632f', 0.055, 1.6, true),
    pine: make('pine', '#315e32', 0.045, 1.35),
    yew: make('yew', '#274734', 0.04, 1.25)
  };
}

function createOreMaterials(): BuilderContext['ore'] {
  const ore: Record<OreVeinType, THREE.MeshStandardMaterial> = {
    copper: createOreVeinMaterial('copper'),
    tin: createOreVeinMaterial('tin'),
    iron: createOreVeinMaterial('iron'),
    coal: createOreVeinMaterial('coal')
  };
  for (const m of Object.values(ore)) {
    applyTwilightShader(m, { rimStrength: 0.55, shadowStrength: 0.3 });
  }
  return ore;
}

function createOreVein(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: OreVeinPlacement,
  index: number
): THREE.Group {
  const def = getOreVeinDef(placement.type);
  const x = placement.x;
  const z = placement.z;
  const y = ctx.getTerrainHeight(x, z);
  const halfW = placement.halfW ?? 1.5;
  const halfD = placement.halfD ?? 1.5;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.ecosystemZone = zone.id;
  group.userData.oreVein = placement.type;
  group.userData.nodeId = def.nodeId;
  group.userData.miningLevel = def.levelReq;
  group.userData.xp = def.xp;
  group.userData.veinColor = def.color;

  const seed = Math.round(x * 10) + Math.round(z * 10) + index * 17;
  const base = ctx.castShadowMesh(
    new THREE.Mesh(createCragRockGeometry(1.0, seed), ctx.stoneMat)
  );
  base.position.y = 0.5;
  base.scale.set(1.25, 0.9, 1.08);
  group.add(base);

  const veinMat = ctx.ore[placement.type];
  const crystals: ReadonlyArray<[number, number, number, number]> = [
    [0.26, 0.86, 0.24, 0.36],
    [-0.28, 0.72, -0.22, 0.28],
    [0.05, 1.02, -0.18, 0.22]
  ];
  for (const [cx, cy, cz, cr] of crystals) {
    const vein = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), veinMat);
    vein.position.set(cx, cy, cz);
    vein.rotation.set(cx * 2.1, cz * 1.7, cy * 1.3);
    group.add(vein);
  }

  // A small shoulder rock makes each vein read as a seam in the crag.
  const shoulder = ctx.castShadowMesh(
    new THREE.Mesh(createCragRockGeometry(0.52, seed + 31, 1), ctx.stoneMat)
  );
  shoulder.position.set(-0.62, 0.42, 0.48);
  shoulder.scale.set(1.15, 0.72, 0.95);
  group.add(shoulder);

  ctx.scene.add(group);
  ctx.worldCollision.addBox(x, z, halfW, halfD, 'ore_rock', 0, `${zone.id}_${def.nodeId}`);
  const shadow = ctx.addContactShadow(x, z, Math.max(1.6, halfW + halfD));
  if (shadow) shadow.userData.ecosystemZone = zone.id;

  ctx.registerInteractive(group, {
    type: 'gathering',
    id: def.nodeId,
    name: placement.name ?? `${zone.name} — ${def.name}`
  });

  return group;
}

function createOakTree(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: TreePlacement,
  index: number
): THREE.Group {
  const x = placement.x;
  const z = placement.z;
  const scale = placement.scale ?? 1.0;
  const y = ctx.getTerrainHeight(x, z);
  const gathering = placement.gathering ?? true;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.ecosystemZone = zone.id;
  group.userData.treeKind = 'oak';
  group.userData.gathering = gathering;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(-0.08 * scale, 0.85 * scale, 0.06 * scale),
    new THREE.Vector3(0.08 * scale, 1.78 * scale, -0.04 * scale),
    new THREE.Vector3(0, 2.38 * scale, 0)
  ]);
  group.add(
    ctx.castShadowMesh(
      new THREE.Mesh(createTaperedTubeGeo(trunkCurve, 12, 0.31 * scale, 0.14 * scale, 10), ctx.barkMat)
    )
  );
  addTreeRoots(group, scale * 1.15, x - z, ctx.barkMat, ctx.castShadowMesh);

  const branchAnchors: Array<[number, number, number]> = [
    [0, 3.05, 0],
    [-0.85, 2.48, 0.38],
    [0.82, 2.52, -0.28],
    [0.18, 2.66, 0.78],
    [-0.24, 2.64, -0.74],
    [0.52, 2.92, 0.42]
  ];
  for (let bi = 1; bi < branchAnchors.length; bi++) {
    const [bx, by, bz] = branchAnchors[bi];
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.55 * scale, 0),
      new THREE.Vector3(bx * 0.55 * scale, (1.55 + by) * 0.5 * scale, bz * 0.55 * scale),
      new THREE.Vector3(bx * scale, by * scale, bz * scale)
    ]);
    group.add(
      ctx.castShadowMesh(
        new THREE.Mesh(createTaperedTubeGeo(bCurve, 10, 0.12 * scale, 0.045 * scale, 8), ctx.barkMat)
      )
    );
  }

  for (let ai = 0; ai < branchAnchors.length; ai++) {
    const [ax, ay, az] = branchAnchors[ai];
    const cardsHere = ai === 0 ? 6 : 5;
    for (let ci = 0; ci < cardsHere; ci++) {
      const ang = (ci / cardsHere) * Math.PI * 2 + ai * 0.7;
      const card = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.oak));
      const cardSize = (ai === 0 ? 1.55 : 1.24) * scale * (0.9 + (ci % 2) * 0.18);
      card.scale.set(cardSize, cardSize, 1);
      const offR = (ai === 0 ? 0.36 : 0.28) * scale;
      const offY = (ci % 2 === 0 ? 0.22 : -0.1) * scale;
      card.position.set(
        (ax + Math.cos(ang) * offR) * scale,
        ay * scale + offY,
        (az + Math.sin(ang) * offR) * scale
      );
      card.rotation.order = 'YXZ';
      card.rotation.y = ang;
      card.rotation.x = -0.68 - (ci % 3) * 0.28;
      group.add(card);
    }
  }

  const colRadius = Math.max(0.42, Math.min(0.85, 0.95 * scale * 0.62));
  ctx.worldCollision.addCircle(x, z, colRadius, 'tree', `${zone.id}_oak_${index}`);
  if (gathering) {
    ctx.registerInteractive(group, {
      type: 'gathering',
      id: placement.nodeId ?? 'oak_tree',
      name: placement.name ?? 'Oak Tree'
    });
  }
  ctx.scene.add(group);
  return group;
}

function createWillowTree(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: TreePlacement,
  index: number
): THREE.Group {
  const x = placement.x;
  const z = placement.z;
  const scale = placement.scale ?? 1.0;
  const y = ctx.getTerrainHeight(x, z);
  const gathering = placement.gathering ?? true;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.ecosystemZone = zone.id;
  group.userData.treeKind = 'willow';
  group.userData.gathering = gathering;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(0.1 * scale, 0.9 * scale, -0.05 * scale),
    new THREE.Vector3(0.28 * scale, 1.95 * scale, 0.04 * scale),
    new THREE.Vector3(0.22 * scale, 2.5 * scale, 0)
  ]);
  group.add(
    ctx.castShadowMesh(
      new THREE.Mesh(createTaperedTubeGeo(trunkCurve, 12, 0.28 * scale, 0.12 * scale, 10), ctx.barkMat)
    )
  );
  addTreeRoots(group, scale * 1.1, z, ctx.barkMat, ctx.castShadowMesh);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.2 * scale, 2.15 * scale, 0),
      new THREE.Vector3(
        0.2 * scale + Math.cos(ang) * 0.65 * scale,
        2.65 * scale,
        Math.sin(ang) * 0.65 * scale
      ),
      new THREE.Vector3(
        0.2 * scale + Math.cos(ang) * 1.15 * scale,
        2.48 * scale,
        Math.sin(ang) * 1.15 * scale
      )
    ]);
    group.add(
      ctx.castShadowMesh(
        new THREE.Mesh(createTaperedTubeGeo(bCurve, 8, 0.09 * scale, 0.03 * scale, 7), ctx.barkMat)
      )
    );
  }

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const topCard = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.oak));
    topCard.scale.set(1.38 * scale, 1.38 * scale, 1);
    topCard.position.set(
      0.2 * scale + Math.cos(ang) * 0.55 * scale,
      2.68 * scale + (i % 2) * 0.12 * scale,
      Math.sin(ang) * 0.55 * scale
    );
    topCard.rotation.order = 'YXZ';
    topCard.rotation.y = ang;
    topCard.rotation.x = -1.25;
    group.add(topCard);
  }

  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const rad = (0.94 + (i % 2) * 0.18) * scale;
    const curtain = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.willow));
    curtain.scale.set(0.95 * scale, 1.98 * scale, 1);
    curtain.position.set(
      0.2 * scale + Math.cos(ang) * rad,
      1.56 * scale,
      Math.sin(ang) * rad
    );
    curtain.rotation.order = 'YXZ';
    curtain.rotation.y = -ang;
    curtain.rotation.x = -1.15;
    group.add(curtain);
  }

  const colRadius = Math.max(0.42, Math.min(0.85, 0.95 * scale * 0.62));
  ctx.worldCollision.addCircle(x, z, colRadius, 'tree', `${zone.id}_willow_${index}`);
  if (gathering) {
    ctx.registerInteractive(group, {
      type: 'gathering',
      id: placement.nodeId ?? 'willow_tree',
      name: placement.name ?? 'Willow Tree'
    });
  }
  ctx.scene.add(group);
  return group;
}

function createMapleTree(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: TreePlacement,
  index: number
): THREE.Group {
  const x = placement.x;
  const z = placement.z;
  const scale = placement.scale ?? 1.0;
  const y = ctx.getTerrainHeight(x, z);
  const gathering = placement.gathering ?? true;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.ecosystemZone = zone.id;
  group.userData.treeKind = 'maple';
  group.userData.gathering = gathering;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(-0.07 * scale, 0.9 * scale, 0.05 * scale),
    new THREE.Vector3(0.07 * scale, 1.9 * scale, -0.03 * scale),
    new THREE.Vector3(0, 2.6 * scale, 0)
  ]);
  group.add(
    ctx.castShadowMesh(
      new THREE.Mesh(createTaperedTubeGeo(trunkCurve, 12, 0.3 * scale, 0.13 * scale, 10), ctx.barkMat)
    )
  );
  addTreeRoots(group, scale * 1.12, x + z, ctx.barkMat, ctx.castShadowMesh);

  const branchAnchors: Array<[number, number, number]> = [
    [0, 3.2, 0],
    [-0.9, 2.55, 0.4],
    [0.86, 2.6, -0.3],
    [0.2, 2.72, 0.82],
    [-0.26, 2.7, -0.78],
    [0.56, 3.0, 0.44]
  ];
  for (let bi = 1; bi < branchAnchors.length; bi++) {
    const [bx, by, bz] = branchAnchors[bi];
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.6 * scale, 0),
      new THREE.Vector3(bx * 0.55 * scale, (1.6 + by) * 0.5 * scale, bz * 0.55 * scale),
      new THREE.Vector3(bx * scale, by * scale, bz * scale)
    ]);
    group.add(
      ctx.castShadowMesh(
        new THREE.Mesh(createTaperedTubeGeo(bCurve, 10, 0.125 * scale, 0.045 * scale, 8), ctx.barkMat)
      )
    );
  }

  for (let ai = 0; ai < branchAnchors.length; ai++) {
    const [ax, ay, az] = branchAnchors[ai];
    const cardsHere = ai === 0 ? 7 : 6;
    for (let ci = 0; ci < cardsHere; ci++) {
      const ang = (ci / cardsHere) * Math.PI * 2 + ai * 0.62;
      const card = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.maple));
      const cardSize = (ai === 0 ? 1.62 : 1.3) * scale * (0.92 + (ci % 2) * 0.16);
      card.scale.set(cardSize, cardSize, 1);
      const offR = (ai === 0 ? 0.38 : 0.3) * scale;
      const offY = (ci % 2 === 0 ? 0.24 : -0.12) * scale;
      card.position.set(
        (ax + Math.cos(ang) * offR) * scale,
        ay * scale + offY,
        (az + Math.sin(ang) * offR) * scale
      );
      card.rotation.order = 'YXZ';
      card.rotation.y = ang;
      card.rotation.x = -0.7 - (ci % 3) * 0.26;
      group.add(card);
    }
  }

  const colRadius = Math.max(0.42, Math.min(0.85, 0.95 * scale * 0.62));
  ctx.worldCollision.addCircle(x, z, colRadius, 'tree', `${zone.id}_maple_${index}`);
  if (gathering) {
    ctx.registerInteractive(group, {
      type: 'gathering',
      id: placement.nodeId ?? 'maple_tree',
      name: placement.name ?? 'Maple Tree'
    });
  }
  ctx.scene.add(group);
  return group;
}

function createPineTree(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: TreePlacement,
  index: number
): THREE.Group {
  const x = placement.x;
  const z = placement.z;
  const scale = placement.scale ?? 1.0;
  const y = ctx.getTerrainHeight(x, z);
  const gathering = placement.gathering ?? false;

  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.ecosystemZone = zone.id;
  group.userData.treeKind = 'pine';
  group.userData.gathering = gathering;

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(0.05 * scale, 1.0 * scale, 0.04 * scale),
    new THREE.Vector3(-0.04 * scale, 2.2 * scale, -0.02 * scale),
    new THREE.Vector3(0, 3.65 * scale, 0)
  ]);
  group.add(
    ctx.castShadowMesh(
      new THREE.Mesh(createTaperedTubeGeo(trunkCurve, 12, 0.23 * scale, 0.045 * scale, 9), ctx.barkMat)
    )
  );

  const tierCount = 5;
  for (let t = 0; t < tierCount; t++) {
    const tf = t / Math.max(1, tierCount - 1);
    const tierY = (1.18 + tf * 2.55) * scale;
    const cardsInTier = t === tierCount - 1 ? 4 : Math.max(5, 7 - t);
    const cardLen = THREE.MathUtils.lerp(1.58, 0.68, tf) * scale;
    const cardWid = cardLen * 0.88;
    for (let c = 0; c < cardsInTier; c++) {
      const ang = (c / cardsInTier) * Math.PI * 2 + t * 0.68 + x * 0.2;
      const card = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.pine));
      card.scale.set(cardWid, cardLen, 1);
      const dist = cardLen * 0.4;
      card.position.set(Math.cos(ang) * dist, tierY - 0.14 * scale, Math.sin(ang) * dist);
      card.rotation.order = 'YXZ';
      card.rotation.y = -ang + Math.PI * 0.5;
      card.rotation.x = THREE.MathUtils.lerp(1.18, 0.72, tf);
      group.add(card);
    }
  }
  for (const ry of [0, Math.PI * 0.5]) {
    const topCard = ctx.castShadowMesh(new THREE.Mesh(bowedCardGeo, ctx.foliage.pine));
    topCard.scale.set(0.72 * scale, 1.05 * scale, 1);
    topCard.position.set(0, 3.85 * scale, 0);
    topCard.rotation.y = ry;
    group.add(topCard);
  }

  const colRadius = Math.max(0.42, Math.min(0.85, 0.9 * scale * 0.62));
  ctx.worldCollision.addCircle(x, z, colRadius, 'tree', `${zone.id}_pine_${index}`);
  if (gathering) {
    ctx.registerInteractive(group, {
      type: 'gathering',
      id: placement.nodeId ?? 'normal_tree',
      name: placement.name ?? 'Pine'
    });
  }
  ctx.scene.add(group);
  return group;
}

function createBoulder(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  placement: BoulderPlacement,
  index: number
): THREE.Mesh {
  const x = placement.x;
  const z = placement.z;
  const radius = placement.radius;
  const y = ctx.getTerrainHeight(x, z);
  const mesh = ctx.castShadowMesh(
    new THREE.Mesh(createCragRockGeometry(radius, Math.round(x * 10) + Math.round(z * 10) + index * 7), ctx.stoneMat)
  );
  mesh.scale.set(1.2, 0.75, 1.05);
  mesh.position.set(x, y + radius * 0.25, z);
  ctx.scene.add(mesh);
  ctx.worldCollision.addCircle(x, z, radius * 1.15, 'boulder', `${zone.id}_boulder_${index}`);
  const shadow = ctx.addContactShadow(x, z, radius * 1.45);
  if (shadow) shadow.userData.ecosystemZone = zone.id;
  return mesh;
}

/**
 * The Oakhaven Keep starter alcove is Copper/Tin only. Filtering by zone id
 * keeps that invariant even if a higher-tier vein is ever added to the keep by
 * data drift, while the Ironcrag Ridge quarry (also in the oakhaven region)
 * is allowed its Iron/Coal veins.
 */
function safeKeepOreVeins(zone: EcosystemZoneSpec): readonly OreVeinPlacement[] {
  if (zone.id !== 'oakhaven_starter_grove') return zone.oreVeins;
  return zone.oreVeins.filter((vein) => vein.type === 'copper' || vein.type === 'tin');
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Center Z curve of King's Road / East Trade Road linking Oakhaven Keep's
 * east gate (21.5, 0) through the Silverbrook main bridge (48..60, -4)
 * into Dawnport's Grand E-W avenue (82, 6). Matches the terrain splat SDF.
 */
export function getTradeRoadZ(x: number): number {
  return x < 50.0
    ? -4.0 * smoothstep01(22.0, 46.0, x)
    : -4.0 + 10.0 * smoothstep01(58.0, 82.0, x);
}

/**
 * Returns true if (x, z) lies on any paved cobblestone plaza/avenue, dirt
 * trade/coastal/whisperwood roadway, wooden bridge/ramp approach, or pier/dock,
 * inflated by `margin` world units. Shared across SceneShell and ecosystemClusters
 * so trees and ore veins never spawn on walkable paved surfaces or crossings.
 */
export function isOnPavedRoadOrBridge(x: number, z: number, margin = 0.8): boolean {
  const m = Math.max(0, margin);
  const inBox = (cx: number, cz: number, hw: number, hd: number) =>
    Math.abs(x - cx) <= hw + m && Math.abs(z - cz) <= hd + m;
  const inRect = (minX: number, maxX: number, minZ: number, maxZ: number) =>
    x >= minX - m && x <= maxX + m && z >= minZ - m && z <= maxZ + m;
  const inCircle = (cx: number, cz: number, r: number) =>
    Math.hypot(x - cx, z - cz) <= r + m;

  // 1. Oakhaven Keep central plaza, N-S / E-W avenues, NW Market / NE Training / SE Smithy paved courtyards
  if (inCircle(0.0, 0.0, 4.85)) return true;
  if (inBox(0.0, -0.5, 2.25, 16.5)) return true;
  if (inBox(0.0, 0.0, 21.6, 2.25)) return true;
  if (inBox(-13.5, -7.8, 6.45, 5.7)) return true; // NW Market Square
  if (inBox(13.6, -7.8, 6.05, 5.7)) return true; // NE Training Yard
  // SE Smithy forge/anvil plaza only (east rocky alcove x >= 15.5 stays unpaved for starter Copper/Tin veins)
  if (inBox(11.2, 7.6, 3.65, 5.25)) return true;

  // 2. King's Road / East Trade Road corridor (x in [20, 86], following tradeRoadZ)
  if (x >= 20.0 - m && x <= 86.0 + m && Math.abs(z - getTradeRoadZ(x)) <= 2.35 + m) return true;

  // 3. North Whisperwood winding flagstone road (z in [-60, -14])
  if (z >= -60.5 - m && z <= -14.0 + m) {
    const northX = Math.sin((z + 16.0) * 0.09) * 3.0;
    if (Math.abs(x - northX) <= 1.95 + m) return true;
  }

  // 4. South coastal road (|x| < 3.0, z in [14, 34]) & Saltmere piers/docks
  if (Math.abs(x) <= 2.25 + m && z >= 14.0 - m && z <= 34.0 + m) return true;
  if (inRect(-2.35, 2.35, 31.0, 52.5)) return true; // Saltmere main pier
  if (inRect(-14.5, -2.0, 41.5, 45.8)) return true; // Saltmere west wing pier
  if (inRect(2.0, 14.5, 43.5, 47.8)) return true; // Saltmere east lobster pier

  // 5. Silverbrook footpath & wooden bridges + ramp approaches
  if (inRect(41.5, 68.5, 13.95, 17.65)) return true; // south footpath
  if (inRect(46.5, 61.5, -6.2, -1.8)) return true; // silverbrook_main_bridge + ramps
  if (inRect(47.5, 62.5, 14.0, 17.6)) return true; // silverbrook_south_footbridge + ramps

  // 6. Dawnport central plaza, all 7 avenues, market pad, residential road & waterfront pier
  if (inCircle(102.0, 6.0, 12.0)) return true;
  if (inBox(102.0, 6.0, 6.0, 72.0)) return true; // Grand N-S (x=102)
  if (inBox(112.0, 6.0, 48.0, 6.0)) return true; // Grand E-W (z=6)
  if (inBox(112.0, -30.0, 48.0, 5.0)) return true; // North Cross (z=-30)
  if (inBox(112.0, 42.0, 48.0, 5.0)) return true; // South Cross (z=42)
  if (inBox(70.0, 6.0, 5.0, 72.0)) return true; // West Avenue (x=70)
  if (inBox(140.0, 6.0, 5.0, 72.0)) return true; // East Avenue (x=140)
  if (inBox(102.0, 30.0, 13.0, 10.0)) return true; // Market pad (102, 30)
  if (inBox(102.0, -12.0, 36.0, 4.5)) return true; // Residential road (72x9)
  if (inRect(150.0, 169.0, 0.0, 12.0)) return true; // Dawnport east waterfront pier

  return false;
}

function buildZone(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  oreVeins: readonly OreVeinPlacement[],
  manifest: EcosystemBuildManifest
): void {
  oreVeins.forEach((placement, index) => {
    if (isOnPavedRoadOrBridge(placement.x, placement.z, 0.8)) return;
    createOreVein(ctx, zone, placement, index);
    manifest.oreVeins.push({
      id: `${zone.id}_${getOreVeinDef(placement.type).nodeId}_${index}`,
      zoneId: zone.id,
      type: placement.type,
      nodeId: getOreVeinDef(placement.type).nodeId,
      x: placement.x,
      z: placement.z,
      levelReq: getOreVeinDef(placement.type).levelReq,
      xp: getOreVeinDef(placement.type).xp,
      color: getOreVeinDef(placement.type).color
    });
  });

  zone.trees.forEach((placement, index) => {
    // Global keep-out: never place trees on cobblestone plazas, roadways, bridges, or docks.
    if (isOnPavedRoadOrBridge(placement.x, placement.z, 0.8)) return;
    const kind = placement.kind;
    let group: THREE.Group;
    switch (kind) {
      case 'oak':
        group = createOakTree(ctx, zone, placement, index);
        break;
      case 'willow':
        group = createWillowTree(ctx, zone, placement, index);
        break;
      case 'maple':
        group = createMapleTree(ctx, zone, placement, index);
        break;
      case 'pine':
        group = createPineTree(ctx, zone, placement, index);
        break;
      case 'yew':
        // Yews use the conifer silhouette with the deep yew material.
        group = createPineTree(ctx, zone, { ...placement, kind: 'pine', nodeId: placement.nodeId ?? 'yew_tree' }, index);
        group.userData.treeKind = 'yew';
        break;
      default:
        group = createOakTree(ctx, zone, placement, index);
        break;
    }
    const gathering = placement.gathering ?? (kind === 'oak' || kind === 'willow' || kind === 'maple');
    const nodeId = gathering
      ? placement.nodeId ??
        (kind === 'oak'
          ? 'oak_tree'
          : kind === 'willow'
            ? 'willow_tree'
            : kind === 'maple'
              ? 'maple_tree'
              : kind === 'yew'
                ? 'yew_tree'
                : 'normal_tree')
      : null;
    manifest.trees.push({
      id: `${zone.id}_${kind}_${index}`,
      zoneId: zone.id,
      kind,
      gathering,
      nodeId,
      x: placement.x,
      z: placement.z
    });
    void group;
  });

  zone.boulders.forEach((placement, index) => {
    createBoulder(ctx, zone, placement, index);
    manifest.boulders.push({
      id: `${zone.id}_boulder_${index}`,
      zoneId: zone.id,
      x: placement.x,
      z: placement.z,
      radius: placement.radius
    });
  });
}

export const ALLOWED_CAMP_ENEMY_IDS = [
  'meadow_cow',
  'chicken',
  'goblin',
  'field_rat',
  'skeleton_archer',
  'dire_wolf',
  'road_highwayman',
  'coast_smuggler',
  'coastal_crab'
] as const;

export type AllowedCampEnemyId = (typeof ALLOWED_CAMP_ENEMY_IDS)[number];

export interface CampMonsterSpawnSpec {
  readonly spawnId: string;
  readonly enemyId: AllowedCampEnemyId;
  readonly siteId: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly speed: number;
  readonly phase: number;
}

export interface PasturePenSpec {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Gate sits on the west fence (x = minX) with clear width >= 3.0u. */
  readonly gateZMin: number;
  readonly gateZMax: number;
  readonly gateClearWidth: number;
  readonly trough: { readonly x: number; readonly z: number; readonly halfW: number; readonly halfD: number };
  readonly animalType: 'meadow_cow' | 'chicken';
}

export const FARMSTEAD_SPEC = {
  id: 'farmstead',
  name: 'Oakhaven Rural Farmstead',
  center: { x: -46.0, z: 0.0 },
  bounds: { minX: -65.0, maxX: -32.0, minZ: -15.5, maxZ: 18.5 },
  farmhouse: { x: -60.0, z: -4.0, width: 6.6, depth: 5.2, height: 3.6, halfW: 3.45, halfD: 2.75 },
  hayStacks: [
    { id: 'farmstead_hay_stack_nw', x: -53.2, z: -11.4, halfW: 1.35, halfD: 0.95 },
    { id: 'farmstead_hay_stack_sw', x: -55.8, z: 6.4, halfW: 1.35, halfD: 0.95 },
    { id: 'farmstead_hay_stack_e', x: -33.2, z: -10.5, halfW: 1.15, halfD: 0.85 }
  ],
  chickenCoop: { id: 'farmstead_chicken_coop', x: -42.0, z: 16.6, halfW: 1.55, halfD: 1.05 },
  cowPen: {
    id: 'farmstead_cow_pen',
    minX: -49.0,
    maxX: -35.0,
    minZ: -14.0,
    maxZ: 0.0,
    gateZMin: -8.8,
    gateZMax: -5.2,
    gateClearWidth: 3.28,
    trough: { x: -42.0, z: -12.9, halfW: 1.35, halfD: 0.45 },
    animalType: 'meadow_cow'
  } satisfies PasturePenSpec,
  chickenPen: {
    id: 'farmstead_chicken_pen',
    minX: -49.0,
    maxX: -35.0,
    minZ: 3.0,
    maxZ: 15.0,
    gateZMin: 7.2,
    gateZMax: 10.8,
    gateClearWidth: 3.28,
    trough: { x: -42.0, z: 14.0, halfW: 1.1, halfD: 0.38 },
    animalType: 'chicken'
  } satisfies PasturePenSpec,
  farmerNpc: {
    id: 'oakhaven_farmer_rowan',
    name: 'Farmer Rowan',
    x: -52.8,
    z: 1.5,
    robe: '#5c4033',
    trim: '#eab308',
    speed: 0.45,
    radius: 2.6,
    phase: 0.7
  } satisfies EcosystemAmbientNpcSpec
} as const;

export interface WorldCampSpec {
  readonly id: string;
  readonly name: string;
  readonly region: 'inland' | 'kings-road' | 'dawnport-coast';
  readonly center: { readonly x: number; readonly z: number };
  readonly enemyIds: readonly AllowedCampEnemyId[];
  /** Passable lane that must stay clear of every prop collider (optional). */
  readonly keepClearCorridor?: {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
  };
}

export const WORLD_CAMP_SPECS: readonly WorldCampSpec[] = [
  {
    id: 'goblin_camp',
    name: 'Goblin Encampment',
    region: 'inland',
    // Deep in the inland wilds, far from the Oakhaven Rural Farmstead, its
    // pens, and the Oakhaven Keep gates — a wide peaceful buffer keeps the
    // encampment off the farmstead perimeter.
    center: { x: -110.0, z: -70.0 },
    enemyIds: ['goblin']
  },
  {
    id: 'ruined_barrow',
    name: 'Ruined Barrow & Watchtower',
    region: 'inland',
    center: { x: 36.0, z: -47.0 },
    enemyIds: ['skeleton_archer']
  },
  {
    id: 'wolf_den',
    name: 'Whisperwood Wolf Den',
    region: 'inland',
    center: { x: -62.0, z: -32.0 },
    enemyIds: ['dire_wolf']
  },
  {
    id: 'rat_warren',
    name: 'Rat Warren',
    region: 'inland',
    center: { x: -58.0, z: 26.0 },
    enemyIds: ['field_rat']
  },
  {
    id: 'kings_road_ambush',
    name: "King's Road Ambush",
    region: 'kings-road',
    center: { x: 40.5, z: -8.2 },
    enemyIds: ['road_highwayman'],
    keepClearCorridor: { minX: 35.0, maxX: 46.0, minZ: -5.2, maxZ: -1.5 }
  },
  {
    id: 'smugglers_cove',
    name: "Smuggler's Cove",
    region: 'dawnport-coast',
    center: { x: 153.5, z: -53.5 },
    enemyIds: ['coast_smuggler']
  },
  {
    id: 'tide_flats',
    name: 'Sandy Tide Flats',
    region: 'dawnport-coast',
    center: { x: 152.0, z: 30.5 },
    enemyIds: ['coastal_crab']
  }
];

/**
 * Creature spawns for Oakhaven Farmstead, inland camps/dens, King's Road
 * ambush, and Dawnport coast sites. Spread into SceneShell's roaming monster
 * instantiation loop so every spawn inherits OSRS fresh-spawn death/respawn
 * timers, home-coord respawns, aggro wipe, and NavGrid/WorldCollision wander.
 */
export const CAMP_MONSTER_SPAWNS: readonly CampMonsterSpawnSpec[] = [
  // Oakhaven Rural Farmstead — Cow Pen (3) & Chicken Pen (3)
  { spawnId: 'farm_cow_1', enemyId: 'meadow_cow', siteId: 'farmstead', x: -44.4, z: -7.2, radius: 3.3, speed: 0.4, phase: 0.4 },
  { spawnId: 'farm_cow_2', enemyId: 'meadow_cow', siteId: 'farmstead', x: -39.6, z: -7.4, radius: 3.3, speed: 0.42, phase: 2.1 },
  { spawnId: 'farm_cow_3', enemyId: 'meadow_cow', siteId: 'farmstead', x: -42.0, z: -4.2, radius: 3.0, speed: 0.39, phase: 3.9 },
  { spawnId: 'farm_chicken_1', enemyId: 'chicken', siteId: 'farmstead', x: -44.6, z: 8.2, radius: 3.2, speed: 0.76, phase: 0.9 },
  { spawnId: 'farm_chicken_2', enemyId: 'chicken', siteId: 'farmstead', x: -39.4, z: 8.0, radius: 3.1, speed: 0.8, phase: 2.5 },
  { spawnId: 'farm_chicken_3', enemyId: 'chicken', siteId: 'farmstead', x: -42.0, z: 9.6, radius: 3.0, speed: 0.74, phase: 4.3 },

  // Goblin Encampment (3) — deep in the wilds at (-110, -70), far from the
  // farmstead; spread around the camp perimeter so goblins patrol apart.
  { spawnId: 'camp_goblin_1', enemyId: 'goblin', siteId: 'goblin_camp', x: -116.0, z: -64.0, radius: 5.2, speed: 0.68, phase: 0.5 },
  { spawnId: 'camp_goblin_2', enemyId: 'goblin', siteId: 'goblin_camp', x: -98.0, z: -78.0, radius: 5.2, speed: 0.66, phase: 2.2 },
  { spawnId: 'camp_goblin_3', enemyId: 'goblin', siteId: 'goblin_camp', x: -124.0, z: -75.0, radius: 5.2, speed: 0.70, phase: 4.0 },

  // Ruined Barrow / Watchtower (2) — spaced apart on the barrow grounds
  { spawnId: 'barrow_skeleton_1', enemyId: 'skeleton_archer', siteId: 'ruined_barrow', x: 30.0, z: -44.0, radius: 4.0, speed: 0.52, phase: 1.1 },
  { spawnId: 'barrow_skeleton_2', enemyId: 'skeleton_archer', siteId: 'ruined_barrow', x: 42.0, z: -44.0, radius: 4.0, speed: 0.54, phase: 3.3 },

  // Whisperwood Wolf Den (3) — pushed south of the den, clear of the farmstead fence line
  { spawnId: 'den_wolf_1', enemyId: 'dire_wolf', siteId: 'wolf_den', x: -62.0, z: -41.0, radius: 5.0, speed: 0.94, phase: 0.3 },
  { spawnId: 'den_wolf_2', enemyId: 'dire_wolf', siteId: 'wolf_den', x: -52.5, z: -35.5, radius: 4.5, speed: 0.9, phase: 2.4 },
  { spawnId: 'den_wolf_3', enemyId: 'dire_wolf', siteId: 'wolf_den', x: -71.0, z: -35.0, radius: 4.5, speed: 0.92, phase: 4.5 },

  // Rat Warren (3) — north/east of the warren mounds, clear of the chicken pen and farmstead
  { spawnId: 'warren_rat_1', enemyId: 'field_rat', siteId: 'rat_warren', x: -50.0, z: 30.0, radius: 4.0, speed: 0.9, phase: 0.8 },
  { spawnId: 'warren_rat_2', enemyId: 'field_rat', siteId: 'rat_warren', x: -68.0, z: 28.0, radius: 4.0, speed: 0.86, phase: 2.7 },
  { spawnId: 'warren_rat_3', enemyId: 'field_rat', siteId: 'rat_warren', x: -58.5, z: 33.5, radius: 4.0, speed: 0.88, phase: 4.9 },

  // King's Road Ambush (2 — flanking north shoulder, keeping road center open)
  { spawnId: 'ambush_highwayman_1', enemyId: 'road_highwayman', siteId: 'kings_road_ambush', x: 35.5, z: -12.0, radius: 2.2, speed: 0.72, phase: 1.6 },
  { spawnId: 'ambush_highwayman_2', enemyId: 'road_highwayman', siteId: 'kings_road_ambush', x: 45.5, z: -11.0, radius: 2.2, speed: 0.74, phase: 3.8 },

  // Dawnport Coast — Smuggler's Cove (2) — spread along the cove edge
  { spawnId: 'cove_smuggler_1', enemyId: 'coast_smuggler', siteId: 'smugglers_cove', x: 148.0, z: -57.0, radius: 2.8, speed: 0.74, phase: 1.2 },
  { spawnId: 'cove_smuggler_2', enemyId: 'coast_smuggler', siteId: 'smugglers_cove', x: 151.0, z: -50.0, radius: 2.8, speed: 0.76, phase: 3.5 },

  // Dawnport Coast — Sandy Tide Flats (3)
  { spawnId: 'flats_crab_1', enemyId: 'coastal_crab', siteId: 'tide_flats', x: 148.5, z: 27.5, radius: 2.6, speed: 0.84, phase: 0.6 },
  { spawnId: 'flats_crab_2', enemyId: 'coastal_crab', siteId: 'tide_flats', x: 154.0, z: 29.8, radius: 2.6, speed: 0.88, phase: 2.9 },
  { spawnId: 'flats_crab_3', enemyId: 'coastal_crab', siteId: 'tide_flats', x: 150.2, z: 33.2, radius: 2.6, speed: 0.82, phase: 4.7 }
];

interface CampMaterialPalette {
  weatheredWood: THREE.MeshStandardMaterial;
  darkOak: THREE.MeshStandardMaterial;
  mossStone: THREE.MeshStandardMaterial;
  darkStone: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  straw: THREE.MeshStandardMaterial;
  twine: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  canvasCream: THREE.MeshStandardMaterial;
  leatherHide: THREE.MeshStandardMaterial;
  leatherOlive: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  troughWater: THREE.MeshStandardMaterial;
  arcaneRune: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  earthPad: THREE.MeshStandardMaterial;
  sandPad: THREE.MeshStandardMaterial;
  dampSand: THREE.MeshStandardMaterial;
  tidePoolWater: THREE.MeshStandardMaterial;
  driftwood: THREE.MeshStandardMaterial;
  shellPearl: THREE.MeshStandardMaterial;
  mossTuft: THREE.MeshStandardMaterial;
  sackCloth: THREE.MeshStandardMaterial;
  burrowDark: THREE.MeshStandardMaterial;
}

function createFeatheredRadialAlphaTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(128, 128);
  const data = img.data;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const nx = (x - 63.5) / 63.5;
      const ny = (y - 63.5) / 63.5;
      const ang = Math.atan2(ny, nx);
      const wobble =
        Math.sin(ang * 5 + 0.7) * 0.055 +
        Math.cos(ang * 9 - 1.2) * 0.035 +
        Math.sin(x * 0.25 + y * 0.19) * 0.025;
      const r = Math.hypot(nx, ny) + wobble;
      const t = THREE.MathUtils.clamp((r - 0.56) / 0.42, 0, 1);
      const alpha = 1 - t * t * (3 - 2 * t);
      const v = Math.round(alpha * 255);
      const idx = (y * 128 + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createMossyStoneTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#737066';
  g.fillRect(0, 0, 128, 128);
  // Subtle staggered ashlar stone courses with dark mortar lines
  for (let row = 0; row < 4; row++) {
    const ry = row * 32;
    const offset = row % 2 === 0 ? 0 : 16;
    for (let col = -1; col < 5; col++) {
      const rx = col * 32 + offset;
      const shade = 102 + ((row * 19 + col * 13 + 7) & 15) * 1.6;
      const moss = (row === 3 || ((row + col) & 3) === 0) ? 10 : 0;
      g.fillStyle = `rgb(${Math.round(shade - moss * 0.4)},${Math.round(shade + moss * 0.5)},${Math.round(shade - 6)})`;
      g.fillRect(rx + 2, ry + 2, 28, 28);
    }
  }
  // Fine weathered speckles
  for (let i = 0; i < 240; i++) {
    const sx = (i * 73) % 128;
    const sy = (i * 41) % 128;
    g.fillStyle = i % 3 === 0 ? 'rgba(62,84,42,0.22)' : 'rgba(28,25,20,0.16)';
    g.fillRect(sx, sy, 3, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createCampMaterials(): CampMaterialPalette {
  const featherAlpha = createFeatheredRadialAlphaTexture();
  const stoneTex = createMossyStoneTexture();
  const std = (
    color: string,
    roughness: number,
    metalness = 0,
    rim = 0.36,
    shadow = 0.42,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {}
  ): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    applyTwilightShader(m, { rimStrength: rim, shadowStrength: shadow });
    return m;
  };
  const apronExtra = (opacity: number): Partial<THREE.MeshStandardMaterialParameters> => ({
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    ...(featherAlpha ? { alphaMap: featherAlpha } : {})
  });
  return {
    weatheredWood: std('#7c5a3c', 0.9, 0.0),
    darkOak: std('#4b3524', 0.92, 0.0),
    mossStone: std('#8d8b7e', 0.94, 0.02, 0.36, 0.44, stoneTex ? { map: stoneTex } : {}),
    darkStone: std('#5a564e', 0.95, 0.03, 0.34, 0.46, stoneTex ? { map: stoneTex } : {}),
    plaster: std('#e7dcc4', 0.88, 0.0),
    roofTile: std('#7f3f2b', 0.86, 0.02),
    straw: std('#cfa145', 0.95, 0.0, 0.48, 0.35),
    twine: std('#4b3822', 0.96, 0.0),
    iron: std('#3b3f46', 0.48, 0.72),
    canvasCream: std('#cfc2a4', 0.92, 0.0, 0.42, 0.38, { side: THREE.DoubleSide }),
    leatherHide: std('#7d492d', 0.88, 0.02, 0.4, 0.4, { side: THREE.DoubleSide }),
    leatherOlive: std('#5b6240', 0.9, 0.0, 0.4, 0.4, { side: THREE.DoubleSide }),
    windowGlow: new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      roughness: 0.3
    }),
    flameOuter: new THREE.MeshStandardMaterial({
      color: '#fb923c',
      emissive: '#ea580c',
      emissiveIntensity: 1.5,
      roughness: 0.4,
      transparent: true,
      opacity: 0.92
    }),
    flameInner: new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.85,
      roughness: 0.3
    }),
    ember: new THREE.MeshStandardMaterial({
      color: '#451a03',
      emissive: '#dc2626',
      emissiveIntensity: 0.85,
      roughness: 0.95
    }),
    troughWater: new THREE.MeshStandardMaterial({
      color: '#2c6f80',
      emissive: '#0c4a6e',
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.88
    }),
    arcaneRune: new THREE.MeshStandardMaterial({
      color: '#5eead4',
      emissive: '#14b8a6',
      emissiveIntensity: 1.1,
      roughness: 0.25
    }),
    bone: std('#d8d0bd', 0.82, 0.0, 0.42, 0.34),
    earthPad: std('#5e4c36', 0.98, 0.0, 0.18, 0.42, apronExtra(0.76)),
    sandPad: std('#8d7c5f', 0.95, 0.0, 0.22, 0.38, apronExtra(0.8)),
    dampSand: std('#695a44', 0.84, 0.04, 0.24, 0.4, {
      ...apronExtra(0.74),
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }),
    tidePoolWater: new THREE.MeshStandardMaterial({
      color: '#245f6c',
      emissive: '#0b3e4a',
      emissiveIntensity: 0.1,
      roughness: 0.12,
      metalness: 0.35,
      ...apronExtra(0.76),
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    }),
    driftwood: std('#8c7f6c', 0.92, 0.0),
    shellPearl: std('#d8ceb8', 0.48, 0.06, 0.45, 0.28),
    mossTuft: std('#455a30', 0.95, 0.0, 0.28, 0.42),
    sackCloth: std('#a88e63', 0.94, 0.0),
    burrowDark: new THREE.MeshStandardMaterial({ color: '#17120d', roughness: 1.0 })
  };
}

/**
 * Builds a terrain-conforming subdivided elliptical ground apron where every
 * vertex samples getTerrainHeight(wx, wz) + yOffset so sloped hillsides never
 * clip through flat horizontal discs. Pairs with a feathered radial alpha map
 * so edges melt organically into surrounding grass, stone, or sand.
 */
function addGroundApron(
  ctx: BuilderContext,
  x: number,
  z: number,
  rx: number,
  rz: number,
  mat: THREE.Material,
  yOffset = 0.035
): THREE.Mesh {
  const rings = 8;
  const segs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const rf = r / rings;
    for (let s = 0; s <= segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      const lx = Math.cos(ang) * rf;
      const lz = Math.sin(ang) * rf;
      const wx = x + lx * rx;
      const wz = z + lz * rz;
      const wy = ctx.getTerrainHeight(wx, wz) + yOffset;
      positions.push(wx, wy, wz);
      uvs.push(0.5 + lx * 0.5, 0.5 + lz * 0.5);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  ctx.scene.add(mesh);
  return mesh;
}

function createHayBaleStack(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  colliderId: string
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.getTerrainHeight(x, z);
  group.position.set(x, y, z);
  group.userData.propType = 'hay_bale_stack';

  const makeBale = (bx: number, by: number, bz: number, ry: number): void => {
    const bale = new THREE.Group();
    bale.position.set(bx, by, bz);
    bale.rotation.y = ry;
    const cyl = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.92, 12), pal.straw));
    cyl.rotation.z = Math.PI / 2;
    bale.add(cyl);
    for (const tx of [-0.26, 0.26]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.468, 0.022, 6, 14), pal.twine);
      band.position.x = tx;
      band.rotation.y = Math.PI / 2;
      bale.add(band);
    }
    group.add(bale);
  };

  makeBale(-0.48, 0.44, 0, 0.08);
  makeBale(0.48, 0.44, 0.04, -0.06);
  makeBale(0.0, 1.18, 0.02, 0.12);

  ctx.scene.add(group);
  ctx.worldCollision.addBox(x, z, halfW, halfD, 'hay_bale', 0, colliderId);
  ctx.addContactShadow(x, z, Math.max(halfW, halfD) * 1.35);
  return group;
}

function createWaterTrough(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  colliderId: string
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.getTerrainHeight(x, z);
  group.position.set(x, y, z);
  group.userData.propType = 'water_trough';

  const w = halfW * 2;
  const d = halfD * 2;
  const h = 0.56;
  const wallT = 0.09;

  // Solid base & planked trough walls
  const floor = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), pal.darkOak));
  floor.position.y = 0.08;
  group.add(floor);
  for (const sz of [-1, 1]) {
    const side = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), pal.weatheredWood));
    side.position.set(0, h * 0.5, sz * (halfD - wallT * 0.5));
    group.add(side);
  }
  for (const sx of [-1, 1]) {
    const end = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d - wallT), pal.weatheredWood));
    end.position.set(sx * (halfW - wallT * 0.5), h * 0.5, 0);
    group.add(end);
    // Iron binding straps
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, h + 0.03, d + 0.04), pal.iron);
    strap.position.set(sx * (halfW - 0.22), h * 0.5, 0);
    group.add(strap);
  }

  // Recessed twilight water plane
  const water = new THREE.Mesh(new THREE.PlaneGeometry(w - wallT * 2.2, d - wallT * 2.2), pal.troughWater);
  water.rotation.x = -Math.PI / 2;
  water.position.y = h - 0.09;
  group.add(water);

  ctx.scene.add(group);
  ctx.worldCollision.addBox(x, z, halfW, halfD, 'water_trough', 0, colliderId);
  ctx.addContactShadow(x, z, Math.max(halfW, halfD) * 1.15);
  return group;
}

function addFenceSpan(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  colliderId: string,
  withLowerSlats = false
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const ang = Math.atan2(dx, dz);
  const y = ctx.getTerrainHeight(cx, cz);

  const group = new THREE.Group();
  group.position.set(cx, y, cz);
  group.rotation.y = ang;

  const railHeights = withLowerSlats ? [0.28, 0.58, 0.92] : [0.46, 0.88];
  for (const ry of railHeights) {
    const rail = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, len), pal.weatheredWood));
    rail.position.y = ry;
    group.add(rail);
  }

  const posts = Math.max(2, Math.round(len / 2.2) + 1);
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1) - 0.5;
    const post = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.18, 0.18), pal.darkOak));
    post.position.set(0, 0.55, t * len);
    group.add(post);
  }

  ctx.scene.add(group);
  const isEW = Math.abs(dx) >= Math.abs(dz);
  const halfW = isEW ? Math.max(0.14, len * 0.5) : 0.16;
  const halfD = isEW ? 0.16 : Math.max(0.14, len * 0.5);
  ctx.worldCollision.addBox(cx, cz, halfW, halfD, 'farm_fence', 0, colliderId);
}

function buildPasturePen(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  pen: PasturePenSpec,
  colliderIds: string[]
): number {
  const { id, minX, maxX, minZ, maxZ, gateZMin, gateZMax, trough, animalType } = pen;
  const lowerSlats = animalType === 'chicken';
  let props = 0;

  // North, South, East fences
  addFenceSpan(ctx, pal, minX, minZ, maxX, minZ, `${id}_fence_n`, lowerSlats);
  colliderIds.push(`${id}_fence_n`);
  addFenceSpan(ctx, pal, minX, maxZ, maxX, maxZ, `${id}_fence_s`, lowerSlats);
  colliderIds.push(`${id}_fence_s`);
  addFenceSpan(ctx, pal, maxX, minZ, maxX, maxZ, `${id}_fence_e`, lowerSlats);
  colliderIds.push(`${id}_fence_e`);

  // West fence split cleanly around the wide unblocked pasture gate opening
  addFenceSpan(ctx, pal, minX, minZ, minX, gateZMin, `${id}_fence_w_n`, lowerSlats);
  colliderIds.push(`${id}_fence_w_n`);
  addFenceSpan(ctx, pal, minX, gateZMax, minX, maxZ, `${id}_fence_w_s`, lowerSlats);
  colliderIds.push(`${id}_fence_w_s`);
  props += 5;

  // Tall framed gateposts & overhead timber lintel framing the clear gate opening
  const gateMidZ = (gateZMin + gateZMax) * 0.5;
  const gateY = ctx.getTerrainHeight(minX, gateMidZ);
  for (const [side, gz] of [
    ['n', gateZMin],
    ['s', gateZMax]
  ] as const) {
    const post = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.35, 0.28), pal.darkOak));
    post.position.set(minX, ctx.getTerrainHeight(minX, gz) + 1.12, gz);
    ctx.scene.add(post);
    const pid = `${id}_gatepost_${side}`;
    ctx.worldCollision.addCircle(minX, gz, 0.16, 'farm_fence_post', pid);
    colliderIds.push(pid);
    props++;
  }
  const lintel = ctx.castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, gateZMax - gateZMin + 0.7), pal.darkOak)
  );
  lintel.position.set(minX, gateY + 2.28, gateMidZ);
  ctx.scene.add(lintel);

  // Recessed wooden water trough flush inside the pen edge
  const troughId = `${id}_trough`;
  createWaterTrough(ctx, pal, trough.x, trough.z, trough.halfW, trough.halfD, troughId);
  colliderIds.push(troughId);
  props++;

  return props;
}

function createCampfire(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x: number,
  z: number,
  colliderId: string,
  radius = 0.85
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.getTerrainHeight(x, z);
  group.position.set(x, y, z);
  group.userData.propType = 'campfire';

  // Ring of 9 soot-darkened stones
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const stone = ctx.castShadowMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), pal.darkStone));
    stone.scale.set(1.15, 0.72, 0.95);
    stone.position.set(Math.cos(ang) * 0.68, 0.1, Math.sin(ang) * 0.68);
    stone.rotation.y = ang;
    group.add(stone);
  }

  // Glowing ember bed & crossed firewood logs
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.12, 10), pal.ember);
  bed.position.y = 0.05;
  group.add(bed);
  for (let i = 0; i < 4; i++) {
    const log = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.92, 7), pal.darkOak));
    log.position.set(0, 0.2, 0);
    log.rotation.z = Math.PI / 2 - 0.36;
    log.rotation.y = (i / 4) * Math.PI * 2 + 0.3;
    group.add(log);
  }

  // Layered flame tongues
  const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.82, 7), pal.flameOuter);
  outerFlame.position.y = 0.48;
  group.add(outerFlame);
  const sideFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 6), pal.flameOuter);
  sideFlame.position.set(0.14, 0.38, -0.06);
  sideFlame.rotation.z = -0.22;
  group.add(sideFlame);
  const coreFlame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), pal.flameInner);
  coreFlame.position.y = 0.34;
  group.add(coreFlame);

  // Subtle localized warm firelight (does not alter global directional/fog/exposure)
  const fireLight = new THREE.PointLight('#fb923c', 1.15, 9.5, 2.0);
  fireLight.position.set(0, 0.85, 0);
  fireLight.castShadow = false;
  group.add(fireLight);

  ctx.scene.add(group);
  ctx.worldCollision.addCircle(x, z, radius, 'campfire', colliderId);
  ctx.addContactShadow(x, z, radius * 1.4);
  if (ctx.addGlowHalo) {
    ctx.addGlowHalo(new THREE.Vector3(x, y + 0.58, z), '#fb923c', 1.85, x * 0.3);
  }
  return group;
}

function createPitchedTent(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x: number,
  z: number,
  rotY: number,
  mat: THREE.MeshStandardMaterial,
  colliderId: string
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.getTerrainHeight(x, z);
  group.position.set(x, y - 0.04, z);
  group.rotation.y = rotY;
  group.userData.propType = 'camp_tent';

  const tentW = 2.4;
  const tentD = 2.9;
  const ridgeH = 1.95;

  // A-frame crossed wooden poles front & back
  for (const sz of [-1, 1]) {
    const pz = sz * (tentD * 0.5);
    for (const sx of [-1, 1]) {
      const pole = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.45, 6), pal.darkOak));
      pole.position.set(sx * 0.62, 1.0, pz);
      pole.rotation.z = sx * 0.52;
      group.add(pole);
    }
  }
  const ridgePole = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, tentD + 0.55, 6), pal.darkOak));
  ridgePole.rotation.x = Math.PI / 2;
  ridgePole.position.y = ridgeH;
  group.add(ridgePole);

  // Sloped patched leather/canvas panels
  const slopeLen = Math.hypot(tentW * 0.52, ridgeH);
  const slopeAng = Math.atan2(tentW * 0.52, ridgeH);
  for (const sx of [-1, 1]) {
    const panel = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.06, slopeLen, tentD), mat));
    panel.position.set(sx * (tentW * 0.26), ridgeH * 0.5, 0);
    panel.rotation.z = sx * slopeAng;
    group.add(panel);
    // Darker stitched patch accent
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.58, 0.72), sx < 0 ? pal.leatherHide : pal.leatherOlive);
    patch.position.set(sx * (tentW * 0.31), ridgeH * 0.38, sx * 0.38);
    patch.rotation.z = sx * slopeAng;
    group.add(patch);
  }
  // Closed rear triangular flap
  const backFlap = ctx.castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(tentW * 0.56, ridgeH, 3), mat));
  backFlap.position.set(0, ridgeH * 0.5, -tentD * 0.48);
  backFlap.rotation.y = Math.PI / 6;
  backFlap.scale.set(1.0, 1.0, 0.14);
  group.add(backFlap);

  ctx.scene.add(group);
  ctx.worldCollision.addBox(x, z, tentW * 0.48, tentD * 0.48, 'camp_tent', rotY, colliderId);
  ctx.addContactShadow(x, z, 2.2);
  return group;
}

function createStakeBarricade(
  ctx: BuilderContext,
  pal: CampMaterialPalette,
  x: number,
  z: number,
  rotY: number,
  length: number,
  colliderId: string
): THREE.Group {
  const group = new THREE.Group();
  const y = ctx.getTerrainHeight(x, z);
  group.position.set(x, y - 0.05, z);
  group.rotation.y = rotY;
  group.userData.propType = 'stake_barricade';

  const count = Math.max(4, Math.round(length / 0.52));
  for (let i = 0; i < count; i++) {
    const px = (i / (count - 1) - 0.5) * length;
    const h = 1.45 + ((i * 37) % 5) * 0.1;
    const stake = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.095, h, 6), pal.weatheredWood));
    stake.position.set(px, h * 0.46, ((i % 2) - 0.5) * 0.12);
    stake.rotation.x = 0.24;
    stake.rotation.z = ((i % 3) - 1) * 0.08;
    group.add(stake);
  }
  const cross = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(length + 0.15, 0.14, 0.12), pal.darkOak));
  cross.position.set(0, 0.62, -0.08);
  group.add(cross);

  ctx.scene.add(group);
  ctx.worldCollision.addBox(x, z, length * 0.5, 0.34, 'barricade', rotY, colliderId);
  return group;
}

function buildFarmstead(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const colliderIds: string[] = [];
  let propCount = 0;
  const fh = FARMSTEAD_SPEC.farmhouse;

  // Packed earthen farmyard lane linking the farmhouse porch to both wide pasture gates
  addGroundApron(ctx, -52.5, 0.5, 6.2, 11.0, pal.earthPad, 0.025);
  addGroundApron(ctx, -42.0, -7.0, 5.2, 5.2, pal.earthPad, 0.02);
  addGroundApron(ctx, -42.0, 9.0, 4.8, 4.2, pal.earthPad, 0.02);

  // Sculpted rustic Tudor farmhouse (reusing fantasyArchitecture builder)
  const house = createTimberFramedBuilding({
    width: fh.width,
    depth: fh.depth,
    height: fh.height,
    stories: 2,
    roofStyle: 'gable',
    roofHeight: 2.35,
    doorSide: 'right',
    hasChimney: true,
    chimneySide: -1,
    hasWindows: true,
    hasJetty: true,
    stoneMat: pal.mossStone,
    darkStoneMat: pal.darkStone,
    plasterMat: pal.plaster,
    timberMat: pal.weatheredWood,
    darkTimberMat: pal.darkOak,
    roofMat: pal.roofTile,
    ironMat: pal.iron,
    windowGlowMat: pal.windowGlow,
    plasterTint: '#ebe0cc'
  });
  house.position.set(fh.x, ctx.getTerrainHeight(fh.x, fh.z), fh.z);
  house.userData.propType = 'farmhouse';
  ctx.scene.add(house);
  ctx.worldCollision.addBox(fh.x, fh.z, fh.halfW, fh.halfD, 'building', 0, 'farmstead_farmhouse');
  ctx.addContactShadow(fh.x, fh.z, 4.8);
  colliderIds.push('farmstead_farmhouse');
  propCount++;

  // Stacked golden hay bales with dark twine bindings
  for (const stack of FARMSTEAD_SPEC.hayStacks) {
    createHayBaleStack(ctx, pal, stack.x, stack.z, stack.halfW, stack.halfD, stack.id);
    colliderIds.push(stack.id);
    propCount++;
  }

  // Spacious Cow & Chicken pens with wide unblocked pasture gates (>= 3.0u clear)
  propCount += buildPasturePen(ctx, pal, FARMSTEAD_SPEC.cowPen, colliderIds);
  propCount += buildPasturePen(ctx, pal, FARMSTEAD_SPEC.chickenPen, colliderIds);

  // Rustic wooden chicken coop just outside the south fence edge
  const coop = FARMSTEAD_SPEC.chickenCoop;
  const coopGrp = new THREE.Group();
  coopGrp.position.set(coop.x, ctx.getTerrainHeight(coop.x, coop.z), coop.z);
  const coopBody = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 1.85), pal.weatheredWood));
  coopBody.position.y = 0.72;
  coopGrp.add(coopBody);
  const coopRoof = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.14, 2.25), pal.roofTile));
  coopRoof.position.y = 1.48;
  coopRoof.rotation.x = 0.18;
  coopGrp.add(coopRoof);
  const coopDoor = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.08), pal.burrowDark);
  coopDoor.position.set(0, 0.42, -0.94);
  coopGrp.add(coopDoor);
  ctx.scene.add(coopGrp);
  ctx.worldCollision.addBox(coop.x, coop.z, coop.halfW, coop.halfD, 'building', 0, coop.id);
  ctx.addContactShadow(coop.x, coop.z, 2.1);
  colliderIds.push(coop.id);
  propCount++;

  // Wandering Farmer NPC (Farmer Rowan) in the sunny courtyard
  if (ctx.spawnAmbientNpc) {
    ctx.spawnAmbientNpc(FARMSTEAD_SPEC.farmerNpc);
    manifest.farmerNpcId = FARMSTEAD_SPEC.farmerNpc.id;
  }

  manifest.sites.push({
    id: FARMSTEAD_SPEC.id,
    name: FARMSTEAD_SPEC.name,
    x: FARMSTEAD_SPEC.center.x,
    z: FARMSTEAD_SPEC.center.z,
    propCount,
    colliderIds
  });
}

function buildGoblinCamp(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  // Deep in the inland wilds, far from the Oakhaven Rural Farmstead, its pens,
  // and the Oakhaven Keep gates. Every prop is placed relative to (cx, cz) so
  // its WorldCollision box moves with the camp.
  const cx = -110.0;
  const cz = -70.0;
  const colliderIds: string[] = [];
  let propCount = 0;

  addGroundApron(ctx, cx, cz, 8.2, 7.6, pal.earthPad, 0.03);

  // Central crackling campfire
  createCampfire(ctx, pal, cx, cz, 'goblin_camp_campfire', 0.85);
  colliderIds.push('goblin_camp_campfire');
  propCount++;

  // 3 patched leather/canvas pitched A-frame tents facing the fire
  const tents: ReadonlyArray<[number, number, number, THREE.MeshStandardMaterial, string]> = [
    [cx - 6.5, cz - 1.5, Math.PI * 0.42, pal.leatherHide, 'goblin_camp_tent_w'],
    [cx + 0.5, cz - 7.2, 0.05, pal.leatherOlive, 'goblin_camp_tent_n'],
    [cx + 6.4, cz - 4.2, -Math.PI * 0.36, pal.canvasCream, 'goblin_camp_tent_ne']
  ];
  for (const [tx, tz, ry, mat, id] of tents) {
    createPitchedTent(ctx, pal, tx, tz, ry, mat, id);
    colliderIds.push(id);
    propCount++;
  }

  // Jagged wooden stake barricades with wide open southern & eastern entry gaps
  const barricades: ReadonlyArray<[number, number, number, number, string]> = [
    [cx - 4.6, cz - 7.8, 0.55, 3.8, 'goblin_camp_barricade_nw'],
    [cx + 6.2, cz - 8.6, -0.52, 3.8, 'goblin_camp_barricade_ne'],
    [cx - 8.8, cz + 2.8, 1.38, 3.4, 'goblin_camp_barricade_w'],
    [cx + 9.0, cz + 0.2, -1.32, 3.2, 'goblin_camp_barricade_e']
  ];
  for (const [bx, bz, ry, len, id] of barricades) {
    createStakeBarricade(ctx, pal, bx, bz, ry, len, id);
    colliderIds.push(id);
    propCount++;
  }

  // Loot crates & iron-banded barrels tucked beside tents
  const crateStack = createIronBandedCrateStack(pal.weatheredWood, pal.iron, 2);
  crateStack.position.set(cx - 3.4, ctx.getTerrainHeight(cx - 3.4, cz - 4.5), cz - 4.5);
  crateStack.rotation.y = 0.4;
  ctx.scene.add(crateStack);
  ctx.worldCollision.addBox(cx - 3.4, cz - 4.5, 0.82, 0.62, 'crate', 0.4, 'goblin_camp_crates');
  colliderIds.push('goblin_camp_crates');
  const barrel = createIronBandedBarrel({ woodMat: pal.weatheredWood, ironMat: pal.iron, scale: 1.05 });
  barrel.position.set(cx + 3.8, ctx.getTerrainHeight(cx + 3.8, cz - 3.6), cz - 3.6);
  ctx.scene.add(barrel);
  ctx.worldCollision.addCircle(cx + 3.8, cz - 3.6, 0.36, 'barrel', 'goblin_camp_barrel');
  colliderIds.push('goblin_camp_barrel');
  propCount += 2;

  manifest.sites.push({
    id: 'goblin_camp',
    name: 'Goblin Encampment',
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function buildRuinedBarrow(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const cx = 36.0;
  const cz = -47.0;
  const colliderIds: string[] = [];
  let propCount = 0;

  // Terrain-conforming feathered earthen pad (replaces harsh solid green circle)
  addGroundApron(ctx, cx, cz, 7.6, 6.8, pal.earthPad, 0.035);

  // Collapsed mossy watchtower drum with battered plinth & staggered broken courses
  const tx = 36.0;
  const tz = -51.2;
  const towerGrp = new THREE.Group();
  towerGrp.position.set(tx, ctx.getTerrainHeight(tx, tz) - 0.14, tz);
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.18 + (i / 7) * Math.PI * 1.36;
    const rad = 2.08;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * -rad;
    const ry = ang + Math.PI / 2;

    // Battered dark stone plinth base block
    const plinthBlk = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.88), pal.darkStone));
    plinthBlk.position.set(bx, 0.36, bz);
    plinthBlk.rotation.y = ry;
    towerGrp.add(plinthBlk);

    // Lower & mid staggered mossy masonry courses (broken stepping profile)
    const courses = i === 0 || i === 7 ? 1 : i === 2 || i === 5 ? 3 : 2;
    for (let c = 0; c < courses; c++) {
      const ch = 0.68 + ((i + c) % 2) * 0.12;
      const cy = 0.72 + c * 0.74 + ch * 0.5;
      const cw = c % 2 === 0 ? 1.08 : 0.94;
      const stone = ctx.castShadowMesh(
        new THREE.Mesh(new THREE.BoxGeometry(cw, ch, 0.72), c === 1 && i % 2 === 0 ? pal.darkStone : pal.mossStone)
      );
      stone.position.set(
        bx + Math.sin(ang) * (c % 2 === 0 ? 0.04 : -0.05),
        cy,
        bz + Math.cos(ang) * (c % 2 === 0 ? 0.04 : -0.05)
      );
      stone.rotation.y = ry + ((i + c) % 3 - 1) * 0.04;
      towerGrp.add(stone);
    }
    if (courses >= 2 && i % 2 === 1) {
      const ledge = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.82), pal.darkStone));
      ledge.position.set(bx, 0.72 + courses * 0.74 + 0.04, bz);
      ledge.rotation.y = ry;
      towerGrp.add(ledge);
    }
  }
  // Interior crag rubble mound & fallen moss-stone chunks
  const rubble = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(1.12, 31, 1), pal.darkStone));
  rubble.scale.set(1.22, 0.5, 1.12);
  rubble.position.set(0, 0.3, 0.25);
  towerGrp.add(rubble);
  for (const [rx, rz, rr] of [
    [-1.1, 0.65, 0.38],
    [1.05, 0.8, 0.34]
  ] as const) {
    const chunk = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(rr, 45 + rx * 10, 1), pal.mossStone));
    chunk.scale.set(1.15, 0.65, 1.0);
    chunk.position.set(rx, 0.22, rz);
    towerGrp.add(chunk);
  }
  ctx.scene.add(towerGrp);
  ctx.worldCollision.addCircle(tx, tz, 2.35, 'ruined_tower', 'ruined_barrow_tower');
  ctx.addContactShadow(tx, tz, 3.2);
  colliderIds.push('ruined_barrow_tower');
  propCount++;

  // Two multi-course mossy stone arch piers with properly seated stepped voussoirs
  for (const [side, ax, az] of [
    ['w', 31.6, -44.2],
    ['e', 40.4, -44.2]
  ] as const) {
    const dir = side === 'w' ? 1 : -1;
    const arch = new THREE.Group();
    arch.position.set(ax, ctx.getTerrainHeight(ax, az) - 0.1, az);

    // Stepped battered plinth base
    const base = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.58, 1.42), pal.darkStone));
    base.position.y = 0.29;
    arch.add(base);
    // 3 distinct stacked ashlar shaft courses
    for (let c = 0; c < 3; c++) {
      const ch = 0.72;
      const shaft = ctx.castShadowMesh(
        new THREE.Mesh(new THREE.BoxGeometry(1.12 - c * 0.03, ch, 1.12 - c * 0.03), c === 1 ? pal.darkStone : pal.mossStone)
      );
      shaft.position.y = 0.58 + c * ch + ch * 0.5;
      shaft.rotation.y = (c % 2 === 0 ? 1 : -1) * 0.03;
      arch.add(shaft);
    }
    // Corbelled dark abacus cap overlapping the shaft cleanly
    const capY = 0.58 + 3 * 0.72;
    const cap = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.28, 1.38), pal.darkStone));
    cap.position.y = capY + 0.14;
    arch.add(cap);

    // Properly seated stepped voussoir springer blocks overlapping directly onto the cap
    const v1 = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.92), pal.mossStone));
    v1.position.set(dir * 0.12, capY + 0.46, 0);
    arch.add(v1);
    const v2 = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.86), pal.mossStone));
    v2.position.set(dir * 0.36, capY + 0.8, 0);
    v2.rotation.z = -dir * 0.18;
    arch.add(v2);

    // Fallen broken arch stone seated at the base of the pier
    const fallen = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.56), pal.mossStone));
    fallen.position.set(dir * 1.18, 0.17, 0.45);
    fallen.rotation.y = dir * 0.42;
    arch.add(fallen);

    ctx.scene.add(arch);
    const aid = `ruined_barrow_arch_${side}`;
    ctx.worldCollision.addCircle(ax, az, 0.76, 'ruin_pillar', aid);
    colliderIds.push(aid);
    propCount++;
  }

  // Weathered crypt capstone slab with faint arcane teal rune accent & corner moss stones
  const cryptGrp = new THREE.Group();
  cryptGrp.position.set(cx, ctx.getTerrainHeight(cx, -46.8) - 0.08, -46.8);
  const plinth = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.58, 1.36), pal.darkStone));
  plinth.position.y = 0.29;
  cryptGrp.add(plinth);
  const slab = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.28, 1.56), pal.mossStone));
  slab.position.set(0.06, 0.72, 0);
  slab.rotation.y = 0.06;
  cryptGrp.add(slab);
  const rune = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.16), pal.arcaneRune);
  rune.position.set(0.06, 0.87, 0);
  rune.rotation.y = 0.06;
  cryptGrp.add(rune);
  for (const [mx, mz] of [
    [-1.25, 0.65],
    [1.28, -0.62]
  ] as const) {
    const mstone = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(0.28, mx * 7 + mz * 5, 1), pal.mossTuft));
    mstone.scale.set(1.2, 0.65, 1.0);
    mstone.position.set(mx, 0.12, mz);
    cryptGrp.add(mstone);
  }
  ctx.scene.add(cryptGrp);
  ctx.worldCollision.addBox(cx, -46.8, 1.4, 0.82, 'ruin_crypt', 0, 'ruined_barrow_crypt');
  colliderIds.push('ruined_barrow_crypt');
  propCount++;

  // Fallen masonry blocks flanking the barrow
  for (const [idx, mx, mz, ry] of [
    [0, 30.2, -48.6, 0.5],
    [1, 41.6, -48.4, -0.4]
  ] as const) {
    const blk = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.62, 0.78), pal.mossStone));
    blk.position.set(mx, ctx.getTerrainHeight(mx, mz) + 0.22, mz);
    blk.rotation.set(0.06, ry, -0.04);
    ctx.scene.add(blk);
    const mid = `ruined_barrow_masonry_${idx}`;
    ctx.worldCollision.addBox(mx, mz, 0.62, 0.44, 'ruin_block', ry, mid);
    colliderIds.push(mid);
    propCount++;
  }

  manifest.sites.push({
    id: 'ruined_barrow',
    name: 'Ruined Barrow & Watchtower',
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function buildWolfDen(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const cx = -62.0;
  const cz = -32.0;
  const colliderIds: string[] = [];
  let propCount = 0;

  addGroundApron(ctx, cx, cz + 1.0, 7.2, 6.2, pal.earthPad, 0.035);

  // C-shaped crag boulder lair opening toward +Z (sunk deeper to hug hillside)
  const lairRocks: ReadonlyArray<[number, number, number, number]> = [
    [-65.4, -33.2, 1.65, 1.0],
    [-64.6, -35.8, 1.95, 1.15],
    [-62.0, -36.8, 2.2, 1.3],
    [-59.4, -35.8, 1.95, 1.15],
    [-58.6, -33.2, 1.65, 1.0]
  ];
  lairRocks.forEach(([rx, rz, r, hScale], idx) => {
    const rock = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(r, 71 + idx * 13, 2), pal.mossStone));
    rock.scale.set(1.14, hScale, 1.08);
    rock.position.set(rx, ctx.getTerrainHeight(rx, rz) + r * 0.28 * hScale, rz);
    ctx.scene.add(rock);
    const id = `wolf_den_crag_${idx}`;
    ctx.worldCollision.addCircle(rx, rz, r * 0.96, 'boulder', id);
    ctx.addContactShadow(rx, rz, r * 1.4);
    colliderIds.push(id);
    propCount++;
  });

  // Low shoulder stones anchoring the cave entrance to the hillside
  for (const [sx, sz, sr] of [
    [-66.4, -31.8, 0.72],
    [-57.6, -31.9, 0.68]
  ] as const) {
    const shoulder = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(sr, 91 + sx * 3, 1), pal.darkStone));
    shoulder.scale.set(1.25, 0.68, 1.1);
    shoulder.position.set(sx, ctx.getTerrainHeight(sx, sz) + sr * 0.24, sz);
    ctx.scene.add(shoulder);
  }

  // Slanted overhang lintel boulder shading the cave entrance recess
  const lintelY = ctx.getTerrainHeight(cx, -34.2) + 2.02;
  const overhang = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(2.15, 113, 2), pal.darkStone));
  overhang.scale.set(1.55, 0.54, 1.25);
  overhang.position.set(cx, lintelY, -34.2);
  overhang.rotation.x = 0.22;
  ctx.scene.add(overhang);

  // Dark cave recess backdrop under the overhang
  const recess = new THREE.Mesh(new THREE.CircleGeometry(1.75, 12), pal.burrowDark);
  recess.position.set(cx, ctx.getTerrainHeight(cx, -35.0) + 0.95, -35.0);
  ctx.scene.add(recess);

  // Scattered bleached bones & weathered timber debris on the apron
  for (let i = 0; i < 6; i++) {
    const bx = cx + Math.sin(i * 1.9) * 3.1;
    const bz = -31.8 + Math.cos(i * 1.4) * 1.6;
    const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.62, 6), pal.bone);
    bone.position.set(bx, ctx.getTerrainHeight(bx, bz) + 0.06, bz);
    bone.rotation.set(Math.PI / 2 - 0.12, i * 0.9, 0.25);
    ctx.scene.add(bone);
  }
  const deadLog = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.5, 7), pal.darkOak));
  deadLog.position.set(-57.0, ctx.getTerrainHeight(-57.0, -32.2) + 0.16, -32.2);
  deadLog.rotation.set(0, 0.48, Math.PI / 2);
  ctx.scene.add(deadLog);
  ctx.worldCollision.addBox(-57.0, -32.2, 1.2, 0.28, 'fallen_log', 0.48, 'wolf_den_log');
  colliderIds.push('wolf_den_log');
  propCount++;

  manifest.sites.push({
    id: 'wolf_den',
    name: 'Whisperwood Wolf Den',
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function buildRatWarren(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const cx = -58.0;
  const cz = 26.0;
  const colliderIds: string[] = [];
  let propCount = 0;

  addGroundApron(ctx, cx, cz, 7.6, 6.6, pal.earthPad, 0.035);

  // Crumbling multi-course mossy stone L-ruin walls with stepped broken tops
  const walls: ReadonlyArray<{ x: number; z: number; len: number; ry: number; id: string }> = [
    { x: -61.5, z: 23.6, len: 4.4, ry: 0.08, id: 'rat_warren_wall_n' },
    { x: -63.5, z: 26.6, len: 3.8, ry: Math.PI / 2 - 0.06, id: 'rat_warren_wall_w' }
  ];
  for (const w of walls) {
    const grp = new THREE.Group();
    grp.position.set(w.x, ctx.getTerrainHeight(w.x, w.z) - 0.12, w.z);
    grp.rotation.y = w.ry;
    const base = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w.len, 0.56, 0.84), pal.darkStone));
    base.position.y = 0.28;
    grp.add(base);
    const segs = 4;
    const segW = w.len / segs;
    for (let i = 0; i < segs; i++) {
      const h = i === 0 ? 0.58 : i === 1 ? 0.96 : i === 2 ? 0.72 : 0.42;
      const sx = (i - (segs - 1) * 0.5) * segW;
      const blk = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(segW - 0.06, h, 0.7), pal.mossStone));
      blk.position.set(sx, 0.56 + h * 0.5, ((i % 2) - 0.5) * 0.05);
      grp.add(blk);
    }
    ctx.scene.add(grp);
    const isEW = Math.abs(Math.cos(w.ry)) >= Math.abs(Math.sin(w.ry));
    ctx.worldCollision.addBox(w.x, w.z, isEW ? w.len * 0.5 : 0.42, isEW ? 0.42 : w.len * 0.5, 'ruin_wall', 0, w.id);
    colliderIds.push(w.id);
    propCount++;
  }

  // Rotting timber debris & overturned iron-banded barrel grounded to local terrain height
  const overturned = createIronBandedBarrel({ woodMat: pal.weatheredWood, ironMat: pal.iron, scale: 1.0 });
  overturned.position.set(-57.6, ctx.getTerrainHeight(-57.6, 24.4) + 0.34, 24.4);
  overturned.rotation.set(Math.PI / 2 - 0.12, 0.65, 0.22);
  ctx.scene.add(overturned);
  ctx.worldCollision.addCircle(-57.6, 24.4, 0.48, 'barrel', 'rat_warren_barrel');
  colliderIds.push('rat_warren_barrel');
  propCount++;

  for (let i = 0; i < 3; i++) {
    const px = -59.0 + i * 0.55;
    const pz = 26.5 + i * 0.35;
    const plank = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.26), pal.darkOak));
    plank.position.set(px, ctx.getTerrainHeight(px, pz) + 0.09 + i * 0.02, pz);
    plank.rotation.set(0.05, 0.4 + i * 0.55, 0.06);
    ctx.scene.add(plank);
  }

  // 3 grassy/earthy burrow mounds with recessed timber-framed arched mouths
  const mounds: ReadonlyArray<[number, number, number]> = [
    [-59.2, 27.6, 0.35],
    [-56.2, 27.2, -0.45],
    [-60.6, 25.4, 0.85]
  ];
  mounds.forEach(([mx, mz, ry], idx) => {
    const grp = new THREE.Group();
    grp.position.set(mx, ctx.getTerrainHeight(mx, mz) + 0.04, mz);
    grp.rotation.y = ry;
    const mound = ctx.castShadowMesh(new THREE.Mesh(new THREE.SphereGeometry(0.96, 12, 9), pal.mossTuft));
    mound.scale.set(1.22, 0.64, 1.05);
    mound.position.y = 0.06;
    grp.add(mound);
    // Timber lintel frame & recessed dark burrow tunnel seated flush on front face
    const frame = ctx.castShadowMesh(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 6, 12, Math.PI), pal.darkOak));
    frame.position.set(0, 0.08, 0.78);
    grp.add(frame);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.28, 10), pal.burrowDark);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(0, 0.12, 0.74);
    grp.add(hole);
    // Tiny collar pebbles flanking the burrow mouth
    for (const sx of [-0.36, 0.36]) {
      const pebble = new THREE.Mesh(createCragRockGeometry(0.14, 190 + idx * 7 + sx * 10, 0), pal.darkStone);
      pebble.scale.set(1.1, 0.7, 1.0);
      pebble.position.set(sx, 0.04, 0.88);
      grp.add(pebble);
    }
    ctx.scene.add(grp);
    const mid = `rat_warren_mound_${idx}`;
    ctx.worldCollision.addCircle(mx, mz, 0.85, 'burrow_mound', mid);
    colliderIds.push(mid);
    propCount++;
  });

  manifest.sites.push({
    id: 'rat_warren',
    name: 'Rat Warren',
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function createSpokedWheel(pal: CampMaterialPalette, radius = 0.62): THREE.Group {
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.055, 7, 16), pal.darkOak);
  wheel.add(rim);
  const tire = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.035, 0.024, 6, 16), pal.iron);
  wheel.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8), pal.darkOak);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, radius * 1.9, 5), pal.weatheredWood);
    spoke.rotation.z = (i / 6) * Math.PI;
    wheel.add(spoke);
  }
  return wheel;
}

function buildKingsRoadAmbush(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  // Positioned cleanly on the NORTH shoulder of King's Road so main lane
  // z ∈ [-5.2, -1.5] stays 100% open & NavGrid-walkable!
  const wx = 40.5;
  const wz = -8.2;
  const rotY = 0.28;
  const colliderIds: string[] = [];
  let propCount = 0;

  const wagon = new THREE.Group();
  wagon.position.set(wx, ctx.getTerrainHeight(wx, wz) + 0.62, wz);
  wagon.rotation.order = 'YXZ';
  wagon.rotation.y = rotY;
  wagon.rotation.x = 1.18; // Toppled dramatically onto its side
  wagon.userData.propType = 'overturned_wagon';

  // Slatted oak wagon bed
  const bed = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.2, 1.85), pal.weatheredWood));
  wagon.add(bed);
  for (const sz of [-0.88, 0.88]) {
    const rail = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.62, 0.1), pal.darkOak));
    rail.position.set(0, 0.36, sz);
    wagon.add(rail);
  }
  // Arched canopy ribs + torn canvas sheet
  for (const rx of [-1.2, 0.0, 1.2]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.04, 6, 12, Math.PI), pal.darkOak);
    hoop.position.set(rx, 0.52, 0);
    hoop.rotation.y = Math.PI / 2;
    wagon.add(hoop);
  }
  const tarp = ctx.castShadowMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.55, 10, 1, true, 0, Math.PI), pal.canvasCream)
  );
  tarp.rotation.z = Math.PI / 2;
  tarp.position.set(-0.2, 0.52, 0);
  wagon.add(tarp);

  // Tongue pole angled along the shoulder
  const tongue = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.85, 6), pal.darkOak));
  tongue.rotation.z = Math.PI / 2;
  tongue.position.set(2.55, 0.0, 0);
  wagon.add(tongue);

  // 3 attached spoked wheels
  for (const [lx, lz] of [
    [-1.18, -0.98],
    [-1.18, 0.98],
    [1.18, -0.98]
  ] as const) {
    const wh = createSpokedWheel(pal, 0.58);
    wh.position.set(lx, -0.18, lz);
    wagon.add(wh);
  }
  ctx.scene.add(wagon);
  ctx.worldCollision.addBox(wx, wz, 1.85, 1.05, 'wagon', rotY, 'kings_road_wagon');
  ctx.addContactShadow(wx, wz, 2.8);
  colliderIds.push('kings_road_wagon');
  propCount++;

  // Broken detached wheel lying on the shoulder edge (still <= -6.1)
  const looseWheel = createSpokedWheel(pal, 0.56);
  looseWheel.position.set(42.2, ctx.getTerrainHeight(42.2, -6.5) + 0.08, -6.5);
  looseWheel.rotation.x = Math.PI / 2 - 0.1;
  ctx.scene.add(looseWheel);
  propCount++;

  // Spilled iron-banded crates, barrel, and grain sacks along the shoulder
  const spillCrates = createIronBandedCrateStack(pal.weatheredWood, pal.iron, 1);
  spillCrates.position.set(37.7, ctx.getTerrainHeight(37.7, -6.9), -6.9);
  spillCrates.rotation.y = 0.62;
  ctx.scene.add(spillCrates);
  ctx.worldCollision.addBox(37.7, -6.9, 0.72, 0.48, 'crate', 0.62, 'kings_road_spill_crates');
  colliderIds.push('kings_road_spill_crates');

  const spillBarrel = createIronBandedBarrel({ woodMat: pal.weatheredWood, ironMat: pal.iron, scale: 1.0 });
  spillBarrel.position.set(43.2, ctx.getTerrainHeight(43.2, -7.2) + 0.28, -7.2);
  spillBarrel.rotation.set(Math.PI / 2, 0.35, 0.1);
  ctx.scene.add(spillBarrel);
  ctx.worldCollision.addCircle(43.2, -7.2, 0.42, 'barrel', 'kings_road_spill_barrel');
  colliderIds.push('kings_road_spill_barrel');

  for (const [sx, sz, sy] of [
    [39.0, -6.7, 0.2],
    [39.6, -6.9, -0.4],
    [41.4, -7.0, 0.5]
  ] as const) {
    const sack = ctx.castShadowMesh(new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), pal.sackCloth));
    sack.scale.set(1.2, 0.78, 0.95);
    sack.position.set(sx, ctx.getTerrainHeight(sx, sz) + 0.18, sz);
    sack.rotation.y = sy;
    ctx.scene.add(sack);
  }
  propCount += 5;

  manifest.sites.push({
    id: 'kings_road_ambush',
    name: "King's Road Ambush",
    x: wx,
    z: wz,
    propCount,
    colliderIds
  });
}

function buildSmugglersCove(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const cx = 153.5;
  const cz = -53.5;
  const colliderIds: string[] = [];
  let propCount = 0;

  addGroundApron(ctx, cx, cz, 5.4, 5.8, pal.sandPad, 0.025);
  addGroundApron(ctx, 155.8, -54.5, 2.8, 3.6, pal.dampSand, 0.032);

  // Stacked iron-banded crates & barrels (reusing fantasyAssets builders)
  const crateStack = createIronBandedCrateStack(pal.weatheredWood, pal.iron, 2);
  crateStack.position.set(156.2, ctx.getTerrainHeight(156.2, -55.4), -55.4);
  crateStack.rotation.y = -0.35;
  ctx.scene.add(crateStack);
  ctx.worldCollision.addBox(156.2, -55.4, 0.85, 0.65, 'crate', -0.35, 'smugglers_cove_crates');
  colliderIds.push('smugglers_cove_crates');

  for (const [idx, bx, bz] of [
    [0, 156.4, -52.2],
    [1, 156.7, -51.4]
  ] as const) {
    const barrel = createIronBandedBarrel({ woodMat: pal.weatheredWood, ironMat: pal.iron, scale: 1.02 });
    barrel.position.set(bx, ctx.getTerrainHeight(bx, bz), bz);
    ctx.scene.add(barrel);
    const bid = `smugglers_cove_barrel_${idx}`;
    ctx.worldCollision.addCircle(bx, bz, 0.36, 'barrel', bid);
    colliderIds.push(bid);
    propCount++;
  }
  propCount++;

  // Tarp lean-to shelter lashed against timber poles
  const leanTo = new THREE.Group();
  leanTo.position.set(155.0, ctx.getTerrainHeight(155.0, -57.2), -57.2);
  for (const px of [-1.2, 1.2]) {
    const post = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.9, 6), pal.darkOak));
    post.position.set(px, 0.9, -0.65);
    leanTo.add(post);
    const front = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.25, 6), pal.darkOak));
    front.position.set(px, 0.58, 0.65);
    leanTo.add(front);
  }
  const tarp = ctx.castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.05, 1.75), pal.canvasCream));
  tarp.position.set(0, 1.48, 0);
  tarp.rotation.x = 0.42;
  leanTo.add(tarp);
  ctx.scene.add(leanTo);
  ctx.worldCollision.addBox(155.0, -57.2, 1.42, 0.85, 'smuggler_shelter', 0, 'smugglers_cove_shelter');
  colliderIds.push('smugglers_cove_shelter');
  propCount++;

  // Mooring post with coiled rope
  const bollard = new THREE.Group();
  bollard.position.set(152.2, ctx.getTerrainHeight(152.2, -55.0), -55.0);
  const post = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.05, 8), pal.driftwood));
  post.position.y = 0.48;
  bollard.add(post);
  for (const ry of [0.32, 0.42, 0.52]) {
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 6, 12), pal.twine);
    rope.rotation.x = Math.PI / 2;
    rope.position.y = ry;
    bollard.add(rope);
  }
  ctx.scene.add(bollard);
  ctx.worldCollision.addCircle(152.2, -55.0, 0.34, 'mooring_post', 'smugglers_cove_mooring');
  colliderIds.push('smugglers_cove_mooring');
  propCount++;

  // Warm smuggler campfire
  createCampfire(ctx, pal, 153.6, -54.0, 'smugglers_cove_campfire', 0.72);
  colliderIds.push('smugglers_cove_campfire');
  propCount++;

  manifest.sites.push({
    id: 'smugglers_cove',
    name: "Smuggler's Cove",
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function buildTideFlats(ctx: BuilderContext, pal: CampMaterialPalette, manifest: EcosystemBuildManifest): void {
  const cx = 152.0;
  const cz = 30.5;
  const colliderIds: string[] = [];
  let propCount = 0;

  // Golden sand flats + damp tidal rim + glistening shallow tide-pools
  addGroundApron(ctx, cx, cz, 5.8, 5.6, pal.sandPad, 0.025);
  addGroundApron(ctx, 153.2, 29.8, 3.8, 4.2, pal.dampSand, 0.032);
  addGroundApron(ctx, 152.4, 29.2, 1.55, 1.15, pal.tidePoolWater, 0.042);
  addGroundApron(ctx, 150.6, 31.8, 1.25, 0.92, pal.tidePoolWater, 0.042);

  // Scattered wet driftwood logs
  const driftLogs: ReadonlyArray<[number, number, number, number, string]> = [
    [156.2, 26.8, 2.3, 0.52, 'tide_flats_driftwood_0'],
    [156.0, 34.4, 2.0, -0.45, 'tide_flats_driftwood_1']
  ];
  for (const [dx, dz, len, ry, id] of driftLogs) {
    const log = ctx.castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, len, 7), pal.driftwood));
    log.position.set(dx, ctx.getTerrainHeight(dx, dz) + 0.12, dz);
    log.rotation.set(0, ry, Math.PI / 2);
    ctx.scene.add(log);
    ctx.worldCollision.addBox(dx, dz, len * 0.48, 0.26, 'driftwood', ry, id);
    colliderIds.push(id);
    propCount++;
  }

  // Sea-stones & tide-pool boulders tucked along the outer eastern flank
  for (const [idx, sx, sz, r] of [
    [0, 156.8, 30.8, 0.68],
    [1, 155.8, 25.4, 0.56],
    [2, 155.0, 35.6, 0.52]
  ] as const) {
    const stone = ctx.castShadowMesh(new THREE.Mesh(createCragRockGeometry(r, 151 + idx * 19, 1), pal.darkStone));
    stone.scale.set(1.25, 0.62, 1.05);
    stone.position.set(sx, ctx.getTerrainHeight(sx, sz) + r * 0.22, sz);
    ctx.scene.add(stone);
    const sid = `tide_flats_stone_${idx}`;
    ctx.worldCollision.addCircle(sx, sz, r * 0.92, 'sea_stone', sid);
    colliderIds.push(sid);
    propCount++;
  }

  // Pearly spiral shells scattered around the tide pools (non-blocking visual dressing)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.4;
    const shx = 152.0 + Math.cos(ang) * (1.85 + (i % 2) * 0.6);
    const shz = 30.2 + Math.sin(ang) * (1.65 + (i % 3) * 0.4);
    const shell = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 6), pal.shellPearl);
    shell.position.set(shx, ctx.getTerrainHeight(shx, shz) + 0.06, shz);
    shell.rotation.set(Math.PI / 2, ang, 0.2);
    ctx.scene.add(shell);
    propCount++;
  }

  manifest.sites.push({
    id: 'tide_flats',
    name: 'Sandy Tide Flats',
    x: cx,
    z: cz,
    propCount,
    colliderIds
  });
}

function buildFarmsteadAndCamps(ctx: BuilderContext, manifest: EcosystemBuildManifest): void {
  const pal = createCampMaterials();
  buildFarmstead(ctx, pal, manifest);
  buildGoblinCamp(ctx, pal, manifest);
  buildRuinedBarrow(ctx, pal, manifest);
  buildWolfDen(ctx, pal, manifest);
  buildRatWarren(ctx, pal, manifest);
  buildKingsRoadAmbush(ctx, pal, manifest);
  buildSmugglersCove(ctx, pal, manifest);
  buildTideFlats(ctx, pal, manifest);
}

/**
 * Build every Phase 2 ecosystem zone plus the Oakhaven rural farmstead,
 * inland enemy camps/dens, King's Road ambush, and Dawnport coast sites.
 * Safe to call once during world setup; SceneShell invokes it before the
 * final NavGrid bake.
 */
export function buildEcosystemClusters(ctx: EcosystemClusterContext): EcosystemBuildManifest {
  const builderCtx: BuilderContext = {
    ...ctx,
    barkMat: new THREE.MeshStandardMaterial({ color: '#6f523c', roughness: 0.92, metalness: 0 }),
    stoneMat: new THREE.MeshStandardMaterial({ color: '#8b8178', roughness: 0.94, metalness: 0.02 }),
    foliage: createTreeMaterials(ctx),
    ore: createOreMaterials()
  };
  applyTwilightShader(builderCtx.barkMat, { rimStrength: 0.38, shadowStrength: 0.42 });
  applyTwilightShader(builderCtx.stoneMat, { rimStrength: 0.38, shadowStrength: 0.42 });

  const manifest: EcosystemBuildManifest = {
    zones: [],
    oreVeins: [],
    trees: [],
    boulders: [],
    sites: [],
    farmerNpcId: null
  };

  for (const zone of ECOSYSTEM_ZONES) {
    const oreVeins = safeKeepOreVeins(zone);
    buildZone(builderCtx, zone, oreVeins, manifest);
    manifest.zones.push({
      id: zone.id,
      name: zone.name,
      region: zone.region,
      oreVeinCount: oreVeins.length,
      treeCount: zone.trees.length,
      boulderCount: zone.boulders.length
    });
  }

  buildFarmsteadAndCamps(builderCtx, manifest);

  return manifest;
}

/**
 * Re-bake the unified NavGrid after ecosystem colliders were registered.
 * NavGrid.bake() is idempotent, so this can safely be called again if the
 * world is rebuilt or props are added at runtime.
 */
export function rebakeNavigationGrid(navGrid: NavGrid): void {
  navGrid.bake();
}