import * as THREE from 'three';
import type { ProceduralTextureLibrary } from '../renderer/ProceduralTextures';
import type { WorldCollisionSystem } from '../renderer/WorldCollision';
import type { SceneInteraction } from '../renderer/SceneShell';
import type { TerrainEdgeBlender } from '../renderer/terrainEdges';
import { applyTwilightShader } from '../renderer/TwilightShader';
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
const HARBOR_WATER_Y = -0.18;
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

// ---------------------------------------------------------------------------
// Sculpted Dawnport Harbor Vessels (merchant ships, skiffs, bollards, ropes)
// ---------------------------------------------------------------------------

interface HarborVesselBob {
  baseY: number;
  phase: number;
  ampY: number;
  ampRoll: number;
  ampPitch: number;
}

interface HarborVesselMaterials {
  hullOak: THREE.MeshStandardMaterial;
  hullCedar: THREE.MeshStandardMaterial;
  hullTrim: THREE.MeshStandardMaterial;
  deckPlank: THREE.MeshStandardMaterial;
  sparWood: THREE.MeshStandardMaterial;
  ribOak: THREE.MeshStandardMaterial;
  crowNestRail: THREE.MeshStandardMaterial;
  sailBlue: THREE.MeshStandardMaterial;
  sailCrimson: THREE.MeshStandardMaterial;
  sailFurled: THREE.MeshStandardMaterial;
  rope: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  foam: THREE.MeshStandardMaterial;
  pennantBlue: THREE.MeshStandardMaterial;
  pennantCrimson: THREE.MeshStandardMaterial;
  bollardWood: THREE.MeshStandardMaterial;
  skiffStrakes: Record<'blue' | 'russet' | 'teal' | 'ochre', THREE.MeshStandardMaterial>;
  skiffSails: Record<'russet' | 'teal', THREE.MeshStandardMaterial>;
}

interface LoftedHullParams {
  length: number;
  maxHalfBeam: number;
  sternBeamRatio: number;
  bowBeamRatio: number;
  midFreeboard: number;
  sternRise: number;
  bowRise: number;
  midDraft: number;
  sternDraft: number;
  bowDraft: number;
  bilgeExp: number;
  beamExp: number;
  flareStrength: number;
  stations: number;
  girthSegments: number;
}

interface LoftedHullData {
  evalOuter: (t: number, s: number) => THREE.Vector3;
  evalInner: (t: number, s: number, wallInset: number) => THREE.Vector3;
  outerGeo: THREE.BufferGeometry;
  innerGeo: THREE.BufferGeometry;
  deckGeo: THREE.BufferGeometry;
  transomOuterGeo: THREE.BufferGeometry;
  transomInnerGeo: THREE.BufferGeometry;
  portGunwalePoints: THREE.Vector3[];
  stbdGunwalePoints: THREE.Vector3[];
  waterlinePoints: THREE.Vector3[];
  halfBeamAt: (t: number, y: number, wallInset?: number) => number;
}

function ownedVesselMaterial(
  params: THREE.MeshStandardMaterialParameters,
  twilight?: { rimStrength?: number; shadowStrength?: number; celSpecular?: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.userData.ownedByTerrainProp = true;
  if (twilight) {
    applyTwilightShader(mat, twilight);
  }
  return mat;
}

function textureProps(
  textures: ProceduralTextureLibrary,
  name: 'timber' | 'fabric',
  rx: number,
  ry: number,
  bumpScale: number
): Pick<THREE.MeshStandardMaterialParameters, 'map' | 'bumpMap' | 'bumpScale'> {
  const tex = textures.getRepeat(name, rx, ry);
  return {
    ...(tex.map ? { map: tex.map } : {}),
    ...(tex.bumpMap ? { bumpMap: tex.bumpMap, bumpScale } : {})
  };
}

function createHarborVesselMaterials(textures: ProceduralTextureLibrary): HarborVesselMaterials {
  const timberHull = textureProps(textures, 'timber', 3, 2, 0.05);
  const timberTrim = textureProps(textures, 'timber', 3, 1, 0.045);
  const timberDeck = textureProps(textures, 'timber', 2.5, 4, 0.035);
  const timberSpar = textureProps(textures, 'timber', 1, 3, 0.03);
  const fabricSail = textureProps(textures, 'fabric', 2, 2, 0.025);
  const fabricFurled = textureProps(textures, 'fabric', 2, 1, 0.03);

  const sailTwilight = { rimStrength: 0.34, shadowStrength: 0.22, celSpecular: 0.03 };
  const woodTwilight = { rimStrength: 0.28, shadowStrength: 0.24, celSpecular: 0.05 };

  return {
    hullOak: ownedVesselMaterial(
      { color: '#6b4428', roughness: 0.86, metalness: 0.03, ...timberHull },
      woodTwilight
    ),
    hullCedar: ownedVesselMaterial(
      { color: '#764c30', roughness: 0.85, metalness: 0.03, ...timberHull },
      woodTwilight
    ),
    hullTrim: ownedVesselMaterial(
      { color: '#3b2416', roughness: 0.89, metalness: 0.03, ...timberTrim },
      { rimStrength: 0.24, shadowStrength: 0.28, celSpecular: 0.04 }
    ),
    deckPlank: ownedVesselMaterial(
      { color: '#946d46', roughness: 0.84, metalness: 0.02, ...timberDeck },
      woodTwilight
    ),
    sparWood: ownedVesselMaterial(
      { color: '#7c522e', roughness: 0.82, metalness: 0.03, ...timberSpar },
      woodTwilight
    ),
    ribOak: ownedVesselMaterial(
      { color: '#4d301d', roughness: 0.9, metalness: 0.02, ...timberTrim },
      woodTwilight
    ),
    crowNestRail: ownedVesselMaterial(
      { color: '#6b4428', roughness: 0.88, side: THREE.DoubleSide, ...timberTrim },
      { rimStrength: 0.26, shadowStrength: 0.24, celSpecular: 0.04 }
    ),
    sailBlue: ownedVesselMaterial(
      {
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
        ...fabricSail
      },
      sailTwilight
    ),
    sailCrimson: ownedVesselMaterial(
      {
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.DoubleSide,
        ...fabricSail
      },
      sailTwilight
    ),
    sailFurled: ownedVesselMaterial(
      { color: '#d0c19e', roughness: 0.92, metalness: 0.0, ...fabricFurled },
      sailTwilight
    ),
    rope: ownedVesselMaterial(
      { color: '#b4986b', roughness: 0.95, metalness: 0.0 },
      { rimStrength: 0.18, shadowStrength: 0.22, celSpecular: 0.02 }
    ),
    iron: ownedVesselMaterial(
      { color: '#2f333d', roughness: 0.56, metalness: 0.55 },
      { rimStrength: 0.34, shadowStrength: 0.2, celSpecular: 0.16 }
    ),
    brass: ownedVesselMaterial(
      { color: '#c49a4e', roughness: 0.42, metalness: 0.68 },
      { rimStrength: 0.36, shadowStrength: 0.16, celSpecular: 0.2 }
    ),
    windowGlow: ownedVesselMaterial({
      color: '#ffd98c',
      emissive: '#ff9d2e',
      emissiveIntensity: 1.95,
      roughness: 0.2,
      metalness: 0.05
    }),
    foam: ownedVesselMaterial({
      color: '#bed8e2',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide
    }),
    pennantBlue: ownedVesselMaterial(
      { color: '#2b6ca3', roughness: 0.85, side: THREE.DoubleSide },
      sailTwilight
    ),
    pennantCrimson: ownedVesselMaterial(
      { color: '#7c2b30', roughness: 0.85, side: THREE.DoubleSide },
      sailTwilight
    ),
    bollardWood: ownedVesselMaterial(
      { color: '#463020', roughness: 0.92, metalness: 0.02, ...timberTrim },
      woodTwilight
    ),
    skiffStrakes: {
      blue: ownedVesselMaterial({ color: '#355c7d', roughness: 0.84, ...timberTrim }, woodTwilight),
      russet: ownedVesselMaterial({ color: '#7d3c33', roughness: 0.84, ...timberTrim }, woodTwilight),
      teal: ownedVesselMaterial({ color: '#3b645c', roughness: 0.84, ...timberTrim }, woodTwilight),
      ochre: ownedVesselMaterial({ color: '#866939', roughness: 0.84, ...timberTrim }, woodTwilight)
    },
    skiffSails: {
      russet: ownedVesselMaterial(
        {
          color: '#ffffff',
          vertexColors: true,
          roughness: 0.9,
          metalness: 0.0,
          side: THREE.DoubleSide,
          ...fabricSail
        },
        sailTwilight
      ),
      teal: ownedVesselMaterial(
        {
          color: '#ffffff',
          vertexColors: true,
          roughness: 0.9,
          metalness: 0.0,
          side: THREE.DoubleSide,
          ...fabricSail
        },
        sailTwilight
      )
    }
  };
}

function vesselLocalToWorld(
  vx: number,
  vz: number,
  yaw: number,
  lx: number,
  ly: number,
  lz: number
): THREE.Vector3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return new THREE.Vector3(vx + lx * c + lz * s, HARBOR_WATER_Y + ly, vz - lx * s + lz * c);
}

