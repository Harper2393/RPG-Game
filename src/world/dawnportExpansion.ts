import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import type { TerrainEdgeBlender } from '../renderer/terrainEdges';
import {
  createIronBandedBarrel,
  createIronBandedCrateStack,
  createMedievalStreetlamp,
  createSculptedFountain
} from './fantasyAssets';
import {
  createArchedGateway,
  createBlacksmithForge,
  createCastleTower,
  createCurtainWallSegment,
  createMarketStall,
  createTimberFramedBuilding,
  type MarketStallDisplayKind
} from './fantasyArchitecture';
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
  const { scene, materials, addGlowHalo, addContactShadow, townY } = ctx;
  const { group, lanternOffset } = createMedievalStreetlamp({
    ironMat: materials.darkMetal,
    woodMat: materials.railWood,
    glowMat: materials.lanternGlow,
    lightColor: '#ffd984',
    height: 2.55,
    armReach: 0.54
  });
  group.position.set(x, townY, z);
  scene.add(group);
  addGlowHalo(
    new THREE.Vector3(x + lanternOffset.x, townY + lanternOffset.y, z + lanternOffset.z),
    '#ffd984',
    1.55,
    phase
  );
  addContactShadow(x, z, 0.3);
  ctx.worldCollision.addCircle(x, z, 0.3, 'prop', `dawnport_lantern_${x}_${z}`);
}

function marketStall(
  ctx: DawnportExpansionContext,
  x: number,
  z: number,
  canopyColor: string,
  id: string,
  displayKind: MarketStallDisplayKind
): void {
  const { scene, worldCollision, townY, addContactShadow } = ctx;
  const { timber, railWood, darkMetal, lanternGlow } = ctx.materials;
  const grp = createMarketStall({
    width: 2.6,
    depth: 1.4,
    height: 2.35,
    canopyColor,
    stripeColor: '#d8cbb0',
    woodMat: timber,
    darkWoodMat: railWood,
    ironMat: darkMetal,
    glowMat: lanternGlow,
    hasDisplayCrates: true,
    hasSideDrape: true,
    hasLanternHook: true,
    displayKind
  });
  grp.position.set(x, townY, z);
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
  const { scene, worldCollision, townY, addContactShadow } = ctx;
  const { timber, darkMetal } = ctx.materials;
  const grp = createIronBandedCrateStack(timber, darkMetal, count);
  grp.position.set(x, townY, z);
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
  const { scene, worldCollision, townY, addContactShadow } = ctx;
  const { timber, darkMetal } = ctx.materials;
  const grp = createIronBandedBarrel({ woodMat: timber, ironMat: darkMetal, scale: 1.0 });
  grp.position.set(x, townY, z);
  scene.add(grp);
  addContactShadow(x, z, 0.4);
  if (id) {
    worldCollision.addBox(x, z, 0.42, 0.42, 'prop', 0, id);
  }
}

/**
 * Sculpted Tudor half-timbered / dressed-stone building with battered plinth,
 * overhanging eaves, mullioned lit windows, and arched timber doorway.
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
  const { scene, worldCollision, townY } = ctx;
  const mats = ctx.materials;
  const isStone = wallKey === 'stone' || wallKey === 'darkStone';
  const isTimber = wallKey === 'timber';
  const grp = createTimberFramedBuilding({
    width: halfW * 2,
    depth: halfD * 2,
    height: height + 0.9,
    stories: height >= 3.2 ? 2 : 1,
    roofStyle: halfW >= 3.2 ? 'hipped' : 'gable',
    doorSide: (opts.doorFaceZ ?? halfD) < 0 ? 'back' : 'front',
    hasChimney: Boolean(opts.chimney),
    hasAwning: halfW >= 2.8,
    hasWindows: true,
    hasJetty: height >= 3.2 && !isStone,
    wallStyle: isStone ? 'dressed_stone' : 'timber_plaster',
    stoneMat: mats.stone,
    darkStoneMat: mats.darkStone,
    plasterMat: mats.plaster,
    timberMat: mats.timber,
    darkTimberMat: mats.railWood,
    roofMat: mats.roof,
    ironMat: mats.darkMetal,
    windowGlowMat: mats.lanternGlow,
    ...(isTimber ? { plasterTint: '#a68b6c' } : {})
  });
  grp.position.set(x, townY, z);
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

/**
 * Charter dock / carriage stand interactables at Dawnport Harbor.
 *
 * These are registered as 'inspect' interactables so they are targetable in the
 * world and show a hint when examined. The actual booking happens through the
 * Spellbook tab's Charter Travel section (HudController), which calls
 * attemptCharterTravel on travelNetwork.ts. Registering them here keeps the dock
 * points discoverable in-world without adding a new SceneInteraction type or
 * touching SceneShell/worldInteraction.
 */
