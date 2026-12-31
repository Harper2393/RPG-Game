import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import type { TerrainEdgeBlender } from '../renderer/terrainEdges';
import {
  DAWNPORT_REGION_MIN_X,
  DAWNPORT_REGION_MAX_X,
  DAWNPORT_REGION_MIN_Z,
  DAWNPORT_REGION_MAX_Z,
  DAWNPORT_PIER_MIN_X,
  DAWNPORT_PIER_MAX_X,
  DAWNPORT_PIER_MIN_Z,
  DAWNPORT_PIER_MAX_Z,
  isInDawnportRegion
} from '../data/dawnportRegion';

export interface GrassKeepoutRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GrassKeepoutCircle {
  x: number;
  z: number;
  radius: number;
}

export type GrassKeepout = GrassKeepoutRect | GrassKeepoutCircle;

/**
 * Context handed to the Dawnport expansion builder by SceneShell.
 * Keeps the module independent of SceneShell internals: SceneShell stays lean,
 * all district geometry and collision registration lives here.
 */
export interface AmbientNpcSpec {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  robe: string;
  trim: string;
  district: 'market' | 'docks' | 'artisan' | 'keep';
  speed: number;
  radius: number;
  phase: number;
}

export interface DawnportExpansionContext {
  scene: THREE.Scene;
  worldCollision: WorldCollisionSystem;
  textures: ProceduralTextureLibrary;
  castShadowMesh: (mesh: THREE.Mesh, receive?: boolean) => THREE.Mesh;
  registerInteractive: (object: THREE.Object3D, interaction: SceneInteraction) => void;
  addGlowHalo: (pos: THREE.Vector3, colorHex: string, baseScale?: number, phase?: number) => void;
  addContactShadow: (x: number, z: number, scale: number) => THREE.Mesh | null;
  getTerrainHeight: (x: number, z: number) => number;
  materials: DawnportMaterials;
  /** Level town-terrace height (y) at Dawnport center. */
  townY: number;
  /** Shared edge-blending registry; SceneShell finalizes it after all districts. */
  terrainEdges: TerrainEdgeBlender;
  /**
   * Optional hook for Dawnport paving/grass keep-outs. SceneShell uses it to
   * ensure procedural grass never spawns on or within 0.4u of paved surfaces.
   */
  registerGrassKeepout?: (keepout: GrassKeepout) => void;
  /** Spawn an ambient NPC rig (SceneShell creates the ArticulatedNpcRig and tracks it). */
  spawnAmbientNpc: (spec: AmbientNpcSpec) => void;
}

export interface DawnportMaterials {
  stone: THREE.Material;
  darkStone: THREE.Material;
  timber: THREE.Material;
  plaster: THREE.Material;
  roof: THREE.Material;
  deckWood: THREE.MeshStandardMaterial;
  railWood: THREE.Material;
  darkMetal: THREE.Material;
  lanternGlow: THREE.Material;
}

/**
 * Expanded Dawnport land/water boundary (kept in sync with SceneShell terrain + water
 * shaders). The footprint has been doubled (2x) in both X and Z around the town center
 * (102, 6), producing a true Varrock/Twilight Princess-scale city:
 *   - land x ∈ [44, 160]   (width 116 = 2x the original 58)
 *   - land z ∈ [-64, 76]   (depth 140 = 2x the original 70)
 *   - harbor sea begins at x = 160.5, bounded by the world edge at x = 170.
 */
export const DAWNPORT_CENTER_X = 102.0;
export const DAWNPORT_CENTER_Z = 6.0;
export const DAWNPORT_LAND_MAX_X = 160.0;
export const DAWNPORT_WATER_MIN_X = 160.5;
export const DAWNPORT_TOWN_MIN_X = 44.0;
export const DAWNPORT_TOWN_MAX_Z = 76.0;
export const DAWNPORT_TOWN_MIN_Z = -64.0;
// Canonical region bounds (single source of truth, shared with MusicPlayer.ts so
// the area banner and harbor music cover the full 2x footprint incl. the pier deck).
export {
  DAWNPORT_REGION_MIN_X,
  DAWNPORT_REGION_MAX_X,
  DAWNPORT_REGION_MIN_Z,
  DAWNPORT_REGION_MAX_Z,
  DAWNPORT_PIER_MIN_X,
  DAWNPORT_PIER_MAX_X,
  DAWNPORT_PIER_MIN_Z,
  DAWNPORT_PIER_MAX_Z,
  isInDawnportRegion
};
// 2x footprint extents (half-widths from center) used by the street grid + placement.
export const DAWNPORT_HALF_X = 58.0;
export const DAWNPORT_HALF_Z = 70.0;

const PIER_DECK_Y = 0.24;
const WALL_HEIGHT = 4.2;
const WALL_THICKNESS = 1.2;

function addBuildingCol(
  worldCollision: WorldCollisionSystem,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  id: string
): void {
  worldCollision.addBox(x, z, halfW, halfD, 'building', 0, id);
}

function addPropCol(
  worldCollision: WorldCollisionSystem,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  id: string
): void {
  worldCollision.addBox(x, z, halfW, halfD, 'prop', 0, id);
}

function addWallCol(
  worldCollision: WorldCollisionSystem,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  id: string
): void {
  worldCollision.addBox(x, z, halfW, halfD, 'keep_wall', 0, id);
}

function addPillarCol(
  worldCollision: WorldCollisionSystem,
  x: number,
  z: number,
  id: string
): void {
  worldCollision.addBox(x, z, 0.9, 0.9, 'keep_wall', 0, id);
}

function streetMat(textures: ProceduralTextureLibrary): THREE.MeshStandardMaterial {
  const tex = textures.getRepeat('cobble', 4, 4);
  return new THREE.MeshStandardMaterial({
    color: '#a89f92',
    roughness: 0.9,
    metalness: 0.04,
    ...(tex.map ? { map: tex.map } : {}),
    ...(tex.bumpMap ? { bumpMap: tex.bumpMap, bumpScale: 0.04 } : {})
  });
}