function createTubeAlongPoints(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 20,
  radialSegments = 6
): THREE.Mesh | null {
  if (points.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return new THREE.Mesh(geo, material);
}

function createCatenaryRopeMesh(
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag: number,
  radius: number,
  material: THREE.Material,
  tubularSegments = 14,
  radialSegments = 6
): THREE.Mesh | null {
  if (start.distanceToSquared(end) < 1e-4) return null;
  const mid = new THREE.Vector3().lerpVectors(start, end, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return new THREE.Mesh(geo, material);
}

function createFoamCollarGeometry(
  waterlinePoints: THREE.Vector3[],
  width: number,
  yOffset: number
): THREE.BufferGeometry {
  const n = waterlinePoints.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const prev = waterlinePoints[Math.max(0, i - 1)]!;
    const curr = waterlinePoints[i]!;
    const next = waterlinePoints[Math.min(n - 1, i + 1)]!;
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    let nx = -tz / tLen;
    let nz = tx / tLen;
    // Always point normal outward away from vessel center (0, 0).
    if (nx * curr.x + nz * curr.z < 0) {
      nx = -nx;
      nz = -nz;
    }
    const ix = curr.x * 0.94;
    const iz = curr.z * 0.94;
    const ox = curr.x + nx * width;
    const oz = curr.z + nz * width;
    positions.push(ix, yOffset, iz, ox, yOffset, oz);
    const v = i / Math.max(1, n - 1);
    uvs.push(0, v, 1, v);
  }

  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 3;
    const d = a + 2;
    indices.push(a, c, d, a, b, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildLoftedHullData(
  params: LoftedHullParams,
  deckY: number,
  innerWallInset: number,
  innerMinS = 0.0,
  innerBottomLift = 0.0
): LoftedHullData {
  const {
    length,
    maxHalfBeam,
    sternBeamRatio,
    bowBeamRatio,
    midFreeboard,
    sternRise,
    bowRise,
    midDraft,
    sternDraft,
    bowDraft,
    bilgeExp,
    beamExp,
    flareStrength,
    stations,
    girthSegments
  } = params;

  const evalBeamFactor = (t: number): number => {
    const clamped = Math.min(1, Math.max(0, t));
    if (clamped < 0.5) {
      const u = clamped / 0.5;
      return sternBeamRatio + (1 - sternBeamRatio) * Math.pow(Math.max(0, Math.sin(u * Math.PI * 0.5)), 0.72);
    }
    const u = (1 - clamped) / 0.5;
    return bowBeamRatio + (1 - bowBeamRatio) * Math.pow(Math.max(0, Math.sin(u * Math.PI * 0.5)), 0.78);
  };

  const evalGunwaleY = (t: number): number => {
    const clamped = Math.min(1, Math.max(0, t));
    const sRise = sternRise * Math.pow(Math.max(0, 1 - clamped / 0.36), 1.75);
    const bRise = bowRise * Math.pow(Math.max(0, (clamped - 0.54) / 0.46), 1.65);
    return midFreeboard + sRise + bRise;
  };

  const evalKeelY = (t: number): number => {
    const clamped = Math.min(1, Math.max(0, t));
    const sternLift = (sternDraft - midDraft) * Math.pow(Math.max(0, 1 - clamped / 0.32), 1.9);
    const bowLift = (bowDraft - midDraft) * Math.pow(Math.max(0, (clamped - 0.62) / 0.38), 1.85);
    return midDraft + sternLift + bowLift;
  };

  const evalOuter = (t: number, s: number): THREE.Vector3 => {
    const clampedT = Math.min(1, Math.max(0, t));
    const clampedS = Math.min(1, Math.max(-1, s));
    const absS = Math.abs(clampedS);
    const sign = clampedS < 0 ? -1 : clampedS > 0 ? 1 : 0;
    const z = (clampedT - 0.5) * length;
    const halfB = maxHalfBeam * evalBeamFactor(clampedT);
    const gY = evalGunwaleY(clampedT);
    const kY = evalKeelY(clampedT);
    const flare = 1 + flareStrength * clampedT * absS * absS;
    const x = sign * halfB * Math.pow(absS, beamExp) * flare;
    const y = kY + (gY - kY) * Math.pow(absS, bilgeExp);
    return new THREE.Vector3(x, y, z);
  };

  const evalInner = (t: number, s: number, wallInset: number): THREE.Vector3 => {
    const p = evalOuter(t, s);
    const sign = p.x < 0 ? -1 : p.x > 0 ? 1 : 0;
    const mag = Math.max(0, Math.abs(p.x) - wallInset);
    const lift = innerBottomLift * (1 - Math.abs(s));
    return new THREE.Vector3(sign * mag, p.y + lift, p.z);
  };

  const halfBeamAt = (t: number, y: number, wallInset = 0): number => {
    const gY = evalGunwaleY(t);
    const kY = evalKeelY(t);
    const frac = Math.min(1, Math.max(0, (y - kY) / Math.max(0.05, gY - kY)));
    const s = Math.pow(frac, 1 / bilgeExp);
    return Math.max(0, evalOuter(t, s).x - wallInset);
  };

  // Outer hull lofted shell (outward-facing winding)
  const oPos: number[] = [];
  const oUv: number[] = [];
  const oIdx: number[] = [];
  const stride = girthSegments + 1;
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    for (let j = 0; j <= girthSegments; j++) {
      const s = -1 + (2 * j) / girthSegments;
      const p = evalOuter(t, s);
      oPos.push(p.x, p.y, p.z);
      oUv.push(t, j / girthSegments);
    }
  }
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < girthSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      oIdx.push(a, d, c, a, c, b);
    }
  }
  const outerGeo = new THREE.BufferGeometry();
  outerGeo.setAttribute('position', new THREE.Float32BufferAttribute(oPos, 3));
  outerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(oUv, 2));
  outerGeo.setIndex(oIdx);
  outerGeo.computeVertexNormals();

  // Inner hull shell (inward-facing winding). If innerMinS > 0, build port & stbd bulwark liners.
  const iPos: number[] = [];
  const iUv: number[] = [];
  const iIdx: number[] = [];
  if (innerMinS > 0.01) {
    const bulwarkSegs = 4;
    let baseVert = 0;
    for (const side of [-1, 1] as const) {
      for (let i = 0; i <= stations; i++) {
        const t = i / stations;
        const gY = evalGunwaleY(t);
        const lowY = Math.min(gY - 0.05, deckY - 0.14);
        for (let j = 0; j <= bulwarkSegs; j++) {
          const frac = j / bulwarkSegs;
          const y = side < 0 ? gY - (gY - lowY) * frac : lowY + (gY - lowY) * frac;
          const x = side * halfBeamAt(t, y, innerWallInset);
          const z = (t - 0.5) * length;
          iPos.push(x, y, z);
          iUv.push(t, frac);
        }
      }
      const bStride = bulwarkSegs + 1;
      for (let i = 0; i < stations; i++) {
        for (let j = 0; j < bulwarkSegs; j++) {
          const a = baseVert + i * bStride + j;
          const b = baseVert + (i + 1) * bStride + j;
          const c = baseVert + (i + 1) * bStride + (j + 1);
          const d = baseVert + i * bStride + (j + 1);
          iIdx.push(a, c, d, a, b, c);
        }
      }
      baseVert += (stations + 1) * bStride;
    }
  } else {
    for (let i = 0; i <= stations; i++) {
      const t = i / stations;
      for (let j = 0; j <= girthSegments; j++) {
        const s = -1 + (2 * j) / girthSegments;
        const p = evalInner(t, s, innerWallInset);
        iPos.push(p.x, p.y, p.z);
        iUv.push(t, j / girthSegments);
      }
    }
    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < girthSegments; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + (j + 1);
        const d = i * stride + (j + 1);
        iIdx.push(a, c, d, a, b, c);
      }
    }
  }
  const innerGeo = new THREE.BufferGeometry();
  innerGeo.setAttribute('position', new THREE.Float32BufferAttribute(iPos, 3));
  innerGeo.setAttribute('uv', new THREE.Float32BufferAttribute(iUv, 2));
  innerGeo.setIndex(iIdx);
  innerGeo.computeVertexNormals();

  // Flat deck / recessed floor surface facing +Y
  const dPos: number[] = [];
  const dUv: number[] = [];
  const dIdx: number[] = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const z = (t - 0.5) * length;
    const hw = Math.max(0.02, halfBeamAt(t, deckY, innerWallInset * 0.72));
    dPos.push(-hw, deckY, z, hw, deckY, z);
    dUv.push(0, t, 1, t);
  }
  for (let i = 0; i < stations; i++) {
    const a = i * 2;
    const b = a + 2;
    const c = a + 3;
    const d = a + 1;
    dIdx.push(a, b, c, a, c, d);
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dUv, 2));
  deckGeo.setIndex(dIdx);
  deckGeo.computeVertexNormals();

  // Transom stern cap at t = 0 (outer faces -Z, inner faces +Z)
  const transomTopY = evalGunwaleY(0);
  const transomLowY = evalKeelY(0);
  const transomCenterY = (transomTopY + transomLowY) * 0.55;
  const transomZ = -0.5 * length;
  const buildTransom = (inset: number, flipWinding: boolean): THREE.BufferGeometry => {
    const pos: number[] = [0, transomCenterY, transomZ + (flipWinding ? inset : 0)];
    const uv: number[] = [0.5, 0.5];
    const idx: number[] = [];
    for (let j = 0; j <= girthSegments; j++) {
      const s = -1 + (2 * j) / girthSegments;
      const p = inset > 0 ? evalInner(0, s, inset) : evalOuter(0, s);
      pos.push(p.x, p.y, p.z + (flipWinding ? inset : 0));
      uv.push(
        0.5 + p.x / Math.max(0.2, maxHalfBeam * 2),
        (p.y - transomLowY) / Math.max(0.2, transomTopY - transomLowY)
      );
    }
    for (let j = 1; j <= girthSegments; j++) {
      if (flipWinding) {
        idx.push(0, j, j + 1);
      } else {
        idx.push(0, j + 1, j);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const transomOuterGeo = buildTransom(0, false);
  const transomInnerGeo = buildTransom(innerWallInset * 0.65, true);

  const portGunwalePoints: THREE.Vector3[] = [];
  const stbdGunwalePoints: THREE.Vector3[] = [];
  const waterlinePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    portGunwalePoints.push(evalOuter(t, -1));
    stbdGunwalePoints.push(evalOuter(t, 1));
  }
  // Build closed-ish waterline loop: port stern->bow, then bow->stern starboard
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const z = (t - 0.5) * length;
    const hw = halfBeamAt(t, 0.0, -0.02);
    waterlinePoints.push(new THREE.Vector3(-hw, 0, z));
  }
  for (let i = stations; i >= 0; i--) {
    const t = i / stations;
    const z = (t - 0.5) * length;
    const hw = halfBeamAt(t, 0.0, -0.02);
    waterlinePoints.push(new THREE.Vector3(hw, 0, z));
  }
  if (waterlinePoints.length > 0) {
    waterlinePoints.push(waterlinePoints[0]!.clone());
  }

  return {
    evalOuter,
    evalInner,
    outerGeo,
    innerGeo,
    deckGeo,
    transomOuterGeo,
    transomInnerGeo,
    portGunwalePoints,
    stbdGunwalePoints,
    waterlinePoints,
    halfBeamAt
  };
}

