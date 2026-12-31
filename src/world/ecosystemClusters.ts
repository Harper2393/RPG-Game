import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import { applyTwilightShader } from '../renderer/TwilightShader';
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
      // Regular mixed tree cluster (oak/willow/pine) plus a nearby Oak grove
      // along the keep's north-west and east edges. Positions keep clear of
      // the training-yard livestock and the north-gate approach.
      { kind: 'oak', x: -9, z: -11, name: 'Starter Oak' },
      { kind: 'willow', x: -6, z: -8, name: 'Starter Willow' },
      { kind: 'pine', x: -14, z: -7, scale: 1.0, gathering: false, name: 'Starter Pine' },
      { kind: 'oak', x: 9, z: -1, scale: 0.95, name: 'Starter Grove Oak' },
      { kind: 'willow', x: 6, z: 7, name: 'Starter Riparian Willow' },
      { kind: 'oak', x: 8, z: 11, name: 'Starter Canopy Oak' },
      // Nearby Oak grove along the keep's north-west and east edges.
      { kind: 'oak', x: 19, z: -9, scale: 1.05, name: 'Oak Grove Elder' },
      { kind: 'oak', x: 19, z: -6, name: 'Oak Grove Canopy' },
      { kind: 'oak', x: -12, z: -10, scale: 0.95, name: 'Oak Grove Branch' },
      { kind: 'oak', x: -6, z: -12, scale: 0.95, name: 'Oak Grove Path' }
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
      { kind: 'maple', x: 32, z: 1, name: 'King\'s Road Crossing Maple' },
      { kind: 'maple', x: 34, z: 14, name: 'Dawnport Approach Maple' },
      { kind: 'maple', x: 40, z: -20, scale: 1.05, name: 'North Road Maple' },
      { kind: 'maple', x: 42, z: 18, name: 'Dawnport Gate Maple' },
      { kind: 'maple', x: 46, z: 26, name: 'Harbor Approach Maple' }
    ],
    boulders: []
  }
];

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

/**
 * Known bridge / dock / path footprints (from SceneShell) with a 2.5-unit
 * keep-out buffer so no tree ever spawns on or beside a crossing, dock
 * entrance, or cobblestone/dirt path approach.
 */
const BRIDGE_DOCK_PATH_KEEPOUTS: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [
  // Silverbrook main bridge x[48,60] z[-6.2,-1.8] + 2.5 buffer
  { minX: 45.5, maxX: 62.5, minZ: -8.7, maxZ: 0.7 },
  // Silverbrook south footbridge x[49,61] z[14,17.6] + 2.5 buffer
  { minX: 46.5, maxX: 63.5, minZ: 11.5, maxZ: 20.1 },
  // Dawnport east dock x[150,169] z[0,12] + 2.5 buffer
  { minX: 147.5, maxX: 171.5, minZ: -2.5, maxZ: 14.5 }
];

function isTooCloseToBridgeDockOrPath(x: number, z: number): boolean {
  return BRIDGE_DOCK_PATH_KEEPOUTS.some(
    (k) => x >= k.minX && x <= k.maxX && z >= k.minZ && z <= k.maxZ
  );
}

function buildZone(
  ctx: BuilderContext,
  zone: EcosystemZoneSpec,
  oreVeins: readonly OreVeinPlacement[],
  manifest: EcosystemBuildManifest
): void {
  oreVeins.forEach((placement, index) => {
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
    // 2.5-unit keep-out: never place trees on/beside bridges, docks, or paths.
    if (isTooCloseToBridgeDockOrPath(placement.x, placement.z)) return;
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

/**
 * Build every Phase 2 ecosystem zone. Safe to call once during world setup;
 * SceneShell invokes it before the final NavGrid bake.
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
    boulders: []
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