function lanternPost(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  phase: number
): void {
  const { scene, castShadowMesh, materials, addGlowHalo, addContactShadow, townY } = ctx;
  const post = castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), materials.railWood)
  );
  post.position.set(x, townY + 1.3, z);
  const arm = castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), materials.railWood)
  );
  arm.position.set(x + 0.38, townY + 2.5, z);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), materials.lanternGlow);
  lamp.position.set(x + 0.66, townY + 2.34, z);
  scene.add(post, arm, lamp);
  addGlowHalo(new THREE.Vector3(x + 0.66, townY + 2.9, z), '#ffd984', 1.4, phase);
  addContactShadow(x, z, 0.3);
  ctx.worldCollision.addCircle(x, z, 0.3, 'prop', `dawnport_lantern_${x}_${z}`);
}

function marketStall(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  canopyColor: string,
  id: string
): void {
  const { scene, castShadowMesh, worldCollision, townY, addContactShadow } = ctx;
  const { timber, railWood } = ctx.materials;
  const grp = new THREE.Group();
  grp.position.set(x, townY, z);
  const counter = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.2), timber));
  counter.position.y = 0.5;
  for (const sx of [-1.25, 1.25]) {
    const post = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.6, 0.14), railWood));
    post.position.set(sx, 1.3, -0.55);
    grp.add(post);
  }
  const canopy = castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 1.7), new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.75 }))
  );
  canopy.position.y = 2.6;
  grp.add(counter, canopy);
  scene.add(grp);
  addContactShadow(x, z, 1.1);
  worldCollision.addBox(x, z, 1.5, 0.85, 'prop', 0, id);
}

function crateStack(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  count = 2,
  id?: string
): void {
  const { scene, castShadowMesh, worldCollision, townY, addContactShadow } = ctx;
  const { timber, darkMetal } = ctx.materials;
  const grp = new THREE.Group();
  grp.position.set(x, townY, z);
  let placed = 0;
  for (let dy = 0; dy < count && placed < 4; dy++) {
    for (let dx = 0; dx < 2 && placed < 4; dx++) {
      const crate = castShadowMesh(
        new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), timber)
      );
      crate.position.set((dx - 0.5) * 0.7, 0.31 + dy * 0.64, 0);
      grp.add(crate);
      placed++;
    }
  }
  const band = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.7), darkMetal));
  band.position.y = 0.31 + Math.min(count, 4) * 0.64;
  grp.add(band);
  scene.add(grp);
  addContactShadow(x, z, 0.8);
  if (id) {
    worldCollision.addBox(x, z, 0.7, 0.7, 'prop', 0, id);
  }
}

function barrel(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  id?: string
): void {
  const { scene, castShadowMesh, worldCollision, townY, addContactShadow } = ctx;
  const { timber, darkMetal } = ctx.materials;
  const grp = new THREE.Group();
  grp.position.set(x, townY, z);
  const cask = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.62, 10), timber));
  cask.position.y = 0.31;
  const hoops = castShadowMesh(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 8), darkMetal));
  hoops.rotation.x = Math.PI * 0.5;
  hoops.position.y = 0.31;
  grp.add(cask, hoops);
  scene.add(grp);
  addContactShadow(x, z, 0.4);
  if (id) {
    worldCollision.addBox(x, z, 0.42, 0.42, 'prop', 0, id);
  }
}

/**
 * Generic flush-roofed building. Walls seat the stone base on their bottom edge and
 * the roof seats flush on the top wall edge (no overhang gap, no floating roof).
 * Registers a proper WorldCollision box for the full footprint.
 */
function building(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  height: number,
  id: string,
  wallKey: 'plaster' | 'stone' | 'timber' | 'darkStone' = 'plaster',
  opts: { chimney?: boolean; doorFaceZ?: number } = {}
): void {
  const { scene, castShadowMesh, worldCollision, townY } = ctx;
  const mats = ctx.materials;
  const wallMat = mats[wallKey];
  const base = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.9, halfD * 2), mats.stone));
  base.position.y = 0.45;
  const walls = castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 - 0.5, height, halfD * 2 - 0.5), wallMat)
  );
  walls.position.y = 0.9 + height / 2;
  const roof = castShadowMesh(
    new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.35, 0.3, halfD * 2 + 0.35), mats.roof)
  );
  // Walls span [0.9, 0.9 + height]; seat roof flush on the top wall edge.
  roof.position.y = 1.05 + height;
  const door = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.16), mats.darkMetal));
  door.position.set(0, 1.825, (opts.doorFaceZ ?? halfD) - 0.02);
  const grp = new THREE.Group();
  grp.position.set(x, townY, z);
  grp.add(base, walls, roof, door);
  if (opts.chimney) {
    const ch = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.7, 0.7), mats.darkStone));
    ch.position.set(halfW * 0.55 - 0.25, 1.05 + height + 0.85, -halfD * 0.4);
    grp.add(ch);
  }
  scene.add(grp);
  addBuildingCol(worldCollision, x, z, halfW, halfD, id);
}

/**
 * Small terraced cottage — a compact `building` with a lower height and a warm
 * secondary wall tone, still flush-roofed and collision-registered.
 */
function cottage(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  id: string,
  wallKey: 'plaster' | 'stone' | 'timber' = 'plaster'
): void {
  building(ctx, x, z, 2.5, 2.0, 2.8, id, wallKey);
}

/**
 * Ambient NPCs strolling the expanded Dawnport districts. Each NPC has a home
 * position, a patrol radius, speed and phase so they wander in a small oval
 * around their post (constrained by WorldCollision). They are registered as
 * 'npc' interactables so the player can talk-to / examine them.
 */