function createBillowingSquareSailGeometry(
  topWidth: number,
  bottomWidth: number,
  height: number,
  belly: number,
  skewX: number,
  stripeColorHex: string,
  segU = 14,
  segV = 10
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cream = new THREE.Color('#e4d7ba');
  const seam = new THREE.Color('#c8b691');
  const stripe = new THREE.Color(stripeColorHex);
  const tmp = new THREE.Color();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 bottom foot, 1 top yard
    const halfW = (bottomWidth + (topWidth - bottomWidth) * v) * 0.5;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const arch = Math.sin(u * Math.PI);
      const x = (u - 0.5) * 2 * halfW + skewX * arch * (1 - v);
      const footRoach = (1 - v) * 0.24 * arch;
      const y = -height * (1 - v) + footRoach;
      const z = belly * arch * Math.sin(Math.pow(Math.max(0, v), 0.78) * Math.PI);
      positions.push(x, y, z);
      uvs.push(u, v);

      // Painted maritime stripe near lower third + subtle cloth panel seams
      if (v >= 0.16 && v <= 0.30) {
        tmp.copy(stripe);
      } else if (v >= 0.78 && v <= 0.85) {
        tmp.copy(stripe).lerp(cream, 0.25);
      } else if (iu > 0 && iu < segU && iu % 3 === 0) {
        tmp.copy(seam);
      } else {
        tmp.copy(cream);
      }
      // Slight gentle warm-to-cool vertical shade on canvas
      tmp.multiplyScalar(0.92 + 0.08 * v);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createBillowingLugSailGeometry(
  footFwd: THREE.Vector3,
  footAft: THREE.Vector3,
  yardFwd: THREE.Vector3,
  yardAft: THREE.Vector3,
  belly: number,
  stripeColorHex: string,
  segU = 12,
  segV = 9
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cream = new THREE.Color('#e2d5b7');
  const seam = new THREE.Color('#c4b28d');
  const stripe = new THREE.Color(stripeColorHex);
  const tmp = new THREE.Color();

  const edgeU = new THREE.Vector3().subVectors(yardAft, yardFwd);
  const edgeV = new THREE.Vector3().subVectors(yardFwd, footFwd);
  const sailNormal = new THREE.Vector3().crossVectors(edgeU, edgeV);
  if (sailNormal.lengthSq() < 1e-6) {
    sailNormal.set(1, 0, 0);
  } else {
    sailNormal.normalize();
  }
  if (sailNormal.x < 0) sailNormal.negate();

  const pFoot = new THREE.Vector3();
  const pYard = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      pFoot.lerpVectors(footFwd, footAft, u);
      pYard.lerpVectors(yardFwd, yardAft, u);
      p.lerpVectors(pFoot, pYard, v);
      const arch = Math.sin(u * Math.PI);
      p.y += (1 - v) * 0.12 * arch;
      const puff = belly * arch * Math.sin(Math.pow(Math.max(0, v), 0.8) * Math.PI);
      p.addScaledVector(sailNormal, puff);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);

      if (v >= 0.18 && v <= 0.34) {
        tmp.copy(stripe);
      } else if (iu > 0 && iu < segU && iu % 3 === 0) {
        tmp.copy(seam);
      } else {
        tmp.copy(cream);
      }
      tmp.multiplyScalar(0.92 + 0.08 * v);
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFurledSailBundle(
  length: number,
  radius: number,
  sailMat: THREE.Material,
  ropeMat: THREE.Material,
  gasketCount: number,
  castShadowMesh: (mesh: THREE.Mesh, receive?: boolean) => THREE.Mesh
): THREE.Group {
  const bundle = new THREE.Group();
  const segs = 14;
  const lathePts: THREE.Vector2[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = (t - 0.5) * length;
    const endTaper = Math.sin(t * Math.PI);
    const bunched = 1 + 0.12 * Math.sin(t * Math.PI * gasketCount * 2);
    const r = Math.max(0.02, radius * (0.34 + 0.66 * Math.pow(Math.max(0, endTaper), 0.45)) * bunched);
    lathePts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(lathePts, 10);
  geo.rotateZ(Math.PI / 2); // align roll along X axis
  const roll = castShadowMesh(new THREE.Mesh(geo, sailMat));
  bundle.add(roll);

  for (let g = 0; g < gasketCount; g++) {
    const frac = (g + 0.5) / gasketCount;
    const x = (frac - 0.5) * (length * 0.86);
    const r = radius * (0.58 + 0.36 * Math.sin(frac * Math.PI));
    const tie = new THREE.Mesh(new THREE.TorusGeometry(r, radius * 0.14, 6, 10), ropeMat);
    tie.rotation.y = Math.PI / 2;
    tie.position.x = x;
    bundle.add(tie);
  }
  return bundle;
}

function createMooringCleat(
  woodMat: THREE.Material,
  ironMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const cleat = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.18 * scale, 0.08 * scale, 0.32 * scale), woodMat);
  base.position.y = 0.04 * scale;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, 0.16 * scale, 6), ironMat);
  stem.position.y = 0.13 * scale;
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.032 * scale, 0.46 * scale, 6), woodMat);
  horn.rotation.x = Math.PI / 2;
  horn.position.y = 0.21 * scale;
  cleat.add(base, stem, horn);
  return cleat;
}

function createWoodenOar(
  length: number,
  woodMat: THREE.Material,
  trimMat: THREE.Material
): THREE.Group {
  const oar = new THREE.Group();
  const shaftLen = length * 0.72;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, shaftLen, 6), woodMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -length * 0.12;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 6), trimMat);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = -length * 0.49;
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.028, 0);
  bladeShape.quadraticCurveTo(-0.095, 0.22, -0.085, 0.56);
  bladeShape.quadraticCurveTo(0, 0.65, 0.085, 0.56);
  bladeShape.quadraticCurveTo(0.095, 0.22, 0.028, 0);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.022, bevelEnabled: false });
  bladeGeo.rotateX(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, woodMat);
  blade.position.set(0, 0.011, length * 0.18);
  oar.add(shaft, grip, blade);
  return oar;
}

function createShipWheel(
  woodMat: THREE.Material,
  trimMat: THREE.Material,
  brassMat: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.76, 8), trimMat);
  pedestal.position.y = 0.38;
  const binnacle = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.18, 8), brassMat);
  binnacle.position.set(0, 0.78, 0.14);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 6, 16), woodMat);
  rim.position.set(0, 0.78, -0.08);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 8), brassMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 0.78, -0.08);
  grp.add(pedestal, binnacle, rim, hub);
  for (let s = 0; s < 8; s++) {
    const angle = (s / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.92, 5), trimMat);
    spoke.position.set(0, 0.78, -0.08);
    spoke.rotation.z = angle;
    grp.add(spoke);
  }
  return grp;
}

function createHarborLantern(
  ironMat: THREE.Material,
  brassMat: THREE.Material,
  glowMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const grp = new THREE.Group();
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13 * scale, 0.12 * scale, 6), ironMat);
  cap.position.y = 0.22 * scale;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * scale, 0.075 * scale, 0.2 * scale, 6), glowMat);
  glass.position.y = 0.08 * scale;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.09 * scale, 0.06 * scale, 6), brassMat);
  base.position.y = -0.04 * scale;
  grp.add(cap, glass, base);
  return grp;
}