function addCharterDocks(ctx: DawnportExpansionContext): void {
  const { scene, registerInteractive, addGlowHalo, townY, materials: { darkMetal } } = ctx;

  const addDock = (x: number, z: number, id: string, name: string, examine: string): void => {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 2.2, 10),
      darkMetal
    );
    post.position.set(x, townY + 1.1, z);
    post.castShadow = true;
    post.receiveShadow = true;
    scene.add(post);
    addGlowHalo(new THREE.Vector3(x, townY + 2.4, z), '#fde047', 0.9, 0.0);
    registerInteractive(post, { type: 'inspect', id, name, examine });
  };

  // Dawnport Harbor charter ship dock — passage to Oakhaven Keep (50 gp).
  addDock(DAWNPORT_CENTER_X, DAWNPORT_CENTER_Z, 'dawnport_charter_dock', 'Dawnport Charter Dock',
    'Dawnport Charter Dock — the Dawnport Charter Ship sails to Oakhaven Keep (50 gp). Book passage in the Spellbook tab.');

  // Dawnport carriage stand — passage to the King\'s Road Crossroads (40 gp) and beyond.
  addDock(DAWNPORT_CENTER_X - 5, DAWNPORT_CENTER_Z, 'dawnport_carriage_stand', "King's Road Carriage Stand",
    "King's Road Carriage Stand — the carriage runs to the Crossroads (40 gp) and on to Dawnport Harbor. Book passage in the Spellbook tab.");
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
    materials: { stone, darkStone, timber, plaster, roof, deckWood, railWood, darkMetal, lanternGlow }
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
  marketStall(ctx, 89.0, 11.2, '#3a7ca5', 'dawnport_exp_stall_fishmonger', 'fishmonger'); // Fishmonger (clear of pavilion awning)
  marketStall(ctx, 102.0, -12.0, '#8f7a44', 'dawnport_exp_stall_general', 'general'); // General goods
  marketStall(ctx, 112.0, -17.0, '#b58955', 'dawnport_exp_stall_produce', 'produce'); // Produce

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

  // Market pavilion — sculpted Tudor covered market hall at the north edge of the market square
  const pavilion = createTimberFramedBuilding({
    width: 12.0,
    depth: 9.0,
    height: 4.3,
    stories: 2,
    roofStyle: 'hipped',
    doorSide: 'front',
    hasAwning: true,
    hasChimney: true,
    hasWindows: true,
    hasJetty: true,
    wallStyle: 'timber_plaster',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow
  });
  pavilion.position.set(94.0, townY, 20.0);
  scene.add(pavilion);
  addBuildingCol(worldCollision, 94.0, 20.0, 6.0, 4.5, 'dawnport_exp_market_pavilion');

  // Two additional market stalls (west produce stall and an artisan stall by the smithing quarter)
  marketStall(ctx, 80.0, 16.0, '#d97706', 'dawnport_exp_stall_market_west', 'produce'); // West produce stall
  marketStall(ctx, 122.0, -4.0, '#7f3d3d', 'dawnport_exp_stall_artisan', 'artisan'); // Artisan wares stall (clear of the workshop)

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
  const supplyShed = createTimberFramedBuilding({
    width: 7.5,
    depth: 5.5,
    height: 4.3,
    stories: 2,
    roofStyle: 'gable',
    doorSide: 'front',
    hasAwning: true,
    hasWindows: true,
    hasJetty: true,
    wallStyle: 'timber_plaster',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow,
    plasterTint: '#a68b6c'
  });
  supplyShed.position.set(101.0, townY, -12.5);
  scene.add(supplyShed);
  addBuildingCol(worldCollision, 101.0, -12.5, 3.8, 2.8, 'dawnport_exp_supply_shed');

  const foundry = createTimberFramedBuilding({
    width: 4.2,
    depth: 3.8,
    height: 3.3,
    stories: 1,
    roofStyle: 'gable',
    doorSide: 'front',
    hasChimney: true,
    hasWindows: true,
    wallStyle: 'dressed_stone',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow
  });
  foundry.position.set(116.0, townY, -5.2);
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

  // Bakery — sculpted Tudor workshop beside the furnace (west side, clear of the furnace/anvil)
  const bakery = createTimberFramedBuilding({
    width: 5.5,
    depth: 4.2,
    height: 3.9,
    stories: 2,
    roofStyle: 'gable',
    doorSide: 'front',
    hasChimney: true,
    hasAwning: true,
    hasWindows: true,
    hasJetty: true,
    wallStyle: 'timber_plaster',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow
  });
  bakery.position.set(96.0, townY, -3.0);
  scene.add(bakery);
  addBuildingCol(worldCollision, 96.0, -3.0, 2.75, 2.1, 'dawnport_exp_bakery');

  // Artisan workshop — sculpted dressed-stone leather/wood workshop by the east wall
  const workshop = createTimberFramedBuilding({
    width: 6.4,
    depth: 4.8,
    height: 3.7,
    stories: 2,
    roofStyle: 'hipped',
    doorSide: 'front',
    hasAwning: true,
    hasWindows: true,
    wallStyle: 'dressed_stone',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow
  });
  workshop.position.set(124.0, townY, -8.0);
  scene.add(workshop);
  addBuildingCol(worldCollision, 124.0, -8.0, 3.2, 2.4, 'dawnport_exp_workshop');

  // Artisan Quarter sculpted arched blacksmith smelt furnace (expanded smithing station)
  const artFurnace = createBlacksmithForge({
    width: 1.8,
    depth: 1.5,
    height: 2.35,
    facing: '+z',
    stoneMat: stone,
    darkStoneMat: darkStone,
    woodMat: timber,
    darkWoodMat: railWood,
    ironMat: darkMetal,
    hasBellows: true,
    bellowsSide: 1
  });
  artFurnace.position.set(132.0, townY, -2.0);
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
  const northInteriorArch = createArchedGateway({
    openingWidth: 3.4,
    openingHeight: 4.5,
    depth: 1.0,
    stoneMat: stone,
    darkStoneMat: darkStone,
    woodMat: timber,
    darkWoodMat: railWood,
    ironMat: darkMetal,
    archStyle: 'pointed',
    hasSidePilasters: true,
    hasParapetCrest: true
  });
  northInteriorArch.position.set(101.0, townY, -28.0);
  scene.add(northInteriorArch);
  addPillarCol(worldCollision, 98.6, -28.0, 'dawnport_exp_north_gate_pillar_w');
  addPillarCol(worldCollision, 103.4, -28.0, 'dawnport_exp_north_gate_pillar_e');

  // Market-square -> terrace archway (z = -15)
  const terraceArch = createArchedGateway({
    openingWidth: 2.4,
    openingHeight: 4.3,
    depth: 0.9,
    stoneMat: stone,
    darkStoneMat: darkStone,
    woodMat: timber,
    darkWoodMat: railWood,
    ironMat: darkMetal,
    archStyle: 'rounded',
    hasSidePilasters: true,
    hasParapetCrest: true
  });
  terraceArch.position.set(102.0, townY, -15.0);
  scene.add(terraceArch);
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
    const grp = createTimberFramedBuilding({
      width: halfW * 1.78,
      depth: halfD * 1.78,
      height: 4.3,
      stories: 2,
      roofStyle: 'gable',
      doorSide: 'front',
      hasChimney: true,
      hasAwning: true,
      hasWindows: true,
      hasJetty: true,
      wallStyle: 'timber_plaster',
      stoneMat: stone,
      darkStoneMat: darkStone,
      plasterMat: plaster,
      timberMat: timber,
      darkTimberMat: railWood,
      roofMat: roof,
      ironMat: darkMetal,
      windowGlowMat: lanternGlow,
      plasterTint: upperColor
    });
    grp.position.set(x, townY, z);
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

  // Terrace sculpted multi-tier stone fountain
  const terraceFountain = createSculptedFountain({
    stoneMat: stone,
    darkStoneMat: darkStone,
    radius: 0.96,
    tiers: 3
  });
  terraceFountain.group.position.set(102.0, townY, -16.5);
  scene.add(terraceFountain.group);
  addContactShadow(102.0, -16.5, 1.25);
  worldCollision.addCircle(102.0, -16.5, 1.0, 'prop', 'dawnport_exp_terrace_fountain');

  for (const [tx, tz, phase] of [[83.0, -21.0, 7.0], [115.0, -21.0, 8.0], [96.0, -17.5, 9.0]]) {
    lanternPost(ctx, tx, tz, phase);
  }

  // ------------------------------------------------------------------
  // E. Perimeter stone walls & gates (2x footprint: N z=-64, S z=76, E x=160;
  //    W x=44 open to wilderness via a grand archway)
  // ------------------------------------------------------------------
  const addCurtainWall = (
    x: number,
    z: number,
    length: number,
    axis: 'x' | 'z',
    buttressSide: 'front' | 'back' | 'both' = 'front'
  ): void => {
    const wall = createCurtainWallSegment({
      length,
      height: WALL_HEIGHT,
      thickness: WALL_THICKNESS * 2,
      axis,
      stoneMat: stone,
      darkStoneMat: darkStone,
      buttressSpacing: 9.0,
      merlonSpacing: 3.2,
      buttressSide,
      hasMerlons: true,
      hasMachicolations: true,
      hasWalkway: true,
      hasRecessedBays: true
    });
    wall.position.set(x, townY, z);
    scene.add(wall);
  };
  const cornerTower = (x: number, z: number, id: string, bannerAngle = 0): void => {
    const tower = createCastleTower({
      radius: 1.75,
      height: 7.0,
      roofHeight: 3.4,
      stoneMat: stone,
      darkStoneMat: darkStone,
      roofMat: roof,
      windowGlowMat: lanternGlow,
      metalMat: darkMetal,
      bannerColor: '#2b6ca3',
      bannerAngle,
      windowAngle: bannerAngle,
      hasSpire: true,
      hasBanner: true,
      hasPennant: true,
      radialSegments: 12,
      windowCount: 2,
      pilasterCount: 4
    });
    tower.position.set(x, townY, z);
    scene.add(tower);
    worldCollision.addBox(x, z, 1.6, 1.6, 'keep_wall', 0, id);
  };

  // North wall z = -64 (gate opening x in [98, 106])
  addCurtainWall(71.0, -64.0, 54.0, 'x', 'front');
  addCurtainWall(133.0, -64.0, 54.0, 'x', 'front');
  addWallCol(worldCollision, 71.0, -64.0, 27.0, WALL_THICKNESS, 'dawnport_exp_north_wall_w');
  addWallCol(worldCollision, 133.0, -64.0, 27.0, WALL_THICKNESS, 'dawnport_exp_north_wall_e');
  addPillarCol(worldCollision, 98.6, -64.0, 'dawnport_exp_north_wall_pillar_w');
  addPillarCol(worldCollision, 105.4, -64.0, 'dawnport_exp_north_wall_pillar_e');
  cornerTower(44.0, -64.0, 'dawnport_exp_tower_nw', Math.PI * 0.25);
  cornerTower(160.0, -64.0, 'dawnport_exp_tower_ne', -Math.PI * 0.25);

  // South wall z = 76 (gate opening x in [98, 106])
  addCurtainWall(71.0, 76.0, 54.0, 'x', 'back');
  addCurtainWall(133.0, 76.0, 54.0, 'x', 'back');
  addWallCol(worldCollision, 71.0, 76.0, 27.0, WALL_THICKNESS, 'dawnport_exp_south_wall_w');
  addWallCol(worldCollision, 133.0, 76.0, 27.0, WALL_THICKNESS, 'dawnport_exp_south_wall_e');
  addPillarCol(worldCollision, 98.6, 76.0, 'dawnport_exp_south_wall_pillar_w');
  addPillarCol(worldCollision, 105.4, 76.0, 'dawnport_exp_south_wall_pillar_e');
  cornerTower(44.0, 76.0, 'dawnport_exp_tower_sw', Math.PI * 0.75);
  cornerTower(160.0, 76.0, 'dawnport_exp_tower_se', -Math.PI * 0.75);

  // East wall x = 160 (gate gap z in [-4, 16] for the waterfront pier)
  addCurtainWall(160.0, -34.0, 60.0, 'z', 'back');
  addCurtainWall(160.0, 46.0, 60.0, 'z', 'back');
  addWallCol(worldCollision, 160.0, -34.0, WALL_THICKNESS, 30.0, 'dawnport_exp_east_wall_n');
  addWallCol(worldCollision, 160.0, 46.0, WALL_THICKNESS, 30.0, 'dawnport_exp_east_wall_s');
  addPillarCol(worldCollision, 160.0, -4.0, 'dawnport_exp_east_gate_pillar_n');
  addPillarCol(worldCollision, 160.0, 16.0, 'dawnport_exp_east_gate_pillar_s');

  // West approach at x = 44 remains completely open to King's Road & Silverbrook wooden bridge
  // (no standalone stone arch blocking the bridge approach).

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
  const gatehouse = createTimberFramedBuilding({
    width: 12.6,
    depth: 6.8,
    height: 5.1,
    stories: 2,
    roofStyle: 'steep_spire',
    doorSide: 'front',
    hasChimney: true,
    hasWindows: true,
    wallStyle: 'dressed_stone',
    stoneMat: stone,
    darkStoneMat: darkStone,
    plasterMat: plaster,
    timberMat: timber,
    darkTimberMat: railWood,
    roofMat: roof,
    ironMat: darkMetal,
    windowGlowMat: lanternGlow
  });
  gatehouse.position.set(102.0, townY, -56.0);
  scene.add(gatehouse);
  // Gatehouse sits south of the gate passage (z in [-30,-26]) and north of the terrace fountain,
  // leaving the gate crossing open.
  addBuildingCol(worldCollision, 102.0, -56.0, 6.5, 3.5, 'dawnport_exp_keep_gatehouse');

  const keepTower = (x: number, id: string): void => {
    const tower = createCastleTower({
      radius: 1.75,
      height: 6.4,
      roofHeight: 3.1,
      stoneMat: stone,
      darkStoneMat: darkStone,
      roofMat: roof,
      windowGlowMat: lanternGlow,
      metalMat: darkMetal,
      bannerColor: '#7c242b',
      bannerAngle: 0,
      windowAngle: 0,
      hasSpire: true,
      hasBanner: true,
      hasPennant: true,
      radialSegments: 12,
      windowCount: 2,
      pilasterCount: 4
    });
    tower.position.set(x, townY, -64.0);
    scene.add(tower);
    worldCollision.addBox(x, -64.0, 1.6, 1.6, 'keep_wall', 0, id);
  };
  keepTower(96.0, 'dawnport_exp_keep_tower_w');  // west of the gate passage (x = 102)
  keepTower(108.0, 'dawnport_exp_keep_tower_e'); // east of the gate passage (x = 102)

  // ------------------------------------------------------------------
  // Phase 2 — Ambient NPCs & skilling spots across the expanded districts.
  // ------------------------------------------------------------------
  spawnAmbientNpcs(ctx);
  addSkillingSpots(ctx);
  addCharterDocks(ctx);
}