const DAWNPORT_AMBIENT_NPCS: readonly AmbientNpcSpec[] = [
  // ---- Harbor Market townsfolk ----
  {
    id: 'dawnport_market_woman',
    name: 'Market Woman',
    title: 'Townsfolk',
    x: 102.0, z: 18.0,
    robe: '#7c2d12', trim: '#fbbf24',
    district: 'market',
    speed: 0.6, radius: 3.5, phase: 0.0
  },
  {
    id: 'dawnport_fishmonger',
    name: 'Fishmonger',
    title: 'Harbor Market',
    x: 86.0, z: 14.0,
    robe: '#0f4c5c', trim: '#7dd3fc',
    district: 'market',
    speed: 0.5, radius: 2.5, phase: 1.2
  },
  {
    id: 'dawnport_baker',
    name: 'Baker',
    title: 'Townsfolk',
    x: 88.0, z: -14.0,
    robe: '#92400e', trim: '#fde68a',
    district: 'market',
    speed: 0.55, radius: 2.0, phase: 2.4
  },
  // ---- Dockworkers ----
  {
    id: 'dawnport_dockworker_1',
    name: 'Dockworker',
    title: 'Harbor Dock',
    x: 158.0, z: 4.0,
    robe: '#374151', trim: '#9ca3af',
    district: 'docks',
    speed: 0.65, radius: 3.0, phase: 0.8
  },
  {
    id: 'dawnport_dockworker_2',
    name: 'Dockworker',
    title: 'Harbor Dock',
    x: 164.0, z: 9.0,
    robe: '#374151', trim: '#9ca3af',
    district: 'docks',
    speed: 0.6, radius: 2.5, phase: 2.0
  },
  // ---- City guards ----
  {
    id: 'dawnport_guard_market',
    name: 'City Guard',
    title: 'Dawnport Watch',
    x: 110.0, z: 8.0,
    robe: '#1d4ed8', trim: '#eab308',
    district: 'market',
    speed: 0.5, radius: 2.0, phase: 3.0
  },
  {
    id: 'dawnport_guard_docks',
    name: 'City Guard',
    title: 'Dawnport Watch',
    x: 152.0, z: 6.0,
    robe: '#1d4ed8', trim: '#eab308',
    district: 'docks',
    speed: 0.55, radius: 2.5, phase: 0.4
  },
  {
    id: 'dawnport_guard_keep',
    name: 'City Guard',
    title: 'Dawnport Watch',
    x: 102.0, z: -48.0,
    robe: '#1d4ed8', trim: '#eab308',
    district: 'keep',
    speed: 0.5, radius: 3.0, phase: 1.8
  }
];

/**
 * Spawn all ambient NPCs, register them as interactive 'npc' targets, and
 * register collision-free stand points (NPCs do not block movement).
 */
function spawnAmbientNpcs(ctx: DawnportExpansionContext): void {
  const { scene, registerInteractive, spawnAmbientNpc, townY } = ctx;
  for (const spec of DAWNPORT_AMBIENT_NPCS) {
    spawnAmbientNpc(spec);
    // NPC hit volume for targeting, but no movement-blocking collider.
    const hitVol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 1.8, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitVol.position.set(spec.x, townY + 0.9, spec.z);
    hitVol.userData.isHitVolume = true;
    scene.add(hitVol);
    registerInteractive(hitVol, { type: 'npc', id: spec.id, name: spec.name });
  }
}

/**
 * District-appropriate skilling spots on the expanded harbor piers and in the
 * market/artisan quarters. Each is registered with WorldCollision (so players
 * can stand beside it but not through it) and with registerInteractive so the
 * long-press "Choose Option" menu offers the skilling action.
 */
function addSkillingSpots(ctx: DawnportExpansionContext): void {
  const { scene, worldCollision, registerInteractive, castShadowMesh, addGlowHalo, townY } = ctx;
  const { darkStone, darkMetal } = ctx.materials;

  // ---- Fishing spots along the expanded east pier / quay ----
  const addFishingSpot = (x: number, z: number, nodeId: string, name: string): void => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 16),
      new THREE.MeshBasicMaterial({ color: '#7dd3fc', side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, townY + 0.06, z);
    scene.add(ring);
    worldCollision.addCircle(x, z, 0.5, 'prop', `dawnport_exp_fishing_${nodeId}`);
    registerInteractive(ring, { type: 'gathering', id: nodeId, name });
  };

  // Pier-edge fishing spots (seaward side of the east quay, x in [150, 169])
  addFishingSpot(154.0, 2.0, 'shrimp_spot', 'Quay Shrimp Shallows');
  addFishingSpot(164.0, 3.0, 'trout_spot', 'Pier Trout Run');
  addFishingSpot(166.0, 10.0, 'salmon_spot', 'Pier Salmon Weir');
  addFishingSpot(168.0, -2.0, 'lobster_spot', 'Pier Lobster Pots');

  // ---- Cooking range near the market tavern / bakery ----
  const cookingRange = new THREE.Group();
  cookingRange.position.set(86.0, townY, -8.0);
  const rangeBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.4), darkStone));
  rangeBase.position.y = 0.25;
  const rangeTop = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 1.6), darkMetal));
  rangeTop.position.y = 0.62;
  const rangeFlue = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.2, 0.3), darkMetal));
  rangeFlue.position.set(0.6, 1.22, 0);
  cookingRange.add(rangeBase, rangeTop, rangeFlue);
  scene.add(cookingRange);
  worldCollision.addBox(86.0, -8.0, 1.0, 0.8, 'prop', 0, 'dawnport_exp_cooking_range');
  registerInteractive(cookingRange, { type: 'cooking', id: 'cook_chicken', name: 'Market Cooking Range' });

  addGlowHalo(new THREE.Vector3(86.0, townY + 0.9, -8.0), '#fbbf24', 1.1, 0.0);
}