function createMooringBollard(
  ctx: DawnportExpansionContext,
  mats: HarborVesselMaterials,
  x: number,
  z: number,
  topY: number,
  baseY: number,
  id: string,
  clustered: boolean
): THREE.Vector3 {
  const { scene, worldCollision, castShadowMesh } = ctx;
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  const height = topY - baseY;
  const postRadius = clustered ? 0.23 : 0.17;
  const post = castShadowMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(postRadius * 0.9, postRadius * 1.06, height, 8), mats.bollardWood)
  );
  post.position.y = baseY + height * 0.5;
  grp.add(post);

  const ironCap = new THREE.Mesh(
    new THREE.CylinderGeometry(postRadius * 0.85, postRadius * 0.95, 0.09, 8),
    mats.iron
  );
  ironCap.position.y = topY + 0.02;
  const ironBand = new THREE.Mesh(
    new THREE.TorusGeometry(postRadius * 0.96, 0.026, 6, 10),
    mats.iron
  );
  ironBand.rotation.x = Math.PI / 2;
  ironBand.position.y = topY - 0.1;
  grp.add(ironCap, ironBand);

  const ropeY = topY - 0.22;
  for (let c = 0; c < 3; c++) {
    const turn = new THREE.Mesh(
      new THREE.TorusGeometry(postRadius * 1.05, 0.036, 6, 10),
      mats.rope
    );
    turn.rotation.x = Math.PI / 2;
    turn.position.y = ropeY + (c - 1) * 0.068;
    grp.add(turn);
  }

  if (clustered) {
    // Secondary angled dolphin pilings lashed with hemp collar for merchant ship hawsers
    for (const [ox, oz, rx, rz] of [
      [-0.28, -0.22, 0.08, -0.09],
      [-0.24, 0.26, -0.09, -0.08]
    ] as Array<[number, number, number, number]>) {
      const subH = height - 0.18;
      const brace = castShadowMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, subH, 7), mats.bollardWood)
      );
      brace.position.set(ox, baseY + subH * 0.5, oz);
      brace.rotation.set(rx, 0, rz);
      grp.add(brace);
    }
    const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.042, 6, 12), mats.rope);
    lashing.rotation.x = Math.PI / 2;
    lashing.position.set(-0.14, topY - 0.58, 0.02);
    grp.add(lashing);
  }

  scene.add(grp);
  worldCollision.addCircle(x, z, clustered ? 0.34 : 0.25, 'prop', id);
  return new THREE.Vector3(x + postRadius * 0.92, ropeY, z);
}

interface MerchantShipConfig {
  id: string;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  palette: 'blue' | 'crimson';
  yardBrace: number;
}

function createMerchantShip(
  ctx: DawnportExpansionContext,
  mats: HarborVesselMaterials,
  cfg: MerchantShipConfig
): { group: THREE.Group; bowPortCleat: THREE.Vector3; sternPortCleat: THREE.Vector3 } {
  const { castShadowMesh } = ctx;
  const group = new THREE.Group();
  group.name = cfg.id;
  group.position.set(cfg.x, HARBOR_WATER_Y, cfg.z);
  group.rotation.y = cfg.yaw;

  const bob: HarborVesselBob = {
    baseY: HARBOR_WATER_Y,
    phase: cfg.phase,
    ampY: 0.025,
    ampRoll: 0.014,
    ampPitch: 0.01
  };
  group.userData.harborVesselBob = bob;
  group.userData.vesselId = cfg.id;

  const deckY = 0.85;
  const quarterDeckY = 1.44;
  const hull = buildLoftedHullData(
    {
      length: 13.2,
      maxHalfBeam: 2.15,
      sternBeamRatio: 0.56,
      bowBeamRatio: 0.035,
      midFreeboard: 1.32,
      sternRise: 0.62,
      bowRise: 0.38,
      midDraft: -0.7,
      sternDraft: -0.46,
      bowDraft: -0.34,
      bilgeExp: 2.15,
      beamExp: 0.5,
      flareStrength: 0.14,
      stations: 20,
      girthSegments: 14
    },
    deckY,
    0.14,
    0.5
  );

  // Outer hull, inner bulwarks, transom caps, recessed deck
  group.add(castShadowMesh(new THREE.Mesh(hull.outerGeo, mats.hullOak)));
  group.add(castShadowMesh(new THREE.Mesh(hull.innerGeo, mats.ribOak)));
  group.add(castShadowMesh(new THREE.Mesh(hull.transomOuterGeo, mats.hullOak)));
  group.add(castShadowMesh(new THREE.Mesh(hull.transomInnerGeo, mats.ribOak)));
  group.add(castShadowMesh(new THREE.Mesh(hull.deckGeo, mats.deckPlank)));

  // External keel timber + stempost + sculpted scroll prow finial
  const keelPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const p = hull.evalOuter(t, 0);
    keelPts.push(new THREE.Vector3(0, p.y - 0.06, p.z));
  }
  const keel = createTubeAlongPoints(keelPts, 0.12, mats.hullTrim, 16, 6);
  if (keel) group.add(castShadowMesh(keel));

  const stemPts = [
    new THREE.Vector3(0, -0.36, 6.2),
    new THREE.Vector3(0, 0.35, 6.68),
    new THREE.Vector3(0, 1.25, 6.84),
    new THREE.Vector3(0, 1.98, 6.96)
  ];
  const stem = createTubeAlongPoints(stemPts, 0.13, mats.hullTrim, 12, 7);
  if (stem) group.add(castShadowMesh(stem));

  const prowScroll = castShadowMesh(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.065, 7, 12, Math.PI * 1.45), mats.brass));
  prowScroll.position.set(0, 2.08, 7.12);
  prowScroll.rotation.y = Math.PI / 2;
  prowScroll.rotation.z = 0.6;
  group.add(prowScroll);

  // Gunwale cap rails & horizontal rubbing strakes / wales
  const portCap = createTubeAlongPoints(hull.portGunwalePoints, 0.11, mats.hullTrim, 22, 7);
  const stbdCap = createTubeAlongPoints(hull.stbdGunwalePoints, 0.11, mats.hullTrim, 22, 7);
  if (portCap) group.add(castShadowMesh(portCap));
  if (stbdCap) group.add(castShadowMesh(stbdCap));

  for (const sMag of [0.76, 0.9]) {
    for (const side of [-1, 1] as const) {
      const walePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const p = hull.evalOuter(i / 18, side * sMag);
        walePts.push(new THREE.Vector3(p.x + side * 0.045, p.y, p.z));
      }
      const wale = createTubeAlongPoints(walePts, 0.06, mats.hullTrim, 20, 6);
      if (wale) group.add(castShadowMesh(wale));
    }
  }

  // Carved stern transom windows, taffrail molding, brass stern lantern & rudder blade
  const transomZ = -6.6;
  for (const wx of [-0.66, 0, 0.66]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.1), mats.hullTrim);
    frame.position.set(wx, 1.32, transomZ - 0.04);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.06), mats.windowGlow);
    pane.position.set(wx, 1.32, transomZ - 0.07);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.08), mats.hullTrim);
    mullion.position.set(wx, 1.32, transomZ - 0.09);
    group.add(frame, pane, mullion);
  }
  const taffrail = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.16, 0.22), mats.hullTrim));
  taffrail.position.set(0, 1.98, transomZ);
  group.add(taffrail);

  const sternBracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.52), mats.iron);
  sternBracket.position.set(0, 2.28, transomZ - 0.22);
  const sternLantern = createHarborLantern(mats.iron, mats.brass, mats.windowGlow, 1.25);
  sternLantern.position.set(0, 2.02, transomZ - 0.46);
  group.add(sternBracket, sternLantern);

  const rudderShape = new THREE.Shape();
  rudderShape.moveTo(0, 0.58);
  rudderShape.lineTo(0.46, 0.42);
  rudderShape.lineTo(0.68, -0.58);
  rudderShape.lineTo(0.02, -0.68);
  rudderShape.closePath();
  const rudderGeo = new THREE.ExtrudeGeometry(rudderShape, { depth: 0.12, bevelEnabled: false });
  rudderGeo.rotateY(Math.PI / 2);
  const rudder = castShadowMesh(new THREE.Mesh(rudderGeo, mats.hullTrim));
  rudder.position.set(-0.06, 0.02, transomZ - 0.02);
  group.add(rudder);

  // Raised aft quarterdeck & enclosed cabin bulkhead facing forward
  const qdPos: number[] = [];
  const qdUv: number[] = [];
  const qdIdx: number[] = [];
  const qdSegs = 6;
  for (let i = 0; i <= qdSegs; i++) {
    const t = (i / qdSegs) * 0.29;
    const z = (t - 0.5) * 13.2;
    const hw = hull.halfBeamAt(t, quarterDeckY, 0.12);
    qdPos.push(-hw, quarterDeckY, z, hw, quarterDeckY, z);
    qdUv.push(0, i / qdSegs, 1, i / qdSegs);
  }
  for (let i = 0; i < qdSegs; i++) {
    const a = i * 2;
    qdIdx.push(a, a + 2, a + 3, a, a + 3, a + 1);
  }
  const qdGeo = new THREE.BufferGeometry();
  qdGeo.setAttribute('position', new THREE.Float32BufferAttribute(qdPos, 3));
  qdGeo.setAttribute('uv', new THREE.Float32BufferAttribute(qdUv, 2));
  qdGeo.setIndex(qdIdx);
  qdGeo.computeVertexNormals();
  group.add(castShadowMesh(new THREE.Mesh(qdGeo, mats.deckPlank)));

  const bulkheadZ = -2.77;
  const bhW = hull.halfBeamAt(0.29, deckY + 0.3, 0.12) * 2;
  const bulkhead = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(bhW, quarterDeckY - deckY, 0.16), mats.hullOak));
  bulkhead.position.set(0, (quarterDeckY + deckY) * 0.5, bulkheadZ);
  const cabinDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.18), mats.hullTrim);
  cabinDoor.position.set(0, deckY + 0.26, bulkheadZ + 0.02);
  group.add(bulkhead, cabinDoor);
  for (const px of [-1.02, 1.02]) {
    const portWin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.19, 10), mats.windowGlow);
    portWin.rotation.x = Math.PI / 2;
    portWin.position.set(px, deckY + 0.34, bulkheadZ + 0.02);
    const portRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 10), mats.brass);
    portRim.position.set(px, deckY + 0.34, bulkheadZ + 0.1);
    group.add(portWin, portRim);
  }
  // Companionway steps up to quarterdeck
  for (let st = 0; st < 3; st++) {
    const step = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.22), mats.sparWood));
    step.position.set(0.86, deckY + 0.1 + st * 0.18, bulkheadZ + 0.56 - st * 0.2);
    group.add(step);
  }

  // Ship's wheel & aft pennant staff on quarterdeck
  const wheel = createShipWheel(mats.sparWood, mats.hullTrim, mats.brass);
  wheel.position.set(0, quarterDeckY, -4.1);
  group.add(wheel);

  const sternStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 2.3, 6), mats.sparWood);
  sternStaff.position.set(0, quarterDeckY + 1.05, -6.28);
  sternStaff.rotation.x = -0.2;
  const pennantMat = cfg.palette === 'blue' ? mats.pennantBlue : mats.pennantCrimson;
  const pennantShape = new THREE.Shape();
  pennantShape.moveTo(0, 0.22);
  pennantShape.lineTo(1.25, 0.08);
  pennantShape.lineTo(0.95, 0);
  pennantShape.lineTo(1.25, -0.08);
  pennantShape.lineTo(0, -0.22);
  pennantShape.closePath();
  const sternFlag = new THREE.Mesh(new THREE.ShapeGeometry(pennantShape), pennantMat);
  sternFlag.position.set(0, quarterDeckY + 1.85, -6.48);
  sternFlag.rotation.y = Math.PI / 2 + 0.18;
  group.add(sternStaff, sternFlag);

  // Main deck transverse crew benches, cargo hatch, crates & barrels
  for (const bz of [-1.45, 2.15]) {
    const hw = hull.halfBeamAt((bz + 6.6) / 13.2, deckY + 0.34, 0.25);
    const benchTop = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(hw * 1.92, 0.09, 0.42), mats.sparWood));
    benchTop.position.set(0, deckY + 0.36, bz);
    group.add(benchTop);
    for (const side of [-1, 1] as const) {
      const knee = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.34), mats.hullTrim));
      knee.position.set(side * (hw * 0.72), deckY + 0.18, bz);
      group.add(knee);
    }
  }
  const hatchCoaming = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 1.55), mats.hullTrim));
  hatchCoaming.position.set(0, deckY + 0.12, 1.85);
  const hatchLid = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.36), mats.deckPlank));
  hatchLid.position.set(0, deckY + 0.25, 1.85);
  group.add(hatchCoaming, hatchLid);

  const cargoBarrels = createIronBandedBarrel({ woodMat: mats.sparWood, ironMat: mats.iron, scale: 0.92 });
  cargoBarrels.position.set(cfg.palette === 'blue' ? -1.08 : 1.04, deckY, -0.55);
  const cargoCrates = createIronBandedCrateStack(mats.sparWood, mats.iron, 2);
  cargoCrates.scale.setScalar(0.76);
  cargoCrates.position.set(cfg.palette === 'blue' ? 1.02 : -1.0, deckY, -0.35);
  group.add(cargoBarrels, cargoCrates);

  // Coiled rope on quarterdeck
  for (let rc = 0; rc < 3; rc++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.24 - rc * 0.06, 0.032, 5, 12), mats.rope);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.95, quarterDeckY + 0.04 + rc * 0.012, -3.55);
    group.add(coil);
  }

  // Hanging bow iron anchor & chain dipping cleanly to waterline
  const anchorGroup = new THREE.Group();
  anchorGroup.position.set(1.18, 0.92, 5.12);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.85, 6), mats.iron);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.07), mats.hullTrim);
  stock.position.y = 0.28;
  const flukeArc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 6, 10, Math.PI), mats.iron);
  flukeArc.rotation.z = Math.PI;
  flukeArc.position.y = -0.22;
  anchorGroup.add(shank, stock, flukeArc);
  const anchorChain = createTubeAlongPoints(
    [new THREE.Vector3(1.12, 1.38, 5.02), new THREE.Vector3(1.18, 0.95, 5.12), new THREE.Vector3(1.2, -0.05, 5.16)],
    0.025,
    mats.iron,
    8,
    5
  );
  group.add(anchorGroup);
  if (anchorChain) group.add(anchorChain);

  // Bowsprit angled spar with forged iron cranse bands & bobstay
  const bowspritStart = new THREE.Vector3(0, 1.56, 5.85);
  const bowspritEnd = new THREE.Vector3(0, 2.74, 9.15);
  const bowspritDir = new THREE.Vector3().subVectors(bowspritEnd, bowspritStart);
  const bowspritLen = bowspritDir.length();
  const bowsprit = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.145, bowspritLen, 8), mats.sparWood));
  bowsprit.position.copy(bowspritStart).addScaledVector(bowspritDir, 0.5);
  bowsprit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bowspritDir.clone().normalize());
  group.add(bowsprit);
  for (const frac of [0.22, 0.55, 0.9]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.145 - frac * 0.06, 0.02, 5, 10), mats.iron);
    band.position.copy(bowspritStart).addScaledVector(bowspritDir, frac);
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bowspritDir.clone().normalize());
    group.add(band);
  }
  const bobstay = createCatenaryRopeMesh(
    new THREE.Vector3(0, 0.25, 6.62),
    bowspritEnd.clone().addScaledVector(bowspritDir, -0.08),
    0.16,
    0.024,
    mats.rope,
    10
  );
  if (bobstay) group.add(bobstay);

  // 4 Timber & iron mooring cleats snapped flush onto port/starboard gunwale cap rails
  const bowGunwale = hull.evalOuter(0.848, -1);
  const sternGunwale = hull.evalOuter(0.09, -1);
  const bowCleatLocal = new THREE.Vector3(bowGunwale.x + 0.05, bowGunwale.y + 0.02, bowGunwale.z);
  const sternCleatLocal = new THREE.Vector3(sternGunwale.x + 0.05, sternGunwale.y + 0.02, sternGunwale.z);
  for (const [cx, cy, cz] of [
    [bowCleatLocal.x, bowCleatLocal.y, bowCleatLocal.z],
    [-bowCleatLocal.x, bowCleatLocal.y, bowCleatLocal.z],
    [sternCleatLocal.x, sternCleatLocal.y, sternCleatLocal.z],
    [-sternCleatLocal.x, sternCleatLocal.y, sternCleatLocal.z]
  ] as Array<[number, number, number]>) {
    const cleat = createMooringCleat(mats.hullTrim, mats.iron, 1.05);
    cleat.position.set(cx, cy, cz);
    group.add(cleat);
  }

  // Masts, crow's nest, billowing lower sails, furled upper topsail bundles & rigging
  const sailMat = cfg.palette === 'blue' ? mats.sailBlue : mats.sailCrimson;
  const stripeHex = cfg.palette === 'blue' ? '#355c7d' : '#7c3532';

  const addShipMast = (
    mz: number,
    mastHeight: number,
    baseR: number,
    topR: number,
    lowerYardY: number,
    lowerYardW: number,
    sailH: number,
    sailBelly: number,
    upperYardY: number,
    upperYardW: number,
    hasCrowsNest: boolean,
    braceAngle: number
  ): THREE.Vector3 => {
    const mastTopY = deckY + mastHeight;
    const mast = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(topR, baseR, mastHeight, 10), mats.sparWood)
    );
    mast.position.set(0, deckY + mastHeight * 0.5 - 0.04, mz);
    group.add(mast);

    // Iron mast bands
    for (let bf = 0.22; bf < 0.88; bf += 0.22) {
      const r = baseR + (topR - baseR) * bf + 0.012;
      const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.022, 5, 10), mats.iron);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, deckY + mastHeight * bf, mz);
      group.add(band);
    }

    if (hasCrowsNest) {
      const nestY = deckY + mastHeight * 0.62;
      const nestFloor = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.44, 0.22, 10), mats.hullTrim));
      nestFloor.position.set(0, nestY, mz);
      const nestRail = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.66, 0.48, 10, 1, true), mats.crowNestRail));
      nestRail.position.set(0, nestY + 0.34, mz);
      const nestRim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.042, 6, 12), mats.hullTrim);
      nestRim.rotation.x = Math.PI / 2;
      nestRim.position.set(0, nestY + 0.58, mz);
      group.add(nestFloor, nestRail, nestRim);
    }

    // Lower braced yard + sculpted billowing canvas sail
    const lowerYardGroup = new THREE.Group();
    lowerYardGroup.position.set(0, lowerYardY, mz);
    lowerYardGroup.rotation.y = braceAngle;
    const yardOffZ = baseR + 0.08;
    const lowerYard = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.092, lowerYardW, 8), mats.sparWood)
    );
    lowerYard.rotation.z = Math.PI / 2;
    lowerYard.position.z = yardOffZ;
    const billowGeo = createBillowingSquareSailGeometry(
      lowerYardW * 0.88,
      lowerYardW * 0.84,
      sailH,
      sailBelly,
      braceAngle * 0.9,
      stripeHex
    );
    const sailMesh = castShadowMesh(new THREE.Mesh(billowGeo, sailMat));
    sailMesh.position.z = yardOffZ + 0.03;
    lowerYardGroup.add(lowerYard, sailMesh);
    group.add(lowerYardGroup);

    // Clew sheet lines from lower sail corners down to rail
    const c = Math.cos(braceAngle);
    const s = Math.sin(braceAngle);
    for (const side of [-1, 1] as const) {
      const lx = side * lowerYardW * 0.42;
      const lz = yardOffZ + 0.03;
      const clewWorld = new THREE.Vector3(
        lx * c + lz * s,
        lowerYardY - sailH,
        mz - lx * s + lz * c
      );
      const railAnchor = hull.evalOuter(Math.min(0.9, Math.max(0.12, (mz - 1.1 + 6.6) / 13.2)), side);
      const sheet = createCatenaryRopeMesh(clewWorld, railAnchor, 0.14, 0.018, mats.rope, 8, 5);
      if (sheet) group.add(sheet);
      // Yard lift halyards up to masthead
      const tipWorld = new THREE.Vector3(
        side * lowerYardW * 0.46 * c + yardOffZ * s,
        lowerYardY + 0.04,
        mz - side * lowerYardW * 0.46 * s + yardOffZ * c
      );
      const lift = createCatenaryRopeMesh(
        tipWorld,
        new THREE.Vector3(0, mastTopY - 0.55, mz),
        0.04,
        0.015,
        mats.rope,
        6,
        4
      );
      if (lift) group.add(lift);
    }

    // Upper braced yard + rolled furled canvas sail bundle lashed underneath
    const upperYardGroup = new THREE.Group();
    upperYardGroup.position.set(0, upperYardY, mz);
    upperYardGroup.rotation.y = braceAngle * 1.08;
    const upperYard = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.072, upperYardW, 8), mats.sparWood)
    );
    upperYard.rotation.z = Math.PI / 2;
    upperYard.position.z = topR + 0.09;
    const furled = createFurledSailBundle(
      upperYardW * 0.86,
      0.24,
      mats.sailFurled,
      mats.rope,
      5,
      castShadowMesh
    );
    furled.position.set(0, -0.22, topR + 0.12);
    upperYardGroup.add(upperYard, furled);
    group.add(upperYardGroup);

    // Side shroud lines + horizontal ratline rungs
    const shroudTopY = hasCrowsNest ? deckY + mastHeight * 0.62 : mastTopY - 0.7;
    for (const side of [-1, 1] as const) {
      const zOffsets = [-0.85, -0.28, 0.28, 0.85];
      const basePts: THREE.Vector3[] = [];
      const topPt = new THREE.Vector3(side * (topR + 0.14), shroudTopY, mz);
      for (const dz of zOffsets) {
        const tStation = Math.min(0.92, Math.max(0.08, (mz + dz + 6.6) / 13.2));
        const basePt = hull.evalOuter(tStation, side);
        basePts.push(basePt);
        const shroud = createTubeAlongPoints([basePt, topPt], 0.017, mats.rope, 2, 4);
        if (shroud) group.add(shroud);
      }
      // Subtle ratline rungs between outer shroud lines
      const rungCount = hasCrowsNest ? 8 : 6;
      const fwdBase = basePts[3]!;
      const aftBase = basePts[0]!;
      for (let r = 1; r <= rungCount; r++) {
        const frac = r / (rungCount + 1);
        const pA = new THREE.Vector3().lerpVectors(aftBase, topPt, frac);
        const pB = new THREE.Vector3().lerpVectors(fwdBase, topPt, frac);
        const rung = createTubeAlongPoints([pA, pB], 0.01, mats.rope, 2, 4);
        if (rung) group.add(rung);
      }
    }

    // Masthead swallowtail pennant
    const topFlag = new THREE.Mesh(new THREE.ShapeGeometry(pennantShape), pennantMat);
    topFlag.scale.setScalar(0.85);
    topFlag.position.set(0, mastTopY - 0.16, mz);
    topFlag.rotation.y = Math.PI * 0.5 + braceAngle * 0.5;
    group.add(topFlag);

    return new THREE.Vector3(0, mastTopY - 0.3, mz);
  };

  const mainTop = addShipMast(0.25, 10.6, 0.23, 0.1, 6.25, 6.8, 3.3, 0.92, 9.25, 5.0, true, cfg.yardBrace);
  const foreTop = addShipMast(3.65, 7.9, 0.18, 0.085, 5.4, 4.9, 2.55, 0.72, 7.6, 3.6, false, cfg.yardBrace * 0.9);

  // Forestay, main-to-fore stay, and stern backstays
  const stays: Array<[THREE.Vector3, THREE.Vector3, number]> = [
    [foreTop, bowspritEnd.clone().addScaledVector(bowspritDir, -0.05), 0.14],
    [new THREE.Vector3(0, foreTop.y - 1.1, 3.65), bowspritStart.clone().lerp(bowspritEnd, 0.62), 0.12],
    [mainTop, new THREE.Vector3(0, foreTop.y - 0.45, 3.65), 0.18],
    [mainTop, hull.evalOuter(0.02, -1), 0.22],
    [mainTop, hull.evalOuter(0.02, 1), 0.22]
  ];
  for (const [a, b, sag] of stays) {
    const stay = createCatenaryRopeMesh(a, b, sag, 0.02, mats.rope, 8, 5);
    if (stay) group.add(stay);
  }

  // Waterline foam collar
  const foam = new THREE.Mesh(createFoamCollarGeometry(hull.waterlinePoints, 0.38, 0.028), mats.foam);
  foam.receiveShadow = false;
  foam.castShadow = false;
  group.add(foam);

  return {
    group,
    bowPortCleat: vesselLocalToWorld(cfg.x, cfg.z, cfg.yaw, bowCleatLocal.x, bowCleatLocal.y + 0.18, bowCleatLocal.z),
    sternPortCleat: vesselLocalToWorld(cfg.x, cfg.z, cfg.yaw, sternCleatLocal.x, sternCleatLocal.y + 0.18, sternCleatLocal.z)
  };
}