export function buildDawnportExpansion(ctx: DawnportExpansionContext): void {
  const {
    scene,
    worldCollision,
    castShadowMesh,
    registerInteractive,
    addGlowHalo,
    addContactShadow,
    townY,
    terrainEdges,
    materials: { stone, darkStone, timber, plaster, roof, deckWood, railWood, darkMetal }
  } = ctx;

  const dawnStreet = streetMat(ctx.textures);
  let avenueIndex = 0;

  // ------------------------------------------------------------------
  // Cobblestone avenues & district paving across the full 2x footprint.
  // Grand N–S/E–W avenues plus cross avenues tile the whole city and OVERLAP at
  // every intersection (with a tiny per-avenue Y stagger so coplanar tiles never
  // z-fight). The terrain under Dawnport is flattened to y=0 in SceneShell, so the
  // roads sit flush and no thin purple/pink seam shows between terrain and road tiles.
  // Every avenue is registered with the shared terrain-edge blender so its border
  // gets a feathered alpha skirt, a vertex-color splat, and instanced edge scatter.
  // ------------------------------------------------------------------
  const avenue = (w: number, d: number, x: number, z: number, yOff: number): THREE.Mesh => {
    const m = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), dawnStreet));
    m.position.set(x, townY - 0.025 + yOff, z);
    m.receiveShadow = true;
    // Rendered seamlessly by the multi-texture terrain splat shader in SceneShell
    // without hard rectangular slab overlays; keep patch registration for vertex colors & grass keepouts.
    terrainEdges.addPatch({
      id: `dawnport_avenue_${avenueIndex++}`,
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      y: m.position.y + 0.025,
      kind: 'cobble',
      overlayColor: dawnStreet.color,
      feather: 2.0
    });
    ctx.registerGrassKeepout?.({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5
    });
    return m;
  };
  // Grand N–S avenue (x=102) and Grand E–W avenue (z=6) span the full footprint.
  // Roads start at x=64, east of the Silverbrook River channel (x 46-63), so no
  // cobblestone is laid over water; the west gateway at x=44 remains a wilderness arch.
  avenue(12.0, 144.0, DAWNPORT_CENTER_X, 6.0, 0.0);          // Grand N–S
  avenue(96.0, 12.0, 112.0, 6.0, 0.002);                     // Grand E–W (x 64..160)
  avenue(96.0, 10.0, 112.0, -30.0, 0.004);                   // North Cross Avenue (z=-30)
  avenue(96.0, 10.0, 112.0, 42.0, 0.006);                    // South Cross Avenue (z=42)
  avenue(10.0, 144.0, 70.0, 6.0, 0.008);                     // West Avenue (x=70, east of the river)
  avenue(10.0, 144.0, 140.0, 6.0, 0.010);                    // East Avenue (x=140)
  // Market Square paving pad (south of the center plaza).
  avenue(26.0, 20.0, 102.0, 30.0, 0.012);

  // ------------------------------------------------------------------
  // A. Harbor Market Square (south of the fountain plaza)
  // ------------------------------------------------------------------
  marketStall(ctx, 89.0, 14.0, '#3a7ca5', 'dawnport_exp_stall_fishmonger'); // Fishmonger
  marketStall(ctx, 102.0, -12.0, '#8f7a44', 'dawnport_exp_stall_general'); // General goods
  marketStall(ctx, 112.0, -17.0, '#b58955', 'dawnport_exp_stall_produce'); // Produce

  crateStack(ctx, 106.0, -14.5, 3, 'dawnport_exp_crates_market_a');
  crateStack(ctx, 98.0, -14.5, 2, 'dawnport_exp_crates_market_b');
  barrel(ctx, 102.0, -18.5, 'dawnport_exp_barrel_market');

  // Market well beside the fountain (clear of fountain r2.5 and bank chest)
  const well = new THREE.Group();
  well.position.set(102.0, townY, 2.0);
  const wellBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), stone));
  wellBase.position.y = 0.25;
  const wellRim = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.18, 1.7), darkStone));
  wellRim.position.y = 0.58;
  const wellPostL = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), railWood));
  wellPostL.position.set(-0.6, 1.7, -0.6);
  const wellPostR = wellPostL.clone();
  wellPostR.position.set(0.6, 1.7, -0.6);
  const wellBeam = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.14), railWood));
  wellBeam.position.set(0, 2.9, -0.6);
  const wellRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 1.9), roof));
  // Posts+beam top at y = 2.97; seat roof flush: wallTopY + roofHeight/2 = 2.97 + 0.15
  wellRoof.position.y = 3.12;
  well.add(wellBase, wellRim, wellPostL, wellPostR, wellBeam, wellRoof);
  scene.add(well);
  addContactShadow(102.0, 2.0, 1.0);
  worldCollision.addCircle(102.0, 2.0, 0.5, 'prop', 'dawnport_exp_market_well');

  for (const [mx, mz, phase] of [
    [96.0, 10.0, 0.0],
    [108.0, 10.0, 1.0],
    [90.0, 4.0, 2.0],
    [114.0, 4.0, 3.0]
  ]) {
    lanternPost(ctx, mx, mz, phase);
  }

  // Market pavilion — covered market hall at the north edge of the market square
  const pavilion = new THREE.Group();
  pavilion.position.set(94.0, townY, 20.0);
  const pavilionBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.9, 9.0), stone));
  pavilionBase.position.y = 0.45;
  const pavilionWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.4, 8.4), plaster));
  pavilionWalls.position.y = 2.6;
  const pavilionRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.3, 9.2), roof));
  // Walls top at y = 2.6 + 3.4/2 = 4.3; seat roof flush: 4.3 + 0.3/2
  pavilionRoof.position.y = 4.45;
  const pavilionDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.16), darkMetal));
  pavilionDoor.position.set(0, 1.55, 4.2);
  pavilion.add(pavilionBase, pavilionWalls, pavilionRoof, pavilionDoor);
  scene.add(pavilion);
  addBuildingCol(worldCollision, 94.0, 20.0, 6.0, 4.5, 'dawnport_exp_market_pavilion');

  // Two additional market stalls (west produce stall and an artisan stall by the smithing quarter)
  marketStall(ctx, 80.0, 16.0, '#d97706', 'dawnport_exp_stall_market_west'); // West produce stall
  marketStall(ctx, 122.0, -4.0, '#7f3d3d', 'dawnport_exp_stall_artisan'); // Artisan wares stall (clear of the workshop)

  // ------------------------------------------------------------------
  // B. Shipyard & Docks — East waterfront pier (2x extension over the harbor sea).
  // Dry land quay apron at x[151,160], boardwalk pier x[160,169] over the sea,
  // seaward tip rail, pilings in the water, moored ships off the pier ends.
  // The east perimeter wall (x=160) has a gate gap admitting this waterfront.
  // ------------------------------------------------------------------
  const pierPlanks = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.22, 12.0), deckWood));
  pierPlanks.position.set(159.5, PIER_DECK_Y - 0.11, 6.0); // x[150,169]
  scene.add(pierPlanks);
  terrainEdges.addPatch({
    id: 'dawnport_pier_planks',
    minX: 150,
    maxX: 169,
    minZ: 0,
    maxZ: 12,
    y: PIER_DECK_Y,
    kind: 'wood',
    overlayColor: deckWood.color,
    feather: 2.0,
    skirtAtOverlayTop: true
  });
  ctx.registerGrassKeepout?.({ minX: 150, maxX: 169, minZ: 0, maxZ: 12 });

  // Support pilings: under the seaward span (x >= 160.5) and a couple under the apron.
  for (const px of [156.0, 162.0, 167.0]) {
    for (const pz of [1.35, 10.65]) {
      const piling = castShadowMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.8, 7), railWood)
      );
      piling.position.set(px, PIER_DECK_Y - 0.9, pz);
      scene.add(piling);
    }
  }

  const pierRail = (side: number) => {
    const rz = side < 0 ? 0.12 : 11.88;
    const rail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.12, 0.15), railWood));
    rail.position.set(159.5, PIER_DECK_Y + 0.82, rz);
    const midRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.08, 0.12), railWood));
    midRail.position.set(159.5, PIER_DECK_Y + 0.44, rz);
    scene.add(rail, midRail);
    for (let px = 150.25; px <= 168.75; px += 2.2) {
      const post = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.94, 0.15), railWood));
      post.position.set(px, PIER_DECK_Y + 0.42, rz);
      scene.add(post);
    }
    worldCollision.addBox(159.5, rz, 9.5, 0.18, 'dock_rail', 0, `dawnport_exp_pier_rail_${side < 0 ? 'n' : 's'}`);
  };
  pierRail(-1);
  pierRail(1);

  const tipRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 12.0), railWood));
  tipRail.position.set(169.88, PIER_DECK_Y + 0.82, 6.0);
  const tipMidRail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 12.0), railWood));
  tipMidRail.position.set(169.88, PIER_DECK_Y + 0.44, 6.0);
  scene.add(tipRail, tipMidRail);
  for (let pz = 0.2; pz <= 11.8; pz += 1.9) {
    const tPost = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.94, 0.15), railWood));
    tPost.position.set(169.88, PIER_DECK_Y + 0.42, pz);
    scene.add(tPost);
  }
  worldCollision.addBox(169.88, 6.0, 0.18, 6.0, 'dock_rail', 0, 'dawnport_exp_pier_tip_rail');

  worldCollision.addWalkableDeck({
    id: 'dawnport_east_quay',
    minX: 150.0,
    maxX: 169.0,
    minZ: 0.0,
    maxZ: 12.0,
    deckY: PIER_DECK_Y,
    entryZones: [{ minX: 146.0, maxX: 154.0, minZ: 0.5, maxZ: 11.5 }]
  });

  // Shipyard master's office on the land end of the waterfront (flush roof + collision)
  building(ctx, 154.0, -14.0, 3.4, 2.7, 3.4, 'dawnport_exp_shipyard_office', 'plaster', { chimney: true });

  // Moored merchant ships in the harbor gaps beyond the pier (seaward of the waterfront wall)
  const addMooredShip = (x: number, z: number, id: string) => {
    const hull = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.6, 12.0), deckWood));
    hull.position.set(x, -0.18 + 0.55, z);
    const mast = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 10.5, 8), timber));
    mast.position.set(x, 4.4, z);
    const sail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.2, 5.6), plaster));
    sail.position.set(x - 0.1, 4.9, z);
    scene.add(hull, mast, sail);
    worldCollision.addBox(x, z, 2.5, 6.2, 'prop', 0, id);
  };
  addMooredShip(166.0, -8.0, 'dawnport_exp_ship_a'); // north of the pier, in the harbor sea
  addMooredShip(166.0, 20.0, 'dawnport_exp_ship_b'); // south of the pier, in the harbor sea

  // Cargo on the quay apron
  crateStack(ctx, 156.0, 4.0, 2, 'dawnport_exp_crates_quay_a');
  crateStack(ctx, 158.0, 9.5, 2, 'dawnport_exp_crates_quay_b');
  barrel(ctx, 154.0, 10.5, 'dawnport_exp_barrel_quay_a');
  barrel(ctx, 158.0, 2.0, 'dawnport_exp_barrel_quay_b');

  // Quay lanterns & light along the waterfront
  for (const [qx, qz, phase] of [[152.0, 2.0, 4.0], [152.0, 10.0, 5.0], [158.0, 11.5, 6.0]]) {
    lanternPost(ctx, qx, qz, phase);
  }
  const quayLight = new THREE.PointLight('#f5bc62', 3.0, 14);
  quayLight.position.set(161.0, 1.5, 6.0);
  scene.add(quayLight);

  // ------------------------------------------------------------------
  // C. Craftsman/Smithing Quarter (around the existing furnace & anvil)
  // ------------------------------------------------------------------
  const supplyShed = new THREE.Group();
  supplyShed.position.set(101.0, townY, -12.5);
  const shedBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.9, 5.5), stone));
  shedBase.position.y = 0.45;
  const shedWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 5.2), timber));
  shedWalls.position.y = 2.6;
  const shedRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.3, 5.6), roof));
  // Walls top at y = 2.6 + 3.4/2 = 4.3; seat roof flush: 4.3 + 0.3/2
  shedRoof.position.y = 4.45;
  const shedDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.16), darkMetal));
  shedDoor.position.set(0, 1.55, 2.68);
  supplyShed.add(shedBase, shedWalls, shedRoof, shedDoor);
  scene.add(supplyShed);
  addBuildingCol(worldCollision, 101.0, -12.5, 3.8, 2.8, 'dawnport_exp_supply_shed');

  const foundry = new THREE.Group();
  foundry.position.set(116.0, townY, -5.2);
  const fBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 3.8), darkStone));
  fBase.position.y = 0.35;
  const fWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.4, 3.5), stone));
  fWalls.position.y = 2.1;
  const fRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 3.9), roof));
  // Walls top at y = 2.1 + 2.4/2 = 3.3; seat roof flush: 3.3 + 0.3/2
  fRoof.position.y = 3.45;
  const fChimney = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), darkStone));
  fChimney.position.set(0.6, 4.6, 0);
  foundry.add(fBase, fWalls, fRoof, fChimney);
  scene.add(foundry);
  addBuildingCol(worldCollision, 116.0, -5.2, 2.2, 2.0, 'dawnport_exp_foundry');

  const coalBunker = new THREE.Group();
  coalBunker.position.set(109.0, townY, -8.0);
  const bunker = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.4), darkStone));
  bunker.position.y = 0.6;
  const coalTop = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 1.5), new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 1 })));
  coalTop.position.y = 1.26;
  coalBunker.add(bunker, coalTop);
  scene.add(coalBunker);
  addContactShadow(109.0, -8.0, 1.0);
  addPropCol(worldCollision, 109.0, -8.0, 0.9, 0.7, 'dawnport_exp_coal_bunker');

  crateStack(ctx, 107.0, -7.0, 2, 'dawnport_exp_crates_smithing_a');
  crateStack(ctx, 112.5, -3.0, 2, 'dawnport_exp_crates_smithing_b');

  const trough = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.65), railWood));
  trough.position.set(110.5, townY + 0.1, -2.8);
  scene.add(trough);
  addContactShadow(110.5, -2.8, 0.8);

  // Bakery — warm workshop beside the furnace (west side, clear of the furnace/anvil)
  const bakery = new THREE.Group();
  bakery.position.set(96.0, townY, -3.0);
  const bakeryBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.9, 4.2), stone));
  bakeryBase.position.y = 0.45;
  const bakeryWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 3.9), plaster));
  bakeryWalls.position.y = 2.4;
  const bakeryRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.3, 4.4), roof));
  // Walls top at y = 2.4 + 3.0/2 = 3.9; seat roof flush: 3.9 + 0.3/2
  bakeryRoof.position.y = 4.05;
  const bakeryChimney = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), darkStone));
  bakeryChimney.position.set(1.0, 3.9, 0);
  const bakeryDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.16), darkMetal));
  bakeryDoor.position.set(0, 1.55, 2.1);
  bakery.add(bakeryBase, bakeryWalls, bakeryRoof, bakeryChimney, bakeryDoor);
  scene.add(bakery);
  addBuildingCol(worldCollision, 96.0, -3.0, 2.75, 2.1, 'dawnport_exp_bakery');

  // Artisan workshop — leather/wood working by the east wall
  const workshop = new THREE.Group();
  workshop.position.set(124.0, townY, -8.0);
  const workshopBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 4.8), darkStone));
  workshopBase.position.y = 0.45;
  const workshopWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.8, 4.4), stone));
  workshopWalls.position.y = 2.3;
  const workshopRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 5.0), roof));
  // Walls top at y = 2.3 + 2.8/2 = 3.7; seat roof flush: 3.7 + 0.3/2
  workshopRoof.position.y = 3.85;
  const workshopDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.16), darkMetal));
  workshopDoor.position.set(0, 1.55, 2.2);
  workshop.add(workshopBase, workshopWalls, workshopRoof, workshopDoor);
  scene.add(workshop);
  addBuildingCol(worldCollision, 124.0, -8.0, 3.2, 2.4, 'dawnport_exp_workshop');

  // Artisan Quarter smelt furnace (expanded smithing station) — registers a
  // WorldCollision block so players stand beside it but cannot walk through,
  // and a long-press "Choose Option" smithing action.
  const artFurnace = new THREE.Group();
  artFurnace.position.set(132.0, townY, -2.0);
  const artFurnaceBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.6), darkStone));
  artFurnaceBase.position.y = 0.45;
  const artFurnaceBody = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.0, 1.4), stone));
  artFurnaceBody.position.y = 1.95;
  const artFurnaceChimney = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.5), darkStone));
  artFurnaceChimney.position.set(0.55, 3.4, 0);
  const artFurnaceDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.16), darkMetal));
  artFurnaceDoor.position.set(0, 1.4, 0.72);
  artFurnace.add(artFurnaceBase, artFurnaceBody, artFurnaceChimney, artFurnaceDoor);
  scene.add(artFurnace);
  addPropCol(worldCollision, 132.0, -2.0, 1.15, 1.0, 'dawnport_exp_artisan_furnace');
  registerInteractive(artFurnace, { type: 'smithing', id: 'smelt_bronze_bar', name: 'Artisan Quarter Furnace' });
  addGlowHalo(new THREE.Vector3(132.0, townY + 2.2, -2.0), '#fb923c', 1.3, 0.5);

  // Artisan Quarter anvil (expanded smithing station) — collision block +
  // long-press "Choose Option" smithing action for forging.
  const artAnvil = new THREE.Group();
  artAnvil.position.set(130.0, townY, 1.0);
  const anvilBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), darkMetal));
  anvilBase.position.y = 0.25;
  const anvilBody = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.7), darkMetal));
  anvilBody.position.y = 0.85;
  const anvilTop = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.8), darkMetal));
  anvilTop.position.y = 1.15;
  const anvilHorn = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.7), darkMetal));
  anvilHorn.position.set(-0.85, 1.1, 0);
  artAnvil.add(anvilBase, anvilBody, anvilTop, anvilHorn);
  scene.add(artAnvil);
  addPropCol(worldCollision, 130.0, 1.0, 1.0, 0.6, 'dawnport_exp_artisan_anvil');
  registerInteractive(artAnvil, { type: 'smithing', id: 'forge_bronze_dagger', name: 'Artisan Quarter Anvil' });
  addGlowHalo(new THREE.Vector3(130.0, townY + 1.4, 1.0), '#e0f2fe', 0.9, 1.2);

  // ------------------------------------------------------------------
  // D. Upper Town Terrace (north district: archways, lanterns, fountain, tall buildings)
  // ------------------------------------------------------------------
  // North gate archway in the perimeter wall (z = -28)
  const gateLintel = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.9, 0.8), darkStone));
  gateLintel.position.set(102.0, townY + 4.6, -28.0);
  scene.add(gateLintel);
  addPillarCol(worldCollision, 98.6, -28.0, 'dawnport_exp_north_gate_pillar_w');
  addPillarCol(worldCollision, 103.4, -28.0, 'dawnport_exp_north_gate_pillar_e');

  // Market-square -> terrace archway (z = -15)
  const terraceArchLintel = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.9, 0.8), darkStone));
  terraceArchLintel.position.set(102.0, townY + 4.6, -15.0);
  scene.add(terraceArchLintel);
  addPillarCol(worldCollision, 100.5, -15.0, 'dawnport_exp_terrace_arch_pillar_w');
  addPillarCol(worldCollision, 103.5, -15.0, 'dawnport_exp_terrace_arch_pillar_e');

  const terraceHouse = (
    x: number,
    z: number,
    halfW: number,
    halfD: number,
    id: string,
    upperColor = '#ece0c9'
  ): void => {
    const grp = new THREE.Group();
    grp.position.set(x, townY, z);
    const base = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.78, 0.9, halfD * 1.78), stone));
    base.position.y = 0.45;
    const upper = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.5, 3.4, halfD * 1.5), new THREE.MeshStandardMaterial({ color: upperColor, roughness: 0.86 })));
    upper.position.y = 2.6;
    const roofMesh = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.9, 0.3, halfD * 1.9), roof));
    // Upper walls top at y = 2.6 + 3.4/2 = 4.3; seat roof flush: 4.3 + 0.3/2
    roofMesh.position.y = 4.45;
    const beamL = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.3, 0.22), railWood));
    beamL.position.set(-halfW * 0.62 + 0.15, 2.6, 0);
    const beamR = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.3, 0.22), railWood));
    beamR.position.set(halfW * 0.62 - 0.15, 2.6, 0);
    const door = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.85, 0.16), darkMetal));
    door.position.set(0, 1.55, halfD * 0.9);
    grp.add(base, upper, roofMesh, beamL, beamR, door);
    scene.add(grp);
    addBuildingCol(worldCollision, x, z, halfW, halfD, id);
    // Terrace roofs overhang the collision box by ~1.9x; keep grass off the
    // full visual footprint, not just the collider.
    ctx.registerGrassKeepout?.({
      minX: x - halfW * 1.95,
      maxX: x + halfW * 1.95,
      minZ: z - halfD * 1.95,
      maxZ: z + halfD * 1.95
    });
  };

  terraceHouse(87.0, -23.0, 3.3, 3.8, 'dawnport_exp_terrace_house_1');
  terraceHouse(105.0, -22.0, 3.3, 3.8, 'dawnport_exp_terrace_house_2');
  terraceHouse(95.0, -20.5, 2.5, 2.7, 'dawnport_exp_terrace_house_3', '#d8c9b4');

  // Terrace fountain
  const fountain = new THREE.Group();
  fountain.position.set(102.0, townY, -16.5);
  const fountainBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), stone));
  fountainBase.position.y = 0.25;
  const fountainSpire = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 1.6, 8), darkStone));
  fountainSpire.position.set(0, 1.45, 0);
  fountain.add(fountainBase, fountainSpire);
  scene.add(fountain);
  worldCollision.addCircle(102.0, -16.5, 1.0, 'prop', 'dawnport_exp_terrace_fountain');

  for (const [tx, tz, phase] of [[83.0, -21.0, 7.0], [115.0, -21.0, 8.0], [96.0, -17.5, 9.0]]) {
    lanternPost(ctx, tx, tz, phase);
  }

  // ------------------------------------------------------------------
  // E. Perimeter stone walls & gates (2x footprint: N z=-64, S z=76, E x=160;
  //    W x=44 open to wilderness via a grand archway)
  // ------------------------------------------------------------------
  const wallMesh = (x: number, z: number, halfW: number, halfD: number): THREE.Mesh => {
    const wall = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, WALL_HEIGHT, halfD * 2), darkStone));
    wall.position.set(x, townY + WALL_HEIGHT * 0.5, z);
    return wall;
  };
  const merlon = (x: number, z: number): void => {
    const m = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.2), stone));
    m.position.set(x, townY + WALL_HEIGHT + 0.45, z);
    scene.add(m);
  };
  const cornerTower = (x: number, z: number, id: string): void => {
    const twr = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 7.0, 12), stone));
    twr.position.set(x, townY + 3.5, z);
    const cap = castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.6, 12), roof));
    // Tower top at y = 3.5 + 7.0/2 = 7.0; seat cone flush: 7.0 + 1.6/2
    cap.position.set(x, townY + 7.8, z);
    scene.add(twr, cap);
    worldCollision.addBox(x, z, 1.6, 1.6, 'keep_wall', 0, id);
  };

  // North wall z = -64 (gate opening x in [98, 106])
  scene.add(wallMesh(71.0, -64.0, 27.0, WALL_THICKNESS), wallMesh(133.0, -64.0, 27.0, WALL_THICKNESS));
  addWallCol(worldCollision, 71.0, -64.0, 27.0, WALL_THICKNESS, 'dawnport_exp_north_wall_w');
  addWallCol(worldCollision, 133.0, -64.0, 27.0, WALL_THICKNESS, 'dawnport_exp_north_wall_e');
  addPillarCol(worldCollision, 98.6, -64.0, 'dawnport_exp_north_wall_pillar_w');
  addPillarCol(worldCollision, 105.4, -64.0, 'dawnport_exp_north_wall_pillar_e');
  for (const mx of [50, 56, 62, 68, 76, 82, 88, 112, 118, 124, 130, 136, 142, 148, 154]) merlon(mx, -64.0);
  cornerTower(44.0, -64.0, 'dawnport_exp_tower_nw');
  cornerTower(160.0, -64.0, 'dawnport_exp_tower_ne');

  // South wall z = 76 (gate opening x in [98, 106])
  scene.add(wallMesh(71.0, 76.0, 27.0, WALL_THICKNESS), wallMesh(133.0, 76.0, 27.0, WALL_THICKNESS));
  addWallCol(worldCollision, 71.0, 76.0, 27.0, WALL_THICKNESS, 'dawnport_exp_south_wall_w');
  addWallCol(worldCollision, 133.0, 76.0, 27.0, WALL_THICKNESS, 'dawnport_exp_south_wall_e');
  addPillarCol(worldCollision, 98.6, 76.0, 'dawnport_exp_south_wall_pillar_w');
  addPillarCol(worldCollision, 105.4, 76.0, 'dawnport_exp_south_wall_pillar_e');
  for (const mx of [50, 56, 62, 68, 76, 82, 88, 112, 118, 124, 130, 136, 142, 148, 154]) merlon(mx, 76.0);
  cornerTower(44.0, 76.0, 'dawnport_exp_tower_sw');
  cornerTower(160.0, 76.0, 'dawnport_exp_tower_se');

  // East wall x = 160 (gate gap z in [-4, 16] for the waterfront pier)
  scene.add(wallMesh(160.0, -34.0, WALL_THICKNESS, 30.0), wallMesh(160.0, 46.0, WALL_THICKNESS, 30.0));
  addWallCol(worldCollision, 160.0, -34.0, WALL_THICKNESS, 30.0, 'dawnport_exp_east_wall_n');
  addWallCol(worldCollision, 160.0, 46.0, WALL_THICKNESS, 30.0, 'dawnport_exp_east_wall_s');
  addPillarCol(worldCollision, 160.0, -4.0, 'dawnport_exp_east_gate_pillar_n');
  addPillarCol(worldCollision, 160.0, 16.0, 'dawnport_exp_east_gate_pillar_s');
  for (const mz of [-56, -40, -20, 24, 40, 56, 68]) merlon(160.0, mz);

  // West gateway archway at x = 44 (open to wilderness; decorative entrance, no wall)
  for (const sz of [-1, 1]) {
    const pillar = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 1.6), stone));
    pillar.position.set(44.0, townY + 2.6, 6.0 + sz * 6.0);
    const cap = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 2.0), darkStone));
    cap.position.set(44.0, townY + 5.4, 6.0 + sz * 6.0);
    scene.add(pillar, cap);
    addPillarCol(worldCollision, 44.0, 6.0 + sz * 6.0, `dawnport_exp_west_arch_${sz < 0 ? 'n' : 's'}`);
  }
  const westArchBeam = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 12.8), timber));
  westArchBeam.position.set(44.0, townY + 5.05, 6.0);
  scene.add(westArchBeam);

  // Wall lanterns along the north & south ramparts
  for (const wx of [52, 66, 92, 118, 132, 146]) {
    lanternPost(ctx, wx, -65.6, 10.0 + wx * 0.1);
    lanternPost(ctx, wx, 77.6, 11.0 + wx * 0.1);
  }

  // ------------------------------------------------------------------
  // F. Residential Ward — row cottages along the upper terrace & wide avenues
  // ------------------------------------------------------------------
  const residentialRoad = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(72.0, 0.05, 9.0), dawnStreet));
  residentialRoad.position.set(102.0, townY - 0.02, -12.0);
  residentialRoad.receiveShadow = true;
  // Rendered seamlessly by the terrain splat shader; keep patch & keepout registration.
  terrainEdges.addPatch({
    id: 'dawnport_residential_road',
    minX: 66,
    maxX: 138,
    minZ: -16.5,
    maxZ: -7.5,
    y: townY + 0.005,
    kind: 'cobble',
    overlayColor: dawnStreet.color,
    feather: 2.0
  });
  ctx.registerGrassKeepout?.({ minX: 66, maxX: 138, minZ: -16.5, maxZ: -7.5 });

  // Cottages ring the residential ward and fill the expanded footprint
  // (x 44..160, z -64..76), spaced along the avenues and clear of walls/props.
  for (const [cx, cz, id] of [
    [84.0, -14.0, 'dawnport_exp_cottage_1'],
    [116.0, -14.0, 'dawnport_exp_cottage_2'],
    [84.0, -9.0, 'dawnport_exp_cottage_3'],
    [120.0, -9.0, 'dawnport_exp_cottage_4'],
    [92.0, -12.0, 'dawnport_exp_cottage_5'],
    [112.0, -11.0, 'dawnport_exp_cottage_6'],
    // Expanded-ring cottages (west/east approaches, north & south rows)
    [78.0, 20.0, 'dawnport_exp_cottage_7'],
    [150.0, 20.0, 'dawnport_exp_cottage_8'],
    [78.0, -40.0, 'dawnport_exp_cottage_9'],
    [150.0, -40.0, 'dawnport_exp_cottage_10'],
    [88.0, 54.0, 'dawnport_exp_cottage_11'],
    [112.0, 56.0, 'dawnport_exp_cottage_12'],
    [118.0, 54.0, 'dawnport_exp_cottage_13']
  ] as Array<[number, number, string]>) {
    cottage(ctx, cx, cz, id);
  }

  // ------------------------------------------------------------------
  // G. Keep/Gatehouse — the north gate keep, flanking the new perimeter gate passage (z = -64).
  // The gatehouse sits just inside the rampart; the round towers anchor the wall ends of the gate.
  // ------------------------------------------------------------------
  const gatehouse = new THREE.Group();
  gatehouse.position.set(102.0, townY, -56.0);
  const ghBase = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.9, 7.0), stone));
  ghBase.position.y = 0.45;
  const ghWalls = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(12.0, 4.2, 6.4), plaster));
  ghWalls.position.y = 2.55;
  const ghRoof = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.3, 7.2), roof));
  // Walls top at y = 0.9 + 4.2 = 5.1; seat roof flush: 5.1 + 0.3/2
  ghRoof.position.y = 5.25;
  const ghDoor = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.16), darkMetal));
  ghDoor.position.set(0, 1.6, 3.2);
  gatehouse.add(ghBase, ghWalls, ghRoof, ghDoor);
  scene.add(gatehouse);
  // Gatehouse sits south of the gate passage (z in [-30,-26]) and north of the terrace fountain,
  // leaving the gate crossing open.
  addBuildingCol(worldCollision, 102.0, -56.0, 6.5, 3.5, 'dawnport_exp_keep_gatehouse');

  const keepTower = (x: number, id: string): void => {
    const twr = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 6.0, 12), stone));
    twr.position.set(x, townY + 3.0, -64.0);
    const cap = castShadowMesh(new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.4, 12), roof));
    // Tower top at y = 3.0 + 6.0/2 = 6.0; seat cone flush: 6.0 + 1.4/2
    cap.position.set(x, townY + 6.7, -64.0);
    scene.add(twr, cap);
    worldCollision.addBox(x, -64.0, 1.6, 1.6, 'keep_wall', 0, id);
  };
  keepTower(96.0, 'dawnport_exp_keep_tower_w');  // west of the gate passage (x = 102)
  keepTower(108.0, 'dawnport_exp_keep_tower_e'); // east of the gate passage (x = 102)

  // ------------------------------------------------------------------
  // Phase 2 — Ambient NPCs & skilling spots across the expanded districts.
  // ------------------------------------------------------------------
  spawnAmbientNpcs(ctx);
  addSkillingSpots(ctx);
}