interface HarborSkiffConfig {
  id: string;
  x: number;
  z: number;
  yaw: number;
  phase: number;
  hullTone: 'oak' | 'cedar';
  strake: 'blue' | 'russet' | 'teal' | 'ochre';
  sailMode: 'billowing' | 'furled';
  sailPalette?: 'russet' | 'teal';
  yardBrace: number;
}

function createHarborSkiff(
  ctx: DawnportExpansionContext,
  mats: HarborVesselMaterials,
  cfg: HarborSkiffConfig
): { group: THREE.Group; bowRing: THREE.Vector3; sternCleat: THREE.Vector3 } {
  const { castShadowMesh } = ctx;
  const group = new THREE.Group();
  group.name = cfg.id;
  group.position.set(cfg.x, HARBOR_WATER_Y, cfg.z);
  group.rotation.y = cfg.yaw;

  const bob: HarborVesselBob = {
    baseY: HARBOR_WATER_Y,
    phase: cfg.phase,
    ampY: 0.025,
    ampRoll: 0.014,
    ampPitch: 0.01
  };
  group.userData.harborVesselBob = bob;
  group.userData.vesselId = cfg.id;

  const floorY = 0.1;
  const hull = buildLoftedHullData(
    {
      length: 4.4,
      maxHalfBeam: 0.86,
      sternBeamRatio: 0.4,
      bowBeamRatio: 0.032,
      midFreeboard: 0.54,
      sternRise: 0.09,
      bowRise: 0.2,
      midDraft: -0.22,
      sternDraft: -0.11,
      bowDraft: -0.09,
      bilgeExp: 1.9,
      beamExp: 0.54,
      flareStrength: 0.16,
      stations: 14,
      girthSegments: 10
    },
    floorY,
    0.055,
    0.0,
    0.055
  );

  const hullMat = cfg.hullTone === 'oak' ? mats.hullOak : mats.hullCedar;
  group.add(castShadowMesh(new THREE.Mesh(hull.outerGeo, hullMat)));
  group.add(castShadowMesh(new THREE.Mesh(hull.innerGeo, mats.ribOak)));
  group.add(castShadowMesh(new THREE.Mesh(hull.transomOuterGeo, hullMat)));
  group.add(castShadowMesh(new THREE.Mesh(hull.transomInnerGeo, mats.ribOak)));

  // External keel strip & gunwale cap rails + painted sheer strake stripe
  const keelPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const p = hull.evalOuter(i / 10, 0);
    keelPts.push(new THREE.Vector3(0, p.y - 0.025, p.z));
  }
  const keel = createTubeAlongPoints(keelPts, 0.042, mats.hullTrim, 12, 5);
  if (keel) group.add(castShadowMesh(keel));

  const portCap = createTubeAlongPoints(hull.portGunwalePoints, 0.042, mats.hullTrim, 16, 6);
  const stbdCap = createTubeAlongPoints(hull.stbdGunwalePoints, 0.042, mats.hullTrim, 16, 6);
  if (portCap) group.add(castShadowMesh(portCap));
  if (stbdCap) group.add(castShadowMesh(stbdCap));

  const strakeMat = mats.skiffStrakes[cfg.strake];
  for (const side of [-1, 1] as const) {
    const strakePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const p = hull.evalOuter(i / 12, side * 0.87);
      strakePts.push(new THREE.Vector3(p.x + side * 0.022, p.y, p.z));
    }
    const strake = createTubeAlongPoints(strakePts, 0.026, strakeMat, 14, 5);
    if (strake) group.add(strake);
  }

  // Planked interior floorboards above waterline (y = +0.10 so water never clips inside)
  for (const px of [-0.28, -0.09, 0.09, 0.28]) {
    const len = px === -0.28 || px === 0.28 ? 2.55 : 3.25;
    const plank = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, len), mats.deckPlank));
    plank.position.set(px, floorY, -0.06);
    group.add(plank);
  }

  // 5 curved interior oak ribs (frames)
  for (const t of [0.18, 0.34, 0.5, 0.66, 0.82]) {
    const ribPts: THREE.Vector3[] = [];
    for (let k = -4; k <= 4; k++) {
      ribPts.push(hull.evalInner(t, k / 4, 0.068));
    }
    const rib = createTubeAlongPoints(ribPts, 0.022, mats.ribOak, 10, 5);
    if (rib) group.add(rib);
  }

  // 3 transverse wooden thwarts (benches) with triangular hull knees
  for (const [t, depth] of [
    [0.24, 0.34],
    [0.5, 0.36],
    [0.75, 0.3]
  ] as Array<[number, number]>) {
    const z = (t - 0.5) * 4.4;
    const y = 0.36;
    const hw = hull.halfBeamAt(t, y, 0.065);
    const bench = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(hw * 2.0, 0.052, depth), mats.sparWood));
    bench.position.set(0, y, z);
    group.add(bench);
    for (const side of [-1, 1] as const) {
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), mats.hullTrim);
      knee.position.set(side * (hw - 0.06), y - 0.08, z);
      group.add(knee);
    }
  }

  // Carved prow stempost, short bowsprit spar & iron mooring ring
  const stem = createTubeAlongPoints(
    [
      new THREE.Vector3(0, -0.09, 2.04),
      new THREE.Vector3(0, 0.34, 2.22),
      new THREE.Vector3(0, 0.84, 2.31)
    ],
    0.048,
    mats.hullTrim,
    8,
    6
  );
  if (stem) group.add(castShadowMesh(stem));

  const miniBowspritStart = new THREE.Vector3(0, 0.68, 2.05);
  const miniBowspritEnd = new THREE.Vector3(0, 0.88, 2.74);
  const spritDir = new THREE.Vector3().subVectors(miniBowspritEnd, miniBowspritStart);
  const miniBowsprit = castShadowMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.04, spritDir.length(), 6), mats.sparWood)
  );
  miniBowsprit.position.copy(miniBowspritStart).addScaledVector(spritDir, 0.5);
  miniBowsprit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), spritDir.clone().normalize());
  group.add(miniBowsprit);

  const bowRingLocal = new THREE.Vector3(0, 0.72, 2.35);
  const bowRingMesh = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 5, 10), mats.iron);
  bowRingMesh.position.copy(bowRingLocal);
  bowRingMesh.rotation.y = Math.PI / 2;
  group.add(bowRingMesh);

  // Stern mooring cleat
  const sternCleatLocal = new THREE.Vector3(0, 0.63, -2.14);
  const sternCleat = createMooringCleat(mats.hullTrim, mats.iron, 0.72);
  sternCleat.position.copy(sternCleatLocal);
  group.add(sternCleat);

  // Sculpted wooden oars resting inside in iron oarlocks + coiled rope + fish crate + warm bow lantern
  for (const [side, rotY, zOff] of [
    [-0.36, 0.16, -0.2],
    [0.34, -0.14, -0.32]
  ] as Array<[number, number, number]>) {
    const oar = createWoodenOar(2.45, mats.sparWood, mats.hullTrim);
    oar.position.set(side, 0.43, zOff);
    oar.rotation.y = rotY;
    oar.rotation.x = 0.04;
    group.add(oar);
    const hw = hull.halfBeamAt(0.46, 0.54, 0.01);
    const oarlock = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 5, 8, Math.PI), mats.iron);
    oarlock.position.set((side < 0 ? -1 : 1) * hw, 0.6, -0.18);
    oarlock.rotation.z = Math.PI;
    oarlock.rotation.y = Math.PI / 2;
    group.add(oarlock);
  }

  const fishCrate = castShadowMesh(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.42), mats.sparWood));
  fishCrate.position.set(0.14, 0.52, -1.24);
  fishCrate.rotation.y = 0.18;
  group.add(fishCrate);

  for (let rc = 0; rc < 2; rc++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14 - rc * 0.04, 0.022, 5, 10), mats.rope);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.22, floorY + 0.03 + rc * 0.01, 1.02);
    group.add(coil);
  }

  // Warm bow brass lantern on curved iron hook
  const lanternHook = createTubeAlongPoints(
    [
      new THREE.Vector3(0, 0.78, 2.26),
      new THREE.Vector3(0, 1.04, 2.34),
      new THREE.Vector3(0, 1.0, 2.48)
    ],
    0.016,
    mats.iron,
    6,
    5
  );
  const bowLantern = createHarborLantern(mats.iron, mats.brass, mats.windowGlow, 0.72);
  bowLantern.position.set(0, 0.84, 2.48);
  if (lanternHook) group.add(lanternHook);
  group.add(bowLantern);

  // Tapered sprit/lateen mast & billowing OR furled canvas sail + taut rigging
  const mastZ = 0.55;
  const mastH = 3.95;
  const mast = castShadowMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.068, mastH, 8), mats.sparWood));
  mast.position.set(0, floorY + mastH * 0.5, mastZ);
  group.add(mast);
  const mastTop = new THREE.Vector3(0, floorY + mastH - 0.12, mastZ);

  const rigGroup = new THREE.Group();
  rigGroup.position.set(0, 0, mastZ);
  rigGroup.rotation.y = cfg.yardBrace;

  if (cfg.sailMode === 'billowing') {
    const yardFwd = new THREE.Vector3(0.1, 2.1, 0.92);
    const yardAft = new THREE.Vector3(0.1, 3.88, -1.55);
    const footFwd = new THREE.Vector3(0.1, 1.18, 0.76);
    const footAft = new THREE.Vector3(0.1, 1.38, -1.48);

    const yardDir = new THREE.Vector3().subVectors(yardAft, yardFwd);
    const yard = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, yardDir.length() + 0.16, 7), mats.sparWood)
    );
    yard.position.copy(yardFwd).addScaledVector(yardDir, 0.5);
    yard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), yardDir.clone().normalize());
    rigGroup.add(yard);

    const boomDir = new THREE.Vector3().subVectors(footAft, footFwd);
    const boom = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, boomDir.length() + 0.1, 7), mats.sparWood)
    );
    boom.position.copy(footFwd).addScaledVector(boomDir, 0.5);
    boom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), boomDir.clone().normalize());
    rigGroup.add(boom);

    const paletteKey = cfg.sailPalette ?? 'russet';
    const stripeHex = paletteKey === 'teal' ? '#3b645c' : '#7d3c33';
    const sailGeo = createBillowingLugSailGeometry(
      footFwd,
      footAft,
      yardFwd,
      yardAft,
      0.42,
      stripeHex
    );
    const sail = castShadowMesh(new THREE.Mesh(sailGeo, mats.skiffSails[paletteKey]));
    rigGroup.add(sail);

    // Sheet line from boom aft end down to stern thwart
    const c = Math.cos(cfg.yardBrace);
    const s = Math.sin(cfg.yardBrace);
    const boomEndInShip = new THREE.Vector3(
      footAft.x * c + footAft.z * s,
      footAft.y,
      mastZ - footAft.x * s + footAft.z * c
    );
    const sheet = createCatenaryRopeMesh(boomEndInShip, new THREE.Vector3(0.18, 0.56, -1.78), 0.1, 0.014, mats.rope, 8, 4);
    if (sheet) group.add(sheet);
  } else {
    // Furled sail bundle neatly lashed along stowed angled spar
    const yardFwd = new THREE.Vector3(0.09, 1.56, 1.48);
    const yardAft = new THREE.Vector3(0.09, 2.52, -1.42);
    const yardDir = new THREE.Vector3().subVectors(yardAft, yardFwd);
    const sparHolder = new THREE.Group();
    sparHolder.position.copy(yardFwd).addScaledVector(yardDir, 0.5);
    sparHolder.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), yardDir.clone().normalize());

    const yard = castShadowMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, yardDir.length() + 0.18, 7), mats.sparWood)
    );
    yard.rotation.z = Math.PI / 2;
    const furled = createFurledSailBundle(
      yardDir.length() * 0.88,
      0.135,
      mats.sailFurled,
      mats.rope,
      4,
      castShadowMesh
    );
    furled.position.set(0, -0.11, 0.04);
    sparHolder.add(yard, furled);
    rigGroup.add(sparHolder);

    const halyard = createCatenaryRopeMesh(
      new THREE.Vector3(0, mastTop.y - 0.18, mastZ),
      new THREE.Vector3(0.08, 2.08, mastZ + 0.04),
      0.04,
      0.013,
      mats.rope,
      6,
      4
    );
    if (halyard) group.add(halyard);
  }
  group.add(rigGroup);

  // Taut forestay & side shrouds
  const rigLines: Array<[THREE.Vector3, THREE.Vector3]> = [
    [mastTop, miniBowspritEnd],
    [mastTop, hull.evalOuter(0.54, -1)],
    [mastTop, hull.evalOuter(0.54, 1)],
    [mastTop, new THREE.Vector3(0, 0.62, -2.14)]
  ];
  for (const [a, b] of rigLines) {
    const line = createTubeAlongPoints([a, b], 0.012, mats.rope, 2, 4);
    if (line) group.add(line);
  }

  // Subtle waterline foam ring
  const foam = new THREE.Mesh(createFoamCollarGeometry(hull.waterlinePoints, 0.24, 0.028), mats.foam);
  foam.receiveShadow = false;
  foam.castShadow = false;
  group.add(foam);

  return {
    group,
    bowRing: vesselLocalToWorld(cfg.x, cfg.z, cfg.yaw, bowRingLocal.x, bowRingLocal.y, bowRingLocal.z),
    sternCleat: vesselLocalToWorld(cfg.x, cfg.z, cfg.yaw, sternCleatLocal.x, sternCleatLocal.y + 0.12, sternCleatLocal.z)
  };
}

function addDawnportHarborFleet(ctx: DawnportExpansionContext): void {
  const { scene, worldCollision, textures } = ctx;
  const mats = createHarborVesselMaterials(textures);

  const attachMooringRope = (
    start: THREE.Vector3,
    end: THREE.Vector3,
    sag: number,
    radius: number
  ): void => {
    const rope = createCatenaryRopeMesh(start, end, sag, radius, mats.rope, 16, 6);
    if (rope) {
      rope.castShadow = false;
      rope.receiveShadow = true;
      scene.add(rope);
    }
  };

  // --- Two sculpted wooden merchant sailing vessels ---
  const shipA = createMerchantShip(ctx, mats, {
    id: 'dawnport_exp_ship_a',
    x: 170.5,
    z: -13.5,
    yaw: 0.08,
    phase: 0.0,
    palette: 'blue',
    yardBrace: 0.26
  });
  scene.add(shipA.group);
  worldCollision.addBox(170.5, -13.5, 2.35, 6.8, 'prop', 0.08, 'dawnport_exp_ship_a');

  const shipB = createMerchantShip(ctx, mats, {
    id: 'dawnport_exp_ship_b',
    x: 170.5,
    z: 24.5,
    yaw: -0.1,
    phase: 1.9,
    palette: 'crimson',
    yardBrace: -0.28
  });
  scene.add(shipB.group);
  worldCollision.addBox(170.5, 24.5, 2.35, 6.8, 'prop', -0.1, 'dawnport_exp_ship_b');

  // Heavy iron-capped clustered timber mooring bollards along the seawall edge (east of x = 161.2)
  const bollardShipAStern = createMooringBollard(ctx, mats, 162.1, -19.8, 0.78, -1.05, 'dawnport_exp_bollard_ship_a_s', true);
  const bollardShipABow = createMooringBollard(ctx, mats, 162.1, -7.8, 0.78, -1.05, 'dawnport_exp_bollard_ship_a_b', true);
  const bollardShipBStern = createMooringBollard(ctx, mats, 162.1, 19.6, 0.78, -1.05, 'dawnport_exp_bollard_ship_b_s', true);
  const bollardShipBBow = createMooringBollard(ctx, mats, 162.1, 29.8, 0.78, -1.05, 'dawnport_exp_bollard_ship_b_b', true);

  attachMooringRope(shipA.sternPortCleat, bollardShipAStern, 0.44, 0.046);
  attachMooringRope(shipA.bowPortCleat, bollardShipABow, 0.48, 0.046);
  attachMooringRope(shipB.sternPortCleat, bollardShipBStern, 0.48, 0.046);
  attachMooringRope(shipB.bowPortCleat, bollardShipBBow, 0.44, 0.046);

  // --- Four sculpted wooden harbor skiffs / fishing dories ---
  const skiffA = createHarborSkiff(ctx, mats, {
    id: 'dawnport_exp_skiff_a',
    x: 163.5,
    z: -3.2,
    yaw: 0.18,
    phase: 0.85,
    hullTone: 'oak',
    strake: 'blue',
    sailMode: 'furled',
    yardBrace: 0.14
  });
  scene.add(skiffA.group);
  worldCollision.addBox(163.5, -3.2, 0.95, 2.35, 'prop', 0.18, 'dawnport_exp_skiff_a');

  const skiffB = createHarborSkiff(ctx, mats, {
    id: 'dawnport_exp_skiff_b',
    x: 163.2,
    z: 15.2,
    yaw: -0.22,
    phase: 2.65,
    hullTone: 'cedar',
    strake: 'russet',
    sailMode: 'billowing',
    sailPalette: 'russet',
    yardBrace: -0.28
  });
  scene.add(skiffB.group);
  worldCollision.addBox(163.2, 15.2, 0.95, 2.35, 'prop', -0.22, 'dawnport_exp_skiff_b');

  const skiffC = createHarborSkiff(ctx, mats, {
    id: 'dawnport_exp_skiff_c',
    x: 173.4,
    z: 3.4,
    yaw: 1.48,
    phase: 3.7,
    hullTone: 'oak',
    strake: 'teal',
    sailMode: 'billowing',
    sailPalette: 'teal',
    yardBrace: 0.26
  });
  scene.add(skiffC.group);
  worldCollision.addBox(173.4, 3.4, 0.95, 2.35, 'prop', 1.48, 'dawnport_exp_skiff_c');

  const skiffD = createHarborSkiff(ctx, mats, {
    id: 'dawnport_exp_skiff_d',
    x: 164.6,
    z: -24.0,
    yaw: -0.14,
    phase: 4.9,
    hullTone: 'cedar',
    strake: 'ochre',
    sailMode: 'furled',
    yardBrace: -0.18
  });
  scene.add(skiffD.group);
  worldCollision.addBox(164.6, -24.0, 0.95, 2.35, 'prop', -0.14, 'dawnport_exp_skiff_d');

  // Pier-edge & seawall mooring bollards strictly outside walkable pier x∈[150,169], z∈[0.3,11.7]
  // and clear of all fishing spots (154,2), (164,3), (166,10), (168,-2).
  const bollardSkiffABow = createMooringBollard(ctx, mats, 162.8, -0.34, 0.68, -0.9, 'dawnport_exp_bollard_skiff_a_b', false);
  const bollardSkiffAStern = createMooringBollard(ctx, mats, 162.0, -5.6, 0.68, -0.9, 'dawnport_exp_bollard_skiff_a_s', false);
  const bollardSkiffB = createMooringBollard(ctx, mats, 162.5, 12.36, 0.68, -0.9, 'dawnport_exp_bollard_skiff_b', false);
  const bollardSkiffC = createMooringBollard(ctx, mats, 170.3, 2.15, 0.68, -1.0, 'dawnport_exp_bollard_skiff_c', false);
  const bollardSkiffDStern = createMooringBollard(ctx, mats, 162.0, -26.3, 0.68, -0.95, 'dawnport_exp_bollard_skiff_d_s', false);
  const bollardSkiffDBow = createMooringBollard(ctx, mats, 162.0, -21.4, 0.68, -0.95, 'dawnport_exp_bollard_skiff_d_b', false);

  attachMooringRope(skiffA.bowRing, bollardSkiffABow, 0.24, 0.024);
  attachMooringRope(skiffA.sternCleat, bollardSkiffAStern, 0.24, 0.024);
  attachMooringRope(skiffB.sternCleat, bollardSkiffB, 0.25, 0.024);
  attachMooringRope(skiffC.sternCleat, bollardSkiffC, 0.26, 0.024);
  attachMooringRope(skiffD.sternCleat, bollardSkiffDStern, 0.34, 0.024);
  attachMooringRope(skiffD.bowRing, bollardSkiffDBow, 0.32, 0.024);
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

  // Moored merchant ships, harbor skiffs, bollards, and catenary mooring ropes
  addDawnportHarborFleet(ctx);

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
